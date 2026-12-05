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
