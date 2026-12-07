// Clipping Studio job line in Maestro answers (owner-only; components/maestro/ClippingCard.jsx turns it into a card)
import { clippingTemplate } from "../data/clipping";

export const CLIP_LINE = /^\s*CLIPPING_JOB\s+(\{.*\})\s*$/m;
/** { template, options, story } from an answer, or null */
export function clippingJobParams(text) {
  const m = String(text ?? "").match(CLIP_LINE);
  if (!m) return null;
  let j;
  try { j = JSON.parse(m[1]); } catch { return null; }
  const t = clippingTemplate(String(j?.template ?? ""));
  if (!t) return null;
  const options = {};
  if (j.length != null) options.length = Number(j.length);
  if (j.captionStyle) options.captionStyle = String(j.captionStyle);
  if (j.nameTag) options.nameTag = String(j.nameTag);
  if (j.findMoments === true) options.findMoments = true;
  return { template: t.id, options, story: t.kind === "story" && j.story ? String(j.story) : null };
}
export const withoutClipLine = (text) => String(text ?? "").replace(CLIP_LINE, "").replace(/```\s*```/g, "").trim();
