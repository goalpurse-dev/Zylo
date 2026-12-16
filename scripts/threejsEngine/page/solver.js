// THE CAMERA SOLVER (in the page): find the camera whose render of OUR set lines up with a reference frame.
// Score = symmetric chamfer distance between our edges and the reference's (180x320, the caption band masked out).
// Parameters: position (x, y, z), yaw, pitch, roll, vertical FOV; Nelder-Mead from the starting camera, restarts
// with a smaller simplex. The world is posed at the frame's time first (actors, crowd, giant, light).
import * as THREE from "three";
import { b2t, lensFov } from "./coords.js";
import { grayOf, edgesOf, distanceOf, chamfer } from "./edges.js";

const D2R = Math.PI / 180;
export const SOLVE_W = 180, SOLVE_H = 320;
export function captionMask(w = SOLVE_W, h = SOLVE_H) {   // the caption band (60-78% down) never counts
  const m = new Uint8Array(w * h);
  for (let y = Math.floor(h * 0.6); y < Math.floor(h * 0.78); y++) for (let x = 0; x < w; x++) m[y * w + x] = 1;
  return m;
}
/** camera <-> parameters */
export function camToParams(c) {
  const d = [c.tgt[0] - c.loc[0], c.tgt[1] - c.loc[1], c.tgt[2] - c.loc[2]], n = Math.hypot(...d);
  return [c.loc[0], c.loc[1], c.loc[2], Math.atan2(d[0], d[1]) / D2R, Math.asin(d[2] / n) / D2R, c.roll ?? 0, lensFov(c.lens ?? 35)];
}
export function paramsToCam(p, dist = 30) {
  const [x, y, z, yaw, pitch, roll, fov] = p, cp = Math.cos(pitch * D2R);
  const dir = [Math.sin(yaw * D2R) * cp, Math.cos(yaw * D2R) * cp, Math.sin(pitch * D2R)];
  return { loc: [x, y, z], tgt: [x + dir[0] * dist, y + dir[1] * dist, z + dir[2] * dist], lens: 12 / Math.tan((Math.max(8, Math.min(140, fov)) * D2R) / 2), roll };
}
function nelderMead(f, x0, steps, iters) {
  const n = x0.length;
  let S = [x0.slice()];
  for (let i = 0; i < n; i++) { const v = x0.slice(); v[i] += steps[i]; S.push(v); }
  let F = S.map(f), evals = n + 1;
  for (let it = 0; it < iters; it++) {
    const ord = F.map((v, i) => i).sort((a, b) => F[a] - F[b]); S = ord.map((i) => S[i]); F = ord.map((i) => F[i]);
    const c = Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += S[i][j] / n;
    const pt = (k) => c.map((v, j) => v + k * (S[n][j] - v));
    const xr = pt(-1), fr = f(xr); evals++;
    if (fr < F[0]) { const xe = pt(-2), fe = f(xe); evals++; if (fe < fr) { S[n] = xe; F[n] = fe; } else { S[n] = xr; F[n] = fr; } }
    else if (fr < F[n - 1]) { S[n] = xr; F[n] = fr; }
    else { const xc = pt(0.5), fc = f(xc); evals++; if (fc < F[n]) { S[n] = xc; F[n] = fc; } else { for (let i = 1; i <= n; i++) { S[i] = S[i].map((v, j) => S[0][j] + 0.5 * (v - S[0][j])); F[i] = f(S[i]); evals++; } } }
  }
  const b = F.indexOf(Math.min(...F));
  return { x: S[b], f: F[b], evals };
}
export class Solver {
  constructor(engine) {
    this.E = engine;
    this.rt = new THREE.WebGLRenderTarget(SOLVE_W, SOLVE_H, { type: THREE.UnsignedByteType });
    this.cam = new THREE.PerspectiveCamera(40, SOLVE_W / SOLVE_H, 0.05, 2500);
    this.buf = new Uint8Array(SOLVE_W * SOLVE_H * 4);
    this.mask = captionMask();
  }
  /** our edges for a camera (the world already posed) */
  edgesFor(c) {
    const cam = this.cam, r = this.E.renderer;
    cam.position.copy(b2t(c.loc)); cam.up.set(0, 1, 0); cam.lookAt(b2t(c.tgt)); if (c.roll) cam.rotateZ(c.roll * D2R);
    cam.fov = lensFov(c.lens); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.E.setInfo?.update?.(this.t, cam, this.E.moodAt(this.t), this.E.job.shots[this.E.shotAt(this.t)]);   // the sky follows this lens
    r.setRenderTarget(this.rt); r.render(this.E.scene, cam); r.readRenderTargetPixels(this.rt, 0, 0, SOLVE_W, SOLVE_H, this.buf); r.setRenderTarget(null);
    // (WebGL rows are bottom-up: flip to top-down like the reference)
    const flip = new Uint8Array(this.buf.length), row = SOLVE_W * 4;
    for (let y = 0; y < SOLVE_H; y++) flip.set(this.buf.subarray((SOLVE_H - 1 - y) * row, (SOLVE_H - y) * row), y * row);
    return edgesOf(grayOf(flip, SOLVE_W, SOLVE_H), SOLVE_W, SOLVE_H, 0.12, this.mask);
  }
  score(c, ref) { const e = this.edgesFor(c); return chamfer(e, ref.dt, ref.e, distanceOf(e, SOLVE_W, SOLVE_H)); }
  /** solve one frame: t (the world's time), ref {e, dt} (the reference's edges), init camera; bounds on how far it may
   * move (units, deg) keep it in a sane region */
  solve(t, ref, init, { iters = 120, restarts = 2, move = 8, turn = 15, fovStep = 8, starts = 1, seed = 3 } = {}) {
    if (starts > 1) {   // multi-start: the hand camera + seeded nearby cameras; the best match wins (local minima)
      let best = null, ev = 0;
      const R = ((a) => () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; })(seed);
      for (let k = 0; k < starts; k++) {
        const c = k === 0 ? init : { ...init, loc: init.loc.map((v, i) => v + (R() - 0.5) * move * (i === 2 ? 0.4 : 0.8)), tgt: init.tgt.map((v, i) => v + (R() - 0.5) * move * 1.5), lens: init.lens * (0.85 + 0.3 * R()) };
        const r = this.solve(t, ref, c, { iters, restarts, move, turn, fovStep, starts: 1 });
        ev += r.evals;
        if (!best || r.after < best.after) best = { ...r, before: best?.before ?? r.before };
      }
      return { ...best, evals: ev, starts };
    }
    this.t = t;
    this.E.pose(t);
    const p0 = camToParams(init), dist = Math.hypot(...init.tgt.map((v, i) => v - init.loc[i]));
    const pen = (p) => { let k = 0; for (let i = 0; i < 3; i++) k += Math.max(0, Math.abs(p[i] - p0[i]) - move * 2) * 0.5; k += Math.max(0, Math.abs(p[5]) - 60) * 0.2; return k; };
    const f = (p) => this.score(paramsToCam(p, dist), ref) + pen(p);
    const before = f(p0);
    let best = { x: p0, f: before }, evals = 1, step = [move, move, move * 0.6, turn, turn * 0.7, turn * 0.6, fovStep];
    for (let k = 0; k <= restarts; k++) {
      const r = nelderMead(f, best.x, step, iters);
      evals += r.evals;
      if (r.f < best.f) best = { x: r.x, f: r.f };
      step = step.map((s) => s * 0.4);
    }
    return { before: +before.toFixed(3), after: +best.f.toFixed(3), evals, cam: paramsToCam(best.x, dist), params: best.x.map((v) => +v.toFixed(3)) };
  }
}
