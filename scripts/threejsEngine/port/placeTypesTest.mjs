// THE PLACE TYPES, TESTED (free, laptop GPU): every built place type of placeTypes.mjs is built from its spec and
// still-checked through the framing gate (the same check a story's built place gets). A sheet in
// reference/blocky-worlds/threejs/orders/_placetypes/built_sheet.jpg.
//   node scripts/threejsEngine/port/placeTypesTest.mjs [--only bakery,office]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as SB from "./storyBuild.mjs";
import { PLACE_TYPES, PLACE_TYPE_RECIPES } from "./placeTypes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const i = process.argv.indexOf("--only"), ONLY = i > 0 ? process.argv[i + 1].split(",") : null;
const D = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", "_placetypes"); fs.mkdirSync(D, { recursive: true });
const places = {}, bad = {};
for (const T of PLACE_TYPES.filter((t) => t.spec && (!ONLY || ONLY.includes(t.id)))) {
  const extra = { ...PLACE_TYPE_RECIPES };
  for (const pr of T.spec.props) if (!extra[pr.kind]) { const r = SB.partRecipe(pr.kind); if (r) extra[pr.kind] = r; }
  const known = (k) => !!extra[k] || "blankets, pillows, soup_pot, campfire, board_game, string_lights, toys, boxes, ladder, table, chair, sofa, shelf, lamp, lantern, rug, tv, crates, tree, pine, rock, bush, tent, fence, cage".split(", ").includes(k);
  const why = SB.placeCheck(T.spec, known); if (why.length) { bad[T.id] = why; continue; }
  places[`pt_${T.id}`] = SB.buildPlacePayload(`pt_${T.id}`, T.spec, extra);
}
const res = await SB.stillCheck({ dir: D, places, log: console.log });
SB.buildSheet(D, res);
for (const [k, v] of Object.entries(res)) console.log(k.padEnd(28), v.ok ? "PASS" : `FAIL ${v.fails.join("; ").slice(0, 120)}`);
for (const [k, v] of Object.entries(bad)) console.log(k.padEnd(28), "SPEC", v.join("; "));
fs.writeFileSync(path.join(D, "result.json"), JSON.stringify({ res, bad }, null, 1));
