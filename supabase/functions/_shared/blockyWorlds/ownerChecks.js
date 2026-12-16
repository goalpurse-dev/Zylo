// THE OWNER'S FREE CHECKS BEFORE GENERATE (owner 2026-11-29, In This Town on the Three.js engine; customers keep safety.js
// and paidGate.js as they are). Both run before any credit is taken and each answers with one plain sentence + a fix.
//   1. ORDINARY WORDS: a game platform's term or a famous name that is also a plain dictionary word ("Doors open.",
//      "the tower", "rivals") is never blocked, capital letter or not; it is blocked only when the text clearly uses it as
//      the NAME of a game or a brand ("play Doors", "the Piggy game", "a Doors update")
//   2. THE LENGTH: the production voice reads ~3.95 words a second (live runs). The ordered length is a target, not a
//      wall: a video may come out from the ordered length to 20% over it. Too short -> the engine adds lines in the
//      middle (every line kept as written); too long -> said here, before any charge, with the real length.

// the words both lists hold that are also ordinary words (safety.js PLATFORM / FAMOUS)
export const ORDINARY_WORDS = new Set(["doors", "piggy", "oof", "noob", "adopt me", "game pass", "admin commands", "guy", "boo", "woody", "ember", "silo", "wool", "frozen", "syndrome", "matrix", "sonic", "slender", "rivals", "tower"]);
// a word used as a game's / a brand's NAME: next to a game word within 3 words, or quoted, or "<word>'s" + game word
const GAME_CTX = /\b(game|games|gaming|gamer|play|plays|playing|played|player|players|level|levels|update|updates|server|servers|chapter|speedrun\w*|roblox|obby|app|brand|map|lobby|mode|fortnite|minecraft|console|xbox|playstation|nintendo|steam|movie|film|show|series|episode|character)\b/i;
const near = (text, word) => {
  const t = String(text ?? ""), re = new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu");
  for (const m of t.matchAll(re)) {
    const before = t.slice(0, m.index).split(/\s+/).slice(-3).join(" "), after = t.slice(m.index + m[0].length).split(/\s+/).slice(0, 4).join(" ");
    if (GAME_CTX.test(`${before} ${after}`)) return true;
    if (/["“'‘]\s*$/.test(t.slice(0, m.index)) && /^\s*["”'’]/.test(t.slice(m.index + m[0].length))) return true;   // quoted as a title
  }
  return false;
};
/** true when a safety problem ('Uses "X", ...') is only an ordinary word in this text (the owner's check drops it) */
export function ordinaryWordOnly(problem, text) {
  const m = String(problem ?? "").match(/^Uses "([^"]+)", a (game platform's term|famous story's name)/);
  if (!m) return false;
  const w = m[1].toLowerCase();
  return ORDINARY_WORDS.has(w) && !near(text, w);
}

export const PACE = Object.freeze({ wps: 3.95, marginSec: 3, overK: 1.2, lengths: [60, 90, 120] });
const wordsIn = (lines) => (lines ?? []).map((l) => String(l?.text ?? l ?? "").trim()).join(" ").split(/\s+/).filter(Boolean).length;
/** the words a video of `sec` seconds takes: from (the ordered length + a small margin) to 20% over it */
export const wordRange = (sec) => ({ sec, minWords: Math.ceil((sec + PACE.marginSec) * PACE.wps), maxWords: Math.floor(sec * PACE.overK * PACE.wps), minSec: sec, maxSec: Math.round(sec * PACE.overK) });
/** the pace and the word ranges, for Maestro to size scripts with the engine's own numbers */
export const paceTable = () => ({ wordsPerSecond: PACE.wps, note: "the production voice; a video may run from the ordered length to 20% over it", lengths: Object.fromEntries(PACE.lengths.map((s) => [s, wordRange(s)])) });
/** the length check: { words, seconds, verdict ok | short | long, plain, fix, blocks } */
export function lengthCheck(lines, sec) {
  const words = wordsIn(lines), seconds = +(words / PACE.wps).toFixed(1), R = wordRange(sec);
  if (words > R.maxWords) {
    const cut = words - R.maxWords, next = PACE.lengths.find((s) => words <= wordRange(s).maxWords && s > sec);
    return { words, seconds, verdict: "long", blocks: true, plain: `This script is about ${Math.round(seconds)} s of voice; a ${sec} s video can run up to ${R.maxSec} s.`, fix: next ? `Order ${next} s, or cut about ${cut} words.` : `Cut about ${cut} words.`, range: R };
  }
  if (words < R.minWords) {
    const add = R.minWords - words;
    return { words, seconds, verdict: "short", blocks: false, plain: `This script is about ${Math.round(seconds)} s of voice, ${Math.round(sec - seconds)} s short of ${sec} s.`, fix: `We add about ${add} words of story in the middle before the voice; every line you wrote stays as written. Or write about ${add} more words yourself.`, range: R };
  }
  return { words, seconds, verdict: "ok", blocks: false, plain: `About ${Math.round(seconds)} s of voice: fits a ${sec} s video.`, fix: "", range: R };
}
/** (owner 2026-11-29: "a line cut mid-word must be caught before any charge") the lines that end mid-word: no closing
 *  punctuation and a last word that isn't finished ("But I wanted t") -> [{ n, end }] */
const REAL_SHORT = new Set(["a", "i", "an", "am", "as", "at", "be", "by", "do", "go", "he", "hi", "if", "in", "is", "it", "me", "my", "no", "of", "oh", "ok", "on", "or", "so", "to", "up", "us", "we"]);
export function cutLines(lines) {
  const out = [];
  (lines ?? []).forEach((l, i) => { const t = String(l?.text ?? l ?? "").trim(); if (!t) return; if (/[.!?…"'”’)\]]$/.test(t)) return; const last = t.split(/\s+/).pop().toLowerCase(); if (last.length > 2 || REAL_SHORT.has(last)) return; out.push({ n: i + 1, end: t.slice(-24) }); });
  return out;
}
/** the owner's gate on a gated check (paidGate shape): ordinary words dropped, a too-long script added as a blocker */
export function ownerGate(gated, { lines, title = "", post = null, lengthSec }) {
  const text = [title, ...(lines ?? []).map((l) => l?.text ?? l), post?.title ?? "", post?.description ?? ""].join("\n");
  const dropped = (gated.problems ?? []).filter((p) => ordinaryWordOnly(p, text));
  const len = lengthCheck(lines, lengthSec);
  const cut = cutLines(lines).map((c) => `Line ${c.n} looks cut off mid-word ("…${c.end}"). Finish the line before making the video.`);
  const problems = [...(gated.problems ?? []).filter((p) => !dropped.includes(p)), ...(len.blocks ? [`${len.plain} ${len.fix}`] : []), ...cut];
  return { ...gated, problems, length: len, ordinaryWordsAllowed: dropped.map((p) => p.match(/"([^"]+)"/)?.[1]).filter(Boolean),
    warnings: [...(gated.warnings ?? []), ...(len.verdict === "short" ? [`${len.plain} ${len.fix}`] : [])] };
}
