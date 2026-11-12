// M2: readability rules every new layout gets after its plan (free, no model call), from the car wash's preview check
// (2026-10-24): what the checker could not read, fixed where the planner tends to get it wrong.
//  1. a spray comes out of its hose: a water jet starting in the air beside a hose's end starts at that end and arcs up
//     (a hose lying on the ground with a spray hanging in mid-air read as "not connected")
//  2. water in a pipe is seen: a pipe flow's dots ride in front of the pipe's face (dz 0 hid them inside it)
//  3. a pipe ending in a stream pours into it: an outfall flow from its end into the water, on when the pipe flow is
//  4. an outline hugs the tank it names (an outline 20 cm off the walls read as "offset")
//  5. standing water on a paved floor is a thin glossy puddle, not a 35 cm slab
//  6. a canopy stands in the open (not under the setting.s roof) and stands out from the building beside it
import { focusOf, focusOfId, signalQueueBox } from "./focus.js";
import { verbCues } from "./verbs.js";
import { LIBS } from "./solver.js";
import { settingBoxes } from "./framing.js";
import { rigBox } from "./rig.js";
import { soft } from "./bookkeeping.js";
import { STREET_BACK, streetRoad } from "../kit/street.js";

const near = (a, b, d) => Math.hypot(a[0] - b[0], a[2] - b[2]) <= d;
const hexClose = (a, b) => { const p = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16)); try { const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 60; } catch { return false; } };
// the interior settings, where a machine is the subject (not a cut in the ground)
const INDOOR = new Set(["room", "kitchen", "workshop"]);
// the appliances whose setting is the kitchen, and the laundry room's (the setting steer, 2026-11-10; planner.mjs tells
// the planner the same). A dishwasher is checked first: "dish washer" also says "washer".
export const KITCHEN_APPLIANCE = /\b(dish ?washers?|dishwashers?|fridges?|refrigerators?|freezers?|stoves?|ovens?|cookers?|cooktops?|hobs?|range hoods?|microwaves?|kettles?|toasters?|coffee (machines?|makers?)|espresso|blenders?|air fryers?|rice cookers?|food processors?|cuisini[eè]res?)\b/i;
export const LAUNDRY_APPLIANCE = /\b(washing machines?|(?<!(pressure|power|dish) )washers?|clothes dryers?|tumble dryers?|(?<!hair )dryers?|laundry)\b/i;

/** How far behind the stop line the first car waits on a street (m): the loop glows in the road in front of it. */
export const FIRST_CAR = 6;

/** the readability rules, softly: a crash keeps the layout as it was (our bug, logged) */
export function layoutRules(L) { return soft("layout rules", () => layoutRulesRaw(L), () => ({ layout: L, notes: ["layout rules skipped (they crashed: our bug)"] })); }
function layoutRulesRaw(L) {
  const cut = L.world?.cut, parts = L.parts.map((p) => ({ ...p, params: { ...(p.params ?? {}) } })), byId = new Map(parts.map((p) => [p.id, p]));
  const beats = (L.beats ?? []).map((b) => ({ ...b, do: [...(b.do ?? [])] }));
  const notes = [];
  // 0. on/off verbs add up (start + start + stop = still on): a start on something already running and a stop on
  // something already off are dropped (a storm drain plan started the rain again for "the next storm" and the rain
  // never stopped, failing "the end must be calm")
  const ONOFF = new Set(["arrows", "pipeFlow", "pipeRunFlow", "bubbles", "seepFlow"]), running = new Map();
  for (const b of beats) b.do = b.do.filter((a) => {
    const p = byId.get(a.p); if (!p) return true;
    const on = a.v === "start" || (a.v === "show" && ONOFF.has(p.kind)), off = a.v === "stop" || (a.v === "hide" && ONOFF.has(p.kind));
    if (!on && !off) return true;
    const was = running.get(a.p) === true;
    if (on === was) { notes.push(`${a.p}: a second ${a.v} dropped (it was already ${was ? "on" : "off"})`); return false; }
    running.set(a.p, on); return true;
  });
  // 1. the spray out of the hose
  for (const f of parts.filter((p) => p.kind === "flow" && Array.isArray(p.params.path) && p.params.path.length >= 2)) {
    const s = f.params.path[0], spray = f.params.look === "spray" || ((f.params.look ?? "water") === "water" && s[1] > 0.5);
    if (!spray) continue;
    const hose = parts.find((p) => p.kind === "pipeRun" && /leaf|hose/i.test(String(p.params.mat ?? "") + p.id) && Array.isArray(p.params.path) && near(p.params.path.at(-1), s, 1.8));
    if (!hose) continue;
    const e = hose.params.path.at(-1), mid = [(e[0] + s[0]) / 2, Math.max(s[1], e[1]) + 0.35, (e[2] + s[2]) / 2];
    f.params.path = [[e[0], e[1] + 0.12, e[2]], mid, ...f.params.path.slice(1)];
    f.params.look = "spray";
    notes.push(`${f.id} starts at the end of ${hose.id}`);
  }
  // 2. water in a pipe is seen; 3. a pipe ending in a stream pours into it
  for (const fl of parts.filter((p) => p.kind === "pipeRunFlow")) {
    const pipe = byId.get(fl.params.pipe); if (!pipe) continue;
    // (and thick enough to follow: a 12 cm return pipe was "thin and hard to follow")
    if ((pipe.params.r ?? 0.24) < 0.16) pipe.params.r = 0.16;
    const r = pipe.params.r ?? 0.24, dz = fl.params.dz ?? 0.22;
    if (dz < r + 0.05) { fl.params.dz = +(r + 0.08).toFixed(2); fl.params.size = Math.max(fl.params.size ?? 0.13, +(r * 0.8).toFixed(2)); notes.push(`${fl.id} rides in front of ${pipe.id}`); }
    const end = pipe.params.path?.at(-1), creek = end && parts.find((q) => q.kind === "creek" && (() => { try { const b = focusOf(q, cut); return end[0] >= b.min[0] - 0.3 && end[0] <= b.max[0] + 0.3 && end[1] <= b.max[1] + 0.3; } catch { return false; } })());
    if (!creek || byId.has(`${pipe.id}Outfall`)) continue;
    const cb = focusOf(creek, cut), cx = (cb.min[0] + cb.max[0]) / 2;
    // soapy if a soap flow runs into the drain the pipe starts under
    const start = pipe.params.path[0], soapy = parts.some((q) => q.kind === "flow" && q.params.look === "soap" && near(q.params.path?.at(-1) ?? [99, 0, 99], start, 1.2));
    const out = { id: `${pipe.id}Outfall`, kind: "flow", params: { path: [[end[0], end[1], end[2] + 0.1], [(end[0] + cx) / 2, Math.max(end[1], -0.2), -0.25], [cx, 0.06, -0.9]], look: soapy ? "soap" : "water", size: 0.2, speed: 2.4 } };
    parts.push(out); byId.set(out.id, out);
    for (const b of beats) for (const a of [...b.do]) if (a.p === fl.id) b.do.push({ p: out.id, v: a.v === "hide" ? "stop" : "start", ...(a.w ? { w: a.w } : {}), o: +((a.o ?? 0) + 0.4).toFixed(2) });
    notes.push(`${pipe.id} pours into ${creek.id}`);
  }
  // 4. an outline hugs its tank
  for (const o of parts.filter((p) => p.kind === "outline" && Array.isArray(p.params.points) && p.params.points.length >= 4)) {
    const xs = o.params.points.map((q) => q[0]), ys = o.params.points.map((q) => q[1]), z = o.params.points[0][2];
    const tank = parts.find((p) => p.kind === "settle" && p.params.box && Math.abs(p.params.box.x0 - Math.min(...xs)) < 0.6 && Math.abs(p.params.box.x1 - Math.max(...xs)) < 0.6 && Math.abs(p.params.box.y0 - Math.min(...ys)) < 0.6);
    if (!tank) continue;
    const b = tank.params.box, t = tank.params.wallColor ? 0.1 : 0.14, m = t + 0.04;
    o.params.points = [[b.x0 - m, b.y1 + 0.04, z], [b.x0 - m, b.y0 - m, z], [b.x1 + m, b.y0 - m, z], [b.x1 + m, b.y1 + 0.04, z]];
    o.params.opts = { ...(o.params.opts ?? {}), closed: true };
    notes.push(`${o.id} hugs ${tank.id}`);
  }
  // 5. standing water on a paved floor: a thin puddle
  const floorTop = { street: 0.12, room: 0.12, kitchen: 0.12, carwash: 0.1, garage: 0.08, workshop: 0.08 }[L.world?.backdrop?.type];
  if (floorTop) for (const w of parts.filter((p) => p.kind === "water" && p.params.box)) {
    const b = w.params.box;
    // (a flood planned taller than 0.25 m keeps its height: it rises up the curb or the basement wall; flattened, "the
    // water rises" could never be shown, 60 s free storm drain and sump pump runs of 2026-10-30)
    if (b.y0 >= floorTop - 0.05 && b.y0 <= floorTop + 0.1 && b.y1 - b.y0 > 0.08 && b.y1 - b.y0 <= 0.25) { w.params.box = { ...b, y0: floorTop + 0.005, y1: floorTop + 0.04 }; w.params.mat = "puddle"; notes.push(`${w.id} is a puddle`); }
  }
  // 5b. water over the brim in the open (a pool overflowing onto the lawn): its part above the ground is a thin sheet on
  // the grass, never a slab of water standing in the air (the real checker refused the swimming pool's 18 m slab,
  // 2026-10-30)
  if (!floorTop) for (const w of parts.filter((p) => p.kind === "water" && p.params.box)) {
    const b = w.params.box;
    if (b.y1 > 0.12 && b.y0 < 0.05) { w.params.box = { ...b, y1: 0.07 }; notes.push(`${w.id} spills as a sheet on the ground`); }
  }
  // 5b2. water filling a pit in the hook fills over 1.8 s, so it is seen rising (in 0.45 s the real checker's strip saw
  // the pool already full: "water appears without pouring in", 2026-10-30)
  for (const b of beats.filter((x) => x.s === "hook")) for (const a of b.do ?? []) {
    const p = parts.find((q) => q.id === a.p);
    if (p?.kind === "water" && a.v === "flood" && a.d == null) { a.d = 1.8; notes.push(`hook: ${p.id} fills over 1.8 s`); }
  }
  // 5b3. something added to water falls INTO it: a small box the plan calls chlorine, a tablet or a chemical, in a beat
  // that treats a water part, becomes drops falling onto that water, and the beat looks at the water (the first finished
  // swimming pool poured its chlorine onto the skimmer, in a close-up of a box; the owner's review of 2026-10-31)
  for (const b of beats) {
    const wa = (b.do ?? []).find((a) => /^(clean|clear|dirty)$/.test(a.v) && parts.find((q) => q.id === a.p)?.kind === "water");
    if (!wa) continue;
    const w = parts.find((q) => q.id === wa.p), box = w.params.box;
    for (const a of b.do) {
      const p = parts.find((q) => q.id === a.p);
      if (!p || p.kind !== "boxPop" || !/chlor|chemical|tablet|shock|dose|powder/i.test(p.id) || Math.max(...(p.params.size ?? [9])) > 1) continue;
      p.kind = "drops";
      p.params = { x0: box.x0 + 1, x1: box.x1 - 1, count: 26, size: 2.6, fromY: box.y1 + 3.2, landY: box.y1, z: (box.z0 + box.z1) / 2, mat: p.params.mat ?? "tankBlue" };
      a.v = "fall";
      // (it dissolves as the water clears)
      b.do = [...b.do, { p: p.id, v: "hide", ...(wa.w ? { w: wa.w } : {}), o: 0.8 }];
      if (b.shows?.p === p.id) b.shows = { ...b.shows, p: w.id };
      for (const s of [b.shot, ...(b.shots ?? [])].filter(Boolean)) if ([].concat(s.focus ?? []).includes(p.id)) s.focus = [].concat(s.focus).map((x) => (x === p.id ? w.id : x));
      notes.push(`${p.id} falls into ${w.id}`);
    }
  }
  // 5b3b. a rig's piece with an "appear" move stays hidden until that move runs: one no beat ever calls runs with the rig's
  // "show" (the pool's steps and light, the rain barrel's screen and guard never appeared; review of 2026-10-31)
  for (const p of parts.filter((q) => q.kind === "rig")) {
    const appears = [...new Set((p.params?.nodes ?? []).flatMap((n) => (n.moves ?? []).filter((m) => m.type === "appear").map((m) => m.name)))];
    const called = new Set(beats.flatMap((b) => (b.do ?? []).filter((a) => a.p === p.id).map((a) => a.v)));
    for (const b of beats) {
      const i = (b.do ?? []).findIndex((a) => a.p === p.id && a.v === "show"); if (i < 0) continue;
      const add = appears.filter((n) => !called.has(n));
      if (add.length) { b.do.splice(i + 1, 0, ...add.map((v) => ({ ...b.do[i], v }))); notes.push(`${p.id}: ${add.join(", ")} run with its show`); }
      break;
    }
  }
  // 5b4. what the "Add ..." line adds must be seen: a rig under 1.2 m (the pool's light, 0.7 m under the water and a wide
  // shot away, never showed) is 1.6 times as big
  const addB = beats.find((b) => b.s === "finish");
  for (const a of addB?.do ?? []) {
    const p = parts.find((q) => q.id === a.p);
    if (p?.kind !== "rig" || p.params?.scale > 1.5) continue;
    const r = focusOf({ ...p, focus: undefined }, null);
    if (r && Math.max(r.max[0] - r.min[0], r.max[1] - r.min[1], r.max[2] - r.min[2]) < 1.2) { p.params = { ...p.params, scale: 1.6 }; notes.push(`${p.id} is 1.6 times as big, so it is seen`); }
  }
  // 5c. a crack is a crack, never a ribbon: at most 8 cm thick (its pale edge is 2.3 times that; at 0.2 m it stood out of
  // the soil face as a white zigzag strip, real checker 2026-10-30)
  for (const c of parts.filter((p) => p.kind === "crack" && Number(p.params?.r) > 0.08)) { c.params = { ...c.params, r: 0.08 }; notes.push(`${c.id} is 8 cm thick`); }
  // 6. a canopy stands in the open: one under the setting's own roof (the car wash bay's) moves out past the roof's edge,
  // with the props standing under it (a canopy under a roof read as the building's roof)
  const roofs = settingBoxes(L.world?.backdrop, L.world?.cut ?? null).filter((b) => b.min[1] > 2);
  for (const c of parts.filter((p) => p.kind === "canopy")) {
    const P = c.params, roof = roofs.find((b) => P.x1 > b.min[0] && P.x0 < b.max[0] && P.z1 > b.min[2] && P.z0 < b.max[2]);
    if (!roof) continue;
    const right = roof.max[0] + 0.6 - P.x0, left = P.x1 - (roof.min[0] - 0.6), dx = right <= left ? right : -left;
    const under = parts.filter((p) => p.kind === "prop" && Array.isArray(p.params.pos) && p.params.pos[0] >= P.x0 - 0.3 && p.params.pos[0] <= P.x1 + 0.3 && p.params.pos[2] >= P.z0 - 0.3 && p.params.pos[2] <= P.z1 + 0.3);
    P.x0 = +(P.x0 + dx).toFixed(2); P.x1 = +(P.x1 + dx).toFixed(2);
    for (const u of under) u.params.pos = [+(u.params.pos[0] + dx).toFixed(2), u.params.pos[1], u.params.pos[2]];
    notes.push(`${c.id} moved out from under the roof${under.length ? ` with ${under.map((u) => u.id).join(", ")}` : ""}`);
  }
  // 6b. a canopy stands out from its building
  const bColor = L.world?.backdrop?.color ?? (L.world?.backdrop?.type === "carwash" ? "#3d7cc9" : null);
  for (const c of parts.filter((p) => p.kind === "canopy")) if (!c.params.color || (bColor && hexClose(c.params.color, bColor))) { c.params.color = "#2e9d63"; c.params.postColor = c.params.postColor ?? "#3a4046"; notes.push(`${c.id} in its own colour`); }
  // 7. on the "Add ..." line the last thing added starts 0.7 s before its word, so it is up as the word lands (a canopy
  // built on "canopy", the last word, was still roofless when the camera left for "Congratulations")
  const fin = beats.find((b) => b.s === "finish");
  if (fin) {
    const adds = fin.do.filter((a) => a.w && !/^(stop|stopSpray|hide|open|refill|close|off)$/.test(a.v));
    const last = adds.at(-1)?.w;
    if (last) for (const a of fin.do) if (a.w === last && a === adds.at(-1) && (a.o ?? 0) > -0.7) { a.o = -0.7; notes.push(`${a.p} starts before "${last}"`); }
  }
  const world = { ...(L.world ?? {}), ...(L.world?.cut ? { cut: { ...L.world.cut } } : {}), ...(L.world?.backdrop ? { backdrop: { ...L.world.backdrop } } : {}) };
  // 8. no soil cut when nothing in the story is underground (the owner's decision of 2026-10-25): the ground is a thin
  // slab (world.shallow), the pit only as deep as the thing set into the road. Kept whenever a part reaches down into it.
  const DRESSING = new Set(["dig", "light", "sign", "rain", "lawnWet", "outline", "arrows", "book", "sheet", "flag"]);
  const deep = parts.filter((p) => !DRESSING.has(p.kind)).some((p) => { try { return focusOf(p, cut).min[1] < -0.8; } catch { return false; } });
  // a layout with nothing underground may leave the cut out (a street topic): it gets a small thin slab where its build
  // stands, instead of being refused for having no cut
  // (a terrain part, scene language v2 phase 2, makes its own ground, pits and section: no thin slab, no added dig)
  const terrain = parts.some((p) => p.kind === "terrain");
  if (!terrain && !world.cut && !deep) { world.cut = { x0: -4, x1: 4, z0: -4, depth: 0.6 }; world.shallow = true; notes.push("no cut given and nothing underground: a thin ground slab"); }
  if (!terrain && !deep && world.cut && !world.shallow && L.camera?.home == null) { world.shallow = true; world.cut.depth = Math.min(world.cut.depth ?? 6, 0.6); notes.push("nothing underground: a thin ground slab, no soil cut"); }
  // 8b. a real cut (something underground) the plan forgot to dig: dug at the start of the hook, its dirt on a mound
  // beside the cut (taken away in a setting with a backdrop), instead of a failed plan (free)
  if (!terrain && world.cut && !world.shallow && !parts.some((p) => p.kind === "dig")) {
    const c = world.cut, dig = { id: "dig", kind: "dig", params: { clumps: 120, mound: { x: +(c.x1 + 2.5).toFixed(2), z: +(c.z0 / 2).toFixed(2), rx: 1.2, rz: 1, h: 0.6 }, ...(world.backdrop ? { haul: true } : {}) } };
    if (!byId.has("dig")) { parts.unshift(dig); byId.set("dig", dig); const hook = beats.find((b) => b.s === "hook"); if (hook) hook.do.unshift({ p: "dig", v: "dig" }); notes.push("a cut with nothing digging it: dug at the start of the hook"); }
  }
  // 14. the plan says WHAT a shot looks at, the code decides HOW (the owner's rule of 2026-10-26): a shot keeps the parts
  // it names and the part its sentence shows; its own camera box, view, width and type are dropped (the paid traffic
  // light test of 2026-10-26 boxed a low view a metre behind a car's bumper, and three sentences failed on cars jammed
  // against the lens or cut by the frame's edge). The director frames what is left whole, at a distance it chooses.
  // A car on a street with a signal is framed with the signal: the car's story is the lamp it waits at.
  const known = (id) => byId.has(String(id).split(".")[0]);
  const sigOf = parts.find((p) => p.kind === "trafficLight");
  // (nothing marked main: the thing the hook builds is the subject, "...you have a traffic light"; the named part can be
  // a piece of it, the controller box, and the finished-build shot framed the box and a bench without the signal)
  const hookB = beats.find((b) => b.s === "hook");
  if (!parts.some((p) => p.main) && hookB?.shows?.p && byId.has(String(hookB.shows.p).split(".")[0])) { byId.get(String(hookB.shows.p).split(".")[0]).main = true; notes.push(`${String(hookB.shows.p).split(".")[0]} is the main subject (the hook builds it)`); }
  // fallout, ash, dust or soot falling is grey flakes drifting down, never rain streaks (owner, 2026-11-04)
  for (const p of parts) if (p.kind === "rain" && !p.params?.style && /ash|dust|fallout|soot/i.test(p.id)) { p.params = { ...p.params, style: "ash" }; notes.push(`${p.id} falls as ash, not rain`); }
  // a machine indoors (a stove, a washer, an engine) designed in real metres is built big, like every kit thing (the vending
  // machine stands 3.2 m): the camera keeps a field of a few metres, and a real 1.2 m stove stayed a small box mid-room
  const mainRig = parts.find((p) => p.main && p.kind === "rig");
  // (a scale the planner set itself counts, but too small is raised too: it built the real washing machine run's 0.6 m
  // washer at 2x, a fifth of the frame wide, 2026-11-05)
  const s0 = Number(mainRig?.params?.scale) > 0 ? Number(mainRig.params.scale) : 1;
  if (INDOOR.has(world.backdrop?.type) && mainRig) {
    const b0 = rigBox({ ...mainRig.params, scale: 1 }, { swept: false }), raw = b0 ? Math.max(b0.max[0] - b0.min[0], b0.max[1] - b0.min[1]) : 0, size = raw * s0;
    // (what stands around it was placed around it at the plan's own scale)
    const b = rigBox({ ...mainRig.params, scale: s0 }, { swept: false }) ?? b0;
    if (raw > 0.2 && size < 2) {
      const want = +Math.min(3, 2.6 / raw).toFixed(2), k = want / s0, o = Array.isArray(mainRig.params.pos) ? mainRig.params.pos.map(Number) : [0, 0, 0];
      mainRig.params = { ...mainRig.params, scale: want }; notes.push(`${mainRig.id} built at ${want}x (a ${raw.toFixed(1)} m machine${s0 !== 1 ? `, planned at ${s0}x` : ""})`);
      // what the plan put on or around it in real metres grows with it, about its base point: an outline round its burner,
      // arrows in its pipes, a counter beside it (the real stove run's outline sat in the oven, its arrows below the burner)
      const near = (q) => Array.isArray(q) && q.length === 3 && q.every((v) => Number.isFinite(Number(v))) && [0, 1, 2].every((i) => q[i] >= b.min[i] - 1 && q[i] <= b.max[i] + 1);
      const grow = (q) => (near(q) ? q.map((v, i) => +(o[i] + (Number(v) - o[i]) * k).toFixed(3)) : q);
      for (const p of parts) {
        if (p === mainRig || ["light", "sign", "rain"].includes(p.kind) || !p.params) continue;
        const P = p.params, pts = [P.pos, P.at, ...(P.points ?? []), ...(P.path ?? []), ...(P.list ?? []).map((x) => x?.at)];
        if (!pts.some(near)) continue;
        const Q = { ...P };
        for (const key of ["pos", "at"]) if (Q[key]) Q[key] = grow(Q[key]);
        for (const key of ["points", "path"]) if (Array.isArray(Q[key])) Q[key] = Q[key].map(grow);
        if (Array.isArray(Q.list)) Q.list = Q.list.map((x) => (x?.at ? { ...x, at: grow(x.at), ...(Number.isFinite(x.travel) ? { travel: x.travel * k } : {}) } : x));
        if (Q.opts && p.kind === "arrows") Q.opts = { ...Q.opts, scale: (Q.opts.scale ?? 1) * k };
        if (Q.opts && p.kind === "outline") Q.opts = { ...Q.opts, r: (Q.opts.r ?? 0.05) * k };
        p.params = Q;
        notes.push(`${p.id} grown with ${mainRig.id}`);
      }
    }
  }
  // the setting steer's free fallback (owner, 2026-11-10: the real dishwasher run was planned in the plain room, a "flat
  // orange wall"): a kitchen appliance planned in the room gets the kitchen; a washing machine or a dryer in the room or
  // the plain kitchen gets the kitchen as a laundry room (kit/backdrops.js use "laundry"). Named by the main part's name,
  // its synonyms, its id or the video's title.
  if (mainRig && ["room", "kitchen"].includes(world.backdrop?.type)) {
    const said = [mainRig.id, mainRig.params?.name, ...(Array.isArray(mainRig.params?.synonyms) ? mainRig.params.synonyms : []), L.title].filter((x) => typeof x === "string").join(" | ");
    const kitchenThing = KITCHEN_APPLIANCE.test(said), laundryThing = !kitchenThing && LAUNDRY_APPLIANCE.test(said);
    if (kitchenThing || laundryThing) {
      const B = world.backdrop, rb = rigBox(mainRig.params ?? {}, { swept: false }), cx = Array.isArray(mainRig.params?.pos) ? Number(mainRig.params.pos[0]) || 0 : 0;
      const hw = rb ? Math.max(cx - rb.min[0], rb.max[0] - cx) : 1.4, gw = +Math.max(1.8, hw + 0.4).toFixed(2);
      if (B.type === "room") {
        world.backdrop = { type: "kitchen", ...(B.back != null ? { back: B.back } : {}), gap: [+(cx - gw).toFixed(2), +(cx + gw).toFixed(2)], ...(B.color ? { color: B.color } : {}), ...(laundryThing ? { use: "laundry" } : {}) };
        notes.push(`${mainRig.id} is a ${laundryThing ? "laundry" : "kitchen"} appliance: the room became the ${laundryThing ? "laundry room" : "kitchen"}`);
      } else if (laundryThing && !B.use) { world.backdrop = { ...B, use: "laundry" }; notes.push(`${mainRig.id} is a laundry appliance: the kitchen is a laundry room`); }
    }
  }
  // A REAL KITCHEN (the owner's rule of 2026-11-12, after the garbage disposal: "the sink sits in a real counter with
  // cabinets underneath, never a disc on a table in the middle of the floor; appliances stand against a wall or in a
  // counter"). Custom layouts only. 1. A rig's own table (a wide worktop slab on legs, and the disc of a sink on it) comes
  // out: the kitchen runs its worktop across the gap with a sink basin set in it and an open cabinet under it, where the
  // disposal and the pipes are seen. 2. The back wall moves up behind the appliances, so they stand in the gap between
  // the counter runs, flush with them (the kitchen drew its counters at z -7 while appliances stood near z -1.8).
  if (L.approved !== true && world.backdrop?.type === "kitchen") {
    const B = world.backdrop, rigs = parts.filter((p) => p.kind === "rig" && Array.isArray(p.params?.nodes));
    let counter = null;
    for (const r of rigs) {
      const pos = Array.isArray(r.params.pos) ? r.params.pos : [0, 0, 0], sc = Number(r.params.scale) || 1;
      if (Math.abs(Number(r.params.rotY) || 0) > 0.05) continue;
      r.params.nodes = r.params.nodes.map((n) => ({ ...n, shapes: [...(n.shapes ?? [])] }));
      const W = (n, s) => [0, 1, 2].map((i) => pos[i] + sc * ((n.at?.[i] ?? 0) + (s.at?.[i] ?? 0)));
      for (const n of r.params.nodes) {
        const top = (n.shapes ?? []).find((s) => s.shape === "box" && Array.isArray(s.size) && s.size[0] >= 1.0 && s.size[1] <= 0.35 && s.size[2] >= 0.5 && W(n, s)[1] >= 1.2 && W(n, s)[1] <= 2.8);
        if (!top) continue;
        const ty = W(n, top)[1];
        const legOf = (s) => s.shape === "box" && Array.isArray(s.size) && s.size[1] >= 0.8 && s.size[0] <= 0.35 && s.size[2] <= 0.35 && W(n, s)[1] + (s.size[1] * sc) / 2 <= ty + 0.15;
        const discOf = (s) => s !== top && ["cylinder", "disc"].includes(s.shape) && Math.abs(W(n, s)[1] - ty) <= 0.3;
        // (a table has legs: a slab without two legs is something else, the stove's range hood was taken for one)
        if ((n.shapes ?? []).filter(legOf).length < 2) continue;
        const gone = (n.shapes ?? []).filter((s) => s === top || legOf(s) || discOf(s));
        const sink = (n.shapes ?? []).find(discOf);
        n.shapes = (n.shapes ?? []).filter((s) => !gone.includes(s));
        const faucet = r.params.nodes.some((x) => /faucet|tap/i.test(String(x.id)));
        counter = { y: +(ty + (top.size[1] * sc) / 2).toFixed(3), sinkX: +(sink ? W(n, sink)[0] : W(n, top)[0]).toFixed(3), tap: !faucet };
        notes.push(`${r.id}: its table (${gone.length} shapes) taken out; the kitchen's counter runs across with the sink in it`);
        break;
      }
    }
    // the wall right behind the furthest-back appliance (never behind anything else in the scene)
    const zs = [];
    for (const r of rigs) { const b = rigBox(r.params, { swept: false }); if (b) zs.push(b.min[2]); }
    for (const p of parts) {
      if (["light", "sign", "outline", "ambient"].includes(p.kind) || p.kind === "rig") continue;
      const P = p.params ?? {};
      for (const q of [P.pos, P.at, ...(Array.isArray(P.path) ? P.path : []), ...(Array.isArray(P.points) ? P.points : [])]) if (Array.isArray(q) && Number.isFinite(q[2])) zs.push(q[2] - 0.2);
    }
    const back0 = Number.isFinite(B.back) ? B.back : -7;
    if (zs.length) {
      const back = +(Math.min(...zs) - 0.05).toFixed(2);
      if (back > back0 + 0.5 && back < -0.8) {
        B.back = back; notes.push(`the kitchen wall moved up to z ${back}: the appliance stands in the counters, against the wall`);
        // the counters run up to the appliance: the gap shrinks to what stands at counter depth (the rigs, and any pipe
        // or token there), never wider than it was (an empty strip of floor beside a stove read as "in the middle")
        const D = 0.62 * (Number(B.scale) || 2.2), xs = [];
        for (const r of rigs) { const b = rigBox(r.params, { swept: true }); if (b && b.min[2] < back + D + 0.2) xs.push(b.min[0], b.max[0]); }
        for (const p of parts) {
          if (["light", "sign", "outline", "ambient", "rig", "fx", "arrows"].includes(p.kind)) continue;
          const P = p.params ?? {};
          for (const q of [P.pos, P.at, ...(Array.isArray(P.path) ? P.path : []), ...(Array.isArray(P.points) ? P.points : [])]) if (Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[2]) && q[2] < back + D + 0.2) xs.push(q[0]);
        }
        const g = Array.isArray(B.gap) && B.gap.length === 2 ? [Math.min(...B.gap), Math.max(...B.gap)] : [B.gapX0 ?? -1.8, B.gapX1 ?? 1.8];
        if (xs.length) {
          const ng = [+Math.max(g[0], Math.min(...xs) - 0.15).toFixed(2), +Math.min(g[1], Math.max(...xs) + 0.15).toFixed(2)];
          if (ng[1] - ng[0] >= 0.8 && (ng[0] > g[0] + 0.05 || ng[1] < g[1] - 0.05)) { B.gap = ng; notes.push(`the kitchen's gap fits the appliance: ${ng.join(" to ")}`); }
        }
      }
    }
    if (counter) { B.counter = counter; world.backdrop = B; }
  }
  // a room is open-topped since 2026-11-10 (kit/backdrops.js: its roof slice filled the top of high shots); it keeps its
  // ceiling when something hangs up there (a smoke detector, a ceiling light)
  if (world.backdrop?.type === "room" && world.backdrop.ceiling == null) {
    const H = Number(world.backdrop.h) || 4.2;
    const high = parts.some((p) => { if (p.main || ["light", "sign", "rain", "outline", "arrows", "fx"].includes(p.kind)) return false; if (p.kind === "prop" && p.params?.type === "ceilingLight") return true; try { const b = focusOf(p, cut); return b.min[1] > 1.5 && b.max[1] >= 0.12 + H - 0.6; } catch { return false; } });
    if (high) { world.backdrop = { ...world.backdrop, ceiling: true }; notes.push("the room keeps its ceiling: something hangs from it"); }
  }
  // an outline traces what it names, by code: outline {of: "stove"} or {of: "stove.head"} goes round that part or piece on
  // its front; on the "This is a…" line an outline round a designed part always traces the hero shot's part (the real
  // stove reruns' hand-drawn corners missed the flame ring, then sat round the lower tube only, 2026-11-04)
  const nameB = beats.find((b) => b.s === "name"), heroIds = (nameB?.shots ?? []).filter((s) => s.hero).flatMap((s) => [].concat(s.focus ?? []));
  for (const p of parts.filter((x) => x.kind === "outline")) {
    const shownOnName = (nameB?.do ?? []).some((a) => a.p === p.id && /^(show|draw|grow)$/.test(a.v));
    // (any named part, not only a designed one: the page glows its own silhouette; the septic tank, the dam and the volcano
    // got a loose rectangle, the real checker's calibration of 2026-11-06)
    const NOT = new Set(["outline", "arrows", "light", "sign", "rain", "lawnWet", "counter", "book", "sheet", "flag", "fx"]);
    const target = p.params?.of ?? (shownOnName ? (heroIds.find((id) => byId.get(String(id).split(".")[0])?.kind === "rig") ?? heroIds.find((id) => byId.get(String(id).split(".")[0]) && !NOT.has(byId.get(String(id).split(".")[0]).kind))) : null);
    if (!target) continue;
    // (the plan's own drawn outline, points and no part named: kept as drawn; a volcano's profile became a rectangle round the
    // whole land, 2026-11-09)
    if (!p.params?.of && Array.isArray(p.params?.points) && p.params.points.length >= 3) continue;
    // (several parts named, "tankA,tankB": the page glows each one's silhouette; the drawn fallback goes round the first)
    // (a designed part at rest: its swept box, every move played at once, ran the outline off the frame)
    const [tp, tn] = String(target).split(",")[0].trim().split("."), tpart = byId.get(tp);
    const first = String(target).split(",")[0].trim(), bx = tpart?.kind === "rig" ? rigBox(tpart.params ?? {}, { swept: false, node: tn ?? null }) : focusOfId(byId, first, world.cut ?? null);
    if (!bx) continue;
    const m = Math.max(0.06, 0.035 * Math.max(bx.max[0] - bx.min[0], bx.max[1] - bx.min[1])), z = +((bx.min[2] + bx.max[2]) / 2).toFixed(3), r3 = (v) => +v.toFixed(3);
    const [x0, x1, y0, y1] = [r3(bx.min[0] - m), r3(bx.max[0] + m), r3(bx.min[1] >= -0.05 ? Math.max(bx.min[1] - m, 0.02) : bx.min[1] - m), r3(bx.max[1] + m + 0.12 * (bx.max[1] - bx.min[1]))]; // (the top edge clear of what stands on it: drawn on the front, it crossed the flame ring)
    p.params = { ...p.params, of: target, points: [[x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]], opts: { ...(p.params?.opts ?? {}), closed: true, over: true } };
    notes.push(`${p.id} traced round ${target}`);
    // the "This is a…" outline goes at the next line unless the plan hides it itself (the real washing machine run's
    // outline stayed round the machine to the end, 2026-11-05)
    const i = beats.indexOf(nameB), later = i >= 0 ? beats.slice(i + 1) : [];
    if (shownOnName && later.length && !later.some((b) => (b.do ?? []).some((a) => a.p === p.id && /^(hide|gone)$/.test(a.v)))) { later[0].do = [...(later[0].do ?? []), { p: p.id, v: "hide" }]; notes.push(`${p.id} hidden after the name line`); }
  }
  for (const b of beats) {
    if (b.s === "congrats" || !b.shots?.length) continue;
    const shown = b.shows?.p && known(b.shows.p) ? [b.shows.p] : [];
    // (the "Add ..." line shows the whole finished build, the things it adds arriving on it: a run framed one bench)
    // (the build itself and what the line adds, framed close enough to read them: the whole yard left an ice rink's lines
    // and nets specks; the owner's finish round of 2026-10-29)
    if (b.s === "finish") { const main = parts.find((p) => p.main)?.id, adds = b.do.filter((a) => /^(show|build|grow|arrive|pop|fill)$/.test(a.v) && known(a.p) && !["light", "rain", "sign", "outline", "arrows"].includes(byId.get(a.p).kind)).map((a) => a.p), ids = [...new Set([main, ...adds].filter(Boolean))]; b.shots = ids.length ? [{ focus: ids, width: 0.85 }] : [{ focus: "home" }]; notes.push("finish: the build and what it adds"); continue; }
    b.shots = b.shots.map((s) => {
      if (s.focus === "home" || (Array.isArray(s.focus) && s.focus.includes("home"))) return s;
      // (a shot of one piece, "door.spring", stays on that piece: the part it hangs on is not added back)
      // (on a small thing, under 2.5 m, a piece is framed as the whole thing: a toilet's tank alone left its bowl cut off)
      const small = (id) => { try { const b = focusOf(byId.get(id), cut); return Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]) < 2.5; } catch { return false; } };
      const named0 = [...new Set([].concat(s.focus ?? []).filter(known).map((id) => (String(id).includes(".") && small(String(id).split(".")[0]) ? String(id).split(".")[0] : id)))], pieces = named0.filter((id) => String(id).includes("."));
      const named = pieces.length ? named0.filter((id) => String(id).includes(".") || !pieces.some((q) => q.startsWith(`${id}.`))) : named0;
      const piece = (id) => named.some((q) => q.startsWith(`${id}.`));
      // (nothing named: the parts acting in the sentence, not the scenery switches)
      const acting = b.do.map((a) => a.p).filter((id) => known(id) && !["light", "rain", "sign", "outline", "arrows"].includes(byId.get(id).kind));
      const ids = [...new Set([...named, ...shown.filter((id) => !piece(id))])];
      if (!ids.length) ids.push(...new Set(acting));
      if (!ids.length) return s;
      if (sigOf && ids.some((id) => byId.get(String(id).split(".")[0])?.kind === "car") && !ids.includes(sigOf.id)) ids.push(sigOf.id);
      const keep = Object.fromEntries(Object.entries(s).filter(([k]) => ["at", "word", "hero"].includes(k)));
      // the width is the code's too: one part fills most of the frame, one piece a little less (its part around it is
      // context), several parts together fill it (a 45% default left an 8 m garage door a quarter of a phone screen)
      // a part of the build is shown in its context, with the main subject filling the frame: a pump alone was a grey box
      // filling the screen, or the pool cut off at the frame's edge (the owner's review of 2026-10-31). A prop to read (a
      // book, a newspaper) keeps its own frame, from the start of its line: it was small and far until its late word
      const main = parts.find((p) => p.main)?.id, reads = ids.some((id) => ["book", "sheet", "flag"].includes(byId.get(String(id).split(".")[0])?.kind));
      if (reads) return { ...keep, at: { s: b.s }, focus: ids, width: 0.75, zone: "center" };
      if (main && !pieces.length && !ids.includes(main)) ids.push(main);
      const width0 = main && ids.includes(main) ? 0.94 : s.hero ? (s.width ?? 0.45) : ids.length > 1 ? 0.8 : String(ids[0]).includes(".") ? 0.55 : 0.7;
      // a hole being dug keeps lawn on both sides of it: framed edge to edge, the cut face filled the phone with soil and
      // read as a wall of dirt, not a hole in a yard (the real bunker run's hook stopped the video, 2026-11-04)
      const width = ids.some((id) => byId.get(String(id).split(".")[0])?.kind === "dig") ? Math.min(width0, 0.68) : width0;
      // indoors a piece of a machine sits in the middle of the frame: a flat one (a stove's burners) was put at the bottom
      // with the wall filling the rest, as a cut sits under its yard (phase 1, 2026-11-04)
      if (INDOOR.has(world.backdrop?.type) && ids.every((id) => String(id).includes("."))) return { ...keep, focus: ids, width, zone: "center" };
      return { ...keep, focus: ids, width };
    });
    notes.push(`${b.s}: shots framed by the code`);
  }
  // 9. a street looks along its road (kit/street.js): the road on the side of the cut with fewer parts; nothing stands on
  // it but vehicles; a traffic signal stands on its corner at the stop line with its arm over the lane going away, its
  // controller, wires and outline moved with it; its loop in that lane before the stop line; cars drive along the lane
  if (world.backdrop?.type === "street" && world.backdrop.road !== false && world.cut) {
    const C0 = world.cut, boxOf = (p) => { try { return focusOf(p, C0); } catch { return null; } };
    const stands = parts.filter((p) => !DRESSING.has(p.kind) && !["car", "traffic"].includes(p.kind));
    const count = (side) => stands.filter((p) => { const b = boxOf(p); return b && (side < 0 ? b.max[0] < C0.x0 : b.min[0] > C0.x1); }).length;
    const side = world.backdrop.road?.side ?? (count(-1) <= count(1) ? -1 : 1);
    world.backdrop.road = { ...(world.backdrop.road ?? {}), side };
    world.backdrop.back = world.backdrop.back ?? STREET_BACK;
    const R = streetRoad({ cut: C0, road: world.backdrop.road, back: world.backdrop.back });
    const move = (p, dx, dz = 0) => {
      const P = p.params;
      const sh = (v) => (Array.isArray(v) && v.length === 3 && typeof v[0] === "number" ? [+(v[0] + dx).toFixed(2), v[1], +(v[2] + dz).toFixed(2)] : v);
      for (const k of ["pos", "at"]) if (P[k]) P[k] = sh(P[k]);
      if (Array.isArray(P.path)) P.path = P.path.map(sh);
      if (Array.isArray(P.points)) P.points = P.points.map(sh);
      if (typeof P.x === "number") { P.x = +(P.x + dx).toFixed(2); if (typeof P.z === "number") P.z = +(P.z + dz).toFixed(2); }
    };
    const sig = parts.find((p) => p.kind === "trafficLight"), group = new Set();
    if (sig) {
      // the signal and what belongs to it (within 3 m: its controller, mast, camera, wires, outline) move as one, to the
      // corner at the stop line, just off the curb (its arm alone reaches over the road)
      const [sx, , sz] = sig.params.pos ?? [0, 0.12, -1];
      const near = stands.filter((p) => p !== sig && p.kind !== "prop" && (() => { const b = boxOf(p); return b && Math.hypot((b.min[0] + b.max[0]) / 2 - sx, (b.min[2] + b.max[2]) / 2 - sz) < 3; })());
      const outl = parts.filter((p) => p.kind === "outline" && near.concat(sig).some((q) => { const b = boxOf(q), o = boxOf(p); return b && o && o.max[0] > b.min[0] - 0.5 && o.min[0] < b.max[0] + 0.5; }));
      for (const p of [sig, ...near, ...outl]) group.add(p);
      const cornerX = side < 0 ? R.x1 + 0.9 : R.x0 - 0.9;
      for (const p of group) move(p, +(cornerX - sx).toFixed(2), +(R.stopZ - 0.8 - sz).toFixed(2));
      // nothing of the group but the arm on the road: a member that overhangs the curb steps back onto the sidewalk on
      // its own; the signal stays on the corner (the whole group used to step back, signal and all: a traffic light run
      // of 2026-10-25 had its pole 16 m from the road on a 16 m arm, its lamps a speck in every shot)
      for (const p of [...group].filter((q) => q !== sig && q.kind !== "outline")) {
        const b = boxOf(p); if (!b) continue;
        const over = side > 0 ? b.max[0] - (R.x0 - 0.4) : (R.x1 + 0.4) - b.min[0];
        if (over > 0) move(p, +(side > 0 ? -over : over).toFixed(2));
      }
      sig.params.arm = +(R.w * 0.62).toFixed(2); sig.params.armDir = side < 0 ? -1 : 1;
      // the loop just behind the stop line, the first car waiting a little further back (FIRST_CAR): the glow shows in front
      // of its nose (it lay wholly under the waiting car, so the glow the sentence names could not be seen; a car 1.9 tall
      // hides about 3 m of road ahead of it from the camera's height)
      sig.params.loop = [R.laneOut, +(R.stopZ + 1.2).toFixed(2), 1.8, 2.0];
      // an outline the plan drew round the loop (its id names the loop, the wire or the sensor) goes where the loop
      // really is, in the lane (the planner guessed: both loop outlines of that run lay on the sidewalk)
      const [lx, lz, lw, ld] = sig.params.loop;
      for (const o of parts.filter((p) => p.kind === "outline" && /loop|wire|sensor|coil/i.test(p.id))) {
        o.params = { ...o.params, points: [[lx - lw / 2, 0.06, lz - ld / 2], [lx - lw / 2, 0.06, lz + ld / 2], [lx + lw / 2, 0.06, lz + ld / 2], [lx + lw / 2, 0.06, lz - ld / 2]], opts: { ...(o.params.opts ?? {}), closed: true } };
        notes.push(`${o.id} traces the loop in the lane`);
      }
      notes.push(`${sig.id} on the corner at the stop line, its arm over the lane${near.length ? `, with ${near.map((p) => p.id).join(", ")}` : ""}`);
    }
    // anything else standing on the road moves to the sidewalk beyond the curb on the cut's side, clear of what is there
    const onRoad = (b) => b && b.max[0] >= R.x0 - 0.3 && b.min[0] <= R.x1 + 0.3 && b.max[2] >= R.back;
    const placed = stands.filter((p) => group.has(p) || !onRoad(boxOf(p))).map(boxOf).filter(Boolean);
    const hits = (b) => placed.some((q) => b.max[0] > q.min[0] && b.min[0] < q.max[0] && b.max[2] > q.min[2] && b.min[2] < q.max[2]);
    for (const p of stands) {
      if (group.has(p)) continue;
      // (road markings belong on the road: the finish's crosswalk and stop line were moved onto the sidewalk, 60 s free
      // traffic light run, 2026-10-30)
      if (p.kind === "prop" && /^(crosswalk|stopLine)$/.test(p.params?.type ?? "")) continue;
      const b = boxOf(p); if (!onRoad(b)) continue;
      move(p, +(side < 0 ? R.x1 + 0.5 - b.min[0] : R.x0 - 0.5 - b.max[0]).toFixed(2));
      for (let k = 0; k < 6 && hits(boxOf(p)); k++) move(p, 0, -1.6);
      placed.push(boxOf(p)); notes.push(`${p.id} moved off the road`);
    }
    // the end sign too (it stands on the sidewalk, never in a lane)
    for (const p of parts.filter((q) => q.kind === "sign")) { const b = boxOf(p); if (b && b.max[0] > R.x0 - 0.3 && b.min[0] < R.x1 + 0.3) { move(p, +(side < 0 ? R.x1 + 0.6 - b.min[0] : R.x0 - 0.6 - b.max[0]).toFixed(2)); notes.push(`${p.id} moved off the road`); } }
    // cars drive along the lane going away from the camera and stop behind the stop line, the first FIRST_CAR back with
    // the loop clear in front of it, the next nose to tail (a car is 4.4 long: two cars given the same stop drove inside
    // each other, and a car that "hits" the one ahead must touch it).
    // A car takes the front free spot for the beats it is there (from the beat it arrives to the one it leaves): a car
    // that has driven on frees its spot for the next (the crash pair stood two and three spots back, behind the camera)
    const cars = parts.filter((p) => p.kind === "car"), beatOf = (id, v) => beats.findIndex((b) => b.do.some((a) => a.p === id && a.v === v));
    const span = (c) => { const a = beatOf(c.id, "arrive"), l = beatOf(c.id, "leave"); return [a < 0 ? 0 : a, l < 0 ? Infinity : l]; };
    const taken = [];
    for (const c of [...cars].sort((a, b) => span(a)[0] - span(b)[0])) {
      const [a, l] = span(c);
      let k = 0; while (taken.some((t) => t.k === k && t.a < l && a < t.l)) k++;
      taken.push({ k, a, l });
      c.params = { ...c.params, axis: "z", pos: [R.laneOut, c.params.pos?.[1] ?? 0.12, +(R.stopZ + FIRST_CAR + k * 4.7).toFixed(2)], from: -0.4, to: R.back - 18 };
      notes.push(`${c.id} drives along the road (spot ${k + 1})`);
    }
    for (const q of parts.filter((p) => p.kind === "traffic")) q.params = { ...q.params, lane: [R.laneOut, R.stopZ], dir: -1, y: q.params.y ?? 0.12 };
    // a queue forms over its whole sentence (it started on "cars", two words from the end, and was one car when the
    // frame was taken)
    for (const b of beats) for (const a of b.do) if (a.v === "pile" && parts.some((p) => p.id === a.p && p.kind === "traffic")) { delete a.w; delete a.o; a.d = Math.max(2, a.d ?? 0); }
    // the camera on a street with a signal: the queue is seen end on along the road, so a shot of it frames the signal
    // (the queue lines up right below it; framing the whole lane went wide and the cars were specks); a shot of the loop
    // keeps the signal in it too (the loop alone framed the back of a car)
    if (sig) {
      const kindOf = new Map(parts.map((p) => [p.id, p.kind]));
      for (const b of beats) b.shots = (b.shots ?? []).map((s) => {
        if (!Array.isArray(s.focus)) return s;
        const q = parts.find((p) => p.kind === "traffic" && s.focus.includes(p.id));
        const qb = q && signalQueueBox(sig, q, C0);
        if (qb) { notes.push(`${b.s}: the shot frames the signal and the queue at it`); return { box: qb, width: 0.9, zone: "center", ...(s.word ? { word: s.word } : {}), ...(s.at ? { at: s.at } : {}) }; }
        const loopy = s.focus.some((id) => kindOf.get(id) === "outline" && /loop|wire|sensor|coil/i.test(id));
        if (!loopy) return s;
        // the loop and the car waiting behind it, from above: the stretch of lane from the stop line back past the car
        // (aimed at the signal, the loop was at the frame's edge and the car out of it)
        notes.push(`${b.s}: the shot sees the loop and the waiting car from above`);
        const [lx2, lz2, lw2, ld2] = sig.params.loop;
        return { box: { min: [lx2 - 1.6, 0, lz2 - ld2 / 2 - 0.5], max: [lx2 + 1.6, 1.9, R.stopZ + FIRST_CAR + 2.4] }, width: 0.9, zone: "center", view: "high", ...(s.word ? { word: s.word } : {}) };
      });
    }
  }
  // 12. a signal's controller is a real cabinet: a plain box the planner put beside a traffic light (named a controller,
  // a box or a cabinet) becomes the metal cabinet; a small box on its top (its "timer") becomes a display on its front
  for (const s of parts.filter((p) => p.kind === "trafficLight")) {
    const [sx, , sz] = s.params.pos ?? [0, 0, 0];
    const box = parts.find((p) => p.kind === "boxPop" && /ctrl|control|cabinet|box/i.test(p.id) && Array.isArray(p.params.pos) && Math.hypot(p.params.pos[0] - sx, p.params.pos[2] - sz) < 4);
    if (!box) continue;
    box.kind = "cabinet";
    const [bw, bh, bd] = box.params.size ?? [0.9, 1.3, 0.6], [bx, by, bz] = box.params.pos;
    box.params = { pos: [bx, by, bz], size: [Math.max(0.8, bw), Math.max(1.2, bh), Math.max(0.5, bd)] };
    for (const t of parts.filter((p) => p !== box && p.kind === "boxPop" && Array.isArray(p.params.pos) && Math.abs(p.params.pos[0] - bx) < bw && Math.abs(p.params.pos[2] - bz) < bd + 0.2 && p.params.pos[1] > by + bh / 2 - 0.05)) {
      t.params = { ...t.params, size: [Math.min(0.5, bw * 0.55), 0.22, 0.05], pos: [bx, +(by + bh * 0.22).toFixed(2), +(bz + bd / 2 + 0.06).toFixed(2)] };
      notes.push(`${t.id} is a display on the cabinet's front`);
    }
    notes.push(`${box.id} is a metal controller cabinet`);
  }
  // 11. the ending shows the machine working (the creator's traffic light ends on the crossing running, a car driving off):
  // a traffic light that nothing sets running by the end runs its cycle from the "Add ..." line on
  const finB = beats.find((b) => b.s === "finish") ?? beats.find((b) => b.s === "congrats");
  if (finB) for (const s of parts.filter((p) => p.kind === "trafficLight")) {
    const late = beats.slice(beats.indexOf(finB)).some((b) => b.do.some((a) => a.p === s.id && /^(cycle|flash)$/.test(a.v)));
    if (!late) { finB.do.push({ p: s.id, v: "cycle" }); notes.push(`${s.id} runs its cycle at the end`); }
  }
  // 10. a car stands on the ground: never in front of the face (out in the air) or over an open pit
  for (const c of parts.filter((p) => p.kind === "car" && Array.isArray(p.params.pos) && p.params.axis !== "z")) {
    let [x, y, z] = c.params.pos;
    const over = world.cut && x > world.cut.x0 - 2.2 && x < world.cut.x1 + 2.2 && z > world.cut.z0 - 1.2;
    if (z > -1.2 || over) { z = over ? +(world.cut.z0 - 1.4).toFixed(2) : -1.2; c.params.pos = [x, y, z]; notes.push(`${c.id} stands on the ground`); }
  }
  // 15. a meter is readable on a phone: at least 1.4 m (the free runs' 0.8 m meters read as specks in a wide shot)
  // (in scale with the build: beside a small appliance a 1.4 m meter pulled the shot wide and the fridge shrank, the old
  // fridge problem2 failure, 2026-11-09; at least a third of the main part's width, 0.6 to 1.4 m)
  const mainP = parts.find((p) => p.main), mainB = mainP ? (() => { try { return focusOf(mainP, world.cut ?? null); } catch { return null; } })() : null;
  const minMeter = mainB ? Math.max(0.6, Math.min(1.4, 0.35 * Math.max(mainB.max[0] - mainB.min[0], mainB.max[1] - mainB.min[1]))) : 1.4;
  for (const c of parts.filter((p) => p.kind === "counter")) if (!(Number(c.params.size) >= minMeter)) { c.params.size = +minMeter.toFixed(2); notes.push(`${c.id} is ${minMeter.toFixed(2)} m, readable on a phone`); }
  // 16. a roof stops hiding what is under it: in each sentence after the one that builds it whose showing part stands under
  // it (not the finish and congrats: the finished build has its roof), the roof turns see-through, and back after
  // (the free aquarium run: a shade roof covered the tank and its pipes in every later shot)
  for (const c of parts.filter((p) => p.kind === "canopy")) {
    const P = c.params, built = beats.findIndex((b) => b.do.some((a) => a.p === c.id && a.v === "build"));
    if (built < 0) continue;
    // (near it counts: the camera looks down past the roof edge at what stands beside it, a filter and pipes behind a tank;
    // and the parts the beat's shot names count with its showing part: a flow along a pipe has no box of its own)
    const M = 3, near = (id0) => {
      const id = String(id0 ?? "").split(".")[0]; if (!id || id === c.id || !byId.has(id)) return false;
      let q = null; try { q = focusOf(byId.get(id), world.cut); } catch { return false; } if (!q) return false;
      const mx = (q.min[0] + q.max[0]) / 2, mz = (q.min[2] + q.max[2]) / 2;
      return mx > (P.x0 ?? -3) - M && mx < (P.x1 ?? 3) + M && mz > (P.z0 ?? -5) - M && mz < (P.z1 ?? -1) + M && q.min[1] < (P.y ?? 0) + (P.h ?? 4);
    };
    const under = (b) => [b.shows?.p, ...(b.shots ?? []).flatMap((s) => (Array.isArray(s.focus) ? s.focus : []))].some(near);
    let on = false;
    for (const b of beats.slice(built + 1)) {
      const want = !["finish", "congrats"].includes(b.s) && under(b);
      if (want !== on) { b.do.unshift({ p: c.id, v: want ? "ghost" : "unghost" }); on = want; notes.push(`${c.id} ${want ? "turns see-through" : "comes back"} in ${b.s}`); }
    }
  }
  // 17. a thin upright layer in the soil (a coating, a membrane, a liner on a wall) is only seen edge-on at the cut face: at least
  // 0.35 m thick there, so its band reads (the free basement run's rubber coat was a thin stripe)
  for (const pp of parts.filter((p) => p.kind === "panels")) { pp.params.panels = (pp.params.panels ?? []).map((q) => ({ ...q })); }
  for (const pp of parts.filter((p) => p.kind === "panels")) for (const q of pp.params.panels) {
    const [sx, sy, sz] = q.size ?? [], low = Array.isArray(q.pos) && q.pos[1] < 0;
    if (!low || ![sx, sy, sz].every(Number.isFinite) || !/liner|coat|seal|membrane|tar|rubber|foam/i.test(`${q.ch} ${q.mat}`)) continue;
    // (an upright layer on a wall only: a liner floor seen edge-on stays as thin as it is)
    const i = 0, t = sx;
    if (sx < sy && t < 0.35 && sy > 0.6 && sz > 0.6) { q.size = q.size.map((v, k) => (k === i ? 0.35 : v)); notes.push(`${pp.id}.${q.ch} is 0.35 m thick, readable at the face`); }
  }
  // 18. free fixes before any check can refuse the plan (the owner's rule of 2026-10-28: a run fails only when nothing
  // free can fix it): an action on a part that does not exist, or a verb its part does not have, is dropped; a beat for
  // a role the script does not have is dropped; an unknown library sound is dropped; the cut is kept inside the ground;
  // a missing end card gets one (it is placed where the end camera sees it, framing.js)
  for (const b of beats) b.do = b.do.filter((a) => { const p = byId.get(a.p); if (!p) { notes.push(`${b.s}: dropped ${a.p} ${a.v} (no such part)`); return false; } try { verbCues(p, a, { s: b.s }); return true; } catch { notes.push(`${b.s}: dropped ${a.p} ${a.v} (${p.kind} has no such verb)`); return false; } });
  if (Array.isArray(L.roles) && L.roles.length) for (let i = beats.length - 1; i >= 0; i--) if (!L.roles.includes(beats[i].s)) { notes.push(`dropped beat ${beats[i].s} (no such role)`); beats.splice(i, 1); }
  const audio = { ...(L.audio ?? {}) };
  if (Array.isArray(audio.sfx)) { const keep = audio.sfx.filter((s) => LIBS.includes(s.lib)); if (keep.length < audio.sfx.length) notes.push(`dropped ${audio.sfx.length - keep.length} unknown library sounds`); audio.sfx = keep; }
  if (world.cut && [world.cut.x0, world.cut.x1, world.cut.z0, world.cut.depth].every(Number.isFinite)) {
    const c = { ...world.cut, x0: Math.max(-14, world.cut.x0), x1: Math.min(14, world.cut.x1), z0: Math.max(-10, world.cut.z0), depth: Math.min(20, world.cut.depth) };
    if (JSON.stringify(c) !== JSON.stringify(world.cut)) { world.cut = c; notes.push("the cut is kept inside the ground (|x| <= 14, z0 >= -10, depth <= 20)"); }
  }
  if (!parts.some((p) => p.kind === "sign")) { const x = (world.cut?.x1 ?? 4) + 3; parts.push({ id: "sign", kind: "sign", params: { at: [x, 0.12, -6], rotY: -0.2, scale: 1.3 } }); notes.push("an end card was added"); }
  // 13. a garage whose door the video builds itself (a designed part named a door): the backdrop leaves its own door out
  if (world.backdrop?.type === "garage" && world.backdrop.door !== false && parts.some((p) => p.kind === "rig" && /door/i.test(`${p.id} ${p.params?.name ?? ""}`))) { world.backdrop = { ...world.backdrop, door: false }; notes.push("the garage leaves its own door out: the video builds one"); }
  return { layout: { ...L, world, parts, beats, audio, codeShots: true }, notes };
}
