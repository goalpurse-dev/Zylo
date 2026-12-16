// HOW CLOSE IS OUR STILL TO A REFERENCE STILL (owner 2026-11-28: "try to make a request for the exact same frame look
// and run that till it's 85% similar"). Free, no AI. Internal study only: we learn generic camera / framing / staging,
// never another channel's designs. The score (0-100) mixes:
//   layout 45%: structure (SSIM of blurred greyscale at 54x96: where the big shapes and edges sit)
//   colour 30%: the colour layout (mean Lab difference per cell of a 6x10 grid, 0 dE = 100, 40+ dE = 0)
//   balance 25%: where the weight of the picture sits (the centre of contrast, horizon line, how much is sky / ground)
// The captions are masked (the band around 70% height) because ours and theirs carry different words.
//   node scripts/threejsEngine/tools/stillMatch.mjs <ours.png> <ref.png>  -> {score, layout, colour, balance}
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const W = 54, H = 96;
function raw(png, w, h, fmt) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", png, "-vf", `scale=540:960,boxblur=4:1,scale=${w}:${h}:flags=area,format=${fmt}`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 24 });
  if (r.status || !r.stdout?.length) throw new Error(`cannot read ${png}: ${String(r.stderr).slice(0, 120)}`);
  return r.stdout;
}
const masked = (y, h) => y / h > 0.64 && y / h < 0.76;   // the caption band
function ssim(a, b) {
  // windowed SSIM over 8x8 blocks, caption band skipped
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2; let s = 0, n = 0;
  for (let by = 0; by + 8 <= H; by += 4) for (let bx = 0; bx + 8 <= W; bx += 4) {
    if (masked(by + 4, H)) continue;
    let ma = 0, mb = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { ma += a[(by + y) * W + bx + x]; mb += b[(by + y) * W + bx + x]; } ma /= 64; mb /= 64;
    let va = 0, vb = 0, cv = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const p = a[(by + y) * W + bx + x] - ma, q = b[(by + y) * W + bx + x] - mb; va += p * p; vb += q * q; cv += p * q; }
    va /= 63; vb /= 63; cv /= 63;
    s += ((2 * ma * mb + C1) * (2 * cv + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); n++;
  }
  return Math.max(0, s / n);
}
function lab([r, g, b]) {
  const l = [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const [x, y, z] = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]].map((k) => k.reduce((a, c, i) => a + c * l[i], 0));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), [fx, fy, fz] = [f(x / 0.95047), f(y), f(z / 1.08883)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function colourGrid(png) {
  const gw = 6, gh = 10, b = raw(png, gw, gh, "rgb24"), out = [];
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) out.push(masked(y + 0.5, gh) ? null : lab([0, 1, 2].map((c) => b[(y * gw + x) * 3 + c])));
  return out;
}
function balance(g) {
  // the centre of contrast (where the eye goes) + the share of bright top (sky) and the row where it ends
  let sx = 0, sy = 0, sw = 0; const mean = g.reduce((a, v) => a + v, 0) / g.length;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { if (masked(y, H)) continue; const e = Math.abs(g[y * W + x + 1] - g[y * W + x - 1]) + Math.abs(g[(y + 1) * W + x] - g[(y - 1) * W + x]); sx += x * e; sy += y * e; sw += e; }
  const rows = []; for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) r += g[y * W + x]; rows.push(r / W); }
  const top = rows.findIndex((r) => r < mean); return { cx: sx / sw / W, cy: sy / sw / H, horizon: (top < 0 ? H : top) / H };
}
export function stillMatch(ours, ref) {
  const ga = raw(ours, W, H, "gray"), gb = raw(ref, W, H, "gray");
  const layout = ssim(ga, gb);
  const ca = colourGrid(ours), cb = colourGrid(ref); let d = 0, n = 0;
  ca.forEach((p, i) => { if (p && cb[i]) { d += Math.hypot(...p.map((v, k) => v - cb[i][k])); n++; } });
  const colour = Math.max(0, 1 - d / n / 40);
  const A = balance(ga), B = balance(gb);
  const bal = Math.max(0, 1 - (Math.abs(A.cx - B.cx) * 2 + Math.abs(A.cy - B.cy) * 2 + Math.abs(A.horizon - B.horizon)) / 1.2);
  const score = Math.round((0.45 * layout + 0.3 * colour + 0.25 * bal) * 100);
  return { score, layout: Math.round(layout * 100), colour: Math.round(colour * 100), balance: Math.round(bal * 100), ours: A, ref: B };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(stillMatch(process.argv[2], process.argv[3])));
