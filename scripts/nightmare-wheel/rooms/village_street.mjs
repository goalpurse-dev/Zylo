// SNOWY VILLAGE STREET in December: timber houses with warm windows, a shop window (GLASS) with a wreath, a front door
// with a step, a lamp post, fairy lights across the street, snow on every roof, a sled, falling snow.
import { S, rrect, poly, ellipse, blob, stroke, circle, door, cameras } from './_kit.mjs';

function house(x, w, h, base, wall, roof, win = '#ffcf7a') {
  const top = base - h;
  return [
    S(rrect(x, top, w, h), wall), ...Array.from({ length: Math.floor(h / 36) }, (_, i) => S(rrect(x, top + 18 + i * 36, w, 3), '#00000022')),
    S(poly([[x - 26, top + 4], [x + w / 2, top - w * 0.42], [x + w + 26, top + 4]]), roof),
    S(blob([[x - 30, top + 6], [x + w / 2, top - w * 0.42 - 6], [x + w + 30, top + 6], [x + w + 10, top + 16], [x + w / 2, top - w * 0.42 + 14], [x - 10, top + 16]], { tension: 0.4 }), '#e9eef4'),
    S(rrect(x + w * 0.2, top + 60, w * 0.22, 80, 3), win, { glow: true }), S(rrect(x + w * 0.58, top + 60, w * 0.22, 80, 3), win, { glow: true }),
    S(rrect(x + w * 0.2 - 4, top + 136, w * 0.22 + 8, 10, 3), '#e9eef4'), S(rrect(x + w * 0.58 - 4, top + 136, w * 0.22 + 8, 10, 3), '#e9eef4'),
  ];
}

export default function build() {
  const W = 1900, H = 1280, FLOOR = 1000;
  const sky = [S(rrect(0, 0, W, FLOOR), '#14223e'), S(rrect(0, 300, W, 400), '#1c3050', { alpha: 0.7 })];
  const stars = Array.from({ length: 30 }, (_, i) => S(circle((i * 433) % W, 30 + ((i * 197) % 260), 1.4), '#dfe6f5', { alpha: 0.6 }));
  const back = [
    ...sky, ...stars, S(circle(260, 160, 44), '#eef1e6', { glow: true }),
    // far roofs
    S(poly([[0, 560], [120, 470], [240, 560], [300, 500], [420, 560], [560, 480], [700, 560], [W, 560], [W, 700], [0, 700]]), '#0e1828'),
    ...house(40, 380, 430, FLOOR - 20, '#6a3a2e', '#2a2228'), ...house(1460, 400, 460, FLOOR - 20, '#3e5a4a', '#2a2228', '#ffd99a'),
    // the shop (middle) with its big window + sign
    S(rrect(500, 470, 880, 510), '#5a4a6a'), S(rrect(480, 440, 920, 40, 4), '#2a2228'), S(rrect(470, 424, 940, 22, 8), '#e9eef4'),
    S(rrect(640, 490, 360, 60, 6), '#2a2228'), S(rrect(650, 500, 340, 40, 4), '#c9a86b'),
    // street: snow bank, kerb, cobbles under snow
    S(rrect(0, FLOOR - 20, W, 20), '#cfd8e4'), S(rrect(0, FLOOR, W, H - FLOOR), '#bcc8d6'), ...Array.from({ length: 22 }, (_, i) => S(ellipse(60 + i * 88, FLOOR + 80 + (i % 3) * 50, 30, 6), '#a6b4c4', { alpha: 0.7 })),
    ...Array.from({ length: 8 }, (_, i) => [S(ellipse(300 + i * 160, FLOOR + 40 + (i % 2) * 14, 11, 4), '#8a98aa', { alpha: 0.6 }), S(ellipse(330 + i * 160, FLOOR + 48 + (i % 2) * 14, 11, 4), '#8a98aa', { alpha: 0.6 })]).flat(),
    // fairy lights across the street
    S(stroke(Array.from({ length: 21 }, (_, i) => [i * 95, 360 + Math.sin(i * 0.6) * 30 + (i % 7) * 6]), 1.5, 1.5), '#14161d'),
    ...Array.from({ length: 21 }, (_, i) => S(circle(i * 95, 366 + Math.sin(i * 0.6) * 30 + (i % 7) * 6, 6), ['#ffcf6a', '#ff6a6a', '#7fd1ff', '#8aff9a'][i % 4], { glow: true })),
  ];
  const shop = { x: 1010, y: 600, w: 330, h: 260 };
  const props = {
    shop_window: { z: 'back', default: 'glow', states: { glow: [S(rrect(shop.x - 10, shop.y - 10, shop.w + 20, shop.h + 20, 4), '#2a2228'), S(rrect(shop.x, shop.y, shop.w, shop.h, 2), '#f0c27a', { glow: true }), S(rrect(shop.x + 30, shop.y + 140, 70, 90, 6), '#c94a4a'), S(rrect(shop.x + 120, shop.y + 170, 90, 60, 6), '#4a8a5a'), S(circle(shop.x + 270, shop.y + 190, 36), '#d9b44a'), S(circle(shop.x + shop.w / 2, shop.y + 60, 40), '#2f6a3a'), S(circle(shop.x + shop.w / 2, shop.y + 60, 24), '#f0c27a'), S(circle(shop.x + shop.w / 2, shop.y + 96, 8), '#c93a3a')], dark: [S(rrect(shop.x - 10, shop.y - 10, shop.w + 20, shop.h + 20, 4), '#2a2228'), S(rrect(shop.x, shop.y, shop.w, shop.h, 2), '#1a2232')] }, glass: shop },
    door: { z: 'back', default: 'closed', states: door(620, 640, 160, 340, '#7a3a2e', '#2a2228', '#0a0b0e') },
    lamp_post: { z: 'mid', default: 'on', states: { on: [S(rrect(1414, 520, 14, 470), '#1e2228'), S(rrect(1396, 980, 50, 16, 4), '#1e2228'), S(poly([[1394, 520], [1448, 520], [1438, 470], [1404, 470]]), '#ffd99a', { glow: true }), S(rrect(1398, 462, 46, 10, 4), '#1e2228'), S(ellipse(1421, 460, 26, 7), '#e9eef4')], off: [S(rrect(1414, 520, 14, 470), '#1e2228'), S(rrect(1396, 980, 50, 16, 4), '#1e2228'), S(poly([[1394, 520], [1448, 520], [1438, 470], [1404, 470]]), '#4a4a44'), S(rrect(1398, 462, 46, 10, 4), '#1e2228')] } },
    sled: { z: 'mid', default: 'there', states: { there: [S(rrect(820, 960, 140, 16, 4), '#a83a2e'), S(stroke([[810, 984], [960, 984], [976, 970]], 4, 4), '#3a3a40'), S(rrect(840, 976, 6, 10), '#3a3a40'), S(rrect(930, 976, 6, 10), '#3a3a40')], gone: [] } },
  };
  const fore = [S(blob([[0, H], [0, 1150], [160, 1130], [320, 1180], [360, H]], { tension: 0.6 }), '#dfe6ee'), S(blob([[1640, H], [1700, 1160], [1820, 1140], [W, 1150], [W, H]], { tension: 0.6 }), '#dfe6ee')];
  return {
    id: 'village_street', name: 'Snowy village street in December', size: [W, H], bed: 'wind', ambient: 0.5, tint: '#1a2a44',
    lanes: [{ y: FLOOR + 10, s: 1.05 }, { y: FLOOR + 100, s: 1.22 }, { y: FLOOR + 200, s: 1.4 }],
    layers: { back, fore }, props,
    anchors: {
      door: { x: 700, lane: 0, prop: 'door', note: 'the front door of the house you live in' }, shop_window: { x: 1175, lane: 0, prop: 'shop_window' }, lamp_post: { x: 1421, lane: 0, prop: 'lamp_post' },
      sled: { x: 890, lane: 0, prop: 'sled' }, house_left: { x: 230, lane: 0 }, house_right: { x: 1660, lane: 0 }, roof: { x: 230, lane: 0, y: 560, note: 'on the roof of the left house' },
      spot_A: { x: 500, lane: 2 }, spot_B: { x: 950, lane: 1 }, spot_C: { x: 1400, lane: 2 }, offscreen_left: { x: -220, lane: 1 }, offscreen_right: { x: W + 220, lane: 1 },
    },
    lights: [
      { id: 'lamp_post', kind: 'point', at: [1421, 500], r: 520, color: '#ffd99a', k: 0.85, prop: 'lamp_post', on: ['on'] },
      { id: 'shop', kind: 'point', at: [1175, 730], r: 420, color: '#f0c27a', k: 0.7, prop: 'shop_window', on: ['glow'] },
      { id: 'windows', kind: 'point', at: [230, 640], r: 300, color: '#ffcf7a', k: 0.5, flicker: 'candle' },
      { id: 'fairy', kind: 'point', at: [950, 380], r: 600, color: '#ffb3c4', k: 0.3 },
      { id: 'moon', kind: 'point', at: [260, 160], r: 900, color: '#a9c2e6', k: 0.35 },
    ],
    particles: ['snow'],
    dressing: [
      { x: 560, y: 980, w: 60, p: 0.9, kinds: ['bucket', 'box'] }, { x: 1560, y: 980, w: 80, p: 0.9, kinds: ['box', 'bucket'] }, { x: 820, y: 520, w: 30, p: 0.8, kinds: ['crack', 'stain'] },
      { x: 700, y: 625, w: 30, kinds: ['lantern'] }, { x: 1700, y: 1000, w: 300, kinds: ['footprints'] },
    ],
    cameras: cameras(W, H, { wide: { cx: 950, cy: 640, zoom: 1 } }),
  };
}
