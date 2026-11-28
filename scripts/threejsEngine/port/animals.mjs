// ANIMALS ARE STORY THINGS (owner 2026-11-28, "The Bow Tie Chickens": the pig, cow and goats were furry monsters / a
// gift box, no chicken in any shot). An animal the story names is that animal: the parts library's animal model
// (Kenney Cube Pets, CC0: parts/convertPets.py) at its real size, else OUR OWN build from kit shapes (a goat, a sheep, a
// horse, a duck...: body, head, legs, ears / horns / wool / beak), else it cannot be drawn and its shots fail. Never a
// monster, never another thing in its place.
import { matchPart } from "../parts/indexParts.mjs";
import { WORLD_SCALE } from "./storyBuild.mjs";

// the animal words (singular) the engine knows; a creature / thing whose HEAD word is one of these is an animal
export const ANIMAL_WORDS = new Set(["pig", "piglet", "hog", "boar", "cow", "bull", "calf", "chicken", "hen", "rooster", "chick", "goat", "sheep", "lamb", "horse", "pony", "donkey", "duck", "goose", "bunny", "rabbit", "hare",
  "deer", "fox", "elephant", "giraffe", "lion", "tiger", "monkey", "panda", "penguin", "koala", "parrot", "beaver", "crab", "bee", "fish", "caterpillar", "llama", "mouse", "rat", "frog", "turtle", "tortoise"]);
const SING = (w) => (w.length > 3 && w.endsWith("ies") ? w.slice(0, -3) + "y" : w === "sheep" || w === "geese" ? (w === "geese" ? "goose" : w) : w === "mice" ? "mouse" : w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);
/** the animal a story name means ("Bow tie chickens" -> chicken, "the head goat" -> goat), or null */
export function animalOf(name) {
  const ws = String(name ?? "").toLowerCase().replace(/[^a-z ]/g, " ").trim().split(/\s+/).filter(Boolean).map(SING);
  for (let k = ws.length - 1; k >= 0; k--) if (ANIMAL_WORDS.has(ws[k])) return ws[k];
  return null;
}
// real size in metres [length, height] and colours for the ones we build from shapes (no model in the packs)
const BUILT = {
  goat: { len: 1.2, h: 0.9, c: "#E8E2D0", c2: "#8A6A4A", horns: true, beard: true },
  sheep: { len: 1.2, h: 0.95, c: "#F4F1EA", c2: "#333333", wool: true },
  lamb: { len: 0.8, h: 0.65, c: "#F4F1EA", c2: "#555555", wool: true },
  horse: { len: 2.2, h: 1.7, c: "#8A5A3A", c2: "#3A2A1E", mane: true, neck: true },
  pony: { len: 1.6, h: 1.25, c: "#C08A5A", c2: "#5A3A2A", mane: true, neck: true },
  donkey: { len: 1.6, h: 1.25, c: "#8A9099", c2: "#555555", mane: true, ears: 0.35, neck: true },
  llama: { len: 1.5, h: 1.8, c: "#E8DCC0", c2: "#8A6A4A", wool: true, neck: true, longNeck: true },
  duck: { len: 0.5, h: 0.45, c: "#FFFFFF", c2: "#FFA020", bird: true },
  goose: { len: 0.8, h: 0.8, c: "#F4F4F4", c2: "#FF9A20", bird: true, longNeck: true },
  mouse: { len: 0.2, h: 0.12, c: "#9A9A9A", c2: "#F5A9B8", ears: 0.08 },
  rat: { len: 0.35, h: 0.15, c: "#6E6A66", c2: "#F5A9B8", ears: 0.08 },
  frog: { len: 0.25, h: 0.15, c: "#4CAF50", c2: "#2E7D32", frog: true },
  turtle: { len: 0.5, h: 0.25, c: "#6B8E3A", c2: "#5E8F4A", shell: true },
  tortoise: { len: 0.6, h: 0.35, c: "#8A6A3A", c2: "#7A8A4A", shell: true },
};
/** a recipe (kit shapes, our engine's units, front -y) for an animal with no model */
function builtRecipe(a, what) {
  const B = BUILT[a]; if (!B) return null;
  const U = WORLD_SCALE, L = B.len * U, H = B.h * U, eye = "#111111";
  const pr = [];
  if (B.bird) {
    const bh = H * 0.45;
    pr.push({ t: "sph", at: [0, 0, bh], r: L * 0.42, sc: [0.8, 1.2, 0.8], c: B.c }, { t: "sph", at: [0, -L * 0.35, bh + H * (B.longNeck ? 0.45 : 0.3)], r: L * 0.2, c: B.c },
      { t: "box", at: [0, -L * 0.55, bh + H * (B.longNeck ? 0.43 : 0.28)], s: [L * 0.12, L * 0.22, L * 0.06], c: B.c2 }, { t: "cyl", at: [-L * 0.1, 0, bh * 0.35], r: L * 0.03, h: bh * 0.7, c: B.c2 }, { t: "cyl", at: [L * 0.1, 0, bh * 0.35], r: L * 0.03, h: bh * 0.7, c: B.c2 },
      { t: "sph", at: [-L * 0.1, -L * 0.48, bh + H * (B.longNeck ? 0.5 : 0.34)], r: L * 0.035, c: eye }, { t: "sph", at: [L * 0.1, -L * 0.48, bh + H * (B.longNeck ? 0.5 : 0.34)], r: L * 0.035, c: eye });
    if (B.longNeck) pr.push({ t: "cyl", at: [0, -L * 0.3, bh + H * 0.2], r: L * 0.08, h: H * 0.35, c: B.c });
    return { what, h: +H.toFixed(2), attach: ["ground"], states: ["stand"], prims: pr, fromKind: `animal_${a}` };
  }
  if (B.frog || B.shell) {
    pr.push({ t: B.shell ? "sph" : "box", at: [0, 0, H * 0.5], ...(B.shell ? { r: L * 0.45, sc: [1, 1.1, 0.55] } : { s: [L * 0.8, L, H * 0.8] }), c: B.shell ? B.c2 : B.c },
      { t: "sph", at: [0, -L * 0.55, H * 0.45], r: L * 0.18, c: B.c }, { t: "sph", at: [-L * 0.12, -L * 0.66, H * 0.6], r: L * 0.05, c: eye }, { t: "sph", at: [L * 0.12, -L * 0.66, H * 0.6], r: L * 0.05, c: eye });
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pr.push({ t: "box", at: [x * L * 0.35, y * L * 0.3, H * 0.12], s: [L * 0.18, L * 0.18, H * 0.24], c: B.c });
    return { what, h: +H.toFixed(2), attach: ["ground"], states: ["stand"], prims: pr, fromKind: `animal_${a}` };
  }
  // a four-legged animal: legs 45% of the height, the body above, the head forward (front -y)
  const leg = H * 0.45, bodyH = H * 0.35, bodyW = L * 0.42, headS = Math.min(L * 0.32, H * 0.32), headZ = B.neck ? H * (B.longNeck ? 0.92 : 0.82) - headS / 2 : leg + bodyH * 0.9;
  pr.push({ t: "box", at: [0, 0, leg + bodyH / 2], s: [bodyW, L * 0.78, bodyH], c: B.c, bev: 0.1 });
  if (B.wool) for (const [x, y] of [[-0.5, -0.6], [0.5, -0.6], [-0.5, 0], [0.5, 0], [-0.5, 0.6], [0.5, 0.6], [0, -0.3], [0, 0.3]]) pr.push({ t: "sph", at: [x * bodyW * 0.45, y * L * 0.33, leg + bodyH * 0.75], r: bodyW * 0.36, c: B.c });
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pr.push({ t: "box", at: [x * bodyW * 0.32, y * L * 0.3, leg / 2], s: [bodyW * 0.22, bodyW * 0.22, leg], c: B.wool ? B.c2 : B.c });
  if (B.neck) pr.push({ t: "box", at: [0, -L * 0.38, (leg + bodyH + headZ) / 2], s: [bodyW * 0.45, bodyW * 0.5, headZ - leg - bodyH * 0.4], c: B.c });
  const hy = -L * (B.neck ? 0.45 : 0.46);
  pr.push({ t: "box", at: [0, hy, headZ], s: [headS * 0.85, headS * 1.1, headS], c: B.wool ? B.c2 : B.c, bev: 0.08 });
  pr.push({ t: "sph", at: [-headS * 0.28, hy - headS * 0.56, headZ + headS * 0.15], r: headS * 0.09, c: eye }, { t: "sph", at: [headS * 0.28, hy - headS * 0.56, headZ + headS * 0.15], r: headS * 0.09, c: eye });
  const ear = B.ears ? B.ears * U : headS * 0.35;
  pr.push({ t: "box", at: [-headS * 0.45, hy + headS * 0.2, headZ + headS * 0.5 + ear / 2], s: [headS * 0.15, headS * 0.1, ear], c: B.c2, rx: 0, ry: -20 }, { t: "box", at: [headS * 0.45, hy + headS * 0.2, headZ + headS * 0.5 + ear / 2], s: [headS * 0.15, headS * 0.1, ear], c: B.c2, ry: 20 });
  if (B.horns) pr.push({ t: "cone", at: [-headS * 0.22, hy + headS * 0.1, headZ + headS * 0.75], r: headS * 0.1, h: headS * 0.6, c: "#6B5A4A", rx: 25 }, { t: "cone", at: [headS * 0.22, hy + headS * 0.1, headZ + headS * 0.75], r: headS * 0.1, h: headS * 0.6, c: "#6B5A4A", rx: 25 });
  if (B.beard) pr.push({ t: "box", at: [0, hy - headS * 0.35, headZ - headS * 0.6], s: [headS * 0.22, headS * 0.15, headS * 0.4], c: "#DDD6C2" });
  if (B.mane) pr.push({ t: "box", at: [0, -L * 0.3, (leg + bodyH + headZ) / 2 + headS * 0.3], s: [bodyW * 0.15, bodyW * 0.7, headZ - leg], c: B.c2 });
  pr.push({ t: "box", at: [0, L * 0.42, leg + bodyH * 0.7], s: [bodyW * 0.12, bodyW * 0.12, bodyH * (B.mane ? 1.2 : 0.6)], c: B.mane ? B.c2 : B.c, rx: -30 });
  return { what, h: +H.toFixed(2), attach: ["ground"], states: ["stand"], prims: pr, fromKind: `animal_${a}` };
}
/** the recipe for an animal the story names: the model (parts library, category animal), else our own build; null = none */
export function animalRecipe(name, partRecipe) {
  const a = animalOf(name); if (!a) return null;
  const m = matchPart(a, { category: "animal" });
  if (m) { const r = partRecipe(a, { category: "animal", h: Math.max(1.6, m.part.size[2] * WORLD_SCALE), states: ["stand"] }); /* (2026-11-28) at least 1.6 units: a chick reads in a medium shot */ if (r) return { animal: a, recipe: { ...r, what: name }, from: `model ${m.part.id}` }; }
  const b = builtRecipe(a, name);
  return b ? { animal: a, recipe: b, from: "built from kit shapes" } : { animal: a, recipe: null, from: "none" };
}
