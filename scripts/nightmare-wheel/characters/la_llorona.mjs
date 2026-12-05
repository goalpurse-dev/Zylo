// LA LLORONA (nightmare): our own design from the Mexican folklore. A tall woman in a long white soaked gown with a
// torn veil, black hair plastered to her face, hands always dripping. Floats with a rippling hem, drifts slowly,
// then lunges. Her crying sounds far away when she is close and close when she is far. She drags people to water.
import { S, ellipse, rrect, blob, stroke, poly, clip, skirt, strands } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#c9cfcc', gown: '#e6e8e2', top: '#e6e8e2', bottom: '#e6e8e2', shoe: '#c9cfcc', veil: '#d6dcdc', hair: '#141418', eye: '#0e0e12', iris: '#d9e6ec', mouth: '#1a1014', lip: '#8a9494', drip: '#a9d8ff', rim: '#d6ecff' };
  const rig = biped({
    dims: { hip: 146, torso: 90, shoulder: 26, hipW: 10, neck: 8, headR: 28, headH: 36, headY: 34, armU: 56, armL: 54, legU: 70, legL: 66, limbR: 8.5, legR: 9 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const veil = S(blob([[-40, hy + 60], [-38, hy - 20], [-20, hy - 46], [20, hy - 46], [38, hy - 20], [40, hy + 60], [20, hy + 70], [0, hy + 60], [-20, hy + 72]], { tension: 0.6 }), 'veil', { alpha: 0.85 });
      const head = back
        ? [veil, S(ellipse(0, hy, d.headR, d.headH), 'hair')]
        : side
          ? [S(blob([[-30, hy + 60], [-34, hy - 18], [-10, hy - 46], [20, hy - 40], [18, hy + 20], [-14, hy + 70]], { tension: 0.6 }), 'veil', { alpha: 0.85 }), S(ellipse(2, hy, d.headR * 0.9, d.headH), 'skin'), S(blob([[-26, hy + 40], [-28, hy - 20], [0, hy - 40], [20, hy - 30], [6, hy - 10], [-4, hy + 40]], { tension: 0.6 }), 'hair')]
          : [veil, S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-30, hy + 50], [-30, hy - 20], [0, hy - 40], [30, hy - 20], [30, hy + 50], [18, hy + 20], [14, hy - 18], [-14, hy - 18], [-18, hy + 20]], { tension: 0.6 }), 'hair')];
      const torso = side
        ? [S(blob([[-14, 16], [-15, -T + 12], [-6, -T], [10, -T + 2], [16, -T + 30], [14, 16]]), 'gown')]
        : [S(blob([[-sw - 2, 16], [-sw - 2, -T + 12], [-sw + 6, -T], [sw - 6, -T], [sw + 2, -T + 12], [sw + 2, 16]], { tension: 0.6 }), 'gown'), S(blob([[-10, -T + 2], [10, -T + 2], [0, -T + 26]]), 'gown.s')];
      return { head, torso, pelvis: skirt(d, side, 'gown', { w: 40, len: d.hip + 8, folds: 4, flare: 1.25 }), legUR: [], legLR: [], legUL: [], legLL: [], footR: [], footL: [] };
    },
    // the wet hem and the torn veil ends ripple on their own
    chains: (view, d) => [...strands('pelvis', [[-40, d.hip + 2, 3, 100], [-14, d.hip + 6, 3, 90], [14, d.hip + 6, 3, 90], [40, d.hip + 2, 3, 80]], { fill: 'gown', w1: 22, w2: 6, seg: 8, z: 3.1, amp: 18, freq: 0.7, gravity: 0.3 }),
      ...(view !== 'front' ? [] : strands('head', [[-34, -d.headY + 60, 3, 100], [34, -d.headY + 60, 3, 80]], { fill: 'veil', w1: 14, w2: 4, seg: 10, z: 5.9, amp: 14 }))],
  });
  const swaps = { ...face(rig.dims, { eyeX: 11, eyeW: 7, eyeH: 7.5, iris: 0.3, browY: rig.dims.headY + 12, browFill: 'hair', glow: '#cfeaff', lid: 'skin.s', white: 'eye' }), hand: hands('skin', { nails: '#8a9494' }) };
  const drift = { torso: 4, armUR: 14, armUL: 14, armLR: 30, armLL: 30 };
  const actions = {
    idle: clip(3, [[0, drift, { root: [0, -10], fx: { drip: 1 } }], [0.5, { ...drift, head: 6 }, { root: [0, -2], fx: { drip: 1 } }], [1, drift, { root: [0, -10], fx: { drip: 1 } }]], { loop: true }),
    weep_loop: clip(2, [[0, { torso: 14, head: 22, armUR: 120, armLR: 120, armUL: 120, armLL: 120 }, { root: [0, -8], swaps: { eyes: 'closed', mouth: 'open', brows: 'worried' }, fx: { drip: 1, tremble: 0.3 } }], [0.5, { torso: 16, head: 26, armUR: 124, armLR: 124, armUL: 124, armLL: 124 }, { root: [0, -4], swaps: { eyes: 'closed', mouth: 'talkC', brows: 'worried' }, fx: { drip: 1, tremble: 0.4 } }], [1, { torso: 14, head: 22, armUR: 120, armLR: 120, armUL: 120, armLL: 120 }, { root: [0, -8], swaps: { eyes: 'closed', mouth: 'open', brows: 'worried' }, fx: { drip: 1 } }]], { loop: true }),
    drift_closer: clip(2.4, [[0, drift, { root: [0, -10] }], [0.5, { ...drift, armUR: 40, armLR: 20 }, { root: [40, -4] }], [1, { ...drift, armUR: 70, armLR: 10, armUL: 60, armLL: 10 }, { root: [80, -10], swaps: { eyes: 'wide', mouth: 'open' } }]], { hold: true }),
    drag_to_water: clip(1.6, [[0, { armUR: 90, armLR: 10, armUL: 90, armLL: 10 }, { swaps: { handR: 'grip', handL: 'grip', eyes: 'glow', mouth: 'scream' } }], [1, { torso: -20, armUR: 60, armLR: 40, armUL: 60, armLL: 40 }, { root: [-80, 0], swaps: { handR: 'grip', handL: 'grip', eyes: 'glow', mouth: 'open' }, fx: { drip: 1 } }]], { hold: true }),
    attack: clip(0.7, [[0, drift], [0.4, { torso: 30, armUR: 110, armUL: 110, armLR: 0, armLL: 0, head: -10 }, { root: [70, -6], swaps: { handR: 'claw', handL: 'claw', mouth: 'scream', eyes: 'glow' }, fx: { glitch: 0.3 } }], [1, { torso: 20, armUR: 90, armUL: 90 }, { root: [60, 0], swaps: { mouth: 'scream' } }]]),
  };
  actions.signature_ability = actions.weep_loop;
  return {
    id: 'la_llorona', name: 'La Llorona', role: 'nightmare', palette, seed: 97, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'worried', handR: 'open', handL: 'open' },
    scale: { height: 1.08, ground: 0, shadow: 40 },
    motion: { gait: 'float', speed: 60, weight: 0.1, smoothness: 1, tics: [], secondary: ['the hem ripples', 'hands drip'] },
    lore: {
      rule: 'Her crying sounds far away when she is close, and close when she is far. She drags people to the water.', powers: ['drifts without a sound', 'drags you to water'],
      weakness: 'She loses her power far from water; dawn.', limits: ['weak far from water'], sounds: ['distant weeping', 'dripping water'],
      tags: ['water', 'sound', 'dawn'], weak_tags: ['dawn', 'light', 'far_from_water'],
    },
    card: { rarity: 'rare', power: 61, pose: 'weep_loop' },
    sheetPoses: [['weep_loop', 'front', 0.3], ['drift_closer', 'side', 1], ['drag_to_water', 'side', 0.6], ['attack', 'side', 0.5], ['move', 'side', 0.3], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['look_at', 'front'], ['defeat', 'front']],
  };
}
