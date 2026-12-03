// NIGHTMARE WHEEL: drawing helpers that return SVG path data ("M.. C.. Z"). Characters and rooms are authored with
// these, saved as JSON + .svg files, and drawn in the page with Path2D. Pure JS (Node + browser).

const n = (v) => Math.round(v * 10) / 10;
const pt = ([x, y]) => `${n(x)} ${n(y)}`;

/** straight-edged polygon */
export const poly = (pts) => `M${pts.map(pt).join('L')}Z`;

/** smooth closed (or open) curve through points (Catmull-Rom as cubic Béziers). tension 0..1 (1 = round) */
export function blob(pts, { closed = true, tension = 1 } = {}) {
  const P = pts;
  const L = P.length;
  const at = (i) => (closed ? P[(i + L) % L] : P[Math.max(0, Math.min(L - 1, i))]);
  let d = `M${pt(P[0])}`;
  const last = closed ? L : L - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const k = tension / 6;
    const c1 = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2 = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return closed ? `${d}Z` : d;
}

export function ellipse(cx, cy, rx, ry = rx) {
  const k = 0.5523;
  return `M${pt([cx + rx, cy])}C${pt([cx + rx, cy + ry * k])} ${pt([cx + rx * k, cy + ry])} ${pt([cx, cy + ry])}`
    + `C${pt([cx - rx * k, cy + ry])} ${pt([cx - rx, cy + ry * k])} ${pt([cx - rx, cy])}`
    + `C${pt([cx - rx, cy - ry * k])} ${pt([cx - rx * k, cy - ry])} ${pt([cx, cy - ry])}`
    + `C${pt([cx + rx * k, cy - ry])} ${pt([cx + rx, cy - ry * k])} ${pt([cx + rx, cy])}Z`;
}
export const circle = (cx, cy, r) => ellipse(cx, cy, r, r);

export function rrect(x, y, w, h, r = 0) {
  r = Math.min(r, w / 2, h / 2);
  if (!r) return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  const k = r * 0.4477;
  return `M${pt([x + r, y])}L${pt([x + w - r, y])}C${pt([x + w - k, y])} ${pt([x + w, y + k])} ${pt([x + w, y + r])}`
    + `L${pt([x + w, y + h - r])}C${pt([x + w, y + h - k])} ${pt([x + w - k, y + h])} ${pt([x + w - r, y + h])}`
    + `L${pt([x + r, y + h])}C${pt([x + k, y + h])} ${pt([x, y + h - k])} ${pt([x, y + h - r])}`
    + `L${pt([x, y + r])}C${pt([x, y + k])} ${pt([x + k, y])} ${pt([x + r, y])}Z`;
}

/** a tapered limb from (x1,y1) radius r1 to (x2,y2) radius r2, round ends */
export function capsule(x1, y1, x2, y2, r1, r2 = r1) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const steps = 6;
  const arc = (cx, cy, r, from) => Array.from({ length: steps + 1 }, (_, i) => {
    const b = from + (Math.PI * i) / steps;
    return [cx + Math.cos(b) * r, cy + Math.sin(b) * r];
  });
  // the far end's half circle, then the near end's
  return blob([...arc(x2, y2, r2, a - Math.PI / 2), ...arc(x1, y1, r1, a + Math.PI / 2)], { tension: 0.55 });
}

/** a thin curved stroke as a filled shape (for hair strands, cracks, brows): points + width at start/end */
export function stroke(pts, w1, w2 = w1) {
  const left = [], right = [];
  pts.forEach((p, i) => {
    const a = pts[Math.min(i + 1, pts.length - 1)], b = pts[Math.max(i - 1, 0)];
    const ang = Math.atan2(a[1] - b[1], a[0] - b[0]) + Math.PI / 2;
    const w = (w1 + (w2 - w1) * (i / Math.max(1, pts.length - 1))) / 2;
    left.push([p[0] + Math.cos(ang) * w, p[1] + Math.sin(ang) * w]);
    right.push([p[0] - Math.cos(ang) * w, p[1] - Math.sin(ang) * w]);
  });
  return blob([...left, ...right.reverse()], { tension: 0.7 });
}

/** mirror a list of points across x = 0 */
export const mirrorPts = (pts) => pts.map(([x, y]) => [-x, y]).reverse();

/** a shape record: path data + fill (a palette key like "skin", "skin.s" = shadow, "skin.h" = highlight, or #hex) */
export const S = (d, fill, extra = {}) => ({ d, fill, ...extra });
