// HOSPITAL CORRIDOR at night: long pale-green walls with a handrail, flickering ceiling panels, a ward door with a
// wire-glass window (GLASS), a nurses' station counter, an empty wheelchair, a gurney, a lit EXIT, a floor-plan sign.
import { S, rrect, poly, ellipse, blob, stroke, circle, wall, tiles, door, cameras } from './_kit.mjs';

export default function build() {
  const W = 1800, H = 1280, FLOOR = 985;
  const back = [
    ...wall(0, 0, W, FLOOR, '#9ab0a4', '#90a69a', 140),
    S(rrect(0, 0, W, 110), '#c9d0cc'), ...Array.from({ length: 9 }, (_, i) => S(rrect(i * 200, 108, 4, 10), '#a6aeaa')),
    S(rrect(0, 640, W, 10), '#c9d0cc'), S(rrect(0, 650, W, 6), '#7a8a82'), // handrail
    S(rrect(0, 780, W, 205), '#6a8478'), S(rrect(0, FLOOR - 16, W, 16), '#3a4a42'),
    ...tiles(0, FLOOR, W, H - FLOOR, '#b8bcb4', '#9a9e96', 100), S(rrect(0, FLOOR + 120, W, 40), '#4a8a9a', { alpha: 0.35 }), // a coloured floor guide line
    // nurses' station
    S(rrect(1260, 720, 420, 265, 6), '#c9cfc8'), S(rrect(1250, 700, 440, 26, 6), '#e2e6e0'), S(rrect(1290, 760, 360, 6), '#a6aeaa'),
    S(rrect(1400, 600, 120, 100, 6), '#2a2e32'), S(rrect(1408, 608, 104, 76, 4), '#3a6a5a', { glow: true, alpha: 0.6 }),
    // floor-plan sign + a clock-ish wall panel
    S(rrect(120, 330, 220, 150, 4), '#e9ecea'), ...Array.from({ length: 5 }, (_, i) => S(rrect(140 + (i % 3) * 64, 350 + Math.floor(i / 3) * 60, 54, 44, 2), '#a6c4cc')), S(rrect(140, 456, 180, 8, 2), '#4a8a9a'),
    S(rrect(860, 290, 110, 46, 4), '#1a3a2a'), S(rrect(866, 296, 98, 34, 3), '#4aff8a', { glow: true }),
  ];
  const ward = { x: 545, y: 470, w: 90, h: 120 };
  const props = {
    ward_door: {
      z: 'back', default: 'closed',
      states: Object.fromEntries(Object.entries(door(480, 380, 220, 605, '#6a8aa0', '#4a5a6a', '#0c1418')).map(([k, v]) => [k, k === 'closed' ? [...v, S(rrect(ward.x, ward.y, ward.w, ward.h, 2), '#2a3a44'), ...Array.from({ length: 5 }, (_, i) => S(rrect(ward.x, ward.y + 10 + i * 24, ward.w, 1.5), '#8a9aa4')), ...Array.from({ length: 4 }, (_, i) => S(rrect(ward.x + 10 + i * 24, ward.y, 1.5, ward.h), '#8a9aa4'))] : v])),
      glass: ward,
    },
    panels: { z: 'back', default: 'flicker', states: { on: [...[300, 900, 1500].map((x) => S(rrect(x - 110, 112, 220, 30, 4), '#f4f6ea', { glow: true }))], flicker: [...[300, 900, 1500].map((x) => S(rrect(x - 110, 112, 220, 30, 4), '#f4f6ea', { glow: true }))], off: [...[300, 900, 1500].map((x) => S(rrect(x - 110, 112, 220, 30, 4), '#7a7e76'))] } },
    wheelchair: { z: 'mid', default: 'there', states: { there: [S(circle(1000, 930, 52), '#2a2e32'), S(circle(1000, 930, 44), '#9a9e96'), S(circle(1000, 930, 8), '#2a2e32'), S(rrect(960, 820, 100, 14, 4), '#3a5a8a'), S(rrect(1040, 720, 14, 110, 4), '#3a5a8a'), S(stroke([[1046, 720], [1080, 716]], 6, 6), '#2a2e32'), S(circle(940, 970, 14), '#2a2e32')], rolling: [S(circle(1100, 930, 52), '#2a2e32'), S(circle(1100, 930, 44), '#9a9e96'), S(rrect(1060, 820, 100, 14, 4), '#3a5a8a'), S(rrect(1140, 720, 14, 110, 4), '#3a5a8a')] } },
    gurney: { z: 'mid', default: 'there', states: { there: [S(rrect(140, 860, 300, 20, 6), '#c9cfc8'), S(rrect(150, 840, 280, 24, 10), '#e9ecea'), S(rrect(160, 830, 70, 24, 12), '#f4f6f4'), ...[160, 410].map((x) => S(rrect(x, 880, 10, 90), '#7a7e76')), ...[165, 415].map((x) => S(circle(x, 975, 10), '#2a2e32'))] } },
  };
  const fore = [S(rrect(0, 1236, W, 44), '#141816', { alpha: 0.9 })];
  return {
    id: 'hospital_corridor', name: 'Hospital corridor at night', size: [W, H], bed: 'hospital', ambient: 0.52, tint: '#1a2a28',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 95, s: 1.2 }, { y: FLOOR + 200, s: 1.38 }],
    layers: { back, fore }, props,
    anchors: {
      ward_door: { x: 590, lane: 0, prop: 'ward_door', note: 'the door of your ward, wire-glass window' }, station: { x: 1470, lane: 0, note: "the empty nurses' station" }, wheelchair: { x: 1000, lane: 1, prop: 'wheelchair' },
      gurney: { x: 290, lane: 0, prop: 'gurney' }, exit: { x: 915, lane: 0 }, far_end: { x: 40, lane: 0 },
      spot_A: { x: 450, lane: 2 }, spot_B: { x: 800, lane: 1 }, spot_C: { x: 1300, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'panels', kind: 'point', at: [900, 130], r: 900, color: '#e8f0dc', k: 0.85, prop: 'panels', on: ['on', 'flicker'], flicker: 'buzz' },
      { id: 'station', kind: 'point', at: [1460, 650], r: 340, color: '#8affc8', k: 0.45 },
      { id: 'exit', kind: 'point', at: [915, 313], r: 220, color: '#4aff8a', k: 0.45 },
    ],
    particles: ['dust'],
    dressing: [
      { x: 1470, y: 700, w: 300, n: 4, kinds: ['mug', 'box', 'bottle', 'plant', 'books'] }, { x: 1100, y: 420, w: 220, h: 160, n: 3, kinds: ['poster', 'calendar', 'sticky'] },
      { x: 780, y: 520, w: 20, kinds: ['switch'] }, { x: 1200, y: 900, w: 20, kinds: ['outlet'] }, { x: 1720, y: 1000, w: 60, p: 0.8, kinds: ['bucket', 'box'] },
      { x: 400, y: 220, w: 30, p: 0.7, kinds: ['crack', 'stain'] }, { x: 1470, y: 360, w: 40, kinds: ['clock'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 900, cy: 640, zoom: 1 } }),
  };
}
