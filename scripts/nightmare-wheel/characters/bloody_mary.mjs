// BLOODY MARY (nightmare): our own design from the folklore. Pale grey-violet skin, a face cracked like broken glass
// (light glints along the cracks), dark hollow eyes with tiny red pupils, long wet black hair in heavy strands, an old
// faded wine dress with a torn hem that hides her feet. She never walks: she lives in reflections and glitch-hops.
import { S, ellipse, rrect, blob, stroke, poly } from '../shapes.js';
import { biped, face, hands } from './biped.mjs';
import { gaitClip } from '../actions.js';

const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });

/** jagged torn hem along y from x0 to x1 */
function hem(x0, x1, y, teeth, depth, seed = 1) {
  const pts = [];
  for (let i = 0; i <= teeth; i++) {
    const x = x0 + ((x1 - x0) * i) / teeth;
    const j = Math.sin(i * 12.9898 + seed) * 43758.5453;
    const r = j - Math.floor(j);
    pts.push([x, y + (i % 2 ? depth * (0.5 + r * 0.6) : -depth * 0.2 * r)]);
  }
  return pts;
}

const crack = (pts) => [S(stroke(pts, 1.8, 1.2), 'crack'), S(stroke(pts.map(([x, y]) => [x + 1.1, y + 0.8]), 0.9, 0.6), 'glint')];

export default function build() {
  const palette = { skin: '#cfc8cd', hair: '#121116', wet: '#2b3140', top: '#5a2a33', bottom: '#5a2a33', dress: '#5a2a33', lace: '#8f6f6c', shoe: '#cfc8cd', eye: '#1b1216', iris: '#ff3434', mouth: '#2a0d12', lip: '#6b4650', crack: '#4a3540', glint: '#f2f5ff', rim: '#ffd6dc' };
  const rig = biped({
    dims: { shoulder: 25, hipW: 10, headR: 32, headH: 38, headY: 36, limbR: 8.5, legR: 9, armU: 52, armL: 50 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY;
      const T = d.torso;
      let head;
      if (back) head = [S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-34, hy - 20], [0, hy - 44], [34, hy - 20], [36, hy + 30], [-36, hy + 30]]), 'hair')];
      else if (side) {
        head = [
          S(ellipse(2, hy, d.headR * 0.92, d.headH), 'skin'),
          S(blob([[26, hy - 4], [33, hy + 6], [27, hy + 9]]), 'skin'),
          S(blob([[-30, hy - 14], [-8, hy - 42], [22, hy - 38], [30, hy - 22], [6, hy - 26], [-12, hy + 4], [-30, hy + 30]]), 'hair'),
          S(stroke([[14, hy - 36], [8, hy - 24], [4, hy - 6]], 3, 1.5), 'wet'),
          ...crack([[18, hy - 30], [14, hy - 18], [20, hy - 10], [15, hy + 4], [19, hy + 12]]),
        ];
      } else {
        head = [
          S(ellipse(0, hy, d.headR, d.headH), 'skin'),
          S(blob([[d.headR * 0.62, hy - 22], [d.headR, hy], [d.headR * 0.7, hy + 30], [d.headR * 0.55, hy]]), 'skin.s'),
          S(ellipse(0, hy + 11, 2.6, 2), 'skin.s'),
          // the cracks: from the hairline across the left eye to the jaw, a branch over the cheek
          ...crack([[-6, hy - 38], [-10, hy - 26], [-6, hy - 18], [-14, hy - 4], [-10, hy + 6], [-18, hy + 20], [-14, hy + 34]]),
          ...crack([[-10, hy + 6], [-2, hy + 14], [4, hy + 12]]),
          ...crack([[-6, hy - 18], [-24, hy - 20]]),
          // the hair cap, parted in the middle, falling over the cheeks
          S(blob([[0, hy - 40], [-22, hy - 36], [-34, hy - 14], [-36, hy + 30], [-26, hy + 26], [-24, hy - 6], [-12, hy - 28], [0, hy - 32], [12, hy - 28], [24, hy - 6], [26, hy + 26], [36, hy + 30], [34, hy - 14], [22, hy - 36]], { tension: 0.8 }), 'hair'),
          S(stroke([[-16, hy - 34], [-26, hy - 16], [-28, hy + 10]], 2.6, 1.2), 'wet'),
          S(stroke([[14, hy - 34], [22, hy - 22], [26, hy - 2]], 2.4, 1.2), 'wet'),
        ];
      }
      const dressTop = side
        ? [S(blob([[-14, 16], [-15, -T + 12], [-4, -T], [12, -T + 6], [16, -T + 34], [15, 16]]), 'dress'), S(rrect(-6, -T - 2, 18, 8, 4), 'lace')]
        : [
          S(blob([[-sw, 16], [-sw - 2, -T + 14], [-sw + 6, -T], [sw - 6, -T], [sw + 2, -T + 14], [sw, 16]], { tension: 0.6 }), 'dress'),
          S(blob([[sw * 0.3, 16], [sw * 0.45, -T + 4], [sw - 6, -T], [sw + 2, -T + 14], [sw, 16]], { tension: 0.6 }), 'dress.s'),
          ...(back ? [] : [S(blob([[-14, -T - 2], [14, -T - 2], [8, -T + 14], [0, -T + 18], [-8, -T + 14]]), 'lace')]),
        ];
      // the long torn skirt: hip to just above the floor, covers the legs
      const w0 = side ? 16 : 24, w1 = side ? 30 : 46, y1 = d.hip - 6;
      const skirt = [
        S(blob([[-w0, -12], [w0, -12], [w1 * 0.9, y1 * 0.6], ...hem(w1, -w1, y1, 11, 12, 3).map(([x, y]) => [x, y]), [-w1 * 0.9, y1 * 0.6]], { tension: 0.35 }), 'dress'),
        S(blob([[w0 * 0.2, -10], [w0, -12], [w1 * 0.9, y1 * 0.6], ...hem(w1, w1 * 0.25, y1, 4, 12, 5)], { tension: 0.35 }), 'dress.s'),
        S(stroke([[-w1 * 0.4, y1 * 0.3], [-w1 * 0.5, y1 * 0.7]], 2, 1), 'dress.s'),
      ];
      const sleeve = (far) => [S(rrect(-8, 0, 16, d.armL * 0.5, 6), far ? 'dress.s' : 'dress'), S(rrect(-6.5, d.armL * 0.45, 13, d.armL * 0.57, 6), far ? 'skin.s' : 'skin')];
      return {
        head, torso: dressTop, pelvis: skirt,
        armLR: sleeve(false), armLL: sleeve(side),
        legUR: [], legLR: [], legUL: [], legLL: [],
        footR: [S(ellipse(4, 2, 9, 4), 'skin.s')], footL: [S(ellipse(-4, 2, 9, 4), 'skin.s')],
      };
    },
    extras: (view, d, { side, back }) => ({
      // the long back hair: behind the body (front/side), over it (back)
      hairBack: { parent: 'head', pivot: [0, 0], z: back ? 6.5 : 2.5, shapes: [S(blob(side
        ? [[-26, -66], [-6, -78], [10, -70], [-6, 20], [-18, 60], [-34, 70], [-40, 20]]
        : [[-36, -60], [36, -60], [40, 10], [34, 70], [12, 84], [0, 70], [-12, 86], [-34, 70], [-40, 10]], { tension: 0.7 }), 'hair')] },
    }),
    // heavy wet strands over the shoulders and chest: drip-slow sway
    chains: (view, d) => {
      const hy = -d.headY;
      const strand = (x, y, dir, n, w1, i, z) => ({ part: 'head', at: [x, hy + y], dir, n, seg: 12, w1, w2: 2.2, fill: 'hair', shade: i % 2 ? 'wet' : null, z, wave: { amp: 4, freq: 0.2 + i * 0.03, phase: i * 1.7 }, drag: 0.05, gravity: 0.35 });
      if (view === 'back') return [[-26, 4, 8, 14], [-10, 0, 9, 16], [8, 2, 8, 15], [24, 6, 7, 13]].map(([x, y, n, w], i) => strand(x, y, 92, n, w, i, 7));
      if (view === 'side') return [[-18, -6, 8, 14], [-28, 4, 7, 12], [-8, -14, 6, 10]].map(([x, y, n, w], i) => strand(x, y, 100, n, w, i, 5));
      return [[-31, -8, 8, 13], [-24, -2, 6, 9], [30, -8, 7, 13], [23, 0, 5, 8], [-35, 4, 5, 10], [34, 6, 6, 9]].map(([x, y, n, w], i) => strand(x, y, 90 + (x < 0 ? 5 : -5), n, w, i, 6.5));
    },
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 7, eyeH: 7.5, iris: 0.34, irisGlow: true, browFill: 'hair', lid: 'crack' }), hand: hands('skin', { nails: '#2a1a20', size: 1.15 }) };
  swaps.brows = { calm: { front: [], side: [] }, worried: { front: [], side: [] }, angry: { front: [], side: [] }, raised: { front: [], side: [] } };

  const glitch = gaitClip('teleport', { speed: 1 });
  const actions = {
    idle: { dur: 4, loop: true, keys: [K(0, { head: 6, armUR: 4, armUL: 4, armLR: 8, armLL: 8 }), K(0.5, { head: 10, armUR: 6, armUL: 5, armLR: 12, armLL: 10 }), K(1, { head: 6, armUR: 4, armUL: 4, armLR: 8, armLL: 8 })] },
    move: { ...glitch, keys: glitch.keys.map((k) => ({ ...k, pose: { head: 8, armUR: 6, armUL: 6, armLR: 10, armLL: 10 } })) },
    glitch_hop: { dur: 0.6, keys: [K(0, { head: 8 }, { fx: { glitch: 0, alpha: 1 } }), K(0.3, { head: -14, torso: 6 }, { fx: { glitch: 1, alpha: 0.35 } }), K(0.5, { head: 18 }, { fx: { glitch: 0.8, alpha: 1 } }), K(1, { head: 8 }, { fx: { glitch: 0, alpha: 1 } })] },
    signature_ability: null,
    reveal: { dur: 1.4, hold: true, keys: [K(0, { head: 30, torso: 10 }, { fx: { alpha: 0, glitch: 1 } }), K(0.35, { head: 24, torso: 8 }, { fx: { alpha: 0.6, glitch: 0.6 } }), K(0.7, { head: -6, torso: 0 }, { swaps: { eyes: 'wide' }, fx: { alpha: 1, glitch: 0.2 } }), K(1, { head: 4 }, { swaps: { eyes: 'wide', mouth: 'open' }, fx: { alpha: 1, glitch: 0 } })] },
    reach_through_glass: { dur: 1.3, hold: true, keys: [K(0, { armUR: 10 }), K(0.3, { armUR: 70, armLR: 30, torso: 8, head: -6 }, { swaps: { handR: 'claw', eyes: 'wide', mouth: 'open' } }), K(0.75, { armUR: 88, armLR: 0, torso: 14, 'armUR.sy': 1.45, 'armLR.sy': 1.45 }, { swaps: { handR: 'claw', eyes: 'wide', mouth: 'scream' }, fx: { reach: 1 } }), K(1, { armUR: 86, armLR: 4, torso: 14, 'armUR.sy': 1.7, 'armLR.sy': 1.7 }, { swaps: { handR: 'claw', eyes: 'wide', mouth: 'scream' }, fx: { reach: 1 } })] },
    knock_from_inside: { dur: 0.9, loop: true, keys: [K(0, { armUR: 80, armLR: 60 }, { swaps: { handR: 'fist' } }), K(0.3, { armUR: 88, armLR: 20, torso: 4 }, { swaps: { handR: 'fist' }, fx: { knock: 1 } }), K(0.5, { armUR: 80, armLR: 60 }, { swaps: { handR: 'fist' } }), K(0.8, { armUR: 88, armLR: 20, torso: 4 }, { swaps: { handR: 'fist' }, fx: { knock: 1 } }), K(1, { armUR: 80, armLR: 60 }, { swaps: { handR: 'fist' } })] },
    fog_message: { dur: 2.2, hold: true, keys: [K(0, { armUR: 70, armLR: 40 }, { swaps: { handR: 'point' }, fx: { fog: 0 } }), K(0.3, { armUR: 84, armLR: 20 }, { swaps: { handR: 'point' }, fx: { fog: 0.3 } }), K(0.6, { armUR: 76, armLR: 30 }, { swaps: { handR: 'point' }, fx: { fog: 0.7 } }), K(1, { armUR: 20, armLR: 20 }, { swaps: { mouth: 'grin' }, fx: { fog: 1 } })] },
    attack: { dur: 0.9, keys: [K(0, {}), K(0.3, { torso: -6, head: 20, armUR: 30, armUL: 30 }, { swaps: { eyes: 'wide', handR: 'claw', handL: 'claw' }, fx: { glitch: 0.4 } }), K(0.55, { torso: 20, head: -4, armUR: 100, armUL: 100, armLR: 0, armLL: 0 }, { root: [30, 0], swaps: { eyes: 'wide', mouth: 'scream', handR: 'claw', handL: 'claw' }, fx: { squash: 0.6, glitch: 0.8 } }), K(1, { torso: 10, armUR: 60, armUL: 60, armLR: 20, armLL: 20 }, { root: [24, 0], swaps: { eyes: 'wide', mouth: 'open', handR: 'claw', handL: 'claw' } })] },
    victory: { dur: 1.4, hold: true, keys: [K(0, {}), K(0.5, { head: 24, torso: -4 }, { swaps: { mouth: 'grin', eyes: 'narrow' } }), K(1, { head: 30, torso: -2 }, { swaps: { mouth: 'grin', eyes: 'narrow' }, fx: { glitch: 0.2 } })] },
    scream: { dur: 1.0, hold: true, keys: [K(0, {}), K(0.3, { head: -20, torso: -8, armUR: 40, armUL: 40, armLR: 30, armLL: 30 }, { swaps: { eyes: 'wide', mouth: 'scream', handR: 'claw', handL: 'claw' }, fx: { tremble: 1, glitch: 0.6 } }), K(1, { head: -16, torso: -6, armUR: 36, armUL: 36, armLR: 30, armLL: 30 }, { swaps: { eyes: 'wide', mouth: 'scream', handR: 'claw', handL: 'claw' }, fx: { tremble: 1, glitch: 0.3 } })] },
    head_tilt: { dur: 1.2, hold: true, keys: [K(0, { head: 6 }), K(0.6, { head: 34 }, { swaps: { eyes: 'wide' } }), K(1, { head: 30 }, { swaps: { eyes: 'wide' } })] },
  };
  actions.signature_ability = actions.glitch_hop;

  return {
    id: 'bloody_mary', name: 'Bloody Mary', role: 'nightmare', palette, seed: 23, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', handR: 'open', handL: 'open' },
    scale: { height: 1.06, ground: 0, shadow: 50 },
    motion: { gait: 'teleport', speed: 0, weight: 0.1, smoothness: 0.35, tics: [{ action: 'head_tilt', every: 5, dur: 0.5 }], secondary: ['wet hair strands', 'glitch flicker'] },
    lore: {
      rule: 'Say her name three times in the dark, in front of a mirror, and she comes.',
      trigger: 'her name said three times in the dark', home: 'only inside reflective surfaces: mirrors, dark windows, a dark TV, a phone screen',
      weakness: 'no reflections: covered or broken mirrors, lights on',
      powers: ['glitch-hops from reflection to reflection, closer each time', 'reaches out of the glass', 'knocks from inside', 'writes in the fog on the glass'],
      limits: ['never walks', 'cannot leave the glass except an arm', 'gone when the light is on or the glass is covered'],
      sounds: ['glass creak', 'wet drip', 'whisper of her own name', 'knock from inside the mirror'],
      tags: ['reflection', 'mirror', 'darkness', 'name'],
      weak_tags: ['reflection', 'mirror', 'light', 'sight_gaze'],
      bound: 'glass', // her rule: she only exists inside reflections
    },
    card: { rarity: 'legendary', power: 66, pose: 'reveal' },
    sheetPoses: [['reveal', 'front'], ['glitch_hop', 'front', 0.3], ['reach_through_glass', 'front'], ['knock_from_inside', 'side', 0.25], ['fog_message', 'front', 0.6], ['attack', 'side', 0.55], ['grab', 'side'], ['hurt', 'front', 0.25], ['scream', 'front'], ['victory', 'front'], ['head_tilt', 'front'], ['stunned', 'front']],
  };
}
