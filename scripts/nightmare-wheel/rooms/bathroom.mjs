// BATHROOM with a big mirror: sink + cabinet, the mirror, a shower curtain, a flickering ceiling light, the door,
// tiled walls. Cold teal-grey; the single bulb is the only light.
import { S, rrect, poly, ellipse, blob, stroke, circle, tiles, door, mirror, lampShapes, cameras } from './_kit.mjs';

export default function build() {
  const W = 1100, H = 1280, FLOOR = 990;
  const back = [
    ...tiles(0, 0, W, 560, '#3a474c', '#323e42', 52),
    ...tiles(0, 560, W, FLOOR - 560, '#2f3b40', '#283236', 52),
    S(rrect(0, 552, W, 12), '#455459'),
    ...tiles(0, FLOOR, W, H - FLOOR, '#24292c', '#1b1f22', 92),
    S(rrect(0, FLOOR - 8, W, 10), '#1c2225'),
    // towel rail + towel
    S(rrect(845, 560, 6, 60), '#9aa4a8'), S(rrect(850, 600, 34, 220, 6), '#7a3b3b'), S(rrect(850, 600, 34, 26, 6), '#622f2f'),
    // shower tray (behind the curtain)
    S(rrect(20, 940, 260, 50, 6), '#cdd4d6'), S(rrect(20, 90, 8, 900), '#9aa4a8'), S(rrect(20, 90, 270, 8, 4), '#9aa4a8'),
    // wall vent, a shelf beside the mirror, socket, pipe under the sink, the bath mat
    S(rrect(808, 128, 64, 40, 3), '#a7b0b4'), ...[0, 1, 2, 3].map((i) => S(rrect(813, 133 + i * 9, 54, 4, 2), '#5d666a')),
    S(rrect(792, 420, 96, 10, 2), '#c9cfd2'), S(rrect(800, 430, 6, 12), '#9aa4a8'), S(rrect(874, 430, 6, 12), '#9aa4a8'),
    S(rrect(790, 690, 18, 26, 2), '#e2e2da'), S(rrect(795, 697, 2, 5), '#3a3a3a'), S(rrect(801, 697, 2, 5), '#3a3a3a'),
    S(rrect(380, 1040, 340, 40, 14), '#4f7f8f'), ...[0, 1, 2].map((i) => S(rrect(396, 1048 + i * 10, 308, 3), '#6f9faf', { alpha: 0.7 })),
  ];
  const props = {
    mirror: { z: 'back', default: 'normal', ...mirror(330, 230, 440, 380, '#8b8f93', '#425a62', 6) },
    light: { z: 'back', default: 'flicker', states: { ...lampShapes(550, 120, 'ceiling'), flicker: lampShapes(550, 120, 'ceiling').on } },
    curtain: {
      z: 'mid', default: 'closed',
      states: {
        closed: [S(blob([[30, 96], [290, 96], [300, 960], [260, 940], [210, 965], [150, 945], [90, 968], [30, 950]], { tension: 0.4 }), '#b9c7c3'), ...[70, 130, 190, 250].map((x) => S(stroke([[x, 100], [x + 6, 520], [x - 4, 940]], 6, 8), '#a4b3af'))],
        blowing: [S(blob([[30, 96], [290, 96], [340, 600], [320, 950], [200, 930], [90, 968], [30, 950]], { tension: 0.5 }), '#b9c7c3'), ...[70, 140, 210, 280].map((x) => S(stroke([[x, 100], [x + 30, 520], [x + 20, 930]], 6, 8), '#a4b3af'))],
        open: [S(blob([[30, 96], [90, 96], [96, 960], [30, 960]], { tension: 0.3 }), '#b9c7c3'), S(stroke([[60, 100], [62, 950]], 6, 8), '#a4b3af')],
      },
    },
    sink: { z: 'mid', default: 'on', states: { on: [S(rrect(360, 700, 380, 290, 8), '#30383c'), S(rrect(380, 730, 160, 230, 6), '#3a4448'), S(rrect(560, 730, 160, 230, 6), '#3a4448'), S(circle(530, 840, 5), '#c9cfd2'), S(circle(570, 840, 5), '#c9cfd2'), S(rrect(340, 680, 420, 30, 10), '#e3e7e8'), S(ellipse(550, 690, 110, 12), '#b9c1c4'), S(rrect(540, 640, 20, 40, 4), '#a5adb1'), S(rrect(540, 640, 46, 10, 4), '#a5adb1')] } },
    door: { z: 'back', default: 'open', states: (() => {
      // open to a dark hallway: far wall, a picture, the floor running away, another door further down
      const d = door(900, 380, 160, 610, '#6b6158', '#4b443d', '#0c1016');
      const hall = [S(rrect(936, 470, 124, 360), '#151c25'), S(poly([[932, 830], [1060, 830], [1060, 990], [900, 990]]), '#10151b'), S(rrect(978, 560, 36, 46, 2), '#2a2520'), S(rrect(982, 564, 28, 38), '#3a4a5a', { alpha: 0.8 }), S(rrect(1030, 600, 26, 230), '#07090c'), S(rrect(936, 470, 124, 8), '#0b0f14')];
      return { ...d, open: [d.open[0], d.open[1], ...hall, ...d.open.slice(2)], ajar: [d.ajar[0], d.ajar[1], ...hall, ...d.ajar.slice(2)] };
    })() },
    shelf: { z: 'mid', default: 'on', states: { on: [S(rrect(320, 650, 460, 12, 3), '#d7dde0'), S(rrect(330, 662, 440, 6), '#a9b1b4')] } },
    water: { z: 'mid', default: 'calm', states: { calm: [], drip: [S(ellipse(584, 676, 2.4, 4), '#bfe6ff', { glow: true })], running: [S(rrect(578, 650, 6, 38, 3), '#bfe6ff', { alpha: 0.8 })] } },
  };
  const fore = [S(rrect(0, 1240, W, 40), '#0f1213')];
  return {
    id: 'bathroom', name: 'Bathroom (big mirror)', size: [W, H], bed: 'bathroom', ambient: 0.46, tint: '#16302f',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 100, s: 1.22 }, { y: FLOOR + 200, s: 1.4 }],
    layers: { back, fore }, props,
    anchors: {
      mirror: { x: 550, lane: 0, prop: 'mirror' }, sink: { x: 550, lane: 1, prop: 'sink' }, shower: { x: 160, lane: 0, prop: 'curtain' }, door: { x: 980, lane: 0, prop: 'door' },
      light: { x: 550, lane: 0, y: 120, prop: 'light' }, corner_dark: { x: 1050, lane: 1 }, spot_A: { x: 300, lane: 2 }, spot_B: { x: 760, lane: 2 }, spot_C: { x: 550, lane: 2 },
      offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'bulb', kind: 'point', at: [550, 140], r: 620, color: '#e8f0dc', k: 0.85, prop: 'light', on: ['on', 'flicker'], flicker: 'buzz' },
      { id: 'door_gap', kind: 'point', at: [980, 985], r: 120, color: '#ffcf8a', k: 0.3 },
      { id: 'hallway', kind: 'point', at: [1000, 640], r: 200, color: '#6a7aa8', k: 0.35, prop: 'door', on: ['open', 'ajar'] },
    ],
    particles: ['dust'],
    dressing: [
      { x: 550, y: 650, w: 400, n: 5, layer: 'mid', kinds: ['cup_brush', 'bottle', 'soap', 'bottle', 'candle', 'bottle'] },
      { x: 840, y: 420, w: 90, n: 2, kinds: ['bottle', 'plant', 'candle', 'bottle'] },
      { x: 150, y: 330, w: 40, p: 0.7, kinds: ['crack', 'stain'] }, { x: 700, y: 860, w: 40, p: 0.6, kinds: ['stain'] },
      { x: 880, y: 300, w: 60, p: 0.8, kinds: ['towel', 'frame', 'clock'] }, { x: 820, y: 990, w: 60, p: 0.7, kinds: ['box', 'bucket', 'shoes'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 550, cy: 640, zoom: 1 } }),
  };
}
