// DEATH (savior, the Reaper): our own design from the folklore. A tall hooded skeleton in a deep slate robe with a
// frayed hem, bone hands, a scythe with a pale blade and a brass hourglass. Mostly still; glides. Everything is on
// its list, but it only takes those whose sand has run out: "it's not your time", and it flips the hunter's glass.
import { S, ellipse, rrect, blob, stroke, poly, clip, skirt, hood } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#e6e1d2', bone: '#e6e1d2', robe: '#262a34', top: '#262a34', bottom: '#262a34', shoe: '#262a34', eye: '#0b0c10', iris: '#7fd6ff', mouth: '#0b0c10', lip: '#b9b2a2', socket: '#0b0c10', rim: '#d6e4ff' };
  const rig = biped({
    dims: { hip: 150, torso: 96, shoulder: 30, hipW: 11, neck: 6, headR: 27, headH: 32, headY: 32, armU: 58, armL: 56, legU: 72, legL: 70, limbR: 11, legR: 12 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const skull = side
        ? [S(ellipse(2, hy, d.headR * 0.9, d.headH), 'bone'), S(rrect(6, hy + 14, 18, 12, 4), 'bone'), S(ellipse(14, hy - 2, 7, 8), 'socket'), S(poly([[24, hy + 6], [20, hy + 12], [26, hy + 12]]), 'socket'), ...[8, 13, 18].map((x) => S(rrect(x, hy + 20, 3, 6), 'bone.s'))]
        : [S(ellipse(0, hy, d.headR, d.headH), 'bone'), S(rrect(-15, hy + 14, 30, 14, 5), 'bone'), S(ellipse(-11, hy - 2, 8, 9), 'socket'), S(ellipse(11, hy - 2, 8, 9), 'socket'), S(poly([[0, hy + 6], [-4, hy + 14], [4, hy + 14]]), 'socket'), ...[-9, -3, 3, 9].map((x) => S(rrect(x - 1.2, hy + 20, 2.4, 7), 'bone.s'))];
      const head = back ? hood(d, 'back', 'robe') : [...skull, ...hood(d, view, 'robe')];
      const torso = side
        ? [S(blob([[-22, 20], [-24, -T + 8], [-6, -T - 6], [18, -T + 4], [22, -T + 40], [18, 20]]), 'robe'), S(stroke([[0, -T + 6], [6, 16]], 5, 6), 'robe.s')]
        : [S(blob([[-sw - 8, 20], [-sw - 8, -T + 10], [-sw + 6, -T - 6], [sw - 6, -T - 6], [sw + 8, -T + 10], [sw + 8, 20]], { tension: 0.6 }), 'robe'), S(stroke([[0, -T + 10], [0, 18]], 4, 6), 'robe.s')];
      const sleeve = (len, far) => [S(blob([[-12, -2], [12, -2], [16, len], [-14, len]], { tension: 0.4 }), far ? 'robe.s' : 'robe')];
      return { head, torso, armUR: sleeve(d.armU, false), armUL: sleeve(d.armU, side), armLR: [...sleeve(d.armL - 8, false), S(rrect(-5, d.armL - 12, 10, 14, 4), 'bone')], armLL: [...sleeve(d.armL - 8, side), S(rrect(-5, d.armL - 12, 10, 14, 4), 'bone')],
        pelvis: skirt(d, side, 'robe', { w: 40, len: d.hip + 6, folds: 4, flare: 1.15 }), legUR: [], legLR: [], legUL: [], legLL: [], footR: [], footL: [] };
    },
  });
  const swaps = { ...face(rig.dims, { eyeX: 11, eyeW: 3, eyeH: 3, iris: 1, noWhites: true, browY: rig.dims.headY + 14, browFill: 'socket', glow: '#9fe6ff', mouthFill: 'socket', lid: 'socket' }), hand: hands('bone', { size: 0.9 }) };
  // a skull has no lids or brows: blinks and brows draw nothing; eyes are pinpoints in the sockets
  for (const k of Object.keys(swaps.brows)) swaps.brows[k] = {};
  const still = { armUR: 20, armLR: 70, armUL: 10, armLL: 30 };
  const actions = {
    idle: clip(3.4, [[0, still, { root: [0, -6] }], [0.5, { ...still, head: 3 }, { root: [0, -2] }], [1, still, { root: [0, -6] }]], { loop: true }),
    hourglass_check: clip(1.6, [[0, still, { swaps: { holdL: 'hourglass' } }], [0.4, { ...still, armUL: 70, armLL: 80, head: 12 }, { swaps: { holdL: 'hourglass', eyes: 'glow' } }], [1, { ...still, armUL: 72, armLL: 84, head: 14 }, { swaps: { holdL: 'hourglass', eyes: 'glow' } }]], { hold: true }),
    flip_hourglass: clip(1.2, [[0, { ...still, armUL: 72, armLL: 84 }, { swaps: { holdL: 'hourglass' } }], [0.5, { ...still, armUL: 100, armLL: 40, handL: 50 }, { swaps: { holdL: 'hourglass', eyes: 'glow' } }], [0.7, { ...still, armUL: 100, armLL: 40, handL: -50 }, { swaps: { holdL: 'hourglass', eyes: 'glow' }, fx: { glow: 1 } }], [1, { ...still, armUL: 90, armLL: 50 }, { swaps: { holdL: 'hourglass', eyes: 'glow' } }]], { hold: true }),
    scythe_sweep: clip(1.1, [[0, still], [0.4, { torso: -10, armUR: 150, armLR: 30, armUL: 140, armLL: 30 }, { swaps: { eyes: 'glow' } }], [0.7, { torso: 16, armUR: 40, armLR: 10, armUL: 40, armLL: 10 }, { root: [20, 0], swaps: { eyes: 'glow' }, fx: { squash: 0.3 } }], [1, { torso: 10, armUR: 30, armLR: 20 }, { root: [14, 0] }]]),
    point: clip(0.9, [[0, still], [1, { ...still, armUR: 90, armLR: 0, head: -4 }, { swaps: { handR: 'point', eyes: 'glow' } }]], { hold: true }),
  };
  actions.attack = actions.scythe_sweep; actions.signature_ability = actions.flip_hourglass;
  return {
    id: 'death', name: 'Death', role: 'savior', palette, seed: 101, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'grip', handL: 'open', holdR: 'scythe' },
    scale: { height: 1.15, ground: 0, shadow: 50 },
    motion: { gait: 'glide', speed: 55, weight: 0.2, smoothness: 1, tics: [], secondary: ['the robe hem drifts'] },
    lore: {
      rule: 'Everything is on its list.', powers: ['knows when everyone\'s sand runs out', 'flips the hunter\'s hourglass'],
      weakness: 'It only takes those whose time is up: "it\'s not your time".', limits: ['cannot take you before your time'], sounds: ['sand falling', 'a low bell', 'cloth on stone'],
      tags: ['time', 'name'], power_tags: ['time', 'name', 'dawn', 'counting'],
    },
    card: { rarity: 'legendary', power: 70, pose: 'hourglass_check' },
    sheetPoses: [['hourglass_check', 'front'], ['flip_hourglass', 'front', 0.7], ['scythe_sweep', 'side', 0.4], ['scythe_sweep', 'side', 0.7], ['point', 'side'], ['move', 'side', 0.3], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['look_at', 'front'], ['defeat', 'front']],
  };
}
