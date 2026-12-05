// THE PROTAGONIST ("you"): our own design. A young teen with a big curly hair puff + one cowlick curl, a teal jacket
// over a cream hoodie (hood bunched at the neck, drawstrings that swing), the Zyvo badge, dark jeans, chunky white
// sneakers. Readable face: big eyes, strong brows. NOT a beanie + round glasses.
import { S, ellipse, circle, rrect, blob, stroke, poly } from '../shapes.js';
import { biped, face, hands } from './biped.mjs';

const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });

/** the curly puff: overlapping circles on the top/back of the head */
function puff(cx, cy, list, fill) { return list.map(([x, y, r]) => S(circle(cx + x, cy + y, r), fill)); }

export const zBadge = (x, y, r = 6.5) => [
  S(circle(x, y, r), 'badge', { keep: [x, y] }),
  S(poly([[x - r * 0.45, y - r * 0.45], [x + r * 0.45, y - r * 0.45], [x + r * 0.45, y - r * 0.2], [x - r * 0.1, y + r * 0.25], [x + r * 0.45, y + r * 0.25], [x + r * 0.45, y + r * 0.47], [x - r * 0.45, y + r * 0.47], [x - r * 0.45, y + r * 0.22], [x + r * 0.08, y - r * 0.22], [x - r * 0.45, y - r * 0.22]]), '#ffffff', { keep: [x, y] }),
];

export default function build() {
  const palette = { skin: '#c4875e', hair: '#2a1c18', top: '#2f7268', shirt: '#e9dfc9', bottom: '#2c3140', shoe: '#ece6d9', sole: '#b9b1a1', eye: '#f6f1e7', iris: '#3b2517', mouth: '#4c1d24', lip: '#7d3f37', badge: '#7b4dff', rim: '#d6e4ff' };
  const rig = biped({
    views: ['front', 'q3', 'side', 'back'],
    parts: (view, d, { side, back, q3, sx, sw }) => {
      const T = d.torso;
      const head = [];
      const hy = -d.headY;
      if (back) {
        head.push(S(ellipse(0, hy, d.headR, d.headH), 'skin'));
        head.push(...puff(0, hy - 6, [[0, -18, 30], [-20, -8, 20], [20, -8, 20], [-14, 10, 20], [14, 10, 20], [0, 8, 24]], 'hair'));
        head.push(S(ellipse(-36, hy + 2, 6, 9), 'skin'), S(ellipse(36, hy + 2, 6, 9), 'skin'));
      } else if (side) {
        head.push(...puff(0, hy - 4, [[-10, -18, 28], [-24, -2, 22], [-20, 14, 16]], 'hair'));
        head.push(S(ellipse(2, hy, d.headR * 0.95, d.headH), 'skin'));
        head.push(S(blob([[30, hy - 6], [38, hy + 4], [33, hy + 8]]), 'skin'));
        head.push(S(ellipse(-6, hy + 2, 6, 8.5), 'skin'), S(ellipse(-6, hy + 2, 3, 5), 'skin.s'));
        head.push(...puff(0, hy - 4, [[-2, -26, 22], [14, -30, 16], [26, -22, 12]], 'hair'));
        head.push(S(stroke([[22, hy - 46], [32, hy - 56], [40, hy - 50], [34, hy - 44]], 4, 2), 'hair'));
      } else {
        const ox = q3 ? 6 : 0;
        head.push(...puff(ox, hy - 4, [[-28, -10, 18], [28, -10, 18]], 'hair'));
        head.push(S(ellipse(q3 ? -34 : -36, hy + 3, 6, 9), 'skin'), ...(q3 ? [] : [S(ellipse(36, hy + 3, 6, 9), 'skin')]));
        head.push(S(ellipse(ox * 0.4, hy, q3 ? d.headR * 0.96 : d.headR, d.headH), 'skin'));
        // shade on the far cheek
        head.push(S(blob([[d.headR * 0.8 + ox * 0.4, hy - 18], [d.headR * 0.99 + ox * 0.4, hy + 2], [d.headR * 0.72 + ox * 0.4, hy + 28], [d.headR * 0.78 + ox * 0.4, hy + 4]]), 'skin.s'));
        head.push(S(ellipse(2 + ox * 1.6, hy + 11, 3.2, 2.4), 'skin.s'));
        head.push(...puff(ox, hy - 4, [[-18, -36, 20], [0, -41, 22], [18, -36, 20], [-31, -22, 14], [31, -22, 14], [-8, -31, 15], [12, -30, 13]], 'hair'));
        head.push(S(stroke([[ox + 8, hy - 52], [ox + 18, hy - 64], [ox + 28, hy - 58], [ox + 22, hy - 50]], 4.5, 2), 'hair'));
      }
      // jacket over the hoodie
      const torso = side
        ? [
          S(blob([[-17, 16], [-19, -T + 10], [-6, -T - 2], [14, -T + 4], [20, -T + 30], [19, 16]]), 'top'),
          S(blob([[-17, 16], [-19, -T + 10], [-11, -T + 2], [-6, 16]]), 'top.s'),
          S(ellipse(-12, -T + 2, 12, 9), 'shirt.s'),
          S(rrect(12, -T + 6, 8, T + 8, 4), 'shirt'),
          ...zBadge(10, -T + 30, 5),
        ]
        : back
          ? [
            S(blob([[-sw - 3, 16], [-sw - 4, -T + 14], [-sw + 6, -T], [sw - 6, -T], [sw + 4, -T + 14], [sw + 3, 16]], { tension: 0.6 }), 'top'),
            S(blob([[sw * 0.35, 16], [sw * 0.5, -T + 4], [sw - 6, -T], [sw + 4, -T + 14], [sw + 3, 16]], { tension: 0.6 }), 'top.s'),
            S(blob([[-20, -T - 2], [20, -T - 2], [16, -T + 26], [0, -T + 34], [-16, -T + 26]]), 'shirt'),
            S(blob([[-12, -T + 6], [12, -T + 6], [0, -T + 26]]), 'shirt.s'),
          ]
          : [
            S(blob([[-sw - 3, 16], [-sw - 4, -T + 14], [-sw + 6, -T], [sw - 6, -T], [sw + 4, -T + 14], [sw + 3, 16]], { tension: 0.6 }), 'top'),
            S(blob([[sw * 0.35, 16], [sw * 0.5, -T + 4], [sw - 6, -T], [sw + 4, -T + 14], [sw + 3, 16]], { tension: 0.6 }), 'top.s'),
            S(rrect(-10 + (q3 ? 6 : 0), -T + 4, 20, T + 12, 5), 'shirt'),
            S(rrect(4 + (q3 ? 6 : 0), -T + 4, 6, T + 12, 3), 'shirt.s'),
            S(ellipse(q3 ? 4 : 0, -T + 1, 24, 8), 'shirt'),
            S(ellipse(q3 ? 4 : 0, -T + 3, 14, 4), 'shirt.s'),
            ...zBadge(sx(-sw * 0.58) + (q3 ? 4 : 0), -T + 30, 6),
          ];
      const cuff = [S(rrect(-8, d.armL - 9, 16, 9, 4), 'shirt')];
      const sneaker = (fill) => (side
        ? [S(blob([[-9, -6], [10, -6], [22, 0], [21, 7], [-9, 7]], { tension: 0.5 }), fill), S(rrect(-10, 4, 33, 5, 2.5), 'sole')]
        : [S(rrect(-11, -6, 22, 13, 6), fill), S(rrect(-11, 4, 22, 5, 2.5), 'sole')]);
      return {
        head, torso,
        armLR: [...(side ? [S(rrect(-8.5, 0, 17, d.armL, 8), 'top')] : [S(rrect(-8.5, 0, 17, d.armL, 8), 'top'), S(rrect(1, 0, 7, d.armL - 4, 3.5), 'top.s')]), ...cuff],
        armLL: [...(side ? [S(rrect(-8.5, 0, 17, d.armL, 8), 'top.s')] : [S(rrect(-8.5, 0, 17, d.armL, 8), 'top'), S(rrect(-8, 0, 7, d.armL - 4, 3.5), 'top.s')]), ...(side ? [S(rrect(-8, d.armL - 9, 16, 9, 4), 'shirt.s')] : cuff)],
        footR: sneaker('shoe'), footL: sneaker(side ? 'sole' : 'shoe'),
      };
    },
    // hoodie drawstrings swing with movement (front + q3)
    chains: (view) => (view === 'front' || view === 'q3'
      ? [-5, 5].map((x) => ({ part: 'torso', at: [x + (view === 'q3' ? 6 : 0), -76], dir: 90, n: 4, seg: 5, w1: 2.4, w2: 2, fill: 'shirt.s', z: 4.5, wave: { amp: 6, freq: 0.6 }, drag: 0.08, gravity: 0.3 }))
      : []),
  });
  const swaps = { ...face(rig.dims, { eyeX: 14, eyeW: 8, eyeH: 9.5 }), hand: hands('skin') };

  const actions = {
    sit: { dur: 0.6, hold: true, keys: [K(0, {}), K(1, { legUR: 88, legLR: 88, legUL: 88, legLL: 88, torso: -4, armUR: 14, armUL: 14, armLR: 50, armLL: 50, 'legUR.sy': 1, 'legUL.sy': 1 }, { root: [0, 52] })] },
    sit_front: { dur: 0.6, hold: true, keys: [K(0, {}), K(1, { 'legUR.sy': 0.3, 'legUL.sy': 0.3, armUR: 10, armUL: 10, armLR: 40, armLL: 40, legUR: 8, legUL: 8 }, { root: [0, 46] })] },
    lie: { dur: 0.8, hold: true, keys: [K(0, {}), K(1, { armUR: 10, armUL: 10, head: -10 }, { rot: -90, root: [150, -22], swaps: { eyes: 'open' } })] },
    hold_phone: { dur: 0.5, hold: true, keys: [K(0, {}), K(1, { armUR: 30, armLR: 128, head: 10, torso: 3 }, { swaps: { handR: 'grip', holdR: 'phone' }, fx: { phone: 1 } })] },
    hold_flashlight: { dur: 0.5, hold: true, keys: [K(0, {}), K(1, { armUR: 82, armLR: 6, torso: 3 }, { swaps: { handR: 'grip', holdR: 'flashlight' }, fx: { cone: 1 } })] },
    type: { dur: 0.5, loop: true, keys: [K(0, { armUR: 52, armLR: 48, armUL: 52, armLL: 44, head: 8, handR: 20, handL: 20 }), K(0.5, { armUR: 54, armLR: 42, armUL: 50, armLL: 50, head: 8, handR: 14, handL: 26 }), K(1, { armUR: 52, armLR: 48, armUL: 52, armLL: 44, head: 8, handR: 20, handL: 20 })] },
    open_door: { dur: 0.9, keys: [K(0, {}), K(0.45, { armUR: 80, armLR: 10, torso: 6 }, { swaps: { handR: 'grip' } }), K(1, { armUR: 60, armLR: 30, torso: 3 }, { root: [10, 0], swaps: { handR: 'open' } })] },
    close_door: { dur: 0.8, keys: [K(0, { armUR: 70, armLR: 20 }, { swaps: { handR: 'open' } }), K(0.6, { armUR: 85, armLR: 0, torso: 10 }, { root: [8, 0], fx: { squash: 0.3 } }), K(1, { armUR: 10, armLR: 10 })] },
    hide_under_covers: { dur: 0.8, hold: true, keys: [K(0, {}), K(1, { armUR: 40, armLR: 140, armUL: 40, armLL: 140, legUR: 60, legLR: 90, legUL: 60, legLL: 90 }, { rot: -90, root: [150, -18], swaps: { eyes: 'wide', brows: 'worried' }, fx: { covers: 1 } })] },
    peek: { dur: 0.7, hold: true, keys: [K(0, {}), K(1, { torso: 24, head: 10, armUR: 40, armLR: 90 }, { swaps: { eyes: 'wide', brows: 'worried', handR: 'grip' } })] },
    back_away: { dur: 1.0, loop: true, keys: [K(0, { legUR: -18, legLR: 16, legUL: 18, legLL: 4, armUR: 30, armUL: 30, armLR: 110, armLL: 110, torso: -8 }, { swaps: { eyes: 'wide', mouth: 'open', brows: 'worried' } }), K(0.5, { legUR: 18, legLR: 4, legUL: -18, legLL: 16, armUR: 34, armUL: 28, armLR: 115, armLL: 108, torso: -8 }, { root: [0, -3], swaps: { eyes: 'wide', mouth: 'open', brows: 'worried' } }), K(1, { legUR: -18, legLR: 16, legUL: 18, legLL: 4, armUR: 30, armUL: 30, armLR: 110, armLL: 110, torso: -8 }, { swaps: { eyes: 'wide', mouth: 'open', brows: 'worried' } })] },
    trip_fall: { dur: 0.8, hold: true, keys: [K(0, {}), K(0.35, { torso: 20, armUR: 120, armUL: 120, legUL: -30 }, { rot: 20, swaps: { eyes: 'wide', mouth: 'scream' } }), K(1, { torso: 10, armUR: 150, armUL: 150, armLR: 30, armLL: 30, legUR: -10, legUL: 30 }, { rot: 84, root: [-150, -26], swaps: { eyes: 'closed', mouth: 'open' }, fx: { squash: 1 } })] },
    cover_eyes: { dur: 0.5, hold: true, keys: [K(0, {}), K(1, { head: 8, torso: 4 }, { ik: { armUR: ['head', [-9, -16]], armUL: ['head', [9, -16]] }, swaps: { zUp: ['armLR', 'armLL', 'handR', 'handL'], eyes: 'closed', brows: 'worried', handR: 'open', handL: 'open', mouth: 'frown' } })] },
    scream: { dur: 0.9, hold: true, keys: [K(0, {}), K(0.25, { head: -16, torso: -10, armUR: 18, armUL: 18, armLR: 20, armLL: 20 }, { swaps: { eyes: 'wide', mouth: 'scream', brows: 'worried', handR: 'fist', handL: 'fist' }, fx: { tremble: 1, squash: 0.5 } }), K(1, { head: -12, torso: -8, armUR: 16, armUL: 16, armLR: 24, armLL: 24 }, { swaps: { eyes: 'wide', mouth: 'scream', brows: 'worried', handR: 'fist', handL: 'fist' }, fx: { tremble: 0.7 } })] },
    sigh: { dur: 1.6, hold: true, keys: [K(0, { torso: -4, head: -6 }, { swaps: { eyes: 'narrow' } }), K(0.4, { torso: -5, head: -8 }, { swaps: { eyes: 'closed', mouth: 'open' } }), K(1, { torso: 8, head: 10, armUR: 2, armUL: 2 }, { root: [0, 3], swaps: { eyes: 'closed', mouth: 'smile', brows: 'worried' } })] },
    look_at_camera: { dur: 0.6, hold: true, keys: [K(0, {}, { view: 'front' }), K(1, { head: 3 }, { view: 'front', swaps: { eyes: 'open', brows: 'raised' } })] },
    signature_ability: { dur: 1.2, hold: true, keys: [K(0, {}), K(0.4, { armUR: 82, armLR: 6 }, { swaps: { handR: 'grip', holdR: 'flashlight' }, fx: { cone: 1 } }), K(1, { armUR: 86, armLR: 4, torso: 6 }, { swaps: { handR: 'grip', holdR: 'flashlight', brows: 'angry' }, fx: { cone: 1 } })] },
  };

  return {
    id: 'you', name: 'You', role: 'protagonist', palette, seed: 11, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'open', handL: 'open' },
    scale: { height: 1.0, ground: 0, shadow: 56 },
    motion: { gait: 'biped', speed: 120, weight: 0.4, smoothness: 0.92, tics: [], secondary: ['drawstrings'] },
    lore: { rule: 'You. The viewer. Any age, anywhere, always awake at the wrong time.', tags: [] },
    card: null,
  };
}
