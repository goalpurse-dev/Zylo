// SHOW-PATTERNS (owner 2026-11-28): "when a customer's story says something, the engine already has a tested way to show
// it". From each reference video (the /reference skill) we keep, per KIND OF LINE, what was in the frame (who, which
// thing, what place, doing what), where the camera was and how it moved, and how long the shot lasted. The planner gets
// the most common patterns for each of the script's lines (with OUR characters, parts and places). Never a creator's
// character, design, text or plot: only the generic layout.
//   learned/show_patterns.json = { kinds: { <kind>: { patterns: [ { sig, size, move, camera, who, thing, place, doing, seconds, n, videos } ] } } }
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const PATTERNS_F = path.join(ROOT, "reference", "blocky-worlds", "threejs", "learned", "show_patterns.json");
// the kinds of line (the owner's list first), with the words that mark them (first match wins, in this order)
export const LINE_KINDS = [
  ["creature_appears", "a creature appears", /\b(monster|creature|something (was|is|stood|came|moved)|eyes (in|from|opened)|a (tall|huge|dark) (shape|figure)|shadow (moved|grew)|it (was|came) (out|back)|ghost|giant)\b/],
  ["someone_hides", "someone hides", /\b(hide|hid|hides|hiding|ducked|crouched|under the (bed|table|covers)|behind the (door|curtain|tree|car|couch))\b/],
  ["grows_changes", "something grows or changes", /\b(grew|grows|growing|turned into|turns into|changed|changes|became|becomes|shrank|melted|started to glow|began to glow|got bigger|got smaller|transformed)\b/],
  ["thing_arrives", "a thing arrives", /\b(arrive[sd]?|arriving|pulled up|showed up|shows up|rolled in|landed|was delivered|came down the street|comes down the street|appeared (at|on|in) (the|my) (door|street|yard|window))\b/],
  ["rule_broken", "a rule gets broken", /\b(broke the rule|broke it|breaks the rule|forgot to|ignored|ignores|disobey\w*|didn'?t (listen|stop|follow)|refused|i did it anyway|anyway|against the rule)\b/],
  ["everyone_reacts", "everyone reacts to something", /\b(everyone|everybody|the whole (town|street|class|school)|all the (people|kids|neighbou?rs|adults|animals)|every (animal|kid|neighbou?r|person)|the crowd|people)\b.*\b(stare[sd]?|gasp\w*|scream\w*|cheer\w*|laugh\w*|ran|run|froze|freeze|turned|look\w*|point\w*|clap\w*|wave[sd]?|march\w*|stop\w*)\b/],
  ["does_job", "someone does their job", /\b(works?|working|job|bakes?|baking|sells?|selling|delivers?|delivering|teaches|teaching|fixes|fixing|cooks?|cooking|serves?|serving|cleans?|cleaning|scrubs?|carries|carrying|sweeps?|guards?|patrols?|plants?|feeds?|milks?|drives? the|shift|boss|orders)\b/],
  ["rule_stated", "the town's rule is said", /\b(in this town|every (morning|night|day|year|time)|never|always|nobody (can|is allowed)|you can'?t|you must|only (the|people|ribbons|kids))\b/],
  ["talk", "someone talks", /\b(said|says|asked|asks|told|tells|whispered|shouted|yelled|answered)\b|^"|\?$/],
];
export const KIND_LABEL = Object.fromEntries(LINE_KINDS.map(([k, l]) => [k, l]));
/** the kind of a line (or "other") */
export function lineKind(text) {
  const t = ` ${String(text ?? "").toLowerCase()} `;
  if (/^ in this town\b/.test(t)) return "rule_stated";   // the opening rule line, whatever it is about
  for (const [k, , re] of LINE_KINDS) if (re.test(t)) return k;
  return "other";
}
const J = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
export const loadPatterns = () => J(PATTERNS_F, { kinds: {} });
// ---------------------------------------------------------------- ONE SHOT -> ONE STAGEABLE PATTERN (owner 2026-11-28:
// "a pattern should be enough to stage the shot"): who is in frame and what each does (one of OUR poses), the thing (a
// generic noun) and where it sits relative to the person, what changes during the shot, the camera's size / height /
// move, the shot's length. Read from the saved looks (no AI call).
const PERSON = /\b(man|woman|men|women|dad|mom|mum|father|mother|kid|kids|boy|girl|person|neighbou?r|teacher|grandma|grandpa|baby|driver|police|chef|worker|farmer|baker|child|children|friend|narrator|hero|player|character|guy|lady|student|king|queen|guard)\b/i;
const CROWD = /\b(crowd|everyone|everybody|people|villagers|kids|children|students|neighbou?rs|townsfolk|group|family|families|players|adults)\b/i;
const CREA = /\b(monster|creature|ghost|giant|figure|shadow|entity|beast|thing with|greeter)\b/i;
const ANIMAL = /\b(pig|cow|chicken|hen|goat|sheep|horse|duck|dog|cat|bird|bunny|rabbit|fox|snake|fish|frog|mouse|rat|owl|crow|deer|bear|wolf|puppy|kitten|animals?)s?\b/i;
const SCENERY = /\b(house|houses|street|road|sky|tree|trees|grass|wall|walls|floor|building|buildings|town|city|lawns?|fence|window|windows|room|ground|clouds?|sun|moon|night|light|lights|background|hills?|mud|fields?|path|sidewalk|pavement|yards?|snow|rain|water|river|forest|woods|mountains?|stars?|haze|fog|smoke)\b/i;
// the person's action as one of our poses (MV.moves / CROWD names)
const ACTIONS = [["wave", /\bwav/], ["point", /\bpoint/], ["run", /\b(run|runs|running|ran|chase|flee|sprint)/], ["walk", /\b(walk|walks|walking|strolls?|approach|steps?)\b/], ["hide", /\b(hid|hide|hiding|crouch|duck)/],
  ["look_up", /\b(looks? up|stares? up|gazes? up|looking up)/], ["carry", /\b(hold|holds|holding|carr|clutch|grips?)/], ["talk", /\b(talk|speak|says|said|tells|explain|chat|argu|shout|yell)/], ["sit", /\b(sit|sits|sitting|seated)/],
  ["shiver", /\b(shiver|trembl|scared|afraid|frighten|cower)/], ["reach", /\b(reach|grab|touch)/], ["jump", /\bjump/], ["press", /\b(press|push|presses)/], ["hug", /\bhug/], ["fall", /\b(fall|falls|fell|trip)/],
  ["sleep", /\b(sleep|asleep|lies in bed)/], ["cheer", /\b(cheer|celebrat|clap)/], ["look_back", /\b(looks? back|turns? (around|back))/], ["work", /\b(work|cook|bake|sell|serv|clean|scrub|fix|type|sweep|deliver)/], ["stare", /\b(stare|look|watch|gaze|peer|glanc)/]];
const actionOf = (t) => (ACTIONS.find(([, re]) => re.test(t)) ?? ["stand"])[0];
const RELATION = [["in hand", /\b(holds?|holding|carr\w*|clutch\w*|in (his|her|their) hands?|grips?)\b/], ["behind", /\bbehind\b/], ["beside", /\b(next to|beside|by the|alongside)\b/], ["in front", /\b(in front of|before (a|the))\b/],
  ["above", /\b(above|over (him|her|them|the)|on top of|towering|looms?)\b/], ["under", /\b(under|below|beneath)\b/], ["on", /\b(on (a|the)|sits on|stands on)\b/], ["facing it", /\b(looks? at|stares? at|watch\w* (a|the)|faces?)\b/]];
const relationOf = (t) => (RELATION.find(([, re]) => re.test(t)) ?? [null])[0];
const CHANGES = [["it appears", /\b(appear|emerg|rises?|pops? up|steps out|comes out)/], ["it opens", /\bopen/], ["it falls", /\b(fall|drop|collaps)/], ["it grows", /\b(grow|swell|bigger|expand)/], ["it shrinks", /\b(shrink|smaller)/],
  ["it lights up", /\b(light(s|ing)? up|glow|flash|shin)/], ["it moves in", /\b(arriv|drives? (in|up|past)|rolls?|enters?|walks in)/], ["it leaves", /\b(leav|drives? away|walks away|disappear|vanish)/], ["it breaks", /\b(break|crack|shatter|explod)/], ["they react", /\b(gasp|scream|jump back|freeze|froze|turn to)/]];
const changeOf = (t, move, effect) => { const c = (CHANGES.find(([, re]) => re.test(t)) ?? [null])[0]; const m = { push_in: "the camera pushes in", pull_out: "the camera pulls out", pan: "the camera pans", track: "the camera tracks along", orbit: "the camera circles", tilt: "the camera tilts up", follow: "the camera follows" }[move]; const e = effect && !/^(none|no|-|n\/a)$/i.test(String(effect).trim()) ? `effect: ${String(effect).toLowerCase().slice(0, 30)}` : null; return [c, m, e].filter(Boolean).join("; ") || null; };
const heightOf = (t) => (/over (the |his |her )?shoulder/.test(t) ? "over the shoulder" : /\b(low|ground|floor level|from below|looking up)\b/.test(t) ? "low, looking up" : /\b(high|above|aerial|overhead|top|bird)\b/.test(t) ? "high, looking down" : "eye level");
const nounOf = (w) => String(w).toLowerCase().replace(/[^a-z ]/g, " ").trim().split(/\s+/).filter((x) => x.length > 2 && !/^(the|and|with|small|big|large|tiny|huge|giant|old|new|red|blue|green|yellow|black|white|pink|dark|bright|glowing|wooden|metal|little|blocky|floating)$/.test(x)).pop() ?? null;
/** one look shot (+ its measured shot) -> a pattern */
export function patternOfShot(s, m, placeKindOf = () => "other") {
  const t = `${s.doing ?? ""} ${(s.what ?? []).join(" ")}`.toLowerCase(), whoT = (s.who ?? []).join(" ; ");
  const people = (s.who ?? []).filter((w) => PERSON.test(w) && !CROWD.test(w) && !CREA.test(w)), who = [];
  if (CROWD.test(whoT) || (s.who ?? []).length >= 3) who.push("crowd"); else if (people.length >= 2) who.push("two"); else if (people.length === 1 || (s.who ?? []).some((w) => PERSON.test(w))) who.push("hero");
  if (ANIMAL.test(`${whoT} ${t}`)) who.push("animal");
  if (CREA.test(`${whoT} ${t}`)) who.push("creature");
  const thingW = (s.what ?? []).find((w) => !PERSON.test(w) && !ANIMAL.test(w) && !CREA.test(w) && !SCENERY.test(w));
  const thing = thingW ? nounOf(thingW) : null, kind = LINE_KINDS.some(([k]) => k === s.line_kind) ? s.line_kind : lineKind(`${m?.line ?? ""} ${s.doing ?? ""}`);
  return { kind, size: s.size, move: s.move, height: heightOf(String(s.camera ?? "").toLowerCase()), who, action: who.length && !(who.length === 1 && who[0] === "creature") ? actionOf(t) : null, thing, relation: thing && who.some((w) => ["hero", "two", "crowd"].includes(w)) ? relationOf(t) ?? (s.size === "insert" || s.size === "close" ? "close on it" : "beside") : thing ? "alone in frame" : null,
    change: changeOf(t, s.move, s.effect), placeKind: placeKindOf(s.place), light: String(s.light ?? "").toLowerCase().split(/[ ,]/)[0] || null, seconds: m?.len ?? 0 };
}
/** a video's patterns from its saved look + measure */
export function patternsOfVideo(L, M) {
  const ms = M.shots, pick = ms.length <= 36 ? ms : Array.from({ length: 36 }, (_, k) => ms[Math.round((k * (ms.length - 1)) / 35)]);
  const placeKindOf = (name) => { const p = (L.places ?? []).find((x) => x.name === name) ?? (L.places ?? []).find((x) => String(name ?? "").toLowerCase().includes(String(x.name).toLowerCase().split(" ").pop())); return p?.kind ?? (/street|road|town|square|yard|lawn/i.test(name) ? "town_street" : /room|kitchen|inside|hall|office|shop|class/i.test(name) ? "room" : "other"); };
  return (L.shots ?? []).map((s) => { const m = ms.find((x) => x.n === s.n) ?? pick[s.n - 1]; return m ? patternOfShot(s, m, placeKindOf) : null; }).filter(Boolean);
}
/** THE LIBRARY, rebuilt from every saved look (deterministic: a video counts once) */
export function rebuildPatterns(refDir) {
  const all = { kinds: {}, videos: [] };
  for (const id of fs.readdirSync(refDir)) {
    const L = J(path.join(refDir, id, "look.json"), null), M = J(path.join(refDir, id, "measure.json"), null); if (!L?.shots || !M?.shots || L.kid_safe === false) continue;
    all.videos.push(id);
    for (const p of patternsOfVideo(L, M)) {
      const K = (all.kinds[p.kind] ??= { label: KIND_LABEL[p.kind] ?? p.kind, patterns: [] });
      const sig = [p.size, p.height, p.who.join("+") || "none", p.action ?? "-", p.thing ? p.relation : "-", p.placeKind].join("|");
      let q = K.patterns.find((x) => x.sig === sig);
      if (!q) K.patterns.push((q = { sig, size: p.size, height: p.height, who: p.who, action: p.action, relation: p.relation, place: p.placeKind, things: [], moves: [], changes: [], seconds: [], n: 0, videos: [] }));
      q.n++; if (!q.videos.includes(id)) q.videos.push(id);
      if (p.thing && !q.things.includes(p.thing) && q.things.length < 5) q.things.push(p.thing);
      if (p.move && !q.moves.includes(p.move)) q.moves.push(p.move);
      if (p.change && !q.changes.includes(p.change) && q.changes.length < 4) q.changes.push(p.change);
      if (p.seconds > 0) q.seconds.push(+p.seconds.toFixed(2));
    }
  }
  for (const K of Object.values(all.kinds)) K.patterns.sort((a, b) => b.videos.length - a.videos.length || b.n - a.n);
  all.updated = new Date().toISOString();
  fs.mkdirSync(path.dirname(PATTERNS_F), { recursive: true }); fs.writeFileSync(PATTERNS_F, JSON.stringify(all, null, 1));
  return all;
}
/** (kept for the skill) a video's new patterns: the library is rebuilt from all saved looks */
export function addPatterns(_list, _video) { return rebuildPatterns(path.join(path.dirname(PATTERNS_F), "..", "references")); }
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const WHO = { hero: "the main kid", other: "another person", two: "two people", crowd: "a crowd (6+)", animal: "the animal(s)", creature: "the creature", none: "nobody" };
/** one pattern in words a planner can stage ("medium, eye level, locked: the main kid (carry) with the thing in hand,
 *  in a room; changes: it lights up; ~1.6 s") */
export function describePattern(q) {
  const who = q.who.map((w) => WHO[w] ?? w).join(" + ") || "nobody";
  const moves = (q.moves ?? []).filter((m) => m !== "locked"), mv = moves.length ? moves.slice(0, 2).join(" / ") : "locked";
  const thing = q.relation ? (q.relation === "alone in frame" ? `the thing the line names alone in the frame` : `the thing the line names ${q.relation === "close on it" ? "close in frame" : q.relation}${q.relation === "in hand" || q.relation === "facing it" || q.relation === "close on it" ? "" : " them"}`) : "";
  return `${q.size}, ${q.height ?? "eye level"}, ${mv}: ${who}${q.action ? ` (${q.action})` : ""}${thing ? `, ${thing}` : ""}${q.place && q.place !== "other" ? `, ${q.place.replace(/_/g, " ")}` : ""}${q.changes?.length ? `; changes: ${q.changes[0]}` : ""}; ~${(med(q.seconds) ?? 1.8).toFixed(1)} s (${q.videos.length} video${q.videos.length > 1 ? "s" : ""})`;
}
/** the planner's text: for each line of the script with a kind that has patterns, the top 2 (seen in the most videos) */
export function patternText(lines) {
  const P = loadPatterns(); if (!Object.keys(P.kinds ?? {}).length) return "";
  const out = [];
  lines.forEach((l, i) => {
    const k = lineKind(l.text ?? l), K = P.kinds[k]; if (k === "other" || !K?.patterns?.length) return;
    const top = K.patterns.slice(0, 2).map(describePattern);
    out.push(`line ${i + 1} (${K.label}): ${top.join(" | ")}`);
  });
  return out.length ? `SHOW-PATTERNS (how story videos usually show each kind of line; pick one of these for the line's row(s) when its place has such a camera, with OUR cast, things and places):\n${out.join("\n")}` : "";
}
