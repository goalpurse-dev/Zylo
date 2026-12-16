// THE SHAPE OF A GOOD SCRIPT (owner 2026-11-28: "save similar scripts to our engine, they are good"). From a reference
// video's own measured words and the AI look of its shots: each sentence's start (seconds and % of the video), its
// length in words, the kind of beat under it (rule stated, talk, a creature appears, the rule broken ...), and the shot
// sizes / moves that carry it. NEVER the words themselves (another creator's text and plot stay theirs): only the shape,
// which the writer and the planner can follow with our own stories.
//   node scripts/threejsEngine/tools/scriptShapes.mjs <video id> [<video id> ...]   -> learned/script_shapes.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TJ = path.join(ROOT, "reference", "blocky-worlds", "threejs"), REF = path.join(TJ, "references");
const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };

export function shapeOf(id) {
  const D = fs.readdirSync(REF).find((d) => d.includes(id)); if (!D) return null;
  const words = J(path.join(REF, D, "words.json"), []), M = J(path.join(REF, D, "measure.json"), {}), L = J(path.join(REF, D, "look.json"), {});
  const dur = M.numbers?.duration ?? words.at(-1)?.end ?? 0, shots = M.shots ?? [];
  // sentences from the words' own punctuation and timing
  const sent = []; let cur = [];
  for (const w of words) { cur.push(w); if (/[.!?]["')\]]?$/.test(w.w)) { sent.push(cur); cur = []; } }
  if (cur.length) sent.push(cur);
  const lookAt = (t) => { const s = shots.find((x) => t >= x.t0 && t < x.t1); if (!s) return null; let best = null; for (const x of L.shots ?? []) if (x.n <= s.n && (!best || x.n > best.n)) best = x; return best; };
  const shotsIn = (t0, t1) => shots.filter((x) => x.t1 > t0 && x.t0 < t1);
  const beats = sent.map((s, i) => {
    const t0 = s[0].start, t1 = s.at(-1).end, lk = lookAt(t0 + 0.05), sh = shotsIn(t0, t1);
    const looks = sh.map((x) => { let b = null; for (const y of L.shots ?? []) if (y.n <= x.n && (!b || y.n > b.n)) b = y; return b; }).filter(Boolean);
    return { n: i + 1, at: +t0.toFixed(2), pct: +((100 * t0) / Math.max(1, dur)).toFixed(1), words: s.length, sec: +(t1 - t0).toFixed(2), kind: lk?.line_kind ?? "other",
      shots: sh.length, sizes: [...new Set(looks.map((x) => x.size))], moves: [...new Set(looks.map((x) => x.move))], opener: i === 0 ? /^in this town,?$/i.test(`${s[0].w} ${s[1]?.w ?? ""} ${s[2]?.w ?? ""}`.replace(/\s+/g, " ").split(" ").slice(0, 3).join(" ")) : undefined };
  });
  const kinds = {}; for (const b of beats) kinds[b.kind] = (kinds[b.kind] ?? 0) + 1;
  const firstOf = (k) => beats.find((b) => b.kind === k)?.pct ?? null;
  return { id: D, duration: +dur.toFixed(1), sentences: beats.length, words: words.length, wps: M.numbers?.wordsPerSec ?? null, cutSec: M.numbers?.meanShot ?? null,
    wordsPerSentence: +(words.length / Math.max(1, beats.length)).toFixed(1), kinds,
    marks: { ruleStated: firstOf("rule_stated"), ruleBroken: firstOf("rule_broken"), creature: firstOf("creature_appears"), grows: firstOf("grows_changes"), lastBeat: beats.at(-1)?.kind ?? null },
    beats };
}

if (process.argv[1]?.endsWith("scriptShapes.mjs")) {
  const F = path.join(TJ, "learned", "script_shapes.json"), all = J(F, {});
  for (const id of process.argv.slice(2)) { const s = shapeOf(id); if (!s) { console.log(id, "not found"); continue; } all[s.id] = s; console.log(`${s.id}: ${s.duration} s, ${s.sentences} sentences (${s.wordsPerSentence} words each), ${s.wps} w/s, cut ${s.cutSec} s; kinds ${JSON.stringify(s.kinds)}; marks ${JSON.stringify(s.marks)}`); }
  fs.mkdirSync(path.dirname(F), { recursive: true }); fs.writeFileSync(F, JSON.stringify(all, null, 1));
}
