// BEDROOM with a gaming / stream setup: window (moon), bed, closet, a small wall mirror over the dresser, a desk with a
// glowing monitor + lamp, the door. Dark desaturated blue-grey; lit by the moon and the monitor.
import { S, rrect, poly, ellipse, blob, stroke, circle, wall, planks, door, mirror, lampShapes, cameras, shade } from './_kit.mjs';

export default function build() {
  const W = 1500, H = 1280, FLOOR = 985;
  const back = [
    ...wall(0, 0, W, FLOOR, '#2a2f3d', '#272b38', 56),
    S(rrect(0, FLOOR - 22, W, 22), '#1f2230'),
    ...planks(0, FLOOR, W, H - FLOOR, '#352a27', '#2a201e', 12),
    // window frame + sill (the glass is the "window" prop)
    S(rrect(104, 244, 272, 392, 4), '#1d2029'), S(rrect(92, 630, 296, 18, 3), '#3c3f4c'),
    // poster + string lights
    S(rrect(1010, 260, 130, 180, 4), '#3b3350'), S(poly([[1030, 420], [1075, 300], [1120, 420]]), '#5b4b7a'), S(circle(1075, 330, 18), '#8a6ea8'),
    ...Array.from({ length: 9 }, (_, i) => S(circle(560 + i * 42, 200 + Math.sin(i) * 14, 5), ['#7fd1ff', '#ff9ad5', '#ffe08a'][i % 3], { glow: true, alpha: 0.85 })),
    S(stroke(Array.from({ length: 9 }, (_, i) => [560 + i * 42, 200 + Math.sin(i) * 14]), 1.5, 1.5), '#14161d'),
    // dresser under the mirror
    S(rrect(830, 760, 200, 225, 6), '#3b3029'), S(rrect(845, 790, 170, 80, 4), '#463930'), S(rrect(845, 885, 170, 80, 4), '#463930'),
    S(circle(930, 830, 5), '#c9b27a'), S(circle(930, 925, 5), '#c9b27a'),
    // wall shelves (their items come from the dressing layer) + skirting, cables from the desk to the wall socket
    S(rrect(400, 470, 140, 10, 2), '#4a3d33'), S(rrect(400, 590, 140, 10, 2), '#4a3d33'), S(rrect(1150, 560, 170, 10, 2), '#4a3d33'),
    ...[[410, 480], [528, 480], [410, 600], [528, 600], [1160, 570], [1308, 570]].map(([x, y]) => S(poly([[x, y], [x + 4, y], [x + 4, y + 14], [x, y + 8]]), '#2e2620')),
    S(stroke([[1210, 812], [1190, 880], [1120, 930], [1060, 960], [1010, 975]], 3, 3), '#14151a'), S(stroke([[1250, 812], [1268, 900], [1236, 960], [1180, 975]], 2.6, 2.6), '#1d1f26'),
    S(rrect(1004, 958, 18, 22, 2), '#d9d6cc'), S(rrect(0, FLOOR - 30, W, 8), '#343a4c'),
    // a rug + a few floorboard scuffs
    S(ellipse(780, 1100, 230, 34), '#5a3a46'), S(ellipse(780, 1100, 200, 24), '#7a5060', { alpha: 0.6 }), S(ellipse(780, 1100, 170, 16), '#5a3a46'),
  ];
  const props = {
    window: {
      z: 'back', default: 'night',
      states: {
        night: [S(rrect(116, 256, 248, 368, 2), '#18294a'), S(circle(300, 330, 34), '#e9edf2', { glow: true }), S(circle(290, 322, 8), '#cfd6de'), ...[[150, 300], [200, 420], [330, 470], [250, 290], [180, 540]].map(([x, y]) => S(circle(x, y, 2), '#cfd6e6')), S(rrect(236, 256, 8, 368), '#1d2029'), S(rrect(116, 436, 248, 8), '#1d2029')],
        dark: [S(rrect(116, 256, 248, 368, 2), '#0d1220'), S(rrect(236, 256, 8, 368), '#1d2029'), S(rrect(116, 436, 248, 8), '#1d2029')],
      },
      glass: { x: 116, y: 256, w: 248, h: 368 },
    },
    curtains: {
      z: 'back', default: 'still',
      states: {
        still: [S(blob([[86, 236], [146, 236], [140, 420], [150, 660], [86, 660]], { tension: 0.5 }), '#5a3f52'), S(blob([[334, 236], [394, 236], [394, 660], [330, 660], [340, 420]], { tension: 0.5 }), '#5a3f52'), S(rrect(80, 226, 320, 12, 6), '#22242c')],
        blowing: [S(blob([[86, 236], [146, 236], [200, 420], [240, 600], [190, 660], [86, 660]], { tension: 0.6 }), '#5a3f52'), S(blob([[334, 236], [394, 236], [394, 660], [300, 640], [280, 450]], { tension: 0.6 }), '#5a3f52'), S(rrect(80, 226, 320, 12, 6), '#22242c')],
      },
    },
    closet: { z: 'back', default: 'closed', ...{ states: door(560, 430, 200, 555, '#4a3e36', '#2e2722', '#05060a') } },
    door: { z: 'back', default: 'closed', states: door(1330, 400, 150, 585, '#544438', '#2f2823', '#090a0e') },
    mirror: { z: 'back', default: 'normal', ...mirror(870, 520, 120, 190, '#6d5638', '#3f5560', 50) },
    monitor: {
      z: 'mid', default: 'glow',
      states: {
        off: [S(rrect(1090, 620, 240, 150, 6), '#121318'), S(poly([[1086, 616], [1104, 614], [1106, 634], [1088, 636]]), '#f4e27a'), S(poly([[1306, 618], [1324, 620], [1322, 640], [1304, 638]]), '#f7a8c4'), S(poly([[1316, 742], [1334, 740], [1336, 760], [1318, 762]]), '#9fe0f0'), S(rrect(1100, 630, 220, 130, 3), '#191b22'), S(rrect(1200, 770, 20, 40), '#23252d'), S(rrect(1170, 806, 80, 8, 4), '#23252d')],
        glow: [S(rrect(1090, 620, 240, 150, 6), '#121318'), S(poly([[1086, 616], [1104, 614], [1106, 634], [1088, 636]]), '#f4e27a'), S(poly([[1306, 618], [1324, 620], [1322, 640], [1304, 638]]), '#f7a8c4'), S(poly([[1316, 742], [1334, 740], [1336, 760], [1318, 762]]), '#9fe0f0'), S(rrect(1100, 630, 220, 130, 3), '#6fa8ff', { glow: true }), S(rrect(1110, 640, 120, 12, 3), '#c9e0ff', { alpha: 0.7 }), S(rrect(1110, 660, 80, 8, 3), '#c9e0ff', { alpha: 0.5 }), S(rrect(1240, 680, 70, 70, 4), '#9cc4ff', { alpha: 0.6 }), S(rrect(1200, 770, 20, 40), '#23252d'), S(rrect(1170, 806, 80, 8, 4), '#23252d')],
        static: [S(rrect(1090, 620, 240, 150, 6), '#121318'), S(poly([[1086, 616], [1104, 614], [1106, 634], [1088, 636]]), '#f4e27a'), S(poly([[1306, 618], [1324, 620], [1322, 640], [1304, 638]]), '#f7a8c4'), S(poly([[1316, 742], [1334, 740], [1336, 760], [1318, 762]]), '#9fe0f0'), S(rrect(1100, 630, 220, 130, 3), '#b9c2cc', { glow: true, noise: true }), S(rrect(1200, 770, 20, 40), '#23252d'), S(rrect(1170, 806, 80, 8, 4), '#23252d')],
      },
      screen: { x: 1100, y: 630, w: 220, h: 130 },
    },
    desk: { z: 'mid', default: 'on', states: { on: [S(rrect(1060, 812, 330, 16, 4), '#3d3a44'), S(rrect(1075, 828, 14, 157), '#2c2a33'), S(rrect(1365, 828, 14, 157), '#2c2a33'), S(rrect(1130, 820, 140, 10, 3), '#1c1d22'), S(rrect(1290, 790, 30, 24, 4), '#c94a4a')] } },
    lamp: { z: 'mid', default: 'off', states: lampShapes(1085, 740) },
    bed: {
      z: 'mid', default: 'made',
      states: {
        made: [S(rrect(40, 820, 500, 165, 10), '#2b2633'), S(rrect(40, 770, 26, 215, 6), '#3a2f2a'), S(rrect(50, 800, 480, 60, 14), '#d9d3c4'), S(rrect(70, 790, 130, 50, 20), '#ece6d8'), S(rrect(170, 812, 370, 90, 16), '#3e5a8a'), S(rrect(170, 880, 370, 22, 10), '#324a72')],
        covered: [S(rrect(40, 820, 500, 165, 10), '#2b2633'), S(rrect(40, 770, 26, 215, 6), '#3a2f2a'), S(rrect(50, 800, 480, 60, 14), '#d9d3c4'), S(rrect(70, 790, 130, 50, 20), '#ece6d8')],
        messy: [S(rrect(40, 820, 500, 165, 10), '#2b2633'), S(rrect(40, 770, 26, 215, 6), '#3a2f2a'), S(rrect(50, 800, 480, 60, 14), '#d9d3c4'), S(blob([[160, 820], [400, 800], [540, 840], [520, 930], [300, 960], [170, 900]], { tension: 0.7 }), '#3e5a8a')],
      },
    },
    // the blanket that covers you when you hide (drawn over a character lying on the bed)
    blanket: { z: 'fore', default: 'none', states: { none: [], over: [S(blob([[120, 812], [330, 770], [540, 810], [540, 902], [150, 902]], { tension: 0.7 }), '#3e5a8a'), S(rrect(150, 880, 390, 22, 10), '#324a72')] } },
    chair: { z: 'fore', default: 'on', states: { on: [S(rrect(1150, 980, 120, 26, 8), '#1b1c22'), S(rrect(1200, 1006, 18, 110), '#141519'), S(ellipse(1209, 1120, 70, 10), '#141519'), S(rrect(1120, 760, 30, 230, 10), '#1b1c22')] } },
    phone: { z: 'mid', default: 'dark', states: { dark: [S(rrect(470, 806, 34, 14, 3), '#17191f')], ringing: [S(rrect(470, 806, 34, 14, 3), '#a9d8ff', { glow: true })], call: [S(rrect(470, 806, 34, 14, 3), '#7cf0a2', { glow: true })] } },
  };
  const fore = [S(rrect(0, 1236, W, 44), '#120f10', { alpha: 0.9 }), S(blob([[0, 1170], [140, 1150], [260, 1200], [260, 1280], [0, 1280]], { tension: 0.6 }), '#16141a')];
  return {
    id: 'bedroom', name: 'Bedroom (gaming setup)', size: [W, H], bed: 'house', ambient: 0.42, tint: '#1a2744',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 95, s: 1.2 }, { y: FLOOR + 200, s: 1.38 }],
    layers: { back, fore }, props,
    anchors: {
      bed: { x: 300, lane: 0, y: 812, prop: 'bed', note: 'lie / sit on the bed edge' }, bed_edge: { x: 420, lane: 1 }, window: { x: 240, lane: 0, prop: 'window' },
      closet: { x: 660, lane: 0, prop: 'closet' }, mirror: { x: 930, lane: 0, prop: 'mirror' }, desk: { x: 1210, lane: 1, prop: 'desk' }, monitor: { x: 1210, lane: 0, prop: 'monitor', y: 700 },
      tv: { x: 1210, lane: 0, prop: 'monitor', y: 700 }, door: { x: 1405, lane: 0, prop: 'door' }, corner_dark: { x: 40, lane: 1 }, phone: { x: 487, lane: 0, y: 806, prop: 'phone' },
      spot_A: { x: 470, lane: 2 }, spot_B: { x: 860, lane: 1 }, spot_C: { x: 1100, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'moon', kind: 'window', at: [240, 440], to: [520, 1180], r: 360, color: '#9fb8ff', k: 0.55, prop: 'window', on: ['night'] },
      { id: 'monitor', kind: 'point', at: [1210, 700], r: 420, color: '#7fb0ff', k: 0.8, prop: 'monitor', on: ['glow', 'static'], flicker: 'screen' },
      { id: 'lamp', kind: 'point', at: [1085, 720], r: 380, color: '#ffd08a', k: 0.9, prop: 'lamp', on: ['on', 'flicker'] },
      { id: 'lights', kind: 'point', at: [740, 200], r: 260, color: '#ff9ad5', k: 0.25 },
      { id: 'phone', kind: 'point', at: [487, 800], r: 160, color: '#a9d8ff', k: 0.6, prop: 'phone', on: ['ringing', 'call'], flicker: 'pulse' },
    ],
    particles: ['dust'],
    dressing: [
      { x: 470, y: 470, w: 130, n: 3, kinds: ['books', 'figure', 'plant', 'books', 'mug'] },
      { x: 470, y: 590, w: 130, n: 3, kinds: ['figure', 'books', 'box', 'mug', 'frame'] },
      { x: 1235, y: 560, w: 160, n: 4, kinds: ['figure', 'figure', 'books', 'plant', 'frame'] },
      { x: 470, y: 340, w: 100, h: 130, kinds: ['poster'] }, { x: 660, y: 330, w: 120, h: 120, kinds: ['poster'] },
      { x: 790, y: 500, w: 40, kinds: ['clock', 'calendar', 'frame'] }, { x: 1290, y: 640, w: 20, kinds: ['switch'] }, { x: 760, y: 930, w: 20, kinds: ['outlet'] },
      { x: 1160, y: 812, w: 60, kinds: ['mug', 'candle', 'figure', 'bottle'] }, { x: 960, y: 760, w: 90, n: 2, kinds: ['books', 'plant', 'frame', 'candle', 'mug'] },
      { x: 640, y: 1000, w: 60, p: 0.9, kinds: ['clothes', 'shoes', 'box'] }, { x: 1040, y: 1000, w: 60, p: 0.8, kinds: ['clothes', 'box', 'shoes'] },
      { x: 1250, y: 1000, w: 60, p: 0.7, kinds: ['shoes', 'box'] }, { x: 820, y: 360, w: 30, p: 0.6, kinds: ['crack', 'stain'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 700, cy: 640, zoom: 1 } }),
  };
}
