// NIGHTMARE WHEEL (owner 2026-12-06 round 8): which savior can beat which nightmare, for the template page.
// A pair works when the savior has a power that hits one of the nightmare's weaknesses (the rigs' lore tags,
// src/data/nightmareWheelCast.json, made by scripts/nightmare-wheel/web-assets.mjs) or when it is one of the
// hand-made matchups (scripts/nightmare-wheel/matchups.js: the best pairs, highlighted). The spin picks like the
// video's reels: famous legends come up more often (weights 5 / 3 / 2 for fame 3 / 2 / 1), and never a pair that
// can't work.
import ALL from "../data/nightmareWheelCast.json" with { type: "json" };
import { NW_HIDDEN } from "../data/styles.js";

// (round 10) the cast the page shows and spins: without the characters switched off in NW_HIDDEN (styles.js, the one
// setting); names of old jobs still come from the full list
export const CAST = { ...ALL, nightmares: ALL.nightmares.filter((c) => !NW_HIDDEN.includes(c.id)), saviors: ALL.saviors.filter((c) => !NW_HIDDEN.includes(c.id)) };
const TAG_WORDS = { reflection: "reflections", mirror: "mirrors", sight_gaze: "a gaze", iron_steel: "iron and steel", running_water: "running water", written_word: "written words", far_from_water: "being far from water", candy_distraction: "candy", give_back: "giving things back", threshold: "a guarded doorway" };
const word = (t) => TAG_WORDS[t] ?? t.replace(/_/g, " ");
const list = (a) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} or ${a.at(-1)}`);

export const nightmareById = (id) => ALL.nightmares.find((c) => c.id === id) ?? null;
export const saviorById = (id) => ALL.saviors.find((c) => c.id === id) ?? null;
export const roomById = (id) => CAST.rooms.find((r) => r.id === id) ?? null;

/** { ok, good, reason } for a nightmare + savior (ids) */
export function pairInfo(nightmareId, saviorId) {
  const n = nightmareById(nightmareId), s = saviorById(saviorId);
  if (!n || !s) return { ok: true, good: false, reason: "" };
  const m = CAST.matchups?.[`${n.id}/${s.id}`];
  if (m) return { ok: true, good: true, reason: m.idea };
  const hits = n.weak.filter((t) => s.powers.includes(t));
  if (hits.length) return { ok: true, good: false, reason: `${s.name} uses ${list(hits.map(word))} against ${n.name}.` };
  return { ok: false, good: false, reason: `${s.name} has no power against ${n.name}'s weaknesses (${list(n.weak.map(word))}).` };
}

const WEIGHT = { 3: 5, 2: 3, 1: 2 };
function weighted(cards, rand) {
  const total = cards.reduce((a, c) => a + (WEIGHT[c.fame ?? 1] ?? 2), 0);
  let r = rand() * total;
  for (const c of cards) { r -= WEIGHT[c.fame ?? 1] ?? 2; if (r < 0) return c; }
  return cards.at(-1);
}

/** a spin: { nightmare, savior } ids; a side already picked (keep) stays, the other is drawn among pairs that work */
export function spin({ keepNightmare = null, keepSavior = null, rand = Math.random } = {}) {
  const ns = keepNightmare ? [nightmareById(keepNightmare)] : CAST.nightmares.filter((n) => !keepSavior || pairInfo(n.id, keepSavior).ok);
  const nightmare = weighted(ns.filter(Boolean), rand);
  const ss = keepSavior ? [saviorById(keepSavior)] : CAST.saviors.filter((s) => pairInfo(nightmare.id, s.id).ok);
  const savior = weighted(ss.filter(Boolean), rand);
  return { nightmare: nightmare.id, savior: savior.id };
}
