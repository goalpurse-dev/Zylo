// M2: the clarity checks (the owner's car wash review, 2026-10-23), run by the solver before anything is rendered.
//  1. every sentence shows its own action: its beat names (shows.p) a part that acts in that beat, not one that only
//     goes away (hide, stop, off...); congrats is the calm end and is exempt
//  2. finishing touches belong in the setting: no grass or bushes at a car wash, a street, a garage or a room; a prop's
//     type must be on the setting's list (catalog.js SETTING_PROPS)
//  3. nothing floats: a part above the floor rests on the ground or on another part (a roof is a canopy with posts);
//     a raised pipe ends at a part
//  4. no tree stands over a part that acts (a tree over the gas flame)
import { focusOf as focusRaw } from "./focus.js";
import { SETTING_PROPS, TOPIC_PROPS } from "./catalog.js";
import { settingBoxes, settingFloor } from "./framing.js";
import { wiresSpec, spanPoint } from "../kit/wires.js";

const focusOf = (p, cut) => { try { return focusRaw(p, cut); } catch { return null; } };
// verbs that only take something away: a sentence whose only action is one of these shows nothing happening
// verbs that take a part away: a sentence whose part only does these shows nothing. (drain, clean, open and leave are
// actions you see: the level falling, the water clearing, a door swinging open, a car driving off; a pond that "drains
// empty" was refused with them here)
const AWAY = /^(hide|stop|stopSpray|stopPulse|stopDrain|off|gone|untip|lower|refill|close|clear1|clear2|dry)$/;
const overlapXZ = (a, b, pad = 0) => a.min[0] < b.max[0] - pad && b.min[0] < a.max[0] - pad && a.min[2] < b.max[2] - pad && b.min[2] < a.max[2] - pad;
// the settings where a car arriving is a finishing touch (it drives on their floor)
export const CAR_SETTINGS = new Set(["garage", "street", "carwash"]);
export const settingOf = (W = {}) => W.backdrop?.type ?? (W.house === false ? "plain" : "yard");

// What a line's words ask of the part it shows, as the verbs that could play it, in order (the spray gap of 2026-11-12:
// "the spray droops" and "heads spray the lawn" named a spray with nothing to do, and the sprinkler plan was refused)
const WANTS = [
  [/\b(droop|sag|weak|fade|die|dies|dying|dribbl|trickl|sputter|peter)/i, ["droop", "slow", "dim", "shrink", "sag"]],
  [/\b(spray|pour|flow|run|leak|drip|gush|spurt|squirt|stream|flood|fill|rise|rising|start|water|soak|wet|switch(es|ed)? on|turn(s|ed)? on)/i, ["start", "on", "flow", "go", "fill", "rise", "grow", "pour", "leak", "drip", "spray"]],
  [/\b(spin|turn|rotat|whirl|grind|churn|stir|mix)/i, ["spin", "turn", "rotate", "run", "go", "start"]],
  [/\b(open|lift|rais|climb|pump|push|press)/i, ["open", "lift", "raise", "rise", "push", "pump", "press", "go"]],
  [/\b(fall|drop|sink|slid|slide|tip|tilt)/i, ["fall", "drop", "sink", "slide", "tip", "tilt", "go"]],
  [/\b(glow|light|shine|heat|warm|hot)/i, ["glow", "lights", "on", "heat", "start"]],
  [/\b(crack|break|burst|snap|split|jam|clog|block)/i, ["crack", "burst", "snap", "break", "jam", "clog", "grow", "go"]],
  [/\b(build|appear|show|add|install|arrive|come)/i, ["show", "pop", "build", "grow", "start", "go"]],
];
const ANY = ["start", "go", "on", "show", "pop", "grow", "run", "spin", "pulse"];
/**
 * Free, custom plans only (layout.approved !== true): every beat whose shown part has no visible action gets one from its
 * line's own words, among the verbs the part really has (a designed rig: its move whose name the line says, else the
 * line's kind of action, else its first move). Mutates L.beats; returns notes for the trace.
 */
export function giveVerbs(L, sentences = [], verbsOf) {
  const notes = [];
  if (L?.approved === true || typeof verbsOf !== "function") return notes;
  const parts = new Map((L.parts ?? []).map((p) => [p.id, p]));
  for (const b of L.beats ?? []) {
    const p = parts.get(b.shows?.p); if (!p || b.s === "congrats") continue;
    if ((b.do ?? []).some((a) => a.p === p.id && !AWAY.test(a.v))) continue;
    const vs = verbsOf(p).filter((v) => !AWAY.test(v) && !/Back$/.test(v) && v !== "hide");
    if (!vs.length) continue;
    const said = `${b.shows?.does ?? ""} ${(sentences.find((s) => s.role === b.s)?.text) ?? ""}`;
    const words = said.toLowerCase().match(/[a-z]{4,}/g) ?? [];
    const named = vs.find((v) => v.length >= 4 && words.some((w) => v.toLowerCase().startsWith(w.slice(0, 4)) || w.startsWith(v.toLowerCase().slice(0, 4))));
    const want = WANTS.filter(([re]) => re.test(said)).flatMap(([, list]) => list);
    const v = named ?? want.find((x) => vs.includes(x)) ?? ANY.find((x) => vs.includes(x)) ?? vs[0];
    // (a droop in the same beat as a stop of that part would never be seen: the droop is the dying off)
    const dropStop = v === "droop" && (b.do ?? []).some((a) => a.p === p.id && /^(stop|off)$/.test(a.v));
    b.do = [...(b.do ?? []).filter((a) => !(dropStop && a.p === p.id && /^(stop|off)$/.test(a.v))), { p: p.id, v }];
    notes.push(`${b.s}: ${p.id} had nothing to do; it plays "${v}"${dropStop ? " instead of stopping" : ""} ("${String(b.shows?.does ?? "").slice(0, 40)}")`);
  }
  return notes;
}

export function clarityChecks(L, sentences) {
  const problems = [], warnings = [];
  const W = L.world ?? {}, cut = W.cut, setting = settingOf(W), parts = new Map(L.parts.map((p) => [p.id, p]));
  // 1. every sentence shows its own action
  for (const s of sentences) {
    if (s.role === "congrats") continue;
    const b = (L.beats ?? []).find((x) => x.s === s.role);
    if (!b?.shows?.p) { problems.push(`sentence ${s.role}: no shows {p, does}: name the part that visibly does "${s.text}"`); continue; }
    if (!parts.has(b.shows.p)) { problems.push(`sentence ${s.role}: shows names ${b.shows.p}, which is not a part`); continue; }
    const acts = (b.do ?? []).filter((a) => a.p === b.shows.p && !AWAY.test(a.v));
    // (a custom plan is never refused for this, the owner's rule of 2026-11-12: giveVerbs gives the part a movement from
    // its line first; one with no fitting verb at all is a warning)
    if (!acts.length) (L.approved === true ? problems : warnings).push(`sentence ${s.role}: ${b.shows.p} (${b.shows.does}) does nothing in this beat; give it the verb that shows it, or show the part that does`);
  }
  // 2. finishing touches that belong in the setting
  // ("plain" is the yard's lawn with the house taken away: grass, bushes and young trees belong there too; it refused them
  // and was described nowhere, the contradiction list of 2026-11-07)
  const allowed = new Set(SETTING_PROPS[setting] ?? []), green = !["yard", "park", "plain"].includes(setting) ? setting : null;
  for (const p of L.parts) {
    const isGrass = p.kind === "wipe" && /grass/i.test(p.params?.mat ?? "");
    if (green && (["shrubs", "youngTrees", "lawnWet"].includes(p.kind) || isGrass)) problems.push(`part ${p.id} (${isGrass ? "grass" : p.kind}) does not belong in the ${setting} setting: use its props (${[...allowed].join(", ")})`);
    if (p.kind === "prop" && !TOPIC_PROPS.includes(p.params?.type) && !allowed.has(`prop:${p.params?.type}`)) problems.push(`part ${p.id}: a ${p.params?.type} does not belong in the ${setting} setting (allowed: ${[...allowed].filter((x) => x.startsWith("prop:")).map((x) => x.slice(5)).join(", ")})`);
  }
  // 2b. the "Add ..." line brings only finishing touches, never a new machine (a traffic light at a car wash)
  const fin = (L.beats ?? []).find((b) => b.s === "finish"), seen = new Set((L.beats ?? []).filter((b) => b !== fin && L.beats.indexOf(b) < L.beats.indexOf(fin)).flatMap((b) => (b.do ?? []).map((a) => a.p)));
  // (a car rolling into a garage is how a garage door finishes, the planner's own rule: the 60 s free garage door run of
  // 2026-10-30 was refused for it)
  // (and a car arriving wherever cars belong, a street or a car wash too: the planner's prompt offered "a car arriving"
  // as a finish everywhere while this refused it outside a garage, the contradiction list of 2026-11-07)
  for (const a of fin?.do ?? []) { const p = parts.get(a.p); if (p && !seen.has(a.p) && !(p.kind === "car" && CAR_SETTINGS.has(setting)) &&["trafficLight", "carWash", "vendingMachine", "atm", "hydrant", "car", "machine", "tank", "dumpTruck"].includes(p.kind)) problems.push(`finish: ${p.id} (${p.kind}) is a machine, not a finishing touch; add something from the ${setting} list`); }
  // 2c. realistic settings: no natural water (a creek, a stream) on a paved floor; it lies beside the setting (axis "z",
  // past the floor's edge), and what runs off the floor reaches it through a storm drain and a pipe
  const F = settingFloor(W.backdrop);
  if (F) for (const p of L.parts) if (p.kind === "creek") { const b = focusRaw(p, cut); if (b.max[0] > F[0] && b.min[0] < F[1]) problems.push(`part ${p.id}: a creek cannot run across the ${setting}'s paved floor (x ${F[0]} to ${F[1]}); put it beside the setting (axis "z", x past ${F[1] + 2} or before ${F[0] - 2}) and bring the water to it through a storm drain grate and a pipe in the cut face`); }
  // 3. nothing floats
  const floor = W.backdrop?.walkTop ?? (["street", "room", "kitchen"].includes(setting) ? 0.12 : setting === "carwash" ? 0.1 : ["garage", "workshop"].includes(setting) ? 0.08 : 0);
  const solids = [...settingBoxes(W.backdrop, W.cut ?? null)];
  const boxesOf = (p) => (p.kind === "panels" ? (p.params?.panels ?? []).map((q) => { if (!Array.isArray(q.size) || !Array.isArray(q.pos)) return null; const s = q.size.map(Math.abs), a = q.anchor ?? [0, 0, 0]; const c = q.pos.map((v, i) => v + (a[i] * s[i]) / 2); return { ch: q.ch, min: c.map((v, i) => v - s[i] / 2), max: c.map((v, i) => v + s[i] / 2) }; }).filter(Boolean) : [focusOf(p, cut)].filter(Boolean));
  const STANDING = ["box", "boxPop", "machine", "tank", "prop", "panels", "vendingMachine", "atm", "carWash", "trafficLight", "hydrant", "rig"];
  // what can hold something up: solid parts (a pipe, a flow, water or an arrow holds nothing)
  const all = L.parts.filter((p) => [...STANDING, "cabinet", "canopy", "settle", "wipe", "gravel", "bags"].includes(p.kind)).flatMap((p) => boxesOf(p).map((b) => ({ id: p.id, b })));
  const ends = L.parts.flatMap((p) => boxesOf(p).map((b) => ({ id: p.id, b })));
  for (const p of L.parts) {
    if (!STANDING.includes(p.kind)) continue;
    if (p.kind === "rig" && p.params?.mount === "wall") continue; // (a designed part hung on a wall: its recipe check sees to it)
    for (const b of boxesOf(p)) {
      if (b.min[1] <= floor + 0.2) continue; // on the ground (or in the cut)
      // a riser (a vertical pipe) holds a small cap on its top (a wellhead), never a roof
      const small = b.max[0] - b.min[0] <= 1.2 && b.max[2] - b.min[2] <= 1.2;
      const risers = small ? L.parts.filter((x) => x.kind === "riser").map((x) => focusOf(x, cut)).filter(Boolean) : [];
      const holders = [...all.filter((x) => !(x.id === p.id && x.b.ch === b.ch)).map((x) => x.b), ...solids, ...risers];
      // (and the top end of an upright pipe: a well casing built as a pipe run holds its cap, as a riser does; the water
      // well plan of the free harness, 2026-10-28, was refused as "floats" for it)
      const pipeTop = small && L.parts.some((x) => ["pipe", "pipeRun"].includes(x.kind) && (x.params?.path ?? []).some((q) => Array.isArray(q) && q[0] >= b.min[0] - 0.05 && q[0] <= b.max[0] + 0.05 && q[2] >= b.min[2] - 0.05 && q[2] <= b.max[2] + 0.05 && Math.abs(q[1] - b.min[1]) <= 0.25));
      const under = pipeTop || holders.some((o) => overlapXZ(o, b, 0.02) && Math.abs(o.max[1] - b.min[1]) <= 0.25); // its top meets this part's bottom
      // a thin panel mounted on a solid's front face (layoutRules: a timer as a display on the controller cabinet; a
      // traffic light run's plan was refused as "floats" for it): its back on the face, within the face's height and width
      const thin = b.max[2] - b.min[2] <= 0.15;
      const mounted = thin && holders.some((o) => o.min[0] <= b.max[0] && o.max[0] >= b.min[0] && o.min[1] <= b.min[1] + 0.02 && o.max[1] >= b.max[1] - 0.02 && b.min[2] >= o.min[2] - 0.12 && b.min[2] <= o.max[2] + 0.12);
      if (!under && !mounted) problems.push(`part ${p.id}${b.ch ? ` (${b.ch})` : ""} floats: its bottom is at y = ${b.min[1].toFixed(1)} with nothing under it; stand it on the ground or a part (a roof is a canopy, with its posts)`);
    }
  }
  for (const p of L.parts.filter((x) => ["pipe", "pipeRun"].includes(x.kind))) {
    const path = p.params?.path ?? []; if (path.length < 2) continue;
    for (const end of [path[0], path.at(-1)]) {
      if (end[1] <= floor + 0.4) continue;
      const near = [...ends.filter((x) => x.id !== p.id).map((x) => x.b), ...solids].some((o) => end.every((v, i) => v >= o.min[i] - 0.4 && v <= o.max[i] + 0.4));
      if (!near) problems.push(`part ${p.id}: the pipe ends in the air at [${end.map((v) => v.toFixed(1)).join(", ")}]; end it at a part (a pump, a nozzle arch, a tank)`);
    }
  }
  // 4. no tree over a part that acts
  const trees = [...(W.trees ?? []).map(([x, z, s = 1]) => ({ x, z, r: 1.8 * s })), ...L.parts.filter((p) => p.kind === "youngTrees").flatMap((p) => (p.params?.trees ?? []).map(([x, z, s = 1]) => ({ x, z, r: 1.0 * s })))];
  for (const p of L.parts.filter((x) => ["flare", "machine", "boxPop", "tank", "prop", "vendingMachine", "atm", "hydrant"].includes(x.kind))) {
    const b = focusOf(p, cut); if (!b || b.max[1] < 0) continue;
    for (const t of trees) if (t.x > b.min[0] - t.r && t.x < b.max[0] + t.r && t.z > b.min[2] - t.r && t.z < b.max[2] + t.r) { problems.push(`a tree at [${t.x}, ${t.z}] stands over ${p.id}: move the tree clear of it`); break; }
  }
  // 5. power lines run clear of everything but what they hang from (a test case strung its line through a cooling tower)
  for (const w of L.parts.filter((x) => x.kind === "wires")) {
    const s = wiresSpec(w.params), ends = s.pts;
    for (const q of L.parts) {
      if (q === w || ["light", "terrain", "waterBody", "sign", "fx", "rain", "arrows", "outline", "flow", "road"].includes(q.kind)) continue;
      const b = focusOf(q, cut); if (!b) continue;
      // (the part a line hangs from: one of its ends inside the part's box, padded)
      const near = (pt) => pt.every((v, i) => v >= b.min[i] - 0.6 && v <= b.max[i] + 0.6);
      if (ends.some(near)) continue;
      let hit = false;
      for (let i = 0; i < ends.length - 1 && !hit; i++) for (let k = 1; k < 20 && !hit; k++) { const pt = spanPoint(s, i, k / 20); hit = pt.every((v, j) => v > b.min[j] && v < b.max[j]); }
      if (hit) problems.push(`the power line ${w.id} runs through ${q.id}: move ${q.id} or the line's points clear of it`);
    }
  }
  return { problems, warnings };
}
