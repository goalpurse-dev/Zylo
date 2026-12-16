// CLIPPING STUDIO LOCAL TEST API (owner 2026-12-07): http://127.0.0.1:8803, started by `npm run dev:local`
// (scripts/dev/localTest.mjs). Runs the real render pipeline ON THIS LAPTOP: uploads, jobs and videos are files in
// artifacts/clipping/local/ (never the live database, never live storage, no credits charged). The only paid call is
// "Find best moments" (one Claude Haiku call, ~$0.001-0.002, key from .env.local). Same actions as clipping-api:
//   POST /api { action: "access" | "price" | "analyze" | "render" | "status" | "list" | "doctext"
//               | "reddit_import" { url } | "reddit_write" { idea, mode, length } , ... }   (round 6, owner 2026-12-09)
//   POST /upload?name=<file>   (the raw file as the body; up to 1 GB)  -> { uploadId, name, bytes }
//   GET  /files/<path>          (job files: previews, videos; Range supported)
// One job runs at a time (like one Fly machine); the rest wait in line.
import http from "node:http";
import { createReadStream, createWriteStream, existsSync, readFileSync, statSync } from "node:fs";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { analyzeUpload, renderJob, pickGameplay } from "./job.mjs";
import { findClips, zipClips } from "./finder.mjs";
import { renderSpec } from "./spec.mjs";
import { parseLink, linkInfo } from "./sources.mjs";
import { FFMPEG, py, run } from "./render.mjs";
import { storyEditorClip } from "./storyEditor.mjs";
import { CLIP_DOC_TYPES, CLIP_PRICES_PROPOSAL, CLIP_STORY_PRICES, clipPriceFor, isStoryV2, CLIP_UPLOAD, CLIP_STORY_MAX, clippingTemplate } from "../../supabase/functions/_shared/clipping/config.js";
import { renderParams, findParams, exportParams } from "../../supabase/functions/_shared/clipping/requests.js";
import { CLIP_FIND, CLIP_MEDIA, CLIP_AUDIO } from "../../supabase/functions/_shared/clipping/config.js";
import { importRedditPost } from "../../supabase/functions/_shared/clipping/redditImport.js";
import { writeRequest, readWrite, REDDIT_IDEA_MAX, shortenToFit } from "../../supabase/functions/_shared/clipping/redditWrite.js";
import { probe } from "./render.mjs";
import { GAMEPLAY } from "../../supabase/functions/_shared/clipping/gameplay.js";
import { wheelApi, wheelAttachPrize, wheelReleasePrize, wheelSpend, wheelTakePrize } from "../rewards/mockWheel.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const HOME = join(root, "artifacts/clipping/local");
const UPLOADS = join(HOME, "uploads"), JOBS = join(HOME, "jobs");
const PORT = Number(process.env.CLIP_LOCAL_PORT ?? 8803);
const env = (() => { try { return Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")])); } catch { return {}; } })();
const KEY = process.env.ANTHROPIC_API_KEY || env.ANTHROPIC_API_KEY || null;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const UUID = /^[0-9a-f-]{36}$/i;

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "GET, POST, OPTIONS" };
const send = (res, code, body) => { res.writeHead(code, { ...cors, "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const fail = (res, code, message, extra = {}) => send(res, code, { error: message, code: extra.code ?? message, ...extra });

const jobFile = (id) => join(JOBS, id, "job.json");
async function saveJob(j) { await mkdir(join(JOBS, j.id), { recursive: true }); j.updated_at = new Date().toISOString(); await writeFile(jobFile(j.id), JSON.stringify(j, null, 2)); return j; }
async function loadJob(id) { try { return JSON.parse(await readFile(jobFile(id), "utf8")); } catch { return null; } }
const uploadPath = async (id) => { if (!UUID.test(String(id ?? ""))) return null; const dir = join(UPLOADS, id); if (!existsSync(dir)) return null; const f = (await readdir(dir)).find((x) => x.startsWith("source.")); return f ? join(dir, f) : null; };
const fileUrl = (abs) => (abs && existsSync(abs) ? `http://127.0.0.1:${PORT}/files/${abs.slice(HOME.length + 1).split(sep).join("/")}` : null);
function view(j) {
  if (!j) return null;
  // (round 7) a story render with an editor clip is shown like a folder of one clip, plus its own video
  if (j.kind === "find" || (j.kind === "render" && j.result?.clips?.length)) {
    const clips = (j.result?.clips ?? []).map(({ files, ...c }) => ({ ...c, video_url: fileUrl(files?.video), thumb_url: fileUrl(files?.thumb), source_url: fileUrl(files?.source) }));
    return { ...j, template: j.params?.template ?? null, video_url: j.kind === "render" ? fileUrl(j.result?.out) : undefined, result: j.result ? { ...j.result, clips, zip: undefined, out: undefined } : null, zip_url: fileUrl(j.result?.zip) };
  }
  return { ...j, preview_url: fileUrl(j.result?.preview), video_url: fileUrl(j.result?.out), result: j.result ? { ...j.result, preview: undefined, out: undefined } : null };
}
// an editor media path ("uploads/<id>/source.<ext>") -> the file on disk
const mediaFile = async (path) => {
  if (/^https:\/\//.test(String(path ?? ""))) { // a Quick Generate result (the local test only fetches it)
    const r = await fetch(path).catch(() => null);
    if (!r?.ok) return null;
    const ext = (new URL(path).pathname.match(/\.(png|jpe?g|webp|mp4|mov|webm)$/i)?.[1] ?? "png").toLowerCase();
    const f = join(HOME, "media-cache", `${randomUUID()}.${ext}`);
    await mkdir(dirname(f), { recursive: true });
    await writeFile(f, Buffer.from(await r.arrayBuffer()));
    return f;
  } const m = /^uploads\/([0-9a-f-]{36})\/source\.\w+$/i.exec(String(path ?? "")); return m ? uploadPath(m[1]) : null; };

// ---------------------------------------------------------------- MOCK ACCOUNTS (round 7, go-live check)
// The page in local test mode can say which pretend account it is (?mockuser=new | paid, kept for the tab). Then this
// server follows clipping-api's money rules: the price by length is charged at the start (402 when the balance is too
// low), a never-paid account gets the "Made with Zyvo" badge on renders and exports, a failed job gives the credits
// back. Balances live in memory (a restart resets them). Without mockUser nothing is charged (the old local test).
const MOCK = { new: { neverPaid: true, balance: 10, start: 10 }, paid: { neverPaid: false, balance: 200, start: 200 } };
const mockOf = (body) => (Object.hasOwn(MOCK, String(body?.mockUser ?? "")) ? MOCK[body.mockUser] : null);
function mockCharge(acct, credits, what) {
  if (!acct) return 0;
  if (acct.balance < credits) throw Object.assign(new Error(`${what} costs ${credits} credits and you have ${acct.balance}.`), { status: 402, code: "INSUFFICIENT_CREDITS", price: credits, balance: acct.balance, buy_url: "/billing" });
  acct.balance -= credits;
  wheelSpend(Object.keys(MOCK).find((k) => MOCK[k] === acct), credits); // (rewards wheel) spent credits fill the level meter
  return credits;
}

// ---------------------------------------------------------------- the queue (one at a time)
const queue = [];
let running = false;
async function drain() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const j = await loadJob(queue.shift());
      if (!j) continue;
      j.status = "running"; j.progress = 5; await saveJob(j);
      const t0 = Date.now();
      try {
        const work = join(JOBS, j.id, "work");
        await mkdir(work, { recursive: true });
        if (j.kind === "find") {
          const p = j.params;
          const source = p.source.url ? { link: parseLink(p.source.url) } : { file: await uploadPath(p.source.uploadId) };
          j.result = { clips: [], ready: 0, total: null };
          const r = await findClips({
            source, range: p.range, prompt: p.prompt, lengthPick: p.length, count: p.count ?? null, captionsLang: p.captionsLang, work, anthropicKey: KEY,
            onProgress: async (pct, stage) => { j.progress = pct; j.step = stage; await saveJob(j); },
            onClip: async (c, n) => { j.result.clips.push(c); j.result.ready = n.ready; j.result.total = n.total; await saveJob(j); },
          });
          j.result = { ...j.result, ...r, clips: r.clips, ready: r.clips.length, total: r.clips.length };
          j.step = "zip"; await saveJob(j);
          j.result.zip = await zipClips(r.clips, join(JOBS, j.id, "clips.zip"));
          j.cost = { haikuUsd: r.usd };
        } else if (j.kind === "export") {
          const f = await loadJob(j.params.findId);
          const clip = f?.result?.clips?.find((c) => c.id === j.params.clipId);
          if (!clip) throw new Error("NO_CLIP");
          const out = join(JOBS, j.id, "video.mp4");
          const steps = { track: 15, matte: 30, layout: 45, hook: 55, translate: 60, encode: 80 };
          j.result = await renderSpec({ spec: j.params.spec, sourceFile: clip.files.source, work, out, resolveMedia: mediaFile, gameplay: async (g, len) => pickGameplay(g?.id ?? "random", len), onStep: async (s) => { j.step = s; j.progress = steps[s] ?? j.progress; await saveJob(j); } });
        } else if (j.kind === "analyze") {
          const r = await analyzeUpload({ source: await uploadPath(j.params.uploadId), work, options: { length: j.params.length }, findMomentsToo: j.params.findMoments, anthropicKey: KEY, hint: j.params.hint });
          j.result = r;
        } else {
          const source = j.params.uploadId ? await uploadPath(j.params.uploadId) : null;
          const bgFile = j.params.options?.bgUpload ? await uploadPath(j.params.options.bgUpload) : null;
          const avatarFile = j.params.options?.avatarUpload ? await uploadPath(j.params.options.avatarUpload) : null;
          const voiceFile = j.params.options?.voiceUpload ? await uploadPath(j.params.options.voiceUpload) : null;
          const logoFile = j.params.options?.brand?.logoUpload ? await uploadPath(j.params.options.brand.logoUpload) : null;
          const out = join(JOBS, j.id, "video.mp4");
          const steps = { transcribe: 20, matte: 50, voice: 30, card: 60, document: 60, encode: 80 };
          const editorOut = join(JOBS, j.id, "editor-source.mp4");
          const r = await renderJob({ job: { ...j.params, source, bgFile, avatarFile, voiceFile, logoFile, watermark: j.watermark === true, editorOut }, work, out, onStep: async (s) => { j.step = s; j.progress = steps[s] ?? j.progress; await saveJob(j); } });
          j.result = r;
          // round 7: story videos open in the editor (the same files the Fly worker uploads)
          const clip = r.editor && existsSync(editorOut) ? storyEditorClip({ result: r, title: String(j.params.story?.text ?? "").split("\n")[0], watermark: j.watermark === true }) : null;
          if (clip) {
            await run(FFMPEG, ["-v", "error", "-y", "-ss", String(Math.max(0.5, (r.cardEnd || 2) - 0.6)), "-i", out, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", join(JOBS, j.id, "thumb.jpg")]);
            j.result = { ...r, editor: undefined, title: clip.title, clips: [{ ...clip, files: { video: out, source: editorOut, thumb: join(JOBS, j.id, "thumb.jpg") } }] };
          }
        }
        j.status = "done"; j.progress = 100;
        j.seconds = Math.round((Date.now() - t0) / 1000);
        log(j.id.slice(0, 8), j.kind, "done in", j.seconds, "s");
      } catch (e) {
        j.status = "failed"; j.error = String(e?.message ?? e).slice(0, 600);
        // (mock accounts) a failed job gives its credits back, like the clip_jobs trigger
        if (j.credits_charged > 0 && MOCK[j.mockUser]) { MOCK[j.mockUser].balance += j.credits_charged; j.credits_refunded = j.credits_charged; }
        log(j.id.slice(0, 8), j.kind, "FAILED", j.error);
      }
      await saveJob(j);
    }
  } finally { running = false; }
}
async function enqueue(kind, params, extra = {}) {
  const j = await saveJob({ id: randomUUID(), kind, status: "queued", progress: 0, step: null, params, result: null, error: null, created_at: new Date().toISOString(), credits_charged: 0, local: true, ...extra });
  queue.push(j.id);
  drain();
  return j;
}

// ---------------------------------------------------------------- actions
/** a link that cannot be read is LINK_UNREADABLE, except YouTube refusing: that one is passed on (the page offers the upload) */
const blockedOrNull = (e) => { if (e?.message === "YOUTUBE_BLOCKED") throw Object.assign(e, { status: 422 }); return null; };
async function api(body) {
  const a = String(body?.action ?? "");
  // (owner 2026-12-09) the rewards wheel (scripts/rewards/mockWheel.mjs)
  if (a.startsWith("wheel_")) return wheelApi(a.slice(6), body, { loadJob });
  // (round 7) a mock normal user (?mockuser=new|paid) is not let into the streamer tools, like CLIPPING_STREAMER_ACCESS=owner
  const streamers = !mockOf(body);
  if (a === "access") return { clipping: true, clippingStreamer: streamers, local: true };
  // (owner 2026-12-09) "Notify me" on a Coming soon streamer template (clip_interest in production)
  if (a === "notify") { if (!["find", "clipping-cutout", "clipping-split"].includes(String(body.template))) throw Object.assign(new Error("Unknown template."), { status: 400, code: "UNKNOWN_TEMPLATE" }); console.log(`${new Date().toTimeString().slice(0, 8)} notify ${body.mockUser ?? "owner"} ${body.template}`); return { saved: true }; }
  if (!streamers && (a === "analyze" || a === "find" || a === "link_info")) throw Object.assign(new Error("NOT_FOUND"), { status: 404 });
  if (!streamers && a === "render" && clippingTemplate(body.template)?.kind !== "story") throw Object.assign(new Error("UNKNOWN_TEMPLATE"), { status: 400 });
  if (a === "price") { const m = mockOf(body); return { prices: { ...CLIP_PRICES_PROPOSAL }, storyPrices: { ...CLIP_STORY_PRICES }, findPer30: CLIP_PRICES_PROPOSAL.moments, free: { find: true, maxSeconds: CLIP_FIND.freeMaxSeconds }, balance: m ? m.balance : null, local: !m, mock: m ? body.mockUser : null, note: m ? `Mock ${body.mockUser} account: credits are counted, nothing real is charged.` : "Local test: nothing is charged." }; }
  if (a === "link_info") {
    let link;
    try { link = parseLink(body.url); } catch (e) { throw Object.assign(new Error(e.message), { status: 400 }); }
    const i = await linkInfo(link).catch(blockedOrNull);
    if (!i?.duration) throw Object.assign(new Error("LINK_UNREADABLE"), { status: 422 });
    return { provider: link.provider, duration: i.duration, title: i.title };
  }
  if (a === "find") {
    let duration, source;
    if (body.rights !== true) throw Object.assign(new Error("RIGHTS_REQUIRED"), { status: 400 });
    if (body.url) {
      let link;
      try { link = parseLink(body.url); } catch (e) { throw Object.assign(new Error(e.message), { status: 400 }); }
      duration = (await linkInfo(link).catch(blockedOrNull))?.duration;
      if (!duration) throw Object.assign(new Error("LINK_UNREADABLE"), { status: 422 });
      source = { url: link.url, provider: link.provider };
    } else {
      const f = await uploadPath(body.uploadId);
      if (!f) throw Object.assign(new Error("NO_UPLOAD"), { status: 404 });
      duration = (await probe(f)).duration;
      source = { uploadId: body.uploadId, name: String(body.name ?? "").slice(0, 120) };
    }
    const { params, seconds, credits } = findParams(body, duration, { isLink: !!body.url });
    return { job: view(await enqueue("find", { ...params, source, seconds, duration, credits })), charged: 0, wouldCost: credits };
  }
  if (a === "finds") {
    const ids = existsSync(JOBS) ? await readdir(JOBS) : [];
    // (owner 2026-12-09) kinds: any of find | render | export (default find), like clipping-api
    const kinds = Array.isArray(body.kinds) ? body.kinds.filter((k) => ["find", "render", "export"].includes(k)) : [];
    const want = new Set(kinds.length ? kinds : ["find"]);
    const jobs = (await Promise.all(ids.map(loadJob))).filter((j) => want.has(j?.kind)).sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(0, want.size > 1 ? 60 : 30);
    return { jobs: jobs.map(view) };
  }
  // (round 7 fix) the first export of each clip is free, later ones cost the price by length (failed ones don't count)
  const priorExports = async (findId, clipId) => {
    let n = 0;
    for (const id of existsSync(JOBS) ? await readdir(JOBS) : []) {
      const j = await loadJob(id);
      if (j?.kind === "export" && j.params?.findId === findId && j.params?.clipId === clipId && j.status !== "failed") n++;
    }
    return n;
  };
  if (a === "export_quote") {
    const f = await loadJob(String(body.findId ?? ""));
    const clip = f?.result?.clips?.find((c) => c.id === body.clipId);
    if (!clip) throw Object.assign(new Error("NOT_FOUND"), { status: 404 });
    const used = await priorExports(f.id, clip.id);
    return { exports: used, nextFree: used === 0, price: f.kind === "render" && isStoryV2(f.params?.template) ? clipPriceFor(f.params.template, f.params.options?.length) : null };
  }
  if (a === "export") {
    const f = await loadJob(String(body.findId ?? ""));
    const clip = f?.result?.clips?.find((c) => c.id === body.clipId);
    const local = new Set();
    for (const m of [body.spec?.logo, body.spec?.intro, body.spec?.outro, ...(body.spec?.broll ?? [])]) { if (m?.url && /^https:/.test(m.url)) local.add(m.url); else if (m?.path && (await mediaFile(m.path))) local.add(m.path); }
    const m = mockOf(body);
    const { spec, seconds, bucket } = exportParams(body, clip, { watermark: m?.neverPaid === true, mediaOk: (p) => local.has(p) });
    const firstFree = (await priorExports(f.id, clip.id)) === 0;
    // (owner 2026-12-09) a story video's export costs the price of the VIDEO's length
    const cost = f.kind === "render" && isStoryV2(f.params?.template) ? clipPriceFor(f.params.template, f.params.options?.length) : CLIP_PRICES_PROPOSAL[bucket];
    const charged = firstFree ? 0 : mockCharge(m, cost, `A ${bucket} s clip`);
    return { job: view(await enqueue("export", { findId: f.id, clipId: clip.id, spec, seconds, firstFree }, { credits_charged: charged, mockUser: m ? body.mockUser : null, watermark: m?.neverPaid === true })), charged, wouldCost: cost, balance: m?.balance ?? null };
  }
  if (a === "status") return { job: view(await loadJob(String(body.id ?? ""))) };
  if (a === "list") {
    const ids = existsSync(JOBS) ? await readdir(JOBS) : [];
    const jobs = (await Promise.all(ids.map(loadJob))).filter(Boolean).sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(0, 20);
    return { jobs: jobs.map(view) };
  }
  // Reddit Story "Import from link": one request to that one post (no crawling); free
  if (a === "reddit_import") {
    try { return { post: await importRedditPost(String(body.url ?? "")) }; } catch (e) {
      const code = ["BAD_REDDIT_LINK", "REDDIT_NSFW"].includes(e.message) ? e.message : "REDDIT_LINK_FAILED";
      throw Object.assign(new Error(code), { status: code === "BAD_REDDIT_LINK" ? 400 : 422 });
    }
  }
  // Reddit Story "Write it for me": one Claude Haiku call (~$0.002, key from .env.local); free for the user
  if (a === "reddit_write") {
    const idea = String(body.idea ?? "").trim();
    if (idea.length < 3 || idea.length > REDDIT_IDEA_MAX) throw Object.assign(new Error("BAD_IDEA"), { status: 400 });
    if (!KEY) throw Object.assign(new Error("WRITE_FAILED"), { status: 503 });
    const mode = ["ask", "doc"].includes(body.mode) ? body.mode : "story";
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    let r;
    try { r = readWrite(await new Anthropic({ apiKey: KEY }).messages.create(writeRequest(idea, mode, Number(body.length) || 60)), mode); }
    catch (e) { throw Object.assign(new Error(e.message === "WRITE_REFUSED" ? "WRITE_REFUSED" : "WRITE_FAILED"), { status: 422 }); }
    log("reddit_write", mode, `$${r.usd}`);
    return { title: r.title, body: r.body, answers: r.answers, usd: r.usd, left: null };
  }
  // "Shorten to fit" (owner 2026-12-09): one real Claude Haiku call (~$0.002, key from .env.local); free for the user
  if (a === "shorten") {
    const mode = ["ask", "doc"].includes(body.mode) ? body.mode : "story";
    const seconds = Number(body.seconds);
    if (!(seconds >= 15 && seconds <= 300)) throw Object.assign(new Error("BAD_LENGTH"), { status: 400 });
    if (!KEY) throw Object.assign(new Error("SHORTEN_FAILED"), { status: 503 });
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    let r;
    try {
      const ai = new Anthropic({ apiKey: KEY });
      r = await shortenToFit((req) => ai.messages.create(req), { mode, title: body.title, body: body.body, answers: body.answers, seconds });
    }
    catch { throw Object.assign(new Error("SHORTEN_FAILED"), { status: 422 }); }
    log("shorten", mode, `${r.usd}`);
    return { body: r.body, answers: r.answers, usd: r.usd, left: null };
  }
  if (a === "doctext") {
    const f = await uploadPath(body.uploadId);
    if (!f) throw Object.assign(new Error("NO_UPLOAD"), { status: 404 });
    const r = await py("cards.py", ["text", f]);
    return { text: r.text.slice(0, CLIP_STORY_MAX) };
  }
  if (a === "analyze" && body.url) {
    // a link: its length + title right away (a finished job, like the worker's link analyze)
    let link;
    try { link = parseLink(body.url); } catch (e) { throw Object.assign(new Error(e.message), { status: 400 }); }
    const i = await linkInfo(link).catch(blockedOrNull);
    if (!i?.duration) throw Object.assign(new Error("LINK_UNREADABLE"), { status: 422 });
    const j = await saveJob({ id: randomUUID(), kind: "analyze", status: "done", progress: 100, params: { url: link.url, provider: link.provider }, result: { duration: i.duration, title: i.title }, created_at: new Date().toISOString(), local: true });
    return { job: view(j) };
  }
  if (a === "analyze") {
    const src = await uploadPath(body.uploadId);
    if (!src) throw Object.assign(new Error("NO_UPLOAD"), { status: 404 });
    return { job: view(await enqueue("analyze", { uploadId: body.uploadId, findMoments: body.findMoments === true, length: Number(body.length) || 30, hint: String(body.hint ?? "").slice(0, 200) })) };
  }
  if (a === "render") {
    const t = clippingTemplate(body.template);
    if (!t) throw Object.assign(new Error("UNKNOWN_TEMPLATE"), { status: 400 });
    let analysis = null;
    if (t.kind === "streamer") {
      if (!(await uploadPath(body.uploadId))) throw Object.assign(new Error("NO_UPLOAD"), { status: 404 });
      const an = body.analyzeId ? await loadJob(String(body.analyzeId)) : null;
      analysis = an?.status === "done" && an.params?.uploadId === body.uploadId ? an.result : null;
    }
    // the same check as clipping-api (supabase/functions/_shared/clipping/requests.js)
    const params = { ...renderParams(body, analysis), watermark: false };
    const m = mockOf(body);
    // (rewards wheel) a won prize: this template, its length, nothing charged; used when the job is done, back if it fails
    const prize = body.prizeId ? wheelTakePrize(body.mockUser, String(body.prizeId), t.id) : null;
    if (prize) params.options.length = prize.length_sec;
    let charged = 0, j = null;
    try {
      charged = prize ? 0 : mockCharge(m, clipPriceFor(t.id, params.options.length), `A ${params.options.length} s ${t.name} video`);
      j = await enqueue("render", prize ? { ...params, prizeId: prize.id } : params, { credits_charged: charged, mockUser: m ? body.mockUser : null, watermark: m?.neverPaid === true });
    } catch (e) { wheelReleasePrize(prize); throw e; }
    wheelAttachPrize(prize, j.id);
    return { job: view(j), charged, balance: m?.balance ?? null, prize: prize ? { id: prize.id } : null };
  }
  throw Object.assign(new Error("UNKNOWN_ACTION"), { status: 400 });
}

// ---------------------------------------------------------------- http
http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (req.method === "POST" && url.pathname === "/upload") {
      const name = String(url.searchParams.get("name") ?? "file");
      const ext = extname(name).slice(1).toLowerCase();
      const isVideo = CLIP_UPLOAD.exts.includes(ext), isDoc = CLIP_DOC_TYPES.exts.includes(ext), isImage = CLIP_MEDIA.imageExts.includes(ext), isAudio = CLIP_AUDIO.exts.includes(ext);
      if (!isVideo && !isDoc && !isImage && !isAudio) return fail(res, 400, "BAD_FILE_TYPE");
      const max = isVideo ? CLIP_UPLOAD.maxBytes : isImage ? CLIP_MEDIA.maxImageBytes : isAudio ? CLIP_AUDIO.maxBytes : CLIP_DOC_TYPES.maxBytes;
      if (Number(req.headers["content-length"] ?? 0) > max) return fail(res, 413, "FILE_TOO_BIG");
      const id = randomUUID(), dir = join(UPLOADS, id);
      await mkdir(dir, { recursive: true });
      const tmp = join(dir, "partial"), out = createWriteStream(tmp);
      let bytes = 0, tooBig = false;
      req.on("data", (d) => { bytes += d.length; if (bytes > max && !tooBig) { tooBig = true; req.destroy(); } });
      req.pipe(out);
      out.on("finish", async () => {
        if (tooBig) return fail(res, 413, "FILE_TOO_BIG");
        await rename(tmp, join(dir, `source.${ext}`));
        log("upload", id.slice(0, 8), name, Math.round(bytes / 1e6), "MB");
        send(res, 200, { uploadId: id, name, bytes, path: `uploads/${id}/source.${ext}` });
      });
      return undefined;
    }
    if (req.method === "GET" && url.pathname.startsWith("/files/")) {
      const f = resolve(HOME, decodeURIComponent(url.pathname.slice(7)));
      if (!f.startsWith(HOME + sep) || !existsSync(f)) { res.writeHead(404, cors); return res.end(); }
      const size = statSync(f).size, type = { ".mp4": "video/mp4", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".zip": "application/zip", ".mov": "video/quicktime", ".webm": "video/webm" }[extname(f).toLowerCase()] ?? "application/octet-stream";
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
      if (m) {
        const start = m[1] ? Number(m[1]) : 0, end = m[2] ? Number(m[2]) : size - 1;
        res.writeHead(206, { ...cors, "content-type": type, "content-length": end - start + 1, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes" });
        return createReadStream(f, { start, end }).pipe(res);
      }
      res.writeHead(200, { ...cors, "content-type": type, "content-length": size, "accept-ranges": "bytes" });
      return createReadStream(f).pipe(res);
    }
    if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true, gameplay: GAMEPLAY.length });
    if (req.method === "POST" && url.pathname === "/api") {
      let raw = "";
      for await (const c of req) { raw += c; if (raw.length > 2_000_000) return fail(res, 413, "TOO_MUCH"); }
      let body = {};
      try { body = JSON.parse(raw || "{}"); } catch { return fail(res, 400, "BAD_INPUT"); }
      try { return send(res, 200, await api(body)); } catch (e) { return fail(res, e.status ?? 500, String(e?.message ?? e).slice(0, 300), e.code ? { code: e.code, price: e.price, balance: e.balance, buy_url: e.buy_url } : {}); }
    }
    res.writeHead(404, cors); res.end();
  } catch (e) { fail(res, 500, String(e?.message ?? e)); }
}).listen(PORT, "127.0.0.1", async () => {
  await mkdir(UPLOADS, { recursive: true }); await mkdir(JOBS, { recursive: true });
  // jobs left queued or running when the server stopped are failed (nothing resumes on its own)
  for (const id of await readdir(JOBS)) { const j = await loadJob(id); if (j && ["queued", "running"].includes(j.status)) { j.status = "failed"; j.error = "The local server stopped"; await saveJob(j); } }
  log(`clipping local test API on http://127.0.0.1:${PORT} (${GAMEPLAY.length} gameplay clips; files in ${HOME})`);
});
