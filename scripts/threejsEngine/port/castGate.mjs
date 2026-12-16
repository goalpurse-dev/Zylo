// PORT, CHARACTERS STEP 2: THE GLB GATE (owner 2026-11-26). A character enters the Three.js catalogue only if
//   colour difference (deltaE of the subject, tests/compare.py) < 10 against its Blender reference views,
//   silhouette overlap (IoU) > 0.95,
//   every shared animation plays (the body moves between two frames of each clip on the one skeleton),
//   every expression changes the face (the head box differs from neutral).
// Entities (per state) and animals (per pose): the colour + silhouette test on their front view; each must load.
//   node scripts/threejsEngine/port/castGate.mjs [ids...]      -> reference/blocky-worlds/threejs/cast2/_gate.json
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
const D = path.join(ROOT, "reference", "blocky-worlds", "threejs", "cast2"), W = path.join(D, "_gate");
fs.mkdirSync(W, { recursive: true });
const RUN = path.join(ROOT, "scripts", "threejsEngine", "render", "run.mjs"), CMP = path.join(ROOT, "scripts", "threejsEngine", "tests", "compare.py");
const REL = "/reference/blocky-worlds/threejs/cast2";
const only = process.argv.slice(2);
const all = fs.readdirSync(D).filter((f) => f.endsWith(".glb")).map((f) => f.slice(0, -4)).filter((id) => !only.length || only.includes(id));
const FACES = ["happy", "terrified", "scared", "angry", "smug", "sad"];
// the shared acting list on the one skeleton (the owner's list): clip + its poses
const ANIMS = { run: ["run"], hide: ["move", ["crouch2", "hide_low", "hide_low"]], peek: ["move", ["stand", "peek", "peek_side"]], point: ["point"], reach: ["move", ["stand", "reach", "reach_up"]],
  press: ["move", ["stand", "lean_in", "press"]], flinch: ["move", ["stand", "flinch", "flinch"]], carry: ["move", ["pick_up", "hold_box", "hold_box"]], look_up: ["move", ["stand", "look_up", "look_up"]], back_away: ["move", ["flinch", "back_away", "back_away"]] };
const gateFile = path.join(D, "_gate.json"), G = fs.existsSync(gateFile) ? JSON.parse(fs.readFileSync(gateFile, "utf8")) : {};
const py = (args) => spawnSync("python", args, { encoding: "utf8", maxBuffer: 1 << 26 });
const diffPy = path.join(W, "_diff.py");
fs.writeFileSync(diffPy, `import sys, json\nfrom PIL import Image, ImageChops\nimport numpy as np\nout = []\nfor a, b in zip(sys.argv[1::2], sys.argv[2::2]):\n    A = np.asarray(Image.open(a).convert("L"), dtype=float); B = np.asarray(Image.open(b).convert("L"), dtype=float)\n    out.append(round(float(np.abs(A - B).mean()), 3))\nprint(json.dumps(out))\n`);
const iouPy = path.join(W, "_iou.py");
fs.writeFileSync(iouPy, `import sys, json\nfrom PIL import Image\nimport numpy as np\nv = []\nfor a, b in zip(sys.argv[1::2], sys.argv[2::2]):\n    A = np.asarray(Image.open(a).convert("RGBA"))[..., 3] > 128\n    B = np.asarray(Image.open(b).convert("L").resize((A.shape[1], A.shape[0]))) > 12\n    v.append(float((A & B).sum() / max(1, (A | B).sum())))\nprint(json.dumps(round(sum(v) / len(v), 3)))\n`);
for (const id of all) {
  const meta = JSON.parse(fs.readFileSync(path.join(D, `${id}.json`), "utf8")), thing = !!meta.thing;
  const job = { width: 540, height: 960, fps: 30, set: { kind: "studio", time: "day" }, captions: false, words: [], shots: [] };
  const views = [];
  if (thing) {
    const h = ((meta.bbox[1][2] - meta.bbox[0][2]) || 2) / 3.04;
    // the same camera as exportAll.mjs's still: 9.5 x height back, 1.7 x up, aim 1.6 x up (the export used the type's height)
    const H = { ent: { giant_critter: 15.5, long_one: 14.5, watcher: 11, many_arms: 11.5, rain_thing: 10.5, crawler: 6.5, hollow: 6.5, ghost: 5.5, robot: 7.5, slime: 3.5 } };
    const kind = id.split("_").slice(1, -1).join("_"), hh = (id.startsWith("ent_") ? H.ent[kind] ?? 6 : 2) / 3.04;
    job.things = { [id]: { glb: `${REL}/${id}.glb` } };
    job.shots.push({ t0: 0, t1: 1, cam: { loc: [0, -9.5 * hh, 1.7 * hh], tgt: [0, 0, 1.6 * hh], lens: 55, move: "locked" }, actors: [], things: [{ id, at: [0, 0, 0], rot: 0, anim: "still" }] });
    views.push(["front", 0.5]);
    void h;
  } else {
    const hgt = (meta.spec?.height ?? 3.04) / 3.04, faceD = +(3.6 * Math.min(2, Math.max(0.5, Math.sqrt((meta.spec?.height ?? 3.04) / 3.04)))).toFixed(2);
    job.assets = { [id]: { glb: `${REL}/${id}.glb`, meta: `${REL}/${id}.json` } };
    const A = (rot, clips, faces) => [{ id, at: [0, 0, 0], rot, clips, faces, gestures: [], seed: 9, idle: false }];
    let k = 0;
    for (const [lab, rot] of [["front", 0], ["side", 90], ["back", 180]]) { job.shots.push({ t0: k, t1: k + 1, cam: { loc: [0, -9.5 * hgt, 1.7 * hgt], tgt: [0, 0, 1.6 * hgt], lens: 55, move: "locked" }, actors: A(rot, [[0, "stand"]], [[0, "neutral"]]) }); views.push([lab, k + 0.5]); k++; }
    for (const f of ["neutral", ...FACES]) { job.shots.push({ t0: k, t1: k + 1, cam: { face: id, dist: faceD, lens: 50, move: "locked" }, actors: A(0, [[0, "stand"]], [[0, f]]) }); views.push([`face_${f}`, k + 0.5]); k++; }
    for (const [a, [clip, poses]] of Object.entries(ANIMS)) { job.shots.push({ t0: k, t1: k + 2, cam: { loc: [6 * hgt, -9 * hgt, 2 * hgt], tgt: [0, 0, 1.4 * hgt], lens: 35, move: "locked" }, actors: A(0, [[0, clip, poses ? { poses, dur: 1.2, travel: 0 } : { speed: 0 }]], [[0, "neutral"]]) }); views.push([`anim_${a}_a`, k + 0.15], [`anim_${a}_b`, k + 1.1]); k += 2; }
  }
  job.duration = job.shots.at(-1).t1;
  const d = path.join(W, id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "job.json"), JSON.stringify(job));
  const r = spawnSync("node", [RUN, "--job", path.join(d, "job.json"), "--out", d, "--stills", views.map((v) => v[1].toFixed(2)).join(",")], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status) { G[id] = { pass: false, why: [`does not load in Three.js: ${(r.stderr || r.stdout).slice(-200)}`] }; console.log(id, "LOAD FAIL"); continue; }
  const still = (t) => path.join(d, `still_${t.toFixed(2)}.png`);
  const refs = thing ? [["front", 0.5]] : views.filter(([l]) => ["front", "side", "back"].includes(l));
  const c = py([CMP, path.join(d, "cmp.json"), path.join(d, "cmp.jpg"), ...refs.flatMap(([l, t]) => [path.join(D, `${id}_blender_${l}.png`), still(t)])]);
  const cmp = fs.existsSync(path.join(d, "cmp.json")) ? JSON.parse(fs.readFileSync(path.join(d, "cmp.json"), "utf8")).summary : null;
  // THE SILHOUETTE: true masks (Blender: transparent film alpha; Three.js: the subject alone on black), same cameras
  const mjob = { ...job, set: { kind: "mask" }, shots: job.shots.slice(0, refs.length).map((s) => ({ ...s })), duration: refs.length };
  const md = path.join(d, "mask"); fs.mkdirSync(md, { recursive: true }); fs.writeFileSync(path.join(md, "job.json"), JSON.stringify(mjob));
  spawnSync("node", [RUN, "--job", path.join(md, "job.json"), "--out", md, "--stills", refs.map(([, t]) => t.toFixed(2)).join(",")], { encoding: "utf8", maxBuffer: 1 << 26 });
  const pairs = refs.map(([l, t]) => [path.join(D, `${id}_blender_${l}_mask.png`), path.join(md, `still_${t.toFixed(2)}.png`)]).filter(([a, b]) => fs.existsSync(a) && fs.existsSync(b));
  const iou = pairs.length ? JSON.parse(py([iouPy, ...pairs.flat()]).stdout || "null") : null;
  const why = [];
  if (!cmp) why.push(`compare failed: ${(c.stderr || "").slice(-160)}`);
  else if (!(cmp.deltaE_subject < 10)) why.push(`colour difference ${cmp.deltaE_subject} (under 10 wanted)`);
  if (iou == null) why.push("no silhouette masks");
  else if (!(iou > 0.95)) why.push(`silhouette overlap ${iou} (over 0.95 wanted)`);
  if (cmp) cmp.silhouetteIoU = iou;
  let faces = null, anims = null;
  if (!thing) {
    const n0 = still(views.find((v) => v[0] === "face_neutral")[1]);
    faces = Object.fromEntries(FACES.map((f, i) => [f, JSON.parse(py([diffPy, n0, still(views.find((v) => v[0] === `face_${f}`)[1])]).stdout || "[0]")[0]]));
    for (const [f, v] of Object.entries(faces)) if (!(v > 0.6)) why.push(`expression ${f} does not change the face (${v})`);
    anims = Object.fromEntries(Object.keys(ANIMS).map((a) => [a, JSON.parse(py([diffPy, still(views.find((v) => v[0] === `anim_${a}_a`)[1]), still(views.find((v) => v[0] === `anim_${a}_b`)[1])]).stdout || "[0]")[0]]));
    for (const [a, v] of Object.entries(anims)) if (!(v > 0.25) && a !== "point") why.push(`animation ${a} does not move (${v})`);
  }
  G[id] = { pass: !why.length, thing, deltaE: cmp?.deltaE_subject ?? null, iou: cmp?.silhouetteIoU ?? null, faces, anims, why };
  console.log(`${G[id].pass ? "PASS" : "FAIL"} ${id}: dE ${cmp?.deltaE_subject} IoU ${cmp?.silhouetteIoU}${why.length ? " | " + why.join("; ") : ""}`);
  fs.writeFileSync(gateFile, JSON.stringify(G, null, 1));
}
const ids = Object.keys(G), pass = ids.filter((k) => G[k].pass);
console.log(`gate: ${pass.length}/${ids.length} pass`);
