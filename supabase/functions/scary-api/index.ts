// SCARY STORIES API (owner 2026-12-03): users make their own episodes (_shared/scary/api.js has the rules).
// Signed-in users only; credits checked and charged before anything runs; the worker (Fly app zyvo-scary-stories)
// is woken with WORKER_TOKEN. WHO may use it: SCARY_STORIES_ACCESS = owner (default; the Blocky owner list +
// STUDIO_V2_TESTERS) | all | off (the rollback). Everyone else gets a 404 before anything is read or written.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, ok, err } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { blockyOwners } from "../_shared/blockyWorlds/gate.js";
import { STUDIO_V2_CLOSED, studioV2Allowed, studioV2ForGuests, studioV2Testers } from "../_shared/studioV2/access.js";
import { ScaryError, makeScary } from "../_shared/scary/api.js";
import { PrizeError, attachPrize, releasePrize, takePrize } from "../_shared/wheel/prize.js";
import { freeFlowMode, oldFreeFlowOpen } from "../_shared/freeFlows.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OWNERS = blockyOwners(Deno.env.get("BLOCKY_WORLDS_OWNER_EMAILS")).map((e: string) => e.toLowerCase());
const TESTERS = studioV2Testers(Deno.env.get("STUDIO_V2_TESTERS"));
const WORKER_URL = Deno.env.get("SCARY_WORKER_URL") ?? "https://zyvo-scary-stories.fly.dev";
const ENV = Deno.env.get("SCARY_ENV") ?? "prod";

const db = {
  async price() {
    const { data, error } = await admin.rpc("compute_tool_price", { p_tool_key: "scary-stories:episode", p_input: {} });
    if (error) throw new Error(error.message);
    return Number(data);
  },
  async balance(userId: string) {
    const { data } = await admin.from("profiles").select("credit_balance").eq("id", userId).maybeSingle();
    return Number(data?.credit_balance ?? 0);
  },
  async createSeries(row: Record<string, unknown>) {
    const { data, error } = await admin.from("scary_series").insert(row).select().single();
    if (error) throw new Error(error.message);
    return data;
  },
  async deleteSeries(id: string) { await admin.from("scary_series").delete().eq("id", id); },
  async series(userId: string, id: string) {
    const { data } = await admin.from("scary_series").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
    return data;
  },
  async start(userId: string, seriesId: string, episode: number, credits: number) {
    const { data, error } = await admin.rpc("scary_start", { p_user: userId, p_series: seriesId, p_episode: episode, p_credits: credits, p_env: ENV });
    if (error) throw new Error(error.message);
    return { id: data.id, episode: data.episode, status: data.status };
  },
  // (owner 2026-12-03) the free first episode: who may have it, and its start (nothing charged; the daily cap in SQL)
  // (LAUNCH 2026-12-10) SCARY_FREE_FIRST: only accounts made before the cutoff still have it (_shared/freeFlows.js);
  // "CLOSED" counts as "no free episode" everywhere ("PAID" checks are unchanged)
  async freeStatus(userId: string) {
    const { data, error } = await admin.rpc("scary_free_status", { p_user: userId });
    if (error) throw new Error(error.message);
    const status = String(data);
    if (status !== "OK") return status;
    const mode = freeFlowMode("SCARY_FREE_FIRST");
    if (mode === "on" || mode === "all") return status;
    const { data: p } = await admin.from("profiles").select("created_at").eq("id", userId).maybeSingle();
    return oldFreeFlowOpen(mode, p?.created_at ?? null) ? status : "CLOSED";
  },
  // (owner 2026-12-09) a wheel prize start: the price is added and taken in one transaction, the run is charged 0
  async startPrize(userId: string, seriesId: string, price: number) {
    const { data, error } = await admin.rpc("wheel_scary_start", { p_user: userId, p_series: seriesId, p_credits: price, p_env: ENV });
    if (error) throw new Error(error.message);
    return { id: data.id, episode: data.episode, status: data.status };
  },
  async startFree(userId: string, seriesId: string, dailyCap: number) {
    const { data, error } = await admin.rpc("scary_start_free", { p_user: userId, p_series: seriesId, p_daily_cap: dailyCap, p_env: ENV });
    if (error) throw new Error(error.message);
    return { id: data.id, episode: data.episode, status: data.status };
  },
  // (owner 2026-12-04) the free episode's follow-up (its deadline, removed, bought) and the latest free episode
  async followup(runId: string) {
    const { data } = await admin.from("scary_followups").select("expires_at, expired_at, paid_at").eq("run_id", runId).maybeSingle();
    return data;
  },
  async latestFree(userId: string) {
    const { data } = await admin.from("scary_runs").select("id, series_id, status").eq("user_id", userId).eq("free", true).neq("status", "failed").order("created_at", { ascending: false }).limit(1).maybeSingle();
    return data;
  },
  async run(userId: string, id: string) {
    const { data } = await admin.from("scary_runs").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
    return data;
  },
  async runs(userId: string, seriesId: string) {
    const { data } = await admin.from("scary_runs").select("id, episode, status").eq("series_id", seriesId).eq("user_id", userId);
    return data ?? [];
  },
  async listSeries(userId: string) {
    const { data } = await admin.from("scary_series").select("id, title, scenario, episodes, created_at, scary_runs(id, episode, status, progress, duration_sec)").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
    return data ?? [];
  },
  async signedUrl(path: string) {
    const { data } = await admin.storage.from("scary-stories").createSignedUrl(path, 60 * 60 * 6);
    return data?.signedUrl ?? null;
  },
};

async function wake() {
  // the worker machine starts on this request (Fly's proxy starts a stopped machine) and drains the queue
  await fetch(`${WORKER_URL}/wake`, { method: "POST", headers: { authorization: `Bearer ${Deno.env.get("SCARY_WORKER_TOKEN") ?? ""}` }, signal: AbortSignal.timeout(20_000) });
}

const scary = makeScary({ db, wake });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return err(req, "Method not allowed", 405);
  const text = await req.text();
  if (text.length > 5_000) return err(req, "Bad request.", 413, { code: "BAD_INPUT" });
  let body: any;
  try { body = JSON.parse(text || "{}"); } catch { return err(req, "Bad request.", 400, { code: "BAD_INPUT" }); }
  const { user: u, authError } = await requireUser(req);
  // (owner 2026-12-03) a logged-out visitor may only ask whether Scary Stories is open (yes only while
  // SCARY_STORIES_ACCESS=all) and what an episode costs, so Home and the template show; making one needs sign-in
  if ((authError || !u) && body?.action === "access") {
    const open = studioV2ForGuests(Deno.env.get("SCARY_STORIES_ACCESS"));
    let perEpisode = null;
    if (open) { try { perEpisode = (await scary.handle(null, { action: "access" })).perEpisode ?? null; } catch { /* price unknown */ } }
    // a visitor would be a NEW account: the free first episode only while SCARY_FREE_FIRST is "on" (LAUNCH 2026-12-10)
    return ok(req, { allowed: open, guest: true, perEpisode, freeFirst: open && oldFreeFlowOpen(freeFlowMode("SCARY_FREE_FIRST"), null) });
  }
  // nothing else for logged-out visitors: sign in first
  if (authError || !u) return err(req, "Sign in to make a video.", 401, { code: "SIGN_IN" });
  const allowed = studioV2Allowed({ mode: Deno.env.get("SCARY_STORIES_ACCESS"), user: u, owners: OWNERS, testers: TESTERS });
  if (body?.action === "access" && !allowed) return ok(req, { allowed: false });
  if (!allowed) return new Response(JSON.stringify(STUDIO_V2_CLOSED), { status: 404, headers: { ...cors(req), "content-type": "application/json" } });
  // (owner 2026-12-09) a wheel prize for a NEW story's episode 1 (REWARDS_ACCESS): taken here, follows the run
  let prize: any = null;
  try {
    if (body?.action === "start" && body?.prizeId && !body?.seriesId) {
      prize = await takePrize(admin, { user: u, owners: OWNERS, testers: TESTERS, prizeId: body.prizeId, template: "scary-stories" });
    }
    // `prize` is only ever set here (a prize this request took): a `prize` sent by the caller is thrown away
    const out = await scary.handle(u.id, { ...(body ?? {}), prize: Boolean(prize) });
    if (prize) await attachPrize(admin, prize, "scary_runs", out?.run?.id);
    return ok(req, out);
  } catch (e: any) {
    await releasePrize(admin, prize);
    if (e instanceof PrizeError) return err(req, e.message, e.status, { code: e.code });
    if (e instanceof ScaryError) return err(req, e.message, e.status, { code: e.code, ...e.extra });
    console.error("[scary-api]", e?.message ?? e);
    return err(req, "Something went wrong, try again in a minute.", 500, { code: "SERVER" });
  }
});
