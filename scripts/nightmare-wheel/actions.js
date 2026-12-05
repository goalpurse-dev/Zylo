// NIGHTMARE WHEEL: actions = named, parameterised keyframe clips stored in each rig.json (`actions`).
// A clip: { dur: seconds, loop?, hold? (keep the last pose after it ends), keys: [{ t: 0..1, pose:{joint: deg},
//   root:[dx,dy], rot, swaps:{eyes, mouth, brows, handL, handR}, fx:{ glow, beam, glitch, stone, alpha, tremble, squash, reach, rise } }] }
// Pose angles use the biped meaning (characters/biped.mjs header), so one clip works in every view.
// Params on use: speed (time x), intensity 0..1 (scales the pose and root), duration (stretch), direction, target.
import { smooth, hash } from './rig.js';

export const REQUIRED = ['idle', 'move', 'reveal', 'signature_ability', 'attack', 'grab', 'hurt', 'stunned', 'defeat', 'victory', 'look_at'];

const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });

/** the walk / float / hop cycle for a gait, one loop */
export function gaitClip(gait, { weight = 0.5, speed = 1 } = {}) {
  const bob = 2 + weight * 4;
  if (gait === 'float' || gait === 'glide') {
    return { dur: 2.4 / speed, loop: true, keys: [K(0, { torso: 6, armUR: 14, armUL: 14, armLR: 20, armLL: 20 }, { root: [0, -2] }), K(0.5, { torso: 8, armUR: 18, armUL: 18, armLR: 26, armLL: 26 }, { root: [0, 3] }), K(1, { torso: 6, armUR: 14, armUL: 14, armLR: 20, armLL: 20 }, { root: [0, -2] })] };
  }
  if (gait === 'scurry') {
    // quick small hops: feet tucked in the air, a bounce on landing
    return { dur: 0.42 / speed, loop: true, keys: [K(0, { legUR: 10, legLR: 10, legUL: -10, legLL: 10, armUR: 30, armUL: -10, torso: 14 }, { root: [0, 0], fx: { squash: 0.5 } }), K(0.45, { legUR: 30, legLR: 50, legUL: 25, legLL: 45, armUR: 50, armUL: 40, torso: 10 }, { root: [0, -22] }), K(1, { legUR: 10, legLR: 10, legUL: -10, legLL: 10, armUR: 30, armUL: -10, torso: 14 }, { root: [0, 0] })] };
  }
  if (gait === 'teleport') {
    return { dur: 1.2 / speed, loop: true, keys: [K(0, {}, { fx: { alpha: 1, glitch: 0 } }), K(0.45, {}, { fx: { alpha: 1, glitch: 0 } }), K(0.5, {}, { fx: { alpha: 0.2, glitch: 1 } }), K(0.55, {}, { fx: { alpha: 1, glitch: 0.3 } }), K(1, {}, { fx: { alpha: 1, glitch: 0 } })] };
  }
  // biped walk (side view reads best): legs swing, knees bend on the passing pose, arms counter-swing
  const s = 1 - weight * 0.3;
  return {
    dur: (0.95 + weight * 0.35) / speed, loop: true, keys: [
      K(0, { legUR: 24 * s, legLR: 4, legUL: -20 * s, legLL: 18, armUR: -18 * s, armLR: 12, armUL: 18 * s, armLL: 22, torso: 4, footL: -10 }, { root: [0, 0] }),
      K(0.25, { legUR: 0, legLR: 6, legUL: 8, legLL: 50, armUR: 0, armLR: 14, armUL: 0, armLL: 16, torso: 4 }, { root: [0, -bob] }),
      K(0.5, { legUR: -20 * s, legLR: 18, legUL: 24 * s, legLL: 4, armUR: 18 * s, armLR: 22, armUL: -18 * s, armLL: 12, torso: 4, footR: -10 }, { root: [0, 0] }),
      K(0.75, { legUR: 8, legLR: 50, legUL: 0, legLL: 6, armUR: 0, armLR: 16, armUL: 0, armLL: 14, torso: 4 }, { root: [0, -bob] }),
      K(1, { legUR: 24 * s, legLR: 4, legUL: -20 * s, legLL: 18, armUR: -18 * s, armLR: 12, armUL: 18 * s, armLL: 22, torso: 4, footL: -10 }, { root: [0, 0] }),
    ],
  };
}

/** the clips every humanoid gets; a character's own clips are merged over these */
export function bipedClips(motion = {}) {
  const gait = motion.gait ?? 'biped';
  const run = gaitClip(gait, { ...motion, speed: (motion.speed ?? 1) * 1.7 });
  run.keys = run.keys.map((k) => ({ ...k, pose: { ...k.pose, torso: (k.pose.torso ?? 0) + 12, armLR: (k.pose.armLR ?? 0) + 50, armLL: (k.pose.armLL ?? 0) + 50 } }));
  return {
    idle: { dur: 3.2, loop: true, keys: [K(0, { armUR: 5, armUL: 5, armLR: 6, armLL: 6, head: 0 }), K(0.5, { armUR: 7, armUL: 6, armLR: 9, armLL: 8, head: 2 }), K(1, { armUR: 5, armUL: 5, armLR: 6, armLL: 6, head: 0 })] },
    move: gaitClip(gait, motion),
    run,
    reveal: { dur: 0.9, hold: true, keys: [K(0, { torso: -10, head: -10, armUR: 0, armUL: 0 }, { root: [0, 14], fx: { alpha: 0, squash: 0 } }), K(0.35, { torso: 12, head: 8, armUR: 60, armUL: 60, armLR: 30, armLL: 30 }, { root: [0, 0], swaps: { eyes: 'wide', mouth: 'open', handR: 'claw', handL: 'claw' }, fx: { alpha: 1, squash: 0.6 } }), K(1, { torso: 6, head: 4, armUR: 45, armUL: 45, armLR: 40, armLL: 40 }, { swaps: { eyes: 'wide', mouth: 'open', handR: 'claw', handL: 'claw' } })] },
    attack: { dur: 0.8, keys: [K(0, {}), K(0.35, { torso: -10, armUR: -50, armLR: 40 }, { root: [-8, 0], swaps: { handR: 'claw', brows: 'angry', mouth: 'grin' } }), K(0.55, { torso: 18, armUR: 120, armLR: 10 }, { root: [26, 0], swaps: { handR: 'claw', brows: 'angry', mouth: 'scream' }, fx: { squash: 0.5 } }), K(1, { torso: 6, armUR: 30, armLR: 20 }, { root: [18, 0] })] },
    grab: { dur: 0.9, hold: true, keys: [K(0, {}), K(0.4, { torso: 16, armUR: 85, armUL: 85, armLR: 5, armLL: 5 }, { root: [18, 0], swaps: { handR: 'claw', handL: 'claw' } }), K(1, { torso: 12, armUR: 75, armUL: 75, armLR: 30, armLL: 30 }, { root: [22, 0], swaps: { handR: 'grip', handL: 'grip' } })] },
    hurt: { dur: 0.7, keys: [K(0, {}), K(0.2, { torso: -16, head: -18, armUR: 30, armUL: 30, armLR: 40, armLL: 40 }, { root: [-16, 0], swaps: { eyes: 'closed', mouth: 'scream', brows: 'worried' }, fx: { squash: 1, tremble: 1 } }), K(1, { torso: -4, head: -4 }, { root: [-20, 0], swaps: { eyes: 'narrow', brows: 'worried' } })] },
    stunned: { dur: 1.6, loop: true, keys: [K(0, { torso: 10, head: 14, armUR: 8, armUL: 8 }, { swaps: { eyes: 'closed', mouth: 'open' } }), K(0.5, { torso: 8, head: -10, armUR: 10, armUL: 10 }, { swaps: { eyes: 'narrow', mouth: 'open' } }), K(1, { torso: 10, head: 14, armUR: 8, armUL: 8 }, { swaps: { eyes: 'closed', mouth: 'open' } })] },
    defeat: { dur: 1.1, hold: true, keys: [K(0, {}), K(0.3, { torso: -14, head: -20, armUR: 40, armUL: 40 }, { swaps: { eyes: 'wide', mouth: 'scream' }, fx: { tremble: 1 } }), K(1, { torso: 40, head: 25, armUR: 10, armUL: 10, legUR: 70, legLR: 120, legUL: 70, legLL: 120 }, { root: [0, 62], swaps: { eyes: 'closed', mouth: 'open' } })] },
    victory: { dur: 1.2, hold: true, keys: [K(0, {}), K(0.3, { armUR: 160, armUL: 160, armLR: 10, armLL: 10, head: -8 }, { root: [0, -22], swaps: { mouth: 'grin', handR: 'fist', handL: 'fist' }, fx: { squash: 0.4 } }), K(0.6, { armUR: 150, armUL: 150, armLR: 20, armLL: 20 }, { root: [0, 0], swaps: { mouth: 'grin', handR: 'fist', handL: 'fist' } }), K(1, { armUR: 145, armUL: 145, armLR: 25, armLL: 25 }, { swaps: { mouth: 'grin', handR: 'fist', handL: 'fist' } })] },
    look_at: { dur: 1.0, hold: true, keys: [K(0, {}), K(0.4, { head: 6, torso: 3 }, { swaps: { eyes: 'narrow', brows: 'raised' } }), K(1, { head: 4, torso: 2 }, { swaps: { eyes: 'open', brows: 'raised' } })] },
    react_scared: { dur: 1.0, hold: true, keys: [K(0, {}), K(0.25, { torso: -12, head: -10, armUR: 20, armUL: 20, armLR: 130, armLL: 130 }, { root: [-10, 0], swaps: { eyes: 'wide', mouth: 'scream', brows: 'worried', handR: 'open', handL: 'open' }, fx: { squash: 0.5, tremble: 1 } }), K(1, { torso: -8, head: -6, armUR: 24, armUL: 24, armLR: 125, armLL: 125 }, { root: [-14, 0], swaps: { eyes: 'wide', mouth: 'open', brows: 'worried', handR: 'open', handL: 'open' }, fx: { tremble: 0.6 } })] },
    react_angry: { dur: 0.9, hold: true, keys: [K(0, {}), K(0.3, { torso: 14, head: 8, armUR: 20, armUL: 20, armLR: 70, armLL: 70 }, { swaps: { eyes: 'narrow', brows: 'angry', mouth: 'grin', handR: 'fist', handL: 'fist' }, fx: { squash: 0.4 } }), K(1, { torso: 12, head: 6, armUR: 18, armUL: 18, armLR: 75, armLL: 75 }, { swaps: { eyes: 'narrow', brows: 'angry', mouth: 'grin', handR: 'fist', handL: 'fist' }, fx: { tremble: 0.3 } })] },
    point: { dur: 0.7, hold: true, keys: [K(0, {}), K(0.5, { armUR: 95, armLR: 0, torso: 4 }, { swaps: { handR: 'point' } }), K(1, { armUR: 92, armLR: 0, torso: 4 }, { swaps: { handR: 'point' } })] },
    // (owner 2026-12-05) an intentional horror fall: down on the back/side, propped on one elbow, knees bent, the other arm
    // up shielding the face, eyes on the threat (never limbs flung like a ragdoll)
    fall: { dur: 0.8, hold: true, keys: [K(0, {}), K(0.3, { torso: -14, head: -10, armUR: 60, armUL: 70, armLR: 40, armLL: 50 }, { root: [-10, 0], swaps: { eyes: 'wide', mouth: 'scream', brows: 'worried' } }), K(0.7, { torso: 58, head: -40, armUR: -40, armLR: 10, armUL: -30, armLL: 20, legUR: 70, legLR: 120, legUL: 60, legLL: 125 }, { root: [-24, 66], swaps: { eyes: 'wide', mouth: 'scream', brows: 'worried' }, fx: { squash: 0.6 } }), K(1, { torso: 55, head: -38, armUR: -36, armLR: 12, armUL: -28, armLL: 18, legUR: 70, legLR: 120, legUL: 60, legLL: 125 }, { root: [-24, 62], swaps: { eyes: 'wide', mouth: 'open', brows: 'worried' } })] },
    get_up: { dur: 1.0, keys: [K(0, { torso: 55, head: -38, armUR: -36, armLR: 12, armUL: -28, armLL: 18, legUR: 70, legLR: 120, legUL: 60, legLL: 125 }, { root: [0, 62] }), K(0.5, { torso: 30, legUR: 80, legLR: 110, legUL: 40, legLL: 60, armUR: 20, armUL: 20 }, { root: [0, 30] }), K(1, {}, { root: [0, 0] })] },
    crawl: { dur: 1.1, loop: true, keys: [K(0, { torso: 60, head: -40, armUR: 120, armLR: 20, armUL: 80, armLL: 30, legUR: 70, legLR: 100, legUL: 50, legLL: 110 }, { root: [0, 60] }), K(0.5, { torso: 62, head: -40, armUR: 80, armLR: 30, armUL: 120, armLL: 20, legUR: 50, legLR: 110, legUL: 70, legLL: 100 }, { root: [0, 58] }), K(1, { torso: 60, head: -40, armUR: 120, armLR: 20, armUL: 80, armLL: 30, legUR: 70, legLR: 100, legUL: 50, legLL: 110 }, { root: [0, 60] })] },
    freeze: { dur: 0.4, hold: true, keys: [K(0, {}), K(1, { torso: -3 }, { swaps: { eyes: 'wide', mouth: 'closed', brows: 'worried' } })] },
    talk: { dur: 1.2, loop: true, keys: [K(0, { head: 0, armUR: 8, armLR: 20 }, { swaps: { mouth: 'talkA' } }), K(0.2, { head: 1 }, { swaps: { mouth: 'talkB' } }), K(0.4, { head: 3, armUR: 14, armLR: 34 }, { swaps: { mouth: 'closed' } }), K(0.6, { head: 2 }, { swaps: { mouth: 'talkC' } }), K(0.8, { head: 1 }, { swaps: { mouth: 'talkA' } }), K(1, { head: 0, armUR: 8, armLR: 20 }, { swaps: { mouth: 'closed' } })] },
  };
}

const lerp = (a, b, k) => a + (b - a) * k;
const base = (j) => (j.endsWith('.sx') || j.endsWith('.sy') ? 1 : 0);

/**
 * sample a clip at `sec` seconds into it. params: { speed, intensity, duration }. motion: { smoothness } (0 = stop-motion)
 * -> { pose, root:[dx,dy], rot, swaps, fx, done }
 */
export function sampleClip(clip, sec, params = {}, motion = {}) {
  const dur = (params.duration ?? clip.dur) / (params.speed ?? 1);
  const smoothness = motion.smoothness ?? 1;
  if (smoothness < 1) { const fps = 5 + 19 * smoothness; sec = Math.floor(sec * fps) / fps; }
  let u = sec / dur;
  const done = !clip.loop && u >= 1;
  u = clip.loop ? ((u % 1) + 1) % 1 : Math.max(0, Math.min(1, u));
  const keys = clip.keys;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= u) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const span = Math.max(1e-6, b.t - a.t);
  const k = b.ease === 'linear' || clip.loop ? Math.max(0, Math.min(1, (u - a.t) / span)) : smooth(Math.max(0, Math.min(1, (u - a.t) / span)));
  const amt = params.intensity ?? 1;
  const pose = {};
  for (const j of new Set([...Object.keys(a.pose ?? {}), ...Object.keys(b.pose ?? {})])) pose[j] = base(j) + (lerp(a.pose?.[j] ?? base(j), b.pose?.[j] ?? base(j), k) - base(j)) * amt;
  const ra = a.root ?? [0, 0], rb = b.root ?? [0, 0];
  const root = [lerp(ra[0], rb[0], k) * amt, lerp(ra[1], rb[1], k) * amt];
  const rot = lerp(a.rot ?? 0, b.rot ?? 0, k) * amt;
  // swaps are steps: the last key at or before u
  const swaps = {};
  let view = null, ik = null;
  for (const key of keys) if (key.t <= u + 1e-6 || (key === b && k > 0.5)) { Object.assign(swaps, key.swaps); if (key.view) view = key.view; if (key.ik !== undefined) ik = key.ik; }
  const fx = {};
  for (const j of new Set([...Object.keys(a.fx ?? {}), ...Object.keys(b.fx ?? {})])) { const d0 = j === 'alpha' ? 1 : 0; fx[j] = lerp(a.fx?.[j] ?? d0, b.fx?.[j] ?? d0, k); }
  const ikWeight = b.ik && !a.ik ? Math.min(1, k * 1.25) : 1;
  return { pose, root, rot, swaps, fx, done, view, ik: ik ?? (b.ik && k > 0 ? b.ik : null), ikWeight };
}

/** a blend of two sampled frames (cross-fades between actions) */
export function blendFrames(f1, f2, k) {
  if (k >= 1) return f2;
  if (k <= 0) return f1;
  const pose = {};
  for (const j of new Set([...Object.keys(f1.pose), ...Object.keys(f2.pose)])) pose[j] = lerp(f1.pose[j] ?? base(j), f2.pose[j] ?? base(j), k);
  const fx = {};
  for (const j of new Set([...Object.keys(f1.fx), ...Object.keys(f2.fx)])) fx[j] = lerp(f1.fx[j] ?? (j === 'alpha' ? 1 : 0), f2.fx[j] ?? (j === 'alpha' ? 1 : 0), k);
  return { pose, fx, root: [lerp(f1.root[0], f2.root[0], k), lerp(f1.root[1], f2.root[1], k)], rot: lerp(f1.rot, f2.rot, k), swaps: k < 0.5 ? f1.swaps : f2.swaps, view: k < 0.5 ? f1.view : f2.view, ik: k < 0.5 ? f1.ik : f2.ik };
}

/** idle tics: a character's small habits at seeded moments (e.g. Mary's head jerk) */
export function ticAt(tics = [], seed, t) {
  for (const [n, tic] of tics.entries()) {
    const every = tic.every ?? 4;
    const slot = Math.floor(t / every);
    const at = slot * every + hash(slot, seed + n) * (every - (tic.dur ?? 0.5));
    if (t >= at && t < at + (tic.dur ?? 0.5)) return { tic, u: (t - at) / (tic.dur ?? 0.5) };
  }
  return null;
}
