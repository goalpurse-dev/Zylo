// CLIPPING STUDIO v2 AI CLIP FINDER (owner 2026-12-07): a stream (upload or link) -> a folder of ranked clips.
//   1. the audio of the searched part (links: audio only)        5. the chosen parts of the video (links: only those)
//   2. faster-whisper (language auto-detected)                   6. per clip: the facecam / face -> auto layout,
//   3. loudness spikes (shouting, laughing, sudden loud parts)      clean captions (whisper small on the clip),
//   4. candidates -> ONE Claude Haiku call ranks them               an edit spec, a 1080x1920 render + thumbnail
//      (title, why, virality 0-100 = hook/share/story/emotion)   7. a zip of all clips
// Clips come out one by one (onClip), so the page can show "2 of 10 ready". Same code on the laptop and the worker.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { FFMPEG, probe, py, run } from "./render.mjs";
import { renderSpec } from "./spec.mjs";
import { sourceAudio, sourceSegment, linkInfo } from "./sources.mjs";
import { rankCandidates } from "./moments.mjs";
import { defaultSpec, cleanSpec } from "../../supabase/functions/_shared/clipping/spec.js";
import { CLIP_FIND_LENGTHS } from "../../supabase/functions/_shared/clipping/config.js";

const PAD = 12; // seconds of the stream kept on each side of a clip (the editor's trim handles can reach them)
const LAUGH = /\b(ha(ha)+|lol|lmao|laugh\w*|\[laughter\])\b/i;
const HOOKY = /[!?]|\b(no way|oh my god|omg|what the|wait|bro|dude|holy|insane|crazy|let'?s go|i can'?t|why|how)\b/i;

/** how many clips to look for: about one per 3 minutes, 3..10 */
export const clipCount = (seconds) => Math.max(3, Math.min(10, Math.ceil(seconds / 180)));

/**
 * candidate windows from the transcript (segments) + loudness spikes; lens = [min, max] seconds.
 * -> [{ start, end, text, loud, heat }] best first (heat = our own pre-score, before Haiku)
 */
export function buildCandidates({ segments, spikes = [], lens: [minLen, maxLen], prompt = "", max = 24 }) {
  if (!segments.length) return [];
  const target = (minLen + maxLen) / 2;
  const words = prompt.toLowerCase().match(/[a-z0-9']{4,}/g) ?? [];
  const anchors = [];
  for (const s of spikes.slice(0, 60)) anchors.push({ t: s.t, heat: 2 + Math.min(4, s.z), loud: s.t });
  segments.forEach((g) => {
    let heat = 0;
    if (LAUGH.test(g.text)) heat += 2.5;
    if (HOOKY.test(g.text)) heat += 1.2;
    if (words.some((w) => g.text.toLowerCase().includes(w))) heat += 3;
    if (heat > 0) anchors.push({ t: g.s, heat });
  });
  // evenly spaced anchors too, so a calm stream still gets candidates
  const total = segments.at(-1).e - segments[0].s;
  for (let t = segments[0].s; t < segments.at(-1).e; t += Math.max(30, total / 20)) anchors.push({ t, heat: 0.2 });
  const out = [];
  for (const a of anchors) {
    // start: the segment that begins ~40% of a clip before the anchor (the setup), end: a segment end near the target
    const want = a.t - target * 0.4;
    let i = segments.findIndex((g) => g.e > want);
    if (i < 0) i = 0;
    const start = segments[i].s;
    let j = i;
    while (j + 1 < segments.length && segments[j + 1].e - start <= maxLen && (segments[j].e - start < target || (a.t > segments[j].e && segments[j + 1].e - start <= maxLen))) j++;
    const end = Math.min(segments[j].e, start + maxLen);
    if (end - start < minLen) continue;
    const text = segments.slice(i, j + 1).map((g) => g.text).join(" ").trim();
    if (text.split(/\s+/).length < 6) continue;
    const near = spikes.filter((s) => s.t >= start && s.t <= end);
    const heat = a.heat + near.reduce((x, s) => x + Math.min(3, s.z) * 0.5, 0) + (LAUGH.test(text) ? 1 : 0);
    out.push({ start: +start.toFixed(2), end: +end.toFixed(2), text, loud: near[0]?.t ?? a.loud ?? null, heat: +heat.toFixed(2) });
  }
  out.sort((x, y) => y.heat - x.heat);
  const picked = [];
  for (const c of out) {
    if (picked.some((p) => Math.min(p.end, c.end) - Math.max(p.start, c.start) > 0.3 * (c.end - c.start))) continue;
    picked.push(c);
    if (picked.length >= max) break;
  }
  return picked;
}

/** the auto layout for a clip: a small webcam in a corner -> Split; a big face -> Fill + tracking; else Fit */
export function autoLayout(face, width, height) {
  if (!face?.box) return { layout: width / height > 1 ? "fit" : "fill", facecam: null, track: false };
  const area = (face.box.w * face.box.h) / (width * height);
  if (width / height > 1.2 && area < 0.3) return { layout: "split", facecam: face.box, track: false };
  return { layout: "fill", facecam: face.box, track: true };
}

/**
 * source: { file } | { link }; range: { start, end } seconds (null = all); lengthPick: "auto" | "15-30" | ...
 * onProgress(pct, stage), onClip(clip) after each clip is ready. -> { duration, language, clips, usd, timing }
 */
export async function findClips({ source, range = null, prompt = "", lengthPick = "auto", count = null, captionsLang = "auto", watermark = false, work, anthropicKey, onProgress = () => {}, onClip = () => {}, upload = async (file) => file }) {
  await mkdir(work, { recursive: true });
  const timing = {};
  const tick = async (name, fn) => { const t0 = Date.now(); try { return await fn(); } finally { timing[name] = +((timing[name] ?? 0) + (Date.now() - t0) / 1000).toFixed(1); } };
  const info = source.file ? await probe(source.file) : await tick("info", () => linkInfo(source.link));
  const a = Math.max(0, Number(range?.start ?? 0)), b = Math.min(info.duration, Number(range?.end ?? info.duration) || info.duration);
  if (!(b - a >= 20)) throw new Error("RANGE_TOO_SHORT");
  onProgress(3, "audio");
  const wav = join(work, "audio.wav");
  await tick("audio", () => sourceAudio(source, a, b, wav, work));
  onProgress(12, "transcribe");
  const tf = join(work, "transcript.json");
  const model = b - a > 600 ? "base" : "small";
  await tick("transcribe", () => py("transcribe.py", [wav, tf, model]));
  const tr = JSON.parse(await readFile(tf, "utf8"));
  const shift = (x) => ({ ...x, s: +(x.s + a).toFixed(3), e: +(x.e + a).toFixed(3) });
  const segments = tr.segments.map(shift), allWords = tr.words.map(shift);
  onProgress(40, "spikes");
  const en = await tick("energy", () => py("energy.py", [wav]));
  const spikes = en.spikes.map((s) => ({ ...s, t: +(s.t + a).toFixed(2) }));
  onProgress(44, "ranking");
  const lens = CLIP_FIND_LENGTHS.find((l) => l.id === lengthPick)?.range ?? [20, 60];
  const candidates = buildCandidates({ segments, spikes, lens, prompt });
  const want = count >= 1 && count <= 10 ? Math.round(count) : clipCount(b - a);
  const ranked = await tick("rank", () => rankCandidates({ candidates, pick: want, prompt, minLen: lens[0], maxLen: lens[1], apiKey: anthropicKey }));
  if (!ranked.clips.length) throw new Error(candidates.length ? "NO_CLIPS_FOUND" : "NO_SPEECH_FOUND");
  onProgress(50, "clips");
  const clips = [];
  for (const [i, c] of ranked.clips.entries()) {
    const id = `c${i + 1}`;
    const dir = join(work, id);
    await mkdir(dir, { recursive: true });
    // the clip's own source: the moment plus PAD seconds each side (links: the only video we ever download)
    const s0 = Math.max(0, c.start - PAD), e0 = Math.min(info.duration, c.end + PAD);
    const seg = join(dir, "source.mp4");
    await tick("segment", () => sourceSegment(source, s0, e0, seg, dir));
    const sp = await probe(seg);
    const face = await tick("facecam", () => py("facecam.py", [seg, join(dir, "frame.jpg"), c.start - s0, c.end - s0])).catch(() => null);
    const lay = autoLayout(face, sp.width, sp.height);
    // clean captions: whisper small on just the clip (+ the transcript's language)
    const wf = join(dir, "words.json");
    const cw = await tick("captions", () => py("transcribe.py", [seg, wf, "small", 0, 0, "transcribe", tr.language]).then(() => readFile(wf, "utf8")).then(JSON.parse)).catch(() => ({ words: allWords.filter((w) => w.s >= s0 && w.e <= e0).map((w) => ({ ...w, s: w.s - s0, e: w.e - s0 })) }));
    const spec = cleanSpec({
      ...defaultSpec({ source: sp, keep: [{ s: c.start - s0, e: c.end - s0 }], words: cw.words, layout: lay.layout, facecam: lay.facecam, track: lay.track, language: tr.language, title: c.title }),
      captions: { ...defaultSpec({}).captions, lang: captionsLang, position: lay.layout === "split" ? "middle" : "bottom" },
    }, { source: sp, words: cw.words, watermark });
    const out = join(dir, "clip.mp4");
    const r = await tick("render", () => renderSpec({ spec, sourceFile: seg, work: join(dir, "work"), out }));
    const thumb = join(dir, "thumb.jpg");
    await run(FFMPEG, ["-v", "error", "-y", "-ss", String(Math.min(1.5, r.seconds / 3)), "-i", out, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", thumb]);
    const clip = { id, rank: i + 1, start: c.start, end: c.end, seconds: r.seconds, title: c.title, why: c.why, score: c.score, scores: c.scores, layout: lay.layout, language: tr.language, spec, trackPoints: r.trackPoints, files: { video: out, thumb, source: seg } };
    clips.push(await upload(clip));
    onClip(clips.at(-1), { ready: clips.length, total: ranked.clips.length });
    onProgress(50 + Math.round((48 * clips.length) / ranked.clips.length), "clips");
  }
  return { duration: info.duration, title: info.title ?? "", range: { start: a, end: b }, language: tr.language, clips, usd: ranked.usd, timing, candidates: candidates.length, spikes: spikes.length, waveform: en.loud };
}

/** a zip of the clips (python's zipfile: no extra package) */
export async function zipClips(clips, out) {
  const list = join(out + ".json");
  await writeFile(list, JSON.stringify(clips.map((c) => ({ file: c.files.video, name: `${String(c.rank).padStart(2, "0")}-${(c.title || c.id).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 50) || c.id}.mp4` }))));
  await run(process.env.PYTHON ?? "python", ["-E", "-P", "-c", "import json,sys,zipfile\nl=json.load(open(sys.argv[1],encoding='utf-8'))\nz=zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_STORED)\n[z.write(x['file'],x['name']) for x in l]\nz.close()", list, out]);
  return out;
}
