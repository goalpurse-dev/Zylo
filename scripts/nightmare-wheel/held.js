// NIGHTMARE WHEEL: small props a hand can hold (swaps.holdR / holdL). Drawn in the hand's space: the wrist is 0,0,
// the fingers point down +y. `glow` shapes get a soft light; the page adds the bigger light (phone glow, torch cone).
import { S, rrect, ellipse, stroke, poly, circle, blob } from './shapes.js';

export const HELD = {
  phone: [S(rrect(-7, 4, 14, 24, 2.5), '#17191f'), S(rrect(-6, 5.5, 12, 20, 1.8), '#a9d8ff', { glow: true })],
  flashlight: [S(rrect(-4.5, -2, 9, 26, 3), '#3a3e47'), S(rrect(-6, 20, 12, 9, 2), '#5d636e'), S(ellipse(0, 29.5, 5, 2), '#fff4c4', { glow: true })],
  axe: [S(stroke([[0, -16], [0, 8], [0, 36]], 4.5, 4), '#7a5532'), S(poly([[2, 26], [18, 20], [22, 34], [18, 46], [2, 40]]), '#aeb6bf'), S(poly([[16, 22], [22, 34], [18, 44], [19, 33]]), '#e2e8ee')],
  hand_mirror: [S(stroke([[0, 0], [0, 14]], 4, 3.5), '#6b4a2e'), S(ellipse(0, 26, 10, 12), '#8a6a3e'), S(ellipse(0, 26, 8, 10), '#b8d0dc', { glow: true })],
  candle: [S(rrect(-3.5, 2, 7, 18, 2), '#efe6cf'), S(ellipse(0, 0, 2.4, 4.5), '#ffcf6a', { glow: true })],
  coins: [S(circle(-3, 10, 4), '#d6b04a'), S(circle(3, 12, 4), '#e6c35c'), S(circle(0, 16, 4), '#c9a03e')],
  seeds: [S(ellipse(0, 14, 10, 8), '#8a6d47'), ...[[-5, 22], [2, 25], [6, 20], [-1, 28]].map(([x, y]) => S(ellipse(x, y, 1.6, 2.2), '#e6d39a'))],
  // Death: a scythe with a long snath and a pale blade; an hourglass with sand
  scythe: [S(stroke([[0, -110], [0, 0], [0, 70]], 4.5, 4), '#3a2c22'), S(blob([[0, -112], [-70, -126], [-118, -100], [-80, -110], [-6, -100]], { tension: 0.5 }), '#c9cfd6'), S(blob([[-70, -124], [-118, -100], [-90, -116]], { tension: 0.5 }), '#eef2f5')],
  hourglass: [S(rrect(-11, 4, 22, 4, 2), '#7a5532'), S(rrect(-11, 34, 22, 4, 2), '#7a5532'), S(poly([[-8, 8], [8, 8], [1.5, 21], [8, 34], [-8, 34], [-1.5, 21]]), '#cfe6ee', { alpha: 0.6 }), S(poly([[-5, 11], [5, 11], [0, 19]]), '#e6c35c'), S(poly([[-6, 34], [6, 34], [0, 27]]), '#e6c35c')],
  // Baba Yaga: pestle + broom
  pestle: [S(stroke([[0, -30], [0, 40]], 6, 7), '#8a6d47'), S(ellipse(0, 42, 7, 9), '#7a5c3a')],
  broom: [S(stroke([[0, -60], [0, 40]], 4, 4), '#7a5532'), S(blob([[-12, 40], [12, 40], [20, 86], [-20, 86]], { tension: 0.3 }), '#c9a86b'), S(rrect(-11, 42, 22, 5, 2), '#5b3b22')],
  // Krampus: a bundle of birch switches; Kuchisake-onna: big scissors; candy to throw
  birch: [S(rrect(-5, 0, 10, 10, 3), '#7a3b2e'), ...[-8, -4, 0, 4, 8].map((x, i) => S(stroke([[0, 6], [x * 2, 70 + (i % 2) * 8]], 2.2, 1), '#d9d2c4'))],
  scissors: [S(ellipse(-5, 4, 5, 6), '#2a2d33'), S(ellipse(5, 4, 5, 6), '#2a2d33'), S(ellipse(-5, 4, 2.6, 3.4), '#6a7378'), S(ellipse(5, 4, 2.6, 3.4), '#6a7378'), S(poly([[-3, 10], [1, 10], [3, 52], [0, 56]]), '#c9cfd6'), S(poly([[3, 10], [-1, 10], [-3, 52], [0, 56]]), '#aeb6bf')],
  candy: [S(circle(0, 14, 5), '#f07fb0'), S(poly([[-5, 14], [-11, 9], [-11, 19]]), '#f4e27a'), S(poly([[5, 14], [11, 9], [11, 19]]), '#f4e27a')],
  sack: [S(blob([[-6, 0], [6, 0], [26, 40], [20, 70], [-20, 70], [-26, 40]], { tension: 0.6 }), '#6b5a44'), S(rrect(-8, 4, 16, 6, 3), '#4a3e30')],
  chain: [...Array.from({ length: 7 }, (_, i) => S(ellipse((i % 2) * 2, 6 + i * 9, 4, 5.5), '#7a7f86'))],
  bell: [S(stroke([[0, 0], [0, 10]], 2, 2), '#5d666a'), S(blob([[-9, 26], [-7, 12], [0, 8], [7, 12], [9, 26]], { tension: 0.5 }), '#d6b04a'), S(circle(0, 28, 2.6), '#8a6d2a')],
  // Dullahan carries his own head (glowing eyes, it looks around on its own: the page swings it)
  own_head: [S(ellipse(0, 22, 16, 19), '#c9c7b8'), S(ellipse(-6, 18, 3.4, 2.4), '#9dff8a', { glow: true }), S(ellipse(6, 18, 3.4, 2.4), '#9dff8a', { glow: true }), S(rrect(-6, 30, 12, 2.6, 1.3), '#3a2a2a'), S(blob([[-16, 16], [-12, 2], [0, -2], [12, 2], [16, 16], [8, 8], [-8, 8]]), '#2a2420')],
};
