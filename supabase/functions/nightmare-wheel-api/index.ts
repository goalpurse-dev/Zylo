// NIGHTMARE WHEEL API (owner 2026-12-05 round 5): Maestro's /nightmare-wheel jobs on Fly. OWNER-ONLY: only accounts
// NIGHTMARE_WHEEL_ACCESS lets in (owner = the Blocky owner list + STUDIO_V2_TESTERS, the default | all | off); everyone
// else gets a 404 before anything is read or written. (round 7) Charged: the price at start (tool_prices
// nightmare-wheel:60|90|120), the fix round at final (nightmare-wheel:fix, only with fixes); failed = refunded (trigger).
//          price -> { prices, balance, buy_url, free: { eligible, left, length } }
// (owner 2026-12-07) FREE FIRST SHORT: an existing account's first 60 s short is free (nw_free_state / nw_start_free:
// once per account ever, the first 300 in total; a failed free short gives it back). After that, the normal price.
// Actions: start { nightmare, savior, room, length, situation } (narrator always Kokoro) -> job (step 1: script + stills)
//          status { id } -> the job + signed links (stills, sheet, video)
//          final { id, fixes } -> step 2 (fixes + final render)
//          list -> the last 20 jobs
// The worker (Fly app zyvo-nightmare-wheel) is woken with NW_WORKER_TOKEN at NW_WORKER_URL. Deploy with verify_jwt on.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, ok, err } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { blockyOwners } from "../_shared/blockyWorlds/gate.js";
import { studioV2Allowed, studioV2Testers } from "../_shared/studioV2/access.js";
import { NW_HIDDEN } from "../_shared/director/styles.js";
import { PrizeError, attachPrize, releasePrize, takePrize } from "../_shared/wheel/prize.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OWNERS = blockyOwners(Deno.env.get("BLOCKY_WORLDS_OWNER_EMAILS")).map((e: string) => e.toLowerCase());
const TESTERS = [...studioV2Testers(Deno.env.get("STUDIO_V2_TESTERS")), ...studioV2Testers(Deno.env.get("NIGHTMARE_WHEEL_TESTERS"))]; // (round 8) + a Nightmare-Wheel-only test account, normally empty
const WORKER_URL = Deno.env.get("NW_WORKER_URL") ?? "https://zyvo-nightmare-wheel.fly.dev";
const BUCKET = "nightmare-wheel";
const LENGTHS = [60, 90, 120];
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[<>]/g, "").trim().slice(0, n);

async function wake() {
  try {
    const r = await fetch(`${WORKER_URL}/wake`, { method: "POST", headers: { authorization: `Bearer ${Deno.env.get("NW_WORKER_TOKEN") ?? ""}` } });
    return r.status;
  } catch (e) { return String((e as Error)?.message ?? e); }
}
// (round 7) prices from tool_prices (the same table as every other tool): nightmare-wheel:60|90|120 and :fix
async function prices() {
  const { data, error } = await admin.from("tool_prices").select("tool_key, flat_credits, active").like("tool_key", "nightmare-wheel:%");
  if (error) throw new Error(error.message);
  const p: Record<string, number> = {};
  for (const r of data ?? []) if (r.active !== false && r.flat_credits != null) p[String(r.tool_key).split(":")[1]] = Number(r.flat_credits);
  if (!LENGTHS.every((l) => p[String(l)] > 0) || !(p.fix > 0)) throw new Error("PRICE_MISSING");
  return { 60: p["60"], 90: p["90"], 120: p["120"], fix: p.fix };
}
async function balanceOf(userId: string) {
  const { data } = await admin.from("profiles").select("credit_balance").eq("id", userId).maybeSingle();
  return Number(data?.credit_balance ?? 0);
}
const short = (req: Request, what: string, price: number, balance: number) =>
  err(req, `${what} costs ${price} credits and you have ${balance}.`, 402, { code: "INSUFFICIENT_CREDITS", price, balance, buy_url: "/billing" });
const sqlError = (e: { message?: string } | null) => String(e?.message ?? "");
async function freeState(userId: string) {
  const { data, error } = await admin.rpc("nw_free_state", { p_user: userId });
  if (error || !data) return { eligible: false, left: 0, length: 60 };
  return { eligible: data.eligible === true, left: Number(data.left ?? 0), length: 60 };
}

async function sign(path: string | null | undefined) {
  if (!path) return null;
  const { data } = await admin.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 6);
  return data?.signedUrl ?? null;
}
async function view(job: any) {
  if (!job) return null;
  const stills = await Promise.all((job.stills ?? []).map(async (s: any) => ({ scene: s.scene, say: s.say, url: await sign(s.path) })));
  const { cost: _cost, ...rest } = job; // internal cost stays on the server
  return { ...rest, stills, sheet_url: await sign(job.sheet_path), video_url: await sign(job.video_path) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  try {
    const u = await requireUser(req);
    if (!u?.user) return err(req, "SIGN_IN", 401);
    const allowed = studioV2Allowed({ mode: Deno.env.get("NIGHTMARE_WHEEL_ACCESS") ?? "owner", user: u.user, owners: OWNERS, testers: TESTERS });
    if (!allowed) return err(req, "NOT_FOUND", 404);
    const userId = u.user.id;
    const body = await req.json().catch(() => ({}));
    const own = async (id: string) => (await admin.from("nw_jobs").select("*").eq("id", id).eq("user_id", userId).maybeSingle()).data;

    if (body?.action === "start") {
      let length = LENGTHS.includes(Number(body.length)) ? Number(body.length) : 60;
      const params = {
        nightmare: clean(body.nightmare || "spin", 40), savior: clean(body.savior || "spin", 40), room: clean(body.room || "auto", 40),
        length, situation: clean(body.situation, 400) || null, narrator: "kokoro", // (round 6, owner) the only story narrator
        hidden: NW_HIDDEN, // (round 10) switched-off characters: never spun, never in the reels
      };
      // (round 10) a switched-off character picked by hand (or by an old Maestro answer): refused before any charge
      if (NW_HIDDEN.includes(params.nightmare) || NW_HIDDEN.includes(params.savior)) return err(req, "NOT_AVAILABLE", 400);
      // one running job per account at a time (checked again inside nw_start)
      const { count } = await admin.from("nw_jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).in("status", ["queued_stills", "writing", "queued_final", "rendering"]);
      if ((count ?? 0) > 0) return err(req, "ONE_AT_A_TIME", 409);
      // (owner 2026-12-09) a wheel prize (REWARDS_ACCESS): one free video at the prize's length (60 s), nothing charged;
      // it follows the job (done = used, failed = back in the inbox) and never uses the free first short
      let prize: any = null;
      if (body.prizeId) {
        try { prize = await takePrize(admin, { user: u.user, owners: OWNERS, testers: TESTERS, prizeId: body.prizeId, template: "nightmare-wheel" }); }
        catch (e) { if (e instanceof PrizeError) return err(req, e.code, e.status, { code: e.code, message: e.message }); throw e; }
        length = prize.length_sec;
        params.length = length;
      }
      const price = prize ? 0 : (await prices())[length as 60 | 90 | 120];
      // (owner 2026-12-07) the free first short: 60 s, once per account, the first 300 in total
      const free = !prize && length === 60 && (await freeState(userId)).eligible;
      const balance = await balanceOf(userId);
      if (!free && balance < price) { await releasePrize(admin, prize); return short(req, `A ${length} s Nightmare Wheel video`, price, balance); }
      // (round 6) Fly money guard: this month's machine dollars (logged on every job) stay under NW_FLY_MONTHLY_USD
      // (default $10 of the $40/month Fly budget); over it, new jobs wait until next month (owner jobs always run)
      const cap = Number(Deno.env.get("NW_FLY_MONTHLY_USD") ?? "10");
      const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
      const { data: spent } = await admin.from("nw_jobs").select("cost").gte("created_at", monthStart).limit(5000);
      const flyUsd = (spent ?? []).reduce((a: number, r: { cost?: Record<string, number> }) => a + Number(r.cost?.stillsServer ?? 0) + Number(r.cost?.finalServer ?? 0), 0);
      const isOwner = OWNERS.includes(String(u.user.email ?? "").toLowerCase());
      if (flyUsd >= cap && !isOwner) { await releasePrize(admin, prize); return err(req, "BUSY_TRY_LATER", 503); }
      // charged here (deduct_credits refuses a short balance); a failed job is refunded by the nw_jobs trigger
      if (free) {
        // (owner 2026-12-07) a free short gets a premade story from the pool (no writer call): the one that fits the
        // picks and the idea best, else a random one; the worker renders it as written. Empty pool = the normal writer.
        const pick = await admin.rpc("nw_pool_pick", { p_nightmare: params.nightmare === "spin" ? null : params.nightmare, p_savior: params.savior === "spin" ? null : params.savior, p_situation: params.situation, p_hidden: NW_HIDDEN });
        const story = Array.isArray(pick.data) ? pick.data[0] : null;
        const freeParams = story ? { ...params, nightmare: story.nightmare, savior: story.savior, room: story.room, situation: story.situation, premade: story.id } : params;
        const f = await admin.rpc("nw_start_free", { p_user: userId, p_params: freeParams });
        if (!f.error && story) await admin.rpc("nw_pool_used", { p_id: story.id });
        if (!f.error) return ok(req, { job: await view(f.data), charged: 0, free: true, premade: Boolean(story), balance: await balanceOf(userId), wake: await wake() });
        if (/ONE_AT_A_TIME/.test(sqlError(f.error))) return err(req, "ONE_AT_A_TIME", 409);
        if (!/FREE_NOT_AVAILABLE|FREE_ONLY_60/.test(sqlError(f.error))) throw new Error(sqlError(f.error));
        // the last free one went to someone else a moment ago: the normal price
        if (balance < price) return short(req, `A ${length} s Nightmare Wheel video`, price, balance);
      }
      const { data, error } = await admin.rpc("nw_start", { p_user: userId, p_params: prize ? { ...params, prizeId: prize.id } : params, p_credits: price });
      if (error) await releasePrize(admin, prize);
      else await attachPrize(admin, prize, "nw_jobs", data.id);
      if (error) {
        if (/ONE_AT_A_TIME/.test(sqlError(error))) return err(req, "ONE_AT_A_TIME", 409);
        if (/INSUFFICIENT|credit/i.test(sqlError(error))) return short(req, `A ${length} s Nightmare Wheel video`, price, await balanceOf(userId));
        throw new Error(sqlError(error));
      }
      return ok(req, { job: await view(data), charged: price, balance: await balanceOf(userId), wake: await wake() });
    }
    if (body?.action === "price") {
      return ok(req, { prices: await prices(), balance: await balanceOf(userId), buy_url: "/billing", free: await freeState(userId) });
    }
    if (body?.action === "final") {
      const job = await own(String(body.id ?? ""));
      if (!job) return err(req, "NO_JOB", 404);
      if (job.status !== "review") return err(req, "NOT_IN_REVIEW", 409);
      const fixes: Record<string, string> = {};
      for (const [k, v] of Object.entries(body.fixes ?? {})) { const t = clean(v, 300); if (t && /^\d+$/.test(k)) fixes[k] = t; }
      // (round 7) the "let AI fix it" round costs extra, only when fixes were written
      const fixPrice = Object.keys(fixes).length ? (await prices()).fix : 0;
      if (fixPrice > 0) { const balance = await balanceOf(userId); if (balance < fixPrice) return short(req, "The fix round", fixPrice, balance); }
      const { data, error } = await admin.rpc("nw_final", { p_job: job.id, p_user: userId, p_fixes: fixes, p_credits: fixPrice });
      if (error) {
        if (/NOT_IN_REVIEW/.test(sqlError(error))) return err(req, "NOT_IN_REVIEW", 409);
        if (/INSUFFICIENT|credit/i.test(sqlError(error))) return short(req, "The fix round", fixPrice, await balanceOf(userId));
        throw new Error(sqlError(error));
      }
      return ok(req, { job: await view(data), charged: fixPrice, balance: await balanceOf(userId), wake: await wake() });
    }
    if (body?.action === "status") {
      await admin.rpc("nw_sweep");
      return ok(req, { job: await view(await own(String(body.id ?? ""))) });
    }
    if (body?.action === "list") {
      const { data } = await admin.from("nw_jobs").select("id, status, progress, params, pick, created_at, updated_at, duration_sec, error").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
      return ok(req, { jobs: data ?? [] });
    }
    return err(req, "UNKNOWN_ACTION", 400);
  } catch (e) {
    return err(req, String((e as Error)?.message ?? e).slice(0, 300), 500);
  }
});
