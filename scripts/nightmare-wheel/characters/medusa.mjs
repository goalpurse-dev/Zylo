// MEDUSA (savior): our own design from the myth. Sage skin, a crown of separate snakes (each a spring chain with its
// own head + eyes, writhing), a gold diadem, a stone-white robe with a savior-blue sash, gold armbands, sandals.
// She walks with a hand over her eyes; when she lowers it her eyes glow and the gaze turns what it meets to stone.
import { S, ellipse, rrect, blob, stroke, poly } from '../shapes.js';
import { biped, face, hands, limb } from './biped.mjs';
import { gaitClip } from '../actions.js';

const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });
const EYES = { front: [0, -30], side: [20, -32], back: [0, -30] };

export default function build() {
  const palette = { skin: '#aa9f6e', top: '#aa9f6e', scalp: '#2d5734', snake: '#4d7a3c', belly: '#c9c46a', robe: '#e9e0cb', sash: '#2f6fe0', gold: '#d6a83f', bottom: '#e9e0cb', shoe: '#aa9f6e', strap: '#7a5532', eye: '#f1edd8', iris: '#d8b13a', mouth: '#3b1a1f', lip: '#6c5e44', rim: '#d6e4ff' };
  const rig = biped({
    dims: { shoulder: 26, hipW: 10, headR: 33, headH: 39, limbR: 9, legR: 10 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sx, sw }) => {
      const hy = -d.headY, T = d.torso;
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'scalp'), S(rrect(-d.headR, hy - 18, d.headR * 2, 7, 3.5), 'gold')]
        : side
          ? [S(ellipse(2, hy, d.headR * 0.93, d.headH), 'skin'), S(blob([[27, hy - 4], [34, hy + 6], [28, hy + 9]]), 'skin'),
            ...[[8, 8], [4, 2], [12, 3], [8, -3]].map(([x, y]) => S(ellipse(x, hy + y, 2.2, 1.6), 'skin.s')),
            S(blob([[-30, hy + 10], [-28, hy - 26], [0, hy - 42], [24, hy - 30], [16, hy - 22], [-10, hy - 18], [-14, hy + 16]]), 'scalp'),
            S(stroke([[-26, hy - 20], [4, hy - 30], [26, hy - 24]], 6, 5), 'gold')]
          : [S(ellipse(0, hy, d.headR, d.headH), 'skin'),
            S(blob([[d.headR * 0.7, hy - 16], [d.headR, hy + 2], [d.headR * 0.7, hy + 30], [d.headR * 0.62, hy + 2]]), 'skin.s'),
            S(ellipse(0, hy + 10, 2.6, 2.2), 'skin.s'),
            ...[[-20, 8], [-24, 2], [-16, 3], [-21, -3], [20, 8], [24, 2], [16, 3], [21, -3]].map(([x, y]) => S(ellipse(x, hy + y, 2.2, 1.6), 'skin.s')),
            S(blob([[-34, hy - 4], [-30, hy - 30], [0, hy - 44], [30, hy - 30], [34, hy - 4], [24, hy - 22], [0, hy - 30], [-24, hy - 22]], { tension: 0.8 }), 'scalp'),
            S(stroke([[-30, hy - 20], [-14, hy - 28], [0, hy - 30], [14, hy - 28], [30, hy - 20]], 5.5, 5.5), 'gold'),
            S(poly([[-5, hy - 30], [0, hy - 40], [5, hy - 30], [0, hy - 26]]), 'sash')];
      // the robe: one strap over the right shoulder, blue sash at the waist, long folds
      const torso = side
        ? [S(blob([[-15, 14], [-16, -T + 18], [-6, -T + 8], [12, -T + 10], [17, -T + 34], [16, 14]]), 'robe'), S(stroke([[-4, -T + 2], [6, -T + 30]], 7, 6), 'robe.s'), S(rrect(-17, -4, 35, 11, 4), 'sash')]
        : [
          S(blob([[-sw + 2, 14], [-sw, -T + 26], [sx(-sw + 2), -T + 2], [sx(-sw + 14), -T + 2], [sx(sw - 8), -T + 24], [sw, -T + 30], [sw - 2, 14]], { tension: 0.6 }), 'robe'),
          S(blob([[sx(-sw + 2), -T + 2], [sx(-sw + 14), -T + 2], [sx(sw - 6), -T + 26], [sx(sw - 14), -T + 30]], { tension: 0.5 }), 'robe.s'),
          S(rrect(-sw - 1, -6, sw * 2 + 2, 12, 5), 'sash'),
          S(rrect(sx(sw * 0.3) - 4, -2, 8, 26, 3), 'sash.s'),
        ];
      const w1 = side ? 26 : 36, y1 = d.hip - 8;
      const skirt = [
        S(blob([[-(side ? 16 : 24), -12], [side ? 16 : 24, -12], [w1, y1], [-w1, y1]], { tension: 0.3 }), 'robe'),
        ...[-0.5, -0.1, 0.35].map((k) => S(stroke([[k * w1 * 0.7, 4], [k * w1 * 1.05, y1 - 2]], 5, 7), 'robe.s')),
        S(rrect(-w1, y1 - 7, w1 * 2, 6, 3), 'gold'),
      ];
      const band = [];
      const armUp = (far) => [...limb(d.armU, 9.5, 8.6, 'skin', { far }), ...band];
      const armLo = (far) => [...limb(d.armL, 8.6, 7.4, 'skin', { far }), S(rrect(-8.5, d.armL - 9, 17, 5, 2.5), 'gold')];
      const sandal = (fill) => (side ? [S(blob([[-8, -4], [12, -3], [18, 3], [-8, 5]], { tension: 0.5 }), fill), S(rrect(-9, 4, 28, 3, 1.5), 'strap'), S(stroke([[-2, -4], [6, 3]], 2, 2), 'strap')]
        : [S(rrect(-8, -5, 16, 10, 5), fill), S(rrect(-9, 4, 18, 3, 1.5), 'strap'), S(stroke([[-6, -2], [6, -2]], 2, 2), 'strap')]);
      return { head, torso, pelvis: skirt, armUR: armUp(false), armUL: armUp(side), armLR: armLo(false), armLL: armLo(side), footR: sandal('skin'), footL: sandal(side ? 'skin.s' : 'skin') };
    },
    // the snakes: each its own spring chain; they stand up and writhe
    chains: (view, d) => {
      const hy = -d.headY;
      const snake = ([x, y, dir, n], i, z) => ({ part: 'head', at: [x, hy + y], dir, n, seg: 7, w1: 12, w2: 4.2, hs: 0.85 + (i % 3) * 0.1, mouth: i % 3 === 1, tongue: i % 2 === 0, fill: 'snake', shade: 'belly', head: 'snake', eye: '#ffd84a', z, wave: { amp: 75, freq: 0.4 + (i % 3) * 0.12, phase: i * 1.3, k: 1.5 }, drag: 0.06, gravity: 0.02 });
      const front = [[-26, -24, -160, 6], [-18, -34, -128, 8], [-6, -40, -104, 5], [8, -40, -76, 7], [20, -34, -50, 8], [28, -24, -20, 6], [-32, -8, 168, 7], [32, -8, 12, 5], [0, -42, -90, 4], [-12, -38, -140, 9], [14, -38, -40, 9]];
      const behind = new Set([1, 4, 9, 10]); // the long ones rise behind the head, the rest curl in front
      if (view === 'back') return front.map((s, i) => snake(s, i, 6.5));
      if (view === 'side') return [[-20, -30, -140, 7], [-6, -40, -110, 5], [8, -40, -80, 6], [-30, -10, 170, 8], [-26, 10, 150, 6], [16, -34, -50, 4], [-14, -36, -120, 9]].map((s, i) => snake(s, i, i === 6 || i === 3 ? 5.7 : i < 3 ? 6.5 : 5.6));
      return front.map((s, i) => snake(s, i, behind.has(i) ? 5.7 : i === 8 ? 6.3 : 6.5));
    },
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 7.5, eyeH: 8.5, iris: 0.6, glow: '#d9ffb8', browFill: 'scalp', shine: '#fff6c0' }), hand: hands('skin', { nails: '#d6a83f' }) };

  const walk = gaitClip('biped', { weight: 0.3, speed: 0.8 });
  const covered = { ik: { armUR: ['head', EYES] }, swaps: { zUp: ['armLR', 'handR'], handR: 'open', eyes: 'closed' } };
  const actions = {
    eyes_covered_walk: { ...walk, keys: walk.keys.map((k) => ({ ...k, ...covered, pose: { ...k.pose, armUR: undefined, armLR: undefined } })) },
    cover_eyes: { dur: 0.5, hold: true, keys: [K(0, {}), K(1, { head: 4 }, covered)] },
    gaze_reveal: { dur: 1.4, hold: true, keys: [K(0, { head: 4 }, covered), K(0.35, { head: 2, armUR: 30, armLR: 60 }, { swaps: { eyes: 'closed', mouth: 'closed' }, fx: { writhe: 0.6 } }), K(0.55, { head: -4, armUR: 12, armLR: 20, torso: -4 }, { swaps: { eyes: 'glow', mouth: 'open' }, fx: { writhe: 1, beam: 1, glow: 1 } }), K(1, { head: -2, armUR: 14, armLR: 22, torso: -3 }, { swaps: { eyes: 'glow', mouth: 'closed' }, fx: { writhe: 1, beam: 1, glow: 1 } })] },
    petrify: { dur: 2.0, hold: true, keys: [K(0, { head: -2 }, { swaps: { eyes: 'glow' }, fx: { beam: 1, writhe: 1, glow: 1, petrify: 0 } }), K(1, { head: -4, torso: -4, armUL: 40, armLL: 50 }, { swaps: { eyes: 'glow', handL: 'open' }, fx: { beam: 1, writhe: 1, glow: 1, petrify: 1 } })] },
    snake_hair_writhe: { dur: 1.5, loop: true, keys: [K(0, { head: -3 }, { fx: { writhe: 1 } }), K(0.5, { head: 3 }, { fx: { writhe: 1 } }), K(1, { head: -3 }, { fx: { writhe: 1 } })] },
    attack: { dur: 0.9, keys: [K(0, {}), K(0.35, { torso: -8, head: -10 }, { swaps: { mouth: 'open', eyes: 'narrow' }, fx: { writhe: 1 } }), K(0.6, { torso: 16, head: 12, armUR: 60, armUL: 60, armLR: 30, armLL: 30 }, { root: [20, 0], swaps: { mouth: 'scream', eyes: 'narrow', handR: 'claw', handL: 'claw' }, fx: { writhe: 1, squash: 0.5 } }), K(1, { torso: 6 }, { root: [14, 0], fx: { writhe: 0.4 } })] },
  };
  actions.signature_ability = actions.gaze_reveal;

  return {
    id: 'medusa', name: 'Medusa', role: 'savior', palette, seed: 31, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'open', handL: 'open' },
    scale: { height: 1.05, ground: 0, shadow: 52 },
    motion: { gait: 'biped', speed: 90, weight: 0.3, smoothness: 1, tics: [], secondary: ['nine snakes writhe on their own'] },
    lore: {
      rule: 'Anything that meets her eyes turns to stone.',
      powers: ['gaze turns anything to stone', 'snakes sense movement for her'],
      weakness: 'her own reflection (a mirror sends the gaze back)',
      limits: ['you must keep your own eyes shut while she looks', 'mirrors reflect her gaze'],
      sounds: ['snake hiss', 'stone crackle', 'a low hum when the eyes glow'],
      tags: ['sight_gaze', 'stone', 'reflection', 'mirror'],
      power_tags: ['sight_gaze', 'stone', 'reflection', 'mirror'],
    },
    card: { rarity: 'legendary', power: 69, pose: 'gaze_reveal' },
    sheetPoses: [['eyes_covered_walk', 'side', 0.3], ['cover_eyes', 'front'], ['gaze_reveal', 'front'], ['petrify', 'side', 1], ['snake_hair_writhe', 'front', 0.4], ['attack', 'side', 0.6], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['defeat', 'front']],
  };
}
