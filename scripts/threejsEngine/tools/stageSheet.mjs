// THE STAGED STORYBOARD (owner 2026-11-29, point 8: "each line's picture sentence under its shots"): from a stager folder
// (strips.json + stage_board.json + script.json) one sheet per line: every shot as a row of its 4 frames, the line's words
// and its PICTURE sentence under them, the staging check's notes in red. Optionally "this morning's" shots of the same line
// (a folder of shot_<n>_v1_big.jpg + its rows.json) in a column on the left. Free.
//   node scripts/threejsEngine/tools/stageSheet.mjs --dir <threejs-review> [--before <folder with shot jpgs + rows.json>] [--out <folder>]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const DIR = path.resolve(arg("dir")), OUT = path.resolve(arg("out", path.join(DIR, "stage_sheets", "board"))), BEFORE = arg("before");
const J = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const S = J(path.join(DIR, "strips.json")), B = J(path.join(DIR, "stage_board.json")), script = J(path.join(DIR, "script.json")), RW = J(path.join(DIR, "rows.json"));
const before = BEFORE ? (() => { const rows = J(path.join(BEFORE, "rows.json")); return rows.map((r, i) => ({ line: r.line, img: [`shot_${i + 1}_v1_big.jpg`, `shot_${i + 1}_v1.jpg`].map((f) => path.join(BEFORE, f)).find((f) => fs.existsSync(f)) ?? null })); })() : [];
fs.mkdirSync(OUT, { recursive: true });
const py = String.raw`
import sys, json, textwrap
from PIL import Image, ImageDraw, ImageFont
spec = json.loads(open(sys.argv[1], encoding="utf8").read())
W, H, G = 180, 320, 3
try: F = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 15); FB = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 16)
except Exception: F = FB = ImageFont.load_default()
bw = (W + G) * (1 if spec["before"] else 0)
textH = 26 + 20 * len(textwrap.wrap(spec["words"], 100)) + 20 * len(textwrap.wrap("PICTURE: " + spec["picture"], 95)) + 18 * sum(len(textwrap.wrap(n, 110)) for n in spec["notes"][:6]) + 10
rows = max(len(spec["shots"]), len(spec["before"]))
im = Image.new("RGB", (bw + (W + G) * 3 + 230, rows * (H + G) + textH + 30), (16, 16, 20)); d = ImageDraw.Draw(im)
if spec["before"]: d.text((4, 4), "THIS MORNING", fill=(200, 200, 200), font=FB)
d.text((bw + 4, 4), "STAGED (start, middle, end of each shot)", fill=(200, 230, 255), font=FB)
for i, p in enumerate(spec["before"]):
  if p:
    try: im.paste(Image.open(p).convert("RGB").resize((W, H)), (0, 26 + i * (H + G)))
    except Exception: pass
for i, sh in enumerate(spec["shots"]):
  for j, p in enumerate(sh["strip"]):
    try: im.paste(Image.open(p).convert("RGB").resize((W, H)), (bw + j * (W + G), 26 + i * (H + G)))
    except Exception: pass
  y = 26 + i * (H + G) + 8
  for k, ln in enumerate(textwrap.wrap(sh["label"], 26)[:9]): d.text((bw + 3 * (W + G) + 8, y + 18 * k), ln, fill=(230, 230, 230), font=F)
y = 26 + rows * (H + G) + 6
for ln in textwrap.wrap(spec["words"], 100): d.text((8, y), ln, fill=(255, 255, 255), font=F); y += 20
for ln in textwrap.wrap("PICTURE: " + spec["picture"], 95): d.text((8, y), ln, fill=(255, 225, 120), font=FB); y += 20
for n in spec["notes"][:6]:
  for ln in textwrap.wrap(n, 110): d.text((8, y), ln, fill=(255, 120, 120), font=F); y += 18
im.save(sys.argv[2], quality=82)
`;
const pyf = path.join(OUT, "_sheet.py"); fs.writeFileSync(pyf, py);
const lines = [...new Set(S.map((x) => x.line))].sort((a, b) => a - b), made = [];
for (const li of lines) {
  const st = B.lines.find((x) => x.line === li) ?? {}, shots = S.filter((x) => x.line === li);
  const spec = { words: `${li}. ${script.lines[li - 1]?.text ?? ""}`, picture: st.picture ?? "(none)", notes: (B.notes?.[li] ?? []).map((n) => `check: ${n}`),
    shots: shots.map((x) => { const rw = RW[x.n - 1] ?? {}, sh = { recipe: rw._recipe, subject: rw._subject, size: rw.camera?.shot ?? "", angle: rw._split ? "(split)" : "" }; return { strip: x.strip, label: `shot ${x.n}: ${sh.recipe && sh.recipe !== "none" ? `${sh.recipe} ` : ""}${sh.subject ?? ""} ${sh.size ?? ""} ${sh.angle ?? ""}${x.fails?.length ? ` | gate: ${x.fails.join("; ")}` : ""}` }; }),
    before: before.filter((b) => b.line === li).map((b) => b.img) };
  const sf = path.join(OUT, `_spec_${li}.json`), f = path.join(OUT, `line_${String(li).padStart(2, "0")}.jpg`);
  fs.writeFileSync(sf, JSON.stringify(spec));
  const r = spawnSync("python", [pyf, sf, f], { encoding: "utf8" }); if (r.status) { console.error(r.stderr.slice(-400)); continue; }
  made.push(f);
}
console.log(JSON.stringify({ sheets: made.length, out: OUT }));
