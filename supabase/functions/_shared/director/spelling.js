// A SPELLING CHECK on the user's own script before Generate (owner 2026-11-29: "point out likely typos ("trough", "tlook
// ouside") and offer to fix them, changing nothing else"). One small model call finds the typos; everything here makes
// sure a "fix" can only be a typo swap: the exact text must be in that line, the swap is close in spelling, the same
// number of words, and nothing else in the line moves. Applying re-checks against the CURRENT plan (it may have changed).
export const SPELL = Object.freeze({ model: "claude-haiku-5-5", maxFixes: 12, maxChars: 8000, maxTokens: 900 });

const words = (s) => String(s).trim().split(/\s+/).filter(Boolean);
/** the plan's spoken lines, one per scene (what the voice reads) */
export const spellLines = (scenes) => (Array.isArray(scenes) ? scenes.map((s) => String(s?.narration ?? "")) : []);

function distance(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
/** the text sits in the line as whole words (not inside another word) */
function wholeAt(line, from) {
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(^|[^\\p{L}\\p{N}'])(${esc})(?=$|[^\\p{L}\\p{N}'])`, "u").exec(line);
  return m ? m.index + m[1].length : -1;
}
/** a typo swap, not a rewrite: close spelling, same words count, letters only changed */
export function isTypoSwap(from, to) {
  const a = String(from ?? ""), b = String(to ?? "");
  if (!a.trim() || !b.trim() || a === b || a.length > 60 || b.length > 60) return false;
  if (words(a).length !== words(b).length && Math.abs(words(a).length - words(b).length) > 1) return false;
  const d = distance(a.toLowerCase(), b.toLowerCase());
  return d > 0 && d <= Math.max(2, Math.ceil(Math.min(a.length, b.length) * 0.34));
}

/** the model request: the lines numbered, JSON only */
export function spellRequest(lines) {
  const numbered = lines.map((l, i) => `${i + 1}. ${l}`).join("\n").slice(0, SPELL.maxChars);
  return {
    system: "You proofread a short video script for TYPOS ONLY: misspelled words, words run together or split wrong, and a real word that is clearly the wrong one for the sentence (for example \"trough\" where \"through\" is meant). Never change style, grammar choices, slang, names, made-up words the story uses on purpose, punctuation or capitals. If unsure, leave it out. Each fix: the line number, the exact text as written (copy it character for character, as few words as possible), and the corrected text.",
    user: `The script, one line per number:\n${numbered}\n\nList the typos. An empty list is a fine answer.`,
    schema: {
      type: "object", additionalProperties: false, required: ["fixes"],
      properties: { fixes: { type: "array", items: { type: "object", additionalProperties: false, required: ["line", "from", "to"], properties: { line: { type: "integer" }, from: { type: "string" }, to: { type: "string" } } } } },
    },
  };
}

/** only the fixes that are real typo swaps found in that line: [{ line (0-based), from, to }] */
export function cleanFixes(lines, answer, { oneBased = true } = {}) {
  const out = [];
  const seen = new Set();
  for (const f of Array.isArray(answer?.fixes) ? answer.fixes : []) {
    const i = Number(f?.line) - (oneBased ? 1 : 0);
    const from = String(f?.from ?? ""), to = String(f?.to ?? "");
    if (!Number.isInteger(i) || i < 0 || i >= lines.length) continue;
    if (!isTypoSwap(from, to) || wholeAt(lines[i], from) < 0) continue;
    const key = `${i}|${from}`;
    if (seen.has(key)) continue;
    seen.add(key); out.push({ line: i, from, to });
    if (out.length >= SPELL.maxFixes) break;
  }
  return out;
}

/** the scenes with ONLY those swaps made (first match in its line); every other character stays. { scenes, applied } */
export function applyFixes(scenes, fixes) {
  const next = (scenes ?? []).map((s) => ({ ...s }));
  const applied = [];
  for (const f of cleanFixes(spellLines(next), { fixes }, { oneBased: false })) {
    const line = String(next[f.line].narration ?? "");
    const at = wholeAt(line, f.from);
    if (at < 0) continue;
    next[f.line].narration = line.slice(0, at) + f.to + line.slice(at + f.from.length);
    applied.push(f);
  }
  return { scenes: next, applied };
}
