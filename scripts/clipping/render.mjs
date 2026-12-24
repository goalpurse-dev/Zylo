// CLIPPING STUDIO RENDERER (owner 2026-12-07): one 1080x1920, 30 fps video per call, on the CPU (ffmpeg + free Python
// helpers in ./py). The same code runs on the laptop (local test) and on the Fly worker.
//   clipping-cutout   : the streamer cut out of the facecam box (MediaPipe selfie mask, smoothed over time, feathered,
//                       a soft drop shadow) over full-screen gameplay (the clip's own gameplay or a library clip),
//                       optional name tag, captions from the clip's own words (faster-whisper)
//   clipping-split    : the stream on top (kept so the facecam stays in view), gameplay below, captions on the seam
//   clipping-reddit   : a Reddit-style post card on top, gameplay below, read by Kokoro, captions
//   clipping-document : the text scrolling on a page on top, gameplay below, read by Kokoro, captions
// Never downloads anything: the source is the user's upload, gameplay comes from our library folder.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAss, nameTagAss } from "./captions.mjs";
import { clippingTemplate, cleanClipOptions, docNameFor, redditAvatarFor, REDDIT_AVATARS, REDDIT_COMMUNITY, CLIP_AUDIO, geminiStoryVoice, defaultClipOptions } from "../../supabase/functions/_shared/clipping/config.js";
import { geminiStoryVoice as geminiVoiceTake } from "./geminiVoice.mjs";
import { cleanForVoice, cleanTitle } from "../../supabase/functions/_shared/clipping/storyClean.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
export const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
// (owner 2026-12-16) every final clip: H.264 CRF 24 capped at 5 Mbps for 1080x1920 + AAC 128k + faststart.
// Tested on a 60 s clip: 87.3 MB -> 38.8 MB, SSIM 0.98, no visible difference on a phone. Old clips are not re-encoded.
export const FINAL_VIDEO = ["-c:v", "libx264", "-preset", process.env.CLIP_X264_PRESET ?? "veryfast", "-crf", "24", "-maxrate", "5M", "-bufsize", "10M", "-pix_fmt", "yuv420p", "-profile:v", "high"];
export const FINAL_AUDIO = ["-c:a", "aac", "-b:a", "128k", "-ar", "48000"];
// (owner 2026-12-16) the card/poster still of a clip: made once, 360 px wide WebP (cards show it at ~180 css px), saved next to the video
export const thumbArgs = (atSec, input, out) => ["-v", "error", "-y", "-ss", String(atSec), "-i", input, "-frames:v", "1", "-vf", "scale=360:-2", "-c:v", "libwebp", "-quality", "75", out];
export const FFPROBE = process.env.FFPROBE ?? "ffprobe";
export const PYTHON = process.env.PYTHON ?? "python";
const FONTS = process.env.CLIP_FONTS ?? join(root, "render-worker/assets/fonts");
const KOKORO = resolve(process.env.ZYVO_KOKORO_DIR ?? join(root, "../Zylo-threejs/reference/blocky-worlds/threejs/tts"));
const WATERMARK = Object.freeze({ file: process.env.CLIP_WATERMARK ?? join(root, "scripts/horror-template/assets/made-with-zyvo.png"), x: 84, y: 390, width: 225 });
const W = 1080, H = 1920, FPS = 30;
export const KOKORO_DIR = KOKORO, FONTS_DIR = FONTS, WATERMARK_SPEC = WATERMARK;

/** runs a program; resolves its stdout; throws with its stderr */
export function run(cmd, args, { cwd } = {}) {
  return new Promise((ok, no) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; if (err.length > 20000) err = err.slice(-10000); });
    p.on("error", no);
    p.on("close", (code) => (code === 0 ? ok(out) : no(new Error(`${cmd.split(/[\\/]/).pop()} failed (${code}): ${err.slice(-1500)}`))));
  });
}
/** a Python helper's last JSON line */
export async function py(script, args) {
  const out = await run(PYTHON, ["-E", "-P", join(here, "py", script), ...args.map(String)]);
  return JSON.parse(out.trim().split(/\r?\n/).at(-1));
}

/** { width, height, duration, fps, hasAudio } */
export async function probe(file) {
  const out = await run(FFPROBE, ["-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate:format=duration", "-of", "json", file]);
  const j = JSON.parse(out);
  const v = (j.streams ?? []).find((s) => s.codec_type === "video");
  const [a, b] = String(v?.r_frame_rate ?? "30/1").split("/").map(Number);
  return { width: Number(v?.width ?? 0), height: Number(v?.height ?? 0), duration: Number(j.format?.duration ?? 0), fps: b ? a / b : 30, hasAudio: (j.streams ?? []).some((s) => s.codec_type === "audio") };
}

// ---------------------------------------------------------------- layout
/** where the cutout goes and how big (keeps the box's shape) */
export function cutoutPlace(box, position) {
  const aspect = box.w / box.h;
  let w = position === "bottom-left" ? 640 : 820;
  let h = Math.round(w / aspect);
  const maxH = position === "bottom-left" ? 760 : 900;
  if (h > maxH) { h = maxH; w = Math.round(h * aspect); }
  w -= w % 2; h -= h % 2;
  const x = position === "bottom-left" ? 0 : Math.round((W - w) / 2);
  const y = position === "top" ? 170 : position === "middle" ? Math.round((H - h) / 2) : H - h - 40;
  // captions sit where the cutout isn't; the name tag just under (or over) the cutout
  const capY = position === "top" ? 1380 : position === "middle" ? Math.min(1640, y + h + 140) : 640;
  const tagY = position === "bottom-left" ? Math.max(80, y - 34) : y + h + 34;
  const tagX = position === "bottom-left" ? Math.max(200, x + w / 2) : W / 2;
  return { w, h, x: x - (x % 2), y: y - (y % 2), capY, tagX, tagY };
}
/** a 9:16 window of the source for the background, moved away from the facecam when it can */
export function ownGameplayCrop(src, box) {
  const cw = Math.min(src.width, Math.round((src.height * 9) / 16) & ~1), ch = src.height;
  const centre = Math.round((src.width - cw) / 2);
  if (!box) return { x: centre, y: 0, w: cw, h: ch };
  const overlap = (x) => Math.max(0, Math.min(x + cw, box.x + box.w) - Math.max(x, box.x));
  let best = centre, bestO = overlap(centre);
  for (let x = 0; x <= src.width - cw; x += 16) { const o = overlap(x); if (o < bestO - 8 || (o === bestO && Math.abs(x - centre) < Math.abs(best - centre))) { best = x; bestO = o; } }
  return { x: best - (best % 2), y: 0, w: cw, h: ch };
}
/** the stream's window for the split's top part: as wide as fits, slid so the facecam stays in */
export function splitCrop(src, box, topH) {
  const aspect = W / topH;
  let cw = Math.min(src.width, Math.round(src.height * aspect)), ch = Math.round(cw / aspect);
  if (ch > src.height) { ch = src.height; cw = Math.round(ch * aspect); }
  cw -= cw % 2; ch -= ch % 2;
  let x = Math.round((src.width - cw) / 2), y = Math.round((src.height - ch) / 2);
  if (box) {
    if (box.x < x) x = Math.max(0, box.x - 8);
    if (box.x + box.w > x + cw) x = Math.min(src.width - cw, box.x + box.w + 8 - cw);
    if (box.y < y) y = Math.max(0, box.y - 8);
    if (box.y + box.h > y + ch) y = Math.min(src.height - ch, box.y + box.h + 8 - ch);
  }
  return { x: x - (x % 2), y: y - (y % 2), w: cw, h: ch };
}

// ---------------------------------------------------------------- story text
export function splitStory(text, kind, mode = "story") {
  const t = String(text ?? "").replace(/\r/g, "").trim();
  const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
  let title = "", body = t;
  // Ask Reddit (owner 2026-12-08): the first line is the question, every next line is one answer (read one by one)
  if (kind === "clipping-reddit" && mode === "ask" && lines.length > 1) {
    title = lines[0];
    const sentences = [], answerStarts = [];
    const split = (part) => part.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);
    sentences.push(...split(title));
    const titleCount = sentences.length;
    for (const a of lines.slice(1)) { answerStarts.push(sentences.length); sentences.push(...split(a.replace(/^\s*\d+[.)]\s*/, ""))); }
    return { title, body: lines.slice(1).join("\n"), sentences, titleCount, answerStarts };
  }
  if (kind === "clipping-reddit") {
    title = lines[0] ?? "";
    body = lines.slice(1).join("\n");
    if (!body && title.length > 120) { const m = title.match(/^(.{20,140}?[.!?])\s+(.*)$/s); if (m) { title = m[1]; body = m[2]; } }
  } else if (lines.length > 1 && lines[0].length <= 110 && !/[.,;:]$/.test(lines[0])) {
    title = lines[0]; body = lines.slice(1).join("\n");
  }
  const sentences = [];
  let titleCount = 0;
  for (const part of [title, body.replace(/\n+/g, " ")]) {
    for (let s of part.split(/(?<=[.!?…])\s+/)) {
      s = s.trim();
      while (s.length > 220) { const cut = s.lastIndexOf(",", 200) > 60 ? s.lastIndexOf(",", 200) + 1 : s.lastIndexOf(" ", 200); sentences.push(s.slice(0, cut).trim()); s = s.slice(cut).trim(); }
      if (s) sentences.push(s);
    }
    if (part === title) titleCount = sentences.length;
  }
  return { title, body, sentences, titleCount, answerStarts: [] };
}

// ---------------------------------------------------------------- the render
/**
 * job: { template, out, work, source?, start?, seconds?, box?, options, story?, gameplay?: { file, duration } | null,
 *        watermark?: boolean, transcript?: { words } (already made, times from the source start) }
 * -> { out, seconds, steps: { name: seconds }, captions: n, voice?: {...}, mask?: {...} }
 */
export async function renderClip(job, onStep = () => {}) {
  const t = clippingTemplate(job.template);
  if (!t) throw new Error(`unknown template ${job.template}`);
  const o = cleanClipOptions(t, job.options);
  const work = job.work;
  await mkdir(work, { recursive: true });
  const steps = {};
  const step = async (name, fn) => { onStep(name); const t0 = Date.now(); try { return await fn(); } finally { steps[name] = +((Date.now() - t0) / 1000).toFixed(1); } };
  const r = t.kind === "streamer" ? await streamer(job, t, o, work, step) : await story(job, t, o, work, step);
  return { ...r, steps };
}

async function streamer(job, t, o, work, step) {
  const src = await probe(job.source);
  const start = Math.max(0, Number(job.start ?? 0));
  const seconds = Math.min(Number(job.seconds ?? o.length), o.length, Math.max(1, src.duration - start));
  const box = job.box ?? null;
  if (t.id === "clipping-cutout" && !box) throw new Error("NO_FACECAM_BOX");
  // the clip's words (captions), unless given
  let words = job.transcript?.words ?? null;
  if (o.captions && !words) {
    const f = join(work, "words.json");
    await step("transcribe", () => py("transcribe.py", [job.source, f, "small", start, seconds]));
    words = JSON.parse(await readFile(f, "utf8")).words;
  }
  const filters = [], inputs = ["-ss", start.toFixed(3), "-t", seconds.toFixed(3), "-i", job.source];
  let gpIndex = null;
  const useOwn = t.id === "clipping-cutout" && (o.gameplay === "own" || !job.gameplay);
  if (!useOwn) {
    if (!job.gameplay?.file) throw new Error("NO_GAMEPLAY");
    gpIndex = 1;
    inputs.push("-stream_loop", "-1", "-ss", (job.gameplay.start ?? 0).toFixed(2), "-t", seconds.toFixed(3), "-i", job.gameplay.file);
  }
  const assFiles = [];
  let capY;
  if (t.id === "clipping-cutout") {
    const place = cutoutPlace(box, o.cutoutPosition);
    capY = place.capY;
    const mask = join(work, "mask.mp4");
    const m = await step("matte", () => py("matte.py", [job.source, start, seconds, box.x, box.y, box.w, box.h, place.w, place.h, mask, FFMPEG]));
    job._mask = m;
    const maskIdx = inputs.filter((x) => x === "-i").length;
    inputs.push("-i", mask);
    if (useOwn) {
      const c = ownGameplayCrop(src, box);
      filters.push(`[0:v]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${W}:${H}:flags=lanczos,setsar=1,fps=${FPS}[bg]`);
    } else {
      filters.push(`[${gpIndex}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS}[bg]`);
    }
    filters.push(`[0:v]crop=${box.w}:${box.h}:${box.x}:${box.y},scale=${place.w}:${place.h}:flags=lanczos,fps=${FPS},format=rgba[cam]`);
    filters.push(`[${maskIdx}:v]format=gray,scale=${place.w}:${place.h},fps=${FPS},split[m1][m2]`);
    filters.push(`[cam][m1]alphamerge[cut]`);
    // the drop shadow: the mask, blurred, as a 45% black layer, a little down and right
    filters.push(`[m2]gblur=sigma=14,lutyuv=y=val*0.45[sm]`);
    filters.push(`color=c=black:s=${place.w}x${place.h}:r=${FPS},format=rgba[blk]`);
    filters.push(`[blk][sm]alphamerge[shadow]`);
    filters.push(`[bg][shadow]overlay=${place.x + 10}:${place.y + 16}:shortest=1[b1]`);
    filters.push(`[b1][cut]overlay=${place.x}:${place.y}:shortest=1[v0]`);
    if (o.nameTag) { const f = join(work, "tag.ass"); await writeFile(f, nameTagAss(o.nameTag, { x: place.tagX, y: place.tagY, seconds })); assFiles.push(f); }
  } else {
    const topH = o.splitRatio === "60" ? 1152 : 960, botH = H - topH;
    capY = topH;
    const c = splitCrop(src, box, topH);
    filters.push(`[0:v]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${W}:${topH}:flags=lanczos,setsar=1,fps=${FPS}[top]`);
    filters.push(`[${gpIndex}:v]scale=${W}:${botH}:force_original_aspect_ratio=increase,crop=${W}:${botH},setsar=1,fps=${FPS}[bot]`);
    filters.push(`[top][bot]vstack=inputs=2[v0]`);
    if (o.nameTag) { const f = join(work, "tag.ass"); await writeFile(f, nameTagAss(o.nameTag, { x: W / 2, y: topH - 60, seconds, size: 40 })); assFiles.push(f); }
  }
  let captions = 0;
  if (o.captions && words?.length) {
    const f = join(work, "captions.ass");
    await writeFile(f, buildAss(words, { style: o.captionStyle, y: capY, end: seconds }));
    assFiles.push(f);
    captions = words.length;
  }
  // audio: the clip's own sound, plus the gameplay's (quiet) if asked
  const audio = [];
  if (src.hasAudio) audio.push(`[0:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=1.0[a0]`);
  const gpAudio = gpIndex != null && o.gameVolume > 0 && job.gameplay?.hasAudio;
  if (gpAudio) audio.push(`[${gpIndex}:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${(o.gameVolume / 100).toFixed(2)}[a1]`);
  const out = await finish({ job, inputs, filters, audio, audioLabels: [src.hasAudio && "[a0]", gpAudio && "[a1]"].filter(Boolean), assFiles, seconds, step, work });
  return { out, seconds, captions, mask: job._mask ?? null, source: { width: src.width, height: src.height, duration: src.duration } };
}

/** the Reddit text the voice reads: title and story (or each answer) cleaned on their own, so the line structure
 *  (title on line 1, one answer per line) survives the cleaning */
export function redditVoiceText(text, ask, clean) {
  const lines = String(text ?? "").replace(/\r/g, "").trim().split("\n");
  const title = cleanForVoice(lines.shift() ?? "", { clean }).replace(/\n+/g, " ");
  if (ask) return [title, ...lines.map((l) => cleanForVoice(l.replace(/^\s*\d+[.)]\s*/, ""), { clean }).replace(/\n+/g, " ")).filter(Boolean)].join("\n");
  const body = cleanForVoice(lines.join("\n"), { clean }).replace(/\n+/g, " ");
  return [title, body].filter(Boolean).join("\n");
}

/** own voice: how many of the heard words are the title (the title's last word matched near where it should end);
 *  0 = not found (the card then stays for about 2.5 s) */
export function titleWordsHeard(title, words) {
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  const tw = String(title).split(/\s+/).map(norm).filter(Boolean);
  if (!tw.length || !words?.length) return 0;
  const heard = words.map((w) => norm(w.w));
  let best = 0, bestScore = 0;
  for (let n = Math.max(1, tw.length - 4); n <= Math.min(heard.length, tw.length + 4); n++) {
    const got = new Set(heard.slice(0, n));
    const hit = tw.filter((x) => got.has(x)).length / tw.length;
    const score = hit - Math.abs(n - tw.length) * 0.02 + (heard[n - 1] === tw.at(-1) ? 0.15 : 0);
    if (score > bestScore) { bestScore = score; best = n; }
  }
  return bestScore >= 0.6 ? best : 0;
}

/** a preview only needs the title and the first ~30 words read (about 10 s of voice), not the whole story */
export function previewSentences(sentences, titleCount = 1) {
  let n = 0, words = 0;
  while (n < sentences.length && (n <= titleCount || words < 30)) { words += sentences[n].split(/\s+/).length; n++; }
  return sentences.slice(0, n);
}

async function story(job, t, o, work, step) {
  const isReddit = t.id === "clipping-reddit", isDoc = t.id === "clipping-document";
  const v2 = isReddit || isDoc;
  const ask = isReddit && o.redditMode === "ask";
  const raw = String(job.story?.text ?? "");
  const clean = o.cleanLanguage !== false;
  // round 6 (owner 2026-12-09): Reddit text is cleaned before the voice (EDIT / TL;DR / links / markdown out,
  // abbreviations spelled out, swears swapped when "Clean language" is on); the card keeps the title as written.
  // round 7: Document Story the same; its first line is the title when it is short and more text follows
  const rawLines = raw.replace(/\r/g, "").trim().split("\n");
  const titled = isReddit || (isDoc && rawLines.length > 1 && rawLines[0].trim().length > 0 && rawLines[0].trim().length <= 120);
  const cardTitle = titled ? cleanTitle(rawLines[0] ?? "", { clean }) : null;
  const spoken = !v2 ? raw : titled ? redditVoiceText(raw, ask, clean) : cleanForVoice(raw, { clean });
  const { title: splitTitle, body, sentences, titleCount, answerStarts } = splitStory(spoken, titled ? "clipping-reddit" : t.id, ask ? "ask" : "story");
  const title = cardTitle || splitTitle;
  const ownVoice = v2 && job.voiceFile;
  if (!sentences.length && !ownVoice) throw new Error("NO_STORY_TEXT");
  const vjob = join(work, "voice.json");
  let wav = join(work, "voice.wav");
  // Ask Reddit: a short silence before each answer (the big "1." / "2." caption shows in it)
  const ASK_PAUSE = 0.7;
  let voice;
  if (ownVoice) {
    // "Use my own voice": the user's recording is the voice track, captions come from it (faster-whisper, free),
    // and the video is as long as the recording (up to CLIP_AUDIO.maxSeconds)
    const f = join(work, "own-voice.json");
    const asr = await step("transcribe", () => py("transcribe.py", [job.voiceFile, f, "small", "0", "0"]).then(async () => JSON.parse(await readFile(f, "utf8"))));
    if (!asr.words?.length) throw new Error("NO_SPEECH_IN_VOICE");
    wav = job.voiceFile;
    voice = { seconds: Math.min(CLIP_AUDIO.maxSeconds, asr.duration ?? asr.words.at(-1).e), words: asr.words, sentences: asr.segments?.length ?? 0, starts: [] };
  } else {
    const pauses = Object.fromEntries(answerStarts.map((i) => [i, ASK_PAUSE]));
    // (owner 2026-12-15) a Gemini voice the user picked (clipping-api kept it only for the accounts it is on for);
    // a failed Gemini take = the free default Kokoro voice, and the log says why
    const gv = job.previewSeconds ? null : geminiStoryVoice(t.id, o.voice);
    if (gv) {
      voice = await step("voice", () => geminiVoiceTake({ sentences, voice: gv, pauses, maxSeconds: o.length, out: wav })).catch((e) => {
        console.log(`[voice] template=clipping-story provider=kokoro reason="gemini failed: ${String(e?.message ?? e).slice(0, 200)}"`);
        return null;
      });
    }
    if (!voice) {
      const kokoroVoice = gv ? defaultClipOptions(t).voice : o.voice;
      await writeFile(vjob, JSON.stringify({ sentences: job.previewSeconds ? previewSentences(sentences, titleCount) : sentences, voice: kokoroVoice, speed: 1.08, max_seconds: o.length, out: wav, pauses }));
      voice = await step("voice", () => py("voice.py", [vjob, KOKORO]));
    }
  }
  // own voice: the page picks the smallest paid length that holds the recording; never longer than what was paid
  const seconds = Math.min(o.length, Math.ceil((voice.seconds + (ownVoice ? 0.4 : 0.5)) * 10) / 10);
  // (creator hub, owner 2026-12-24) a preview is the same video, stopped after previewSeconds: everything below is laid
  // out for the longer one, only the encode is shorter
  const cut = job.previewSeconds ? Math.min(seconds, job.previewSeconds) : seconds;
  const topH = 960, botH = H - topH;
  if (!job.gameplay?.file) throw new Error("NO_GAMEPLAY");
  const inputs = ["-stream_loop", "-1", "-ss", (job.gameplay.start ?? 0).toFixed(2), "-t", seconds.toFixed(3), "-i", job.gameplay.file, "-i", wav];
  const filters = [];
  let capWords = voice.words, capY = topH + 300, marks = [], cardEnd = 0;
  // the start card (Reddit: the post; Document: a sheet of paper with the file name), shown while the title is read
  const docPage = isDoc ? o.docLayout !== "fullscreen" : !isReddit;
  let titleWords = 0;
  if (v2 && title) {
    titleWords = ownVoice ? titleWordsHeard(spoken.split("\n")[0] ?? "", voice.words) : sentences.slice(0, titleCount).join(" ").split(/\s+/).filter(Boolean).length;
    const lastTitle = voice.words[Math.min(titleWords, voice.words.length) - 1];
    cardEnd = Math.min(seconds - 0.3, Math.max(1.6, (titleWords ? lastTitle?.e ?? 2 : 2.2) + 0.3));
  }
  // the page scrolling on top (Document layout): the text the voice reads, the line being read marked
  if (docPage) {
    const doc = join(work, "doc.mp4");
    await writeFile(join(work, "doc.json"), JSON.stringify({ title, body, name: isDoc && title ? docNameFor(o.docName, title) : "", words: voice.words, seconds, width: W, height: topH }));
    await step("document", () => py("cards.py", ["document", join(work, "doc.json"), doc, FFMPEG]));
    inputs.push("-i", doc);
    filters.push(`[0:v]scale=${W}:${botH}:force_original_aspect_ratio=increase,crop=${W}:${botH},setsar=1,fps=${FPS}[bot]`);
    filters.push(`[2:v]fps=${FPS},setsar=1[top]`);
    filters.push(`[top][bot]vstack=inputs=2[${cardEnd ? "stack" : "v0"}]`);
  } else {
    // v2 (owner 2026-12-08): gameplay FULL SCREEN from the first frame; after the card only the captions
    filters.push(`[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS}[${cardEnd ? "stack" : "v0"}]`);
  }
  if (cardEnd) {
    const card = join(work, "card.png"), frames = join(work, "card-frames");
    const artDir = process.env.CLIP_CARD_ART ?? join(root, "public/clipping/card");
    if (isReddit) {
      // v3 (owner 2026-12-09): two looks (modern / classic), our cartoon avatars ("random" = one picked per video),
      // our glossy awards, 88% wide; an uploaded picture wins over the picked avatar
      const avatarId = REDDIT_AVATARS.some((a) => a.id === o.avatar) ? o.avatar : redditAvatarFor(job.id ?? title);
      const avatar = job.avatarFile ?? join(artDir, "avatars", `${avatarId}.png`);
      await writeFile(join(work, "card.json"), JSON.stringify({ title, user: o.username, avatar, style: o.cardStyle === "classic" ? "classic" : "modern", community: REDDIT_COMMUNITY, art: artDir, width: Math.round(W * 0.88) }));
    } else {
      const words = spoken.split(/\s+/).filter(Boolean).length;
      await writeFile(join(work, "card.json"), JSON.stringify({ title, name: docNameFor(o.docName, title), minutes: Math.max(1, Math.round(words / 150)), width: Math.round(W * 0.88) }));
    }
    await step("card", async () => {
      await py("cards.py", [isReddit ? "reddit" : "doccard", join(work, "card.json"), card]);
      return py("cards.py", ["popframes", card, frames, String(FPS), cardEnd.toFixed(3)]);
    });
    const idx = inputs.filter((x) => x === "-i").length;
    inputs.push("-framerate", String(FPS), "-i", join(frames, "f_%04d.png"));
    filters.push(`[${idx}:v]format=rgba,setsar=1[card]`);
    filters.push(`[stack][card]overlay=(W-w)/2:(H-h)/2-60:eof_action=pass:format=auto[v0]`);
  }
  if (v2) {
    capWords = voice.words.slice(titleWords);
    capY = docPage ? topH + (botH / 2) : o.captionStyle === "pop" || o.captionStyle === "big" ? H / 2 : 1250;
    // (r8) the brand kit's caption position (buildAss keeps it inside TikTok's safe area)
    const at = o.brand?.position;
    if (at) capY = docPage ? topH + botH * ({ top: 0.28, middle: 0.5, bottom: 0.72 }[at]) : { top: 560, middle: H / 2, bottom: 1400 }[at];
  }
  // Ask Reddit: a big "1." / "2." / "3." alone in the pause before each answer
  if (ask && !ownVoice) marks = answerStarts.map((si, k) => ({ si, k })).filter(({ si }) => si < (voice.starts ?? []).length).map(({ si, k }) => ({ text: `${k + 1}.`, s: Math.max(cardEnd + 0.15, voice.starts[si] - ASK_PAUSE + 0.08), e: voice.starts[si] + 0.02 }));
  const assFiles = [];
  if (o.captions && (capWords.length || marks.length)) {
    const f = join(work, "captions.ass");
    await writeFile(f, buildAss(capWords, { style: o.captionStyle, y: capY, end: seconds, marks, scale: o.brand?.scale ?? 1, accent: o.brand?.accent ?? null }));
    assFiles.push(f);
  }
  const audio = [`[1:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,volume=1.0[a0]`];
  const gpAudio = o.gameVolume > 0 && job.gameplay?.hasAudio;
  if (gpAudio) audio.push(`[0:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${(o.gameVolume / 100).toFixed(2)}[a1]`);
  const logo = job.logoFile && existsSync(job.logoFile) ? { file: job.logoFile, corner: o.brand?.corner ?? "tr" } : null;
  const out = await finish({ job, inputs, filters, audio, audioLabels: ["[a0]", gpAudio && "[a1]"].filter(Boolean), assFiles, seconds: cut, step, work, logo });
  // round 7: what the editor needs to open this video (a caption-free copy is written next to it when job.editorOut is set)
  const editor = job.editorOut && v2 ? { file: job.editorOut, duration: seconds, words: capWords.map(({ w, s: ws, e }) => ({ w, s: ws, e })), marks: marks.map(({ text, s: ms, e }) => ({ text, s: ms, e })), captionStyle: o.captionStyle, docPage } : null;
  return { out, seconds: cut, captions: voice.words.length, voice: { seconds: voice.seconds, sentences: voice.sentences, of: sentences.length, ...(voice.provider === "gemini" ? { provider: "gemini", model: voice.model, name: voice.name, audioSeconds: voice.audioSeconds, tokens: voice.tokens, usd: voice.usd } : {}) }, cardEnd, marks, editor };
}

/** captions + name tag + watermark on [v0], the audio mix, the encode */
async function finish({ job, inputs, filters, audio, audioLabels, assFiles, seconds, step, work, logo = null }) {
  let v = "[v0]";
  // round 7: story videos also write the editor's source in the same pass: no captions, no watermark, 720x1280
  const ed = job.editorOut ?? null;
  if (ed) { filters.push(`[v0]split=2[vfin][ved]`, `[ved]scale=720:1280,format=yuv420p[vedo]`); v = "[vfin]"; }
  const esc = (p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  assFiles.forEach((f, i) => { filters.push(`${v}subtitles='${esc(f)}':fontsdir='${esc(FONTS)}'[s${i}]`); v = `[s${i}]`; });
  // (r8) the brand kit's logo: the same size and corners as the editor's export (spec.mjs)
  if (logo) {
    const idx = inputs.filter((x) => x === "-i").length;
    inputs.push("-loop", "1", "-t", seconds.toFixed(3), "-i", logo.file);
    const pos = { tl: "60:180", tr: "W-w-200:180", bl: "60:H-h-420", br: "W-w-200:H-h-420" }[logo.corner] ?? "W-w-200:180";
    filters.push(`[${idx}:v]scale=170:-1,format=rgba[lg]`);
    filters.push(`${v}[lg]overlay=${pos}[vlg]`);
    v = "[vlg]";
  }
  if (job.watermark && existsSync(WATERMARK.file)) {
    const idx = inputs.filter((x) => x === "-i").length;
    inputs.push("-i", WATERMARK.file);
    filters.push(`[${idx}:v]scale=${WATERMARK.width}:-1,format=rgba[wm]`);
    filters.push(`${v}[wm]overlay=${WATERMARK.x}:${WATERMARK.y}[vw]`);
    v = "[vw]";
  }
  filters.push(`${v}format=yuv420p[vout]`);
  let amap = null;
  if (audioLabels.length) {
    filters.push(...audio);
    // v2: the gameplay ducks under the voice (sidechain), then the whole mix is levelled to about -14 LUFS (TikTok/Shorts)
    // (launch fix 2026-12-09) the pinned format: Debian's ffmpeg 5.1 on Fly cannot pick a channel layout for the editor-copy asplit otherwise
    const LEVEL = "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo";
    if (audioLabels.length > 1) {
      const [voice, ...rest] = audioLabels;
      filters.push(`${voice}asplit=2[vmain][vkey]`);
      filters.push(`${rest.join("")}${rest.length > 1 ? `amix=inputs=${rest.length}:normalize=0,` : ""}anull[bed]`);
      filters.push(`[bed][vkey]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=350:makeup=1[ducked]`);
      filters.push(`[vmain][ducked]amix=inputs=2:duration=first:normalize=0,${LEVEL}[aout]`);
    } else filters.push(`${audioLabels[0]}${LEVEL}[aout]`);
    amap = "[aout]";
    if (ed) { filters.push("[aout]asplit=2[aout1][aout2]"); amap = "[aout1]"; }
  }
  const fc = join(work, "filter.txt");
  await writeFile(fc, filters.join(";\n"));
  const args = ["-v", "error", "-y", ...inputs, "-filter_complex", filters.join(";"), "-map", "[vout]", ...(amap ? ["-map", amap, ...FINAL_AUDIO] : ["-an"]),
    "-t", seconds.toFixed(3), "-r", String(FPS), ...FINAL_VIDEO, "-movflags", "+faststart", job.out,
    ...(ed ? ["-map", "[vedo]", ...(amap ? ["-map", "[aout2]", "-c:a", "aac", "-b:a", "128k", "-ar", "48000"] : ["-an"]), "-t", seconds.toFixed(3), "-r", String(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", ed] : [])];
  await mkdir(dirname(job.out), { recursive: true });
  await step("encode", () => run(FFMPEG, args));
  if (amap) await levelTo(job.out, -14);
  return job.out;
}

/** loudnorm in one pass lands within ~2 dB on short clips: measure the file and fix the rest (video copied, not re-encoded) */
export async function levelTo(file, target = -14) {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128", "-f", "null", "-"], { windowsHide: true, encoding: "utf8" });
  const m = String(r.stderr ?? "").match(/Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+)\s*LUFS/);
  const now = m ? Number(m[1]) : null;
  if (now == null || !Number.isFinite(now) || now < -60 || Math.abs(now - target) <= 0.5) return now;
  const tmp = file.replace(/\.mp4$/i, ".lvl.mp4");
  await run(FFMPEG, ["-v", "error", "-y", "-i", file, "-c:v", "copy", "-af", `volume=${(target - now).toFixed(2)}dB,alimiter=limit=0.84:level=false`, ...FINAL_AUDIO, "-movflags", "+faststart", tmp]);
  await rename(tmp, file);
  return target;
}

export const ffmpegVersionOk = () => spawnSync(FFMPEG, ["-version"], { windowsHide: true }).status === 0;
