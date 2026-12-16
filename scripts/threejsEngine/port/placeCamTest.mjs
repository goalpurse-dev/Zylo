// THE PLACES' OWN CAMERAS, TESTED (owner 2026-11-27: "fallbacks vary from 5 to 8 between runs; find what makes it vary"):
// the planner picked different town / room cameras each run and some of them fail the framing gate whoever stands on
// their spots. Every camera of every place is rendered with people on its tested spots (the narrator, + Mom on a
// second spot) at the given time, through the same gate; the results go to
// reference/blocky-worlds/threejs/place_cams_tested.json { time: { place: { cam: { pass, fails } } } } and the planner
// and the render's repairs use only the passing ones. Free (laptop GPU).
//   node scripts/threejsEngine/port/placeCamTest.mjs [--time night|day] [--only suburb,bedroom]
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { withReveals } from "./revealCams.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const TIME = arg("time", "night"), ONLY = String(arg("only", "")).split(",").filter(Boolean);
const V2P = path.join(ROOT, "reference", "blocky-worlds", "threejs", "v2places");
const ids = fs.readdirSync(V2P).filter((f) => f.endsWith(".json") && !f.startsWith("_") && !f.includes("+")).map((f) => f.slice(0, -5)).filter((id) => !ONLY.length || ONLY.includes(id));
const D = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", `_placecams_${TIME}`);
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, "voice"), { recursive: true });
const rows = [], lines = [], label = [], scenes = [];
for (const id of ids) {
  let P; try { const J = JSON.parse(fs.readFileSync(path.join(V2P, `${id}.json`), "utf8")); P = withReveals(J.__payload ?? J); } catch { continue; }
  const first = lines.length + 1;
  for (const [cam, c] of Object.entries(P.cameras ?? {})) {
    if (c.opener || c.keys || c.shot === "top" || c.creature || c.reveal) continue;   // aerials / openers / creature reveals are tested with their own moments
    // (pass A: a camera is fine on one spot and blocked on another) EVERY spot of the camera on its own, + the pair
    const spots = c.people ?? [], tests = spots.length ? [...spots.map((sp) => [sp]), ...(spots.length > 1 ? [spots.slice(0, 2)] : [])] : [[]];
    for (const set of tests) {
      lines.push({ text: `the ${id.replace(/_/g, " ")} ${cam.replace(/_/g, " ")} tonight`, speaker: "narrator" });
      rows.push({ line: lines.length, from_word: 0, place: id, cam, people: set.map((sp, k) => ({ id: k ? "mom" : "me", spot: sp, pose: k ? "talk" : "look_back", face: "worried", facing: "camera" })) });
      label.push(`${id} / ${cam} / ${set.join("+") || "-"}`);
    }
  }
  if (lines.length >= first) scenes.push({ scene: scenes.length + 1, lines: Array.from({ length: lines.length - first + 1 }, (_, k) => first + k), place: id, time: TIME, weather: "clear" });
}
const W = []; let t = 0.2; for (const l of lines) for (const w of l.text.split(" ")) { W.push({ word: w, start: t, end: t + 0.25 }); t += 0.3; }
fs.writeFileSync(path.join(D, "voice", "words.json"), JSON.stringify(W));
fs.writeFileSync(path.join(D, "script.json"), JSON.stringify({ title: "place cameras", lines }));
fs.writeFileSync(path.join(D, "objects.json"), JSON.stringify([{ id: "me", kind: "person", resolve: "catalogue", catalogue_id: "me", name: "me", words: ["I"] }, { id: "mom", kind: "person", resolve: "catalogue", catalogue_id: "mom", name: "Mom", words: ["mom"] }]));
const towns = ids.filter((id) => { try { return (JSON.parse(fs.readFileSync(path.join(V2P, `${id}.json`), "utf8")).kind ?? "") === "town"; } catch { return false; } });
fs.writeFileSync(path.join(D, "plan.json"), JSON.stringify({ town: towns[0] ?? ids[0], side_sets: ids.filter((x) => x !== (towns[0] ?? ids[0])), scenes, cast: [{ id: "me", name: "me", kind: "person", library: "me" }, { id: "mom", name: "Mom", kind: "person", library: "mom" }] }));
fs.writeFileSync(path.join(D, "checks.json"), JSON.stringify({ problems: [] }));
fs.writeFileSync(path.join(D, "rows.json"), JSON.stringify(rows));
const env = { ...process.env }; delete env.THREEJS_POD; delete env.ANTHROPIC_API_KEY;
console.log(`${rows.length} cameras in ${scenes.length} places at ${TIME}`);
await new Promise((res) => { const p = spawn(process.execPath, [path.join(ROOT, "scripts/threejsEngine/port/renderV2.mjs"), "--dir", D, "--ai", "0", "--no-repair"], { cwd: ROOT, env }); p.stdout.on("data", (b) => { const l = String(b); if (/stills:/.test(l)) process.stdout.write(l.slice(0, 200)); }); p.stderr.on("data", (b) => process.stderr.write(String(b).slice(0, 300))); p.on("close", res); });
const first = JSON.parse(fs.readFileSync(path.join(D, "stills_first.json"), "utf8"));
const out = {};
label.forEach((lab, i) => {
  const [pid, cam, set] = lab.split(" / "), x = first.find((y) => y.n === i + 1), c = ((out[pid] ??= {})[cam] ??= { pass: false, fails: [], spots: {} });
  if (set.includes("+")) c.pair = !!x?.ok; else if (set !== "-") c.spots[set] = { pass: !!x?.ok, fails: (x?.fails ?? ["no still"]).slice(0, 2) };
  if (set === "-") { c.pass = !!x?.ok; c.fails = (x?.fails ?? ["no still"]).slice(0, 2); }
});
// a camera passes when at least one of its spots passes (the planner is offered only the passing spots)
for (const cams of Object.values(out)) for (const c of Object.values(cams)) if (Object.keys(c.spots).length) { c.pass = Object.values(c.spots).some((v) => v.pass); c.fails = Object.values(c.spots).filter((v) => !v.pass).flatMap((v) => v.fails).slice(0, 2); }
const F = path.join(ROOT, "reference", "blocky-worlds", "threejs", "place_cams_tested.json");
const all = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, "utf8")) : {}; all[TIME] = { ...(all[TIME] ?? {}), ...out, tested: new Date().toISOString() };
fs.writeFileSync(F, JSON.stringify(all, null, 1));
let p = 0, n = 0; for (const [pid, cams] of Object.entries(out)) { const ok = Object.values(cams).filter((v) => v.pass).length; p += ok; n += Object.keys(cams).length; console.log(pid.padEnd(22), `${ok}/${Object.keys(cams).length}`, Object.entries(cams).filter(([, v]) => !v.pass).map(([c, v]) => `${c}(${String(v.fails[0]).slice(0, 40)})`).join(" ")); }
console.log(`total ${p}/${n} pass at ${TIME}`);
