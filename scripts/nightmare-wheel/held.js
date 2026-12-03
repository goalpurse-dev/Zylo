// NIGHTMARE WHEEL: small props a hand can hold (swaps.holdR / holdL). Drawn in the hand's space: the wrist is 0,0,
// the fingers point down +y. `glow` shapes get a soft light; the page adds the bigger light (phone glow, torch cone).
import { S, rrect, ellipse, stroke, poly, circle } from './shapes.js';

export const HELD = {
  phone: [S(rrect(-7, 4, 14, 24, 2.5), '#17191f'), S(rrect(-6, 5.5, 12, 20, 1.8), '#a9d8ff', { glow: true })],
  flashlight: [S(rrect(-4.5, -2, 9, 26, 3), '#3a3e47'), S(rrect(-6, 20, 12, 9, 2), '#5d636e'), S(ellipse(0, 29.5, 5, 2), '#fff4c4', { glow: true })],
  axe: [S(stroke([[0, -16], [0, 8], [0, 36]], 4.5, 4), '#7a5532'), S(poly([[2, 26], [18, 20], [22, 34], [18, 46], [2, 40]]), '#aeb6bf'), S(poly([[16, 22], [22, 34], [18, 44], [19, 33]]), '#e2e8ee')],
  hand_mirror: [S(stroke([[0, 0], [0, 14]], 4, 3.5), '#6b4a2e'), S(ellipse(0, 26, 10, 12), '#8a6a3e'), S(ellipse(0, 26, 8, 10), '#b8d0dc', { glow: true })],
  candle: [S(rrect(-3.5, 2, 7, 18, 2), '#efe6cf'), S(ellipse(0, 0, 2.4, 4.5), '#ffcf6a', { glow: true })],
  coins: [S(circle(-3, 10, 4), '#d6b04a'), S(circle(3, 12, 4), '#e6c35c'), S(circle(0, 16, 4), '#c9a03e')],
};
