// THE MOVEMENT NUMBERS of a measured video (free, no AI: movement_measured.json + words.json), the same for a reference
// and for one of ours (owner 2026-11-29: "measure our own video the same way"):
//   - shots with something moving (a measured movement event in the shot)
//   - the camera-move mix (% of shots)
//   - action words that land: of the spoken action words (verbs of moving, things moving, impacts), how many have a
//     movement starting within 0.35 s of the word's start
//   node movement_numbers.mjs <reference folder> [<reference folder> ...]
import fs from "node:fs";
import path from "node:path";
const ACTION = /^(walk\w*|ran|run\w*|turn\w*|sat|sit\w*|stood|stand\w*|reach\w*|grab\w*|hug\w*|fell|fall\w*|drop\w*|jump\w*|point\w*|wav\w*|look\w*|lean\w*|open\w*|close\w*|shut\w*|slam\w*|push\w*|pull\w*|pick\w*|carr\w*|throw\w*|threw|ate|eat\w*|bit\w*|kick\w*|knock\w*|hid|hide\w*|spun|spin\w*|grew|grow\w*|shrank|shrink\w*|pop\w*|flew|fly\w*|flies|drove|driv\w*|stop\w*|roll\w*|bounc\w*|crash\w*|boom|bang\w*|lit|glow\w*|flash\w*|appear\w*|vanish\w*|disappear\w*|rang|ring\w*|climb\w*|chas\w*|rush\w*|slid\w*|slip\w*|drop|dropped|landed|land\w*|broke|break\w*|smash\w*|exploded|explod\w*|flipped|flip\w*|spill\w*|tore|ripp\w*|ducked|duck|froze|freez\w*|screamed|scream\w*|gasp\w*|shook|shak\w*|nodd\w*|blink\w*|stared|stare\w*)$/i;
export function numbers(dir) {
  const MM = JSON.parse(fs.readFileSync(path.join(dir, "movement_measured.json"), "utf8")), W = JSON.parse(fs.readFileSync(path.join(dir, "words.json"), "utf8"));
  // a shot CLEARLY moves when something in it moves strongly (a movement peak of 10+: the references' median shot is 13-18)
  const peakOf = (s) => Math.max(0, ...(s.events ?? []).map((e) => e.peak));
  const shots = MM.shots.filter((s) => s.frames > 0), moving = shots.filter((s) => peakOf(s) >= 10).length;
  const peaks = shots.map(peakOf).sort((a, b) => a - b), medianPeak = peaks[Math.floor(peaks.length / 2)] ?? 0;
  const mix = {}; for (const s of shots) { const m = s.camera?.move ?? "locked", k = m.startsWith("pan") ? "pan" : m.startsWith("tilt") ? "tilt" : m; mix[k] = (mix[k] ?? 0) + 1; }
  const starts = shots.flatMap((s) => (s.events ?? []).map((e) => e.start));
  const acts = W.filter((w) => ACTION.test(String(w.w).replace(/[^a-z]/gi, "")));
  const landed = acts.filter((w) => starts.some((t) => Math.abs(t - w.start) <= 0.35)).length;
  const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
  return { video: path.basename(dir), shots: shots.length, moving, movingPct: pct(moving, shots.length), medianPeak: +medianPeak.toFixed(1), cameraPct: Object.fromEntries(Object.entries(mix).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, pct(v, shots.length)])), actionWords: acts.length, landed, landedPct: pct(landed, acts.length), longTakes: shots.filter((s) => s.t1 - s.t0 >= 5).length };
}
if (process.argv[1] && path.resolve(process.argv[1]).endsWith("movement_numbers.mjs")) for (const d of process.argv.slice(2)) console.log(JSON.stringify(numbers(d)));
