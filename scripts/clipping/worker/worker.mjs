// THE CLIPPING STUDIO WORKER (owner 2026-12-07): an on-demand Fly machine (app zyvo-clipping), the same pattern as the
// Nightmare Wheel worker. Woken by clipping-api (/wake, Bearer WORKER_TOKEN); claims queued jobs one at a time
// (clip_claim) and runs scripts/clipping (ffmpeg + MediaPipe + faster-whisper + Kokoro, all on the CPU, free):
//   analyze : the upload -> facecam box + preview frame (+ best moments: whisper base + one Claude Haiku call)
//   render  : one 1080x1920 video -> clipping/<user>/<job>/video.mp4
//   doctext : the text of a PDF / Word / text file
//   find    : v2 AI clip finder -> clipping/<user>/<job>/<clip>/{clip.mp4, thumb.webp, source.mp4} + clips.zip, then
//             pings clipping-api (worker_done) for the "your clips are ready" email
//   export  : v2 editor export of one clip (its edit spec) -> clipping/<user>/<job>/video.mp4
// Uploads and gameplay are downloaded to /tmp (gameplay is cached for the machine's life). With nothing queued for
// IDLE_SEC it exits: the machine stops and costs nothing but its disk. Uploads older than KEEP_UPLOAD_DAYS are removed.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, WORKER_TOKEN, MACHINE_USD_PER_SEC, IDLE_SEC.
// (owner 2026-12-16) NEW files go to Cloudflare R2 (R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT [, R2_BUCKET,
// R2_PUBLIC_URL], or one R2_S3_URL) under clipping/<path>, stored in the row as "r2:clipping/<path>" and served from
// https://media.tryzyvo.com. Old paths (no "r2:") stay in the Supabase bucket and keep working until they expire.
// Without R2 env (or CLIP_STORAGE=supabase) everything stays in Supabase as before.
import http from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir, hostname } from "node:os";
import { join, extname } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { analyzeUpload, renderJob, pickGameplay } from "../job.mjs";
import { FFMPEG, py, run, thumbArgs } from "../render.mjs";
import { storyEditorClip } from "../storyEditor.mjs";
import { PREVIEW_SECONDS, previews } from "../../creator-hub/preview.mjs";
import { findClips, zipClips } from "../finder.mjs";
import { renderSpec } from "../spec.mjs";
import { parseLink, linkInfo } from "../sources.mjs";
import { gameplayById } from "../../../supabase/functions/_shared/clipping/gameplay.js";
import { r2Config, r2Put, r2Get, r2Delete, isR2Path, r2Key, clipKey, isOwnClipUpload } from "../../../supabase/functions/_shared/clipping/r2.js";

const IDLE_SEC = Number(process.env.IDLE_SEC ?? 90);
const USD_PER_SEC = Number(process.env.MACHINE_USD_PER_SEC ?? 0.0000496);
const KEEP_UPLOAD_DAYS = Number(process.env.KEEP_UPLOAD_DAYS ?? 3);
const WORKER = process.env.FLY_MACHINE_ID ?? hostname();
const BUCKET = "clipping", GAMEPLAY_BUCKET = "clipping-gameplay";
const TMP = join(tmpdir(), "clip");
const GP_CACHE = join(tmpdir(), "clip-gameplay");
const R2 = process.env.CLIP_STORAGE === "supabase" ? null : r2Config((k) => process.env[k]);
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const log = (...a) => console.log(new Date().toISOString(), ...a);
const update = async (id, patch) => {
  const { error } = await db.from("clip_jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) log("update failed", id, error.message);
};
async function download(bucket, path, file) {
  if (existsSync(file)) return file;
  await mkdir(join(file, ".."), { recursive: true });
  if (isR2Path(path)) {
    if (!R2) throw new Error(`DOWNLOAD ${path}: R2 is not set up on this worker`);
    await writeFile(file, await r2Get(R2, r2Key(path)));
    return file;
  }
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error) throw new Error(`DOWNLOAD ${path}: ${error.message}`);
  await writeFile(file, Buffer.from(await data.arrayBuffer()));
  return file;
}
const upload = async (path, file, type) => {
  if (R2) return r2Put(R2, clipKey(path), await readFile(file), type);
  const { error } = await db.storage.from(BUCKET).upload(path, await readFile(file), { contentType: type, upsert: true });
  if (error) throw new Error(`UPLOAD ${path}: ${error.message}`);
  return path;
};
// the gameplay library lives in the private bucket clipping-gameplay/<id>.<ext> (scripts/clipping/gameplay.mjs --upload)
const gameplayFile = async (g) => download(GAMEPLAY_BUCKET, `${g.id}${extname(g.file).toLowerCase()}`, join(GP_CACHE, `${g.id}${extname(g.file).toLowerCase()}`));

// (creator hub, owner 2026-12-24) the free preview of a Reddit Story: the same card, voice and gameplay, stopped after 5
// seconds; the gameplay clip and its start second are kept for the full video
const hub = previews({
  db, worker: WORKER, template: "clipping-reddit", usdPerSec: USD_PER_SEC, log,
  async make(v, out) {
    const work = join(TMP, `hub-${v.id}-${v.attempts}`);
    await mkdir(work, { recursive: true });
    try {
      const r = await renderJob({
        job: { ...v.job, id: v.id, previewSeconds: PREVIEW_SECONDS, watermark: false }, work, out,
        gameplayOpts: { resolveFile: (g) => join(GP_CACHE, `${g.id}${extname(g.file).toLowerCase()}`) },
        beforeRender: async (g) => { if (g) await gameplayFile(g); },
      });
      return { saved: { gameplayPick: { id: r.gameplay, start: r.gameplayStart } }, usd: 0 };
    } finally { await rm(work, { recursive: true, force: true }).catch(() => {}); }
  },
});

async function processJob(job) {
  const t0 = Date.now();
  const dir = join(TMP, job.id), work = join(dir, "work");
  await mkdir(work, { recursive: true });
  const p = job.params ?? {};
  log(job.id, job.kind, JSON.stringify({ ...p, story: p.story ? "(text)" : undefined }));
  let patch = {}, haikuUsd = 0, voiceCost = null; // voiceCost: a Gemini story voice (owner 2026-12-15), else null (free Kokoro)
  try {
    if (job.kind === "analyze" && p.url) {
      // a link: only its length and title (yt-dlp / ffprobe metadata, nothing downloaded)
      const i = await linkInfo(parseLink(p.url));
      if (!i?.duration) throw new Error("LINK_UNREADABLE");
      patch = { result: { duration: i.duration, title: i.title, width: i.width, height: i.height, provider: p.provider } };
    } else if (job.kind === "find") {
      haikuUsd = await runFind(job, dir, work);
    } else if (job.kind === "export") {
      const clipSource = await download(BUCKET, p.source, join(dir, "clip-source.mp4"));
      const out = join(dir, "video.mp4");
      const steps = { track: 15, matte: 30, layout: 45, hook: 55, translate: 60, encode: 80 };
      const r = await renderSpec({
        spec: p.spec, sourceFile: clipSource, work, out,
        // the user's own uploads only (logo, b-roll, intro, outro): clipping-api checked the prefix too
        resolveMedia: async (path) => (/^https:/.test(path) ? fetchMedia(path, join(dir, "media")) : isOwnClipUpload(path, job.user_id) ? download(BUCKET, path, join(dir, "media", path.replace(/[^\w.-]+/g, "_"))) : null),
        gameplay: async (g, len) => { const pick = pickGameplay(g?.id ?? "random", len, { resolveFile: (x) => join(GP_CACHE, `${x.id}${extname(x.file).toLowerCase()}`) }); if (pick) await gameplayFile(gameplayById(pick.id)); return pick; },
        onStep: (s) => update(job.id, { step: s, progress: steps[s] ?? 50 }),
      });
      const video = await upload(`${job.user_id}/${job.id}/video.mp4`, out, "video/mp4");
      patch = { video_path: video, result: { seconds: r.seconds, steps: r.steps, layouts: r.layouts } };
    }
    const source = !["find", "export"].includes(job.kind) && p.path ? await download(BUCKET, p.path, join(dir, `source${extname(p.path)}`)) : null;
    if (job.kind === "find" || job.kind === "export" || (job.kind === "analyze" && p.url)) { /* done above */ }
    else if (job.kind === "analyze") {
      const r = await analyzeUpload({ source, work, options: { length: p.length }, findMomentsToo: p.findMoments, anthropicKey: process.env.ANTHROPIC_API_KEY, hint: p.hint });
      haikuUsd = r.cost?.haiku ?? 0;
      const preview = r.preview ? await upload(`${job.user_id}/${job.id}/preview.jpg`, r.preview, "image/jpeg") : null;
      patch = { result: { width: r.width, height: r.height, duration: r.duration, hasAudio: r.hasAudio, box: r.box, faceSeen: r.faceSeen, samples: r.samples, previewTime: r.previewTime, moments: r.moments ?? null }, preview_path: preview };
    } else if (job.kind === "doctext") {
      const r = await py("cards.py", ["text", source]);
      patch = { result: { text: r.text } };
    } else {
      // the gameplay clip is picked inside renderJob; its file comes from the bucket (cached for the machine's life)
      const out = join(dir, "video.mp4");
      const steps = { transcribe: 20, matte: 45, voice: 30, card: 60, document: 60, encode: 80 };
      // Reddit Story: the user's own background video / avatar picture / voiceover (paths checked by clipping-api: their own uploads)
      const own = (k) => (p[k] && isOwnClipUpload(p[k], job.user_id) ? download(BUCKET, p[k], join(dir, `${k}${extname(p[k])}`)) : null);
      const bgFile = await own("bgPath"), avatarFile = await own("avatarPath"), voiceFile = await own("voicePath"), logoFile = await own("logoPath");
      const r = await renderJob({
        job: { ...p, source, bgFile, avatarFile, voiceFile, logoFile, watermark: job.watermark === true, editorOut: join(dir, "editor-source.mp4") }, work, out,
        gameplayOpts: { resolveFile: (g) => join(GP_CACHE, `${g.id}${extname(g.file).toLowerCase()}`) },
        beforeRender: async (g) => { if (g) await gameplayFile(g); },
        onStep: (s) => update(job.id, { step: s, progress: steps[s] ?? 50 }),
      });
      voiceCost = r.voice?.provider === "gemini" ? { provider: "gemini", model: r.voice.model, voice: r.voice.name, audioSeconds: r.voice.audioSeconds, tokens: r.voice.tokens, usd: r.voice.usd } : null;
      const video = await upload(`${job.user_id}/${job.id}/video.mp4`, out, "video/mp4");
      // round 7: story videos open in the editor (a caption-free copy + its words, one clip like a found one)
      let clips = null;
      const clip = r.editor && existsSync(r.editor.file) ? storyEditorClip({ result: r, title: r.title ?? String(p.story?.text ?? "").split("\n")[0], watermark: job.watermark === true }) : null;
      if (clip) {
        const thumb = join(dir, "thumb.webp");
        await run(FFMPEG, thumbArgs(Math.max(0.5, (r.cardEnd || 2) - 0.6), out, thumb));
        const files = { video, source: await upload(`${job.user_id}/${job.id}/editor-source.mp4`, r.editor.file, "video/mp4"), thumb: await upload(`${job.user_id}/${job.id}/thumb.webp`, thumb, "image/webp") };
        clips = [{ ...clip, files }];
      }
      patch = { video_path: video, result: { seconds: r.seconds, captions: r.captions, gameplay: r.gameplay, steps: r.steps, mask: r.mask ?? null, ...(clips ? { title: clip.title, clips } : {}) } };
    }
    const seconds = Math.round((Date.now() - t0) / 1000);
    const machineUsd = +(seconds * USD_PER_SEC).toFixed(4);
    const voiceUsd = voiceCost?.usd ?? 0;
    await update(job.id, { ...patch, status: "done", progress: 100, cost: { machineSeconds: seconds, machineUsd, haikuUsd, ...(voiceCost ? { voice: voiceCost, voiceUsd } : {}), total: +(machineUsd + haikuUsd + voiceUsd).toFixed(4) } });
    if (job.kind === "find") await notify(job.id);
    log(job.id, `${job.kind} done in ${seconds} s ($${machineUsd} machine, $${haikuUsd} Haiku${voiceCost ? `, $${voiceUsd} Gemini voice, ${voiceCost.audioSeconds} s audio` : ""})`);
  } catch (e) {
    log(job.id, "FAILED", e?.stack ?? e);
    const seconds = Math.round((Date.now() - t0) / 1000);
    await update(job.id, { status: "failed", error: String(e?.message ?? e).slice(0, 500), cost: { machineSeconds: seconds, machineUsd: +(seconds * USD_PER_SEC).toFixed(4), haikuUsd } });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** a Quick Generate result (clipping-api allowed its host) -> a local file; 200 MB at most */
async function fetchMedia(url, dir) {
  await mkdir(dir, { recursive: true });
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 200 * 1024 * 1024) return null;
  const ext = (new URL(url).pathname.match(/\.(png|jpe?g|webp|mp4|mov|webm)$/i)?.[1] ?? (String(r.headers.get("content-type")).includes("video") ? "mp4" : "png")).toLowerCase();
  const f = join(dir, `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`);
  await writeFile(f, buf);
  return f;
}

/** v2: the AI clip finder for one job; clips are uploaded and written to the row as they come (the page shows them) */
async function runFind(job, dir, work) {
  const p = job.params ?? {};
  const source = p.source?.url ? { link: parseLink(p.source.url) } : { file: await download(BUCKET, p.source.path, join(dir, `source${extname(p.source.path)}`)) };
  const result = { clips: [], ready: 0, total: null, title: p.source?.title ?? p.source?.name ?? "" };
  const r = await findClips({
    source, range: p.range, prompt: p.prompt, lengthPick: p.length, count: p.count ?? null, captionsLang: p.captionsLang, watermark: job.watermark === true, work,
    anthropicKey: process.env.ANTHROPIC_API_KEY,
    onProgress: (pct, stage) => update(job.id, { progress: pct, step: stage }),
    upload: async (c) => {
      const base = `${job.user_id}/${job.id}/${c.id}`;
      const files = {
        video: await upload(`${base}/clip.mp4`, c.files.video, "video/mp4"),
        thumb: await upload(`${base}/thumb.webp`, c.files.thumb, "image/webp"),
        source: await upload(`${base}/source.mp4`, c.files.source, "video/mp4"),
      };
      return { ...c, files };
    },
    onClip: async (c, n) => { result.clips.push(c); result.ready = n.ready; result.total = n.total; await update(job.id, { result }); },
  });
  // the zip of all clips: made from the local files (still on disk), then uploaded
  await update(job.id, { step: "zip", progress: 99 });
  const local = r.clips.map((c) => ({ ...c, files: { video: join(work, c.id, "clip.mp4") } }));
  const zip = await upload(`${job.user_id}/${job.id}/clips.zip`, await zipClips(local, join(dir, "clips.zip")), "application/zip");
  const { clips, ...rest } = r;
  await update(job.id, { result: { ...rest, waveform: undefined, clips, ready: clips.length, total: clips.length, zip, title: r.title || result.title } });
  return r.usd ?? 0;
}

/** tells clipping-api a search is done (it sends the "your clips are ready" email through the email gate) */
async function notify(id) {
  const url = process.env.CLIP_API_URL ?? `${process.env.SUPABASE_URL}/functions/v1/clipping-api`;
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-clip-worker": process.env.WORKER_TOKEN ?? "", authorization: `Bearer ${process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY}` }, body: JSON.stringify({ action: "worker_done", id }) });
    log(id, "notify", r.status, (await r.text()).slice(0, 120));
  } catch (e) { log(id, "notify failed", e?.message ?? e); }
}

/** uploads older than KEEP_UPLOAD_DAYS: the file and its row go (videos made from them stay) */
async function cleanup() {
  const before = new Date(Date.now() - KEEP_UPLOAD_DAYS * 86_400_000).toISOString();
  const { data } = await db.from("clip_uploads").select("id, path").lt("created_at", before).limit(200);
  if (!data?.length) return;
  const old = data.filter((u) => !isR2Path(u.path)).map((u) => u.path);
  if (old.length) await db.storage.from(BUCKET).remove(old);
  for (const u of data.filter((x) => isR2Path(x.path))) if (R2) await r2Delete(R2, r2Key(u.path)).catch((e) => log("r2 delete failed", u.path, e?.message ?? e));
  await db.from("clip_uploads").delete().in("id", data.map((u) => u.id));
  log("cleanup: removed", data.length, "old uploads");
}

let busy = false;
let lastWork = Date.now();
async function drain() {
  if (busy) return;
  busy = true;
  try {
    for (;;) {
      if (await hub.drain()) lastWork = Date.now(); // a preview is a few seconds: it never waits behind a queue of full videos
      const { data: job, error } = await db.rpc("clip_claim", { p_worker: WORKER });
      if (error) { log("claim failed", error.message); break; }
      if (!job?.id) break;
      await processJob(job);
      lastWork = Date.now();
    }
    await cleanup().catch((e) => log("cleanup failed", e?.message ?? e));
  } finally { busy = false; }
}

http.createServer((req, res) => {
  if (req.url === "/health") { res.writeHead(200); return res.end("ok"); }
  if (req.url === "/wake" && req.method === "POST") {
    if (!process.env.WORKER_TOKEN || req.headers.authorization !== `Bearer ${process.env.WORKER_TOKEN}`) { res.writeHead(401); return res.end(); }
    lastWork = Date.now();
    drain();
    res.writeHead(202);
    return res.end("awake");
  }
  res.writeHead(404); res.end();
}).listen(Number(process.env.PORT ?? 8080), () => log(`clipping worker ${WORKER} listening`));
drain();
setInterval(() => {
  if (busy) return;
  if (Date.now() - lastWork > IDLE_SEC * 1000) { log("idle: stopping"); process.exit(0); }
  drain();
}, 10_000);
