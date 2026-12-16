// HOW THINGS ACT IN A PLACE (owner 2026-11-28: "teach the engine how things act there, how they move, so it doesn't run out
// of information and knows everything so it doesn't have to guess"). For every place map: what each piece is FOR, in the
// planner's own move words and the map's own marks; what CAN'T be done there and what to show instead; how people,
// animals and vehicles come and go and how long it takes (the things table's real speeds); the background's routines;
// the states the place can switch to; the times of day. Plus what was learned for that place from reference videos
// (learned/behave.json, written by /reference): its paths, routines and rules. Our own code and data.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readMoves } from "../v2src/moves.mjs";
import { KINDS } from "./things.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TJ = path.join(ROOT, "reference", "blocky-worlds", "threejs");
/** the planner's move words (boardPlan.mjs MOVES): behaviour may only use these */
export const VERBS = new Set([...Object.keys(readMoves().moves), "sit", "lie", "carry", "point", "wave", "run", "walk", "hide", "reach", "cheer", "stand", "look_up", "shiver", "jump", "fall", "hug", "talk"]);

// what each kind of piece is for. {k} = the piece's id (sofa#1), its marks are {k}:front|back|left|right|a-d|1-3
const USES = [
  [/^(sofa|couch|bench)$/, { does: ["sit on {k}:1 / {k}:2 / {k}:3", "lie on it (lie, {k}:2)", "crouch_hide behind it at {k}:back"] }],
  [/^armchair$/, { does: ["sit in it ({k}:front, facing the camera side)", "crouch_hide behind it at {k}:back"] }],
  [/^(bed|hospitalbed)$/, { does: ["sleep on it ({k}:2)", "wake_with_a_start on it", "sit on its edge ({k}:1)", "hide_under_bed (the kid, at {k}:front)"] }],
  [/^chair$/, { does: ["sit on it ({k}:front)"] }],
  [/^(desk|table|cafetable|dining_table|coffee_table)$/, { does: ["sit at it on the seats {k}:a-d (a = the camera side)", "carry a thing to it and put it down", "lean_in_villain over it from {k}:back"] }],
  [/^(counter|till|stall)$/, { does: ["a worker stands behind it at {k}:back", "a customer stands at {k}:front", "things are handed across it (reach)"] }],
  [/^(shelf|bookcase|cabinet)$/, { does: ["reach for a thing on it", "carry a thing from it"] }],
  [/^lockers$/, { does: ["pull a locker open (pull)", "hide_in_closet (one person)", "lean on it while talking (talk at {k}:front)"] }],
  [/^(fridge|oven|stove|coffeemachine|boiler|acunit)$/, { does: ["pull its door open (pull) / push it shut (push)", "reach in for a thing"], states: "on / off" }],
  [/^door$/, { does: ["walk in or out through it", "peek_corner round it", "push it open / pull it shut"], states: "open / shut" }],
  [/^(floorlamp|bulb|string_lights|bluelight)$/, { does: ["reach to switch it on or off (the light state changes on the word)"], states: "on / off" }],
  [/^(lamp|lightpost)$/, { does: ["lights up on its own at dusk and night", "one named lamp can go off or on on a word (a room's lamp: someone reaches to switch it)"], states: "on / off" }],
  [/^(tv|screen|screens|monitor|computer|console|scoreboard|billboard|wallboard|board|seccam)$/, { does: ["people face it and look at it (it stays in the frame)", "point at it", "it shows OUR words or a picture (a state)"], states: "what it shows" }],
  [/^redbutton$/, { does: ["push it (the machine or the lights change on that word)"] }],
  [/^(car|taxi|bus|truck|police_car|ambulance|tractor)$/, { does: ["drive along the road lane only", "stop at the kerb", "people walk to {k}:left to get in (they are then inside, unseen)"], vehicle: true }],
  [/^helicopter$/, { does: ["hover and land on open ground", "people walk to {k}:front"], vehicle: true }],
  [/^(house|house_[a-z_]+|sub_house_[a-z0-9_-]+|shop|apartment|townhall|barn|tower|clocktower|subway|porch_roof|columns)$/, { does: ["people stand at its front or on its steps", "look_up_slowly at it (a low camera)", "its windows can be lit at night", "nobody climbs it (climb only on a ladder)"] }],
  [/^(tree|pine|palm_tree)$/, { does: ["crouch_hide behind it at {k}:back", "climb it (a kid)", "a cat or bird can sit in it"] }],
  [/^(bush|flowerbed|rocks|rock|log|hay_bale)$/, { does: ["crouch_hide behind it at {k}:back", "peek_corner from {k}:left / {k}:right"] }],
  [/^(fence|fence_[a-z_]+|brickwall|wall)$/, { does: ["peek_corner at its ends ({k}:left / {k}:right)", "stand behind it at {k}:back (only the top half shows)"] }],
  [/^(crate|crates|boxes|barrel|trunk)$/, { does: ["crouch_hide behind it", "push it (big) or carry it (small)", "climb onto it to look over something"] }],
  [/^bin$/, { does: ["climb onto it to look over a fence or wall (the kid)", "crouch_hide behind it", "push it"] }],
  [/^(bucket|basket)$/, { does: ["carry it", "put it down at a mark"] }],
  [/^watertank$/, { does: ["a big tank up on a roof or a stand: seen in wides, never reached", "something can leak or spill from it (a state)"] }],
  [/^(ladder|steps|slope|slide)$/, { does: ["climb it", "jump off the bottom"] }],
  [/^(swing|sandbox|hoop)$/, { does: ["sit on the swing", "jump / cheer around it"] }],
  [/^(fountain|well|canal|pool)$/, { does: ["stand at the edge, look in, point at it, reach for something in it", "a thing can fall in (fall)"], cant: "nobody swims or dives (the engine has no swim move): show people at the edge; something floating on it is a thing, not a person" }],
  [/^cage$/, { does: ["an animal or creature is inside it", "people point at it or reach through it"] }],
  [/^flag$/, { does: ["it waves in the wind on its own"] }],
  [/^cake$/, { does: ["carry it", "people cheer around it"] }],
  [/^far_crowd$/, { does: ["a background crowd only: never spoken to or acted with"] }],
  [/^manhole$/, { does: ["something comes up out of it or falls into it (fall)"], states: "open / closed" }],
  [/^pipes$/, { does: ["crawl along them", "follow them with the camera to what they lead to"] }],
  [/^(driveway|canal)$/, { does: ["people and vehicles cross it"] }],
];
const useOf = (kind) => (USES.find(([re]) => re.test(kind)) ?? [null, { does: ["stand next to it at {k}:front", "look at it", "point at it"] }])[1];

/** what /reference learned for this place (paths, routines, rules), or null */
export function learnedBehave(id) {
  try { const all = JSON.parse(fs.readFileSync(path.join(TJ, "learned", "behave.json"), "utf8")); return all[id] ?? all[String(id).split("+")[0]] ?? null; } catch { return null; }
}
const sec = (d, v) => `${Math.max(0.5, Math.round((d / v) * 2) / 2)} s`;

/** the HOW THINGS ACT HERE section for a place map ({id, pieces, marks, indoor, town} + its payload P) */
export function behaveText(map, P = {}) {
  const out = [];
  // the pieces, one line per kind (with every piece id of that kind)
  // pieces that share a use are one line (a town's 30 houses), at most 6 ids named
  const byUse = new Map();
  for (const p of map.pieces ?? []) { const u = useOf(p.kind); if (!byUse.has(u)) byUse.set(u, []); byUse.get(u).push(p.id); }
  const cants = new Set();
  for (const [u, ids] of byUse) {
    const k = ids[0], named = ids.length > 6 ? `${ids.slice(0, 6).join(", ")} and ${ids.length - 6} more like them` : ids.join(", ");
    out.push(`- ${named}: ${u.does.map((d) => d.replaceAll("{k}", ids.length > 1 ? "<piece>" : k)).join("; ")}${u.states ? ` (states: ${u.states})` : ""}`);
    if (u.cant) cants.add(u.cant);
  }
  // coming and going, and how long it takes (the things table's speeds, in this place's own distances)
  const kid = KINDS.kid?.speed ?? { walk: 2.47, run: 6.08 }, ad = KINDS.adult?.speed ?? { walk: 2.66, run: 7.22 };
  const go = [];
  const mk = map.marks ?? {}, c = mk.center?.at ?? [0, -1.8, 0];
  const doorPiece = (map.pieces ?? []).find((p) => p.kind === "door"), dm = mk.doorway && !mk.doorway.blocked ? ["doorway", mk.doorway] : doorPiece && mk[`${doorPiece.id}:front`] && !mk[`${doorPiece.id}:front`].blocked ? [`${doorPiece.id}:front`, mk[`${doorPiece.id}:front`]] : null;
  if (dm) { const d = Math.hypot(dm[1].at[0] - c[0], dm[1].at[1] - c[1]); go.push(`people come in and leave through the door (walk, mark ${dm[0]}); door to the centre: ${sec(d, kid.walk)} walking, ${sec(d, kid.run)} running (a kid)`); }
  else if (map.indoor) go.push("no door mark: people are already in the room when a scene starts, or walk in from the camera side");
  if (map.town) {
    const car = KINDS.car?.speed ?? { drive: 15.2 };
    go.push(`vehicles only on the road lane (never a person standing on it); a car crosses 30 units of street in ${sec(30, car.drive)}, slows to stop at the kerb`);
    go.push(`people walk along the pavement and cross at the kerb; 10 units of pavement: ${sec(10, kid.walk)} for a kid, ${sec(10, ad.walk)} for an adult`);
  }
  const xs = (map.pieces ?? []).map((p) => p.at[0]);
  if (xs.length > 1) { const w = Math.max(...xs) - Math.min(...xs); if (w > 2) go.push(`across the place (${Math.round(w)} units): ${sec(w, kid.walk)} walking, ${sec(w, kid.run)} running`); }
  go.push("animals: a dog runs fastest (9.5 units/s), a cat walks slowly (1.5) and can sit up high; a bird flies in from the sky");
  out.push(`COMING AND GOING:\n${go.map((g) => `- ${g}`).join("\n")}`);
  // the background's routines (the payload's own loops)
  const bg = Object.entries(P.background ?? {}).map(([k, b]) => `${k} ${b.loop ?? "idle"}`);
  if (bg.length) out.push(`BACKGROUND (they do this on their own, never the story's people): ${bg.slice(0, 12).join(", ")}`);
  // states the place can switch to, and times of day
  const st = Object.entries(P.states ?? {}).map(([k, v]) => `${k}: ${v}`);
  if (st.length) out.push(`STATES (change on a word, then stay changed): ${st.join(", ")}`);
  if (P.times?.length) out.push(`TIMES OF DAY: ${P.times.join(", ")}`);
  // what /reference learned here
  const L = learnedBehave(map.id);
  if (L) {
    if (L.paths?.length) out.push(`PATHS (learned): ${L.paths.map((p) => `${p.who ?? "someone"} ${p.how ?? "walk"} from ${p.from} to ${p.to}${p.note ? ` (${p.note})` : ""}`).join("; ")}`);
    if (L.routines?.length) out.push(`ROUTINES (learned): ${L.routines.map((r) => `${r.who} ${r.does} at ${r.at}`).join("; ")}`);
    if (L.rules?.length) for (const r of L.rules) cants.add(r);   // a stage built from a video: its own rules
    for (const [r, ids] of Object.entries(L.votes ?? {})) if (ids.length >= RULE_VOTES) cants.add(r);   // a shared place: 3 videos agree
  }
  if (cants.size) out.push(`CAN'T HERE (show the alternative instead, never guess):\n${[...cants].map((c) => `- ${c}`).join("\n")}`);
  return `HOW THINGS ACT HERE (use only these moves and marks):\n${out.join("\n")}`;
}

// (2026-11-28) a place's behaviour must hold for ANY story told there: never one video's characters, plot or events
// ("Mom eats the giant burger on the sofa" is a story, not how a living room works; it would also carry another creator's plot)
const STORY = /\b(mom|mum|dad|mother|father|grand\w*|boy|girl|man|men|woman|women|giant|monster|statue|creature|figure|dog|cat|pet|burger|food|neck|legs?|plane|passengers?|balloons?|sun|power|cavern|sparks?|wires?|weeds?|sea|percent|loyalty|rich|billionaire|trainer|advert|claw\w*|tall people|stretch\w*|swallow\w*|floods?|tilt\w*|blacks? out|necks?)\b/i;
// a rule about an event or this story's emptiness, or a marks note (the map already says it): not how the place works
const EVENT = /\b(until|when|once|after|then|while|unless)\b|\bnobody (else )?(is|around|here)\b|\bnothing (moves|ever)\b|\bstays? (empty|quiet)\b|\b(only the|on) marks\b|\b(parents|attendant|tears|grins?)\b/i;
/** the moves that take someone from one mark to another (a path must be one) */
const MOVING = new Set(["walk", "run", "sprint_look_back", "crawl", "back_away", "carry", "push", "pull", "climb", "jump", "fall", "peek_corner", "crouch_hide"]);
/** a rule learned for a place we SHARE across stories counts only when this many reference videos agree (like the style bible) */
export const RULE_VOTES = 3;
const VILLAIN = new Set(["stretch_tall", "loom", "villain_reach", "grin_widening", "lean_in_villain", "appear_behind", "stalk_walk"]);
/** a story's "who" -> a plain role (a kid, an adult, people), or null for a vehicle / creature / thing */
export function roleOf(who) {
  const w = String(who ?? "").toLowerCase();
  if (/\b(car|van|bus|truck|taxi|vehicle|plane|limo\w*|traffic)\b/.test(w)) return null;
  if (/\b(monster|giant|creature|statue|figure|ghost|shadow|thing)\b/.test(w)) return null;
  if (/\b(dog|cat|bird|pet|animal)s?\b/.test(w)) return "a pet";
  if (/\b(kids|children|boys|girls|crowd|people|townsfolk|everyone|neighbou?rs|workers|customers|family)\b/.test(w)) return "people";
  if (/\b(kid|child|boy|girl|son|daughter|sister|brother|baby)\b/.test(w)) return "a kid";
  return "an adult";
}
/** keep only the general behaviour: plain roles, real moves (no villain moves for people), paths that go somewhere, rules about the place */
export function generalize(B, map) {
  const dropped = [], pieceWords = new Set((map?.pieces ?? []).map((p) => p.kind));
  const paths = [], routines = [], rules = [];
  for (const p of B?.paths ?? []) {
    const role = roleOf(p.who);
    if (!role) { dropped.push(`path by ${p.who}: not a person`); continue; }
    if (!MOVING.has(p.how)) { dropped.push(`path ${p.how}: not a way of moving`); continue; }
    if (p.from === p.to) { dropped.push(`path ${p.from} -> ${p.to}: goes nowhere`); continue; }
    if (VILLAIN.has(p.how)) { dropped.push(`path ${p.how}: a creature's move, not a person's`); continue; }
    const { note, ...rest } = p; paths.push({ ...rest, who: role });   // no story notes
  }
  for (const r of B?.routines ?? []) {
    const role = roleOf(r.who);
    if (!role || VILLAIN.has(r.does)) { dropped.push(`routine ${r.who} ${r.does}: story-only`); continue; }
    if (["stand", "talk", "look_up", "watch"].includes(r.does)) { dropped.push(`routine ${r.does}: says nothing about the place`); continue; }
    routines.push({ ...r, who: role });
  }
  for (const r of B?.rules ?? []) {
    const t = String(r).trim();
    if (!t || t.length > 110 || STORY.test(t) || EVENT.test(t)) { dropped.push(`rule "${t.slice(0, 50)}": story-only`); continue; }
    rules.push(t);
  }
  const uniq = (a, key) => a.filter((x, i) => a.findIndex((y) => key(y) === key(x)) === i);
  return { paths: uniq(paths, (x) => `${x.who}|${x.how}|${x.from}|${x.to}`), routines: uniq(routines, (x) => `${x.who}|${x.does}|${x.at}`), rules: uniq(rules, (x) => x.toLowerCase()), dropped, pieceWords: [...pieceWords] };
}

/** a learned stage's behaviour, checked in code: every move is a planner move and every mark exists in the map */
export function checkBehave(B, map) {
  const bad = [], marks = new Set(Object.keys(map?.marks ?? {}));
  const markOk = (m) => !m || marks.has(m) || marks.has(String(m).replace(/#1(?=:|$)/, "")) || /^(camera side|off ?screen|edge|the road)$/i.test(m);
  for (const p of B?.paths ?? []) { if (p.how && !VERBS.has(p.how)) bad.push(`path move "${p.how}" is not a move we have`); if (!markOk(p.from)) bad.push(`path mark ${p.from} is not in the place`); if (!markOk(p.to)) bad.push(`path mark ${p.to} is not in the place`); }
  for (const r of B?.routines ?? []) { if (!VERBS.has(r.does)) bad.push(`routine move "${r.does}" is not a move we have`); if (!markOk(r.at)) bad.push(`routine mark ${r.at} is not in the place`); }
  return bad;
}
