// ATTIC: a sloped beam roof, one round window (moon), a bare bulb on a cord, a tall old standing mirror under a sheet
// (GLASS when uncovered), stacked boxes, a trunk, a dress form, an old rocking horse, the floor hatch with a ladder.
import { S, rrect, poly, ellipse, blob, stroke, circle, planks, mirror, cameras } from './_kit.mjs';

export default function build() {
  const W = 1600, H = 1280, FLOOR = 985;
  const back = [
    S(rrect(0, 0, W, FLOOR), '#3a2e28'),
    // sloped roof: two slopes meeting high in the middle, rafters
    S(poly([[0, 0], [W, 0], [W, 520], [800, 60], [0, 520]]), '#1e1814'),
    ...Array.from({ length: 7 }, (_, i) => S(poly([[i * 120, 520 - i * 66], [i * 120 + 26, 520 - i * 66 - 14], [i * 120 + 26, FLOOR], [i * 120, FLOOR]]), '#4a3a2e')),
    ...Array.from({ length: 7 }, (_, i) => S(poly([[W - i * 120, 520 - i * 66], [W - i * 120 - 26, 520 - i * 66 - 14], [W - i * 120 - 26, FLOOR], [W - i * 120, FLOOR]]), '#4a3a2e')),
    S(stroke([[0, 520], [800, 60], [W, 520]], 22, 22), '#5a4636'), S(rrect(0, 520, W, 20), '#4a3a2e'),
    ...planks(0, FLOOR, W, H - FLOOR, '#4a3828', '#33261c', 10),
    // round window
    S(circle(800, 300, 90), '#2a2018'), S(circle(800, 300, 76), '#18294a'), S(circle(830, 280, 20), '#e9edf2', { glow: true }), S(rrect(797, 224, 6, 152), '#2a2018'), S(rrect(724, 297, 152, 6), '#2a2018'),
    // boxes + trunk + dress form + rocking horse
    ...[[90, 120, 110], [210, 100, 90], [140, 90, 70]].map(([x, w, h], i) => S(rrect(x, FLOOR - h - (i === 2 ? 110 : 0), w, h, 3), i % 2 ? '#8a6a4a' : '#a5865a')),
    S(rrect(1100, 880, 220, 105, 8), '#5a3a28'), S(rrect(1100, 860, 220, 30, 10), '#6a4a34'), S(rrect(1200, 880, 20, 30, 3), '#c9b27a'), S(rrect(1110, 900, 200, 6), '#3a2a20'),
    S(ellipse(1420, 700, 46, 70), '#b8a898'), S(rrect(1414, 770, 12, 180), '#2a2a2e'), S(poly([[1390, 985], [1450, 985], [1420, 940]]), '#2a2a2e'),
    S(blob([[300, 980], [520, 980], [500, 990], [320, 990]], { tension: 0.5 }), '#6a4a34'), S(rrect(340, 880, 150, 50, 20), '#c9a87a'), S(ellipse(500, 860, 30, 40), '#c9a87a'), S(rrect(360, 930, 10, 50), '#6a4a34'), S(rrect(460, 930, 10, 50), '#6a4a34'), S(blob([[490, 830], [530, 820], [520, 880]], { tension: 0.6 }), '#5a3a28'),
  ];
  const props = {
    mirror: { z: 'back', default: 'covered', ...(() => { const m = mirror(600, 560, 150, 330, '#6d5638', '#3f5560', 60); return { states: { ...m.states, covered: [S(blob([[580, 560], [690, 520], [770, 570], [790, 900], [740, 930], [600, 920], [570, 900]], { tension: 0.5 }), '#d9d3c4'), S(stroke([[620, 600], [640, 900]], 2, 1), '#b8b2a4'), S(stroke([[720, 600], [740, 900]], 2, 1), '#b8b2a4')] }, glass: m.glass }; })() },
    stand: { z: 'back', default: 'on', states: { on: [S(rrect(590, 890, 170, 14, 4), '#4a3a2a'), S(rrect(600, 900, 10, 85), '#4a3a2a'), S(rrect(740, 900, 10, 85), '#4a3a2a')] } },
    bulb: { z: 'back', default: 'on', states: { on: [S(stroke([[1000, 160], [1000, 420]], 2, 2), '#1a1a1a'), S(circle(1000, 436, 16), '#fff2c4', { glow: true })], flicker: [S(stroke([[1000, 160], [1000, 420]], 2, 2), '#1a1a1a'), S(circle(1000, 436, 16), '#fff2c4', { glow: true })], off: [S(stroke([[1000, 160], [1000, 420]], 2, 2), '#1a1a1a'), S(circle(1000, 436, 16), '#5a5650')] } },
    hatch: { z: 'mid', default: 'open', states: { open: [S(rrect(900, 1060, 220, 120, 4), '#0a0806'), S(rrect(940, 1060, 10, 180), '#6a4a34'), S(rrect(1070, 1060, 10, 180), '#6a4a34'), ...[1090, 1140, 1190].map((y) => S(rrect(940, y, 140, 8, 2), '#6a4a34')), S(poly([[900, 1060], [1120, 1060], [1150, 1000], [930, 1000]]), '#4a3828')], closed: [S(rrect(900, 1060, 220, 120, 4), '#3a2a1e'), S(rrect(1000, 1110, 20, 12, 3), '#8a8a8a')] } },
  };
  const fore = [S(rrect(0, 1236, W, 44), '#120e0c', { alpha: 0.9 }), S(poly([[W, 300], [W, H], [W - 160, H], [W - 60, 400]]), '#1a1410'), S(poly([[0, 300], [0, H], [160, H], [60, 400]]), '#1a1410')];
  return {
    id: 'attic', name: 'Attic', size: [W, H], bed: 'house', ambient: 0.44, tint: '#2a2018',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 95, s: 1.2 }, { y: FLOOR + 200, s: 1.38 }],
    layers: { back, fore }, props,
    anchors: {
      mirror: { x: 675, lane: 0, prop: 'mirror', note: 'a tall old mirror, covered with a sheet until someone pulls it off' }, trunk: { x: 1210, lane: 0 }, boxes: { x: 180, lane: 0 },
      dress_form: { x: 1420, lane: 0 }, rocking_horse: { x: 420, lane: 0 }, window: { x: 800, lane: 0 }, hatch: { x: 1010, lane: 2, prop: 'hatch', note: 'the floor hatch, the only way down' },
      spot_A: { x: 400, lane: 2 }, spot_B: { x: 900, lane: 1 }, spot_C: { x: 1300, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'bulb', kind: 'point', at: [1000, 436], r: 620, color: '#fff2c4', k: 0.85, prop: 'bulb', on: ['on', 'flicker'], flicker: 'buzz' },
      { id: 'moon', kind: 'window', at: [800, 300], to: [700, 1100], r: 260, color: '#9fb8ff', k: 0.45 },
      { id: 'hatch', kind: 'point', at: [1010, 1100], r: 200, color: '#ffcf8a', k: 0.4, prop: 'hatch', on: ['open'] },
    ],
    particles: ['dust'],
    dressing: [
      { x: 1210, y: 860, w: 160, n: 2, kinds: ['candle', 'books', 'box', 'frame'] }, { x: 180, y: 765, w: 100, n: 2, kinds: ['books', 'box', 'figure', 'candle'] },
      { x: 300, y: 1000, w: 80, p: 0.8, kinds: ['box', 'clothes', 'shoes'] }, { x: 1500, y: 1000, w: 60, p: 0.8, kinds: ['box', 'bucket'] }, { x: 1000, y: 680, w: 60, p: 0.8, kinds: ['frame', 'clock'] },
      { x: 520, y: 500, w: 30, p: 0.7, kinds: ['crack', 'stain'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 800, cy: 640, zoom: 1 } }),
  };
}
