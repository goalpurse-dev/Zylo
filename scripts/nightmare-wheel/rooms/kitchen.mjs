// KITCHEN at night: the open fridge's light (the main light), a window over the sink (GLASS), an old stove with a
// kettle and a fire box (cold / glow / flare), hanging pans, a table with chairs, checker floor, (no door: the way out is off screen).
import { S, rrect, poly, ellipse, blob, stroke, circle, wall, tiles, lampShapes, cameras } from './_kit.mjs';

export default function build() {
  const W = 1600, H = 1280, FLOOR = 985;
  const back = [
    ...wall(0, 0, W, FLOOR, '#3c4440', '#38403c', 80),
    ...tiles(0, 520, 1000, 300, '#c9cbc2', '#a9aba2', 40),
    S(rrect(0, FLOOR - 20, W, 20), '#262a28'),
    ...tiles(0, FLOOR, W, H - FLOOR, '#4a4a52', '#2e2e34', 70),
    // counters + cupboards (left), sink under the window
    S(rrect(0, 330, 1000, 190, 4), '#5a4a3a'), ...[0, 1, 2, 3, 4].map((i) => S(rrect(14 + i * 198, 344, 184, 162, 4), '#6a5846')), ...[0, 1, 2, 3, 4].map((i) => S(rrect(178 + i * 198, 420, 6, 30, 3), '#c9b27a')),
    S(rrect(0, 820, 1000, 26, 3), '#8a8278'), S(rrect(0, 846, 1000, 139), '#5a4a3a'), ...[0, 1, 2, 3, 4].map((i) => S(rrect(14 + i * 198, 860, 184, 112, 4), '#6a5846')),
    S(rrect(330, 800, 240, 26, 6), '#9aa2a6'), S(stroke([[450, 800], [450, 750], [480, 742], [500, 760]], 6, 5), '#b8c0c4'),
    // hanging pans rail
    S(rrect(1060, 360, 300, 8, 4), '#5a5a60'), ...[1090, 1170, 1250, 1330].map((x, i) => [S(stroke([[x, 368], [x, 400 + i * 6]], 2, 2), '#2a2a2e'), S(circle(x, 430 + i * 6, 26 + (i % 2) * 6), '#3a3a40'), S(rrect(x - 3, 400 + i * 6, 6, 16), '#3a3a40')]).flat(),
  ];
  const win = { x: 340, y: 560, w: 220, h: 200 };
  const props = {
    window: { z: 'back', default: 'night', states: { night: [S(rrect(win.x - 12, win.y - 12, win.w + 24, win.h + 24, 4), '#2a2a2a'), S(rrect(win.x, win.y, win.w, win.h, 2), '#15243e'), S(circle(500, 600, 20), '#e9edf2', { glow: true }), S(rrect(win.x + win.w / 2 - 3, win.y, 6, win.h), '#2a2a2a'), S(rrect(win.x, win.y + win.h / 2 - 3, win.w, 6), '#2a2a2a')] }, glass: win },
    fridge: {
      z: 'mid', default: 'open',
      states: {
        closed: [S(rrect(1400, 480, 180, 505, 12), '#d9dcd6'), S(rrect(1400, 650, 180, 6), '#b9bcb6'), S(rrect(1414, 520, 8, 100, 4), '#9a9c96'), S(rrect(1414, 680, 8, 140, 4), '#9a9c96'), S(rrect(1440, 540, 40, 30, 3), '#f4e27a'), S(rrect(1500, 700, 34, 44, 3), '#7fd1ff')],
        open: [S(rrect(1400, 480, 180, 505, 12), '#fdf8e6', { glow: true }), ...[580, 690, 800].map((y) => S(rrect(1410, y, 160, 6, 2), '#c9ccc6')), S(rrect(1420, 540, 40, 40, 4), '#c95a5a'), S(rrect(1480, 650, 30, 40, 4), '#e9e5dc'), S(rrect(1430, 760, 60, 40, 6), '#7a9a5a'), S(poly([[1400, 480], [1300, 450], [1300, 1010], [1400, 985]]), '#c9ccc6'), S(rrect(1318, 560, 8, 140, 4), '#9a9c96')],
      },
    },
    stove: {
      z: 'mid', default: 'glow',
      states: {
        cold: [S(rrect(1060, 700, 260, 285, 8), '#3a3a40'), S(rrect(1080, 780, 220, 120, 6), '#202024'), S(rrect(1050, 690, 280, 18, 4), '#4a4a52'), S(ellipse(1140, 690, 40, 6), '#1a1a1e'), S(ellipse(1240, 690, 40, 6), '#1a1a1e'), S(blob([[1220, 690], [1210, 650], [1250, 640], [1272, 660], [1262, 690]], { tension: 0.6 }), '#b8c0c4')],
        glow: [S(rrect(1060, 700, 260, 285, 8), '#3a3a40'), S(rrect(1080, 780, 220, 120, 6), '#202024'), S(rrect(1100, 800, 180, 80, 4), '#ff8a3c', { glow: true }), S(rrect(1050, 690, 280, 18, 4), '#4a4a52'), S(ellipse(1140, 690, 40, 6), '#1a1a1e'), S(ellipse(1240, 690, 40, 6), '#1a1a1e'), S(blob([[1220, 690], [1210, 650], [1250, 640], [1272, 660], [1262, 690]], { tension: 0.6 }), '#b8c0c4')],
        flare: [S(rrect(1060, 700, 260, 285, 8), '#3a3a40'), S(rrect(1080, 780, 220, 120, 6), '#ffb35c', { glow: true }), S(blob([[1090, 780], [1130, 640], [1170, 720], [1200, 600], [1240, 720], [1280, 650], [1300, 780]], { tension: 0.5 }), '#ffcf6a', { glow: true }), S(rrect(1050, 690, 280, 18, 4), '#4a4a52')],
      },
    },
    table: { z: 'fore', default: 'on', states: { on: [S(rrect(560, 1000, 420, 24, 6), '#6a4a32'), S(rrect(590, 1024, 18, 220), '#4a3424'), S(rrect(932, 1024, 18, 220), '#4a3424'), S(ellipse(700, 996, 40, 8), '#e9e5dc'), S(rrect(820, 966, 24, 30, 4), '#c95a5a')] } },
    light: { z: 'back', default: 'off', states: lampShapes(760, 200, 'ceiling') },
  };
  const fore = [S(rrect(0, 1236, W, 44), '#101210', { alpha: 0.9 }), S(rrect(470, 900, 40, 340, 8), '#3a2a20'), S(rrect(440, 880, 100, 20, 6), '#4a3424')];
  return {
    id: 'kitchen', name: 'Kitchen at night', size: [W, H], bed: 'house', ambient: 0.44, tint: '#1a2a2a',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 95, s: 1.2 }, { y: FLOOR + 200, s: 1.38 }],
    layers: { back, fore }, props,
    anchors: {
      fridge: { x: 1490, lane: 0, prop: 'fridge', note: 'the open fridge lights the room' }, stove: { x: 1190, lane: 0, prop: 'stove' }, sink: { x: 450, lane: 0 }, window: { x: 450, lane: 0, prop: 'window' },
      table: { x: 770, lane: 2, prop: 'table' }, counter: { x: 160, lane: 0 }, pans: { x: 1210, lane: 0 }, corner_dark: { x: 40, lane: 1 },
      spot_A: { x: 420, lane: 2 }, spot_B: { x: 900, lane: 1 }, spot_C: { x: 1250, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'fridge', kind: 'point', at: [1460, 700], r: 680, color: '#f4f1de', k: 0.95, prop: 'fridge', on: ['open'] },
      { id: 'stove', kind: 'point', at: [1190, 840], r: 360, color: '#ff8a3c', k: 0.8, prop: 'stove', on: ['glow', 'flare'], flicker: 'candle' },
      { id: 'light', kind: 'point', at: [760, 220], r: 700, color: '#f3e9c8', k: 0.8, prop: 'light', on: ['on'] },
      { id: 'moon', kind: 'window', at: [450, 660], to: [700, 1180], r: 260, color: '#9fb8ff', k: 0.4 },
    ],
    particles: ['dust'],
    dressing: [
      { x: 160, y: 820, w: 260, n: 4, kinds: ['bottle', 'mug', 'plant', 'box', 'bottle', 'candle'] }, { x: 760, y: 820, w: 300, n: 4, kinds: ['mug', 'bottle', 'bottle', 'plant', 'box'] },
      { x: 500, y: 330, w: 400, n: 5, kinds: ['bottle', 'plant', 'box', 'mug', 'books'] }, { x: 1210, y: 260, w: 60, kinds: ['clock'] }, { x: 1490, y: 470, w: 120, n: 2, kinds: ['box', 'bottle', 'plant'] },
      { x: 1490, y: 600, w: 100, p: 0.9, kinds: ['sticky'] }, { x: 1010, y: 640, w: 20, kinds: ['switch'] }, { x: 620, y: 700, w: 20, kinds: ['outlet'] },
      { x: 1000, y: 1000, w: 60, p: 0.8, kinds: ['bucket', 'box', 'shoes'] }, { x: 840, y: 120, w: 30, p: 0.7, kinds: ['crack', 'stain'] }, { x: 1350, y: 560, w: 30, kinds: ['calendar'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 800, cy: 640, zoom: 1 } }),
  };
}
