// KRAMPUS (nightmare): our own design from the Alpine folklore (not a film look). (owner 2026-12-05: scary, readable
// at night) Huge and shaggy: lighter brown-grey fur in heavy clumps, a long rust-red goat face with fangs and a long
// red tongue, big ridged ibex horns sweeping back, glowing eyes, goat legs with black hooves, rusty linked chains
// across the chest with brass bells, a wicker basket on its back, birch switches.
import { S, ellipse, rrect, blob, stroke, poly, clip, horn, shag } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#9a4434', fur: '#6e5e50', fur2: '#8a7864', top: '#6e5e50', bottom: '#6e5e50', shoe: '#141110', horn: '#d8cbb0', chain: '#8a9098', bell: '#d6b04a', wicker: '#9a7a4a', eye: '#ffd24a', iris: '#2a0a0a', mouth: '#1e0606', lip: '#5a2a22', tongue: '#e0384e', fang: '#f2ead8', rim: '#f0dcc0' };
  const rig = biped({
    bulk: 1.5,
    dims: { hip: 146, torso: 96, shoulder: 40, hipW: 14, neck: 6, headR: 28, headH: 36, headY: 36, armU: 60, armL: 58, legU: 64, legL: 70, limbR: 13, legR: 14 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const horns = side
        ? [horn([[-4, hy - 30], [-26, hy - 76], [-66, hy - 104], [-96, hy - 96]], 'horn', 17)]
        : [horn([[-14, hy - 30], [-34, hy - 78], [-58, hy - 110], [-82, hy - 112]], 'horn', 15), horn([[14, hy - 30], [34, hy - 78], [58, hy - 110], [82, hy - 112]], 'horn', 15)];
      const ridges = side
        ? [0.2, 0.38, 0.56, 0.74].map((k) => S(rrect(-12 - k * 70, hy - 52 - k * 50, 9, 3.5, 1.5), 'horn.s'))
        : [-1, 1].flatMap((sx) => [0.25, 0.45, 0.65].map((k) => S(rrect(sx * (18 + k * 46) - 5, hy - 44 - k * 64, 10, 3.5, 1.5), 'horn.s')));
      const ruff = S(shag([[-46, hy - 8], [-30, hy - 26], [30, hy - 26], [46, hy - 8], [42, hy + 46], [0, hy + 66], [-42, hy + 46]], { spike: 12, every: 14, seed: 21 }), 'fur');
      const head = back
        ? [...horns, ruff, S(shag([[-30, hy - 20], [30, hy - 20], [30, hy + 30], [-30, hy + 30]], { spike: 7, seed: 22 }), 'fur.s')]
        : side
          ? [...horns, ...ridges, S(shag([[-44, hy - 14], [-10, hy - 30], [0, hy + 30], [-12, hy + 60], [-44, hy + 40]], { spike: 12, seed: 23 }), 'fur'), S(ellipse(0, hy, d.headR, d.headH), 'skin'),
            S(blob([[10, hy - 4], [44, hy + 18], [40, hy + 40], [14, hy + 36]], { tension: 0.5 }), 'skin'), S(ellipse(42, hy + 20, 5, 4), 'mouth'),
            S(blob([[-6, hy - 16], [22, hy - 14], [24, hy - 6], [-2, hy - 6]], { tension: 0.5 }), 'skin.s'),
            S(shag([[-2, hy + 36], [24, hy + 38], [10, hy + 64]], { spike: 6, every: 10, seed: 24 }), 'fur2')]
          : [...horns, ...ridges, ruff, S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(ellipse(0, hy + 22, 16, 17), 'skin.s'), S(ellipse(-5, hy + 14, 3, 2), 'mouth'), S(ellipse(5, hy + 14, 3, 2), 'mouth'),
            // heavy brow + pointed goat ears + a goat beard
            S(blob([[-28, hy - 14], [-4, hy - 6], [-24, hy]]), 'skin.s'), S(blob([[28, hy - 14], [4, hy - 6], [24, hy]]), 'skin.s'),
            S(poly([[-26, hy - 12], [-58, hy - 26], [-34, hy + 4]]), 'skin'), S(poly([[26, hy - 12], [58, hy - 26], [34, hy + 4]]), 'skin'),
            S(shag([[-14, hy + 38], [14, hy + 38], [0, hy + 72]], { spike: 6, every: 10, seed: 25 }), 'fur2')];
      // linked chain along a path: alternating big links and small side-on links
      const chain = (pts) => {
        const out = [S(stroke(pts, 2, 2), 'chain.s')];
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 9));
          for (let k = 0; k < n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; out.push(k % 2 ? S(rrect(x - 2.5, y - 2.5, 5, 5, 2), 'chain.s') : S(ellipse(x, y, 5.5, 4), 'chain')); }
        }
        return out;
      };
      const bell = (x, y) => [S(ellipse(x, y, 8, 8), 'bell'), S(ellipse(x - 2, y - 3, 2.5, 2), 'bell.h'), S(ellipse(x, y + 6, 2.5, 2), 'bell.s')];
      const torso = side
        ? [S(shag([[-26, 18], [-30, -T + 10], [-8, -T - 8], [22, -T + 4], [30, -T + 44], [20, 18]], { spike: 11, every: 14, seed: 26 }), 'fur'),
          S(shag([[0, -T + 10], [24, -T + 12], [24, -T + 50], [6, -T + 60]], { spike: 7, every: 12, seed: 27 }), 'fur2'),
          ...chain([[-24, -T + 20], [22, -T + 50]]), ...bell(16, -T + 58)]
        : [S(shag([[-sw - 12, 18], [-sw - 14, -T + 10], [-sw + 6, -T - 8], [sw - 6, -T - 8], [sw + 14, -T + 10], [sw + 12, 18]], { spike: 11, every: 14, seed: 28 }), back ? 'fur.s' : 'fur'),
          ...(back ? [] : [S(shag([[-22, -T + 8], [22, -T + 8], [18, -T + 54], [0, -T + 66], [-18, -T + 54]], { spike: 7, every: 12, seed: 29 }), 'fur2'),
            ...chain([[-sw - 6, -T + 22], [0, -T + 44], [sw + 6, -T + 62]]), ...chain([[-sw - 6, -T + 62], [sw + 6, -T + 28]]), ...bell(-12, -T + 54), ...bell(18, -T + 56)])];
      const hoof = (fill) => (side ? [S(poly([[-8, -10], [10, -10], [16, 8], [-10, 8]]), fill), S(rrect(2, -2, 2, 10), 'fur.s')] : [S(poly([[-11, -10], [11, -10], [12, 8], [-12, 8]]), fill), S(rrect(-1, -4, 2, 12), 'fur.s')]);
      const limb = (len, r, far, seed, fill = 'fur') => [S(shag([[-r, 0], [r, 0], [r * 0.85, len], [-r * 0.85, len]], { spike: 6, every: 13, seed }), far ? fill + '.s' : fill)];
      // shaggy goat thighs (big fur clumps), thinner shins
      const thigh = (far) => [S(shag([[-d.legR - 6, -4], [d.legR + 6, -4], [d.legR + 2, d.legU], [-d.legR + 2, d.legU]], { spike: 10, every: 12, seed: 30 }), far ? 'fur.s' : 'fur')];
      return {
        head, torso, footR: hoof('shoe'), footL: hoof('shoe'),
        armUR: limb(d.armU, d.limbR + 3, false, 31), armUL: limb(d.armU, d.limbR + 3, side, 32), armLR: limb(d.armL, d.limbR, false, 33), armLL: limb(d.armL, d.limbR, side, 34),
        legUR: thigh(false), legUL: thigh(side), legLR: limb(d.legL, d.legR * 0.8, false, 35), legLL: limb(d.legL, d.legR * 0.8, side, 36),
        pelvis: [S(shag([[-d.hipW - 16, -16], [d.hipW + 16, -16], [d.hipW + 16, 12], [-d.hipW - 16, 12]], { spike: 9, every: 12, seed: 37 }), 'fur')],
      };
    },
    extras: (view, d, { side, back }) => ({
      basket: { parent: 'torso', pivot: [side ? -26 : 0, -d.torso + 20], z: back ? 5.2 : side ? 3.5 : 3.5, shapes: [S(rrect(side ? -30 : -36, -40, side ? 34 : 72, 96, 10), 'wicker'), ...[-24, -6, 12, 30, 48].map((y) => S(rrect(side ? -30 : -36, y, side ? 34 : 72, 4), 'wicker.s'))] },
    }),
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 6, eyeH: 5, iris: 0.6, browY: rig.dims.headY + 10, mouthY: rig.dims.headY - 30, browFill: 'fur', glow: '#ffcf4a', lid: 'skin.s' }), hand: hands('fur', { nails: '#1a1612', size: 1.3 }) };
  // fanged mouths (front + side); the long tongue hangs past the fangs
  const hy = -rig.dims.headY;
  const fF = (open, tongue) => [S(blob([[-12, hy + 26], [12, hy + 26], [9, hy + 32 + open], [-9, hy + 32 + open]], { tension: 0.5 }), 'mouth'),
    ...[-8, 8].map((x) => S(poly([[x - 2.6, hy + 26], [x + 2.6, hy + 26], [x, hy + 36]]), 'fang')), ...[-4, 4].map((x) => S(poly([[x - 2, hy + 32 + open], [x + 2, hy + 32 + open], [x, hy + 26 + open]]), 'fang')),
    ...(tongue ? [S(stroke([[0, hy + 30], [4, hy + 56], [-6, hy + 78]], 7, 3), 'tongue')] : [])];
  const fS = (open, tongue) => [S(poly([[22, hy + 28], [42, hy + 26], [40, hy + 32 + open], [24, hy + 32 + open]]), 'mouth'), ...[28, 38].map((x) => S(poly([[x - 2.4, hy + 27], [x + 2.4, hy + 27], [x, hy + 36]]), 'fang')),
    ...(tongue ? [S(stroke([[36, hy + 32], [46, hy + 58], [38, hy + 80]], 7, 3), 'tongue')] : [])];
  swaps.mouth = { ...swaps.mouth, closed: { front: fF(0), side: fS(0) }, grin: { front: fF(5), side: fS(5) }, scream: { front: fF(12), side: fS(12) }, tongue: { front: fF(8, true), side: fS(8, true) } };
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
    defaultSwaps: { eyes: 'glow', mouth: 'grin', brows: 'angry', handR: 'grip', handL: 'grip', holdR: 'birch' },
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
