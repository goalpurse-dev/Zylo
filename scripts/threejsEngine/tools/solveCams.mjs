// THE CAMERA SOLVER TOOL. Two modes:
//   --synthetic N : accuracy test with a KNOWN answer: N frames of the job; the "reference" is our own render from the
//                   shot's camera; the solver starts from that camera knocked off (±move units, ±10 deg, ±8 deg FOV)
//                   and must find it again. Reports position / angle / FOV / roll errors.
//   --ref <video> : solve keyframes per shot (first / middle / last frame) against a reference video, starting from
//                   the job's hand cameras; writes the solved keys (+ chamfer before / after) to --out.
//   node scripts/threejsEngine/tools/solveCams.mjs --job <job.json> (--synthetic 8 | --ref <mp4> --out <solved.json>)
//     [--shots 2,3,4] [--iters 120] [--move 8]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { openEngine } from "../render/run.mjs";
import { grayOf, edgesOf } from "../page/edges.js";
import { rng } from "../page/coords.js";

const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const job = JSON.parse(fs.readFileSync(arg("job"), "utf8"));
const W = 180, H = 320, iters = Number(arg("iters", 120)), move = Number(arg("move", 8)), starts = Number(arg("starts", 1));
const shotsSel = arg("shots") ? arg("shots").split(",").map(Number) : null;
const mask = new Uint8Array(W * H); for (let y = Math.floor(H * 0.6); y < Math.floor(H * 0.78); y++) for (let x = 0; x < W; x++) mask[y * W + x] = 1;
const E = await openEngine({ ...job, width: 180, height: 320, captions: false }, { log: () => {} });
const D2R = Math.PI / 180;
const ang = (a, b) => { const da = a.tgt.map((v, i) => v - a.loc[i]), db = b.tgt.map((v, i) => v - b.loc[i]); return Math.acos(Math.min(1, da.reduce((s, v, i) => s + v * db[i], 0) / (Math.hypot(...da) * Math.hypot(...db)))) / D2R; };
const fov = (lens) => 2 * Math.atan(12 / lens) / D2R;
const t0 = Date.now();
if (has("synthetic")) {
  const n = Number(arg("synthetic")), R = rng(17), rows = [];
  const shots = job.shots.filter((s) => (!shotsSel || shotsSel.includes(s.ref ?? 0)) && !s.cam.face);
  for (let k = 0; k < n; k++) {
    const s = shots[k % shots.length], t = s.t0 + (s.t1 - s.t0) * (0.2 + 0.6 * R());
    const truth = await E.page.evaluate((t) => window.ENGINE.camAtT(t), t);
    const ref = await E.page.evaluate(([t, c]) => window.ENGINE.selfRef(t, c), [t, truth]);
    // knock the start off: position ±move/2, aim ±10 deg (a target shift), FOV ±8 deg, roll ±5 deg
    const d = Math.hypot(...truth.tgt.map((v, i) => v - truth.loc[i]));
    const off = [(R() - 0.5) * move, (R() - 0.5) * move, (R() - 0.5) * move * 0.5];
    const init = { loc: truth.loc.map((v, i) => v + off[i]), tgt: truth.tgt.map((v, i) => v + (R() - 0.5) * 2 * Math.tan(10 * D2R) * d * (i === 2 ? 0.6 : 1)), lens: 12 / Math.tan(((fov(truth.lens) + (R() - 0.5) * 16) * D2R) / 2), roll: (truth.roll ?? 0) + (R() - 0.5) * 10 };
    const t1 = Date.now();
    const r = await E.page.evaluate(([t, e, c, o]) => window.ENGINE.solveFrame(t, e, c, o), [t, ref, init, { iters, move, starts }]);
    const err = (c) => ({ pos: +Math.hypot(...c.loc.map((v, i) => v - truth.loc[i])).toFixed(2), aim: +ang(c, truth).toFixed(2), fov: +Math.abs(fov(c.lens) - fov(truth.lens)).toFixed(2), roll: +Math.abs((c.roll ?? 0) - (truth.roll ?? 0)).toFixed(2) });
    rows.push({ shot: s.ref ?? s.name, t: +t.toFixed(2), start: err(init), solved: err(r.cam), chamfer: [r.before, r.after], evals: r.evals, s: (Date.now() - t1) / 1000 });
    console.log(JSON.stringify(rows.at(-1)));
  }
  const med = (k, f) => { const v = rows.map((x) => x[k][f]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const sum = { frames: rows.length, medianStart: { pos: med("start", "pos"), aim: med("start", "aim"), fov: med("start", "fov"), roll: med("start", "roll") }, medianSolved: { pos: med("solved", "pos"), aim: med("solved", "aim"), fov: med("solved", "fov"), roll: med("solved", "roll") },
    solvedWithin: { "aim<2deg": rows.filter((x) => x.solved.aim < 2).length, "pos<1.5": rows.filter((x) => x.solved.pos < 1.5).length }, secondsPerFrame: +((Date.now() - t0) / 1000 / rows.length).toFixed(1) };
  console.log(JSON.stringify(sum, null, 1));
  if (arg("out")) fs.writeFileSync(arg("out"), JSON.stringify({ summary: sum, rows }, null, 1));
} else {
  const REF = path.resolve(arg("ref")), out = {}, rows = [];
  for (const s of job.shots) {
    if (shotsSel && !shotsSel.includes(s.ref)) continue;
    const f0 = Math.round(s.t0 * 30), f1 = Math.round(s.t1 * 30) - 1, keys = [];
    for (const [frac, f] of [[0, f0], [0.5, Math.round((f0 + f1) / 2)], [1, f1]]) {
      const g = execFileSync("ffmpeg", ["-v", "error", "-ss", Math.max(0, f / 30 - 0.001).toFixed(4), "-i", REF, "-frames:v", "1", "-vf", `scale=${W}:${H}`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
      const e = edgesOf(grayOf(g, W, H), W, H, 0.12, mask);
      const t = (f + 0.5) / 30, init = await E.page.evaluate((t) => window.ENGINE.camAtT(t), t);
      const r = await E.page.evaluate(([t, e, c, o]) => window.ENGINE.solveFrame(t, e, c, o), [t, Array.from(e), init, { iters, move, starts }]);
      keys.push([frac, r.cam.loc.map((v) => +v.toFixed(3)), r.cam.tgt.map((v) => +v.toFixed(3)), +r.cam.lens.toFixed(3), +(r.cam.roll ?? 0).toFixed(2)]);
      rows.push({ shot: s.ref, f, chamfer: [r.before, r.after], moved: +Math.hypot(...r.cam.loc.map((v, i) => v - init.loc[i])).toFixed(2), turned: +ang(r.cam, init).toFixed(1) });
      console.log(JSON.stringify(rows.at(-1)));
    }
    out[s.ref] = { keys };
    fs.writeFileSync(arg("out"), JSON.stringify({ solvedAt: new Date().toISOString(), rows, shots: out }, null, 1));   // after every shot: a stall never loses solved shots
  }
}
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await E.close();
