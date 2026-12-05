// STRIGOI (nightmare, card name VAMPIRE): our own design from Romanian folklore (no cape, no widow's peak). Gaunt,
// grey-pale, wild red hair, sunken cheeks, burial linen shirt under a moth-eaten wool vest, bare grey feet, long
// nails. Drifts, crawls up walls, turns to mist. Cannot enter unless invited, so it tricks you into inviting it.
import { S, ellipse, rrect, blob, stroke, poly, clip, strands } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#cfcabe', hair: '#a8402c', top: '#d2c8b0', vest: '#3a3440', bottom: '#2c2a33', shoe: '#b9b4a8', eye: '#efe6d6', iris: '#c8202a', mouth: '#2a0e12', lip: '#7a5c5c', nail: '#3a3030', rim: '#ffd0d0' };
  const rig = biped({
    dims: { hip: 138, torso: 88, shoulder: 26, hipW: 10, neck: 9, headR: 30, headH: 38, headY: 36, armU: 54, armL: 54, legU: 66, legL: 62, limbR: 8.5, legR: 9.5 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const hairBack = S(blob([[-38, hy + 30], [-40, hy - 20], [-20, hy - 46], [10, hy - 48], [36, hy - 30], [40, hy + 26], [24, hy + 6], [0, hy - 30], [-24, hy + 6]], { tension: 0.7 }), 'hair');
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-38, hy + 40], [-40, hy - 24], [0, hy - 50], [40, hy - 24], [38, hy + 40], [0, hy + 30]], { tension: 0.7 }), 'hair')]
        : side
          ? [S(ellipse(2, hy, d.headR * 0.9, d.headH), 'skin'), S(blob([[10, hy + 14], [26, hy + 4], [24, hy + 20]]), 'skin.s'), S(blob([[-30, hy + 34], [-34, hy - 20], [-10, hy - 46], [20, hy - 40], [10, hy - 24], [-10, hy - 10], [-16, hy + 30]], { tension: 0.7 }), 'hair')]
          : [hairBack, S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-22, hy + 8], [-10, hy + 14], [-20, hy + 24]]), 'skin.s'), S(blob([[22, hy + 8], [10, hy + 14], [20, hy + 24]]), 'skin.s'),
            S(blob([[-30, hy - 10], [-24, hy - 34], [0, hy - 42], [22, hy - 36], [30, hy - 12], [14, hy - 26], [-4, hy - 20], [-18, hy - 28]], { tension: 0.7 }), 'hair')];
      const torso = side
        ? [S(blob([[-14, 14], [-15, -T + 12], [-6, -T], [10, -T + 2], [16, -T + 30], [14, 14]]), 'top'), S(blob([[-15, 10], [-15, -T + 20], [12, -T + 24], [14, 10]]), 'vest')]
        : [S(blob([[-sw - 2, 16], [-sw - 2, -T + 12], [-sw + 6, -T], [sw - 6, -T], [sw + 2, -T + 12], [sw + 2, 16]], { tension: 0.6 }), 'top'),
          ...(back ? [S(rrect(-sw - 2, -T + 12, sw * 2 + 4, T + 2, 6), 'vest')] : [S(blob([[-sw - 2, 14], [-sw - 2, -T + 14], [-8, -T + 6], [-4, 14]]), 'vest'), S(blob([[sw + 2, 14], [sw + 2, -T + 14], [8, -T + 6], [4, 14]]), 'vest'), S(stroke([[-3, -T + 8], [-1, -T + 30]], 2, 1), 'top.s')]),
          S(ellipse(-sw + 4, -T + 40, 3, 4), 'vest.s')];
      const foot = (fill) => (side ? [S(blob([[-8, -6], [12, -6], [22, 4], [-8, 6]], { tension: 0.5 }), fill)] : [S(rrect(-9, -6, 18, 12, 6), fill)]);
      return { head, torso, footR: foot('shoe'), footL: foot(side ? 'shoe.s' : 'shoe') };
    },
    chains: (view, d) => (view === 'back' ? [] : strands('head', view === 'side' ? [[-24, -d.headY + 10, 4, 100], [-30, -d.headY - 6, 3, 120]] : [[-30, -d.headY + 4, 4, 100], [30, -d.headY + 4, 4, 80], [-20, -d.headY - 20, 3, 110]], { fill: 'hair', w1: 9, w2: 3, z: 5.9, amp: 8, gravity: 0.6 })),
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 6, eyeH: 7, iris: 0.5, browY: rig.dims.headY + 12, browFill: 'hair', glow: '#ff4a4a', lid: 'skin.s' }), hand: hands('skin', { nails: '#3a3030', size: 1.1 }) };
  const actions = {
    idle: clip(3, [[0, { torso: 6, head: 8, armUR: 6, armUL: 6, armLR: 20, armLL: 20 }, { root: [0, -3] }], [0.5, { torso: 8, head: 10, armUR: 8, armUL: 8, armLR: 24, armLL: 24 }, { root: [0, 2] }], [1, { torso: 6, head: 8, armUR: 6, armUL: 6, armLR: 20, armLL: 20 }, { root: [0, -3] }]], { loop: true }),
    beckon: clip(1.6, [[0, {}], [0.3, { armUR: 70, armLR: 60, head: 10 }, { swaps: { handR: 'point', mouth: 'smile', eyes: 'narrow' } }], [0.55, { armUR: 70, armLR: 100, head: 12 }, { swaps: { handR: 'grip', mouth: 'smile', eyes: 'narrow' } }], [0.8, { armUR: 70, armLR: 60, head: 10 }, { swaps: { handR: 'point', mouth: 'smile', eyes: 'narrow' } }], [1, { armUR: 70, armLR: 100, head: 12 }, { swaps: { handR: 'grip', mouth: 'grin', eyes: 'glow' } }]], { hold: true }),
    knock_at_window: clip(1.0, [[0, { armUR: 80, armLR: 60 }, { swaps: { handR: 'fist' } }], [0.25, { armUR: 90, armLR: 40 }, { swaps: { handR: 'fist' } }], [0.5, { armUR: 80, armLR: 60 }, { swaps: { handR: 'fist' } }], [0.75, { armUR: 90, armLR: 40 }, { swaps: { handR: 'fist' } }], [1, { armUR: 80, armLR: 60 }, { swaps: { handR: 'fist', mouth: 'smile' } }]], { hold: true }),
    wall_crawl: clip(1.2, [[0, { armUR: 160, armLR: 20, armUL: 120, armLL: 40, legUR: 30, legLR: 60, legUL: 70, legLL: 80, head: -20 }, { rot: -80, root: [0, -40], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow' } }], [0.5, { armUR: 120, armLR: 40, armUL: 160, armLL: 20, legUR: 70, legLR: 80, legUL: 30, legLL: 60, head: -20 }, { rot: -80, root: [0, -70], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow' } }], [1, { armUR: 160, armLR: 20, armUL: 120, armLL: 40, legUR: 30, legLR: 60, legUL: 70, legLL: 80, head: -20 }, { rot: -80, root: [0, -100], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow' } }]], { loop: true }),
    mist_form: clip(1.4, [[0, {}, { fx: { alpha: 1 } }], [0.6, { armUR: 30, armUL: 30 }, { fx: { alpha: 0.4, glitch: 0.2 } }], [1, { armUR: 40, armUL: 40 }, { fx: { alpha: 0.05 } }]], { hold: true }),
    attack: clip(0.8, [[0, {}], [0.35, { torso: -6, armUR: 40, armUL: 40, armLR: 60, armLL: 60 }, { swaps: { handR: 'claw', handL: 'claw', mouth: 'scream', eyes: 'glow' } }], [0.6, { torso: 24, armUR: 110, armUL: 110, armLR: 10, armLL: 10 }, { root: [30, -10], swaps: { handR: 'claw', handL: 'claw', mouth: 'scream', eyes: 'glow' } }], [1, { torso: 14, armUR: 80, armUL: 80 }, { root: [20, 0] }]]),
  };
  actions.signature_ability = actions.beckon;
  return {
    id: 'strigoi', name: 'Vampire', role: 'nightmare', palette, seed: 77, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'closed', brows: 'angry', handR: 'open', handL: 'open' },
    scale: { height: 1.05, ground: 0, shadow: 46 },
    motion: { gait: 'glide', speed: 70, weight: 0.2, smoothness: 1, tics: [], secondary: ['hair drifts'] },
    lore: {
      rule: 'It cannot come in unless it is invited, so it tricks you into inviting it.', powers: ['crawls up walls', 'turns into mist', 'knocks and calls in a voice you know'],
      weakness: 'An invitation can be taken back; garlic; it must count spilled seeds; sunlight.', limits: ['cannot cross a threshold uninvited'], sounds: ['three slow knocks', 'a dry whisper', 'nails on glass'],
      tags: ['invitation', 'threshold', 'counting', 'dawn'], weak_tags: ['invitation', 'threshold', 'counting', 'dawn', 'light'],
    },
    card: { rarity: 'rare', power: 60, pose: 'beckon' },
    sheetPoses: [['beckon', 'front', 0.6], ['knock_at_window', 'side', 0.3], ['wall_crawl', 'side'], ['mist_form', 'front', 0.6], ['attack', 'side', 0.6], ['move', 'side', 0.3], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['defeat', 'front']],
  };
}
