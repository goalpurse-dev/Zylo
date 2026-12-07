// deno-lint-ignore-file no-explicit-any
// CLIPPING STUDIO API (owner 2026-12-07). OWNER-ONLY: only accounts CLIPPING_ACCESS lets in (owner = the Blocky owner
// list + STUDIO_V2_TESTERS, the default | all | off); everyone else gets a 404 before anything is read or written.
// Actions (the page's src/lib/clippingApi.js; the laptop's scripts/clipping/localServer.mjs answers the same ones):
//   price                      -> { prices: { 15, 30, 60, 90, moments }, balance, buy_url }   (tool_prices clipping:*)
//   upload_url { name, size, type } -> { uploadId, signedUrl }  (a signed upload into clipping/<user>/uploads/<id>/)
//   analyze { uploadId, findMoments, length, hint } -> job  (facecam box + preview free; best moments charged)
//   render { template, options, uploadId?, analyzeId?, box?, start?, seconds?, story? } -> job (charged at start)
//   doctext { uploadId }       -> { text }  (a PDF / Word / text file read on the worker; waits up to ~50 s)
//   status { id } | list       -> job(s) with signed links (preview, video); internal cost never leaves the server
// A job that fails is refunded by the clip_jobs trigger. The worker (Fly app zyvo-clipping) is woken with
// CLIP_WORKER_TOKEN at CLIP_WORKER_URL. Money guard: this month's logged machine dollars stay under
// CLIP_FLY_MONTHLY_USD (default $10; owner jobs always run). Deploy with verify_jwt on.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, ok, err } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { blockyOwners } from "../_shared/blockyWorlds/gate.js";
import { studioV2Allowed, studioV2Testers } from "../_shared/studioV2/access.js";
import { CLIP_DOC_TYPES, CLIP_LENGTHS, CLIP_UPLOAD, CLIP_STORY_MAX, clippingTemplate } from "../_shared/clipping/config.js";
import { renderParams } from "../_shared/clipping/requests.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OWNERS = blockyOwners(Deno.env.get("BLOCKY_WORLDS_OWNER_EMAILS")).map((e: string) => e.toLowerCase());
const TESTERS = studioV2Testers(Deno.env.get("STUDIO_V2_TESTERS"));
const WORKER_URL = Deno.env.get("CLIP_WORKER_URL") ?? "https://zyvo-clipping.fly.dev";
const BUCKET = "clipping";
const UUID = /^[0-9a-f-]{36}$/i;
const ANALYZE_PER_DAY = 30;

async function wake() {
  try { return (await fetch(`${WORKER_URL}/wake`, { method: "POST", headers: { authorization: `Bearer ${Deno.env.get("CLIP_WORKER_TOKEN") ?? ""}` } })).status; }
  catch (e) { return String((e as Error)?.message ?? e); }
}
async function prices() {
  const { data, error } = await admin.from("tool_prices").select("tool_key, flat_credits, active").like("tool_key", "clipping:%");
  if (error) throw new Error(error.message);
  const p: Record<string, number> = {};
  for (const r of data ?? []) if (r.active !== false && r.flat_credits != null) p[String(r.tool_key).split(":")[1]] = Number(r.flat_credits);
  if (!CLIP_LENGTHS.every((l) => p[String(l)] > 0) || !(p.moments >= 0)) throw new Error("PRICE_MISSING");
  return p;
}
async function balanceOf(userId: string) {
  const { data } = await admin.from("profiles").select("credit_balance").eq("id", userId).maybeSingle();
  return Number(data?.credit_balance ?? 0);
}
const short = (req: Request, what: string, price: number, balance: number) =>
  err(req, `${what} costs ${price} credits and you have ${balance}.`, 402, { code: "INSUFFICIENT_CREDITS", price, balance, buy_url: "/billing" });
const sqlError = (e: { message?: string } | null) => String(e?.message ?? "");
const fail = (req: Request, code: string, status = 400) => err(req, code, status, { code });

async function sign(path: string | null | undefined) {
  if (!path) return null;
  const { data } = await admin.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 6);
  return data?.signedUrl ?? null;
}
async function view(job: any) {
  if (!job) return null;
  const { cost: _cost, worker: _w, ...rest } = job; // internal cost stays on the server
  return { ...rest, preview_url: await sign(job.preview_path), video_url: await sign(job.video_path) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  try {
    const u = await requireUser(req);
    if (!u?.user) return fail(req, "SIGN_IN", 401);
    const allowed = studioV2Allowed({ mode: Deno.env.get("CLIPPING_ACCESS") ?? "owner", user: u.user, owners: OWNERS, testers: TESTERS });
    if (!allowed) return fail(req, "NOT_FOUND", 404);
    const userId = u.user.id;
    const isOwner = OWNERS.includes(String(u.user.email ?? "").toLowerCase());
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const own = async (id: string) => (UUID.test(id) ? (await admin.from("clip_jobs").select("*").eq("id", id).eq("user_id", userId).maybeSingle()).data : null);
    const ownUpload = async (id: string) => (UUID.test(String(id ?? "")) ? (await admin.from("clip_uploads").select("*").eq("id", id).eq("user_id", userId).maybeSingle()).data : null);
    const guard = async () => {
      const cap = Number(Deno.env.get("CLIP_FLY_MONTHLY_USD") ?? "10");
      const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
      const { data } = await admin.from("clip_jobs").select("cost").gte("created_at", monthStart).limit(10000);
      const usd = (data ?? []).reduce((a: number, r: any) => a + Number(r.cost?.machineUsd ?? 0), 0);
      return usd < cap || isOwner;
    };
    const start = async (kind: string, params: any, credits: number, what: string, watermark = false) => {
      if (!(await guard())) return fail(req, "BUSY_TRY_LATER", 503);
      if (credits > 0) { const b = await balanceOf(userId); if (b < credits) return short(req, what, credits, b); }
      const { data, error } = await admin.rpc("clip_start", { p_user: userId, p_kind: kind, p_params: params, p_credits: credits, p_watermark: watermark });
      if (error) {
        if (/ONE_AT_A_TIME/.test(sqlError(error))) return fail(req, "ONE_AT_A_TIME", 409);
        if (/INSUFFICIENT|credit/i.test(sqlError(error))) return short(req, what, credits, await balanceOf(userId));
        throw new Error(sqlError(error));
      }
      return ok(req, { job: await view(data), charged: credits, balance: await balanceOf(userId), wake: await wake() });
    };

    if (action === "access") return ok(req, { clipping: true });
    if (action === "price") return ok(req, { prices: await prices(), balance: await balanceOf(userId), buy_url: "/billing" });

    if (action === "upload_url") {
      const name = String(body.name ?? "").slice(0, 200);
      const ext = String(name.split(".").pop() ?? "").toLowerCase();
      const video = CLIP_UPLOAD.exts.includes(ext), doc = CLIP_DOC_TYPES.exts.includes(ext);
      if (!video && !doc) return fail(req, "BAD_FILE_TYPE");
      if (Number(body.size) > (video ? CLIP_UPLOAD.maxBytes : CLIP_DOC_TYPES.maxBytes)) return fail(req, "FILE_TOO_BIG", 413);
      const id = crypto.randomUUID();
      const path = `${userId}/uploads/${id}/source.${ext}`;
      const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw new Error(error.message);
      await admin.from("clip_uploads").insert({ id, user_id: userId, path, name, bytes: Number(body.size) || null, kind: video ? "video" : "doc" });
      return ok(req, { uploadId: id, signedUrl: data.signedUrl });
    }

    if (action === "analyze") {
      const up = await ownUpload(body.uploadId);
      if (!up || up.kind !== "video") return fail(req, "NO_UPLOAD", 404);
      const since = new Date(Date.now() - 86_400_000).toISOString();
      const { count } = await admin.from("clip_jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "analyze").gte("created_at", since);
      if ((count ?? 0) >= ANALYZE_PER_DAY && !isOwner) return fail(req, "BUSY_TRY_LATER", 429);
      const findMoments = body.findMoments === true;
      const credits = findMoments ? (await prices()).moments : 0;
      const params = { uploadId: up.id, path: up.path, findMoments, length: CLIP_LENGTHS.includes(Number(body.length)) ? Number(body.length) : 30, hint: String(body.hint ?? "").replace(/[<>]/g, "").slice(0, 200) };
      return await start("analyze", params, credits, "Finding the best moments");
    }

    if (action === "render") {
      const t = clippingTemplate(body.template);
      if (!t) return fail(req, "UNKNOWN_TEMPLATE");
      let analysis = null, up = null;
      if (t.kind === "streamer") {
        up = await ownUpload(body.uploadId);
        if (!up || up.kind !== "video") return fail(req, "NO_UPLOAD", 404);
        const an = await own(String(body.analyzeId ?? ""));
        analysis = an?.kind === "analyze" && an.status === "done" && an.params?.uploadId === up.id ? an.result : null;
      }
      let params: any;
      try { params = renderParams(body, analysis); } catch (e) { return fail(req, (e as Error).message, (e as any).status ?? 400); }
      if (up) params.path = up.path;
      const credits = (await prices())[String(params.options.length)];
      // never-paid accounts get the small top-left Zyvo badge (the same rule as the free Scary Stories episode)
      const { data: neverPaid } = await admin.rpc("clip_never_paid", { p_user: userId });
      return await start("render", params, credits, `A ${params.options.length} s ${t.name} video`, neverPaid === true);
    }

    if (action === "doctext") {
      const up = await ownUpload(body.uploadId);
      if (!up || up.kind !== "doc") return fail(req, "NO_UPLOAD", 404);
      const r = await start("doctext", { uploadId: up.id, path: up.path }, 0, "Reading the file");
      const started = await r.clone().json().catch(() => null);
      const id = started?.job?.id;
      if (!id) return r;
      for (let i = 0; i < 25; i++) {
        await new Promise((s) => setTimeout(s, 2000));
        const j = await own(id);
        if (j?.status === "done") return ok(req, { text: String(j.result?.text ?? "").slice(0, CLIP_STORY_MAX) });
        if (j?.status === "failed") return fail(req, "DOC_UNREADABLE", 422);
      }
      return fail(req, "BUSY_TRY_LATER", 503);
    }

    if (action === "status") {
      await admin.rpc("clip_sweep");
      return ok(req, { job: await view(await own(String(body.id ?? ""))) });
    }
    if (action === "list") {
      const { data } = await admin.from("clip_jobs").select("*").eq("user_id", userId).eq("kind", "render").order("created_at", { ascending: false }).limit(20);
      return ok(req, { jobs: await Promise.all((data ?? []).map(view)) });
    }
    return fail(req, "UNKNOWN_ACTION");
  } catch (e) {
    return err(req, String((e as Error)?.message ?? e).slice(0, 300), 500);
  }
});
