// THE REFERENCE SHEET (free): one card per beat of a reference video (beats.json, written after looking at every frame):
// 3 frames across the beat + the words + what is shown, where things stand / how far apart, how they move, and how the
// picture matches the words; a header card with the measured numbers. -> references/<id>/reference_sheet_N.jpg
//   node scripts/threejsEngine/tools/refSheet.mjs <video> <reference folder>
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const [video, D] = process.argv.slice(2);
const B = JSON.parse(fs.readFileSync(`${D}/beats.json`, "utf8")), T = `${D}/sheet_cards`;
fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
const FONT = "C\\:/Users/Public/Zylo-threejs/scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf";
const clean = (s) => String(s).replace(/[%:\\']/g, " ").replace(/\s+/g, " ");
const wrap = (t, n) => { const out = []; let cur = ""; for (const w of clean(t).split(" ")) { if ((cur + " " + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += " " + w; } if (cur.trim()) out.push(cur.trim()); return out; };
const txtFile = (name, lines) => { const f = `${T}/${name}.txt`; fs.writeFileSync(f, lines.join("\n")); return f.replace(/^C:/, "C\\:"); };
// the header card
const hdr = txtFile("000h", B.header.flatMap((l) => wrap(l, 64)));
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x1d2433:s=456x470", "-frames:v", "1", "-vf", `drawtext=fontfile='${FONT}':textfile='${hdr}':x=10:y=12:fontsize=12:fontcolor=white:line_spacing=7`, `${T}/000.png`]);
B.beats.forEach((b, k) => {
  const id = String(k + 1).padStart(3, "0"), fr = b.t.map((t, j) => { const f = `${T}/${id}_${j}.png`; spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=150:266:force_original_aspect_ratio=decrease,pad=150:266:(ow-iw)/2:(oh-ih)/2", f]); return f; });
  const lines = [`${k + 1}.  ${b.t[0].toFixed(1)}-${b.t[2].toFixed(1)} s`, ...wrap(`"${b.words}"`, 62).slice(0, 2), ...wrap(`SHOWS: ${b.shows}`, 62).slice(0, 2), ...wrap(`WHERE: ${b.where}`, 62).slice(0, 2), ...wrap(`MOVE: ${b.move}`, 62).slice(0, 1), ...wrap(`WORDS: ${b.match}`, 62).slice(0, 2)];
  const tf = txtFile(id, lines);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", fr[0], "-i", fr[1], "-i", fr[2], "-filter_complex", `[0:v][1:v][2:v]hstack=inputs=3,pad=456:470:3:0:0x1d2433,drawtext=fontfile='${FONT}':textfile='${tf}':x=8:y=272:fontsize=11:fontcolor=white:line_spacing=5`, `${T}/${id}.png`]);
});
const n = B.beats.length + 1, per = 20;
for (let s = 0; s * per < n; s++) spawnSync("ffmpeg", ["-v", "error", "-y", "-start_number", String(s * per), "-framerate", "1", "-i", "%03d.png", "-vf", "tile=4x5:padding=6:color=black", "-frames:v", "1", "-q:v", "3", `../reference_sheet_${s + 1}.jpg`], { cwd: T });
console.log(`${n} cards -> ${Math.ceil(n / per)} sheets in ${D}`);
