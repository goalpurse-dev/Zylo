// NIGHTMARE WHEEL rooms: shared building pieces. A room (rooms/<id>.mjs -> room.json) is:
// { id, name, size:[W,H], bed (sound), ambient (0 dark .. 1 lit), tint, lanes:[{ y, s }] (floor line + character scale,
//   back to front), layers:{ back:[shapes], fore:[shapes] }, props:{ name: { z:'back'|'mid'|'fore', states:{ s:[shapes] },
//   default, glass?:{x,y,w,h} (shows reflections), screen?:{x,y,w,h}, light? } }, anchors:{ name:{ x, lane, y?, prop? } },
//   lights:[{ id, at, r, color, k, kind:'point'|'cone'|'window', dir, spread, prop, on:[states], flicker }], particles, cameras }
// Shapes are { d, fill, alpha?, glow?, blend? } in world units (the frame is 720 x 1280 at zoom 1).
import { S, rrect, poly, ellipse, blob, stroke, circle } from '../shapes.js';

export { S, rrect, poly, ellipse, blob, stroke, circle };

/** a flat wall with faint vertical stripes */
export function wall(x, y, w, h, fill, stripe, every = 60) {
  const out = [S(rrect(x, y, w, h), fill)];
  if (stripe) for (let sx = x + every / 2; sx < x + w; sx += every) out.push(S(rrect(sx, y, every * 0.32, h), stripe, { alpha: 0.5 }));
  return out;
}

/** a wooden floor seen from slightly above: planks converge a little toward the back */
export function planks(x, y, w, h, fill, line, n = 9) {
  const out = [S(rrect(x, y, w, h), fill)];
  for (let i = 1; i < 5; i++) out.push(S(rrect(x, y + (h * i * i) / 26, w, 2.5), line, { alpha: 0.8 }));
  for (let i = 0; i <= n; i++) {
    const bx = x + (w * i) / n;
    const cx = x + w / 2;
    out.push(S(poly([[bx - 1.5, y], [bx + 1.5, y], [cx + (bx - cx) * 1.35 + 2, y + h], [cx + (bx - cx) * 1.35 - 2, y + h]]), line, { alpha: 0.55 }));
  }
  return out;
}

/** square tiles */
export function tiles(x, y, w, h, fill, grout, size = 46) {
  const out = [S(rrect(x, y, w, h), fill)];
  for (let gx = x + size; gx < x + w; gx += size) out.push(S(rrect(gx, y, 2, h), grout));
  for (let gy = y + size; gy < y + h; gy += size) out.push(S(rrect(x, gy, w, 2), grout));
  return out;
}

/** a door in a frame: closed / ajar / open / slam (slam = closed, the page shakes it) */
export function door(x, y, w, h, fill, frame, dark = '#07080b') {
  const fr = [S(rrect(x - 12, y - 12, w + 24, h + 12, 3), frame)];
  const knob = (kx) => S(circle(kx, y + h * 0.55, 5.5), '#c9b27a');
  const panel = (px, pw) => [S(rrect(px + pw * 0.14, y + h * 0.08, pw * 0.72, h * 0.36, 4), fill, { alpha: 0.6 }), S(rrect(px + pw * 0.14, y + h * 0.52, pw * 0.72, h * 0.4, 4), fill, { alpha: 0.6 })];
  const leaf = [S(rrect(x, y, w, h, 2), fill), ...panel(x, w).map((p) => ({ ...p, fill: shade(fill) })), knob(x + w - 18)];
  const ajarW = w * 0.72;
  return {
    closed: [...fr, ...leaf], slam: [...fr, ...leaf],
    ajar: [...fr, S(rrect(x, y, w, h), dark), S(poly([[x, y], [x + ajarW, y + 8], [x + ajarW, y + h - 4], [x, y + h]]), fill), knob(x + ajarW - 14)],
    open: [...fr, S(rrect(x, y, w, h), dark), S(poly([[x, y], [x + w * 0.2, y + 14], [x + w * 0.2, y + h - 6], [x, y + h]]), shade(fill))],
  };
}

/** a mirror: normal / fogged / cracked / glowing / message (the page writes the message text into the glass) */
export function mirror(x, y, w, h, frame, glass = '#4c6670', round = 8) {
  const fr = S(rrect(x - 10, y - 10, w + 20, h + 20, round + 6), frame);
  const g = S(rrect(x, y, w, h, round), glass);
  const shine = S(poly([[x + w * 0.1, y + h * 0.05], [x + w * 0.32, y + h * 0.05], [x + w * 0.12, y + h * 0.6], [x + w * 0.04, y + h * 0.6]]), '#ffffff', { alpha: 0.08 });
  const fog = S(rrect(x, y, w, h, round), '#c9d3d6', { alpha: 0.55 });
  const crack = [
    S(stroke([[x + w * 0.55, y + h * 0.45], [x + w * 0.42, y + h * 0.2], [x + w * 0.3, y + h * 0.02]], 2.4, 1), '#e9f2f5'),
    S(stroke([[x + w * 0.55, y + h * 0.45], [x + w * 0.8, y + h * 0.3], [x + w * 0.98, y + h * 0.26]], 2.4, 1), '#e9f2f5'),
    S(stroke([[x + w * 0.55, y + h * 0.45], [x + w * 0.62, y + h * 0.75], [x + w * 0.58, y + h * 0.98]], 2.4, 1), '#e9f2f5'),
    S(stroke([[x + w * 0.55, y + h * 0.45], [x + w * 0.25, y + h * 0.6], [x + w * 0.02, y + h * 0.72]], 2.4, 1), '#e9f2f5'),
    S(stroke([[x + w * 0.42, y + h * 0.2], [x + w * 0.62, y + h * 0.12]], 1.6, 1), '#e9f2f5'),
    S(stroke([[x + w * 0.62, y + h * 0.75], [x + w * 0.85, y + h * 0.82]], 1.6, 1), '#e9f2f5'),
    S(circle(x + w * 0.55, y + h * 0.45, 7), '#e9f2f5', { alpha: 0.7 }),
  ];
  return {
    states: {
      normal: [fr, g, shine], fogged: [fr, g, fog], cracked: [fr, g, ...crack], glowing: [fr, { ...g, fill: '#7fb7c9', glow: true }, shine],
      message: [fr, g, fog], covered: [fr, S(rrect(x - 14, y - 16, w + 28, h + 40, 6), '#6b5a4a'), S(stroke([[x - 10, y + h * 0.3], [x + w + 10, y + h * 0.36]], 3, 3), '#584838')],
      stone: [fr, g, ...crack],
    },
    glass: { x, y, w, h },
  };
}

export function shade(hex, k = 0.72) {
  const v = parseInt(hex.slice(1), 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((n) => Math.round(n * k).toString(16).padStart(2, '0'));
  return `#${c.join('')}`;
}

/** a lamp / ceiling light with on / flicker / off states */
export function lampShapes(x, y, kind = 'desk') {
  if (kind === 'ceiling') return { on: [S(rrect(x - 4, 0, 8, y - 20), '#22252b'), S(ellipse(x, y, 46, 16), '#f3e9c8', { glow: true })], off: [S(rrect(x - 4, 0, 8, y - 20), '#22252b'), S(ellipse(x, y, 46, 16), '#5d5a52')] };
  return {
    on: [S(rrect(x - 3, y, 6, 70), '#3a3a40'), S(ellipse(x, y + 72, 26, 6), '#3a3a40'), S(poly([[x - 30, y + 6], [x + 30, y + 6], [x + 18, y - 34], [x - 18, y - 34]]), '#f0d79a', { glow: true })],
    off: [S(rrect(x - 3, y, 6, 70), '#3a3a40'), S(ellipse(x, y + 72, 26, 6), '#3a3a40'), S(poly([[x - 30, y + 6], [x + 30, y + 6], [x + 18, y - 34], [x - 18, y - 34]]), '#6b6150')],
  };
}
lampShapes.flicker = 'on';

/** standard camera presets from the size + anchors (the page also builds medium/close on any anchor) */
export function cameras(W, H, extra = {}) {
  return { wide: { cx: W / 2, cy: H / 2, zoom: Math.max(720 / W, 1) }, ...extra };
}
