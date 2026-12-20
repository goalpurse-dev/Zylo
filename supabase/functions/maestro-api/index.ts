// deno-lint-ignore-file no-explicit-any
// maestro-api: MAESTRO, the chat (docs/studio-v2-plan.md "Maestro"). The logic is _shared/maestro/brain.js (tested in
// Node); this file is the Deno glue: the user and their plan, the tables, and the Claude call.
//   Free: Claude Haiku 5.5. Paid plans (and the owner): Claude Sonnet 5.5 with the server-side refusal fallback.
//   Plans and changes go through the Director (_shared/director/deno.ts: Claude Sonnet 5.5 writes them).
// Maestro never spends credits: making something is a card the user presses (the page starts the template itself).
// Function secrets: ANTHROPIC_API_KEY (already set for the other functions), BLOCKY_WORLDS_OWNER_EMAILS (the owner list).
// OWNER-ONLY (owner 2026-11-27): STUDIO_V2_ACCESS (_shared/studioV2/access.js). { action: "access" } answers every
// signed-in user ({ studioV2: true|false }: the site shows the new UI only on true); everything else is a 404 for anyone
// the switch does not let in. STUDIO_V2_ACCESS=off closes it for the owner too (the rollback).
// Deploy with verify_jwt on.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Anthropic from "npm:@anthropic-ai/sdk@1.14.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PREMADE } from "../_shared/cutaway/topics.js";
import { cors, ok, err } from "../shared/cors.ts";
import { alertAdmin } from "../_shared/adminAlert.ts";
import { requireUser } from "../shared/auth.ts";
import { MAESTRO, MaestroError, THINKING_BETA, makeMaestro } from "../_shared/maestro/brain.js";
import { makeDirectorFor } from "../_shared/director/deno.ts";
import { spendGate } from "../_shared/aiSpendGate.ts";
import { canWrite } from "../_shared/blockyWorlds/access.js";
import { blockyOwners } from "../_shared/blockyWorlds/gate.js";
import { STUDIO_V2_CLOSED, studioV2Allowed, studioV2ForGuests, studioV2Testers } from "../_shared/studioV2/access.js";
import { rewardsAllowed } from "../_shared/wheel/prize.js";
import { prizeById } from "../_shared/wheel/config.js";
// (2026-11-29) testers see Studio v2 as normal accounts (the owner's fresh test account): STUDIO_V2_TESTERS
const TESTERS = studioV2Testers(Deno.env.get("STUDIO_V2_TESTERS"));
// (round 8) a test account with Nightmare Wheel only (owner mode), e.g. the low-balance test; normally empty
const NW_TESTERS = [...TESTERS, ...studioV2Testers(Deno.env.get("NIGHTMARE_WHEEL_TESTERS"))];
// (owner 2026-12-07) Clipping Studio: owner-only until the owner says it's ready (CLIPPING_ACCESS: owner | all | off)
const clippingMode = () => Deno.env.get("CLIPPING_ACCESS") ?? "owner";
// (round 7) the streamer templates (Find best moments, Streamer Cutout, Streamer Split) have their own switch, so the
// launch can open Reddit + Document Story only: CLIPPING_STREAMER_ACCESS owner (default) | all | off
const clippingStreamerMode = () => Deno.env.get("CLIPPING_STREAMER_ACCESS") ?? "owner";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") ?? "" });
const OWNERS = blockyOwners(Deno.env.get("BLOCKY_WORLDS_OWNER_EMAILS")).map((e: string) => e.toLowerCase());
const must = (r: any) => { if (r.error) throw new Error(r.error.message); return r.data; };
const iso = () => new Date().toISOString();

const store = {
  async getChat(userId: string, id: string) { return (await admin.from("maestro_chats").select("*").eq("id", id).eq("user_id", userId).is("deleted_at", null).maybeSingle()).data ?? null; },
  async createChat(row: any) { return must(await admin.from("maestro_chats").insert(row).select("*").single()); },
  async updateChat(id: string, patch: any) { await admin.from("maestro_chats").update(patch).eq("id", id); },
  async listChats(userId: string, n: number) { return (await admin.from("maestro_chats").select("*").eq("user_id", userId).is("deleted_at", null).order("updated_at", { ascending: false }).limit(n)).data ?? []; },
  async listMessages(chatId: string) { return (await admin.from("maestro_messages").select("*").eq("chat_id", chatId).order("id", { ascending: true }).limit(MAESTRO.turnsPerChat + 2)).data ?? []; },
  async insertMessage(row: any) { return must(await admin.from("maestro_messages").insert(row).select("*").single()); },
  async deleteMessage(id: number) { await admin.from("maestro_messages").delete().eq("id", id); },
  async updateMessage(id: number, patch: any) { return must(await admin.from("maestro_messages").update(patch).eq("id", id).select("*").single()); },
  // (2026-11-29) the chat a plan came from (its message's cards carry the draft id): the Library's "Open its chat"
  async chatOfDraft(userId: string, draftId: string) { return (await admin.from("maestro_messages").select("chat_id").eq("user_id", userId).contains("cards", [{ draftId }]).order("id", { ascending: false }).limit(1)).data?.[0]?.chat_id ?? null; },
  // only answers that worked count toward the day
  async countUsage(userId: string, since: string) { const { count } = await admin.from("maestro_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("ok", true).gte("created_at", since); return count ?? 0; },
  async logUsage(row: any) { return must(await admin.from("maestro_usage").insert(row).select("id").single()).id; },
  async markUsage(id: number, patch: any) { await admin.from("maestro_usage").update(patch).eq("id", id); },
};

// a subscription that still bills (the same rule as the pricing page: src/hooks/usePlanCode.js)
const LIVE_SUB = ["active", "paid", "trialing", "past_due"];
async function user(userId: string) {
  const [{ data: u }, { data: p }] = await Promise.all([admin.auth.admin.getUserById(userId), admin.from("profiles").select("plan_code, credit_balance, stripe_subscription_id, stripe_subscription_status").eq("id", userId).maybeSingle()]);
  const plan = String(p?.plan_code ?? "free").toLowerCase();
  // (2026-11-29) the column is stripe_subscription_status (as usePlanCode.js reads it): asking for "subscription_status" failed the
  // whole profile read, so Maestro saw "Free" and no balance
  const status = p?.stripe_subscription_status ? String(p.stripe_subscription_status) : null;
  // (owner 2026-12-03) Scary Stories: open for this account (SCARY_STORIES_ACCESS, the same rule as scary-api), and its
  // free first episode (scary_free_status = OK: never paid, not used); unknown = not free
  const scary = studioV2Allowed({ mode: Deno.env.get("SCARY_STORIES_ACCESS"), user: u?.user, owners: OWNERS, testers: TESTERS });
  let scaryFree = false;
  if (scary) { const { data } = await admin.rpc("scary_free_status", { p_user: userId }); scaryFree = data === "OK"; }
  // (owner 2026-12-04) Nightmare Wheel: owner-only by default (NIGHTMARE_WHEEL_ACCESS); Maestro gets its brief only then
  const nightmareWheel = studioV2Allowed({ mode: Deno.env.get("NIGHTMARE_WHEEL_ACCESS") ?? "owner", user: u?.user, owners: OWNERS, testers: NW_TESTERS });
  // (owner 2026-12-07) Clipping Studio: Maestro gets its brief and /clipping-* tags only for accounts CLIPPING_ACCESS allows
  const clipping = studioV2Allowed({ mode: clippingMode(), user: u?.user, owners: OWNERS, testers: TESTERS });
  const clippingStreamer = clipping && studioV2Allowed({ mode: clippingStreamerMode(), user: u?.user, owners: OWNERS, testers: TESTERS });
  // (owner 2026-12-09) wheel prizes waiting in the inbox (REWARDS_ACCESS): Maestro steers a "let's make something" to them
  let prizes: any[] = [];
  if (u?.user && rewardsAllowed({ user: u.user, owners: OWNERS, testers: TESTERS })) {
    const { data } = await admin.from("wheel_prizes").select("id, prize, template, length_sec").eq("user_id", userId).eq("status", "ready").order("created_at", { ascending: true }).limit(5);
    prizes = (data ?? []).map((r: any) => ({ id: r.id, prize: r.prize, template: r.template, length: r.length_sec, label: prizeById(r.prize)?.label ?? "Free video" }));
  }
  return {
    scary, scaryFree, nightmareWheel, clipping, clippingStreamer, prizes,
    plan, paid: canWrite(plan), owner: OWNERS.includes(String(u?.user?.email ?? "").toLowerCase()),
    credits: Number.isFinite(Number(p?.credit_balance)) ? Number(p.credit_balance) : null,
    hasSub: Boolean(p?.stripe_subscription_id) && (status == null || LIVE_SUB.includes(status)),
  };
}

// the live plan and pack prices: the plan-prices function (Stripe, the same numbers the pricing page shows), kept 10 min
const PRICES_TTL_MS = 10 * 60 * 1000;
let pricesCache: { at: number; body: unknown } | null = null;
async function prices() {
  if (pricesCache && Date.now() - pricesCache.at < PRICES_TTL_MS) return pricesCache.body;
  try {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/plan-prices`, { method: "POST", headers: { "content-type": "application/json", apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "", Authorization: `Bearer ${Deno.env.get("SUPABASE_ANON_KEY") ?? ""}` }, body: "{}", signal: AbortSignal.timeout(5000) });
    const body = await res.json();
    if (!res.ok || !body?.plans) throw new Error(body?.error ?? `status ${res.status}`);
    pricesCache = { at: Date.now(), body };
    return body;
  } catch (e) {
    console.error("[maestro-api] prices", (e as any)?.message ?? e);
    return pricesCache?.body ?? null; // a stale copy beats none; with none, Maestro says "see the pricing page"
  }
}

/** one Messages call. Sonnet gets the refusal fallback (its beta); for Haiku, blocks only that beta knows are left out */
async function claude(request: any) {
  const sonnet = request.model === MAESTRO.models.paid;
  // the thinking field's drop_block (old chats after a deploy) needs its beta header
  const binding = request.thinking?.block_binding ? [THINKING_BETA] : [];
  if (sonnet) return await anthropic.beta.messages.create({ ...request, betas: ["server-side-fallback-2026-07-01", ...binding], fallbacks: "default" } as any);
  const messages = request.messages.map((m: any) => (Array.isArray(m.content) ? { ...m, content: m.content.filter((b: any) => b.type !== "fallback") } : m));
  return binding.length ? await anthropic.beta.messages.create({ ...request, messages, betas: binding } as any) : await anthropic.messages.create({ ...request, messages } as any);
}

// a scanned reference video: only the user's own finished scan (reference_scans)
const references = {
  async get(userId: string, id: string) {
    const { data } = await admin.from("reference_scans").select("breakdown").eq("id", id).eq("user_id", userId).eq("status", "done").maybeSingle();
    return data?.breakdown ?? null;
  },
};
// (owner 2026-12-20) Cutaway's own topics: off for customers until the owner switches them on (cutaway-api reads the same
// row and refuses them at start). Maestro offers only the ready-made topics with an approved layout. Kept 60 s.
let cutawayMemo: { at: number; v: any } | null = null;
async function cutaway() {
  if (cutawayMemo && Date.now() - cutawayMemo.at < 60_000) return cutawayMemo.v;
  const [{ data: set, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
    admin.from("cutaway_settings").select("custom_enabled").eq("id", 1).maybeSingle(),
    admin.from("cutaway_layouts").select("key").eq("approved", true).is("retired_at", null),
  ]);
  const keys = new Set((rows ?? []).map((r: any) => r.key));
  const v = e1 || e2 ? null : { customOpen: set?.custom_enabled === true, topics: PREMADE.filter((p) => keys.has(p.key)).map((p) => p.topic) };
  cutawayMemo = { at: Date.now(), v };
  return v;
}
const maestro = makeMaestro({ store, claude, director: makeDirectorFor(admin), user, prices, cutaway, references, spend: spendGate(admin) });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return err(req, "Method not allowed", 405);
  const text = await req.text();
  if (text.length > 20_000) return err(req, "That's too much text.", 413, { code: "BAD_INPUT" });
  let body: any = {};
  try { body = JSON.parse(text || "{}"); } catch { return err(req, "Bad request.", 400, { code: "BAD_INPUT" }); }
  const { user: u, authError } = await requireUser(req);
  // (owner 2026-11-29) a signed-out visitor may only ask "is the new UI on?": yes only when the switch is "all"
  // (owner 2026-12-07) Nightmare Wheel open to everyone (NIGHTMARE_WHEEL_ACCESS=all): visitors see it too (card, Home,
  // trending, the NEW bar); its page and Start still need an account
  if ((authError || !u) && body?.action === "access") {
    const v2 = studioV2ForGuests(Deno.env.get("STUDIO_V2_ACCESS"));
    const nwAll = v2 && (Deno.env.get("NIGHTMARE_WHEEL_ACCESS") ?? "owner") === "all";
    return ok(req, { studioV2: v2, guest: true, nightmareWheel: nwAll, nightmareWheelOpen: nwAll, clipping: v2 && clippingMode() === "all", clippingStreamer: v2 && clippingMode() === "all" && clippingStreamerMode() === "all" });
  }
  if (authError || !u) return err(req, "Sign in to chat with Maestro.", 401, { code: "SIGN_IN" });
  // the owner-only switch, before anything is read, written or sent to a model
  const allowed = studioV2Allowed({ mode: Deno.env.get("STUDIO_V2_ACCESS"), user: u, owners: OWNERS, testers: TESTERS });
  // (owner 2026-12-04) Nightmare Wheel: owner-only by default (NIGHTMARE_WHEEL_ACCESS, the same modes as STUDIO_V2_ACCESS)
  // (round 9) nightmareWheelOpen: the switch is "all" (the top NEW banner switches to Nightmare Wheel only then)
  if (body?.action === "access") return ok(req, { studioV2: allowed, nightmareWheel: allowed && studioV2Allowed({ mode: Deno.env.get("NIGHTMARE_WHEEL_ACCESS") ?? "owner", user: u, owners: OWNERS, testers: NW_TESTERS }), nightmareWheelOpen: allowed && (Deno.env.get("NIGHTMARE_WHEEL_ACCESS") ?? "owner") === "all", clipping: allowed && studioV2Allowed({ mode: clippingMode(), user: u, owners: OWNERS, testers: TESTERS }), clippingStreamer: allowed && studioV2Allowed({ mode: clippingMode(), user: u, owners: OWNERS, testers: TESTERS }) && studioV2Allowed({ mode: clippingStreamerMode(), user: u, owners: OWNERS, testers: TESTERS }) });
  if (!allowed) return new Response(JSON.stringify(STUDIO_V2_CLOSED), { status: 404, headers: { ...cors(req), "content-type": "application/json" } });
  try {
    return ok(req, await maestro.handle(u.id, body));
  } catch (e) {
    if (e instanceof MaestroError) {
      // Claude (and its backup) didn't answer: the owner's failure alerts (grouped, once per 6 h); the reason stays server-side
      if (e.code === "BUSY") {
        const { reason, ...extra } = (e.extra ?? {}) as any;
        // (2026-12-18) the email says what the user really saw (it used to quote a line the page never shows)
        await alertAdmin("Maestro: the model didn't answer", `A Maestro message failed: ${reason ?? "no reason"}.\nThe user saw their message stay in the chat with "${e.message}" under it and a Try again button. Nothing was counted against their day.`, "maestro-api").catch(() => {});
        return err(req, e.message, e.status, { code: e.code, ...extra });
      }
      return err(req, e.message, e.status, { code: e.code, ...e.extra });
    }
    console.error("[maestro-api]", (e as any)?.message ?? e, iso());
    await alertAdmin("Maestro: server error", `maestro-api failed: ${String((e as any)?.message ?? e).slice(0, 300)}\nThe user saw "Maestro is taking a break, try again in a minute." under the chat box, with what they typed put back in the box.`, "maestro-api").catch(() => {});
    return err(req, "Maestro is taking a break, try again in a minute.", 500, { code: "SERVER" });
  }
});
