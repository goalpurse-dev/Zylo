// WHAT THE ENGINE CAN SHOW (owner 2026-11-27, "a free check before payment"): one small file the site's free check reads
// (blocky-worlds-api showCheck), made from the engine itself so it never drifts: the things it can draw (the things
// table, the built vehicles, the catalogue's props / people / animals / creatures / effects, the parts library's own
// words), its staged moments (with the verbs that call them), its moves and its places.
//   node scripts/threejsEngine/tools/capabilities.mjs  -> reference/blocky-worlds/threejs/capabilities.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalogue } from "../v2src/catalogue.mjs";
import { KINDS } from "../port/things.mjs";
import { RECIPES } from "../port/staging.mjs";
import { ACTIONS, PLACE_WORDS } from "../v2src/sayShow.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const C = await buildCatalogue();
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, "reference/blocky-worlds/threejs/parts/index.json"), "utf8")).items.filter((x) => !x.off);
const things = {};
const add = (w, src) => { const k = String(w).toLowerCase().replace(/[^a-z ]/g, "").trim(); if (k.length > 2 && !things[k]) things[k] = src; };
for (const k of Object.keys(KINDS)) if (!k.startsWith("part_")) add(k, "table");
add("bus", "built"); add("school bus", "built");
for (const p of C.props ?? []) add(p.id.replace(/_/g, " "), "catalogue");
for (const p of [...(C.people ?? []), ...(C.animals ?? []), ...(C.entities ?? []), ...(C.giants ?? [])]) { add(p.id.replace(/_/g, " "), "catalogue"); if (p.name) add(p.name, "catalogue"); }
for (const e of Object.keys(C.effects ?? {})) add(e, "effect");
for (const b of C.big_things ?? []) { add(b.id.replace(/_/g, " "), "big thing"); add(String(b.id).split("_").pop(), "big thing"); }
for (const r of Object.keys(C.rain_things ?? {})) add(r, "raining thing");
for (const x of idx) for (const w of x.nameWords ?? x.words ?? []) add(w, "parts");
const moments = Object.entries(RECIPES).map(([id, R]) => ({ id, what: R.what, needs: R.needs }));
const actions = [...new Set([...(C.moves ?? []), ...Object.keys(ACTIONS), "walk", "run", "wave", "point", "hide", "talk", "look", "watch", "stand", "sit", "jump", "climb", "cheer", "drive", "stop", "open"])];
const places = [...C.towns.map((t) => ({ id: t.id, name: t.name, kind: "town" })), ...C.side_sets.map((s) => ({ id: s.id, name: s.name, kind: "set", words: PLACE_WORDS[s.id]?.source ?? null }))];
const out = { made: new Date().toISOString(), things, moments, actions, places, counts: { things: Object.keys(things).length, moments: moments.length, actions: actions.length, places: places.length } };
const F = path.join(ROOT, "reference/blocky-worlds/threejs/capabilities.json");
fs.writeFileSync(F, JSON.stringify(out));
console.log(F, JSON.stringify(out.counts), `${(fs.statSync(F).size / 1024).toFixed(0)} KB`);
