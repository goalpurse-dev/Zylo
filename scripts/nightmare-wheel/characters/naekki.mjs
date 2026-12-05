// NÄKKI (nightmare, Finnish water spirit): our own design from the folklore. Cold pale-green skin, long dark-green wet
// hair, eyes that shine like a lake surface at night, webbed fingers, kelp strands over bare shoulders, a ragged weed
// wrap. Mostly seen as head + shoulders above the water. Also a pale horse on the shore (the "horse" view).
import { S, ellipse, rrect, blob, stroke, poly, capsule } from '../shapes.js';
import { biped, face, hands } from './biped.mjs';

const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });

function horseView() {
  const P = (parent, pivot, z, shapes) => ({ parent, pivot, z, shapes });
  const leg = (fill, hoof = 'hoof') => [S(capsule(0, 0, 0, 92, 12, 7), fill), S(rrect(-7.5, 92, 15, 11, 3), hoof)];
  return {
    parts: {
      body: P(null, [0, -128], 3, [S(blob([[-70, -18], [-30, -34], [40, -32], [72, -14], [66, 22], [20, 30], [-40, 28], [-74, 14]], { tension: 0.8 }), 'horse'), S(blob([[-60, 16], [0, 26], [60, 18], [30, 30], [-40, 30]]), 'horse.s')]),
      neckH: P('body', [56, -22], 4, [S(blob([[-14, 10], [-4, -50], [14, -64], [24, -52], [18, 14]], { tension: 0.7 }), 'horse')]),
      headH: P('neckH', [12, -58], 5, [S(blob([[-8, -12], [12, -16], [48, 8], [50, 22], [36, 26], [-4, 12]], { tension: 0.7 }), 'horse'), S(ellipse(12, -2, 4, 3.4), 'eye'), S(ellipse(13, -2, 2.2, 2), 'iris', { glow: true }), S(ellipse(44, 18, 3, 2), 'horse.s'), S(poly([[-4, -12], [2, -26], [8, -12]]), 'horse')]),
      legFR: P('body', [44, 18], 4.2, leg('horse')), legBR: P('body', [-50, 16], 4.2, leg('horse')),
      legFL: P('body', [36, 16], 1, leg('horse.s', 'hoof.s')), legBL: P('body', [-58, 14], 1, leg('horse.s', 'hoof.s')),
    },
    sign: {}, slots: {},
    chains: [
      ...[0, 1, 2, 3].map((i) => ({ part: 'neckH', at: [-2 + i * 5, -46 + i * 14], dir: 120, n: 4, seg: 9, w1: 8, w2: 3, fill: 'hair', shade: 'wet', z: 4.5, wave: { amp: 8, freq: 0.3, phase: i }, gravity: 0.4 })),
      { part: 'body', at: [-70, -12], dir: 150, n: 7, seg: 11, w1: 12, w2: 3, fill: 'hair', shade: 'wet', z: 2.9, wave: { amp: 14, freq: 0.35 }, gravity: 0.35 },
    ],
  };
}

export default function build() {
  const palette = { skin: '#b6c8bf', top: '#b6c8bf', hair: '#173326', wet: '#3f6e5a', weed: '#2f4a2c', bottom: '#2f4a2c', shoe: '#9fb3a9', eye: '#2c4b5c', iris: '#e2f6ff', mouth: '#16221f', lip: '#5f7a70', web: '#8fb0a2', horse: '#dfe4dc', hoof: '#4b5550', nail: '#3f5a4c', rim: '#bff0ff' };
  const rig = biped({
    dims: { shoulder: 28, hipW: 11, headR: 33, headH: 40, limbR: 9.5, legR: 11, armU: 50, armL: 48 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-36, hy - 10], [0, hy - 46], [36, hy - 10], [34, hy + 40], [-34, hy + 40]]), 'hair')]
        : side
          ? [S(ellipse(2, hy, d.headR * 0.9, d.headH), 'skin'), S(blob([[26, hy - 2], [32, hy + 8], [26, hy + 10]]), 'skin'),
            S(blob([[-32, hy + 30], [-34, hy - 20], [-6, hy - 44], [24, hy - 34], [28, hy - 22], [4, hy - 26], [-14, hy]]), 'hair'),
            S(stroke([[-22, hy - 30], [-26, hy - 6], [-24, hy + 20]], 3, 1.5), 'wet'),
            S(stroke([[22, hy - 20], [26, hy - 8]], 1.6, 1), 'skin.s')]
          : [S(ellipse(0, hy, d.headR, d.headH), 'skin'),
            S(blob([[d.headR * 0.62, hy - 20], [d.headR, hy], [d.headR * 0.7, hy + 32], [d.headR * 0.56, hy]]), 'skin.s'),
            S(stroke([[0, hy - 2], [2, hy + 10], [-1, hy + 12]], 2.6, 2), 'skin.s'),
            // gill lines on the neck side
            ...[0, 1, 2].map((i) => S(stroke([[-22, hy + 22 + i * 5], [-15, hy + 24 + i * 5]], 1.4, 1), 'skin.s')),
            S(blob([[0, hy - 42], [-26, hy - 36], [-36, hy - 6], [-36, hy + 44], [-26, hy + 34], [-26, hy], [-10, hy - 30], [4, hy - 34], [18, hy - 26], [26, hy + 4], [26, hy + 36], [36, hy + 44], [36, hy - 8], [24, hy - 36]], { tension: 0.8 }), 'hair'),
            S(stroke([[-18, hy - 34], [-28, hy - 10], [-30, hy + 30]], 2.6, 1.2), 'wet'),
            S(stroke([[16, hy - 32], [24, hy - 12], [28, hy + 26]], 2.6, 1.2), 'wet')];
      const torso = side
        ? [S(blob([[-14, 14], [-16, -T + 12], [-4, -T], [12, -T + 6], [16, -T + 34], [14, 14]]), 'skin'), S(blob([[-14, 14], [-16, -T + 12], [-8, -T + 4], [-4, 14]]), 'skin.s')]
        : [S(blob([[-sw + 4, 14], [-sw - 2, -T + 14], [-sw + 6, -T], [sw - 6, -T], [sw + 2, -T + 14], [sw - 4, 14]], { tension: 0.6 }), 'skin'),
          S(blob([[sw * 0.3, 14], [sw * 0.45, -T + 4], [sw - 6, -T], [sw + 2, -T + 14], [sw - 4, 14]], { tension: 0.6 }), 'skin.s'),
          S(stroke([[-10, -T + 26], [-4, -T + 34], [-10, -T + 42]], 1.6, 1), 'skin.s'), S(stroke([[10, -T + 26], [4, -T + 34], [10, -T + 42]], 1.6, 1), 'skin.s')];
      const wrap = [S(blob([[-(side ? 15 : 22), -14], [side ? 15 : 22, -14], [side ? 18 : 26, 30], [side ? 6 : 10, 22], [0, 40], [side ? -8 : -12, 24], [-(side ? 18 : 26), 34]], { tension: 0.4 }), 'weed')];
      return { head, torso, pelvis: wrap, footR: [S(blob([[-9, -4], [12, -3], [16, 5], [-9, 6]]), 'skin')], footL: [S(blob([[-9, -4], [12, -3], [16, 5], [-9, 6]]), side ? 'skin.s' : 'skin')] };
    },
    extras: (view, d, { back }) => ({
      hairBack: { parent: 'head', pivot: [0, 0], z: back ? 6.5 : 2.5, shapes: [S(blob([[-38, -64], [38, -64], [42, 20], [30, 80], [0, 70], [-30, 82], [-42, 20]], { tension: 0.7 }), 'hair')] },
    }),
    // kelp strands over the shoulders + wet hair ends
    chains: (view, d) => {
      const hy = -d.headY;
      const kelp = (part, at, dir, n, i, z, fill = 'weed') => ({ part, at, dir, n, seg: 10, w1: 7, w2: 2, fill, shade: fill === 'hair' ? 'wet' : null, z, wave: { amp: 10, freq: 0.25 + i * 0.04, phase: i }, gravity: 0.4, drag: 0.05 });
      if (view === 'back') return [kelp('head', [-24, hy + 30], 95, 5, 0, 7, 'hair'), kelp('head', [24, hy + 30], 85, 5, 1, 7, 'hair')];
      if (view === 'side') return [kelp('torso', [-4, -d.torso + 2], 100, 5, 0, 4.5), kelp('head', [-20, hy + 30], 100, 5, 1, 5, 'hair')];
      return [kelp('torso', [-22, -d.torso + 4], 95, 6, 0, 4.5), kelp('torso', [18, -d.torso + 2], 85, 5, 1, 4.5), kelp('head', [-31, hy + 36], 92, 4, 2, 6.5, 'hair'), kelp('head', [31, hy + 36], 88, 4, 3, 6.5, 'hair')];
    },
  });
  rig.views.horse = horseView();
  const base = hands('skin', { nails: 'nail', size: 1.1 });
  // webbed fingers: a thin skin between the fingers of open/claw hands
  const web = (shapes, k = 1.1) => [S(blob([[-6 * k, 8 * k], [6 * k, 8 * k], [5 * k, 16 * k], [0, 13 * k], [-5 * k, 16 * k]]), 'web'), ...shapes];
  for (const name of ['open', 'claw']) for (const v of Object.keys(base[name])) base[name][v] = web(base[name][v]);
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 8, eyeH: 7, iris: 0.72, shine: '#ffffff', browFill: 'hair', glow: '#d8f4ff' }), hand: base };

  const rise = (from, to, dur, extra = {}) => ({ dur, hold: true, keys: [K(0, { armUR: 10, armUL: 10, head: 14 }, { root: [0, from], swaps: { eyes: 'narrow' }, fx: { ripple: 1 } }), K(0.7, { armUR: 30, armUL: 30, armLR: 30, armLL: 30, head: 4 }, { root: [0, from + (to - from) * 0.85], swaps: { eyes: 'open' }, fx: { ripple: 1 } }), K(1, { armUR: 24, armUL: 24, armLR: 40, armLL: 40, head: 0 }, { root: [0, to], swaps: { eyes: 'open', ...extra }, fx: { ripple: 0.4 } })] });
  const actions = {
    idle: { dur: 3.6, loop: true, keys: [K(0, { armUR: 20, armUL: 20, armLR: 30, armLL: 30, head: 2 }, { root: [0, 0] }), K(0.5, { armUR: 24, armUL: 22, armLR: 36, armLL: 34, head: -2 }, { root: [0, 4] }), K(1, { armUR: 20, armUL: 20, armLR: 30, armLL: 30, head: 2 }, { root: [0, 0] })] },
    rise_from_water: rise(260, 120, 2.4),
    idle_water: { dur: 3.2, loop: true, keys: [K(0, { armUR: 24, armUL: 24, armLR: 40, armLL: 40, head: 2 }, { root: [0, 120] }), K(0.5, { armUR: 28, armUL: 26, armLR: 46, armLL: 44, head: -3 }, { root: [0, 127] }), K(1, { armUR: 24, armUL: 24, armLR: 40, armLL: 40, head: 2 }, { root: [0, 120] })] },
    sink: { dur: 1.6, hold: true, keys: [K(0, { armUR: 24, armUL: 24 }, { root: [0, 120] }), K(0.4, { armUR: 40, armUL: 40, head: -8 }, { root: [0, 150], swaps: { eyes: 'wide' } }), K(1, { armUR: 160, armUL: 160, head: -12 }, { root: [0, 300], swaps: { eyes: 'closed' }, fx: { ripple: 1 } })] },
    ankle_grab: { dur: 1.0, hold: true, keys: [K(0, { armUR: 20, armUL: 20 }, { root: [0, 120] }), K(0.35, { torso: 30, armUR: 110, armUL: 110, armLR: 10, armLL: 10, head: -10 }, { root: [10, 96], swaps: { eyes: 'wide', mouth: 'open', handR: 'claw', handL: 'claw' }, fx: { splash: 1 } }), K(1, { torso: 40, armUR: 100, armUL: 96, armLR: 20, armLL: 24, head: -6 }, { root: [26, 92], swaps: { eyes: 'wide', mouth: 'grin', handR: 'grip', handL: 'grip' }, fx: { splash: 0 } })] },
    lure_wave: { dur: 1.4, loop: true, keys: [K(0, { armUR: 90, armLR: 10, head: 8 }, { root: [0, 120], swaps: { handR: 'open', mouth: 'smile', eyes: 'narrow' } }), K(0.5, { armUR: 92, armLR: 80, head: 12 }, { root: [0, 122], swaps: { handR: 'open', mouth: 'smile', eyes: 'narrow' } }), K(1, { armUR: 90, armLR: 10, head: 8 }, { root: [0, 120], swaps: { handR: 'open', mouth: 'smile', eyes: 'narrow' } })] },
    horse_form: { dur: 1.2, hold: true, keys: [K(0, {}, { fx: { glitch: 0 } }), K(0.45, { armUR: 40, armUL: 40 }, { fx: { glitch: 1, alpha: 0.4, splash: 1 } }), K(0.55, {}, { view: 'horse', fx: { glitch: 1, alpha: 0.4 } }), K(1, {}, { view: 'horse', fx: { glitch: 0, alpha: 1 } })] },
    horse_walk: { dur: 1.1, loop: true, keys: [K(0, { legFR: -20, legBL: -18, legFL: 20, legBR: 18, neckH: -4, headH: 6 }, { view: 'horse' }), K(0.5, { legFR: 20, legBL: 18, legFL: -20, legBR: -18, neckH: 2, headH: 0 }, { view: 'horse', root: [0, -3] }), K(1, { legFR: -20, legBL: -18, legFL: 20, legBR: 18, neckH: -4, headH: 6 }, { view: 'horse' })] },
    attack: { dur: 0.9, keys: [K(0, {}, { root: [0, 120] }), K(0.4, { torso: 30, armUR: 120, armUL: 120 }, { root: [10, 90], swaps: { eyes: 'wide', mouth: 'scream', handR: 'claw', handL: 'claw' }, fx: { splash: 1 } }), K(1, { torso: 10, armUR: 40, armUL: 40 }, { root: [0, 120] })] },
  };
  actions.signature_ability = actions.ankle_grab;
  actions.reveal = rise(260, 120, 1.4, { mouth: 'open' });

  return {
    id: 'naekki', name: 'Näkki', role: 'nightmare', palette, seed: 41, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'closed', brows: 'angry', handR: 'open', handL: 'open' },
    scale: { height: 1.08, ground: 0, shadow: 54 },
    motion: { gait: 'biped', speed: 50, weight: 0.5, smoothness: 0.8, tics: [], secondary: ['kelp strands', 'wet hair', 'ripples around the body'], water: true },
    lore: {
      rule: 'After sundown it drowns anyone who comes near the water.',
      trigger: 'coming near the lake or the dock edge after dark', home: 'the lake; rises from the water, grabs ankles from the dock edge',
      weakness: 'steel or iron thrown into the water binds it',
      powers: ['rises without a sound', 'grabs ankles from under the dock', 'lures with a wave or a song', 'shows itself as a pale horse on the shore'],
      limits: ['cannot leave the water (except as the horse on the very shore)', 'bound by steel in the water'],
      sounds: ['drip', 'slow ripple', 'a horse snort far off', 'gurgle'],
      tags: ['water', 'iron_steel', 'darkness'],
      weak_tags: ['iron_steel', 'dawn', 'light'],
      bound: 'water', // his rule: he stays in the water (only the horse form walks on land)
    },
    card: { rarity: 'rare', power: 58, pose: 'rise_from_water' },
    sheetPoses: [['rise_from_water', 'front', 1.2], ['ankle_grab', 'side'], ['lure_wave', 'front', 0.5], ['sink', 'front', 0.5], ['horse_walk', 'horse', 0.3], ['horse_form', 'front', 0.45], ['attack', 'side', 0.4], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['stunned', 'front']],
  };
}
