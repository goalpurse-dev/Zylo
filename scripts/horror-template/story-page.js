// THE STORY ENGINE's picture: draws any frame of a timeline (timeline.mjs) from the painted sets (sets.js), with the
// camera crop, captions, clock, step cards, phone screens, camera-feed frames, glitch hits and the end card.
import { SETS } from './sets.js';
import { drawActions } from './actions.js';
// the bottom of the clock + pulse block (overlays.js hud2) plus a little air: heads start below it
const HEAD_TOP = 256;
import { VILLAINS, HEROES, SIDES } from './characters.js';
import { caption2, CX, endCard2, hud2, mood, moodOf, panel, safeGuides, screen } from './overlays.js';

// the villain's look when a story doesn't give one (story.villain)
const DEFAULT_VILLAIN = { coat: '#1c1a1e', coatShade: '#121014', skin: '#d6d0c4', look: 'hood' };
import { box, glow, hand, hash, line, oval, setVillain, width, height } from './paint.js';

const main = document.getElementById('frame');
const out = main.getContext('2d', { willReadFrequently: true });
const off = document.createElement('canvas');
off.width = width;
off.height = height;
const paintCtx = off.getContext('2d', { willReadFrequently: true });
let T = null;
let story = null;
let cast = {};
let villainLook = null;

/** the story's people: HERO (a HEROES id or a spec), side characters (SIDES ids or specs) and its own villain */
function castFor(meta) {
  const pick = (v, pool) => (typeof v === 'string' ? pool[v] : v);
  const out = {};
  for (const [k, v] of Object.entries(meta.cast ?? {})) out[k.toUpperCase()] = pick(v, { ...HEROES, ...SIDES }) ?? HEROES.maya;
  out.HERO ??= HEROES.maya;
  // a second villain (a twist): the same kind of thing, its own colours
  const v = VILLAINS[meta.scenario];
  if (v) out.VILLAIN2 = { ...v, outfit: '#4a2e2a', legs: '#2a1e1c', skin: v.skin };
  return out;
}

const ease = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
const lerp = (v, p) => (Array.isArray(v) && typeof v[0] === 'number' && v.length === 2 ? v[0] + (v[1] - v[0]) * ease(p) : v);
const lerpPoint = (v, p) => (Array.isArray(v?.[0]) ? [lerp([v[0][0], v[1][0]], p), lerp([v[0][1], v[1][1]], p)] : v);

function phone(ctx, t, { title, status, call = false }, clock) {
  box(ctx, '#071016c0', 0, 0, width, height);
  ctx.save();
  ctx.translate(360 + Math.sin(t * 1.6) * 6, 600 + Math.cos(t * 2) * 5);
  ctx.rotate(Math.sin(t * 2.4) * 0.018 - 0.03);
  hand(ctx, 158, 190, 0.94, 0.27, true);
  ctx.fillStyle = '#171d23';
  ctx.beginPath();
  ctx.roundRect(-190, -290, 380, 590, 34);
  ctx.fill();
  box(ctx, '#14242d', -170, -250, 340, 520);
  ctx.font = 'bold 22px Consolas, monospace';
  ctx.fillStyle = '#d7e3dd';
  ctx.fillText(clock, -140, -205);
  ctx.font = '30px Anton, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title, -140, -120);
  ctx.font = 'bold 28px sans-serif';
  ctx.fillStyle = '#ede3db';
  const words = status.split(' ');
  let lineText = '';
  let y = -60;
  for (const w of words) {
    if (ctx.measureText(lineText + w).width > 290) { ctx.fillText(lineText, -140, y); lineText = ''; y += 38; }
    lineText += w + ' ';
  }
  ctx.fillText(lineText, -140, y);
  if (call) {
    oval(ctx, '#a24442', 0, 170, 36, 36);
    line(ctx, '#f4d0c0', 5, [[-20, 175], [-12, 164], [12, 164], [20, 175]]);
  } else {
    ctx.font = '18px Consolas, monospace';
    ctx.fillStyle = '#a4b9b8';
    ctx.fillText('JUST NOW', -140, y + 44);
  }
  ctx.restore();
}

function notify(ctx, local, { from, text }) {
  if (v2Safe) { ctx.save(); ctx.translate(CX, 360); ctx.scale(0.82, 0.82); ctx.translate(-360, -260); notifyBox(ctx, local, { from, text }); ctx.restore(); return; }
  notifyBox(ctx, local, { from, text });
}
function notifyBox(ctx, local, { from, text }) {
  const drop = Math.min(1, local / 0.25);
  const y = 160 - (1 - drop) * 120;
  ctx.save();
  ctx.globalAlpha = drop;
  ctx.fillStyle = '#ebe9e5f4';
  ctx.beginPath();
  ctx.roundRect(40, y, 640, 200, 28);
  ctx.fill();
  oval(ctx, '#3a7a5a', 96, y + 60, 28, 28);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = '#111';
  ctx.fillText(from, 140, y + 56);
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#666';
  ctx.fillText('now', 610, y + 56);
  ctx.font = 'bold 32px sans-serif';
  ctx.fillStyle = '#111';
  const words = text.split(' ');
  let row = '';
  let ty = y + 112;
  for (const w of words) {
    if (ctx.measureText(row + w).width > 500) { ctx.fillText(row, 140, ty); row = ''; ty += 42; }
    row += w + ' ';
  }
  ctx.fillText(row, 140, ty);
  ctx.restore();
}

function feed(ctx, t, label) {
  ctx.save();
  ctx.globalAlpha = 0.3;
  for (let y = Math.floor(t * 52) % 8; y < height; y += 8) box(ctx, '#0f171c', 0, y, width, 1);
  ctx.restore();
  box(ctx, '#121d25e0', 58, 263, 300, 42);
  oval(ctx, Math.floor(t * 2) % 2 ? '#ff4a3a' : '#8b655f', 77, 284, 6, 6);
  ctx.font = 'bold 21px Consolas, monospace';
  ctx.fillStyle = '#f2ede2';
  ctx.fillText(label + '  LIVE', 92, 292);
  ctx.strokeStyle = '#cdd2c16b';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 253, 624, 684);
}

let v2Safe = false;
function step(ctx, t, s) {
  if (v2Safe) { ctx.save(); ctx.translate(CX, 340); ctx.scale(0.82, 0.82); ctx.translate(-360, -261); }
  const entrance = Math.min(1, (t - s.start) / 0.22);
  const exit = Math.min(1, (s.end - t) / 0.24);
  const x = 48 - (1 - entrance) * 34;
  const y = 186;
  ctx.save();
  ctx.globalAlpha = Math.max(0, entrance * exit);
  box(ctx, '#131b23f2', x, y, 624, 150);
  box(ctx, '#ff3b3b', x, y, 8, 150);
  box(ctx, '#ff3b3b', x + 22, y + 16, 112, 30);
  ctx.font = 'bold 20px Consolas, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`STEP ${String(s.number).padStart(2, "0")}`, x + 32, y + 39);
  ctx.font = '50px Anton, sans-serif';
  ctx.fillStyle = '#fff0e2';
  ctx.fillText(s.title, x + 22, y + 100);
  ctx.font = 'bold 25px sans-serif';
  ctx.fillStyle = '#e6d6cc';
  ctx.fillText(s.detail, x + 22, y + 136);
  box(ctx, '#ff3b3b', x, y + 146, 624 * ((s.end - t) / (s.end - s.start)), 4);
  ctx.restore();
  if (v2Safe) ctx.restore();
}

function clockText(t) {
  // a beat can jump the clock ("Two AM."): it runs on from the last jump
  const [at, from] = (T.clocks ?? []).findLast(([a]) => a <= t) ?? [0, story.clock];
  const [h, m] = from.split(':').map(Number);
  const minutes = h * 60 + m + Math.floor((t - at) / (story.clockStep ?? 40));
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

const pulseAt = (t) => Math.round(92 + 60 * (t / T.duration) + 5 * Math.sin(t * 0.7));

function hud(ctx, t) {
  box(ctx, '#0a0f15c0', 36, 50, 220, 70);
  oval(ctx, '#ff3b3b', 60, 85, 8, 8);
  ctx.font = '50px Anton, sans-serif';
  ctx.fillStyle = '#ff4a3a';
  ctx.fillText(clockText(t), 80, 106);
  ctx.font = 'bold 22px Consolas, monospace';
  ctx.fillStyle = '#ffd0c4';
  ctx.fillText(Number(clockText(t).slice(0, 2)) < 12 ? 'AM' : 'PM', 202, 104);
  const pulse = Math.round(92 + 60 * (t / T.duration) + 5 * Math.sin(t * 0.7));
  ctx.fillStyle = '#ff9276';
  ctx.fillText(`PULSE ${pulse}`, 40, 152);
  const points = [];
  for (let x = 0; x <= 112; x += 2) {
    const beat = ((x / 72 + t * pulse / 60) % 1 + 1) % 1;
    points.push([172 + x, 146 - Math.max(0, 1 - Math.abs(beat - 0.4) * 15) * 15 + Math.max(0, 1 - Math.abs(beat - 0.49) * 13) * 8]);
  }
  line(ctx, '#ff6a5a', 2.5, points);
}

function caption(ctx, t) {
  const c = T.speech.find(({ start, length }) => t >= start && t < start + length);
  if (!c) return;
  const [, chunk] = c.chunks.findLast(([offset]) => offset <= t - c.start) ?? c.chunks[0];
  const text = chunk.toUpperCase();
  if (c.speaker) {
    ctx.font = 'bold 20px Consolas, monospace';
    ctx.fillStyle = '#ff987d';
    ctx.textAlign = 'center';
    ctx.fillText(c.speaker, 360, 944);
    ctx.textAlign = 'start';
  }
  let size = 60;
  ctx.font = `${size}px Anton, sans-serif`;
  while (ctx.measureText(text).width > 640 && size > 40) ctx.font = `${--size}px Anton, sans-serif`;
  const words = text.split(' ');
  let x = (width - ctx.measureText(text).width) / 2;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#05080c';
  for (const [i, w] of words.entries()) {
    ctx.strokeText(w, x, 1019);
    ctx.fillStyle = i === words.length - 1 ? '#ff4a3a' : '#ffffff';
    ctx.fillText(w, x, 1019);
    x += ctx.measureText(w + ' ').width;
  }
}

function endCard(ctx, local, card) {
  box(ctx, '#05070b', 0, 0, width, height);
  glow(ctx, 360, 560, 420, '#7a1a2a55');
  const pop = Math.min(1, local / 0.2);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(360, 580);
  ctx.scale(0.85 + pop * 0.15, 0.85 + pop * 0.15);
  let size = 130;
  ctx.font = `${size}px Anton, sans-serif`;
  while (ctx.measureText(card.title).width > 640) ctx.font = `${--size}px Anton, sans-serif`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#2a0508';
  ctx.strokeText(card.title, 0, 0);
  ctx.fillStyle = '#ff3b3b';
  ctx.fillText(card.title, 0, 0);
  ctx.restore();
  ctx.font = 'bold 34px Consolas, monospace';
  ctx.fillStyle = '#ffd0c4';
  ctx.fillText(card.sub ?? 'THE END', 360, 660);
  if (card.cta) {
    ctx.font = '32px Anton, sans-serif';
    ctx.fillStyle = Math.floor(local * 2) % 2 ? '#ffffff' : '#ff9a80';
    ctx.fillText(card.cta, 360, 750);
  }
  ctx.textAlign = 'start';
}

function glitch(t, age) {
  const strength = 1 - age * 0.7;
  const image = out.getImageData(0, 0, width, height);
  const src = new Uint8ClampedArray(image.data);
  const d = image.data;
  const split = Math.round(10 * strength + 4);
  const frame = Math.floor(t * 24);
  let tear = 0;
  for (let y = 0; y < height; y++) {
    if (y % 24 === 0) tear = hash(frame * 31 + y) > 0.78 ? Math.round((hash(frame + y * 7) - 0.5) * 70 * strength) : 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const sx = Math.min(width - 1, Math.max(0, x + tear));
      d[i] = Math.min(255, src[(y * width + Math.min(width - 1, sx + split)) * 4] * 1.15 + 12);
      d[i + 1] = src[(y * width + sx) * 4 + 1] * 0.92;
      d[i + 2] = src[(y * width + Math.max(0, sx - split)) * 4 + 2];
    }
  }
  out.putImageData(image, 0, 0);
  out.fillStyle = `rgba(180, 10, 25, ${0.22 * strength})`;
  out.fillRect(0, 0, width, height);
}

window.loadTimeline = (timeline, meta) => {
  T = timeline;
  story = meta;
  // look 2: the story's own villain from the character kit (characters.js), the coat colour may come from the script
  villainLook = meta?.look === 2 && VILLAINS[meta.scenario] ? { ...VILLAINS[meta.scenario] } : meta?.villain ?? null;
  cast = meta?.look === 2 ? castFor(meta) : {};
  setVillain(villainLook);
};

window.captureFrame = (t) => {
  const shot = T.shots.findLast((s) => t >= s.start) ?? T.shots[0];
  const local = t - shot.start;
  const p = local / Math.max(0.01, shot.end - shot.start);
  out.setTransform(1, 0, 0, 1, 0, 0);
  const v2 = story.look === 2;
  v2Safe = v2;
  if (shot.card) {
    if (v2) endCard2(out, local, shot.card, story);
    else endCard(out, local, shot.card);
  } else {
    // the set, painted full size, then the camera's crop (zoom about a point, eased across the shot)
    // an option [a, b] eases from a to b across the shot; [[x, y], [x, y]] moves a point
    const opts = Object.fromEntries(Object.entries(shot.o ?? {}).map(([k, v]) => [k, Array.isArray(v?.[0]) ? lerpPoint(v, p) : lerp(v, p)]));
    paintCtx.setTransform(1, 0, 0, 1, 0, 0);
    paintCtx.clearRect(0, 0, width, height);
    SETS[shot.set].paint(paintCtx, { ...opts, t: local, country: story.country });
    // the villain's actions for this shot (actions.js), drawn on the set before the camera crops it
    const nv = ['porch', 'gardenCam', 'nursery'].includes(shot.set) || Boolean(opts.nv);
    const figTop = drawActions(paintCtx, shot.act, villainLook ?? DEFAULT_VILLAIN, local, shot.end - shot.start, { nv, cast });
    // a set that is a line of text (stop display, the note) is never zoomed past its maxZoom: the words stay whole
    const zoom = Math.min(lerp(shot.zoom ?? 1, p), SETS[shot.set].maxZoom ?? 9);
    const [cx, cy] = lerpPoint(shot.at ?? [360, 640], p);
    const shake = shot.shake ? Math.sin(local * 60) * shot.shake * Math.exp(-local * 6) : 0;
    const w = width / zoom;
    const h = height / zoom;
    const sx = Math.max(0, Math.min(width - w, cx - w / 2)) + shake;
    let sy = Math.max(0, Math.min(height - h, cy - h / 2));
    const keepTop = SETS[shot.set].keepTop;
    const figTopAll = keepTop != null && (figTop == null || keepTop < figTop) ? keepTop : figTop;
    // (owner 2026-12-03, TikTok) look 2: a figure's head never goes under the clock / into the top 200 px: the camera
    // tilts up just enough (same zoom) so the top of what the actions drew lands at y >= HEAD_TOP on screen
    if (v2 && figTopAll != null && (figTopAll - sy) * zoom < HEAD_TOP) sy = Math.max(0, figTopAll - HEAD_TOP / zoom);
    out.fillStyle = '#000';
    out.fillRect(0, 0, width, height);
    out.drawImage(off, sx, sy, w, h, 0, 0, width, height);
    if (shot.feed) feed(out, t, shot.feed);
    if (v2) mood(out, moodOf(story));
    if (shot.phone) phone(out, t, shot.phone, clockText(t));
    if (shot.notify) notify(out, local, shot.notify);
    const shade = out.createRadialGradient(360, 630, 290, 360, 660, 740);
    shade.addColorStop(0, '#060a1200');
    shade.addColorStop(1, '#060a12b8');
    out.fillStyle = shade;
    out.fillRect(0, 0, width, height);
    if (v2 && shot.panel) panel(out, shot.panel, p, local, story);
    if (v2 && shot.screen) screen(out, t, shot.screen, p, clockText(t), local, story);
    if (v2) hud2(out, t, story, clockText(t), pulseAt(t));
    else hud(out, t);
    const s = T.steps.find((x) => t >= x.start && t < x.end);
    if (s && !shot.notify && !shot.screen) step(out, t, s);
    if (v2) caption2(out, t, T, story, Boolean(shot.screen || shot.act?.some((a) => a.a === 'bust' && a.y > 900 && a.size >= 1)));
    else caption(out, t);
    // a series: PART n for the first two seconds, PREVIOUSLY over the recap
    if (!v2 && story.part && t < 2.2) {
      box(out, '#ff3b3b', 470, 52, 214, 64);
      out.font = '46px Anton, sans-serif';
      out.fillStyle = '#ffffff';
      out.textAlign = 'center';
      out.fillText(`PART ${story.part}`, 577, 102);
      out.textAlign = 'start';
    }
    if (shot.recap) {
      out.fillStyle = 'rgba(20, 30, 60, 0.35)';
      out.fillRect(0, 0, width, height);
      box(out, '#000000c0', 0, 430, width, 90);
      out.font = '62px Anton, sans-serif';
      out.fillStyle = '#ffffff';
      out.textAlign = 'center';
      out.fillText('PREVIOUSLY', v2 ? CX : 360, 498);
      out.textAlign = 'start';
    }
  }
  const hit = T.glitches.find(([a, b]) => t >= a && t < b);
  if (hit) glitch(t, (t - hit[0]) / (hit[1] - hit[0]));
  // the owner's check still: the TikTok safe zone drawn on top
  if (window.safeGuides) safeGuides(out);
  return main.toDataURL('image/jpeg', 0.92).split(',')[1];
};
window.storyReady = true;
