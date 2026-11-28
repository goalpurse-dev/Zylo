// HOW THINGS MOVE AND HOW BIG THEY ARE (owner 2026-11-27): ONE table the planner, the camera and the checks all read.
// For every kind of thing: its real size next to a person (world units: the kid is 3.04 tall, the world is 1.9x real
// metres), where it can be, how it moves, its usual speed, and which way is its front. The towns' own things first
// (people, cars, buses, bikes, animals, doors), then the downloaded parts by category.
export const U = 1.9;   // world units per real metre (parts: WORLD_SCALE)
const m = (x) => +(x * U).toFixed(2);

// where:  road_lane (drives along it, the right direction) | kerb (stops / parks) | pavement | crossing | lawn | porch |
//         indoors | sky | water | table | hand | ground | wall | roof | tree
// moves:  walk | run | drive | stop_at_kerb | pull_away | fly | swim | roll | bounce | swing | none
// front:  "heading" = it faces where it goes (people turn to face where they walk; vehicles drive nose first);
//         "model" = the model's own front (its -y in the recipe), "none" = it has no front (a ball)
export const KINDS = {
  kid:        { size: [1.0, 0.6, 3.04], where: ["pavement", "crossing", "lawn", "porch", "indoors", "ground"], moves: ["walk", "run"], speed: { walk: m(1.3), run: m(3.2) }, front: "heading" },
  adult:      { size: [1.1, 0.7, 3.45], where: ["pavement", "crossing", "lawn", "porch", "indoors", "ground"], moves: ["walk", "run"], speed: { walk: m(1.4), run: m(3.8) }, front: "heading" },
  baby:       { size: [0.6, 0.5, 1.6], where: ["hand", "pavement", "indoors", "porch"], moves: ["none"], speed: {}, front: "heading" },
  car:        { size: [m(1.8), m(4.3), m(1.5)], where: ["road_lane", "kerb"], moves: ["drive", "stop_at_kerb", "pull_away"], speed: { drive: m(8), slow: m(3) }, front: "heading" },
  bus:        { size: [m(2.5), m(12), m(3.2)], where: ["road_lane", "kerb"], moves: ["drive", "stop_at_kerb", "pull_away"], speed: { drive: m(6), slow: m(2.5) }, front: "heading" },
  minibus:    { size: [m(2.0), m(5.5), m(2.5)], where: ["road_lane", "kerb"], moves: ["drive", "stop_at_kerb", "pull_away"], speed: { drive: m(7), slow: m(2.5) }, front: "heading" },
  truck:      { size: [m(2.5), m(8), m(3.5)], where: ["road_lane", "kerb"], moves: ["drive", "stop_at_kerb", "pull_away"], speed: { drive: m(7), slow: m(2.5) }, front: "heading" },
  bike:       { size: [m(0.6), m(1.8), m(1.1)], where: ["road_lane", "kerb", "pavement"], moves: ["drive"], speed: { drive: m(4.5) }, front: "heading" },
  dog:        { size: [m(0.3), m(0.9), m(0.6)], where: ["pavement", "lawn", "porch", "indoors", "ground"], moves: ["walk", "run"], speed: { walk: m(1.2), run: m(5) }, front: "heading" },
  cat:        { size: [m(0.25), m(0.5), m(0.3)], where: ["pavement", "lawn", "porch", "indoors", "roof", "ground"], moves: ["walk", "run"], speed: { walk: m(0.8), run: m(4) }, front: "heading" },
  bird:       { size: [m(0.3), m(0.25), m(0.2)], where: ["sky", "roof", "tree", "ground"], moves: ["fly", "walk"], speed: { fly: m(8), walk: m(0.3) }, front: "heading" },
  ball:       { size: [m(0.22), m(0.22), m(0.22)], where: ["ground", "hand", "pavement", "lawn", "road_lane"], moves: ["roll", "bounce"], speed: { roll: m(2) }, front: "none" },
  door:       { size: [m(0.9), m(0.05), m(2.0)], where: ["wall"], moves: ["swing"], speed: { swing: 90 }, front: "model" },
  house:      { size: [14, 12, 19.5], where: ["ground"], moves: ["none"], speed: {}, front: "model" },
  // the downloaded parts, by category (a part's own measured size wins; these say where it can be and how it moves)
  part_vehicle:   { where: ["road_lane", "kerb"], moves: ["drive", "stop_at_kerb", "pull_away"], speed: { drive: m(7), slow: m(2.5) }, front: "heading" },
  part_furniture: { where: ["indoors", "porch"], moves: ["none"], speed: {}, front: "model" },
  part_food:      { where: ["table", "hand", "indoors"], moves: ["none"], speed: {}, front: "none" },
  part_nature:    { where: ["ground", "lawn", "pavement"], moves: ["none"], speed: {}, front: "none" },
  part_building:  { where: ["ground"], moves: ["none"], speed: {}, front: "model" },
  part_sign:      { where: ["ground", "wall", "pavement"], moves: ["none"], speed: {}, front: "model" },
  part_prop:      { where: ["ground", "hand", "table", "indoors", "pavement", "lawn"], moves: ["none"], speed: {}, front: "model" },
};
// LEARNED KINDS (/reference skill): real sizes, where they can be, how they move (learned/things.json), never overriding ours
try { const fs0 = await import("node:fs"), L = JSON.parse(fs0.readFileSync(new URL("../../../reference/blocky-worlds/threejs/learned/things.json", import.meta.url), "utf8")); for (const [k, v] of Object.entries(L)) if (!KINDS[k] && v?.size) KINDS[k] = v; } catch { /* none yet */ }
const NAME_KIND = [[/\b(bus|coach|school ?bus)\b/, "bus"], [/\b(minibus|van)\b/, "minibus"], [/\b(truck|lorry|tractor|ambulance|fire ?truck)\b/, "truck"], [/\b(car|taxi|jeep|sedan)\b/, "car"],
  [/\b(bike|bicycle|scooter)\b/, "bike"], [/\b(dog|puppy)\b/, "dog"], [/\b(cat|kitten)\b/, "cat"], [/\b(bird|crow|pigeon|owl)\b/, "bird"], [/\bball\b/, "ball"], [/\bdoor\b/, "door"], [/\b(baby|babies)\b/, "baby"]];
const ADULTS = /^(mom|dad|grandma|grandpa|teacher|nb\d|police|doctor|shopkeeper|chef|builder|painter|mayor|reporter|mail_carrier)$/;
/** the kind of a story thing (its name, its parts-library category) or a cast member */
export function kindOf({ name = "", id = "", fromPart = "", person = false } = {}) {
  if (person) return ADULTS.test(id) ? "adult" : /^(baby)$/.test(id) ? "baby" : "kid";
  // the HEAD word decides ("the midnight bus" is a bus; "bus windows" and "the bus door" are not buses)
  const n = String(name).toLowerCase().replace(/[^a-z ]/g, " ").trim().split(/\s+/).pop() ?? "";
  for (const [re, k] of NAME_KIND) if (re.test(n)) return k;
  const cat = String(fromPart).split("/")[0];
  return { vehicles: "part_vehicle", furniture: "part_furniture", food: "part_food", nature: "part_nature", building: "part_building", sign: "part_sign" }[cat] ?? "part_prop";
}
export const isVehicle = (k) => ["car", "bus", "minibus", "truck", "bike", "part_vehicle"].includes(k);
/** the size a story thing should have: a vehicle / animal / ball at its real size (a bus bigger than a car, a car bigger
 *  than a kid); the part's own proportions kept, scaled so its height (or its length for a long vehicle) is right */
export function realHeight(kind) { return KINDS[kind]?.size?.[2] ?? null; }
/** can this kind be in this place? (a bus indoors, a person standing in the road lane) -> null or why not */
export function cannotBe(kind, where) {
  const K = KINDS[kind]; if (!K || !where) return null;
  if (where === "indoors" && !K.where.includes("indoors") && !K.where.includes("table") && !K.where.includes("hand")) return `a ${kind.replace("part_", "")} cannot be indoors`;
  if (where === "road_lane" && !K.where.includes("road_lane") && !K.where.includes("crossing")) return `a ${kind} does not stand in the road lane`;
  return null;
}
/** the speed of a move (units / s), e.g. speedOf("bus", "drive") */
export const speedOf = (kind, move) => KINDS[kind]?.speed?.[move] ?? KINDS[kind]?.speed?.drive ?? KINDS[kind]?.speed?.walk ?? 0;
/** the planner's view of the table (one line per kind) */
export const tableText = () => Object.entries(KINDS).filter(([k]) => !k.startsWith("part_")).map(([k, v]) => `- ${k}: ${v.size ? `${(v.size[2] / U).toFixed(1)} m tall, ${(Math.max(v.size[0], v.size[1]) / U).toFixed(1)} m long; ` : ""}in: ${v.where.join("/")}; moves: ${v.moves.join("/")}${Object.keys(v.speed).length ? ` (${Object.entries(v.speed).map(([a, s]) => `${a} ${(s / U).toFixed(1)} m/s`).join(", ")})` : ""}`).join("\n");
