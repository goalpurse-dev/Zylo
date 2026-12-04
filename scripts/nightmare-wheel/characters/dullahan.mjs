// DULLAHAN (nightmare, card name HEADLESS HORSEMAN): our own design from the Irish folklore. A headless rider in a
// long dark-green riding cloak over worn leather, a faint green glow at the neck; he carries his own pale head under
// one arm like a lantern and the head looks around on its own. Where he stops, he calls a name.
// (Phase 2: on foot; the black horse is a later rig.)
import { S, ellipse, rrect, blob, stroke, poly, clip, skirt } from './kit.mjs';
import { biped, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#c9c7b8', cloak: '#1f3a30', top: '#3d3226', bottom: '#2a241e', shoe: '#1a1612', clasp: '#c9b27a', glow: '#8dff9a', gold: '#c9a03e' };
  const rig = biped({
    dims: { hip: 140, torso: 92, shoulder: 32, hipW: 12, neck: 4, headR: 30, headH: 34, headY: 34, armU: 52, armL: 50, legU: 66, legL: 64, limbR: 11, legR: 12 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const T = d.torso;
      // no head: a high collar and a green glow where it should be
      const head = back ? [S(rrect(-22, -18, 44, 20, 8), 'cloak')] : [S(ellipse(0, -4, 18, 7), 'glow', { glow: true, alpha: 0.85 }), S(blob([[-26, 4], [-22, -16], [0, -8], [22, -16], [26, 4]], { tension: 0.5 }), 'cloak')];
      const torso = side
        ? [S(blob([[-26, 20], [-28, -T + 6], [-4, -T - 6], [20, -T + 4], [24, -T + 40], [16, 20]]), 'cloak'), S(rrect(4, -T + 4, 18, T - 10, 6), 'top'), S(rrect(2, -T + 50, 22, 8, 3), 'bottom.s')]
        : [S(blob([[-sw - 10, 18], [-sw - 8, -T + 10], [-sw + 6, -T - 4], [sw - 6, -T - 4], [sw + 8, -T + 10], [sw + 10, 18]], { tension: 0.6 }), back ? 'cloak' : 'top'),
          ...(back ? [] : [S(blob([[-sw - 10, 18], [-sw - 8, -T + 10], [-sw + 2, -T - 4], [-8, -T + 10], [-12, 18]]), 'cloak'), S(blob([[sw + 10, 18], [sw + 8, -T + 10], [sw - 2, -T - 4], [8, -T + 10], [12, 18]]), 'cloak'), S(rrect(-sw + 6, -T + 52, (sw - 6) * 2, 8, 3), 'bottom.s'), S(ellipse(-12, -T + 6, 5, 5), 'clasp'), S(ellipse(12, -T + 6, 5, 5), 'clasp')])];
      const boot = (fill) => (side ? [S(blob([[-10, -26], [10, -26], [12, -6], [26, 2], [24, 8], [-10, 8]], { tension: 0.4 }), fill)] : [S(rrect(-12, -26, 24, 34, 8), fill)]);
      return { head, torso, pelvis: skirt(d, side, 'cloak', { w: 36, len: d.hip - 30, folds: 3 }), footR: boot('shoe'), footL: boot(side ? 'shoe.s' : 'shoe') };
    },
  });
  // no face swaps: the face is in his hand (HELD.own_head), its eyes glow
  const swaps = { hand: hands('top', { size: 1.05 }) };
  const carry = { armUL: 30, armLL: 70 };
  const actions = {
    idle: clip(2.6, [[0, { ...carry }], [0.5, { ...carry, armLL: 74, torso: 2 }, { root: [0, 1] }], [1, { ...carry }]], { loop: true }),
    head_lantern_look: clip(2.0, [[0, carry], [0.3, { armUL: 110, armLL: 40 }], [0.6, { armUL: 116, armLL: 30, torso: -4 }], [1, { armUL: 110, armLL: 40 }]], { hold: true }),
    halt_and_point: clip(1.0, [[0, carry], [0.4, { ...carry, torso: -4, armUR: 90, armLR: 0 }, { swaps: { handR: 'point' } }], [1, { ...carry, torso: -2, armUR: 92, armLR: 0 }, { swaps: { handR: 'point' } }]], { hold: true }),
    call_name: clip(1.6, [[0, carry], [0.4, { armUL: 150, armLL: 10, torso: -6 }, { fx: { glow: 1 } }], [1, { armUL: 150, armLL: 10, torso: -8 }, { fx: { glow: 1, tremble: 0.3 } }]], { hold: true }),
    gallop: clip(0.5, [[0, { legUR: 40, legLR: 20, legUL: -30, legLL: 50, torso: 14, armUR: -30, ...carry }], [0.5, { legUR: -30, legLR: 50, legUL: 40, legLL: 20, torso: 14, armUR: 30, ...carry }, { root: [0, -10] }], [1, { legUR: 40, legLR: 20, legUL: -30, legLL: 50, torso: 14, armUR: -30, ...carry }]], { loop: true }),
    attack: clip(0.9, [[0, carry], [0.4, { ...carry, armUR: -30, armLR: 80, torso: -6 }, { swaps: { handR: 'fist' } }], [0.65, { ...carry, armUR: 120, armLR: 10, torso: 20 }, { root: [24, 0], swaps: { handR: 'fist' }, fx: { squash: 0.4 } }], [1, { ...carry, armUR: 60, torso: 8 }, { root: [14, 0] }]]),
  };
  actions.signature_ability = actions.call_name; actions.run = actions.gallop;
  return {
    id: 'dullahan', name: 'Headless Horseman', role: 'nightmare', palette, seed: 83, rig, swaps, actions,
    defaultSwaps: { handR: 'open', handL: 'grip', holdL: 'own_head' },
    scale: { height: 1.1, ground: 0, shadow: 54 },
    motion: { gait: 'biped', speed: 100, weight: 0.6, smoothness: 1, tics: [], secondary: ['the carried head looks around'] },
    lore: {
      rule: 'Where he stops riding, he calls a name, and that person is taken.', powers: ['rides through the night', 'his head sees everything it is pointed at'],
      weakness: 'He cannot cross running water and he fears gold.', limits: ['stops at running water'], sounds: ['hooves on stone', 'a name called once'],
      tags: ['running_water', 'gold', 'name'], weak_tags: ['running_water', 'gold'],
    },
    card: { rarity: 'rare', power: 64, pose: 'head_lantern_look' },
    sheetPoses: [['head_lantern_look', 'front'], ['halt_and_point', 'side'], ['call_name', 'front'], ['gallop', 'side', 0.2], ['attack', 'side', 0.65], ['move', 'side', 0.2], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['defeat', 'front']],
  };
}
