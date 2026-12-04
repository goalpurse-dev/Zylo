// OLD STONE BRIDGE over a running river at night: a humped arch bridge with a low parapet (you walk on it), the river
// flowing left to right under the arch (running water: animated streaks), reeds, a lamp at the bridge end, willows.
import { S, rrect, poly, ellipse, blob, stroke, circle, cameras } from './_kit.mjs';

export default function build() {
  const W = 1900, H = 1280, DECK = 760, WATER = 980;
  const stones = [];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 26; i++) stones.push(S(rrect(i * 74 + (r % 2) * 37 - 20, DECK + 14 + r * 34, 70, 30, 4), r % 2 ? '#5a5a62' : '#62626a'));
  const back = [
    S(rrect(0, 0, W, WATER), '#121e34'), S(rrect(0, 400, W, 500), '#1a2a44', { alpha: 0.7 }),
    ...Array.from({ length: 36 }, (_, i) => S(circle((i * 409) % W, 30 + ((i * 181) % 320), 1.4), '#dfe6f5', { alpha: 0.6 })),
    S(circle(1560, 180, 46), '#eef1e6', { glow: true }),
    // far bank trees + willows
    S(poly([[0, 760], ...Array.from({ length: 40 }, (_, i) => [i * 50, 640 - ((i * 29) % 70)]), [W, 760]]), '#0c1712'),
    S(blob([[60, 760], [120, 420], [260, 380], [360, 460], [380, 760]], { tension: 0.6 }), '#16281c'), ...Array.from({ length: 10 }, (_, i) => S(stroke([[120 + i * 24, 460], [110 + i * 26, 700 + (i % 3) * 30]], 3, 1), '#1e3424')),
    // the river
    S(rrect(0, WATER - 120, W, H - WATER + 120), '#0b1a28'), S(rrect(0, WATER - 120, W, 30), '#12283a'),
    // the bridge: arch + deck + parapet
    S(poly([[180, DECK], [1720, DECK], [1720, WATER + 40], [1260, WATER + 40], [1240, 920], [1150, 870], [950, 850], [750, 870], [660, 920], [640, WATER + 40], [180, WATER + 40]]), '#5a5a62'), ...stones,
    S(poly([[640, WATER + 40], [660, 920], [750, 870], [950, 850], [1150, 870], [1240, 920], [1260, WATER + 40]]), '#081420'),
    S(rrect(150, DECK - 80, 1600, 80, 4), '#6a6a72'), ...Array.from({ length: 21 }, (_, i) => S(rrect(150 + i * 76, DECK - 80, 72, 38, 3), '#72727a')), S(rrect(140, DECK - 92, 1620, 16, 6), '#7a7a82'),
    // moss + the lamp at the bridge end
    ...[300, 700, 1100, 1500].map((x) => S(blob([[x, DECK - 80], [x + 40, DECK - 88], [x + 80, DECK - 80], [x + 40, DECK - 70]], { tension: 0.8 }), '#3a5a3a')),
  ];
  const props = {
    river: { z: 'mid', default: 'running', states: { running: [], splash: [] }, surface: { y: 1080, x0: 0, x1: W } },
    lamp: { z: 'mid', default: 'on', states: { on: [S(rrect(1680, 420, 12, 260), '#1e2228'), S(poly([[1664, 420], [1708, 420], [1700, 380], [1672, 380]]), '#ffd99a', { glow: true }), S(rrect(1668, 372, 36, 10, 4), '#1e2228')], off: [S(rrect(1680, 420, 12, 260), '#1e2228'), S(poly([[1664, 420], [1708, 420], [1700, 380], [1672, 380]]), '#4a4a44'), S(rrect(1668, 372, 36, 10, 4), '#1e2228')] } },
  };
  // running water: streaks that the page moves with the particles 'stream'
  const fore = [
    ...Array.from({ length: 14 }, (_, i) => S(stroke([[40 + i * 140, 1250], [30 + i * 140 + (i % 3) * 6, 1120 - (i % 4) * 30]], 3, 1), '#2a4a2e')),
    ...Array.from({ length: 6 }, (_, i) => S(ellipse(40 + i * 140, 1120 - (i % 4) * 30, 5, 18), '#5a4a2e')),
  ];
  return {
    id: 'stone_bridge', name: 'Old stone bridge over a river', size: [W, H], bed: 'river', ambient: 0.48, tint: '#14243a',
    lanes: [{ y: DECK, s: 0.95 }, { y: 1150, s: 1.3, water: true }],
    layers: { back, fore }, props,
    water: { y: WATER - 120, surface: 1080, running: true },
    anchors: {
      bridge_mid: { x: 950, lane: 0, note: 'the top of the bridge' }, bridge_left: { x: 380, lane: 0, note: 'the end of the bridge you came from' }, bridge_right: { x: 1550, lane: 0 },
      parapet: { x: 950, lane: 0, y: DECK - 90, note: 'standing on the low wall' }, lamp: { x: 1686, lane: 0, prop: 'lamp' },
      river: { x: 950, lane: 1, water: true, note: 'in the running river under the arch' }, river_left: { x: 300, lane: 1, water: true }, river_right: { x: 1600, lane: 1, water: true },
      spot_A: { x: 600, lane: 0 }, spot_B: { x: 1200, lane: 0 }, spot_C: { x: 1400, lane: 0 }, offscreen_left: { x: -220, lane: 0 }, offscreen_right: { x: W + 220, lane: 0 },
    },
    lights: [
      { id: 'lamp', kind: 'point', at: [1686, 400], r: 600, color: '#ffd99a', k: 0.8, prop: 'lamp', on: ['on'] },
      { id: 'moon', kind: 'point', at: [1560, 180], r: 1100, color: '#a9c2e6', k: 0.5 },
    ],
    particles: ['stream', 'mist'],
    dressing: [{ x: 400, y: DECK - 92, w: 200, p: 0.6, kinds: ['lantern', 'candle'] }, { x: 1300, y: DECK - 92, w: 60, p: 0.5, kinds: ['bucket', 'box'] }, { x: 950, y: DECK, w: 500, p: 0.8, kinds: ['footprints'] }],
    cameras: cameras(W, H, { wide: { cx: 950, cy: 640, zoom: 1 } }),
  };
}
