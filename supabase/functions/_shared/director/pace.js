// HOW LONG A SCRIPT RUNS (owner 2026-11-29: "Maestro sizes scripts with the engine's own pace numbers"). In This Town is
// read by its engine at the engine's pace. THE ENGINE'S RULES (blocky-worlds-api `access.pace`, published by the engine
// chat 2026-11-29): words needed = ceil((seconds + marginSec) * wps); the most = floor(seconds * overK * wps) (a video may
// run from its length to 20% over it). OVER the most: the engine refuses before any charge ("a 60 s video can run up to
// 72 s"). UNDER the words needed: NOT a refusal any more: the engine adds lines and keeps every line as written (never
// trim a short script). TOWN_PACE holds the same numbers for the server (director-api) and until the answer is in;
// withPublished() takes the published ones when they look sane. Every other style keeps the Director's planning pace.
// Plain JS: the director-api, maestro-api, the site and the Node tests share it.
import { TOWN_LENGTHS, TOWN_RANGE, townLengthOf, townPrice } from "./styles.js";

export const PLAN_PACE = Object.freeze({ wps: 2.7, marginSec: 0, overK: null, from: "the Director's planning pace" });
export const TOWN_PACE = Object.freeze({ wps: 3.95, marginSec: 3, overK: 1.2, minSec: TOWN_RANGE.min, maxSec: TOWN_RANGE.max, lengths: [...TOWN_LENGTHS], from: "the engine (its published numbers, 2026-11-29)" });

/** In This Town (the engine reads the script as written) */
export const isTownStyle = (style) => style?.engine?.handoff === "town-stash" || style?.engine?.direct === "town";

/** the engine's published numbers over ours, when they are sane (wps 1.5-6, margin 0-10, overK 1-2, lengths in range) */
export function withPublished(base, pub) {
  if (!pub || typeof pub !== "object") return base;
  const n = (v, lo, hi) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
  const wps = n(pub.wps, 1.5, 6), marginSec = n(pub.marginSec, 0, 10), overK = n(pub.overK, 1, 2), minSec = n(pub.minSec, 10, 600), maxSec = n(pub.maxSec, 10, 900);
  const lengths = Array.isArray(pub.lengths) && pub.lengths.every((s) => n(s, 10, 900) != null) ? pub.lengths.map(Number) : null;
  return Object.freeze({ ...base, ...(wps != null ? { wps } : {}), ...(marginSec != null ? { marginSec } : {}), ...(overK != null ? { overK } : {}), ...(minSec != null ? { minSec } : {}), ...(maxSec != null && (minSec ?? base.minSec) <= maxSec ? { maxSec } : {}), ...(lengths?.length ? { lengths } : {}), from: wps != null ? "the engine (published)" : base.from });
}

/** the pace a style's script is sized at */
export const paceOf = (style, published = null) => (isTownStyle(style) ? withPublished(TOWN_PACE, published) : PLAN_PACE);
const words = (t) => String(t ?? "").split(/\s+/).filter(Boolean).length;
/** the words a video of `seconds` needs at that pace */
export const wordsFor = (seconds, pace) => Math.ceil((Number(seconds) + (pace.marginSec ?? 0)) * pace.wps);
/** the most words a video of `seconds` may hold (it runs up to overK of its length); no limit without overK */
export const mostWordsFor = (seconds, pace) => (pace.overK ? Math.floor(Number(seconds) * pace.overK * pace.wps) : Infinity);
/** about how many seconds of voice `n` words are at that pace */
export const secondsFor = (n, pace) => Math.max(1, Math.round(n / pace.wps));

/**
 * Does the script fit the chosen length? { words, need, most, runs, status: "ok" | "short" | "long", fits, upTo } where
 * `fits` is the offered length (60 / 90 / 120) that matches the script, or null. Long = over the most words: the engine
 * refuses it before any charge. Short = under the words needed: the engine adds lines (keeping every line as written).
 */
export function lengthFit(text, seconds, pace) {
  const n = words(text), need = wordsFor(seconds, pace), most = mostWordsFor(seconds, pace), runs = secondsFor(n, pace);
  const status = n < need ? "short" : n > most ? "long" : "ok";
  let fits = null;
  if (pace.minSec != null && status !== "ok") {
    const cur = townLengthOf(seconds), offered = (pace.lengths ?? TOWN_LENGTHS).filter((s) => TOWN_LENGTHS.includes(s) && s >= pace.minSec && s <= pace.maxSec);   // only 60 / 90 / 120 (owner 2026-11-29)
    const want = status === "short" ? [...offered].reverse().find((s) => s < cur && n >= wordsFor(s, pace) && n <= mostWordsFor(s, pace))
      : offered.find((s) => s > cur && n <= mostWordsFor(s, pace));
    if (want) fits = { seconds: want, credits: townPrice(want) };
  }
  return { words: n, need, most, runs, status, fits, upTo: pace.overK ? Math.round(Number(seconds) * pace.overK) : null };
}

/** the Director's sizing sentence for a plan / revision of this style at this length */
export function sizingRule(style, lengthSec, published = null) {
  const p = paceOf(style, published);
  if (!isTownStyle(style)) return `Size each scene's narration to its seconds at about ${p.wps} words a second. The seconds add up to the target length.`;
  return `THE LENGTH (In This Town's engine reads the narration at ${p.wps} words a second): the whole narration must be ${wordsFor(lengthSec, p)} to ${mostWordsFor(lengthSec, p)} words for ${lengthSec} seconds (count them). Over ${mostWordsFor(lengthSec, p)} words the video is refused; size each scene's narration to its seconds at ${p.wps} words a second.`;
}
