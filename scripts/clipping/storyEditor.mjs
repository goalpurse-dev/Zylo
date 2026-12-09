// STORY VIDEOS IN THE EDITOR (owner 2026-12-09, round 7): a finished Reddit Story / Document Story render also writes
// a caption-free copy (render.mjs finish(), job.editorOut) and its word timings; this turns them into one editor clip
// (the same shape as a found clip: id, spec, files) so "Open in editor" works on the user's own video. The captions
// in the editor start as the ones in the video (Pop words in the middle, or under the page), the "1." / "2." marks as
// texts. Used by the Fly worker and the laptop's localServer.
import { cleanSpec, defaultSpec } from "../../supabase/functions/_shared/clipping/spec.js";

/** result: renderJob's answer (with .editor), title: the card title, watermark: the job's (never-paid) badge */
export function storyEditorClip({ result, title = "", watermark = false }) {
  const ed = result?.editor;
  if (!ed?.duration) return null;
  const source = { width: 720, height: 1280, duration: Math.round(ed.duration * 1000) / 1000 };
  const words = (ed.words ?? []).filter((w) => w.s < source.duration);
  const base = defaultSpec({ source, keep: [{ s: 0, e: source.duration }], words, layout: "fill", track: false, language: "en", title, watermark });
  const style = ["pop", "yellow", "bold", "big"].includes(ed.captionStyle) ? ed.captionStyle : "pop";
  const spec = cleanSpec({
    ...base,
    captions: { ...base.captions, style, size: style === "pop" ? 1 : 1.2, position: ed.docPage ? "bottom" : "middle", keywords: [] },
    hook: { on: false, text: "", seconds: 2.6, voice: null },
    texts: (ed.marks ?? []).map((m) => ({ text: m.text, s: m.s, e: m.e, y: 0.5, size: 160, color: "#FFE234" })),
  }, { source, words, watermark });
  return { id: "c1", rank: 1, title: String(title).slice(0, 120), why: null, score: null, scores: null, seconds: source.duration, language: "en", layout: "fill", story: true, spec, trackPoints: null };
}
