// PARTS LIBRARY, step 1: find every licensed model pack (main repo, read only), pick one file per model (glb > gltf >
// fbx > obj), guess its category from the pack + its name, and write the manifest the Blender converter reads.
// Packs with no licence file saying free for commercial use are listed in skipped and never converted.
import fs from "node:fs";
import path from "node:path";

const Z = "C:/Users/Public/Zylo";
const INC = `${Z}/reference/blocky-worlds/assets-incoming/_unpacked`;
const ENG = `${Z}/scripts/blockyWorlds/engine/assets`;
const OUT = "C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs/parts";
fs.mkdirSync(OUT, { recursive: true });

// pack -> default category; licence file (checked: CC0 text) or a SOURCES record; skip = why not brought in
const PACKS = [
  ["kenney_furniture", `${ENG}/kenney/furniture`, "furniture"],
  ["kenney_survival", `${ENG}/kenney/survival`, "prop"],
  ["kenney_factory", `${ENG}/kenney/factory`, "prop"],
  ["kenney_car", `${INC}/kenney_car-kit`, "vehicle"],
  ["kenney_commercial", `${INC}/kenney_city-kit-commercial_2.1`, "building"],
  ["kenney_industrial", `${INC}/kenney_city-kit-industrial_2.0`, "building"],
  ["kenney_suburban", `${INC}/kenney_city-kit-suburban_20`, "building"],
  ["kenney_building", `${INC}/kenney_building-kit`, "building"],
  ["kenney_fantasy_town", `${INC}/kenney_fantasy-town-kit_2.0`, "building"],
  ["kenney_food", `${INC}/kenney_food-kit`, "food"],
  ["kenney_graveyard", `${INC}/kenney_graveyard-kit_5.0`, "prop"],
  ["kenney_mini_shop", `${INC}/kenney_mini-shop_2.1`, "prop"],
  ["kenney_pirate", `${INC}/kenney_pirate-kit`, "prop"],
  ["kenney_platformer", `${INC}/kenney_platformer-kit`, "prop"],
  ["kenney_retro_fantasy", `${INC}/kenney_retro-fantasy-kit`, "building"],
  ["kenney_space_station", `${INC}/kenney_space-station-kit`, "prop"],
  ["kenney_tower_defense", `${INC}/kenney_tower-defense-kit`, "prop"],
  ["kenney_train", `${INC}/kenney_train-kit`, "vehicle"],
  ["kenney_watercraft", `${INC}/kenney_watercraft-pack`, "vehicle"],
  ["kenney_modular_buildings", `${INC}/modularBuildings`, "building"],
  ["kaykit_city", `${INC}/KayKit_City_Builder_Bits_1.0_FREE`, "building"],
  ["downtown_city", `${INC}/Downtown_City_MegaKitStandard`, "building"],
  ["stylized_nature", `${INC}/Stylized_Nature_MegaKitStandard`, "nature"],
  ["landscape", `${INC}/LandscapeAsset_v1`, "nature"],
  ["house_interior", `${INC}/Ultimate_House_Interior_Pack_-_June_2020`, "furniture"],
  ["nature_pack", `${INC}/Ultimate_Nature_Pack_-_Jun_2019`, "nature"],
  ["space_kit", `${INC}/Ultimate_Space_Kit_-_March_2023`, "prop"],
  ["stylized_grass", `${INC}/multi_stylized_grass`, "nature"],
  ["tiny_weeds", `${INC}/tiny_weeds`, "nature"],
  ["vehicles", `${INC}/vehicle_asset_v1`, "vehicle"],
  ["racing", `${INC}/racing_assets_v1_oga`, "vehicle"],
  ["polyhaven_street", `${ENG}/ph`, "prop", "ph/SOURCES.json (CC0)"],
  ["polyhaven_nature", `${ENG}/styletest`, "nature", "SOURCES.json (CC0)"],
];
const PH_OK = new Set(["island_tree_02", "fir_sapling", "fern_02", "rock_moss_set_01", "boulder_01", "dead_tree_trunk", "tree_stump_01"]);
const SKIPPED = [
  ["Cube World - Aug 2023", `${INC}/Cube_World_-_Aug_2023`, "no licence file in the download"],
  ["Blocks", `${INC}/Blocks`, "no licence file in the download"],
  ["Pixel Blocks", `${INC}/Pixel_Blocks`, "no licence file in the download"],
  ["Characters", `${INC}/Characters`, "no licence file in the download"],
  ["Modular Village", `${INC}/modular_village_collection`, "no licence file in the download"],
  ["CWU player spaceship", `${INC}/CWU_player-spaceship`, "no licence file"],
  ["booksOGA_GPL", `${INC}/booksOGA_GPL`, "GPL licence (not free of conditions), no licence file"],
  ["styletest pine_sapling_small, grass_medium_01, wolf_a, wolf_b", `${ENG}/styletest`, "not in any SOURCES record"],
];
// left out on purpose (licence is fine): road / track tiles and characters (characters stay Blender's job)
const LEFT_OUT = [
  ["3D Road pack", "road tiles (the town builder lays roads)"], ["kenney_city-kit-roads", "road tiles"],
  ["kenney_blocky-characters_2.0", "characters (Blender cast)"], ["kenney_mini-characters_2.0", "characters (Blender cast)"],
  ["kenney_cube-pets_1.0", "animals: brought in by convertPets.py (category animal), not by this scan"], ["chicken", "character (Blender cast)"], ["forest-monster", "character (Blender cast)"],
];

const EXT = [".glb", ".gltf", ".fbx", ".obj"];
function walk(d, acc = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!/preview|texture|isometric|sprite|unity|unreal/i.test(e.name) || /gltf/i.test(e.name)) walk(p, acc); }
    else if (EXT.includes(path.extname(e.name).toLowerCase())) acc.push(p.replace(/\\/g, "/"));
  }
  return acc;
}
function licenceOf(dir) {
  const f = walk0(dir).find((p) => /licen/i.test(path.basename(p))) ?? walk0(dir).find((p) => /readme/i.test(path.basename(p)) && /cc0|creative commons zero/i.test(fs.readFileSync(p, "utf8")));
  if (!f) return null;
  const t = fs.readFileSync(f, "utf8");
  return /cc0|creative commons zero|publicdomain\/zero/i.test(t) ? { file: f.replace(`${Z}/`, ""), says: "CC0, personal and commercial use" } : null;
}
function walk0(d, acc = [], depth = 0) {
  if (depth > 4) return acc;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name).replace(/\\/g, "/"); if (e.isDirectory()) walk0(p, acc, depth + 1); else acc.push(p); }
  return acc;
}

// name words -> category (first hit wins; pack default otherwise)
const CAT = [
  ["food", /apple|banana|bread|burger|cake|candy|carrot|cheese|cherry|cookie|corn|croissant|cupcake|donut|egg|fish(?!ing)|fries|grape|ham|hotdog|ice.?cream|lemon|melon|muffin|mushroom|onion|orange|pancake|pear|pepper|pie|pizza|potato|pumpkin|sandwich|sausage|soda|strawberr|sushi|taco|tomato|turkey|waffle|watermelon|meat|steak|bacon|bottle|can_|cup|mug|plate|bowl|pan|pot(?!ted)|kettle|glass/i],
  ["vehicle", /car|truck|van|bus|taxi|police|ambulance|firetruck|tractor|train|wagon|locomotive|boat|ship|canoe|kayak|raft|sub|rocket|plane|heli|bike|bicycle|scooter|kart|cart/i],
  ["nature", /tree|bush|shrub|plant|flower|grass|fern|rock|stone|boulder|cliff|hill|mountain|log|stump|leaf|leaves|mushroom|cactus|palm|pine|birch|willow|lily|reed|weed|sapling|crystal|water|lake|pond|river|island/i],
  ["building", /wall|roof|door|window|floor|stair|step|column|pillar|arch|tower|chimney|building|house|shop|store|skyscraper|fence|gate|bridge|balcony|awning|porch|tile|foundation|corner|beam|planks?$/i],
  ["furniture", /chair|stool|bench|sofa|couch|table|desk|bed|cabinet|drawer|shelf|bookcase|wardrobe|closet|dresser|lamp|light|rug|carpet|mirror|sink|toilet|bath|shower|fridge|oven|stove|washer|dryer|tv|television|computer|laptop|radio|speaker|clock|plant_?pot|pillow|curtain|blind|nightstand|counter|kitchen|microwave|dishwasher|piano|coat|hanger/i],
  ["sign", /sign|board|poster|billboard|banner|flag|plaque|letter|number/i],
];
function categoryOf(name, def) { for (const [c, re] of CAT) if (re.test(name)) return c; return def; }

const items = [], packs = [];
for (const [pack, dir, def, rec] of PACKS) {
  if (!fs.existsSync(dir)) { packs.push({ pack, dir, error: "missing" }); continue; }
  const lic = rec ? { file: rec.split(" ")[0], says: "CC0 (asset record)" } : licenceOf(dir);
  if (!lic) { SKIPPED.push([pack, dir, "licence file does not say CC0 / commercial use"]); continue; }
  const files = walk(dir);
  const best = new Map();
  for (const f of files) {
    const base = path.basename(f, path.extname(f)), key = base.toLowerCase();
    if (pack === "polyhaven_nature" && !PH_OK.has(path.basename(path.dirname(f)))) continue;
    const rank = EXT.indexOf(path.extname(f).toLowerCase());
    if (!best.has(key) || rank < best.get(key).rank) best.set(key, { f, rank, base });
  }
  for (const { f, base } of best.values()) {
    const nm = pack.startsWith("polyhaven") ? path.basename(path.dirname(f)) : base;
    const id = `${pack}/${nm.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
    items.push({ id, pack, name: nm, src: f, category: categoryOf(nm, def) });
  }
  packs.push({ pack, dir: dir.replace(`${Z}/`, ""), licence: lic, models: best.size, filesSeen: files.length });
}
const seen = new Set(), dup = [];
const uniq = items.filter((x) => (seen.has(x.id) ? (dup.push(x.id), false) : (seen.add(x.id), true)));
fs.writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ items: uniq }, null, 1));
fs.writeFileSync(`${OUT}/packs.json`, JSON.stringify({ packs, skipped: SKIPPED.map(([name, dir, why]) => ({ name, dir: dir.replace(`${Z}/`, ""), why })), leftOut: LEFT_OUT.map(([name, why]) => ({ name, why })) }, null, 1));
const byCat = {}; for (const x of uniq) byCat[x.category] = (byCat[x.category] ?? 0) + 1;
console.log("models", uniq.length, "dups", dup.length, byCat);
for (const p of packs) console.log(p.pack, p.models ?? p.error);
