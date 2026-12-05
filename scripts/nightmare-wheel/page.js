// NIGHTMARE WHEEL: the frame page (headless Chrome). Node calls loadVideo(data) once, then captureFrame(t) per frame.
// data: { rigs, rooms, T: { duration, hook:{ nightmare, savior, question } | null, offset, shots, caps, reveals, title, question } }
import { drawShot, SCALE, frameBoxes } from './scene.js';
import { drawHook, drawInsert, drawCctv, drawCaptions, drawReveal, drawEnd, finish, captionBand, REVEAL_BAND } from './overlays.js';
import { HOOK } from './hook.js';

const canvas = document.getElementById('frame');
const ctx = canvas.getContext('2d');
let D = null;

window.loadVideo = (data) => { D = data; return true; };

/** the picture of a shot (no captions / reveals): scene, insert or end card, plus its auto-lift */
function drawContent(shot, tau, W, H) {
  const { rigs, rooms, T } = D;
  frameBoxes.length = 0;
  if (shot.kind === 'insert') drawInsert(ctx, shot.insert, tau, T);
  else if (shot.kind === 'end') {
    // (owner 2026-12-05) no black end: the last story frame held under the end card
    const last = [...T.shots].reverse().find((s) => s.kind !== 'end');
    if (last) { drawContent(last, Math.max(0, last.end - last.start - 0.02), W, H); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    drawEnd(ctx, tau, T.title, T.question, { under: Boolean(last) });
    frameBoxes.length = 0;
    return;
  }
  else {
    drawShot(ctx, W, H, rigs, rooms[shot.room], shot, tau);
    if (shot.cctv) drawCctv(ctx, shot.cctv.label, shot.cctv.clock, tau);
    if (shot.insertOver) { ctx.save(); ctx.globalAlpha = 0.92; drawInsert(ctx, shot.insertOver, tau, T); ctx.restore(); }
  }
  applyLift(shot.lift, W, H);
}

/** auto-lift (set by the render's brightness probe): a gain (the picture added onto itself, keeps contrast and colour)
 *  then, only if still needed, a little cool screen to open the shadows */
function applyLift(lift, W, H) {
  if (!lift) return;
  const { g = 0, s = 0, d = 0 } = typeof lift === 'number' ? { s: lift } : lift;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (g > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, g); ctx.drawImage(canvas, 0, 0); }
  if (d > 0) { ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${Math.min(0.6, d)})`; ctx.fillRect(0, 0, W, H); }
  if (s > 0) { ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = `rgba(150,170,195,${Math.min(0.5, s)})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}

const small = new OffscreenCanvas(54, 96), sctx = small.getContext('2d', { willReadFrequently: true });
const lumaOfCanvas = () => {
  sctx.drawImage(canvas, 0, 0, 54, 96);
  const px = sctx.getImageData(0, 0, 54, 96).data;
  let y = 0;
  for (let i = 0; i < px.length; i += 4) y += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  return y / (px.length / 4);
};
/** brightness probe: average luma (0-255) of shot i at a few moments, without captions */
window.probeShot = (i, lift = 0) => {
  const shot = D.T.shots[i];
  const keep = shot.lift; shot.lift = lift;
  const out = [];
  for (const u of [0.2, 0.5, 0.85]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    drawContent(shot, (shot.end - shot.start) * u, canvas.width, canvas.height);
    out.push(lumaOfCanvas());
  }
  shot.lift = keep;
  return out.reduce((a, b) => a + b, 0) / out.length;
};
window.probeHook = (lift) => {
  const out = [];
  for (const t of [0.8, 1.8, 3.2, 4.4, 5.8, 6.6]) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; drawHook(ctx, t, D.T.hook, D.rigs); applyLift(lift, canvas.width, canvas.height); out.push(lumaOfCanvas()); }
  return out.reduce((a, b) => a + b, 0) / out.length;
};
/** a review still: shot i at 55% of its length (with its lift), no captions */
window.drawStill = (i) => { const shot = D.T.shots[i]; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; drawContent(shot, (shot.end - shot.start) * 0.55, canvas.width, canvas.height); return shot.kind ?? 'scene'; };
window.setLifts = (lifts) => { lifts.forEach((v, i) => { if (D.T.shots[i]) D.T.shots[i].lift = v; }); return true; };

const xOverlap = (band, box) => Math.max(0, Math.min(band[1], box[3]) - Math.max(band[0], box[1]));
/** boxes of shot content at time t (scene shots only) */
function boxesAt(t) {
  const shot = D.T.shots.find((s) => t >= s.start && t < s.end);
  if (!shot || shot.kind === 'end') return [];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  drawContent(shot, t - shot.start, canvas.width, canvas.height);
  return frameBoxes.map((b) => ({ ...b }));
}
const CAP_YS = [560, 400, 1480, 760], REVEAL_YS = [1330, 1520, 400];
/** (owner 2026-12-05) captions never over a head, the name banner never over a body: pick the free place per caption /
 *  reveal from boxes sampled across its time; returns the decisions + anything that could not be kept clear */
window.planOverlays = () => {
  const out = { moved: [], blocked: [], cams: [] };
  for (const rv of D.T.reveals ?? []) {
    const boxes = [0.1, 0.4, 0.7, 0.95].flatMap((k) => boxesAt(rv.at + rv.dur * k));
    const score = (y) => boxes.reduce((n, b) => n + xOverlap(REVEAL_BAND(y), b.body), 0);
    const best = REVEAL_YS.map((y) => [y, score(y)]).sort((a, b) => a[1] - b[1] || 0)[0];
    rv.y = best[0];
    if (rv.y !== REVEAL_YS[0]) out.moved.push({ what: 'reveal', at: rv.at, y: rv.y });
    if (best[1] > 0) {
      // no free place: move the camera so the bodies clear the banner (content slides away from it)
      const band = REVEAL_BAND(rv.y), top = rv.y < 960;
      const need = Math.max(...boxes.map((b) => xOverlap(band, b.body))) + 24;
      const si = D.T.shots.findIndex((s) => rv.at >= s.start && rv.at < s.end);
      const shot = D.T.shots[si];
      if (shot?.cam?.from) {
        const dy = (top ? -1 : 1) * need / ((shot.cam.from.zoom ?? 1) * SCALE);
        out.cams.push({ shot: si, dy });
        for (const c of new Set([shot.cam.from, shot.cam.to].filter(Boolean))) c.cy += dy;
      }
      const overlapNow = () => [0.1, 0.4, 0.7, 0.95].flatMap((k) => boxesAt(rv.at + rv.dur * k)).reduce((n, b) => n + xOverlap(band, b.body), 0);
      let left = overlapNow();
      // still covered (the body fills the frame): zoom out a step at a time (max 2) and slide again
      for (let step = 0; left > 0 && step < 2 && shot?.cam?.from; step++) {
        const z = 0.78;
        for (const c of new Set([shot.cam.from, shot.cam.to].filter(Boolean))) c.zoom *= z;
        const bx = [0.1, 0.4, 0.7, 0.95].flatMap((k) => boxesAt(rv.at + rv.dur * k));
        const need2 = Math.max(0, ...bx.map((b) => xOverlap(band, b.body))) + 24;
        const dy = (top ? -1 : 1) * need2 / ((shot.cam.from.zoom ?? 1) * SCALE);
        for (const c of new Set([shot.cam.from, shot.cam.to].filter(Boolean))) c.cy += dy;
        out.cams.push({ shot: si, dy, zoom: z });
        left = overlapNow();
      }
      if (left > 0) out.blocked.push({ what: 'reveal over a body', at: rv.at, px: Math.round(left) });
      else out.moved.push({ what: 'camera', at: rv.at, shot: si, by: Math.round(need) });
    }
  }
  for (const c of D.T.caps) {
    const ts = [c.start + 0.02, (c.start + c.end) / 2, c.end - 0.05];
    const boxes = ts.flatMap((t) => boxesAt(t));
    const reveals = (D.T.reveals ?? []).filter((rv) => rv.at < c.end && rv.at + rv.dur > c.start).map((rv) => REVEAL_BAND(rv.y ?? 1330));
    const score = (y) => { const band = captionBand(ctx, c, y); return boxes.reduce((n, b) => n + xOverlap(band, b.head), 0) + reveals.reduce((n, r) => n + Math.max(0, Math.min(band[1], r[1]) - Math.max(band[0], r[0])) * 3, 0); };
    const best = CAP_YS.map((y) => [y, score(y)]).sort((a, b) => a[1] - b[1])[0];
    c.y = best[0];
    if (c.y !== CAP_YS[0]) out.moved.push({ what: 'caption', at: Math.round(c.start * 100) / 100, y: c.y });
    if (best[1] > 0) out.blocked.push({ what: 'caption over a head', at: Math.round(c.start * 100) / 100, px: Math.round(best[1]) });
  }
  out.capY = D.T.caps.map((c) => c.y); out.revealY = (D.T.reveals ?? []).map((r) => r.y);
  return out;
};
window.setOverlays = (caps, reveals) => { caps.forEach((y, i) => { if (D.T.caps[i]) D.T.caps[i].y = y; }); reveals.forEach((y, i) => { if (D.T.reveals[i]) D.T.reveals[i].y = y; }); return true; };
/** after-render check, frame by frame: caption over a head, banner over a body, story frames with nobody, black frames */
const frameLog = { capHead: 0, revealBody: 0, empty: 0, black: [], frames: 0, emptyRuns: [] };
let emptyRun = null;
window.frameLog = () => { if (emptyRun) { frameLog.emptyRuns.push(emptyRun); emptyRun = null; } return frameLog; };
function checkFrame(t, shot) {
  frameLog.frames++;
  const boxes = frameBoxes.map((b) => b);
  const c = D.T.caps.find((k) => t >= k.start && t < k.end);
  if (c && shot.kind !== 'end') { const band = captionBand(ctx, c, c.y ?? 560); if (boxes.some((b) => xOverlap(band, b.head) > 0)) frameLog.capHead++; }
  const rv = (D.T.reveals ?? []).find((r) => t >= r.at && t < r.at + r.dur);
  if (rv) { const band = REVEAL_BAND(rv.y ?? 1330); if (boxes.some((b) => xOverlap(band, b.body) > 0)) frameLog.revealBody++; }
  const empty = shot.kind === 'scene' && !boxes.length && !shot.emptyOk;
  if (empty) { frameLog.empty++; if (!emptyRun) emptyRun = { from: t, to: t }; else emptyRun.to = t; }
  else if (emptyRun) { if (emptyRun.to - emptyRun.from > 1.5) frameLog.emptyRuns.push(emptyRun); emptyRun = null; }
  if (t > D.T.duration - 0.6 || t < 0.05) { const y = lumaOfCanvas(); if (y < 14) frameLog.black.push({ t: Math.round(t * 100) / 100, y: Math.round(y) }); }
}

export function drawFrame(t) {
  const { rigs, rooms, T } = D;
  const W = canvas.width, H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  if (T.hook && t < HOOK.end) {
    drawHook(ctx, t, T.hook, rigs);
    applyLift(T.hookLift, W, H);
    finish(ctx, t, null);
    return;
  }
  const shot = T.shots.find((s) => t >= s.start && t < s.end) ?? T.shots.at(-1);
  const tau = t - shot.start;
  drawContent(shot, tau, W, H);
  for (const rv of T.reveals ?? []) drawReveal(ctx, rv, t);
  if (shot.kind !== 'end') drawCaptions(ctx, T.caps, t);
  const trans = shot.trans && tau < 0.3 ? { kind: shot.trans, u: tau / 0.3 } : null;
  finish(ctx, t, trans);
  checkFrame(t, shot);
}

window.captureFrame = (t, quality = 0.9) => {
  drawFrame(t);
  return canvas.toDataURL('image/jpeg', quality).split(',')[1];
};

/** a room picture with its anchors, lanes and lights marked (rooms.mjs) */
window.drawRoomPreview = (room, rigs) => {
  const [RW, RH] = room.size;
  const W = Math.round(RW * 0.8), H = Math.round(RH * 0.8);
  canvas.width = W; canvas.height = H;
  const zoom = W / (RW * SCALE);
  const you = rigs.you;
  const spot = room.anchors.spot_B ?? Object.values(room.anchors)[0];
  const lane = room.lanes[spot.lane ?? 1] ?? room.lanes[0];
  const shot = { room: room.id, start: 0, end: 1, cam: { from: { cx: RW / 2, cy: RH / 2, zoom } }, props: {}, chars: you ? [{ id: 'you', base: { x: spot.x, y: lane.y, scale: lane.s, view: 'q3' }, segs: [] }] : [] };
  drawShot(ctx, W, H, rigs, room, shot, 0.5);
  const k = W / RW;
  ctx.save();
  ctx.font = '22px Anton'; ctx.textAlign = 'center';
  for (const [i, L] of room.lanes.entries()) { ctx.strokeStyle = 'rgba(120,255,160,0.5)'; ctx.setLineDash([12, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, L.y * k); ctx.lineTo(W, L.y * k); ctx.stroke(); ctx.fillStyle = '#8dffb0'; ctx.fillText(`lane ${i} · scale ${L.s}`, 90, L.y * k - 6); }
  ctx.setLineDash([]);
  for (const [name, a] of Object.entries(room.anchors)) {
    if (a.x < 0 || a.x > RW) continue;
    const y = (a.y ?? room.lanes[a.lane ?? 0].y) * k, x = a.x * k;
    ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#000000aa'; const w = ctx.measureText(name).width + 14; ctx.fillRect(x - w / 2, y - 40, w, 28);
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(name, x, y - 18);
  }
  for (const L of room.lights) { ctx.strokeStyle = L.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(L.at[0] * k, L.at[1] * k, 14, 0, 7); ctx.stroke(); ctx.fillStyle = L.color; ctx.fillText(`💡 ${L.id}`, L.at[0] * k, L.at[1] * k + 36); }
  ctx.fillStyle = '#ffffff'; ctx.font = '40px Anton'; ctx.textAlign = 'left'; ctx.fillText(room.name.toUpperCase(), 24, 54);
  ctx.restore();
};

window.nwReady = true;
