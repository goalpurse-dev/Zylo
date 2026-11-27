// SETS: the v2 places (scripts/blockyWorlds/v2/places, data only) -> JSON payloads for the Three.js place builder, the
// same payload set_v2.py builds in Blender (placeKit.mjs placePayload). Read-only use of the v2 code.
//   node scripts/threejsEngine/export/exportPlaces.mjs [ids...]   (default: the sets the bible's mix needs)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const V2 = path.join(ROOT, "scripts", "blockyWorlds", "v2");
const { allPlaces, loadPlace, placePayload } = await import(pathToFileURL(path.join(V2, "placeKit.mjs")).href);
export const BIBLE_SETS = ["bedroom", "living_room", "townhall_front", "playground"];
const ids = process.argv.slice(2).length ? process.argv.slice(2) : BIBLE_SETS;
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "places");
fs.mkdirSync(OUT, { recursive: true });
const P = await allPlaces();
for (const id of ids) {
  const L = loadPlace(P[id]), pay = placePayload(L);
  fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify({ ...pay, times: P[id].times ?? null }, null, 1));
  console.log(`${id}: ${pay.prims.length} prims, indoor ${pay.indoor}, cameras ${Object.keys(pay.cameras).join(",")}, spots ${Object.keys(pay.spots ?? {}).length}`);
}
