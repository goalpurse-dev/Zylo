// CHARACTERS (owner 2026-12-03: "the characters first"): named main characters with big expressive faces, side
// characters, and a villain that looks like no other per story. All drawn in code (soft gradients, outlines, rim light),
// our own designs. Two framings: bust (head and shoulders, the close-up that carries the emotion) and person (full body).
//   drawBust(ctx, x, y, size, spec, { expr, t, turn })    x, y = the chin; size 1 = a head ~300 px wide
//   drawPerson(ctx, x, y, size, spec, { expr, t, stride, reach, turn })    x, y = the feet; size 1 = ~520 px tall
// spec: { skin, hair: { style, color }, eyes, outfit, outfit2, extras: [...], villain: { eyes, mouth, head } }
// expressions: calm, scared, crying, sweating, shut (holding breath), shocked, smile, whisper

const OUTLINE = '#141016';
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

function ell(ctx, x, y, rx, ry, fill, stroke = OUTLINE, lw = 4, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function path(ctx, pts, fill, stroke = OUTLINE, lw = 4, close = true) {
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p.length === 4) ctx.quadraticCurveTo(p[0], p[1], p[2], p[3]); else ctx.lineTo(...p);
  }
  if (close) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
}
function radial(ctx, x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}

// ---------------------------------------------------------------- the head (origin = head centre, radius ~100)
function hoodBack(ctx, hw) {
  if (hw !== 'hood' && hw !== 'rainhood') return;
  const c = hw === 'hood' ? '#17151c' : '#d9b02a';
  path(ctx, [[-150, 150], [-170, -60, -110, -130], [0, -175, 110, -130], [170, -60, 150, 150]], c);
  path(ctx, [[-118, 120], [-140, -40, -96, -112], [0, -150, 96, -112], [140, -40, 118, 120]], null, shade(c, 0.25), 6, false);
}
function hairBack(ctx, h) {
  const c = h.color;
  if (h.style === 'long' || h.style === 'ponytail') path(ctx, [[-108, -20], [-120, 120, -95, 210], [0, 230, 95, 210], [120, 120, 108, -20]], shade(c, -0.15));
  if (h.style === 'curly') for (let i = 0; i < 11; i++) { const a = Math.PI * (0.9 + i * 0.12); ell(ctx, Math.cos(a) * 112, Math.sin(a) * 105 + 20, 34, 34, shade(c, -0.1), OUTLINE, 3); }
  if (h.style === 'bun') ell(ctx, 0, -128, 42, 36, c);
}
function hairFront(ctx, h) {
  const c = h.color;
  const hl = shade(c, 0.25);
  if (h.style === 'short') { path(ctx, [[-102, -10], [-108, -95, -30, -118], [40, -125, 102, -70], [110, -30, 104, -5], [70, -60, 20, -62], [-30, -60, -60, -40], [-80, -30, -102, -10]], c); path(ctx, [[-40, -100], [0, -112, 40, -100]], null, hl, 6, false); }
  if (h.style === 'buzz') path(ctx, [[-98, -25], [-100, -100, 0, -108], [100, -100, 98, -25], [60, -70, 0, -72], [-60, -70, -98, -25]], shade(c, 0.1), OUTLINE, 3);
  if (h.style === 'long' || h.style === 'ponytail' || h.style === 'bun') { path(ctx, [[-106, 10], [-112, -100, 0, -114], [112, -100, 106, 10], [90, -55, 30, -66], [0, -40, -20, -66], [-70, -60, -106, 10]], c); path(ctx, [[-50, -95], [0, -108, 50, -95]], null, hl, 6, false); }
  if (h.style === 'curly') { for (let i = 0; i < 9; i++) ell(ctx, -88 + i * 22, -88 - Math.sin(i * 0.7) * 16, 26, 24, c, OUTLINE, 3); }
  if (h.style === 'fringe') path(ctx, [[-104, 0], [-110, -105, 0, -112], [110, -105, 104, 0], [80, -40, 50, -30], [20, -45, -10, -30], [-50, -45, -104, 0]], c);
}

/** eyes by expression; returns nothing. lid = how closed (0 open, 1 shut) */
function eyes(ctx, spec, expr, t) {
  const blink = (t % 3.7) > 3.58 ? 1 : 0;
  const v = spec.villain;
  if (v && v.eyes !== 'painted') for (const s of [-1, 1]) ell(ctx, s * (v.eyes === 'apart' ? 58 : 40), -4, 38, 34, 'rgba(20,10,20,0.35)', null);
  const iris = spec.eyes ?? '#5a3a24';
  const wide = expr === 'shocked' ? 1.25 : expr === 'scared' || expr === 'crying' ? 1.1 : 1;
  for (const s of [-1, 1]) {
    const ex = s * 40;
    const ey = -8;
    if (v?.eyes === 'void') { ell(ctx, ex, ey, 24, 28, '#050406', OUTLINE, 4); ell(ctx, ex - 6, ey - 8, 5, 5, '#ffffff22', null); continue; }
    if (v?.eyes === 'sunken') { ell(ctx, ex, ey, 30, 26, shade(spec.skin, -0.45), null); ell(ctx, ex, ey + 2, 13, 13, '#f2eee0', OUTLINE, 3); ell(ctx, ex, ey + 2, 4, 4, '#100808', null); continue; }
    if (v?.eyes === 'glasses') { ell(ctx, ex, ey, 30, 26, '#cfe2ee', OUTLINE, 5); ell(ctx, ex - 8, ey - 8, 10, 6, '#ffffffcc', null, 0, -0.4); continue; }
    if (v?.eyes === 'glow') { ell(ctx, ex, ey, 20, 14, '#ff3b2a', OUTLINE, 3); ell(ctx, ex, ey, 34, 26, 'rgba(255,60,40,0.18)', null); continue; }
    if (v?.eyes === 'apart') { ell(ctx, s * 58, ey, 20, 22, '#f6f2e6', OUTLINE, 4); ell(ctx, s * 58, ey + 2, 6, 6, '#100808', null); continue; }
    if (v?.eyes === 'painted') { path(ctx, [[ex - 18, ey], [ex, ey - 10, ex + 18, ey]], null, '#2a2a2a', 4, false); continue; }
    const lid = expr === 'shut' || blink ? 1 : expr === 'calm' ? 0.15 : 0;
    if (lid >= 1) { path(ctx, [[ex - 26, ey], [ex, ey + 12, ex + 26, ey]], null, OUTLINE, 5, false); continue; }
    ell(ctx, ex, ey, 27 * wide, 30 * wide, '#fbf8f2', OUTLINE, 4);
    const look = Math.sin(t * 0.6) * 3 + (expr === 'scared' ? s * -3 : 0);
    ell(ctx, ex + look, ey + 3, 15 * (expr === 'shocked' ? 0.75 : 1), 17 * (expr === 'shocked' ? 0.75 : 1), iris, null);
    ell(ctx, ex + look, ey + 3, 8 * (expr === 'shocked' ? 0.6 : 1), 9 * (expr === 'shocked' ? 0.6 : 1), '#100c0c', null);
    ell(ctx, ex + look - 6, ey - 6, 5, 5, '#ffffff', null);
    if (lid > 0) path(ctx, [[ex - 28, ey - 6], [ex, ey - 26, ex + 28, ey - 6], [ex + 28, ey - 30], [ex - 28, ey - 30]], spec.skin, null);
    if (expr === 'crying') { ctx.fillStyle = '#9fd6ff99'; ctx.beginPath(); ctx.ellipse(ex, ey + 30, 22, 7, 0, 0, Math.PI); ctx.fill(); }
  }
}
function brows(ctx, spec, expr) {
  if (['painted', 'void'].includes(spec.villain?.eyes)) return;
  if (spec.villain) { for (const s of [-1, 1]) path(ctx, [[s * 14, -38], [s * 66, -54]], null, shade(spec.skin, -0.55), 11, false); return; }
  const c = shade(spec.hair?.color ?? '#3a2a20', -0.2);
  const tilt = { scared: 14, crying: 16, sweating: 10, shocked: -6, calm: 0, shut: 6, smile: -4, whisper: 4, angry: -14 }[expr] ?? 0;
  const lift = expr === 'shocked' ? -14 : expr === 'scared' ? -8 : 0;
  for (const s of [-1, 1]) path(ctx, [[s * 18, -46 + lift - tilt * 0.5], [s * 64, -50 + lift + tilt * 0.6]], null, c, 9, false);
}
function mouth(ctx, spec, expr, t) {
  const v = spec.villain;
  if (v?.mouth === 'needle') { path(ctx, [[-46, 46], [0, 70, 46, 46], [0, 58, -46, 46]], '#1a0c10'); for (let i = -4; i <= 4; i++) path(ctx, [[i * 9 - 4, 50 + Math.abs(i) * 0.5], [i * 9, 62 - Math.abs(i) * 1.5], [i * 9 + 4, 50 + Math.abs(i) * 0.5]], '#f4eee0', null); return; }
  if (v?.mouth === 'wide') { path(ctx, [[-62, 36], [0, 92, 62, 36], [0, 56, -62, 36]], '#1a0c10'); path(ctx, [[-56, 40], [0, 62, 56, 40], [0, 50, -56, 40]], '#efe6d2', null); for (let i = -5; i <= 5; i++) path(ctx, [[i * 10, 44], [i * 10, 56]], null, '#7a6a60', 2, false); return; }
  if (v?.mouth === 'closed') { path(ctx, [[-40, 46], [0, 60, 40, 46]], null, OUTLINE, 5, false); return; }
  if (v?.mouth === 'shh') { path(ctx, [[-14, 46], [0, 40, 14, 46], [0, 52, -14, 46]], '#5a2a2a'); return; }
  if (v?.mouth === 'painted') { path(ctx, [[-34, 46], [0, 64, 34, 46]], null, '#9a2a2a', 5, false); return; }
  if (v?.mouth === 'grey') { path(ctx, [[-36, 44], [0, 66, 36, 44], [0, 54, -36, 44]], '#3a3030'); for (let i = -3; i <= 3; i++) path(ctx, [[i * 10, 47], [i * 10, 55]], null, '#9a9488', 3, false); return; }
  if (expr === 'shocked') ell(ctx, 0, 54, 18, 24 + Math.sin(t * 4) * 2, '#3a1418');
  else if (expr === 'scared' || expr === 'crying') path(ctx, [[-30, 56], [0, 38, 30, 56], [0, 50, -30, 56]], '#3a1418');
  else if (expr === 'smile') path(ctx, [[-34, 42], [0, 70, 34, 42], [0, 52, -34, 42]], '#5a2028');
  else if (expr === 'whisper') ell(ctx, 0, 52, 10, 8, '#3a1418');
  else if (expr === 'shut') path(ctx, [[-22, 52], [0, 48, 22, 52]], null, OUTLINE, 5, false);
  else path(ctx, [[-24, 50], [0, 56, 24, 50]], null, OUTLINE, 5, false);
}

function head(ctx, spec, expr, t) {
  const skin = spec.skin;
  hoodBack(ctx, spec.villain?.head ?? spec.hat);
  hairBack(ctx, spec.hair ?? { style: 'none', color: '#3a2a20' });
  // ears
  for (const s of [-1, 1]) ell(ctx, s * 102, 8, 18, 26, skin);
  // the face: soft light from the top left, a darker jaw
  ell(ctx, 0, 0, 104, 118 * (spec.villain?.long ? 1.18 : 1), radial(ctx, 0, 0, 125, shade(skin, 0.18), shade(skin, -0.18)), OUTLINE, 5);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 104, 118 * (spec.villain?.long ? 1.18 : 1), 0, -1.2, 0.9); ctx.strokeStyle = spec.villain ? 'rgba(170,220,255,0.55)' : 'rgba(255,230,200,0.45)'; ctx.lineWidth = 7; ctx.stroke(); ctx.restore();
  if (spec.villain?.skinMarks) for (let i = 0; i < 9; i++) ell(ctx, Math.sin(i * 2.3) * 60, Math.cos(i * 1.7) * 60, 5, 3, shade(skin, -0.3), null);
  // cheeks, nose
  if (!spec.villain) for (const s of [-1, 1]) ell(ctx, s * 58, 32, 18, 10, 'rgba(240,110,110,0.22)', null);
  path(ctx, [[-4, 6], [-10, 26, 2, 30], [10, 30, 8, 24]], null, shade(skin, -0.35), 4, false);
  if (spec.extras?.includes('freckles')) for (let i = 0; i < 10; i++) ell(ctx, (i % 5) * 12 - 24 + (i > 4 ? 6 : 0), 18 + (i > 4 ? 8 : 0), 2, 2, shade(skin, -0.35), null);
  eyes(ctx, spec, expr, t);
  brows(ctx, spec, expr);
  mouth(ctx, spec, expr, t);
  if (expr === 'crying') for (const s of [-1, 1]) { const k = (t * 0.7 + (s > 0 ? 0.4 : 0)) % 1; path(ctx, [[s * 42, 20], [s * 46, 20 + 60 * k]], null, '#7cc4ff', 7, false); ell(ctx, s * 46, 24 + 60 * k, 7, 10, '#9fd6ff', '#3a7ab8', 2); }
  if (expr === 'sweating') { const k = (t * 0.5) % 1; ell(ctx, 84, -60 + k * 50, 10, 15, '#bfe6ff', '#3a7ab8', 3); ell(ctx, 82, -64 + k * 50, 3, 4, '#ffffff', null); }
  hairFront(ctx, spec.hair ?? { style: 'none', color: '#3a2a20' });
  // headwear
  const hw = spec.villain?.head ?? spec.hat;
  if (hw === 'hood' || hw === 'rainhood') { const c = hw === 'hood' ? '#17151c' : '#d9b02a'; path(ctx, [[-126, 90], [-132, -70, -60, -118], [0, -128, 60, -118], [132, -70, 126, 90], [108, 10, 92, -70], [40, -96, 0, -98], [-40, -96, -92, -70], [-108, 10, -126, 90]], c); }
  if (hw === 'cap') { path(ctx, [[-104, -50], [-100, -128, 0, -132], [100, -128, 104, -50]], '#26313c'); path(ctx, [[-110, -50], [0, -64, 150, -40], [140, -28], [0, -46, -110, -38]], '#1a222a'); }
  if (hw === 'conductor') { path(ctx, [[-96, -70], [-90, -140], [90, -140], [96, -70]], '#1c2230'); path(ctx, [[-112, -66], [0, -56, 112, -66], [112, -54], [-112, -54]], '#0e121a'); ell(ctx, 0, -108, 14, 12, '#c8a640', OUTLINE, 3); }
  if (hw === 'beanie') { path(ctx, [[-108, -40], [-104, -130, 0, -136], [104, -130, 108, -40]], spec.hatColor ?? '#3a4a6a'); path(ctx, [[-112, -50], [112, -50], [112, -30], [-112, -30]], shade(spec.hatColor ?? '#3a4a6a', -0.2)); }
  if (spec.extras?.includes('glasses') && !spec.villain) for (const s of [-1, 1]) ell(ctx, s * 40, -8, 34, 30, null, OUTLINE, 5);
  if (spec.extras?.includes('earrings')) for (const s of [-1, 1]) ell(ctx, s * 104, 40, 6, 6, '#e8c860', OUTLINE, 2);
}

function shoulders(ctx, spec, w = 1) {
  const c = spec.outfit ?? '#4a5a7a';
  path(ctx, [[-230 * w, 260], [-210 * w, 150, -100, 120], [0, 130], [100, 120], [210 * w, 150, 230 * w, 260]], radial(ctx, 0, 160, 260, shade(c, 0.12), shade(c, -0.25)));
  path(ctx, [[-50, 118], [0, 150, 50, 118]], null, shade(c, -0.4), 6, false);
  if (spec.outfit2) path(ctx, [[-60, 124], [0, 170], [60, 124], [40, 122, 0, 146], [-40, 122, -60, 124]], spec.outfit2, null);
  ell(ctx, 0, 112, 40, 24, shade(spec.skin, -0.15), null);
}

/** the close-up: head and shoulders, chin at (x, y) */
export function drawBust(ctx, x, y, size, spec, { expr = 'calm', t = 0, turn = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y - 120 * size);
  ctx.scale(size * 1.4, size * 1.4);
  const breathe = Math.sin(t * 2.2) * (expr === 'scared' || expr === 'crying' ? 2.2 : 1);
  ctx.translate(0, breathe);
  shoulders(ctx, spec);
  ctx.rotate(turn * 0.12 + Math.sin(t * 0.9) * 0.015);
  head(ctx, spec, expr, t);
  ctx.restore();
}

/** a whole person, feet at (x, y) */
export function drawPerson(ctx, x, y, size, spec, { expr = 'calm', t = 0, stride = 0, reach = 0, turn = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  const c = spec.outfit ?? '#4a5a7a';
  const legs = spec.legs ?? '#22262e';
  const tall = spec.villain?.tall ? 1.18 : 1;
  for (const s of [-1, 1]) {
    const sx = s * stride * 22;
    path(ctx, [[s * 30 - 18, -250 * tall], [s * 30 + 18, -250 * tall], [s * 32 + sx + 16, -18], [s * 32 + sx - 18, -18]], legs, OUTLINE, 4);
    ell(ctx, s * 34 + sx, -10, 30, 13, '#141418');
  }
  path(ctx, [[-78, -250 * tall], [-86, -420 * tall], [86, -420 * tall], [78, -250 * tall]], radial(ctx, 0, -340 * tall, 160, shade(c, 0.12), shade(c, -0.22)));
  if (spec.outfit2) path(ctx, [[-30, -418 * tall], [0, -330 * tall], [30, -418 * tall]], spec.outfit2, null);
  for (const s of [-1, 1]) {
    const up = s > 0 ? reach : 0;
    path(ctx, [[s * 84, -410 * tall], [s * 112, -330 * tall - up * 120], [s * 104, -250 * tall - up * 200]], null, c, 34, false);
    ell(ctx, s * 104, -244 * tall - up * 200, 17, 19, spec.skin);
  }
  ctx.translate(0, -500 * tall);
  ctx.scale(0.62, 0.62);
  ctx.rotate(turn * 0.12);
  head(ctx, spec, expr, t);
  ctx.restore();
}

// ---------------------------------------------------------------- the casts: our own villains, one per story
export const VILLAINS = {
  'window-witness': { name: 'the Hooded Man', skin: '#cdbfb0', villain: { eyes: 'sunken', mouth: 'wide', head: 'hood' }, outfit: '#1c1a20', legs: '#141218' },
  'under-the-bed': { name: 'the Lodger', skin: '#b9bdb6', villain: { eyes: 'void', mouth: 'needle', long: true, skinMarks: true }, outfit: '#3a3836', legs: '#26241f' },
  'doorbell-cam': { name: 'the Caller', skin: '#e0d2c0', villain: { eyes: 'glasses', mouth: 'wide', head: 'rainhood' }, outfit: '#d9b02a', legs: '#2a2a2e' },
  'baby-monitor': { name: 'the Hush Man', skin: '#f0ece6', villain: { eyes: 'void', mouth: 'shh' }, hair: { style: 'short', color: '#141214' }, outfit: '#2a2a32' },
  'back-seat': { name: 'the Passenger', skin: '#c7bba8', villain: { eyes: 'glow', mouth: 'closed', head: 'cap' }, outfit: '#2c3a2c', legs: '#1e241e' },
  'last-train': { name: 'the Conductor', skin: '#c9c6bc', villain: { eyes: 'sunken', mouth: 'grey', head: 'conductor', long: true, tall: true }, outfit: '#1c2230', outfit2: '#c8a640' },
  'night-shift': { name: 'the New Mannequin', skin: '#e4ddd0', villain: { eyes: 'painted', mouth: 'painted' }, outfit: '#d8d2c6', legs: '#c8c2b4' },
  'grandmas-rules': { name: 'Not-Gran', skin: '#e2cdb8', villain: { eyes: 'apart', mouth: 'wide' }, hair: { style: 'bun', color: '#d8d4cc' }, outfit: '#7a5a8a', outfit2: '#e8dcc8' },
  voicemail: { name: 'the Other You', skin: '#9aa0a4', villain: { eyes: 'void', mouth: 'closed' }, hair: { style: 'short', color: '#2a1d16' }, outfit: '#345355' },
};

/** the main character pool: every story gets one (the writer names them) */
export const HEROES = {
  maya: { skin: '#c98d6a', hair: { style: 'curly', color: '#2a1810' }, eyes: '#4a2a14', outfit: '#7a3a5a', extras: ['earrings'] },
  leo: { skin: '#f0cfb4', hair: { style: 'short', color: '#8a5a2a' }, eyes: '#3a6a8a', outfit: '#2a4a7a', extras: ['freckles'] },
  sam: { skin: '#8a5a3e', hair: { style: 'buzz', color: '#1a1210' }, eyes: '#3a2414', outfit: '#3a6a4a' },
  ellie: { skin: '#f4d8c4', hair: { style: 'long', color: '#c88a3a' }, eyes: '#4a7a4a', outfit: '#6a4a8a' },
  noah: { skin: '#e2b896', hair: { style: 'fringe', color: '#2a2018' }, eyes: '#3a2a1a', outfit: '#8a3a2a', extras: ['glasses'] },
  priya: { skin: '#b07a56', hair: { style: 'ponytail', color: '#141010' }, eyes: '#2a1a10', outfit: '#2a6a7a' },
};
export const SIDES = {
  mum: { skin: '#e8c4a4', hair: { style: 'bun', color: '#6a4a2a' }, eyes: '#4a3a2a', outfit: '#8a6a4a' },
  dad: { skin: '#d8a882', hair: { style: 'short', color: '#3a2a1a' }, eyes: '#3a3a2a', outfit: '#4a5a6a', extras: ['glasses'] },
  officer: { skin: '#a8724e', hair: { style: 'buzz', color: '#1a1410' }, eyes: '#2a1a10', outfit: '#1c2a4a', hat: 'cap' },
  friend: { skin: '#f0d0b8', hair: { style: 'long', color: '#1a1a1a' }, eyes: '#2a4a6a', outfit: '#c84a5a' },
  worker: { skin: '#c8946e', hair: { style: 'short', color: '#2a2020' }, eyes: '#2a2018', outfit: '#d86a2a', outfit2: '#e8e0c8' },
  old: { skin: '#e8c8b0', hair: { style: 'short', color: '#d8d8d8' }, eyes: '#4a4a5a', outfit: '#5a4a3a', extras: ['glasses'] },
};
export const EXPRESSIONS = ['calm', 'scared', 'crying', 'sweating', 'shut', 'shocked', 'smile', 'whisper'];
