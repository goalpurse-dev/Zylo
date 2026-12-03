// THE SCRIPT CHECK (owner 2026-12-03): every AI-written episode is cleaned to what the engine can draw before it renders.
// Small things are FIXED here (unknown keys dropped, numbers clamped, unknown places swapped, end cards forced, a missing
// PREVIOUSLY hook added); big things are PROBLEMS that go back to the writer once (too short, no villain line, too
// close to an earlier video...). Unknown villain actions become the closest one and are kept as WISHES for the owner.
import { SET_MENU, setsFor, PLACE_AREAS } from '../set-menu.js';
import { checkWhereabouts, MOVE_HOWS } from './whereabouts.mjs';

const AREAS = new Set(Object.values(PLACE_AREAS).flatMap((p) => [...p.area, ...p.shows]));
import { cleanAction } from '../actions.js';
const GLASS_ACTIONS = new Set(['faceAtGlass', 'knockWindow']);
import { ONE_SHOTS } from '../sfx.mjs';
import { HEROES, SIDES } from '../characters.js';
import { COUNTRIES } from '../overlays.js';

// look 2 (owner 2026-12-03): phone screens and cards the writer may put over a shot
const SCREEN_KINDS = ['chat', 'group', 'call', 'speaker', 'dial', 'lock', 'photo'];
const PANEL_KINDS = ['rule', 'choice', 'taps', 'countdown', 'flashback', 'news', 'map'];

export const VOICES = ['am_michael', 'am_fenrir', 'am_onyx', 'bm_george', 'bm_lewis', 'bf_emma', 'af_heart', 'af_bella', 'am_puck'];
export const BEDS = ['house', 'rain-house', 'nursery', 'car', 'train'];
export const LOOKS = ['hood', 'bald', 'hat', 'hair'];
const HEX = /^#[0-9a-f]{6}$/i;
// (owner test 2026-12-03) ONE villain per story: his build, face and hair are the story's own (the places that draw
// him themselves, like the face under the bed, match it); the writer may only change his coat colour
export const STORY_VILLAIN = {
  'window-witness': { look: 'hood', skin: '#d6d0c4' },
  'under-the-bed': { look: 'bald', skin: '#d6d0c4' },
  'doorbell-cam': { look: 'hat', skin: '#cfc8bc' },
  'baby-monitor': { look: 'hair', skin: '#d6d0c4', hair: '#2a1d16' },
  'back-seat': { look: 'bald', skin: '#d6d0c4' },
  'last-train': { look: 'hat', skin: '#cfc8bc' },
  'night-shift': { look: 'bald', skin: '#e2dccf', faceless: true },
  'grandmas-rules': { look: 'hair', skin: '#d6d0c4', hair: '#b8b4ac' },
  voicemail: { look: 'hair', skin: '#be9175', hair: '#2a1d16' },
};
const n = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);
const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const words = (s) => (s.match(/[a-z’']+/gi) ?? []).length;

function cleanOption(spec, v) {
  if (!spec) return undefined;
  if (spec.kind === 'bool') return v ? 1 : 0;
  if (spec.kind === 'range') return Array.isArray(v) ? [n(v[0], spec.lo, spec.hi, spec.lo), n(v[1], spec.lo, spec.hi, spec.lo)] : n(v, spec.lo, spec.hi, spec.lo);
  if (spec.kind === 'clock') return /^\d{2}:\d{2}$/.test(String(v)) ? String(v) : undefined;
  if (spec.kind === 'text') return str(v, spec.max) || undefined;
  if (spec.kind === 'lines') return Array.isArray(v) ? v.slice(0, spec.max).map((l) => str(l, 60)) : undefined;
  if (spec.kind === 'point') return Array.isArray(v) && v.length === 2 ? [[n(v[0], 0, 720, 360), n(v[1], 0, 1280, 700)], [n(v[0], 0, 720, 360), n(v[1], 0, 1280, 700)]] : undefined;
  return undefined;
}

// a place from another story -> the closest one this story has (a door for a door, a screen for a screen)
const KIND = [[/door|entry|peephole|cellar/i, ['backDoor', 'nurseryDoor', 'frontDoor', 'cellarDoor', 'connectingDoor', 'staffCorridor']], [/cam|feed|cctv|monitor|nursery|porch|garden|lobby|stair/i, ['porch', 'gardenCam', 'nursery', 'cctvWall', 'lobbyCam', 'stairCam']], [/phone|voicemail/i, ['bedPhone', 'voicemailPhone']], [/window|glass|street/i, ['kitchenWindow', 'gardenWindow', 'courtyardWindow', 'streetBelow', 'trainWindow']], [/bed|room|landing|hall|kitchen/i, ['bedroom', 'landing', 'grandmaKitchen', 'livingRoom', 'hallMirror']]];
function nearestPlace(set, allowed, fallbackSet) {
  for (const [re, ids] of KIND) if (re.test(set)) { const hit = ids.find((id) => allowed.includes(id)); if (hit) return hit; }
  return fallbackSet;
}

function cleanScreen(s) {
  if (!SCREEN_KINDS.includes(s?.kind)) return undefined;
  const out = { kind: s.kind };
  if (s.name) out.name = str(s.name, 20);
  if (s.sub) out.sub = str(s.sub, 20);
  if (Array.isArray(s.msgs)) out.msgs = s.msgs.slice(0, 6).map((m) => [str(m?.[0], 14) || 'me', str(m?.[1], 60)]).filter((m) => m[1]);
  if (s.villain) out.villain = str(s.villain, 14);
  if (s.date) out.date = str(s.date, 26);
  if (Array.isArray(s.notes)) out.notes = s.notes.slice(0, 3).map((m) => [str(m?.[0], 16) || 'Unknown', str(m?.[1], 50)]).filter((m) => m[1]);
  if (s.from) out.from = str(s.from, 18);
  if (s.text) out.text = str(s.text, 40);
  if ((out.kind === 'chat' || out.kind === 'group') && !out.msgs?.length) return undefined;
  return out;
}
function cleanPanel(p) {
  if (!PANEL_KINDS.includes(p?.kind)) return undefined;
  const out = { kind: p.kind };
  for (const [k, max] of [['text', 70], ['q', 30], ['a', 24], ['b', 24], ['label', 26], ['paper', 26], ['head', 50], ['sub', 140], ['from', 14], ['to', 14]]) if (p[k]) out[k] = str(p[k], max);
  if (p.n != null) out.n = n(p.n, 1, 20, 1);
  if (p.of != null) out.of = n(p.of, 1, 12, 3);
  if (p.from != null && p.kind === 'countdown') out.from = n(p.from, 1, 10, 3);
  if (p.last) out.last = true;
  if (p.crossed) out.crossed = true;
  if (p.pick === 'A' || p.pick === 'B') { out.pick = p.pick; out.pickAt = n(p.pickAt, 0.5, 4, 1.5); }
  return out;
}

function cleanShot(raw, allowed, fallbackSet, notes, wishes) {
  let set = String(raw?.set ?? '');
  if (!allowed.includes(set)) { const near = nearestPlace(set, allowed, fallbackSet); notes.push(`place "${set}" is not drawable here: used ${near}`); set = near; }
  const menu = SET_MENU[set];
  const o = {};
  for (const [k, v] of Object.entries(raw?.o ?? {})) {
    const c = cleanOption(menu.options[k], v);
    if (c !== undefined) o[k] = c;
  }
  const shot = { set, o };
  const z = raw?.zoom;
  if (Array.isArray(z)) shot.zoom = [n(z[0], 1, 4, 1), n(z[1], 1, 4, 1)];
  else if (z != null) shot.zoom = n(z, 1, 4, 1);
  if (Array.isArray(raw?.at) && raw.at.length === 2) {
    shot.at = Array.isArray(raw.at[0]) ? [[n(raw.at[0][0], 0, 720, 360), n(raw.at[0][1], 0, 1280, 640)], [n(raw.at[1][0], 0, 720, 360), n(raw.at[1][1], 0, 1280, 640)]] : [n(raw.at[0], 0, 720, 360), n(raw.at[1], 0, 1280, 640)];
  }
  if (Array.isArray(raw?.act)) shot.act = raw.act.slice(0, 2).map((a) => cleanAction(a, wishes));
  // (owner 2026-12-03: the picture shows the line) a face at the glass goes ON the glass: the set's window/face spot
  const glass = [menu.spots?.window, menu.spots?.face, menu.spots?.glass].find((p) => Array.isArray(p) && typeof p[0] === 'number');
  for (const a of shot.act ?? []) {
    if (glass && GLASS_ACTIONS.has(a.a) && Math.hypot(a.x - glass[0], a.y - glass[1]) > 150) { a.x = glass[0]; a.y = glass[1]; notes.push(`${set}: ${a.a} moved onto the glass`); }
  }
  // one villain on screen: with actions, the place's own built-in figure stays hidden
  if (shot.act?.length && shot.o.threat) { shot.o.threat = 0; notes.push(`${set}: built-in figure hidden (the actions draw him)`); }
  if (raw?.feed) shot.feed = str(raw.feed, 34);
  if (raw?.phone?.title) shot.phone = { title: str(raw.phone.title, 24), status: str(raw.phone.status, 70) };
  if (raw?.notify?.from) shot.notify = { from: str(raw.notify.from, 24), text: str(raw.notify.text, 70) };
  if (raw?.glitch) shot.glitch = raw.glitch === true ? true : n(raw.glitch, 0.1, 0.4, 0.3);
  if (raw?.sting) shot.sting = raw.sting === true ? true : n(raw.sting, 0.1, 0.4, 0.3);
  if (raw?.shake) shot.shake = n(raw.shake, 1, 8, 3);
  if (raw?.buzz) shot.buzz = true;
  if (raw?.w) shot.w = n(raw.w, 0.5, 2, 1);
  const screen = cleanScreen(raw?.screen);
  if (screen) shot.screen = screen;
  const panel = cleanPanel(raw?.panel);
  if (panel) shot.panel = panel;
  return shot;
}

function addMinutes(clock, m) {
  const [h, mm] = clock.split(':').map(Number);
  const t = (h * 60 + mm + m) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** shingles of a script's lines, for the duplicate guard */
export function fingerprint(story) {
  const text = story.beats.map((b) => b.say ?? '').join(' ').toLowerCase().replace(/[^a-z ]/g, '');
  const w = text.split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + 2 < w.length; i++) set.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return [...set];
}
export function similarity(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const x of A) if (B.has(x)) both++;
  return both / Math.min(A.size, B.size);
}

/**
 * raw = the writer's JSON. ctx = { scenario, episode, episodes, title, recent: [fingerprints] }.
 * -> { story, problems (go back to the writer), notes (fixed here), wishes (actions it wanted) }
 */
export function validateEpisode(raw, ctx) {
  const problems = [];
  const notes = [];
  const wishes = [];
  const allowed = setsFor(ctx.scenario);
  const own = allowed.filter((id) => SET_MENU[id].story === ctx.scenario);
  const fallbackSet = own[0] ?? allowed[0];

  const villainRaw = raw?.villain ?? {};
  // a later episode keeps the first one's villain exactly; otherwise the story's own villain in the writer's coat
  const villain = ctx.previousVillain ?? {
    coat: HEX.test(villainRaw.coat) ? villainRaw.coat : '#1c1a1e',
    coatShade: '#121014',
    ...(STORY_VILLAIN[ctx.scenario] ?? { look: LOOKS.includes(villainRaw.look) ? villainRaw.look : 'hood', skin: '#d6d0c4' }),
  };
  const voices = {};
  for (const [who, v] of Object.entries(raw?.voices ?? {}).slice(0, 4)) {
    const name = str(who, 18).toUpperCase();
    if (!name) continue;
    voices[name] = v?.villain ? { villain: true, ...(v.phone ? { phone: true } : {}) } : { voice: VOICES.includes(v?.voice) ? v.voice : 'bm_george', speed: n(v?.speed, 0.8, 1.2, 1), ...(v?.phone ? { phone: true } : {}) };
  }
  if (!Object.values(voices).some((v) => v.villain)) { voices['BEHIND YOU'] = { villain: true }; }

  const beats = [];
  for (const b of (Array.isArray(raw?.beats) ? raw.beats : []).slice(0, 32)) {
    const say = str(b?.say, 110);
    const speaker = b?.speaker ? str(b.speaker, 18).toUpperCase() : undefined;
    const shots = (Array.isArray(b?.shots) ? b.shots : []).slice(0, 3).map((s) => cleanShot(s, allowed, fallbackSet, notes, wishes));
    if (!shots.length) { notes.push('a beat had no shots: dropped'); continue; }
    const beat = { shots };
    if (say) beat.say = say;
    if (say && speaker) { if (voices[speaker]) beat.speaker = speaker; else notes.push(`unknown speaker ${speaker}: narrator reads it`); }
    if (b?.step?.title) beat.step = { title: str(b.step.title, 26).toUpperCase(), detail: str(b.step.detail, 60) };
    if (Array.isArray(b?.sfx)) beat.sfx = b.sfx.filter((x) => ONE_SHOTS[x?.[0]]).slice(0, 4).map(([name, at, gain]) => [name, n(at, 0, 3, 0), n(gain, 0.05, 0.8, 0.3)]);
    if (b?.min) beat.min = n(b.min, 0.6, 3, 1.2);
    if (b?.pause) beat.pause = n(b.pause, 0, 1, 0);
    if (/^\d{2}:\d{2}$/.test(String(b?.clock ?? ''))) beat.clock = String(b.clock);
    // where you and he are, and his moves (whereabouts.mjs checks them)
    if (b?.flash) beat.flash = true;
    if (b?.where && typeof b.where === 'object') {
      const w = {};
      for (const k of ['you', 'him', 'him2']) {
        const v = str(b.where[k], 24);
        if (!v) continue;
        if (AREAS.has(v) || (k !== 'you' && v === 'unknown')) w[k] = v;
        else problems.push(`beat ${beats.length + 1}: "${v}" is not an area: use one of the story's areas`);
      }
      if (Object.keys(w).length) beat.where = w;
    }
    if (b?.move && ['him', 'him2'].includes(b.move.who)) beat.move = { who: b.move.who, to: str(b.move.to, 24), how: MOVE_HOWS.includes(b.move.how) ? b.move.how : 'footsteps' };
    const key = [].concat(b?.key ?? []).map((k) => str(k, 16)).filter(Boolean).slice(0, 2);
    if (key.length) beat.key = key;
    beats.push(beat);
  }

  // the PREVIOUSLY hook: episode 2+ opens on 1-2 s of recap shots, no voice
  if (ctx.episode > 1) {
    const first = beats[0];
    const isRecap = first && !first.say && first.shots.every((s) => s.recap);
    if (!isRecap) {
      if (first && !first.say) first.shots.forEach((s) => { s.recap = true; });
      else {
        beats.unshift({ min: 1.6, shots: [{ set: fallbackSet, o: {}, zoom: 1.3, recap: true, act: [cleanAction({ a: 'stand', x: 360, y: 1000, size: 0.8, light: 0.7 }, [])] }] });
        notes.push('added the PREVIOUSLY hook');
      }
    }
    beats[0].min = n(beats[0].min, 1.2, 2, 1.6);
  }
  // the hook: the very first shot (after a recap) hits with a glitch and a sting
  const hookBeat = beats[ctx.episode > 1 ? 1 : 0];
  if (hookBeat) { hookBeat.shots[0].glitch ??= true; hookBeat.shots[0].sting ??= true; }

  // the end card: the writer can't get it wrong
  const title = str(raw?.title, 24).toUpperCase() || ctx.title || 'SCARY STORY';
  const last = ctx.episode >= ctx.episodes;
  const end = last ? { title, sub: 'THE END', cta: '…OR IS IT?' } : { title, sub: `PART ${ctx.episode + 1} →`, cta: `FOLLOW FOR PART ${ctx.episode + 1}` };
  const question = str(raw?.question, 80);
  if (question && !last) end.question = question;

  // no villain teleports: every change of area is a connected move, shown or heard; twists are set up and revealed
  const rt = raw?.twist;
  const twist = rt && ['two', 'elsewhere'].includes(rt.kind) ? { kind: rt.kind, setup: n(rt.setup, 0, 40, 0), reveal: n(rt.reveal, 0, 40, 0), earlier: Boolean(rt.earlier), about: str(rt.about, 120) } : null;
  const where = checkWhereabouts(beats, { twist, start: ctx.previousWhere ?? {}, episode: ctx.episode });
  problems.push(...where.problems);
  notes.push(...where.notes);
  const spoken = beats.filter((b) => b.say);
  const totalWords = spoken.reduce((t, b) => t + words(b.say), 0);
  if (spoken.length < 14) problems.push(`only ${spoken.length} spoken lines: write 18 to 26`);
  if (totalWords < 130) problems.push(`only ${totalWords} words: write 170 to 200 so the episode runs 70-80 seconds`);
  if (totalWords > 220) problems.push(`${totalWords} words is too long: cut to 170-200`);
  if (!spoken.some((b) => voices[b.speaker]?.villain)) problems.push('the villain never speaks: give him one or two short lines (speaker with villain: true)');
  if (beats.flatMap((b) => b.shots).filter((s) => s.glitch).length < 3) problems.push('fewer than 3 glitch hits: add them on the scariest reveals');
  if (!beats.some((b) => b.step)) problems.push('no step card: add 1-3 short step cards');
  if (!beats.flatMap((b) => b.shots).some((s) => s.act?.length)) problems.push('the villain does nothing: give shots villain actions (act)');
  // the clock carries on from the last episode (never back in time)
  const startClock = ctx.previousEndClock ?? (/^\d{2}:\d{2}$/.test(String(raw?.clock)) ? raw.clock : '01:13');
  // look 2: the cast (a hero + side characters from the character kit), the country, our series counter
  const cast = ctx.previousCast ?? {};
  if (!ctx.previousCast) {
    for (const [label, id] of Object.entries(raw?.cast ?? {}).slice(0, 4)) {
      const k = str(label, 18).toUpperCase();
      if (k && (HEROES[id] || SIDES[id])) cast[k] = id;
    }
    if (!HEROES[cast.HERO]) cast.HERO = Object.keys(HEROES)[(ctx.storyNo ?? 0) % Object.keys(HEROES).length];
  }
  const country = COUNTRIES[ctx.country] ? ctx.country : 'US';
  const story = { id: `${ctx.scenario}-run`, scenario: ctx.scenario, look: 2, country, storyNo: ctx.storyNo ?? 1, cast, title, clock: startClock, clockStep: n(raw?.clockStep, 10, 60, 30), bed: BEDS.includes(raw?.bed) ? raw.bed : 'house', villain, voices, end, beats };
  // the duplicate guard: never the same video as someone else's
  const fp = fingerprint(story);
  const closest = Math.max(0, ...(ctx.recent ?? []).map((r) => similarity(fp, r)));
  if (closest > 0.3) problems.push(`too close to an earlier episode (${Math.round(closest * 100)}% of its phrases): change the events, the lines and the order`);
  // what to remember for the next episode
  const m = raw?.memory ?? {};
  const memory = {
    title,
    characters: (Array.isArray(m.characters) ? m.characters : []).slice(0, 6).map((c) => ({ name: str(c?.name, 30), role: str(c?.role, 80) })),
    places: (Array.isArray(m.places) ? m.places : []).slice(0, 8).map((p) => str(p, 60)),
    happened: (Array.isArray(m.happened) ? m.happened : []).slice(0, 10).map((p) => str(p, 120)),
    cliffhanger: str(m.cliffhanger, 200),
    villainLines: spoken.filter((b) => voices[b.speaker]?.villain).map((b) => b.say),
    where: where.end,
    ...(twist ? { twist } : {}),
    villain: villain,
    cast,
    endClock: addMinutes(beats.filter((b) => b.clock).at(-1)?.clock ?? startClock, Math.round((totalWords * 0.45) / n(raw?.clockStep, 10, 60, 30))),
  };
  return { story, memory, problems, notes, wishes, fingerprint: fp, similarity: closest, words: totalWords };
}
