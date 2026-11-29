// THE STILL-MATCHING STUDY (owner 2026-11-28): for each reference still, OUR ENGINE'S REQUEST for the same frame (a place,
// a time, people with a pose / face / where they stand, things, a camera), drawn and scored against the still
// (stillMatch.mjs), then the camera is searched in rounds (turn around the subject, distance, height, aim, lens) until the
// score reaches the bar or stops improving. A try only counts when it passes the framing gate (nothing cut off, blocked,
// or inside a piece). Free (the laptop GPU). INTERNAL: we learn generic camera / framing numbers, never their designs.
//   node scripts/threejsEngine/tools/stillStudy.mjs <study dir> [--only ref_06] [--rounds 4] [--bar 85]
// <study dir>/requests.json: [{ id, ref (png), line, place, time, cam: {loc, tgt, lens}, actors: [...], props: [...] }]
// -> <study dir>/out/<id>/ (each round's stills), result.json (best request + score per still), compare_sheet.jpg
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { stillMatch } from "./stillMatch.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const DIR = path.resolve(argv[0]), ROUNDS = Number(arg("rounds", 4)), BAR = Number(arg("bar", 85)), ONLY = arg("only");
const C2 = "/reference/blocky-worlds/threejs/cast2", V2 = "/reference/blocky-worlds/threejs/v2places";
const MOVES = (await import("../v2src/moves.mjs")).readMoves().moves;
const LIBP = JSON.parse(fs.readFileSync(path.join(ROOT, "reference/blocky-worlds/threejs/library/props.json"), "utf8"));

const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");
/** one request + a list of cameras -> a job (one shot per camera) */
function jobOf(R, cams) {
  // animals are things (a static GLB each), never actors
  const isA = (a) => a.asset.startsWith("animal_") || a.asset.startsWith("ent_"), people = (R.actors ?? []).filter((a) => !isA(a)), animals = (R.actors ?? []).filter(isA);
  const assets = {}; for (const a of people) assets[a.asset] = { glb: `${C2}/${a.asset}.glb`, meta: `${C2}/${a.asset}.json` };
  const things = {}; for (const a of animals) things[a.asset] = { glb: `${C2}/${a.asset}.glb` };
  const recipes = {}; for (const p of R.props ?? []) if (LIBP[p.recipe]) recipes[p.recipe] = LIBP[p.recipe];
  const shots = cams.map((c, k) => ({ t0: k * 1.5, t1: k * 1.5 + 1.5, size: R.size ?? "medium", light: "lit", cam: { loc: c.loc, tgt: c.tgt, lens: c.lens, move: "locked" },
    actors: people.map((a) => ({ id: a.id, asset: a.asset, at: a.at, rot: a.rot ?? 0, clips: a.pose ? [[0, "move", { poses: MOVES[a.pose] ?? [a.pose, a.pose, a.pose], dur: 1.5, travel: 0 }]] : [[0, a.clip ?? "idle"]], faces: [[0, a.face ?? "neutral"]], gestures: [], ...(a.lookAt ? { lookAt: a.lookAt } : {}), ...(a.tag ? { tag: a.tag } : {}) })),
    props: R.props ?? [], things: animals.map((a) => ({ id: a.asset, at: a.at, rot: a.rot ?? 0 })), monsters: [] }));
  return { width: 540, height: 960, fps: 30, duration: cams.length * 1.5, assets, things, recipes, monsters: {}, set: { kind: "place", payload: `${V2}/${R.place}.json`, time: R.time ?? "day", states: {}, texts: R.texts ?? {} }, shots, words: [], captions: false };
}
function draw(dir, R, cams) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "job.json"), JSON.stringify(jobOf(R, cams)));
  fs.writeFileSync(path.join(dir, "gate.json"), JSON.stringify(cams.map((_, k) => ({ t: k * 1.5 + 0.9, meta: { subjects: R.subjects ?? (R.actors ?? []).filter((a) => !a.asset.startsWith("animal")).map((a) => a.id).slice(0, 2), size: R.size ?? "medium", cam: "study", indoor: !!R.indoor } }))));
  const r = spawnSync("node", [path.join(ROOT, "scripts/threejsEngine/port/gateStills.mjs"), dir], { encoding: "utf8", maxBuffer: 1 << 26, cwd: ROOT });
  if (r.status) throw new Error(`render failed: ${(r.stderr || r.stdout).slice(-300)}`);
  return JSON.parse(fs.readFileSync(path.join(dir, "gate_out.json"), "utf8"));
}
/** a camera moved: turn around the aim point (deg), distance scale, height (+units), aim height (+units), lens */
function moved(c, { yaw = 0, dist = 1, up = 0, aim = 0, lens = 1, side = 0 }) {
  const d = c.loc.map((v, i) => v - c.tgt[i]), a = (yaw * Math.PI) / 180;
  const dx = d[0] * Math.cos(a) - d[1] * Math.sin(a), dy = d[0] * Math.sin(a) + d[1] * Math.cos(a);
  const h = Math.hypot(d[0], d[1]) || 1, sx = (-d[1] / h) * side, sy = (d[0] / h) * side;
  return { loc: [c.tgt[0] + dx * dist + sx, c.tgt[1] + dy * dist + sy, c.tgt[2] + d[2] * dist + up], tgt: [c.tgt[0] + sx, c.tgt[1] + sy, c.tgt[2] + aim], lens: Math.max(12, Math.min(70, c.lens * lens)) };
}
const STEPS = [{ yaw: 12 }, { yaw: -12 }, { dist: 0.85 }, { dist: 1.18 }, { up: 0.8 }, { up: -0.8 }, { aim: 0.5 }, { aim: -0.5 }, { lens: 1.15 }, { lens: 0.87 }, { side: 0.8 }, { side: -0.8 }];
const half = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, ["dist", "lens"].includes(k) ? 1 + (v - 1) / 2 : v / 2]));

const reqs = JSON.parse(fs.readFileSync(path.join(DIR, "requests.json"), "utf8")).filter((r) => !ONLY || ONLY.split(",").includes(r.id));
const resultF = path.join(DIR, "result.json"), results = fs.existsSync(resultF) ? JSON.parse(fs.readFileSync(resultF, "utf8")) : {};
for (const R of reqs) {
  const ref = path.resolve(DIR, R.ref), out = path.join(DIR, "out", R.id), hist = [];
  let best = null, cam = R.cam, steps = STEPS;
  for (let round = 0; round <= ROUNDS; round++) {
    const cams = round === 0 ? [cam] : steps.map((s) => moved(best.cam, s));
    const G = draw(path.join(out, `r${round}`), R, cams);
    G.forEach((g, k) => { const m = stillMatch(g.png, ref); const x = { round, cam: cams[k], score: m.score, m, fails: g.fails, png: g.png }; hist.push(x); if (!g.fails.length && (!best || x.score > best.score)) best = x; });
    if (!best) { const any = hist.reduce((a, x) => (!a || x.score > a.score ? x : a), null); best = { ...any, gateFailed: true }; }
    console.log(`${R.id} round ${round}: best ${best.score}${best.gateFailed ? " (gate fails: " + best.fails[0] + ")" : ""}`);
    if (best.score >= BAR) break;
    const prev = hist.filter((x) => x.round < round && !x.fails.length).reduce((a, x) => Math.max(a, x.score), -1);
    if (round > 0 && best.score <= prev) steps = steps.map(half);   // no gain: smaller steps
  }
  results[R.id] = { line: R.line, place: R.place, score: best.score, parts: { layout: best.m.layout, colour: best.m.colour, balance: best.m.balance }, gatePass: !best.gateFailed, fails: best.fails, cam: best.cam, png: rel(best.png), ref: rel(ref), tries: hist.length, first: hist[0].score };
  fs.writeFileSync(resultF, JSON.stringify(results, null, 1));
}
// the sheet: reference | our best, per still, with the score
const ids = Object.keys(results).sort();
const tiles = ids.flatMap((id) => [[path.join(ROOT, results[id].ref), `${id} ref`], [path.join(ROOT, results[id].png), `ours ${results[id].score}`]]);
const cols = 6, f = path.join(DIR, "compare_sheet.jpg");
spawnSync("ffmpeg", ["-v", "error", "-y", ...tiles.flatMap(([p]) => ["-i", p]), "-filter_complex", tiles.map(([, t], i) => `[${i}:v]scale=180:320,drawtext=fontfile=scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:text='${t.replace(/[:'%,]/g, " ")}':x=4:y=4:fontsize=13:fontcolor=yellow:borderw=2[v${i}]`).join(";") + ";" + tiles.map((_, i) => `[v${i}]`).join("") + `xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${(i % cols) * 180}_${Math.floor(i / cols) * 320}`).join("|")}`, f], { cwd: ROOT });
console.log(JSON.stringify(Object.fromEntries(ids.map((id) => [id, `${results[id].first} -> ${results[id].score}${results[id].gatePass ? "" : " (gate fails)"}`])), null, 1), "\nsheet:", f);
