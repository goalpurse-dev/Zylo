// ACTING (owner 2026-11-25: "the character acts, no frozen poses"). On top of the base clips (cast.js CLIPS):
//  - a living idle under every clip that stands still: breathing, a slow weight shift, small head moves
//  - blinks every 2-4 s (a fixed seed per actor), the lids shut for 3 frames
//  - the face changes on its word; the head dips a beat after a change (char_v2 zc_react)
//  - gestures on word times: shrug, point, look_over_shoulder, step_back, hands_up, flinch, cover_mouth, wave, cheer,
//    shiver; each blends in (0.18 s), holds, blends out (0.25 s) back to the clip under it
// All a pure function of t.
import { CLIPS, lerpPose } from "./cast.js";
import { rng, smooth } from "./coords.js";

const D2R = Math.PI / 180;
// joints only (the legs keep the clip under the gesture); tables = the v2 pose table's own poses
export const GESTURES = {
  shrug: { P: { shoulderL: [-18, -40, 0], shoulderR: [-18, 40, 0], elbowL: [-85, 0, -25], elbowR: [-85, 0, 25], neck: [0, 12, 0] }, dur: 0.9 },
  point: { table: "point", dur: 1.2 },
  look_over_shoulder: { table: "look_back", dur: 1.3 },
  step_back: { table: "back_away", dur: 1.0, move: -0.7 },
  hands_up: { table: "freeze", dur: 1.1 },
  flinch: { table: "flinch", dur: 0.6, wide: true },   // throws the head sideways: not in close-ups (the edge check)
  cover_mouth: { table: "cover_mouth", dur: 1.2 },
  wave: { table: "wave", dur: 1.2 },
  cheer: { table: "cheer", dur: 1.2 },
  shiver: { table: "shiver", dur: 1.4, shake: true },
};
const LEGS = ["thighL", "thighR", "kneeL", "kneeR", "hip_dz", "hip_dy"];
function gesturePose(a, g) {
  const G = GESTURES[g];
  const src = G.P ?? a.meta.poses[G.table] ?? {};
  return Object.fromEntries(Object.entries(src).filter(([k]) => !LEGS.includes(k) || G.table === "back_away"));
}
const add = (P, j, d) => { const r = P[j] ?? [0, 0, 0]; P[j] = [r[0] + (d[0] ?? 0), r[1] + (d[1] ?? 0), r[2] + (d[2] ?? 0)]; };

/** the living idle layer (degrees + hip shift in local units) */
function idleLayer(P, t, ph) {
  const s = Math.sin(t * 1.55 + ph);
  // EVERYONE MOVES ALL THE TIME (owner 2026-11-26): the idle life ~1.5x bigger than before (sway, weight, head)
  add(P, "torso", [2.4 * s, 1.5 * Math.sin(t * 0.8 + ph), 1.8 * s + 3.0 * Math.sin(t * 1.7 + ph * 2)]);            // breathing + the weight shift roll + a slow sway
  P.hip_dx = (P.hip_dx ?? 0) + 0.05 * Math.sin(t * 1.7 + ph * 2);                       // weight from foot to foot (~3.7 s)
  add(P, "thighL", [0, 0, 1.5 * Math.sin(t * 1.7 + ph * 2)]); add(P, "thighR", [0, 0, 1.5 * Math.sin(t * 1.7 + ph * 2)]);
  add(P, "neck", [-3 * s + 3 * Math.sin(t * 1.3 + ph), 2.5 * Math.sin(t * 0.7 + ph * 1.5), 6 * (Math.sin(t * 0.9 + ph) + 0.5 * Math.sin(t * 2.3 + ph * 3))]);   // head moves
  add(P, "shoulderL", [2.5 * Math.sin(t * 1.1 + ph), 0, 0]); add(P, "shoulderR", [-2.5 * Math.sin(t * 1.2 + ph * 2), 0, 0]);   // the arms never hang dead
}
const blinkCache = new Map();
function blinkTimes(seed) {
  if (!blinkCache.has(seed)) { const r = rng(seed), out = []; let t = 0.4 + r() * 1.5; while (t < 300) { out.push(t); t += 2 + 2 * r(); } blinkCache.set(seed, out); }
  return blinkCache.get(seed);
}
const hashStr = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;

/** an actor's state at local time t: spec = {id, at, rot, clips: [[t, name, opts]], faces: [[t, face]], gestures:
 * [[t, name, dur?]], idle: true (default), seed} */
export function actorAt(a, spec, t, fps = 30) {
  const clips = spec.clips ?? [[0, "idle"]];
  let i = 0;
  while (i + 1 < clips.length && clips[i + 1][0] <= t) i++;
  const [c0, name, opts] = clips[i];
  const r = CLIPS[name](a, t - c0, opts);
  let P = r.P;
  if (i > 0 && t - c0 < 0.18) { const [p0, pn, po] = clips[i - 1]; P = lerpPose(CLIPS[pn](a, c0 - p0, po).P, P, smooth((t - c0) / 0.18)); }
  P = { ...P };
  const moving = r.move != null, ph = (hashStr(spec.id) % 628) / 100;
  if (spec.idle !== false && !moving && name !== "stand") idleLayer(P, t + (spec.t0 ?? 0), ph);
  // gestures
  let extraMove = 0, yawTo = null, yawEnv = 0;
  for (const [gt, g, gd, go] of spec.gestures ?? []) {
    const G = GESTURES[g], dur = gd ?? G.dur;
    if (t < gt || t > gt + dur + 0.25) continue;
    const env = Math.min(smooth((t - gt) / 0.18), 1 - smooth((t - gt - dur) / 0.25));
    const GP = gesturePose(a, g), target = { ...P, ...GP };
    if (G.shake) add(target, "torso", [0, 0, 1.5 * Math.sin(t * 38)]);
    P = lerpPose(P, target, env);
    if (G.move) extraMove += G.move * smooth(Math.min(1, (t - gt) / Math.max(0.3, dur)));
    // a point / look AT something: the body turns toward it while the gesture lasts (at most 70 deg off its facing)
    const aim = go?.at ?? ((g === "point" || g === "look_over_shoulder") ? spec.lookAt : null);
    if (aim && env > yawEnv) { yawTo = (Math.atan2(aim[0] - spec.at[0], -(aim[1] - spec.at[1])) * 180) / Math.PI; yawEnv = env; }
  }
  // the face: the timeline's face (a clip's own face wins), the head dip a beat after a change
  const faces = spec.faces ?? [[0, "neutral"]];
  let f = faces[0][1], tf = -9;
  for (const [ft, fn] of faces) if (ft <= t) { if (fn !== f) tf = ft; f = fn; }
  if (r.face) f = r.face;
  if (t - tf >= 0 && t - tf < 0.45) add(P, "neck", [-6 * Math.sin((Math.PI * (t - tf)) / 0.45), 0, 0]);
  // where: start + metres along the facing for moving clips (+ a step back)
  let dist = extraMove;
  for (let k = 0; k <= i; k++) {
    const [ck, nk, ok] = clips[k], end = k < i ? clips[k + 1][0] : t;
    const m = CLIPS[nk](a, end - ck, ok).move;
    if (m) dist += m;
  }
  let rot = spec.rot ?? 0;
  if (yawTo != null) { let d = ((yawTo - rot + 540) % 360) - 180; d = Math.max(-70, Math.min(70, d)); rot += d * yawEnv; }
  const yaw = (spec.rot ?? 0) * D2R;
  const at = [spec.at[0] + Math.sin(yaw) * dist, spec.at[1] - Math.cos(yaw) * dist, spec.at[2]];
  a.place(at, rot);
  // GROW / SHRINK (order runner 2026-11-26): spec.scale = [[t, s], ...] (smooth between keys); the size is reset when a
  // shot has none (actors are shared across shots)
  a._s0 ??= a.root.scale.clone();
  let sc = 1;
  if (spec.scale?.length) {
    const K = spec.scale;
    sc = K[0][1];
    for (let k = 0; k + 1 < K.length; k++) if (t >= K[k][0]) sc = t >= K[k + 1][0] ? K[k + 1][1] : K[k][1] + (K[k + 1][1] - K[k][1]) * smooth((t - K[k][0]) / Math.max(1e-3, K[k + 1][0] - K[k][0]));
  }
  a.root.scale.copy(a._s0).multiplyScalar(sc * (a.baseScale ?? 1));
  a.scaleNow = sc * (a.baseScale ?? 1);
  a.applyPose(P);
  // blinks every 2-4 s (3 frames), never for the Mimic
  const bt = blinkTimes(spec.seed ?? hashStr(spec.id));
  const blink = a.meta.spec.mode !== "mimic" && bt.some((b) => t >= b && t < b + 3 / fps) ? 1 : 0;
  a._mouthOverride = r.talking && Math.floor(t * 8) % 2 === 1 ? "small_o" : null;
  a.express(f, blink);
  return { at, P, face: f, blink };
}

// ---------------------------------------------------------------- choosing acting from the narration (the story's helper)
// a word (lower case, punctuation off) -> a face and / or a gesture; the first match in a shot's words wins per kind
export const CUES = [
  [/^(scared|afraid|terrified|scream\w*|ran|run)$/, { face: "scared", gesture: "step_back" }],
  [/^(out|gone|vanished|disappeared)$/, { face: "shocked", gesture: "hands_up" }],
  [/^(dark|darkness|black)$/, { face: "worried" }],
  [/^(home|safe|happy|love)$/, { face: "happy" }],
  [/^(why|what|weird|strange|maybe|guess)$/, { face: "thinking", gesture: "shrug" }],
  [/^(there|that|look|light|lights)$/, { gesture: "point" }],   // not "see": "you see" is a filler
  [/^(behind|back|followed|following)$/, { face: "worried", gesture: "look_over_shoulder" }],
  [/^(stood|froze|stared|staring)$/, { face: "worried" }],
  [/^(angry|mad|furious)$/, { face: "angry" }],
  [/^(too|also|again)$/, { face: "scared", gesture: "shiver" }],
];
/** acting for one shot from its timed words (relative to the shot's start): {faces, gestures}; close-ups skip gestures
 * that throw the head sideways */
export function actingFor(words, { size = "medium", base = "neutral" } = {}) {
  const faces = [[0, base]], gestures = [];
  for (const w of words) {
    const k = w.word.toLowerCase().replace(/[^a-z']/g, "");
    for (const [re, cue] of CUES) if (re.test(k)) {
      if (cue.face && faces.at(-1)[1] !== cue.face && w.t - faces.at(-1)[0] >= 0.4) faces.push([w.t, cue.face]);   // no face flicker
      if (cue.gesture && !(size === "close" && GESTURES[cue.gesture].wide) && !gestures.some((g) => Math.abs(g[0] - w.t) < 0.8)) gestures.push([Math.max(0, w.t - 0.05), cue.gesture]);
      break;
    }
  }
  return { faces, gestures };
}
