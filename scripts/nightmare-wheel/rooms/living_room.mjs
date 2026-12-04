// LIVING ROOM at night: an old box TV on a low cabinet (static / glow / off; its glass is a GLASS prop), a worn sofa
// with a throw blanket, a floor lamp, a window with blinds, a front door with a chain, framed photos, a rug.
// Warm brown walls in teal darkness; lit by the TV and the lamp.
import { S, rrect, poly, ellipse, blob, stroke, circle, wall, planks, door, lampShapes, cameras } from './_kit.mjs';

export default function build() {
  const W = 1600, H = 1280, FLOOR = 985;
  const back = [
    ...wall(0, 0, W, FLOOR, '#3a3230', '#352e2c', 70),
    S(rrect(0, 560, W, 14), '#2a2422'), // dado rail
    S(rrect(0, FLOOR - 24, W, 24), '#271f1c'),
    ...planks(0, FLOOR, W, H - FLOOR, '#3d2d24', '#2e221b', 11),
    // window with blinds
    S(rrect(130, 250, 300, 330, 4), '#1d1a1a'), S(rrect(118, 576, 324, 16, 3), '#4a3d33'),
    // shelf above the sofa, a ceiling crack, a radiator
    S(rrect(560, 470, 380, 10, 2), '#4a3a2e'), S(rrect(1280, 860, 160, 110, 6), '#5a5650'), ...Array.from({ length: 7 }, (_, i) => S(rrect(1290 + i * 22, 866, 10, 98, 4), '#6a665e')),
    // the rug
    S(ellipse(820, 1110, 330, 46), '#5a2f2a'), S(ellipse(820, 1110, 290, 34), '#7a4a3a', { alpha: 0.7 }), S(ellipse(820, 1110, 250, 22), '#5a2f2a'),
  ];
  const tvGlass = { x: 1080, y: 640, w: 190, h: 140 };
  const tvBody = [S(rrect(1050, 610, 260, 200, 14), '#2c2a28'), S(rrect(1060, 620, 240, 180, 10), '#1a1918'), S(circle(1290, 790, 6), '#5a5650'), S(stroke([[1150, 610], [1110, 540]], 2.5, 2), '#8a8a8a'), S(stroke([[1200, 610], [1250, 530]], 2.5, 2), '#8a8a8a')];
  const props = {
    window: {
      z: 'back', default: 'night',
      states: {
        night: [S(rrect(140, 260, 280, 310, 2), '#15243e'), S(circle(360, 320, 26), '#e9edf2', { glow: true }), ...Array.from({ length: 13 }, (_, i) => S(rrect(140, 266 + i * 24, 280, 9, 2), '#bdb5a6', { alpha: 0.9 }))],
        open: [S(rrect(140, 260, 280, 310, 2), '#15243e'), S(circle(360, 320, 26), '#e9edf2', { glow: true }), ...Array.from({ length: 5 }, (_, i) => S(rrect(140, 266 + i * 9, 280, 8, 2), '#bdb5a6'))],
      },
      glass: { x: 140, y: 260, w: 280, h: 310 },
    },
    tv: {
      z: 'mid', default: 'static',
      states: {
        off: [...tvBody, S(rrect(tvGlass.x, tvGlass.y, tvGlass.w, tvGlass.h, 18), '#232a2c')],
        static: [...tvBody, S(rrect(tvGlass.x, tvGlass.y, tvGlass.w, tvGlass.h, 18), '#b9c2cc', { glow: true, noise: true })],
        glow: [...tvBody, S(rrect(tvGlass.x, tvGlass.y, tvGlass.w, tvGlass.h, 18), '#6fa8d8', { glow: true }), S(rrect(1100, 660, 90, 10, 3), '#d9ecff', { alpha: 0.6 })],
      },
      glass: tvGlass, screen: tvGlass,
    },
    cabinet: { z: 'mid', default: 'on', states: { on: [S(rrect(1020, 810, 320, 175, 6), '#4a3628'), S(rrect(1036, 830, 140, 140, 4), '#3e2d22'), S(rrect(1184, 830, 140, 140, 4), '#3e2d22'), S(circle(1160, 900, 5), '#c9b27a'), S(circle(1200, 900, 5), '#c9b27a')] } },
    sofa: {
      z: 'mid', default: 'on',
      states: { on: [S(rrect(500, 760, 480, 130, 30), '#5a4a6a'), S(rrect(470, 820, 70, 165, 24), '#4e405c'), S(rrect(940, 820, 70, 165, 24), '#4e405c'), S(rrect(520, 860, 440, 80, 18), '#64527a'), S(rrect(520, 935, 440, 50, 8), '#3e3250'), S(blob([[560, 800], [700, 780], [720, 900], [600, 930], [560, 880]], { tension: 0.6 }), '#9a5a3a'), S(rrect(860, 830, 70, 50, 16), '#c9b27a')] },
    },
    lamp: { z: 'mid', default: 'on', states: { on: [S(rrect(397, 560, 6, 425), '#2a2a2e'), S(ellipse(400, 985, 40, 8), '#2a2a2e'), S(poly([[350, 570], [450, 570], [425, 500], [375, 500]]), '#f0d79a', { glow: true })], off: [S(rrect(397, 560, 6, 425), '#2a2a2e'), S(ellipse(400, 985, 40, 8), '#2a2a2e'), S(poly([[350, 570], [450, 570], [425, 500], [375, 500]]), '#6b6150')] } },
    door: { z: 'back', default: 'closed', states: door(1420, 400, 150, 585, '#5a4636', '#33281f', '#0a0b0e') },
    phone: { z: 'mid', default: 'dark', states: { dark: [S(rrect(880, 925, 34, 14, 3), '#17191f')], ringing: [S(rrect(880, 925, 34, 14, 3), '#a9d8ff', { glow: true })] } },
  };
  const fore = [S(rrect(0, 1236, W, 44), '#120f0e', { alpha: 0.9 }), S(rrect(40, 1080, 220, 26, 8), '#3a2a20'), S(rrect(60, 1106, 14, 140), '#2a1e16'), S(rrect(226, 1106, 14, 140), '#2a1e16'), S(rrect(80, 1060, 40, 24, 4), '#c94a4a')];
  return {
    id: 'living_room', name: 'Living room (old TV + sofa)', size: [W, H], bed: 'house', ambient: 0.44, tint: '#24202e',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 95, s: 1.2 }, { y: FLOOR + 200, s: 1.38 }],
    layers: { back, fore }, props,
    anchors: {
      sofa: { x: 740, lane: 0, y: 880, prop: 'sofa', note: 'sit on the sofa' }, tv: { x: 1175, lane: 0, prop: 'tv', y: 710 }, cabinet: { x: 1180, lane: 1 },
      window: { x: 280, lane: 0, prop: 'window' }, lamp: { x: 400, lane: 0, prop: 'lamp' }, door: { x: 1495, lane: 0, prop: 'door' }, radiator: { x: 1360, lane: 1 },
      phone: { x: 897, lane: 0, y: 925, prop: 'phone' }, corner_dark: { x: 40, lane: 1 },
      spot_A: { x: 560, lane: 2 }, spot_B: { x: 900, lane: 1 }, spot_C: { x: 1200, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'tv', kind: 'point', at: [1175, 710], r: 520, color: '#8fb8e8', k: 0.85, prop: 'tv', on: ['static', 'glow'], flicker: 'screen' },
      { id: 'lamp', kind: 'point', at: [400, 540], r: 460, color: '#ffcf8a', k: 0.8, prop: 'lamp', on: ['on'], flicker: 'candle' },
      { id: 'moon', kind: 'window', at: [280, 420], to: [520, 1180], r: 300, color: '#9fb8ff', k: 0.35, prop: 'window', on: ['night', 'open'] },
    ],
    particles: ['dust'],
    dressing: [
      { x: 750, y: 470, w: 360, n: 5, kinds: ['frame', 'books', 'plant', 'candle', 'figure', 'mug'] },
      { x: 700, y: 330, w: 280, n: 3, kinds: ['frame', 'frame', 'poster'] }, { x: 1180, y: 380, w: 60, kinds: ['clock', 'calendar'] },
      { x: 1180, y: 610, w: 120, n: 2, kinds: ['candle', 'figure', 'plant', 'bottle'] }, { x: 1000, y: 700, w: 20, kinds: ['switch'] }, { x: 1380, y: 940, w: 20, kinds: ['outlet'] },
      { x: 120, y: 1000, w: 70, p: 0.8, kinds: ['shoes', 'box', 'clothes'] }, { x: 1000, y: 1000, w: 60, p: 0.7, kinds: ['box', 'shoes'] },
      { x: 1490, y: 380, w: 30, kinds: ['hook_coat'] }, { x: 900, y: 200, w: 30, p: 0.7, kinds: ['crack', 'stain'] }, { x: 1176, y: 985, w: 300, p: 0.6, kinds: ['cable'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 780, cy: 640, zoom: 1 } }),
  };
}
