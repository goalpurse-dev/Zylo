// The drawing kit for Scary Stories sets (2D canvas, 720x1280). Shared by sets.js and the still preview.
// opening.js still has its own copies of these helpers; the next renderer pass moves it onto this file.
import { drawPerson } from './characters.js';

export const width = 720;
export const height = 1280;

export function box(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function shape(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

export function line(ctx, color, thickness, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
}

export function oval(ctx, color, x, y, rx, ry, rotation = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rotation, 0, Math.PI * 2);
  ctx.fill();
}

export function gradient(ctx, top, bottom, y0 = 0, y1 = height) {
  const fill = ctx.createLinearGradient(0, y0, 0, y1);
  fill.addColorStop(0, top);
  fill.addColorStop(1, bottom);
  box(ctx, fill, 0, y0, width, y1 - y0);
}

export function glow(ctx, x, y, radius, color) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, color);
  fill.addColorStop(1, 'transparent');
  box(ctx, fill, x - radius, y - radius, radius * 2, radius * 2);
}

/** a cone of light (torch, headlight, door gap) from (x, y) toward (tx, ty) */
export function beam(ctx, x, y, tx, ty, spread, color) {
  const fill = ctx.createLinearGradient(x, y, tx, ty);
  fill.addColorStop(0, color);
  fill.addColorStop(1, 'transparent');
  const angle = Math.atan2(ty - y, tx - x);
  const length = Math.hypot(tx - x, ty - y);
  const side = Math.tan(spread) * length;
  const nx = -Math.sin(angle) * side;
  const ny = Math.cos(angle) * side;
  shape(ctx, fill, [[x, y], [tx + nx, ty + ny], [tx - nx, ty - ny]]);
}

/** darkness everywhere except a soft round hole (torch, peephole, vignette) */
export function darkness(ctx, x, y, inner, outer, color = '#030407') {
  const fill = ctx.createRadialGradient(x, y, inner, x, y, outer);
  fill.addColorStop(0, 'transparent');
  fill.addColorStop(1, color);
  box(ctx, fill, 0, 0, width, height);
}

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function text(ctx, value, x, y, font, color, align = 'start') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
  ctx.textAlign = 'start';
}

/** night-vision grade: everything after this call is read back and tinted green-grey with grain and scan lines */
export function nightVision(ctx, seed = 0, tint = [150, 220, 160]) {
  const image = ctx.getImageData(0, 0, width, height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    const grain = (hash(i * 0.37 + seed) - 0.5) * 0.12;
    const v = Math.min(1, Math.max(0, lum * 1.35 + 0.04 + grain));
    d[i] = v * tint[0];
    d[i + 1] = v * tint[1];
    d[i + 2] = v * tint[2];
  }
  ctx.putImageData(image, 0, 0);
  for (let y = 0; y < height; y += 4) box(ctx, '#00000022', 0, y, width, 1);
  darkness(ctx, 360, 640, 360, 760, '#000000cc');
}

/**
 * A figure (the threat, or a person), feet at (x, y), `scale` 1 = 344 px from hips to feet. Looks:
 * hood | bald | hat | hair; `pale` skin; `stare` = the wide-eyed grin; `back` = seen from behind.
 */
// (owner 2026-12-03) one villain per video: a story's own villain look replaces the built-in threat figures of every
// place (a staring figure that isn't you in your teal coat); null = the places' own figures (the finished stories)
let VILLAIN = null;
export function setVillain(look) { VILLAIN = look ?? null; }

export function figure(ctx, x, y, scale, opts = {}) {
  const o = VILLAIN && opts.stare && opts.coat !== '#345355' ? { ...opts, ...VILLAIN } : opts;
  // (owner 2026-12-03) a story's own villain from the character kit (characters.js VILLAINS): drawn with the kit
  if (o.villain) {
    ctx.save();
    if (o.crouch) { ctx.translate(x, y); ctx.scale(1, 1 - o.crouch * 0.35); ctx.translate(-x, -y); }
    drawPerson(ctx, x, y, scale * 0.73, o, { t: o.t ?? 1, stride: o.stride ?? 0, reach: o.reach ?? 0, turn: (o.tilt ?? 0) * 4 });
    ctx.restore();
    return;
  }
  const { coat = '#20262c', coatShade = '#151a20', skin = '#c6a592', look = 'hood', stare = 0, back = false,
    tilt = 0, stride = 0, reach = 0, legs = '#141a20', thin = 1, crouch = 0, hair = '#2a1d16', faceless = false } = o;
  ctx.save();
  ctx.translate(x, y - (344 - crouch * 120) * scale);
  ctx.scale(scale * thin, scale);
  for (const side of [-1, 1]) {
    const sx = side * stride * 31;
    line(ctx, legs, 27, [[side * 24, 204], [side * 26 + sx * 0.6 + crouch * side * 40, 282 - crouch * 70], [side * 30 + sx, 344 - crouch * 120]]);
  }
  shape(ctx, coat, [[-34, 58], [34, 58], [66, 104], [60, 222], [-60, 228], [-70, 103]]);
  shape(ctx, coatShade, [[0, 64], [33, 61], [64, 106], [58, 222], [4, 226]]);
  line(ctx, coat, 28, [[-58, 105], [-76, 150], [-80, 192 - reach * 120]]);
  line(ctx, coatShade, 26, [[56, 107], [76, 146], [82 - stride * 14, 190 - reach * 40]]);
  oval(ctx, skin, -80, 196 - reach * 120, 13, 15);
  oval(ctx, skin, 82 - stride * 14, 194 - reach * 40, 12, 14);
  ctx.save();
  ctx.rotate(tilt);
  if (look === 'hood') shape(ctx, '#11161d', [[-70, 3], [-65, -46], [-35, -80], [5, -91], [43, -78], [66, -51], [72, 10], [50, 67], [16, 86], [-36, 75], [-58, 52]]);
  if (back) {
    if (look === 'hood') shape(ctx, '#1b222b', [[-57, -43], [-30, -72], [10, -82], [43, -66], [53, -45], [40, 40], [-45, 40]]);
    else oval(ctx, look === 'hair' ? hair : skin, 0, -12, 46, 56);
    if (look === 'hat') { box(ctx, '#15181d', -62, -62, 124, 12); shape(ctx, '#15181d', [[-40, -60], [-34, -104], [34, -104], [40, -60]]); }
    ctx.restore();
    ctx.restore();
    return;
  }
  shape(ctx, skin, [[-46, -44], [-20, -62], [18, -63], [40, -46], [46, -6], [38, 40], [14, 60], [-14, 58], [-40, 38], [-48, 6]]);
  shape(ctx, '#00000022', [[4, -62], [18, -63], [40, -46], [46, -6], [38, 40], [14, 60], [6, 20]]);
  if (look === 'hair') shape(ctx, hair, [[-50, -10], [-48, -48], [-20, -72], [22, -72], [48, -48], [48, -10], [36, -40], [-30, -44]]);
  if (look === 'hat') { box(ctx, '#15181d', -66, -56, 132, 12); shape(ctx, '#15181d', [[-42, -54], [-36, -100], [36, -100], [42, -54]]); }
  if (faceless && !stare) {
    // a mannequin: no face, just the moulded brow and nose catching the light
    line(ctx, '#00000030', 3, [[-30, -20], [-8, -24]]);
    line(ctx, '#00000030', 3, [[8, -24], [30, -20]]);
    line(ctx, '#00000026', 3, [[2, -14], [6, 14], [-2, 18]]);
  } else if (stare) {
    for (const [ex, ey] of [[-22, -14], [20, -16]]) {
      oval(ctx, '#1d1218', ex, ey, 16, 13);
      oval(ctx, '#f4ecdc', ex, ey, 12.5, 10);
      line(ctx, '#c0393b88', 1, [[ex - 11, ey + 2], [ex - 4, ey + 1]]);
      oval(ctx, '#a51f27', ex + 1, ey, 4.4, 4.4);
      oval(ctx, '#050507', ex + 1, ey, 2, 2);
      oval(ctx, '#ffffff', ex - 0.6, ey - 2, 1, 1);
    }
    shape(ctx, '#170c11', [[-32, 22], [-18, 30], [0, 32], [20, 27], [34, 16], [28, 34], [10, 46], [-10, 46], [-27, 36]]);
    shape(ctx, '#ede1c8', [[-28, 25], [-18, 31], [0, 33], [20, 28], [30, 20], [27, 29], [0, 37], [-23, 33]]);
    for (let tx = -22; tx <= 24; tx += 6.5) line(ctx, '#5e4a44', 1.2, [[tx, 27], [tx + 0.5, 35]]);
    line(ctx, '#3a2a30', 2.2, [[-38, -30], [-22, -35], [-9, -28]]);
    line(ctx, '#3a2a30', 2.2, [[8, -31], [21, -36], [36, -30]]);
  } else {
    oval(ctx, '#1a1c22', -21, -13, 4, 4);
    oval(ctx, '#1a1c22', 19, -15, 4, 4);
    line(ctx, '#6a4a44', 2.5, [[-14, 32], [0, 34], [14, 31]]);
  }
  ctx.restore();
  ctx.restore();
}

/** the viewer's own hand (teal sleeve), as in The Witness */
export function hand(ctx, x, y, scale, angle, mirrored = false, sleeve = '#345355') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(mirrored ? -scale : scale, scale);
  shape(ctx, sleeve, [[-41, 106], [42, 97], [69, 284], [-67, 284]]);
  const skin = '#be9175';
  shape(ctx, skin, [[-40, 100], [-49, 45], [-26, -6], [24, -13], [50, 40], [40, 101]]);
  for (const [finger, top] of [[-25, -53], [-8, -71], [10, -62], [28, -46]]) {
    line(ctx, skin, 16, [[finger + 3, 27], [finger, top + 16], [finger + 2, top]]);
  }
  line(ctx, '#b08469', 17, [[39, 67], [63, 43], [62, 16]]);
  ctx.restore();
}
