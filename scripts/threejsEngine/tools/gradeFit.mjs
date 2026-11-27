// THE GRADE FIT (the measured grade presets): per shot, our middle frame (rendered ungraded) against the reference's
// middle frame: average colour, contrast (luma spread) and saturation (chroma) in display space; the grade that maps
// ours onto the reference's numbers (saturation, contrast about our mean, then a per-channel gain), clamped to sane
// ranges, written into the job's shots as shot.grade. A grade can be saved as a named preset (--preset name).
//   node scripts/threejsEngine/tools/gradeFit.mjs --job <job.json> --ref <mp4> [--out <job.json>]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { openEngine } from "../render/run.mjs";

const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const jobPath = arg("job"), job = JSON.parse(fs.readFileSync(jobPath, "utf8")), REF = arg("ref"), W = 180, H = 320;
const stats = (rgba) => {
  let n = 0, m = [0, 0, 0], L = [], C = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i] / 255, g = rgba[i + 1] / 255, b = rgba[i + 2] / 255, l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const y = Math.floor(i / 4 / W) / H; if (y > 0.6 && y < 0.78) continue;   // not the caption band
    m[0] += r; m[1] += g; m[2] += b; L.push(l); C += Math.max(r, g, b) - Math.min(r, g, b); n++;
  }
  m = m.map((x) => x / n);
  const lm = L.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(L.reduce((a, b) => a + (b - lm) ** 2, 0) / n);
  return { mean: m, luma: lm, contrast: sd, sat: C / n };
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const plain = { ...job, width: W, height: H, captions: false, shots: job.shots.map((s) => ({ ...s, grade: "neutral", fx: { ...(s.fx ?? {}), grade: "neutral" } })) };
const E = await openEngine(plain, { log: () => {} });
const rows = [];
for (const [k, s] of job.shots.entries()) {
  const f = Math.round(((s.t0 + s.t1) / 2) * 30), t = (f + 0.5) / 30;
  const png = await E.page.evaluate((t) => { window.ENGINE.frame(t); return window.ENGINE.capture("png"); }, t);
  const ours = execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { input: Buffer.from(png.split(",")[1], "base64") });
  const ref = execFileSync("ffmpeg", ["-v", "error", "-ss", Math.max(0, f / 30 - 0.001).toFixed(4), "-i", REF, "-frames:v", "1", "-vf", `scale=${W}:${H}`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
  const A = stats(ours), B = stats(ref);
  const saturation = clamp(B.sat / Math.max(0.01, A.sat), 0.6, 1.6), contrast = clamp(B.contrast / Math.max(0.01, A.contrast), 0.7, 1.5);
  // after saturation and contrast about our own mean, the average stays ~ours: the gain moves it onto the reference's
  const gain = B.mean.map((x, i) => +clamp(x / Math.max(0.02, A.mean[i]), 0.6, 1.6).toFixed(3));
  const grade = { saturation: +saturation.toFixed(3), contrast: +contrast.toFixed(3), pivot: +A.luma.toFixed(3), gain };
  job.shots[k].grade = grade;
  if (job.shots[k].fx) delete job.shots[k].fx.grade;
  rows.push({ shot: s.ref ?? s.name, ours: { mean: A.mean.map((x) => +x.toFixed(3)), contrast: +A.contrast.toFixed(3), sat: +A.sat.toFixed(3) }, ref: { mean: B.mean.map((x) => +x.toFixed(3)), contrast: +B.contrast.toFixed(3), sat: +B.sat.toFixed(3) }, grade });
  console.log(JSON.stringify(rows.at(-1)));
}
await E.close();
fs.writeFileSync(arg("out", jobPath), JSON.stringify(job, null, 1));
fs.writeFileSync(path.join(path.dirname(arg("out", jobPath)), "grades.json"), JSON.stringify(rows, null, 1));
console.log(`${rows.length} shots graded -> ${arg("out", jobPath)}`);
