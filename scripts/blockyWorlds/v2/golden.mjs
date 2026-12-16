// IN THIS TOWN v2: THE GOLDEN SET (docs/in-this-town-takeover/04-the-plan.md section 5): the 12 fixed topics, written by
// the writer, planned by the planner, free checks + automatic fixes + stills, NO hand fixes. One topic at a time.
// Per topic a storyboard sheet; one overview sheet; summary.json (shots passing, what the automatic fixes did, cost).
//   node --env-file=.env.local scripts/blockyWorlds/v2/golden.mjs --round 1 --yes [--cap-each 0.24] [--only 3,7]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..", "..", "..");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
export const GOLDEN = [
  "Every house must keep its porch light on at night, or the shadow comes to the door",
  "Every mailbox eats one letter a night, and nobody knows where they go",
  "Every time you say sorry, a flower grows on your head",
  "Every family paints a yellow footprint path from its door; the fog only takes people who step off it",
  "Every time you lie, your nose lights up",
  "At midnight every house must ring its own doorbell three times, or something else rings it",
  "Every time someone yawns, a pillow falls from the sky",
  "Your shadow does what you really want to do",
  "Grandma's knitting decides tomorrow's weather",
  "Once a year the giant crab from the drain comes to collect lost socks",
  "The town clock eats one minute from whoever is late",
  "my brother keeps stealing my snacks",
];
const ROUND = Number(arg("round", 1));
const OUT = path.join(ROOT, "reference", "blocky-worlds", "golden-v2", `round-${ROUND}`);
fs.mkdirSync(OUT, { recursive: true });
const only = arg("only") ? arg("only").split(",").map(Number) : null;
const capEach = Number(arg("cap-each", 0.5));   // per topic: the worst-case booking of a planner call is $0.15 (real ~$0.04)
const CAP_ROUND = Number(arg("cap", 3));          // the round's REAL spend never passes this (checked before each topic)
const spentIn = (n) => { const f = path.join(folder(n), "costs.json"); return fs.existsSync(f) ? Object.values(JSON.parse(fs.readFileSync(f, "utf8"))).reduce((x, y) => x + Number(y), 0) : 0; };
const spentSoFar = () => GOLDEN.reduce((a, _, i) => a + spentIn(i + 1), 0);
const log = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}`; console.log(l); fs.appendFileSync(path.join(OUT, "golden.log"), l + "\n"); };
const folder = (n) => path.join(ROOT, "reference", "blocky-worlds", "v2", `story_golden${ROUND}_${String(n).padStart(2, "0")}`);
if (!has("yes")) { console.log(`round ${ROUND}: ${GOLDEN.length} topics, at most $${capEach} each; add --yes`); process.exit(0); }

for (const [i, topic] of GOLDEN.entries()) {
  const n = i + 1;
  if (only && !only.includes(n)) continue;
  const left = CAP_ROUND - spentSoFar();
  if (left < 0.25) { log(`topic ${n}: SKIPPED: the round has $${left.toFixed(3)} of its $${CAP_ROUND} left`); continue; }
  log(`topic ${n}: ${topic} (spent so far $${spentSoFar().toFixed(3)})`);
  const r = spawnSync("node", ["--env-file=.env.local", path.join(HERE, "storyMake.mjs"), "--name", `golden${ROUND}_${String(n).padStart(2, "0")}`, "--topic", topic, "--yes", "--cap", String(+Math.min(capEach, left + spentIn(n)).toFixed(3)), "--to", "stills", "--novoice"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 27 });
  if (r.status) log(`topic ${n}: STOPPED: ${String(r.stderr).trim().split("\n").slice(-3).join(" | ").slice(0, 400)}`);
  else log(`topic ${n}: done`);
}

// ---- the summary + the sheets
const summary = [];
for (const [i, topic] of GOLDEN.entries()) {
  const n = i + 1, F = folder(n);
  if (!fs.existsSync(F)) { summary.push({ n, topic, missing: true }); continue; }
  const read = (f) => (fs.existsSync(path.join(F, f)) ? JSON.parse(fs.readFileSync(path.join(F, f), "utf8")) : null);
  const res = read("rows.json") ?? {}, checks = read("checks.json"), costs = read("costs.json") ?? {}, script = read("script.json");
  const runlog = fs.existsSync(path.join(F, "run.log")) ? fs.readFileSync(path.join(F, "run.log"), "utf8") : "";
  const shots = Object.values(res).filter((v) => v && typeof v === "object" && "fails" in v);
  summary.push({
    n, topic, title: script?.script?.title ?? null, tell: script?.script?.tell ?? null,
    lines: script?.script?.lines?.length ?? 0, shots: shots.length, passing: shots.filter((v) => !v.fails.length).length,
    failing: Object.entries(res).filter(([, v]) => v?.fails?.length).map(([k, v]) => `shot ${k}: ${v.fails.join("; ")}`),
    free_check_problems_left: checks?.problems ?? null, composition: checks?.composition ?? null,
    automatic_fixes: runlog.split("\n").filter((l) => /plan try|auto fix|fix try|re-plan did not|the hook:/.test(l)).map((l) => l.replace(/^\[[\d:]+\] /, "")),
    writer_problems: script?.problems ?? [],
    cost: +Object.values(costs).reduce((a, b) => a + Number(b), 0).toFixed(4),
  });
  if (fs.existsSync(path.join(F, "storyboard_final.jpg"))) fs.copyFileSync(path.join(F, "storyboard_final.jpg"), path.join(OUT, `${String(n).padStart(2, "0")}.jpg`));
}
fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify(summary, null, 1));
// the overview: every topic's sheet, the same width, the same height, 4 x 3 (with its number and passing count)
const tiles = path.join(OUT, "tiles"); fs.rmSync(tiles, { recursive: true, force: true }); fs.mkdirSync(tiles);
let k = 0;
for (const s of summary) {
  const src = path.join(OUT, `${String(s.n).padStart(2, "0")}.jpg`);
  const dst = path.join(tiles, `t_${String(++k).padStart(2, "0")}.png`);
  const label = `${s.n}. ${(s.title ?? s.topic).replace(/[':,%\\]/g, " ").slice(0, 40)}  ${s.passing ?? 0}/${s.shots ?? 0}`;
  if (fs.existsSync(src)) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", `scale=720:-1,pad=720:1280:0:60:color=0x15171c,crop=720:1280:0:0,drawtext=text='${label}':x=12:y=14:fontsize=30:fontcolor=white`, dst]);
  else spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x15171c:s=720x1280", "-frames:v", "1", "-vf", `drawtext=text='${label} (no sheet)':x=12:y=14:fontsize=30:fontcolor=white`, dst]);
}
spawnSync("ffmpeg", ["-v", "error", "-y", "-start_number", "1", "-i", path.join(tiles, "t_%02d.png"), "-vf", "tile=4x3:color=0x15171c:padding=8", "-frames:v", "1", "-q:v", "3", path.join(OUT, "overview.jpg")]);
log(`round ${ROUND}: ${summary.map((s) => `${s.n}: ${s.passing ?? 0}/${s.shots ?? 0}`).join(", ")}; cost $${summary.reduce((a, s) => a + (s.cost ?? 0), 0).toFixed(3)}; sheets in ${OUT}`);
