// TONTTU (savior, Finnish house gnome): our own design from the folklore. Small and stocky, a red pointed cap whose tip
// flops on a spring, a big white beard, a round rosy nose, small shining eyes, grey wool tunic + trousers, a leather
// belt, brown boots. Quick hops, peeks from corners, throws things with surprising strength; grows when angry.
import { S, ellipse, rrect, blob, stroke, circle } from '../shapes.js';
import { biped, face, hands } from './biped.mjs';

const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });

export default function build() {
  const palette = { skin: '#e2b39b', cap: '#c8312e', beard: '#eeeae2', top: '#8c8b84', bottom: '#6b6a64', belt: '#5b3b22', buckle: '#d1b35a', shoe: '#5e3d26', nose: '#d97f6f', eye: '#f7f2e8', iris: '#1d1410', mouth: '#5a2027', lip: '#a46d62', rim: '#d6e4ff' };
  const rig = biped({
    dims: { hip: 80, torso: 56, shoulder: 27, hipW: 11, neck: 2, headR: 34, headH: 34, headY: 32, armU: 36, armL: 32, legU: 36, legL: 34, limbR: 10, legR: 11.5 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const cap = side
        ? [S(blob([[-34, hy - 16], [-30, hy - 42], [-6, hy - 74], [10, hy - 96], [14, hy - 72], [30, hy - 38], [34, hy - 16]], { tension: 0.7 }), 'cap'), S(blob([[-34, hy - 16], [-30, hy - 42], [-14, hy - 64], [-18, hy - 18]], { tension: 0.7 }), 'cap.s'), S(rrect(-36, hy - 22, 72, 10, 5), 'cap.s')]
        : [S(blob([[-38, hy - 16], [-32, hy - 46], [-10, hy - 76], [6, hy - 98], [14, hy - 74], [32, hy - 42], [38, hy - 16]], { tension: 0.7 }), 'cap'), S(blob([[14, hy - 74], [32, hy - 42], [38, hy - 16], [20, hy - 20], [10, hy - 52]], { tension: 0.7 }), 'cap.s'), S(rrect(-39, hy - 22, 78, 11, 5.5), 'cap.s')];
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-34, hy - 6], [34, hy - 6], [30, hy + 22], [0, hy + 30], [-30, hy + 22]]), 'beard.s'), ...cap]
        : side
          ? [S(ellipse(2, hy, d.headR * 0.92, d.headH), 'skin'),
            S(blob([[-8, hy + 2], [30, hy + 2], [36, hy + 30], [20, hy + 56], [0, hy + 50], [-10, hy + 24]], { tension: 0.7 }), 'beard'),
            S(blob([[4, hy + 30], [20, hy + 54], [0, hy + 50]]), 'beard.s'),
            S(circle(32, hy + 2, 8.5), 'nose'), ...cap]
          : [S(ellipse(0, hy, d.headR, d.headH), 'skin'),
            S(blob([[-34, hy - 2], [-30, hy + 34], [-14, hy + 58], [0, hy + 64], [14, hy + 58], [30, hy + 34], [34, hy - 2], [16, hy + 12], [0, hy + 8], [-16, hy + 12]], { tension: 0.7 }), 'beard'),
            S(blob([[10, hy + 14], [30, hy + 30], [14, hy + 58], [4, hy + 40]]), 'beard.s'),
            S(circle(0, hy + 6, 9), 'nose'), S(circle(-3, hy + 3, 3), 'nose.h'),
            ...cap];
      const torso = side
        ? [S(blob([[-18, 14], [-18, -T + 12], [-6, -T], [12, -T + 4], [20, -T + 26], [20, 14]]), 'top'), S(rrect(-19, -6, 40, 9, 4), 'belt'), S(rrect(14, -6, 7, 9, 2), 'buckle')]
        : [S(blob([[-sw - 4, 14], [-sw - 2, -T + 14], [-sw + 6, -T], [sw - 6, -T], [sw + 2, -T + 14], [sw + 4, 14]], { tension: 0.6 }), 'top'),
          S(blob([[sw * 0.3, 14], [sw * 0.45, -T + 4], [sw - 6, -T], [sw + 2, -T + 14], [sw + 4, 14]], { tension: 0.6 }), 'top.s'),
          S(rrect(-sw - 4, -6, sw * 2 + 8, 9, 4), 'belt'), ...(back ? [] : [S(rrect(-6, -7, 12, 11, 2.5), 'buckle')])];
      const boot = (fill) => (side ? [S(blob([[-10, -10], [8, -10], [24, 0], [22, 8], [-10, 8]], { tension: 0.5 }), fill)] : [S(rrect(-12, -10, 24, 18, 8), fill)]);
      return { head, torso, footR: boot('shoe'), footL: boot(side ? 'shoe.s' : 'shoe') };
    },
    // the floppy cap tip
    chains: (view, d) => [{ part: 'head', at: view === 'side' ? [10, -d.headY - 94] : [6, -d.headY - 96], dir: view === 'back' ? -120 : -60, n: 3, seg: 9, w1: 9, w2: 3, fill: 'cap', z: 6.6, wave: { amp: 10, freq: 0.4 }, drag: 0.12, gravity: 0.45 }],
  });
  const swaps = { ...face(rig.dims, { eyeX: 13, eyeY: rig.dims.headY + 4, eyeW: 5.5, eyeH: 6, iris: 0.8, browY: rig.dims.headY + 11, mouthY: rig.dims.headY - 20, browFill: 'beard', glow: '#ffe27a', lid: 'skin.s' }), hand: hands('skin', { size: 1.05 }) };

  const actions = {
    idle: { dur: 2.4, loop: true, keys: [K(0, { armUR: 8, armUL: 8, armLR: 10, armLL: 10, head: 0 }), K(0.5, { armUR: 10, armUL: 10, armLR: 14, armLL: 12, head: 4 }, { root: [0, -1] }), K(1, { armUR: 8, armUL: 8, armLR: 10, armLL: 10, head: 0 })] },
    corner_peek: { dur: 0.8, hold: true, keys: [K(0, { torso: 0 }, { root: [-24, 0] }), K(0.6, { torso: 30, head: 14, armUR: 50, armLR: 80 }, { root: [0, 0], swaps: { eyes: 'wide', handR: 'grip' } }), K(1, { torso: 28, head: 18, armUR: 50, armLR: 80 }, { swaps: { eyes: 'open', handR: 'grip', mouth: 'smile' } })] },
    hop_scurry: null,
    throw_object: { dur: 1.0, hold: false, keys: [K(0, { armUR: 20 }, { swaps: { handR: 'grip', holdR: 'axe' } }), K(0.35, { torso: -14, armUR: -50, armLR: 60, head: -6 }, { root: [-6, 0], swaps: { handR: 'grip', holdR: 'axe', brows: 'angry', mouth: 'grin' } }), K(0.55, { torso: 22, armUR: 150, armLR: 10, head: 6 }, { root: [14, -6], swaps: { handR: 'open', holdR: null, brows: 'angry', mouth: 'scream' }, fx: { squash: 0.8, throw: 1 } }), K(1, { torso: 12, armUR: 100, armLR: 10 }, { root: [12, 0], swaps: { handR: 'open', holdR: null, brows: 'angry' } })] },
    whistle: { dur: 1.2, hold: true, keys: [K(0, {}), K(0.3, { head: -6, armUR: 30, armLR: 120 }, { swaps: { mouth: 'talkC', eyes: 'narrow', handR: 'point' }, fx: { whistle: 1 } }), K(1, { head: -4, armUR: 30, armLR: 120 }, { swaps: { mouth: 'talkC', eyes: 'narrow', handR: 'point' }, fx: { whistle: 1 } })] },
    grow_angry: { dur: 1.2, hold: true, keys: [K(0, {}), K(0.5, { torso: 10, armUR: 30, armUL: 30, armLR: 60, armLL: 60 }, { swaps: { brows: 'angry', eyes: 'glow', mouth: 'grin', handR: 'fist', handL: 'fist' }, fx: { grow: 1, tremble: 0.6, squash: 0.4 } }), K(1, { torso: 8, armUR: 28, armUL: 28, armLR: 70, armLL: 70 }, { swaps: { brows: 'angry', eyes: 'glow', mouth: 'grin', handR: 'fist', handL: 'fist' }, fx: { grow: 1 } })] },
    carry: { dur: 0.6, hold: true, keys: [K(0, {}), K(1, { armUR: 30, armLR: 90, torso: 4 }, { swaps: { handR: 'grip', holdR: 'axe' } })] },
  };
  return {
    id: 'tonttu', name: 'Tonttu', role: 'savior', palette, seed: 53, rig, swaps, actions: { ...actions, hop_scurry: undefined },
    aliases: { hop_scurry: 'move', signature_ability: 'throw_object' },
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'open', handL: 'open' },
    scale: { height: 0.55, draw: 0.62, ground: 0, shadow: 50 },
    motion: { gait: 'scurry', speed: 170, weight: 0.3, smoothness: 0.85, tics: [], secondary: ['cap tip flops'] },
    lore: {
      rule: 'He guards the house, the sauna and the yard, and tricks anyone who means harm there.',
      powers: ['tricks intruders', 'knows where the old steel tools are kept', 'throws things with surprising strength', 'gets bigger when angry'],
      weakness: 'none on his own land',
      limits: ['only on his own land (house, sauna, yard)'],
      sounds: ['quick footsteps on wood', 'a short whistle', 'a gruff chuckle'],
      tags: ['home', 'iron_steel', 'illusion'],
      power_tags: ['home', 'iron_steel', 'illusion', 'strength'],
    },
    card: { rarity: 'rare', power: 48, pose: 'grow_angry' },
    sheetPoses: [['corner_peek', 'front'], ['move', 'side', 0.2], ['throw_object', 'side', 0.35], ['throw_object', 'side', 0.6], ['whistle', 'front'], ['grow_angry', 'front'], ['carry', 'side'], ['attack', 'side', 0.55], ['grab', 'side'], ['hurt', 'front', 0.2], ['victory', 'front'], ['react_angry', 'front']],
  };
}
