// PARTS LIBRARY, step 4: every converted pack + the built gaps -> parts/index.json (name words, category, size in m,
// where it can attach or stand), and the match used by recipes ("recipes use these first"): matchPart("a red scarf").
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// (owner run 5dfdce00, 2026-11-27: a laptop path here failed the live planner) the parts folder next to this code
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "reference", "blocky-worlds", "threejs", "parts");

export const words = (s) => String(s).replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !/^\d+$/.test(w));
const STOP = new Set(["a", "an", "the", "of", "with", "and", "on", "in", "big", "small", "little", "old", "new", "its", "my", "his", "her", "kit", "low", "poly", "lp", "model", "mesh", "standard", "detail", "variant", "var"]);
// (a word ending in -us / -is / -ss is not a plural: bus, minibus, cactus, iris, glass)
const SING = (w) => (w.length > 3 && w.endsWith("ies") ? w.slice(0, -3) + "y" : w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);

// category from WHOLE name words (the scan's guess matched inside words: "pan" in "panel")
const CATW = [
  ["food", "apple banana bread burger cake candy carrot cheese cherry cookie corn croissant cupcake donut egg fish fries grape ham hotdog icecream lemon melon muffin mushroom onion orange pancake pear pepper pie pizza potato pumpkin sandwich sausage soda strawberry sushi taco tomato turkey waffle watermelon meat steak bacon bottle cup mug plate bowl pan pot kettle glass loaf pudding sundae lollipop chocolate avocado coconut eggplant broccoli cabbage"],
  ["vehicle", "car truck van bus taxi police ambulance firetruck tractor train wagon locomotive boat ship canoe kayak raft submarine rocket plane helicopter bike bicycle scooter kart cart sedan suv hatchback delivery garbage race wheel"],
  ["furniture", "chair stool bench sofa couch table desk bed cabinet drawer shelf bookcase bookshelf wardrobe closet dresser lamp rug carpet mirror sink toilet bathtub bath shower fridge oven stove washer dryer tv television computer laptop radio speaker clock pillow curtain nightstand counter kitchen microwave dishwasher piano coat hanger"],
  ["nature", "tree bush shrub plant flower grass fern rock stone boulder cliff hill mountain log stump leaf leaves cactus palm pine birch willow lily reed weed sapling crystal water lake pond river island"],
  ["building", "wall roof door window floor stair stairs step column pillar arch tower chimney building house shop store skyscraper fence gate bridge balcony awning porch foundation corner beam"],
  ["sign", "sign board poster billboard banner flag plaque letter"],
].map(([c, w]) => [c, new Set(w.split(" "))]);
const recat = (x) => { if (x.pack === "built" || x.category === "animal") return x.category;   // (2026-11-28) the animals pack: a fish / turkey animal is not food
  const ws = words(x.name).map(SING); for (const [c, set] of CATW) if (ws.some((w) => set.has(w))) return c; return x.category === "food" ? "prop" : x.category; };
// came in, but not used by recipes (the reason is kept on each part)
const OFF = { polyhaven_street: "photo scan: leaf cards and photo colours do not survive the toy palette (dark, broken)", polyhaven_nature: "photo scan: leaf cards and photo colours do not survive the toy palette (dark, broken)" };
function attachOf(x) {
  const n = x.name.toLowerCase(), [w, d, h] = x.size, big = Math.max(w, d, h), at = new Set();
  if (/hat|helmet|crown|mask|glasses|cap\b|wig/.test(n)) at.add("head");
  if (/scarf|necklace|medal|\btie\b|collar/.test(n)) at.add("neck");
  if (/painting|picture|frame|mirror|clock|poster|window|curtain|shelf_?wall|wall_?shelf|plaque|trophy|bear\b/.test(n)) at.add("wall");
  if (/flag|banner|sign|lantern/.test(n)) at.add("post");
  if (big <= 0.7) at.add("hand");
  if (h <= 0.5 && big <= 0.8) at.add("on_top");   // on a table / counter / shelf
  if (h > 0.25 || !at.size) at.add("ground");
  return [...at];
}

export function buildIndex() {
  const items = [];
  for (const f of fs.readdirSync(P).filter((f) => /^pack_.*\.json$/.test(f))) {
    const J = JSON.parse(fs.readFileSync(path.join(P, f), "utf8"));
    for (const x of J.items) if (x.glb) {
      const ws = [...new Set([...words(x.name), ...(x.tags ?? []).flatMap(words)].map(SING).filter((w) => !STOP.has(w)))];
      const nameWords = [...new Set(words(x.name).map(SING).filter((w) => !STOP.has(w)))];
      items.push({ id: x.id, name: x.name, nameWords, what: x.what ?? ws.join(" "), category: recat(x), pack: x.pack, size: x.size, attach: x.attach ?? attachOf(x), words: ws, colours: x.colours, glow: x.glow, tris: x.tris, glb: x.glb, thumb: x.thumb, scaleFrom: x.scaleFrom, ...(OFF[x.pack] ? { off: OFF[x.pack] } : {}) });
    }
  }
  items.sort((a, b) => a.category.localeCompare(b.category) || a.id.localeCompare(b.id));
  fs.writeFileSync(path.join(P, "index.json"), JSON.stringify({ made: new Date().toISOString(), count: items.length, items }, null, 0));
  return items;
}

const SYN = { lamp: ["light"], light: ["lamp"], sofa: ["couch"], couch: ["sofa"], rug: ["carpet"], carpet: ["rug"], stone: ["rock"], rock: ["stone", "boulder"], tv: ["television"], bin: ["trash"], trash: ["bin"], box: ["crate"], crate: ["box"], cup: ["mug"], mug: ["cup"], bag: ["sack"], sack: ["bag"], bucket: ["pail"], gift: ["present"], present: ["gift"], trashcan: ["trash", "bin"], lightpost: ["lamppost", "streetlight"], tv: ["television"], bus: ["minibus", "coach", "schoolbus"], car: ["sedan", "hatchback"] };
let IDX = null;
const PACK_RANK = (x) => (x.pack === "built" ? 0.1 : 0) + (/kenney/.test(x.pack) ? 0.2 : 0) - (x.tris > 15000 ? 0.4 : 0);   // downloaded models first (Kenney: the same toy look), our built gaps fill what is missing
/** best part for a story thing ("a long red scarf") -> { part, score } or null; attach (neck/hand/...) must fit if given */
export function matchPart(what, { attach = null, category = null, min = 1 } = {}) {
  IDX ??= JSON.parse(fs.readFileSync(path.join(P, "index.json"), "utf8")).items;
  const PHRASE = [[/trash ?can|rubbish bin|garbage can/g, "trashcan"], [/lamp ?post|street ?light/g, "lightpost"], [/treasure chest/g, "chest"], [/fire ?hydrant/g, "hydrant"], [/mail ?box/g, "mailbox"], [/traffic light/g, "trafficlight"]];
  let text = String(what).toLowerCase(); for (const [re, to] of PHRASE) text = text.replace(re, to);
  const q = words(text).map(SING).filter((w) => !STOP.has(w));
  if (!q.length) return null;
  const head = q[q.length - 1];   // "a long red scarf" -> scarf is the thing; the others describe it
  // (2026-11-28) an animal word means the animal ("the old dog" is not a hot dog)
  if (!category && IDX.some((x) => x.category === "animal" && x.words.includes(head))) category = "animal";
  let best = null;
  for (const x of IDX) {
    if (x.off) continue;
    if (attach && !x.attach.includes(attach) && !(attach === "post" && x.attach.includes("ground"))) continue;
    if (category && x.category !== category) continue;
    const has = (w) => [w, ...(SYN[w] ?? [])].some((v) => x.words.some((xw) => xw === v || (v.length >= 4 && xw.length > v.length && xw.includes(v))));
    const hit = q.filter(has);
    // the head word itself, or inside a compound name ("lamp post" -> "lightpost", "street_lamp")
    const headIn = [head, ...(SYN[head] ?? [])].some((v) => x.words.includes(v)) ? 1 : head.length >= 4 && x.words.some((w) => w.length > head.length && w.includes(head)) ? 1 : 0;
    if (!headIn) continue;
    const own = x.nameWords ?? x.words, extra = Math.max(0, own.length - own.filter((w) => q.includes(w) || w.includes(head)).length);   // "chair" beats "chair_desk_broken"; tags are aliases, not extra words
    const score = hit.length + headIn - 0.15 * extra + PACK_RANK(x);
    if (score >= min && (!best || score > best.score)) best = { part: x, score: +score.toFixed(2) };
  }
  return best;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.slice(1))) {
  const items = buildIndex();
  const by = {}; for (const x of items) by[x.category] = (by[x.category] ?? 0) + 1;
  console.log("index", items.length, by);
  for (const q of ["a long red scarf", "a coil of rope", "a chair", "a pumpkin", "a wooden bridge", "a tall tower", "the old well", "a lamp post", "a dark cave", "a flag", "a big cake", "glowing eyes"]) { const m = matchPart(q); console.log(q, "->", m ? `${m.part.id} (${m.score})` : "none"); }
}
