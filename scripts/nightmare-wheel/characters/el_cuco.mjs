// EL CUCO (nightmare): our own design from the Iberian / Latin American folklore. A tall shapeless shadow with ragged
// edges, long thin arms, two glowing amber eyes, a sack over its shoulder; sometimes it shows a carved gourd head.
// Hides under beds, in closets, on roofs; its shadow stretches across walls. It takes kids who are not asleep.
// Weakness: it must leave if you are truly asleep; lullabies.
import { S, ellipse, rrect, blob, stroke, poly, clip, strands } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#16121c', shadow: '#433a54', top: '#433a54', bottom: '#433a54', shoe: '#433a54', gourd: '#d98a2a', carve: '#ffd27a', eye: '#16121c', iris: '#ffb347', mouth: '#000000', lip: '#16121c', rim: '#c8b8ff' };
  const rig = biped({
    dims: { hip: 150, torso: 100, shoulder: 28, hipW: 10, neck: 8, headR: 30, headH: 36, headY: 34, armU: 66, armL: 64, legU: 72, legL: 70, limbR: 8, legR: 9 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const head = [S(blob([[-32, hy + 30], [-34, hy - 10], [-14, hy - 44], [10, hy - 46], [32, hy - 16], [30, hy + 30], [10, hy + 40], [-12, hy + 36]], { tension: 0.7 }), 'shadow'),
        // (owner 2026-12-05) the dark hood opening so the glowing eyes sit in a void
        ...(back ? [] : [S(blob(side ? [[0, hy - 22], [26, hy - 14], [28, hy + 22], [6, hy + 30], [-2, hy + 4]] : [[-20, hy - 20], [20, hy - 20], [24, hy + 16], [0, hy + 32], [-24, hy + 16]], { tension: 0.6 }), 'skin')])];
      const torso = side
        ? [S(blob([[-22, 30], [-24, -T + 10], [-6, -T - 4], [16, -T + 6], [22, -T + 40], [16, 30]], { tension: 0.6 }), 'shadow')]
        : [S(blob([[-sw - 12, 30], [-sw - 8, -T + 10], [-sw + 6, -T - 4], [sw - 6, -T - 4], [sw + 8, -T + 10], [sw + 12, 30]], { tension: 0.6 }), 'shadow')];
      // a ragged hem instead of legs; the legs only show as thin shadow
      const hem = S(poly([[-40, -10], [40, -10], [44, d.hip - 20], ...Array.from({ length: 9 }, (_, i) => [40 - i * 10, d.hip - (i % 2 ? 0 : 26)]), [-44, d.hip - 20]]), 'shadow');
      return { head, torso, pelvis: [hem], legUR: [], legLR: [], legUL: [], legLL: [], footR: [], footL: [] };
    },
    chains: (view, d) => strands('torso', [[-26, -d.torso + 10, 4, 160], [26, -d.torso + 10, 4, 20], [-30, -20, 4, 140], [30, -20, 4, 40]], { fill: 'shadow', w1: 10, w2: 2, seg: 10, z: 3.9, amp: 20, freq: 0.6, gravity: 0.1 }),
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 6, eyeH: 4.5, iris: 1, noWhites: true, browY: rig.dims.headY + 12, browFill: 'shadow', glow: '#ffb347', lid: 'shadow', mouthFill: 'mouth' }), hand: hands('shadow', { nails: '#433a54', size: 1.2 }) };
  // the carved gourd head (a swap slot on the head: none / on)
  for (const v of ['front', 'side', 'back']) rig.views[v].slots.gourd = { part: 'head', dz: 0.5 };
  const hy = -rig.dims.headY;
  const gourd = [S(ellipse(0, hy, 32, 30), 'gourd'), S(rrect(-3, hy - 40, 6, 12, 2), '#4a6a2a'), ...[-1, 1].map((s) => S(poly([[s * 8, hy - 8], [s * 20, hy - 4], [s * 14, hy + 4]]), 'carve', { glow: true })), S(poly([[-16, hy + 10], [16, hy + 10], [10, hy + 20], [4, hy + 14], [0, hy + 22], [-4, hy + 14], [-10, hy + 20]]), 'carve', { glow: true })];
  swaps.gourd = { none: { front: [] }, on: { front: gourd, side: gourd, back: [S(ellipse(0, hy, 32, 30), 'gourd')] } };
  const loom = { torso: 10, head: 10, armUR: 14, armUL: 14, armLR: 20, armLL: 20 };
  const actions = {
    idle: clip(3, [[0, loom, { swaps: { eyes: 'glow' } }], [0.5, { ...loom, head: 14, torso: 12 }, { root: [0, 2], swaps: { eyes: 'glow' } }], [1, loom, { swaps: { eyes: 'glow' } }]], { loop: true }),
    shadow_stretch: clip(1.6, [[0, loom, { swaps: { eyes: 'glow' } }], [1, { ...loom, 'torso.sy': 1.7, armUR: 120, armUL: 120, armLR: 10, armLL: 10, 'armLR.sy': 1.6, 'armLL.sy': 1.6 }, { swaps: { eyes: 'glow', handR: 'claw', handL: 'claw' }, fx: { alpha: 0.85 } }]], { hold: true }),
    peek_from_under_bed: clip(1.2, [[0, {}, { rot: -90, root: [-120, -10], swaps: { eyes: 'closed' } }], [1, { head: -20, armUR: 30, armLR: 60 }, { rot: -90, root: [-80, -10], swaps: { eyes: 'glow', handR: 'claw' } }]], { hold: true }),
    open_sack: clip(1.4, [[0, { ...loom, armUL: 40, armLL: 70 }, { swaps: { holdL: 'sack', handL: 'grip', eyes: 'glow' } }], [0.5, { ...loom, armUL: 90, armLL: 40, armUR: 60, armLR: 60 }, { swaps: { holdL: 'sack', handL: 'grip', handR: 'open', eyes: 'glow' } }], [1, { ...loom, armUL: 100, armLL: 30, armUR: 70, armLR: 40 }, { swaps: { holdL: 'sack', handL: 'grip', handR: 'claw', eyes: 'glow', gourd: 'on' } }]], { hold: true }),
    closet_creak: clip(1.2, [[0, {}, { root: [-40, 0], fx: { alpha: 0.3 } }], [1, { torso: -20, head: -10, armUR: 60, armLR: 30 }, { root: [0, 0], swaps: { eyes: 'glow', handR: 'claw' }, fx: { alpha: 1 } }]], { hold: true }),
    attack: clip(0.8, [[0, loom], [0.4, { torso: 30, armUR: 110, armUL: 110, armLR: 0, armLL: 0, 'armLR.sy': 1.5, 'armLL.sy': 1.5 }, { root: [40, 0], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow', gourd: 'on' } }], [1, { ...loom, torso: 16 }, { root: [26, 0], swaps: { eyes: 'glow' } }]]),
  };
  actions.signature_ability = actions.open_sack;
  return {
    id: 'el_cuco', name: 'El Cuco', role: 'nightmare', palette, seed: 163, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'closed', brows: 'calm', handR: 'open', handL: 'grip', holdL: 'sack', gourd: 'none' },
    scale: { height: 1.15, ground: 0, shadow: 30 },
    motion: { gait: 'glide', speed: 65, weight: 0.2, smoothness: 1, tics: [], secondary: ['ragged edges drift like smoke'] },
    lore: {
      rule: 'It takes kids who are not asleep.', powers: ['hides under beds, in closets, on roofs', 'its shadow stretches across walls'],
      weakness: 'It must leave if you are truly asleep; lullabies.', limits: ['powerless over a sleeper'], sounds: ['a closet door creaking', 'a sack dragging', 'a low hum'],
      tags: ['sleep', 'darkness', 'music'], weak_tags: ['sleep', 'music', 'light', 'dreams'],
    },
    card: { rarity: 'common', power: 52, pose: 'shadow_stretch' },
    sheetPoses: [['shadow_stretch', 'front'], ['peek_from_under_bed', 'side'], ['open_sack', 'front'], ['closet_creak', 'side'], ['attack', 'side', 0.4], ['move', 'side', 0.3], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['defeat', 'front']],
  };
}
