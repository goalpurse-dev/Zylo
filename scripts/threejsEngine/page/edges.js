// EDGE MAPS + CHAMFER DISTANCE (shared by the browser solver and node tools; plain JS, no deps).
//   edgesOf(gray Float32Array w*h) -> Uint8Array (1 = edge: the strongest 12% Sobel gradients)
//   distanceOf(edge Uint8Array) -> Float32Array (3-4 chamfer distance to the nearest edge, in pixels)
//   chamfer(edA, dtB, edB, dtA) -> symmetric mean edge distance (lower = better aligned)
export function grayOf(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return g;
}
export function blur3(g, w, h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && X < w && Y >= 0 && Y < h) { s += g[Y * w + X]; n++; } }
    o[y * w + x] = s / n;
  }
  return o;
}
export function edgesOf(g0, w, h, keep = 0.12, mask = null) {
  const g = blur3(g0, w, h), mag = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1];
    const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1];
    mag[i] = mask && mask[i] ? 0 : Math.hypot(gx, gy);
  }
  const sorted = Float32Array.from(mag).sort(), thr = Math.max(8, sorted[Math.floor(sorted.length * (1 - keep))]);
  const e = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) e[i] = mag[i] >= thr ? 1 : 0;
  return e;
}
export function distanceOf(e, w, h) {
  const INF = 1e6, d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = e[i] ? 0 : INF;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) v = Math.min(v, d[i - w] + 3);
    if (x > 0 && y > 0) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1 && y > 0) v = Math.min(v, d[i - w + 1] + 4);
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + 3); if (y < h - 1) v = Math.min(v, d[i + w] + 3);
    if (x < w - 1 && y < h - 1) v = Math.min(v, d[i + w + 1] + 4); if (x > 0 && y < h - 1) v = Math.min(v, d[i + w - 1] + 4);
    d[i] = v;
  }
  for (let i = 0; i < w * h; i++) d[i] /= 3;
  return d;
}
/** symmetric chamfer: the mean distance from A's edges to B's and from B's to A's (capped at 20 px each) */
export function chamfer(eA, dB, eB, dA) {
  let s1 = 0, n1 = 0, s2 = 0, n2 = 0;
  for (let i = 0; i < eA.length; i++) { if (eA[i]) { s1 += Math.min(20, dB[i]); n1++; } if (eB[i]) { s2 += Math.min(20, dA[i]); n2++; } }
  return (n1 ? s1 / n1 : 20) + (n2 ? s2 / n2 : 20);
}
