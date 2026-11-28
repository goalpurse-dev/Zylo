// STAGING RECIPES (owner 2026-11-27, live run 31772b4e: "the engine has parts but no idea how to stage common moments").
// Each recipe stages one common moment on a town street: where the people stand (on the pavement, facing what they look
// at), where the vehicle drives (on the road lane) or stops (at the kerb), what the crowd does, and THREE cameras. The
// cameras come from the subject's real size (framing.mjs fitDist), so the whole thing fits. Every recipe x camera is
// rendered through the framing gate on the laptop (stagingTest.mjs) and only the passing ones are offered to the planner
// (reference/blocky-worlds/threejs/staging_tested.json). Add a recipe whenever a real order needs a moment that has none.
// Coordinates: world units (a kid is 3.04 tall). A recipe returns
//   { people: [{ id, at, look, pose, face, travel? }], crowd: { at: [[x,y,z]...], look, action } | null,
//     props: [{ recipe, path | pos, rot, stop?, state? }], cams: { name: { loc, tgt, lens, shot, move } } }
import { fitDist } from "./framing.mjs";
import { speedOf } from "./things.mjs";
import fs0 from "node:fs";
const require_fs = () => fs0;

// THE STREETS of the towns: the road runs along x; lanes (driving), kerbs (stopping), pavements (people), the houses' fronts
export const STREETS = {
  suburb: { lane: { "+x": 2.4, "-x": -2.4 }, kerb: { n: 3.9, s: -3.9 }, pave: { n: 8.0, s: -8.0 }, lawn: { n: 12.5, s: -12.5 }, front: { n: 17.6, s: -17.6 },
    // porch = where someone watches the street from their house: the front gate (the porch itself is roofed and dark at night)
    houses: { our_house: [0, 17.6], parkers: [30, 17.6], next_door: [-30, 17.6], across: [12, -17.6] }, window: { our_house: [0, 17.4, 8.2] }, porch: [7.5, 11.2, 0.25], xs: [-110, 110] },
  bright_city: { lane: { "+x": 2.0, "-x": -2.0 }, kerb: { n: 4.4, s: -4.4 }, pave: { n: 8.0, s: -8.0 }, lawn: { n: 8.8, s: -8.8 }, front: { n: 9.6, s: -9.6 },
    houses: { bakery: [-28, 9.6], toys: [-52, 9.6] }, window: {}, porch: null, xs: [-90, 90] },
};
const HEAD = { "+x": [1, 0], "-x": [-1, 0] };
export const faceTo = (a, p) => (Math.atan2(p[0] - a[0], -(p[1] - a[1])) * 180) / Math.PI;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, (a[2] ?? 0) + (b[2] ?? 0) * k];
// the speed comes from the things table (things.mjs): a bus drives at a bus's speed, "slow" when the line says so
const speedFor = (vehicle, pace) => speedOf(vehicle?.kind ?? "bus", pace ?? "drive") || 10;

/** a vehicle on its lane through point X over the shot (at the middle of the shot it is at X); stop = it halts at X */
function drive(street, X, dir, dur, vehicle, { stop = false, side = null, pace = null } = {}) {
  const h = HEAD[dir], y = stop ? street.kerb[side ?? (dir === "+x" ? "n" : "s")] : street.lane[dir];
  const at = [X, y, 0.02], run = speedFor(vehicle, stop ? "slow" : pace) * Math.max(1.5, dur) * (stop ? 2 : 1);   // a stop: it arrives slowing from twice the slow speed
  const path = stop ? [add(at, [h[0], h[1], 0], -run), at] : [add(at, [h[0], h[1], 0], -run / 2), add(at, [h[0], h[1], 0], run / 2)];
  return { at, h, prop: { recipe: vehicle.rid, path, rot: faceTo(at, add(at, [h[0], h[1], 0], 10)), stop, size: vehicle.size } };
}
/** a camera at distance D (the subject's fit distance) from point P, at an angle from the road (degrees; 0 = along +x).
 *  THE STREET CORRIDOR (staging test 2026-11-27: cameras pushed back by distance alone landed inside the houses): the
 *  camera stays between the house fronts; when the distance needs more room it swings toward the road's own line (a
 *  view along the street, the natural one for a tall frame) instead of into a house */
const camAround = (street, P, D, deg, z, lens, shot, tgtZ, move = "locked") => {
  const lo = street.pave.s - 1.2, hi = street.lawn.n + 1.0, axis = Math.cos((deg * Math.PI) / 180) >= 0 ? 0 : 180;
  let d = deg;
  for (let k = 0; k < 36; k++) { const y = P[1] + Math.sin((d * Math.PI) / 180) * D; if (y >= lo && y <= hi) break; d += Math.sign(((axis - d + 540) % 360) - 180) * 5; }
  const a = (d * Math.PI) / 180;
  return { loc: [P[0] + Math.cos(a) * D, P[1] + Math.sin(a) * D, z], tgt: [P[0], P[1], tgtZ], lens, shot, move };
};
const line = (x0, x1, y, n) => Array.from({ length: n }, (_, k) => [x0 + ((x1 - x0) * k) / Math.max(1, n - 1), y + (k % 2 ? 0.5 : -0.2), 0.25]);

export const RECIPES = {
  /** a vehicle driving down the road: side-on from the pavement, three-quarter front, from behind as it leaves */
  vehicle_drive: {
    what: "a vehicle driving down the road (nobody in it needed)", needs: ["vehicle"],
    make: ({ street, X = 20, dir = "+x", dur = 2, vehicle, pace = null }) => {
      const d = drive(street, X, dir, dur, vehicle, { pace }), D = fitDist(vehicle.size, 24), s = dir === "+x" ? 1 : -1;
      return { people: [], crowd: null, props: [d.prop], cams: {
        side_pavement: camAround(street, d.at, D, s > 0 ? 148 : 32, 4.4, 24, "wide", vehicle.size[2] * 0.45),
        front_three_quarter: camAround(street, d.at, D * 0.95, s > 0 ? 32 : 148, 2.4, 24, "wide", vehicle.size[2] * 0.45),
        behind_leaving: camAround(street, d.at, D * 1.1, s > 0 ? 190 : -10, 4.2, 28, "wide", vehicle.size[2] * 0.4),
      } };
    },
  },
  /** people lined along the pavement waving at a passing vehicle, with the vehicle in the same frame */
  wave_at_vehicle: {
    what: "people lined along the pavement waving at a passing vehicle (the crowd waves, the vehicle in the same frame)", needs: ["vehicle", "crowd"],
    make: ({ street, X = 20, dir = "+x", dur = 2, vehicle, n = 7, people = [], pace = null }) => {
      const d = drive(street, X, dir, dur, vehicle, { pace }), y = street.pave.n, D = fitDist(vehicle.size, 22);
      const cnt = Math.min(12, Math.max(6, n) + Math.min(2, people.length)), half = Math.max(7, ((cnt - 1) * 1.45) / 2), spots = line(X - half, X + half, y, cnt), mid = Math.floor(spots.length / 2);
      // the named wavers in the middle of the line, one step forward (nobody stands between them and the lens)
      const named = people.filter((id) => id !== "me" && !/^bab(y|ies)$/.test(id)).slice(0, 2), mine = named.map((_, j) => spots[Math.min(spots.length - 1, mid + 2 * j)]);   // a gap between two named wavers
      const sg = dir === "+x" ? 1 : -1, crowd = { at: spots.filter((p) => !mine.includes(p)), look: [X - 30 * sg, street.lane[dir], 2.5], action: "wave" };   // they turn to the vehicle coming down the road (their faces to the end it comes from)
      const ppl = named.map((id, j) => ({ id, at: [mine[j][0], mine[j][1] - 1.9, mine[j][2]], look: [X - 30 * sg, street.lane[dir], 2.5], pose: "wave", face: "big_smile", cheat: true }));
      return { people: ppl, crowd, props: [d.prop], cams: {
        along_the_line: { loc: [X - 17 * sg, street.pave.n - 2.2, 4.4], tgt: [X + 1 * sg, y + 0.6, 2.2], lens: 26, shot: "wide", move: "locked", fixed: true },   // the end the vehicle comes from: the line's faces, the vehicle on the lane beside them
        vehicle_front_crowd_behind: camAround(street, [X, (y + street.lane[dir]) / 2, 0], D, dir === "+x" ? -35 : 215, 2.6, 22, "wide", 2.8),
      } };
    },
  },
  /** a vehicle slowing and stopping outside a house, its door opening */
  vehicle_stops_at_house: {
    what: "a vehicle slows and stops at the kerb outside a house, its door opens", needs: ["vehicle"],
    make: ({ street, house = "our_house", dir = "+x", dur = 2.5, vehicle }) => {
      const hx = (street.houses[house] ?? street.houses.our_house ?? [0])[0], d = drive(street, hx, dir, dur, vehicle, { stop: true, side: "n" }), D = fitDist(vehicle.size, 24);
      const own = (vehicle.states ?? []).includes("open"), door = { recipe: "_door_open", path: d.prop.path.map((p) => [p[0] - vehicle.size[1] * 0.38, p[1] + vehicle.size[0] / 2 + 0.06, 0]), rot: d.prop.rot, stop: true };   // the kerb side (+y), by the front
      return { people: [], crowd: null, props: own ? [{ ...d.prop, state: "open" }] : [d.prop, door], cams: {
        from_the_porch: { loc: [hx + 9.5, street.front.n - 2.4, 8.6], tgt: [hx - 3, d.at[1], vehicle.size[2] * 0.3], lens: 17, shot: "wide", move: "locked" },
        across_the_road: camAround(street, d.at, D, -55, 3.2, 24, "wide", vehicle.size[2] * 0.5),
        kerb_three_quarter: camAround(street, d.at, D * 0.9, -22, 2.8, 24, "wide", vehicle.size[2] * 0.45),
      } };
    },
  },
  /** someone watching the street from their house (the porch: the houses are solid, so the window itself is a camera),
   *  and the street seen from the upstairs window */
  window_watch: {
    what: "someone watches the street from their house (on the porch, looking out), or the street seen from the upstairs window", needs: [],
    make: ({ street, house = "our_house", people = ["me"], vehicle = null, dur = 2, X = null }) => {
      const w = street.window[house] ?? street.window.our_house, P0 = street.porch; if (!w || !P0) return null;
      const who = people[0] ?? "me", props = [{ recipe: "_porchlight", pos: [P0[0] - 0.5, P0[1] - 1.2, 5.0] }];
      const ppl = [{ id: who, at: [P0[0] - 1, P0[1], P0[2]], look: [P0[0] + 4, street.lane["+x"], 1], pose: "lean_in", face: "worried" }];
      if (vehicle) props.push(drive(street, X ?? w[0] + 18, "+x", dur, vehicle).prop);   // it passes down the street, not past the lens
      return { people: ppl, crowd: null, props, cams: {
        porch_watching: { loc: [P0[0] + 3.2, P0[1] - 6.0, 3.4], tgt: [P0[0] - 1, P0[1], 3.2], lens: 45, shot: "medium", move: "locked" },
        street_from_window: { loc: [w[0] + 7, street.lawn.n + 2.5, 9.2], tgt: [w[0] + 5, street.lane["+x"], 0.8], lens: 22, shot: "wide", move: "locked", noPeople: true },
        from_the_pavement_up: { loc: [P0[0] + 1.5, street.pave.n, 1.8], tgt: [P0[0] - 1, P0[1], 3.0], lens: 50, shot: "medium", move: "locked" },
      } };
    },
  },
  /** someone on the pavement watching a vehicle (proof run 2026-11-27: "I just watched" with the bus had no recipe):
   *  the vehicle comes down the lane, still ~12 away at the middle of the shot, so it never blocks the person */
  watch_vehicle: {
    what: "someone stands on the pavement watching the vehicle coming down the road (the person and the vehicle in one frame)", needs: ["vehicle"],
    make: ({ street, X = 4, dir = "+x", dur = 2, vehicle, people = ["me"], pace = null }) => {
      const s = dir === "+x" ? 1 : -1, d = drive(street, X - 9 * s, dir, dur, vehicle, { pace }), who = people[0] ?? "me", hero = [X, street.pave.n - 0.4, 0.25];
      return { people: [{ id: who, at: hero, look: d.at, pose: "look_back", face: "worried", cheat: true }], crowd: null, props: [d.prop], frameAlso: [[d.at[0] - 4 * s, d.at[1], 0], [d.at[0] + 4 * s, d.at[1], 0]], cams: {
        over_the_shoulder: { loc: [X + 4 * s, street.pave.n + 4.6, 1.8], tgt: [X - 8 * s, street.lane[dir], 3.4], lens: 22, shot: "wide", move: "locked", fixed: true },
        kerb_low_both: { loc: [X + 9 * s, street.kerb.n + 0.7, 2.6], tgt: [X - 6 * s, street.pave.n - 1.6, 1.9], lens: 22, shot: "wide", move: "locked", fixed: true },
        across_the_road: { loc: [X + 1 * s, street.pave.s - 0.6, 4.6], tgt: [X - 3 * s, street.pave.n - 1.6, 1.4], lens: 16, shot: "wide", move: "locked", fixed: true },
      } };
    },
  },
  /** THE ENDING: the vehicle stopped at the kid's house, its door open and lit, the kid small in front of it */
  vehicle_door_ending: {
    what: "THE ENDING: the vehicle stands stopped at the kid's house, its own door open with light inside, the kid small in front of it (the biggest picture)", needs: ["vehicle"],
    make: ({ street, house = "our_house", vehicle, people = ["me"] }) => {
      const hx = (street.houses[house] ?? street.houses.our_house ?? [0])[0], at = [hx, street.kerb.n, 0.02], doorX = hx + vehicle.size[1] / 2 - 2.9;
      const own = (vehicle.states ?? []).includes("open"), props = [{ recipe: vehicle.rid, pos: at, rot: faceTo(at, [hx + 10, at[1], 0]), size: vehicle.size, ...(own ? { state: "open" } : {}) }];
      if (!own) props.push({ recipe: "_door_open", pos: [doorX, at[1] + vehicle.size[0] / 2 + 0.06, 0], rot: faceTo(at, [hx + 10, at[1], 0]) });
      const kid = [doorX - 0.4, street.pave.n - 0.2, 0.25];
      return { people: [{ id: people.find((p) => p === "me") ?? "me", at: kid, look: [doorX, at[1] + vehicle.size[0] / 2, 2.2], pose: "look_up_slowly", face: "scared" }], crowd: null, props, cams: {
        behind_the_kid: { loc: [doorX - 7.5, street.lawn.n + 0.6, 1.7], tgt: [doorX + 1.5, street.kerb.n + 1.2, 2.0], lens: 20, shot: "wide", move: "locked", fixed: true },
        high_and_wide: { loc: [doorX - 16, street.lawn.n + 1, 9.5], tgt: [doorX + 2, street.kerb.n, 0.6], lens: 22, shot: "wide", move: "locked", fixed: true },
        door_three_quarter: { loc: [doorX + 13, street.pave.n - 0.6, 2.6], tgt: [doorX - 1, (street.kerb.n + street.pave.n) / 2 + 0.6, 2.8], lens: 22, shot: "wide", move: "locked", fixed: true },
      } };
    },
  },
  /** someone standing alone while a crowd behind them does something */
  alone_before_crowd: {
    what: "one person stands alone in front while a crowd behind them does something (waves, stares, cheers)", needs: ["crowd"],
    make: ({ street, X = 4, people = ["me"], action = "wave", n = 7 }) => {
      const nn = Math.min(12, Math.max(8, n)), span = Math.max(8, (nn - 1) * 1.45), hero = [X, street.pave.n - 0.5, 0.25], crowd = { at: line(X - span / 2, X + span / 2, street.lawn.n, nn), look: hero, action };   // spaced >= 1.4 (the builder keeps 1.3 between people)   // 8: two may stand behind the hero
      return { people: [{ id: people[0] ?? "me", at: hero, look: [X + 1, -2, 2], pose: "look_back", face: "worried" }], crowd, props: [], cams: {
        hero_with_crowd_behind: { loc: [X + 1.2, street.kerb.n - 8.5, 3.6], tgt: [X, street.pave.n + 2, 2.1], lens: 30, shot: "medium", move: "locked" },
        wide_low: { loc: [X + 3, street.kerb.s, 1.3], tgt: [X, street.pave.n + 2.5, 3.6], lens: 22, shot: "wide", move: "locked" },
        high_wide: { loc: [X - 9, street.pave.s, 8.5], tgt: [X, street.pave.n + 2.5, 1.8], lens: 24, shot: "wide", move: "locked" },
      } };
    },
  },
  /** two people talking on the pavement */
  two_talk: {
    what: "two people talk face to face on the pavement", needs: ["two people"],
    make: ({ street, X = 2, people = ["me", "mom"] }) => {
      const y = street.pave.n, A = [X - 1.3, y, 0.25], B = [X + 1.3, y, 0.25], [a, b] = [people[0] ?? "me", people[1] ?? "mom"];
      return { people: [{ id: a, at: A, look: B, pose: "talk", face: "worried", cheat: true }, { id: b, at: B, look: A, pose: "talk", face: "neutral", cheat: true }], crowd: null, props: [], cams: {
        two_side: { loc: [X + 0.6, y - 8.5, 2.9], tgt: [X, y, 2.6], lens: 28, shot: "two", move: "locked" },
        over_a_shoulder: { loc: [X - 4.2, y - 3.4, 3.4], tgt: [B[0], y, 2.6], lens: 35, shot: "medium", move: "locked" },
        over_b_shoulder: { loc: [X + 4.2, y - 3.4, 3.4], tgt: [A[0], y, 2.6], lens: 35, shot: "medium", move: "locked" },
      } };
    },
  },
  /** one person walks up to another */
  walk_up: {
    what: "one person walks up to another on the pavement", needs: ["two people"],
    make: ({ street, X = 2, people = ["mom", "me"] }) => {
      const y = street.pave.n, B = [X + 1.4, y, 0.25], A = [X - 4.5, y, 0.25], [a, b] = [people[0] ?? "mom", people[1] ?? "me"];
      return { people: [{ id: a, at: A, look: B, pose: "walk", face: "neutral", travel: 0.6 }, { id: b, at: B, look: A, pose: "look_back", face: "worried", cheat: true }], crowd: null, props: [], cams: {
        side_wide: { loc: [X - 1, y - 8.0, 3.0], tgt: [X - 1.5, y, 2.4], lens: 30, shot: "two", move: "locked" },
        behind_the_walker: { loc: [X - 9, y - 3.6, 3.4], tgt: [B[0], y, 2.8], lens: 30, shot: "medium", move: "locked" },
        the_one_waiting: { loc: [X + 5.0, y - 3.8, 3.1], tgt: [X - 1.0, y, 2.5], lens: 35, shot: "two", move: "locked" },
      } };
    },
  },
  /** someone running away down the pavement */
  run_away: {
    what: "someone runs away down the pavement", needs: ["one person"],
    make: ({ street, X = 0, people = ["me"] }) => {
      const y = street.pave.n, A = [X, y, 0.25], who = people[0] ?? "me";
      return { people: [{ id: who, at: A, look: [X + 20, y, 0], pose: "run", face: "scared", travel: 0.45 }], crowd: null, props: [], cams: {
        from_behind: { loc: [X - 8, y - 1.5, 3.2], tgt: [X + 3, y, 2.2], lens: 30, shot: "medium", move: "locked" },
        side_on: { loc: [X + 1.5, y - 8.5, 2.6], tgt: [X + 1, y, 2.4], lens: 22, shot: "medium", move: "locked" },
        ahead_three_quarter: { loc: [X + 13, y - 4.5, 3.0], tgt: [X + 1, y, 2.0], lens: 30, shot: "medium", move: "locked" },
      } };
    },
  },
  /** someone hiding behind cover (low crates on the lawn) */
  hide: {
    what: "someone hides behind low cover (crates) on the lawn, peeking out", needs: ["one person"],
    make: ({ street, X = 6, people = ["me"] }) => {
      const y = street.lawn.n, A = [X, y, 0.25], who = people[0] ?? "me";
      return { people: [{ id: who, at: A, look: [X, -5, 1], pose: "hide", face: "scared", cover: true }], crowd: null, props: [], cams: {
        from_the_street: { loc: [X + 2, street.kerb.s, 4.2], tgt: [X, y, 1.3], lens: 35, shot: "medium", move: "locked" },
        side_peek: { loc: [X + 10, y - 1.5, 3.0], tgt: [X, y, 1.3], lens: 32, shot: "medium", move: "locked" },
        high_side: { loc: [X + 8, y + 1.5, 4.6], tgt: [X, y - 0.5, 0.9], lens: 24, shot: "medium", move: "locked" },
      } };
    },
  },
};
// LEARNED MOMENTS (/reference skill, owner 2026-11-28): data recipes in reference/blocky-worlds/threejs/learned/staging.json
// (who stands where on the street, the crowd, the vehicle, 3 cameras), turned into recipes by one generic maker. Only the
// ones stagingTest passed (status "tested") are offered to the planner; "testing" ones only to stagingTest itself.
const SIDE_Y = (street, side) => ({ lane: street.lane["+x"], kerb: street.kerb.n, pave: street.pave.n, lawn: street.lawn.n, far_pave: street.pave.s }[side] ?? street.pave.n);
function dataRecipe(D) {
  return { what: D.what, needs: D.needs ?? [], learned: true, make: ({ street, X = 4, dir = "+x", dur = 2, vehicle = null, people = [], n = 7, action = null }) => {
    const at = (x, side, z = 0.25) => [X + (Number(x) || 0), SIDE_Y(street, side), z];
    const ids = [...people]; let pi = 0;
    const ppl = (D.people ?? []).map((p) => { const id = p.role === "hero" ? (ids.find((q) => q === "me") ?? ids[0] ?? "me") : (ids.filter((q) => q !== "me")[pi++] ?? ["mom", "nb1", "nb2"][pi - 1] ?? "nb1"); return { id, at: at(p.x, p.side), look: at(p.look_x, p.look_side, 2.4), pose: p.pose || "stand", face: p.face || "worried", cheat: true }; });
    const cr = D.crowd ? (() => { const k = Math.min(12, Math.max(6, D.crowd.n || n)), x0 = Number(D.crowd.from_x) || -5, x1 = Math.max(x0 + (k - 1) * 1.45, Number(D.crowd.to_x) || 5); return { at: line(X + x0, X + x1, SIDE_Y(street, D.crowd.side), k), look: at(D.crowd.look_x, D.crowd.look_side, 2.4), action: D.crowd.action || action || "wave" }; })() : null;
    const props = D.vehicle && vehicle ? [drive(street, X + (Number(D.vehicle.x) || 0), dir, dur, vehicle, { stop: D.vehicle.mode === "stop", side: "n" }).prop] : [];
    const cams = Object.fromEntries((D.cams ?? []).slice(0, 3).map((c) => [c.name, { loc: at(c.x, c.side, Math.max(0.8, Number(c.z) || 3)), tgt: at(c.aim_x, c.aim_side, Math.max(0.3, Number(c.aim_z) || 2)), lens: Math.max(16, Math.min(55, Number(c.lens) || 28)), shot: c.shot || "wide", move: "locked" }]));
    return { people: ppl, crowd: cr, props, cams };
  } };
}
try {
  const F = new URL("../../../reference/blocky-worlds/threejs/learned/staging.json", import.meta.url);
  const L = JSON.parse(require_fs().readFileSync(F, "utf8"));
  for (const [id, D] of Object.entries(L)) if (!RECIPES[id] && (D.status === "tested" || process.env.THREEJS_STAGING_TEST === "1")) RECIPES[id] = dataRecipe(D);
} catch { /* no learned moments yet */ }
export const RECIPE_IDS = Object.keys(RECIPES);
// town cameras that fail the framing gate every time they are used (live run 31772b4e + the proof run): never used
export const BROKEN_CAMS = { suburb: ["from_porch", "house_wide"], bedroom: ["wide"] };   // house_wide: the town's fence + mailbox block its porch spots (every proof run)
// the places' own cameras at a time (placeCamTest.mjs): true = passed, false = failed, null = not tested
let PLACECAMS = null;
export function placeCamOk(place, cam, time, root) {
  if (!PLACECAMS) { try { PLACECAMS = JSON.parse(require_fs().readFileSync(`${root}/reference/blocky-worlds/threejs/place_cams_tested.json`, "utf8")); } catch { PLACECAMS = {}; } }
  const v = PLACECAMS[time]?.[place]?.[cam]; return v ? !!v.pass : null;
}
/** a place's cameras with only the people spots that passed their test (at any of the given times; untested = kept) */
export function withTestedSpots(P, pid, times, root) {
  if (!P?.cameras) return P;
  placeCamOk(pid, "", "night", root);   // loads the file
  const cams = {};
  for (const [k, c] of Object.entries(P.cameras)) {
    const sp = c.people ?? [];
    const ok = sp.filter((s) => times.every((t) => PLACECAMS?.[t]?.[pid]?.[k]?.spots?.[s]?.pass !== false));
    cams[k] = sp.length && ok.length < sp.length ? { ...c, people: ok, ...(ok.length ? {} : { noTestedSpot: true }) } : c;
  }
  return { ...P, cameras: cams };
}
export const timeOf = (t) => (["night", "dusk", "storm"].includes(t) ? "night" : "day");
// the recipe cameras that passed the framing gate at a time ("night" / "day"), from stagingTest.mjs
let TESTED = null;
export function testedCams(rid, time, root) {
  if (!TESTED) { try { TESTED = JSON.parse(require_fs().readFileSync(`${root}/reference/blocky-worlds/threejs/staging_tested.json`, "utf8")); } catch { TESTED = {}; } }
  const t = TESTED[time]?.[rid]; return t ? Object.entries(t).filter(([, v]) => v.pass).map(([k]) => k) : null;
}
/** a row's stage -> the staged shot, or null (no street in this place / not enough to stage) */
export function stageShot(row, { town, vehicle = null, dur = 2 }) {
  const st = row.stage, R = RECIPES[st?.recipe], street = STREETS[town];
  if (!R || !street) return null;
  if (R.needs.includes("vehicle") && !vehicle) return null;
  const S = R.make({ street, X: st.x ?? undefined, dir: st.dir ?? "+x", dur, vehicle, house: st.house, pace: st.pace ?? null, people: st.people ?? (row.people ?? []).map((p) => p.id), n: row.crowd?.n ?? 7, action: row.crowd?.action ?? st.action ?? "wave" });
  if (!S) return null;
  const camName = S.cams[st.cam] ? st.cam : Object.keys(S.cams)[0];
  let cam = fitPeopleCam(S.cams[camName], S, street);
  // (owner 2026-11-27: "the frame is a yellow wall") a moving vehicle stops short of the lens: its path ends where it would
  // come closer than its fit distance (the whole front or side with the street around it)
  for (const pr of S.props) if (pr.path && pr.size) {
    const Dmin = fitDist(pr.size, cam.lens) * 0.8, at = (k) => [pr.path[0][0] + (pr.path[1][0] - pr.path[0][0]) * k, pr.path[0][1] + (pr.path[1][1] - pr.path[0][1]) * k];
    const far = (k) => Math.hypot(at(k)[0] - cam.loc[0], at(k)[1] - cam.loc[1]) >= Dmin;
    if (pr.stop) { const e = pr.path[1], dd = Math.hypot(e[0] - cam.loc[0], e[1] - cam.loc[1]); if (dd < Dmin) { const u = [cam.loc[0] - cam.tgt[0], cam.loc[1] - cam.tgt[1]], L = Math.hypot(...u) || 1, add = Dmin - dd + 0.5; cam = { ...cam, loc: [cam.loc[0] + (u[0] / L) * add, cam.loc[1] + (u[1] / L) * add, cam.loc[2]] }; } continue; }   // a stop arrives at its kerb: the camera stands back instead
    if (!far(0)) continue;   // it starts close (a pass behind the people): the gate judges that one
    let kEnd = 1; for (let k = 0.05; k <= 1.0001; k += 0.05) if (!far(k)) { kEnd = k - 0.05; break; }
    if (kEnd < 1) pr.path = [pr.path[0], [...at(kEnd), pr.path[1][2] ?? 0]];
  }
  // (proof run 2026-11-27) in fog / danger the far thing fades: a vehicle's camera comes closer and wider
  if (R.needs.includes("vehicle") && ["danger", "fog", "storm"].includes(row.weather)) cam = { ...cam, loc: cam.loc.map((v, k) => (k < 2 ? cam.tgt[k] + (v - cam.tgt[k]) * 0.62 : v)), lens: Math.max(14, cam.lens * 0.72) };
  return { ...S, camName, cam };
}
/** THE PEOPLE FIT THE FRAME (staging test 2026-11-27: hand-set cameras cut heads at the frame's sides): the camera keeps
 *  its direction, aims at the middle of the people it shows (+ the crowd), and stands back until all of them fit the
 *  9:16 width; a medium / two / over-shoulder shot stays close enough that its first person is at least ~0.3 of the
 *  frame height (else it becomes a wide). The camera never leaves the street corridor. Vehicle-only cameras unchanged. */
export function fitPeopleCam(cam, S, street) {
  if (cam.noPeople || cam.fixed) return cam;
  const pts = [...S.people.map((p) => p.at), ...(S.crowd?.at ?? []), ...(S.frameAlso ?? [])];   // frameAlso: the vehicle's ends (a person and a vehicle in one frame)
  if (!pts.length) return cam;
  const H = 3.04, t = { v: 12 / cam.lens, h: (12 / cam.lens) * (9 / 16) };
  const dir0 = [cam.loc[0] - cam.tgt[0], cam.loc[1] - cam.tgt[1]], L0 = Math.hypot(...dir0) || 1, u = [dir0[0] / L0, dir0[1] / L0], side = [-u[1], u[0]];
  // over the shoulder: the far person is the subject (the near one is the shoulder); else the middle of everyone
  // over the shoulder: the far person is the subject (the near one is the shoulder); else everyone
  const subj = cam.shot === "over_shoulder" && S.people.length > 1 ? [S.people[1].at] : pts;
  const c = subj.reduce((a, p) => [a[0] + p[0] / subj.length, a[1] + p[1] / subj.length], [0, 0]);
  // each point at its OWN depth (a nearer person sits at a wider angle than the middle): D >= along + side / tan
  const off = subj.map((p) => ({ a: (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1], w: Math.abs((p[0] - c[0]) * side[0] + (p[1] - c[1]) * side[1]) + 1.0 }));   // + the body and its gestures
  // (an over-shoulder shot keeps the middle-depth fit: its near shoulder is meant to be big and close)
  const needAt = (th) => (cam.shot === "over_shoulder" ? (Math.max(...off.map((o) => o.w)) + 0.65) / (0.9 * th) : Math.max(...off.map((o) => o.a + o.w / (0.9 * th))));
  const need = needAt(t.h), close = H / (0.62 * t.v);   // fits the width / the person ~0.3 of the height
  let D = Math.max(need, Math.min(L0, close)), shot = cam.shot;
  if (["medium", "two", "over_shoulder"].includes(shot) && D > close * 1.05) shot = "wide";
  const lo = street.pave.s - 1.2, hi = street.lawn.n + 1.0;
  let loc = [c[0] + u[0] * D, c[1] + u[1] * D, cam.loc[2]];
  if (loc[1] < lo || loc[1] > hi) { const k = ((loc[1] < lo ? lo : hi) - c[1]) / (u[1] || 1e-6); loc = [c[0] + u[0] * k, c[1] + u[1] * k, cam.loc[2]]; }   // clamped to the corridor
  // clamped closer than the fit: a wider lens takes everyone in (not narrower than 14)
  const Dact = Math.hypot(loc[0] - c[0], loc[1] - c[1]); let lens = cam.lens;
  if (Dact < need * 0.98) { const th = Math.max(...off.map((o) => o.w / (0.9 * Math.max(0.5, Dact - o.a)))); lens = Math.max(14, (12 * (9 / 16)) / th); if (["medium", "two", "over_shoulder"].includes(shot)) shot = "wide"; }
  return { ...cam, loc, lens, tgt: [c[0], c[1], Math.min(cam.tgt[2], H * 0.62)], shot };
}
