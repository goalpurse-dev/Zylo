// SETS check job: a v2 place (or the suburb at night) at the same 2 views as its Blender reference (exportCast.mjs
// --places): the place's wide + medium cameras, Me on the camera's spot facing the lens.
//   node scripts/threejsEngine/tests/placeJob.mjs <place id | suburb_night> <time> > job.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const [pid, time = "day"] = process.argv.slice(2);
const faceTo = (at, p) => (Math.atan2(p[0] - at[0], -(p[1] - at[1])) * 180) / Math.PI;
let cams, set;
if (pid === "suburb_night") {
  const V2 = path.join(ROOT, "scripts", "blockyWorlds", "v2");
  const { STAGE_A } = await import(pathToFileURL(path.join(V2, "stageA.mjs")).href);
  const SOLVED = JSON.parse(fs.readFileSync(path.join(V2, "stageA.solved.json"), "utf8"));
  cams = [[STAGE_A.street_cam, null], [SOLVED.pave_close, STAGE_A.spots.pave_mid.at]];
  set = { kind: "suburb", time: "night", heroLamp: false };
} else {
  const P = JSON.parse(fs.readFileSync(path.join(ROOT, "reference", "blocky-worlds", "threejs", "places", `${pid}.json`), "utf8"));
  cams = ["wide", "medium"].map((n) => { const c = P.cameras[n], sp = (c.people ?? [])[0]; return [c, sp ? P.spots[sp].at : null]; });
  set = { kind: "place", payload: `/reference/blocky-worlds/threejs/places/${pid}.json`, time };
}
const shots = cams.map(([c, at], i) => ({ t0: i, t1: i + 1, size: "medium", cam: { loc: c.loc, tgt: c.tgt, lens: c.lens, move: "locked" },
  actors: at ? [{ id: "me", at, rot: faceTo(at, c.loc), clips: [[0, "stand"]], faces: [[0, "neutral"]], seed: 99, idle: false }] : [] }));
const C = "/reference/blocky-worlds/threejs/cast";
console.log(JSON.stringify({ width: 540, height: 960, fps: 30, assets: { me: { glb: `${C}/me.glb`, meta: `${C}/me.json` } }, set, shots, captions: false }, null, 1));
