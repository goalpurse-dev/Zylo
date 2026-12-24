// deno-lint-ignore-file no-explicit-any
// hub-api/index.ts — the creator hub for new sign-ups (owner, 2026-12-24, step 13): the choices, the free 5-second
// preview, and finishing the video after the payment. The rules (one preview per account, the money of the day, one video
// and one charge) are in the database: supabase/migrations/20270112100000_creator_hub.sql. Settings: _shared/hub/.
//
// Signed-in user ({ action, ... }):
//   state                          open, their hub videos (with links), prices, today's limit, the free-story gift
//   save     { template, settings }  keeps the choices (In This Town, or a template without a free preview left)
//   preview  { template, settings }  starts the free preview: checked on the server before anything costs money
//   offer    { template }          "Pay today" for Starter and Pro, by checkout's own rules
//   want     { template, plan }    "Pay and finish my video": finish it as soon as the payment is in
//   not_now                        nothing is finished by itself any more
//   finish   { template }          someone who already has a plan and the credits: make it now
//   gift                           today's previews are used up: one free Reddit Story instead
// The cron job creator-hub (x-ops-secret, every minute, only when there is work): { action: "tick" }
//
// create-checkout-session and stripe-webhook are not involved: credits are given for a payment exactly as before, and
// the tick (or the page, sooner) notices that the account can pay for the video it asked for.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, err, ok } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { checkedJob, HUB_PRICE_KEYS, hubTemplate, HubError, PREVIEW_RESERVE_USD, videoTitle } from "../_shared/hub/settings.js";
import { payToday } from "../_shared/hub/payAmount.js";
import { townStep, waitMs } from "../_shared/hub/town.js";
import { personNow, stripeGetWith } from "../_shared/checkoutPeople.js";
import { PLAN_CREDITS, PLAN_PRICE_IDS } from "../_shared/stripePlanPrices.js";
import { INTERNAL_HEADERS } from "../_shared/zyvoMcp/internal.js";
import { isR2Path, r2Config, r2PublicUrl } from "../_shared/clipping/r2.js";
import { claimEmail, FINAL_REASONS, sendClaimedEmail } from "../_shared/userEmail.ts";
import { APP_URL, WELCOME_SENDER } from "../_shared/emailRules.js";
import { alertOnce } from "../_shared/adminAlert.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const stripeGet = stripeGetWith(env("STRIPE_SECRET_KEY"));
const R2 = r2Config(env);
const PLANS = ["starter", "pro"] as const;
const START_TRIES = 6;
const iso = (t = Date.now()) => new Date(t).toISOString();
const later = (p: Promise<unknown>) => { const w = p.catch((e) => console.error("[hub-api]", String(e?.message ?? e))); (globalThis as any).EdgeRuntime?.waitUntil?.(w); return w; };

async function rpc(fn: string, args: Record<string, unknown> = {}) {
  const { data, error } = await admin.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as any;
}
async function rows(q: any): Promise<any[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ---------- the render machines (on-demand Fly workers, the same wake as their own functions) ----------
const CLIP_MACHINES_DEFAULT = "8ed5219a722e68,83d3132cd02048,80ee50da19d1d8,8111930f49e5d8,8ed5399b74d028,82dd771f010e98"; // = clipping-api
async function wake(template: string) {
  const post = async (url: string, token: string, machine?: string) => {
    try {
      const r = await fetch(`${url}/wake`, { method: "POST", headers: { authorization: `Bearer ${token}`, ...(machine ? { "fly-force-instance-id": machine } : {}) }, signal: AbortSignal.timeout(25_000) });
      await r.body?.cancel();
    } catch (e) { console.warn("[hub-api] wake", template, String((e as Error)?.message ?? e)); }
  };
  if (template === "scary-stories") return await post(env("SCARY_WORKER_URL") || "https://zyvo-scary-stories.fly.dev", env("SCARY_WORKER_TOKEN"));
  if (template === "nightmare-wheel") return await post(env("NW_WORKER_URL") || "https://zyvo-nightmare-wheel.fly.dev", env("NW_WORKER_TOKEN"));
  if (template !== "clipping-reddit") return;
  const url = env("CLIP_WORKER_URL") || "https://zyvo-clipping.fly.dev", token = env("CLIP_WORKER_TOKEN");
  const ids = (env("CLIP_WORKER_MACHINES") || CLIP_MACHINES_DEFAULT).split(",").map((s) => s.trim()).filter((s) => /^[0-9a-f]{8,20}$/i.test(s));
  if (!ids.length) return await post(url, token);
  const [jobs, waiting] = await Promise.all([
    admin.from("clip_jobs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"]),
    admin.from("hub_videos").select("id", { count: "exact", head: true }).eq("template", template).in("preview", ["queued", "working"]),
  ]);
  const want = Math.min(ids.length, Math.floor(Number(env("CLIP_MAX_MACHINES"))) || 6, Math.max(1, (jobs.count ?? 0) + (waiting.count ?? 0)));
  await Promise.all(ids.slice(0, want).map((id) => post(url, token, id)));
}

// ---------- what the page sees ----------
const signed = async (bucket: string, path: string | null | undefined) => {
  if (!path) return null;
  if (isR2Path(path)) return R2 ? r2PublicUrl(R2, path) : null;
  const { data } = await admin.storage.from(bucket).createSignedUrl(path, 6 * 3600);
  return data?.signedUrl ?? null;
};
const FINISHED: Record<string, { cols: string; file: (r: any) => [string, string | null] }> = {
  scary_runs: { cols: "status, progress, video_path, series_id", file: (r) => ["scary-stories", r.video_path] },
  nw_jobs: { cols: "status, progress, video_path", file: (r) => ["nightmare-wheel", r.video_path] },
  clip_jobs: { cols: "status, progress, video_path", file: (r) => ["clipping", r.video_path] },
  blocky_worlds_runs: { cols: "status, pct, files", file: (r) => ["blocky-worlds-renders", r.files?.web ?? r.files?.final ?? null] },
};
async function view(v: any) {
  const out: any = {
    id: v.id, template: v.template, settings: v.settings, title: videoTitle(v.template, v.settings), priceKey: v.price_key,
    preview: v.preview, attempts: v.attempts, retry: v.preview === "failed" && v.attempts < 2 && v.finish === "none",
    refused: /REFUSED/.test(v.preview_error ?? ""), previewUrl: v.preview === "ready" ? await signed("creator-hub", v.preview_path) : null,
    wanted: Boolean(v.wanted_at), plan: v.wanted_plan, finish: v.finish, price: v.price, waiting: v.finish === "starting", at: v.created_at,
    charged: v.finish === "failed" ? Boolean(v.finish_id) : undefined,
  };
  if (v.finish_id && FINISHED[v.finish_table]) {
    const f = FINISHED[v.finish_table];
    const { data: job } = await admin.from(v.finish_table).select(f.cols).eq("id", v.finish_id).maybeSingle();
    out.jobId = v.finish_id;
    if (job) {
      out.progress = Number((job as any).progress ?? (job as any).pct ?? 0);
      if ((job as any).status === "done") { out.finish = "done"; out.videoUrl = await signed(...f.file(job)); }
    }
  }
  return out;
}
async function state(userId: string) {
  const [open, vs, prices, profile, gift, spent, setting, neverPaid] = await Promise.all([
    rpc("hub_for", { p_user: userId }),
    rows(admin.from("hub_videos").select("*").eq("user_id", userId).order("updated_at", { ascending: false })),
    rows(admin.from("tool_prices").select("tool_key, flat_credits").in("tool_key", [...HUB_PRICE_KEYS]).eq("active", true)),
    admin.from("profiles").select("credit_balance, plan_code").eq("id", userId).maybeSingle(),
    rows(admin.from("wheel_spins").select("id, wheel_prizes(id, status)").eq("user_id", userId).eq("source", "hub").limit(1)),
    rpc("hub_spent_today"), admin.from("hub_settings").select("daily_usd").eq("id", 1).maybeSingle(), rpc("clip_never_paid", { p_user: userId }),
  ]);
  const used = vs.find((v) => v.attempts > 0) ?? null, p: any = profile.data ?? {};
  const g: any = gift[0]?.wheel_prizes, prize = Array.isArray(g) ? g[0] : g;
  const left = !gift.length && (!used || (used.preview === "failed" && used.attempts < 2 && used.finish === "none"));
  return {
    open, videos: await Promise.all(vs.map(view)), prices: Object.fromEntries(prices.map((r) => [r.tool_key, Number(r.flat_credits)])),
    credits: Number(p.credit_balance ?? 0), plan: String(p.plan_code || "free").toLowerCase(), paid: neverPaid === false,
    previewLeft: left, previewOf: used?.template ?? null, full: Number(spent) + PREVIEW_RESERVE_USD > Number(setting.data?.daily_usd ?? 0),
    gift: prize ? { id: prize.id, status: prize.status } : null,
  };
}

// ---------- the prices ----------
let priceCache: { at: number; cents: Record<string, number>; currency: string } | null = null;
async function planCents() {
  if (priceCache && Date.now() - priceCache.at < 600_000) return priceCache;
  const got = await Promise.all(PLANS.map((p) => stripeGet(`prices/${PLAN_PRICE_IDS[p].monthly}`)));
  if (got.some((g: any) => !Number.isInteger(g?.unit_amount) || g.currency !== got[0].currency)) throw new Error("plan prices could not be read");
  return priceCache = { at: Date.now(), cents: Object.fromEntries(PLANS.map((p, i) => [p, got[i].unit_amount])), currency: got[0].currency };
}
async function offer(userId: string) {
  const [prices, profile, offers] = await Promise.all([
    planCents(), admin.from("profiles").select("plan_code").eq("id", userId).maybeSingle(),
    rows(admin.from("checkout_offers").select("*").eq("user_id", userId).gt("expires_at", iso()).order("granted_at", { ascending: false }).limit(1)),
  ]);
  let everPaid: boolean | null = null;
  if (offers[0]) try { everPaid = (await personNow(admin, stripeGet, userId))?.everPaid ?? null; } catch { /* unknown: no number is promised */ }
  return {
    currency: prices.currency,
    plans: Object.fromEntries(PLANS.map((plan) => [plan, { credits: PLAN_CREDITS[plan], full: prices.cents[plan], pay: payToday({ plan, cents: prices.cents[plan], planCode: (profile.data as any)?.plan_code, everPaid, offer: offers[0] ?? null }) }])),
  };
}

// ---------- after the payment ----------
async function finishOne(v: any) {
  if (v.template === "in-this-town") return await finishTown(v);
  try {
    const r = await rpc("hub_finish", { p_video: v.id });
    if (r?.finish === "making") await wake(v.template);
    return r?.finish;
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    if (/NOT_PAID|PREVIEW_RUNNING|INSUFFICIENT_CREDITS/.test(m)) return "none";
    // another video of theirs is being made: that one first
    const busy = /ONE_AT_A_TIME|BUSY/.test(m), tries = v.tries + (busy ? 0 : 1);
    if (!busy) console.error("[hub-api] finish", v.id, m);
    const failed = tries >= START_TRIES;
    await admin.from("hub_videos").update({ tries, next_try_at: iso(Date.now() + (busy ? 60_000 : waitMs(tries))), ...(failed ? { finish: "failed", finish_error: "START", finished_at: iso() } : {}), updated_at: iso() }).eq("id", v.id).eq("finish", "none");
    return failed ? "failed" : "none";
  }
}
async function townCall(userId: string, body: Record<string, unknown>) {
  const anon = env("SUPABASE_ANON_KEY");
  const res = await fetch(`${env("SUPABASE_URL")}/functions/v1/blocky-worlds-api`, {
    method: "POST", signal: AbortSignal.timeout(140_000), body: JSON.stringify(body),
    headers: { "content-type": "application/json", apikey: anon, authorization: `Bearer ${anon}`, [INTERNAL_HEADERS.secret]: env("ZYVO_MCP_INTERNAL_SECRET"), [INTERNAL_HEADERS.user]: userId },
  });
  const d: any = await res.json().catch(() => ({}));
  if (!res.ok || d?.error) throw Object.assign(new Error(String(d?.error ?? res.status)), { code: String(d?.code ?? "SERVER") });
  return d;
}
async function finishTown(v: any) {
  const t = await rpc("hub_town_take", { p_video: v.id }); // one at a time, whoever asks
  if (!t?.id) return v.finish;
  const r: any = await townStep(t, {
    call: (body: Record<string, unknown>) => townCall(t.user_id, body),
    runOf: async (draftId: string) => (await rows(admin.from("blocky_worlds_runs").select("id, credits_charged").eq("user_id", t.user_id).eq("draft_id", draftId).neq("status", "failed").order("created_at", { ascending: false }).limit(1)))[0] ?? null,
    keep: async (step: unknown) => { const { error } = await admin.from("hub_videos").update({ step, updated_at: iso() }).eq("id", t.id); if (error) throw new Error(error.message); },
  });
  if (r.started) { await rpc("hub_town_started", { p_video: t.id, p_run: r.started.id, p_price: r.started.price }); return "making"; }
  console.warn("[hub-api] town", t.id, r.failed ?? r.why, "try", t.tries);
  await admin.from("hub_videos").update(r.failed ? { finish: "failed", finish_error: `TOWN_${r.failed}`, finished_at: iso(), next_try_at: null, updated_at: iso() } : { next_try_at: iso(Date.now() + r.retry), updated_at: iso() }).eq("id", t.id).eq("finish", "starting");
  return r.failed ? "failed" : "starting";
}

/** it failed: they are told once, by email (the page and Library say it too) */
async function tell(v: any) {
  const name = hubTemplate(v.template)?.name ?? "Zyvo";
  const { data } = await admin.auth.admin.getUserById(v.user_id);
  const to = data?.user?.email, told = () => admin.from("hub_videos").update({ told_at: iso() }).eq("id", v.id);
  if (!to) return void (await told());
  const claim = await claimEmail(admin, to, `hub_failed:${v.id}`, "account");
  if (!claim.ok) { if (FINAL_REASONS.has(claim.reason)) await told(); return; }
  const back = v.finish_id ? `The ${v.price} credits it took are back on your account.` : "No credits were taken for it.";
  const lines = [`Something went wrong on our side while we were making your ${name} video, so it could not be finished.`, back, "Your plan and your other credits are untouched. You can make the video again whenever you like."];
  const link = `${APP_URL}/welcome/create/video?t=${v.template}`;
  const sent = await sendClaimedEmail(admin, {
    claimId: claim.id, to, userId: v.user_id, from: WELCOME_SENDER, subject: "Your video could not be finished", why: "You asked Zyvo to finish this video.", plain: true,
    render: (footer: any) => ({
      html: `<div style="font:400 15px/1.6 Arial,sans-serif;color:#1c1c1f;max-width:520px;margin:0 auto;padding:24px">${lines.map((l) => `<p style="margin:0 0 14px">${l}</p>`).join("")}<p style="margin:0 0 14px"><a href="${link}" style="color:#1c1c1f">Open it in Zyvo</a></p>${footer.html}</div>`,
      text: `${lines.join("\n\n")}\n\nOpen it in Zyvo: ${link}\n\n${footer.text}`,
    }),
  });
  if (sent) await told();
}

async function tick() {
  const failedPreviews = await rpc("hub_sweep");
  const due = await rows(admin.rpc("hub_due", {}));
  // In This Town writes for a minute or two: side by side, never in each other's way
  const done = await Promise.all(due.map((v) => finishOne(v).catch((e) => { console.error("[hub-api] due", v.id, String(e?.message ?? e)); return "error"; })));
  const followed = await rpc("hub_follow");
  for (const v of await rows(admin.from("hub_videos").select("*").eq("finish", "failed").is("told_at", null).gt("finished_at", iso(Date.now() - 3 * 86400000)).limit(20))) {
    try { await tell(v); } catch (e) { console.error("[hub-api] tell", v.id, String((e as Error)?.message ?? e)); }
  }
  // someone is waiting and the first wake got lost
  const waiting = await rows(admin.from("hub_videos").select("template, preview, finish").or("preview.eq.queued,finish.eq.making").limit(200));
  for (const t of new Set(waiting.map((v) => v.template))) await wake(t as string);
  return { failedPreviews, due: done, followed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  try {
    const body: any = await req.json().catch(() => ({}));
    const secret = env("OPS_HEALTH_SECRET");
    if (body?.action === "tick") {
      if (!secret || req.headers.get("x-ops-secret") !== secret) return err(req, "NOT_FOUND", 404);
      const work = later(tick());
      return ok(req, (await Promise.race([work, new Promise((r) => setTimeout(() => r({ running: true }), 50_000))])) ?? { error: true });
    }
    const u = await requireUser(req);
    if (!u?.user) return err(req, "Please sign in again.", 401, { code: "SIGN_IN" });
    const userId = u.user.id, action = String(body?.action ?? "");
    const template = body?.template == null ? null : hubTemplate(String(body.template))?.id ?? null;
    const need = () => { if (!template) throw new HubError("BAD_INPUT", "Pick a template from the list."); return template; };

    if (action === "state") return ok(req, await state(userId));
    if (action === "offer") return ok(req, await offer(userId));
    if (action === "not_now") { await rpc("hub_want", { p_user: userId, p_template: null, p_plan: null }); return ok(req, { ok: true }); }

    if (action === "save" || action === "preview") {
      const t = need(), c = checkedJob(t, body.settings, userId);
      if (!(await rpc("hub_price", { p_key: c.priceKey }))) throw new HubError("PRICE", "This template is not available right now.", 503);
      const mine = await rows(admin.from("hub_videos").select("id").eq("user_id", userId).limit(1));
      if (!mine.length && !(await rpc("hub_for", { p_user: userId }))) throw new HubError("HUB_CLOSED", "This page is not open for your account.", 403);
      if (action === "save") return ok(req, { video: await view(await rpc("hub_save", { p_user: userId, p_template: t, p_settings: c.settings, p_job: c.job, p_price_key: c.priceKey })) });
      if (!hubTemplate(t)?.preview) throw new HubError("NO_PREVIEW", "This template has no preview.");
      const r = await rpc("hub_start_preview", { p_user: userId, p_template: t, p_settings: c.settings, p_job: c.job, p_price_key: c.priceKey, p_reserve: PREVIEW_RESERVE_USD });
      if (r.result === "started" || (r.result === "same" && r.video.preview === "queued")) later(wake(t));
      if (r.alert) later(alertOnce(admin, `hub-previews-80-${iso().slice(0, 10)}`, 20 * 3600, `Creator hub: free previews at $${Number(r.spent).toFixed(2)} of $${Number(r.daily).toFixed(2)} today`,
        `The free 5-second previews have used 80% of today's money. When it is used up, new people are offered one free Reddit Story instead.\n\nTo allow more, run in the SQL editor: select public.hub_set_daily_usd(10);\nIt starts at zero again at midnight, Finnish time.`));
      return ok(req, { result: r.result, video: r.video ? await view(r.video) : null });
    }
    if (action === "want" || action === "finish") {
      const t = need(), plan = PLANS.includes(body.plan) ? body.plan : null;
      await rpc("hub_want", { p_user: userId, p_template: t, p_plan: plan });
      const [v] = await rows(admin.from("hub_videos").select("*").eq("user_id", userId).eq("template", t).limit(1));
      if (!v) throw new HubError("NOT_FOUND", "We could not find that video.", 404);
      if (action === "want") return ok(req, { ok: true });
      const [due] = await rows(admin.rpc("hub_due", { p_user: userId }));
      if (due) { if (t === "in-this-town") later(finishOne(due)); else await finishOne(due); }
      return ok(req, await state(userId));
    }
    if (action === "gift") {
      try { const p = await rpc("hub_gift_reddit", { p_user: userId, p_reserve: PREVIEW_RESERVE_USD }); return ok(req, { gift: { id: p.id, status: p.status } }); }
      catch (e) {
        if (/NOT_FULL/.test(String(e))) throw new HubError("NOT_FULL", "There is room for your free preview again.", 409);
        if (/PREVIEW_USED|HUB_CLOSED/.test(String(e))) throw new HubError("NOT_AVAILABLE", "The free story is not available for this account.", 409);
        throw e;
      }
    }
    return err(req, "UNKNOWN_ACTION", 400);
  } catch (e) {
    if (e instanceof HubError) return err(req, e.message, (e as any).status, { code: (e as any).code });
    const m = String((e as Error)?.message ?? e);
    if (/HUB_CLOSED/.test(m)) return err(req, "This page is not open for your account.", 403, { code: "HUB_CLOSED" });
    console.error("[hub-api]", m);
    return err(req, "Something went wrong on our side. Please try again.", 500, { code: "SERVER" });
  }
});
