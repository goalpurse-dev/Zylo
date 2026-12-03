// THE VILLAIN'S ACTION LIBRARY (owner 2026-12-03: "character actions vary, and can do new things when the script asks").
// Any action works in any set. Every action takes the same settings:
//   x, y     where his feet (or the anchor) are on the 720x1280 set
//   size     distance to camera (1 = a man filling about a third of the frame, 0.3 = far away, 2.5 = right in your face)
//   side     -1 = from / facing the left, 1 = from / facing the right
//   speed    1 = normal; 2 = twice as fast
//   light    0..1 how lit he is (0.25 = barely there in the dark)
//   from, to the part of the shot it plays in (0..1); before `from` he is at the start pose, after `to` the end pose
// plus a few action-specific ones (edge, cover, rect, steps). His look comes from the story (story.villain).
import { box, figure, glow, line, oval, shape, hash } from './paint.js';
import { drawBust, drawPerson } from './characters.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); };
const lerp = (a, b, k) => a + (b - a) * k;

/** a face only (for close actions): stare eyes and the grin, in the villain's skin */
function face(ctx, x, y, s, look, { tilt = 0, fog = 0 } = {}) {
  if (look.villain) {
    const sb = s * 0.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    drawBust(ctx, 0, 120 * sb * 1.4, sb, look, { expr: 'calm', t: 1 });
    if (fog) oval(ctx, `rgba(230, 240, 255, ${0.35 * fog})`, 0, 60 * s, 60 * s, 30 * s);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  if (look.look === 'hood') shape(ctx, '#11161d', [[-70, 3], [-65, -46], [-35, -80], [5, -91], [43, -78], [66, -51], [72, 10], [50, 67], [16, 86], [-36, 75], [-58, 52]]);
  shape(ctx, look.skin, [[-46, -44], [-20, -62], [18, -63], [40, -46], [46, -6], [38, 40], [14, 60], [-14, 58], [-40, 38], [-48, 6]]);
  if (look.look === 'hair') shape(ctx, look.hair ?? '#2a1d16', [[-50, -10], [-48, -48], [-20, -72], [22, -72], [48, -48], [48, -10], [36, -40], [-30, -44]]);
  if (look.look === 'hat') { box(ctx, '#15181d', -66, -56, 132, 12); shape(ctx, '#15181d', [[-42, -54], [-36, -100], [36, -100], [42, -54]]); }
  if (!look.faceless) {
    for (const [ex, ey] of [[-22, -14], [20, -16]]) {
      oval(ctx, '#1d1218', ex, ey, 16, 13);
      oval(ctx, '#f4ecdc', ex, ey, 12.5, 10);
      oval(ctx, '#a51f27', ex + 1, ey, 4.4, 4.4);
      oval(ctx, '#050507', ex + 1, ey, 2, 2);
    }
    shape(ctx, '#170c11', [[-32, 22], [-18, 30], [0, 32], [20, 27], [34, 16], [28, 34], [10, 46], [-10, 46], [-27, 36]]);
    shape(ctx, '#ede1c8', [[-28, 25], [-18, 31], [0, 33], [20, 28], [30, 20], [27, 29], [0, 37], [-23, 33]]);
  }
  if (fog) oval(ctx, `rgba(230, 240, 255, ${0.35 * fog})`, 0, 40, 40 + fog * 20, 22 + fog * 10);
  ctx.restore();
}

function hand(ctx, x, y, s, angle, skin, curl = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(s, s);
  shape(ctx, skin, [[-18, -14], [16, -16], [22, 14], [-16, 18]]);
  for (let i = 0; i < 4; i++) line(ctx, skin, 7, [[14, -12 + i * 8], [30 + i * 2 - curl * 10, -14 + i * 9 + curl * 8], [38 - curl * 16, -12 + i * 9 + curl * 14]]);
  line(ctx, skin, 7, [[-6, 16], [6, 28]]);
  ctx.restore();
}

/** the actions: draw(ctx, a, k, look, local) with a = settings, k = progress 0..1 (eased per action), local = seconds */
export const ACTIONS = {
  stand: { about: 'stands completely still, staring', draw(ctx, a, k, look, local) {
    figure(ctx, a.x, a.y, a.size, { ...look, stare: 1, tilt: Math.sin(local * 0.6) * 0.03 });
  } },
  walkToward: { about: 'walks slowly toward the camera, growing closer', draw(ctx, a, k, look, local) {
    const s = lerp(a.size, a.size * (a.grow ?? 2.4), ease(k));
    const y = lerp(a.y, a.y + (a.drop ?? 260), ease(k));
    figure(ctx, a.x, y, s, { ...look, stare: 1, stride: Math.sin(local * 5 * a.speed) * 0.6 });
  } },
  walkAcross: { about: 'walks across the frame, not looking at you', draw(ctx, a, k, look, local) {
    const x = lerp(a.side > 0 ? -120 : 840, a.side > 0 ? 840 : -120, k);
    figure(ctx, x, a.y, a.size, { ...look, stare: 0, stride: Math.sin(local * 6 * a.speed) * 0.7 });
  } },
  runPast: { about: 'runs past a doorway in a blur', draw(ctx, a, k, look, local) {
    const x = lerp(a.side > 0 ? -160 : 880, a.side > 0 ? 880 : -160, k);
    for (let g = 3; g >= 0; g--) {
      ctx.save();
      ctx.globalAlpha = g === 0 ? 1 : 0.18;
      figure(ctx, x - a.side * g * 34, a.y, a.size, { ...look, stride: Math.sin(local * 14) * 1, tilt: a.side * 0.15 });
      ctx.restore();
    }
  } },
  headTilt: { about: 'stands still while his head tilts too far to one side', draw(ctx, a, k, look) {
    figure(ctx, a.x, a.y, a.size, { ...look, stare: 1, tilt: a.side * 0.7 * ease(k) });
  } },
  peekDoor: { about: 'peeks round the edge of a door or wall: half a face and a hand', draw(ctx, a, k, look) {
    const edge = a.edge ?? a.x;
    ctx.save();
    ctx.beginPath();
    if (a.side > 0) ctx.rect(edge, 0, 720 - edge, 1280); else ctx.rect(0, 0, edge, 1280);
    ctx.clip();
    const out = 80 * a.size * ease(k);
    figure(ctx, edge + a.side * (90 * a.size - out), a.y, a.size, { ...look, stare: 1, tilt: -a.side * 0.25 });
    ctx.restore();
    hand(ctx, edge + a.side * 6, a.y - 260 * a.size, a.size * 1.1, a.side > 0 ? Math.PI : 0, look.skin, 1 - ease(k));
  } },
  fingersEdge: { about: 'long fingers curl round the edge of a door, bed or wall', draw(ctx, a, k, look) {
    for (let i = 0; i < 4; i++) {
      const g = ease(k * 1.4 - i * 0.12);
      oval(ctx, look.skin, (a.edge ?? a.x) + a.side * (4 + g * 14), a.y + i * 26 * a.size, 13 * a.size * (0.4 + g * 0.6), 9 * a.size);
    }
  } },
  crawl: { about: 'crawls on all fours across the floor toward you', draw(ctx, a, k, look, local) {
    const x = lerp(a.x, a.x + a.side * (a.distance ?? 260), ease(k));
    const s = a.size;
    const step = Math.sin(local * 6 * a.speed);
    ctx.save();
    ctx.translate(x, a.y);
    ctx.scale(a.side * s, s);
    oval(ctx, look.coat, 0, -60, 90, 34);
    for (const [lx, ph] of [[-60, 0], [-40, 1], [50, 1], [70, 0]]) line(ctx, look.coat, 18, [[lx, -50], [lx + (ph ? step : -step) * 16, -14], [lx + 10 + (ph ? step : -step) * 22, 0]]);
    ctx.restore();
    face(ctx, x + a.side * 100 * s, a.y - 80 * s, 0.85 * s, look, { tilt: a.side * 0.4 });
  } },
  ceilingCrawl: { about: 'crawls upside down across the ceiling', draw(ctx, a, k, look, local) {
    const x = lerp(a.x, a.x + a.side * (a.distance ?? 300), ease(k));
    const s = a.size;
    const step = Math.sin(local * 5 * a.speed);
    ctx.save();
    ctx.translate(x, a.y);
    ctx.scale(a.side * s, -s);
    oval(ctx, look.coat, 0, -60, 90, 34);
    for (const [lx, ph] of [[-60, 0], [-40, 1], [50, 1], [70, 0]]) line(ctx, look.coat, 18, [[lx, -50], [lx + (ph ? step : -step) * 16, -14], [lx + 10, 0]]);
    ctx.restore();
    face(ctx, x + a.side * 100 * s, a.y + 80 * s, 0.85 * s, look, { tilt: Math.PI + a.side * 0.3 });
  } },
  reachUnder: { about: 'a hand and arm reach out from under something toward you', draw(ctx, a, k, look) {
    const len = 260 * a.size * ease(k);
    const x0 = a.edge ?? a.x;
    line(ctx, look.coat, 34 * a.size, [[x0, a.y], [x0 + a.side * len * 0.8, a.y + 10]]);
    hand(ctx, x0 + a.side * len, a.y + 8, 1.4 * a.size, a.side > 0 ? 0 : Math.PI, look.skin, 0.3 + Math.sin(k * 9) * 0.2);
  } },
  standAtBedEnd: { about: 'stands at the end of the bed, very still, watching', draw(ctx, a, k, look, local) {
    figure(ctx, a.x, a.y, a.size, { ...look, stare: 1, tilt: Math.sin(local * 0.4) * 0.05 });
    // the bed end in front of his legs
    box(ctx, '#1c1824', a.x - 200 * a.size, a.y - 150 * a.size, 400 * a.size, 150 * a.size);
  } },
  sitChair: { about: 'sits in a chair facing you, then turns his head', draw(ctx, a, k, look) {
    const s = a.size;
    box(ctx, '#2a2018', a.x - 90 * s, a.y - 230 * s, 180 * s, 20 * s);
    box(ctx, '#2a2018', a.x - 90 * s, a.y - 420 * s, 20 * s, 210 * s);
    box(ctx, '#2a2018', a.x + 70 * s, a.y - 420 * s, 20 * s, 210 * s);
    for (const lx of [-80, 70]) box(ctx, '#2a2018', a.x + lx * s, a.y - 210 * s, 12 * s, 210 * s);
    figure(ctx, a.x, a.y, s, { ...look, crouch: 0.85, stare: 1, tilt: a.side * 0.4 * ease(k) });
  } },
  flashReveal: { about: 'stands in the dark: only visible in the flashes', draw(ctx, a, k, look, local) {
    const flash = hash(Math.floor(local * (6 * a.speed))) > 0.72;
    if (flash) {
      box(ctx, 'rgba(255, 255, 255, 0.22)', 0, 0, 720, 1280);
      figure(ctx, a.x, a.y, a.size, { ...look, stare: 1 });
    } else {
      oval(ctx, '#f4ecdc', a.x - 9 * a.size, a.y - 360 * a.size, 3 * a.size, 2 * a.size);
      oval(ctx, '#f4ecdc', a.x + 9 * a.size, a.y - 361 * a.size, 3 * a.size, 2 * a.size);
    }
  } },
  inReflection: { about: 'appears behind you, only in a reflection (a mirror, a window, a black screen)', draw(ctx, a, k, look) {
    const r = a.rect ?? [100, 200, 520, 700];
    ctx.save();
    ctx.beginPath();
    ctx.rect(...r);
    ctx.clip();
    ctx.globalAlpha = 0.5 * ease(k);
    // (owner 2026-12-03: the picture shows the line) his head is IN the glass: a figure placed so low that the head
    // would fall in the lower half of the reflection (or under it) is raised until the head is near its top
    const tall = 400 * a.size;
    const y = a.y - tall > r[1] + r[3] * 0.5 ? r[1] + r[3] * 0.2 + tall : a.y;
    figure(ctx, a.x, y, a.size, { ...look, stare: 1, tilt: -0.1 });
    ctx.globalAlpha = 0.18;
    box(ctx, '#7aa0ff', r[0], r[1], r[2], r[3]);
    ctx.restore();
  } },
  duckOut: { about: 'is there, then ducks down out of sight', draw(ctx, a, k, look) {
    const cover = a.cover ?? a.y - 200 * a.size;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 720, cover);
    ctx.clip();
    figure(ctx, a.x, a.y + 420 * a.size * ease(k * 1.6), a.size, { ...look, stare: 1 });
    ctx.restore();
  } },
  riseUp: { about: 'rises slowly from behind something: the top of the head, the eyes, then all of him', draw(ctx, a, k, look) {
    const cover = a.cover ?? a.y - 200 * a.size;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 720, cover);
    ctx.clip();
    figure(ctx, a.x, a.y + 420 * a.size * (1 - ease(k)), a.size, { ...look, stare: 1 });
    ctx.restore();
  } },
  eyesInDark: { about: 'only his eyes, in the dark, blinking', draw(ctx, a, k, look, local) {
    const blink = (local * a.speed) % 3 > 2.85;
    if (blink) return;
    for (const dx of [-14, 14]) { oval(ctx, '#f4ecdc', a.x + dx * a.size, a.y, 7 * a.size, 4 * a.size); oval(ctx, '#a51f27', a.x + dx * a.size, a.y, 2.5 * a.size, 2.5 * a.size); }
    glow(ctx, a.x, a.y, 40 * a.size, 'rgba(255, 60, 60, 0.12)');
  } },
  knockWindow: { about: 'knocks on the glass with one knuckle, face close behind it', draw(ctx, a, k, look, local) {
    face(ctx, a.x, a.y, a.size, look, { fog: 0.5 + 0.5 * Math.sin(local * 2) });
    const hit = Math.abs(Math.sin(local * Math.PI * 1.6 * a.speed));
    hand(ctx, a.x + a.side * 90 * a.size, a.y - 30 * a.size - hit * 20 * a.size, 1.3 * a.size, -Math.PI / 2, look.skin, 1);
  } },
  faceAtGlass: { about: 'presses his face against the glass, breath fogging it', draw(ctx, a, k, look, local) {
    face(ctx, a.x, a.y, a.size * lerp(0.9, 1.1, ease(k)), look, { fog: 0.6 + 0.4 * Math.sin(local * 2.2) });
  } },
  standFar: { about: 'a small still figure far away, at the edge of the light', draw(ctx, a, k, look) {
    figure(ctx, a.x, a.y, a.size * 0.35, { ...look, stare: 0 });
  } },
  wave: { about: 'waves at you slowly', draw(ctx, a, k, look, local) {
    figure(ctx, a.x, a.y, a.size, { ...look, stare: 1, reach: 0.9 + Math.sin(local * 3 * a.speed) * 0.25 });
  } },
  shadowPass: { about: 'his shadow slides across the wall', draw(ctx, a, k) {
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(lerp(a.side > 0 ? -200 : 920, a.side > 0 ? 920 : -200, k), a.y);
    ctx.transform(1, 0, -0.5, 1, 0, 0);
    shape(ctx, '#050406', [[-40, 0], [40, 0], [50, -320 * a.size], [30, -370 * a.size], [0, -400 * a.size], [-30, -370 * a.size], [-50, -320 * a.size]]);
    ctx.restore();
  } },
  jerkyApproach: { about: 'gets closer in jumps, only when you blink (the lights flicker)', draw(ctx, a, k, look) {
    const steps = a.steps ?? 4;
    const j = Math.floor(k * steps) / steps;
    figure(ctx, a.x, lerp(a.y, a.y + (a.drop ?? 300), j), lerp(a.size, a.size * (a.grow ?? 2.6), j), { ...look, stare: 1, tilt: (hash(j * 10) - 0.5) * 0.3 });
  } },
  behindShoulder: { about: 'his face slides in right behind your shoulder, at the edge of the frame', draw(ctx, a, k, look) {
    const x = a.side > 0 ? lerp(820, 600, ease(k)) : lerp(-100, 120, ease(k));
    face(ctx, x, a.y, a.size * 2.4, look, { tilt: -a.side * 0.15 });
  } },
  bust: { about: 'a big close-up of a person’s face and shoulders (who: HERO, a side character or VILLAIN; expr: calm, scared, crying, sweating, shut, shocked, smile, whisper)', draw(ctx, a, k, look, local) {
    // (owner 2026-12-03, TikTok) an upright face close-up stays inside the safe zone: chin above the captions (y 850),
    // at most 1.05 big, clear of the left 80 / right 160 px
    const upright = Math.abs(a.tilt ?? 0) < 0.3;
    const size = upright ? Math.min(a.size, 1.05) : a.size;
    const half = 150 * size;
    const x = upright ? Math.max(54 + half, Math.min(612 - half, a.x)) : a.x;
    const y = upright ? Math.min(a.y, 850) : a.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a.tilt ?? 0);
    drawBust(ctx, 0, 0, size, look, { expr: a.expr ?? 'calm', t: local, turn: a.side < 0 ? -0.3 : 0 });
    ctx.restore();
  } },
  person: { about: 'a whole person standing (who, expr); walks if speed > 0', draw(ctx, a, k, look, local) {
    const x = a.walk ? lerp(a.x, a.x + a.side * a.walk, ease(k)) : a.x;
    drawPerson(ctx, x, a.y, a.size, look, { expr: a.expr ?? 'calm', t: local, stride: a.walk ? Math.sin(local * 6 * a.speed) * 0.6 : 0, reach: a.reach ?? 0 });
  } },
  hangDown: { about: 'hangs upside down from the ceiling, face level with yours', draw(ctx, a, k, look) {
    const drop = lerp(-300, a.y, ease(k));
    line(ctx, look.coat, 40 * a.size, [[a.x, 0], [a.x, drop - 70 * a.size]]);
    face(ctx, a.x, drop, a.size * 1.3, look, { tilt: Math.PI });
  } },
};

export const ACTION_NAMES = Object.freeze(Object.keys(ACTIONS));
const DEFAULTS = { x: 360, y: 1100, size: 1, side: 1, speed: 1, light: 1, from: 0, to: 1 };

// the closest existing action for one the writer wanted but the library lacks (owner: "use the closest one AND log
// what it wanted"); key words first, then a safe default
const NEAREST = [
  [/peek|lean|around|round/, 'peekDoor'], [/finger|grip|edge/, 'fingersEdge'], [/crawl|all fours|scuttl/, 'crawl'],
  [/ceiling|upside/, 'ceilingCrawl'], [/hang|drop down/, 'hangDown'], [/reach|grab|arm/, 'reachUnder'],
  [/sit|chair|seat/, 'sitChair'], [/run|sprint|dash|rush/, 'runPast'], [/flash|lightning|strobe|blink of/, 'flashReveal'],
  [/mirror|reflect|screen|glass behind/, 'inReflection'], [/duck|hide|vanish|disappear/, 'duckOut'], [/rise|emerge|stand up|appear from/, 'riseUp'],
  [/eye/, 'eyesInDark'], [/knock|tap|bang/, 'knockWindow'], [/press|face against|breath/, 'faceAtGlass'], [/far|distant|end of the/, 'standFar'],
  [/wave|beckon/, 'wave'], [/shadow/, 'shadowPass'], [/jerk|flicker|teleport|jump/, 'jerkyApproach'], [/shoulder|behind you|whisper/, 'behindShoulder'],
  [/tilt|head/, 'headTilt'], [/bed/, 'standAtBedEnd'], [/across|pass|cross/, 'walkAcross'], [/walk|approach|toward|closer|step/, 'walkToward'],
];
export function nearestAction(wanted) {
  const w = String(wanted ?? '').toLowerCase();
  if (ACTIONS[wanted]) return { name: wanted, exact: true };
  for (const [re, name] of NEAREST) if (re.test(w)) return { name, exact: false };
  return { name: 'stand', exact: false };
}

/** clean one action from a script: known name (or the closest, remembered as a wish), settings in range */
export function cleanAction(raw, wishes = []) {
  const { name, exact } = nearestAction(raw?.a);
  if (!exact) wishes.push({ wanted: String(raw?.a ?? '').slice(0, 60), used: name, why: String(raw?.why ?? '').slice(0, 120) });
  const n = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);
  const out = {
    a: name, x: n(raw?.x, -100, 820, DEFAULTS.x), y: n(raw?.y, -200, 1400, DEFAULTS.y), size: n(raw?.size, 0.15, 3.5, DEFAULTS.size),
    side: Number(raw?.side) < 0 ? -1 : 1, speed: n(raw?.speed, 0.3, 3, 1), light: n(raw?.light, 0.08, 1, 1),
    from: n(raw?.from, 0, 1, 0), to: n(raw?.to, 0, 1, 1),
  };
  for (const k of ['edge', 'cover', 'grow', 'drop', 'distance', 'steps', 'walk', 'reach', 'tilt']) if (raw?.[k] != null) out[k] = n(raw[k], -200, 1400, undefined);
  if (raw?.who) out.who = String(raw.who).toUpperCase().slice(0, 18);
  if (['calm', 'scared', 'crying', 'sweating', 'shut', 'shocked', 'smile', 'whisper'].includes(raw?.expr)) out.expr = raw.expr;
  if (Array.isArray(raw?.rect) && raw.rect.length === 4) out.rect = raw.rect.map((v) => n(v, 0, 1280, 0));
  if (out.to <= out.from) out.to = Math.min(1, out.from + 0.5);
  return out;
}

let layer = null;
// (owner 2026-12-03, TikTok) actions that are meant to touch an edge (from the ceiling, under things, a blur, a shadow);
// every other one reports the top of what it drew, so the camera can keep his head under the clock (story-page.js)
const EDGE_ACTIONS = new Set(['ceilingCrawl', 'hangDown', 'shadowPass', 'fingersEdge', 'reachUnder', 'runPast', 'bust']);
/** the first row (0-1279) with anything drawn on the layer, or null */
function topRow(lc) {
  const d = lc.getImageData(0, 0, 720, 1280).data;
  for (let y = 0; y < 1280; y += 2) for (let i = y * 2880 + 3, e = i + 2880; i < e; i += 8) if (d[i] > 10) return y;
  return null;
}
/** draw a shot's actions onto the set (before the camera crop), each lit by its own `light`; returns the top (set y) of
 *  the figures drawn, or null */
export function drawActions(ctx, acts = [], look, local, duration, { nv = false, cast = {} } = {}) {
  if (!acts.length) return null;
  if (!layer) { layer = document.createElement('canvas'); layer.width = 720; layer.height = 1280; }
  const lc = layer.getContext('2d', { willReadFrequently: true });
  let top = null;
  const p = local / Math.max(0.01, duration);
  for (const raw of acts) {
    const a = { ...DEFAULTS, ...raw };
    const k = clamp01((p - a.from) / Math.max(0.01, a.to - a.from));
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, 720, 1280);
    // who: the villain by default; HERO or a side character from the story's cast
    const who = a.who && a.who !== 'VILLAIN' ? cast[a.who] ?? look : look;
    ACTIONS[a.a]?.draw(lc, a, k, who.villain && a.a !== 'bust' && a.a !== 'person' ? { ...who, t: local } : who, local);
    ctx.save();
    // on a night-vision camera he is green like everything else on it
    ctx.filter = nv ? `grayscale(1) sepia(1) hue-rotate(65deg) saturate(0.7) brightness(${a.light * 1.1})` : `brightness(${a.light})`;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
    if (!EDGE_ACTIONS.has(a.a) && a.light > 0.05) { const y = topRow(lc); if (y != null) top = top == null ? y : Math.min(top, y); }
  }
  return top;
}
