// PORT, CHARACTERS STEP 1 (Blender = characters only): export EVERY v2 person (catalogue: CHARACTERS + NEIGHBOURS +
// EXTRA_SPECS), the 3 animals and the 10 entities (each entity state as its own posed GLB) from the v2 SNAPSHOT
// (v2src), with the Blender reference stills the gate compares against: people front / side / back, entities and animals
// one front still per GLB. Local Blender (free). Output: reference/blocky-worlds/threejs/cast2.
//   node scripts/threejsEngine/port/exportAll.mjs --blender <exe> [--only people|things] [--ids a,b]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const V2 = path.join(HERE, "..", "v2src"), KIT = path.join(ROOT, "scripts", "blockyWorlds", "blenderKit");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const BLENDER = arg("blender"), ONLY = arg("only", "all");
const TOOLS = arg("tools", "C:/Users/Public/Zylo/reference/blocky-worlds/roblox-story-kit/unzipped/roblox-story-kit/engine/tools");
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "cast2");
const M = await import(pathToFileURL(path.join(V2, "characters.mjs")).href);
const { STAGE_A } = await import(pathToFileURL(path.join(V2, "stageA.mjs")).href);
// + two PORT people (the boy / girl fix, 2026-11-26): a girl narrator (our narrator's outfit and badge, pigtails) and a
// little brother (the sister's build, short hair, a hoodie)
const SPECS = { ...M.CHARACTERS, ...M.NEIGHBOURS, ...M.EXTRA_SPECS, mimic: { ...M.mimicOf(M.CHARACTERS.me), id: "mimic" },
  me_girl: { ...M.CHARACTERS.me, id: "me_girl", role: "the narrator as a girl", hair: "pigtails", hair_top: 0.55, colors: { ...M.CHARACTERS.me.colors, hair: "#5A3020", hair_light: "#A86A44" } },
  brother: { ...M.CHARACTERS.sister, id: "brother", role: "the little brother", hair: "short", outfit: "hoodie", sleeves: "long", default_face: "neutral", colors: { ...M.CHARACTERS.sister.colors, top: "#3FA34D", top_dark: "#2E7A39", hair: "#3A2418", hair_light: "#7A5034" } } };
const py = (v) => JSON.stringify(v ?? null).replace(/\bnull\b/g, "None").replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False");
const P = (v) => `(${v.join(", ")})`;
const ind = (s) => s.split("\n").map((l) => `    ${l}`).join("\n");
const ids = arg("ids") ? arg("ids").split(",") : null;
const S = [], jobs = [];
// --masks: only the silhouette stills (transparent film, no studio), the same cameras as the reference views
const MASKS = has("masks");
// ---- people: one export + 3 reference views (the v2 sheet camera scaled to the height)
if (ONLY !== "things") for (const id of Object.keys(SPECS).filter((k) => (!ids || ids.includes(k)) && SPECS[k].kind !== "critter")) {
  const sp = SPECS[id], h = (sp.height ?? 3.04) / 3.04, nm = id === "me" ? "Me" : id;
  const chr = (rot) => `ch = ZChar(${py(nm)}, ZC_SPECS[${py(id)}], (0, 0, 0), rot=${rot}, badge=${sp.badge_ok ? "True" : "False"})\nch.express(t0, "neutral")\nch.pose(t0, "stand")`;
  if (!MASKS) { S.push(chr(0)); jobs.push({ kind: "export", shot: S.length + 1, name: id, char: nm }); }
  for (const [lab, rot] of [["front", 0], ["side", 90], ["back", 180]]) {
    S.push([...(MASKS ? [] : [`zc_studio(t0, t1)`]), chr(rot), `cam = Cam()\ncam.key(t0, ${P([0, -9.5 * h, 1.7 * h])}, ${P([0, 0, 1.6 * h])}, lens=55)`].join("\n"));
    jobs.push({ kind: "still", shot: S.length + 1, name: `${id}_blender_${lab}${MASKS ? "_mask" : ""}`, pct: 50, samples: MASKS ? 1 : 24, mask: MASKS });
  }
}
// ---- things: every entity state + the animals, each as one posed GLB (all objects under its root) + one front still
const ENT_H = { giant_critter: 15.5, long_one: 14.5, watcher: 11, many_arms: 11.5, rain_thing: 10.5, crawler: 6.5, hollow: 6.5, ghost: 5.5, robot: 7.5, slime: 3.5 };
const things = [];
if (ONLY !== "people") {
  for (const e of Object.keys(M.ENTITIES)) for (const st of ["stand", "walk", "reach", "peek", "loom", "eyes"]) things.push({ id: `ent_${e}_${st}`, make: `th = ZEntity("Ent", ${py(e)}, (0, 0, 0), 0.0, ${py(st)}, "full", t0, t1)`, h: ENT_H[e] ?? 6 });
  for (const a of Object.keys(M.ANIMALS)) for (const pose of ["stand", ...(a === "bird" ? ["fly"] : ["sit"])]) things.push({ id: `animal_${a}_${pose}`, make: `th = ZAnimal("Animal", ${py(a)}, (0, 0, 0), 0.0, None, ${py(pose)})`, h: 2 });
}
for (const t of things.filter((x) => !ids || ids.includes(x.id))) {
  if (!MASKS) { S.push(t.make); jobs.push({ kind: "thing", shot: S.length + 1, name: t.id }); }
  const h = t.h / 3.04;
  S.push([...(MASKS ? [] : [`zc_studio(t0, t1)`]), t.make, `cam = Cam()\ncam.key(t0, ${P([0, -9.5 * h, 1.7 * h])}, ${P([0, 0, 1.6 * h])}, lens=55)`].join("\n"));
  jobs.push({ kind: "still", shot: S.length + 1, name: `${t.id}_blender_front${MASKS ? "_mask" : ""}`, pct: 50, samples: MASKS ? 1 : 24, mask: MASKS });
}
const N = S.length;
const LIB = ["worlds/worlds.py", "actions/actions.py", "worlds/acts.py", "worlds/pieces.py", "worlds/motion.py", "worlds/crowds.py", "worlds/town.py"].map((f) => fs.readFileSync(path.join(KIT, f), "utf8")).join("\n\n");
const V2SRC = ["stage_v2.py", "char_v2.py", "set_v2.py", "things_v2.py", "giants_v2.py", "acting_v2.py"].map((f) => fs.readFileSync(path.join(V2, f), "utf8")).join("\n\n");
const HEX = fs.readFileSync(path.join(V2, "assets", "zyvo_badge96.hex"), "utf8").trim();
const src = [`"""Three.js port: the whole v2 cast, animals and entities (built from the v2 snapshot, unchanged)"""`, "from shotkit import *", "from rbx import story", "from rbx.story import *", "import math, random", "from mathutils import Vector, Euler", "",
  "V = Video(__file__)", "story.bind(V)", "", LIB, "", V2SRC, "", `ZV_STAGES["A"] = ${py(STAGE_A)}`, `ZC_SPECS.update(${py(SPECS)})`, `ZV_BADGE_HEX = ${JSON.stringify(HEX)}`, "",
  `@S(1, 0, 1, "unused")\ndef s001(t0, t1):\n    Cam().key(t0, (0, -20, 5), (0, 0, 2), lens=30)\n`,
  ...S.map((body, k) => `@S(${k + 2}, ${2 * k + 1}, ${k + 1 < N ? 2 * k + 3 : "None"}, "job ${k + 2}")\ndef s${String(k + 2).padStart(3, "0")}(t0, t1):\n${ind(body)}\n`)].join("\n");
const WORK = path.join(OUT, `_work_${ONLY}${MASKS ? "_masks" : ""}`);
fs.mkdirSync(path.join(WORK, "audio"), { recursive: true });
fs.writeFileSync(path.join(WORK, "shots.py"), src);
fs.writeFileSync(path.join(WORK, "audio", "words.json"), JSON.stringify(Array.from({ length: 2 * N + 2 }, (_, i) => ({ word: `w${i}`, start: i === 0 ? 0 : 60 + (i - 1), end: (i === 0 ? 0 : 60 + (i - 1)) + 0.6 }))));
fs.writeFileSync(path.join(WORK, "jobs.json"), JSON.stringify(jobs, null, 1));
console.log(`${jobs.length} jobs (${jobs.filter((j) => j.kind !== "still").length} exports)`);
if (!BLENDER) process.exit(0);
const t0 = Date.now();
const r = spawnSync(BLENDER, ["-b", "--factory-startup", "-P", path.join(HERE, "blenderDriver2.py"), "--", TOOLS, path.join(WORK, "shots.py"), OUT, path.join(WORK, "jobs.json")], { encoding: "utf8", maxBuffer: 1 << 28 });
fs.writeFileSync(path.join(WORK, "blender_stdout.txt"), (r.stdout ?? "") + "\n---stderr---\n" + (r.stderr ?? ""));
for (const l of (r.stdout ?? "").split("\n").filter((l) => l.startsWith("DRIVER"))) console.log(l.slice(0, 300));
console.log(`blender exit ${r.status}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
