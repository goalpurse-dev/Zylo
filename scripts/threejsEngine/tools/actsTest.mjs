// THE ACTIONS TEST (owner 2026-11-29): every move, every thing's act, every act with a thing, a combined shot (a body
// move + a face change + a thing's act, each on its own beat), the camera chosen from the action, and a long take, each
// as a FOUR-FRAME STRIP on our characters inside a real place (the classroom, the street, the kitchen). A case passes
// when the framing gate passes at its middle frames and something visibly changes between the first and last frame.
//   node scripts/threejsEngine/tools/actsTest.mjs [--only id,id] [--out dir]   -> <out>/strips/<id>.jpg, acts_sheet.jpg, acts_test.json
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { allProps } from "../v2src/places/props.mjs";
import { PROPS_EXTRA } from "../port/propsExtra.mjs";
import { partRecipe } from "../port/storyBuild.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TJ = path.join(ROOT, "reference/blocky-worlds/threejs");
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const OUT = path.resolve(arg("out", path.join(TJ, "orders/_acts_test"))), ONLY = arg("only") ? arg("only").split(",") : null;
const C2 = "/reference/blocky-worlds/threejs/cast2";
const LIB = JSON.parse(fs.readFileSync(path.join(TJ, "library/props.json"), "utf8")), MOVES = JSON.parse(fs.readFileSync(path.join(TJ, "learned/moves.json"), "utf8")).moves;
const REC = { ...allProps(), ...PROPS_EXTRA, ...LIB, clock: partRecipe("wall clock", { h: 1.8 }), cart: partRecipe("shopping cart", { h: 2.2 }) };
const faceTo = (a, p) => (Math.atan2(p[0] - a[0], -(p[1] - a[1])) * 180) / Math.PI;
// the places and where things stand (Blender coordinates: the camera on the -y side)
const PL = {
  classroom: { kid: [-2.6, -0.2, 0], cam: { loc: [-0.6, -9.5, 2.6], tgt: [-2.6, 0.2, 1.6], lens: 28 } },
  street: { place: "suburb", kid: [0, 8, 0.3], cam: { loc: [2.2, 0.2, 2.8], tgt: [0, 8, 1.9], lens: 30 } },
  kitchen: { kid: [-1.0, -1.6, 0], cam: { loc: [-5.5, -8.5, 2.8], tgt: [-0.9, -1.2, 1.8], lens: 30 } },
};
const kid = (pl, o = {}) => ({ id: "me", asset: "me", at: o.at ?? PL[pl].kid, rot: o.rot ?? faceTo(o.at ?? PL[pl].kid, PL[pl].cam.loc) + 18, poses: o.poses ?? ["stand", "stand", "stand"], timing: o.timing ?? {}, travel: o.travel ?? 0, glide: o.glide, faces: o.faces ?? [[0, "neutral"]], tag: o.tag });
const adult = (pl, id, at, o = {}) => ({ id, asset: id, at, rot: o.rot ?? faceTo(at, PL[pl].cam.loc) + 18, poses: o.poses ?? ["stand", "stand", "stand"], timing: o.timing ?? {}, travel: 0, faces: o.faces ?? [[0, "neutral"]] });
const mv = (k) => ({ poses: MOVES[k].poses, timing: MOVES[k].timing ?? {}, travel: MOVES[k].travel ?? 0 });
const D = 1.6;   // a normal shot's length in the test
const CASES = [];
// the camera framed on the case (unless the case gives its own lens position): everyone and every placed thing in the
// picture, the lens a little to the side, far enough back for the widest pair, aimed at chest height
function autoCam(actors, props) {
  const pts = [...actors.map((a) => a.at), ...props.filter((p) => p.pos).map((p) => p.pos)];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = Math.min(...ys), spread = Math.max(...xs) - Math.min(...xs);
  const z0 = Math.min(...pts.map((p) => p[2] ?? 0)), D = 9.5 + spread * 1.6;
  return { loc: [cx + 1.6, cy - D, z0 + 2.6], tgt: [cx, cy + 0.4, z0 + 1.6], lens: 28 };
}
const add = (id, group, pl, o) => { const ac = o.actors ?? [], pr = o.props ?? []; CASES.push({ id, group, pl, size: o.size ?? "medium", dur: o.dur ?? D, actors: ac, props: pr, cam: { ...(o.cam?.loc ? {} : autoCam(ac, pr)), move: "locked", ...(o.cam ?? {}) }, frames: o.frames ?? [0.08, 0.4, 0.75, 0.97], label: o.label ?? id, minChange: o.minChange ?? 1.0 }); };
// ---- 2. the kept and rebuilt moves (the classroom)
for (const k of ["walk_ease", "run_ease", "turn_ease", "flinch_snap", "lean_in_toward_camera_ease", "look_down_down_ease", "gesture_point", "gesture_hands_head", "gesture_arm_up", "gesture_both_up", "gesture_shrug"])
  if (MOVES[k]) add(`move_${k}`, "moves", "classroom", { actors: [kid("classroom", { ...mv(k), rot: k.startsWith("walk") || k.startsWith("run") ? 100 : undefined })], label: k.replace(/_/g, " ") });
// the point at a thing: the body turned so the straight arm aims at it (two turns tried)
add("move_point_at_a", "moves", "classroom", { actors: [kid("classroom", { rot: faceTo([-2.6, -0.2], [0.4, 1.2]) + 75, poses: ["stand", "point_out", "point_out"] })], props: [{ recipe: "box", pos: [0.4, 1.2, 0], rot: 0 }], cam: { loc: [-1.4, -9.0, 2.6], tgt: [-1.6, 0.4, 1.6], lens: 26 }, minChange: 0.6, label: "point at the box" });
// ---- 3a. things that move on the word
const K = PL.street.kid, Kc = PL.classroom.kid, Kk = PL.kitchen.kid;
add("thing_fall", "things", "classroom", { actors: [kid("classroom", { faces: [[0, "neutral"], [0.75, "shocked"]] })], props: [{ recipe: "book", pos: [-0.9, 0.2, 0], rot: 0, act: { kind: "fall", at: 0.35, dur: 0.45, h: 3.5 } }], label: "a book falls on fall" });
add("thing_drop_bounce", "things", "street", { actors: [kid("street", { at: [-1.4, 8, 0.3] })], props: [{ recipe: "basketball", pos: [1.2, 7.6, 0.3], rot: 0, act: { kind: "drop_bounce", at: 0.02, dur: 0.45, h: 3.2 } }], label: "a ball drops and bounces" });
add("thing_slide", "things", "kitchen", { actors: [kid("kitchen", { at: [-1.6, -1.8, 0] })], props: [{ recipe: "box", pos: [1.4, -1.4, 0], rot: 0, act: { kind: "slide", at: 0.2, dur: 0.9, from: [-3.5, 0] } }], label: "a box slides across" });
add("thing_open_door", "things", "street", { actors: [kid("street", { at: [-1.6, 8, 0.3] })], props: [{ recipe: "door", pos: [1.3, 9.6, 0.3], rot: 0, state: "closed", act: { kind: "open", at: 0.6, to: "open" } }], label: "a door opens on open" });
add("thing_close_door", "things", "street", { actors: [kid("street", { at: [-1.6, 8, 0.3] })], props: [{ recipe: "door", pos: [1.3, 9.6, 0.3], rot: 0, state: "open", act: { kind: "close", at: 0.6, to: "closed" } }], label: "a door slams shut" });
add("thing_bus_doors", "things", "street", { actors: [kid("street", { at: [0.2, 7.2, 0.3], rot: 160 })], props: [{ recipe: "bus", pos: [-6, 2.4, 0.02], rot: 90, state: "closed", act: { kind: "open", at: 0.7, to: "open" } }], cam: { loc: [-5.2, 13.4, 4.2], tgt: [2.4, 4.4, 2.2], lens: 19 }, size: "wide", label: "the bus doors open (the door in frame)" });
add("thing_drive_in", "things", "street", { actors: [kid("street", { at: [-1.5, 7.2, 0.3], rot: 160 })], props: [{ recipe: "bus", path: [[-30, 2.4, 0.02], [9, 2.4, 0.02]], rot: 90, stop: true }], cam: { loc: [-5.6, 14.0, 3.8], tgt: [1, 3.5, 2.2], lens: 20, move: "pan", rate: 5 }, size: "wide", label: "the bus drives in and stops (pan)" });
add("thing_spin_clock", "things", "classroom", { actors: [kid("classroom", { faces: [[0, "neutral"], [0.6, "worried"]] })], props: [{ recipe: "clock", pos: [-0.9, 0.4, 2.6], rot: 0, act: { kind: "spin", at: 0.15, dur: 1.2, turns: 3, axis: "face" } }], minChange: 0.5, label: "the clock's hands spin (small: a lower bar)" });
add("thing_grow", "things", "kitchen", { actors: [kid("kitchen", { at: [-1.6, -1.8, 0], faces: [[0, "neutral"], [0.5, "shocked"]] })], props: [{ recipe: "cake", pos: [1.2, -1.4, 0], rot: 0, act: { kind: "grow", at: 0.2, dur: 1.0, from: 0.5, to: 2.2 } }], label: "the cake grows" });
add("thing_shrink", "things", "street", { actors: [kid("street", { at: [-1.4, 8, 0.3] })], props: [{ recipe: "balloon", pos: [1.2, 7.8, 0.3], rot: 0, act: { kind: "shrink", at: 0.2, dur: 1.0, from: 1.4, to: 0.3 } }], label: "the balloon shrinks" });
add("thing_pop_in", "things", "classroom", { actors: [kid("classroom", { faces: [[0, "neutral"], [0.7, "shocked"]] })], props: [{ recipe: "box", pos: [-0.9, 0.3, 0], rot: 0, act: { kind: "pop_in", at: 0.6 } }], label: "a box pops in" });
add("thing_fly_across", "things", "street", { actors: [kid("street", { faces: [[0, "neutral"], [0.5, "shocked"]] })], props: [{ recipe: "letter", pos: [0, 7.2, 0.3], rot: 0, act: { kind: "fly_across", at: 0.05, dur: 1.4, across: [-5, 5], lift: 3, arc: 1 } }], label: "a letter flies across (locked camera)" });
add("thing_glow", "things", "kitchen", { actors: [kid("kitchen", { faces: [[0, "neutral"], [0.6, "scared"]] })], props: [{ recipe: "lamp", pos: [0.6, -1.0, 0], rot: 0, act: { kind: "glow", at: 0.6, color: "#ff2a2a", strength: 0.9 } }], cam: { loc: [-5.5, -8.5, 2.8], tgt: [-0.3, -1.2, 1.8], lens: 30 }, label: "the lamp turns red" });
add("thing_page", "things", "classroom", { actors: [kid("classroom", { faces: [[0, "neutral"], [0.8, "worried"]] })], props: [{ recipe: "_page", text: "NO TALKING AFTER THE BELL", pos: [-0.6, 0.6, 1.2], rot: 0, act: { kind: "page", at: 0.4, dur: 0.4 } }], label: "a page with words" });
add("thing_tag_change", "things", "street", { actors: [kid("street", { tag: { text: "100%", icon: "heart", color: "green", changes: [[0.7, "0%", "red"]] }, faces: [[0, "happy"], [0.75, "shocked"]] })], cam: { loc: [1.2, 0.5, 3.0], tgt: [0, 8, 2.6], lens: 30 }, label: "the tag drops to 0%" });
// ---- 3b. people do things WITH things
add("with_carry", "with", "street", { actors: [kid("street", { at: [-1.6, 8, 0.3], rot: 95, poses: ["hold_box", "walk", "walk"], travel: 0.25 })], props: [{ recipe: "office_briefcase", who: "me", at: "hand", act: { kind: "carry", who: "me" } }], cam: { loc: [1.2, -1.5, 2.8], tgt: [0, 8, 1.6], lens: 26, move: "track", rate: 0.8 }, label: "carry a case, walking (camera follows)" });
add("with_push_cart", "with", "street", { actors: [kid("street", { at: [-2.2, 8, 0.3], rot: 95, poses: ["push", "walk", "walk"], travel: 0.25 })], props: [{ recipe: "cart", scale: 0.24, pos: [0, 8, 0.3], rot: 0, act: { kind: "push_with", who: "me" } }], cam: { loc: [-1.4, -1.5, 2.8], tgt: [-1.4, 8, 1.6], lens: 24, move: "track", rate: 0.6 }, label: "push a cart (camera follows)" });
add("with_push_door", "with", "street", { actors: [kid("street", { at: [0.4, 8.6, 0.3], rot: 0, poses: ["stand", "push", "push"], timing: { at: 0.1, split: 0.4 } })], props: [{ recipe: "door", pos: [1.3, 9.6, 0.3], rot: 0, state: "closed", act: { kind: "open", at: 0.65, to: "open" } }], label: "push a door open" });
add("with_pull", "with", "street", { actors: [kid("street", { at: [1.4, 8, 0.3], rot: -95, poses: ["pull", "pull", "pull"], glide: -1.1 })], props: [{ recipe: "cart", scale: 0.24, pos: [-1, 8, 0.3], rot: 0, act: { kind: "push_with", who: "me" } }], cam: { loc: [1.2, -1.5, 2.8], tgt: [1.2, 8, 1.6], lens: 24 }, label: "pull a cart, stepping back" });
add("with_pickup", "with", "classroom", { actors: [kid("classroom", { poses: ["stand", "pick_up", "hold_up2"], timing: { at: 0.1, split: 0.45 } })], props: [{ recipe: "book", scale: 0.6, pos: [-2.0, -1.0, 0], rot: 0, act: { kind: "pickup", who: "me", at: 0.75 } }], cam: { loc: [-0.2, -8.5, 2.4], tgt: [-2.4, 0.2, 1.4], lens: 28 }, label: "pick up a book" });
add("with_hand_over", "with", "kitchen", { actors: [kid("kitchen", { at: [-1.2, -1.8, 0], rot: 70, poses: ["stand", "reach", "catch"] }), adult("kitchen", "dad", [1.4, -1.8, 0], { rot: -70, poses: ["stand", "reach", "reach"] })], props: [{ recipe: "letter", who: "dad", at: "hand", act: { kind: "hand_over", from: "dad", to: "me", at: 0.5, dur: 0.5 } }], label: "dad hands over a letter" });
add("with_eat", "with", "kitchen", { actors: [kid("kitchen", { poses: ["stand", "hold_up", "hold_up"], faces: [[0, "happy"], [0.9, "big_smile"]] })], props: [{ recipe: "giant_cheeseburger", scale: 0.4, who: "me", at: "hand", act: { kind: "eat", who: "me", at: 0.4 } }], cam: { loc: [-4.8, -7.5, 2.9], tgt: [-1.0, -1.4, 2.1], lens: 32 }, label: "eat a burger, bite by bite" });
add("with_hold_up", "with", "street", { actors: [kid("street", { poses: ["stand", "hold_up", "hold_up"], faces: [[0, "neutral"], [0.6, "big_smile"]] })], props: [{ recipe: "key", who: "me", at: "hand", act: { kind: "hold_up", who: "me" } }], label: "hold up a key" });
add("with_hide_under", "with", "classroom", { actors: [kid("classroom", { poses: ["hold_phone", "hold_phone", "cover_head"], faces: [[0, "neutral"], [0.5, "suspicious"]] })], props: [{ recipe: "phone", who: "me", at: "hand", act: { kind: "hide_under", who: "me", at: 0.5, dur: 0.4 } }], label: "hide a phone under the jacket" });
add("with_bounce_ball", "with", "street", { actors: [kid("street", { at: [-1.8, 8, 0.3], rot: 95, poses: ["run", "run", "run"], travel: 0.4 })], props: [{ recipe: "basketball", pos: [0, 8, 0.3], rot: 0, act: { kind: "bounce_ball", who: "me" } }], cam: { loc: [-1.2, -2.5, 2.8], tgt: [-1.2, 8, 1.6], lens: 24, move: "track", rate: 2.2 }, label: "run bouncing a ball (camera follows)" });
add("with_sit_desk", "with", "classroom", { actors: [kid("classroom", { at: [-5.6, 1.0, 0], rot: 0, poses: ["stand", "sit", "sit"], timing: { split: 0.5 }, faces: [[0, "neutral"], [0.6, "sleepy_white"]] })], cam: { loc: [-3.2, -6.0, 4.4], tgt: [-5.6, 1.0, 1.6], lens: 30 }, label: "sit down at a desk" });
add("with_ride_bike", "with", "street", { actors: [kid("street", { at: [-2.5, 7.6, 0.75], rot: 95, poses: ["sit", "sit", "sit"], glide: 2.4 })], props: [{ recipe: "bike", pos: [0, 7.6, 0.3], rot: 0, act: { kind: "ride", who: "me" } }], cam: { loc: [-0.6, -1.5, 2.8], tgt: [-0.6, 8, 1.6], lens: 24, move: "track", rate: 2.2 }, label: "ride a bike (camera follows)" });
add("with_hug", "with", "kitchen", { actors: [kid("kitchen", { at: [-1.6, -1.6, 0], rot: 80, poses: ["stand", "hug", "hug"], faces: [[0, "sad"], [0.6, "happy"]] }), adult("kitchen", "mom", [-0.2, -1.6, 0], { rot: -80, poses: ["stand", "hug", "hug"], faces: [[0, "neutral"], [0.6, "happy"]] })], cam: { loc: [-5.5, -8.5, 2.8], tgt: [-0.9, -1.2, 1.8], lens: 30 }, label: "hug mom" });
// ---- 3c. combined: a body move, a face change and a thing's act, each on its own beat
add("combo_book_drop", "combined", "classroom", { dur: 2.2, actors: [kid("classroom", { poses: ["stand", "flinch", "flinch"], timing: { at: 0.45, split: 0.2, snap: true }, faces: [[0, "neutral"], [0.6, "shocked"]] })], props: [{ recipe: "book", pos: [-0.9, 0.2, 0], rot: 0, act: { kind: "drop_bounce", at: 1.2, dur: 0.35, h: 3 } }], cam: { loc: [-0.2, -8.5, 2.4], tgt: [-2.0, 0.2, 1.5], lens: 28, move: "push_in", rate: 8, impactAt: 1.55 }, frames: [0.1, 0.65, 1.45, 2.15], label: "face 0.6 s, flinch 1.0 s, book lands 1.55 s (shake)" });
add("combo_door_reveal", "combined", "street", { dur: 2.4, actors: [kid("street", { at: [-1.2, 7.4, 0.3], poses: ["stand", "back_away", "back_away"], timing: { at: 0.55, split: 0.3 }, faces: [[0, "neutral"], [1.1, "terrified_white"]] })], props: [{ recipe: "door", pos: [1.3, 9.6, 0.3], rot: 0, state: "closed", act: { kind: "open", at: 0.9, to: "glowing" } }], cam: { move: "pull_out", rate: 10 }, frames: [0.1, 0.8, 1.4, 2.3], size: "wide", label: "door opens, then the kid backs away (pull-out reveal)" });
// ---- 3d. the camera chosen from the action
add("cam_tilt_giant", "camera", "street", { dur: 2, size: "wide", actors: [kid("street", { at: [-0.8, 5.0, 0.3], rot: 180, poses: ["stand", "look_up", "look_up"], faces: [[0, "neutral"], [0.8, "shocked"]] })], props: [{ recipe: "cake", pos: [0.6, 12, 0.3], rot: 0, scale: 4 }], cam: { loc: [1.6, -9.5, 1.5], tgt: [0, 5, 1.6], lens: 22, move: "tilt_up", rate: 1.6 }, frames: [0.1, 0.7, 1.3, 1.9], label: "tilt up at something giant" });
// ---- 3e. a long take: one shot, 10 s, several things happen in it
add("long_take", "long take", "classroom", { dur: 10, actors: [{ ...kid("classroom", { at: [-5.2, -0.4, 0], rot: 95 }), clips: [[0, "move", { poses: ["walk", "walk", "walk"], dur: 2.2, travel: 0.35 }], [2.2, "move", { poses: ["stand", "pick_up", "hold_box"], dur: 2.0 }], [4.4, "move", { poses: ["stand", "look_back", "look_back"], dur: 1.6 }], [6.2, "move", { poses: ["stand", "flinch", "back_away"], dur: 2.0, snap: true }], [8.4, "move", { poses: ["back_away", "back_away", "back_away"], dur: 1.6 }]], faces: [[0, "neutral"], [2.6, "happy"], [5.0, "suspicious"], [6.4, "shocked"], [8.6, "terrified_white"]] }],
  props: [{ recipe: "cake", pos: [-2.4, 0.0, 0], rot: 0, act: { kind: "pop_in", at: 0.4 } }, { recipe: "lamp", pos: [-0.6, 0.6, 0], rot: 0, act: { kind: "glow", at: 6.2, color: "#ff2a2a", strength: 1.0 } }, { recipe: "box", pos: [-1.2, -0.2, 0], rot: 0, act: { kind: "fall", at: 6.0, dur: 0.4, h: 3 } }],
  cam: { loc: [2.4, -9.5, 2.8], tgt: [-3.0, 0.6, 1.6], lens: 26, move: "push_in", rate: 3, impactAt: 6.4 }, frames: [1.0, 3.6, 6.6, 9.4], label: "10 s: walk in, a cake pops in, pick up, look back, the lamp turns red, a box falls, back away" });

// ------------------------------------------------------------------ run: one job per place, one shot per case
const cases = CASES.filter((c) => !ONLY || ONLY.includes(c.id));
fs.mkdirSync(path.join(OUT, "strips"), { recursive: true });
const font = path.join(OUT, "font.ttf"); fs.copyFileSync(path.join(ROOT, "scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf"), font);
const results = {};
for (const pl of [...new Set(cases.map((c) => c.pl))]) {
  const list = cases.filter((c) => c.pl === pl), dir = path.join(OUT, `job_${pl}`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let t = 0; const shots = [], gate = [], assets = {}, recipes = {};
  for (const c of list) {
    const t0 = t; t += c.dur;
    for (const a of c.actors) assets[a.asset] = { glb: `${C2}/${a.asset}.glb`, meta: `${C2}/${a.asset}.json` };
    for (const p of c.props) if (p.recipe !== "_page") recipes[p.recipe] = REC[p.recipe];
    shots.push({ t0, t1: t, size: c.size, light: "lit", cam: c.cam, props: c.props, things: [], monsters: [],
      actors: c.actors.map((a) => ({ id: a.id, asset: a.asset, at: a.at, rot: a.rot, clips: a.clips ?? [[0, "move", { poses: a.poses, dur: c.dur, travel: a.travel, ...(a.glide ? { glide: a.glide } : {}), ...a.timing }]], faces: a.faces, gestures: [], ...(a.tag ? { tag: a.tag } : {}) })) });
    for (const f of c.frames) gate.push({ t: t0 + f, meta: { subjects: c.actors.map((a) => a.id).slice(0, 1), size: c.size, cam: "acts", bigProps: c.props.filter((p) => ["bus"].includes(p.recipe)).map((p) => p.recipe) }, id: c.id, f });
  }
  const job = { width: 405, height: 720, fps: 30, duration: t, assets, things: {}, recipes, monsters: {}, set: { kind: "place", payload: `/reference/blocky-worlds/threejs/v2places/${PL[pl].place ?? pl}.json`, time: "day", states: {}, texts: {} }, shots, words: [], captions: false };
  fs.writeFileSync(path.join(dir, "job.json"), JSON.stringify(job)); fs.writeFileSync(path.join(dir, "gate.json"), JSON.stringify(gate.map(({ t: tt, meta }) => ({ t: tt, meta }))));
  const r = spawnSync("node", [path.join(ROOT, "scripts/threejsEngine/port/gateStills.mjs"), dir], { encoding: "utf8", maxBuffer: 1 << 26, cwd: ROOT });
  if (r.status) { for (const c of list) results[c.id] = { ok: false, why: `render failed: ${(r.stderr || r.stdout).slice(-200)}` }; continue; }
  const G = JSON.parse(fs.readFileSync(path.join(dir, "gate_out.json"), "utf8"));
  const grey = (png) => spawnSync("ffmpeg", ["-v", "error", "-i", png, "-vf", "scale=36:64,format=gray", "-f", "rawvideo", "-"], { maxBuffer: 1 << 20 }).stdout;
  for (const c of list) {
    const rows = gate.map((g, i) => ({ ...g, ...G[i] })).filter((g) => g.id === c.id);
    const fails = rows.slice(1, 3).flatMap((g) => g.fails ?? []);
    const a = grey(rows[0].png), b = grey(rows.at(-1).png); let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); d /= a.length;
    const why = [...(fails.length ? [fails[0]] : []), ...(d < c.minChange ? [`nothing visibly changes (${d.toFixed(1)})`] : [])];
    const strip = path.join(OUT, "strips", `${c.id}.jpg`), txt = path.join(OUT, "strips", `${c.id}.txt`);
    fs.writeFileSync(txt, `${why.length ? "FAIL " : "OK "}${c.label}`.replace(/[:'\\%]/g, " ").slice(0, 80));
    spawnSync("ffmpeg", ["-v", "error", "-y", ...rows.flatMap((g) => ["-i", g.png]), "-filter_complex", `${rows.map((_, i) => `[${i}]scale=180:320[v${i}]`).join(";")};${rows.map((_, i) => `[v${i}]`).join("")}hstack=${rows.length},pad=iw:ih+28:0:0:black,drawtext=fontfile=font.ttf:textfile=strips/${c.id}.txt:x=6:y=325:fontsize=15:fontcolor=${why.length ? "red" : "yellow"}`, strip], { cwd: OUT });
    results[c.id] = { ok: !why.length, why: why.join("; ") || null, group: c.group, label: c.label, change: +d.toFixed(1), strip };
  }
}
// one sheet per group
const groups = [...new Set(cases.map((c) => c.group))];
for (const g of groups) {
  const ids = cases.filter((c) => c.group === g && results[c.id]?.strip && fs.existsSync(results[c.id].strip)).map((c) => c.id);
  if (!ids.length) continue;
  spawnSync("ffmpeg", ["-v", "error", "-y", ...ids.flatMap((id) => ["-i", results[id].strip]), "-filter_complex", ids.length > 1 ? `${ids.map((_, i) => `[${i}]`).join("")}vstack=${ids.length}` : "null", "-q:v", "4", path.join(OUT, `sheet_${g.replace(/\s+/g, "_")}.jpg`)]);
}
fs.writeFileSync(path.join(OUT, "acts_test.json"), JSON.stringify(results, null, 1));
const pass = Object.values(results).filter((r) => r.ok).length;
console.log(JSON.stringify({ pass, of: Object.keys(results).length, failed: Object.fromEntries(Object.entries(results).filter(([, r]) => !r.ok).map(([k, r]) => [k, r.why])) }, null, 1));
