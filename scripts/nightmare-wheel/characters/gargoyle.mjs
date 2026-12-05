// GARGOYLE (savior): our own design from the folklore of church guardians. A crouched stone beast with moss in the
// cracks, small curled horns, pointed ears, a wide fanged mouth that is also a rain spout, stone bat-like wings.
// Frozen by day, cracks awake at night; pours a stream of running water from its mouth; back to stone at dawn.
import { S, ellipse, rrect, blob, stroke, poly, clip, wings, horn, tail } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#7d8486', stone: '#7d8486', top: '#7d8486', bottom: '#6d7476', shoe: '#6d7476', moss: '#5a7a4a', horn: '#5d6466', eye: '#9fe6ff', iris: '#1a3a4a', mouth: '#1e2426', lip: '#5d6466', fang: '#d9dcd6', rim: '#d6e4ff' };
  const rig = biped({
    dims: { hip: 110, torso: 84, shoulder: 34, hipW: 14, neck: 4, headR: 32, headH: 30, headY: 28, armU: 54, armL: 52, legU: 48, legL: 46, limbR: 13, legR: 15 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const horns = side ? [horn([[-6, hy - 24], [-20, hy - 44], [-36, hy - 40]], 'horn', 9)] : [horn([[-16, hy - 24], [-26, hy - 46], [-40, hy - 44]], 'horn', 8), horn([[16, hy - 24], [26, hy - 46], [40, hy - 44]], 'horn', 8)];
      const head = back
        ? [...horns, S(ellipse(0, hy, d.headR, d.headH), 'stone')]
        : side
          ? [...horns, S(ellipse(0, hy, d.headR, d.headH), 'stone'), S(blob([[14, hy], [44, hy + 8], [42, hy + 24], [12, hy + 22]], { tension: 0.4 }), 'stone'), S(poly([[24, hy + 22], [27, hy + 30], [30, hy + 22]]), 'fang'), S(poly([[-8, hy - 16], [-30, hy - 30], [-14, hy - 4]]), 'stone.s')]
          : [...horns, S(poly([[-30, hy - 4], [-52, hy - 22], [-34, hy + 6]]), 'stone'), S(poly([[30, hy - 4], [52, hy - 22], [34, hy + 6]]), 'stone'), S(ellipse(0, hy, d.headR, d.headH), 'stone'), S(ellipse(0, hy + 16, 20, 12), 'stone.s'), S(ellipse(-6, hy + 10, 3, 2.4), 'mouth'), S(ellipse(6, hy + 10, 3, 2.4), 'mouth'), ...[-12, 12].map((x) => S(poly([[x - 3, hy + 22], [x, hy + 32], [x + 3, hy + 22]]), 'fang')), S(blob([[-26, hy - 18], [-14, hy - 26], [-18, hy - 12]]), 'moss')];
      const torso = side
        ? [S(blob([[-22, 16], [-26, -T + 14], [-8, -T - 2], [16, -T + 6], [22, -T + 36], [18, 16]]), 'stone'), S(blob([[-20, -T + 30], [-8, -T + 26], [-12, -T + 44]]), 'moss')]
        : [S(blob([[-sw - 4, 16], [-sw - 8, -T + 14], [-sw + 6, -T - 2], [sw - 6, -T - 2], [sw + 8, -T + 14], [sw + 4, 16]], { tension: 0.6 }), 'stone'), S(blob([[-14, -T + 16], [14, -T + 16], [10, -T + 60], [-10, -T + 60]], { tension: 0.6 }), 'stone.s'), S(stroke([[sw - 10, -T + 10], [sw - 16, -T + 34], [sw - 8, -T + 50]], 2.4, 1), 'stone.s'), S(blob([[-sw, -T + 50], [-sw + 14, -T + 44], [-sw + 8, -T + 62]]), 'moss')];
      const claw = (fill) => (side ? [S(blob([[-10, -10], [16, -10], [26, 4], [-10, 8]], { tension: 0.4 }), fill), ...[14, 20, 25].map((x) => S(poly([[x, 4], [x + 4, 10], [x + 2, 3]]), 'fang'))] : [S(rrect(-14, -10, 28, 18, 8), fill), ...[-8, 0, 8].map((x) => S(poly([[x - 2, 7], [x, 13], [x + 2, 7]]), 'fang'))]);
      return { head, torso, footR: claw('stone'), footL: claw(side ? 'stone.s' : 'stone') };
    },
    extras: (view) => wings(view, { fill: 'stone', at: [0, -70], span: 140, kind: 'stone' }),
    chains: (view) => [tail(view, { fill: 'stone', n: 5, seg: 12, w1: 12, w2: 4, at: [-16, 4], dir: 150, amp: 10, freq: 0.3 })],
  });
  const swaps = { ...face(rig.dims, { eyeX: 13, eyeW: 6, eyeH: 5, iris: 0.8, browY: rig.dims.headY + 10, mouthY: rig.dims.headY - 26, browFill: 'stone.s', glow: '#bff2ff', lid: 'stone.s' }), hand: hands('stone', { nails: '#d9dcd6', size: 1.2 }) };
  const crouch = { torso: 24, head: -18, legUR: 70, legLR: 110, legUL: 66, legLL: 110, armUR: 30, armLR: 50, armUL: 30, armLL: 50, wingR: 10, wingL: 10 };
  const actions = {
    idle: clip(3, [[0, { ...crouch }, { root: [0, 46] }], [0.5, { ...crouch, head: -14, wingR: 14, wingL: 14 }, { root: [0, 47] }], [1, crouch, { root: [0, 46] }]], { loop: true }),
    perch: clip(0.8, [[0, {}], [1, crouch, { root: [0, 46], swaps: { eyes: 'narrow' } }]], { hold: true }),
    crack_awake: clip(1.6, [[0, crouch, { root: [0, 46], fx: { stone: 1 }, swaps: { eyes: 'closed' } }], [0.5, { ...crouch, head: -10 }, { root: [0, 46], fx: { stone: 0.6, tremble: 0.8 }, swaps: { eyes: 'glow' } }], [1, { torso: 4, head: -6, wingR: 60, wingL: 60, armUR: 50, armUL: 50 }, { fx: { stone: 0 }, swaps: { eyes: 'glow', mouth: 'scream' } }]], { hold: true }),
    wing_spread: clip(0.9, [[0, {}], [1, { torso: -4, head: -10, wingR: 70, wingL: 70, armUR: 60, armUL: 60, armLR: 40, armLL: 40 }, { swaps: { eyes: 'glow', mouth: 'grin', handR: 'claw', handL: 'claw' } }]], { hold: true }),
    swoop: clip(1.2, [[0, { wingR: 70, wingL: 70 }, { root: [0, -40] }], [0.5, { torso: 50, wingR: 20, wingL: 20, armUR: 120, armUL: 110, legUR: 50, legUL: 40 }, { root: [120, -120] }], [1, { torso: 20, wingR: 60, wingL: 60 }, { root: [220, 0] }]], { hold: true }),
    water_spout: clip(1.8, [[0, { head: -6 }], [0.3, { head: -2, torso: 8, wingR: 40, wingL: 40 }, { swaps: { mouth: 'scream', eyes: 'glow' } }], [0.4, { head: 0, torso: 10, wingR: 40, wingL: 40 }, { swaps: { mouth: 'scream', eyes: 'glow' }, fx: { beam: 1 } }], [1, { head: 0, torso: 10, wingR: 44, wingL: 44 }, { swaps: { mouth: 'scream', eyes: 'glow' }, fx: { beam: 1 } }]], { hold: true }),
    turn_to_stone: clip(1.4, [[0, {}], [1, crouch, { root: [0, 46], swaps: { eyes: 'closed' }, fx: { stone: 1 } }]], { hold: true }),
    attack: clip(0.8, [[0, {}], [0.35, { torso: -4, armUR: 140, armLR: 40, wingR: 60, wingL: 60 }, { swaps: { handR: 'claw', mouth: 'grin' } }], [0.6, { torso: 26, armUR: 40, armLR: 10, wingR: 30, wingL: 30 }, { root: [26, 0], swaps: { handR: 'claw', mouth: 'scream' } }], [1, { torso: 14 }, { root: [16, 0] }]]),
  };
  actions.signature_ability = actions.water_spout;
  return {
    id: 'gargoyle', name: 'Gargoyle', role: 'savior', palette, seed: 127, rig, swaps, actions, beamColor: '#8fd6ff', beamEffect: 'push',
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'angry', handR: 'claw', handL: 'claw' },
    scale: { height: 0.95, ground: 0, shadow: 60 },
    motion: { gait: 'biped', speed: 90, weight: 0.8, smoothness: 0.7, tics: [], secondary: ['stone grit falls when it moves'] },
    lore: {
      rule: 'It guards its building and pours running water from its mouth.', powers: ['a stream of running water', 'flies on stone wings', 'cannot be hurt while stone'],
      weakness: 'Turns back to stone at dawn.', limits: ['stone by day'], sounds: ['stone cracking', 'wing beats', 'water rushing'],
      tags: ['stone', 'running_water', 'dawn', 'flight'], power_tags: ['stone', 'running_water', 'flight', 'threshold'],
    },
    card: { rarity: 'common', power: 57, pose: 'wing_spread' },
    sheetPoses: [['perch', 'side'], ['crack_awake', 'front', 0.6], ['wing_spread', 'front'], ['swoop', 'side', 0.5], ['water_spout', 'side', 0.6], ['turn_to_stone', 'front'], ['attack', 'side', 0.6], ['move', 'side', 0.2], ['reveal', 'front'], ['hurt', 'front', 0.25], ['victory', 'front'], ['defeat', 'front']],
  };
}
