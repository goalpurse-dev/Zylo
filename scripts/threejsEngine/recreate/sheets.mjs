// RECREATE BENCHMARK: per-shot sheets. For every shot of a part's job: our first / middle / last frame (rendered as
// stills) above the reference's same frames; one sheet per shot + an overview. PRIVATE (recreate folder only).
//   node scripts/threejsEngine/recreate/sheets.mjs <part dir> <round name>
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const [partDir, round = "r1"] = process.argv.slice(2);
const P = path.resolve(partDir), OUT = path.join(P, round);
fs.mkdirSync(path.join(OUT, "ours"), { recursive: true }); fs.mkdirSync(path.join(OUT, "ref"), { recursive: true }); fs.mkdirSync(path.join(OUT, "sheets"), { recursive: true });
const job = JSON.parse(fs.readFileSync(path.join(P, "job.json"), "utf8"));
const REFV = path.join(ROOT, "reference", "blocky-worlds", "threejs", "recreate", "ref", "refcity.mp4");
const frames = [];
for (const s of job.shots) {
  const f0 = Math.round(s.t0 * 30), f1 = Math.round(s.t1 * 30) - 1;
  frames.push(...[f0, Math.round((f0 + f1) / 2), f1].map((f, k) => ({ shot: s.ref, k, f })));
}
const ts = frames.map((x) => ((x.f + 0.5) / 30).toFixed(3));
execFileSync("node", [path.join(ROOT, "scripts", "threejsEngine", "render", "run.mjs"), "--job", path.join(P, "job.json"), "--out", path.join(OUT, "ours"), "--stills", ts.join(","), "--check"], { stdio: "inherit" });
const ff = (a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const font = "fontfile='C\\:/Windows/Fonts/arialbd.ttf'";
for (const [i, x] of frames.entries()) {
  const t = ts[i], ours = path.join(OUT, "ours", `still_${Number(t).toFixed(2)}.png`), ref = path.join(OUT, "ref", `f${x.f}.png`);
  ff(["-ss", Math.max(0, x.f / 30 - 0.001).toFixed(4), "-i", REFV, "-frames:v", "1", "-vf", "scale=360:640", ref]);   // the first frame at or after f/30 is frame f (f + 0.5 gave the next one)
  x.ref = ref; x.ours = ours;
}
for (const n of [...new Set(frames.map((x) => x.shot))]) {
  const F = frames.filter((x) => x.shot === n), lab = (txt) => `drawbox=y=0:w=iw:h=22:color=black@0.7:t=fill,drawtext=${font}:text='${txt}':x=6:y=4:fontsize=14:fontcolor=white`;
  const ins = F.flatMap((x) => ["-i", x.ref]).concat(F.flatMap((x) => ["-i", x.ours]));
  const fc = F.map((x, k) => `[${k}]scale=360:640,${lab(`REF s${n} f${x.f}`)}[r${k}]`).concat(F.map((x, k) => `[${k + 3}]scale=360:640,${lab(`OURS s${n} f${x.f}`)}[o${k}]`))
    .concat([`[r0][r1][r2]hstack=3[R]`, `[o0][o1][o2]hstack=3[O]`, `[R][O]vstack[v]`]).join(";");
  ff([...ins, "-filter_complex", fc, "-map", "[v]", "-q:v", "3", path.join(OUT, "sheets", `s${String(n).padStart(2, "0")}.jpg`)]);
}
// the overview: per shot the middle frames, ref above ours
const mids = frames.filter((x) => x.k === 1);
const ins = mids.flatMap((x) => ["-i", x.ref]).concat(mids.flatMap((x) => ["-i", x.ours]));
const N = mids.length;
const fc = mids.map((_, k) => `[${k}]scale=180:320[r${k}]`).concat(mids.map((_, k) => `[${k + N}]scale=180:320[o${k}]`))
  .concat([`${mids.map((_, k) => `[r${k}]`).join("")}hstack=${N}[R]`, `${mids.map((_, k) => `[o${k}]`).join("")}hstack=${N}[O]`, `[R][O]vstack[v]`]).join(";");
ff([...ins, "-filter_complex", fc, "-map", "[v]", "-q:v", "3", path.join(OUT, "overview.jpg")]);
fs.writeFileSync(path.join(OUT, "frames.json"), JSON.stringify(frames, null, 1));
console.log(`${N} shots: ${path.join(OUT, "sheets")}, overview ${path.join(OUT, "overview.jpg")}`);
