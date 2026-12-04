// ROUGAROU (nightmare, card name WEREWOLF): our own design from the Louisiana folklore. A tall hunched wolf-man in
// swamp-stained, torn work clothes; grey-brown fur, a long muzzle, tall ears, amber eyes. Stalks upright, drops to
// all fours to sprint. Hunts by scent at night; must count spilled seeds or coins until dawn.
import { S, ellipse, rrect, blob, stroke, poly, clip, tail, ears } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#7a6a58', fur: '#6e5e4c', muzzle: '#b9a68a', nose: '#1d1a18', top: '#5b6648', bottom: '#3d3c46', shoe: '#6e5e4c', eye: '#f2c14e', iris: '#2a1a0a', mouth: '#3a1414', lip: '#2a2420', mud: '#4a4030' };
  const rig = biped({
    dims: { hip: 140, torso: 94, shoulder: 34, hipW: 13, neck: 6, headR: 32, headH: 33, headY: 32, armU: 54, armL: 52, legU: 66, legL: 62, limbR: 12, legR: 13 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw, sx }) => {
      const hy = -d.headY, T = d.torso;
      const ruff = S(blob([[-40, hy + 10], [-30, hy + 44], [0, hy + 54], [30, hy + 44], [40, hy + 10], [20, hy + 30], [-20, hy + 30]], { tension: 0.7 }), 'fur.s');
      const head = back
        ? [ruff, S(ellipse(0, hy, d.headR, d.headH), 'fur'), ...ears(hy - 18, 18, 'fur', 'fur.s', { h: 40 })]
        : side
          ? [ruff, S(ellipse(-2, hy, d.headR * 0.9, d.headH), 'fur'), S(blob([[10, hy - 4], [52, hy + 6], [56, hy + 18], [44, hy + 26], [10, hy + 22]], { tension: 0.5 }), 'muzzle'), S(ellipse(55, hy + 9, 6, 5), 'nose'),
            S(poly([[-12, hy - 22], [-2, hy - 64], [10, hy - 20]]), 'fur'), S(poly([[-6, hy - 24], [-1, hy - 52], [5, hy - 22]]), 'fur.s')]
          : [ruff, S(ellipse(0, hy, d.headR, d.headH), 'fur'), ...ears(hy - 18, 18, 'fur', 'fur.s', { h: 44 }), S(ellipse(0, hy + 16, 18, 16), 'muzzle'), S(ellipse(0, hy + 8, 8, 6), 'nose'), S(blob([[-26, hy - 16], [-8, hy - 10], [-20, hy - 4]]), 'fur.s'), S(blob([[26, hy - 16], [8, hy - 10], [20, hy - 4]]), 'fur.s')];
      const torso = side
        ? [S(blob([[-20, 14], [-22, -T + 12], [-6, -T - 2], [16, -T + 4], [24, -T + 34], [20, 14]]), 'top'), S(blob([[10, -T + 6], [22, -T + 30], [14, -T + 40]]), 'fur'), S(blob([[-18, 0], [0, -14], [8, 8]]), 'mud')]
        : [S(blob([[-sw - 4, 14], [-sw - 6, -T + 14], [-sw + 6, -T], [sw - 6, -T], [sw + 6, -T + 14], [sw + 4, 14]], { tension: 0.6 }), 'top'), S(blob([[-12, -T + 2], [12, -T + 2], [0, -T + 40]]), 'fur'),
          S(blob([[sx(sw * 0.4), 14], [sx(sw - 4), -T + 10], [sx(sw + 6), -T + 14], [sx(sw + 4), 14]], { tension: 0.5 }), 'top.s'), S(blob([[-sw, 4], [-sw + 18, -10], [-sw + 10, 14]]), 'mud'), S(poly([[sw - 14, 14], [sw - 6, 2], [sw - 2, 14]]), 'fur')];
      const shin = (far) => [S(rrect(-11, 0, 22, d.legL * 0.55, 10), far ? 'bottom.s' : 'bottom'), S(rrect(-10, d.legL * 0.45, 20, d.legL * 0.6, 9), far ? 'fur.s' : 'fur'), S(poly([[-11, d.legL * 0.5], [-4, d.legL * 0.42], [4, d.legL * 0.52], [11, d.legL * 0.44], [11, d.legL * 0.56], [-11, d.legL * 0.58]]), far ? 'bottom.s' : 'bottom')];
      const paw = (fill) => (side ? [S(blob([[-10, -8], [14, -8], [28, 2], [24, 8], [-10, 8]], { tension: 0.5 }), fill), ...[16, 22, 27].map((x) => S(poly([[x, 6], [x + 5, 10], [x + 1, 8]]), '#e9e2d2'))] : [S(rrect(-13, -8, 26, 16, 8), fill), ...[-8, 0, 8].map((x) => S(poly([[x - 2, 7], [x, 13], [x + 2, 7]]), '#e9e2d2'))]);
      return { head, torso, legLR: shin(false), legLL: shin(side), footR: paw('fur'), footL: paw(side ? 'fur.s' : 'fur') };
    },
    chains: (view) => [tail(view, { fill: 'fur', n: 5, seg: 14, w1: 16, w2: 6, at: [-18, 2], dir: 140, amp: 22 })],
  });
  const swaps = { ...face(rig.dims, { eyeX: 13, eyeY: rig.dims.headY + 2, eyeW: 6.5, eyeH: 5.5, iris: 0.7, browY: rig.dims.headY + 10, mouthY: rig.dims.headY - 26, browFill: 'fur.s', glow: '#ffcf4a', lid: 'fur.s' }), hand: hands('fur', { nails: '#e9e2d2' }) };
  const hunch = { torso: 16, head: -14, armUR: 10, armUL: 10, armLR: 30, armLL: 30 };
  const actions = {
    idle: clip(2.4, [[0, hunch], [0.5, { ...hunch, torso: 18, head: -10 }, { root: [0, 2] }], [1, hunch]], { loop: true }),
    sniff: clip(1.2, [[0, hunch], [0.3, { ...hunch, head: -28, torso: 10 }], [0.45, { ...hunch, head: -24 }], [0.6, { ...hunch, head: -30 }], [1, { ...hunch, head: -22 }]], { hold: true }),
    ear_twitch: clip(0.6, [[0, hunch], [0.3, { ...hunch, head: -6 }], [1, hunch]]),
    howl: clip(1.6, [[0, hunch], [0.35, { torso: -6, head: -34, armUR: 20, armUL: 20, armLR: 40, armLL: 40 }, { swaps: { mouth: 'scream', eyes: 'narrow' } }], [1, { torso: -8, head: -38, armUR: 24, armUL: 24, armLR: 40, armLL: 40 }, { swaps: { mouth: 'scream', eyes: 'closed' }, fx: { tremble: 0.3 } }]], { hold: true }),
    drop_to_all_fours: clip(0.8, [[0, hunch], [1, { torso: 58, head: -40, armUR: 70, armUL: 64, armLR: 10, armLL: 14, legUR: 50, legLR: 80, legUL: 40, legLL: 70 }, { root: [0, 40], swaps: { handR: 'claw', handL: 'claw', mouth: 'grin' } }]], { hold: true }),
    claw_swipe: clip(0.8, [[0, hunch], [0.35, { torso: 4, armUR: -40, armLR: 90, head: -10 }, { swaps: { handR: 'claw', mouth: 'grin', brows: 'angry' } }], [0.6, { torso: 30, armUR: 120, armLR: 10, head: 6 }, { root: [26, 0], swaps: { handR: 'claw', mouth: 'scream', brows: 'angry' }, fx: { squash: 0.4 } }], [1, { torso: 20, armUR: 60, armLR: 20 }, { root: [16, 0] }]]),
    count: clip(2.0, [[0, { torso: 50, head: 20, armUR: 60, armLR: 30, legUR: 60, legLR: 100, legUL: 50, legLL: 100 }, { root: [0, 60] }], [0.5, { torso: 52, head: 26, armUR: 50, armLR: 40, legUR: 60, legLR: 100, legUL: 50, legLL: 100 }, { root: [0, 60], swaps: { mouth: 'talkB' } }], [1, { torso: 50, head: 20, armUR: 60, armLR: 30, legUR: 60, legLR: 100, legUL: 50, legLL: 100 }, { root: [0, 60], swaps: { mouth: 'talkA' } }]], { loop: true }),
  };
  actions.attack = actions.claw_swipe; actions.signature_ability = actions.howl;
  return {
    id: 'rougarou', name: 'Werewolf', role: 'nightmare', palette, seed: 71, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'claw', handL: 'claw' },
    scale: { height: 1.12, ground: 0, shadow: 58 },
    motion: { gait: 'biped', speed: 110, weight: 0.75, smoothness: 1, tics: [{ action: 'ear_twitch', every: 4 }], secondary: ['tail sways', 'hunched'] },
    lore: {
      rule: 'It hunts by scent at night.', powers: ['follows a scent anywhere', 'drops to all fours to sprint'], weakness: 'It is compelled to count: spill seeds or coins and it must count every one until dawn.',
      limits: ['must stop and count anything spilled', 'dawn ends the hunt'], sounds: ['sniffing', 'a long howl', 'claws on wood'],
      tags: ['scent', 'counting', 'dawn'], weak_tags: ['counting', 'dawn', 'light'],
    },
    card: { rarity: 'rare', power: 63, pose: 'howl' },
    sheetPoses: [['sniff', 'side', 0.5], ['howl', 'front'], ['drop_to_all_fours', 'side'], ['claw_swipe', 'side', 0.6], ['count', 'front', 0.3], ['move', 'side', 0.2], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['defeat', 'front']],
  };
}
