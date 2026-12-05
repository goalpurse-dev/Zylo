// KUCHISAKE-ONNA (nightmare): our own design from the Japanese urban legend. A tall woman in a long belted camel
// coat, straight black hair to the waist, a white face mask; big scissors in one hand. Stands perfectly still far
// away, then is suddenly close. Mask reveal: a stylised huge stitched grin (no gore). Asks "Am I pretty?".
// Weakness: an unexpected answer ("you're average") confuses her; thrown candy makes her stop to pick it up.
import { S, ellipse, rrect, blob, stroke, poly, clip, skirt } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#e9dccb', coat: '#a8865a', top: '#a8865a', bottom: '#2a2830', shoe: '#1a1a1e', hair: '#0e0e12', mask: '#f4f4f0', belt: '#6a4a2a', eye: '#f2ece2', iris: '#1a0a0a', mouth: '#2a0a10', lip: '#c9b8a8', stitch: '#3a1a1a', rim: '#ffe0d0' };
  const rig = biped({
    dims: { hip: 150, torso: 96, shoulder: 27, hipW: 10, neck: 10, headR: 27, headH: 35, headY: 34, armU: 58, armL: 56, legU: 74, legL: 70, limbR: 9, legR: 9.5 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const hairBack = S(blob([[-34, hy + 110], [-34, hy - 20], [0, hy - 44], [34, hy - 20], [34, hy + 110]], { tension: 0.5 }), 'hair');
      const head = back
        ? [hairBack]
        : side
          ? [S(blob([[-30, hy + 110], [-32, hy - 20], [-4, hy - 44], [20, hy - 34], [-6, hy - 20], [-12, hy + 110]], { tension: 0.5 }), 'hair'), S(ellipse(2, hy, d.headR * 0.9, d.headH), 'skin'), S(blob([[-26, hy - 10], [-10, hy - 42], [20, hy - 36], [24, hy - 16], [0, hy - 24]], { tension: 0.6 }), 'hair')]
          : [S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-30, hy - 4], [-26, hy - 32], [0, hy - 42], [26, hy - 32], [30, hy - 4], [20, hy - 20], [0, hy - 24], [-20, hy - 20]], { tension: 0.6 }), 'hair')];
      const torso = side
        ? [S(blob([[-18, 20], [-18, -T + 10], [-6, -T - 2], [12, -T + 2], [20, -T + 30], [18, 20]]), 'coat'), S(rrect(-18, -12, 38, 8, 3), 'belt'), S(blob([[2, -T + 2], [16, -T + 8], [8, -T + 30]]), 'coat.s')]
        : [S(blob([[-sw - 6, 20], [-sw - 6, -T + 10], [-sw + 6, -T - 2], [sw - 6, -T - 2], [sw + 6, -T + 10], [sw + 6, 20]], { tension: 0.6 }), 'coat'), S(rrect(-sw - 6, -12, sw * 2 + 12, 8, 3), 'belt'),
          ...(back ? [] : [S(poly([[-10, -T], [0, -T + 30], [10, -T]]), 'coat.s'), S(stroke([[0, -T + 30], [0, 18]], 2, 2), 'coat.s'), ...[-T + 40, -T + 60].map((y) => S(ellipse(-6, y, 3, 3), 'belt'))])];
      const shoe = (fill) => (side ? [S(blob([[-8, -8], [12, -8], [20, 4], [-8, 6]], { tension: 0.5 }), fill)] : [S(rrect(-9, -8, 18, 14, 6), fill)]);
      return { head, torso, pelvis: skirt(d, side, 'coat', { w: 36, len: d.hip - 40, folds: 2, flare: 1.05 }), footR: shoe('shoe'), footL: shoe('shoe') };
    },
    // the long hair hangs BEHIND the body in the front view (its own layer under the torso)
    extras: (view, d) => (view === 'front' ? { hairBack: { parent: 'head', pivot: [0, 0], z: 0.2, shapes: [S(blob([[-34, -d.headY + 110], [-34, -d.headY - 20], [0, -d.headY - 44], [34, -d.headY - 20], [34, -d.headY + 110]], { tension: 0.5 }), 'hair')] } } : {}),
  });
  const swaps = { ...face(rig.dims, { eyeX: 11, eyeW: 6.5, eyeH: 6, iris: 0.6, browY: rig.dims.headY + 13, mouthY: rig.dims.headY - 24, browFill: 'hair', glow: '#ff4040', lid: 'skin.s' }), hand: hands('skin', {}) };
  // the mask covers the mouth (all mouth shapes become the mask) ... the reveal is a stitched, stylised wide grin
  const my = -rig.dims.headY + 18;
  const maskF = [S(blob([[-24, my - 10], [24, my - 10], [22, my + 14], [0, my + 20], [-22, my + 14]], { tension: 0.5 }), 'mask'), S(stroke([[-24, my - 8], [-30, my - 14]], 1.6, 1.6), 'mask'), S(stroke([[24, my - 8], [30, my - 14]], 1.6, 1.6), 'mask')];
  const maskS = [S(blob([[2, my - 10], [28, my - 8], [28, my + 14], [4, my + 16]], { tension: 0.5 }), 'mask')];
  for (const k of Object.keys(swaps.mouth)) swaps.mouth[k] = { front: maskF, q3: maskF, side: maskS };
  swaps.mouth.grin_reveal = { front: [S(blob([[-34, my - 6], [0, my + 4], [34, my - 6], [26, my + 6], [0, my + 14], [-26, my + 6]], { tension: 0.6 }), 'mouth'), ...[-28, -18, -8, 8, 18, 28].map((x) => S(stroke([[x, my - 6 + Math.abs(x) * 0.1], [x + 1, my + 6]], 1.4, 1.4), 'stitch'))], side: [S(blob([[8, my - 2], [32, my - 8], [30, my + 6], [10, my + 8]], { tension: 0.6 }), 'mouth'), ...[14, 22, 28].map((x) => S(stroke([[x, my - 4], [x, my + 6]], 1.4, 1.4), 'stitch'))] };
  const still = { armUR: 4, armUL: 4, armLR: 8, armLL: 8 };
  const actions = {
    idle: clip(4, [[0, still], [0.5, still], [1, still]], { loop: true }),
    head_tilt: clip(1.0, [[0, still], [0.5, { ...still, head: 26, neck: 10 }, { swaps: { eyes: 'wide' } }], [1, { ...still, head: 28, neck: 12 }, { swaps: { eyes: 'wide' } }]], { hold: true }),
    ask_question: clip(1.6, [[0, still], [0.3, { ...still, head: 14, torso: 8 }, { swaps: { eyes: 'narrow' } }], [1, { ...still, head: 18, torso: 10, armUL: 30, armLL: 90 }, { swaps: { eyes: 'narrow', handL: 'point' } }]], { hold: true }),
    mask_reveal: clip(1.4, [[0, still], [0.4, { ...still, armUL: 140, armLL: 110, head: 6 }, { swaps: { handL: 'grip' } }], [0.6, { ...still, armUL: 60, armLL: 40, head: 0 }, { swaps: { mouth: 'grin_reveal', eyes: 'wide', handL: 'open' } }], [1, { ...still, armUL: 20, armLL: 20, head: -4 }, { swaps: { mouth: 'grin_reveal', eyes: 'glow' }, fx: { tremble: 0.3 } }]], { hold: true }),
    scissor_snip: clip(0.8, [[0, { ...still, armUR: 70, armLR: 30 }, { swaps: { holdR: 'scissors', handR: 'grip' } }], [0.3, { ...still, armUR: 80, armLR: 20, handR: 20 }, { swaps: { holdR: 'scissors', handR: 'grip' } }], [0.6, { ...still, armUR: 70, armLR: 30, handR: -10 }, { swaps: { holdR: 'scissors', handR: 'grip' } }], [1, { ...still, armUR: 80, armLR: 20 }, { swaps: { holdR: 'scissors', handR: 'grip' } }]]),
    attack: clip(0.7, [[0, still], [0.4, { torso: 26, armUR: 110, armLR: 0, head: -6 }, { root: [80, 0], swaps: { holdR: 'scissors', handR: 'grip', eyes: 'glow' }, fx: { glitch: 0.5 } }], [1, { torso: 14, armUR: 70 }, { root: [70, 0], swaps: { holdR: 'scissors', handR: 'grip' } }]]),
    pick_up_candy: clip(1.4, [[0, still], [0.5, { torso: 70, head: 10, armUR: 80, armLR: 10, legLR: 30, legLL: 30 }, { root: [0, 20], swaps: { handR: 'grip', eyes: 'wide' } }], [1, { torso: 66, head: 14, armUR: 80, armLR: 30, legLR: 30, legLL: 30 }, { root: [0, 20], swaps: { handR: 'grip', holdR: 'candy' } }]], { hold: true }),
  };
  actions.signature_ability = actions.mask_reveal;
  return {
    id: 'kuchisake_onna', name: 'Kuchisake-onna', role: 'nightmare', palette, seed: 151, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'angry', handR: 'grip', handL: 'open', holdR: 'scissors' },
    scale: { height: 1.12, ground: 0, shadow: 44 },
    motion: { gait: 'teleport', speed: 0, weight: 0.2, smoothness: 0.5, tics: [{ action: 'head_tilt', every: 6, dur: 0.6 }], secondary: ['hair hangs still'] },
    lore: {
      rule: 'She asks "Am I pretty?" and both yes and no are wrong.', powers: ['appears suddenly close', 'big scissors'],
      weakness: 'An unexpected answer ("you\'re average") confuses her; thrown candy makes her stop to pick it up.', limits: ['must stop for candy'], sounds: ['scissors snipping', 'heels on concrete', 'a muffled question'],
      tags: ['question', 'candy_distraction', 'illusion'], weak_tags: ['question', 'candy_distraction', 'illusion'],
    },
    card: { rarity: 'legendary', power: 65, pose: 'ask_question' },
    sheetPoses: [['head_tilt', 'front'], ['ask_question', 'front'], ['mask_reveal', 'front'], ['scissor_snip', 'side', 0.3], ['attack', 'side', 0.4], ['pick_up_candy', 'side'], ['move', 'front', 0.5], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['defeat', 'front']],
  };
}
