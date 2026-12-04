// KRAMPUS (nightmare): our own design from the Alpine folklore (not a film look). Lanky and shaggy, near-black fur,
// a long rust-red face with a goat muzzle, a pair of thin ridged ibex horns sweeping back, a long red tongue, goat
// legs with black hooves, rusty chains around the chest with brass bells, a wicker basket on its back, birch switches.
import { S, ellipse, rrect, blob, stroke, poly, clip, horn } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#8a3a2c', fur: '#2e2420', top: '#2e2420', bottom: '#2e2420', shoe: '#0f0d0c', horn: '#cbbfa6', chain: '#7a7f86', bell: '#d6b04a', wicker: '#9a7a4a', eye: '#f2d36a', iris: '#2a0a0a', mouth: '#2a0a0a', lip: '#5a2a22', tongue: '#d8344a' };
  const rig = biped({
    dims: { hip: 146, torso: 92, shoulder: 34, hipW: 12, neck: 8, headR: 28, headH: 36, headY: 36, armU: 58, armL: 56, legU: 64, legL: 70, limbR: 12, legR: 13 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const horns = side
        ? [horn([[-4, hy - 30], [-24, hy - 70], [-60, hy - 92], [-80, hy - 84]], 'horn', 11)]
        : [horn([[-14, hy - 30], [-30, hy - 70], [-48, hy - 96], [-62, hy - 98]], 'horn', 10), horn([[14, hy - 30], [30, hy - 70], [48, hy - 96], [62, hy - 98]], 'horn', 10)];
      const ridges = side ? [0.3, 0.5, 0.7].map((k) => S(rrect(-24 - k * 50, hy - 64 - k * 26, 6, 3, 1.5), 'horn.s')) : [];
      const head = back
        ? [...horns, S(ellipse(0, hy, d.headR + 6, d.headH + 6), 'fur')]
        : side
          ? [...horns, ...ridges, S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[10, hy - 4], [40, hy + 18], [36, hy + 38], [14, hy + 34]], { tension: 0.5 }), 'skin'), S(ellipse(38, hy + 20, 5, 4), 'mouth'), S(blob([[-30, hy - 10], [-20, hy + 40], [0, hy + 52], [-34, hy + 30]]), 'fur')]
          : [...horns, S(blob([[-40, hy - 6], [-34, hy + 42], [0, hy + 56], [34, hy + 42], [40, hy - 6]], { tension: 0.7 }), 'fur'), S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(ellipse(0, hy + 22, 15, 16), 'skin.s'), S(ellipse(-5, hy + 16, 3, 2), 'mouth'), S(ellipse(5, hy + 16, 3, 2), 'mouth'),
            S(poly([[-30, hy - 10], [-50, hy - 20], [-34, hy + 2]]), 'skin'), S(poly([[30, hy - 10], [50, hy - 20], [34, hy + 2]]), 'skin')];
      const shag = (x0, x1, y) => S(poly([[x0, y], ...Array.from({ length: 6 }, (_, i) => [x0 + ((x1 - x0) * (i + 0.5)) / 6, y + (i % 2 ? 10 : 2)]), [x1, y], [x1, y - 10], [x0, y - 10]]), 'fur');
      const torso = side
        ? [S(blob([[-22, 18], [-24, -T + 10], [-6, -T - 4], [18, -T + 6], [22, -T + 40], [18, 18]]), 'fur'), S(stroke([[-22, -T + 20], [20, -T + 50]], 5, 5), 'chain'), S(circle_(14, -T + 52, 7), 'bell')]
        : [S(blob([[-sw - 6, 18], [-sw - 8, -T + 12], [-sw + 6, -T - 4], [sw - 6, -T - 4], [sw + 8, -T + 12], [sw + 6, 18]], { tension: 0.6 }), 'fur'), shag(-sw - 6, sw + 6, 22),
          ...(back ? [] : [S(stroke([[-sw - 4, -T + 24], [0, -T + 44], [sw + 4, -T + 60]], 5, 5), 'chain'), S(stroke([[-sw - 4, -T + 60], [sw + 4, -T + 30]], 5, 5), 'chain'), S(circle_(-10, -T + 50, 7), 'bell'), S(circle_(16, -T + 52, 7), 'bell')])];
      const hoof = (fill) => (side ? [S(poly([[-8, -10], [10, -10], [16, 8], [-10, 8]]), fill), S(rrect(2, -2, 2, 10), 'fur')] : [S(poly([[-11, -10], [11, -10], [12, 8], [-12, 8]]), fill), S(rrect(-1, -4, 2, 12), 'fur')]);
      // goat legs: thigh forward, shin back
      return { head, torso, footR: hoof('shoe'), footL: hoof('shoe') };
    },
    extras: (view, d, { side, back }) => ({
      basket: { parent: 'torso', pivot: [side ? -26 : 0, -d.torso + 20], z: back ? 5.2 : side ? 3.5 : 3.5, shapes: [S(rrect(side ? -30 : -36, -40, side ? 34 : 72, 96, 10), 'wicker'), ...[-24, -6, 12, 30, 48].map((y) => S(rrect(side ? -30 : -36, y, side ? 34 : 72, 4), 'wicker.s'))] },
    }),
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 6, eyeH: 5, iris: 0.6, browY: rig.dims.headY + 10, mouthY: rig.dims.headY - 30, browFill: 'fur', glow: '#ffcf4a', lid: 'skin.s' }), hand: hands('fur', { nails: '#1a1612', size: 1.1 }) };
  // the long tongue mouth
  swaps.mouth.tongue = { front: [S(ellipse(0, -rig.dims.headY + 30, 9, 6), 'mouth'), S(stroke([[0, -rig.dims.headY + 30], [4, -rig.dims.headY + 56], [-6, -rig.dims.headY + 76]], 7, 3), 'tongue')], side: [S(ellipse(34, -rig.dims.headY + 34, 6, 5), 'mouth'), S(stroke([[34, -rig.dims.headY + 34], [44, -rig.dims.headY + 60], [36, -rig.dims.headY + 80]], 7, 3), 'tongue')] };
  const goat = { legUR: 30, legLR: 40, legUL: 26, legLL: 40, torso: 10 };
  const actions = {
    idle: clip(2.2, [[0, { ...goat, armUR: 10, armLR: 20 }], [0.5, { ...goat, armUR: 12, armLR: 24, head: 4 }, { root: [0, 3] }], [1, { ...goat, armUR: 10, armLR: 20 }]], { loop: true }),
    chain_rattle: clip(1.0, [[0, goat, { swaps: { holdL: 'chain' } }], [0.25, { ...goat, armUL: 60, armLL: 40 }, { swaps: { holdL: 'chain', mouth: 'grin' }, fx: { tremble: 0.8 } }], [0.5, { ...goat, armUL: 40, armLL: 60 }, { swaps: { holdL: 'chain', mouth: 'grin' }, fx: { tremble: 0.8 } }], [1, { ...goat, armUL: 60, armLL: 40 }, { swaps: { holdL: 'chain', mouth: 'grin' } }]], { hold: true }),
    bell_ring: clip(1.0, [[0, goat, { swaps: { holdR: 'bell' } }], [0.3, { ...goat, armUR: 100, armLR: 20 }, { swaps: { holdR: 'bell', mouth: 'grin' } }], [0.5, { ...goat, armUR: 80, armLR: 30 }, { swaps: { holdR: 'bell' } }], [0.7, { ...goat, armUR: 100, armLR: 20 }, { swaps: { holdR: 'bell' } }], [1, { ...goat, armUR: 90, armLR: 25 }, { swaps: { holdR: 'bell' } }]], { hold: true }),
    tongue_flick: clip(1.0, [[0, goat], [0.3, { ...goat, head: -8 }, { swaps: { mouth: 'tongue', eyes: 'narrow' } }], [0.7, { ...goat, head: -4 }, { swaps: { mouth: 'tongue', eyes: 'narrow' } }], [1, goat, { swaps: { mouth: 'grin' } }]], { hold: true }),
    stuff_in_basket: clip(1.6, [[0, goat], [0.35, { ...goat, torso: 30, armUR: 90, armLR: 20, armUL: 90, armLL: 20 }, { root: [20, 0], swaps: { handR: 'claw', handL: 'claw', mouth: 'tongue' } }], [0.7, { ...goat, torso: -10, armUR: 170, armLR: 60, armUL: 150, armLL: 70 }, { swaps: { handR: 'grip', handL: 'grip', mouth: 'grin' } }], [1, { ...goat, torso: -4, armUR: 160, armLR: 80, armUL: 140, armLL: 80 }, { swaps: { handR: 'grip', handL: 'grip', mouth: 'grin' } }]], { hold: true }),
    roof_leap: clip(1.2, [[0, goat], [0.3, { legUR: 70, legLR: 100, legUL: 60, legLL: 100, torso: 30 }, { root: [0, 30] }], [0.6, { legUR: -20, legLR: 10, legUL: 10, legLL: 30, torso: -6, armUR: 150, armUL: 150 }, { root: [60, -220] }], [1, { ...goat }, { root: [120, -240] }]], { hold: true }),
    attack: clip(0.9, [[0, goat], [0.35, { ...goat, armUR: -30, armLR: 90 }, { swaps: { holdR: 'birch', mouth: 'grin' } }], [0.6, { ...goat, torso: 26, armUR: 130, armLR: 10 }, { root: [26, 0], swaps: { holdR: 'birch', mouth: 'tongue' }, fx: { squash: 0.4 } }], [1, { ...goat, torso: 16, armUR: 80 }, { root: [16, 0], swaps: { holdR: 'birch' } }]]),
  };
  actions.signature_ability = actions.stuff_in_basket;
  return {
    id: 'krampus', name: 'Krampus', role: 'nightmare', palette, seed: 89, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'angry', handR: 'grip', handL: 'grip', holdR: 'birch' },
    scale: { height: 1.2, ground: 0, shadow: 58 },
    motion: { gait: 'biped', speed: 95, weight: 0.85, smoothness: 1, tics: [{ action: 'tongue_flick', every: 6 }], secondary: ['chains sway', 'bells jingle'] },
    lore: {
      rule: 'In December it comes for naughty kids and carries them off in its basket.', powers: ['leaps onto roofs', 'chains and bells announce it'],
      weakness: 'It stops at a threshold the house guards; loud bells or music distract it.', limits: ['cannot cross a guarded threshold'], sounds: ['heavy hooves', 'chains', 'brass bells'],
      tags: ['winter', 'sound', 'threshold'], weak_tags: ['threshold', 'sound', 'music', 'home'],
    },
    card: { rarity: 'legendary', power: 68, pose: 'chain_rattle' },
    sheetPoses: [['chain_rattle', 'front', 0.3], ['bell_ring', 'front', 0.3], ['tongue_flick', 'side', 0.5], ['stuff_in_basket', 'side', 0.7], ['roof_leap', 'side', 0.6], ['attack', 'side', 0.6], ['move', 'side', 0.2], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['defeat', 'front']],
  };
}
const circle_ = (x, y, r) => ellipse(x, y, r, r);
