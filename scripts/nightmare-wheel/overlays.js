// NIGHTMARE WHEEL: everything drawn over (or instead of) a scene: captions, name reveals, insert screens, the hook
// (two card reels + VS), the end card, transitions, grain + vignette. Canvas px (1080 x 1920).
import { drawRig, drawRigLit, pointOn, hash, clamp, smooth } from './rig.js';
import { sampleClip } from './actions.js';
import { stateOf } from './puppet.js';
import { HOOK, reelPos, reelCards, ROSTER, HOOK_CAPTIONS, HOOK_QUESTION_AT } from './hook.js';

export const RED = '#ff2b2b', BLUE = '#3d8bff';
const W = 1080, H = 1920;

// ---------------------------------------------------------------- text helpers
function font(px) { return `${px}px Anton`; }
function shadowText(ctx, text, x, y, px, color = '#fff', { align = 'center', glow = null, blur = 14 } = {}) {
  ctx.save();
  ctx.font = font(px); ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = glow ?? 'rgba(0,0,0,0.85)'; ctx.shadowBlur = blur; ctx.shadowOffsetY = glow ? 0 : 4;
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.restore();
}

/** "[HUNTS]" = red, "{SAVES}" = blue */
export function wordColor(w) {
  if (/^\[.*\]/.test(w) || /\[|\]/.test(w)) return { text: w.replace(/[[\]]/g, ''), color: RED };
  if (/\{|\}/.test(w)) return { text: w.replace(/[{}]/g, ''), color: BLUE };
  return { text: w, color: '#ffffff' };
}

// ---------------------------------------------------------------- captions (upper third, 1-4 words, word-by-word pop)
/** caps: [{ start, end, words:[{ text, color, at }] }] chunks */
/** the caption band [top, bottom] in canvas px for chunk c drawn at y (same wrap as drawCaptions) */
export function captionBand(ctx, c, y = 560) {
  const px = 104; ctx.save(); ctx.font = font(px);
  let lines = 1, lw = 0; for (const w of c.words) { const ww = ctx.measureText(w.text.toUpperCase()).width; if (lw + ww > 900 && lw > 0) { lines++; lw = 0; } lw += ww + px * 0.42; }
  ctx.restore();
  const top = y - (lines - 1) * px * 0.55;
  return [top - px * 0.8, top + (lines - 1) * px * 1.08 + px * 0.35];
}
export const REVEAL_BAND = (y) => [y - 190, y + 70];

export function drawCaptions(ctx, caps, t, { y: y0 = 560, px: px0 = 104 } = {}) {
  const c = caps.find((k) => t >= k.start && t < k.end);
  if (!c) return;
  const y = c.y ?? y0;
  const px = px0;
  ctx.font = font(px);
  const shown = c.words.filter((w) => t >= w.at);
  const widths = c.words.map((w) => ctx.measureText(w.text.toUpperCase()).width);
  const space = px * 0.42;
  // wrap into lines of max 900 px using all the chunk's words (so words don't jump when the next appears)
  const lines = [[]];
  let lw = 0;
  c.words.forEach((w, i) => { if (lw + widths[i] > 900 && lines.at(-1).length) { lines.push([]); lw = 0; } lines.at(-1).push(i); lw += widths[i] + space; });
  const top = y - (lines.length - 1) * px * 0.55;
  lines.forEach((line, li) => {
    const total = line.reduce((s, i) => s + widths[i], 0) + space * (line.length - 1);
    let x = W / 2 - total / 2;
    for (const i of line) {
      const w = c.words[i];
      if (shown.includes(w)) {
        const u = clamp((t - w.at) / 0.12, 0, 1);
        const s = 1 + 0.16 * (1 - u) * (1 - u);
        ctx.save();
        ctx.translate(x + widths[i] / 2, top + li * px * 1.08);
        ctx.scale(s, s);
        shadowText(ctx, w.text.toUpperCase(), 0, 0, px, w.color, { glow: w.color !== '#ffffff' ? w.color : null, blur: w.color !== '#ffffff' ? 26 : 14 });
        if (w.color !== '#ffffff') shadowText(ctx, w.text.toUpperCase(), 0, 0, px, w.color);
        ctx.restore();
      }
      x += widths[i] + space;
    }
  });
}

// ---------------------------------------------------------------- name reveal (nightmare red, savior blue)
export function drawReveal(ctx, rv, t) {
  const u = t - rv.at;
  if (u < 0 || u > rv.dur) return;
  const color = rv.side === 'savior' ? BLUE : RED;
  const k = smooth(clamp(u / 0.18, 0, 1));
  const out = clamp((rv.dur - u) / 0.25, 0, 1);
  ctx.save();
  ctx.globalAlpha = out;
  const y = rv.y ?? 1330;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, y - 190, W, 260);
  shadowText(ctx, rv.side === 'savior' ? 'WHAT SAVES YOU' : 'WHAT HUNTS YOU', W / 2, y - 120, 40, '#d9d4cc');
  ctx.translate(W / 2, y + 30);
  const s = 1.6 - 0.6 * k;
  ctx.scale(s, s);
  const px = rv.name.length > 10 ? 120 : 150;
  shadowText(ctx, rv.name.toUpperCase(), 0, 0, px, color, { glow: color, blur: 40 });
  shadowText(ctx, rv.name.toUpperCase(), 0, 0, px, color);
  ctx.restore();
}

// ---------------------------------------------------------------- insert screens
const phoneFrame = (ctx) => {
  ctx.fillStyle = '#050607'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.fillStyle = '#111317'; ctx.beginPath(); ctx.roundRect(150, 200, 780, 1560, 80); ctx.fill();
  ctx.fillStyle = '#0b0d12'; ctx.beginPath(); ctx.roundRect(175, 225, 730, 1510, 60); ctx.fill(); ctx.restore();
};

export function drawInsert(ctx, ins, t, meta = {}) {
  const k = ins.kind;
  if (k === 'clock') {
    ctx.fillStyle = '#030305'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, 980, 0, W / 2, 980, 700); g.addColorStop(0, 'rgba(255,40,40,0.18)'); g.addColorStop(1, 'rgba(255,40,40,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#16171b'; ctx.beginPath(); ctx.roundRect(140, 760, 800, 420, 50); ctx.fill();
    ctx.fillStyle = '#0a0b0d'; ctx.beginPath(); ctx.roundRect(180, 800, 720, 340, 30); ctx.fill();
    const blink = Math.floor(t * 2) % 2 === 0;
    const [hh, mm] = String(ins.time ?? '3:12').split(':');
    shadowText(ctx, `${hh}${blink ? ':' : ' '}${mm}`, W / 2 + 10, 1080, 250, '#ff3030', { glow: '#ff2020', blur: 40 });
    // a night story: 1:00-6:59 is always the early morning, whatever the writer said
    shadowText(ctx, (Number(hh) >= 1 && Number(hh) <= 6) ? 'AM' : (ins.ampm ?? 'AM'), 840, 880, 46, '#ff3030', { glow: '#ff2020', blur: 20 });
    return;
  }
  if (k === 'phone_call') {
    phoneFrame(ctx);
    const g = ctx.createLinearGradient(0, 225, 0, 1735); g.addColorStop(0, '#1f2b3d'); g.addColorStop(1, '#0c1018'); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(175, 225, 730, 1510, 60); ctx.fill();
    shadowText(ctx, ins.from ?? 'UNKNOWN', W / 2, 760, 96, '#ffffff');
    shadowText(ctx, ins.sub ?? 'incoming call…', W / 2, 830, 40, '#9fb0c8');
    for (let i = 0; i < 3; i++) { const u = ((t * 0.8 + i / 3) % 1); ctx.save(); ctx.strokeStyle = `rgba(160,200,255,${0.5 * (1 - u)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W / 2, 1020, 90 + u * 160, 0, 7); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = '#2b3340'; ctx.beginPath(); ctx.arc(W / 2, 1020, 90, 0, 7); ctx.fill(); shadowText(ctx, '?', W / 2, 1055, 100, '#9fb0c8');
    const pulse = 1 + 0.06 * Math.sin(t * 10);
    for (const [x, c, label] of [[350, '#e5484d', 'DECLINE'], [730, '#30c46b', 'ACCEPT']]) {
      ctx.save(); ctx.translate(x, 1330); ctx.scale(pulse, pulse); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 80, 0, 7); ctx.fill(); ctx.restore();
      shadowText(ctx, label, x, 1450, 34, '#cfd6e0');
    }
    return;
  }
  if (k === 'texts' || k === 'chat') {
    phoneFrame(ctx);
    ctx.fillStyle = '#10141b'; ctx.beginPath(); ctx.roundRect(175, 225, 730, 1510, 60); ctx.fill();
    shadowText(ctx, ins.name ?? (k === 'chat' ? 'LIVE CHAT' : 'UNKNOWN'), W / 2, 690, 48, '#ffffff');
    if (k === 'chat') { ctx.fillStyle = '#e5484d'; ctx.beginPath(); ctx.roundRect(230, 650, 100, 50, 10); ctx.fill(); shadowText(ctx, 'LIVE', 280, 690, 34, '#fff'); }
    let y = 760;
    (ins.msgs ?? []).forEach(([from, text], i) => {
      const at = (ins.every ?? 0.7) * i;
      if (t < at) return;
      const mine = from === 'me' || from === 'you';
      ctx.font = font(44);
      const words = String(text).split(' '); const lines = ['']; for (const w of words) { if (ctx.measureText(`${lines.at(-1)} ${w}`).width > 470) lines.push(w); else lines[lines.length - 1] = `${lines.at(-1)} ${w}`.trim(); }
      const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 60, bh = lines.length * 54 + 36;
      const x = mine ? 870 - bw : 210;
      const pop = clamp((t - at) / 0.15, 0, 1);
      ctx.save(); ctx.globalAlpha = pop; ctx.fillStyle = mine ? '#2f6fe0' : k === 'chat' ? '#1d2230' : '#2a2f3a'; ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 30); ctx.fill();
      if (k === 'chat' || !mine) shadowText(ctx, from.toUpperCase(), x + 30, y - 10, 28, '#8fa0b8', { align: 'left' });
      lines.forEach((l, j) => shadowText(ctx, l, x + 30, y + 66 + j * 54, 44, '#ffffff', { align: 'left' }));
      ctx.restore();
      y += bh + 60;
    });
    return;
  }
  if (k === 'lock') {
    phoneFrame(ctx);
    const g = ctx.createLinearGradient(0, 225, 0, 1735); g.addColorStop(0, '#24182e'); g.addColorStop(1, '#0d0a12'); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(175, 225, 730, 1510, 60); ctx.fill();
    shadowText(ctx, ins.time ?? '3:12', W / 2, 900, 190, '#ffffff');
    shadowText(ctx, ins.date ?? 'Friday 13', W / 2, 980, 40, '#cbbfd8');
    const u = clamp(t / 0.3, 0, 1);
    ctx.save(); ctx.globalAlpha = u; ctx.translate(0, (1 - u) * -40);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.roundRect(215, 1080, 650, 190, 36); ctx.fill();
    shadowText(ctx, (ins.from ?? 'UNKNOWN').toUpperCase(), 260, 1150, 36, '#ffffff', { align: 'left' });
    shadowText(ctx, ins.text ?? '', 260, 1220, 42, '#e8e0f0', { align: 'left' });
    ctx.restore();
    return;
  }
  if (k === 'tv_static') {
    for (let i = 0; i < 900; i++) { const v = hash(i, Math.floor(t * 30)) * 255 | 0; ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(hash(i * 7, Math.floor(t * 30)) * W, hash(i * 3, Math.floor(t * 30) + 1) * H, 90, 12); }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
    if (ins.text) { ctx.fillStyle = '#b3121b'; ctx.fillRect(0, 1500, W, 110); ctx.save(); ctx.beginPath(); ctx.rect(0, 1500, W, 110); ctx.clip(); shadowText(ctx, ins.text.toUpperCase(), W - ((t * 260) % (W + 1800)), 1580, 60, '#fff', { align: 'left' }); ctx.restore(); }
    return;
  }
  if (k === 'note' || k === 'book') {
    ctx.fillStyle = '#0a0806'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, 1000); ctx.rotate(k === 'note' ? -0.04 : 0.02);
    ctx.fillStyle = k === 'note' ? '#e8e0c8' : '#cdb990'; ctx.beginPath(); ctx.roundRect(-400, -520, 800, 1040, 8); ctx.fill();
    if (k === 'book') { ctx.fillStyle = 'rgba(90,60,30,0.25)'; ctx.fillRect(-400, -520, 40, 1040); shadowText(ctx, (ins.title ?? 'OLD TALES').toUpperCase(), 0, -400, 64, '#3b2414', { glow: 'rgba(0,0,0,0)', blur: 0 }); ctx.strokeStyle = '#5a3b20'; ctx.lineWidth = 4; ctx.strokeRect(-300, -330, 600, 360); shadowText(ctx, ins.figure ?? '✦', 0, -110, 160, '#5a3b20', { glow: 'rgba(0,0,0,0)', blur: 0 }); }
    ctx.font = font(k === 'note' ? 58 : 44); ctx.fillStyle = k === 'note' ? '#1d2a5c' : '#3b2414'; ctx.textAlign = 'center';
    const words = String(ins.text ?? '').split(' '); const lines = ['']; for (const w of words) { if (ctx.measureText(`${lines.at(-1)} ${w}`).width > 640) lines.push(w); else lines[lines.length - 1] = `${lines.at(-1)} ${w}`.trim(); }
    const shown = Math.ceil(lines.length * clamp(t / 1.2, 0, 1));
    lines.slice(0, shown).forEach((l, i) => ctx.fillText(l, 0, (k === 'note' ? -300 : 110) + i * (k === 'note' ? 90 : 62)));
    ctx.restore();
  }
}

/** CCTV look over a scene: green-grey, scanlines, REC + timestamp */
export function drawCctv(ctx, label, clock, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#b8d8b0'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
  if (Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = '#ff2020'; ctx.beginPath(); ctx.arc(130, 300, 16, 0, 7); ctx.fill(); }
  shadowText(ctx, 'REC', 160, 316, 44, '#ffffff', { align: 'left' });
  shadowText(ctx, (label ?? 'CAM 02').toUpperCase(), 950, 316, 44, '#ffffff', { align: 'right' });
  shadowText(ctx, clock ?? '03:12:44', 950, 1560, 48, '#ffffff', { align: 'right' });
  ctx.restore();
}

// ---------------------------------------------------------------- cards + hook
const RARITY = { common: '#9aa0a8', rare: null, legendary: 'rainbow' };

/**
 * the card portrait: the rig in its card pose, front view, drawn once per (id, size) and cached. Framed on the
 * solved head point (works for bipeds, quads and odd proportions alike): the head sits at 30% of the card height.
 */
const PORTRAITS = new Map();
function portrait(rig, id, w, h) {
  const key = `${id}|${w}|${h}`;
  if (PORTRAITS.has(key)) return PORTRAITS.get(key);
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(Math.ceil(w), Math.ceil(h)) : Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
  const c = cv.getContext('2d');
  const pose = rig.card?.pose && rig.actions[rig.card.pose] ? rig.card.pose : 'idle';
  const clip = rig.actions[pose];
  const f = sampleClip(clip, clip.loop ? clip.dur * 0.4 : clip.dur, {}, { smoothness: 1 });
  const k = (h * 1.15) / 320 / (rig.scale?.draw ?? 1) / Math.max(0.8, rig.scale?.height ?? 1);
  const st = stateOf(rig, { x: 0, y: 0, scale: k, view: 'front', breathe: 1 }, { ...f, root: [0, 0], rot: 0 }, 1.3);
  st.view = 'front';
  const [hx, hy] = pointOn(rig, st, 'head', [0, -(rig.dims?.headY ?? 30)]);
  st.x = w / 2 - hx * 0.5; // centre the body, lean towards the head
  st.y = 0.3 * h - hy;
  drawRigLit(c, rig, st);
  PORTRAITS.set(key, cv);
  return cv;
}

/** a VS name inside [x0, x1]: centred there, shrinks to fit, 2 lines when it would get smaller than 54 px */
function fitName(ctx, text, x0, x1, y, px, color) {
  const width = (s, p) => { ctx.save(); ctx.font = font(p); const m = ctx.measureText(s).width; ctx.restore(); return m; };
  const maxW = x1 - x0, cx = (x0 + x1) / 2;
  let p = px;
  while (p > 54 && width(text, p) > maxW) p -= 2;
  if (width(text, p) <= maxW) { shadowText(ctx, text, cx, y, p, color, { glow: color, blur: 26 }); return; }
  const sp = text.indexOf(' ', Math.floor(text.length / 2) - 3);
  const cut = sp > 0 ? sp : text.lastIndexOf(' ');
  const lines = cut > 0 ? [text.slice(0, cut), text.slice(cut + 1)] : [text];
  p = px;
  while (p > 30 && lines.some((l) => width(l, p) > maxW)) p -= 2;
  lines.forEach((l, i) => shadowText(ctx, l, cx, y + (i - (lines.length - 1)) * p * 1.0, p, color, { glow: color, blur: 26 }));
}

/** a card name that always fits the card: shrinks to fit one line; under minPx it splits into 2 lines (space/hyphen) */
function drawCardName(ctx, text, cy, maxW, px, minPx) {
  const width = (s, p) => { ctx.save(); ctx.font = font(p); const m = ctx.measureText(s).width; ctx.restore(); return m; };
  let p = px;
  while (p > minPx && width(text, p) > maxW) p -= 1;
  if (width(text, p) <= maxW) { shadowText(ctx, text, 0, cy + p * 0.36, p, '#ffffff'); return; }
  const cut = [...text.matchAll(/[ -]/g)].map((m) => m.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  const lines = cut == null ? [text] : [text.slice(0, cut + (text[cut] === '-' ? 1 : 0)), text.slice(cut + 1)];
  p = px * 0.8;
  while (p > 12 && lines.some((l) => width(l, p) > maxW)) p -= 1;
  lines.forEach((l, i) => shadowText(ctx, l, 0, cy + p * 0.36 + (i - (lines.length - 1) / 2) * p * 1.02, p, '#ffffff'));
}

/** a roster card: portrait from the character's own rig (or a monogram until the rig exists) */
export function drawCard(ctx, card, cx, cy, w, h, side, t, rigs, { glow = 0, dim = 0, name = true } = {}) {
  const color = side === 'saviors' ? BLUE : RED;
  const k = w / 280; // every inner size follows the card size
  ctx.save();
  ctx.translate(cx, cy);
  // rarity frame
  const r = 26 * k;
  if (card.rarity === 'legendary') {
    const g = ctx.createConicGradient(t * 3, 0, 0);
    ['#ff4d4d', '#ffcf4d', '#5dff8a', '#4dc8ff', '#b04dff', '#ff4d4d'].forEach((c, i) => g.addColorStop(i / 5, c));
    ctx.fillStyle = g;
    ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 12 + glow * 60;
  } else if (card.rarity === 'rare') { ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 22 + glow * 60; }
  else { ctx.fillStyle = RARITY.common; ctx.shadowColor = glow ? color : 'transparent'; ctx.shadowBlur = glow * 60; }
  ctx.beginPath(); ctx.roundRect(-w / 2 - 7 * k, -h / 2 - 7 * k, w + 14 * k, h + 14 * k, r + 4 * k); ctx.fill();
  ctx.shadowBlur = 0;
  const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  bg.addColorStop(0, side === 'saviors' ? '#13264a' : '#4a1216'); bg.addColorStop(1, '#07080c');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, r); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, r); ctx.clip();
  const rig = rigs[card.id];
  if (rig) {
    ctx.drawImage(portrait(rig, card.id, w, h), -w / 2, -h / 2);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(0, h * 0.05, w * 0.32, h * 0.38, 0, 0, 7); ctx.fill();
    shadowText(ctx, card.name.replace(/[^A-ZÄÖ]/g, '').slice(0, 2) || card.name[0], 0, h * 0.12, w * 0.42, color, { glow: color, blur: 30 });
  }
  ctx.restore();
  // name bar + power
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(-w / 2, h / 2 - 78 * k, w, 78 * k);
  if (name) drawCardName(ctx, card.name.toUpperCase(), h / 2 - 39 * k, w - 28 * k, 42 * k, 26 * k);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(-w / 2 + 42 * k, -h / 2 + 42 * k, 30 * k, 0, 7); ctx.fill();
  shadowText(ctx, String(card.power), -w / 2 + 42 * k, -h / 2 + 57 * k, 40 * k, '#ffffff');
  if (dim) { ctx.fillStyle = `rgba(0,0,0,${0.62 * dim})`; ctx.beginPath(); ctx.roundRect(-w / 2 - 8 * k, -h / 2 - 8 * k, w + 16 * k, h + 16 * k, r + 4 * k); ctx.fill(); }
  ctx.restore();
}

// (owner 2026-12-05) hook layout: red glow over the top half, blue under the bottom half, dark between; NIGHTMARE header
// over the top reel (small WHAT HUNTS YOU above it), SAVIOR header under the bottom reel (small WHAT SAVES YOU under it);
// 1.5x cards with room between the reels, the captions between them; a selector frame + arrows; the landed card grows
// and glows while its neighbours dim.
// (round 4) gap = card spacing: card + frame is 420 px wide, spacing 480 leaves 60 px (5.5% of the width) between
// neighbours; motion blur max 5 px so the gap stays >= 4% at full speed and names never double
export const HOOK_LAYOUT = { cw: 400, ch: 536, gap: 480, top: 588, bottom: 1350, capY: 985 };
/** (round 6) the cards a reel shows at hook time t: one card per slot, x centre, scale, whole = fully on screen */
function reelSlots(r, t) {
  const { cw, gap } = HOOK_LAYOUT, travel = 18;
  // (round 10) characters switched off (NW_HIDDEN, carried on the script) never pass by in the reel
  const cards = reelCards(ROSTER[r.side].filter((c) => c.id === r.pick || !(r.hidden ?? []).includes(c.id)), r.pick, travel, r.seed);
  const local = t - r.spec.start;
  const p = local < 0 ? 0 : reelPos(local, r.spec.spin, travel);
  const landed = local >= r.spec.spin;
  const since = local - r.spec.spin;
  const grow = landed ? smooth(clamp(since / 0.22, 0, 1)) : 0;
  const speed = local > 0 && !landed ? (reelPos(local + 0.02, r.spec.spin, travel) - p) / 0.02 : 0;
  const slots = [];
  for (let i = Math.max(0, Math.floor(p) - 2); i < Math.min(cards.length, Math.floor(p) + 3); i++) {
    const x = W / 2 + (i - p) * gap;
    if (x < -cw || x > W + cw) continue;
    const isPick = i === travel && landed;
    const s = isPick ? 1 + 0.12 * grow + 0.015 * Math.sin(since * 10) : landed ? 1 - 0.08 * grow : 1;
    const half = (cw * s) / 2;
    slots.push({ i, x, s, card: cards[i], left: x - half, right: x + half, whole: x - half >= 0 && x + half <= W });
  }
  // the pick draws last (on top when it grows)
  slots.sort((a, b) => (a.i === travel) - (b.i === travel));
  return { slots, landed, since, grow, speed };
}
const hookReels = (pick) => [
  { side: 'nightmares', y: HOOK_LAYOUT.top, spec: HOOK.top, pick: pick.nightmare, seed: 3, hidden: pick.hidden },
  { side: 'saviors', y: HOOK_LAYOUT.bottom, spec: HOOK.bottom, pick: pick.savior, seed: 5, hidden: pick.hidden },
];
/** (round 6, after-render check) every hook frame: each slot holds one card, no two cards overlap, no name is cut by
 *  the screen edge. Returns the problems (empty = clean). */
export function hookIssues(pick, fps = 30) {
  const out = [];
  for (let f = 0; f / fps < HOOK.vs.start; f++) {
    const t = f / fps;
    for (const r of hookReels(pick)) {
      const { slots } = reelSlots(r, t);
      const byI = [...slots].sort((a, b) => a.i - b.i);
      if (new Set(byI.map((s) => s.i)).size !== byI.length) out.push({ t, side: r.side, problem: 'two cards in one slot' });
      for (let k = 1; k < byI.length; k++) if (byI[k].left < byI[k - 1].right - 0.5) out.push({ t, side: r.side, problem: 'cards overlap', a: byI[k - 1].card.id, b: byI[k].card.id, px: Math.round(byI[k - 1].right - byI[k].left) });
    }
  }
  return out;
}

export function drawHook(ctx, t, pick, rigs) {
  if (t >= HOOK.vs.start) return drawVs(ctx, t - HOOK.vs.start, pick, rigs);
  const { cw, ch, gap } = HOOK_LAYOUT;
  ctx.fillStyle = '#060509'; ctx.fillRect(0, 0, W, H);
  const glow = (y, rgb, a) => { const g = ctx.createRadialGradient(W / 2, y, 0, W / 2, y, 980); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.55, `rgba(${rgb},${a * 0.45})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  glow(260, '190,18,28', 0.62); glow(1680, '22,70,210', 0.6);
  // keep the middle band dark
  const mid = ctx.createLinearGradient(0, 860, 0, 1140); mid.addColorStop(0, 'rgba(6,5,9,0)'); mid.addColorStop(0.5, 'rgba(6,5,9,0.85)'); mid.addColorStop(1, 'rgba(6,5,9,0)');
  ctx.fillStyle = mid; ctx.fillRect(0, 860, W, 280);
  // headers
  shadowText(ctx, 'WHAT HUNTS YOU', W / 2, 118, 38, '#f2c9c9', { glow: RED, blur: 14 });
  shadowText(ctx, 'NIGHTMARE', W / 2, 252, 132, RED, { glow: RED, blur: 34 });
  shadowText(ctx, 'SAVIOR', W / 2, 1806, 132, BLUE, { glow: BLUE, blur: 34 });
  shadowText(ctx, 'WHAT SAVES YOU', W / 2, 1866, 38, '#c9dcf2', { glow: BLUE, blur: 14 });
  const reels = [
    { side: 'nightmares', y: HOOK_LAYOUT.top, spec: HOOK.top, pick: pick.nightmare, color: RED, seed: 3, hidden: pick.hidden },
    { side: 'saviors', y: HOOK_LAYOUT.bottom, spec: HOOK.bottom, pick: pick.savior, color: BLUE, seed: 5, hidden: pick.hidden },
  ];
  for (const r of reels) {
    const travel = 18;
    const { slots, landed, since, grow, speed } = reelSlots(r, t);
    // track
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, r.y - ch / 2 - 26, W, ch + 52);
    for (const sl of slots) {
      const { i, x, s, card } = sl;
      const isPick = i === travel && landed;
      ctx.save();
      if (speed > 6) ctx.filter = `blur(${Math.min(5, speed * 0.15)}px)`;
      ctx.translate(x, r.y); ctx.scale(s, s); ctx.translate(-x, -r.y);
      // (round 6) a card cut by the screen edge shows no name: two half names side by side read as one ("KUCHISAKE-ODY MARY")
      drawCard(ctx, card, x, r.y, cw, ch, r.side, t, rigs, { glow: isPick ? 0.7 + 0.3 * Math.sin(since * 9) : 0, dim: landed && !isPick ? grow : 0, name: sl.whole });
      ctx.restore();
    }
    // the selector: a frame + two arrows pointing in
    ctx.save(); ctx.strokeStyle = r.color; ctx.lineWidth = 9; ctx.shadowColor = r.color; ctx.shadowBlur = 26;
    // exactly around the landed card: its outer frame (card + 7k each side) x its scale + 14 px
    const ps = landed ? 1 + 0.12 * grow + 0.015 * Math.sin(since * 10) : 1, kk = cw / 280;
    const fw = (cw + 14 * kk) * ps + 28, fh = (ch + 14 * kk) * ps + 28;
    ctx.beginPath(); ctx.roundRect(W / 2 - fw / 2, r.y - fh / 2, fw, fh, 40); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const sx of [-1, 1]) {
      const ax = W / 2 + sx * (fw / 2 + 14);
      ctx.beginPath(); ctx.moveTo(ax + sx * 44, r.y - 34); ctx.lineTo(ax + sx * 44, r.y + 34); ctx.lineTo(ax, r.y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // land flash
    if (landed && since < 0.25) { ctx.save(); ctx.globalAlpha = (1 - since / 0.25) * 0.7; ctx.fillStyle = r.color; ctx.globalCompositeOperation = 'lighter'; ctx.fillRect(0, r.y - ch / 2 - 26, W, ch + 52); ctx.restore(); }
  }
  // the narrator's lines, word by word with the voice, between the reels
  const ci = HOOK_CAPTIONS.map((c, i) => i).reverse().find((i) => t >= HOOK_CAPTIONS[i].at);
  if (ci != null) {
    const cap = HOOK_CAPTIONS[ci], every = pick.every?.[ci] ?? cap.every;
    drawCaptions(ctx, [{ start: cap.at, end: 99, words: cap.words.map((w, i) => ({ ...wordColor(w), at: cap.at + i * every })) }], t, { y: HOOK_LAYOUT.capY, px: 64 });
  }
}

/** VS: diagonal split, both characters big (filling the frame), VS badge with sparks, names, the hook question */
export function drawVs(ctx, u, pick, rigs) {
  const k = smooth(clamp(u / 0.25, 0, 1));
  ctx.save();
  ctx.fillStyle = '#4a0b10'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.62 + 120 * (1 - k), 0); ctx.lineTo(W * 0.38 - 120 * (1 - k), H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0b2050'; ctx.beginPath(); ctx.moveTo(W * 0.62 + 120 * (1 - k), 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(W * 0.38 - 120 * (1 - k), H); ctx.closePath(); ctx.fill();
  const g1 = ctx.createRadialGradient(270, 900, 0, 270, 900, 800); g1.addColorStop(0, 'rgba(255,40,40,0.38)'); g1.addColorStop(1, 'rgba(255,40,40,0)'); ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
  const g2 = ctx.createRadialGradient(810, 1200, 0, 810, 1200, 800); g2.addColorStop(0, 'rgba(60,140,255,0.38)'); g2.addColorStop(1, 'rgba(60,140,255,0)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  const who = [[pick.nightmare, 300 - 340 * (1 - k), 1500, false, RED], [pick.savior, 780 + 340 * (1 - k), 1600, true, BLUE]];
  for (const [id, x, feet, flip, color] of who) {
    const rig = rigs[id];
    if (!rig) continue;
    // ~1000 px tall whatever the character's own size
    const s = 3.0 / Math.max(0.9, rig.scale?.height ?? 1) * (rig.scale?.draw ? 1 / rig.scale.draw * 0.75 : 1);
    const clip = rig.actions[rig.card?.pose] ?? rig.actions.idle;
    const f = sampleClip(clip, Math.min(u + clip.dur * 0.6, clip.dur), {}, { smoothness: 1 });
    const st = stateOf(rig, { x, y: feet, scale: s, flip, view: rig.quad ? 'side' : 'front' }, { ...f, root: [0, 0], rot: 0 }, u + 1);
    st.view = rig.quad ? 'side' : 'front';
    ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 46;
    drawRigLit(ctx, rig, st);
    ctx.restore();
  }
  const name = (id, side) => ROSTER[side].find((c) => c.id === id)?.name ?? id;
  // (round 5) names never cut off at the screen edge: each sits in its own half (36 px margin), shrinks to fit,
  // under 54 px it goes to 2 lines
  fitName(ctx, name(pick.nightmare, 'nightmares').toUpperCase(), 36, W / 2 + 60, 1640, 78, RED);
  fitName(ctx, name(pick.savior, 'saviors').toUpperCase(), W / 2 - 60, W - 36, 1740, 78, BLUE);
  // VS badge + sparks
  const s = 1.8 - 0.8 * smooth(clamp((u - 0.1) / 0.2, 0, 1));
  ctx.save(); ctx.translate(W / 2, 1000); ctx.scale(s, s); ctx.rotate(-0.08);
  ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = 40; ctx.beginPath(); ctx.arc(0, 0, 110, 0, 7); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 96, 0, 7); ctx.fill();
  shadowText(ctx, 'VS', 0, 44, 130, '#ffd24a', { glow: '#ffae00', blur: 30 });
  ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) { const a = hash(i, 1) * Math.PI * 2; const r = 120 + ((u * 900 * (0.5 + hash(i, 2))) % 520); ctx.fillStyle = `rgba(255,${180 + hash(i, 3) * 60 | 0},80,${1 - r / 640})`; ctx.beginPath(); ctx.arc(W / 2 + Math.cos(a) * r, 1000 + Math.sin(a) * r, 4 + hash(i, 4) * 4, 0, 7); ctx.fill(); }
  ctx.restore();
  // the question, spoken by the narrator (words follow the voice)
  if (pick.question && u > HOOK_QUESTION_AT) { const every = pick.every?.[HOOK_CAPTIONS.length] ?? 0.14; drawCaptions(ctx, [{ start: 0, end: 99, words: pick.question.split(' ').map((w, i) => ({ ...wordColor(w), at: HOOK_QUESTION_AT + i * every })) }], u, { y: 300, px: 92 }); }
}

/** end card: title + the question */
/** (round 6) the end card in two beats, never two text layers at once: the question alone (fades out by qGone), then
 *  the title. Opacity of each layer at u seconds into the end card (the after-render check uses the same numbers). */
export const END_TIMING = { qOut: 1.3, qGone: 1.5, titleIn: 1.6, titleFull: 1.85 };
export function endLayers(u, question) {
  if (!question) return { question: 0, title: clamp(u / 0.25, 0, 1) };
  const { qOut, qGone, titleIn, titleFull } = END_TIMING;
  return { question: u < qOut ? 1 : clamp((qGone - u) / (qGone - qOut), 0, 1), title: clamp((u - titleIn) / (titleFull - titleIn), 0, 1) };
}
export function drawEnd(ctx, u, title, question, { under = false } = {}) {
  if (under) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(4,4,8,${0.35 + 0.2 * clamp(u / 0.6, 0, 1)})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  else { ctx.fillStyle = '#16141c'; ctx.fillRect(0, 0, W, H); }
  const L = endLayers(u, question);
  if (L.question > 0) { ctx.save(); ctx.globalAlpha = L.question; drawCaptions(ctx, [{ start: 0, end: 99, words: question.split(' ').map((w, i) => ({ ...wordColor(w), at: 0.2 + i * 0.12 })) }], u); ctx.restore(); }
  if (L.title > 0) {
    ctx.save(); ctx.globalAlpha = L.title;
    shadowText(ctx, 'NIGHTMARE WHEEL', W / 2, 760, 60, '#9aa0aa');
    shadowText(ctx, (title ?? '').toUpperCase(), W / 2, 900, 88, '#ffffff');
    ctx.restore();
  }
}

// ---------------------------------------------------------------- finishing
let grain;
export function finish(ctx, t, trans) {
  // transitions at a shot start: { kind, u (0..1 into it) }
  if (trans) {
    const a = 1 - trans.u;
    if (trans.kind === 'flash_white' || trans.kind === 'flash_red') { ctx.fillStyle = trans.kind === 'flash_red' ? `rgba(255,30,30,${a * 0.85})` : `rgba(255,255,255,${a * 0.9})`; ctx.fillRect(0, 0, W, H); }
    if (trans.kind === 'fade') { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, W, H); }
    if (trans.kind === 'glitch' && a > 0) { for (let i = 0; i < 10; i++) { const y = hash(i, Math.floor(t * 30)) * H; const h = 20 + hash(i, 3) * 80; ctx.drawImage(ctx.canvas, 0, y, W, h, (hash(i, 7) - 0.5) * 80 * a, y, W, h); } }
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  if (!grain) { grain = new OffscreenCanvas(256, 256); const g = grain.getContext('2d'); const img = g.createImageData(256, 256); for (let i = 0; i < img.data.length; i += 4) { const n = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = n; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); }
  ctx.save(); ctx.globalAlpha = 0.07; ctx.globalCompositeOperation = 'overlay';
  const ox = (hash(Math.floor(t * 24), 1) * 256) | 0, oy = (hash(Math.floor(t * 24), 2) * 256) | 0;
  for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) ctx.drawImage(grain, x, y);
  ctx.restore();
}
