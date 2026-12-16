// THE BOARD SHEET (free): every line of a story as one card: its "see" sentence, then the line's stills (PASS / FAIL, the
// fallbacks marked), so a viewer can judge each picture against the sentence. -> <dir>/board_sheet.jpg
//   node scripts/threejsEngine/tools/boardSheet.mjs <story dir>
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const D = path.resolve(process.argv[2]), J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(D, f), "utf8")); } catch { return d; } };
const rows = J("rows_final.json") ?? J("rows.json"), board = J("board.json", { lines: [] }).lines, script = J("script.json");
const first = J("stills_first.json", []);
// the final still of each row: the newest png under stills/ for that row (the renderer's last round), else the first one
const R = J("render_result.json", {}), failing = new Set((R.fails ?? []).map((f) => Number((f.match(/^row (\d+)/) ?? [])[1]) - 1));
const pngOf = (i) => { const all = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); } }; walk(path.join(D, "stills")); return null; };
const T = path.join(D, "board_cards"); fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
const FONT = "C\\:/Users/Public/Zylo-threejs/scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf";
const clean = (s) => String(s ?? "").replace(/[%:\\']/g, " ").replace(/\s+/g, " ");
const wrap = (t, n) => { const out = []; let cur = ""; for (const w of clean(t).split(" ")) { if ((cur + " " + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += " " + w; } if (cur.trim()) out.push(cur.trim()); return out; };
// the still each row ended with: the feed of the renderer prints FEEDSHOT lines in the log (last one per n wins)
const log = fs.existsSync(path.join(D, "r.log")) ? fs.readFileSync(path.join(D, "r.log"), "utf8") : "";
const lastPng = {}; for (const l of log.split("\n")) if (l.startsWith("FEEDSHOT ")) { try { const x = JSON.parse(l.slice(9)); if (x.png) lastPng[x.n] = { png: x.png, ok: x.ok, safe: x.safe }; } catch { /* */ } }
for (const f of first) if (!lastPng[f.n] && f.png) lastPng[f.n] = { png: f.png, ok: f.ok };
let card = 0;
for (const B of board) {
  const idx = rows.map((r, i) => (r.line === B.line ? i : -1)).filter((i) => i >= 0).slice(0, 4);
  const tiles = idx.map((i) => { const x = lastPng[i + 1]; const out = path.join(T, `t_${i}.png`); const bad = failing.has(i), safe = !!rows[i]._safe;
    spawnSync("ffmpeg", ["-v", "error", "-y", ...(x?.png && fs.existsSync(x.png) ? ["-i", x.png] : ["-f", "lavfi", "-i", "color=c=0x333333:s=540x960"]), "-frames:v", "1", "-vf", `scale=150:266,drawbox=y=0:w=iw:h=20:color=black@0.6:t=fill,drawtext=fontfile='${FONT}':text='${i + 1} ${safe ? "FALLBACK" : bad ? "FAIL" : "PASS"}':x=4:y=3:fontsize=12:fontcolor=${safe ? "orange" : bad ? "red" : "yellow"}`, out]); return out; });
  while (tiles.length < 4) { const out = path.join(T, `blank_${card}_${tiles.length}.png`); spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x1d2433:s=150x266", "-frames:v", "1", out]); tiles.push(out); }
  const lines = [`L${B.line}  ${clean(script.lines[B.line - 1]?.text).slice(0, 60)}`, ...wrap(`SEE: ${B.see}`, 70).slice(0, 3), `HOW: ${(B.how ?? []).join(", ")}`];
  const tf = path.join(T, `c${card}.txt`); fs.writeFileSync(tf, lines.join("\n"));
  const out = path.join(T, `${String(card++).padStart(3, "0")}.png`);
  spawnSync("ffmpeg", ["-v", "error", "-y", ...tiles.flatMap((t) => ["-i", t]), "-filter_complex", `[0:v][1:v][2:v][3:v]hstack=inputs=4,pad=600:370:0:0:0x1d2433,drawtext=fontfile='${FONT}':textfile=${path.basename(tf)}:x=6:y=272:fontsize=12:fontcolor=white:line_spacing=5`, out], { cwd: T });
}
const n = card, rowsN = Math.ceil(n / 3);
spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", "%03d.png", "-vf", `tile=3x${rowsN}:padding=6:color=black`, "-frames:v", "1", "-q:v", "3", "../board_sheet.jpg"], { cwd: T });
console.log(`${n} lines -> ${path.join(D, "board_sheet.jpg")}`);
