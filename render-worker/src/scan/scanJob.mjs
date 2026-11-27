// A REFERENCE SCAN machine (owner 2026-11-26). Started by reference-api with one job in REFERENCE_SCAN_JOB:
//   { scanId, source: { kind: "upload", url } | { kind: "link", url, site }, uploads: { sheet: { path, uploadUrl },
//     thumbs: [{ path, uploadUrl }] }, callbackUrl, token }
// It gets the video (a signed link to the user's upload, or the public post through yt-dlp), runs the free half
// (ffscan.mjs) and the paid half (analyze.mjs), uploads the shot thumbnails and the contact sheet, and reports the
// breakdown (or the failure) to reference-api. The video itself never leaves this machine and is gone when it stops.
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { ffScan } from "./ffscan.mjs";
import { analyze } from "./analyze.mjs";
import { REFERENCE } from "../../../supabase/functions/_shared/reference/breakdown.js";

const env = (k, d) => process.env[k] ?? d;
const WORK = env("WORK_DIR", "/tmp/scan");
const USD_PER_SECOND = Number(env("MACHINE_USD_PER_SECOND", "0"));
const t0 = Date.now();

async function report(job, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(job.callbackUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "scan_report", scanId: job.scanId, token: job.token, ...body }), signal: AbortSignal.timeout(30_000) });
      if (res.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
}
const step = (job, id) => report(job, { step: id });

async function download(url, file) {
  const res = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`DOWNLOAD ${res.status}`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > REFERENCE.maxVideoBytes) throw new Error("TOO_BIG");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > REFERENCE.maxVideoBytes) throw new Error("TOO_BIG");
  await writeFile(file, buf);
}

/** a public TikTok / YouTube Shorts / Instagram post, with yt-dlp (in the scan image); never a private or logged-in post */
function importLink(url, file) {
  return new Promise((resolve, reject) => {
    const args = ["--no-playlist", "--no-cookies", "--max-filesize", String(REFERENCE.maxVideoBytes), "--match-filter", `duration <= ${REFERENCE.maxVideoSec}`, "-f", "mp4/best[ext=mp4]/best", "-o", file, url];
    const p = spawn(env("YTDLP", "yt-dlp"), args, { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(file) : reject(new Error(`LINK_IMPORT ${err.slice(-200)}`))));
  });
}

async function upload(target, file, type = "image/jpeg") {
  const res = await fetch(target.uploadUrl, { method: "PUT", headers: { "Content-Type": type, "x-upsert": "true" }, body: await readFile(file), signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`UPLOAD ${res.status}`);
  return target.path;
}

async function main() {
  const job = JSON.parse(env("REFERENCE_SCAN_JOB", "{}"));
  const dir = path.join(WORK, String(job.scanId));
  await mkdir(dir, { recursive: true });
  try {
    await step(job, "downloading");
    const video = path.join(dir, "source.mp4");
    if (job.source?.kind === "link") await importLink(job.source.url, video); else await download(job.source.url, video);
    await step(job, "cutting");
    const ff = await ffScan(video, dir);
    await step(job, "listening");
    const breakdown = await analyze(ff, { elevenKey: env("ELEVENLABS_KEY"), openaiKey: env("OPENAI_API_KEY"), anthropicKey: env("ANTHROPIC_API_KEY"), onStep: () => step(job, "watching") });
    // the shot thumbnails (each shot's middle frame) and the contact sheet go to storage; the frames' local paths become those paths
    // (the same shots as the contact sheet: at most 30, sampled evenly over a long edit)
    const thumbs = job.uploads?.thumbs ?? [];
    for (const s of breakdown.shots) s.keyframes = [];
    for (const [k, shotNo] of ff.sheet.order.entries()) {
      const target = thumbs[k], s = breakdown.shots.find((x) => x.i === shotNo), local = ff.shots.find((x) => x.i === shotNo);
      if (target && s && local) s.keyframes = [await upload(target, local.keyframes[1]).catch(() => null)].filter(Boolean);
    }
    breakdown.sheet = job.uploads?.sheet ? await upload(job.uploads.sheet, ff.sheet.file).catch(() => null) : null;
    const machineUsd = Math.round(((Date.now() - t0) / 1000) * USD_PER_SECOND * 10000) / 10000;
    breakdown.cost.parts.push({ part: "machine", usd: machineUsd, estimate: true });
    breakdown.cost.usd = Math.round((breakdown.cost.usd + machineUsd) * 10000) / 10000;
    await report(job, { step: "done", ok: true, breakdown });
  } catch (e) {
    const msg = String(e?.message ?? e);
    console.error("[reference-scan]", msg);
    await report(job, { step: "done", ok: false, error: msg.slice(0, 300) });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

if (process.env.REFERENCE_SCAN_JOB) main();
