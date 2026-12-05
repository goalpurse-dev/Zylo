// NIGHTMARE WHEEL: small shared pieces for the phase 2 roster (keeps each character file short).
// All flat colour + one shade tone, no outlines; joints hidden by overlapping rounded shapes of the same colour.
import { S, ellipse, rrect, blob, stroke, poly, capsule } from '../shapes.js';

export const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });
/** a clip from [t, pose, more] triples */
export const clip = (dur, keys, opt = {}) => ({ dur, ...opt, keys: keys.map(([t, pose, more]) => K(t, pose, more)) });

/** a long robe / gown / coat skirt on the pelvis (front/back or side), with fold strokes and a hem */
export function skirt(d, side, fill, { w = 34, len = null, hem = null, folds = 3, flare = 1 } = {}) {
  const y1 = len ?? d.hip - 6, ww = side ? w * 0.75 : w;
  const out = [S(blob([[-ww * 0.62, -12], [ww * 0.62, -12], [ww * flare, y1], [-ww * flare, y1]], { tension: 0.3 }), fill)];
  for (let i = 0; i < folds; i++) { const k = -0.6 + (1.2 * i) / Math.max(1, folds - 1); out.push(S(stroke([[k * ww * 0.5, 4], [k * ww * flare * 0.9, y1 - 2]], 4, 7), `${fill}.s`)); }
  if (hem) out.push(S(rrect(-ww * flare, y1 - 6, ww * 2 * flare, 6, 3), hem));
  return out;
}

/** a hood around a head (front: an arch framing the face; side: a cowl; back: the whole back of the head) */
export function hood(d, view, fill) {
  const hy = -d.headY, R = d.headR + 9, H = d.headH + 10;
  if (view === 'back') return [S(ellipse(0, hy, R, H), fill), S(blob([[-R, hy + 10], [R, hy + 10], [R + 6, hy + H + 14], [-R - 6, hy + H + 14]], { tension: 0.4 }), fill)];
  if (view === 'side') return [S(blob([[-R, hy + H + 10], [-R - 4, hy - 10], [-10, hy - H - 4], [R * 0.6, hy - H + 2], [R * 0.75, hy - 6], [R * 0.2, hy + 6], [-4, hy + H + 12]], { tension: 0.6 }), fill)];
  return [S(blob([[-R - 4, hy + H + 12], [-R, hy - 10], [0, hy - H - 6], [R, hy - 10], [R + 4, hy + H + 12], [R * 0.7, hy + 8], [0, hy - H * 0.55], [-R * 0.7, hy + 8]], { tension: 0.6 }), fill)];
}

/** a horn: a curved tapered stroke from a base point */
export const horn = (pts, fill, w = 9) => S(stroke(pts, w, 1.5), fill);

/** wings as extra parts (pose keys wingR / wingL: + opens) for bat / stone wings */
export function wings(view, { fill, z = 1.5, at = [0, -60], span = 150, kind = 'bat' }) {
  const shape = (s) => {
    const pts = kind === 'bat'
      ? [[0, 0], [s * span * 0.35, -span * 0.35], [s * span * 0.8, -span * 0.42], [s * span, -span * 0.2], [s * span * 0.78, -span * 0.12], [s * span * 0.7, span * 0.12], [s * span * 0.48, 0], [s * span * 0.36, span * 0.2], [s * span * 0.2, span * 0.02]]
      : [[0, 0], [s * span * 0.4, -span * 0.4], [s * span * 0.95, -span * 0.3], [s * span * 0.8, -span * 0.05], [s * span * 0.62, span * 0.25], [s * span * 0.3, span * 0.3]];
    const bones = kind === 'bat' ? [[[0, 0], [s * span * 0.8, -span * 0.42]], [[s * span * 0.35, -span * 0.35], [s * span * 0.7, span * 0.12]], [[s * span * 0.35, -span * 0.35], [s * span * 0.36, span * 0.2]]] : [];
    return [S(poly(pts), fill), S(poly(pts.map(([x, y]) => [x * 0.7, y * 0.7 + 6])), `${fill}.s`), ...bones.map((b) => S(stroke(b, 4, 2), `${fill}.s`))];
  };
  const side = view === 'side';
  return {
    wingR: { parent: 'torso', pivot: [side ? -10 : -12, at[1]], z: view === 'back' ? 6.5 : side ? 1.2 : z, shapes: shape(side ? -1 : -1) },
    wingL: { parent: 'torso', pivot: [side ? -4 : 12, at[1]], z: view === 'back' ? 6.5 : side ? 0.3 : z, shapes: shape(side ? -0.85 : 1) },
  };
}

/** a tail spring chain from the pelvis */
export const tail = (view, { fill, n = 6, seg = 12, w1 = 12, w2 = 3, dir = 150, at = [-10, -4], z = 0.8, amp = 18, freq = 0.6, shade = null, head = null }) =>
  ({ part: 'pelvis', at: view === 'side' ? at : [0, at[1]], dir: view === 'side' ? dir : 100, n, seg, w1, w2, fill, shade, head, z: view === 'back' ? 6.8 : z, wave: { amp, freq, k: 0.8 }, drag: 0.08, gravity: 0.12 });

/** loose strands (hair, bandage ends, kelp, rags) hanging from a part */
export const strands = (part, list, { fill, seg = 10, w1 = 6, w2 = 2, z = 6.2, amp = 10, freq = 0.5, gravity = 0.5 }) =>
  list.map(([x, y, n, dir = 90], i) => ({ part, at: [x, y], dir, n, seg, w1, w2, fill, z, wave: { amp, freq, phase: i * 1.7, k: 0.7 }, drag: 0.1, gravity }));

/** ears (pointed, wolf / fox / goat) on a head at hy */
export const ears = (hy, x, fill, inner, { h = 34, w = 14, tilt = 6 } = {}) => [-1, 1].flatMap((s) => [S(poly([[s * x - w, hy], [s * (x + tilt), hy - h], [s * x + w, hy + 2]]), fill), S(poly([[s * x - w * 0.5, hy - 2], [s * (x + tilt * 0.8), hy - h * 0.7], [s * x + w * 0.4, hy]]), inner)]);

export { S, ellipse, rrect, blob, stroke, poly, capsule };

/**
 * (owner 2026-12-05) a shaggy fur shape: the outline of a closed polygon broken into tufts (sharp outward spikes), so a
 * furry body reads as fur in silhouette. pts: the smooth outline; spike: tuft length; every: tuft spacing (px).
 */
export function shag(pts, { spike = 9, every = 16, seed = 1 } = {}) {
  const out = [];
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / every));
    const nx = (by - ay) / (len || 1), ny = -(bx - ax) / (len || 1);
    for (let k = 0; k < n; k++) {
      const u = k / n, v = (k + 0.5) / n, s = spike * (0.6 + rnd() * 0.8);
      out.push([ax + (bx - ax) * u, ay + (by - ay) * u]);
      out.push([ax + (bx - ax) * v + nx * s, ay + (by - ay) * v + ny * s]);
    }
  }
  return poly(out);
}
