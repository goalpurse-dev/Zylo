// SCHOOL HALLWAY after hours: a long row of lockers, a buzzing ceiling tube light, a notice board, a trophy case, the
// open door of the school bathroom with a row of sinks + a mirror (GLASS) inside, exit sign, a fire alarm.
import { S, rrect, poly, ellipse, blob, stroke, circle, wall, tiles, cameras } from './_kit.mjs';

export default function build() {
  const W = 1800, H = 1280, FLOOR = 985;
  const lockers = [];
  for (let i = 0; i < 12; i++) {
    const x = 60 + i * 74, c = i % 5 === 3 ? '#5a6a8a' : '#4a6a7a';
    lockers.push(S(rrect(x, 520, 70, 465, 3), c), S(rrect(x + 8, 540, 54, 6, 2), '#2e4048'), S(rrect(x + 8, 554, 54, 6, 2), '#2e4048'), S(rrect(x + 8, 568, 54, 6, 2), '#2e4048'), S(rrect(x + 52, 700, 6, 30, 3), '#b8c0c4'));
    if (i === 7) lockers.push(S(poly([[x, 520], [x - 34, 530], [x - 34, 975], [x, 985]]), '#55788a'), S(rrect(x + 4, 524, 62, 457), '#0e1418'));
  }
  const back = [
    ...wall(0, 0, W, FLOOR, '#c9c6b4', '#bdbaa8', 120),
    S(rrect(0, 440, W, 40), '#2f5a8a'), S(rrect(0, 0, W, 120), '#a9a696'),
    ...tiles(0, FLOOR, W, H - FLOOR, '#8a8a80', '#6a6a62', 90),
    S(rrect(0, FLOOR - 18, W, 18), '#3a3a38'),
    ...lockers,
    // notice board + trophy case
    S(rrect(980, 520, 260, 180, 4), '#8a6a4a'), S(rrect(992, 532, 236, 156, 3), '#b8946a'),
    S(rrect(980, 740, 260, 245, 4), '#5a4a3a'), S(rrect(994, 754, 232, 210, 3), '#2a3a44'), ...[[1040, 860], [1110, 840], [1180, 870]].map(([x, y]) => S(poly([[x - 14, y], [x + 14, y], [x + 8, y + 40], [x - 8, y + 40]]), '#d9b44a')), S(rrect(994, 900, 232, 6), '#7a6a5a'),
    // exit sign + fire alarm
    S(rrect(1300, 300, 110, 46, 4), '#1a3a2a'), S(rrect(1306, 306, 98, 34, 3), '#4aff8a', { glow: true }), S(rrect(1280, 620, 28, 40, 3), '#c93a3a'),
  ];
  const mir = { x: 1500, y: 560, w: 200, h: 150 };
  const props = {
    restroom: {
      z: 'back', default: 'open',
      states: {
        open: [S(rrect(1440, 420, 320, 565, 4), '#cfd6d2'), ...tiles(1440, 420, 320, 565, '#cfd6d2', '#a9b0ac', 46), S(rrect(1480, 740, 240, 26, 4), '#e9ecea'), S(ellipse(1540, 750, 30, 8), '#b8c0c4'), S(ellipse(1660, 750, 30, 8), '#b8c0c4'), S(rrect(1428, 410, 344, 14), '#5a5a58'), S(rrect(1428, 410, 14, 575), '#5a5a58'), S(rrect(1758, 410, 14, 575), '#5a5a58')],
        closed: [S(rrect(1440, 420, 320, 565, 4), '#6a7a7a'), S(rrect(1428, 410, 344, 14), '#5a5a58'), S(rrect(1720, 700, 10, 40, 4), '#b8c0c4'), S(rrect(1540, 500, 120, 60, 4), '#e9e5dc')],
      },
    },
    mirror: { z: 'back', default: 'normal', needs: { restroom: ['open'] }, states: { normal: [S(rrect(mir.x - 8, mir.y - 8, mir.w + 16, mir.h + 16, 4), '#8a9296'), S(rrect(mir.x, mir.y, mir.w, mir.h, 2), '#4c6670'), S(poly([[mir.x + 20, mir.y + 10], [mir.x + 60, mir.y + 10], [mir.x + 20, mir.y + 80]]), '#7a9aa4', { alpha: 0.5 })], cracked: [S(rrect(mir.x - 8, mir.y - 8, mir.w + 16, mir.h + 16, 4), '#8a9296'), S(rrect(mir.x, mir.y, mir.w, mir.h, 2), '#4c6670'), S(stroke([[1600, 640], [1560, 590], [1540, 572]], 2, 1), '#e9ecea'), S(stroke([[1600, 640], [1660, 690]], 2, 1), '#e9ecea'), S(stroke([[1600, 640], [1650, 575]], 2, 1), '#e9ecea')], fog: [S(rrect(mir.x - 8, mir.y - 8, mir.w + 16, mir.h + 16, 4), '#8a9296'), S(rrect(mir.x, mir.y, mir.w, mir.h, 2), '#8aa0a6')] }, glass: mir },
    tube: { z: 'back', default: 'flicker', states: { on: [S(rrect(560, 150, 420, 24, 8), '#f4f6e6', { glow: true }), S(rrect(540, 140, 460, 10, 3), '#8a8a84')], flicker: [S(rrect(560, 150, 420, 24, 8), '#f4f6e6', { glow: true }), S(rrect(540, 140, 460, 10, 3), '#8a8a84')], off: [S(rrect(560, 150, 420, 24, 8), '#6a6a64'), S(rrect(540, 140, 460, 10, 3), '#8a8a84')] } },
  };
  const fore = [S(rrect(0, 1236, W, 44), '#151514', { alpha: 0.9 }), S(rrect(80, 1100, 60, 140, 8), '#2f5a8a'), S(ellipse(110, 1100, 40, 10), '#3a6a9a')];
  return {
    id: 'school_hallway', name: 'School hallway + bathroom', size: [W, H], bed: 'hospital', ambient: 0.5, tint: '#1e2a2a',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 95, s: 1.2 }, { y: FLOOR + 200, s: 1.38 }],
    layers: { back, fore }, props,
    anchors: {
      lockers: { x: 400, lane: 0, note: 'the row of lockers' }, open_locker: { x: 610, lane: 0, note: 'the one locker standing open' }, notice_board: { x: 1110, lane: 0 }, trophy_case: { x: 1110, lane: 1 },
      restroom: { x: 1600, lane: 0, prop: 'restroom', note: 'the school bathroom door, sinks inside' }, mirror: { x: 1600, lane: 0, prop: 'mirror' }, exit: { x: 1355, lane: 0 }, far_end: { x: 40, lane: 0 },
      spot_A: { x: 500, lane: 2 }, spot_B: { x: 900, lane: 1 }, spot_C: { x: 1300, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'tube', kind: 'point', at: [770, 170], r: 760, color: '#e8f0dc', k: 0.9, prop: 'tube', on: ['on', 'flicker'], flicker: 'buzz' },
      { id: 'restroom', kind: 'point', at: [1600, 500], r: 340, color: '#c8e0dc', k: 0.6, prop: 'restroom', on: ['open'] },
      { id: 'exit', kind: 'point', at: [1355, 323], r: 220, color: '#4aff8a', k: 0.45 },
    ],
    particles: ['dust'],
    dressing: [
      { x: 1110, y: 610, w: 220, h: 140, n: 5, kinds: ['sticky', 'poster', 'calendar', 'frame'] }, { x: 500, y: 300, w: 200, h: 180, kinds: ['poster'] }, { x: 860, y: 300, w: 120, h: 160, kinds: ['poster'] },
      { x: 1110, y: 360, w: 60, kinds: ['clock'] }, { x: 940, y: 640, w: 20, kinds: ['switch'] }, { x: 940, y: 930, w: 20, kinds: ['outlet'] },
      { x: 260, y: 1000, w: 80, p: 0.8, kinds: ['box', 'clothes', 'shoes', 'bucket'] }, { x: 1340, y: 1000, w: 60, p: 0.8, kinds: ['bucket', 'box'] },
      { x: 300, y: 60, w: 30, p: 0.7, kinds: ['crack', 'stain'] }, { x: 1600, y: 740, w: 160, n: 2, kinds: ['soap', 'cup_brush', 'bottle'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 900, cy: 640, zoom: 1 } }),
  };
}
