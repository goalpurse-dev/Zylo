// MUMMY (nightmare): our own design (not a film look). Thin and tall, wrapped in pale linen bandages with darker
// stripes, a gold-and-lapis collar, dark gaps between the wraps where amber eyes glint, loose bandage ends that lash
// like ropes, sand trickling from the joints. A slow dragging shuffle.
// Rule: it wakes when something is taken from its tomb and follows whoever took it, anywhere.
import { S, ellipse, rrect, blob, stroke, poly, clip, strands } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

const wraps = (x0, x1, y0, y1, n, fill = 'wrap.s') => Array.from({ length: n }, (_, i) => { const y = y0 + ((y1 - y0) * (i + 0.5)) / n; return S(stroke([[x0, y - 3], [x1, y + 3]], 2.2, 2.2), fill); });

export default function build() {
  const palette = { skin: '#cbbd98', wrap: '#cbbd98', top: '#cbbd98', bottom: '#c2b38c', shoe: '#b8a982', gold: '#d6a83f', lapis: '#2f5fa8', gap: '#1a140e', eye: '#1a140e', iris: '#ffb347', mouth: '#1a140e', lip: '#a89a76', sand: '#d9c08a', rim: '#fff0c8' };
  const rig = biped({
    dims: { hip: 140, torso: 86, shoulder: 27, hipW: 10, neck: 8, headR: 28, headH: 34, headY: 34, armU: 56, armL: 54, legU: 68, legL: 64, limbR: 9.5, legR: 10.5 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const head = back
        ? [S(ellipse(0, hy, d.headR, d.headH), 'wrap'), ...wraps(-26, 26, hy - 30, hy + 30, 6)]
        : side
          ? [S(ellipse(2, hy, d.headR * 0.9, d.headH), 'wrap'), ...wraps(-22, 26, hy - 30, hy + 30, 6), S(rrect(4, hy - 6, 24, 8, 4), 'gap')]
          : [S(ellipse(0, hy, d.headR, d.headH), 'wrap'), ...wraps(-26, 26, hy - 30, hy + 30, 6), S(rrect(-22, hy - 8, 44, 10, 5), 'gap'), S(stroke([[-26, hy + 10], [26, hy + 2]], 6, 6), 'wrap')];
      const collar = side ? [S(blob([[-14, -T + 2], [16, -T + 2], [18, -T + 16], [-14, -T + 16]]), 'gold')] : [S(blob([[-sw - 2, -T + 2], [sw + 2, -T + 2], [sw - 4, -T + 22], [0, -T + 30], [-sw + 4, -T + 22]], { tension: 0.5 }), 'gold'), ...[-14, -5, 5, 14].map((x) => S(rrect(x - 2.5, -T + 8, 5, 10, 2), 'lapis'))];
      const torso = side
        ? [S(blob([[-14, 14], [-15, -T + 12], [-6, -T], [10, -T + 2], [16, -T + 30], [14, 14]]), 'wrap'), ...wraps(-14, 15, -T + 10, 12, 7), ...collar]
        : [S(blob([[-sw - 2, 14], [-sw - 2, -T + 12], [-sw + 6, -T], [sw - 6, -T], [sw + 2, -T + 12], [sw + 2, 14]], { tension: 0.6 }), 'wrap'), ...wraps(-sw - 1, sw + 1, -T + 10, 12, 8), ...(back ? [] : collar)];
      const limbW = (len, r, far) => [S(rrect(-r, -2, r * 2, len + 4, r), far ? 'wrap.s' : 'wrap'), ...wraps(-r + 1, r - 1, 2, len - 2, Math.round(len / 12))];
      const foot = (fill) => (side ? [S(blob([[-8, -8], [10, -8], [20, 4], [-8, 6]], { tension: 0.5 }), fill)] : [S(rrect(-10, -8, 20, 14, 6), fill)]);
      return { head, torso, armUR: limbW(d.armU, 9.5, false), armUL: limbW(d.armU, 9.5, side), armLR: limbW(d.armL, 8.5, false), armLL: limbW(d.armL, 8.5, side), legUR: limbW(d.legU, 10.5, false), legUL: limbW(d.legU, 10.5, side), legLR: limbW(d.legL, 9.5, false), legLL: limbW(d.legL, 9.5, side), footR: foot('wrap'), footL: foot(side ? 'wrap.s' : 'wrap') };
    },
    // loose bandage ends (they lash out in bandage_lash)
    chains: (view, d) => [...strands('armLR', [[0, d.armL - 6, 5, 100]], { fill: 'wrap', w1: 7, w2: 4, seg: 11, z: 5.2, amp: 16, freq: 0.6, gravity: 0.4 }), ...strands('torso', [[view === 'side' ? -12 : 14, -20, 5, 110]], { fill: 'wrap', w1: 7, w2: 4, seg: 12, z: 4.1, amp: 14, gravity: 0.5 }), ...strands('head', [[view === 'side' ? -20 : -20, -d.headY + 10, 4, 120]], { fill: 'wrap', w1: 6, w2: 3, seg: 10, z: 6.2, amp: 12 })],
  });
  const swaps = { ...face(rig.dims, { eyeX: 11, eyeY: rig.dims.headY + 3, eyeW: 4, eyeH: 3, iris: 1, noWhites: true, browY: rig.dims.headY + 10, mouthY: rig.dims.headY - 24, browFill: 'wrap.s', glow: '#ffcf6a', lid: 'gap', irisFill: 'iris' }), hand: hands('wrap', { nails: '#a89a76' }) };
  const reach = { armUR: 80, armLR: 6, armUL: 74, armLL: 10, torso: 6, head: 6 };
  const actions = {
    idle: clip(3, [[0, { torso: 6, head: 10, armUR: 6, armUL: 6, armLR: 16, armLL: 16 }], [0.5, { torso: 8, head: 14, armUR: 8, armUL: 8, armLR: 18, armLL: 18 }, { root: [0, 2] }], [1, { torso: 6, head: 10, armUR: 6, armUL: 6, armLR: 16, armLL: 16 }]], { loop: true }),
    shuffle: clip(1.6, [[0, { ...reach, legUR: 14, legUL: -6, legLL: 10 }], [0.5, { ...reach, legUR: -4, legUL: 10, legLL: 30, head: 12 }, { root: [0, -3] }], [1, { ...reach, legUR: 14, legUL: -6, legLL: 10 }]], { loop: true }),
    bandage_lash: clip(1.0, [[0, reach], [0.4, { ...reach, armUR: 60, armLR: 30 }, { swaps: { eyes: 'glow' }, fx: { writhe: 1 } }], [0.6, { ...reach, armUR: 90, armLR: 0, 'armLR.sy': 2.4 }, { swaps: { eyes: 'glow', handR: 'claw' }, fx: { writhe: 1, reach: 1 } }], [1, { ...reach, 'armLR.sy': 1 }, { swaps: { eyes: 'glow' } }]]),
    sand_burst: clip(1.2, [[0, {}], [0.4, { torso: -10, head: -20, armUR: 120, armUL: 120, armLR: 30, armLL: 30 }, { swaps: { eyes: 'glow', mouth: 'scream' }, fx: { tremble: 0.8, sand: 1, glow: 1 } }], [1, { torso: -6, head: -16, armUR: 110, armUL: 110 }, { swaps: { eyes: 'glow', mouth: 'open' }, fx: { sand: 1 } }]], { hold: true }),
    rise_from_sarcophagus: clip(2.0, [[0, {}, { rot: -90, root: [120, -30], swaps: { eyes: 'closed' } }], [0.5, { torso: 30, armUR: 80, armUL: 80 }, { rot: -45, root: [60, -10], swaps: { eyes: 'glow' } }], [1, reach, { swaps: { eyes: 'glow' } }]], { hold: true }),
    attack: clip(0.9, [[0, reach], [0.45, { ...reach, torso: 24, armUR: 100, armUL: 96 }, { root: [24, 0], swaps: { handR: 'claw', handL: 'claw', eyes: 'glow', mouth: 'scream' } }], [1, { ...reach, torso: 14 }, { root: [16, 0] }]]),
  };
  actions.move = actions.shuffle; actions.signature_ability = actions.bandage_lash; actions.reveal = actions.rise_from_sarcophagus;
  return {
    id: 'mummy', name: 'Mummy', role: 'nightmare', palette, seed: 131, rig, swaps, actions,
    defaultSwaps: { eyes: 'glow', mouth: 'closed', brows: 'angry', handR: 'open', handL: 'open' },
    scale: { height: 1.08, ground: 0, shadow: 46 },
    motion: { gait: 'biped', speed: 45, weight: 0.7, smoothness: 0.9, tics: [], secondary: ['loose bandages sway', 'sand trickles'] },
    lore: {
      rule: 'It wakes when something is taken from its tomb, and follows whoever took it, anywhere.', powers: ['never stops following', 'bandages lash out like ropes', 'sand bursts'],
      weakness: 'Give back what was taken; fire.', limits: ['stops when the taken thing is returned'], sounds: ['dragging feet', 'sand pouring', 'linen tearing'],
      tags: ['curse', 'fire', 'written_word'], weak_tags: ['curse', 'fire', 'written_word', 'give_back'],
    },
    card: { rarity: 'rare', power: 62, pose: 'sand_burst' },
    sheetPoses: [['shuffle', 'side', 0.3], ['bandage_lash', 'side', 0.6], ['sand_burst', 'front', 0.5], ['rise_from_sarcophagus', 'side', 0.5], ['attack', 'side', 0.45], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['react_angry', 'front'], ['look_at', 'front'], ['defeat', 'front']],
  };
}
