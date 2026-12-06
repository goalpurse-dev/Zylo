// NIGHTMARE WHEEL: draws one story shot (a room + its characters + lights + particles) at shot time `tau`.
// Shot (compiled by compile.mjs): { room, cam:{ from, to, ease, shake, dutch, sway }, props:{ name: state }, propEvents:[[at, prop, state]],
//   lights:{ id: 'on'|'off'|'flicker' }, dark (extra darkness 0..1), chars:[{ id, base, segs, stone, tint, hidden }], fx:[...] }
import { drawRig, drawRigLit, edgeLight, pointOn, hash, clamp, smooth, mix } from './rig.js';
import { sampleClip, blendFrames, ticAt } from './actions.js';
import { stateOf, floorShadow, floorGap } from './puppet.js';
import { HELD } from './held.js';

const path = new Map();
const P2D = (d) => { let p = path.get(d); if (!p) { p = new Path2D(d); path.set(d, p); } return p; };
export const frameBoxes = [];
export const SCALE = 1.5; // logical 720 x 1280 -> canvas 1080 x 1920

let layer, lctx, dark, dctx;
function buffers(w, h) {
  if (!layer || layer.width !== w) { layer = new OffscreenCanvas(w, h); lctx = layer.getContext('2d'); dark = new OffscreenCanvas(w, h); dctx = dark.getContext('2d'); }
}

export function drawShapes(ctx, shapes, t = 0) {
  for (const s of shapes) {
    ctx.save();
    if (s.alpha != null) ctx.globalAlpha *= s.alpha;
    if (s.glow) { ctx.shadowColor = s.fill; ctx.shadowBlur = 18; }
    ctx.fillStyle = s.fill;
    ctx.fill(P2D(s.d));
    if (s.noise) {
      // TV static: random grey bars inside the shape's box
      const m = /M([\d.-]+) ([\d.-]+)/.exec(s.d);
      ctx.clip(P2D(s.d));
      const x0 = Number(m[1]) - 10, y0 = Number(m[2]);
      for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(${hash(i, t * 60 | 0) > 0.5 ? 255 : 30},${hash(i, 3 + (t * 60 | 0)) * 255 | 0},255,0.5)`; ctx.fillRect(x0 + hash(i, t * 30 | 0) * 240, y0 + hash(i * 3, t * 30 | 0) * 140, 30 + hash(i, 9) * 60, 3); }
    }
    ctx.restore();
  }
}

/** the prop state at shot time tau (state at shot start, then timed events) */
export function propState(shot, name, tau) {
  let s = shot.props?.[name];
  for (const [at, prop, state] of shot.propEvents ?? []) if (prop === name && tau >= at) s = state;
  return s;
}

function propShapes(room, shot, name, tau) {
  const p = room.props[name];
  if (!p) return [];
  if (p.needs) for (const [other, ok] of Object.entries(p.needs)) if (!ok.includes(propState(shot, other, tau) ?? room.props[other]?.default)) return [];
  const s = propState(shot, name, tau) ?? p.default;
  return p.states[s] ?? p.states.on ?? p.states[p.default] ?? [];
}

// ---------------------------------------------------------------- characters
/** evaluate a character at shot time tau -> { st, rig, ch, frame, pos } */
export function evalChar(rigs, ch, tau) {
  const rig = rigs[ch.id];
  const pos0 = (t) => {
    let p = [ch.base.x, ch.base.y];
    for (const sg of ch.segs) if (sg.path && t >= sg.start) {
      const u = clamp((t - sg.start) / Math.max(0.01, sg.end - sg.start), 0, 1);
      const e = sg.path.hops ? Math.ceil(u * sg.path.hops - 1e-6) / sg.path.hops : sg.path.ease === 'linear' ? u : smooth(u);
      p = [sg.path.from[0] + (sg.path.to[0] - sg.path.from[0]) * e, sg.path.from[1] + (sg.path.to[1] - sg.path.from[1]) * e - (sg.path.arc ?? 0) * Math.sin(Math.PI * u)];
    }
    return p;
  };
  let active = null, prev = null;
  for (const sg of ch.segs) if (tau >= sg.start && (tau < sg.end || sg.hold)) { prev = active; active = sg; }
  const frameOfSeg = (sg) => {
    if (!sg) {
      const tic = ticAt(rig.motion?.tics, rig.seed, tau);
      if (tic && rig.actions[tic.tic.action]) return sampleClip(rig.actions[tic.tic.action], tic.u * rig.actions[tic.tic.action].dur * 0.6, { intensity: 0.8 }, rig.motion);
      return sampleClip(rig.actions[ch.base.idle ?? 'idle'] ?? rig.actions.idle, tau + (ch.base.phase ?? 0), {}, rig.motion);
    }
    if (sg.pose) return { pose: sg.pose, root: [0, 0], rot: 0, swaps: sg.swaps ?? {}, fx: {}, view: null, ik: null };
    const clip = rig.actions[sg.clip] ?? rig.actions.idle;
    const f = sampleClip(clip, tau - sg.start, sg.params ?? {}, rig.motion);
    if (sg.swaps) f.swaps = { ...f.swaps, ...sg.swaps };
    return f;
  };
  // stone freezes the body: sample at the moment it turned (or the shot start for one carried over)
  if (ch.stone && tau > ch.stone[1]) tau = Math.max(0, ch.stone[1]);
  let f = frameOfSeg(active);
  if (active && tau - active.start < 0.16) f = blendFrames(frameOfSeg(prev), f, (tau - active.start) / 0.16);
  // pushed by a beam (water spout): slides back fast, then stays there
  const shove = (u) => (ch.push ? ch.push[2] * 280 * smooth(clamp((u - ch.push[0]) / Math.max(0.01, ch.push[1] - ch.push[0]), 0, 1)) : 0);
  const pos = (u) => { const q = pos0(u); return [q[0] + shove(u), q[1]]; };
  const p = pos(tau), p0 = pos(tau - 0.06);
  const vel = [(p[0] - p0[0]) / 0.06 / (ch.base.scale ?? 1), (p[1] - p0[1]) / 0.06];
  const flip = active?.flip ?? ch.base.flip;
  const look = active?.look ?? ch.base.look ?? [0, 0];
  const stone = ch.stone ? clamp((tau - ch.stone[0]) / Math.max(0.01, ch.stone[1] - ch.stone[0]), 0, 1) : 0;
  const base = { x: p[0], y: p[1], scale: ch.base.scale, flip, view: active?.view ?? ch.base.view, look, vel, stone, tint: ch.tint, swaps: ch.base.swaps, alpha: (ch.alpha ?? 1) * (ch.fade ? 1 - clamp((tau - ch.fade[0]) / Math.max(0.01, ch.fade[1] - ch.fade[0]), 0, 1) : 1) };
  if (stone >= 1) { base.breathe = 0; base.blink = false; f = { ...f, pose: ch.stonePose ?? f.pose }; }
  const extra = active?.ik ? { ik: active.ik } : {};
  const st = stateOf(rig, base, f, tau, extra);
  return { st, rig, ch, frame: f, pos: p, active };
}

/** where a character draws: in a glass (reflection), in the water, or on the floor */
function drawCharacter(ctx, room, shot, e, tau) {
  const { st, rig, ch } = e;
  const inProp = e.active?.in ?? ch.base.in;
  const glass = inProp ? room.props[inProp]?.glass : null;
  const fx = st.fx ?? {};
  const rim = rig.role === 'nightmare' ? '#ff2a2a' : rig.role === 'savior' ? '#3d8bff' : '#7fd6ff';
  // everything goes on a layer first so effects (rim, glitch, cracks, glass) apply to the silhouette
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.clearRect(0, 0, layer.width, layer.height);
  lctx.setTransform(ctx.getTransform());
  let s2 = st;
  if (glass) {
    // inside the glass: centred, upper body filling it, cool tint
    const k = (glass.h / 150) / (rig.scale?.draw ?? 1);
    s2 = { ...st, x: glass.x + glass.w / 2 + (ch.base.glassDx ?? 0) * glass.w, y: glass.y + glass.h * (ch.base.glassFeet ?? 1.95), scale: k, tint: { color: '#3c5a66', k: 0.22 } };
    lctx.save();
    lctx.beginPath(); lctx.rect(glass.x, glass.y, glass.w, glass.h); lctx.clip();
    drawRig(lctx, rig, s2);
    lctx.restore();
    if (fx.reach > 0) drawRig(lctx, rig, { ...s2, only: ['armUR', 'armLR', 'handR'] });
  } else {
    if (!ch.base.water && !(rig.scale?.ground > 0)) floorShadow(lctx, rig, st.x - (e.frame.root[0] * (st.scale ?? 1)), ch.base.y, st.scale * (rig.scale?.draw ?? 1), st.alpha ?? 1);
    if (ch.base.water) { lctx.save(); lctx.beginPath(); lctx.rect(-5000, -5000, 10000, 5000 + ch.base.water); lctx.clip(); }
    drawRig(lctx, rig, s2);
    if (ch.base.water) lctx.restore();
  }
  // petrify cracks over the silhouette
  if (st.stone > 0.3) {
    lctx.save(); lctx.globalCompositeOperation = 'source-atop'; lctx.globalAlpha = clamp((st.stone - 0.3) / 0.7, 0, 1);
    lctx.strokeStyle = '#2d3136'; lctx.lineWidth = 2;
    const cx = s2.x, top = s2.y - 300 * s2.scale * (rig.scale?.draw ?? 1);
    for (let i = 0; i < 14; i++) {
      lctx.beginPath();
      let x = cx + (hash(i, 1) - 0.5) * 120 * s2.scale, y = top + hash(i, 2) * 300 * s2.scale;
      lctx.moveTo(x, y);
      for (let j = 0; j < 4; j++) { x += (hash(i, j + 5) - 0.5) * 40 * s2.scale; y += hash(i, j + 9) * 30 * s2.scale; lctx.lineTo(x, y); }
      lctx.stroke();
    }
    lctx.restore();
  }
  // the edge light: a moonlit rim on the upper-left outline (not on stone or inside a glass)
  if (!st.stone && !glass) { const px = Math.max(2.5, Math.min(10, 3.2 * (st.scale ?? 1) * (rig.scale?.draw ?? 1) * Math.abs(lctx.getTransform().a))); edgeLight(lctx, layer, rig.palette?.rim ?? '#d6e4ff', -px, -px * 1.2, 0.7); }
  // onto the frame: rim glow (nightmare red / savior blue), then glitch copies
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (rim && !st.stone) { ctx.shadowColor = rim; ctx.shadowBlur = rig.role ? 22 : 12; }
  const glitch = Math.max(fx.glitch ?? 0, ch.base.glitch ?? 0);
  if (glitch > 0.05) {
    const off = 10 * glitch * (hash(Math.floor(tau * 24), 4) > 0.3 ? 1 : -1);
    ctx.globalAlpha = 0.55 * glitch;
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'sepia(1) saturate(8) hue-rotate(-50deg)';
    ctx.drawImage(layer, off, 0);
    ctx.filter = 'sepia(1) saturate(8) hue-rotate(140deg)';
    ctx.drawImage(layer, -off, 2);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (hash(Math.floor(tau * 24), 8) < glitch * 0.5) { ctx.restore(); return; } // a dropped frame
  }
  // illusion copies (Kitsune): faint ghost copies of the silhouette drifting to both sides
  const copies = e.copies ?? 0;
  if (copies > 0.05) {
    const save = ctx.globalAlpha;
    for (const [dx, a] of [[-230, 0.4], [230, 0.4], [-430, 0.22], [430, 0.22]]) { ctx.globalAlpha = a * copies * (0.8 + 0.2 * Math.sin(tau * 6 + dx)); ctx.drawImage(layer, dx * copies * (st.scale ?? 1), 0); }
    ctx.globalAlpha = save;
  }
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
  // ripples around a body in the water
  if (ch.base.water) {
    ctx.save(); ctx.strokeStyle = 'rgba(190,220,235,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const u = ((tau * 0.6 + i / 3) % 1); ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.ellipse(st.x, ch.base.water, 50 + u * 140 * st.scale, 8 + u * 18, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (fx.splash > 0.1) { ctx.fillStyle = 'rgba(200,230,245,0.8)'; for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.arc(st.x + (hash(i, 1) - 0.5) * 200, ch.base.water - hash(i, 2) * 120 * fx.splash, 3 + hash(i, 3) * 4, 0, 7); ctx.fill(); } }
    ctx.restore();
  }
}

/** the gaze beam (Medusa) from the eyes to a target point */
function beam(ctx, from, to, k, tau, color) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  const [r, gg, b] = color ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) : [180, 255, 180];
  g.addColorStop(0, `rgba(${Math.min(255, r + 30)},${Math.min(255, gg + 30)},${Math.min(255, b + 30)},${0.9 * k})`); g.addColorStop(1, `rgba(${r},${gg},${b},${0.25 * k})`);
  ctx.strokeStyle = g; ctx.lineCap = 'round';
  for (const [w, a] of [[46, 0.25], [20, 0.5], [7, 1]]) { ctx.globalAlpha = a * (0.85 + 0.15 * Math.sin(tau * 40)); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to); ctx.stroke(); }
  ctx.restore();
}

// ---------------------------------------------------------------- lights
function flickerOf(kind, t, seed = 1) {
  if (kind === 'buzz') { const n = hash(Math.floor(t * 14), seed); return n < 0.12 ? 0.1 : n < 0.2 ? 0.55 : 1; }
  if (kind === 'candle') return 0.85 + 0.15 * Math.sin(t * 9 + seed) * Math.sin(t * 5.3);
  if (kind === 'screen') return 0.9 + 0.1 * hash(Math.floor(t * 8), seed);
  if (kind === 'pulse') return 0.6 + 0.4 * Math.abs(Math.sin(t * 5));
  return 1;
}

function lightsOn(room, shot, tau) {
  const out = [];
  for (const L of room.lights ?? []) {
    const forced = shot.lights?.[L.id];
    if (forced === 'off') continue;
    if (L.prop && !forced) { const s = propState(shot, L.prop, tau) ?? room.props[L.prop]?.default; if (!L.on.includes(s)) continue; }
    if (L.needs) { let ok = true; for (const [p, list] of Object.entries(L.needs)) if (!list.includes(propState(shot, p, tau) ?? room.props[p]?.default)) ok = false; if (!ok) continue; }
    const fl = forced === 'flicker' ? 'buzz' : L.flicker;
    const s = L.prop ? propState(shot, L.prop, tau) : null;
    out.push({ ...L, k: L.k * flickerOf(s === 'flicker' ? 'buzz' : fl, tau, L.id.length) });
  }
  return out;
}

// ---------------------------------------------------------------- the shot
export function drawShot(ctx, W, H, rigs, room, shot, tau, state = {}) {
  buffers(W, H);
  const cam = camAt(shot.cam, tau, shot.end - shot.start);
  ctx.save();
  ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, W, H);
  const z = cam.zoom * SCALE;
  ctx.translate(W / 2, H / 2);
  if (cam.rot) ctx.rotate((cam.rot * Math.PI) / 180);
  ctx.scale(z, z);
  ctx.translate(-cam.cx, -cam.cy);
  const light = lightsOn(room, shot, tau);
  // 1. back layer + back props
  drawShapes(ctx, room.layers.back, tau);
  for (const name of Object.keys(room.props)) if ((room.props[name].z ?? 'back') === 'back') drawShapes(ctx, propShapes(room, shot, name, tau), tau);
  // fog message on a glass
  for (const [name, p] of Object.entries(room.props)) {
    const msg = shot.fogText?.[name];
    if (!p.glass || !msg || propState(shot, name, tau) !== 'message') continue;
    ctx.save(); ctx.font = `${p.glass.h * 0.2}px Anton`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(60,70,75,0.75)';
    const shown = msg.slice(0, Math.ceil(msg.length * clamp((tau - (shot.fogAt ?? 0)) / 1.2, 0, 1)));
    ctx.translate(p.glass.x + p.glass.w / 2, p.glass.y + p.glass.h * 0.55); ctx.rotate(-0.04); ctx.fillText(shown, 0, 0); ctx.restore();
  }
  drawShapes(ctx, room.layers.mid ?? [], tau);
  for (const name of Object.keys(room.props)) if (room.props[name].z === 'mid') drawShapes(ctx, propShapes(room, shot, name, tau), tau);
  const evals = (shot.chars ?? []).filter((c) => rigs[c.id] && !c.hidden).map((c) => evalChar(rigs, c, tau));
  evals.sort((a, b) => ((a.active?.in ?? a.ch.base.in) ? -1 : 0) - ((b.active?.in ?? b.ch.base.in) ? -1 : 0) || a.ch.base.y - b.ch.base.y);
  const camM = ctx.getTransform();
  ctx.restore();
  // 2. darkness over the ROOM only (characters get a light share later, so faces always read). Night is a teal-blue
  //    colour, never a crush to black: the mask is capped and tinted.
  const toScreen = ([x, y]) => { const dx = (x - cam.cx) * z, dy = (y - cam.cy) * z; const c = Math.cos((cam.rot ?? 0) * Math.PI / 180), s = Math.sin((cam.rot ?? 0) * Math.PI / 180); return [W / 2 + dx * c - dy * s, H / 2 + dx * s + dy * c]; };
  const extra = [];
  for (const e of evals) {
    if (e.st.fx?.phone > 0.5) extra.push({ kind: 'point', at: pointOn(e.rig, e.st, 'handR', [0, 16]), r: 150, color: '#a9d8ff', k: 0.75 });
    if (e.st.fx?.cone > 0.5 || e.st.swaps?.holdR === 'flashlight') { const a = pointOn(e.rig, e.st, 'handR', [0, 28]), b = pointOn(e.rig, e.st, 'handR', [0, 60]); extra.push({ kind: 'cone', at: a, dir: Math.atan2(b[1] - a[1], b[0] - a[0]), r: 700, spread: 0.32, color: '#fff2c4', k: 0.95 }); }
    if (e.st.swaps?.eyes === 'glow' || (e.st.fx?.glow ?? 0) > 0.3) extra.push({ kind: 'point', at: pointOn(e.rig, e.st, 'head', [0, -36]), r: 120, color: e.rig.role === 'savior' ? '#c8ffb8' : '#ff4040', k: 0.6 });
  }
  const darkness = clamp(0.12 + (1 - room.ambient + (shot.dark ?? 0)) * 0.62, 0, 0.8);
  dctx.setTransform(1, 0, 0, 1, 0, 0);
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, W, H);
  dctx.fillStyle = `rgba(10,22,40,${darkness})`;
  dctx.fillRect(0, 0, W, H);
  dctx.globalCompositeOperation = 'destination-out';
  const all = [...light, ...extra];
  for (const L of all) lightHole(dctx, L, toScreen, z);
  ctx.drawImage(dark, 0, 0);
  // 3. characters (back lane first; reflections before everyone), throws, beams, front props, particles
  ctx.save();
  ctx.setTransform(camM);
  // an illusion (fx.copies) multiplies the kid when the kid is in the shot, else the caster itself
  const illusion = Math.max(0, ...evals.map((x) => x.st.fx?.copies ?? 0));
  if (illusion > 0.05) { const kid = evals.find((x) => x.ch.id === 'you'); for (const x of evals) x.copies = kid ? (x === kid ? illusion : 0) : (x.st.fx?.copies ?? 0); }
  for (const e of evals) if (e.ch.base.y > -1e6) drawCharacter(ctx, room, shot, e, tau);
  // held props flying (throws): [{ from char, at, to:[x,y], what }]
  for (const th of shot.throws ?? []) {
    const u = (tau - th.at) / th.dur;
    if (u < 0 || u > 1.4) continue;
    const e = evals.find((x) => x.ch.id === th.by);
    const from = th.from ?? (e ? pointOn(e.rig, e.st, 'handR') : th.to);
    const k = Math.min(u, 1);
    const x = from[0] + (th.to[0] - from[0]) * k, y = from[1] + (th.to[1] - from[1]) * k - Math.sin(Math.PI * k) * 160;
    if (u <= 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(u * 14); ctx.scale(2.2, 2.2); drawShapes(ctx, (HELD[th.what] ?? []).map((s) => ({ ...s, fill: s.fill })), tau); ctx.restore(); }
    else if (th.splash) { ctx.save(); ctx.fillStyle = 'rgba(200,230,245,0.85)'; for (let i = 0; i < 26; i++) { const a = hash(i, 5) * Math.PI; const r = (u - 1) * 600 * (0.4 + hash(i, 6)); ctx.beginPath(); ctx.arc(th.to[0] + Math.cos(a) * r, th.to[1] - Math.sin(a) * r + (u - 1) * (u - 1) * 900, 4, 0, 7); ctx.fill(); } ctx.restore(); }
  }
  for (const e of evals) {
    const k = e.st.fx?.beam ?? 0;
    if (k < 0.05 || !e.active?.target) continue;
    const eyes = pointOn(e.rig, e.st, 'head', [e.st.view === 'side' ? 20 : 0, -36]);
    beam(ctx, eyes, e.active.target, k, tau, e.rig.beamColor);
  }
  for (const name of Object.keys(room.props)) if (room.props[name].z === 'fore') drawShapes(ctx, propShapes(room, shot, name, tau), tau);
  drawShapes(ctx, room.layers.fore ?? [], tau);
  particles(ctx, room, shot, cam, tau);
  ctx.restore();
  // 4. the characters' share of the darkness (keeps them in the room's light, but faces stay readable) + coloured glow
  ctx.save(); ctx.globalAlpha = 0.3; ctx.drawImage(dark, 0, 0); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const L of all) lightGlow(ctx, L, toScreen, z);
  ctx.restore();
  // room tint + vignette
  ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = room.tint ?? '#1a2744'; ctx.globalAlpha = 0.5; ctx.fillRect(0, 0, W, H); ctx.restore();
  // on-screen head + body boxes of every visible character (canvas px): captions + name banners keep off them,
  // and the after-render check counts frames where they don't (owner 2026-12-05)
  boxesOf(evals, toScreen, z, W, H);
  return { cam, evals };
}

/** the on-screen head + body boxes of every visible character into frameBoxes (canvas px) */
function boxesOf(evals, toScreen, z, W, H) {
  frameBoxes.length = 0;
  for (const e of evals) {
    if (e.ch.reflection || (e.st.alpha ?? 1) < 0.25) continue;
    const k = (e.st.scale ?? 1) * (e.rig.scale?.draw ?? 1) * z;
    const head = toScreen(pointOn(e.rig, e.st, 'head', [0, -(e.rig.dims?.headY ?? 30)])), feet = toScreen([e.st.x, e.st.y]);
    const hr = Math.max(24, (e.rig.dims?.headR ?? 30) * k * 1.35), hw = Math.max(hr, Math.abs(feet[1] - head[1]) * 0.32);
    const head4 = [head[0] - hr, head[1] - hr * 1.2, head[0] + hr, head[1] + hr];
    const body = [Math.min(head[0], feet[0]) - hw, head4[1], Math.max(head[0], feet[0]) + hw, Math.max(feet[1], head4[3])];
    if (body[2] < 0 || body[0] > W || body[3] < 0 || body[1] > H) continue;
    // (round 8) view: a back turned to the camera shows no face; air: a turned-over body off its floor (screen px)
    const lying = Math.abs(e.st.rot ?? 0) >= 45 && !(e.rig.scale?.ground > 0) && !e.ch.base.water && !(e.active?.in ?? e.ch.base.in);
    frameBoxes.push({ id: e.ch.id, head: head4, body, face: head, faceR: hr, view: e.st.view, air: lying ? Math.abs(floorGap(e.rig, e.st, e.pos[1])) * z : 0 });
  }
}

/** (round 5, Fly) the same boxes WITHOUT painting a pixel (the overlay planner samples thousands of moments; on a
 *  machine with no GPU painting each one took ~0.2 s) */
export function shotBoxes(W, H, rigs, shot, tau) {
  const cam = camAt(shot.cam, tau, shot.end - shot.start);
  const z = cam.zoom * SCALE;
  const evals = (shot.chars ?? []).filter((c) => rigs[c.id] && !c.hidden).map((c) => evalChar(rigs, c, tau));
  evals.sort((a, b) => ((a.active?.in ?? a.ch.base.in) ? -1 : 0) - ((b.active?.in ?? b.ch.base.in) ? -1 : 0) || a.ch.base.y - b.ch.base.y);
  const toScreen = ([x, y]) => { const dx = (x - cam.cx) * z, dy = (y - cam.cy) * z; const c = Math.cos((cam.rot ?? 0) * Math.PI / 180), s = Math.sin((cam.rot ?? 0) * Math.PI / 180); return [W / 2 + dx * c - dy * s, H / 2 + dx * s + dy * c]; };
  boxesOf(evals, toScreen, z, W, H);
}

function lightHole(c, L, toScreen, z) {
  const [x, y] = toScreen(L.at);
  const r = L.r * z;
  if (L.kind === 'cone') {
    c.save(); c.translate(x, y); c.rotate(L.dir);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(0,0,0,${L.k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, -L.spread, L.spread); c.closePath(); c.fill(); c.restore();
    return;
  }
  if (L.kind === 'window') {
    const [x2, y2] = toScreen(L.to);
    const g = c.createLinearGradient(x, y, x2, y2); g.addColorStop(0, `rgba(0,0,0,${L.k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(x - r * 0.35, y - r * 0.4); c.lineTo(x + r * 0.35, y - r * 0.4); c.lineTo(x2 + r * 0.5, y2); c.lineTo(x2 - r * 0.3, y2); c.closePath(); c.fill();
  }
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(0,0,0,${L.k})`); g.addColorStop(0.5, `rgba(0,0,0,${L.k * 0.45})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}

function lightGlow(c, L, toScreen, z) {
  const [x, y] = toScreen(L.at);
  const r = L.r * z * 0.7;
  const col = L.color;
  const rgb = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16)).join(',');
  if (L.kind === 'cone') {
    c.save(); c.translate(x, y); c.rotate(L.dir);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, L.r * z); g.addColorStop(0, `rgba(${rgb},${0.35 * L.k})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, L.r * z, -L.spread, L.spread); c.closePath(); c.fill(); c.restore();
    return;
  }
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${0.22 * L.k})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}

function particles(ctx, room, shot, cam, tau) {
  const kinds = shot.particles ?? room.particles ?? [];
  const W = 720 / cam.zoom, H = 1280 / cam.zoom, x0 = cam.cx - W / 2, y0 = cam.cy - H / 2;
  ctx.save();
  for (const kind of kinds) {
    if (kind === 'dust') { ctx.fillStyle = 'rgba(220,220,200,0.35)'; for (let i = 0; i < 40; i++) { const x = x0 + ((hash(i, 1) * W + tau * 8 * (hash(i, 2) - 0.5)) % W + W) % W; const y = y0 + ((hash(i, 3) * H + tau * 6) % H); ctx.beginPath(); ctx.arc(x, y, 1.2 + hash(i, 4) * 1.5, 0, 7); ctx.fill(); } }
    if (kind === 'mist') { for (let i = 0; i < 6; i++) { const x = ((hash(i, 1) * 2400 + tau * 14 * (1 + hash(i, 2))) % 2400) - 300; const y = 880 + hash(i, 3) * 260; const g = ctx.createRadialGradient(x, y, 0, x, y, 320); g.addColorStop(0, 'rgba(170,190,205,0.16)'); g.addColorStop(1, 'rgba(170,190,205,0)'); ctx.fillStyle = g; ctx.fillRect(x - 320, y - 320, 640, 640); } }
    if (kind === 'rain') { ctx.strokeStyle = 'rgba(180,200,230,0.35)'; ctx.lineWidth = 1.5; for (let i = 0; i < 90; i++) { const x = x0 + hash(i, 1) * W; const y = y0 + ((hash(i, 2) * H + tau * 900) % H); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 26); ctx.stroke(); } }
    if (kind === 'snow') { ctx.fillStyle = 'rgba(240,245,255,0.8)'; for (let i = 0; i < 110; i++) { const r = 1.5 + hash(i, 4) * 3.2; const x = x0 + ((hash(i, 1) * W + Math.sin(tau * 0.8 + i) * 30 + tau * 18) % W + W) % W; const y = y0 + ((hash(i, 2) * H + tau * (50 + r * 22)) % H); ctx.globalAlpha = 0.5 + hash(i, 5) * 0.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
    if (kind === 'stream' && room.water) {
      // running water: light streaks flowing left -> right across the river band (the surface down to the bottom)
      const top = room.water.surface - 90, span = room.size[0] + 400;
      ctx.lineCap = 'round';
      for (let i = 0; i < 70; i++) { const y = top + hash(i, 3) * (room.size[1] - top); const x = ((hash(i, 1) * span + tau * (160 + hash(i, 2) * 180)) % span) - 200; const len = 30 + hash(i, 4) * 90; ctx.strokeStyle = `rgba(170,205,230,${0.12 + hash(i, 5) * 0.3})`; ctx.lineWidth = 1.5 + hash(i, 6) * 2.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + Math.sin(i) * 2); ctx.stroke(); }
    }
    if (kind === 'drips') { ctx.fillStyle = 'rgba(190,230,255,0.7)'; for (let i = 0; i < 6; i++) { const x = (shot.dripX ?? cam.cx) + (hash(i, 1) - 0.5) * 120; const y = (shot.dripY ?? cam.cy) + ((tau * 260 + hash(i, 2) * 300) % 300); ctx.beginPath(); ctx.ellipse(x, y, 2.4, 5, 0, 0, 7); ctx.fill(); } }
    if (kind === 'shards') { const t0 = shot.shardsAt ?? 0; const u = tau - t0; if (u > 0 && u < 1.6) { ctx.fillStyle = 'rgba(225,240,245,0.9)'; for (let i = 0; i < 30; i++) { const a = hash(i, 1) * Math.PI * 2; const sp = 200 + hash(i, 2) * 500; const x = shot.shardsFrom[0] + Math.cos(a) * sp * u; const y = shot.shardsFrom[1] + Math.sin(a) * sp * u + 700 * u * u; ctx.save(); ctx.translate(x, y); ctx.rotate(u * 9 + i); ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(8, 0); ctx.lineTo(-2, 6); ctx.closePath(); ctx.fill(); ctx.restore(); } } }
  }
  ctx.restore();
}

/** camera at tau: from -> to over the shot, plus shake / dutch / handheld sway */
export function camAt(cam, tau, dur) {
  const u = clamp(tau / Math.max(0.01, dur), 0, 1);
  const e = cam.ease === 'linear' ? u : cam.ease === 'whip' ? (u < 0.25 ? smooth(u / 0.25) : 1) : smooth(u);
  const a = cam.from, b = cam.to ?? cam.from;
  const c = { cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, zoom: a.zoom * Math.pow(b.zoom / a.zoom, e), rot: (a.rot ?? 0) + ((b.rot ?? 0) - (a.rot ?? 0)) * e };
  if (cam.shake) { const k = cam.shake * Math.max(0, 1 - tau / 0.6); c.cx += (hash(Math.floor(tau * 30), 1) - 0.5) * 30 * k; c.cy += (hash(Math.floor(tau * 30), 2) - 0.5) * 30 * k; }
  if (cam.sway) { c.cx += Math.sin(tau * 1.3) * 6; c.cy += Math.sin(tau * 1.7) * 5; c.rot += Math.sin(tau * 0.9) * 0.6; }
  return c;
}

export { mix };
