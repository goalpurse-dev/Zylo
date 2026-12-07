// THE CLIPPING STUDIO WORKER (owner 2026-12-07): an on-demand Fly machine (app zyvo-clipping), the same pattern as the
// Nightmare Wheel worker. Woken by clipping-api (/wake, Bearer WORKER_TOKEN); claims queued jobs one at a time
// (clip_claim) and runs scripts/clipping (ffmpeg + MediaPipe + faster-whisper + Kokoro, all on the CPU, free):
//   analyze : the upload -> facecam box + preview frame (+ best moments: whisper base + one Claude Haiku call)
//   render  : one 1080x1920 video -> clipping/<user>/<job>/video.mp4
//   doctext : the text of a PDF / Word / text file
// Uploads and gameplay are downloaded to /tmp (gameplay is cached for the machine's life). With nothing queued for
// IDLE_SEC it exits: the machine stops and costs nothing but its disk. Uploads older than KEEP_UPLOAD_DAYS are removed.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, WORKER_TOKEN, MACHINE_USD_PER_SEC, IDLE_SEC.
import http from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir, hostname } from "node:os";
import { join, extname } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { analyzeUpload, renderJob } from "../job.mjs";
import { py } from "../render.mjs";

const IDLE_SEC = Number(process.env.IDLE_SEC ?? 90);
const USD_PER_SEC = Number(process.env.MACHINE_USD_PER_SEC ?? 0.0000496);
const KEEP_UPLOAD_DAYS = Number(process.env.KEEP_UPLOAD_DAYS ?? 3);
const WORKER = process.env.FLY_MACHINE_ID ?? hostname();
const BUCKET = "clipping", GAMEPLAY_BUCKET = "clipping-gameplay";
const TMP = join(tmpdir(), "clip");
const GP_CACHE = join(tmpdir(), "clip-gameplay");
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const log = (...a) => console.log(new Date().toISOString(), ...a);
const update = async (id, patch) => {
  const { error } = await db.from("clip_jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) log("update failed", id, error.message);
};
async function download(bucket, path, file) {
  if (existsSync(file)) return file;
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error) throw new Error(`DOWNLOAD ${path}: ${error.message}`);
  await mkdir(join(file, ".."), { recursive: true });
  await writeFile(file, Buffer.from(await data.arrayBuffer()));
  return file;
}
const upload = async (path, file, type) => {
  const { error } = await db.storage.from(BUCKET).upload(path, await readFile(file), { contentType: type, upsert: true });
  if (error) throw new Error(`UPLOAD ${path}: ${error.message}`);
  return path;
};
// the gameplay library lives in the private bucket clipping-gameplay/<id>.<ext> (scripts/clipping/gameplay.mjs --upload)
const gameplayFile = async (g) => download(GAMEPLAY_BUCKET, `${g.id}${extname(g.file).toLowerCase()}`, join(GP_CACHE, `${g.id}${extname(g.file).toLowerCase()}`));

async function processJob(job) {
  const t0 = Date.now();
  const dir = join(TMP, job.id), work = join(dir, "work");
  await mkdir(work, { recursive: true });
  const p = job.params ?? {};
  log(job.id, job.kind, JSON.stringify({ ...p, story: p.story ? "(text)" : undefined }));
  let patch = {}, haikuUsd = 0;
  try {
    const source = p.path ? await download(BUCKET, p.path, join(dir, `source${extname(p.path)}`)) : null;
    if (job.kind === "analyze") {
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
      const r = await renderJob({
        job: { ...p, source, watermark: job.watermark === true }, work, out,
        gameplayOpts: { resolveFile: (g) => join(GP_CACHE, `${g.id}${extname(g.file).toLowerCase()}`) },
        beforeRender: async (g) => { if (g) await gameplayFile(g); },
        onStep: (s) => update(job.id, { step: s, progress: steps[s] ?? 50 }),
      });
      const video = await upload(`${job.user_id}/${job.id}/video.mp4`, out, "video/mp4");
      patch = { video_path: video, result: { seconds: r.seconds, captions: r.captions, gameplay: r.gameplay, steps: r.steps, mask: r.mask ?? null } };
    }
    const seconds = Math.round((Date.now() - t0) / 1000);
    const machineUsd = +(seconds * USD_PER_SEC).toFixed(4);
    await update(job.id, { ...patch, status: "done", progress: 100, cost: { machineSeconds: seconds, machineUsd, haikuUsd, total: +(machineUsd + haikuUsd).toFixed(4) } });
    log(job.id, `${job.kind} done in ${seconds} s ($${machineUsd} machine, $${haikuUsd} Haiku)`);
  } catch (e) {
    log(job.id, "FAILED", e?.stack ?? e);
    const seconds = Math.round((Date.now() - t0) / 1000);
    await update(job.id, { status: "failed", error: String(e?.message ?? e).slice(0, 500), cost: { machineSeconds: seconds, machineUsd: +(seconds * USD_PER_SEC).toFixed(4), haikuUsd } });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** uploads older than KEEP_UPLOAD_DAYS: the file and its row go (videos made from them stay) */
async function cleanup() {
  const before = new Date(Date.now() - KEEP_UPLOAD_DAYS * 86_400_000).toISOString();
  const { data } = await db.from("clip_uploads").select("id, path").lt("created_at", before).limit(200);
  if (!data?.length) return;
  await db.storage.from(BUCKET).remove(data.map((u) => u.path));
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
