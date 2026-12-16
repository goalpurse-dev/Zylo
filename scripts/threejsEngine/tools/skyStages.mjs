// THE OUTDOOR SKY STAGES (owner 2026-11-28, step 5): one open outdoor stage per sky mood (placeKit MOODS), each with its own
// sky colour, clouds, haze and ground, and a fitting few pieces. Each is built, drawn (wide + medium) and must pass the
// framing gate AND the free "looks like its name" check (storyBuild lookCheck); only stages that pass are kept in the
// library (library/places.json) and v2places/; a failing one is removed again and listed. Free (no AI calls).
//   node scripts/threejsEngine/tools/skyStages.mjs [--only storm_field,fog_field] [--out <dir>]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPlacePayload, stillCheck, buildSheet, saveToLibrary } from "../port/storyBuild.mjs";
import { MOODS, moodOfName } from "../order/placeKit.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const V2P = path.join(ROOT, "reference", "blocky-worlds", "threejs", "v2places");
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const OUT = path.resolve(arg("out", path.join(ROOT, "reference/blocky-worlds/threejs/orders/_sky_stages")));

// the stages: the name carries the mood's word (so the name check knows what it must look like); pieces sit at the back
// and the sides so the hero's spot stays clear
export const SKY_STAGES = {
  storm_field: { what: "a field under a storm", mood: "storm", props: [{ kind: "fence", slot: "back_left" }, { kind: "fence", slot: "back_right" }, { kind: "tree", slot: "far_left" }, { kind: "rock", slot: "right" }] },
  red_sky_hill: { what: "a hill under a red sky", mood: "red_sky", props: [{ kind: "rock", slot: "back_left" }, { kind: "pine", slot: "far_right" }, { kind: "rock", slot: "right" }] },
  dusk_field: { what: "a grass field at dusk", mood: "dusk_haze", props: [{ kind: "fence", slot: "back" }, { kind: "tree", slot: "far_left" }, { kind: "bush", slot: "left" }] },
  golden_meadow: { what: "a golden meadow", mood: "golden", props: [{ kind: "tree", slot: "back_left" }, { kind: "bush", slot: "right" }, { kind: "fence", slot: "far_back" }] },
  overcast_park: { what: "a grey cloudy park", mood: "overcast", props: [{ kind: "fence", slot: "back_left" }, { kind: "tree", slot: "far_right" }, { kind: "bush", slot: "left" }] },
  fog_woods: { what: "woods in the fog", mood: "fog", props: [{ kind: "pine", slot: "back_left" }, { kind: "pine", slot: "back_right" }, { kind: "pine", slot: "far_left" }, { kind: "rock", slot: "right" }] },
  eerie_green_field: { what: "a field under an eerie green sky", mood: "eerie_green", props: [{ kind: "fence", slot: "back_left" }, { kind: "tree", slot: "far_right" }, { kind: "rock", slot: "left" }] },
  snow_field: { what: "a snow field in winter", mood: "snow", props: [{ kind: "pine", slot: "back_left" }, { kind: "pine", slot: "far_right" }, { kind: "rock", slot: "right" }] },
  clear_field: { what: "a sunny field", mood: "clear", props: [{ kind: "tree", slot: "back_left" }, { kind: "fence", slot: "back_right" }, { kind: "bush", slot: "left" }] },
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const only = arg("only") ? arg("only").split(",") : Object.keys(SKY_STAGES);
  fs.mkdirSync(OUT, { recursive: true });
  const places = {}, bad = [];
  for (const id of only) {
    const S = SKY_STAGES[id]; if (!S) { bad.push(`${id}: unknown`); continue; }
    if (!MOODS[S.mood]) { bad.push(`${id}: no mood ${S.mood}`); continue; }
    if (moodOfName(S.what) !== S.mood) { bad.push(`${id}: the name "${S.what}" reads as ${moodOfName(S.what) ?? "no mood"}, not ${S.mood}`); continue; }
    places[id] = buildPlacePayload(id, { what: S.what, kind: "outdoor", size: "big", light: "warm", mood: S.mood, props: S.props });
  }
  const t0 = Date.now();
  const res = await stillCheck({ dir: OUT, places, log: console.log });
  const sheet = buildSheet(OUT, res);
  const kept = [], dropped = [];
  for (const id of Object.keys(places)) {
    const mine = Object.entries(res).filter(([k]) => k.startsWith(`${id} `)), ok = mine.length && mine.every(([, v]) => v.ok);
    if (ok) { saveToLibrary("places", id, { ...SKY_STAGES[id], kind: "outdoor", size: "big", light: "warm", skyStage: true }, "sky stages 2026-11-28"); kept.push(id); }
    else { fs.rmSync(path.join(V2P, `${id}.json`), { force: true }); dropped.push(`${id}: ${mine.flatMap(([k, v]) => (v.fails ?? []).map((f) => `${k.slice(id.length + 1)} ${f}`)).join("; ") || "no stills"}`); }
  }
  const report = { kept, dropped, bad, sheet, took: Math.round((Date.now() - t0) / 1000) };
  fs.writeFileSync(path.join(OUT, "sky_stages.json"), JSON.stringify({ ...report, res }, null, 1));
  console.log(JSON.stringify(report, null, 1));
}
