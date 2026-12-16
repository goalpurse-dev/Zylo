// THE ORDER MENU: everything the Three.js engine can film, as data the shot planner picks from (no free-form cameras).
// Sets: "street" (our suburb street, Stage A + the roofs) and the v2 places exported to reference/blocky-worlds/threejs/places.
// Cast: our exported characters minus the blocked ones. Acting: clips, gestures, faces. Light: states + street light events.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "..", "..", "..");
const TJ = path.join(ROOT, "reference", "blocky-worlds", "threejs");
const { STAGE_A } = await import(pathToFileURL(path.join(HERE, "..", "v2src", "stageA.mjs")).href);   // the snapshot (the repo v2 folder is not in the worker image)
const { BLOCKED_CAST } = await import(pathToFileURL(path.join(HERE, "..", "page", "blocked.js")).href);

// the roofs (sets.js buildHouse at the town scale: north houses at x = 30k, y = 24; south at x = 30k + 12, y = -24;
// a two-storey house (i % 3 != 1) has its ridge at 25.95, a one-storey at 19.95)
const ROOF_SPOTS = {
  roof_ours: { at: [0, 20.9, 22.8], tag: "on our roof (the front slope)" },
  roof_next: { at: [30, 20.9, 16.8], tag: "on the next house's roof" },
  roof_across: { at: [12, -20.9, 22.8], tag: "on the roof across the street" },
};
const STREET_EXTRA_CAMS = {
  aerial: { loc: [-22, -7, 13], tgt: [4, 16, 4], lens: 22, shot: "top", people: [], note: "high over the street, the houses and their roofs" },
  street_down: { loc: [-2, 3.5, 4.2], tgt: [-60, 9, 6], lens: 24, shot: "wide", people: [], note: "down the street: far lamps and houses" },
  roof_low: { loc: [2.5, 5.5, 1.6], tgt: [0, 20.9, 24], lens: 20, shot: "low", people: ["pave_mid"], creature: "roof_ours", note: "low from the pavement up at our roof (the kid small at the bottom)" },
  roofs_wide: { loc: [-28, -6, 10], tgt: [0, 22, 20], lens: 22, shot: "wide", people: [], creature: "roof_ours", note: "the row of roofs against the sky" },
  roof_close: { loc: [5, 9, 28], tgt: [0, 20.9, 28.5], lens: 32, shot: "close", people: [], creature: "roof_ours", note: "close on whoever sits on our roof" },
  across_roof_low: { loc: [7, -7, 1.6], tgt: [12, -20.9, 24], lens: 22, shot: "low", people: [], creature: "roof_across", note: "up at the roof across the street" },
};
const outdoorSpots = Object.fromEntries(Object.entries(STAGE_A.spots).filter(([, v]) => !v.inside).map(([k, v]) => [k, { at: v.at, tag: v.tag }]));
export const STREET = {
  id: "street", kind: "street", name: "Our street (the suburb): houses with porches, lawns, a pavement, street lamps, roofs",
  times: ["dusk", "day", "night"], indoor: false,
  spots: outdoorSpots,
  creature_spots: { ...Object.fromEntries(Object.entries(STAGE_A.creature_spots).map(([k, v]) => [k, { at: v.at }])), ...ROOF_SPOTS },
  // (the menu test 2026-11-26: these Stage A cameras cut people at the frame edge in this engine: left out)
  cameras: { ...Object.fromEntries(Object.entries(STAGE_A.cameras).filter(([k]) => !["porch_two", "pave_two", "step_med", "side_profile", "back_to_house", "house_side_cr"].includes(k)).map(([k, c]) => [k, { loc: c.loc, tgt: c.tgt, lens: c.lens, shot: c.shot, people: c.people ?? [], creature: c.creature ?? null }])), ...STREET_EXTRA_CAMS },
};
// the exported v2 places + THE LIBRARY of places the pipeline built (places_built); every place also gets a creature
// spot at the back of the room and its camera (monster_wide), so a monster can be in any place
export const MONSTER_SPOT = { cr_back: { at: [0, 2.8, 0] } };
export const MONSTER_CAM = { loc: [0, -17.5, 4.2], tgt: [0, 2.5, 3.6], lens: 18, shot: "wide", people: ["hero"], creature: "cr_back" };
export function placeEntry(id, p, rel) {
  return { id, kind: "place", payload: rel, name: p.name ?? id, built: !!p.built, indoor: !!p.indoor, times: (p.times ?? ["day", "night"]).filter((t) => ["day", "dusk", "night", "morning", "golden"].includes(t)),
    spots: Object.fromEntries(Object.entries(p.spots ?? {}).map(([k, v]) => [k, { at: v.at, tag: v.tag ?? "" }])), creature_spots: { ...MONSTER_SPOT, ...(p.creature_spots ?? {}) },
    cameras: { monster_wide: MONSTER_CAM, ...Object.fromEntries(Object.entries(p.cameras ?? {}).map(([k, c]) => [k, { loc: c.loc, tgt: c.tgt, lens: c.lens, shot: c.shot, people: c.people ?? [], creature: c.creature ?? null }])) } };
}
const readDir = (sub) => { const d = path.join(TJ, sub); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => { const p = JSON.parse(fs.readFileSync(path.join(d, f), "utf8")), id = f.replace(/\.json$/, ""); return [id, placeEntry(id, p, `/reference/blocky-worlds/threejs/${sub}/${f}`)]; }) : []; };
export const PLACES = Object.fromEntries([...readDir("places"), ...readDir("places_built")]);
export const SETS = { street: STREET, ...PLACES };

const CAST_ALL = {
  me: "the narrator: a kid (always 'me', every story)",
  sister: "my little sister (a kid)",
  mom: "Mom", dad: "Dad", grandpa: "Grandpa", mayor: "the Mayor (top hat)",
  mimic: "the Mimic: a creepy person-sized copy with a fixed grin (a creature, person-sized)",
  shadow: "the Shadow: a tall thin dark creature, 8.5 units tall (a kid is 3.04): outdoors only; it can sit on a roof",
};
export const CAST = Object.fromEntries(Object.entries(CAST_ALL).filter(([id]) => !BLOCKED_CAST[id]));
export const TALL = { shadow: 8.5 };
export const CLIPS = ["idle", "stand", "walk", "run", "talk", "shocked", "point", "sit", "fall", "celebrate", "scared"];
export const GESTURES = ["shrug", "point", "look_over_shoulder", "step_back", "hands_up", "flinch", "cover_mouth", "wave", "cheer", "shiver"];
export const FACES = ["neutral", "happy", "big_smile", "worried", "scared", "terrified", "sad", "crying", "angry", "sleepy", "smug", "thinking"];
export const CREATURE_FACES = { shadow: ["shadow_stare", "shadow_narrow", "shadow_wide", "shadow_sleepy", "shadow_wink", "shadow_aside", "sad", "happy"], mimic: ["mimic_smile", "mimic_wide", "mimic_stare", "mimic_grin", "mimic_copy"] };
export const MOVES = ["push_in", "pull_out", "orbit", "tilt_up", "tilt_down", "track", "pan", "whip", "handheld", "locked"];
export const LIGHTS = ["lit", "dimming", "night", "dark"];
export const EVENTS = ["flicker_ours", "ours_off", "street_off_wave", "all_off"];

/** the menu as text for the planner */
export function menuText() {
  const L = [];
  for (const S of Object.values(SETS)) {
    L.push(`SET ${S.id}: ${S.name} (${S.indoor ? "indoors" : "outdoors"}; times ${S.times.join(" / ")})`);
    L.push(`  people spots: ${Object.entries(S.spots).map(([k, v]) => `${k}${v.tag ? ` (${v.tag})` : ""}`).join(", ")}`);
    if (Object.keys(S.creature_spots).length) L.push(`  creature spots: ${Object.entries(S.creature_spots).map(([k, v]) => `${k}${v.tag ? ` (${v.tag})` : ""}`).join(", ")}`);
    for (const [k, c] of Object.entries(S.cameras)) L.push(`  camera ${k}: ${c.shot}${c.note ? ` (${c.note})` : ""}; spots it frames: ${c.people.join(", ") || "none (no people)"}${c.creature ? `; creature spot ${c.creature}` : ""}`);
  }
  L.push(`CAST: ${Object.entries(CAST).map(([k, v]) => `${k} = ${v}`).join("; ")}`);
  L.push(`CLIPS (body action): ${CLIPS.join(", ")}. GESTURES (on a word): ${GESTURES.join(", ")}. FACES: ${FACES.join(", ")}; creature faces: ${Object.entries(CREATURE_FACES).map(([k, v]) => `${k}: ${v.join(", ")}`).join("; ")}.`);
  L.push(`LIGHT STATES per shot: ${LIGHTS.join(", ")}. STREET LIGHT EVENTS (street set only): flicker_ours (our porch light flickers), ours_off (our house goes dark), street_off_wave (the other houses and lamps go out one by one), all_off (everything dark).`);
  L.push(`CAMERA MOVES: ${MOVES.join(", ")}. GROW: a person can grow or shrink during a shot (grow: [start size, end size], 1 = normal, up to 4).`);
  return L.join("\n");
}
