// JERSEY DEVIL (nightmare): our own design from the Pine Barrens folklore. A crouched creature with a long, narrow
// horse-like skull, short horns, glowing red eyes, leathery bat wings, thin legs ending in hooves, a forked tail.
// Perches, shrieks, wing-flap jumps, crawls over roofs. It shrieks once before it strikes. Weakness: fire and daylight.
import { S, ellipse, rrect, blob, stroke, poly, clip, wings, horn, tail } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#5e4238', hide: '#5e4238', top: '#5e4238', bottom: '#4a342c', shoe: '#0f0c0b', wing: '#5a2e2a', horn: '#b8a88a', eye: '#ff3a2a', iris: '#2a0000', mouth: '#1a0a0a', lip: '#2a1a16', nostril: '#120c0a', rim: '#ffb8a0' };
  const rig = biped({
    dims: { hip: 120, torso: 80, shoulder: 26, hipW: 11, neck: 14, headR: 22, headH: 30, headY: 32, armU: 50, armL: 48, legU: 54, legL: 58, limbR: 9, legR: 10 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const horns = side ? [horn([[-6, hy - 26], [-14, hy - 46], [-24, hy - 50]], 'horn', 7)] : [horn([[-10, hy - 26], [-16, hy - 46], [-26, hy - 50]], 'horn', 6), horn([[10, hy - 26], [16, hy - 46], [26, hy - 50]], 'horn', 6)];
      const head = back
        ? [...horns, S(ellipse(0, hy, d.headR, d.headH), 'hide')]
        : side
          ? [...horns, S(ellipse(-2, hy - 6, d.headR, d.headH * 0.8), 'hide'), S(blob([[8, hy - 14], [52, hy + 6], [56, hy + 24], [42, hy + 32], [8, hy + 18]], { tension: 0.4 }), 'hide'), S(ellipse(50, hy + 14, 3, 2.4), 'nostril'), S(poly([[-14, hy - 20], [-24, hy - 36], [-6, hy - 22]]), 'hide')]
          : [...horns, S(blob([[-24, hy - 20], [24, hy - 20], [18, hy + 30], [10, hy + 50], [-10, hy + 50], [-18, hy + 30]], { tension: 0.5 }), 'hide'), S(ellipse(-5, hy + 42, 2.6, 2), 'nostril'), S(ellipse(5, hy + 42, 2.6, 2), 'nostril'), S(poly([[-22, hy - 14], [-34, hy - 30], [-16, hy - 8]]), 'hide'), S(poly([[22, hy - 14], [34, hy - 30], [16, hy - 8]]), 'hide')];
      const torso = side
        ? [S(blob([[-16, 14], [-18, -T + 10], [-4, -T - 2], [12, -T + 4], [18, -T + 30], [14, 14]]), 'hide'), S(blob([[2, -T + 10], [14, -T + 28], [6, -T + 50]]), 'hide.s')]
        : [S(blob([[-sw - 2, 14], [-sw - 4, -T + 12], [-sw + 6, -T], [sw - 6, -T], [sw + 4, -T + 12], [sw + 2, 14]], { tension: 0.6 }), 'hide'), ...[-T + 30, -T + 44, -T + 58].map((y) => S(stroke([[-10, y], [10, y]], 2.4, 2.4), 'hide.s'))];
      const hoof = (fill) => (side ? [S(poly([[-6, -10], [8, -10], [12, 8], [-8, 8]]), fill)] : [S(poly([[-9, -10], [9, -10], [10, 8], [-10, 8]]), fill), S(rrect(-1, -4, 2, 12), 'hide')]);
      return { head, torso, footR: hoof('shoe'), footL: hoof('shoe') };
    },
    extras: (view) => wings(view, { fill: 'wing', at: [0, -66], span: 160, kind: 'bat' }),
    chains: (view) => [tail(view, { fill: 'hide', n: 7, seg: 13, w1: 7, w2: 3, at: [-14, 0], dir: 160, amp: 30, freq: 0.7, head: null })],
  });
  const swaps = { ...face(rig.dims, { eyeX: 11, eyeY: rig.dims.headY + 6, eyeW: 4.5, eyeH: 4, iris: 0.5, white: 'eye', browY: rig.dims.headY + 14, mouthY: rig.dims.headY - 32, browFill: 'hide.s', glow: '#ff3a2a', lid: 'hide.s' }), hand: hands('hide', { nails: '#b8a88a' }) };
  const crouch = { torso: 30, head: -26, legUR: 60, legLR: 100, legUL: 56, legLL: 100, armUR: 40, armLR: 60, armUL: 40, armLL: 60, wingR: 14, wingL: 14 };
  const actions = {
    idle: clip(2.2, [[0, crouch, { root: [0, 34], swaps: { eyes: 'glow' } }], [0.5, { ...crouch, head: -22, wingR: 18, wingL: 18 }, { root: [0, 35], swaps: { eyes: 'glow' } }], [1, crouch, { root: [0, 34], swaps: { eyes: 'glow' } }]], { loop: true }),
    perch: clip(0.8, [[0, {}], [1, crouch, { root: [0, 34], swaps: { eyes: 'glow' } }]], { hold: true }),
    shriek: clip(1.2, [[0, crouch, { root: [0, 34] }], [0.3, { ...crouch, torso: 0, head: -40, wingR: 80, wingL: 80, armUR: 80, armUL: 80 }, { root: [0, 10], swaps: { mouth: 'scream', eyes: 'glow' }, fx: { tremble: 1, shake: 1 } }], [1, { ...crouch, torso: 4, head: -36, wingR: 70, wingL: 70 }, { root: [0, 14], swaps: { mouth: 'scream', eyes: 'glow' }, fx: { tremble: 0.6 } }]], { hold: true }),
    wing_jump: clip(1.0, [[0, crouch, { root: [0, 34] }], [0.4, { ...crouch, wingR: 90, wingL: 90, legUR: 0, legLR: 10, legUL: 0, legLL: 10 }, { root: [60, -160] }], [0.7, { ...crouch, wingR: 0, wingL: 0 }, { root: [120, -120] }], [1, crouch, { root: [160, 34] }]], { hold: true }),
    roof_crawl: clip(1.0, [[0, { ...crouch, torso: 70, armUR: 90, armLR: 10, armUL: 60, armLL: 30 }, { root: [0, 60], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow' } }], [0.5, { ...crouch, torso: 70, armUR: 60, armLR: 30, armUL: 90, armLL: 10 }, { root: [20, 58], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow' } }], [1, { ...crouch, torso: 70, armUR: 90, armLR: 10, armUL: 60, armLL: 30 }, { root: [40, 60], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow' } }]], { loop: true }),
    attack: clip(0.8, [[0, crouch, { root: [0, 34] }], [0.4, { torso: 30, head: -10, wingR: 70, wingL: 70, armUR: 120, armUL: 110, armLR: 10, armLL: 10 }, { root: [70, -40], swaps: { handR: 'claw', handL: 'claw', mouth: 'scream', eyes: 'glow' } }], [1, { ...crouch }, { root: [90, 34] }]]),
  };
  actions.signature_ability = actions.shriek;
  return {
    id: 'jersey_devil', name: 'Jersey Devil', role: 'nightmare', palette, seed: 157, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'closed', brows: 'angry', handR: 'claw', handL: 'claw' },
    scale: { height: 0.95, ground: 0, shadow: 56 },
    motion: { gait: 'biped', speed: 120, weight: 0.4, smoothness: 0.8, tics: [], secondary: ['wings twitch', 'tail whips'] },
    lore: {
      rule: 'It shrieks once before it strikes.', powers: ['flies between rooftops', 'a shriek that shakes the windows'],
      weakness: 'Fire and daylight.', limits: ['flees fire and dawn'], sounds: ['a horse-like shriek', 'wing beats', 'hooves on a roof'],
      tags: ['forest', 'sound', 'fire', 'dawn'], weak_tags: ['fire', 'dawn', 'light'],
    },
    card: { rarity: 'common', power: 55, pose: 'shriek' },
    sheetPoses: [['perch', 'side'], ['shriek', 'front', 0.5], ['wing_jump', 'side', 0.4], ['roof_crawl', 'side'], ['attack', 'side', 0.4], ['move', 'side', 0.2], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['defeat', 'front']],
  };
}
