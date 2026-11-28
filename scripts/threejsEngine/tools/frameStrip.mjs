// A FULL LOOK AT ONE REFERENCE VIDEO (free): a frame every STEP seconds, each labelled with its time, its shot (the
// measure's cuts) and the words spoken at that moment; sheets of 60 frames (10 x 6) -> references/<id>/strip_N.jpg
//   node scripts/threejsEngine/tools/frameStrip.mjs <video> [--step 0.75]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const video = process.argv[2], i = process.argv.indexOf("--step"), STEP = i > 0 ? Number(process.argv[i + 1]) : 0.75;
const ID = path.basename(video).replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "_").slice(0, 60);
const OUT = `C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs/references/${ID}`, T = `${OUT}/strip_tiles`;
const M = JSON.parse(fs.readFileSync(`${OUT}/measure.json`, "utf8")), W = JSON.parse(fs.readFileSync(`${OUT}/words.json`, "utf8"));
fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
const FONT = "../../../../../../scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf";
const esc = (s) => String(s).replace(/[%:\\']/g, " ");
let k = 0;
for (let t = 0.2; t < M.numbers.duration - 0.1; t += STEP) {
  const sh = M.shots.find((s) => t >= s.t0 && t < s.t1) ?? M.shots.at(-1);
  const said = W.filter((w) => w.end >= t - 0.45 && w.start <= t + 0.45).map((w) => w.w).join(" ");
  const name = String(++k).padStart(3, "0");
  fs.writeFileSync(`${T}/${name}.txt`, `${t.toFixed(1)}s  #${sh.n}\n${esc(said).slice(0, 30)}`);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(2), "-i", video, "-frames:v", "1", "-vf", `scale=150:266:force_original_aspect_ratio=decrease,pad=150:266:(ow-iw)/2:(oh-ih)/2,pad=150:300:0:0:black,drawtext=fontfile=${FONT}:textfile=${name}.txt:x=3:y=269:fontsize=10:fontcolor=white:line_spacing=2`, `${name}.png`], { cwd: T });
}
const per = 60, sheets = Math.ceil(k / per);
for (let s = 0; s < sheets; s++) spawnSync("ffmpeg", ["-v", "error", "-y", "-start_number", String(s * per + 1), "-framerate", "1", "-i", "%03d.png", "-vf", "tile=10x6:padding=2:color=black", "-frames:v", "1", "-q:v", "3", `../strip_${s + 1}.jpg`], { cwd: T });
console.log(`${k} frames -> ${sheets} sheets in ${OUT}`);
