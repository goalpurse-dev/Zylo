// THE STAGING KIT (owner 2026-11-29: "Staging is now the most important thing in the engine. STAGE FIRST, THEN FILM.")
// Pure code, free, no engine: what the stager (stager.mjs) reads and what it checks.
//  - THE WORLD of a story: its places' maps (placeMap.mjs), the cast, the things the lines name (a time of day is never a
//    thing), and THE HOMES: a door and a window belong to a house or a wall, a held thing to a hand. Never free-standing.
//  - THE STAGING RECIPES (knocking, faces at windows, a row of houses, sitting by the door, under the bed, an unseen thing
//    shown by its effect), each with its own camera, and the general rule: any new staging composed from marks.
//  - THE CAMERA, CHOSEN LAST from the floor plan: the doer is the subject, big and facing us, with what they act on.
//  - THE STAGING CHECK before any render: subject in frame, big enough, facing, unblocked; every named thing visible;
//    nobody inside walls, furniture or people or standing where they can't be; the action has room; things have a home.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { placeMap } from "./placeMap.mjs";
import { tans, placeBoxes, partsIndex } from "./framing.mjs";
import { TOWNS } from "../v2src/places/towns.mjs";
import { allProps } from "../v2src/places/props.mjs";
import { PROPS_EXTRA } from "./propsExtra.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const r2 = (v) => Math.round(v * 100) / 100;
export const faceTo = (a, p) => (Math.atan2(p[0] - a[0], -(p[1] - a[1])) * 180) / Math.PI;   // renderV2's own
const norm2 = (v) => { const L = Math.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L]; };
const rot2 = (v, deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };

// ---------------------------------------------------------------------------------------------- the world
const TIME_WORDS = new Set(["midnight", "twelve", "noon", "night", "nights", "tonight", "morning", "evening", "dawn", "dusk", "midday", "afternoon", "today", "yesterday", "tomorrow", "oclock", "o'clock", "eleven", "hour", "hours", "minute", "minutes"]);
/** (owner 2026-11-29: "a time of day is not an object") a thing's words without the time words; none left = not a thing */
export const thingWords = (o) => [...(o.words ?? []), o.name].map((w) => String(w ?? "").toLowerCase().replace(/[^a-z' ]/g, "").trim()).filter((w) => w.length > 2 && !w.split(" ").every((x) => TIME_WORDS.has(x)));
const lineHas = (text, words) => { const t = ` ${String(text).toLowerCase().replace(/[^a-z' ]/g, " ")} `; return words.some((w) => new RegExp(`\\b${w.replace(/'/g, "'?")}(s|es)?\\b`).test(t)); };
export const ENT_H = { giant_critter: 15.5, long_one: 14.5, watcher: 11, many_arms: 11.5, rain_thing: 10.5, crawler: 6.5, hollow: 6.5, ghost: 5.5, robot: 7.5, slime: 3.5 };
const HOME_KIND = { door: "door", doors: "door", front_door: "door", window: "window", windows: "window" };

const CAST2 = path.join(ROOT, "reference/blocky-worlds/threejs/cast2");
const glbH = (kind) => { try { const b = JSON.parse(fs.readFileSync(path.join(CAST2, `${kind}.json`), "utf8")).bbox; return +(b[1][2] - b[0][2]).toFixed(2); } catch { return null; } };
export function loadWorld(DIR) {
  const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { return d; } };
  const script = J("script.json"), plan = J("plan.json"), objects = J("objects.json", []), BP = J("built_props.json", {}), BM = J("built_monsters.json", {});
  const RECIPES = { ...allProps(), ...PROPS_EXTRA, ...BP };
  const lines = script.lines.map((l) => String(l.text ?? l));
  const sceneOf = (li) => plan.scenes.find((s) => s.lines.includes(li)) ?? plan.scenes[0];
  const places = [...new Set(plan.scenes.map((s) => s.place))];
  // "inside our house": a room for the door seen from inside (sitting by it, the knocks from inside), when the story has a town
  const town = places.find((p) => TOWNS[p]) ?? null;
  const extra = town && !places.some((p) => ["living_room", "hallway", "apartment_hallway"].includes(p)) ? ["living_room"] : [];
  const MAPS = Object.fromEntries([...places, ...extra].map((id) => [id, placeMap(id)]).filter(([, m]) => m));
  const people = [{ id: "me", name: "me, the narrator", kind: "person", h: 3.04 }, ...plan.cast.filter((c) => c.kind === "person" && c.id !== "me").map((c) => ({ id: c.id, name: c.name ?? c.id, kind: "person", h: /^(sister|brother|baby|cm\d|nb4)$/.test(c.library ?? c.id) ? 3.04 : 3.45 }))];
  const animals = plan.cast.filter((c) => c.kind === "animal").map((c) => ({ id: c.id, name: c.name ?? c.id, kind: "animal", h: glbH(`animal_${c.library ?? c.id}_stand`) ?? 1.4 }));
  const creatures = plan.cast.filter((c) => ["entity", "giant"].includes(c.kind)).map((c) => ({ id: c.id, name: c.name ?? c.library, kind: "creature", lib: c.library, h: BM[c.library]?.size ?? glbH(`ent_${c.library}_stand`) ?? ENT_H[c.library] ?? 4.2, words: thingWords(objects.find((o) => o.kind === "creature" && (o.catalogue_id === c.library || o.id === c.id)) ?? { words: [c.name] }) }));
  const ridOf = (o) => (o.resolve === "build" ? o.id : o.catalogue_id);
  const things = objects.filter((o) => ["object", "worn"].includes(o.kind) && !["rewrite", "partof"].includes(o.resolve) && !o.build_failed).map((o) => {
    const rid = ridOf(o), words = thingWords(o), big = rid === plan.big_thing;
    return { id: o.id, name: o.name, does: o.does ?? "", rid, words, big, home: HOME_KIND[rid] ?? HOME_KIND[o.id] ?? null, h: BP[rid]?.h ?? RECIPES[rid]?.h ?? 1.2, drawable: big || !!RECIPES[rid], held: o.attach === "hand", main: !!o.main };
  }).filter((t) => t.words.length)   // a time of day is not a thing
    .filter((t) => { const o = objects.find((x) => x.id === t.id); return !(["worn", "object"].includes(o?.kind) && (o?.attach === "head" || /\b(above|over|floating)\b/i.test(`${o?.name} ${o?.does ?? ""}`)) && /\b(number|numbers|badge|label|tag|counter|count|score|percent|digits?)\b/i.test(`${o?.id} ${o?.name}`)); });   // a head tag's thing is the tag
  const byId = Object.fromEntries([...people, ...animals, ...creatures, ...things].map((x) => [x.id, x]));
  // what each line names (the creature only where the line names it; the main thing only in lines that name it)
  const named = lines.map((t) => ({ things: things.filter((x) => lineHas(t, x.words)).map((x) => x.id), creatures: creatures.filter((c) => c.words.length && lineHas(t, c.words)).map((c) => c.id), animals: animals.filter((a) => lineHas(t, [a.name.toLowerCase().replace(/^the /, ""), a.id])).map((a) => a.id), exceptMe: /\bexcept me\b/i.test(t) }));
  const HOMES = Object.fromEntries(Object.entries(MAPS).map(([id, m]) => [id, homesOf(id, m)]));
  return { DIR, script, plan, objects, BP, BM, RECIPES, lines, sceneOf, places, extraPlaces: extra, town, MAPS, HOMES, people, animals, creatures, things, byId, named };
}

// ---------------------------------------------------------------------------------------------- the homes
/** the houses of a town (the house prefab: front at local y 0 facing -y, door at x = 0.22 w, the ground window at
 *  x = -0.24 w, z 2.05-4.35) and the walls of a room. Every door / window is one of these: a thing never stands alone. */
export function homesOf(placeId, map) {
  const def = TOWNS[placeId] ?? null, houses = [];
  let k = 0;
  for (const it of def?.items ?? []) {
    if (it.p !== "house") continue; k++;
    const w = it.w ?? 10, d = it.d ?? 9, h = it.h ?? 7, rz = it.rz ?? 0, n = rot2([0, -1], rz), side = rot2([1, 0], rz), at = it.at;
    const P = (lx, ly, z = 0) => [r2(at[0] + side[0] * lx - n[0] * ly), r2(at[1] + side[1] * lx - n[1] * ly), z];
    const out = (p, m) => [r2(p[0] + n[0] * m), r2(p[1] + n[1] * m), p[2]];
    const doorAt = P(w * 0.22, 0), winAt = P(-w * 0.24, 0);
    houses.push({ id: `house#${k}`, at: [at[0], at[1]], n, side, w, d, h, color: it.c ?? "#F2D7A6",
      door: { pos: out(doorAt, 0.12), rot: r2(faceTo(doorAt, out(doorAt, 5))) },
      doorstep: out(doorAt, 1.35), path: out(doorAt, 5.5), street: out(doorAt, 11),
      window: { pos: out(winAt, 0.1), rot: r2(faceTo(winAt, out(winAt, 5))), z0: 2.05, z1: 4.35, base: winAt } });
  }
  // the town's "our house" (the nearest house to the place's camera side of the cul-de-sac), a stable alias
  const ours = houses.length ? [...houses].sort((a, b) => (a.at[0] - a.at[1] * 0.2) - (b.at[0] - b.at[1] * 0.2))[0] : null;
  if (ours) ours.alias = "our_house";
  // a room: the door on its back wall, the place beside it on the floor (the indoor knock, sitting by the door)
  let wallDoor = null;
  if (map?.indoor) {
    const W = (map.solids ?? []).filter((x) => x.wall && x.b[5] - x.b[4] > 3 && x.b[3] - x.b[2] < 1.2), back = W.sort((a, b) => b.b[2] - a.b[2])[0];
    if (back) {
      const y = back.b[2] - 0.14, xs = [-3.6, 3.6, -5.5, 5.5, 0, -2, 2];
      const free = (x) => !(map.pieces ?? []).some((p) => Math.abs(p.at[0] - x) < p.size[0] / 2 + 1.6 && Math.abs(p.at[1] - y) < p.size[1] / 2 + 2.2);
      const x = xs.find(free) ?? 0;
      const sx = [1, -1].map((k) => [k, Math.min(...(map.pieces ?? []).map((p) => Math.hypot(p.at[0] - (x + 1.9 * k), p.at[1] - (y - 1)) - Math.max(p.size[0], p.size[1]) / 2), 99)]).sort((a, b) => b[1] - a[1])[0][0];
      wallDoor = { pos: [x, r2(y), 0], rot: r2(faceTo([x, y], [x, y - 5])), side: [r2(x + 1.5 * sx), r2(y - 0.9), 0], sx, front: [x, r2(y - 3.6), 0], room: [x, r2(y - 7), 0] };
    }
  }
  return { houses, ours, wallDoor };
}
/** a home mark -> {at, facing point, kind}: <house>:door|doorstep|window|path|street, our_house:*, wall:door|door_side|door_front */
export function homeMark(W, place, name) {
  const H = W.HOMES[place]; if (!H) return null;
  const m = String(name).match(/^([a-z_#0-9]+):(door|doorstep|window|path|street|door_side|door_front)$/); if (!m) return null;
  if (m[1] === "wall" && H.wallDoor) { const D = H.wallDoor; return m[2] === "door" ? { at: D.pos, kind: "door", rot: D.rot, wall: true } : m[2] === "door_side" ? { at: D.side, look: D.pos, kind: "spot" } : m[2] === "door_front" ? { at: D.front, look: D.pos, kind: "spot" } : null; }
  const h = H.houses.find((x) => x.id === m[1] || x.alias === m[1]); if (!h) return null;
  if (m[2] === "door") return { at: h.door.pos, rot: h.door.rot, kind: "door", house: h };
  if (m[2] === "window") return { at: h.window.pos, rot: h.window.rot, kind: "window", house: h };
  const p = h[m[2]]; return { at: p, look: h.door.pos, kind: "spot", house: h };
}

// ---------------------------------------------------------------------------------------------- the recipes
// Each recipe: the text the director reads, and the code that lays it out (marks, things on their homes, the camera).
export const RECIPE_IDS = ["none", "show_main", "mirror_look", "window_curtains", "knock_fist", "knock_inside", "knock_from_street", "faces_at_windows", "knock_row", "sit_by_door", "under_bed", "unseen_effect"];
export const RECIPE_TEXT = `STAGING RECIPES (each has a tested camera; set the shot's "recipe" and "target", the code lays out the marks and the camera):
- knock_fist (target: a house id or our_house): the knock seen close: the door of that house, a fist (the knocker's hand) against it at hand height, the door shaking on the knock words. A side view at hand height.
- knock_inside (target: "wall"): the knock from INSIDE the house: the inside of the front door on the room's wall, shaking on the knock words, light under it and a dark shadow in the light (something stands outside). Low camera from the room.
- knock_from_street (target: a house id): the knocker seen FROM BEHIND on the path, facing the door, the whole door in front of it. From the street, a little high.
- faces_at_windows (target: "row"): several houses, a pale face in every lit window (people from the cast or neighbours), all staring out at the subject. A wide from the middle of the street.
- knock_row (target: "row"): the row of houses getting the knock in turn: the knocker at one house's door, the next houses down the row waiting. Each later shot of the line moves the knocker one house closer to our_house ("one by one, coming closer").
- sit_by_door (target: "wall"): someone sitting on the floor beside their own front door, inside, the ear turned to it, listening. A low front camera, the door in frame.
- under_bed (target: the bed piece, e.g. bed#1): someone (a person or the dog) hiding under the bed, only the head showing at floor level. A floor-level camera.
- unseen_effect (target: "door" | "lights" | "window"): a thing we never see, shown by what it does: a door shaking, the lights flickering, a dark shape passing a lit window.
- window_curtains (target: a house id or our_house): a house window with its curtains, closed or open as the line says, lit from inside, seen from the street. Use it when the story is about curtains or blinds.
- mirror_look (target: the mirror's id): someone looking into a mirror: they stand in front of it, filmed over their shoulder, so the mirror shows their face.
- show_main (target: the main thing's id): the story's main thing BIG at its home (the town's middle): the school bell on its tower swinging when it rings, the town's big clock, seen from low so it towers. Use it in every line that names the main thing.
- none: compose the staging yourself from marks (the general rule): put everyone on marks, give facings, moves on words, the camera follows from your plan.
HOME MARKS (things have a home, never free-standing): <house>:door (the door of that house: a door thing goes ONLY here), <house>:window (its window: a face in it = a person on this mark), <house>:doorstep (where someone stands to knock), <house>:path (in front, on the path), <house>:street (across the street from it). our_house:* is the narrator's house. Inside a room: wall:door (the inside of the front door), wall:door_side (on the floor beside it), wall:door_front (in front of it). A held thing is in a person's hand (hold_by).`;

const HELPER = {
  _sill: (c) => ({ prims: [{ t: "box", at: [0, 0, 1.02], s: [2.9, 0.34, 2.05], c }], states: [] }),
  _facelight: () => ({ prims: [{ t: "light", at: [0, 0, 0], c: "#FFE7B8", w: 260, size: 0.4 }], states: [] }),
  _gaplight: () => ({ prims: [{ t: "box", at: [0, 0, 0.02], s: [2.2, 0.5, 0.03], c: "#E8C890", e: "#FFD27A", es: 1.4, solid: false }, { t: "light", at: [0, 0.2, 0.25], c: "#FFD27A", w: 45, size: 0.3 }], states: [] }),
  _shadow: () => ({ prims: [{ t: "box", at: [-0.35, 0.05, 0.045], s: [0.5, 0.42, 0.02], c: "#0B0B10", solid: false }, { t: "box", at: [0.35, 0.05, 0.045], s: [0.5, 0.42, 0.02], c: "#0B0B10", solid: false }], states: [] }),
  _fist: () => ({ prims: [{ t: "box", at: [0, 0.05, 0], s: [0.62, 0.5, 0.56], c: "#CFC8B8", solid: false }, ...[-0.22, -0.075, 0.075, 0.22].map((x) => ({ t: "box", at: [x, -0.24, 0.12], s: [0.13, 0.12, 0.16], c: "#E2DCCD", solid: false })), { t: "box", at: [0, 0.62, -0.06], s: [0.4, 0.75, 0.4], c: "#B9B2A2", solid: false }], states: [] }),
  _doorlamp: () => ({ prims: [{ t: "light", at: [0, 0, 0], c: "#FFE2B0", w: 900, size: 0.6 }], states: [] }),
  _towerlamp: () => ({ prims: [{ t: "light", at: [0, 0, 0], c: "#FFE9C8", w: 2400, size: 1.2 }], states: [] }),
  _belltower: () => ({ prims: [{ t: "box", at: [0, 0, 4.5], s: [3.6, 3.6, 9], c: "#B9A88C" }, { t: "box", at: [0, 0, 9.2], s: [4.2, 4.2, 0.4], c: "#8E7E66", solid: false },
    ...[[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]].map(([x, y]) => ({ t: "box", at: [x, y, 11], s: [0.5, 0.5, 3.4], c: "#B9A88C", solid: false })),
    { t: "box", at: [0, 0, 12.9], s: [4.4, 4.4, 0.5], c: "#8E7E66", solid: false }, { t: "cyl", at: [0, 0, 14.2], r: 3.0, h: 2.2, c: "#7A3B2E", r2: 0.05, v: 4, rz: 45, solid: false },
    { t: "box", at: [0, -1.82, 5.6], s: [1.6, 0.08, 1.6], c: "#F2EEDC", e: "#FFF4D0", es: 0.6, solid: false }, { t: "box", at: [0, -1.86, 5.6], s: [0.08, 0.04, 0.7], c: "#222222", solid: false }], states: [] }),
  _bell_swing: () => ({ prims: [{ t: "cyl", at: [0, 0, -0.2], r: 0.12, h: 0.4, c: "#5A4A3A", solid: false }, { t: "cyl", at: [0, 0, -1.05], r: 1.15, h: 1.5, c: "#D4A83A", r2: 0.55, metal: 0.8, rough: 0.3, solid: false },
    { t: "cyl", at: [0, 0, -1.85], r: 1.3, h: 0.18, c: "#C29A30", metal: 0.8, solid: false }, { t: "sph", at: [0, 0, -2.0], r: 0.25, c: "#6B5A3A", solid: false }], states: [] }),
  _curtains: (c) => ({ prims: [
    { t: "box", at: [-0.6, -0.06, 1.25], s: [1.25, 0.08, 2.4], c: c ?? "#9E3B4E", solid: false, only: "closed" }, { t: "box", at: [0.6, -0.06, 1.25], s: [1.25, 0.08, 2.4], c: c ?? "#9E3B4E", solid: false, only: "closed" },
    { t: "box", at: [-1.08, -0.06, 1.25], s: [0.38, 0.12, 2.4], c: c ?? "#9E3B4E", solid: false, only: "open" }, { t: "box", at: [1.08, -0.06, 1.25], s: [0.38, 0.12, 2.4], c: c ?? "#9E3B4E", solid: false, only: "open" },
    { t: "box", at: [0, -0.1, 2.5], s: [2.7, 0.1, 0.12], c: "#4A3A2A", solid: false }], states: ["closed", "open"] }),
  _porchlamp: () => ({ prims: [{ t: "light", at: [0, 0, 0], c: "#FFD9A0", w: 240, size: 0.5 }], states: [] }),
  _darkshape: () => ({ prims: [{ t: "box", at: [0, 0, 0], s: [0.9, 0.08, 1.9], c: "#0B0B10", solid: false }], states: [] }),
};
/** a helper prop row entry with its prims inline (renderV2 r.extra registers it) */
const helper = (name, pos, rot = 0, extra = {}) => { const k = extra.color ? `${name}_${extra.color.replace("#", "")}` : name; return { recipe: k, prims: HELPER[name](extra.color).prims, pos, rot, ...(extra.act ? { act: extra.act } : {}), ...(extra.state ? { state: extra.state } : {}) }; };
export function windowBay(h, at, curtains = null) { return [...(curtains ? [{ ...helper("_curtains", [r2(h.window.base[0] + h.n[0] * 0.75), r2(h.window.base[1] + h.n[1] * 0.75), 1.95], h.window.rot), state: "open" }] : []), { recipe: "window", pos: [h.window.pos[0], h.window.pos[1], 1.9], rot: h.window.rot, state: "dark" }, helper("_sill", [r2(h.window.base[0] + h.n[0] * 0.95), r2(h.window.base[1] + h.n[1] * 0.95), 0], h.window.rot, { color: h.color }), helper("_facelight", [r2(at[0] + h.n[0] * 1.6), r2(at[1] + h.n[1] * 1.6), 3.2])]; }
export const helperRecipes = (extra) => Object.fromEntries((extra ?? []).filter((x) => x.prims).map((x) => [x.recipe, { prims: x.prims, states: [] }]));

export function fitCam(W, place, cands, tgt, see, lens) {
  const S = solidsOf(W, place);
  for (const loc of cands) {
    const c = { loc, tgt, lens };
    if (S.some((x) => inBox(loc, x, 0.6))) continue;
    if (see.every((q) => [q.at[2] ?? 0, (q.at[2] ?? 0) + q.h].every((z) => { const p = project(c, [q.at[0], q.at[1], z]); return p.z > 0.5 && Math.abs(p.x) < 0.8 && p.y > -0.92 && p.y < 0.75; })) && !see.some((q) => S.some((x) => !inBox([q.at[0], q.at[1], 1], x, 0.2) && segHits(loc, [q.at[0], q.at[1], (q.at[2] ?? 0) + q.h * 0.6], x)))) return loc;
  }
  return null;
}
/** the time (s from the shot start) of the k-th knock word in the shot's words, else spread */
const knockActs = (words, dur) => { const ts = []; (words ?? []).forEach((w) => { if (/^(knock|knocks|knocked|knocking|bang|thump|rap)/i.test(w.w)) ts.push(w.t); }); return ts.length ? ts : [dur * 0.25, dur * 0.5, dur * 0.75]; };

/**
 * Lay out a recipe shot. In: the world, the place, the shot {recipe, target, subject, with, ...}, the ledger positions.
 * Out: { pos: {id: {at, look, pose, kind}}, extra: [helper props], things: [{id, pos, rot, state, act}], camera: {loc, tgt, lens, shot}, notes }
 */
export function layRecipe(W, place, s, ctx = {}) {
  const H = W.HOMES[place] ?? { houses: [] }, notes = [], pos = {}, extra = [], things = [];
  const dur = ctx.dur ?? 1.5, words = ctx.words ?? null, knocks = knockActs(words, dur);
  const knocker = ctx.creatureOK === false ? null : W.creatures[0]?.id ?? null, doorThing = W.things.find((t) => t.home === "door")?.id ?? null, winThing = W.things.find((t) => t.home === "window")?.id ?? null;
  const house = (id) => H.houses.find((h) => h.id === id || h.alias === id) ?? H.ours ?? H.houses[0];
  const shake = (at0) => ({ kind: "shake", at: at0, dur: 0.35, amp: 0.09 });
  const doorOn = (h, act) => { if (doorThing) things.push({ id: doorThing, pos: h.door.pos, rot: h.door.rot, state: "closed", ...(act ? { act } : {}) }); else extra.push({ recipe: "door", pos: h.door.pos, rot: h.door.rot, state: "closed", ...(act ? { act } : {}) }); };
  const cam = (loc, tgt, lens, shot) => ({ loc: loc.map(r2), tgt: tgt.map(r2), lens, shot, fixed: true });
  const R = s.recipe;
  if (["knock_fist", "knock_from_street"].includes(R) || (R === "unseen_effect" && s.target === "door" && !W.MAPS[place]?.indoor)) {
    const h = house(s.target);
    if (!h) return { notes: [`${R}: ${place} has no house with a door: use a town place or knock_inside`] };
    doorOn(h, shake(knocks[0]));
    if (R === "knock_fist") {
      // the fist at hand height on the door's middle, a hair in front of it; it knocks (shakes) on each knock word
      const f = [r2(h.door.pos[0] + h.n[0] * 0.45 - h.side[0] * 0.35), r2(h.door.pos[1] + h.n[1] * 0.45 - h.side[1] * 0.35), 2.3];
      extra.push(helper("_fist", f, h.door.rot, { act: { kind: "shake", at: knocks[0], dur: 1.2, amp: 0.25 } }));
      extra.push(helper("_porchlamp", [r2(h.door.pos[0] + h.n[0] * 2.4 + h.side[0] * 1.2), r2(h.door.pos[1] + h.n[1] * 2.4 + h.side[1] * 1.2), 4.4]));
      const side = rot2(h.n, 48), loc = [h.door.pos[0] + side[0] * 3.1, h.door.pos[1] + side[1] * 3.1, 2.45];
      return { pos, extra, things, camera: cam(loc, [h.door.pos[0] + h.n[0] * 0.3, h.door.pos[1] + h.n[1] * 0.3, 2.3], 35, "medium"), subjectAt: h.door.pos, notes };
    }
    if (R === "knock_from_street" && knocker) pos[knocker] = { at: h.doorstep, look: h.door.pos, pose: "stand", kind: "creature" };
    extra.push(helper("_porchlamp", [r2(h.door.pos[0] + h.n[0] * 0.7 - h.side[0] * 2.4), r2(h.door.pos[1] + h.n[1] * 0.7 - h.side[1] * 2.4), 4.2]));
    // from behind it on the path: the figure and the whole door in front of it (its height from the creature table)
    const Hk = knocker ? W.byId[knocker]?.h ?? 4.2 : 4.4, tgt = [h.door.pos[0], h.door.pos[1], Math.max(2.4, Hk * 0.5)];
    const cands = [8, 10, 12, 14, 16, 18].flatMap((d) => [0, 1.2, -1.2, 2.5, -2.5].map((sd) => [r2(h.doorstep[0] + h.n[0] * d + h.side[0] * sd), r2(h.doorstep[1] + h.n[1] * d + h.side[1] * sd), r2(Math.max(2.6, Hk * 0.55))]));
    const loc = fitCam(W, place, cands, tgt, [{ at: h.doorstep, h: Hk }, { at: h.door.pos, h: 4.4 }], 24) ?? cands[2];
    return { pos, extra, things, camera: cam(loc, tgt, 24, "wide"), subjectAt: h.doorstep, notes };
  }
  if (["knock_inside", "sit_by_door"].includes(R) || (R === "unseen_effect" && s.target === "door")) {
    const D = H.wallDoor; if (!D) return { notes: [`${R}: ${place} is not a room with a wall for the door: use living_room`] };
    if (doorThing) things.push({ id: doorThing, pos: D.pos, rot: D.rot, state: "closed", act: shake(knocks[0]) }); else extra.push({ recipe: "door", pos: D.pos, rot: D.rot, state: "closed", act: shake(knocks[0]) });
    extra.push(helper("_gaplight", [D.pos[0], r2(D.pos[1] - 0.45), 0], D.rot), helper("_shadow", [D.pos[0], r2(D.pos[1] - 0.4), 0], D.rot));
    const who = s.subject && W.byId[s.subject]?.kind === "person" ? s.subject : R === "sit_by_door" ? "me" : null;
    if (who) pos[who] = { at: D.side, look: D.pos, pose: R === "sit_by_door" ? "sit" : "crouch_hide", kind: "person" };
    // sitting by the door: the door and the kid both inside the frame (the camera centred between them, far enough back)
    const mid = [(D.side[0] + D.pos[0]) / 2, (D.side[1] + D.pos[1]) / 2];
    const loc = R === "sit_by_door" ? [r2(mid[0] + 0.5 * D.sx), r2(mid[1] - 6.6), 1.5] : [D.pos[0] + 1.4 * D.sx, D.pos[1] - 5.6, 1.1];
    return { pos, extra, things, camera: cam(loc, R === "sit_by_door" ? [mid[0], mid[1], 1.6] : [D.pos[0], D.pos[1], 1.7], R === "sit_by_door" ? 24 : 30, "medium"), subjectAt: who ? D.side : D.pos, notes };
  }
  if (["faces_at_windows", "knock_row"].includes(R)) {
    // the row: the houses on one side of the cul-de-sac, in order of their angle around its middle
    const big = W.MAPS[place]?.marks?.cul_front ? [166, 0] : [0, 0];
    const row = [...H.houses].sort((a, b) => Math.atan2(a.at[1] - big[1], a.at[0] - big[0]) - Math.atan2(b.at[1] - big[1], b.at[0] - big[0]));
    const ours = H.ours ?? row[0], oi = row.indexOf(ours);
    if (row.length < 2) return { notes: [`${R}: ${place} has no row of houses: use it in the town (${W.town ?? "a town place"})`] };
    if (R === "faces_at_windows") {
      const others = row.filter((h) => h !== ours), h = others[((ctx.step ?? 0) + Math.max(0, others.indexOf(row[(oi + 1) % row.length]))) % others.length];
      const faces = [...(ctx.facesFrom ?? []), "nb1", "nb2", "nb3", "nb4", "cm1", "cm2"].filter((v, i, a) => a.indexOf(v) === i), id = s.subject && W.byId[s.subject]?.kind === "person" && s.subject !== "me" ? s.subject : faces[(ctx.step ?? 0) % faces.length];
      const at = [r2(h.window.base[0] + h.n[0] * 0.42), r2(h.window.base[1] + h.n[1] * 0.42), 0];
      pos[id] = { at, look: ctx.lookAt ?? h.street, pose: "stand", face: "terrified_white", kind: "person", atHome: true };
      extra.push(helper("_sill", [r2(h.window.base[0] + h.n[0] * 0.95), r2(h.window.base[1] + h.n[1] * 0.95), 0], h.window.rot, { color: h.color }), helper("_facelight", [r2(at[0] + h.n[0] * 1.6), r2(at[1] + h.n[1] * 1.6), 3.2]));
      // the window itself over the house's own one (its frame centre at the glass's height), the face in front of its light
      if (winThing) things.push({ id: winThing, pos: [h.window.pos[0], h.window.pos[1], 1.9], rot: h.window.rot, state: "dark" });   // (a lit pane behind the face blew it out)
      const loc = [h.window.base[0] + h.n[0] * 7.5 + h.side[0] * 1.4, h.window.base[1] + h.n[1] * 7.5 + h.side[1] * 1.4, 2.9];
      return { pos, extra, things, camera: cam(loc, [h.window.base[0] + h.n[0] * 0.4, h.window.base[1] + h.n[1] * 0.4, 2.55], 30, "medium"), subject: id, subjectAt: at, notes };
    }
    // knock_row: the knocker at house k of the row (ctx.step: 0, 1, 2 ... coming closer to ours)
    const step = ctx.step ?? 0, k = Math.max(0, oi - 3 + Math.min(3, step)), h = row[(k + row.length) % row.length], nxt = row[(k + 1) % row.length];
    if (knocker) pos[knocker] = { at: h.doorstep, look: h.door.pos, pose: "stand", kind: "creature" };
    doorOn(h, { kind: "shake", at: knocks[0], dur: Math.min(1.2, dur - knocks[0]), amp: 0.14 });
    extra.push(helper("_doorlamp", [r2(h.door.pos[0] + h.n[0] * 1.6 + h.side[0] * 1.2), r2(h.door.pos[1] + h.n[1] * 1.6 + h.side[1] * 1.2), 3.6]));
    for (let j = 1; j <= Math.min(2, step); j++) { const hp = row[(k - j + row.length) % row.length]; extra.push(helper("_porchlamp", [r2(hp.door.pos[0] + hp.n[0] * 1.4), r2(hp.door.pos[1] + hp.n[1] * 1.4), 3.8])); }
    // along the house fronts (a tall frame can't hold two houses side on): the knocker near, the next doors behind it
    const sg = (h.side[0] * (h.doorstep[0] - nxt.doorstep[0]) + h.side[1] * (h.doorstep[1] - nxt.doorstep[1])) > 0 ? 1 : -1, al = [h.side[0] * sg, h.side[1] * sg];
    const Hk = knocker ? W.byId[knocker]?.h ?? 4.2 : 4.4, tgt = [h.doorstep[0] - al[0] * 3 + h.n[0] * 0.5, h.doorstep[1] - al[1] * 3 + h.n[1] * 0.5, Math.max(2.4, Hk * 0.5)];
    const cands = [14, 16, 12, 18, 10].flatMap((a) => [4, 6, 3, 8].map((o) => [r2(h.doorstep[0] + h.n[0] * o + al[0] * a), r2(h.doorstep[1] + h.n[1] * o + al[1] * a), r2(Math.max(2.6, Hk * 0.5))]));
    const loc = fitCam(W, place, cands, tgt, [{ at: h.doorstep, h: Hk }], 22) ?? cands[0];
    return { pos, extra, things, camera: cam(loc, tgt, 22, "wide"), subjectAt: h.doorstep, notes };
  }
  if (R === "show_main") {
    const th = W.things.find((t) => t.id === s.target) ?? W.things.find((t) => t.main) ?? W.things.find((t) => t.big);
    const spot = bigSpot(place); if (!th || !spot) return { notes: [`show_main: no main thing or no town middle in ${place}: show it in the town`] };
    const away = W.MAPS[place]?.marks?.cul_front?.at ?? [spot[0] - 8, spot[1] - 2], dir = norm2([away[0] - spot[0], away[1] - spot[1]]), rot = r2(faceTo(spot, [spot[0] + dir[0] * 5, spot[1] + dir[1] * 5]));
    const ring = (words ?? []).filter((w) => /^(ring|rings|rang|ringing|bell|bells|chime\w*|bong|dong|struck|strikes|hits|twelve)$/i.test(w.w)).map((w) => w.t), t0 = ring[0] ?? dur * 0.25;
    let H = 9;
    if (th.big) things.push({ id: th.id, at: "place" }), H = 14;   // the town's own big thing (the clock) is drawn by the place itself
    else { extra.push(helper("_belltower", [spot[0], spot[1], 0], rot), { ...helper("_bell_swing", [r2(spot[0]), r2(spot[1]), 12.45], rot), act: { kind: "swing", at: t0, dur: Math.max(0.6, dur - t0), amp: 0.5 } }); H = 15; }
    extra.push(helper("_towerlamp", [r2(spot[0] + dir[0] * 6), r2(spot[1] + dir[1] * 6), 7]), helper("_doorlamp", [r2(spot[0] + dir[0] * 3.2), r2(spot[1] + dir[1] * 3.2), 12.6]), helper("_doorlamp", [r2(spot[0] + dir[0] * 4), r2(spot[1] + dir[1] * 4), 4]));   // (the tower read as a black silhouette at night)
    const pc = th.big ? (() => { try { const x = JSON.parse(fs.readFileSync(path.join(ROOT, "reference/blocky-worlds/threejs/v2places", `${place}.json`), "utf8")), P = x.__payload ?? x; return P.cameras?.big_low ?? null; } catch { return null; } })() : null;
    const front = (d0) => { for (const [k, id] of (ctx.people ?? []).slice(0, 3).entries()) { const sd = [-d0[1], d0[0]], o = (k - ((ctx.people.length - 1) / 2)) * 1.7; const at = [r2(spot[0] + d0[0] * 8 + sd[0] * o), r2(spot[1] + d0[1] * 8 + sd[1] * o), 0]; pos[id] = { at, look: [spot[0] + d0[0] * 30, spot[1] + d0[1] * 30], pose: "stand", kind: "person" }; } };
    // on the tested camera: the people where their heads land in the picture's upper middle (never in the captions)
    if (pc && ctx.people?.length) { const c0 = { loc: pc.loc, tgt: pc.tgt, lens: pc.lens ?? 18 }; let f = 0.55; for (const q of [0.35, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82]) { const at = [spot[0] + (pc.loc[0] - spot[0]) * q, spot[1] + (pc.loc[1] - spot[1]) * q, 3.0], p = project(c0, at); if (p.z > 1.5 && p.y > -0.45 && p.y < 0.05) { f = q; break; } }
      const d0 = norm2([pc.loc[0] - spot[0], pc.loc[1] - spot[1]]), D0 = Math.hypot(pc.loc[0] - spot[0], pc.loc[1] - spot[1]) * f, sd = [-d0[1], d0[0]];
      for (const [k, id] of ctx.people.slice(0, 3).entries()) { const o = (k - ((Math.min(3, ctx.people.length) - 1) / 2)) * 1.6; pos[id] = { at: [r2(spot[0] + d0[0] * D0 + sd[0] * o), r2(spot[1] + d0[1] * D0 + sd[1] * o), 0], look: pc.loc, pose: "stand", kind: "person" }; } }
    if (pc) { if (!ctx.people?.length) front(norm2([pc.loc[0] - spot[0], pc.loc[1] - spot[1]])); return { pos, extra, things, camera: cam(pc.loc, pc.tgt, pc.lens ?? 18, "wide"), subjectAt: [spot[0], spot[1], 0], shows: th.id, notes }; }
    front(dir);
    const tgt = [spot[0], spot[1], H * 0.62], cands = [16, 19, 22, 26].flatMap((d) => [0, 12, -12, 25, -25].map((a) => { const d2 = rot2(dir, a); return [r2(spot[0] + d2[0] * d), r2(spot[1] + d2[1] * d), 1.6]; }));
    const see = [{ at: [spot[0], spot[1], 0], h: H }, ...Object.values(pos).map((q) => ({ at: q.at, h: 3.0 }))];
    const loc = fitCam(W, place, ctx.people?.length ? cands.map((c) => [c[0], c[1], 2.4]) : cands, ctx.people?.length ? [tgt[0], tgt[1], H * 0.42] : tgt, see, 22) ?? cands[1];
    return { pos, extra, things, camera: cam(loc, tgt, 22, "wide"), subjectAt: [spot[0], spot[1], 0], shows: th.id, notes };
  }
  // (owner 2026-11-29: "school was tiny figures on empty grey ground") a new place opens on its OWN tested wide camera,
  // so its building / room is in the picture; the line's people stand on their marks in it
  // (owner 2026-11-29: "a mirror shows the reflection of the person looking into it") the person in front of the mirror,
  // facing it; the camera over their shoulder, a little to the side, aimed at the glass (the reflector shows their face)
  if (R === "window_curtains") {
    const h = house(s.target); if (!h) return { notes: ["window_curtains: no house here"] };
    const st = ctx.curtains ?? "closed", base = h.window.base;
    things.push(...(winThing ? [{ id: winThing, pos: [h.window.pos[0], h.window.pos[1], 1.9], rot: h.window.rot, state: "lit" }] : []));
    extra.push({ ...helper("_curtains", [r2(base[0] + h.n[0] * 0.22), r2(base[1] + h.n[1] * 0.22), 1.95], h.window.rot), state: st }, helper("_facelight", [r2(base[0] + h.n[0] * 2.2), r2(base[1] + h.n[1] * 2.2), 3.4]));
    const loc = [base[0] + h.n[0] * 6.5 + h.side[0] * 1.3, base[1] + h.n[1] * 6.5 + h.side[1] * 1.3, 3.0];
    return { pos, extra, things, camera: cam(loc, [base[0] + h.n[0] * 0.3, base[1] + h.n[1] * 0.3, 3.2], 30, "medium"), subjectAt: base, notes };
  }
  if (R === "mirror_look") {
    const mir = W.things.find((t) => t.id === s.target || t.rid === "mirror") ?? null, who = W.byId[s.subject]?.kind === "person" ? s.subject : "me";
    const map = W.MAPS[place], m0 = ctx.P?.[mir?.id]?.at ?? map?.marks?.two_b?.at ?? map?.marks?.center?.at ?? [0, 0, 0];
    const mAt = [m0[0], m0[1], 0], n = [0, -1], at = [r2(mAt[0]), r2(mAt[1] - 1.5), 0];
    if (mir) things.push({ id: mir.id, pos: mAt, rot: 0, state: "normal" });
    pos[who] = { at, look: mAt, pose: s.act?.[0]?.pose ?? "stand", kind: "person" };
    const loc = [r2(at[0] + 1.1), r2(at[1] - 2.9), 2.75], tgt = [mAt[0] - 0.2, mAt[1], 2.2];
    return { pos, extra, things, camera: cam(loc, tgt, 30, "medium"), subjectAt: at, notes };
  }
  if (R === "establish") {
    try { const x = JSON.parse(fs.readFileSync(path.join(ROOT, "reference/blocky-worlds/threejs/v2places", `${place}.json`), "utf8")), P = x.__payload ?? x;
      const cs = Object.entries(P.cameras ?? {}).filter(([, c]) => c.loc && c.tgt && !c.keys && c.shot !== "top");
      const pick = cs.find(([k, c]) => c.opener) ?? cs.find(([k, c]) => ["wide", "two"].includes(c.shot)) ?? cs[0];
      if (pick) return { pos, extra, things, camera: cam(pick[1].loc, pick[1].tgt, pick[1].lens ?? 24, "wide"), notes }; } catch { /* no place file */ }
    return null;
  }
  if (R === "under_bed") {
    const map = W.MAPS[place], bed = (map?.pieces ?? []).find((p) => p.id === s.target || p.alias === s.target) ?? (map?.pieces ?? []).find((p) => p.kind === "bed");
    if (!bed) return { notes: [`under_bed: ${place} has no bed`] };
    const who = s.subject || "me", at = [bed.at[0], r2(bed.at[1] - bed.size[1] / 2 + 0.2), 0];
    const an = W.byId[who]?.kind === "animal", Ha = W.byId[who]?.h ?? 2, at2 = an ? [at[0], r2(at[1] - 0.15), r2(-(Ha - 0.85))] : at;
    pos[who] = { at: at2, look: [at2[0], at2[1] - 6], pose: an ? "sit" : "hide_under_bed", kind: W.byId[who]?.kind ?? "person" };
    const tgt = [at2[0], at2[1] + 0.5, an ? 0.55 : 0.6], cands = [3.4, 4.2, 5, 6].flatMap((d) => [0.6, -0.6, 1.4].map((sd) => [r2(at2[0] + sd), r2(at2[1] - d), 0.5]));
    const loc = fitCam(W, place, cands, tgt, [{ at: [at2[0], at2[1], 0], h: an ? 0.9 : 1.2 }], 28) ?? cands[1];
    return { pos, extra, things, camera: cam(loc, tgt, 28, "medium"), subjectAt: at2, notes };
  }
  if (R === "unseen_effect" && s.target === "lights") {
    const lamp = W.things.find((t) => /lamp|light/.test(t.rid)); const h = house("our_house");
    if (lamp && h) { const p = [r2(h.path[0] + h.side[0] * 3), r2(h.path[1] + h.side[1] * 3), 0]; things.push({ id: lamp.id, pos: p, rot: 0, state: "on", act: { kind: "glow", at: dur * 0.3, dur: dur * 0.5, color: "#FFFFFF" } }); return { pos, extra, things, camera: cam([p[0] + h.n[0] * 7, p[1] + h.n[1] * 7, 1.6], [p[0], p[1], 3.2], 26, "medium"), subjectAt: p, notes }; }
    return { notes: ["unseen_effect lights: no lamp thing in this story: use target door or window"] };
  }
  if (R === "unseen_effect" && s.target === "window") {
    const h = house("our_house"); if (!h) return { notes: ["unseen_effect window: no house here"] };
    extra.push(helper("_darkshape", [r2(h.window.base[0] + h.n[0] * 0.2), r2(h.window.base[1] + h.n[1] * 0.2), 3.2], h.window.rot, { act: { kind: "slide", at: dur * 0.2, dur: dur * 0.6, from: [-2.2, 0] } }));
    return { pos, extra, things, camera: cam([h.window.base[0] + h.n[0] * 6, h.window.base[1] + h.n[1] * 6, 3.0], [h.window.base[0], h.window.base[1], 3.2], 30, "medium"), subjectAt: h.window.base, notes };
  }
  return null;   // "none": the general staging (marks + the camera from the plan)
}

// ---------------------------------------------------------------------------------------------- the camera, chosen last
const SIZE_LENS = { face: 40, medium: 32, wide: 24, insert: 45 };
/** the box of an id at its position (people / animals / creatures / things): [x0, x1, y0, y1, z0, z1] */
export function boxOf(W, id, p) {
  const x = W.byId[id], h = p.h ?? x?.h ?? (x?.kind === "person" ? 3.04 : 1.2), r = x?.kind === "person" ? 0.55 : x?.kind === "creature" ? Math.max(0.7, h * 0.18) : Math.max(0.35, h * 0.35);
  const z0 = p.at[2] ?? 0, sitK = ["sit", "crouch_hide", "hide_under_bed", "lie"].includes(p.pose) ? 0.62 : 1;
  return [p.at[0] - r, p.at[0] + r, p.at[1] - r, p.at[1] + r, z0, z0 + h * sitK];
}
/** the camera from the floor plan: the subject big, facing us, with what it acts on; then turned / moved off any solid */
export function cameraFor(W, place, s, P) {
  const sub = P[s.subject]; if (!sub) return null;
  // a face at a window: filmed from out on the street, straight at the glass (never from along the wall)
  if (sub.atWindow) { const h = (W.HOMES[place]?.houses ?? []).find((x) => x.id === sub.atWindow); if (h) { const d = s.size === "face" ? 4.6 : s.size === "wide" ? 11 : 7.5, b = h.window.base; return { loc: [b[0] + h.n[0] * d + h.side[0] * 1.2, b[1] + h.n[1] * d + h.side[1] * 1.2, 2.9].map(r2), tgt: [b[0] + h.n[0] * 0.4, b[1] + h.n[1] * 0.4, s.size === "face" ? 2.75 : 2.55].map(r2), lens: s.size === "face" ? 40 : 30, shot: s.size === "face" ? "close" : "medium", fixed: true }; } }
  const SB = boxOf(W, s.subject, sub), h = SB[5] - SB[4], isP = ["person", "animal", "creature"].includes(W.byId[s.subject]?.kind);
  const withB = (s.with ?? []).filter((id) => id !== s.subject && P[id]).map((id) => boxOf(W, id, P[id]));
  const U = [SB, ...withB].reduce((a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.min(a[4], b[4]), Math.max(a[5], b[5])]);
  const size = s.size ?? "medium", lens = SIZE_LENS[size] ?? 30, t = tans(lens);
  // what must fit: a face = the head and shoulders (the top 45%), a medium = the subject's top 65% + what it acts on, a wide = everything
  const F = size === "face" && isP ? [SB[0], SB[1], SB[2], SB[3], SB[5] - h * 0.45, SB[5] + 0.1] : size === "medium" ? (withB.length ? [U[0], U[1], U[2], U[3], Math.min(SB[5] - h * 0.65, ...withB.map((b) => b[4])), U[5] + 0.1] : [SB[0], SB[1], SB[2], SB[3], SB[5] - h * 0.65, SB[5] + 0.1]) : size === "insert" ? SB : U;
  const fh = (F[5] - F[4]) * (size === "face" ? 1.45 : 1.18) + 0.2, fw = Math.max(F[1] - F[0], F[3] - F[2]) * (size === "face" ? 1.0 : 1.12) + (size === "face" ? 0.1 : 0.3);
  let D = Math.max(fh / (2 * t.v), fw / (2 * t.h)) + (size === "face" ? 0.2 : 0.5);
  if (size === "wide") D *= 1.12;
  const cx = (F[0] + F[1]) / 2, cy = (F[2] + F[3]) / 2, cz = (F[4] + F[5]) / 2;
  // the subject's facing: from its look point; a thing faces the one acting on it, else the camera side (-y)
  const look = sub.look ?? (s.with?.[0] && P[s.with[0]] ? P[s.with[0]].at : null);
  let face = look ? norm2([look[0] - sub.at[0], look[1] - sub.at[1]]) : [0, -1];
  if (!isP && s.with?.[0] && P[s.with[0]]) face = norm2([P[s.with[0]].at[0] - sub.at[0], P[s.with[0]].at[1] - sub.at[1]]);
  // in front of the face, turned a little toward what it acts on (so both read); people face us three-quarter
  const ang = { front: 0, left: -38, right: 38, behind: 180, low: 0, high: 0, over: 0 }[s.angle ?? "front"] ?? 0;
  let dir = rot2(face, ang + (isP && ang === 0 && look ? 22 : 0));
  let tgt = [cx, cy, cz];
  if (s.angle === "over" && s.with?.[0] && P[s.with[0]]) { const o = P[s.with[0]].at; dir = norm2([o[0] - cx, o[1] - cy]); D = Math.max(D, Math.hypot(o[0] - cx, o[1] - cy) + 2.4); }
  if (s.angle === "behind") tgt = look ? [(cx + look[0]) / 2, (cy + look[1]) / 2, cz] : tgt;
  const z = s.angle === "low" ? Math.max(0.6, SB[4] + 0.6) : s.angle === "high" ? cz + D * 0.45 : size === "face" ? SB[5] - h * 0.28 : cz + Math.min(1.6, D * 0.1);
  if (s.angle === "low") tgt = [cx, cy, cz + 0.3];
  const keep = [s.subject, ...(s.with ?? [])].filter((id) => P[id]).map((id) => P[id].at);
  if (size === "face" && isP) {
    // the head (the top ~35% of a blocky kid) in the upper half: the frame's middle a little under the eyes
    const head = [sub.at[0], sub.at[1], SB[5] - h * 0.2], Hf = 2 * D * t.v, tz = head[2] - 0.12 * Hf;
    const S = solidsOf(W, place), back = (d) => { const far = [head[0] - d[0] * 16, head[1] - d[1] * 16, head[2]]; let best = 16; for (const x of S) { if (inBox(head, x, 0.2)) continue; for (let k = 1; k <= 16; k++) { const q = [head[0] - d[0] * k, head[1] - d[1] * k, head[2]]; if (inBox(q, x, 0)) { best = Math.min(best, k); break; } } } void far; return best; };
    let pick = null;
    for (const da of [0, -24, 24, -48, 48, -70, 70]) {
      const d2 = rot2(dir, da), loc = [head[0] + d2[0] * D, head[1] + d2[1] * D, head[2] - 0.05], st = steerCam(W, place, loc, [head[0], head[1], tz], keep);
      if (st.moved) continue;
      const room = back(d2), score = Math.min(room, 12) - Math.abs(da) * 0.02;
      if (!pick || score > pick.score) pick = { loc, score, room };
      if (room >= 12) break;
    }
    if (pick) return { loc: pick.loc.map(r2), tgt: [head[0], head[1], tz].map(r2), lens, shot: "close", fixed: true, ...(pick.room < 5 ? { nearWall: pick.room } : {}) };
  }
  const st = steerCam(W, place, [cx + dir[0] * D, cy + dir[1] * D, z], tgt, keep);
  return { loc: st.loc.map(r2), tgt: tgt.map(r2), lens, shot: size === "face" ? "close" : size === "insert" ? "medium" : size, fixed: true, ...(st.moved ? { steered: st.moved } : {}) };
}

// ---------------------------------------------------------------------------------------------- geometry for the check
// a turned house is an ORIENTED box: points go into its own frame first (u along its front, v out of its front)
const loc3 = (x, p) => { if (!x.ob) return p; const d = [p[0] - x.ob.c[0], p[1] - x.ob.c[1]]; return [d[0] * x.ob.u[0] + d[1] * x.ob.u[1], d[0] * x.ob.v[0] + d[1] * x.ob.v[1], p[2]]; };
const segHits = (a0, b0, x, pad = 0.1) => { const a = loc3(x, a0), b = loc3(x, b0); let t0 = 0, t1 = 1; for (let k = 0; k < 3; k++) { const lo = x.b[k * 2] + pad, hi = x.b[k * 2 + 1] - pad, d = b[k] - a[k]; if (Math.abs(d) < 1e-9) { if (a[k] < lo || a[k] > hi) return false; continue; } let u = (lo - a[k]) / d, v = (hi - a[k]) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false; } return t1 > 0.04 && t0 < 0.96; };
const inBox = (p0, x, pad = 0.3) => { const p = loc3(x, p0); return inBoxL(p, x, pad); };
const inBoxL = (p, x, pad) => p[0] > x.b[0] - pad && p[0] < x.b[1] + pad && p[1] > x.b[2] - pad && p[1] < x.b[3] + pad && p[2] > x.b[4] - 0.2 && p[2] < x.b[5] + 0.3;
/** the solids of a place for the check: the map's boxes + the town's houses (their bodies, behind the front face) */
const GB = {};
function gateBoxes(place) {
  if (GB[place]) return GB[place];
  try { const x = JSON.parse(fs.readFileSync(path.join(ROOT, "reference/blocky-worlds/threejs/v2places", `${place}.json`), "utf8")), P = x.__payload ?? x; GB[place] = placeBoxes(P, TOWNS[P.base ?? P.id]?.base_obstacles ?? [], partsIndex(ROOT)).filter((b) => b.box[5] - b.box[4] > 1.2); }
  catch { GB[place] = []; }
  return GB[place];
}
/** the place's big spot (the town's middle: its big thing / the story's main thing) */
export function bigSpot(place) { try { const x = JSON.parse(fs.readFileSync(path.join(ROOT, "reference/blocky-worlds/threejs/v2places", `${place}.json`), "utf8")), P = x.__payload ?? x; return P.big?.at ?? null; } catch { return null; } }
export function solidsOf(W, place) {
  const hs = W.HOMES[place]?.houses ?? [];
  const S = (W.MAPS[place]?.solids ?? []).filter((x) => !hs.some((h) => Math.hypot((x.b[0] + x.b[1]) / 2 - (h.at[0] - h.n[0] * h.d / 2), (x.b[2] + x.b[3]) / 2 - (h.at[1] - h.n[1] * h.d / 2)) < Math.max(h.w, h.d) * 0.6));
  for (const h of W.HOMES[place]?.houses ?? []) { const c = [h.at[0] - h.n[0] * (h.d / 2), h.at[1] - h.n[1] * (h.d / 2)]; S.push({ b: [-h.w / 2, h.w / 2, -h.d / 2, h.d / 2, 0, h.h + 2.5], ob: { c, u: h.side, v: h.n }, house: h.id, solid: true }); }
  // the same boxes the renderer's camera check uses (its parts models, its town's measured buildings), shrunk back by its 0.6 pad
  for (const x of gateBoxes(place)) { const b = x.box, cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2; if (hs.some((h) => Math.hypot(cx - (h.at[0] - h.n[0] * h.d / 2), cy - (h.at[1] - h.n[1] * h.d / 2)) < 4)) continue;   // (a turned house: its own oriented box above)
    S.push({ b: [b[0] + 0.6, b[1] - 0.6, b[2] + 0.6, b[3] - 0.6, b[4] + 0.3, b[5] - 0.6], gate: x.n, solid: true }); }
  if (false) { }
  return S;
}
function roomBox(W, place) { const m = W.MAPS[place]; if (!m?.indoor) return null; const Wl = (m.solids ?? []).filter((x) => x.wall && x.b[5] - x.b[4] > 3); if (!Wl.length) return null; const side = Wl.filter((x) => x.b[1] - x.b[0] < 1.2), back = Wl.filter((x) => x.b[3] - x.b[2] < 1.2);
  return { x0: side.length ? Math.min(...side.map((x) => x.b[1])) + 0.5 : -7.4, x1: side.length ? Math.max(...side.map((x) => x.b[0])) - 0.5 : 7.4, y1: back.length ? Math.max(...back.map((x) => x.b[2])) - 0.5 : 5, y0: -17.5, z1: 7.2 }; }
export function steerCam(W, place, loc0, tgt, keep = []) {
  const S = solidsOf(W, place).filter((x) => !keep.some((p) => inBox([p[0], p[1], 1], x, 0.2))), B = roomBox(W, place);
  const ok = (l) => (!B || (l[0] > B.x0 && l[0] < B.x1 && l[1] > B.y0 && l[1] < B.y1 && l[2] < B.z1)) && !S.some((x) => inBox(l, x, 0.6)) && !S.some((x) => segHits(l, tgt, x));
  if (ok(loc0)) return { loc: loc0, moved: null };
  const d = [loc0[0] - tgt[0], loc0[1] - tgt[1]], D = Math.hypot(...d) || 1, a0 = Math.atan2(d[0], d[1]);
  for (const k of [1, 0.85, 0.7, 1.2]) for (const deg of [15, -15, 30, -30, 45, -45, 60, -60]) { const a = a0 + (deg * Math.PI) / 180, l = [tgt[0] + Math.sin(a) * D * k, tgt[1] + Math.cos(a) * D * k, loc0[2]]; if (ok(l)) return { loc: l, moved: `${deg} deg x${k}` }; }
  if (B) return { loc: [Math.max(B.x0, Math.min(B.x1, loc0[0])), Math.max(B.y0, Math.min(B.y1, loc0[1])), Math.min(B.z1, loc0[2])], moved: "kept in the room" };
  return { loc: loc0, moved: "no clear angle" };
}
/** a point in the camera's frame: x, y in -1..1 (the edges), depth */
export function project(cam, q) {
  const f = [cam.tgt[0] - cam.loc[0], cam.tgt[1] - cam.loc[1], cam.tgt[2] - cam.loc[2]], Lf = Math.hypot(...f) || 1, F = f.map((v) => v / Lf);
  let R = [F[1], -F[0], 0]; const Lr = Math.hypot(...R) || 1; R = R.map((v) => v / Lr);
  const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
  const v = [q[0] - cam.loc[0], q[1] - cam.loc[1], q[2] - cam.loc[2]], z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2], t = tans(cam.lens);
  return { x: (v[0] * R[0] + v[1] * R[1] + v[2] * R[2]) / (Math.max(0.05, z) * t.h), y: -(v[0] * U[0] + v[1] * U[1] + v[2] * U[2]) / (Math.max(0.05, z) * t.v), z };
}

// ---------------------------------------------------------------------------------------------- THE STAGING CHECK
const NEED_H = { face: 0.38, medium: 0.3, wide: 0.13, insert: 0.24 };
/** every problem of one staged shot, each a sentence the director can act on ([] = the staging passes) */
export function checkShot(W, place, s, P, cam, { recipe = null, words = [] } = {}) {
  const out = [], name = (id) => W.byId[id]?.name ?? id, S = solidsOf(W, place);
  if (!cam) return [`no camera: the subject ${s.subject} has no mark`];
  if (S.some((x) => inBox(cam.loc, x, 0.4))) out.push(`the camera is inside a wall or building`);
  { const f = [cam.tgt[0] - cam.loc[0], cam.tgt[1] - cam.loc[1], cam.tgt[2] - cam.loc[2]], L = Math.hypot(...f) || 1; if ([0.7, 1.1, 1.6].some((d) => d < L - 0.3 && S.some((x) => inBox([cam.loc[0] + (f[0] / L) * d, cam.loc[1] + (f[1] / L) * d, cam.loc[2] + (f[2] / L) * d], x, 0)))) out.push(`the camera faces a wall right in front of it (the picture would be all wall)`); }
  const sub = P[s.subject];
  if (!sub) out.push(`the subject ${s.subject} is not on any mark`);
  else {
    const B = boxOf(W, s.subject, sub), head = [sub.at[0], sub.at[1], B[5] - 0.45], foot = [sub.at[0], sub.at[1], B[4] + 0.1], chest = [sub.at[0], sub.at[1], (B[4] + B[5]) / 2];
    const ph = project(cam, head), pc = project(cam, chest), pf = project(cam, foot);
    const size = s.size ?? "medium", shown = size === "face" ? (B[5] - B[4]) * 0.45 : size === "medium" ? (B[5] - B[4]) * 0.65 : B[5] - B[4];
    const frac = Math.abs(project(cam, [sub.at[0], sub.at[1], B[5]]).y - project(cam, [sub.at[0], sub.at[1], B[5] - shown]).y) / 2;
    const isThing = !["person", "animal", "creature"].includes(W.byId[s.subject]?.kind);   // a thing: its middle in the picture is enough (a door seen close)
    if (pc.z < 0.5 || Math.abs(pc.x) > 0.85 || (!isThing && ph.y < -1) || pc.y > 0.85) out.push(`the subject ${name(s.subject)} is out of the frame (x ${pc.x.toFixed(2)}, y ${pc.y.toFixed(2)})`);
    else if (frac < (NEED_H[size] ?? 0.3) && !recipe) out.push(`the subject ${name(s.subject)} is too small: ${Math.round(frac * 100)}% of the frame's height for a ${size} (needs ${Math.round((NEED_H[size] ?? 0.3) * 100)}%): a closer size, or put the subject nearer the camera side`);
    if (W.byId[s.subject]?.kind === "person" && !["behind", "over"].includes(s.angle) && !["knock_from_street", "faces_at_windows"].includes(recipe)) {
      const look = sub.look; if (look) { const f = norm2([look[0] - sub.at[0], look[1] - sub.at[1]]), c = norm2([cam.loc[0] - sub.at[0], cam.loc[1] - sub.at[1]]); if (f[0] * c[0] + f[1] * c[1] < -0.2) out.push(`${name(s.subject)} faces away from the camera (facing ${sub.lookName ?? "away"}): turn them toward the camera side, or film from angle "behind" on purpose`); }
    }
    const blocker = S.find((x) => !x.house && (segHits(cam.loc, head, x) && segHits(cam.loc, chest, x))) ?? S.find((x) => x.house && segHits(cam.loc, chest, x) && !inBox(sub.at, x, 0.6));
    if (blocker) out.push(`a ${blocker.house ? `house (${blocker.house})` : "wall or piece of furniture"}${blocker.gate ? ` [${blocker.gate}]` : ""} stands between the camera and ${name(s.subject)}`);
    for (const [id, q] of Object.entries(P)) if (id !== s.subject && q.kind !== "thing" && !(s.angle === "over" && s.with?.[0] === id)) { const b = boxOf(W, id, q); if (segHits(cam.loc, chest, { b }, 0.05) && segHits(cam.loc, head, { b }, 0.05)) out.push(`${name(id)} stands in front of ${name(s.subject)} (blocks the view): move one of them`); }
    void pf;
  }
  // every named thing visible
  for (const id of s.with ?? []) { if (id === s.subject) continue; const q = P[id]; if (!q) { out.push(`${name(id)} is named in the shot but stands on no mark`); continue; } const B = boxOf(W, id, q), c = project(cam, [q.at[0], q.at[1], (B[4] + B[5]) / 2]); if (c.z < 0.4 || Math.abs(c.x) > 0.98 || Math.abs(c.y) > 0.98) out.push(`${name(id)} is out of the frame: the camera can't show both ${name(s.subject)} and ${name(id)} from here (put them closer together)`); }
  // nobody inside walls, furniture or each other, or where they can't stand
  const ids = Object.keys(P);
  for (const id of ids) {
    const q = P[id]; if (q.kind === "thing" || q.home || q.atHome) continue;
    const seat = q.atWindow || (q.at[2] ?? 0) > 0.3 || ["sit", "lie", "hide_under_bed"].includes(q.pose);
    const hit = S.find((x) => inBox([q.at[0], q.at[1], (q.at[2] ?? 0) + 1], x, -0.15));
    if (hit && !seat) out.push(`${name(id)} stands inside ${hit.house ? `a house (${hit.house})` : hit.wall ? "a wall" : "a piece of furniture"}`);
    if (q.road) out.push(`${name(id)} stands on the road (vehicles only)`);
    for (const j of ids) if (j > id && P[j].kind !== "thing" && !P[j].home && Math.hypot(P[j].at[0] - q.at[0], P[j].at[1] - q.at[1]) < 0.85 && Math.abs((P[j].at[2] ?? 0) - (q.at[2] ?? 0)) < 1) out.push(`${name(id)} and ${name(j)} stand inside each other: give them marks at least a step apart`);
  }
  // the action has room: every move's path is clear and its end is in the picture
  for (const m of s.moves ?? []) { const q = P[m.who]; if (!q || !m.toAt) continue; const a = [q.at[0], q.at[1], 1], b = [m.toAt[0], m.toAt[1], 1]; const hit = S.find((x) => segHits(a, b, x) && !inBox(b, x, 0.2)); if (hit) out.push(`${name(m.who)}'s move to ${m.to} runs through ${hit.house ? `a house (${hit.house})` : "a wall or furniture"}: pick a mark on the open floor`); const e = project(cam, [b[0], b[1], 1.5]); if (e.z < 0.4 || Math.abs(e.x) > 1.05) out.push(`${name(m.who)} walks out of the picture (to ${m.to}): the camera must see where they go, or move it in its own shot`); }
  // things have a home
  for (const id of s.with ?? []) { const t = W.byId[id]; if (t?.home && P[id] && !P[id].home) out.push(`the ${t.name} stands on its own: a ${t.home} is always part of a house or a wall (put it at <house>:${t.home} or wall:door)`); }
  return out;
}
