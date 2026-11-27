// THE IDEA STEP (owner 2026-11-26). A prompt is a REQUEST, not the story: "make a scary story" means we decide a scary
// In This Town story (it is never a town where scary stories are banned). Only a prompt that clearly describes a rule or
// a plot is the story itself. A request or an empty prompt picks from THE IDEA LIBRARY (the site's "suggest ideas"
// library: the live judged ideas, copied by scripts/blockyWorlds/devFixture.mjs into
// src/components/viral-tools/blocky-worlds/dev/libraryFixture.json), the mood from the request's words, skipping ideas
// whose main thing (the rule object or the setting) the catalogue cannot show. Free (no model call).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalogue } from "../v2src/catalogue.mjs";
import { allProps } from "../v2src/places/props.mjs";
import { PROPS_EXTRA } from "./propsExtra.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
export const LIBRARY = "C:/Users/Public/Zylo/src/components/viral-tools/blocky-worlds/dev/libraryFixture.json";
const USED = path.join(ROOT, "reference", "blocky-worlds", "threejs", "ideas", "used.json");

/** request (we decide the story) or story (the customer's rule / plot)? */
export function promptKind(p) {
  const t = String(p ?? "").trim().toLowerCase();
  if (!t) return { kind: "empty" };
  const words = t.split(/\s+/).length;
  const asks = /^(please\s+)?(make|write|create|give|tell|do|generate|i want|can you|show)\b/.test(t) || /^(a|an|some|one)\s+(\w+\s+){0,2}(story|video|tale|one)\b/.test(t) || /^(\w+\s+){0,2}(story|video)$/.test(t);
  const rule = /\b(in this town|every|everyone|everybody|nobody|if you|when you|whenever|each (day|night|time)|must|can'?t|cannot|never|always|rule|except|plot twist|turns out)\b/.test(t);
  const plot = words >= 12 && /\b(he|she|they|kid|kids|monster|mom|dad|parents|town|house)\b/.test(t);
  if (rule || plot) return { kind: "story" };
  return asks || words <= 6 ? { kind: "request", mood: moodOf(t) } : { kind: "story" };
}
const moodOf = (t) => (/\b(scary|creepy|horror|spooky|haunted|dark|monster|terrifying|eerie)\b/.test(t) ? "horror" : /\b(funny|silly|comedy|lol|hilarious)\b/.test(t) ? "funny" : /\b(sweet|wholesome|cute|heart|kind)\b/.test(t) ? "wholesome" : /\b(epic|adventure|hero|battle|quest)\b/.test(t) ? "epic" : null);

/** can the catalogue show an idea's main thing? (its setting -> a town / side set; its rule object -> a prop, place object, big thing) */
let CAT = null;
async function catalogue() {
  if (CAT) return CAT;
  const C = await buildCatalogue(), P = { ...allProps(), ...PROPS_EXTRA };
  const placeWords = [...C.towns, ...C.side_sets].flatMap((p) => `${p.id} ${p.name ?? ""} ${p.look ?? ""}`.toLowerCase().split(/[^a-z]+/)).filter((w) => w.length > 3);
  const thingWords = [...Object.entries(P).flatMap(([k, v]) => `${k} ${v.what ?? ""}`.toLowerCase().split(/[^a-z]+/)), ...C.big_things.flatMap((b) => `${b.id} ${b.look ?? ""}`.toLowerCase().split(/[^a-z]+/)), ...[...C.towns, ...C.side_sets].flatMap((p) => (p.objects ?? []).flatMap((o) => o.split("_")))].filter((w) => w.length > 2);
  return (CAT = { places: new Set([...placeWords, "street", "suburb", "square", "town", "school", "house", "home", "park", "shop", "city", "kitchen", "bedroom", "basement", "attic", "forest", "alley", "rooftop", "hospital", "station", "cafe", "classroom", "hallway"]), things: new Set(thingWords) });
}
const STOP = new Set(["the", "a", "an", "of", "with", "and", "her", "his", "their", "your", "one", "little", "old", "big", "small", "no", "every", "its", "that", "this"]);
export async function fits(idea) {
  const K = await catalogue();
  const set = String(idea.setting ?? "").toLowerCase(), prop = String(idea.prop ?? "").toLowerCase();
  const setOk = !set || set.split(/[^a-z]+/).some((w) => K.places.has(w));
  const pw = prop.split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w));
  const head = pw.at(-1) ?? "";
  const propOk = !prop || pw.some((w) => K.things.has(w) || K.things.has(w.replace(/s$/, "")));
  return { ok: setOk && propOk, setOk, propOk, head };
}
/** the library's best fitting idea of that mood (not used before by our test orders) */
export async function pickIdea({ mood = null, seed = 0, log = () => {} } = {}) {
  const rows = JSON.parse(fs.readFileSync(LIBRARY, "utf8"));
  const used = fs.existsSync(USED) ? JSON.parse(fs.readFileSync(USED, "utf8")) : [];
  const cands = rows.filter((r) => !mood || r.idea.mood === mood).filter((r) => !used.includes(r.id)).sort((a, b) => b.score - a.score);
  const skipped = [];
  for (const r of cands) {
    const f = await fits(r.idea);
    if (!f.ok) { skipped.push(`${r.idea.title} (${!f.setOk ? `setting "${r.idea.setting}"` : `object "${r.idea.prop}"`} not in the catalogue)`); continue; }
    fs.mkdirSync(path.dirname(USED), { recursive: true }); fs.writeFileSync(USED, JSON.stringify([...used, r.id]));
    log(`library: ${rows.length} ideas, ${cands.length} of mood ${mood ?? "any"}; skipped ${skipped.length} the catalogue cannot show; picked "${r.idea.title}" (score ${r.score})`);
    return { idea: r.idea, id: r.id, score: r.score, skipped, text: `${r.idea.opener} ${r.idea.premise ?? ""} Twist: ${r.idea.twist ?? ""}`.trim() };
  }
  return null;
}
