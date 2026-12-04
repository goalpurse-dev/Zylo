// FINNISH LAKESIDE at night: a wooden dock into a black lake, a log sauna cabin on the shore (door, stove glow inside,
// a small warm window, chimney), birch trees, the moon + its streak on the water, a rowboat, steel tools by the sauna.
import { S, rrect, poly, ellipse, blob, stroke, circle, door, cameras, shade } from './_kit.mjs';

function birch(x, base, h, w = 16) {
  const out = [S(poly([[x - w / 2, base], [x - w * 0.3, base - h], [x + w * 0.3, base - h], [x + w / 2, base]]), '#d9d6cc')];
  for (let y = base - 30; y > base - h + 20; y -= 34 + (x % 17)) out.push(S(rrect(x - w * 0.45 + ((y * 7) % 5), y, w * (0.4 + ((y * 3) % 4) / 10), 5, 2), '#2a2724'));
  out.push(S(blob([[x - 70, base - h + 40], [x, base - h - 40], [x + 80, base - h + 30], [x + 40, base - h + 90], [x - 50, base - h + 90]], { tension: 0.8 }), '#1f3324', { alpha: 0.9 }));
  return out;
}

export default function build() {
  const W = 1800, H = 1280, SHORE = 1010, WATER = 790;
  const sky = [S(rrect(0, 0, W, WATER), '#0f1a30'), S(rrect(0, WATER - 260, W, 260), '#16284a', { alpha: 0.8 }), S(rrect(0, WATER - 110, W, 110), '#1c3656', { alpha: 0.8 })];
  const stars = Array.from({ length: 40 }, (_, i) => S(circle((i * 397) % W, 40 + ((i * 211) % 420), 1.4 + (i % 3) * 0.5), '#dfe6f5', { alpha: 0.6 + (i % 4) * 0.1 }));
  // far shore: a jagged spruce line
  const ridge = [[0, WATER]];
  for (let x = 0; x <= W; x += 30) ridge.push([x, WATER - 40 - ((x * 13) % 47) - (x % 90 === 0 ? 40 : 0)]);
  ridge.push([W, WATER]);
  const back = [
    ...sky, ...stars,
    S(circle(1320, 250, 56), '#eef1e6', { glow: true }), S(circle(1300, 238, 12), '#d7dacd'), S(circle(1338, 268, 8), '#d7dacd'),
    S(poly(ridge), '#0a1410'),
    // the lake
    S(rrect(0, WATER, W, H - WATER), '#0b1824'), S(rrect(0, WATER, W, 40), '#10263a', { alpha: 0.9 }),
    // moon streak
    ...Array.from({ length: 12 }, (_, i) => S(rrect(1320 - 70 + ((i * 37) % 60), WATER + 12 + i * 22, 60 + ((i * 53) % 80), 4, 2), '#cfd8d2', { alpha: 0.45 - i * 0.025 })),
    // the shore (right) + far birches
    S(blob([[980, H], [1000, SHORE - 30], [1100, SHORE - 60], [1400, SHORE - 70], [W, SHORE - 80], [W, H]], { tension: 0.4 }), '#16221a'),
    ...birch(1760, SHORE - 60, 640, 20), ...birch(1080, SHORE - 40, 560, 16),
  ];
  // the sauna cabin: log wall, roof, chimney, small window
  const sauna = [
    S(rrect(1240, 600, 460, 380, 4), '#5a3326'), ...Array.from({ length: 9 }, (_, i) => S(rrect(1240, 612 + i * 42, 460, 6, 3), '#46271d')),
    S(poly([[1210, 610], [1470, 470], [1730, 610]]), '#2a2b30'), S(poly([[1210, 610], [1470, 470], [1480, 486], [1240, 616]]), '#35363c'),
    S(rrect(1600, 470, 40, 90), '#3d3f45'),
    S(rrect(1290, 690, 90, 70, 4), '#2b1a14'),
    S(rrect(1230, 975, 480, 14, 4), '#3a2a22'),
  ];
  const props = {
    sauna_window: { z: 'back', default: 'glow', states: { glow: [S(rrect(1298, 698, 74, 54, 3), '#ffb35c', { glow: true }), S(rrect(1333, 698, 4, 54), '#2b1a14')], dark: [S(rrect(1298, 698, 74, 54, 3), '#1a1d24'), S(rrect(1333, 698, 4, 54), '#2b1a14')] }, glass: { x: 1298, y: 698, w: 74, h: 54 } },
    sauna_door: { z: 'back', default: 'closed', states: door(1460, 700, 120, 275, '#6a4130', '#3d251b', '#1a0d08') },
    stove: { z: 'back', default: 'glow', needs: { sauna_door: ['open', 'ajar'] }, states: { cold: [], glow: [S(rrect(1480, 860, 80, 100, 6), '#2a2a2e'), S(rrect(1495, 900, 50, 34, 4), '#ff8a3c', { glow: true })], flare: [S(rrect(1480, 860, 80, 100, 6), '#2a2a2e'), S(rrect(1495, 880, 50, 54, 4), '#ffd27a', { glow: true }), S(blob([[1500, 880], [1520, 820], [1540, 880]]), '#ffb04a', { glow: true })] } },
    smoke: { z: 'back', default: 'on', states: { on: [S(blob([[1610, 470], [1590, 420], [1630, 360], [1600, 300], [1640, 250], [1660, 300], [1640, 380], [1650, 430], [1630, 470]], { tension: 0.8 }), '#4a5566', { alpha: 0.35 })], off: [] } },
    axe: { z: 'mid', default: 'there', states: { there: [S(stroke([[1215, 985], [1255, 860]], 7, 6), '#7a5532'), S(poly([[1244, 884], [1272, 852], [1292, 870], [1270, 902]]), '#aeb6bf'), S(poly([[1272, 852], [1292, 870], [1282, 878]]), '#e2e8ee'), S(stroke([[1185, 985], [1196, 900]], 6, 5), '#6a4a2e'), S(rrect(1176, 880, 30, 24, 3), '#8f979f')], gone: [S(stroke([[1185, 985], [1196, 900]], 6, 5), '#6a4a2e'), S(rrect(1176, 880, 30, 24, 3), '#8f979f')] } },
    boat: { z: 'mid', default: 'there', states: { there: [S(blob([[330, 1078], [600, 1078], [570, 1112], [370, 1112]], { tension: 0.4 }), '#4a3a30'), S(rrect(360, 1072, 220, 10, 4), '#5d4a3c'), S(stroke([[600, 1080], [640, 1030]], 2, 2), '#c9c0a8')] } },
    water: { z: 'mid', default: 'calm', states: { calm: [], ripple: [], splash: [] }, surface: { y: 1130, x0: 0, x1: 980 } },
  };
  // the dock: planks from the shore out over the water, posts into the lake
  const dock = [
    ...[200, 420, 640, 860].map((x) => S(rrect(x, SHORE + 6, 18, 150), '#2a211b')),
    S(rrect(120, SHORE - 16, 980, 26, 4), '#6a5442'), S(rrect(120, SHORE + 8, 980, 10, 3), '#4b3b2f'),
    ...Array.from({ length: 24 }, (_, i) => S(rrect(124 + i * 40.5, SHORE - 16, 2, 26), '#4b3b2f')),
    // a railing near the shore with a towel over it, a lantern on a tall post, wet footprints along the planks
    ...[900, 1000, 1092].map((x) => S(rrect(x, 930, 8, 66), '#4b3b2f')), S(rrect(896, 926, 206, 7, 3), '#6a5442'),
    S(rrect(932, 930, 50, 7, 3), '#c95a5a'), S(rrect(936, 934, 42, 56, 4), '#c95a5a'), S(rrect(936, 970, 42, 5), '#e9e5dc', { alpha: 0.6 }),
    S(rrect(214, 890, 10, 108), '#2a211b'), S(rrect(212, 892, 26, 5, 2), '#2a211b'),
    S(rrect(228, 896, 3, 8), '#2a2d33'), S(rrect(219, 904, 22, 30, 4), '#ffcf6a', { glow: true }), S(rrect(217, 902, 26, 5, 2), '#2a2d33'), S(rrect(217, 932, 26, 6, 2), '#2a2d33'),
    ...Array.from({ length: 7 }, (_, i) => [S(ellipse(300 + i * 70, 1000 + (i % 2 ? 5 : -3), 9, 3.5), '#2a1e16', { alpha: 0.6 }), S(ellipse(309 + i * 70, 1000 + (i % 2 ? 5 : -3), 4, 2.6), '#2a1e16', { alpha: 0.6 })]).flat(),
  ];
  const fore = [S(blob([[1560, H], [1640, 1180], [1720, 1150], [W, 1140], [W, H]], { tension: 0.6 }), '#0c140e'), ...Array.from({ length: 8 }, (_, i) => S(stroke([[1600 + i * 26, H], [1610 + i * 24 + (i % 2) * 10, 1150 - (i % 3) * 30]], 6, 1), '#101c13'))];
  return {
    id: 'lakeside', name: 'Finnish lakeside: dock + sauna at night', size: [W, H], bed: 'lake', ambient: 0.48, tint: '#14243a',
    lanes: [{ y: SHORE - 12, s: 1.08 }, { y: SHORE + 120, s: 1.3, water: true }],
    layers: { back: [...back, ...sauna], mid: dock, fore }, props,
    water: { y: WATER, surface: 1130 },
    anchors: {
      dock_edge: { x: 170, lane: 0, note: 'the end of the dock over the water' }, dock_mid: { x: 560, lane: 0 }, lake: { x: 260, lane: 1, water: true, note: 'in the water below the dock edge' },
      lake_far: { x: 520, lane: 1, water: true }, boat: { x: 470, lane: 1, prop: 'boat', water: true }, shore: { x: 1080, lane: 0 }, axe: { x: 1230, lane: 0, prop: 'axe' },
      sauna_door: { x: 1520, lane: 0, prop: 'sauna_door' }, sauna_window: { x: 1335, lane: 0, prop: 'sauna_window', y: 725 }, stove: { x: 1520, lane: 0, prop: 'stove', y: 910 },
      birch: { x: 1080, lane: 0 }, corner_dark: { x: 1760, lane: 0 }, spot_A: { x: 380, lane: 0 }, spot_B: { x: 860, lane: 0 }, spot_C: { x: 1380, lane: 0 },
      offscreen_left: { x: -220, lane: 0 }, offscreen_right: { x: W + 220, lane: 0 },
    },
    lights: [
      { id: 'moon', kind: 'point', at: [1320, 250], r: 900, color: '#a9c2e6', k: 0.45 },
      { id: 'lantern', kind: 'point', at: [229, 918], r: 260, color: '#ffcf6a', k: 0.75, flicker: 'candle' },
      { id: 'sauna', kind: 'point', at: [1335, 725], r: 300, color: '#ffa04a', k: 0.7, prop: 'sauna_window', on: ['glow'], flicker: 'candle' },
      { id: 'stove', kind: 'point', at: [1520, 910], r: 260, color: '#ff8a3c', k: 0.9, prop: 'stove', on: ['glow', 'flare'], flicker: 'candle', needs: { sauna_door: ['open', 'ajar'] } },
    ],
    particles: ['mist'],
    dressing: [
      { x: 640, y: 994, w: 160, n: 2, layer: 'mid', kinds: ['bucket', 'rope', 'box', 'shoes'] },
      { x: 1040, y: 994, w: 60, p: 0.7, layer: 'mid', kinds: ['bucket', 'rope'] },
      { x: 1180, y: 984, w: 60, p: 0.8, kinds: ['box', 'bucket', 'rope'] }, { x: 1680, y: 972, w: 60, p: 0.8, kinds: ['bucket', 'box', 'rope'] },
      { x: 1400, y: 840, w: 30, p: 0.6, kinds: ['towel', 'lantern'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 700, cy: 640, zoom: 1 } }),
  };
}
