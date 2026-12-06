// NIGHTMARE WHEEL: the cut-out rig runtime (browser canvas; the maths also runs in Node for checks).
// A rig (assets/nightmare-wheel/characters/<id>/rig.json) has views (front / side / back / q3), each a tree of parts:
//   { parent, pivot:[x,y] in the parent's space, z, shapes:[{ d: SVG path, fill: palette key | #hex }] }
// Character space: feet centre at 0,0, up is -y, the protagonist is 300 units tall.
// The procedural layer (breathing, blinks, look-at, IK, tremble, squash, springs) is applied here on every draw.
import { stroke, ellipse, blob } from './shapes.js';
import { HELD } from './held.js';

// ---------------------------------------------------------------- colour
const hexToRgb = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const rgbToHex = (r, g, b) => `#${[r, g, b].map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, k) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(...A.map((v, i) => v + (B[i] - v) * k)); };
/** one shadow tone (darker, a little cooler) and one highlight per base colour: the whole flat look */
export function tone(hex, kind) {
  if (kind === 's') { const [r, g, b] = hexToRgb(hex); return rgbToHex(r * 0.62, g * 0.62, b * 0.7 + 8); }
  if (kind === 'h') return mix(hex, '#ffffff', 0.28);
  return hex;
}
export function fillOf(palette, key) {
  if (!key || key[0] === '#' || key.startsWith('rgb')) return key;
  const [name, kind] = key.split('.');
  const base = palette[name] ?? '#ff00ff';
  return tone(base, kind);
}
/** stone: everything goes to a cool grey with its own light and shade kept */
export function stoneOf(hex, k) {
  const [r, g, b] = hexToRgb(hex);
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  const grey = rgbToHex(l * 0.85 + 30, l * 0.85 + 32, l * 0.85 + 36);
  return mix(hex, grey, k);
}

// ---------------------------------------------------------------- 2D affine [a b c d e f] like canvas
export const I = [1, 0, 0, 1, 0, 0];
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const tr = (x, y) => [1, 0, 0, 1, x, y];
export const rot = (deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; };
export const sc = (x, y = x) => [x, 0, 0, y, 0, 0];
export const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const angleOf = (m) => (Math.atan2(m[1], m[0]) * 180) / Math.PI;
export const inv = (m) => { const det = m[0] * m[3] - m[1] * m[2]; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; };

// ---------------------------------------------------------------- helpers
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** seeded hash noise 0..1 */
export const hash = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
export const smooth = (u) => u * u * (3 - 2 * u);

/** the view to use for a facing; a rig without that view falls back to front */
export const viewOf = (rig, view) => rig.views[view] ?? rig.views[view === 'q3' ? 'front' : 'front'];

/** order the parts so a parent is always before its children */
function order(view) {
  if (view._order) return view._order;
  const out = [], seen = new Set();
  const visit = (id) => { if (seen.has(id)) return; const p = view.parts[id]; if (p.parent) visit(p.parent); seen.add(id); out.push(id); };
  Object.keys(view.parts).forEach(visit);
  view._order = out;
  return out;
}

/** blink times for a character: seeded, every 2.2-5 s, 0.13 s long */
export function blinking(seed, t) {
  let at = 0.8 + hash(seed) * 2;
  for (let i = 1; at < t + 1; i++) { if (t >= at && t < at + 0.13) return true; at += 2.2 + hash(seed, i) * 2.8; }
  return false;
}

/**
 * 2-bone IK: from joint A (world), lengths l1 l2, to target T. Returns world angles (deg) of bone 1 and bone 2.
 * bend = +1 / -1 picks the elbow / knee side.
 */
export function ik2(A, l1, l2, T, bend = 1) {
  const dx = T[0] - A[0], dy = T[1] - A[1];
  const d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const base = Math.atan2(dy, dx);
  const a1 = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const w1 = base - bend * a1;
  const E = [A[0] + Math.cos(w1) * l1, A[1] + Math.sin(w1) * l1];
  const w2 = Math.atan2(T[1] - E[1], T[0] - E[0]);
  return [(w1 * 180) / Math.PI, (w2 * 180) / Math.PI];
}

/**
 * world (character-space) matrices of every part for one frame.
 * st: { view, pose:{part: deg, 'part.sx', 'part.sy'}, ik:{ <upperPart>: [x,y] }, breathe, t }
 * The pose is clamped to each part's limits here, so nothing can bend past a joint.
 */
export function solve(rig, st) {
  const view = viewOf(rig, st.view);
  const mats = {};
  const pose = { ...(st.pose ?? {}) };
  const t = st.t ?? 0;
  const raw = {};
  const bones = {}, scl = {};
  for (const id of order(view)) {
    const p = view.parts[id];
    const lim = rig.limits?.[id];
    let a = pose[id] ?? 0;
    if (id === rig.breathPart && st.breathe !== 0) a += Math.sin(t * 1.8 + (rig.seed ?? 0)) * 1.2 * (st.breathe ?? 1);
    if (lim) a = clamp(a, lim[0], lim[1]);
    a *= view.sign?.[id] ?? 1;
    if (raw[id] != null) a = raw[id];
    // children follow the parent bone, not its stretch: only the pivot moves with the parent scale
    const parent = p.parent ? bones[p.parent] : I;
    const ps = p.parent ? scl[p.parent] : [1, 1];
    let m = mul(parent, tr(p.pivot[0] * ps[0], p.pivot[1] * ps[1]));
    // IK: this part is the upper bone of a chain with a target
    const chain = rig.ik?.[id];
    const target = st.ik?.[id];
    if (chain && target) {
      const A = apply(m, [0, 0]);
      const child = view.parts[chain.lower];
      const end = view.parts[chain.end];
      const l1 = Math.hypot(...child.pivot), l2 = Math.hypot(...end.pivot);
      const [w1, w2] = ik2(A, l1, l2, target, chain.bend ?? 1);
      const rest1 = (Math.atan2(child.pivot[1], child.pivot[0]) * 180) / Math.PI;
      const rest2 = (Math.atan2(end.pivot[1], end.pivot[0]) * 180) / Math.PI;
      const pa = angleOf(parent);
      a = w1 - rest1 - pa;
      raw[chain.lower] = (w2 - rest2) - (w1 - rest1);
      if (chain.flat) raw[chain.end] = -(w2 - rest2);
    }
    m = mul(m, rot(a));
    const sx = pose[`${id}.sx`] ?? 1, sy = pose[`${id}.sy`] ?? (id === rig.breathPart ? 1 + Math.sin(t * 1.8 + (rig.seed ?? 0)) * 0.008 * (st.breathe ?? 1) : 1);
    bones[id] = m;
    scl[id] = [sx, sy];
    mats[id] = sx !== 1 || sy !== 1 ? mul(m, sc(sx, sy)) : m;
  }
  return mats;
}

const pathCache = new Map();
const P2D = (d) => { let p = pathCache.get(d); if (!p) { p = new Path2D(d); pathCache.set(d, p); } return p; };

/**
 * draw a rig. st: { x, y, scale, flip, rot, view, pose, swaps:{mouth, eyes, brows, handL, handR}, look:[-1..1,-1..1],
 *   t, seed, vel:[vx,vy] (for springs), ik, alpha, stone 0..1, tint:{color,k}, squash 0..1, tremble 0..1, only:[part ids] }
 */
export function drawRig(ctx, rig, st) {
  const view = viewOf(rig, st.view);
  const t = st.t ?? 0;
  const tremble = st.tremble ? [Math.sin(t * 61) * 1.6 * st.tremble, Math.cos(t * 53) * 1.2 * st.tremble] : [0, 0];
  const sq = st.squash ?? 0;
  const mats = solve(rig, st);
  const colour = (key) => {
    let c = fillOf(rig.palette, key);
    if (st.tint) c = mix(c, st.tint.color, st.tint.k);
    if (st.stone) c = stoneOf(c, st.stone);
    return c;
  };
  ctx.save();
  ctx.translate(st.x + tremble[0], st.y + tremble[1]);
  if (st.rot) ctx.rotate((st.rot * Math.PI) / 180);
  const ds = (rig.scale?.draw ?? 1) * (1 + (st.fx?.grow ?? 0) * 0.6);
  ctx.scale(ds * (st.scale ?? 1) * (st.flip ? -1 : 1) * (1 + sq * 0.12), ds * (st.scale ?? 1) * (1 - sq * 0.12));
  if (st.alpha != null) ctx.globalAlpha *= st.alpha;

  // swaps: blink overrides open eyes for a moment
  const swaps = { mouth: 'closed', eyes: 'open', brows: 'calm', handL: 'open', handR: 'open', ...rig.defaultSwaps, ...st.swaps };
  if (['open', 'narrow', 'wide'].includes(swaps.eyes) && st.blink !== false && blinking(st.seed ?? rig.seed ?? 1, t)) swaps.eyes = 'closed';
  const look = st.look ?? [0, 0];

  const items = [];
  for (const id of order(view)) {
    const p = view.parts[id];
    if (st.only && !st.only.includes(id)) continue;
    if (st.hide?.includes(id)) continue;
    const zz = (p.z ?? 0) + (swaps.zUp?.includes(id) ? 3 : 0);
    items.push({ z: zz, m: mats[id], shapes: p.shapes ?? [] });
    for (const [slot, def] of Object.entries(view.slots ?? {})) {
      if (def.part !== id) continue;
      const kind = slot.startsWith('hand') ? 'hand' : slot;
      const set = rig.swaps?.[kind]?.[swaps[slot]] ?? rig.swaps?.[kind]?.[Object.keys(rig.swaps?.[kind] ?? {})[0]];
      const shapes = set?.[st.view] ?? set?.front;
      if (!shapes) continue;
      const m = def.mirror ? mul(mats[id], sc(-1, 1)) : mats[id];
      items.push({ z: zz + (def.dz ?? 0.01), m, shapes, slot });
    }
  }
  for (const [slot, part] of [['holdR', 'handR'], ['holdL', 'handL']]) {
    const what = swaps[slot];
    if (!what || !HELD[what] || !mats[part] || st.only) continue;
    items.push({ z: (view.parts[part].z ?? 5) + (swaps.zUp?.includes(part) ? 3 : 0) + 0.04, m: mats[part], shapes: HELD[what] });
  }
  // spring chains (hair, snakes, tails, cloth, chains): angles follow the body with a lag + a wave
  for (const ch of view.chains ?? []) {
    if (st.only && !st.only.includes(ch.part)) continue;
    const m = mats[ch.part];
    if (!m) continue;
    const base = apply(m, ch.at);
    let ang = angleOf(m) + ch.dir;
    const pts = [base];
    const vel = st.vel ?? [0, 0];
    for (let i = 0; i < ch.n; i++) {
      const w = ch.wave ?? {};
      ang += (w.amp ?? 0) * (1 + (st.fx?.writhe ?? 0) * 2.5) * Math.sin(t * (w.freq ?? 2) * 2 * Math.PI - i * (w.k ?? 0.7) + (w.phase ?? 0)) / ch.n * 2;
      ang += clamp(-vel[0] * (ch.drag ?? 0.04), -25, 25) / ch.n * (st.flip ? -1 : 1);
      if (ch.gravity) { const a0 = ((ang % 360) + 540) % 360 - 180; ang = a0 + ((((90 - a0) % 360) + 540) % 360 - 180) * ch.gravity; }
      const last = pts[pts.length - 1];
      pts.push([last[0] + Math.cos((ang * Math.PI) / 180) * ch.seg, last[1] + Math.sin((ang * Math.PI) / 180) * ch.seg]);
    }
    const shapes = [{ d: stroke(pts, ch.w1, ch.w2), fill: ch.fill }];
    if (ch.shade) shapes.push({ d: stroke(pts.map(([x, y]) => [x + 1.2, y + 1.6]), ch.w1 * 0.45, ch.w2 * 0.4), fill: ch.shade });
    // a rounded tip in its own colour (fox tails, brush ends)
    if (ch.tip) { const n = pts.length; shapes.push({ d: stroke(pts.slice(Math.max(0, n - 3)), ch.w2 * 0.9, ch.w2 * 0.5), fill: ch.tip }); const [ex, ey] = pts[n - 1]; shapes.push({ d: ellipse(ex, ey, ch.w2 * 0.5, ch.w2 * 0.5), fill: ch.tip }); }
    if (ch.head === 'snake') {
      // a real snake: tapered body with a pattern, a wedge head wider than the neck, two eyes, some with open jaws + a
      // flicking forked tongue (all in the head's own frame: +x = where the snake points)
      const n = pts.length;
      for (let i = 1; i < n - 1; i += 1) {
        const k = 1 - i / n;
        const [x, y] = pts[i];
        shapes.push({ d: ellipse(x, y, (ch.w1 * 0.22 + 0.6) * (0.6 + k * 0.5), (ch.w1 * 0.16 + 0.5) * (0.6 + k * 0.5)), fill: `${ch.fill}.s` });
      }
      const [hx, hy] = pts[n - 1];
      const [px, py] = pts[n - 2];
      const a = Math.atan2(hy - py, hx - px);
      const hs = ch.hs ?? 1;
      const hd = (dx, dy) => [hx + (Math.cos(a) * dx - Math.sin(a) * dy) * hs, hy + (Math.sin(a) * dx + Math.cos(a) * dy) * hs];
      const open = ch.mouth ? 0.5 + 0.5 * Math.sin(t * 2.2 + (ch.wave?.phase ?? 0)) : 0;
      const jaw = open * 0.42; // radians each way
      const wedge = (s) => [[-3, 3.4 * s], [2, 4.6 * s], [8, 3.8 * s], [12, 1.2 * s], [12.5, 0], [-3, 0]];
      const rotP = (list, r) => list.map(([x, y]) => hd(x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)));
      if (open > 0.15) shapes.push({ d: blob(rotP([[0, 0], [11, -3.2], [11, 3.2]], 0)), fill: '#5a1a24' });
      // forked tongue flicks out now and then
      const flick = (ch.tongue || ch.mouth) && Math.sin(t * 5.3 + (ch.wave?.phase ?? 0) * 2) > 0.45;
      if (flick) {
        const tip = hd(19, 0);
        shapes.push({ d: stroke([hd(9, 0), tip], 1.1, 0.9), fill: '#d8344a' });
        shapes.push({ d: stroke([tip, hd(22.5, -2.2)], 0.9, 0.5), fill: '#d8344a' });
        shapes.push({ d: stroke([tip, hd(22.5, 2.2)], 0.9, 0.5), fill: '#d8344a' });
      }
      shapes.push({ d: blob(rotP(wedge(-1), -jaw), { tension: 0.5 }), fill: ch.fill });
      shapes.push({ d: blob(rotP(wedge(1), jaw), { tension: 0.5 }), fill: ch.fill });
      shapes.push({ d: blob(rotP([[0, -1.2], [6, -2.4], [10, -1], [5, -0.4]], -jaw), { tension: 0.5 }), fill: `${ch.fill}.s` });
      for (const s of [-1, 1]) {
        const [ex, ey] = hd(5.5, 2.9 * s);
        shapes.push({ d: ellipse(ex, ey, 1.5 * hs, 1.5 * hs), fill: ch.eye ?? '#ffe08a', glow: true });
        shapes.push({ d: ellipse(ex + Math.cos(a) * 0.2, ey + Math.sin(a) * 0.2, 0.35 * hs, 1.15 * hs), fill: '#1a1408' });
      }
    }
    items.push({ z: ch.z, m: I, shapes });
  }
  items.sort((a, b) => a.z - b.z);
  for (const it of items) {
    ctx.save();
    ctx.transform(...it.m);
    for (const s of it.shapes) {
      if (s.show && !s.show.includes(st.view)) continue;
      ctx.save();
      if (s.pupil) ctx.translate(look[0] * (rig.lookRange ?? 2.5), look[1] * (rig.lookRange ?? 2.5) * 0.6);
      if (s.keep && st.flip) { ctx.translate(s.keep[0], s.keep[1]); ctx.scale(-1, 1); ctx.translate(-s.keep[0], -s.keep[1]); }
      if (s.alpha != null) ctx.globalAlpha *= s.alpha;
      if (s.glow) { ctx.shadowColor = colour(s.fill); ctx.shadowBlur = (st.glowBlur ?? 10) * (st.scale ?? 1); }
      ctx.fillStyle = colour(s.fill);
      ctx.fill(P2D(s.d));
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
  return mats;
}

/** world point -> character space of a drawn state (for IK targets) */
export const toChar = (st, [wx, wy], rig) => { const s = (st.scale ?? 1) * (rig?.scale?.draw ?? 1); return [((wx - st.x) / s) * (st.flip ? -1 : 1), (wy - st.y) / s]; };

/** a world point on a part (e.g. the eyes, a hand) for a drawn state: for beams, grabs and props held */
export function pointOn(rig, st, part, local = [0, 0]) {
  const mats = solve(rig, { ...st, pose: { ...(st.pose ?? {}) } });
  const m = mats[part] ?? I;
  const [x, y] = apply(m, local);
  const s = (st.scale ?? 1) * (rig.scale?.draw ?? 1);
  // (round 8) the body's own rotation (lie, falls) like drawRig: translate, rotate, then scale + flip
  const X = x * s * (st.flip ? -1 : 1), Y = y * s, r = ((st.rot ?? 0) * Math.PI) / 180;
  return [st.x + X * Math.cos(r) - Y * Math.sin(r), st.y + X * Math.sin(r) + Y * Math.cos(r)];
}

// ---------------------------------------------------------------- edge light (owner 2026-12-05)
// Every character gets a thin moonlit rim on its upper-left outline, so it reads as one solid shape on a dark night.
// src = a canvas holding ONLY this character's silhouette; the rim is drawn back onto it inside the silhouette.
let rimC = null, rimX = null;
export function edgeLight(lctx, src, color = '#d6e4ff', dx = -4, dy = -5, alpha = 0.7) {
  const w = src.width, h = src.height;
  if (!rimC || rimC.width !== w || rimC.height !== h) { rimC = new OffscreenCanvas(w, h); rimX = rimC.getContext('2d'); }
  rimX.setTransform(1, 0, 0, 1, 0, 0); rimX.globalAlpha = 1; rimX.globalCompositeOperation = 'source-over'; rimX.clearRect(0, 0, w, h);
  rimX.drawImage(src, 0, 0);
  rimX.globalCompositeOperation = 'source-in'; rimX.fillStyle = color; rimX.fillRect(0, 0, w, h);
  rimX.globalCompositeOperation = 'destination-out'; rimX.drawImage(src, -dx, -dy);
  lctx.save(); lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalAlpha = alpha; lctx.globalCompositeOperation = 'source-atop'; lctx.drawImage(rimC, 0, 0); lctx.restore();
}
/** draw a rig with its edge light (for sheets / cards: anywhere without the scene's own layer) */
let litC = null, litX = null;
export function drawRigLit(ctx, rig, st) {
  const c = ctx.canvas, w = c.width, h = c.height;
  if (!litC || litC.width !== w || litC.height !== h) { litC = new OffscreenCanvas(w, h); litX = litC.getContext('2d'); }
  litX.setTransform(1, 0, 0, 1, 0, 0); litX.clearRect(0, 0, w, h);
  litX.setTransform(ctx.getTransform());
  drawRig(litX, rig, st);
  const px = Math.max(2.5, Math.min(9, 3.2 * (st.scale ?? 1) * (rig.scale?.draw ?? 1) * Math.abs(ctx.getTransform().a)));
  edgeLight(litX, litC, rig.palette?.rim ?? '#d6e4ff', -px, -px * 1.2, 0.7);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(litC, 0, 0); ctx.restore();
}
