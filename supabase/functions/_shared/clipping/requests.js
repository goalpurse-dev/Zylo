// Clipping Studio: what a render request may ask for (clipping-api and the laptop's local test server use the same
// check, so the two never drift). Throws Error(code) with .status for the caller to answer.
import { CLIP_STORY_MAX, CLIP_FIND, CLIP_FIND_LENGTHS, CLIP_FIND_PROMPT_MAX, cleanBox, cleanClipOptions, clippingTemplate, findPrice } from "./config.js";
import { cleanSpec, specSeconds, priceBucket, maxExportSeconds } from "./spec.js";

const bad = (code, status = 400) => Object.assign(new Error(code), { status });

/**
 * body: { template, options, uploadId?, box?, start?, seconds?, story? }; analysis: the finished analyze job's result
 * ({ width, height, duration }) for streamer templates -> { template, options, uploadId?, box?, start?, seconds?, story? }
 */
export function renderParams(body, analysis = null) {
  const t = clippingTemplate(body?.template);
  if (!t) throw bad("UNKNOWN_TEMPLATE");
  const options = cleanClipOptions(t, body.options);
  const p = { template: t.id, options };
  if (t.kind === "streamer") {
    if (!analysis) throw bad("NO_UPLOAD", 404);
    const W = Number(analysis.width) || 1920, H = Number(analysis.height) || 1080, D = Number(analysis.duration) || 0;
    p.uploadId = String(body.uploadId ?? "");
    p.box = cleanBox(body.box, W, H);
    if (t.id === "clipping-cutout" && !p.box) throw bad("NO_FACECAM_BOX");
    p.start = Math.max(0, Math.min(Number(body.start) || 0, Math.max(0, D - 1)));
    p.seconds = Math.min(options.length, Math.max(3, Number(body.seconds) || options.length), Math.max(1, D - p.start));
  } else {
    const text = String(body.story?.text ?? "").replace(/\u0000/g, "").slice(0, CLIP_STORY_MAX).trim();
    if (text.length < 20) throw bad("STORY_TOO_SHORT");
    p.story = { text };
  }
  return p;
}

// ---------------------------------------------------------------- v2: the AI clip finder + editor exports

/** a link the finder accepts (the worker's scripts/clipping/sources.mjs parses it again, with the download rules) */
export function linkKind(url) {
  let u;
  try { u = new URL(String(url ?? "").trim()); } catch { return null; }
  const h = u.hostname.toLowerCase().replace(/^www\.|^m\./, "");
  if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(h)) return "youtube";
  if (h === "twitch.tv" && /^\/videos\/\d{5,}/.test(u.pathname)) return "twitch";
  if (h === "kick.com" && /^\/(?:[\w-]+\/videos|video)\/[\w-]{8,}/.test(u.pathname)) return "kick";
  if (h === "drive.google.com") return "gdrive";
  if (h === "dropbox.com" || h === "dl.dropboxusercontent.com") return "dropbox";
  return null;
}

/**
 * body: { uploadId? | url?, range?: { start, end }, prompt?, length?, captionsLang? }; duration: the source's length
 * (from the analyze job) -> { params, seconds (searched), credits }
 */
export function findParams(body, duration, { isLink }) {
  const D = Number(duration) || 0;
  if (!(D > 0)) throw bad("NO_UPLOAD", 404);
  if (D > (isLink ? CLIP_FIND.maxLinkSeconds : CLIP_FIND.maxUploadSeconds)) throw bad("TOO_LONG");
  let a = Math.max(0, Number(body?.range?.start) || 0), b = Number(body?.range?.end) || D;
  b = Math.min(D, Math.max(a, b));
  if (b - a < 60 && D >= 60) throw bad("RANGE_TOO_SHORT");
  if (D < 60) { a = 0; b = D; }
  const length = CLIP_FIND_LENGTHS.some((l) => l.id === body?.length) ? body.length : "auto";
  const prompt = String(body?.prompt ?? "").replace(/[<>{}]/g, "").replace(/\s+/g, " ").trim().slice(0, CLIP_FIND_PROMPT_MAX);
  const captionsLang = body?.captionsLang === "en" ? "en" : "auto";
  const count = Number.isInteger(Number(body?.count)) && Number(body.count) >= 1 && Number(body.count) <= 10 ? Number(body.count) : null; // "find the 5 funniest" (null = by length)
  return { params: { range: { start: +a.toFixed(2), end: +b.toFixed(2) }, length, prompt, captionsLang, count }, seconds: b - a, credits: findPrice(b - a) };
}

/** an editor export: the clip's own spec source + the page's edits -> { spec, seconds, bucket } */
export function exportParams(body, clip, { watermark, mediaOk }) {
  if (!clip?.spec) throw bad("NO_CLIP", 404);
  const spec = cleanSpec(body?.spec, { source: clip.spec.source, words: clip.spec.words.map(({ w, s, e }) => ({ w, s, e })), watermark });
  for (const m of [spec.logo, spec.intro, spec.outro, ...spec.broll]) if (m && !mediaOk(m.path ?? m.url)) throw bad("NO_UPLOAD", 404);
  const seconds = specSeconds(spec);
  if (seconds < 3) throw bad("CLIP_TOO_SHORT");
  // round 7: a story video (clip.story) may be as long as the story lengths (up to 5 min) and uses their prices
  if (seconds > maxExportSeconds(clip.story === true)) throw bad("CLIP_TOO_LONG");
  return { spec, seconds, bucket: priceBucket(seconds, clip.story === true) };
}
