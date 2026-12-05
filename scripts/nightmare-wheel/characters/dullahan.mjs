// DULLAHAN (nightmare, card name HEADLESS HORSEMAN): our own design from the Irish folklore. A headless rider in a
// long dark-green riding cloak over worn leather, a faint green glow at the neck; he carries his own pale head under
// one arm like a lantern and the head looks around on its own. Where he stops, he calls a name.
// (owner 2026-12-05) He rides in most shots: the rig IS the mounted pair. A big black horse (slate-grey mid-tone so it
// reads at night, a ragged mane and tail, glowing green eyes) with the rider as extra parts on its back, so every
// horse clip (gallop, rear_up, halt) carries him, and the rider's own parts (riderTorso / riderArmR / riderArmL with
// the carried head) are posed in the same clips.
import { S, ellipse, rrect, blob, stroke, poly, clip, tail, shag } from './kit.mjs';
import { quad, quadFace } from './quad.mjs';

const FRONT_HEAD_X = 58; // front view: horse head offset to its side (px, rig units)

export default function build() {
  const palette = { fur: '#3e3c4a', skin: '#3e3c4a', belly: '#4a4858', mane: '#1c1a22', hoof: '#151419', cloak: '#24443a', top: '#4a3d2e', bottom: '#2e2822', shoe: '#1a1612', clasp: '#c9b27a', glow: '#8dff9a', gold: '#c9a03e', head: '#c9c7b8', eye: '#8dff9a', iris: '#0a1a0a', mouth: '#120c10', lip: '#2a2830', hair: '#1c1a22', rim: '#b8ffc8' };
  const rig = quad({
    bulk: 1.2,
    dims: { legH: 150, bodyL: 170, bodyH: 82, legR: 9.5, neckL: 72, headR: 24, headH: 20, headY: 10, w: 30 },
    parts: (view, d, { side, back }) => {
      const hy = -d.headY;
      // the long horse skull: forehead at the neck end, muzzle down-forward
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH + 6), 'fur'), S(shag([[-10, hy - 26], [10, hy - 26], [8, hy + 30], [-8, hy + 30]], { spike: 7, seed: 41 }), 'mane')]
        : side
          ? [S(blob([[-18, hy - 16], [12, hy - 22], [58, hy + 18], [60, hy + 34], [44, hy + 40], [-12, hy + 18]], { tension: 0.55 }), 'fur'), S(ellipse(54, hy + 30, 5, 4), 'mouth'),
            S(poly([[-8, hy - 16], [-4, hy - 44], [6, hy - 18]]), 'fur'), S(poly([[-4, hy - 18], [-3, hy - 36], [2, hy - 18]]), 'fur.s'),
            S(shag([[-20, hy - 22], [4, hy - 26], [0, hy - 8], [-18, hy + 4]], { spike: 8, every: 10, seed: 42 }), 'mane')]
          : [S(blob([[-22, hy - 14], [22, hy - 14], [16, hy + 40], [0, hy + 50], [-16, hy + 40]], { tension: 0.6 }), 'fur'), S(ellipse(-7, hy + 40, 3.5, 3), 'mouth'), S(ellipse(7, hy + 40, 3.5, 3), 'mouth'),
            S(poly([[-18, hy - 10], [-24, hy - 40], [-8, hy - 14]]), 'fur'), S(poly([[18, hy - 10], [24, hy - 40], [8, hy - 14]]), 'fur'),
            S(shag([[-10, hy - 22], [10, hy - 22], [6, hy + 2], [-6, hy + 2]], { spike: 7, every: 9, seed: 43 }), 'mane')];
      // a ragged mane down the neck
      const neck = side
        ? [S(blob([[-d.legR * 2.2, 10], [d.legR * 1.6, 12], [d.neckL * 0.45 + 18, -d.neckL + 8], [d.neckL * 0.45 - 16, -d.neckL - 6]], { tension: 0.5 }), 'fur'),
          S(shag([[-d.legR * 2.4, 4], [d.neckL * 0.45 - 20, -d.neckL - 4], [d.neckL * 0.45 - 30, -d.neckL + 14], [-d.legR * 2.6, 20]], { spike: 11, every: 11, seed: 44 }), 'mane')]
        // (round 4) front: the neck leans out so the horse looks off to its side and its head never covers the rider
        : [S(blob([[-d.legR * 2, 10], [d.legR * 2, 10], [FRONT_HEAD_X + d.legR * 1.6, -d.neckL + 6], [FRONT_HEAD_X - d.legR * 1.6, -d.neckL - 6]], { tension: 0.4 }), 'fur')];
      const hoofed = (fill) => [S(rrect(-d.legR * 1.1, -4, d.legR * 2.2, 16, 3), 'hoof'), S(shag([[-d.legR * 1.3, -14], [d.legR * 1.3, -14], [d.legR * 1.3, -2], [-d.legR * 1.3, -2]], { spike: 4, every: 6, seed: 45 }), fill)];
      return { head, neck, footR: hoofed('fur'), footL: hoofed(side ? 'fur.s' : 'fur'), handR: hoofed('fur'), handL: hoofed(side ? 'fur.s' : 'fur') };
    },
    extras: (view, d, { side, back }) => {
      const saddle = side ? [d.bodyL * 0.42, -d.bodyH * 0.5] : [0, -d.bodyH * 0.78];
      const RT = 74; // rider torso height
      const cloakTail = side ? [S(blob([[-14, -RT + 8], [-40, -RT + 40], [-62, 6], [-30, 20], [-10, 4]], { tension: 0.5 }), 'cloak')] : [];
      const riderTorso = side
        ? [...cloakTail, S(blob([[-16, 6], [-18, -RT + 6], [-2, -RT - 4], [16, -RT + 4], [18, -RT + 40], [12, 6]], { tension: 0.6 }), 'cloak'), S(rrect(2, -RT + 4, 14, RT - 12, 5), 'top'), S(rrect(0, -RT + 44, 18, 7, 3), 'bottom.s'),
          S(ellipse(0, -RT - 4, 14, 6), 'glow', { glow: true, alpha: 0.85 }), S(blob([[-18, -RT + 2], [-14, -RT - 12], [0, -RT - 6], [14, -RT - 12], [18, -RT + 2]], { tension: 0.5 }), 'cloak')]
        : [S(blob([[-30, 6], [-32, -RT + 8], [-20, -RT - 4], [20, -RT - 4], [32, -RT + 8], [30, 6]], { tension: 0.6 }), back ? 'cloak' : 'top'),
          ...(back ? [] : [S(blob([[-30, 6], [-32, -RT + 8], [-20, -RT - 4], [-8, -RT + 8], [-12, 6]]), 'cloak'), S(blob([[30, 6], [32, -RT + 8], [20, -RT - 4], [8, -RT + 8], [12, 6]]), 'cloak'), S(rrect(-20, -RT + 46, 40, 7, 3), 'bottom.s'), S(ellipse(-10, -RT + 4, 4.5, 4.5), 'clasp'), S(ellipse(10, -RT + 4, 4.5, 4.5), 'clasp'),
            S(ellipse(0, -RT - 4, 16, 6), 'glow', { glow: true, alpha: 0.85 })]),
          S(blob([[-26, -RT + 2], [-20, -RT - 14], [0, -RT - 8], [20, -RT - 14], [26, -RT + 2]], { tension: 0.5 }), 'cloak')];
      // legs: astride the horse, the near leg down the flank into a stirrup
      const leg = (sx, far) => side
        ? [S(stroke([[0, 0], [24, 12], [16, 54]], 12, 10), far ? 'bottom.s' : 'bottom'), S(blob([[6, 46], [24, 46], [36, 58], [6, 62]], { tension: 0.4 }), 'shoe'), S(rrect(4, 60, 30, 4, 2), 'gold')]
        : [S(stroke([[sx * 14, 0], [sx * 34, 18], [sx * 36, 58]], 12, 10), 'bottom'), S(rrect(sx * 36 - 11, 50, 22, 16, 6), 'shoe')];
      const arm = (len, hold) => [S(rrect(-9, -4, 18, len, 9), 'cloak'), S(ellipse(0, len, 9, 9), 'top'),
        ...(hold ? [S(ellipse(0, len + 22, 16, 19), 'head'), S(ellipse(-6, len + 18, 3.4, 2.4), 'glow', { glow: true }), S(ellipse(6, len + 18, 3.4, 2.4), 'glow', { glow: true }), S(rrect(-6, len + 30, 12, 2.6, 1.3), '#3a2a2a'), S(blob([[-16, len + 16], [-12, len + 2], [0, len - 2], [12, len + 2], [16, len + 16], [8, len + 8], [-8, len + 8]]), 'mane')] : [S(stroke([[0, len], [30, len + 20]], 2, 2), 'mane')])];
      const zT = side ? 4.6 : back ? 4.7 : 3.4;
      return {
        riderTorso: { parent: 'torso', pivot: saddle, z: zT, shapes: riderTorso },
        riderLegR: { parent: 'torso', pivot: saddle, z: side ? 4.65 : zT + 0.01, shapes: leg(-1, false) },
        riderLegL: { parent: 'torso', pivot: saddle, z: side ? 3.9 : zT + 0.01, shapes: side ? leg(1, true) : leg(1, false) },
        // near arm holds the reins, the other carries the head out like a lantern (in front in every view)
        riderArmR: { parent: 'riderTorso', pivot: side ? [4, -RT + 10] : [-28, -RT + 8], z: side ? 4.4 : back ? 4.75 : 3.45, shapes: arm(50, false) },
        riderArmL: { parent: 'riderTorso', pivot: side ? [8, -RT + 10] : [28, -RT + 8], z: side ? 4.7 : back ? 4.65 : 3.45, shapes: arm(48, true) },
      };
    },
    chains: (view) => [tail(view, { fill: 'mane', n: 6, seg: 16, w1: 16, w2: 6, dir: 160, at: [-24, -24], amp: 16, freq: 0.8 })],
  });
  rig.views.front.parts.head.pivot = [FRONT_HEAD_X, -rig.dims.neckL];
  const swaps = { ...quadFace(rig.dims, { eyeX: 10, eyeY: rig.dims.headY + 2, eyeW: 4.5, eyeH: 4, iris: 0.5, white: 'eye', glow: '#8dff9a', browFill: 'mane', mouthY: rig.dims.headY - 40, lid: 'fur.s', sideX: 6 }) };
  const ride = { riderArmR: 30, riderArmL: -50 };
  const stride = (a) => ({ armUR: a, armLR: -a * 0.7, armUL: a * 0.6, armLL: -a * 0.4, legUR: -a, legLR: a * 0.6, legUL: -a * 0.6, legLL: a * 0.4 });
  const actions = {
    idle: clip(2.6, [[0, { ...ride }, { swaps: { eyes: 'glow' } }], [0.5, { ...ride, riderArmL: -54, head: 4, neck: -3, riderTorso: 2 }, { root: [0, 1], swaps: { eyes: 'glow' } }], [1, { ...ride }, { swaps: { eyes: 'glow' } }]], { loop: true }),
    gallop: clip(0.5, [[0, { ...stride(36), ...ride, torso: -4, head: -6, riderTorso: 8 }, { swaps: { eyes: 'glow' } }], [0.5, { ...stride(-36), ...ride, torso: 4, head: 4, riderTorso: 14 }, { root: [0, -16], swaps: { eyes: 'glow' } }], [1, { ...stride(36), ...ride, torso: -4, head: -6, riderTorso: 8 }, { swaps: { eyes: 'glow' } }]], { loop: true }),
    rear_up: clip(1.2, [[0, ride], [0.4, { ...ride, torso: -4, legUR: 30, legLR: -20, legUL: 24, legLL: -16, armUR: -70, armLR: 110, armUL: -60, armLL: 100, neck: -20, head: -20, riderTorso: 30, riderArmL: -150 }, { rot: -30, root: [10, -40], swaps: { eyes: 'glow', mouth: 'scream' }, fx: { tremble: 0.3 } }], [1, { ...ride, torso: -4, legUR: 30, legLR: -20, legUL: 24, legLL: -16, armUR: -80, armLR: 120, armUL: -50, armLL: 110, neck: -24, head: -24, riderTorso: 30, riderArmL: -160 }, { rot: -32, root: [10, -42], swaps: { eyes: 'glow', mouth: 'scream' } }]], { hold: true }),
    halt: clip(0.9, [[0, { ...stride(20), ...ride }], [0.35, { legUR: 34, legLR: -10, legUL: 28, legLL: -6, armUR: 24, armLR: -10, armUL: 18, armLL: -6, neck: -14, head: -10, riderTorso: -14, ...ride, riderArmR: -10 }, { root: [26, 8], swaps: { eyes: 'glow' }, fx: { squash: 0.4 } }], [1, { legUR: 26, legLR: -8, legUL: 20, legLL: -4, armUR: 16, armLR: -6, armUL: 12, armLL: -4, neck: -10, head: -6, riderTorso: -6, ...ride }, { root: [30, 4], swaps: { eyes: 'glow' } }]], { hold: true }),
    head_lantern_look: clip(2.0, [[0, ride, { swaps: { eyes: 'glow' } }], [0.3, { ...ride, riderArmL: -100 }, { swaps: { eyes: 'glow' } }], [0.6, { ...ride, riderArmL: -108, riderTorso: 6 }, { swaps: { eyes: 'glow' } }], [1, { ...ride, riderArmL: -100 }, { swaps: { eyes: 'glow' } }]], { hold: true }),
    call_name: clip(1.6, [[0, ride, { swaps: { eyes: 'glow' } }], [0.4, { ...ride, riderArmL: -160, riderTorso: -6, head: -10 }, { fx: { glow: 1 }, swaps: { eyes: 'glow' } }], [1, { ...ride, riderArmL: -165, riderTorso: -8, head: -10 }, { fx: { glow: 1, tremble: 0.3 }, swaps: { eyes: 'glow' } }]], { hold: true }),
    attack: clip(0.9, [[0, ride], [0.35, { ...ride, armUR: -70, armLR: 110, armUL: -60, armLL: 100, riderTorso: 20, riderArmR: -120 }, { rot: -18, root: [0, -24], swaps: { eyes: 'glow', mouth: 'scream' } }], [0.65, { ...stride(30), ...ride, torso: 6, riderTorso: 20, riderArmR: 60 }, { root: [40, 0], swaps: { eyes: 'glow', mouth: 'scream' }, fx: { squash: 0.4 } }], [1, { ...ride, riderArmR: 30 }, { root: [30, 0], swaps: { eyes: 'glow' } }]]),
  };
  actions.signature_ability = actions.call_name; actions.run = actions.gallop; actions.move = actions.gallop; actions.halt_and_point = actions.halt;
  return {
    id: 'dullahan', name: 'Headless Horseman', role: 'nightmare', palette, seed: 83, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'closed', brows: 'angry' },
    scale: { height: 1.25, draw: 1, ground: 0, shadow: 120 },
    motion: { gait: 'quad', speed: 300, weight: 0.9, smoothness: 1, tics: [], secondary: ['the carried head looks around', 'mane and cloak stream back'] },
    lore: {
      rule: 'Where he stops riding, he calls a name, and that person is taken.', powers: ['rides his black horse through the night', 'his head sees everything it is pointed at'],
      weakness: 'He cannot cross running water and he fears gold.', limits: ['stops at running water'], sounds: ['hooves on stone', 'a horse snorting', 'a name called once'],
      tags: ['running_water', 'gold', 'name'], weak_tags: ['running_water', 'gold'],
    },
    card: { rarity: 'rare', power: 64, pose: 'rear_up' },
    sheetPoses: [['gallop', 'side', 0.02], ['gallop', 'side', 0.5], ['rear_up', 'side'], ['halt', 'side'], ['head_lantern_look', 'side'], ['call_name', 'front'], ['attack', 'side', 0.35], ['reveal', 'front'], ['hurt', 'side', 0.25], ['victory', 'side'], ['react_angry', 'front'], ['defeat', 'side']],
  };
}
