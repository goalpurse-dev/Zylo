// Three.js engine, STEP 2: export our v2 cast from Blender to GLB, plus Blender reference stills to compare against.
// Builds the same shots.py the v2 reference sheet builds (stage_v2 + char_v2 + the blenderKit library, read-only), runs
// a LOCAL Blender 5.2.4 (free) with blenderDriver.py. No cloud, no spend. The v2 files are only read.
//   node scripts/threejsEngine/export/exportCast.mjs --blender <blender.exe> [--chars me] [--stills] [--out <dir>]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const BW = path.join(ROOT, "scripts", "blockyWorlds");
const V2 = path.join(BW, "v2"), KIT = path.join(BW, "blenderKit");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const BLENDER = arg("blender");
const TOOLS = arg("tools", "C:/Users/Public/Zylo/reference/blocky-worlds/roblox-story-kit/unzipped/roblox-story-kit/engine/tools");
const OUT = path.resolve(arg("out", path.join(ROOT, "reference", "blocky-worlds", "threejs", "cast")));
const CHARS = arg("chars", "me").split(",");
const { CHARACTERS: CH0, mimicOf, CRITTER_FACES } = await import(path.join(V2, "characters.mjs").replace(/\\/g, "/").replace(/^([A-Za-z]):/, "file:///$1:"));
const { STAGE_A } = await import(path.join(V2, "stageA.mjs").replace(/\\/g, "/").replace(/^([A-Za-z]):/, "file:///$1:"));

const py = (v) => JSON.stringify(v ?? null).replace(/\bnull\b/g, "None").replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False");
const P = (v) => `(${v.join(", ")})`;
const ind = (s) => s.split("\n").map((l) => `    ${l}`).join("\n");

// ---- the shots: per character one export shot; with --stills the reference views (front / side / back) and 6 faces
// the whole cast: the v2 library + the Mimic (a wrong copy of Me, characters.mjs mimicOf)
const CHARACTERS = { ...CH0, mimic: { ...mimicOf(CH0.me), id: "mimic" } };
// the 6 reference faces per kind (people: the owner's list; the entities: their own states)
export const FACESETS = {
  person: { neutral: "neutral", happy: "happy", shocked: "terrified", scared: "scared", angry: "angry", smug: "smug" },
  shadow: { stare: "shadow_stare", narrow: "shadow_narrow", wide: "shadow_wide", sleepy: "shadow_sleepy", wink: "shadow_wink", aside: "shadow_aside" },
  mimic: { smile: "mimic_smile", wide: "mimic_wide", stare: "mimic_stare", grin: "mimic_grin", copy: "mimic_copy", neutral: "neutral" },
  critter: Object.fromEntries(CRITTER_FACES.map((f) => [f, f])),
};
export const kindOf = (id) => (CHARACTERS[id].kind === "critter" ? "critter" : CHARACTERS[id].mode === "shadow" ? "shadow" : CHARACTERS[id].mode === "mimic" ? "mimic" : "person");
/** the face close-up distance, scaled to the character (Me: 3.6) */
export const faceDist = (id) => +(3.6 * Math.min(2, Math.max(0.5, Math.sqrt(CHARACTERS[id].height / 3.04)))).toFixed(2);
const S = [], jobs = [];
const chr = (id, expr = "neutral", pose = "stand", rot = 0) => kindOf(id) === "critter"
  ? `ch = ZCritter(${py(id)}, ZC_SPECS[${py(id)}], (0, 0, 0), rot=${rot})\nch.express(t0, ${py(expr)})`
  : `ch = ZChar(${py(id === "me" ? "Me" : id)}, ZC_SPECS[${py(id)}], (0, 0, 0), rot=${rot}, badge=${CHARACTERS[id].badge_ok ? "True" : "False"})\nch.express(t0, ${py(expr)})\nch.pose(t0, ${py(pose)})`;
for (const id of CHARS) {
  S.push(chr(id));
  jobs.push({ kind: "export", shot: S.length + 1, name: id, char: id === "me" ? "Me" : id });
  if (!has("stills")) continue;
  const h = CHARACTERS[id].height;
  for (const [lab, rot] of [["front", 0], ["side", 90], ["back", 180]]) {
    S.push([`zc_studio(t0, t1)`, chr(id, "neutral", "stand", rot), `cam = Cam()\ncam.key(t0, ${P([0, -9.5 * h / 3.04, 1.7 * h / 3.04])}, ${P([0, 0, 1.6 * h / 3.04])}, lens=55)`].join("\n"));
    jobs.push({ kind: "still", shot: S.length + 1, name: `${id}_blender_${lab}`, pct: 50, samples: 32 });
  }
  for (const [lab, e] of Object.entries(FACESETS[kindOf(id)])) {
    S.push([`zc_studio(t0, t1)`, chr(id, e, "stand", 0), `cam = zc_face_cam(t0, ch, dist=${faceDist(id)}, lens=50)`].join("\n"));
    jobs.push({ kind: "still", shot: S.length + 1, name: `${id}_blender_face_${lab}`, pct: 50, samples: 32 });
  }
}
// --street: Stage A at sunset ("dusk"), the live engine's solved cameras, Me on pave_mid facing the lens (+ the v2
// character light), and one empty wide street view: the reference the Three.js street is measured against
const SOLVED = JSON.parse(fs.readFileSync(path.join(V2, "stageA.solved.json"), "utf8"));
export const STREET_REFS = [["street_cam", null], ["house_wide", "pave_mid"], ["pave_close", "pave_mid"], ["back_to_house", "pave_mid"], ["street_dark", "pave_mid"]];
if (has("street")) {
  const time = arg("time", "sunset");
  for (const [cn, spot] of STREET_REFS) {
    const c = cn === "street_cam" ? STAGE_A.street_cam : SOLVED[cn];
    const body = [`zv_build("A", ${py(time)}, t0, t1)`];
    if (spot) {
      const at = STAGE_A.spots[spot].at;
      body.push(`me = ZChar("Me", ZC_SPECS["me"], ${P(at)}, rot=0, badge=True)`, `me.express(t0, "neutral")`, `me.pose(t0, "stand")`,
        cn === "back_to_house" ? `me.face_to((0.0, 20.0, 2.0))` : `me.face_to(${P(c.loc)})`);
    }
    body.push(`cam = Cam()\ncam.key(t0, ${P(c.loc)}, ${P(c.tgt)}, lens=${c.lens})`);
    if (spot) body.push(`zc_char_light(me, ${P(c.loc)}, ${py(time)})`);
    S.push(body.join("\n"));
    jobs.push({ kind: "still", shot: S.length + 1, name: `street_${time}_${cn}`, pct: 50, samples: 32 });
  }
}
// --places id:time,...: the v2 places (payloads from exportPlaces.mjs) through set_v2.py zv_build_set, as zv_place_test
// does, at 2 of the place's own cameras (wide, medium), Me on the camera's spot facing the lens + the v2 character light.
// "suburb_night" = Stage A at night (zv_build) with the street camera and pave_close.
const PLACES_DIR = path.join(ROOT, "reference", "blocky-worlds", "threejs", "places");
const placeHead = [];
if (has("places")) {
  for (const it of arg("places").split(",")) {
    const [pid, time] = it.split(":");
    if (pid === "suburb_night") {
      for (const [cn, spot] of [["street_cam", null], ["pave_close", "pave_mid"]]) {
        const c = cn === "street_cam" ? STAGE_A.street_cam : SOLVED[cn];
        const body = [`zv_build("A", "night", t0, t1)`];
        if (spot) body.push(`me = ZChar("Me", ZC_SPECS["me"], ${P(STAGE_A.spots[spot].at)}, rot=0, badge=True)`, `me.express(t0, "neutral")`, `me.pose(t0, "stand")`, `me.face_to(${P(c.loc)})`);
        body.push(`cam = Cam()\ncam.key(t0, ${P(c.loc)}, ${P(c.tgt)}, lens=${c.lens})`);
        if (spot) body.push(`zc_char_light(me, ${P(c.loc)}, "night")`);
        S.push(body.join("\n"));
        jobs.push({ kind: "still", shot: S.length + 1, name: `place_suburb_night_${cn}`, pct: 50, samples: 32 });
      }
      continue;
    }
    const pay = JSON.parse(fs.readFileSync(path.join(PLACES_DIR, `${pid}.json`), "utf8"));
    placeHead.push(`ZV_PLACES[${py(pid)}] = ${py(pay)}`);
    for (const cn of ["wide", "medium"]) {
      const c = pay.cameras[cn], spot = (c.people ?? [])[0], at = spot ? pay.spots[spot].at : null;
      const body = [`ZV_LOOK["on"] = True`, `ZV_TEXTS.clear()`, `ZV_STATES.clear()`, `ZV_STATES.update(ZV_PLACES[${py(pid)}].get("states") or {})`,
        `zv_build_set(${py(pid)}, ${py(time)}, "clear", t0, t1, cam=(${P(c.loc)}, ${P(c.tgt)}))`];
      if (at) body.push(`me = ZChar("Me", ZC_SPECS["me"], ${P(at)}, rot=0, badge=True)`, `me.express(t0, "neutral")`, `me.pose(t0, "stand")`, `me.face_to(${P(c.loc)})`);
      body.push(`cam = Cam()\ncam.key(t0, ${P(c.loc)}, ${P(c.tgt)}, lens=${c.lens})`);
      if (at) body.push(`zc_char_light(me, ${P(c.loc)}, ZV_SETINFO.get("char", "day"))`);
      S.push(body.join("\n"));
      jobs.push({ kind: "still", shot: S.length + 1, name: `place_${pid}_${time}_${cn}`, pct: 50, samples: 32 });
    }
  }
}
const N = S.length;
const LIB = ["worlds/worlds.py", "actions/actions.py", "worlds/acts.py", "worlds/pieces.py", "worlds/motion.py", "worlds/crowds.py", "worlds/town.py"].map((f) => fs.readFileSync(path.join(KIT, f), "utf8")).join("\n\n");
const V2SRC = ["stage_v2.py", "char_v2.py", "set_v2.py", "things_v2.py", "giants_v2.py", "acting_v2.py"].map((f) => fs.readFileSync(path.join(V2, f), "utf8")).join("\n\n");
const HEX = fs.readFileSync(path.join(V2, "assets", "zyvo_badge96.hex"), "utf8").trim();
const src = [`"""Three.js engine: cast export (built from the v2 character code, unchanged)"""`, "from shotkit import *", "from rbx import story", "from rbx.story import *", "import math, random", "from mathutils import Vector, Euler", "",
  "V = Video(__file__)", "story.bind(V)", "", LIB, "", V2SRC, "", `ZV_STAGES["A"] = ${py(STAGE_A)}`, `ZC_SPECS.update(${py(CHARACTERS)})`, `ZV_BADGE_HEX = ${JSON.stringify(HEX)}`, ...placeHead, "",
  `@S(1, 0, 1, "unused")\ndef s001(t0, t1):\n    Cam().key(t0, (0, -20, 5), (0, 0, 2), lens=30)\n`,
  ...S.map((body, k) => `@S(${k + 2}, ${2 * k + 1}, ${k + 1 < N ? 2 * k + 3 : "None"}, "job ${k + 2}")\ndef s${String(k + 2).padStart(3, "0")}(t0, t1):\n${ind(body)}\n`)].join("\n");

const WORK = path.join(OUT, "_work");
fs.mkdirSync(path.join(WORK, "audio"), { recursive: true });
fs.writeFileSync(path.join(WORK, "shots.py"), src);
const B = 60;
fs.writeFileSync(path.join(WORK, "audio", "words.json"), JSON.stringify(Array.from({ length: 2 * N + 2 }, (_, i) => ({ word: `w${i}`, start: i === 0 ? 0 : B + (i - 1), end: (i === 0 ? 0 : B + (i - 1)) + 0.6 }))));
fs.writeFileSync(path.join(WORK, "jobs.json"), JSON.stringify(jobs, null, 1));
console.log(`${jobs.length} jobs (${jobs.filter((j) => j.kind === "export").length} exports); Blender: ${BLENDER}`);
if (!BLENDER) { console.log("dry run: add --blender <path>"); process.exit(0); }
const t0 = Date.now();
const r = spawnSync(BLENDER, ["-b", "--factory-startup", "-P", path.join(HERE, "blenderDriver.py"), "--", TOOLS, path.join(WORK, "shots.py"), OUT, path.join(WORK, "jobs.json")], { encoding: "utf8", maxBuffer: 1 << 28 });
fs.writeFileSync(path.join(WORK, "blender_stdout.txt"), (r.stdout ?? "") + "\n---stderr---\n" + (r.stderr ?? ""));
for (const l of (r.stdout ?? "").split("\n").filter((l) => l.startsWith("DRIVER"))) console.log(l.slice(0, 400));
console.log(`blender exit ${r.status}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
