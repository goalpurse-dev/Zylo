// PORT: ENTITY REVEAL CAMERAS for every place that lacks them (the towns have v2's own reveal_low / reveal_face).
//   reveal_low:  low, looking up at the creature spot over the hero (the hero small in front), lens 18
//   reveal_face: close on the creature's face height
// A side set without a creature spot gets cr_back (the back of the room, behind the hero). The renderer lights an
// entity on these cameras with a rim light and its eye glow (page/things.js). Pure data: the planner (storyV2.mjs) and
// the renderer (renderV2.mjs) both add the same cameras.
// THE MOVING OPENER (owner 2026-11-26, from 18 reference openings: 15 open on the town / a street, 9 at street level
// moving down the road, 6 as a drone over the street; the opener holds ~0.7-2 s and always moves). Every town gets
//   street_fly: street level, flying along the town's main line toward its middle (8 units over the shot)
//   drone_fly:  high over the street, flying forward and tilting down onto the town
// both keyed paths (page/camera.js keys); shot "top" so the v2 opening rule accepts them as row 1. OPENER_FIX = per-town
// corrections found on the test stills.
export const OPENER_FIX = {
  old_town: { street: 26 },   // the first try flew into a parked van: start past it
  // the suburb's street is Stage A's road along x (y 0-2.5, houses at y +-24): its own paths
  suburb: { explicit: {
    street_fly: { keys: [[0, [-40, 1.5, 2.6], [40, 4, 3], 20, 0], [1, [-31, 1.5, 2.6], [40, 4, 3], 20, 0]] },
    drone_fly: { keys: [[0, [-45, -3, 26], [0, 10, 6], 20, 0], [1, [-31, -1, 21], [10, 10, 1.5], 20, 0]] } } },
};
export function withOpeners(P) {
  const cams = { ...(P.cameras ?? {}) };
  const A = cams.aerial_main ?? cams.aerial_avenue ?? Object.values(cams).find((c) => c.shot === "top");
  if (!A || cams.street_fly) return { ...P, cameras: cams };
  const fx = OPENER_FIX[String(P.id ?? "").split("+")[0]] ?? {};
  if (fx.explicit) {
    for (const [k, v] of Object.entries(fx.explicit)) cams[k] = { loc: v.keys[0][1], tgt: v.keys[0][2], lens: 20, shot: "top", people: [], opener: k.split("_")[0], keys: v.keys };
    return { ...P, cameras: cams };
  }
  // along the town's own tested aerial line (aiming at the big thing's spot pushed city cameras into towers: reverted)
  const T = A.tgt, d = [A.loc[0] - T[0], A.loc[1] - T[1]], L = Math.hypot(...d) || 1, f = [d[0] / L, d[1] / L];
  const at = (k, z) => [T[0] + f[0] * k + (fx.side ?? 0) * -f[1], T[1] + f[1] * k + (fx.side ?? 0) * f[0], z];
  const s0 = fx.street ?? 0.45 * L, s1 = s0 - 9;
  cams.street_fly = { loc: at(s0, fx.z ?? 2.6), tgt: [T[0], T[1], 3.2], lens: 20, shot: "top", people: [], opener: "street",
    keys: [[0, at(s0, fx.z ?? 2.6), [T[0], T[1], 3.2], 20, 0], [1, at(s1, fx.z ?? 2.6), [T[0], T[1], 3.0], 20, 0]] };
  // the drone: the tested aerial itself, flying in (from 1.12x to 0.92x of its distance) and tilting down a little;
  // the checks read the aerial's own position, so it shows whatever the aerial shows
  const lerp = (k) => T.map((v, j) => v + (A.loc[j] - v) * k);
  cams.drone_fly = { loc: A.loc, tgt: A.tgt, lens: A.lens, shot: "top", people: [], opener: "drone", keys: [[0, lerp(1.12), [T[0], T[1], T[2] + 4], A.lens, 0], [1, lerp(0.92), T, A.lens, 0]] };
  // the street fly: the free checks read the END of the flight (where it sees the most); the renderer plays the keys
  { const e = cams.street_fly.keys.at(-1); cams.street_fly = { ...cams.street_fly, loc: e[1], tgt: e[2] }; }
  return { ...P, cameras: cams };
}
export function withReveals(P0, { entityH = 7 } = {}) {
  const P = P0.kind === "town" || P0.cameras?.aerial_main || P0.cameras?.aerial_avenue ? withOpeners(P0) : P0;
  const cams = { ...(P.cameras ?? {}) }, spots = P.spots ?? {}, cs = { ...(P.creature_spots ?? {}) };
  if (Object.values(cams).some((c) => c.reveal)) return { ...P, cameras: cams, creature_spots: cs };
  const hero = spots.hero?.at ?? Object.values(spots)[0]?.at ?? [0, 0, 0];
  if (!Object.keys(cs).length) cs.cr_back = { at: [hero[0], hero[1] + 4.6, 0] };
  const [ck, cr] = Object.entries(cs)[0];
  const wide = cams.wide ?? Object.values(cams)[0];
  const d = [wide.loc[0] - cr.at[0], wide.loc[1] - cr.at[1]], L = Math.hypot(...d) || 1, f = [d[0] / L, d[1] / L];
  const heroSpot = Object.keys(spots).find((k) => spots[k].at === hero) ?? Object.keys(spots)[0];
  cams.reveal_low = { loc: [hero[0] + f[0] * 4.2 + 0.8, hero[1] + f[1] * 4.2, 0.7], tgt: [cr.at[0], cr.at[1], entityH * 0.62], lens: 18, shot: "low", people: heroSpot ? [heroSpot] : [], creature: ck, reveal: "low", port: true };
  cams.reveal_face = { loc: [cr.at[0] + f[0] * 5.5 + 0.6, cr.at[1] + f[1] * 5.5, entityH * 0.8], tgt: [cr.at[0], cr.at[1], entityH * 0.82], lens: 32, shot: "close", people: [], creature: ck, reveal: "face", port: true };
  return { ...P, cameras: cams, creature_spots: cs };
}
