// CAMERAS FOR BIG THINGS (owner 2026-11-27, live run 31772b4e: "the camera too close to or inside the bus: brown, yellow and
// black frames"). The camera distance comes from the subject's REAL size so the whole thing fits the 9:16 frame, and the
// camera never sits inside any object's bounds (the place's own boxes, the town's buildings, the shot's own props) at the
// start or the end of its move. Same for buildings and giant creatures. Pure functions: no engine, no files but the index.
import fs from "node:fs";
import path from "node:path";

export const ASPECT = 9 / 16;
/** the vertical / horizontal half-angle tangents of a lens (the engine: vfov = 2 atan(12 / lens)) */
export const tans = (lens) => { const v = 12 / (lens || 35); return { v, h: v * ASPECT }; };

let PIDX = null;
export function partsIndex(root) {
  if (PIDX) return PIDX;
  try { PIDX = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, "reference/blocky-worlds/threejs/parts/index.json"), "utf8")).items.map((x) => [x.id, x])); } catch { PIDX = {}; }
  return PIDX;
}
/** a recipe's size [w, d, h] (world units) and its height base, from its prims (boxes, cylinders, spheres, parts models) */
export function sizeOf(recipe, idx = {}) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const q of recipe?.prims ?? []) {
    const at = q.at ?? [0, 0, 0]; let hx, hy, lo, hi;
    if (q.t === "box" && q.s) { const sw = Math.abs(((q.rz ?? 0) % 180)) === 90; hx = (sw ? q.s[1] : q.s[0]) / 2; hy = (sw ? q.s[0] : q.s[1]) / 2; lo = at[2] - q.s[2] / 2; hi = at[2] + q.s[2] / 2; }
    else if (q.t === "cyl") { hx = hy = q.r ?? 0.5; lo = at[2] - (q.h ?? 1) / 2; hi = at[2] + (q.h ?? 1) / 2; }
    else if (q.t === "sph") { hx = hy = q.r ?? 0.5; lo = at[2] - hx; hi = at[2] + hx; }
    else if (q.t === "part") { const s = idx[q.id]?.size ?? [1, 1, 1], k = (q.h ?? s[2]) / Math.max(0.01, s[2]); hx = (s[0] * k) / 2; hy = (s[1] * k) / 2; lo = at[2]; hi = at[2] + s[2] * k; }
    else continue;
    x0 = Math.min(x0, at[0] - hx); x1 = Math.max(x1, at[0] + hx); y0 = Math.min(y0, at[1] - hy); y1 = Math.max(y1, at[1] + hy); z0 = Math.min(z0, lo); z1 = Math.max(z1, hi);
  }
  if (!Number.isFinite(x0)) return [1, 1, 1];
  return [x1 - x0, y1 - y0, Math.max(0.1, z1 - Math.min(0, z0))];
}
/** BIG = taller or longer than a grown-up (the kid is 3.04 tall): it needs its own distance */
export const isBig = (sz) => Math.max(...sz) > 4.2;
/** the distance from the camera to the thing's middle at which the whole thing fits (a 15% margin), seen three-quarter */
export function fitDist(sz, lens) {
  const t = tans(lens), long = Math.max(sz[0], sz[1]), short = Math.min(sz[0], sz[1]);
  const seenW = long * 0.8 + short * 0.6;   // three-quarter view
  return Math.max((sz[2] * 1.15) / (2 * t.v), (seenW * 1.15) / (2 * t.h)) + short / 2;
}

/** the solid boxes of a place: its own box prims (big enough to stand in), its town's measured obstacles */
export function placeBoxes(P, extra = [], idx = {}) {
  const out = [];
  for (const q of P?.prims ?? []) {
    // a parts-library model (a dressed wall, a shelf): its measured size, scaled to its height (proof run: a dressed wall
    // stood in front of the bedroom's camera)
    if (q.t === "part" && q.at) { const s = idx[q.id]?.size; if (!s) continue; const k = (q.h ?? s[2]) / Math.max(0.01, s[2]), sw = Math.abs(((q.rz ?? 0) % 180)) === 90, w = (sw ? s[1] : s[0]) * k, d = (sw ? s[0] : s[1]) * k, h = s[2] * k; if (Math.max(w, d, h) >= 0.8) out.push({ n: q.id, box: [q.at[0] - w / 2, q.at[0] + w / 2, q.at[1] - d / 2, q.at[1] + d / 2, q.at[2], q.at[2] + h] }); continue; }
    if (q.t !== "box" || !q.s || q.solid === false) continue;
    const sw = Math.abs(((q.rz ?? 0) % 180)) === 90, w = sw ? q.s[1] : q.s[0], d = sw ? q.s[0] : q.s[1];
    if (Math.max(w, d, q.s[2]) < 0.8) continue;   // trim, signs, lamps' heads
    out.push({ n: q.n ?? "prim", box: [q.at[0] - w / 2, q.at[0] + w / 2, q.at[1] - d / 2, q.at[1] + d / 2, q.at[2] - q.s[2] / 2, q.at[2] + q.s[2] / 2] });
  }
  for (const o of extra) if (o.box && !o.floor) out.push(o); else if (o.cyl) { const [x, y, r, h] = o.cyl; out.push({ n: o.n, box: [x - r, x + r, y - r, y + r, 0, h] }); }
  // the lens is never closer than 0.6 to a solid (its near plane and the gate's own test)
  return out.map((b) => ({ ...b, box: [b.box[0] - 0.6, b.box[1] + 0.6, b.box[2] - 0.6, b.box[3] + 0.6, b.box[4] - 0.3, b.box[5] + 0.6] }));
}
/** a prop at pos with size sz -> its box (a little bigger: the lens never grazes it) */
export const propBox = (pos, sz, n = "prop", pad = 0.4) => ({ n, box: [pos[0] - sz[0] / 2 - pad, pos[0] + sz[0] / 2 + pad, pos[1] - sz[1] / 2 - pad, pos[1] + sz[1] / 2 + pad, (pos[2] ?? 0) - 0.1, (pos[2] ?? 0) + sz[2] + pad] });
/** a prop seen at angle rot (degrees): its footprint as an axis box covering the turned one */
export function turnedSize(sz, rot) { const a = ((rot ?? 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return [sz[0] * c + sz[1] * s, sz[0] * s + sz[1] * c, sz[2]]; }
export const inside = (p, b) => p[0] > b.box[0] && p[0] < b.box[1] && p[1] > b.box[2] && p[1] < b.box[3] && p[2] > b.box[4] && p[2] < b.box[5];
export const insideAny = (p, boxes) => boxes.find((b) => inside(p, b)) ?? null;

/** where a push-in / pull-out ends (camera.js: the distance to the aim shrinks d0 / (1 + g u)) */
export function moveEnd(loc, tgt, move, dur, rate = null) {
  if (move !== "push_in" && move !== "pull_out") return loc;
  const g = (rate ?? (move === "push_in" ? 10.7 : 17.2)) / 100, k = move === "push_in" ? 1 / (1 + g * dur) : 1 + g * dur;
  return [tgt[0] + (loc[0] - tgt[0]) * k, tgt[1] + (loc[1] - tgt[1]) * k, tgt[2] + (loc[2] - tgt[2]) * k];
}
/** the camera moved out of every box (back along its own line, then up), checked at the start and the end of its move;
 *  -> { loc, move, moved: "why" | null } */
export function clearCamera({ loc, tgt, move, dur, rate, boxes }) {
  const hit = (L, mv) => insideAny(L, boxes) ?? insideAny(moveEnd(L, tgt, mv, dur, rate), boxes);
  let first = hit(loc, move);
  if (!first) return { loc, move, moved: null };
  // a push-in that ends inside: no push (the start is clear)
  if (!insideAny(loc, boxes) && move === "push_in") return { loc, move: "locked", moved: `the push-in ended inside ${first.n}: held still` };
  const d = [loc[0] - tgt[0], loc[1] - tgt[1], loc[2] - tgt[2]], L0 = Math.hypot(...d) || 1;
  for (let k = 1; k <= 30; k++) {
    const L = [tgt[0] + (d[0] / L0) * (L0 + k), tgt[1] + (d[1] / L0) * (L0 + k), tgt[2] + (d[2] / L0) * (L0 + k)];
    if (!hit(L, move)) return { loc: L, move, moved: `inside ${first.n}: moved back ${k} m` };
  }
  for (let z = 2; z <= 30; z += 2) { const L = [loc[0], loc[1], loc[2] + z]; if (!hit(L, "locked")) return { loc: L, move: "locked", moved: `inside ${first.n}: raised ${z} m` }; }
  return { loc, move, moved: null, stuck: `the camera is inside ${first.n}` };
}
