// THE REFERENCE SCAN, ffmpeg half (owner 2026-11-26): exact cuts -> shots, keyframes (first / middle / last of each
// shot), one contact sheet of the middle frames for the vision call, the audio (loudness, silences) and a small MP3 for
// the transcript. No paid calls here; analyze.mjs adds the transcript and the vision read.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { REFERENCE, shotsFromCuts } from "../../../supabase/functions/_shared/reference/breakdown.js";

const FFMPEG = process.env.FFMPEG ?? "ffmpeg", FFPROBE = process.env.FFPROBE ?? "ffprobe";

function run(bin, args, { input = null } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: [input ? "pipe" : "ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; if (err.length > 4e6) err = err.slice(-2e6); });
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve({ out, err }) : reject(new Error(`${path.basename(bin)} exited ${code}: ${err.slice(-400)}`))));
  });
}

/** sha256 of the file: the cache key (a video already scanned is never scanned again) */
export function fileHash(file) {
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    createReadStream(file).on("data", (d) => h.update(d)).on("end", () => resolve(h.digest("hex"))).on("error", reject);
  });
}

export async function probe(file) {
  const { out } = await run(FFPROBE, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file]);
  const j = JSON.parse(out);
  const v = j.streams.find((s) => s.codec_type === "video");
  const a = j.streams.find((s) => s.codec_type === "audio");
  if (!v) throw new Error("NO_VIDEO_STREAM");
  const [num, den] = String(v.avg_frame_rate ?? "30/1").split("/").map(Number);
  return { seconds: Number(j.format.duration), bytes: Number(j.format.size), width: v.width, height: v.height, fps: den ? num / den : 30, hasAudio: Boolean(a) };
}

/** the cut times: ffmpeg's scene score over every frame (showinfo prints the time of each frame that passes) */
export async function cuts(file, threshold = REFERENCE.sceneThreshold) {
  const { err } = await run(FFMPEG, ["-hide_banner", "-nostdin", "-i", file, "-an", "-vf", `select='gt(scene,${threshold})',showinfo`, "-f", "null", "-"]);
  return [...err.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
}

/**
 * A second cut finder for clean 3D renders: hard cuts between frames of the same colours (a yard, then the same yard
 * underground) fool the scene score. Tiny grayscale frames at 10 fps; a cut is a frame-to-frame change far above the
 * video's usual motion (6x the rolling median, and at least 12 of 255).
 */
export async function diffCuts(file, fps = 10) {
  const W = 32, H = 18;
  const buf = await new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-nostdin", "-loglevel", "error", "-i", file, "-an", "-vf", `fps=${fps},scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    const parts = [];
    p.stdout.on("data", (d) => parts.push(d));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(Buffer.concat(parts)) : reject(new Error(`ffmpeg diff exited ${code}`))));
  });
  const n = Math.floor(buf.length / (W * H));
  const diffs = [];
  for (let k = 1; k < n; k++) {
    let s = 0;
    for (let j = 0; j < W * H; j++) s += Math.abs(buf[k * W * H + j] - buf[(k - 1) * W * H + j]);
    diffs.push(s / (W * H));
  }
  const out = [];
  for (let k = 0; k < diffs.length; k++) {
    const win = diffs.slice(Math.max(0, k - 15), k + 16).slice().sort((a, b) => a - b);
    const median = win[Math.floor(win.length / 2)] || 0;
    if (diffs[k] >= 12 && diffs[k] >= 6 * Math.max(median, 1)) out.push((k + 1) / fps);
  }
  return out;
}
/** both finders together; cuts closer than 0.3 s are one cut */
export async function allCuts(file) {
  const merged = [...(await cuts(file)), ...(await diffCuts(file))].sort((a, b) => a - b);
  return merged.filter((t, k) => k === 0 || t - merged[k - 1] >= 0.3);
}

/** one frame at time t, `w` px wide (jpg) */
async function frameAt(file, t, out, w = 360) {
  await run(FFMPEG, ["-hide_banner", "-nostdin", "-y", "-ss", String(Math.max(0, t)), "-i", file, "-frames:v", "1", "-vf", `scale=${w}:-2`, "-q:v", "4", out]);
  return out;
}

/** keyframes of each shot: first (a little in), middle, last (a little before the cut) */
export async function keyframes(file, shots, dir) {
  await mkdir(dir, { recursive: true });
  for (const s of shots) {
    const pad = Math.min(0.08, s.seconds / 4);
    const times = [s.start + pad, (s.start + s.end) / 2, s.end - pad];
    s.keyframes = [];
    for (const [k, t] of times.entries()) s.keyframes.push(await frameAt(file, t, path.join(dir, `shot${String(s.i).padStart(2, "0")}_${["a", "b", "c"][k]}.jpg`)));
  }
  return shots;
}

/**
 * The contact sheet: every shot's middle frame, left to right then top to bottom, 6 per row, all the same size
 * (rows of hstack, then vstack; empty places are black). At most 30 shots: longer edits are sampled evenly.
 */
export async function contactSheet(shots, out, { cols = 6, tileW = 200 } = {}) {
  const pick = shots.length <= 30 ? shots : Array.from({ length: 30 }, (_, k) => shots[Math.round((k * (shots.length - 1)) / 29)]);
  const frames = pick.map((s) => s.keyframes[1]);
  const tileH = Math.round((tileW * 16) / 9);
  const rows = Math.ceil(frames.length / cols);
  const args = ["-hide_banner", "-nostdin", "-y"];
  frames.forEach((f) => args.push("-i", f));
  const parts = frames.map((_, k) => `[${k}:v]scale=${tileW}:${tileH}:force_original_aspect_ratio=decrease,pad=${tileW}:${tileH}:(ow-iw)/2:(oh-ih)/2:black,setsar=1[t${k}]`);
  const rowLabels = [];
  for (let r = 0; r < rows; r++) {
    const ins = [];
    for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      if (k < frames.length) ins.push(`[t${k}]`);
      else { parts.push(`color=c=black:s=${tileW}x${tileH}:d=1,trim=end_frame=1[e${r}_${c}]`); ins.push(`[e${r}_${c}]`); }
    }
    parts.push(`${ins.join("")}hstack=inputs=${cols}[r${r}]`);
    rowLabels.push(`[r${r}]`);
  }
  parts.push(rows > 1 ? `${rowLabels.join("")}vstack=inputs=${rows}[out]` : `[r0]copy[out]`);
  args.push("-filter_complex", parts.join(";"), "-map", "[out]", "-frames:v", "1", "-q:v", "4", out);
  await run(FFMPEG, args);
  return { file: out, order: pick.map((s) => s.i), cols };
}

/** loudness (LUFS) and the silences (start, end) */
export async function audio(file) {
  const { err } = await run(FFMPEG, ["-hide_banner", "-nostdin", "-i", file, "-vn", "-af", `silencedetect=noise=${REFERENCE.silenceDb}dB:d=0.4,ebur128=framelog=quiet`, "-f", "null", "-"]);
  const silences = [];
  let open = null;
  for (const m of err.matchAll(/silence_(start|end): ([\d.]+)/g)) {
    if (m[1] === "start") open = Number(m[2]); else if (open != null) { silences.push([open, Number(m[2])]); open = null; }
  }
  const lufs = Number(/I:\s+(-?[\d.]+) LUFS/.exec(err)?.[1]);
  return { lufs: Number.isFinite(lufs) ? lufs : null, silences };
}

/** a small mono MP3 of the sound (for the transcript) */
export async function audioFile(file, out) {
  await run(FFMPEG, ["-hide_banner", "-nostdin", "-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", out]);
  return out;
}

/** the whole free half: probe, cuts -> shots, keyframes, contact sheet, audio */
export async function ffScan(file, workDir) {
  const info = await probe(file);
  if (info.seconds > REFERENCE.maxVideoSec + 1) throw new Error(`TOO_LONG ${Math.round(info.seconds)}s`);
  const shots = shotsFromCuts(await allCuts(file), info.seconds);
  await keyframes(file, shots, path.join(workDir, "frames"));
  const sheet = await contactSheet(shots, path.join(workDir, "sheet.jpg"));
  const sound = info.hasAudio ? await audio(file) : { lufs: null, silences: [] };
  const mp3 = info.hasAudio ? await audioFile(file, path.join(workDir, "audio.mp3")) : null;
  return { info, shots, sheet, sound, mp3, hash: await fileHash(file) };
}
