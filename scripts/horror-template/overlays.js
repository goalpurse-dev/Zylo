// THE LOOK, ROUND 2 (owner 2026-12-03, from the reference study): everything drawn over the set when a story asks for
// `look: 2` — our own series tag + story counter, a clock with the story's country flag, short pop captions with a
// marked key word and speaker tags, real phone screens, rule / choice / tap / countdown / flashback / newspaper / map
// cards, a colour mood per story and the TO BE CONTINUED end card. All drawn in code; nothing copied.
import { box, glow, hand, line, oval, shape, width, height } from './paint.js';

export const SERIES = 'AFTER DARK';

// TIKTOK SAFE ZONE (owner 2026-12-03, from a real post): on the 1080x1920 export nothing important in the top 200 px,
// the bottom 450, the left 80 or the right 160 (TikTok's buttons and text sit there). On this 720x1280 canvas (x1.5 on
// export) that is x 54..612, y 134..980. Every overlay, card, phone and face stays inside it; CX is its centre.
export const SAFE = Object.freeze({ l: 54, t: 134, r: 612, b: 980 });
export const CX = (SAFE.l + SAFE.r) / 2;
/** draw a full-frame layout shrunk by k about (360, cy) and moved to the safe zone's centre line */
export function safely(ctx, k, cy, draw) {
  ctx.save();
  ctx.translate(CX, cy);
  ctx.scale(k, k);
  ctx.translate(-360, -cy);
  draw();
  ctx.restore();
}
/** the guide lines for the owner's check still */
export function safeGuides(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 0, 80, 0.18)';
  ctx.fillRect(0, 0, width, SAFE.t); ctx.fillRect(0, SAFE.b, width, height - SAFE.b);
  ctx.fillRect(0, SAFE.t, SAFE.l, SAFE.b - SAFE.t); ctx.fillRect(SAFE.r, SAFE.t, width - SAFE.r, SAFE.b - SAFE.t);
  ctx.strokeStyle = '#ff2a6a'; ctx.lineWidth = 2; ctx.setLineDash([10, 6]);
  ctx.strokeRect(SAFE.l, SAFE.t, SAFE.r - SAFE.l, SAFE.b - SAFE.t);
  ctx.setLineDash([]);
  ctx.font = 'bold 15px Consolas, monospace'; ctx.fillStyle = '#ff6a9a';
  ctx.fillText('TOP 200 px (TikTok)', 10, 22); ctx.fillText('BOTTOM 450 px: caption, buttons', 10, SAFE.b + 24);
  ctx.save(); ctx.translate(SAFE.r + 26, 400); ctx.rotate(Math.PI / 2); ctx.fillText('RIGHT 160 px: like / share', 0, 0); ctx.restore();
  ctx.save(); ctx.translate(16, 400); ctx.rotate(Math.PI / 2); ctx.fillText('LEFT 80 px', 0, 0); ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- countries: flag, emergency number, clock, phone
const tri = (a, b, c, vertical = true) => (ctx, w, h) => {
  [a, b, c].forEach((col, i) => (vertical ? box(ctx, col, (i * w) / 3, 0, w / 3 + 0.5, h) : box(ctx, col, 0, (i * h) / 3, w, h / 3 + 0.5)));
};
const nordic = (bg, cross, inner) => (ctx, w, h) => {
  box(ctx, bg, 0, 0, w, h);
  box(ctx, cross, w * 0.28, 0, w * 0.16, h); box(ctx, cross, 0, h * 0.38, w, h * 0.24);
  if (inner) { box(ctx, inner, w * 0.32, 0, w * 0.08, h); box(ctx, inner, 0, h * 0.44, w, h * 0.12); }
};
function unionFlag(ctx, w, h) {
  box(ctx, '#1f3a8a', 0, 0, w, h);
  line(ctx, '#ffffff', h * 0.3, [[0, 0], [w, h]]); line(ctx, '#ffffff', h * 0.3, [[w, 0], [0, h]]);
  line(ctx, '#c8102e', h * 0.1, [[0, 0], [w, h]]); line(ctx, '#c8102e', h * 0.1, [[w, 0], [0, h]]);
  box(ctx, '#ffffff', w * 0.4, 0, w * 0.2, h); box(ctx, '#ffffff', 0, h * 0.34, w, h * 0.32);
  box(ctx, '#c8102e', w * 0.44, 0, w * 0.12, h); box(ctx, '#c8102e', 0, h * 0.4, w, h * 0.2);
}
export const COUNTRIES = {
  US: { name: 'United States', sos: '911', h12: true, flag(ctx, w, h) {
    for (let i = 0; i < 7; i++) box(ctx, i % 2 ? '#ffffff' : '#b22234', 0, (i * h) / 7, w, h / 7 + 0.5);
    box(ctx, '#3c3b6e', 0, 0, w * 0.42, h * 4 / 7);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) oval(ctx, '#ffffff', 3 + c * w * 0.1, 3 + r * h * 0.17, 1.2, 1.2);
  } },
  CA: { name: 'Canada', sos: '911', h12: true, flag(ctx, w, h) {
    box(ctx, '#ffffff', 0, 0, w, h); box(ctx, '#d52b1e', 0, 0, w / 4, h); box(ctx, '#d52b1e', w * 0.75, 0, w / 4, h);
    shape(ctx, '#d52b1e', [[w / 2, h * 0.15], [w * 0.6, h * 0.45], [w * 0.68, h * 0.38], [w * 0.62, h * 0.7], [w * 0.52, h * 0.66], [w * 0.52, h * 0.85], [w * 0.48, h * 0.85], [w * 0.48, h * 0.66], [w * 0.38, h * 0.7], [w * 0.32, h * 0.38], [w * 0.4, h * 0.45]]);
  } },
  UK: { name: 'United Kingdom', sos: '999', h12: false, flag: unionFlag },
  IE: { name: 'Ireland', sos: '112', h12: false, flag: tri('#169b62', '#ffffff', '#ff883e') },
  AU: { name: 'Australia', sos: '000', h12: true, flag(ctx, w, h) {
    box(ctx, '#012169', 0, 0, w, h); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w / 2, h / 2); ctx.clip(); unionFlag(ctx, w / 2, h / 2); ctx.restore();
    for (const [x, y] of [[0.25, 0.75], [0.75, 0.3], [0.65, 0.6], [0.85, 0.5], [0.75, 0.85]]) oval(ctx, '#ffffff', x * w, y * h, 1.8, 1.8);
  } },
  DE: { name: 'Germany', sos: '112', h12: false, flag: tri('#000000', '#dd0000', '#ffce00', false) },
  FR: { name: 'France', sos: '112', h12: false, flag: tri('#0055a4', '#ffffff', '#ef4135') },
  IT: { name: 'Italy', sos: '112', h12: false, flag: tri('#009246', '#ffffff', '#ce2b37') },
  ES: { name: 'Spain', sos: '112', h12: false, flag(ctx, w, h) { box(ctx, '#aa151b', 0, 0, w, h); box(ctx, '#f1bf00', 0, h / 4, w, h / 2); } },
  NL: { name: 'Netherlands', sos: '112', h12: false, flag: tri('#ae1c28', '#ffffff', '#21468b', false) },
  SE: { name: 'Sweden', sos: '112', h12: false, flag: nordic('#006aa7', '#fecc00') },
  FI: { name: 'Finland', sos: '112', h12: false, flag: nordic('#ffffff', '#002f6c') },
  NO: { name: 'Norway', sos: '112', h12: false, flag: nordic('#ba0c2f', '#ffffff', '#00205b') },
  DK: { name: 'Denmark', sos: '112', h12: false, flag: nordic('#c8102e', '#ffffff') },
  PL: { name: 'Poland', sos: '112', h12: false, flag(ctx, w, h) { box(ctx, '#ffffff', 0, 0, w, h / 2); box(ctx, '#dc143c', 0, h / 2, w, h / 2); } },
};
export const countryOf = (code) => COUNTRIES[String(code ?? 'US').toUpperCase()] ?? COUNTRIES.US;

/** "03:17" -> "3:17" + "AM" (12-hour countries) or "03:17" + "" */
export function clockParts(hhmm, country) {
  const [h, m] = hhmm.split(':').map(Number);
  if (!country.h12) return [hhmm, ''];
  return [`${h % 12 || 12}:${String(m).padStart(2, '0')}`, h < 12 ? 'AM' : 'PM'];
}

// ---------------------------------------------------------------- colour mood: one per story
export const MOODS = {
  'window-witness': { tint: '#1a3a6a', amount: 0.18, accent: '#ff4a3a' },
  'under-the-bed': { tint: '#3a1a4a', amount: 0.2, accent: '#ff4a6a' },
  'doorbell-cam': { tint: '#1a4a3a', amount: 0.16, accent: '#ffd23a' },
  'baby-monitor': { tint: '#2a4a2a', amount: 0.18, accent: '#ff4a3a' },
  'back-seat': { tint: '#4a2a10', amount: 0.2, accent: '#ffb02a' },
  'last-train': { tint: '#4a3a10', amount: 0.18, accent: '#ff8a1a' },
  'night-shift': { tint: '#103a4a', amount: 0.2, accent: '#3affd2' },
  'grandmas-rules': { tint: '#4a2a1a', amount: 0.18, accent: '#ffd23a' },
  voicemail: { tint: '#2a2a5a', amount: 0.2, accent: '#ff4a3a' },
};
export const moodOf = (story) => ({ ...(MOODS[story.scenario] ?? { tint: '#1a2a4a', amount: 0.15, accent: '#ff4a3a' }), ...(story.mood ?? {}) });

export function mood(ctx, m) {
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = Math.min(0.6, m.amount * 2.2);
  box(ctx, m.tint, 0, 0, width, height);
  ctx.restore();
}

// ---------------------------------------------------------------- HUD: clock + flag (left), series + counter (right)
export function hud2(ctx, t, story, clock, pulse) {
  const c = countryOf(story.country);
  const [time, ampm] = clockParts(clock, c);
  ctx.save();
  ctx.translate(28, 94); // left block: x 56.., y 140..
  ctx.fillStyle = '#0a0f15c8';
  ctx.beginPath(); ctx.roundRect(28, 46, ampm ? 268 : 236, 76, 14); ctx.fill();
  ctx.save(); ctx.translate(44, 66); c.flag(ctx, 48, 32); ctx.restore();
  ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1.5; ctx.strokeRect(44, 66, 48, 32);
  ctx.font = '52px Anton, sans-serif';
  ctx.fillStyle = '#ff4a3a';
  ctx.fillText(time, 104, 108);
  const timeW = ctx.measureText(time).width;
  if (ampm) { ctx.font = 'bold 22px Consolas, monospace'; ctx.fillStyle = '#ffd0c4'; ctx.fillText(ampm, 112 + timeW, 106); }
  ctx.font = 'bold 20px Consolas, monospace';
  ctx.fillStyle = '#ff9276';
  ctx.fillText(`PULSE ${pulse}`, 36, 150);
  const points = [];
  for (let x = 0; x <= 112; x += 2) {
    const beat = ((x / 72 + t * pulse / 60) % 1 + 1) % 1;
    points.push([160 + x, 144 - Math.max(0, 1 - Math.abs(beat - 0.4) * 15) * 15 + Math.max(0, 1 - Math.abs(beat - 0.49) * 13) * 8]);
  }
  line(ctx, '#ff6a5a', 2.5, points);
  // right: our series tag and the story's number (ends at x 600, inside the right 160 px)
  ctx.translate(-120, 0);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0a0f15c8';
  ctx.beginPath(); ctx.roundRect(470, 46, 222, 76, 14); ctx.fill();
  ctx.font = 'bold 19px Consolas, monospace';
  ctx.fillStyle = '#ffd0c4';
  ctx.fillText(SERIES, 676, 76);
  ctx.font = '38px Anton, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`STORY #${String(story.storyNo ?? 1).padStart(3, '0')}`, 676, 113);
  if (story.part) {
    ctx.fillStyle = moodOf(story).accent;
    ctx.beginPath(); ctx.roundRect(560, 130, 132, 40, 10); ctx.fill();
    ctx.font = '28px Anton, sans-serif'; ctx.fillStyle = '#0a0f15';
    ctx.fillText(`PART ${story.part}`, 676, 161);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- captions: 1-3 words, key word marked, pop in
// 2026-12-03 owner: captions about 20% smaller (was 70/58 px, min 36, outline 9)
const CAP_SCALE = 0.8;
const HOT = new Set(['DEAD', 'HIM', 'HE', 'BEHIND', 'RUN', 'GONE', 'BLOOD', 'SCREAM', 'NEVER', 'NOBODY', 'WRONG', 'SMILING', 'SMILED', 'STARING', 'INSIDE', 'UNDER', 'OPEN', 'OPENED', 'KNOCK', 'KNOCKED', 'MOVED', 'WATCHING', 'ME', 'MY NAME', 'DON\'T', 'STOP', 'HELP', 'LOCKED', 'EMPTY', 'ALONE', 'TEETH', 'EYES', 'FACE']);
export function caption2(ctx, t, T, story, low = false) {
  const c = T.speech.find(({ start, length }) => t >= start && t < start + length);
  if (!c) return;
  const at = t - c.start;
  const [offset, chunk] = c.chunks.findLast(([o]) => o <= at) ?? c.chunks[0];
  const words = chunk.toUpperCase().split(' ');
  const keys = new Set((c.key ? [].concat(c.key) : []).map((k) => k.toUpperCase()));
  const accent = moodOf(story).accent;
  const villain = c.villain;
  const pop = Math.min(1, (at - offset) / 0.09);
  // over a face close-up or a phone the words go low, off the face
  // above TikTok's bottom 450 px; faces are kept above it (actions.js bust)
  const y = 952;
  ctx.save();
  if (c.speaker) {
    ctx.font = 'bold 24px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = villain ? '#ff5a4a' : '#9fd8ff';
    ctx.fillText(`— ${c.speaker} —`, CX, y - 54);
    ctx.textAlign = 'start';
  }
  let size = Math.round((words.length === 1 ? 70 : 58) * CAP_SCALE);
  ctx.font = `${size}px Anton, sans-serif`;
  const full = words.join(' ');
  while (ctx.measureText(full).width > 520 && size > Math.round(36 * CAP_SCALE)) ctx.font = `${--size}px Anton, sans-serif`;
  ctx.translate(CX, y);
  ctx.scale(0.78 + pop * 0.22, 0.78 + pop * 0.22);
  let x = -ctx.measureText(full).width / 2;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.round(9 * CAP_SCALE);
  ctx.strokeStyle = '#05080c';
  const clean = (w) => w.replace(/[^A-Z0-9']/g, '');
  const marked = words.some((w) => keys.has(clean(w))) ? (w) => keys.has(clean(w)) : (w) => HOT.has(clean(w));
  for (const w of words) {
    ctx.strokeText(w, x, 0);
    ctx.fillStyle = marked(w) ? (villain ? '#ff3b3b' : accent) : villain ? '#ffd6d0' : '#ffffff';
    ctx.fillText(w, x, 0);
    x += ctx.measureText(w + ' ').width;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- phone screens
function phoneFrame(ctx, t, draw) {
  box(ctx, '#05080cd0', 0, 0, width, height);
  ctx.save();
  ctx.translate(CX + Math.sin(t * 1.6) * 4, 582 + Math.cos(t * 2) * 3);
  ctx.scale(0.77, 0.77);
  ctx.rotate(Math.sin(t * 2.4) * 0.014 - 0.02);
  hand(ctx, 168, 250, 1.0, 0.27, true);
  ctx.fillStyle = '#0d0f12';
  ctx.beginPath(); ctx.roundRect(-215, -400, 430, 820, 52); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(-200, -386, 400, 792, 42); ctx.clip();
  draw(ctx);
  ctx.restore();
  ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.roundRect(-55, -376, 110, 30, 15); ctx.fill();
  ctx.restore();
}
let phoneCountry = COUNTRIES.US;
function statusBar(ctx, clock, dark = true) {
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = dark ? '#ffffff' : '#111111';
  ctx.fillText(clockParts(clock, phoneCountry)[0], -170, -352);
  for (let i = 0; i < 4; i++) box(ctx, ctx.fillStyle, 110 + i * 9, -358 - i * 4, 6, 8 + i * 4);
  ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2; ctx.strokeRect(150, -368, 32, 16); box(ctx, ctx.fillStyle, 152, -366, 9, 12);
}
function wrap(ctx, text, maxW) {
  const rows = [];
  let row = '';
  for (const w of text.split(' ')) {
    if (row && ctx.measureText(row + ' ' + w).width > maxW) { rows.push(row); row = w; } else row = row ? row + ' ' + w : w;
  }
  if (row) rows.push(row);
  return rows;
}
function avatar(ctx, x, y, r, name, color = '#5a6a8a') {
  oval(ctx, color, x, y, r, r);
  ctx.font = `bold ${Math.round(r)}px sans-serif`; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText((name ?? '?').slice(0, 1).toUpperCase(), x, y + r * 0.36); ctx.textAlign = 'start';
}
const NAME_COLORS = ['#e2725b', '#5bb0e2', '#a07be2', '#5be29a', '#e2c35b'];

function chatScreen(ctx, s, p, clock, local) {
  box(ctx, '#0b0d10', -200, -386, 400, 792);
  statusBar(ctx, clock);
  box(ctx, '#16191e', -200, -330, 400, 86);
  avatar(ctx, -140, -287, 24, s.name, s.kind === 'group' ? '#3a7a5a' : '#5a6a8a');
  ctx.font = 'bold 24px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.fillText(s.name ?? 'Unknown', -104, -290);
  ctx.font = '16px sans-serif'; ctx.fillStyle = '#8a93a0'; ctx.fillText(s.kind === 'group' ? `${new Set(s.msgs.map((m) => m[0])).size} members` : 'online', -104, -266);
  const msgs = s.msgs ?? [];
  const shown = Math.min(msgs.length, Math.floor(p * msgs.length * 1.15) + 1);
  // lay out from the top, then scroll so the newest stays in view
  const items = [];
  ctx.font = '23px sans-serif';
  let y = 0;
  const names = [...new Set(msgs.map((m) => m[0]).filter((w) => w !== 'me'))];
  for (const [who, text] of msgs.slice(0, shown)) {
    const rows = wrap(ctx, text, 250);
    const tag = s.kind === 'group' && who !== 'me' ? 22 : 0;
    const h = rows.length * 30 + 24 + tag;
    items.push({ who, rows, y, h, tag });
    y += h + 14;
  }
  const typing = shown < msgs.length || s.typing;
  const total = y + (typing ? 60 : 0);
  const scroll = Math.max(0, total - 600);
  ctx.save();
  ctx.beginPath(); ctx.rect(-200, -240, 400, 620); ctx.clip();
  const age = (i) => (i === items.length - 1 ? Math.min(1, (p * msgs.length * 1.15 - (shown - 1)) * 4) : 1);
  items.forEach((m, i) => {
    const me = m.who === 'me';
    const w = Math.max(...m.rows.map((r) => ctx.measureText(r).width)) + 32;
    const x = me ? 180 - w : -180;
    const top = -225 + m.y - scroll;
    ctx.save();
    ctx.globalAlpha = age(i);
    ctx.fillStyle = me ? '#2f6fe0' : m.who === s.villain ? '#3a1416' : '#262a31';
    ctx.beginPath(); ctx.roundRect(x, top, Math.max(w, m.tag ? ctx.measureText(m.who).width + 40 : 0), m.h, 20); ctx.fill();
    if (m.tag) { ctx.font = 'bold 17px sans-serif'; ctx.fillStyle = NAME_COLORS[names.indexOf(m.who) % 5]; ctx.fillText(m.who, x + 16, top + 24); ctx.font = '23px sans-serif'; }
    ctx.fillStyle = m.who === s.villain ? '#ff8a80' : '#ffffff';
    m.rows.forEach((r, k) => ctx.fillText(r, x + 16, top + 36 + m.tag + k * 30));
    ctx.restore();
  });
  if (typing) {
    const top = -225 + y - scroll;
    ctx.fillStyle = '#262a31'; ctx.beginPath(); ctx.roundRect(-180, top, 96, 46, 20); ctx.fill();
    for (let i = 0; i < 3; i++) oval(ctx, `rgba(255,255,255,${0.35 + 0.5 * Math.max(0, Math.sin(local * 7 - i))})`, -152 + i * 20, top + 23, 6, 6);
  }
  ctx.restore();
  box(ctx, '#16191e', -200, 330, 400, 76);
  ctx.fillStyle = '#262a31'; ctx.beginPath(); ctx.roundRect(-180, 345, 300, 44, 22); ctx.fill();
  ctx.font = '19px sans-serif'; ctx.fillStyle = '#6a7380'; ctx.fillText('Message', -160, 374);
}

function callScreen(ctx, s, p, clock, local, story) {
  const g = ctx.createLinearGradient(0, -386, 0, 406);
  g.addColorStop(0, '#1d2a3a'); g.addColorStop(1, '#090c12');
  ctx.fillStyle = g; ctx.fillRect(-200, -386, 400, 792);
  statusBar(ctx, clock);
  const speaker = s.kind === 'speaker';
  ctx.textAlign = 'center';
  ctx.font = '19px sans-serif'; ctx.fillStyle = '#a9b4c2';
  const secs = Math.floor(local + (s.since ?? 0));
  ctx.fillText(speaker ? `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}` : s.sub ?? 'incoming call', 0, -210);
  ctx.font = '44px Anton, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(s.name ?? 'Unknown', 0, -250);
  const ring = speaker ? 0 : (local * 1.4) % 1;
  if (!speaker) oval(ctx, `rgba(255,255,255,${0.25 * (1 - ring)})`, 0, -80, 70 + ring * 50, 70 + ring * 50);
  avatar(ctx, 0, -80, 70, s.name, s.villainCall ? '#5a1a1a' : '#4a5a7a');
  if (speaker) {
    const labels = ['mute', 'keypad', 'speaker', 'add', 'video', 'contacts'];
    labels.forEach((l, i) => {
      const x = -120 + (i % 3) * 120; const y = 90 + Math.floor(i / 3) * 120;
      oval(ctx, l === 'speaker' ? '#ffffff' : '#ffffff22', x, y, 40, 40);
      if (l === 'speaker') { shape(ctx, '#111', [[x - 14, y - 6], [x - 4, y - 6], [x + 8, y - 16], [x + 8, y + 16], [x - 4, y + 6], [x - 14, y + 6]]); line(ctx, '#111', 3, [[x + 14, y - 8], [x + 18, y], [x + 14, y + 8]]); }
      ctx.font = '15px sans-serif'; ctx.fillStyle = '#c9d0da'; ctx.fillText(l, x, y + 62);
    });
    // the voice on the line: a live wave
    const pts = [];
    for (let x = -150; x <= 150; x += 6) pts.push([x, 20 + Math.sin(x * 0.08 + local * 14) * 10 * Math.abs(Math.sin(local * 3 + x * 0.01))]);
    line(ctx, '#ff6a5a', 3, pts);
    oval(ctx, '#e0453a', 0, 330, 40, 40);
  } else {
    for (const [x, col, txt] of [[-110, '#e0453a', 'Decline'], [110, '#2fbf5a', 'Accept']]) {
      const bob = x > 0 ? Math.sin(local * 8) * 4 : 0;
      oval(ctx, col, x, 300 + bob, 42, 42);
      ctx.font = '17px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.fillText(txt, x, 370);
    }
  }
  ctx.textAlign = 'start';
}

function dialScreen(ctx, s, p, clock, local, story) {
  box(ctx, '#0b0d10', -200, -386, 400, 792);
  statusBar(ctx, clock);
  const number = s.number ?? countryOf(story.country).sos;
  const typed = number.slice(0, Math.min(number.length, Math.floor(p * (number.length + 1.5))));
  ctx.textAlign = 'center';
  ctx.font = '64px Anton, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(typed + (Math.floor(local * 2) % 2 ? '|' : ' '), 0, -230);
  if (typed.length === number.length) { ctx.font = '18px sans-serif'; ctx.fillStyle = '#e0453a'; ctx.fillText('EMERGENCY CALL', 0, -192); }
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  const last = typed.slice(-1);
  keys.forEach((k, i) => {
    const x = -110 + (i % 3) * 110; const y = -110 + Math.floor(i / 3) * 100;
    const hit = k === last && (p * (number.length + 1.5)) % 1 < 0.5 && typed.length <= number.length;
    oval(ctx, hit ? '#ffffff88' : '#ffffff1c', x, y, 40, 40);
    ctx.font = '36px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.fillText(k, x, y + 12);
  });
  oval(ctx, '#2fbf5a', 0, 320, 42, 42);
  ctx.textAlign = 'start';
}

function lockScreen(ctx, s, p, clock, local, story) {
  const g = ctx.createLinearGradient(0, -386, 0, 406);
  g.addColorStop(0, '#2a1d3a'); g.addColorStop(1, '#0a0a14');
  ctx.fillStyle = g; ctx.fillRect(-200, -386, 400, 792);
  statusBar(ctx, clock);
  const [time] = clockParts(clock, countryOf(story.country));
  ctx.textAlign = 'center';
  ctx.font = '19px sans-serif'; ctx.fillStyle = '#d9d2e6'; ctx.fillText(s.date ?? 'Friday 13 December', 0, -270);
  ctx.font = '110px Anton, sans-serif'; ctx.fillStyle = '#ffffff'; ctx.fillText(time, 0, -160);
  ctx.textAlign = 'start';
  const notes = s.notes ?? [];
  const shown = Math.min(notes.length, Math.floor(p * notes.length * 1.2) + 1);
  notes.slice(0, shown).forEach(([from, text], i) => {
    const y = -100 + i * 112;
    ctx.fillStyle = '#ffffff2a'; ctx.beginPath(); ctx.roundRect(-185, y, 370, 100, 22); ctx.fill();
    avatar(ctx, -150, y + 34, 18, from, '#3a7a5a');
    ctx.font = 'bold 19px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.fillText(from, -122, y + 40);
    ctx.font = '15px sans-serif'; ctx.fillStyle = '#c9c2d6'; ctx.fillText('now', 140, y + 40);
    ctx.font = '19px sans-serif'; ctx.fillStyle = '#f0ecf6'; ctx.fillText(wrap(ctx, text, 330)[0], -170, y + 76);
  });
}

function photoScreen(ctx, s, p, clock, local) {
  box(ctx, '#0b0d10', -200, -386, 400, 792);
  statusBar(ctx, clock);
  ctx.fillStyle = '#ebe9e5'; ctx.beginPath(); ctx.roundRect(-180, -150, 360, 300, 26); ctx.fill();
  ctx.textAlign = 'center';
  // a blurred square: the photo you haven't opened
  for (let i = 0; i < 6; i++) box(ctx, `rgba(40,40,60,${0.12 + 0.05 * i})`, -60 + i * 4, -120 + i * 4, 120 - i * 8, 90 - i * 8);
  ctx.font = 'bold 22px sans-serif'; ctx.fillStyle = '#111'; ctx.fillText(`"${s.from ?? 'Unknown'}"`, 0, 10);
  ctx.font = '20px sans-serif'; ctx.fillStyle = '#333'; ctx.fillText(s.text ?? 'would like to share a photo', 0, 42);
  line(ctx, '#cccccc', 1, [[-180, 80], [180, 80]]); line(ctx, '#cccccc', 1, [[0, 80], [0, 150]]);
  ctx.font = 'bold 22px sans-serif'; ctx.fillStyle = '#2f6fe0'; ctx.fillText('Decline', -90, 122);
  ctx.fillStyle = Math.floor(local * 3) % 2 ? '#2f6fe0' : '#5a8ff0'; ctx.fillText('Accept', 90, 122);
  ctx.textAlign = 'start';
}

const SCREENS = { chat: chatScreen, group: chatScreen, call: callScreen, speaker: callScreen, dial: dialScreen, lock: lockScreen, photo: photoScreen };
export function screen(ctx, t, s, p, clock, local, story) {
  const draw = SCREENS[s.kind];
  phoneCountry = countryOf(story.country);
  if (draw) phoneFrame(ctx, t, (c) => draw(c, s, p, clock, local, story));
}

// ---------------------------------------------------------------- cards over the picture
function paper(ctx, x, y, w, h, rot = -0.02) {
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot); ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = '#00000066'; ctx.fillRect(8, 10, w, h);
  ctx.fillStyle = '#efe6cf'; ctx.fillRect(0, 0, w, h);
  for (let ly = 60; ly < h; ly += 44) box(ctx, '#9ab3d044', 10, ly, w - 20, 2);
  box(ctx, '#d0555544', 50, 0, 2, h);
}
function rule(ctx, c, local) {
  const pop = Math.min(1, local / 0.18);
  ctx.save();
  ctx.globalAlpha = pop;
  paper(ctx, 70, 300, 580, 330, -0.025);
  ctx.font = '58px Anton, sans-serif'; ctx.fillStyle = '#9a1a1a';
  ctx.fillText(c.last ? 'THE LAST RULE' : `RULE ${String(c.n ?? 1).padStart(2, '0')}`, 70, 84);
  ctx.font = 'italic bold 36px Georgia, serif'; ctx.fillStyle = '#1a1a3a';
  wrap(ctx, c.text ?? '', 450).slice(0, 4).forEach((r, i) => ctx.fillText(r, 70, 150 + i * 44));
  if (c.crossed) line(ctx, '#9a1a1a', 6, [[60, 140], [520, 140 + 44 * (wrap(ctx, c.text ?? '', 450).length - 1)]]);
  ctx.restore();
}
function choice(ctx, c, local, accent) {
  const pop = Math.min(1, local / 0.2);
  ctx.save();
  ctx.globalAlpha = pop;
  box(ctx, '#05080ccc', 0, 330, width, 330);
  ctx.textAlign = 'center';
  ctx.font = '40px Anton, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(c.q ?? 'WHAT DO YOU DO?', 360, 390);
  [['A', c.a, 190], ['B', c.b, 530]].forEach(([k, txt, x]) => {
    const picked = c.pick === k && local > (c.pickAt ?? 1.2);
    ctx.fillStyle = picked ? accent : '#1a222c'; ctx.beginPath(); ctx.roundRect(x - 140, 420, 280, 200, 20); ctx.fill();
    ctx.strokeStyle = picked ? '#ffffff' : accent; ctx.lineWidth = 4; ctx.stroke();
    ctx.font = '56px Anton, sans-serif'; ctx.fillStyle = picked ? '#0a0f15' : accent; ctx.fillText(k, x, 484);
    ctx.font = '30px Anton, sans-serif'; ctx.fillStyle = picked ? '#0a0f15' : '#ffffff';
    wrap(ctx, String(txt ?? '').toUpperCase(), 250).slice(0, 2).forEach((r, i) => ctx.fillText(r, x, 540 + i * 36));
  });
  ctx.font = '40px Anton, sans-serif'; ctx.fillStyle = '#ffffff'; ctx.fillText('OR', 360, 535);
  ctx.textAlign = 'start';
  ctx.restore();
}
function taps(ctx, c, p, accent) {
  const n = Math.max(1, Math.min(12, c.of ?? c.n ?? 3));
  const done = Math.min(n, c.n != null && c.of ? Math.round(c.n * Math.min(1, p * 1.3)) : Math.ceil(p * n));
  ctx.save();
  box(ctx, '#05080cc0', 110, 250, 500, 150);
  ctx.textAlign = 'center';
  ctx.font = '34px Anton, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(String(c.label ?? 'KNOCKS').toUpperCase() + `  ${done}/${n}`, 360, 300);
  for (let i = 0; i < n; i++) {
    const x = 360 + (i - (n - 1) / 2) * 40;
    oval(ctx, i < done ? accent : '#ffffff33', x, 352, 13, 13);
  }
  ctx.textAlign = 'start';
  ctx.restore();
}
function countdown(ctx, c, p, local) {
  const from = c.from ?? 10;
  const v = Math.max(0, Math.ceil(from * (1 - p)));
  const k = (local * from / Math.max(0.1, c.span ?? 1)) % 1;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.9;
  ctx.font = `${Math.round(260 - k * 40)}px Anton, sans-serif`;
  ctx.lineWidth = 14; ctx.strokeStyle = '#05080c'; ctx.strokeText(String(v), 360, 620);
  ctx.fillStyle = v <= 3 ? '#ff3b3b' : '#ffffff'; ctx.fillText(String(v), 360, 620);
  if (c.label) { ctx.font = '36px Anton, sans-serif'; ctx.fillStyle = '#ffd0c4'; ctx.fillText(String(c.label).toUpperCase(), 360, 690); }
  ctx.textAlign = 'start';
  ctx.restore();
}
function flashback(ctx, c, local) {
  // the picture goes old: sepia wash, grain, a tag
  ctx.save();
  ctx.globalCompositeOperation = 'color';
  box(ctx, '#8a6a3a', 0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 140; i++) box(ctx, `rgba(255,240,210,${0.08})`, (i * 997 + Math.floor(local * 12) * 131) % width, (i * 613 + Math.floor(local * 12) * 71) % height, 2, 2);
  ctx.fillStyle = '#05080cd0'; ctx.beginPath(); ctx.roundRect(CX - 170, 290, 340, 52, 10); ctx.fill();
  ctx.textAlign = 'center'; ctx.font = '32px Anton, sans-serif'; ctx.fillStyle = '#f3dcae';
  ctx.fillText(String(c.text ?? 'EARLIER THAT NIGHT').toUpperCase(), CX, 328);
  ctx.textAlign = 'start';
  ctx.restore();
}
function news(ctx, c, local) {
  const pop = Math.min(1, local / 0.25);
  ctx.save();
  ctx.translate(360, 560); ctx.rotate(-0.04 + (1 - pop) * 0.3); ctx.scale(0.6 + pop * 0.4, 0.6 + pop * 0.4);
  ctx.fillStyle = '#00000088'; ctx.fillRect(-282, -282, 580, 600);
  ctx.fillStyle = '#e9e4d6'; ctx.fillRect(-290, -290, 580, 600);
  ctx.textAlign = 'center';
  ctx.font = 'bold 38px Georgia, serif'; ctx.fillStyle = '#1a1a1a'; ctx.fillText(c.paper ?? 'The Evening Post', 0, -240);
  box(ctx, '#1a1a1a', -260, -224, 520, 3); box(ctx, '#1a1a1a', -260, -216, 520, 1);
  ctx.font = '50px Anton, sans-serif';
  wrap(ctx, String(c.head ?? '').toUpperCase(), 500).slice(0, 3).forEach((r, i) => ctx.fillText(r, 0, -150 + i * 58));
  ctx.textAlign = 'start';
  ctx.font = 'italic 22px Georgia, serif'; ctx.fillStyle = '#333';
  wrap(ctx, c.sub ?? '', 300).slice(0, 6).forEach((r, i) => ctx.fillText(r, -250, 40 + i * 30));
  ctx.fillStyle = '#8a8478'; ctx.fillRect(70, 20, 190, 220);
  oval(ctx, '#5a564e', 165, 90, 40, 46); shape(ctx, '#5a564e', [[95, 240], [110, 160], [220, 160], [235, 240]]);
  for (let i = 0; i < 5; i++) box(ctx, '#bdb7a8', -250, 230 + i * 14, 300, 5);
  ctx.restore();
}
function map(ctx, c, p, accent) {
  ctx.save();
  box(ctx, '#05080cd8', 60, 260, 600, 520);
  ctx.fillStyle = '#1c2430'; ctx.fillRect(80, 280, 560, 480);
  for (let i = 0; i < 9; i++) { box(ctx, '#2c3646', 80, 300 + i * 54, 560, 10); box(ctx, '#2c3646', 100 + i * 64, 280, 10, 480); }
  shape(ctx, '#1d3a2a', [[420, 300], [600, 320], [620, 460], [470, 430]]);
  const route = [[150, 700], [150, 560], [330, 560], [330, 420], [540, 420], [540, 340]];
  const segs = route.slice(1).map((b, i) => Math.hypot(b[0] - route[i][0], b[1] - route[i][1]));
  const total = segs.reduce((a, b) => a + b, 0);
  let left = total * Math.min(1, p * 1.2);
  const pts = [route[0]];
  for (let i = 0; i < segs.length && left > 0; i++) {
    const k = Math.min(1, left / segs[i]);
    pts.push([route[i][0] + (route[i + 1][0] - route[i][0]) * k, route[i][1] + (route[i + 1][1] - route[i][1]) * k]);
    left -= segs[i];
  }
  line(ctx, accent, 8, pts);
  const [hx, hy] = pts[pts.length - 1];
  oval(ctx, '#ffffff', hx, hy, 12, 12); oval(ctx, '#2f6fe0', hx, hy, 8, 8);
  oval(ctx, '#ff3b3b', 540, 330, 14, 14);
  ctx.font = 'bold 20px sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(String(c.from ?? 'YOU').toUpperCase(), 100, 740);
  ctx.textAlign = 'right'; ctx.fillText(String(c.to ?? '').toUpperCase(), 620, 312);
  if (c.label) { ctx.textAlign = 'center'; ctx.font = '34px Anton, sans-serif'; ctx.fillText(String(c.label).toUpperCase(), 360, 820); }
  ctx.textAlign = 'start';
  ctx.restore();
}
export function panel(ctx, c, p, local, story) {
  const accent = moodOf(story).accent;
  if (c.kind === 'flashback') return flashback(ctx, c, local);
  safely(ctx, 0.75, 520, () => ({ rule: () => rule(ctx, c, local), choice: () => choice(ctx, c, local, accent), taps: () => taps(ctx, c, p, accent),
    countdown: () => countdown(ctx, c, p, local), news: () => news(ctx, c, local),
    map: () => map(ctx, c, p, accent) })[c.kind]?.());
}

// ---------------------------------------------------------------- the end card: TO BE CONTINUED + a question
export function endCard2(ctx, local, card, story) {
  box(ctx, '#05070b', 0, 0, width, height);
  safely(ctx, 0.82, 600, () => endWords(ctx, local, card, story));
}
function endWords(ctx, local, card, story) {
  const accent = moodOf(story).accent;
  glow(ctx, 360, 560, 440, '#7a1a2a55');
  const last = /THE END/.test(card.sub ?? '');
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px Consolas, monospace'; ctx.fillStyle = '#ffd0c4';
  ctx.fillText(`${SERIES} · STORY #${String(story.storyNo ?? 1).padStart(3, '0')}`, 360, 380);
  const pop = Math.min(1, local / 0.2);
  ctx.save();
  ctx.translate(360, 520); ctx.scale(0.85 + pop * 0.15, 0.85 + pop * 0.15);
  let size = 110;
  ctx.font = `${size}px Anton, sans-serif`;
  while (ctx.measureText(card.title).width > 640) ctx.font = `${--size}px Anton, sans-serif`;
  ctx.lineWidth = 10; ctx.strokeStyle = '#2a0508'; ctx.strokeText(card.title, 0, 0);
  ctx.fillStyle = '#ff3b3b'; ctx.fillText(card.title, 0, 0);
  ctx.restore();
  const dots = '.'.repeat(1 + (Math.floor(local * 3) % 3));
  ctx.font = '62px Anton, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(last ? 'THE END' : `TO BE CONTINUED${dots}`, 360, 640);
  if (card.question) {
    ctx.font = 'bold 30px sans-serif'; ctx.fillStyle = accent;
    wrap(ctx, card.question, 600).slice(0, 2).forEach((r, i) => ctx.fillText(r, 360, 720 + i * 40));
  }
  if (card.cta) {
    ctx.font = '34px Anton, sans-serif';
    ctx.fillStyle = Math.floor(local * 2) % 2 ? '#ffffff' : '#ff9a80';
    ctx.fillText(card.cta, 360, 860);
  }
  ctx.textAlign = 'start';
}
