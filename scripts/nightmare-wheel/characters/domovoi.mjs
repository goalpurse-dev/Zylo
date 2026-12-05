// DOMOVOI (savior): our own design from the Slavic folklore. A small old house spirit covered in soft brown fur, a
// long grey beard down to his knees, bushy brows, a red embroidered belt, bare furry feet; lives behind the stove.
// Inside the home every door, floor and flame obeys him. Outside the home he has no power.
import { S, ellipse, rrect, blob, stroke, poly, clip } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#c99a7a', fur: '#7a5a3e', top: '#7a5a3e', bottom: '#7a5a3e', shoe: '#6a4a30', beard: '#bdb8ae', belt: '#b03a2e', stitch: '#e6c35c', eye: '#efe6d6', iris: '#2a1a0a', mouth: '#3a1a14', lip: '#9a6a5a', nose: '#c07a62', rim: '#d6e4ff' };
  const rig = biped({
    dims: { hip: 70, torso: 56, shoulder: 26, hipW: 11, neck: 2, headR: 30, headH: 30, headY: 28, armU: 34, armL: 30, legU: 32, legL: 30, limbR: 10, legR: 11 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const furHead = S(blob([[-36, hy + 6], [-34, hy - 26], [0, hy - 42], [34, hy - 26], [36, hy + 6], [24, hy - 10], [0, hy - 16], [-24, hy - 10]], { tension: 0.7 }), 'fur');
      const head = back
        ? [S(ellipse(0, hy, d.headR + 6, d.headH + 6), 'fur')]
        : side
          ? [S(ellipse(2, hy, d.headR * 0.9, d.headH), 'skin'), S(blob([[-30, hy + 10], [-30, hy - 26], [0, hy - 40], [24, hy - 26], [10, hy - 14], [-10, hy - 6], [-14, hy + 24]], { tension: 0.7 }), 'fur'), S(blob([[-2, hy + 6], [30, hy + 4], [26, hy + 70], [6, hy + 80], [-4, hy + 40]], { tension: 0.6 }), 'beard'), S(ellipse(30, hy + 2, 8, 7), 'nose')]
          : [S(ellipse(0, hy, d.headR, d.headH), 'skin'), furHead, S(blob([[-30, hy + 2], [-26, hy + 50], [-12, hy + 84], [0, hy + 92], [12, hy + 84], [26, hy + 50], [30, hy + 2], [14, hy + 14], [0, hy + 10], [-14, hy + 14]], { tension: 0.6 }), 'beard'), S(stroke([[-6, hy + 30], [-8, hy + 70]], 2, 1), 'beard.s'), S(stroke([[8, hy + 34], [10, hy + 74]], 2, 1), 'beard.s'), S(ellipse(0, hy + 6, 8, 7), 'nose')];
      const torso = side
        ? [S(blob([[-20, 14], [-22, -T + 10], [-8, -T - 2], [12, -T + 2], [20, -T + 24], [18, 14]]), 'fur'), S(rrect(-21, -10, 42, 9, 4), 'belt')]
        : [S(blob([[-sw - 6, 14], [-sw - 6, -T + 10], [-sw + 6, -T - 2], [sw - 6, -T - 2], [sw + 6, -T + 10], [sw + 6, 14]], { tension: 0.6 }), 'fur'), S(rrect(-sw - 6, -10, sw * 2 + 12, 9, 4), 'belt'), ...[-14, -4, 6, 16].map((x) => S(rrect(x, -7, 5, 3, 1), 'stitch'))];
      const paw = (fill) => (side ? [S(blob([[-10, -8], [12, -8], [20, 4], [-10, 6]], { tension: 0.5 }), fill)] : [S(rrect(-12, -8, 24, 14, 7), fill)]);
      return { head, torso, footR: paw('fur'), footL: paw(side ? 'fur.s' : 'fur') };
    },
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeY: rig.dims.headY + 4, eyeW: 5, eyeH: 5.5, iris: 0.8, browY: rig.dims.headY + 12, mouthY: rig.dims.headY - 22, browFill: 'beard', glow: '#ffcf6a', lid: 'skin.s' }), hand: hands('fur', { size: 1.1 }) };
  const actions = {
    idle: clip(2.4, [[0, { armUR: 8, armUL: 8, armLR: 20, armLL: 20 }], [0.5, { armUR: 10, armUL: 10, armLR: 24, armLL: 24, head: 4 }, { root: [0, 1] }], [1, { armUR: 8, armUL: 8, armLR: 20, armLL: 20 }]], { loop: true }),
    appear_from_stove: clip(1.4, [[0, { torso: 30, head: 20 }, { root: [-40, 30], fx: { alpha: 0 } }], [0.5, { torso: 30, head: 10 }, { root: [-20, 10], fx: { alpha: 1 } }], [1, { head: -4 }, { swaps: { eyes: 'glow' } }]], { hold: true }),
    slam_doors: clip(1.0, [[0, {}], [0.4, { armUR: 160, armUL: 160, armLR: 20, armLL: 20, torso: -6 }, { swaps: { eyes: 'glow', brows: 'angry', mouth: 'open', handR: 'open', handL: 'open' } }], [0.6, { armUR: 60, armUL: 60, armLR: 10, armLL: 10, torso: 12 }, { swaps: { eyes: 'glow', brows: 'angry', mouth: 'scream', handR: 'fist', handL: 'fist' }, fx: { squash: 0.6 } }], [1, { armUR: 50, armUL: 50, torso: 8 }, { swaps: { eyes: 'glow', brows: 'angry', handR: 'fist', handL: 'fist' } }]], { hold: true }),
    floor_shift: clip(1.0, [[0, {}], [0.5, { legUR: 40, legLR: 40 }, { root: [0, -8] }], [0.7, {}, { fx: { squash: 0.8 }, swaps: { eyes: 'glow', brows: 'angry' } }], [1, {}, { swaps: { eyes: 'glow', brows: 'angry' } }]], { hold: true }),
    stove_flare: clip(1.2, [[0, {}], [0.5, { armUR: 90, armLR: 0, head: -6 }, { swaps: { handR: 'open', eyes: 'glow' }, fx: { glow: 1 } }], [1, { armUR: 96, armLR: 0, head: -8 }, { swaps: { handR: 'open', eyes: 'glow', mouth: 'grin' }, fx: { glow: 1 } }]], { hold: true }),
  };
  actions.signature_ability = actions.slam_doors;
  return {
    id: 'domovoi', name: 'Domovoi', role: 'savior', palette, seed: 149, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'open', handL: 'open' },
    scale: { height: 0.55, draw: 0.62, ground: 0, shadow: 46 },
    motion: { gait: 'scurry', speed: 140, weight: 0.4, smoothness: 0.85, tics: [], secondary: ['the beard sways'] },
    lore: {
      rule: 'Inside the home every door, floor and flame obeys him.', powers: ['slams every door at once', 'shifts the floor', 'makes the stove flare'],
      weakness: 'Outside the home he has no power.', limits: ['only inside the home'], sounds: ['doors slamming', 'floorboards groaning', 'a grumble behind the stove'],
      tags: ['home', 'threshold', 'fire'], power_tags: ['home', 'threshold', 'fire', 'invitation'],
    },
    card: { rarity: 'common', power: 45, pose: 'slam_doors' },
    sheetPoses: [['appear_from_stove', 'side', 0.6], ['slam_doors', 'front', 0.6], ['floor_shift', 'front', 0.7], ['stove_flare', 'side'], ['move', 'side', 0.45], ['attack', 'side', 0.55], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['defeat', 'front']],
  };
}
