// FOREST CABIN at the pine barrens edge: a small log cabin (porch, window GLASS, door, stove pipe), sandy ground with
// scrub, tall thin pines, a woodpile with an axe, a well, a lantern on the porch rail, fireflies of mist low down.
import { S, rrect, poly, ellipse, blob, stroke, circle, door, cameras } from './_kit.mjs';

function pine(x, base, h, w, c = '#12241c') {
  const out = [S(rrect(x - w * 0.06, base - h, w * 0.12, h), '#2a1e16')];
  for (let i = 0; i < 6; i++) { const y = base - h * (0.35 + i * 0.11), s = w * (1 - i * 0.14); out.push(S(poly([[x - s / 2, y + 40], [x, y - 60], [x + s / 2, y + 40]]), c)); }
  return out;
}

export default function build() {
  const W = 1800, H = 1280, FLOOR = 1000;
  const back = [
    S(rrect(0, 0, W, FLOOR), '#121e30'), S(rrect(0, 450, W, 400), '#18283e', { alpha: 0.8 }),
    ...Array.from({ length: 36 }, (_, i) => S(circle((i * 419) % W, 30 + ((i * 173) % 340), 1.4), '#dfe6f5', { alpha: 0.6 })),
    S(circle(1500, 180, 40), '#eef1e6', { glow: true }),
    // far forest wall
    ...Array.from({ length: 18 }, (_, i) => pine(i * 110 + 30, 860, 360 + (i * 37) % 120, 120, '#0b1610')).flat(),
    S(rrect(0, 840, W, 160), '#14201a'),
    // the cabin
    S(rrect(560, 560, 720, 420), '#5a3a28'), ...Array.from({ length: 10 }, (_, i) => S(rrect(560, 570 + i * 41, 720, 6, 3), '#46291c')),
    ...Array.from({ length: 10 }, (_, i) => [S(circle(556, 573 + i * 41, 14), '#6a4a34'), S(circle(1284, 573 + i * 41, 14), '#6a4a34')]).flat(),
    S(poly([[520, 570], [920, 330], [1320, 570]]), '#2a2420'), S(poly([[520, 570], [920, 330], [930, 346], [550, 578]]), '#3a322c'),
    S(rrect(1120, 330, 34, 150), '#3d3f45'),
    // porch
    S(rrect(540, 960, 760, 22, 4), '#6a5442'), ...[560, 800, 1040, 1270].map((x) => S(rrect(x, 760, 12, 200), '#4a3a2e')), S(rrect(556, 760, 730, 10, 3), '#4a3a2e'),
    // sandy ground
    S(rrect(0, FLOOR, W, H - FLOOR), '#5a5040'), ...Array.from({ length: 16 }, (_, i) => S(blob([[i * 120, FLOOR + 30 + (i % 3) * 40], [i * 120 + 30, FLOOR + 10 + (i % 3) * 40], [i * 120 + 70, FLOOR + 30 + (i % 3) * 40]], { tension: 0.7 }), '#3a4a2e')),
    // woodpile + axe, the well
    ...Array.from({ length: 12 }, (_, i) => S(circle(1380 + (i % 4) * 44, 970 - Math.floor(i / 4) * 40, 20), i % 2 ? '#8a6a4a' : '#7a5a3a')), ...Array.from({ length: 12 }, (_, i) => S(circle(1380 + (i % 4) * 44, 970 - Math.floor(i / 4) * 40, 8), '#c9a87a')),
    S(rrect(200, 880, 180, 100, 8), '#6a6a6a'), ...Array.from({ length: 4 }, (_, i) => S(rrect(206 + i * 44, 886, 40, 20, 4), '#7a7a7a')), S(rrect(210, 700, 12, 190), '#4a3a2e'), S(rrect(358, 700, 12, 190), '#4a3a2e'), S(poly([[180, 710], [290, 640], [400, 710]]), '#3a2a20'), S(stroke([[290, 720], [290, 820]], 2, 2), '#8a7a6a'), S(rrect(276, 820, 28, 26, 4), '#6a5a4a'),
  ];
  const win = { x: 680, y: 640, w: 170, h: 130 };
  const props = {
    window: { z: 'back', default: 'glow', states: { glow: [S(rrect(win.x - 10, win.y - 10, win.w + 20, win.h + 20, 4), '#2a1a12'), S(rrect(win.x, win.y, win.w, win.h, 2), '#ffb35c', { glow: true }), S(rrect(win.x + win.w / 2 - 3, win.y, 6, win.h), '#2a1a12'), S(rrect(win.x, win.y + win.h / 2 - 3, win.w, 6), '#2a1a12')], dark: [S(rrect(win.x - 10, win.y - 10, win.w + 20, win.h + 20, 4), '#2a1a12'), S(rrect(win.x, win.y, win.w, win.h, 2), '#1a2232'), S(rrect(win.x + win.w / 2 - 3, win.y, 6, win.h), '#2a1a12'), S(rrect(win.x, win.y + win.h / 2 - 3, win.w, 6), '#2a1a12')] }, glass: win },
    door: { z: 'back', default: 'closed', states: door(960, 650, 150, 310, '#6a4130', '#3d251b', '#1a0d08') },
    stove: { z: 'back', default: 'glow', needs: { door: ['open', 'ajar'] }, states: { cold: [], glow: [S(rrect(990, 860, 80, 90, 6), '#2a2a2e'), S(rrect(1004, 890, 52, 34, 4), '#ff8a3c', { glow: true })], flare: [S(rrect(990, 860, 80, 90, 6), '#2a2a2e'), S(blob([[994, 900], [1020, 760], [1036, 840], [1050, 740], [1070, 900]], { tension: 0.5 }), '#ffcf6a', { glow: true })] } },
    smoke: { z: 'back', default: 'on', states: { on: [S(blob([[1130, 330], [1110, 280], [1150, 220], [1120, 160], [1160, 110], [1180, 160], [1160, 240], [1170, 290], [1150, 330]], { tension: 0.8 }), '#4a5566', { alpha: 0.5 })], off: [] } },
    axe: { z: 'mid', default: 'there', states: { there: [S(stroke([[1470, 990], [1520, 870]], 7, 6), '#7a5532'), S(poly([[1508, 894], [1536, 862], [1556, 880], [1534, 912]]), '#aeb6bf')], gone: [] } },
    lantern: { z: 'mid', default: 'on', states: { on: [S(rrect(611, 770, 3, 14), '#2a2d33'), S(rrect(600, 784, 26, 34, 4), '#ffcf6a', { glow: true }), S(rrect(598, 780, 30, 6, 2), '#2a2d33')], off: [S(rrect(611, 770, 3, 14), '#2a2d33'), S(rrect(600, 784, 26, 34, 4), '#4a4a44'), S(rrect(598, 780, 30, 6, 2), '#2a2d33')] } },
  };
  const fore = [...pine(60, 1300, 1150, 260, '#0a1610'), ...pine(1760, 1300, 1100, 240, '#0a1610'), S(blob([[0, H], [100, 1180], [300, 1200], [380, H]], { tension: 0.6 }), '#1a2418')];
  return {
    id: 'forest_cabin', name: 'Forest cabin at the pine barrens edge', size: [W, H], bed: 'forest', ambient: 0.46, tint: '#14243a',
    lanes: [{ y: FLOOR - 30, s: 1.0 }, { y: FLOOR + 90, s: 1.2 }, { y: FLOOR + 200, s: 1.4 }],
    layers: { back, fore }, props,
    anchors: {
      porch: { x: 820, lane: 0, note: 'on the cabin porch' }, door: { x: 1035, lane: 0, prop: 'door' }, window: { x: 765, lane: 0, prop: 'window' }, stove: { x: 1030, lane: 0, prop: 'stove' },
      woodpile: { x: 1450, lane: 0, prop: 'axe' }, axe: { x: 1500, lane: 0, prop: 'axe' }, well: { x: 290, lane: 0 }, roof: { x: 920, lane: 0, y: 480, note: 'on the cabin roof' },
      treeline: { x: 120, lane: 1, note: 'the dark edge of the pines' }, clearing: { x: 900, lane: 2 },
      spot_A: { x: 500, lane: 2 }, spot_B: { x: 1150, lane: 1 }, spot_C: { x: 1400, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'window', kind: 'point', at: [765, 705], r: 420, color: '#ffb35c', k: 0.75, prop: 'window', on: ['glow'], flicker: 'candle' },
      { id: 'lantern', kind: 'point', at: [613, 800], r: 300, color: '#ffcf6a', k: 0.8, prop: 'lantern', on: ['on'], flicker: 'candle' },
      { id: 'stove', kind: 'point', at: [1030, 900], r: 300, color: '#ff8a3c', k: 0.9, prop: 'stove', on: ['glow', 'flare'], flicker: 'candle', needs: { door: ['open', 'ajar'] } },
      { id: 'moon', kind: 'point', at: [1500, 180], r: 1000, color: '#a9c2e6', k: 0.45 },
    ],
    particles: ['mist'],
    dressing: [
      { x: 1180, y: 960, w: 90, p: 0.9, kinds: ['bucket', 'box', 'rope'] }, { x: 680, y: 960, w: 70, p: 0.9, kinds: ['box', 'bucket', 'shoes'] },
      { x: 900, y: 560, w: 30, p: 0.7, kinds: ['crack'] }, { x: 1200, y: 1060, w: 300, p: 0.8, kinds: ['footprints'] }, { x: 1270, y: 780, w: 30, kinds: ['hook_coat'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 900, cy: 640, zoom: 1 } }),
  };
}
