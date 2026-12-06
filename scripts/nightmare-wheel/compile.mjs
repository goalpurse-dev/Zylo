// NIGHTMARE WHEEL: script (writer JSON, already structure-checked) + voice lengths -> the exact timeline the page draws
// + every sound cue. This is the improvisation layer's VALIDATOR: unknown actions / anchors / props / poses never fail a
// video; they fall back to the nearest safe thing and are logged (fallbacks[]) so we can add what the AI wanted later.
import { HOOK, reelTicks, ROSTER } from './hook.js';
import { stepsFor } from './audio.mjs';
import { checkLogic, planFraming, fixShots } from './checks.mjs';

const STORY_TAIL = 0.3; // breath after each line
const ACTION_ALIASES = {
  walk: 'move', run: 'run', walk_in: 'move', glide: 'move', float: 'move', stand: 'idle', wait: 'idle', breathe: 'idle',
  scream: 'react_scared', scared: 'react_scared', shock: 'react_scared', gasp: 'react_scared', flinch: 'hurt', angry: 'react_angry', laugh: 'victory', grin: 'victory',
  look: 'look_at', stare: 'look_at', turn: 'look_at', attack_lunge: 'attack', lunge: 'attack', strike: 'attack', reach: 'grab', kneel: 'defeat', collapse: 'defeat', die: 'defeat',
  cover_eyes: 'cover_eyes', hide: 'peek', shiver: 'freeze', tremble: 'freeze', stone: 'stunned', petrified: 'stunned', speak: 'talk', say: 'talk', wave: 'point',
};
const BEHAVIOURS = ['approach', 'flee', 'hide', 'reveal', 'stalk', 'circle', 'pounce', 'grab', 'drag', 'throw', 'fall', 'get_up', 'freeze', 'crawl', 'point_at', 'speak', 'use_prop', 'look_at', 'petrify', 'move_to', 'appear'];

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** the voice text of a line: markers removed */
/** caption word colour: [word] = red (nightmare side), {word} = blue (savior side) */
export function colourOf(raw) {
  if (/[[\]]/.test(raw)) return { text: raw.replace(/[[\]]/g, ''), color: '#ff2b2b' };
  if (/[{}]/.test(raw)) return { text: raw.replace(/[{}]/g, ''), color: '#3d8bff' };
  return { text: raw, color: '#ffffff' };
}

export const spoken = (say) => String(say ?? '').replace(/[[\]{}]/g, '').replace(/\s+/g, ' ').trim();

export function compile(script0, { rigs, rooms, voice = [], hook = true, endSeconds = 3.0 }) {
  const fallbacks = [];
  const log = (shot, what, wanted, used) => fallbacks.push({ shot, what, wanted, used });
  // logic checks (repaired + logged) and the framing rules work on a copy of the script
  const script = structuredClone(script0);
  checkLogic(script, rigs, rooms, log);
  fixShots(script, rigs, voice, log, rooms);
  const framing = planFraming(script, rigs, voice, hook ? HOOK.end : 0);
  const cues = [];
  const cue = (name, at, gain = 0.3, extra = {}) => cues.push({ name, at: Math.max(0, at), gain, ...extra });
  const speech = [];
  const caps = [];
  const reveals = [];
  const nameDupes = [];
  const shots = [];
  const roomState = {};      // room -> { prop: state } carried between shots
  const where = {};          // char -> { room, x, lane, y, water, in }
  const stoned = new Set();  // characters already turned to stone
  const faded = new Set();   // characters already eaten / faded away
  const names = { nightmare: ROSTER.nightmares.find((c) => c.id === script.nightmare)?.name ?? script.nightmare, savior: ROSTER.saviors.find((c) => c.id === script.savior)?.name ?? script.savior };
  let t = hook ? HOOK.end : 0;

  if (hook) {
    for (const spec of [HOOK.top, HOOK.bottom]) {
      // (owner 2026-12-05) recorded sounds: whoosh, ticks that slow with the reel, a riser into the landing boom
      const land = spec.start + spec.spin;
      cue('spin_whoosh', spec.start, 0.55);
      for (const [at, speed] of reelTicks(spec.spin, 18)) cue('reel_tick', spec.start + at, 0.32, { pitch: Math.max(0.75, Math.min(1.5, 0.7 + speed / 30)) });
      cue('riser', land, 0.5, { endAt: true });
      cue('reverse_whoosh', land, 0.55, { endAt: true });
      cue('landing_boom', land, 0.75, { max: 2.2 }); cue('card_shimmer', land + 0.05, 0.45);
    }
    cue('vs_clash', HOOK.vs.start, 0.7); cue('landing_boom', HOOK.vs.start, 0.9, { max: 1.4 });
  }

  const resolveAction = (si, id, name) => {
    const rig = rigs[id];
    if (!name) return 'idle';
    if (rig.actions[name]) return name;
    const alias = ACTION_ALIASES[name];
    if (alias && rig.actions[alias]) { log(si, `${id} action`, name, alias); return alias; }
    let best = 'idle', score = 99;
    for (const a of Object.keys(rig.actions)) { const s = lev(name, a); if (s < score) { score = s; best = a; } }
    const used = score <= Math.max(2, name.length * 0.34) ? best : 'idle';
    log(si, `${id} action`, name, used);
    return used;
  };
  const clipDur = (id, clip, params = {}) => { const c = rigs[id].actions[clip]; return c ? (params.duration ?? c.dur) / (params.speed ?? 1) : 1; };

  script.shots.forEach((sh, si) => {
    const roomId = rooms[sh.room] ? sh.room : (() => { const r = script.room && rooms[script.room] ? script.room : Object.keys(rooms)[0]; if (sh.room && !sh.insert) log(si, 'room', sh.room, r); return r; })();
    const room = rooms[roomId];
    const [RW, RH] = room.size;
    const props = (roomState[roomId] ??= {});
    const propEvents = [];
    const setProp = (name, state, at) => {
      if (!room.props[name]) { log(si, 'prop', name, null); return; }
      if (!room.props[name].states[state] && !(state === 'flicker' && room.props[name].states.on)) { log(si, `prop ${name} state`, state, room.props[name].default); return; }
      if (at == null) props[name] = state; else propEvents.push([at, name, state]);
      // auto sound for a prop change
      const s0 = shots.length ? 0 : 0; void s0;
      const when = t + (at ?? 0);
      if (name.includes('door') && state === 'slam') cue('slam', when, 0.7);
      else if (name.includes('door') && (state === 'open' || state === 'ajar')) cue('door_creak', when, 0.35);
      else if (state === 'cracked' || state === 'stone') cue('glass_crack', when, 0.6);
      else if (state === 'off' || state === 'flicker') cue('buzz', when, 0.3);
      else if (state === 'splash') cue('splash', when, 0.6);
      else if (state === 'ringing') cue('chime', when, 0.35);
    };
    const anchor = (name) => {
      if (Array.isArray(name)) return { x: name[0], lane: name[1] ?? 1 };
      if (room.anchors[name]) return room.anchors[name];
      if (where[name]?.room === roomId) return { x: where[name].x, lane: where[name].lane, char: name };
      const used = room.anchors.spot_B ? 'spot_B' : Object.keys(room.anchors)[0];
      if (name) log(si, 'anchor', name, used);
      return room.anchors[used];
    };
    const laneOf = (a) => room.lanes[Math.max(0, Math.min(room.lanes.length - 1, a.lane ?? 1))];
    const placeOf = (a) => { const L = laneOf(a); return a.water ? { x: a.x, y: room.water?.surface ?? L.y, s: L.s, water: room.water?.surface ?? L.y } : { x: a.x, y: L.y, s: L.s }; };

    // props at the shot start + timed events
    for (const [name, state] of Object.entries(sh.props ?? {})) setProp(name, state);
    for (const ev of sh.events ?? []) setProp(ev.prop, ev.state, ev.t ?? 0);

    // duration: the voice line, at least `min`, longer if an action needs it (max +2 s)
    const v = voice[si] ?? 0;
    let dur = Math.max(v + STORY_TAIL, sh.min ?? 1.3);
    const shot = { kind: sh.insert && !sh.insertOver ? 'insert' : 'scene', room: roomId, start: t, end: 0, props: { ...props }, propEvents, chars: [], throws: [], trans: sh.trans, dark: sh.fx?.dark, lights: sh.lights };
    if (sh.insert) { if (sh.insertOver) shot.insertOver = sh.insert; else shot.insert = sh.insert; }
    // a partial insert: full screen only while its words are spoken (same timing as the captions: chars x voice x 0.96)
    if (sh.insertSpan) shot.insertSpan = sh.insertSpan.map((u) => u * (voice[si] ?? 0) * 0.96);
    if (sh.fx?.cctv) shot.cctv = sh.fx.cctv === true ? { label: 'CAM 02', clock: null } : sh.fx.cctv;
    if (sh.fx?.particles) shot.particles = [...(room.particles ?? []), ...sh.fx.particles];
    if (sh.fx?.fog_text) { shot.fogText = sh.fx.fog_text; shot.fogAt = 0.2; }

    // ---------------- cast
    let actionsEnd = 0;
    const targets = {};
    for (const c of sh.cast ?? []) {
      if (!rigs[c.id]) { log(si, 'character', c.id, null); continue; }
      const rig = rigs[c.id];
      const prev = where[c.id]?.room === roomId ? where[c.id] : null;
      const a = c.at ? anchor(c.at) : prev ? { x: prev.x, lane: prev.lane, water: prev.water } : anchor('spot_B');
      const inGlass = c.in && room.props[c.in]?.glass ? c.in : null;
      if (c.in && !inGlass) log(si, `${c.id} in`, c.in, null);
      const p = placeOf(a);
      const x = p.x + (c.dx ?? 0);
      const face = c.face ?? (c.view === 'front' ? 'camera' : null);
      const view = c.view && rig.views[c.view] ? c.view : face === 'camera' ? 'front' : face === 'away' ? 'back' : face ? (c.id === 'you' && c.view === 'q3' ? 'q3' : 'side') : 'front';
      if (c.view && !rig.views[c.view]) log(si, `${c.id} view`, c.view, view);
      const base = { x, y: p.y, scale: p.s, view, flip: face === 'left', in: inGlass, water: p.water && rig.motion?.water ? p.water : null };
      if (base.water && rig.actions.idle_water) base.idle = 'idle_water';
      if (c.glassDx) base.glassDx = c.glassDx;
      const ch = { id: c.id, base, segs: [] };
      if (stoned.has(c.id)) ch.stone = [-2, -1];
      if (faded.has(c.id)) ch.fade = [-2, -1];
      targets[c.id] = { x, y: p.y, s: p.s, rig, ch, in: inGlass };
      shot.chars.push(ch);
      where[c.id] = { room: roomId, x, lane: a.lane ?? 1, water: a.water, in: inGlass };
    }
    // second pass: what each one does (targets may be other cast members)
    for (const c of sh.cast ?? []) {
      const me = targets[c.id];
      if (!me) continue;
      const { ch, rig } = me;
      const h = 320 * me.s;
      const pointOfTarget = (name) => {
        const o = targets[name];
        if (o) {
          if (o.in) { const g = room.props[o.in].glass; return [g.x + g.w / 2, g.y + g.h * 0.35]; }
          return [o.x, o.y - 300 * o.s * (o.rig.scale?.height ?? 1) * 0.82];
        }
        const an = anchor(name);
        const pr = an.prop && room.props[an.prop]?.glass;
        if (pr) return [pr.x + pr.w / 2, pr.y + pr.h * 0.4];
        return [an.x, an.y ?? laneOf(an).y - h * 0.6];
      };
      let x = me.x, y = me.y;
      let cursor = 0;
      for (const d of c.do ?? []) {
        const start = d.t ?? cursor;
        const params = { speed: d.speed, intensity: d.intensity, duration: d.dur };
        const seg = { start, end: start + 1, params };
        if (d.target && targets[d.target]) seg.look = [Math.sign(targets[d.target].x - x) * (ch.base.flip ? -1 : 1) || 0, 0];
        if (d.pose) {
          // raw key pose: clamp to the joint limits, log what was clamped
          const pose = {};
          for (const [j, ang] of Object.entries(d.pose)) {
            const lim = rig.limits?.[j];
            if (!lim && !rig.views.front.parts[j]) { log(si, `${c.id} pose joint`, j, null); continue; }
            const v2 = lim ? Math.max(lim[0], Math.min(lim[1], Number(ang) || 0)) : Number(ang) || 0;
            if (v2 !== Number(ang)) log(si, `${c.id} pose ${j}`, ang, v2);
            pose[j] = v2;
          }
          Object.assign(seg, { pose, swaps: d.swaps, hold: true, end: start + (d.dur ?? 0.8) });
        } else if (d.b) {
          const b = BEHAVIOURS.includes(d.b) ? d.b : (() => { log(si, `${c.id} behaviour`, d.b, 'look_at'); return 'look_at'; })();
          const speed = Math.max(40, (rig.motion?.speed || 120) * me.s);
          const go = (to, clip, k = 1, stop = 0) => {
            const [tx] = to;
            const dir = Math.sign(tx - x) || 1;
            const fx = tx - dir * stop;
            const time = d.dur ?? Math.max(0.4, Math.abs(fx - x) / (speed * k));
            seg.clip = resolveAction(si, c.id, clip);
            seg.path = { from: [x, y], to: [fx, y], hops: rig.motion?.gait === 'teleport' ? 3 : 0, arc: d.b === 'pounce' ? 140 : 0 };
            seg.flip = dir < 0; seg.view = ch.base.view === 'front' || ch.base.view === 'back' ? (rig.views.side ? 'side' : ch.base.view) : ch.base.view;
            seg.end = start + time;
            if (rig.motion?.gait === 'teleport') cue('zap', t + start, 0.25);
            else if (rig.motion?.gait !== 'float') for (let s = start + 0.2; s < seg.end; s += 0.42 / k) cue(stepsFor(roomId), t + s, 0.45);
            x = fx;
          };
          const toPt = d.to ? placeOf(anchor(d.to)) : d.target ? (targets[d.target] ?? placeOf(anchor(d.target))) : null;
          if (['approach', 'stalk', 'circle', 'move_to', 'pounce'].includes(b)) {
            if (!toPt) { log(si, `${c.id} ${b}`, 'no target', 'idle'); seg.clip = 'idle'; }
            else go([toPt.x], b === 'pounce' ? 'attack' : d.style === 'rush' || d.style === 'run' ? 'run' : 'move', b === 'stalk' ? 0.55 : d.style === 'rush' ? 1.7 : 1, d.target ? 90 * me.s : 0);
            if (b === 'pounce') cue('growl', t + start, 0.4);
          } else if (b === 'flee') {
            const to = toPt ?? placeOf(anchor(x > RW / 2 ? 'offscreen_right' : 'offscreen_left'));
            go([to.x], 'run', 1.7);
          } else if (b === 'hide') {
            if (toPt) go([toPt.x], 'move', 1.2);
            const peekClip = resolveAction(si, c.id, 'peek');
            ch.segs.push({ ...seg, view: seg.view, end: seg.end });
            Object.assign(seg, { start: seg.end, end: seg.end + 1, clip: peekClip, path: null, hold: true });
          } else if (b === 'reveal' || b === 'appear') {
            if (toPt) { ch.base.x = toPt.x; x = toPt.x; }
            seg.clip = resolveAction(si, c.id, 'reveal'); seg.hold = true; seg.end = start + clipDur(c.id, seg.clip, params);
            cue('boom', t + start + 0.1, 0.35);
          } else if (b === 'grab' || b === 'drag') {
            const o = targets[d.target];
            if (o && !o.in && Math.abs(o.x - x) > 120 * me.s) { go([o.x], 'move', 1.3, 80 * me.s); ch.segs.push({ ...seg }); Object.assign(seg, { start: seg.end, path: null }); }
            seg.clip = resolveAction(si, c.id, 'grab'); seg.hold = true; seg.end = seg.start + clipDur(c.id, seg.clip, params);
            if (o) { const pt = [o.x, o.y - 300 * o.s * 0.55]; seg.ik = { armUR: pt, armUL: [pt[0] + 10, pt[1] + 20] }; }
            cue('breath', t + seg.start, 0.3);
            if (b === 'drag' && o && d.to) {
              const to = placeOf(anchor(d.to));
              const st2 = seg.end;
              ch.segs.push({ ...seg });
              Object.assign(seg, { start: st2, end: st2 + 1.4, path: { from: [x, y], to: [to.x, y] }, clip: resolveAction(si, c.id, 'move'), ik: null });
              o.ch.segs.push({ start: st2, end: st2 + 1.4, clip: resolveAction(si, o.ch.id, 'fall'), hold: true, path: { from: [o.x, o.y], to: [to.x + 60, o.y] }, params: {} });
              x = to.x;
            }
          } else if (b === 'throw') {
            const what = d.what ?? 'axe';
            const clip = rig.actions.throw_object ? 'throw_object' : resolveAction(si, c.id, 'attack');
            seg.clip = clip; seg.end = start + clipDur(c.id, clip, params);
            const to = d.to ? pointOfTarget(d.to) : toPt ? [toPt.x, toPt.y] : [x + 400, y];
            const toA = d.to ? anchor(d.to) : {};
            const release = start + clipDur(c.id, clip, params) * 0.55;
            shot.throws.push({ by: c.id, at: release, dur: 0.75, to, what, splash: Boolean(toA.water) });
            cue('whoosh', t + release, 0.45);
            if (toA.water) { cue('splash', t + release + 0.75, 0.7); propEvents.push([release + 0.75, 'water', 'splash']); }
            else cue('impact', t + release + 0.75, 0.5);
            seg.flip = Math.sign(to[0] - x) < 0;
          } else if (b === 'petrify' || (b === 'look_at' && d.gaze)) {
            const clip = rig.actions.petrify ? 'petrify' : resolveAction(si, c.id, 'signature_ability');
            seg.clip = clip; seg.hold = true; seg.end = start + clipDur(c.id, clip, params);
            const tgt = d.target ?? d.to;
            seg.target = tgt ? pointOfTarget(tgt) : [x + 300, y - 300];
            const o = targets[tgt];
            if (o) { o.ch.stone = [start + 0.35, start + 1.5]; stoned.add(o.ch.id); cue('stone', t + start + 0.4, 0.65); }
            cue('hum', t + start, 0.35);
          } else if (b === 'point_at') { seg.clip = resolveAction(si, c.id, 'point'); seg.hold = true; seg.end = start + clipDur(c.id, seg.clip, params); if (toPt) seg.flip = toPt.x < x; }
          else if (b === 'speak') { seg.clip = resolveAction(si, c.id, 'talk'); seg.end = start + (d.dur ?? Math.max(1, v)); }
          else if (b === 'use_prop') {
            const clip = rig.actions.open_door ? 'open_door' : resolveAction(si, c.id, 'grab');
            seg.clip = clip; seg.end = start + clipDur(c.id, clip, params);
            if (d.prop) setProp(d.prop, d.state ?? 'open', start + (seg.end - start) * 0.45);
          } else if (b === 'look_at') { seg.clip = resolveAction(si, c.id, 'look_at'); seg.hold = true; seg.end = start + clipDur(c.id, seg.clip, params); if (toPt) seg.flip = toPt.x < x; }
          else { seg.clip = resolveAction(si, c.id, b === 'get_up' ? 'get_up' : b); seg.hold = b !== 'get_up'; seg.end = start + clipDur(c.id, seg.clip, params); }
        } else if (['petrify', 'stone', 'turn_to_stone', 'petrified', 'freeze_stone'].includes(d.a) && !rig.actions[d.a]) {
          // "this one turns to stone": an effect, not an action of its own
          ch.stone = [start, start + 1.1]; stoned.add(c.id);
          seg.clip = rig.actions.scream ? 'scream' : 'react_scared'; seg.hold = true; seg.end = start + 1.1;
          cue('stone', t + start, 0.65);
          log(si, `${c.id} action`, d.a, 'stone effect');
        } else {
          const clip = resolveAction(si, c.id, d.a);
          seg.clip = clip;
          const cl = rig.actions[clip];
          seg.hold = !cl?.loop;
          seg.end = start + (cl?.loop ? (d.dur ?? 99) : clipDur(c.id, clip, params));
          if (d.target) seg.target = pointOfTarget(d.target);
          // a gaze / beam with no target aims at the nightmare in the shot (or its glass) and turns it to stone
          const beams = cl?.keys?.some((k) => k.fx?.beam);
          if (beams) {
            const tgt = d.target && targets[d.target] ? d.target : (sh.cast ?? []).map((x) => x.id).find((id) => id !== c.id && rigs[id]?.role === 'nightmare' && targets[id]);
            if (tgt) {
              seg.target = pointOfTarget(tgt);
              const o = targets[tgt];
              // what the beam does: stone (Medusa, default), fade (Baku eats it), push (Gargoyle's water spout)
              const eff = rig.beamEffect ?? 'stone';
              if (eff === 'fade') { if (!o.ch.fade) { o.ch.fade = [start + 0.6, start + 1.9]; faded.add(tgt); cue('hum', t + start + 0.6, 0.4); } }
              else if (eff === 'push') { if (!o.ch.push) { o.ch.push = [start + 0.5, start + 1.1, pointOfTarget(tgt)[0] < x ? -1 : 1]; cue('splash', t + start + 0.5, 0.5); cue('impact', t + start + 0.9, 0.45); } }
              else if (!o.ch.stone) { o.ch.stone = [start + 0.6, start + 1.7]; stoned.add(tgt); cue('stone', t + start + 0.6, 0.65); }
              seg.flip = seg.target[0] < x;
            } else if (!seg.target) seg.target = [x + (ch.base.flip ? -400 : 400), y - 320 * me.s * 0.8];
          }
          if (clip === 'glitch_hop' || clip === 'reveal' && rig.motion?.gait === 'teleport') cue('zap', t + start, 0.3);
          if (clip === 'reach_through_glass') { cue('glass_crack', t + start + 0.5, 0.35); cue('hiss', t + start + 0.3, 0.2); }
          if (clip === 'knock_from_inside') { cue('knock', t + start + 0.27, 0.5); cue('knock', t + start + 0.72, 0.5); }
          if (clip === 'gaze_reveal' || clip === 'petrify') cue('hum', t + start + 0.5, 0.35);
          if (clip === 'snake_hair_writhe') cue('hiss', t + start, 0.3);
          if (clip === 'whistle') cue('whistle', t + start + 0.3, 0.4);
          if (clip === 'grow_angry') cue('growl', t + start + 0.3, 0.35);
          if (clip === 'horse_form') { cue('splash', t + start + 0.5, 0.4); cue('snort', t + start + 1, 0.4); }
          if (clip === 'rise_from_water' || clip === 'sink') cue('splash', t + start + 0.2, 0.3);
          if (clip === 'scream' || clip === 'react_scared') cue('breath', t + start, 0.35);
        }
        if (d.view && rig.views[d.view]) seg.view = d.view;
        if (d.face) { seg.flip = d.face === 'left'; if (d.face === 'camera') seg.view = 'front'; }
        if (d.in && room.props[d.in]?.glass) { seg.in = d.in; cue('zap', t + start, 0.3); }
        ch.segs.push(seg);
        cursor = seg.end;
        if (!rig.actions[seg.clip]?.loop || seg.path) actionsEnd = Math.max(actionsEnd, Math.min(seg.end, 99));
      }
      ch.segs.sort((p, q) => p.start - q.start);
      if (where[c.id]) where[c.id].x = x;
    }
    dur = Math.max(dur, Math.min(actionsEnd + 0.25, v + 2.2));

    // ---------------- an empty glass in frame shows the reflection of whoever stands in front of it (you)
    {
      const camOn = sh.cam?.on;
      const gName = camOn && (room.props[camOn]?.glass ? camOn : room.anchors[camOn]?.prop && room.props[room.anchors[camOn].prop]?.glass ? room.anchors[camOn].prop : null);
      const you = shot.chars.find((c) => c.id === 'you' && !c.base.in);
      if (gName && you && !shot.chars.some((c) => c.base.in === gName)) {
        shot.chars.unshift({ id: 'you', reflection: true, base: { ...you.base, in: gName, view: 'front', flip: false }, segs: you.segs.map((g) => ({ ...g, path: null, view: null, flip: null, in: null })) });
      }
    }

    // ---------------- camera
    const camOf = (spec = {}) => {
      const preset = spec.preset ?? 'wide';
      const on = spec.on;
      let px, py, h = 384, g = null;
      const tg = on && targets[on];
      let headUp = null; // feet -> head centre (world px), from the rig's own dims when it is a biped
      if (tg) {
        px = tg.x; py = tg.y; h = 320 * tg.s * (tg.rig.scale?.draw ?? 1); if (tg.in) g = room.props[tg.in].glass;
        const dm = tg.rig.dims;
        // water-dwellers show only head + shoulders: the head sits just above the surface
        if (dm?.hip && dm?.torso && tg.ch?.base?.water) { headUp = ((dm.headY ?? 30) + (dm.neck ?? 0) + dm.torso * 0.3) * tg.s * (tg.rig.scale?.draw ?? 1); h = Math.max(headUp / 0.85, 240 * tg.s); }
        else if (dm?.hip && dm?.torso) {
          headUp = (dm.hip + dm.torso + (dm.neck ?? 0) + (dm.headY ?? 30)) * tg.s * (tg.rig.scale?.draw ?? 1);
          // (owner 2026-12-05) small characters (Tonttu): frame face + shoulders, never just the hat
          h = Math.max(headUp / 0.85, 240 * tg.s);
        }
      }
      else { const an = anchor(on ?? 'spot_B'); g = an.prop && room.props[an.prop]?.glass; px = an.x; py = an.y ?? laneOf(an).y; }
      // a face at screen y `at` (logical 1280-high frame; captions sit at ~310-440, the TikTok UI below ~1088)
      const face = (k, at) => { const zoom = k * 320 / h; return { zoom, cx: px, cy: py - (headUp ?? h * 0.85) - (at - 640) / zoom }; };
      let P;
      const falls = tg && tg.ch.segs.some((sg) => ['trip_fall', 'fall', 'lie', 'crawl', 'hide_under_covers', 'defeat'].includes(sg.clip));
      if (falls && !g && ['medium', 'close', 'xclose'].includes(preset)) {
        // someone going down: frame the floor-to-chest area so the fall stays in shot
        const zoom = 2.0 * 320 / h;
        return { zoom, cx: px, cy: py - h * 0.32 };
      }
      if (g) {
        // a reflection: the head sits in the glass's upper quarter
        const hy = g.y + g.h * 0.3, cx = g.x + g.w / 2;
        const z = (k, at) => ({ zoom: k * 1280 / g.h, cx, cy: hy - (at - 640) / (k * 1280 / g.h) });
        P = { wide: { zoom: 1, cx, cy: 640 }, medium: z(0.5, 640), mirror_close: z(0.6, 660), close: z(0.8, 700), xclose: z(1.1, 720), low: z(0.45, 640), ots: z(0.5, 640), pov: z(0.5, 640) }[preset];
      } else {
        P = {
          wide: { zoom: 1, cx: px, cy: 640 }, medium: face(2.1, 600), close: face(4.0, 700), xclose: face(6.2, 720),
          low: { zoom: 1.4, cx: px, cy: py - h * 0.3 }, ots: face(1.8, 620), pov: { zoom: 1.35, cx: px, cy: py - h * 0.6 }, mirror_close: face(2.4, 640),
        }[preset];
      }
      if (!P) { log(si, 'camera', preset, 'medium'); return camOf({ ...spec, preset: 'medium' }); }
      return P;
    };
    const clampCam = (c) => {
      const hw = 360 / c.zoom, hh = 640 / c.zoom;
      return { ...c, cx: Math.max(hw, Math.min(RW - hw, c.cx)), cy: Math.max(hh, Math.min(RH - hh, c.cy)) };
    };
    const cs = sh.cam ?? {};
    let from = clampCam(camOf(cs)), to = null;
    if (cs.move === 'push') to = clampCam({ ...from, zoom: from.zoom * 1.28 });
    else if (cs.move === 'pull') { to = from; from = clampCam({ ...from, zoom: from.zoom * 1.3 }); }
    else if ((cs.move === 'pan' || cs.move === 'whip') && cs.to) to = clampCam(camOf({ ...cs, on: cs.to }));
    else if (cs.move === 'follow' && shot.chars[0]?.segs.find((s) => s.path)) { const sg = shot.chars[0].segs.find((s) => s.path); to = clampCam({ ...from, cx: sg.path.to[0] }); }
    // (owner 2026-12-05) max ±4° and only on panic beats (checks.fixShots drops the rest)
    if (cs.dutch) { const sgn = si % 2 ? -1 : 1; from.rot = 3 * sgn; if (to) to.rot = 4 * sgn; }
    shot.cam = { from, to: to ?? from, ease: cs.move === 'whip' ? 'whip' : 'smooth', shake: sh.fx?.shake ?? (cs.shake ? 3 : 0), sway: cs.preset === 'pov' || cs.sway };
    if (sh.fx?.shards) { shot.particles = [...(shot.particles ?? room.particles ?? []), 'shards']; const g = room.props[sh.fx.shards]?.glass; shot.shardsFrom = g ? [g.x + g.w / 2, g.y + g.h / 2] : [from.cx, from.cy]; shot.shardsAt = sh.fx.shardsAt ?? 0.1; cue('glass_crack', t + shot.shardsAt, 0.8); }

    // ---------------- voice + captions
    const capsFrom = caps.length;
    if (sh.say) {
      speech.push({ shot: si, start: t, length: v, speaker: sh.speaker });
      const words = String(sh.say).split(/\s+/).filter(Boolean);
      const chars = words.reduce((n, w) => n + w.length + 1, 0);
      let at = 0;
      const timed = words.map((w) => { const k = { raw: w, at: t + (at / chars) * v * 0.96 }; at += w.length + 1; return k; });
      // chunks of 1-4 words, broken at punctuation
      const chunks = [];
      let cur = [];
      timed.forEach((w, i) => { cur.push(w); const rest = timed.length - i - 1; if (/[.,!?…:;]$/.test(w.raw.replace(/[[\]{}]/g, '')) || cur.length === 3 && rest !== 1 || cur.length === 4) { chunks.push(cur); cur = []; } });
      if (cur.length) chunks.push(cur);
      chunks.forEach((ck, i) => caps.push({ start: ck[0].at, end: i < chunks.length - 1 ? chunks[i + 1][0].at : t + v + 0.35, words: ck.map((w) => ({ ...colourOf(w.raw), at: w.at })) }));
    }
    if (sh.reveal) {
      const side = sh.reveal === 'savior' ? 'savior' : 'nightmare';
      const rv = { at: t + 0.15, dur: Math.min(2.2, dur - 0.1), side, name: names[side] };
      reveals.push(rv);
      // (owner 2026-12-05 round 4) never the same name twice on screen: while the banner shows the name, this shot's
      // captions drop those words (the voice still says them)
      const norm = (s) => String(s).toLowerCase().replace(/[^a-zäöå]/g, '');
      const tokens = String(rv.name ?? '').split(/[\s-]+/).map(norm).filter((w) => w.length > 1);
      for (let ci = capsFrom; ci < caps.length; ci++) {
        const c = caps[ci];
        if (c.end <= rv.at || c.start >= rv.at + rv.dur) continue;
        const keep = c.words.filter((w) => !tokens.some((tk) => norm(w.text).startsWith(tk)));
        if (keep.length !== c.words.length) { nameDupes.push({ at: Math.round(c.start * 100) / 100, removed: c.words.length - keep.length }); c.words = keep; }
      }
      for (let ci = caps.length - 1; ci >= capsFrom; ci--) if (!caps[ci].words.length) caps.splice(ci, 1);
      cue('sub_boom', t + 0.15, 0.7); cue('stinger', t + 0.15, 0.55);
    }
    if (sh.trans === 'flash_white' || sh.trans === 'flash_red') cue('impact', t, 0.35);
    if (sh.trans === 'glitch') cue('zap', t, 0.35);
    for (const s of sh.sfx ?? []) {
      const [name, at = 0, gain = 0.4] = Array.isArray(s) ? s : [s];
      cue(name, t + at, gain);
    }
    shot.end = t + dur;
    shots.push(shot);
    // props after the shot's events carry on
    for (const [, name, state] of propEvents) props[name] = state;
    t += dur;
  });
  // (round 5) the end card waits for the last caption to finish (the last story shot holds), never two text layers
  const lastCap = caps.reduce((m, c) => Math.max(m, c.end), 0);
  const lastShot = shots.at(-1);
  if (lastShot && lastCap + 0.1 > t) { lastShot.end = lastCap + 0.1; t = lastShot.end; }
  for (const c of caps) c.end = Math.min(c.end, t);
  shots.push({ kind: 'end', start: t, end: t + endSeconds });
  cue('boom', t, 0.4);
  const duration = Math.round((t + endSeconds) * 100) / 100;
  return {
    T: { duration, hook: hook ? { nightmare: script.nightmare, savior: script.savior, question: script.hook_question, hidden: script.hidden ?? [] } : null, shots, caps, reveals, title: script.title, question: script.question },
    cues, speech, fallbacks, framing, nameDupes,
  };
}
