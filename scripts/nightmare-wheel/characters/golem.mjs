// GOLEM (savior): our own design from the folklore. A huge clay guardian, blocky and heavy, thumb-pressed clay with
// cracks, small deep-set glowing eyes and three glowing marks on its forehead. Slow heavy steps that shake the floor.
// Unstoppable strength, follows written orders exactly; wipe one mark and it crumbles.
import { S, ellipse, rrect, blob, stroke, poly, clip } from './kit.mjs';
import { biped, face, hands, limb } from './biped.mjs';

export default function build() {
  const palette = { skin: '#a8714a', clay: '#a8714a', top: '#a8714a', bottom: '#97653f', shoe: '#8a5a38', crack: '#5a3a22', mark: '#ffe6a0', eye: '#ffe6a0', iris: '#ffb347', mouth: '#3a2414', lip: '#7a4e30', rim: '#d6e4ff' };
  const rig = biped({
    dims: { hip: 132, torso: 104, shoulder: 46, hipW: 18, neck: 2, headR: 30, headH: 30, headY: 26, armU: 62, armL: 60, legU: 60, legL: 56, limbR: 18, legR: 19 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const marks = [-12, 0, 12].map((x, i) => S(i === 1 ? rrect(x - 2.5, hy - 22, 5, 12, 2) : poly([[x - 4, hy - 12], [x, hy - 22], [x + 4, hy - 12]]), 'mark', { glow: true }));
      const head = back
        ? [S(rrect(-32, hy - 30, 64, 60, 18), 'clay')]
        : side
          ? [S(rrect(-28, hy - 30, 58, 60, 18), 'clay'), S(rrect(18, hy - 6, 14, 22, 6), 'clay.s'), S(stroke([[-10, hy - 26], [-2, hy - 10], [-8, hy + 4]], 2, 1), 'crack')]
          : [S(rrect(-32, hy - 30, 64, 60, 18), 'clay'), S(rrect(-28, hy - 6, 56, 8, 4), 'clay.s'), ...marks, S(stroke([[20, hy - 28], [14, hy - 14], [22, hy]], 2, 1), 'crack')];
      const thumbs = (pts) => pts.map(([x, y]) => S(ellipse(x, y, 6, 4), 'clay.s', { alpha: 0.6 }));
      const torso = side
        ? [S(rrect(-28, -T, 58, T + 18, 22), 'clay'), S(rrect(10, -T + 10, 16, T - 10, 8), 'clay.s'), ...thumbs([[-10, -T + 30], [6, -T + 60]]), S(stroke([[-20, -T + 50], [-6, -T + 70], [-14, -T + 90]], 2.4, 1), 'crack')]
        : [S(rrect(-sw - 8, -T, (sw + 8) * 2, T + 18, 24), 'clay'), S(rrect(sw * 0.3, -T + 10, sw * 0.7, T - 8, 12), 'clay.s'), ...thumbs([[-24, -T + 30], [-6, -T + 60], [18, -T + 40], [-30, -T + 80]]), S(stroke([[-sw + 4, -T + 20], [-sw + 18, -T + 40], [-sw + 10, -T + 60]], 2.4, 1), 'crack')];
      const big = (len, r1, r2, far) => [...limb(len, r1, r2, 'clay', { far }), S(ellipse(0, len * 0.5, r1 * 0.5, 4), 'crack', { alpha: 0.35 })];
      const fist = (fill) => [S(rrect(-16, -4, 32, 30, 12), fill)];
      const foot = (fill) => (side ? [S(rrect(-20, -14, 48, 22, 10), fill)] : [S(rrect(-22, -14, 44, 22, 10), fill)]);
      return { head, torso, armUR: big(d.armU, 19, 17, false), armUL: big(d.armU, 19, 17, side), armLR: big(d.armL, 17, 16, false), armLL: big(d.armL, 17, 16, side), legUR: big(d.legU, 20, 18, false), legUL: big(d.legU, 20, 18, side), legLR: big(d.legL, 18, 18, false), legLL: big(d.legL, 18, 18, side), footR: foot('clay'), footL: foot(side ? 'clay.s' : 'clay') };
    },
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 4.5, eyeH: 4, iris: 1, noWhites: true, browY: rig.dims.headY + 9, mouthY: rig.dims.headY - 18, browFill: 'clay.s', glow: '#ffe6a0', lid: 'clay.s', irisFill: 'eye' }), hand: hands('clay', { size: 1.5 }) };
  const stand = { armUR: 8, armUL: 8, armLR: 10, armLL: 10, legUR: 4, legUL: 4 };
  const actions = {
    idle: clip(3, [[0, stand], [0.5, { ...stand, torso: 2, head: 2 }, { root: [0, 2] }], [1, stand]], { loop: true }),
    heavy_step: clip(1.0, [[0, stand], [0.4, { ...stand, legUR: 50, legLR: 40, torso: -4 }, { root: [0, -8] }], [0.6, { ...stand, legUR: 10, torso: 4 }, { root: [20, 0], fx: { squash: 0.6, shake: 1 } }], [1, stand, { root: [24, 0] }]]),
    smash: clip(1.1, [[0, stand], [0.45, { torso: -12, armUR: 170, armUL: 170, armLR: 20, armLL: 20, head: -6 }, { swaps: { handR: 'fist', handL: 'fist', eyes: 'glow' } }], [0.65, { torso: 30, armUR: 70, armUL: 70, armLR: 0, armLL: 0 }, { root: [14, 0], swaps: { handR: 'fist', handL: 'fist', eyes: 'glow' }, fx: { squash: 0.8, shake: 1 } }], [1, { torso: 24, armUR: 60, armUL: 60 }, { root: [14, 0], swaps: { handR: 'fist', handL: 'fist' } }]]),
    lift_and_throw: clip(1.4, [[0, stand], [0.4, { torso: 30, armUR: 80, armUL: 80, armLR: 20, armLL: 20, legLR: 30, legLL: 30 }, { root: [0, 10], swaps: { handR: 'grip', handL: 'grip' } }], [0.7, { torso: -10, armUR: 175, armUL: 175, armLR: 30, armLL: 30 }, { swaps: { handR: 'grip', handL: 'grip', eyes: 'glow' } }], [0.85, { torso: 20, armUR: 100, armUL: 100, armLR: 0, armLL: 0 }, { root: [16, 0], swaps: { handR: 'open', handL: 'open' }, fx: { throw: 1 } }], [1, { torso: 12, armUR: 80, armUL: 80 }, { root: [16, 0] }]]),
    crumble: clip(1.6, [[0, stand], [0.5, { torso: 10, head: 20, armUR: 0, armUL: 0, legLR: 30, legLL: 30 }, { root: [0, 20], fx: { tremble: 0.8 } }], [1, { torso: 40, head: 40, armUR: -20, armUL: -20, legUR: 60, legLR: 120, legUL: 50, legLL: 120 }, { root: [0, 90], swaps: { eyes: 'closed' }, fx: { stone: 1 } }]], { hold: true }),
    order_glow: clip(1.0, [[0, stand], [1, { ...stand, head: -6 }, { swaps: { eyes: 'glow' }, fx: { glow: 1 } }]], { hold: true }),
  };
  actions.attack = actions.smash; actions.signature_ability = actions.lift_and_throw;
  return {
    id: 'golem', name: 'Golem', role: 'savior', palette, seed: 107, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'fist', handL: 'fist' },
    scale: { height: 1.3, ground: 0, shadow: 70 },
    motion: { gait: 'biped', speed: 60, weight: 1, smoothness: 0.8, tics: [], secondary: ['dust falls from the joints'] },
    lore: {
      rule: 'It follows a written order exactly.', powers: ['unstoppable strength', 'lifts and throws anything', 'cannot be hurt by claws or teeth'],
      weakness: 'It takes orders literally; wipe one mark and it crumbles.', limits: ['needs a written order', 'does exactly what is written'], sounds: ['heavy steps', 'clay cracking', 'stone grinding'],
      tags: ['strength', 'written_word', 'stone'], power_tags: ['strength', 'written_word', 'stone', 'threshold'],
    },
    card: { rarity: 'rare', power: 67, pose: 'order_glow' },
    sheetPoses: [['heavy_step', 'side', 0.6], ['smash', 'front', 0.45], ['smash', 'side', 0.65], ['lift_and_throw', 'side', 0.7], ['crumble', 'front', 0.6], ['order_glow', 'front'], ['move', 'side', 0.2], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['defeat', 'front']],
  };
}
