// PORT: every v2 place (towns + side sets, and each town with each big thing in each state) -> Three.js place payloads,
// built by the v2 snapshot's own code (v2src/placeKit.mjs placePayload: the same payload set_v2.py builds in Blender).
//   node scripts/threejsEngine/port/exportV2Places.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { allPlaces, loadPlace, placePayload, checkPlace } from "../v2src/placeKit.mjs";
import { BIG_THINGS, withBig } from "../v2src/places/bigthings.mjs";
import { buildCatalogue } from "../v2src/catalogue.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "v2places");
fs.mkdirSync(OUT, { recursive: true });
const P = await allPlaces(), C = await buildCatalogue();
const ids = [...C.towns.map((t) => t.id), ...C.side_sets.map((s) => s.id)];
const index = { places: {}, big: {} };
for (const id of ids) {
  try {
    const L = loadPlace(P[id]), pay = placePayload(L);
    fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify({ ...pay, times: P[id].times ?? null }));
    index.places[id] = { name: pay.name, kind: C.towns.some((t) => t.id === id) ? "town" : "side", prims: pay.prims.length, cams: Object.keys(pay.cameras).length, spots: Object.keys(pay.spots ?? {}).length, problems: checkPlace(L).length };
  } catch (e) { index.places[id] = { error: String(e.message).slice(0, 200) }; }
}
for (const t of C.towns.map((x) => x.id)) for (const [b, B] of Object.entries(BIG_THINGS)) for (const st of Object.keys(B.states)) {
  const id = `${t}+${b}.${st}`;
  try { const L = loadPlace(withBig(P[t], b, st)), pay = placePayload(L); fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify({ ...pay, times: P[t].times ?? null })); index.big[id] = { prims: pay.prims.length }; }
  catch (e) { index.big[id] = { error: String(e.message).slice(0, 200) }; }
}
fs.writeFileSync(path.join(OUT, "_index.json"), JSON.stringify(index, null, 1));
const bad = Object.entries(index.places).filter(([, v]) => v.error);
console.log(`${Object.keys(index.places).length} places (${bad.length} failed), ${Object.keys(index.big).length} town+big-thing variants`);
for (const [k, v] of Object.entries(index.places)) console.log(k, v.error ?? `${v.kind} ${v.prims} prims, ${v.cams} cams, ${v.spots} spots, ${v.problems} place problems`);
