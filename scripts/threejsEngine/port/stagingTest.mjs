// THE STAGING RECIPES, TESTED (owner 2026-11-27): every recipe x camera rendered through the framing gate on the laptop GPU
// (free), in the suburb at the given time, with a real story vehicle (a parts-library bus by default). Writes
// reference/blocky-worlds/threejs/staging_tested.json { time: { recipe: { cam: { pass, fails } } } } (the planner is
// offered only the passing cameras) + a labelled contact sheet.
//   node scripts/threejsEngine/port/stagingTest.mjs [--time night|day] [--only recipe,recipe]
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
process.env.THREEJS_STAGING_TEST = "1";   // the learned moments still being tested are included here
const { RECIPES, STREETS } = await import("./staging.mjs");
import { busRecipe } from "./vehicles.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const TIME = arg("time", "night"), ONLY = String(arg("only", "")).split(",").filter(Boolean);
const D = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", process.argv.includes("--clip") ? `_clip_bus_wave_${TIME}` : `_staging_${TIME}`);
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, "voice"), { recursive: true });
// the story vehicle
const bus = busRecipe({ what: "The bus" });   // the built bus at a real bus's size (vehicles.mjs)
fs.writeFileSync(path.join(D, "built_props.json"), JSON.stringify({ bus }));
const objects = [{ id: "bus", kind: "object", resolve: "build", name: "The bus", words: ["bus"], main: true, attach: "ground", recipe: bus, built: true },
  { id: "me", kind: "person", resolve: "catalogue", catalogue_id: "me", name: "me", words: ["I", "me"] }, { id: "mom", kind: "person", resolve: "catalogue", catalogue_id: "mom", name: "Mom", words: ["mom"] }];
const rows = [], lines = [], label = [];
for (const [rid, R] of Object.entries(RECIPES)) {
  if (ONLY.length && !ONLY.includes(rid)) continue;
  const S = R.make({ street: STREETS.suburb, vehicle: { rid: "bus", size: [1, 1, 1] }, dur: 2 });
  for (const cam of Object.keys(S?.cams ?? {})) {
    const li = lines.length + 1;
    lines.push({ text: `${rid.replace(/_/g, " ")} ${cam.replace(/_/g, " ")} in the street tonight`, speaker: "narrator" });
    const two = R.needs.includes("two people"), crowd = R.needs.includes("crowd");
    rows.push({ line: li, from_word: 0, place: "suburb", cam: "pave_two", people: [{ id: "me", spot: "pave_left", pose: "stand", face: "worried" }, ...(two ? [{ id: "mom", spot: "pave_mid", pose: "talk", face: "neutral" }] : [])], ...(crowd ? { crowd: { n: 7, action: "wave" } } : {}), stage: { recipe: rid, cam, people: two ? (rid === "walk_up" ? ["mom", "me"] : ["me", "mom"]) : ["me"] } });
    label.push(`${rid} / ${cam}`);
  }
}
// --clip: a short finished clip instead of the stills test: the bus comes down the street past the line of people
// waving (Mom among them), then drives away; each shot ~2.5 s, rendered on the laptop GPU with a silent track
const CLIP = process.argv.includes("--clip");
if (CLIP) {
  rows.length = 0; lines.length = 0; label.length = 0;
  const shots = [["vehicle_drive", "front_three_quarter", "Here comes the bus, slow and quiet down our street"], ["wave_at_vehicle", "along_the_line", "Everybody on the pavement waves at the bus as it passes"],
    ["wave_at_vehicle", "over_their_shoulders", "Mom waves too, a big smile and a stiff arm, like always"], ["vehicle_drive", "behind_leaving", "And the bus rolls on down the street without stopping"]];
  shots.forEach(([rid, cam, text], k) => { lines.push({ text, speaker: "narrator" }); rows.push({ line: k + 1, from_word: 0, place: "suburb", cam: "pave_two", people: rid === "wave_at_vehicle" ? [{ id: "mom", spot: "pave_mid", pose: "wave", face: "big_smile" }] : [], ...(rid === "wave_at_vehicle" ? { crowd: { n: 7, action: "wave" } } : {}), objects: [{ id: "bus", at: "ground" }], stage: { recipe: rid, cam, pace: "slow", people: rid === "wave_at_vehicle" ? ["mom"] : [] } }); label.push(`${rid} / ${cam}`); });
}
const W = []; let t = 0.2;
for (const l of lines) { const ws = l.text.split(" "), per = CLIP ? 2.5 / ws.length : 0.3; for (const w of ws) { W.push({ word: w, start: t, end: t + per * 0.85 }); t += per; } }
if (CLIP) spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", String(t + 0.5), path.join(D, "voice", "audio_mix.wav")]);
fs.writeFileSync(path.join(D, "voice", "words.json"), JSON.stringify(W));
fs.writeFileSync(path.join(D, "script.json"), JSON.stringify({ title: "staging test", lines }));
fs.writeFileSync(path.join(D, "objects.json"), JSON.stringify(objects));
fs.writeFileSync(path.join(D, "plan.json"), JSON.stringify({ town: "suburb", side_sets: [], scenes: [{ scene: 1, lines: lines.map((_, i) => i + 1), place: "suburb", time: TIME, weather: "clear" }], cast: [{ id: "me", name: "me", kind: "person", library: "me" }, { id: "mom", name: "Mom", kind: "person", library: "mom" }] }));
fs.writeFileSync(path.join(D, "checks.json"), JSON.stringify({ problems: [] }));
fs.writeFileSync(path.join(D, "rows.json"), JSON.stringify(rows));
const env = { ...process.env }; delete env.THREEJS_POD; delete env.ANTHROPIC_API_KEY;
const first = new Map();
await new Promise((res) => {
  const p = spawn(process.execPath, [path.join(ROOT, "scripts/threejsEngine/port/renderV2.mjs"), "--dir", D, "--ai", "0", "--no-repair", ...(CLIP ? ["--final"] : [])], { cwd: ROOT, env });
  let buf = ""; p.stdout.on("data", (b) => { buf += b; const parts = buf.split("\n"); buf = parts.pop(); for (const l of parts) { const m = l.match(/^FEEDSHOT (.*)$/); if (m) { const x = JSON.parse(m[1]); if (!first.has(x.n)) first.set(x.n, x); } else if (/camera|stills:|REFUSED|RENDERS/.test(l)) console.log(l.slice(0, 200)); } });
  p.stderr.on("data", (b) => process.stderr.write(String(b).slice(0, 300))); p.on("close", res);
});
for (const x of JSON.parse(fs.readFileSync(path.join(D, "stills_first.json"), "utf8"))) first.set(x.n, x);
const out = {};
label.forEach((lab, i) => { const [rid, cam] = lab.split(" / "), x = first.get(i + 1); (out[rid] ??= {})[cam] = { pass: !!x?.ok, fails: (x?.fails ?? ["no still"]).slice(0, 2) }; });
const F = path.join(ROOT, "reference", "blocky-worlds", "threejs", "staging_tested.json");
const all = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, "utf8")) : {}; all[TIME] = { ...(all[TIME] ?? {}), ...out, tested: new Date().toISOString() };
if (!CLIP) fs.writeFileSync(F, JSON.stringify(all, null, 1));
// the labelled sheet
const sh = path.join(D, "tsheet"); fs.mkdirSync(sh, { recursive: true });
const esc = (s) => String(s).replace(/[:'%,\\]/g, " ");
label.forEach((lab, i) => { const x = first.get(i + 1); if (!x?.png) return; spawnSync("ffmpeg", ["-v", "error", "-y", "-i", x.png, "-vf", `scale=270:480,drawbox=y=0:w=iw:h=54:color=black@0.75:t=fill,drawtext=fontfile=scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:text='${esc(lab)}':x=5:y=5:fontsize=12:fontcolor=white,drawtext=fontfile=scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:text='${x.ok ? "PASS" : esc("FAIL " + (x.fails[0] ?? "")).slice(0, 44)}':x=5:y=26:fontsize=12:fontcolor=${x.ok ? "lime" : "red"}`, path.join(sh, `${String(i + 1).padStart(3, "0")}.png`)], { cwd: ROOT }); });
const n = fs.readdirSync(sh).length;
if (n) spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", path.join(sh, "%03d.png"), "-vf", `tile=6x${Math.ceil(n / 6)}:padding=4:color=black`, "-frames:v", "1", path.join(D, "staging_sheet.jpg")]);
for (const [rid, cams] of Object.entries(out)) console.log(rid.padEnd(24), Object.entries(cams).map(([c, v]) => `${c}:${v.pass ? "PASS" : "FAIL(" + v.fails[0]?.slice(0, 50) + ")"}`).join("  "));
console.log("sheet:", path.join(D, "staging_sheet.jpg"));
