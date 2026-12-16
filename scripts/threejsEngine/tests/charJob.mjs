// STEP 2 check job for ANY cast member: the reference-sheet studio, the same views as its Blender stills (front / side
// / back at the v2 sheet camera scaled to its height, 6 faces at zc_face_cam(dist scaled, lens 50)). One shot a second.
//   node scripts/threejsEngine/tests/charJob.mjs [--char me] [--cal '{...}'] [--look '{...}'] > job.json
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { CHARACTERS, CRITTER_FACES } = await import(pathToFileURL(path.resolve(HERE, "..", "..", "blockyWorlds", "v2", "characters.mjs")).href);
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const id = arg("char", "me"), spec = id === "mimic" ? { ...CHARACTERS.me, mode: "mimic" } : CHARACTERS[id];
// (the same tables as export/exportCast.mjs)
const FACESETS = {
  person: ["neutral", "happy", "shocked", "scared", "angry", "smug"],
  shadow: ["shadow_stare", "shadow_narrow", "shadow_wide", "shadow_sleepy", "shadow_wink", "shadow_aside"],
  mimic: ["mimic_smile", "mimic_wide", "mimic_stare", "mimic_grin", "mimic_copy", "neutral"],
  critter: CRITTER_FACES,
};
export const FACE_LABELS = { person: ["neutral", "happy", "shocked", "scared", "angry", "smug"], shadow: ["stare", "narrow", "wide", "sleepy", "wink", "aside"], mimic: ["smile", "wide", "stare", "grin", "copy", "neutral"], critter: CRITTER_FACES };
const kind = spec.kind === "critter" ? "critter" : spec.mode === "shadow" ? "shadow" : spec.mode === "mimic" ? "mimic" : "person";
const h = spec.height / 3.04, dist = +(3.6 * Math.min(2, Math.max(0.5, Math.sqrt(spec.height / 3.04)))).toFixed(2);
const C = "/reference/blocky-worlds/threejs/cast";
const views = [["front", 0], ["side", 90], ["back", 180]].map(([n, rot]) => ({ rot, cam: { loc: [0, -9.5 * h, 1.7 * h], tgt: [0, 0, 1.6 * h], lens: 55, move: "locked" }, face: kind === "person" ? "neutral" : FACESETS[kind][0] }));
const faces = FACESETS[kind].map((f) => ({ rot: 0, cam: { face: id, dist, lens: 50, move: "locked" }, face: f }));
const shots = [...views, ...faces].map((v, i) => ({ t0: i, t1: i + 1, cam: v.cam, actors: [{ id, at: [0, 0, 0], rot: v.rot, clips: [[0, "stand"]], faces: [[0, v.face]], seed: 99, idle: false }] }));
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  console.log(JSON.stringify({ width: 540, height: 960, fps: 30, assets: { [id]: { glb: `${C}/${id}.glb`, meta: `${C}/${id}.json` } }, set: { kind: "studio", time: "day" },
    cal: JSON.parse(arg("cal", "{}")), look: JSON.parse(arg("look", "{}")), exposure: Number(arg("exposure", 1)), shots, captions: false }, null, 1));
