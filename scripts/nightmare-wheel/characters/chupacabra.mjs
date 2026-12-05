// CHUPACABRA (nightmare): our own design from the Latin American folklore. A lean grey-green four-legged creature
// with a row of spines down its back, big glowing red eyes, a narrow snout, long thin legs, skittering fast. It freezes
// completely, then darts. Hunts at night, drawn by the sound and smell of animals. Weakness: bright light, dawn, loud noise.
import { S, ellipse, rrect, blob, poly, clip, tail } from './kit.mjs';
import { quad, quadFace } from './quad.mjs';

export default function build() {
  const palette = { fur: '#6b7a6a', belly: '#8a9682', spine: '#2e3a30', nose: '#1a1a1a', eye: '#ff3030', iris: '#2a0000', mouth: '#2a0a0a', lip: '#4a5448', skin: '#6b7a6a', hair: '#2e3a30', fang: '#e9e2d2', rim: '#d8ffd0' };
  const rig = quad({
    dims: { legH: 96, bodyL: 120, bodyH: 50, legR: 7.5, neckL: 30, headR: 22, headH: 19, headY: 4, w: 18 },
    parts: (view, d, { side, back }) => {
      const hy = -d.headY;
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'fur')]
        : side
          ? [S(ellipse(-4, hy, d.headR, d.headH), 'fur'), S(blob([[8, hy - 4], [40, hy + 6], [38, hy + 14], [8, hy + 14]], { tension: 0.4 }), 'fur'), S(ellipse(39, hy + 8, 3.5, 3), 'nose'), S(poly([[26, hy + 14], [28, hy + 22], [31, hy + 14]]), 'fang'), S(poly([[-14, hy - 12], [-24, hy - 40], [-4, hy - 16]]), 'fur')]
          : [S(ellipse(0, hy, d.headR, d.headH), 'fur'), S(blob([[-9, hy + 2], [9, hy + 2], [5, hy + 22], [-5, hy + 22]], { tension: 0.5 }), 'belly'), S(ellipse(0, hy + 20, 3.5, 3), 'nose'), S(poly([[-18, hy - 10], [-30, hy - 38], [-8, hy - 16]]), 'fur'), S(poly([[18, hy - 10], [30, hy - 38], [8, hy - 16]]), 'fur'), ...[-5, 5].map((x) => S(poly([[x - 2, hy + 22], [x, hy + 30], [x + 2, hy + 22]]), 'fang'))];
      return { head };
    },
    // the spine row along the back (a part on the torso so it flares with the body)
    extras: (view, d, { side, back }) => ({
      spines: { parent: 'torso', pivot: [0, 0], z: side ? 4.1 : back ? 4.6 : 2.9, shapes: side
        ? Array.from({ length: 9 }, (_, i) => { const x = 4 + i * (d.bodyL / 9), h = 14 + Math.sin((i / 8) * Math.PI) * 16; return S(poly([[x - 5, -d.bodyH * 0.42], [x + 2, -d.bodyH * 0.42 - h], [x + 6, -d.bodyH * 0.42]]), 'spine'); })
        : Array.from({ length: 5 }, (_, i) => { const x = -16 + i * 8, h = 16 + (i === 2 ? 10 : i % 2 ? 6 : 0); return S(poly([[x - 4, -d.bodyH * 0.7], [x, -d.bodyH * 0.7 - h], [x + 4, -d.bodyH * 0.7]]), 'spine'); }) },
    }),
    chains: (view) => [tail(view, { fill: 'fur', n: 5, seg: 12, w1: 7, w2: 2, dir: 200, at: [-16, -10], amp: 14, freq: 0.9 })],
  });
  const swaps = { ...quadFace(rig.dims, { eyeX: 9, eyeY: rig.dims.headY + 4, eyeW: 6.5, eyeH: 7, iris: 0.35, white: 'eye', glow: '#ff4040', browFill: 'spine', mouthY: rig.dims.headY - 16, lid: 'fur.s', sideX: 16 }) };
  const low = { torso: 6, head: 10, neck: 14, legUR: 20, legLR: -10, legUL: 20, legLL: -10, armUR: -10, armLR: 30, armUL: -10, armLL: 30 };
  const actions = {
    idle: clip(1.4, [[0, low, { root: [0, 10], swaps: { eyes: 'glow' } }], [0.5, { ...low, head: 14 }, { root: [0, 11], swaps: { eyes: 'glow' } }], [1, low, { root: [0, 10], swaps: { eyes: 'glow' } }]], { loop: true }),
    skitter: { dur: 0.32, loop: true, keys: clip(0.32, [[0, { ...low, armUR: 30, armUL: -30, legUR: -26, legUL: 26 }, { root: [0, 10] }], [0.5, { ...low, armUR: -30, armUL: 30, legUR: 26, legUL: -26 }, { root: [0, 4] }], [1, { ...low, armUR: 30, armUL: -30, legUR: -26, legUL: 26 }, { root: [0, 10] }]]).keys },
    freeze_and_dart: clip(1.4, [[0, low, { root: [0, 10] }], [0.6, { ...low, head: -6 }, { root: [0, 10], swaps: { eyes: 'glow' } }], [0.65, { ...low, armUR: -50, legUR: 40, head: 0 }, { root: [60, 0], swaps: { eyes: 'glow', mouth: 'grin' } }], [1, low, { root: [160, 10], swaps: { eyes: 'glow' } }]], { hold: true }),
    spine_flare: clip(0.8, [[0, low, { root: [0, 10] }], [1, { ...low, torso: -6, head: 20, 'spines.sy': 1.6 }, { root: [0, 4], swaps: { eyes: 'glow', mouth: 'grin', brows: 'angry' }, fx: { tremble: 0.4 } }]], { hold: true }),
    hiss: clip(1.0, [[0, low], [0.3, { ...low, head: -10, neck: 0, 'spines.sy': 1.4 }, { swaps: { mouth: 'scream', eyes: 'glow' }, fx: { tremble: 0.5 } }], [1, { ...low, head: -8 }, { swaps: { mouth: 'grin', eyes: 'glow' } }]], { hold: true }),
    drain_bite: clip(1.0, [[0, low], [0.4, { ...low, neck: 34, head: 26, torso: 10 }, { root: [30, 6], swaps: { mouth: 'scream', eyes: 'glow' } }], [1, { ...low, neck: 30, head: 22, torso: 8 }, { root: [30, 6], swaps: { mouth: 'closed', eyes: 'glow' }, fx: { tremble: 0.3 } }]], { hold: true }),
  };
  actions.move = actions.skitter; actions.run = actions.skitter; actions.signature_ability = actions.freeze_and_dart; actions.grab = actions.drain_bite;
  return {
    id: 'chupacabra', name: 'Chupacabra', role: 'nightmare', palette, seed: 137, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'closed', brows: 'angry' },
    scale: { height: 0.6, draw: 1, ground: 0, shadow: 60 },
    motion: { gait: 'quad', speed: 260, weight: 0.2, smoothness: 0.55, tics: [{ action: 'hiss', every: 5, dur: 0.6 }], secondary: ['spines rise when it is angry'] },
    lore: {
      rule: 'It hunts at night, drawn by the sound and smell of animals.', powers: ['skitters faster than you can turn', 'freezes so still you lose it, then darts'],
      weakness: 'Bright light, dawn and loud noise drive it off.', limits: ['flees bright light'], sounds: ['clicking claws', 'a dry hiss', 'a short shriek'],
      tags: ['scent', 'sound', 'light', 'dawn'], weak_tags: ['light', 'dawn', 'sound', 'fire'],
    },
    card: { rarity: 'common', power: 54, pose: 'spine_flare' },
    sheetPoses: [['skitter', 'side', 0.3], ['freeze_and_dart', 'side', 0.65], ['spine_flare', 'side'], ['hiss', 'front', 0.4], ['drain_bite', 'side'], ['attack', 'side', 0.55], ['reveal', 'front'], ['hurt', 'side', 0.25], ['stunned', 'side'], ['victory', 'side'], ['react_angry', 'front'], ['defeat', 'side']],
  };
}
