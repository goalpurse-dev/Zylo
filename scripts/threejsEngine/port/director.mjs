// THE DIRECTOR REVIEW, the engine side (owner 2026-11-28): the per-shot menu the API's reviewScene and the AI fix choose
// from, the model's choice -> an engine shot row (checked: what the menu can't do becomes "cant"), and the 8 quick fixes
// the engine always knows how to do. The shared rules / calls: supabase/functions/_shared/blockyWorlds/director.js.
import { QUICK } from "../../../supabase/functions/_shared/blockyWorlds/director.js";

export const FACES = ["neutral", "happy", "big_smile", "worried", "scared", "terrified", "sad", "angry", "smug", "thinking", "neutral_white", "shocked", "terrified_white", "suspicious", "crying_white", "angry_white", "smug_white", "sleepy_white", "dizzy"];
const nameOf = (ctx, id) => (id === "me" ? "me (the narrator)" : ctx.plan.cast.find((c) => c.id === id)?.name ?? id);
/** the places this shot may use: its own, the town, the plan's side sets */
// (owner 2026-11-28: "put this scene in a classroom" did nothing: only the story's own places were offered) the story's
// places first, then every other place the engine has
const placesOf = (ctx, r) => [...new Set([r.place, ctx.plan.town, ...(ctx.plan.side_sets ?? []), ...(ctx.allPlaces ?? [])].filter(Boolean))];
/** what the engine offers for this shot (cameras of its places, the cast, the story's things, the poses) */
export function menuFor(i, ctx) {
  const r = ctx.rows[i], places = placesOf(ctx, r).map((id) => { let P = null; try { P = ctx.placeOf({ ...r, place: id }).P; } catch { return null; } return { id, name: P.name ?? id, cams: Object.entries(P.cameras ?? {}).filter(([k]) => !ctx.camNo({ ...r, place: id }, P, k)).map(([k, c]) => ({ id: k, shot: c.shot ?? "medium", people: (c.people ?? []).length, creature: !!c.creature })) }; }).filter((p) => p && p.cams.length);
  const people = [{ id: "me", name: "me (the narrator)" }, ...ctx.plan.cast.filter((c) => c.kind === "person" && c.id !== "me").map((c) => ({ id: c.id, name: c.name ?? c.id })),
    ...(ctx.extraPeople ?? []).filter((id) => !ctx.plan.cast.some((c) => c.id === id || c.library === id) && id !== "me").map((id) => ({ id, name: `${id.replace(/_/g, " ")} (from the catalogue)` }))];
  const creatures = ctx.plan.cast.filter((c) => ["entity", "giant"].includes(c.kind)).map((c) => ({ id: c.id, name: c.name ?? c.library }));
  const things = ctx.objects.filter((o) => ["object", "worn"].includes(o.kind) && !["rewrite", "partof"].includes(o.resolve) && ctx.RECIPES[ctx.ridOf(o)]).map((o) => ({ id: o.id, name: o.name }));
  return { places, people, creatures, things, poses: Object.keys(ctx.MV.moves).slice(0, 60), faces: FACES, crowdActions: Object.keys(ctx.CROWD),
    now: { place: r.place, cam: r.cam, people: (r.people ?? []).map((p) => ({ id: p.id, pose: p.pose, face: p.face })), creature: r.entity ? { id: r.entity.id, pose: r.entity.state } : null, things: (r.objects ?? []).map((o) => ({ id: o.id, at: o.at })), crowd: r.crowd ?? null } };
}
/** the model's choice (rowSchema) -> an engine row; parts the engine can't do are listed in cant (never dropped silently) */
export function rowFromChoice(d, base, ctx) {
  const cant = d.cant ? [d.cant] : [];
  const [place, cam] = String(d.cam ?? "").split("/"); let P = null; try { P = ctx.placeOf({ ...base, place }).P; } catch { /* */ }
  if (!P?.cameras?.[cam]) return { row: null, cant: [`the camera ${d.cam} does not exist`], offer: d.offer };
  let camId = cam, C = P.cameras[cam];
  const cre = d.creature && d.creature.id !== "none" ? ctx.plan.cast.find((c) => c.id === d.creature.id) : null;
  if (cre && !C.creature && !ctx.BM?.[cre.library]) { const alt = Object.entries(P.cameras).find(([, c]) => c.creature); if (alt) { camId = alt[0]; C = alt[1]; } else cant.push(`the ${cre.name ?? cre.id} can't be shown in ${P.name ?? place}`); }
  const spots = C.people ?? [], ppl = (d.people ?? []).filter((p, j, a) => a.findIndex((q) => q.id === p.id) === j);
  if (ppl.length > spots.length) cant.push(`only ${spots.length} ${spots.length === 1 ? "person fits" : "people fit"} this camera`);
  const ids = new Set(ppl.map((p) => p.id));
  const people = ppl.slice(0, spots.length).map((p, j) => ({ ...(base.people ?? []).find((q) => q.id === p.id), id: p.id, pose: ctx.MV.moves[p.pose] ? p.pose : "stand", face: FACES.includes(p.face) ? p.face : "neutral", spot: spots[j],
    facing: p.facing === "away" ? "away" : p.facing === "each_other" ? ppl.find((q) => q.id !== p.id)?.id ?? "camera" : p.facing === "the_creature" ? "entity" : "camera" }));
  const things = (d.things ?? []).filter((t) => t.id !== "none" && ctx.OBJ[t.id]);
  const insert = things.find((t) => t.where === "insert");
  const objects = insert ? [{ id: insert.id, at: "ground" }] : things.map((t) => (t.where === "hand" && people[0] ? { id: t.id, at: "hand", who: people[0].id } : { id: t.id, at: "ground" }));
  const row = { line: base.line, from_word: base.from_word, place, cam: camId, people: insert ? [] : people, objects,
    ...(cre && !insert ? { entity: { id: cre.id, state: d.creature.pose }, _creatureMode: { far: "far", face: "face", window: "face", legs: "legs", near: null }[d.creature.where] ?? null } : {}),
    ...(d.crowd && !insert ? { crowd: { n: Math.min(9, Math.max(2, d.crowd.n)), action: d.crowd.action } } : {}),
    ...(insert ? { _insert: insert.id } : {}), ...(d.light && d.light !== "as_is" ? { _bright: true } : {}), ...(base.states ? { states: base.states } : {}) };
  return { row, cant, offer: d.offer, dropped: [...ids].filter((id) => !people.some((p) => p.id === id)) };
}
/** the quick fixes this shot offers (Wrong character only with people in it, Show the thing bigger only with a thing) */
export function quickFor(r) { return QUICK.filter((q) => (q.id !== "wrong_character" || (r.people ?? []).length) && (q.id !== "bigger_thing" || (r.objects ?? []).length || r._insert)); }
/** one quick fix -> { row, label, cant?, offer? } (deterministic: no AI call) */
export function applyQuick(i, id, ctx) {
  const r = ctx.rows[i], P = ctx.placeOf(r).P, cams = Object.entries(P.cameras ?? {}).filter(([k, c]) => !ctx.camNo(r, P, k) && !c.opener && (c.people ?? []).length >= (r.people ?? []).length && (!r.entity || c.creature || ctx.BM?.[ctx.plan.cast.find((x) => x.id === r.entity.id)?.library]));
  const respot = (nr, C) => ({ ...nr, people: (nr.people ?? []).map((p, j) => ({ ...p, spot: (C.people ?? [])[j] ?? p.spot })) });
  const next = (same) => { const k = cams.findIndex(([c]) => c === r.cam), list = same ? cams.filter(([, c]) => c.shot === P.cameras[r.cam]?.shot) : cams; return list.find(([c], j) => c !== r.cam && j >= 0 && cams.findIndex(([x]) => x === c) > k) ?? list.find(([c]) => c !== r.cam) ?? null; };
  const line = ` ${String(ctx.script.lines[r.line - 1]?.text ?? "").toLowerCase()} `;
  switch (id) {
    case "closer": return { row: { ...r, _reframe: { dv: 0, back: 0.7, up: 0 } }, label: "the camera closer" };
    case "further": return { row: { ...r, _reframe: { dv: 0, back: 1.6, up: 0.2 } }, label: "the camera further back" };
    case "too_dark": return { row: { ...r, _bright: true }, label: "brighter" };
    case "other_angle": { const n = next(true) ?? next(false); return n ? { row: respot({ ...r, cam: n[0], _flip: !r._flip, _reframe: undefined }, n[1]), label: "a different angle" } : { row: { ...r, _flip: !r._flip }, label: "a different angle (the other side)" }; }
    case "redo": { const n = next(false); return n ? { row: respot({ ...r, cam: n[0], _reframe: undefined, _insert: undefined }, n[1]), label: "a new take" } : { row: { ...r, _flip: !r._flip, _reframe: undefined }, label: "a new take" }; }
    case "bigger_thing": {
      const o = (r.objects ?? []).map((x) => ctx.OBJ[x.id]).find((q) => q && (q.words ?? []).some((w) => line.includes(String(w).toLowerCase()))) ?? ctx.OBJ[r._insert] ?? ctx.OBJ[(r.objects ?? [])[0]?.id];
      if (!o) return { row: null, cant: "There's no thing in this shot to show bigger.", offer: "describe the thing you want to see in this shot" };
      const p0 = (r.people ?? []).find((p) => p.id !== "crowd"), small = (ctx.RECIPES[ctx.ridOf(o)]?.h ?? 9) <= 2.4 && !o.animal;
      return p0 && small ? { row: { ...r, objects: (r.objects ?? []).map((x) => (x.id === o.id ? { id: o.id, at: "hand", who: p0.id } : x)), people: r.people.map((p) => (p.id === p0.id ? { ...p, pose: "carry" } : p)) }, label: `the ${o.name} in ${nameOf(ctx, p0.id)}'s hands` }
        : { row: { ...r, people: [], crowd: undefined, entity: undefined, objects: [{ id: o.id, at: "ground" }], _insert: o.id }, label: `the ${o.name} close up` };
    }
    case "wrong_place": {
      const opts = placesOf(ctx, r).filter((p) => p !== r.place);
      const hinted = opts.find((p) => { const nm = String(ctx.placeOf({ ...r, place: p }).P.name ?? p).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3); return nm.some((w) => line.includes(w)) || line.includes(p.replace(/_/g, " ")); }) ?? opts[0];
      if (!hinted) return { row: null, cant: "This story has no other place to move the shot to.", offer: "describe the place you want in a new scene" };
      const P2 = ctx.placeOf({ ...r, place: hinted }).P, c2 = Object.entries(P2.cameras ?? {}).find(([k, c]) => !c.opener && (c.people ?? []).length >= (r.people ?? []).length && c.shot === "medium") ?? Object.entries(P2.cameras ?? {}).find(([, c]) => !c.opener && (c.people ?? []).length >= (r.people ?? []).length);
      if (!c2) return { row: null, cant: `Nobody fits a camera in ${P2.name ?? hinted}.`, offer: "describe the shot in a new scene" };
      return { row: respot({ ...r, place: hinted, cam: c2[0], _reframe: undefined, stage: undefined }, c2[1]), label: `moved to ${P2.name ?? hinted}` };
    }
    case "wrong_character": {
      const ppl = r.people ?? []; if (!ppl.length) return { row: null, cant: "There's nobody in this shot to change.", offer: "describe who should be in this shot" };
      const cast = ctx.plan.cast.filter((c) => c.kind === "person");
      const named = cast.find((c) => !ppl.some((p) => p.id === c.id) && String(c.name ?? "").length > 1 && line.includes(String(c.name).toLowerCase()));
      const k = ppl.findIndex((p) => p.id !== "me"), at = k >= 0 ? k : 0, swap = named ?? cast.find((c) => !ppl.some((p) => p.id === c.id));
      if (!swap) return { row: null, cant: "There's no other character in this story.", offer: "describe who should be in this shot" };
      return { row: { ...r, people: ppl.map((p, j) => (j === at ? { ...p, id: swap.id } : p)) }, label: `${swap.name ?? swap.id} instead of ${nameOf(ctx, ppl[at].id)}` };
    }
  }
  return { row: null, cant: `unknown quick fix ${id}`, offer: null };
}
