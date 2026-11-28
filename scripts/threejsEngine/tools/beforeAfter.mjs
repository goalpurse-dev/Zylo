// BEFORE | AFTER contact sheets side by side (free): node beforeAfter.mjs <beforeDir> <afterDir> <outDir> <slug> [<slug> ...]
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const [B, A, O, ...slugs] = process.argv.slice(2);
fs.mkdirSync(O, { recursive: true });
const FONT = "C\\:/Users/Public/Zylo-threejs/scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf";
for (const s of slugs) {
  const lab = (t, c) => `scale=-2:1600,pad=iw+16:ih+56:0:56:black,drawtext=fontfile='${FONT}':text='${t}':x=10:y=14:fontsize=30:fontcolor=${c}`;
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", `${B}/${s}/contact_sheet.jpg`, "-i", `${A}/${s}/contact_sheet.jpg`, "-filter_complex", `[0:v]${lab("BEFORE", "white")}[a];[1:v]${lab("AFTER (the 11 rules)", "yellow")}[b];[a][b]hstack=inputs=2`, "-q:v", "3", `${O}/${s}_before_after.jpg`], { encoding: "utf8" });
  console.log(s, r.status === 0 ? "ok" : r.stderr.slice(0, 200));
}
