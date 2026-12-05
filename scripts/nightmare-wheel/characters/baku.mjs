// BAKU (savior): our own design from the Japanese folklore. A calm dream-eater with a patchwork body: a soft
// slate-blue tapir front with a curling trunk, a pale back half, black-and-white striped legs, small kind eyes, a faint
// violet dream haze. It inhales nightmares as smoke. Only works if you call its name near sleep.
import { S, ellipse, rrect, blob, poly, clip } from './kit.mjs';
import { quad, quadFace } from './quad.mjs';

export default function build() {
  const palette = { fur: '#5d6f8f', back: '#d9d4c8', belly: '#7a8aa8', stripe: '#1e2230', leg: '#e9e5dc', nose: '#3a445a', haze: '#b89aff', eye: '#efe6d6', iris: '#2a2040', mouth: '#2a2040', lip: '#4a5670', skin: '#5d6f8f', hair: '#3a445a', rim: '#d6e4ff' };
  const rig = quad({
    dims: { legH: 86, bodyL: 150, bodyH: 92, legR: 14, neckL: 18, headR: 32, headH: 28, headY: 4, w: 32 },
    parts: (view, d, { side, back, L1, L2 }) => {
      const hy = -d.headY;
      const ears = [-1, 1].map((s) => S(ellipse(s * 24, hy - 22, 9, 12), 'fur.s'));
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'fur'), ...ears]
        : side
          ? [S(ellipse(0, hy, d.headR, d.headH), 'fur'), S(ellipse(-6, hy - 24, 9, 12), 'fur.s')]
          : [...ears, S(ellipse(0, hy, d.headR, d.headH), 'fur'), S(ellipse(0, hy + 14, 18, 12), 'belly')];
      const torso = side
        ? [S(blob([[-18, -d.bodyH * 0.45], [d.bodyL * 0.55, -d.bodyH * 0.55], [d.bodyL + 16, -d.bodyH * 0.45], [d.bodyL + 22, d.bodyH * 0.2], [d.bodyL * 0.5, d.bodyH * 0.38], [-18, d.bodyH * 0.3]], { tension: 0.6 }), 'fur'),
          S(blob([[-18, -d.bodyH * 0.45], [d.bodyL * 0.45, -d.bodyH * 0.52], [d.bodyL * 0.5, d.bodyH * 0.36], [-18, d.bodyH * 0.3]], { tension: 0.6 }), 'back')]
        : [S(ellipse(0, -d.bodyH * 0.15, d.w * 1.4, d.bodyH * 0.62), back ? 'back' : 'fur'), ...(back ? [] : [S(ellipse(0, d.bodyH * 0.05, d.w * 0.8, d.bodyH * 0.4), 'belly')])];
      const striped = (len, r, far) => [S(rrect(-r, -2, r * 2, len + 4, r), far ? 'leg.s' : 'leg'), ...[0.15, 0.4, 0.65, 0.88].map((k) => S(rrect(-r, len * k - 3, r * 2, 6, 2), 'stripe'))];
      return { head, torso, legUR: striped(L1, 15, false), legUL: striped(L1, 15, side), legLR: striped(L2, 13, false), legLL: striped(L2, 13, side), armUR: striped(L1, 14, false), armUL: striped(L1, 14, side), armLR: striped(L2, 12, false), armLL: striped(L2, 12, side) };
    },
    extras: (view, d, { back }) => ({
      haze: { parent: 'torso', pivot: [view === 'side' ? d.bodyL * 0.5 : 0, -d.bodyH * 0.2], z: 0.1, shapes: [S(ellipse(0, -10, 120, 70), 'haze', { alpha: 0.05 }), S(ellipse(40, -40, 60, 40), 'haze', { alpha: 0.05 })] },
    }),
    // the trunk: a soft curling chain from the snout
    chains: (view, d) => (view === 'back' ? [] : [{ part: 'head', at: view === 'side' ? [d.headR - 4, -d.headY + 6] : [0, -d.headY + 20], dir: view === 'side' ? 40 : 90, n: 5, seg: 10, w1: 15, w2: 9, fill: 'fur', z: 6.3, wave: { amp: 22, freq: 0.4, k: 0.8 }, drag: 0.05, gravity: 0.2 }]),
  });
  const swaps = { ...quadFace(rig.dims, { eyeX: 13, eyeY: rig.dims.headY + 6, eyeW: 4.5, eyeH: 4, iris: 0.8, glow: '#d8c4ff', browFill: 'fur.s', mouthY: rig.dims.headY - 18, lid: 'fur.s', sideX: 22 }) };
  const actions = {
    idle: clip(3.2, [[0, {}, { root: [0, -2] }], [0.5, { head: 4 }, { root: [0, 2] }], [1, {}, { root: [0, -2] }]], { loop: true }),
    inhale: clip(2.2, [[0, {}], [0.3, { head: -10, neck: -10, torso: -4 }, { swaps: { eyes: 'narrow' }, fx: { writhe: 1 } }], [0.45, { head: -6, neck: -6 }, { swaps: { eyes: 'glow' }, fx: { beam: 1, writhe: 1.5, glow: 1 } }], [1, { head: -6, neck: -6 }, { swaps: { eyes: 'glow' }, fx: { beam: 1, writhe: 1.5, glow: 1 } }]], { hold: true }),
    dream_haze: clip(1.6, [[0, {}], [1, { head: 6 }, { swaps: { eyes: 'closed' }, fx: { glow: 1, 'haze': 1 } }]], { hold: true }),
    trunk_point: clip(0.9, [[0, {}], [1, { head: -8, neck: -6 }, { swaps: { eyes: 'open' }, fx: { writhe: 0.6 } }]], { hold: true }),
  };
  actions.signature_ability = actions.inhale;
  return {
    id: 'baku', name: 'Baku', role: 'savior', palette, seed: 139, rig, swaps, actions, beamColor: '#c9a8ff', beamEffect: 'fade',
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm' },
    scale: { height: 0.7, draw: 1, ground: 0, shadow: 80 },
    motion: { gait: 'quad', speed: 70, weight: 0.6, smoothness: 1, tics: [], secondary: ['the trunk curls', 'a violet haze drifts'] },
    lore: {
      rule: 'It eats nightmares and evil spirits.', powers: ['inhales a nightmare as smoke', 'walks through dreams'],
      weakness: 'It only comes if you call its name near sleep.', limits: ['you must call its name while falling asleep'], sounds: ['a long soft inhale', 'wind chimes'],
      tags: ['sleep', 'dreams', 'name'], power_tags: ['sleep', 'dreams', 'name'],
    },
    card: { rarity: 'rare', power: 54, pose: 'inhale' },
    sheetPoses: [['inhale', 'side', 0.6], ['dream_haze', 'front'], ['trunk_point', 'side'], ['move', 'side', 0.25], ['attack', 'side', 0.55], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'side', 0.25], ['stunned', 'side'], ['victory', 'side'], ['look_at', 'front'], ['defeat', 'side']],
  };
}
