// ROUGAROU (nightmare, card name WEREWOLF): our own design from the Louisiana folklore. (owner 2026-12-05: scary, not
// cute) A huge hunched wolf-man, no shirt: a deep shaggy chest, long heavy arms with hooked claws, torn swamp-stained
// trousers, a long snarling muzzle, swept-back ears, amber glowing eyes. Mid grey-brown fur with a pale chest so it reads
// at night. Stalks upright, drops to all fours to sprint. Hunts by scent; must count spilled seeds or coins until dawn.
import { S, ellipse, rrect, blob, stroke, poly, clip, tail, ears, shag } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#8a7a66', fur: '#8a7a66', chest: '#b7a68c', muzzle: '#b7a68c', nose: '#141210', top: '#8a7a66', bottom: '#46505a', shoe: '#8a7a66', eye: '#ffc93a', iris: '#2a1200', mouth: '#2a0a0a', lip: '#3a2a22', fang: '#f2ead8', gum: '#7a2a2a', mud: '#5a4a34', rim: '#f0dcc0' };
  const rig = biped({
    bulk: 1.55,
    dims: { hip: 132, torso: 100, shoulder: 42, hipW: 14, neck: 4, headR: 31, headH: 30, headY: 30, armU: 64, armL: 62, legU: 60, legL: 60, limbR: 14, legR: 14 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw, sx }) => {
      const hy = -d.headY, T = d.torso;
      const mane = S(shag([[-44, hy + 4], [-26, hy - 20], [26, hy - 20], [44, hy + 4], [36, hy + 52], [0, hy + 64], [-36, hy + 52]], { spike: 11, every: 14, seed: 3 }), 'fur.s');
      const earsF = ears(hy - 16, 20, 'fur', 'gum', { h: 46, w: 15, tilt: 14 });
      const head = back
        ? [mane, S(shag([[-31, hy - 14], [31, hy - 14], [31, hy + 26], [-31, hy + 26]], { spike: 6, seed: 4 }), 'fur'), ...earsF]
        : side
          ? [S(shag([[-40, hy - 6], [-14, hy - 26], [6, hy - 22], [0, hy + 30], [-34, hy + 50]], { spike: 11, seed: 5 }), 'fur.s'), S(ellipse(-2, hy, d.headR * 0.92, d.headH), 'fur'),
            // the long muzzle, nose up front
            S(blob([[8, hy - 8], [58, hy + 2], [66, hy + 14], [56, hy + 24], [10, hy + 24]], { tension: 0.45 }), 'muzzle'), S(ellipse(64, hy + 7, 7, 6), 'nose'),
            S(poly([[-18, hy - 18], [-14, hy - 70], [8, hy - 22]]), 'fur'), S(poly([[-12, hy - 22], [-11, hy - 56], [2, hy - 22]]), 'gum'),
            S(blob([[-4, hy - 12], [22, hy - 16], [26, hy - 8], [2, hy - 6]], { tension: 0.5 }), 'fur.s')]
          : [mane, ...earsF, S(shag([[-31, hy - 18], [31, hy - 18], [33, hy + 18], [-33, hy + 18]], { spike: 6, seed: 6 }), 'fur'),
            S(blob([[-20, hy + 4], [20, hy + 4], [16, hy + 34], [0, hy + 40], [-16, hy + 34]], { tension: 0.6 }), 'muzzle'), S(ellipse(0, hy + 10, 9, 6.5), 'nose'),
            // heavy brow ridge
            S(blob([[-30, hy - 16], [-6, hy - 8], [-26, hy - 2]]), 'fur.s'), S(blob([[30, hy - 16], [6, hy - 8], [26, hy - 2]]), 'fur.s')];
      // the big shaggy chest (no shirt) narrowing to the waist, a pale chest tuft
      const torso = side
        ? [S(shag([[-24, 14], [-30, -T + 18], [-10, -T - 8], [22, -T + 2], [34, -T + 40], [22, 14]], { spike: 9, seed: 7 }), 'fur'), S(blob([[14, -T + 8], [32, -T + 40], [18, -T + 64], [8, -T + 30]], { tension: 0.6 }), 'chest')]
        : [S(shag([[-sw - 10, -T + 4], [-sw + 10, -T - 10], [sw - 10, -T - 10], [sw + 10, -T + 4], [sw - 4, -T + 50], [sw * 0.55, 14], [-sw * 0.55, 14], [-sw + 4, -T + 50]], { spike: 9, every: 15, seed: 8 }), back ? 'fur.s' : 'fur'),
          ...(back ? [S(stroke([[0, -T], [0, 0]], 6, 4), 'fur.s')] : [S(shag([[-24, -T + 6], [24, -T + 6], [18, -T + 54], [0, -T + 70], [-18, -T + 54]], { spike: 6, every: 12, seed: 9 }), 'chest'), S(stroke([[-16, -T + 28], [-4, -T + 34]], 3, 2), 'fur.s'), S(stroke([[16, -T + 28], [4, -T + 34]], 3, 2), 'fur.s')])];
      // torn trousers: ragged hem halfway down the shin, fur below
      const tornHem = (len, far) => S(poly([[-15, 0], [15, 0], [15, len * 0.5], [9, len * 0.62], [4, len * 0.48], [-2, len * 0.66], [-8, len * 0.5], [-15, len * 0.6]]), far ? 'bottom.s' : 'bottom');
      const shin = (far) => [S(rrect(-14, 0, 28, d.legL, 13), far ? 'fur.s' : 'fur'), tornHem(d.legL, far)];
      const thigh = (far) => [S(rrect(-16, 0, 32, d.legU + 6, 15), far ? 'bottom.s' : 'bottom'), S(blob([[-12, 10], [-4, 4], [0, 18]]), 'mud')];
      const paw = (fill) => (side ? [S(blob([[-12, -10], [16, -10], [32, 2], [28, 9], [-12, 9]], { tension: 0.5 }), fill), ...[18, 25, 31].map((x) => S(poly([[x, 6], [x + 7, 12], [x + 1, 9]]), 'fang'))] : [S(rrect(-16, -9, 32, 18, 9), fill), ...[-10, 0, 10].map((x) => S(poly([[x - 3, 7], [x, 15], [x + 3, 7]]), 'fang'))]);
      const arm = (len, r, far) => [S(shag([[-r, 0], [r, 0], [r * 0.9, len], [-r * 0.9, len]], { spike: 5, every: 13, seed: len }), far ? 'fur.s' : 'fur')];
      return {
        head, torso, legUR: thigh(false), legUL: thigh(side), legLR: shin(false), legLL: shin(side), footR: paw('fur'), footL: paw(side ? 'fur.s' : 'fur'),
        armUR: arm(d.armU, d.limbR, false), armUL: arm(d.armU, d.limbR, side), armLR: arm(d.armL, d.limbR * 0.9, false), armLL: arm(d.armL, d.limbR * 0.9, side),
        pelvis: [S(rrect(-d.hipW - 14, -16, (d.hipW + 14) * 2, 32, 10), 'bottom'), S(poly([[-d.hipW - 14, -12], [d.hipW + 14, -12], [d.hipW + 10, -4], [-d.hipW - 10, -6]]), 'fur')],
      };
    },
    chains: (view) => [tail(view, { fill: 'fur', n: 5, seg: 15, w1: 20, w2: 8, at: [-18, 2], dir: 140, amp: 22 })],
  });
  const swaps = { ...face(rig.dims, { eyeX: 13, eyeY: rig.dims.headY + 4, eyeW: 6.5, eyeH: 4.5, iris: 0.6, browY: rig.dims.headY + 11, mouthY: rig.dims.headY - 26, browFill: 'fur.s', glow: '#ffc93a', lid: 'fur.s' }), hand: hands('fur', { nails: '#f2ead8', size: 1.35 }) };
  // the snarl: lips pulled back over the fangs (front + side); also the default resting mouth shows the fangs
  const hy = -rig.dims.headY;
  const fangsF = (open) => [S(blob([[-14, hy + 24], [14, hy + 24], [11, hy + 30 + open], [-11, hy + 30 + open]], { tension: 0.5 }), 'mouth'), S(rrect(-13, hy + 22, 26, 4, 2), 'gum'),
    ...[-9, -3, 3, 9].map((x) => S(poly([[x - 2.6, hy + 25], [x + 2.6, hy + 25], [x, hy + 32 + (Math.abs(x) > 5 ? 3 : 0)]]), 'fang')), ...[-7, 7].map((x) => S(poly([[x - 2.4, hy + 30 + open], [x + 2.4, hy + 30 + open], [x, hy + 24 + open]]), 'fang'))];
  const fangsS = (open) => [S(poly([[16, hy + 18], [58, hy + 18], [54, hy + 26 + open], [18, hy + 24 + open]]), 'mouth'), S(rrect(18, hy + 16, 40, 4, 2), 'gum'),
    ...[24, 34, 44, 52].map((x, i) => S(poly([[x - 2.6, hy + 19], [x + 2.6, hy + 19], [x, hy + 26 + (i % 2 ? 0 : 3)]]), 'fang')), ...[30, 46].map((x) => S(poly([[x - 2.4, hy + 24 + open], [x + 2.4, hy + 24 + open], [x, hy + 18 + open]]), 'fang'))];
  swaps.mouth = { ...swaps.mouth, snarl: { front: fangsF(4), side: fangsS(4) }, closed: { front: fangsF(0), side: fangsS(0) }, scream: { front: fangsF(12), side: fangsS(12) }, grin: { front: fangsF(6), side: fangsS(6) } };
  const hunch = { torso: 22, head: -18, armUR: 14, armUL: 14, armLR: 34, armLL: 34, legUR: 8, legUL: 8, legLR: 10, legLL: 10 };
  const crouch = { root: [0, 6] };
  const actions = {
    idle: clip(2.4, [[0, hunch, { ...crouch, swaps: { mouth: 'snarl' } }], [0.5, { ...hunch, torso: 24, head: -14 }, { root: [0, 8], swaps: { mouth: 'snarl' } }], [1, hunch, { ...crouch, swaps: { mouth: 'snarl' } }]], { loop: true }),
    sniff: clip(1.2, [[0, hunch, crouch], [0.3, { ...hunch, head: -30, torso: 14 }, crouch], [0.45, { ...hunch, head: -26 }, crouch], [0.6, { ...hunch, head: -32 }, crouch], [1, { ...hunch, head: -24 }, crouch]], { hold: true }),
    ear_twitch: clip(0.6, [[0, hunch, crouch], [0.3, { ...hunch, head: -10 }, crouch], [1, hunch, crouch]]),
    howl: clip(1.6, [[0, hunch, crouch], [0.35, { torso: -4, head: -38, armUR: 26, armUL: 26, armLR: 44, armLL: 44 }, { swaps: { mouth: 'scream', eyes: 'glow' } }], [1, { torso: -6, head: -42, armUR: 30, armUL: 30, armLR: 44, armLL: 44 }, { swaps: { mouth: 'scream', eyes: 'glow' }, fx: { tremble: 0.3 } }]], { hold: true }),
    snarl: clip(0.8, [[0, hunch, crouch], [1, { ...hunch, torso: 28, head: -8, armUR: 40, armUL: 40, armLR: 70, armLL: 70 }, { root: [0, 10], swaps: { mouth: 'scream', eyes: 'glow', brows: 'angry', handR: 'claw', handL: 'claw' }, fx: { tremble: 0.2 } }]], { hold: true }),
    drop_to_all_fours: clip(0.8, [[0, hunch, crouch], [1, { torso: 62, head: -44, armUR: 74, armUL: 68, armLR: 8, armLL: 12, legUR: 50, legLR: 80, legUL: 40, legLL: 70 }, { root: [0, 40], swaps: { handR: 'claw', handL: 'claw', mouth: 'snarl', eyes: 'glow' } }]], { hold: true }),
    claw_swipe: clip(0.8, [[0, hunch, crouch], [0.35, { torso: 4, armUR: -50, armLR: 100, head: -10 }, { swaps: { handR: 'claw', mouth: 'snarl', brows: 'angry' } }], [0.6, { torso: 34, armUR: 124, armLR: 6, head: 6 }, { root: [30, 0], swaps: { handR: 'claw', mouth: 'scream', brows: 'angry', eyes: 'glow' }, fx: { squash: 0.4 } }], [1, { torso: 24, armUR: 64, armLR: 20 }, { root: [18, 0], swaps: { mouth: 'snarl' } }]]),
    // counting: a deliberate kneel over the seeds (one knee down, one hand sorting), not a heap on the floor
    count: clip(2.0, [[0, { torso: 34, head: 26, armUR: 46, armLR: 40, armUL: 20, armLL: 50, legUR: 80, legLR: 96, legUL: -10, legLL: 100 }, { root: [0, 48], swaps: { mouth: 'talkB', eyes: 'narrow' } }],
      [0.5, { torso: 36, head: 30, armUR: 56, armLR: 30, armUL: 20, armLL: 50, legUR: 80, legLR: 96, legUL: -10, legLL: 100 }, { root: [0, 48], swaps: { mouth: 'talkA', eyes: 'narrow' } }],
      [1, { torso: 34, head: 26, armUR: 46, armLR: 40, armUL: 20, armLL: 50, legUR: 80, legLR: 96, legUL: -10, legLL: 100 }, { root: [0, 48], swaps: { mouth: 'talkB', eyes: 'narrow' } }]], { loop: true }),
  };
  actions.attack = actions.claw_swipe; actions.signature_ability = actions.howl;
  return {
    id: 'rougarou', name: 'Werewolf', role: 'nightmare', palette, seed: 71, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'snarl', brows: 'angry', handR: 'claw', handL: 'claw' },
    scale: { height: 1.2, ground: 0, shadow: 66 },
    motion: { gait: 'biped', speed: 115, weight: 0.8, smoothness: 1, tics: [{ action: 'ear_twitch', every: 4 }], secondary: ['tail sways', 'hunched', 'breath steams'] },
    lore: {
      rule: 'It hunts by scent at night.', powers: ['follows a scent anywhere', 'drops to all fours to sprint'], weakness: 'It is compelled to count: spill seeds or coins and it must count every one until dawn.',
      limits: ['must stop and count anything spilled', 'dawn ends the hunt'], sounds: ['sniffing', 'a long howl', 'claws on wood'],
      tags: ['scent', 'counting', 'dawn'], weak_tags: ['counting', 'dawn', 'light'],
    },
    card: { rarity: 'rare', power: 63, pose: 'snarl' },
    sheetPoses: [['snarl', 'front'], ['howl', 'front'], ['drop_to_all_fours', 'side'], ['claw_swipe', 'side', 0.6], ['count', 'side', 0.3], ['move', 'side', 0.2], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['fall', 'side'], ['defeat', 'side'], ['sniff', 'side', 0.5]],
  };
}
