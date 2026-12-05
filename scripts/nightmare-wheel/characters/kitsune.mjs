// KITSUNE (savior): our own design from the Japanese folklore. A slender white fox with five full tails tipped in
// pale blue, gold-red markings on the face, calm amber eyes, small blue foxfire flames drifting around it.
// Illusions: makes copies of you so the hunter chases the copies. Its reflection shows its true form.
import { S, ellipse, rrect, blob, poly, clip } from './kit.mjs';
import { quad, quadFace } from './quad.mjs';

export default function build() {
  const palette = { fur: '#f3f1ea', belly: '#ffffff', tip: '#d2e9ff', mark: '#d8543a', nose: '#2a1a1a', fire: '#7fd0ff', eye: '#ffcf6a', iris: '#3a1a0a', mouth: '#5a1a1a', lip: '#c9c4b8', skin: '#f3f1ea', hair: '#f3f1ea', rim: '#d6e4ff' };
  const rig = quad({
    dims: { legH: 96, bodyL: 128, bodyH: 64, legR: 10, neckL: 34, headR: 26, headH: 22, headY: 6, w: 22 },
    parts: (view, d, { side, back }) => {
      const hy = -d.headY;
      const earsF = [-1, 1].flatMap((s) => [S(poly([[s * 8, hy - 14], [s * 24, hy - 48], [s * 26, hy - 10]]), 'fur'), S(poly([[s * 12, hy - 16], [s * 22, hy - 38], [s * 22, hy - 14]]), 'mark')]);
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'fur'), ...earsF]
        : side
          ? [S(ellipse(-4, hy, d.headR, d.headH), 'fur'), S(blob([[8, hy - 6], [44, hy + 4], [44, hy + 10], [8, hy + 16]], { tension: 0.4 }), 'fur'), S(ellipse(44, hy + 6, 4, 3.5), 'nose'), S(poly([[-14, hy - 14], [-2, hy - 52], [6, hy - 14]]), 'fur'), S(poly([[-9, hy - 16], [-2, hy - 42], [2, hy - 16]]), 'mark'), S(blob([[4, hy - 10], [22, hy - 2], [6, hy + 2]]), 'mark')]
          : [S(ellipse(0, hy, d.headR, d.headH), 'fur'), ...earsF, S(blob([[-10, hy + 2], [10, hy + 2], [4, hy + 22], [-4, hy + 22]], { tension: 0.5 }), 'belly'), S(ellipse(0, hy + 20, 4, 3), 'nose'), S(blob([[-20, hy - 6], [-6, hy - 2], [-18, hy + 4]]), 'mark'), S(blob([[20, hy - 6], [6, hy - 2], [18, hy + 4]]), 'mark'), S(ellipse(0, hy - 14, 2.5, 4), 'mark')];
      return { head };
    },
    extras: (view, d, { back }) => ({
      foxfire: { parent: 'torso', pivot: [view === 'side' ? d.bodyL * 0.5 : 0, -d.bodyH - 50], z: back ? 7 : 7, shapes: [[-70, 10], [60, -10], [0, -40]].flatMap(([x, y]) => [S(ellipse(x, y, 9, 13), 'fire', { glow: true, alpha: 0.85 }), S(ellipse(x, y + 4, 4, 6), '#ffffff', { alpha: 0.8 })]) },
    }),
    // five fluffy tails fanning from the rump, white with blue tips
    chains: (view) => [-40, -20, 0, 20, 40].map((a, i) => ({ part: 'pelvis', at: view === 'side' ? [-20, -16] : [0, -10], dir: (view === 'side' ? 210 : 270) + a, n: 6, seg: 14, w1: 10, w2: 26, fill: i % 2 ? 'fur' : 'fur.s', tip: 'tip', z: view === 'back' ? 7 : 0.4 + i * 0.05, wave: { amp: 34, freq: 0.45 + i * 0.07, phase: i * 1.1, k: 1.1 }, drag: 0.06, gravity: 0.06 })),
  });
  const swaps = { ...quadFace(rig.dims, { eyeX: 10, eyeY: rig.dims.headY + 4, eyeW: 5, eyeH: 3.5, iris: 0.7, white: 'eye', glow: '#9fe6ff', browFill: 'mark', mouthY: rig.dims.headY - 18, lid: 'fur.s', sideX: 18 }) };
  const actions = {
    idle: clip(2.6, [[0, {}, { fx: { glow: 0.3 } }], [0.5, { head: 4, neck: -2 }, { root: [0, 1], fx: { glow: 0.5 } }], [1, {}, { fx: { glow: 0.3 } }]], { loop: true }),
    foxfire: clip(1.2, [[0, {}], [0.5, { head: -12, neck: -8 }, { swaps: { eyes: 'glow' }, fx: { glow: 1 } }], [1, { head: -10, neck: -6 }, { swaps: { eyes: 'glow' }, fx: { glow: 1, writhe: 1 } }]], { hold: true }),
    tail_fan: clip(1.0, [[0, {}], [1, { torso: 4, head: -8 }, { swaps: { eyes: 'narrow' }, fx: { writhe: 1.2 } }]], { hold: true }),
    illusion_copies: clip(1.6, [[0, {}], [0.4, { head: -10 }, { swaps: { eyes: 'glow' }, fx: { glow: 1, copies: 0.3 } }], [1, { head: -6 }, { swaps: { eyes: 'glow' }, fx: { glow: 1, copies: 1, writhe: 1 } }]], { hold: true }),
    shapeshift: clip(1.0, [[0, {}, { fx: { alpha: 1 } }], [0.5, {}, { fx: { alpha: 0.2, glitch: 1, glow: 1 } }], [1, {}, { fx: { alpha: 1 } }]], { hold: true }),
  };
  actions.signature_ability = actions.illusion_copies;
  return {
    id: 'kitsune', name: 'Kitsune', role: 'savior', palette, seed: 113, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm' },
    scale: { height: 0.7, draw: 1, ground: 0, shadow: 70 },
    motion: { gait: 'quad', speed: 190, weight: 0.2, smoothness: 1, tics: [], secondary: ['tails sway', 'foxfire drifts'] },
    lore: {
      rule: 'It fools anything that hunts: the hunter chases copies of you.', powers: ['illusion copies', 'blue foxfire', 'shapeshifts'],
      weakness: 'Its reflection shows its true form.', limits: ['a mirror breaks its illusion'], sounds: ['a soft bark', 'a crackle of foxfire', 'bells far away'],
      tags: ['illusion', 'fire', 'reflection'], power_tags: ['illusion', 'fire', 'question', 'light'],
    },
    card: { rarity: 'legendary', power: 62, pose: 'foxfire' },
    sheetPoses: [['foxfire', 'front'], ['tail_fan', 'side'], ['illusion_copies', 'front'], ['shapeshift', 'side', 0.3], ['move', 'side', 0.25], ['run', 'side', 0.5], ['attack', 'side', 0.55], ['reveal', 'front'], ['hurt', 'side', 0.25], ['victory', 'side'], ['look_at', 'front'], ['defeat', 'side']],
  };
}
