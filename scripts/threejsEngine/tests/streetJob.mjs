// STEP 3 check job: the suburb street at dusk, the same 5 views as the Blender references (exportCast.mjs --street):
// Stage A's solved cameras, Me on pave_mid facing the lens (back_to_house: facing the house). One shot per second.
//   node scripts/threejsEngine/tests/streetJob.mjs [--time dusk] [--cal '{...}'] [--look '{...}'] > job.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(HERE, "..", "..", "blockyWorlds", "v2");
const { STAGE_A } = await import(pathToFileURL(path.join(V2, "stageA.mjs")).href);
const SOLVED = JSON.parse(fs.readFileSync(path.join(V2, "stageA.solved.json"), "utf8"));
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const C = "/reference/blocky-worlds/threejs/cast";
export const REFS = [["street_cam", null], ["house_wide", "pave_mid"], ["pave_close", "pave_mid"], ["back_to_house", "pave_mid"], ["street_dark", "pave_mid"]];
const faceTo = (at, p) => (Math.atan2(p[0] - at[0], -(p[1] - at[1])) * 180) / Math.PI;
const shots = REFS.map(([cn, spot], i) => {
  const c = cn === "street_cam" ? STAGE_A.street_cam : SOLVED[cn];
  const at = spot ? STAGE_A.spots[spot].at : null;
  return { name: cn, t0: i, t1: i + 1, cam: { loc: c.loc, tgt: c.tgt, lens: c.lens, move: "locked" },
    actors: at ? [{ id: "me", at, rot: faceTo(at, cn === "back_to_house" ? [0, 20, 2] : c.loc), clips: [[0, "stand"]], faces: [[0, "neutral"]], blinkPhase: 1.2 }] : [] };
});
// the actor must exist even when the first shot is empty: list it once on a zero-length dummy is not needed (actors are
// collected from every shot)
console.log(JSON.stringify({ width: 540, height: 960, fps: 30, assets: { me: { glb: `${C}/me.glb`, meta: `${C}/me.json` } }, set: { kind: "suburb", time: arg("time", "dusk"), heroLamp: false },
  cal: JSON.parse(arg("cal", "{}")), look: JSON.parse(arg("look", "{}")), shots, captions: false }, null, 1));
