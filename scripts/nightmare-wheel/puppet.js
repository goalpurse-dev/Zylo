// NIGHTMARE WHEEL: a sampled action frame -> a rig draw state (root motion, view switch, IK to the character's own
// parts, effects). Used by the sheets and the video page.
import { solve, apply, drawRig, drawRigLit, clamp } from './rig.js';
import { sampleClip, blendFrames } from './actions.js';

export const EMPTY = { pose: {}, root: [0, 0], rot: 0, swaps: {}, fx: {}, view: null, ik: null };

/** frame of a named action (falls back to idle) at `sec` seconds */
export function frameOf(rig, name, sec, params = {}) {
  const clip = rig.actions[name] ?? rig.actions.idle;
  return sampleClip(clip, sec, params, rig.motion);
}

/**
 * base: { x, y, scale, flip, view, look, tint, stone, alpha, glowBlur }, f: a frame, t: global seconds (breathing, blinks)
 * extra: { ik: { armUR: [worldX, worldY] } } world targets (grab a prop / another character)
 */
export function stateOf(rig, base, f, t, extra = {}) {
  const view = f.view ?? base.view ?? 'front';
  const s = (base.scale ?? 1);
  const flip = base.flip ?? false;
  const st = {
    view, flip, scale: s, t, seed: rig.seed,
    x: base.x + f.root[0] * s * (rig.scale?.draw ?? 1) * (flip ? -1 : 1), y: base.y + f.root[1] * s * (rig.scale?.draw ?? 1),
    rot: (f.rot ?? 0) * (flip ? -1 : 1) + (base.rot ?? 0),
    pose: { ...f.pose }, swaps: { ...base.swaps, ...f.swaps }, look: base.look ?? [0, 0],
    alpha: (base.alpha ?? 1) * (f.fx.alpha ?? 1), squash: f.fx.squash ?? 0, tremble: Math.max(f.fx.tremble ?? 0, base.tremble ?? 0),
    stone: Math.max(f.fx.stone ?? 0, base.stone ?? 0), tint: base.tint, glowBlur: base.glowBlur, vel: base.vel ?? [0, 0],
    breathe: base.breathe ?? 1, blink: base.blink, hide: base.hide, fx: f.fx,
  };
  // (round 8, owner) a body turned over (lie, trip_fall, hide...) lands on its floor line, never rotated in mid-air:
  // its lowest joint sits as high above base.y as the lowest joint of the standing pose does. Eased in from 15° to 45°.
  // (round 9, owner) it lands on its BODY (pelvis, torso, head with their drawn thickness), not on a hand or foot
  // sticking down: resting on a limb left the kid lying flat at the werewolf's waist height.
  const tilt = Math.abs(st.rot);
  if (tilt > 15 && !(rig.scale?.ground > 0) && !base.noFloor) {
    const w = clamp((tilt - 15) / 30, 0, 1);
    const core = bodyLow(rig, st);
    const landed = core != null ? base.y - core : base.y - lowestJoint(rig, st) - standGap(rig, st);
    st.y += (landed - st.y) * w;
  }
  // IK onto the character's own parts ("hands over the eyes"): [part, local point]
  const ik = {};
  if (f.ik) {
    const mats = solve(rig, st);
    const w = f.ikWeight ?? 1;
    for (const [upper, [part, spot]] of Object.entries(f.ik)) {
      const local = Array.isArray(spot) ? spot : spot[view] ?? spot.front;
      if (!mats[part] || !rig.ik?.[upper] || !local) continue;
      const goal = apply(mats[part], local), cur = apply(mats[rig.ik[upper].end], [0, 0]);
      ik[upper] = [cur[0] + (goal[0] - cur[0]) * w, cur[1] + (goal[1] - cur[1]) * w];
    }
  }
  for (const [upper, w] of Object.entries(extra.ik ?? {})) ik[upper] = [((w[0] - st.x) / (s * (rig.scale?.draw ?? 1))) * (flip ? -1 : 1), (w[1] - st.y) / (s * (rig.scale?.draw ?? 1))];
  if (Object.keys(ik).length) st.ik = ik;
  return st;
}

/** world px below st.y of a state's lowest joint (rotation, flip and scale applied like drawRig) */
export function lowestJoint(rig, st) {
  const mats = solve(rig, { ...st, ik: undefined });
  const k = (st.scale ?? 1) * (rig.scale?.draw ?? 1), fl = st.flip ? -1 : 1;
  const r = ((st.rot ?? 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  let lo = -Infinity;
  for (const m of Object.values(mats)) { const [x, y] = apply(m, [0, 0]); const X = x * k * fl, Y = y * k; lo = Math.max(lo, X * s + Y * c); }
  return lo;
}
// how far the lowest joint of the standing pose sits above the feet line (per rig, view; in world px at this scale)
const gapMemo = new Map();
function standGap(rig, st) {
  const key = `${rig.id}|${st.view}`;
  if (!gapMemo.has(key)) gapMemo.set(key, -lowestJoint(rig, { view: st.view, pose: {}, rot: 0, scale: 1, breathe: 0, t: 0 }) / (rig.scale?.draw ?? 1));
  return gapMemo.get(key) * (st.scale ?? 1) * (rig.scale?.draw ?? 1);
}
/** (round 9) world px below st.y of the BODY's lowest edge: pelvis, torso (3 points along it) and head centre, each
 *  with its drawn half-thickness. null for rigs without these sizes (the Dullahan's horse): those use lowestJoint. */
export function bodyLow(rig, st) {
  const d = rig.dims;
  if (!d?.torso || !d?.shoulder || !d?.headR) return null;
  const mats = solve(rig, { ...st, ik: undefined });
  if (!mats.pelvis || !mats.torso || !mats.head) return null;
  const k = (st.scale ?? 1) * (rig.scale?.draw ?? 1), fl = st.flip ? -1 : 1;
  const r = ((st.rot ?? 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const pts = [[mats.pelvis, [0, 0], (d.hipW ?? d.shoulder / 2) * 1.6], [mats.torso, [0, 0], d.shoulder * 0.85], [mats.torso, [0, -d.torso * 0.5], d.shoulder * 0.85], [mats.torso, [0, -d.torso], d.shoulder * 0.8], [mats.head, [0, -(d.headY ?? d.headR)], d.headR]];
  let lo = -Infinity;
  for (const [m, p, rad] of pts) { const [x, y] = apply(m, p); lo = Math.max(lo, (x * k * fl) * s + (y * k) * c + rad * k); }
  return lo;
}

/** (round 8 check, round 9 on the body) world px between a turned-over body's lowest edge and its floor line
 *  (0 = lying on the floor; positive = floating above it) */
export function floorGap(rig, st, floorY) {
  const core = bodyLow(rig, st);
  return floorY - (st.y + (core ?? lowestJoint(rig, st) + standGap(rig, st)));
}

/** draw a character's action frame on a canvas: returns the state (for lights, beams) */
export function drawFrame(ctx, rig, base, f, t, extra) {
  const st = stateOf(rig, base, f, t, extra);
  drawRigLit(ctx, rig, st);
  return st;
}

/** a soft floor shadow under a character */
export function floorShadow(ctx, rig, x, y, s, k = 1) {
  const w = (rig.scale?.shadow ?? 56) * s;
  const lift = rig.scale?.ground ?? 0;
  ctx.save();
  ctx.globalAlpha *= clamp(0.38 * k * (1 - lift / 200), 0, 0.5);
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(x, y, w, w * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export { blendFrames };
