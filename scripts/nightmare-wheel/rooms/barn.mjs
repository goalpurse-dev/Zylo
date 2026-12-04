// FARMHOUSE BARN at night: red plank walls, big double door open to the moonlit field, a hay loft with a ladder, hay
// bales, a stall gate, a hanging lantern, a water trough, tools on the wall, an old tractor tyre, a goat-pen.
import { S, rrect, poly, ellipse, blob, stroke, circle, planks, cameras } from './_kit.mjs';

export default function build() {
  const W = 1800, H = 1280, FLOOR = 985;
  const back = [
    S(rrect(0, 0, W, FLOOR), '#5a2a22'), ...Array.from({ length: 30 }, (_, i) => S(rrect(i * 60, 0, 4, FLOOR), '#4a2018')),
    // roof beams + the loft floor
    S(rrect(0, 0, W, 60), '#2a1a14'), ...[300, 900, 1500].map((x) => S(poly([[x - 300, 60], [x, 20], [x + 300, 60]]), '#3a241a')),
    S(rrect(0, 380, 620, 30, 3), '#6a4a30'), ...Array.from({ length: 6 }, (_, i) => S(rrect(i * 110, 410, 12, 30), '#4a3020')),
    ...[[20, 300], [130, 300], [240, 300], [60, 220], [170, 220]].map(([x, y]) => S(rrect(x, y, 110, 80, 10), '#c9a85a')), ...[[20, 300], [130, 300], [240, 300], [60, 220], [170, 220]].map(([x, y]) => S(rrect(x + 4, y + 36, 102, 4), '#a6883a')),
    // ladder to the loft
    S(rrect(560, 380, 12, 605), '#7a5a3a'), S(rrect(660, 380, 12, 605), '#7a5a3a'), ...Array.from({ length: 10 }, (_, i) => S(rrect(560, 420 + i * 58, 112, 10, 3), '#7a5a3a')),
    // stall gate + trough + tools
    S(rrect(1350, 700, 400, 16, 4), '#8a6a4a'), S(rrect(1350, 820, 400, 16, 4), '#8a6a4a'), ...[1350, 1550, 1734].map((x) => S(rrect(x, 680, 16, 305), '#6a4a30')), S(stroke([[1366, 716], [1550, 820]], 12, 12), '#8a6a4a'),
    S(poly([[1080, 900], [1300, 900], [1280, 985], [1100, 985]]), '#6a6a72'), S(rrect(1090, 900, 200, 14, 3), '#3a5a6a'),
    S(rrect(1100, 480, 200, 10, 3), '#4a3020'), S(stroke([[1130, 490], [1110, 650]], 5, 5), '#7a5532'), S(poly([[1096, 640], [1126, 640], [1120, 690], [1100, 690]]), '#aeb6bf'), S(stroke([[1200, 490], [1210, 680]], 5, 5), '#7a5532'), ...[0, 1, 2, 3].map((i) => S(stroke([[1196 + i * 8, 680], [1194 + i * 8, 720]], 2.5, 2), '#aeb6bf')), S(circle(1270, 560, 40), '#1a1a1e'), S(circle(1270, 560, 26), '#3a3a40'),
    ...planks(0, FLOOR, W, H - FLOOR, '#4a3a28', '#3a2a1e', 9), ...Array.from({ length: 30 }, (_, i) => S(stroke([[(i * 61) % W, FLOOR + 20 + (i * 37) % 240], [(i * 61) % W + 24, FLOOR + 14 + (i * 37) % 240]], 2, 1.5), '#c9a85a', { alpha: 0.8 })),
  ];
  const props = {
    barn_door: {
      z: 'back', default: 'open',
      states: {
        open: [S(rrect(760, 330, 460, 655), '#16243a'), S(rrect(760, 700, 460, 285), '#1e2e24'), S(circle(1100, 440, 34), '#eef1e6', { glow: true }), S(poly([[760, 700], [880, 650], [1000, 690], [1120, 640], [1220, 700]]), '#101a14'), S(rrect(680, 330, 80, 655), '#7a2a22'), S(rrect(1220, 330, 80, 655), '#7a2a22'), S(rrect(740, 310, 500, 24, 3), '#3a241a')],
        closed: [S(rrect(760, 330, 460, 655), '#7a2a22'), S(stroke([[760, 330], [990, 985]], 12, 12), '#e9e5dc'), S(stroke([[990, 330], [760, 985]], 12, 12), '#e9e5dc'), S(stroke([[990, 330], [1220, 985]], 12, 12), '#e9e5dc'), S(stroke([[1220, 330], [990, 985]], 12, 12), '#e9e5dc'), S(rrect(986, 330, 8, 655), '#3a1a14'), S(rrect(740, 310, 500, 24, 3), '#3a241a')],
      },
    },
    lantern: { z: 'mid', default: 'on', states: { on: [S(stroke([[440, 60], [440, 500]], 2, 2), '#1a1a1a'), S(rrect(424, 500, 32, 44, 5), '#ffcf6a', { glow: true }), S(rrect(420, 496, 40, 8, 3), '#2a2d33'), S(rrect(420, 540, 40, 8, 3), '#2a2d33')], swinging: [S(stroke([[440, 60], [470, 500]], 2, 2), '#1a1a1a'), S(rrect(454, 500, 32, 44, 5), '#ffcf6a', { glow: true })], off: [S(stroke([[440, 60], [440, 500]], 2, 2), '#1a1a1a'), S(rrect(424, 500, 32, 44, 5), '#4a4a44'), S(rrect(420, 496, 40, 8, 3), '#2a2d33')] } },
    hay: { z: 'mid', default: 'there', states: { there: [S(rrect(140, 860, 200, 125, 14), '#c9a85a'), S(rrect(140, 900, 200, 5), '#a6883a'), S(rrect(140, 940, 200, 5), '#a6883a'), S(rrect(220, 760, 180, 100, 14), '#d4b46a'), S(rrect(220, 800, 180, 5), '#a6883a')], scattered: [S(blob([[100, 985], [180, 930], [300, 940], [420, 985]], { tension: 0.7 }), '#c9a85a')] } },
  };
  const fore = [S(rrect(0, 1236, W, 44), '#120c0a', { alpha: 0.9 }), S(circle(1650, 1180, 120), '#1a1a1e'), S(circle(1650, 1180, 70), '#3a2a20')];
  return {
    id: 'barn', name: 'Farmhouse barn', size: [W, H], bed: 'barn', ambient: 0.46, tint: '#2a1a18',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 95, s: 1.2 }, { y: FLOOR + 200, s: 1.38 }],
    layers: { back, fore }, props,
    anchors: {
      barn_door: { x: 990, lane: 0, prop: 'barn_door', note: 'the big double door, the moonlit field behind it' }, loft: { x: 300, lane: 0, y: 380, note: 'up in the hay loft' }, ladder: { x: 616, lane: 0 },
      hay: { x: 270, lane: 0, prop: 'hay' }, stall: { x: 1550, lane: 0, note: 'the empty goat stall' }, trough: { x: 1190, lane: 0 }, tools: { x: 1200, lane: 0 }, lantern: { x: 440, lane: 0, prop: 'lantern' },
      spot_A: { x: 450, lane: 2 }, spot_B: { x: 900, lane: 1 }, spot_C: { x: 1350, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'lantern', kind: 'point', at: [440, 520], r: 520, color: '#ffcf6a', k: 0.85, prop: 'lantern', on: ['on', 'swinging'], flicker: 'candle' },
      { id: 'moon', kind: 'window', at: [990, 500], to: [990, 1200], r: 420, color: '#a9c2e6', k: 0.6, prop: 'barn_door', on: ['open'] },
    ],
    particles: ['dust'],
    dressing: [
      { x: 1200, y: 985, w: 100, p: 0.9, kinds: ['bucket', 'rope', 'box'] }, { x: 1450, y: 985, w: 80, p: 0.9, kinds: ['bucket', 'rope'] }, { x: 520, y: 985, w: 60, p: 0.8, kinds: ['bucket', 'box'] },
      { x: 990, y: 1000, w: 360, p: 0.8, kinds: ['footprints'] }, { x: 1600, y: 600, w: 40, kinds: ['rope', 'lantern'] }, { x: 300, y: 600, w: 30, p: 0.6, kinds: ['crack', 'stain'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 900, cy: 640, zoom: 1 } }),
  };
}
