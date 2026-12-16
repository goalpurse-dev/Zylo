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
// v2 (owner 2026-12-07):
//   analyze { url }            -> job: a Twitch / Kick / Drive / Dropbox link's length + title (the worker reads it; no YouTube)
//   find { analyzeId, range?, prompt?, length?, captionsLang? } -> job: the AI clip finder (5 credits per started 30 min;
//                                 the first search of a never-paid account is free on up to 30 min, CLIP_FREE_FINDS_PER_DAY cap)
//   finds { kinds? }           -> the account's searches (folders of ranked clips, signed links); kinds (owner 2026-12-09):
//                                 any of find | render | export (default find) = every Clipping video for the home + Library
//   shorten { mode, title, body, answers, seconds } -> { body, answers, left }: "Shorten to fit", one Haiku call, free,
//                                 SHORTEN_PER_DAY per account (owners unlimited), logged in clip_writes (mode 'shorten')
//   export { findId, clipId, spec } -> job: one clip rendered from the editor's spec (priced by its length)
//   worker_done { id }         -> (the worker, with CLIP_WORKER_TOKEN) emails the user that their clips are ready
// round 6 (owner 2026-12-09), Reddit Story inputs:
//   reddit_import { url }      -> { post: { title, body, answers, subreddit } }: ONE request to that one public post
//                                 (no crawling, free); a blocked / failed read is REDDIT_LINK_FAILED (422)
//   reddit_write { idea, mode, length } -> { title, body, answers, left }: one Claude Haiku call (~$0.002), free for
//                                 the user, REDDIT_WRITES_PER_DAY per account (owners unlimited), logged in clip_writes
//   upload_url also takes a voiceover (mp3 / wav / m4a -> kind 'audio'); render's options.voiceUpload -> params.voicePath
// A job that fails is refunded by the clip_jobs trigger. The worker (Fly app zyvo-clipping) is woken with
// CLIP_WORKER_TOKEN at CLIP_WORKER_URL. Money guard: this month's logged machine dollars stay under
// CLIP_FLY_MONTHLY_USD (default $10; owner jobs always run). Deploy with verify_jwt on.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, ok, err } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { blockyOwners } from "../_shared/blockyWorlds/gate.js";
import { studioV2Allowed, studioV2Testers } from "../_shared/studioV2/access.js";
import { CLIP_AUDIO, CLIP_DOC_TYPES, CLIP_FIND, CLIP_LENGTHS, CLIP_MEDIA, CLIP_UPLOAD, CLIP_STORY_MAX, CLIP_STORY_PRICES, clipPriceFor, clippingTemplate, isStoryV2, isGeminiVoice, defaultClipOptions } from "../_shared/clipping/config.js";
import { geminiForUser } from "../_shared/voice/access.js";
import { importRedditPost } from "../_shared/clipping/redditImport.js";
import { writeRequest, readWrite, REDDIT_IDEA_MAX, REDDIT_WRITES_PER_DAY, shortenToFit, SHORTEN_PER_DAY } from "../_shared/clipping/redditWrite.js";
import Anthropic from "npm:@anthropic-ai/sdk@1.14.0";
import { POST_TEXTS_PER_DAY, basicPostTexts, cleanSavedTexts, postTextsRequest, readPostTexts } from "../_shared/clipping/postTexts.js";
import { renderParams, findParams, exportParams, linkKind } from "../_shared/clipping/requests.js";
import { mediaHostOk } from "../_shared/clipping/spec.js";
import { r2Config, r2Presign, r2PublicUrl, isR2Path, clipKey, isOwnClipUpload, R2_PREFIX } from "../_shared/clipping/r2.js";
import { EDITOR_SOURCE_DAYS } from "../_shared/storageCleanup/rules.js";
import { claimEmail, sendClaimedEmail } from "../_shared/userEmail.ts";
import { APP_URL } from "../_shared/emailRules.js";
import { PrizeError, attachPrize, releasePrize, takePrize } from "../_shared/wheel/prize.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OWNERS = blockyOwners(Deno.env.get("BLOCKY_WORLDS_OWNER_EMAILS")).map((e: string) => e.toLowerCase());
const TESTERS = studioV2Testers(Deno.env.get("STUDIO_V2_TESTERS"));
const WORKER_URL = Deno.env.get("CLIP_WORKER_URL") ?? "https://zyvo-clipping.fly.dev";
const BUCKET = "clipping";
// (owner 2026-12-16) new Clipping files live in Cloudflare R2 (stored as "r2:<key>", public at media.tryzyvo.com); old
// paths stay in the private Supabase bucket (signed links) until the daily cleanup removes them. CLIP_STORAGE=supabase = old way.
const R2 = Deno.env.get("CLIP_STORAGE") === "supabase" ? null : r2Config((k: string) => Deno.env.get(k));
/** the editor copy of a clip is temporary: gone after EDITOR_SOURCE_DAYS (or once the cleanup marked it) */
const editingExpired = (job: any) => !!job?.source_expired_at || Date.parse(job?.created_at ?? "") < Date.now() - EDITOR_SOURCE_DAYS * 86_400_000;
const UUID = /^[0-9a-f-]{36}$/i;
const ANALYZE_PER_DAY = 30;

// (LAUNCH 2026-12-10) up to CLIP_MAX_MACHINES workers (default 6) run at once: one per job waiting or running. Their
// Fly machine ids are CLIP_WORKER_MACHINES (comma separated); each is woken through Fly's proxy with
// fly-force-instance-id (a stopped machine starts, an idle one stops by itself 90 s after its last job). Jobs beyond
// that wait in line (status queued: the page says "In line, starting soon") and the next free worker takes them
// (clip_claim, skip locked). CLIP_WORKER_MACHINES unset = the old single wake.
async function wakeOne(id?: string) {
  try {
    const headers: Record<string, string> = { authorization: `Bearer ${Deno.env.get("CLIP_WORKER_TOKEN") ?? ""}` };
    if (id) headers["fly-force-instance-id"] = id;
    return (await fetch(`${WORKER_URL}/wake`, { method: "POST", headers })).status;
  } catch (e) { return String((e as Error)?.message ?? e); }
}
// the zyvo-clipping machines (LAUNCH 2026-12-10; the code default because the project is at the 100-secret limit)
const CLIP_MACHINES_DEFAULT = "8ed5219a722e68,83d3132cd02048,80ee50da19d1d8,8111930f49e5d8,8ed5399b74d028,82dd771f010e98";
async function wake() {
  const ids = String(Deno.env.get("CLIP_WORKER_MACHINES") ?? CLIP_MACHINES_DEFAULT).split(",").map((s) => s.trim()).filter((s) => /^[0-9a-f]{8,20}$/i.test(s));
  if (!ids.length) return await wakeOne();
  const max = Math.max(1, Math.floor(Number(Deno.env.get("CLIP_MAX_MACHINES") ?? "6")) || 6);
  const { count } = await admin.from("clip_jobs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"]);
  const want = Math.min(max, ids.length, Math.max(1, count ?? 1));
  return (await Promise.all(ids.slice(0, want).map((id) => wakeOne(id))))[0];
}
async function prices() {
  const { data, error } = await admin.from("tool_prices").select("tool_key, flat_credits, active").like("tool_key", "clipping:%");
  if (error) throw new Error(error.message);
  const p: Record<string, number> = {};
  for (const r of data ?? []) if (r.active !== false && r.flat_credits != null) p[String(r.tool_key).split(":")[1]] = Number(r.flat_credits);
  if (!CLIP_LENGTHS.every((l) => p[String(l)] > 0) || !(p.moments >= 0)) throw new Error("PRICE_MISSING");
  return p;
}
// (owner 2026-12-09) Reddit Story + Document Story prices: tool_prices clipping-story:<length> (migration 20270102100000);
// until that migration runs, the owner's numbers in config.js (CLIP_STORY_PRICES)
async function storyPrices() {
  const { data } = await admin.from("tool_prices").select("tool_key, flat_credits, active").like("tool_key", "clipping-story:%");
  const p: Record<string, number> = { ...CLIP_STORY_PRICES } as any;
  for (const r of data ?? []) if (r.active !== false && Number(r.flat_credits) > 0) p[String(r.tool_key).split(":")[1]] = Number(r.flat_credits);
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
  if (isR2Path(path)) return R2 ? r2PublicUrl(R2, path) : null;
  const { data } = await admin.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 6);
  return data?.signedUrl ?? null;
}
async function view(job: any) {
  if (!job) return null;
  const { cost: _cost, worker: _w, ...rest } = job; // internal cost stays on the server
  // (round 7) a story render with an editor clip: its clip is signed like a found one (and its own video_url stays)
  if ((job.kind === "find" || job.kind === "render") && job.result?.clips?.length) {
    // (owner 2026-12-16) expired files get no link: the page shows "Expired" / "Editing expired" instead of a broken player
    const expired = !!job.files_expired_at, noEdit = editingExpired(job);
    const all = job.result.clips.flatMap((c: any) => [expired ? null : c.files?.video, expired ? null : c.files?.thumb, noEdit ? null : c.files?.source]).filter(Boolean);
    const old = all.filter((p: string) => !isR2Path(p));
    const { data } = old.length ? await admin.storage.from(BUCKET).createSignedUrls(old, 60 * 60 * 6) : { data: [] };
    const url = new Map<string, string | null>((data ?? []).map((d: any) => [d.path, d.signedUrl]));
    for (const p of all) if (isR2Path(p)) url.set(p, R2 ? r2PublicUrl(R2, p) : null);
    const clips = job.result.clips.map(({ files, ...c }: any) => ({ ...c, video_url: url.get(files?.video) ?? null, thumb_url: url.get(files?.thumb) ?? null, source_url: url.get(files?.source) ?? null, expired, editing_expired: noEdit }));
    return { ...rest, expired, editing_expired: noEdit, result: { ...job.result, clips }, zip_url: expired ? null : await sign(job.result.zip), ...(job.kind === "render" ? { video_url: expired ? null : await sign(job.video_path) } : {}) };
  }
  const expired = !!job.files_expired_at;
  return { ...rest, expired, preview_url: expired ? null : await sign(job.preview_path), video_url: expired ? null : await sign(job.video_path) };
}

// Quick Generate results (b-roll) may come from these hosts only: our storage + the makers' CDNs
const MEDIA_HOSTS = () => [new URL(Deno.env.get("SUPABASE_URL")!).hostname, ...String(Deno.env.get("CLIP_MEDIA_HOSTS") ?? "runware.ai,tryzyvo.com").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean)];
const FREE_CAP = () => Math.max(0, Number(Deno.env.get("CLIP_FREE_FINDS_PER_DAY") ?? CLIP_FIND.freePerDayDefault));

/** the "your clips are ready" email (account email: through the shared gate, once per job) */
async function notifyDone(id: string) {
  if (!UUID.test(id)) return { sent: false, reason: "bad_id" };
  const { data: job } = await admin.from("clip_jobs").select("id, user_id, kind, status, result, notified_at, params").eq("id", id).maybeSingle();
  if (!job || job.kind !== "find" || job.status !== "done" || job.notified_at) return { sent: false, reason: "not_ready" };
  const { data: au } = await admin.auth.admin.getUserById(job.user_id);
  const to = au?.user?.email;
  if (!to) return { sent: false, reason: "no_email" };
  const claim = await claimEmail(admin, to, `clip_ready:${job.id}`, "account");
  if (!claim.ok) return { sent: false, reason: claim.reason };
  const n = job.result?.clips?.length ?? 0;
  const best = job.result?.clips?.[0];
  const link = `${APP_URL}/create/clipping?find=${job.id}`;
  const esc = (t: string) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
  const sent = await sendClaimedEmail(admin, {
    claimId: claim.id, to, userId: job.user_id, from: "Zyvo <clips@notify.tryzyvo.com>",
    subject: `Your ${n} clip${n === 1 ? " is" : "s are"} ready`, why: "You asked Zyvo to find the best clips in your video.",
    render: (footer: any) => ({
      html: `<div style="font-family:Inter,Arial,sans-serif;background:#000;color:#fff;padding:32px"><div style="max-width:520px;margin:0 auto;background:#141414;border-radius:20px;padding:28px">
<p style="margin:0 0 6px;color:#BEF25E;font-weight:700;font-size:13px;letter-spacing:.08em">CLIPPING STUDIO</p>
<h1 style="margin:0 0 12px;font-size:24px">Your ${n} clip${n === 1 ? " is" : "s are"} ready</h1>
${best ? `<p style="margin:0 0 18px;color:#cfcfcf">Top pick: <b style="color:#fff">${esc(best.title)}</b> (score ${best.score}/100)</p>` : ""}
<a href="${link}" style="display:inline-block;background:#fff;color:#000;text-decoration:none;font-weight:800;padding:12px 22px;border-radius:999px">See your clips</a>
</div>${footer.html}</div>`,
      text: `Your ${n} clips are ready${best ? `. Top pick: ${best.title} (${best.score}/100)` : ""}.\nSee them: ${link}\n\n${footer.text}`,
    }),
    tags: [{ name: "kind", value: "clip_ready" }],
  });
  if (sent) await admin.from("clip_jobs").update({ notified_at: new Date().toISOString() }).eq("id", job.id);
  return { sent };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  try {
    // the worker tells us a search finished: the "your clips are ready" email (once per job, through the email gate)
    if (req.headers.get("x-clip-worker") && req.headers.get("x-clip-worker") === Deno.env.get("CLIP_WORKER_TOKEN")) {
      const b = await req.json().catch(() => ({}));
      if (b?.action === "worker_done") return ok(req, await notifyDone(String(b.id ?? "")));
      return fail(req, "UNKNOWN_ACTION");
    }
    const u = await requireUser(req);
    if (!u?.user) return fail(req, "SIGN_IN", 401);
    const allowed = studioV2Allowed({ mode: Deno.env.get("CLIPPING_ACCESS") ?? "owner", user: u.user, owners: OWNERS, testers: TESTERS });
    if (!allowed) return fail(req, "NOT_FOUND", 404);
    // (round 7) the streamer templates + the clip finder have their own switch, so the launch can open Reddit Story and
    // Document Story only: CLIPPING_STREAMER_ACCESS owner (default) | all | off. Off for this account = those actions 404.
    const streamers = studioV2Allowed({ mode: Deno.env.get("CLIPPING_STREAMER_ACCESS") ?? "owner", user: u.user, owners: OWNERS, testers: TESTERS });
    const userId = u.user.id;
    const isOwner = OWNERS.includes(String(u.user.email ?? "").toLowerCase());
    // (owner 2026-12-15) Gemini story voices: GEMINI_TTS_ACCESS owner (default) | all | off, verified owner email
    const geminiVoices = geminiForUser({ user: u.user, mode: Deno.env.get("GEMINI_TTS_ACCESS"), ownersRaw: Deno.env.get("BLOCKY_WORLDS_OWNER_EMAILS") });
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
    // prize = (owner 2026-12-09) a wheel prize this start already took (takePrize): nothing is charged, the prize
    // follows the job (made = used, failed = back in the inbox) and goes straight back if the start fails here
    const start = async (kind: string, params: any, credits: number, what: string, watermark = false, prize: any = null) => {
      if (prize) credits = 0;
      if (!(await guard())) { await releasePrize(admin, prize); return fail(req, "BUSY_TRY_LATER", 503); }
      if (credits > 0) { const b = await balanceOf(userId); if (b < credits) return short(req, what, credits, b); }
      const { data, error } = await admin.rpc("clip_start", { p_user: userId, p_kind: kind, p_params: prize ? { ...params, prizeId: prize.id } : params, p_credits: credits, p_watermark: watermark });
      if (error) {
        await releasePrize(admin, prize);
        if (/ONE_AT_A_TIME/.test(sqlError(error))) return fail(req, "ONE_AT_A_TIME", 409);
        if (/INSUFFICIENT|credit/i.test(sqlError(error))) return short(req, what, credits, await balanceOf(userId));
        throw new Error(sqlError(error));
      }
      await attachPrize(admin, prize, "clip_jobs", data.id);
      return ok(req, { job: await view(data), charged: credits, prize: prize ? prize.id : null, balance: await balanceOf(userId), wake: await wake() });
    };

    if (action === "access") return ok(req, { clipping: true, clippingStreamer: streamers });
    // (owner 2026-12-09) "Notify me" on a Coming soon streamer template: one row per user + template, no email yet
    if (action === "notify") {
      const template = String(body?.template ?? "");
      if (!["find", "clipping-cutout", "clipping-split"].includes(template)) return fail(req, "UNKNOWN_TEMPLATE");
      const { error } = await admin.from("clip_interest").upsert({ user_id: userId, template }, { onConflict: "user_id,template", ignoreDuplicates: true });
      if (error) throw new Error(sqlError(error));
      return ok(req, { saved: true });
    }
    if (!streamers && (action === "analyze" || action === "find")) return fail(req, "NOT_FOUND", 404);
    if (action === "price") {
      const p = await prices();
      const { data: free } = await admin.rpc("clip_free_find_status", { p_user: userId, p_cap: FREE_CAP() });
      return ok(req, { prices: p, storyPrices: await storyPrices(), findPer30: p.moments, free: { find: free === "ok", reason: free, maxSeconds: CLIP_FIND.freeMaxSeconds }, balance: await balanceOf(userId), buy_url: "/billing", geminiVoices });
    }

    if (action === "upload_url") {
      const name = String(body.name ?? "").slice(0, 200);
      const ext = String(name.split(".").pop() ?? "").toLowerCase();
      const video = CLIP_UPLOAD.exts.includes(ext), doc = CLIP_DOC_TYPES.exts.includes(ext), image = CLIP_MEDIA.imageExts.includes(ext), audio = CLIP_AUDIO.exts.includes(ext);
      if (!video && !doc && !image && !audio) return fail(req, "BAD_FILE_TYPE");
      if (Number(body.size) > (video ? CLIP_UPLOAD.maxBytes : image ? CLIP_MEDIA.maxImageBytes : audio ? CLIP_AUDIO.maxBytes : CLIP_DOC_TYPES.maxBytes)) return fail(req, "FILE_TOO_BIG", 413);
      const id = crypto.randomUUID();
      const bare = `${userId}/uploads/${id}/source.${ext}`;
      let path = bare, signedUrl = "", store = "supabase";
      if (R2) {
        // a presigned PUT straight into R2 (1 hour); the bucket's CORS rule allows PUT from the site
        path = `${R2_PREFIX}${clipKey(bare)}`; store = "r2";
        signedUrl = await r2Presign(R2, "PUT", clipKey(bare), { expires: 3600 });
      } else {
        const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(bare);
        if (error) throw new Error(error.message);
        signedUrl = data.signedUrl;
      }
      await admin.from("clip_uploads").insert({ id, user_id: userId, path, name, bytes: Number(body.size) || null, kind: video ? "video" : image ? "media" : audio ? "audio" : "doc" });
      return ok(req, { uploadId: id, signedUrl, path, store });
    }

    if (action === "analyze" && body.url) {
      const kind = linkKind(body.url);
      // YouTube allowed since 2026-12-07 round 3 (the user confirms the rights before the search; see sources.mjs)
      if (!kind) return fail(req, "BAD_LINK");
      return await start("analyze", { url: String(body.url).trim().slice(0, 500), provider: kind }, 0, "Reading the link");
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
      if (t.kind !== "story" && !streamers) return fail(req, "UNKNOWN_TEMPLATE");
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
      // (owner 2026-12-15) a Gemini voice only for the accounts it is on for; anyone else gets the default free voice
      if (isGeminiVoice(params.options.voice) && !geminiVoices) params.options.voice = defaultClipOptions(clippingTemplate(params.template)).voice;
      // Reddit Story: the user's own background video and avatar picture (their own uploads only)
      if (params.options.bgUpload) {
        const bg = await ownUpload(params.options.bgUpload);
        if (!bg || bg.kind !== "video") return fail(req, "NO_BACKGROUND_UPLOAD", 404);
        params.bgPath = bg.path;
      }
      if (params.options.avatarUpload) {
        const av = await ownUpload(params.options.avatarUpload);
        if (!av || av.kind !== "media") return fail(req, "NO_AVATAR_UPLOAD", 404);
        params.avatarPath = av.path;
      }
      if (params.options.voiceUpload) {
        const vo = await ownUpload(params.options.voiceUpload);
        if (!vo || vo.kind !== "audio") return fail(req, "NO_VOICE_UPLOAD", 404);
        params.voicePath = vo.path;
      }
      // (r8) the brand kit's logo on a story video: their own picture upload
      if (params.options.brand?.logoUpload) {
        const lg = await ownUpload(params.options.brand.logoUpload);
        if (!lg || lg.kind !== "media") return fail(req, "NO_LOGO_UPLOAD", 404);
        params.logoPath = lg.path;
      }
      // (owner 2026-12-09) a wheel prize: one free video of this template at the prize's length (60 s)
      let prize: any = null;
      if (body.prizeId) {
        try { prize = await takePrize(admin, { user: u.user, owners: OWNERS, testers: TESTERS, prizeId: body.prizeId, template: t.id }); }
        catch (e) { if (e instanceof PrizeError) return err(req, e.message, e.status, { code: e.code }); throw e; }
        params.options.length = prize.length_sec;
      }
      const credits = clipPriceFor(t.id, params.options.length, await prices(), isStoryV2(t.id) ? await storyPrices() : null);
      if (!(Number(credits) > 0)) { await releasePrize(admin, prize); return fail(req, "PRICE_MISSING", 500); }
      // never-paid accounts get the small top-left Zyvo badge (the same rule as the free Scary Stories episode)
      const { data: neverPaid } = await admin.rpc("clip_never_paid", { p_user: userId });
      return await start("render", params, credits, `A ${params.options.length} s ${t.name} video`, neverPaid === true, prize);
    }

    // Reddit Story "Import from link": one request to that one post, nothing else; free
    if (action === "reddit_import") {
      try { return ok(req, { post: await importRedditPost(String(body.url ?? "").slice(0, 500)) }); } catch (e) {
        const code = ["BAD_REDDIT_LINK", "REDDIT_NSFW"].includes((e as Error).message) ? (e as Error).message : "REDDIT_LINK_FAILED";
        return fail(req, code, code === "BAD_REDDIT_LINK" ? 400 : 422);
      }
    }

    // Reddit Story "Write it for me": one Haiku call, free, capped per account per day (owners unlimited)
    if (action === "reddit_write") {
      const idea = String(body.idea ?? "").trim();
      if (idea.length < 3 || idea.length > REDDIT_IDEA_MAX) return fail(req, "BAD_IDEA");
      const mode = ["ask", "doc"].includes(body.mode) ? body.mode : "story";
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count } = await admin.from("clip_writes").select("id", { count: "exact", head: true }).eq("user_id", userId).in("mode", ["story", "ask", "doc"]).gte("created_at", since);
      if ((count ?? 0) >= REDDIT_WRITES_PER_DAY && !isOwner) return fail(req, "WRITE_LIMIT", 429);
      let r;
      try {
        const ai = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") ?? "" });
        r = readWrite(await ai.messages.create(writeRequest(idea, mode, Number(body.length) || 60) as any), mode);
      } catch (e) {
        await admin.from("clip_writes").insert({ user_id: userId, mode, ok: false, usd: 0 });
        return fail(req, (e as Error).message === "WRITE_REFUSED" ? "WRITE_REFUSED" : "WRITE_FAILED", 422);
      }
      await admin.from("clip_writes").insert({ user_id: userId, mode, ok: true, usd: r.usd });
      return ok(req, { title: r.title, body: r.body, answers: r.answers, left: isOwner ? null : Math.max(0, REDDIT_WRITES_PER_DAY - (count ?? 0) - 1) });
    }

    // "Shorten to fit" (owner 2026-12-09): a story too long for its length is rewritten to fit, never cut off. Free.
    if (action === "shorten") {
      const mode = ["ask", "doc"].includes(body.mode) ? body.mode : "story";
      const seconds = Number(body.seconds);
      if (!(seconds >= 15 && seconds <= 300)) return fail(req, "BAD_LENGTH");
      const answers = Array.isArray(body.answers) ? body.answers.slice(0, 8).map((a: unknown) => String(a ?? "").slice(0, 2000)) : [];
      const text = mode === "ask" ? answers.join(" ") : String(body.body ?? "");
      if (text.trim().length < 20 || text.length > CLIP_STORY_MAX) return fail(req, "BAD_STORY");
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count } = await admin.from("clip_writes").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("mode", "shorten").gte("created_at", since);
      if ((count ?? 0) >= SHORTEN_PER_DAY && !isOwner) return fail(req, "SHORTEN_LIMIT", 429);
      let r;
      try {
        const ai = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") ?? "" });
        // up to 3 passes, each on the last result, until it fits
        r = await shortenToFit((req: any) => ai.messages.create(req), { mode, title: String(body.title ?? ""), body: String(body.body ?? ""), answers, seconds });
      } catch {
        await admin.from("clip_writes").insert({ user_id: userId, mode: "shorten", ok: false, usd: 0 });
        return fail(req, "SHORTEN_FAILED", 422);
      }
      await admin.from("clip_writes").insert({ user_id: userId, mode: "shorten", ok: true, usd: r.usd });
      return ok(req, { body: r.body, answers: r.answers, left: isOwner ? null : Math.max(0, SHORTEN_PER_DAY - (count ?? 0) - 1) });
    }

    // READY TO POST (owner 2026-12-11): the finished video's posting texts (YouTube Shorts, TikTok, Instagram Reels).
    // post_texts: the saved ones, else ONE Haiku call (free, POST_TEXTS_PER_DAY per account per day; over it or on a
    // failure: plain texts from the title, not kept). The texts are kept on the video's own job (result.posts[clipId]).
    // post_save: the user's edited texts, kept the same way. Only the caller's own finished video.
    if (action === "post_texts" || action === "post_save") {
      const job = await own(String(body.findId ?? ""));
      const clipId = String(body.clipId ?? "").slice(0, 40);
      const clip = job && ["find", "render"].includes(job.kind) && job.status === "done" ? (job.result?.clips ?? []).find((c: any) => c.id === clipId) : null;
      if (!clip) return fail(req, "NOT_FOUND", 404);
      const kind = job.kind === "find" ? "clip" : (job.params?.template === "clipping-document" ? "doc" : "story");
      const title = String(job.kind === "render" ? job.result?.title || clip.title || "" : clip.title || "");
      const keep = async (entry: Record<string, unknown>) => {
        const posts = { ...(job.result?.posts ?? {}), [clipId]: { ...(job.result?.posts?.[clipId] ?? {}), ...entry } };
        await admin.from("clip_jobs").update({ result: { ...job.result, posts } }).eq("id", job.id).eq("user_id", userId);
      };
      if (action === "post_save") {
        const texts = cleanSavedTexts(body.texts);
        await keep({ texts, saved_at: new Date().toISOString() });
        return ok(req, { texts, saved: true });
      }
      const had = job.result?.posts?.[clipId];
      if (had?.texts) return ok(req, { texts: had.texts, saved: Boolean(had.saved_at), source: had.source ?? "ai" });
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count } = await admin.from("clip_writes").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("mode", "post").gte("created_at", since);
      if ((count ?? 0) >= POST_TEXTS_PER_DAY && !isOwner) return ok(req, { texts: basicPostTexts({ title, kind }), saved: false, source: "basic", limit: true });
      const text = job.kind === "render" ? String(job.params?.story?.text ?? "") : (clip.spec?.words ?? []).map((w: any) => w.w).join(" ");
      try {
        const ai = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") ?? "" });
        const r = readPostTexts(await ai.messages.create(postTextsRequest({ title, text, kind }) as any));
        await admin.from("clip_writes").insert({ user_id: userId, mode: "post", ok: true, usd: r.usd });
        await keep({ texts: r.texts, source: "ai", generated_at: new Date().toISOString() });
        return ok(req, { texts: r.texts, saved: false, source: "ai" });
      } catch {
        await admin.from("clip_writes").insert({ user_id: userId, mode: "post", ok: false, usd: 0 });
        return ok(req, { texts: basicPostTexts({ title, kind }), saved: false, source: "basic" });
      }
    }

    if (action === "find") {
      if (body.rights !== true) return fail(req, "RIGHTS_REQUIRED"); // "I own this video or have permission to clip it"
      const an = await own(String(body.analyzeId ?? ""));
      if (!an || an.kind !== "analyze" || an.status !== "done") return fail(req, "NO_UPLOAD", 404);
      const isLink = !!an.params?.url;
      let r;
      try { r = findParams(body, an.result?.duration, { isLink }); } catch (e) { return fail(req, (e as Error).message, (e as any).status ?? 400); }
      const per30 = (await prices()).moments;
      const credits = per30 * Math.max(1, Math.ceil(r.seconds / 1800 - 1e-9));
      const source = isLink ? { url: an.params.url, provider: an.params.provider, title: an.result?.title ?? "" } : { uploadId: an.params.uploadId, path: an.params.path, name: (await ownUpload(an.params.uploadId))?.name ?? "" };
      const params = { ...r.params, source, seconds: r.seconds, duration: an.result?.duration, rights: { confirmed: true, at: new Date().toISOString() } };
      const { data: neverPaid } = await admin.rpc("clip_never_paid", { p_user: userId });
      const { data: freeState } = await admin.rpc("clip_free_find_status", { p_user: userId, p_cap: FREE_CAP() });
      const free = freeState === "ok" && r.seconds <= CLIP_FIND.freeMaxSeconds + 1;
      if (!(await guard())) return fail(req, "BUSY_TRY_LATER", 503);
      if (!free) { const b = await balanceOf(userId); if (b < credits) return short(req, "Finding clips", credits, b); }
      const { data, error } = await admin.rpc("clip_start_find", { p_user: userId, p_params: params, p_credits: free ? 0 : credits, p_free: free, p_cap: FREE_CAP(), p_watermark: neverPaid === true });
      if (error) {
        if (/ONE_AT_A_TIME/.test(sqlError(error))) return fail(req, "ONE_AT_A_TIME", 409);
        if (/FREE_/.test(sqlError(error))) return fail(req, "FREE_TRY_TAKEN", 409);
        if (/INSUFFICIENT|credit/i.test(sqlError(error))) return short(req, "Finding clips", credits, await balanceOf(userId));
        throw new Error(sqlError(error));
      }
      return ok(req, { job: await view(data), charged: free ? 0 : credits, free, balance: await balanceOf(userId), wake: await wake() });
    }
    if (action === "finds") {
      const kinds = Array.isArray(body.kinds) ? body.kinds.filter((k: string) => ["find", "render", "export"].includes(k)) : [];
      const { data } = await admin.from("clip_jobs").select("*").eq("user_id", userId).in("kind", kinds.length ? kinds : ["find"]).order("created_at", { ascending: false }).limit(kinds.length > 1 ? 60 : 30);
      return ok(req, { jobs: await Promise.all((data ?? []).map(view)) });
    }
    // (round 7 fix) downloading a finished video is free (it was paid for when made); an export after editing: the FIRST
    // one of each clip is free, every later one costs the price by length. Failed exports don't count (they are refunded).
    const priorExports = async (findId: string, clipId: string) => {
      const { count } = await admin.from("clip_jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "export")
        .eq("params->>findId", findId).eq("params->>clipId", clipId).neq("status", "failed");
      return count ?? 0;
    };
    if (action === "export_quote") {
      const f = await own(String(body.findId ?? ""));
      const clip = (f?.kind === "find" || (f?.kind === "render" && f.status === "done")) ? (f.result?.clips ?? []).find((c: any) => c.id === body.clipId) : null;
      if (!clip) return fail(req, "NOT_FOUND", 404);
      const used = await priorExports(f.id, clip.id);
      const storyVideo = f.kind === "render" && isStoryV2(f.params?.template);
      return ok(req, { exports: used, nextFree: used === 0, price: storyVideo ? clipPriceFor(f.params.template, f.params.options?.length, null, await storyPrices()) : null });
    }
    if (action === "export") {
      const f = await own(String(body.findId ?? ""));
      // a found clip, or (round 7) the editor clip of a finished story video
      const clip = (f?.kind === "find" || (f?.kind === "render" && f.status === "done")) ? (f.result?.clips ?? []).find((c: any) => c.id === body.clipId) : null;
      if (clip && (editingExpired(f) || f.files_expired_at)) return fail(req, "EDITING_EXPIRED", 410);
      const { data: neverPaid } = await admin.rpc("clip_never_paid", { p_user: userId });
      let r;
      try { r = exportParams(body, clip, { watermark: neverPaid === true, mediaOk: (p: string) => /^https:/.test(p) ? mediaHostOk(p, MEDIA_HOSTS()) : isOwnClipUpload(p, userId) }); } catch (e) { return fail(req, (e as Error).message, (e as any).status ?? 400); }
      const firstFree = (await priorExports(f.id, clip.id)) === 0;
      // a story video's export: the price of the VIDEO's length (owner 2026-12-09); a found clip's: its length bucket
      const storyVideo = f.kind === "render" && isStoryV2(f.params?.template);
      const credits = firstFree ? 0 : storyVideo ? clipPriceFor(f.params.template, f.params.options?.length, null, await storyPrices()) : (await prices())[String(r.bucket)];
      return await start("export", { findId: f.id, clipId: clip.id, source: clip.files?.source, spec: r.spec, seconds: r.seconds, firstFree }, credits, `A ${r.bucket} s clip`, neverPaid === true);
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
