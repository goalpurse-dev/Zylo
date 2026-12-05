// CERBERUS (savior): our own design from the Greek myth. A giant three-headed guard dog, near-black brown coat, a
// spiked iron collar on each neck, amber eyes; each head acts on its own (pose keys head, headB, headC). Guards the
// gate: nothing dead or undead gets past. Music lulls it to sleep.
import { S, ellipse, rrect, blob, poly, clip, tail } from './kit.mjs';
import { quad, quadFace } from './quad.mjs';

const dogHead = (side, d, eyes) => {
  const hy = -d.headY;
  const base = side
    ? [S(ellipse(-4, hy, d.headR, d.headH), 'fur'), S(blob([[10, hy - 6], [50, hy + 2], [52, hy + 16], [10, hy + 18]], { tension: 0.5 }), 'fur'), S(ellipse(50, hy + 4, 6, 5), 'nose'), S(poly([[-18, hy - 18], [-8, hy - 50], [2, hy - 18]]), 'fur'), S(rrect(-30, hy + 14, 40, 10, 5), 'collar'), ...[-24, -12, 0].map((x) => S(poly([[x, hy + 24], [x + 4, hy + 32], [x + 8, hy + 24]]), 'spike'))]
    : [S(ellipse(0, hy, d.headR, d.headH), 'fur'), S(ellipse(0, hy + 14, 15, 12), 'muzzle'), S(ellipse(0, hy + 8, 7, 5), 'nose'), S(poly([[-26, hy - 10], [-20, hy - 44], [-8, hy - 16]]), 'fur'), S(poly([[26, hy - 10], [20, hy - 44], [8, hy - 16]]), 'fur'), S(rrect(-26, hy + 22, 52, 10, 5), 'collar'), ...[-18, -6, 6].map((x) => S(poly([[x, hy + 32], [x + 4, hy + 40], [x + 8, hy + 32]]), 'spike'))];
  return eyes ? [...base, ...(side ? [S(ellipse(14, hy - 6, 4, 3.5), 'eye', { glow: true })] : [S(ellipse(-11, hy - 4, 4, 3.5), 'eye', { glow: true }), S(ellipse(11, hy - 4, 4, 3.5), 'eye', { glow: true })])] : base;
};

export default function build() {
  const palette = { fur: '#2e2622', belly: '#4a3a30', muzzle: '#4a3a30', nose: '#0e0b0a', collar: '#3a3e44', spike: '#a7b0b8', eye: '#ffb347', iris: '#2a0e00', mouth: '#5a1a1a', lip: '#1a1210', skin: '#2e2622', hair: '#2e2622', rim: '#d6e4ff' };
  const rig = quad({
    dims: { legH: 132, bodyL: 178, bodyH: 112, legR: 19, neckL: 40, headR: 34, headH: 29, headY: 6, w: 40 },
    parts: (view, d, { side, back }) => ({ head: back ? [S(ellipse(0, -d.headY, d.headR, d.headH), 'fur')] : dogHead(side, d, false) }),
    // the two other heads (their own necks): one behind, one in front in the side view; left / right in front
    extras: (view, d, { side, back }) => {
      if (back) return {};
      const neck = (dx) => [S(blob([[-14 + dx, 10], [14 + dx, 10], [dx * 0.5 + 12, -d.neckL], [dx * 0.5 - 12, -d.neckL]], { tension: 0.5 }), 'fur')];
      return side
        ? { neckB: { parent: 'torso', pivot: [d.bodyL - 22, -d.bodyH * 0.38], z: 3.9, shapes: neck(0) }, headB: { parent: 'neckB', pivot: [d.neckL * 0.3, -d.neckL - 8], z: 3.95, shapes: dogHead(true, d, true).map((s) => ({ ...s, fill: s.fill === 'fur' ? 'fur.s' : s.fill })) },
          neckC: { parent: 'torso', pivot: [d.bodyL + 6, -d.bodyH * 0.1], z: 6.4, shapes: neck(0) }, headC: { parent: 'neckC', pivot: [d.neckL * 0.6, -d.neckL + 14], z: 6.5, shapes: dogHead(true, d, true) } }
        : { neckB: { parent: 'torso', pivot: [-40, -d.bodyH * 0.35], z: 3.8, shapes: neck(-10) }, headB: { parent: 'neckB', pivot: [-14, -d.neckL], z: 5.5, shapes: dogHead(false, d, true) },
          neckC: { parent: 'torso', pivot: [40, -d.bodyH * 0.35], z: 3.8, shapes: neck(10) }, headC: { parent: 'neckC', pivot: [14, -d.neckL], z: 5.5, shapes: dogHead(false, d, true) } };
    },
    chains: (view) => [tail(view, { fill: 'fur', n: 6, seg: 14, w1: 16, w2: 5, dir: 200, at: [-30, -20], amp: 26, freq: 0.8 })],
  });
  const swaps = { ...quadFace(rig.dims, { eyeX: 11, eyeY: rig.dims.headY + 4, eyeW: 4.5, eyeH: 4, iris: 0.8, white: 'eye', glow: '#ffcf6a', browFill: 'fur', mouthY: rig.dims.headY - 24, lid: 'fur', sideX: 26 }) };
  const growl = { head: 14, headB: -10, headC: 10, neck: 10, torso: 4 };
  const actions = {
    three_head_growl: clip(1.2, [[0, {}], [0.3, growl, { swaps: { mouth: 'grin', eyes: 'narrow', brows: 'angry' }, fx: { tremble: 0.4 } }], [0.6, { ...growl, headB: -16, headC: 16 }, { swaps: { mouth: 'grin', eyes: 'narrow', brows: 'angry' }, fx: { tremble: 0.6 } }], [1, growl, { swaps: { mouth: 'grin', eyes: 'narrow', brows: 'angry' }, fx: { tremble: 0.3 } }]], { hold: true }),
    guard_stance: clip(0.8, [[0, {}], [1, { armUR: -14, armUL: 10, legUR: 14, legUL: -10, head: -10, headB: -18, headC: -4, neck: -10 }, { root: [0, -4], swaps: { eyes: 'glow', brows: 'angry' } }]], { hold: true }),
    pounce: clip(1.0, [[0, {}], [0.35, { torso: -10, legUR: 30, legUL: 30, legLR: -50, legLL: -50, armUR: -20, armUL: -20 }, { root: [-20, 14], swaps: { mouth: 'grin' } }], [0.6, { torso: 8, armUR: -60, armUL: -50, armLR: 30, armLL: 30, legUR: 50, legUL: 40, head: 10 }, { root: [120, -90], swaps: { mouth: 'scream', eyes: 'narrow' } }], [1, { head: 14 }, { root: [180, 0], fx: { squash: 0.6 } }]], { hold: true }),
    bite_hold: clip(1.0, [[0, {}], [0.4, { neck: 30, head: 24, headB: 20, headC: 26, torso: 10 }, { root: [26, 0], swaps: { mouth: 'scream' } }], [1, { neck: 26, head: 20, headB: 16, headC: 22, torso: 8 }, { root: [26, 0], swaps: { mouth: 'closed', eyes: 'narrow', brows: 'angry' }, fx: { tremble: 0.4 } }]], { hold: true }),
    fall_asleep_to_music: clip(2.4, [[0, {}], [0.4, { head: 20, headB: 24, headC: 18 }, { swaps: { eyes: 'closed' } }], [1, { legUR: -60, legLR: 80, legUL: -60, legLL: 80, armUR: -70, armLR: 80, armUL: -70, armLL: 80, head: 30, headB: 40, headC: 36, neck: 20 }, { root: [0, 60], swaps: { eyes: 'closed', mouth: 'closed' } }]], { hold: true }),
  };
  actions.attack = actions.pounce; actions.grab = actions.bite_hold; actions.signature_ability = actions.three_head_growl;
  return {
    id: 'cerberus', name: 'Cerberus', role: 'savior', palette, seed: 109, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm' },
    scale: { height: 1.1, draw: 1.1, ground: 0, shadow: 110 },
    motion: { gait: 'quad', speed: 140, weight: 0.9, smoothness: 1, tics: [], secondary: ['three heads look around on their own', 'tail sweeps'] },
    lore: {
      rule: 'It guards the gate: nothing dead or undead gets past.', powers: ['three heads, nothing sneaks past', 'enormous strength', 'pounces and pins'],
      weakness: 'Music lulls it to sleep.', limits: ['falls asleep to music'], sounds: ['a three-voiced growl', 'heavy paws', 'chains of the collar'],
      tags: ['threshold', 'music', 'strength'], power_tags: ['threshold', 'strength', 'guard', 'scent'],
    },
    card: { rarity: 'legendary', power: 70, pose: 'guard_stance' },
    sheetPoses: [['three_head_growl', 'front', 0.6], ['guard_stance', 'side'], ['pounce', 'side', 0.6], ['bite_hold', 'side'], ['fall_asleep_to_music', 'side'], ['move', 'side', 0.25], ['run', 'side', 0.5], ['reveal', 'front'], ['hurt', 'side', 0.25], ['victory', 'side'], ['react_angry', 'front'], ['defeat', 'side']],
  };
}
