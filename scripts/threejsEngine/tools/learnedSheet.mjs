// ONE SHEET OF WHAT THE REFERENCE VIDEOS ADDED (free): the added items' test stills (from each video's build.json) and
// a text tile per kind of line with its top show-patterns. -> reference/blocky-worlds/threejs/references/learned_sheet.jpg
//   node scripts/threejsEngine/tools/learnedSheet.mjs <video id> [<video id> ...]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadPatterns } from "../port/showPatterns.mjs";

const TJ = "C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs", R = `${TJ}/references`, T = `${R}/_learned_tiles`;
fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
const FONT = "C\\:/Users/Public/Zylo-threejs/scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf";
let k = 0; const tile = () => `${T}/${String(++k).padStart(3, "0")}.png`;
const esc = (s) => String(s).replace(/[:'%\\,]/g, " ");
for (const id of process.argv.slice(2)) {
  const B = (() => { try { return JSON.parse(fs.readFileSync(`${R}/${id}/build.json`, "utf8")); } catch { return { added: [] }; } })();
  for (const a of B.added) if (a.sheet && fs.existsSync(a.sheet)) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", a.sheet, "-vf", `scale=216:384:force_original_aspect_ratio=decrease,pad=216:384:(ow-iw)/2:(oh-ih)/2,drawbox=y=0:w=iw:h=34:color=black@0.7:t=fill,drawtext=fontfile='${FONT}':text='${esc(`${a.type} ${a.id}`).slice(0, 30)}':x=4:y=4:fontsize=12:fontcolor=yellow,drawtext=fontfile='${FONT}':text='${esc(id.replace(/^snaptik_|_v3$/g, "").slice(-6))}':x=4:y=19:fontsize=10:fontcolor=white`, tile()]);
}
const P = loadPatterns();
for (const [kind, K] of Object.entries(P.kinds)) {
  if (kind === "other") continue;
  const lines = [K.label.toUpperCase(), ...K.patterns.slice(0, 5).map((q) => `${q.size} ${q.move === "locked" ? "" : q.move} ${q.who.join("+") || "nobody"}${q.thing ? " +thing" : ""} ${q.place} x${q.n} (${q.videos.length}v)`)];
  const txt = `${T}/k${k + 1}.txt`; fs.writeFileSync(txt, lines.map((l) => esc(l).slice(0, 34)).join("\n"));
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x1d2433:s=216x384", "-frames:v", "1", "-vf", `drawtext=fontfile='${FONT}':textfile='${txt.replace(/^C:/, "C\\:")}':x=8:y=10:fontsize=11:fontcolor=white:line_spacing=6`, tile()]);
}
if (k) spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", `${T}/%03d.png`, "-vf", `tile=6x${Math.ceil(k / 6)}:padding=4:color=black`, "-frames:v", "1", `${R}/learned_sheet.jpg`]);
console.log(`${k} tiles -> ${R}/learned_sheet.jpg`);
