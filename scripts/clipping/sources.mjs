// Clipping Studio v2 sources: an upload on disk, or a LINK the user gives (owner 2026-12-07):
//   Twitch VODs (twitch.tv/videos/<id>), Kick VODs (kick.com/<channel>/videos/<id>, kick.com/video/<id>): yt-dlp
//   Google Drive (drive.google.com/file/d/<id>), Dropbox (dropbox.com/...): the file's direct download link + ffmpeg
//   YouTube (owner 2026-12-07, round 3): watch / youtu.be / shorts / live links, yt-dlp, the user ticks "I own this
//   video or have permission". If YouTube refuses the download we throw YOUTUBE_BLOCKED (the page offers the upload;
//   a failed job is refunded by the database). No proxies, no workarounds.
// For links we fetch the AUDIO ONLY first (to find the moments), then only the chosen video segments.
// yt-dlp runs as the Python module (pip yt-dlp, already in the worker image).
import { readdir, rm, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { FFMPEG, FFPROBE, PYTHON, run } from "./render.mjs";

const YT = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i;

/** -> { provider, url, id } or throws Error("BAD_LINK") */
export function parseLink(raw) {
  let u;
  try { u = new URL(String(raw ?? "").trim()); } catch { throw new Error("BAD_LINK"); }
  if (!/^https?:$/.test(u.protocol)) throw new Error("BAD_LINK");
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, "");
  let m;
  if (YT.test(host)) {
    const id = host === "youtu.be" ? u.pathname.slice(1).split("/")[0] : u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1];
    if (!/^[\w-]{11}$/.test(id ?? "")) throw new Error("BAD_LINK");
    return { provider: "youtube", id, url: `https://www.youtube.com/watch?v=${id}` };
  }
  if (host === "twitch.tv" && (m = u.pathname.match(/^\/videos\/(\d{5,})/))) return { provider: "twitch", id: m[1], url: `https://www.twitch.tv/videos/${m[1]}` };
  if (host === "kick.com" && (m = u.pathname.match(/^\/(?:[\w-]+\/videos|video)\/([\w-]{8,})/))) return { provider: "kick", id: m[1], url: `https://kick.com${u.pathname}` };
  if (host === "drive.google.com" && (m = u.pathname.match(/\/file\/d\/([\w-]{10,})/) ?? (u.searchParams.get("id") ? [0, u.searchParams.get("id")] : null))) {
    return { provider: "gdrive", id: m[1], url: `https://drive.usercontent.google.com/download?id=${encodeURIComponent(m[1])}&export=download&confirm=t` };
  }
  if (host === "dropbox.com" || host === "dl.dropboxusercontent.com") {
    u.searchParams.delete("dl"); u.searchParams.set("dl", "1");
    return { provider: "dropbox", id: u.pathname, url: u.toString() };
  }
  throw new Error("BAD_LINK");
}

const ytdlp = (args) => run(PYTHON, ["-m", "yt_dlp", "--no-playlist", "--no-warnings", "--quiet", ...args]);
const YTDLP = new Set(["twitch", "kick", "youtube"]);
/** yt-dlp for a link; YouTube refusing (bot check, age gate, region...) becomes one clear error */
const fetchWith = (link, args) => ytdlp(args).catch((e) => { if (link.provider === "youtube") { console.log("youtube refused:", String(e?.message ?? e).slice(0, 400)); throw new Error("YOUTUBE_BLOCKED"); } throw e; });
const hms = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${(s % 60).toFixed(2).padStart(5, "0")}`;

/** { duration, title, width, height } without downloading the video */
export async function linkInfo(link) {
  if (YTDLP.has(link.provider)) {
    const j = JSON.parse(await fetchWith(link, ["-J", "--skip-download", link.url]));
    return { duration: Number(j.duration ?? 0), title: String(j.title ?? "").slice(0, 120), width: Number(j.width ?? 0), height: Number(j.height ?? 0) };
  }
  const out = await run(FFPROBE, ["-v", "error", "-show_entries", "format=duration:stream=width,height", "-of", "json", link.url]);
  const j = JSON.parse(out);
  const v = (j.streams ?? []).find((s) => s.width);
  return { duration: Number(j.format?.duration ?? 0), title: "", width: Number(v?.width ?? 0), height: Number(v?.height ?? 0) };
}

/** the audio of [a, b] as 16 kHz mono wav (whisper's input) */
export async function sourceAudio(src, a, b, wav, work) {
  if (src.file) return run(FFMPEG, ["-v", "error", "-y", "-ss", a.toFixed(2), "-t", (b - a).toFixed(2), "-i", src.file, "-vn", "-ac", "1", "-ar", "16000", wav]);
  const link = src.link;
  if (YTDLP.has(link.provider)) {
    const dir = join(work, "dl-audio");
    await mkdir(dir, { recursive: true });
    // the smallest stream that has sound (Twitch's "audio_only"), just the asked part
    await fetchWith(link, ["-f", "audio_only/bestaudio/worst", "--download-sections", `*${hms(a)}-${hms(b)}`, "-o", join(dir, "a.%(ext)s"), link.url]);
    const f = (await readdir(dir)).find((x) => x.startsWith("a."));
    if (!f) throw new Error(link.provider === "youtube" ? "YOUTUBE_BLOCKED" : "LINK_DOWNLOAD_FAILED");
    await run(FFMPEG, ["-v", "error", "-y", "-i", join(dir, f), "-vn", "-ac", "1", "-ar", "16000", wav]);
    await rm(dir, { recursive: true, force: true });
    return;
  }
  // Drive / Dropbox: ffmpeg reads the file over HTTP (it seeks with range requests when the file allows it)
  return run(FFMPEG, ["-v", "error", "-y", "-ss", a.toFixed(2), "-t", (b - a).toFixed(2), "-i", link.url, "-vn", "-ac", "1", "-ar", "16000", wav]);
}

/** one video segment [s, e] of the source as an mp4 (re-encoded so the cut is exact; 1080p at most) */
export async function sourceSegment(src, s, e, out, work) {
  const enc = ["-vf", "scale='min(1920,iw)':-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart"];
  if (src.file) return run(FFMPEG, ["-v", "error", "-y", "-ss", s.toFixed(2), "-t", (e - s).toFixed(2), "-i", src.file, ...enc, out]);
  const link = src.link;
  if (YTDLP.has(link.provider)) {
    const dir = join(work, `dl-${Math.round(s)}`);
    await mkdir(dir, { recursive: true });
    // YouTube keeps picture and sound apart above 360p: the best <=1080p of each, merged (mp4)
    const fmt = link.provider === "youtube" ? ["-f", "bv*[height<=1080]+ba/b[height<=1080]/b", "--merge-output-format", "mp4"] : ["-f", "best[height<=1080]/best"];
    await fetchWith(link, [...fmt, "--download-sections", `*${hms(s)}-${hms(e)}`, "-o", join(dir, "v.%(ext)s"), link.url]);
    const f = (await readdir(dir)).find((x) => x.startsWith("v.") && !x.endsWith(".part"));
    if (!f) throw new Error(link.provider === "youtube" ? "YOUTUBE_BLOCKED" : "LINK_DOWNLOAD_FAILED");
    await run(FFMPEG, ["-v", "error", "-y", "-i", join(dir, f), "-t", (e - s).toFixed(2), ...enc, out]);
    await rm(dir, { recursive: true, force: true });
    return;
  }
  return run(FFMPEG, ["-v", "error", "-y", "-ss", s.toFixed(2), "-t", (e - s).toFixed(2), "-i", link.url, ...enc, out]);
}
