// NIGHTMARE WHEEL: the seeded "dressing" layer. Every room lists slots (shelves, wall spaces, floor spots, desk tops);
// each video picks small props for them from its own seed, so the same room never looks quite the same twice.
// Slot: { x, y (the line the items stand on / the centre of a wall area), w, h?, kinds:[...], n? (how many), p? (chance) }
// Items are flat shapes, no outlines (base + one shade tone), in world units like the rest of the room.
import { S, rrect, poly, ellipse, blob, stroke, circle } from '../shapes.js';

export function rng(seed) {
  let a = (typeof seed === 'string' ? [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 7) : seed) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const BOOKS = ['#7a3b3b', '#38556b', '#5b6b3a', '#8a6a3a', '#4a3e62', '#2f5d57', '#9a8b6a', '#6b2f45'];
const BRIGHT = ['#e05a4f', '#f0b44a', '#4fa3e0', '#7bd38a', '#c58ae0', '#f07fb0', '#5fd0c8'];
const NOTE = ['#f4e27a', '#f7a8c4', '#9fe0f0', '#b6f09a', '#f6c48a'];

// ---------------------------------------------------------------- the items (x = centre, y = the line they stand on)
export const ITEMS = {
  books: (r, x, y, w = 70) => { const out = []; let bx = x - w / 2; while (bx < x + w / 2 - 6) { const bw = 7 + r() * 7, bh = 26 + r() * 22, lean = r() < 0.12; const c = pick(r, BOOKS); out.push(S(lean ? poly([[bx, y], [bx + bw, y], [bx + bw + 10, y - bh], [bx + 10, y - bh]]) : rrect(bx, y - bh, bw, bh, 1.5), c), S(rrect(bx + 1.5, y - bh * 0.7, bw - 3, 3), '#e9dfc4', { alpha: 0.5 })); bx += bw + 1.2 + (lean ? 10 : 0); } return out; },
  figure: (r, x, y) => { const c = pick(r, BRIGHT), h = 22 + r() * 14; return [S(rrect(x - 7, y - h * 0.62, 14, h * 0.62, 4), c), S(circle(x, y - h * 0.62 - 8, 8), pick(r, ['#f0c9a0', '#9be08a', '#c9c9d6', c])), S(rrect(x - 9, y - 3, 18, 3, 1.5), '#2a2d33')]; },
  plant: (r, x, y) => { const g = pick(r, ['#3f7a48', '#4f8a3c', '#2f6a55']); return [S(poly([[x - 12, y - 22], [x + 12, y - 22], [x + 9, y], [x - 9, y]]), pick(r, ['#b8673c', '#d9d4c8', '#55606a'])), ...[-1, -0.4, 0.3, 0.9].map((k, i) => S(blob([[x, y - 22], [x + k * 22, y - 40 - i * 6], [x + k * 10, y - 26]]), i % 2 ? g : `${g}`))]; },
  frame: (r, x, y) => { const w = 26 + r() * 18, h = w * (0.8 + r() * 0.5); return [S(rrect(x - w / 2, y - h, w, h, 2), pick(r, ['#2a2520', '#c9b27a', '#e9e5dc'])), S(rrect(x - w / 2 + 4, y - h + 4, w - 8, h - 8, 1), pick(r, ['#6b8aa6', '#a6866b', '#7aa66b', '#a67a9a']))]; },
  bottle: (r, x, y) => { const h = 26 + r() * 22, w = 9 + r() * 8, c = pick(r, ['#3f8a6a', '#e9e5dc', '#4a78b8', '#c95a5a', '#d9b44a', '#8a5ab8']); return [S(rrect(x - w / 2, y - h, w, h, 3), c), S(rrect(x - 3, y - h - 8, 6, 9, 1.5), pick(r, ['#e9e5dc', '#2a2d33', '#c9b27a'])), S(rrect(x - w / 2 + 2, y - h * 0.65, w - 4, h * 0.3, 1), '#ffffff', { alpha: 0.35 })]; },
  cup_brush: (r, x, y) => [S(rrect(x - 10, y - 26, 20, 26, 4), pick(r, ['#7ec8c0', '#e9e5dc', '#f0b44a'])), S(stroke([[x - 3, y - 20], [x - 8, y - 52]], 3, 3), pick(r, BRIGHT)), S(stroke([[x + 3, y - 20], [x + 7, y - 48]], 3, 3), pick(r, BRIGHT)), S(rrect(x - 11, y - 58, 6, 9, 2), '#f4f4f4')],
  soap: (r, x, y) => [S(ellipse(x, y - 4, 16, 4), '#c9cfd2'), S(rrect(x - 10, y - 13, 20, 9, 4), pick(r, ['#f0a8c4', '#b6f09a', '#f4e27a']))],
  candle: (r, x, y) => [S(rrect(x - 5, y - 26, 10, 26, 2), '#efe6cf'), S(ellipse(x, y - 32, 3, 6), '#ffcf6a', { glow: true })],
  poster: (r, x, y, w = 90, h = 120) => { const bg = pick(r, ['#2f4a6b', '#6b2f3a', '#2f6b5a', '#4a3a6b', '#6b5a2f']), fg = pick(r, BRIGHT); const motif = Math.floor(r() * 4); const m = motif === 0 ? [S(circle(x, y - 6, w * 0.26), fg)] : motif === 1 ? [S(poly([[x - w * 0.3, y + h * 0.15], [x, y - h * 0.3], [x + w * 0.3, y + h * 0.15]]), fg)] : motif === 2 ? [S(rrect(x - w * 0.32, y - h * 0.08, w * 0.64, 6), fg), S(rrect(x - w * 0.32, y + 6, w * 0.4, 6), fg)] : [S(blob([[x - w * 0.3, y], [x - w * 0.1, y - h * 0.25], [x + w * 0.25, y - h * 0.1], [x + w * 0.2, y + h * 0.2]]), fg)]; return [S(rrect(x - w / 2, y - h / 2, w, h, 2), bg), ...m, S(rrect(x - w * 0.36, y + h * 0.3, w * 0.72, 7), '#e9e5dc', { alpha: 0.8 }), S(circle(x, y - h / 2 + 4, 2.5), '#c9cfd2')]; },
  sticky: (r, x, y) => { const out = []; const n = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const nx = x + (r() - 0.5) * 40, ny = y + (r() - 0.5) * 30; out.push(S(poly([[nx - 9, ny - 9], [nx + 9, ny - 10], [nx + 10, ny + 8], [nx - 8, ny + 9]]), pick(r, NOTE)), S(rrect(nx - 6, ny - 3, 11, 1.6), '#5a5040', { alpha: 0.6 }), S(rrect(nx - 6, ny + 2, 8, 1.6), '#5a5040', { alpha: 0.6 })); } return out; },
  vent: (r, x, y) => [S(rrect(x - 30, y - 18, 60, 36, 3), '#a7b0b4'), ...[0, 1, 2, 3].map((i) => S(rrect(x - 25, y - 13 + i * 8, 50, 4, 2), '#5d666a'))],
  outlet: (r, x, y) => [S(rrect(x - 9, y - 13, 18, 26, 2), '#e2e2da'), S(rrect(x - 4, y - 7, 2, 5), '#3a3a3a'), S(rrect(x + 2, y - 7, 2, 5), '#3a3a3a')],
  switch: (r, x, y) => [S(rrect(x - 9, y - 14, 18, 28, 2), '#e2e2da'), S(rrect(x - 3, y - 7, 6, 12, 1.5), '#c9c9c0')],
  cable: (r, x, y, w = 120) => [S(stroke([[x - w / 2, y], [x - w / 4, y + 26 + r() * 20], [x + w / 4, y + 18 + r() * 24], [x + w / 2, y + 2]].map(([a, b]) => [a, b]), 3, 3), pick(r, ['#1a1c20', '#2a2d33', '#e2e2da']))],
  rug: (r, x, y, w = 300) => { const c = pick(r, ['#6b3a3a', '#3a4a6b', '#4a6b5a', '#6b5a3a']), c2 = pick(r, ['#c9a86b', '#d9d4c8', '#a6cbd9']); return [S(ellipse(x, y, w / 2, 26), c), S(ellipse(x, y, w / 2 - 22, 17), c2, { alpha: 0.5 }), S(ellipse(x, y, w / 2 - 44, 10), c)]; },
  clothes: (r, x, y) => [S(blob([[x - 46, y], [x - 30, y - 22], [x - 4, y - 30], [x + 28, y - 18], [x + 44, y]], { tension: 0.6 }), pick(r, ['#4a5a7a', '#7a3b3b', '#3a6b5a'])), S(blob([[x - 20, y - 10], [x + 2, y - 34], [x + 26, y - 22], [x + 16, y - 6]], { tension: 0.6 }), pick(r, ['#d9d4c8', '#c9a86b', '#2a2d33'])), S(stroke([[x + 20, y - 4], [x + 52, y + 2]], 7, 5), pick(r, ['#2f4a6b', '#6b2f3a']))],
  shoes: (r, x, y) => { const c = pick(r, ['#e9e5dc', '#2a2d33', '#b84a3a']); return [S(rrect(x - 26, y - 11, 24, 11, 5), c), S(rrect(x + 2, y - 10, 24, 10, 5), c), S(rrect(x - 26, y - 3, 24, 3), '#bdb7a8'), S(rrect(x + 2, y - 3, 24, 3), '#bdb7a8')]; },
  box: (r, x, y) => { const w = 40 + r() * 30, h = 26 + r() * 26; return [S(rrect(x - w / 2, y - h, w, h, 2), '#a5865a'), S(rrect(x - w / 2, y - h, w, 6), '#8a6d47'), S(rrect(x - 4, y - h, 8, h), '#c9b27a', { alpha: 0.6 })]; },
  string_lights: (r, x, y, w = 260) => { const out = [S(stroke([[x - w / 2, y], [x - w / 4, y + 22], [x, y + 28], [x + w / 4, y + 22], [x + w / 2, y]], 1.6, 1.6), '#1a1c20')]; for (let i = 0; i <= 10; i++) { const u = i / 10, bx = x - w / 2 + u * w, by = y + Math.sin(u * Math.PI) * 28 + 6; out.push(S(circle(bx, by, 3.4), pick(r, ['#ffd27a', '#ff9a7a', '#9ad8ff', '#b6f09a']), { glow: true })); } return out; },
  calendar: (r, x, y) => [S(rrect(x - 22, y - 30, 44, 56, 2), '#efe9dc'), S(rrect(x - 22, y - 30, 44, 12, 2), pick(r, ['#c95a5a', '#4a78b8'])), ...[0, 1, 2, 3].map((i) => S(rrect(x - 17, y - 12 + i * 9, 34, 3), '#b9b2a2'))],
  clock: (r, x, y) => [S(circle(x, y, 20), '#e9e5dc'), S(circle(x, y, 16), '#f8f6f0'), S(stroke([[x, y], [x + 7, y - 7]], 2.2, 2), '#2a2d33'), S(stroke([[x, y], [x, y - 12]], 1.6, 1.4), '#2a2d33')],
  crack: (r, x, y) => [S(stroke([[x, y], [x + 14, y + 20], [x + 6, y + 38], [x + 18, y + 60]], 1.8, 0.8), '#1a1c20', { alpha: 0.55 })],
  stain: (r, x, y) => [S(blob([[x - 30, y], [x - 8, y - 14], [x + 26, y - 6], [x + 20, y + 12], [x - 14, y + 14]], { tension: 0.7 }), '#000000', { alpha: 0.14 })],
  lantern: (r, x, y) => [S(rrect(x - 3, y - 50, 6, 8), '#2a2d33'), S(rrect(x - 12, y - 42, 24, 36, 4), '#ffcf6a', { glow: true }), S(rrect(x - 14, y - 44, 28, 5, 2), '#2a2d33'), S(rrect(x - 14, y - 8, 28, 8, 2), '#2a2d33'), S(rrect(x - 1.5, y - 40, 3, 32), '#2a2d33', { alpha: 0.6 })],
  bucket: (r, x, y) => [S(poly([[x - 18, y - 34], [x + 18, y - 34], [x + 14, y], [x - 14, y]]), pick(r, ['#8a9aa6', '#b84a3a', '#5a7a9a'])), S(ellipse(x, y - 34, 18, 4), '#2a3338'), S(stroke([[x - 18, y - 34], [x, y - 52], [x + 18, y - 34]], 1.6, 1.6), '#5d666a')],
  towel: (r, x, y) => [S(rrect(x - 26, y, 52, 7, 3), '#7a6a58'), S(rrect(x - 22, y + 4, 44, 60 + r() * 20, 4), pick(r, ['#c95a5a', '#e9e5dc', '#4a78b8', '#e0b04a'])), S(rrect(x - 22, y + 48, 44, 6), '#ffffff', { alpha: 0.35 })],
  footprints: (r, x, y, w = 200) => { const out = []; for (let i = 0; i < 6; i++) { const fx = x - w / 2 + i * (w / 6), fy = y + (i % 2 ? 6 : -6); out.push(S(ellipse(fx, fy, 9, 4), '#0b1a20', { alpha: 0.35 }), S(ellipse(fx + 9, fy, 4, 3), '#0b1a20', { alpha: 0.35 })); } return out; },
  rope: (r, x, y) => [S(ellipse(x, y - 6, 26, 9), '#b89a6a'), S(ellipse(x, y - 6, 17, 5), '#8a6d47'), S(ellipse(x, y - 6, 9, 2.5), '#b89a6a')],
  mug: (r, x, y) => [S(rrect(x - 9, y - 18, 18, 18, 3), pick(r, BRIGHT)), S(stroke([[x + 9, y - 14], [x + 15, y - 10], [x + 9, y - 5]], 2.6, 2.6), pick(r, BRIGHT))],
  led: (r, x, y) => [S(circle(x, y, 2.6), pick(r, ['#5fff8a', '#ff4a4a', '#5fb8ff']), { glow: true })],
  pipe: (r, x, y, w = 200) => [S(rrect(x - w / 2, y - 5, w, 10, 5), '#6a7378'), S(rrect(x - w / 2 + 30, y - 8, 12, 16, 3), '#58626a')],
  hook_coat: (r, x, y) => [S(circle(x, y, 4), '#c9b27a'), S(blob([[x - 4, y], [x - 26, y + 30], [x - 28, y + 110], [x + 22, y + 112], [x + 24, y + 30], [x + 4, y]], { tension: 0.5 }), pick(r, ['#3a4a6b', '#6b3a3a', '#4a6b4a', '#2a2d33']))],
};

/** the dressing shapes of a room for one video's seed */
export function dress(slots = [], seed = 1) {
  const r = rng(seed);
  const out = [];
  for (const s of slots) {
    if (s.p != null && r() > s.p) continue;
    const n = s.n ?? 1;
    for (let i = 0; i < n; i++) {
      const kind = pick(r, s.kinds);
      const fn = ITEMS[kind];
      if (!fn) continue;
      const x = n === 1 ? s.x + (r() - 0.5) * (s.jitter ?? 0) : s.x - s.w / 2 + (s.w * (i + 0.5)) / n + (r() - 0.5) * 8;
      out.push(...fn(r, x, s.y, s.size ?? (n === 1 ? s.w : s.w / n), s.h));
    }
  }
  return out;
}

/** add one video's dressing to a built room (in place): slot.layer 'back' (default) or 'mid' (over the back props) */
export function applyDressing(room, seed = 1) {
  if (!room?.dressing || room.dressed) return room;
  for (const layer of ['back', 'mid']) {
    const shapes = dress(room.dressing.filter((s) => (s.layer ?? 'back') === layer), `${seed}:${room.id}:${layer}`);
    room.layers[layer] = [...(room.layers[layer] ?? []), ...shapes];
  }
  room.dressed = String(seed);
  return room;
}
