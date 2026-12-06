// NIGHTMARE WHEEL: story-logic checks + framing rules, run by compile() on a copy of the script before the timeline is
// built. Every logic problem is REPAIRED and logged as a fallback (what: 'logic: ...'); every framing change is logged
// in `framing` (not a fallback: it is the house style, not an AI mistake).
import { REQUIRED } from './actions.js';

// items / props -> the tags they carry (a nightmare must never use its own weakness)
const ITEM_TAGS = {
  axe: ['iron_steel'], knife: ['iron_steel'], horseshoe: ['iron_steel'], nail: ['iron_steel'], scissors: ['iron_steel'],
  flashlight: ['light'], lamp: ['light'], light: ['light'], torch: ['fire', 'light'], candle: ['fire', 'light'], lantern: ['fire', 'light'],
  mirror: ['mirror', 'reflection'], hand_mirror: ['mirror', 'reflection'], phone: ['light'], coins: ['counting'], seeds: ['counting'],
  salt: ['salt'], bell: ['sound'], stove: ['fire'], fire: ['fire'], water: ['running_water'], book: ['written_word'], note: ['written_word'],
};
const HOSTILE_A = ['attack', 'grab', 'petrify', 'drain_bite', 'bandage_lash', 'ankle_grab', 'pounce', 'bite', 'throw_object'];
const HOSTILE_B = ['grab', 'drag', 'pounce', 'petrify', 'throw'];
const STONE_WORDS = ['petrify', 'stone', 'turn_to_stone', 'petrified', 'freeze_stone'];

const roleOf = (rigs, id) => rigs[id]?.role ?? (id === 'you' ? 'you' : null);
const hasGaze = (rig) => Boolean(rig?.actions?.petrify || Object.values(rig?.actions ?? {}).some((c) => c?.keys?.some((k) => k.fx?.beam)));
const itemsOfStep = (d) => [d.what, d.prop, d.swaps?.holdR, d.swaps?.holdL, d.a === 'hold_flashlight' ? 'flashlight' : null, d.a === 'hold_phone' ? 'phone' : null].filter(Boolean);

/** logic checks: repairs `script` in place, logs to log(si, what, wanted, used) */
export function checkLogic(script, rigs, rooms, log) {
  // roles swapped at the top level
  if (roleOf(rigs, script.nightmare) === 'savior' && roleOf(rigs, script.savior) === 'nightmare') {
    log(-1, 'logic: roles swapped', `${script.nightmare} as nightmare`, `${script.savior} as nightmare`);
    [script.nightmare, script.savior] = [script.savior, script.nightmare];
  }
  const N = script.nightmare, Sv = script.savior;
  script.shots.forEach((sh, si) => {
    const cast = sh.cast ?? [];
    const ids = cast.map((c) => c.id);
    const room = rooms[sh.room ?? script.room];
    // a reveal shows the right side
    if (sh.reveal === 'nightmare' && !ids.includes(N) && ids.includes(Sv)) { log(si, 'logic: reveal side', 'nightmare', 'savior'); sh.reveal = 'savior'; }
    if (sh.reveal === 'savior' && !ids.includes(Sv) && ids.includes(N)) { log(si, 'logic: reveal side', 'savior', 'nightmare'); sh.reveal = 'nightmare'; }
    const opponent = (id) => {
      const r = roleOf(rigs, id);
      if (r === 'nightmare') return ids.find((x) => roleOf(rigs, x) === 'savior') ?? (ids.includes('you') ? 'you' : null);
      if (r === 'savior') return ids.find((x) => roleOf(rigs, x) === 'nightmare') ?? null;
      return ids.find((x) => roleOf(rigs, x) === 'nightmare') ?? null;
    };
    for (const c of cast) {
      const rig = rigs[c.id];
      if (!rig) continue;
      const role = roleOf(rigs, c.id);
      const weak = rig.lore?.weak_tags ?? [];
      const moved = [];
      c.do = (c.do ?? []).map((d) => {
        const name = d.a ?? d.b;
        const tgt = d.target ?? (d.b === 'petrify' ? d.to : null);
        const hostile = (d.a && HOSTILE_A.includes(d.a)) || (d.b && HOSTILE_B.includes(d.b));
        const stoneStep = STONE_WORDS.includes(d.a) || d.b === 'petrify';
        // 1. a gaze / petrify by someone without that power
        if (stoneStep && !hasGaze(rig)) {
          if (!tgt || tgt === c.id) {
            // what the AI meant: "this one turns to stone" -> the stone effect on itself (the savior's power did it)
            log(si, 'logic: petrify by the wrong character', `${c.id} ${name} -> ${tgt ?? 'none'}`, `stone effect on ${c.id}`);
            return { a: 'petrify', t: d.t };
          }
          const owner = ids.find((x) => x !== c.id && hasGaze(rigs[x]));
          if (owner) { log(si, 'logic: ability used by the wrong character', `${c.id} ${name}`, `${owner} ${name}`); moved.push([owner, { ...d }]); return { a: 'react_scared', t: d.t }; }
          log(si, 'logic: ability used by the wrong character', `${c.id} ${name}`, role === 'nightmare' ? 'attack' : 'point');
          return { a: role === 'nightmare' ? 'attack' : 'point', t: d.t, target: tgt };
        }
        // 2. hostile action aimed at itself
        if (hostile && tgt === c.id) {
          const o = opponent(c.id);
          log(si, 'logic: aimed at itself', `${c.id} ${name} -> ${c.id}`, o ? `${c.id} ${name} -> ${o}` : `${c.id} ${name} (no target)`);
          const nd = { ...d }; if (o) nd.target = o; else delete nd.target; if (nd.to === c.id) delete nd.to;
          return nd;
        }
        // 3. the savior attacking you (roles mixed up)
        if (hostile && role === 'savior' && tgt === 'you') {
          const o = opponent(c.id);
          log(si, 'logic: savior attacks you', `${c.id} ${name} -> you`, o ? `-> ${o}` : 'look_at');
          return o ? { ...d, target: o } : { a: 'look_at', t: d.t };
        }
        // 4. an ability that belongs to someone else in the shot
        if (d.a && !rig.actions?.[d.a] && !REQUIRED.includes(d.a)) {
          const owner = ids.find((x) => x !== c.id && rigs[x]?.actions?.[d.a] && !REQUIRED.includes(d.a));
          if (owner) { log(si, 'logic: ability used by the wrong character', `${c.id} ${d.a}`, `${owner} ${d.a}`); moved.push([owner, { ...d }]); return { a: 'look_at', t: d.t }; }
        }
        // 5. a nightmare using its own weakness (e.g. Näkki throwing the steel axe, Mary holding a mirror)
        if (role === 'nightmare') {
          const bad = itemsOfStep(d).find((it) => (ITEM_TAGS[it] ?? []).some((tag) => weak.includes(tag)));
          if (bad) {
            const o = ids.find((x) => roleOf(rigs, x) === 'savior') ?? (ids.includes('you') ? 'you' : null);
            log(si, 'logic: nightmare uses its own weakness', `${c.id} ${name} ${bad}`, o ? `${o} ${name} ${bad}` : 'react_scared');
            if (o) moved.push([o, { ...d }]);
            return { a: 'react_scared', t: d.t };
          }
        }
        return d;
      });
      for (const [owner, d] of moved) { const oc = cast.find((x) => x.id === owner); (oc.do ??= []).push(d); }
      // 6. a character breaking its own rule (lore.bound): reflection-dwellers stay inside a glass, water-dwellers in water
      const bound = rig.lore?.bound;
      if (bound === 'glass' && !c.in && room) {
        const glass = Object.keys(room.props).find((p) => room.props[p].glass);
        if (glass) { log(si, 'logic: outside its rule', `${c.id} outside a reflection`, `${c.id} in ${glass}`); c.in = glass; c.at = glass; }
        else log(si, 'logic: outside its rule', `${c.id} outside a reflection`, 'no glass in this room (kept)');
      }
      if (bound === 'water' && room && c.at && !room.anchors[c.at]?.water) {
        const landForm = (c.do ?? []).some((d) => /horse/.test(d.a ?? '') || d.view === 'horse') || c.view === 'horse';
        const water = Object.keys(room.anchors).find((a) => room.anchors[a].water);
        if (!landForm && water) { log(si, 'logic: outside its rule', `${c.id} on land at ${c.at}`, `${c.id} at ${water}`); c.at = water; }
      }
    }
  });
}

// ---------------------------------------------------------------- framing
const RANK = { wide: 0, low: 0, pov: 0, ots: 1, medium: 1, mirror_close: 1, close: 2, xclose: 3 };
const CLOSE_EVERY = 10; // seconds between close-ups of the protagonist's face

/** framing rules: >= 50% medium or closer, reveals medium/close, a protagonist face close-up every ~10 s */
export function planFraming(script, rigs, voice, startAt = 0) {
  const notes = [];
  const note = (si, wanted, used) => notes.push({ shot: si, wanted, used });
  let t = startAt;
  const times = script.shots.map((sh, si) => { const d = Math.max((voice[si] ?? 0) + 0.3, sh.min ?? 1.3); const r = [t, t + d]; t += d; return r; });
  const scene = script.shots.map((sh, si) => ({ sh, si })).filter(({ sh }) => !sh.insert || sh.insertOver);
  const set = (sh, si, cam, why) => { const before = `${sh.cam?.preset ?? 'wide'} on ${sh.cam?.on ?? '-'}`; sh.cam = { ...(sh.cam ?? {}), ...cam }; note(si, before, `${sh.cam.preset} on ${sh.cam.on ?? '-'} (${why})`); };
  // reveals: medium or close on the revealed one
  for (const { sh, si } of scene) {
    if (!sh.reveal) continue;
    const id = sh.reveal === 'savior' ? script.savior : script.nightmare;
    const inCast = (sh.cast ?? []).find((c) => c.id === id);
    if ((RANK[sh.cam?.preset ?? 'wide'] ?? 0) < 1 || (inCast && sh.cam?.on !== id)) set(sh, si, { preset: inCast?.in ? 'close' : 'medium', on: inCast ? id : sh.cam?.on, move: 'push' }, 'reveal');
  }
  // the protagonist's face, close, at least every ~10 s
  let last = startAt;
  for (const { sh, si } of scene) {
    const [a, b] = times[si];
    const you = (sh.cast ?? []).find((c) => c.id === 'you');
    const isClose = (RANK[sh.cam?.preset] ?? 0) >= 2 && sh.cam?.on === 'you';
    if (isClose) { last = b; continue; }
    if (you && !sh.reveal && a - last > CLOSE_EVERY - 3.5 && (sh.cast ?? []).length <= 3) {
      if (you.face === 'away' || you.view === 'back') { you.face = 'camera'; you.view = 'front'; }
      set(sh, si, { preset: 'close', on: 'you' }, 'protagonist close-up');
      last = b;
    }
  }
  // gaps with no protagonist close-up possible are only noted
  // at least half the story shots medium or closer: upgrade wides (never the first shot of a room = the establishing shot)
  const seen = new Set();
  const establishing = new Set(scene.filter(({ sh }) => { const r = sh.room ?? script.room; if (seen.has(r)) return false; seen.add(r); return true; }).map(({ si }) => si));
  const closeCount = () => scene.filter(({ sh }) => (RANK[sh.cam?.preset ?? 'wide'] ?? 0) >= 1).length;
  for (const { sh, si } of scene) {
    if (closeCount() >= Math.ceil(scene.length * 0.6)) break;
    if ((RANK[sh.cam?.preset ?? 'wide'] ?? 0) >= 1 || establishing.has(si)) continue;
    const cast = sh.cast ?? [];
    const on = cast.find((c) => rigs[c.id]?.role === 'nightmare')?.id ?? cast.find((c) => c.id === 'you')?.id ?? cast[0]?.id ?? sh.cam?.on;
    if (!on) continue;
    set(sh, si, { preset: 'medium', on }, 'closer');
  }
  return { notes, closeShare: scene.length ? closeCount() / scene.length : 1 };
}

// ---------------------------------------------------------------- shot rules (owner 2026-12-05 polish pass)
const PANIC = new Set(['react_scared', 'scream', 'run', 'flee', 'trip_fall', 'fall', 'attack', 'claw_swipe', 'grab', 'pounce', 'drag', 'throw', 'hurt', 'stunned', 'crawl', 'chase', 'stalk']);
const isPanic = (sh) => Boolean(sh.cam?.shake || sh.fx?.shake || sh.panic || /!/.test(sh.say ?? '') ||
  (sh.cast ?? []).some((c) => (c.do ?? []).some((d) => PANIC.has(d.a) || PANIC.has(d.b) || d.swaps?.mouth === 'scream')));
const DOWN = new Set(['lie', 'trip_fall', 'fall', 'hide_under_covers', 'defeat']);
const sameInsert = (a, b) => a && b && JSON.stringify(a) === JSON.stringify(b);

/** dutch tilt only on panic beats; no empty story shots over 1.5 s; no identical insert screen twice in a row.
 *  Shots are repaired in place (indices never change: the voice is indexed by shot) and every repair is logged. */
// (owner 2026-12-05 round 5) an insert screen only plays over words that are about it: the clock on a time, the phone
// on a phone / text / screen line... A line that is only partly about it keeps the insert for those sentences
// (insertSpan, share of the line's characters) and the rest plays over the room; a line with nothing about it loses
// the insert.
const INSERT_WORDS = {
  clock: /\d{1,2}:\d{2}|o'clock|midnight|minute|\bhours?\b|\btime\b|clock|\bam\b|\bpm\b/i,
  lock: /phone|\btext|message|screen|\bcall|buzz|\bring|lights? up|notification|unknown|\bwords?\b|\bsays\b/i,
  texts: /phone|\btext|message|screen|typing|buzz|unknown|\bwords?\b|\bsays\b|\bsent\b/i,
  chat: /phone|\btext|message|\bchat|screen|typing|unknown|\bwords?\b|\bsays\b|\bsent\b/i,
  phone_call: /phone|\bcall|\bring|\bvoice|answer|\bline\b|hello|unknown/i,
  note: /\bnote|letter|paper|written|\bwrit|\breads?\b|\bsays\b|\bwords?\b|scrawl/i,
  book: /\bbook|\bpages?\b|story|legend|\btale|\breads?\b|\bsays\b|written/i,
  tv_static: /\btv\b|television|static|screen|channel|broadcast/i,
};
export function insertSpan(say, kind) {
  const re = INSERT_WORDS[kind];
  const text = String(say ?? '');
  if (!re || !text.trim()) return null;
  const parts = text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text];
  let pos = 0;
  const hits = parts.map((p) => { const a = pos; pos += p.length; return { a, b: pos, hit: re.test(p) }; });
  if (hits.every((h) => h.hit)) return [0, 1];
  if (!hits.some((h) => h.hit)) return [0, 0];
  // the first run of sentences about the insert
  const i0 = hits.findIndex((h) => h.hit);
  let i1 = i0; while (i1 + 1 < hits.length && hits[i1 + 1].hit) i1++;
  return [hits[i0].a / text.length, hits[i1].b / text.length];
}

export function fixShots(script, rigs, voice, log, rooms = {}) {
  let lastRoom = script.room, lastYou = 'spot_B';
  script.shots.forEach((sh, si) => {
    const scene = !sh.insert || sh.insertOver;
    // (round 8) an appearance is shot on the one appearing, not on the place: "on the roof" where Death appears = on
    // Death (the roof alone showed only sky). Other shots on a place keep it; the planner's face pass covers the rest.
    const cast0 = sh.cast ?? [];
    if (scene && cast0.length && sh.cam?.on && !cast0.some((c) => c.id === sh.cam.on)) {
      // (round 8b) or a raised place (an anchor with its own height: the roof): the body stands on the floor lane, so a
      // camera on the place shows only sky + roof (Krampus "on the roof" = horns at the bottom edge)
      const raised = rooms[sh.room ?? lastRoom]?.anchors?.[sh.cam.on]?.y != null;
      const at = cast0.find((c) => c.at === sh.cam.on && ((raised && !c.in) || (c.do ?? []).some((d) => ['reveal', 'appear'].includes(d.a ?? d.b))));
      if (at) { log(si, 'camera', `on the place ${sh.cam.on}`, `on ${at.id} (standing there)`); sh.cam = { ...sh.cam, on: at.id }; }
    }
    // (round 8) a close-up shows a face: the one in close-up turns to the camera (never only fur / a back)
    if (scene && (RANK[sh.cam?.preset] ?? 0) >= 2 && sh.cam?.on) {
      const c = cast0.find((x) => x.id === sh.cam.on);
      if (c && (c.view === 'back' || c.face === 'away')) { log(si, 'close-up', `${c.id} with its back to the camera`, `${c.id} turned to the camera`); c.view = 'q3'; c.face = 'camera'; }
      for (const d of c?.do ?? []) if (d.view === 'back') { delete d.view; }
    }
    // (round 8) down is down: after lie / a fall, a later pose (cover_eyes, scream...) would stand the body back up in
    // mid-line ("You're on the floor" with you standing); it is dropped until get_up. Moves (b: flee...) stay.
    for (const c of cast0) {
      let down = false;
      c.do = (c.do ?? []).filter((d) => {
        const n = d.a ?? d.b;
        if (DOWN.has(n)) { down = true; return true; }
        if (n === 'get_up' || d.b) { down = false; return true; }
        if (down && d.a) { log(si, 'down', `${c.id} ${d.a} after going down (stands back up)`, `${c.id} stays down`); return false; }
        return true;
      });
    }
    if (scene && sh.cam?.dutch && !isPanic(sh)) { delete sh.cam.dutch; log(si, 'dutch', 'tilted camera on a calm beat', 'level camera'); }
    if (scene && !(sh.cast ?? []).length) {
      const d = Math.max((voice[si] ?? 0) + 0.3, sh.min ?? 1.3);
      if (d > 1.5) {
        const at = sh.cam?.on && !rigs[sh.cam.on] ? sh.cam.on : lastYou;
        sh.cast = [{ id: 'you', at, face: 'camera', view: 'front', do: [{ a: 'look_at', t: 0.2 }] }];
        sh.cam = { ...(sh.cam ?? {}), preset: 'medium', on: 'you' };
        log(si, 'empty', `empty shot ${d.toFixed(1)} s`, `you at ${at}`);
      }
    }
    if (sh.insert && !sh.insertOver && sh.say) {
      const span = insertSpan(sh.say.replace(/[[\]{}]/g, ''),sh.insert.kind);
      if (span && span[1] - span[0] < 1) {
        const room = sh.room ?? lastRoom;
        const at = lastYou;
        const ins = sh.insert;
        Object.assign(sh, { room, cam: { preset: 'medium', on: 'you' }, cast: [{ id: 'you', at, face: 'camera', view: 'front', do: [{ a: 'look_at', t: 0.2 }] }] });
        if (span[1] > span[0]) { sh.insertOver = true; sh.insertSpan = span; sh.insert = ins; log(si, 'insert', `${ins.kind} over the whole line`, 'insert only on the words about it, the rest over the room'); }
        else { delete sh.insert; log(si, 'insert', `${ins.kind} on a line not about it`, 'the room instead'); }
      }
    }
    const prev = script.shots[si - 1];
    if (sh.insert && !sh.insertOver && prev?.insert && !prev.insertOver && sameInsert(sh.insert, prev.insert)) {
      const room = sh.room ?? lastRoom;
      delete sh.insert;
      Object.assign(sh, { room, cam: { preset: 'close', on: 'you', move: 'push' }, cast: [{ id: 'you', at: lastYou, face: 'camera', view: 'front', do: [{ a: 'react_scared', t: 0.2 }] }] });
      log(si, 'insert', 'the same insert screen twice in a row', 'your reaction close-up');
    }
    if (scene || !sh.insert) {
      lastRoom = sh.room ?? lastRoom;
      const you = (sh.cast ?? []).find((c) => c.id === 'you');
      if (you?.at) lastYou = you.at;
    }
  });
}
