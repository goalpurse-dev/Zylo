// RECREATE BENCHMARK, part 1 (0-30 s, shots 1-15) as a Three.js job on the reference's EXACT frames (PRIVATE: the
// job and its renders stay in the recreate folder). Cameras are ours, aimed to the measured framing; captions use the
// measured city style on the reference's word times (whisper). No voice: the original audio is only the guide track
// of the private side-by-side.
//   node scripts/threejsEngine/recreate/part1.mjs [--round N]   -> recreate/part1/job.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REC = path.resolve(HERE, "..", "..", "..", "reference", "blocky-worlds", "threejs", "recreate");
const REF = JSON.parse(fs.readFileSync(path.join(REC, "shotlist_ref.json"), "utf8"));
const OUT = path.join(REC, process.argv.includes("--round4") ? "part1_r4" : "part1");
fs.mkdirSync(OUT, { recursive: true });
const FPS = 30, LAST = 902;   // part 1 = shots 1-15 (frames 0-901)
const S = (n) => REF.scenes[n - 1];
const G = (o = {}) => ({ pose: "stand", smile: 0.35, ...o });
// per shot: tod, cam, giant, extras (army, actors)
const PLAN = {   // round 3: lower cameras tilted steeply up, the giant bigger in frame, haze light on 7-8 (the judge, round 2)
  1: { tod: "day", cam: { keys: [[0, [0.5, -3, 190], [0, 0, 0], 12, 0], [0.22, [0, -30, 46], [0, 0, 38], 14, -10], [0.3, [0, -18, 39], [0, 0, 38], 16, -14], [0.45, [0, -14.5, 38.5], [0, 0, 38], 16, -18], [0.62, [10, -26, 26], [12, -36, 0], 15, -26], [1, [14, -40, 18], [14, -22, 0], 16, -35]] }, giant: G() },
  2: { tod: "day", cam: { loc: [5, -22, 0.8], tgt: [0, 0, 40], lens: 11, move: "tilt_down", rate: 5 }, giant: G() },
  3: { tod: "day", cam: { loc: [8, -44, 0.8], tgt: [0, 0, 24], lens: 12, move: "push_in", rate: 18 }, giant: G() },
  4: { tod: "day", cam: { loc: [6, -24, 1.4], tgt: [-2, 0, 22], lens: 12, move: "tilt_up", rate: 6, roll: 4 }, giant: G({ smile: 0.45 }) },
  5: { tod: "day", cam: { loc: [-8, -44, 3.2], tgt: [-1, 0, 14], lens: 14, move: "track", rate: 3, roll: -4, rollRate: -4 }, giant: G(), dad: { at: [-6.2, -37.6, 0.3], look: [0, 0, 30] } },
  6: { tod: "sunset", cam: { keys: [[0, [6, -34, 2], [0, 0, 24], 13, 0], [0.4, [3, -30, 2.2], [-24, 64, 60], 15, 0], [1, [1, -26, 2.6], [-30, 73.7, 66], 22, 0]] }, giant: G() },
  7: { tod: "haze", cam: { loc: [30, -62, 20], tgt: [0, 0, 24], lens: 13, move: "track", rate: 6, roll: -8, rollRate: -4 }, giant: G({ pose: "cover_eyes", from: "stand", blend: 0.7 }) },
  8: { tod: "haze", cam: { loc: [5, -20, 16], tgt: [0, 0, 36], lens: 14, move: "push_in", rate: 15, roll: -18, rollRate: -4 }, giant: G({ pose: "cover_eyes", smile: 0.45, smileTo: 0.9, smileDur: 2.9 }) },
  9: { tod: "day", cam: { loc: [10, -30, 0.4], tgt: [2, 0, 6], lens: 14, move: "push_in", rate: 4 }, giant: G({ smile: 0.9 }) },
  10: { tod: "day", cam: { loc: [0, -54, 1.5], tgt: [0, 0, 24], lens: 12, move: "tilt_up", rate: 8 }, giant: G({ smile: 0.6 }), army: true },
  11: { tod: "night", cam: { keys: [[0, [12, -52, 1.5], [0, 0, 10], 14, 0], [1, [8, -34, 2.0], [0, 0, 36], 14, 0]] }, giant: G({ smile: 0.6 }) },
  12: { tod: "day", cam: { loc: [14, -82, 52], tgt: [-12, 30, 0], lens: 16, move: "tilt_up", rate: 4 }, giant: G() },
  13: { tod: "day", cam: { loc: [8.6, -124, 1.2], tgt: [8.8, -100, 1.0], lens: 16, move: "pan", rate: 10 }, giant: G() },
  14: { tod: "day", cam: { loc: [7.0, -104.6, 5.2], tgt: [10, -102, 2], lens: 18, move: "track", rate: 4 }, giant: G() },
  15: { tod: "day", cam: { loc: [8.7, -104.5, 3.5], tgt: [9.5, -104, 5.5], lens: 18, move: "track", rate: 4 }, giant: G() },
};
const faceTo = (at, p) => (Math.atan2(p[0] - at[0], -(p[1] - at[1])) * 180) / Math.PI;
// ROUND 4 (--round4): the engine upgrades. Solved cameras (tools/solveCams.mjs -> part1/solved_r4.json) replace the
// hand camera of a shot when the solver improved the edge match by more than 15% on average; a fisheye barrel on the
// very wide shots (lens <= 13); haze, selective bloom and auto motion blur come from the engine (the city per time of
// day); the measured grade per shot is added afterwards by tools/gradeFit.mjs.
const R4 = process.argv.includes("--round4");
const SOLVED = R4 && fs.existsSync(path.join(REC, "part1", "solved_r4.json")) ? JSON.parse(fs.readFileSync(path.join(REC, "part1", "solved_r4.json"), "utf8")) : null;
const accepted = [];
if (SOLVED) for (const [n, v] of Object.entries(SOLVED.shots)) {
  const rows = SOLVED.rows.filter((r) => String(r.shot) === String(n));
  const gain = rows.reduce((a, r) => a + (r.chamfer[0] - r.chamfer[1]) / Math.max(0.01, r.chamfer[0]), 0) / Math.max(1, rows.length);
  // rejected after the round-4 check: 4, 10 put the lens inside geometry; 2, 8 lost the subject (the giant a speck / the
  // covered face out of frame): a solved camera that breaks the camera check or loses the subject falls back to the hand one
  const REJECT = { 2: "lost the subject", 4: "lens inside geometry", 8: "lost the subject", 10: "lens inside geometry" };
  if (gain > 0.15 && !REJECT[n]) { PLAN[n].cam = { keys: v.keys, barrel: PLAN[n].cam.barrel }; accepted.push(`${n} (${Math.round(gain * 100)}%)`); }
}
if (R4) for (const p of Object.values(PLAN)) { const lens = p.cam.lens ?? p.cam.keys?.[0]?.[3] ?? 20; if (lens <= 13) p.cam.barrel = 0.12; }
const shots = [];
for (let n = 1; n <= 15; n++) {
  const r = S(n), p = PLAN[n];
  const actors = p.dad ? [{ id: "dad", at: p.dad.at, rot: faceTo(p.dad.at, p.dad.look), clips: [[0, "idle"]], faces: [[0, "neutral"]], gestures: [[0.2, "point", 2.4, { at: p.dad.look }]] }] : [];
  shots.push({ name: `s${n}`, ref: n, t0: r.f0 / FPS, t1: Math.min(r.f1, LAST) / FPS, size: "wide", tod: p.tod, cam: p.cam, giant: p.giant, army: !!p.army, actors, words: r.narration, visual: r.visual, light: "lit" });
}
const words = REF.words.filter((w) => w.s < LAST / FPS).map((w) => ({ word: w.w, start: w.s, end: w.e }));
const C = "/reference/blocky-worlds/threejs/cast";
const job = { width: 720, height: 1280, fps: FPS, duration: LAST / FPS, assets: { dad: { glb: `${C}/dad.glb`, meta: `${C}/dad.json` } },
  set: { kind: "city", tod: "day", giantAt: [0, 0, 0.3], giantH: 42, crowd: 480, clear: Object.values(PLAN).flatMap((p) => (p.cam.loc ? [p.cam.loc] : p.cam.keys.map((k) => k[1]))), extraSearchlights: [[-4.0, -33.0]], keepTrees: [[9.5, -104]], hatches: [[8.6, -117, 0.42, 1.3]], tanks: [[-6, -46], [6, -45], [0, -38]] }, shots, words, captions: true,
  captionStyle: { capPx: 74, outlinePx: 8, centreY: 0.693 }, look: { sat: 1.15, con: 1.05 } };
fs.writeFileSync(path.join(OUT, "job.json"), JSON.stringify(job, null, 1));
if (R4) console.log(`round 4: solved cameras used for shots ${accepted.join(", ") || "none"}`);
console.log(`part 1: ${shots.length} shots, ${(LAST / FPS).toFixed(2)} s, ${words.length} words -> ${path.join(OUT, "job.json")}`);
