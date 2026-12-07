// Clipping Studio: what a render request may ask for (clipping-api and the laptop's local test server use the same
// check, so the two never drift). Throws Error(code) with .status for the caller to answer.
import { CLIP_STORY_MAX, cleanBox, cleanClipOptions, clippingTemplate } from "./config.js";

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
