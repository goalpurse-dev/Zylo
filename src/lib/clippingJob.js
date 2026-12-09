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
  if (j.redditMode === "ask" || j.redditMode === "story") options.redditMode = j.redditMode;
  return { template: t.id, options, story: t.kind === "story" && j.story ? String(j.story) : null };
}
export const withoutClipLine = (text) => String(text ?? "").replace(CLIP_LINE, "").replace(/```\s*```/g, "").trim();

// (v2) the AI clip finder from Maestro: CLIP_FIND {"prompt","count","length","link","captionsLang"} or {"open":"folders"}
export const FIND_LINE = /^\s*CLIP_FIND\s+(\{.*\})\s*$/m;
const FIND_LENGTHS = ["auto", "15-30", "30-60", "60-90"];
/** { open: "folders" } | { prompt, count, length, link, captionsLang } from an answer, or null */
export function clipFindParams(text) {
  const m = String(text ?? "").match(FIND_LINE);
  if (!m) return null;
  let j;
  try { j = JSON.parse(m[1]); } catch { return null; }
  if (!j || typeof j !== "object") return null;
  if (j.open === "folders") return { open: "folders" };
  const n = Number(j.count);
  return {
    prompt: String(j.prompt ?? "").replace(/[<>{}]/g, "").slice(0, 200),
    count: Number.isInteger(n) && n >= 1 && n <= 10 ? n : null,
    length: FIND_LENGTHS.includes(j.length) ? j.length : "auto",
    link: typeof j.link === "string" && /^https:\/\//.test(j.link) ? j.link.slice(0, 500) : null,
    captionsLang: j.captionsLang === "en" ? "en" : "auto",
  };
}
export const withoutFindLine = (text) => String(text ?? "").replace(FIND_LINE, "").replace(/```\s*```/g, "").trim();
