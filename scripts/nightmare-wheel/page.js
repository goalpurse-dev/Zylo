// NIGHTMARE WHEEL: the frame page (headless Chrome). Node calls loadVideo(data) once, then captureFrame(t) per frame.
// data: { rigs, rooms, T: { duration, hook:{ nightmare, savior, question } | null, offset, shots, caps, reveals, title, question } }
import { drawShot, SCALE } from './scene.js';
import { drawHook, drawInsert, drawCctv, drawCaptions, drawReveal, drawEnd, finish } from './overlays.js';
import { HOOK } from './hook.js';

const canvas = document.getElementById('frame');
const ctx = canvas.getContext('2d');
let D = null;

window.loadVideo = (data) => { D = data; return true; };

/** the picture of a shot (no captions / reveals): scene, insert or end card, plus its auto-lift */
function drawContent(shot, tau, W, H) {
  const { rigs, rooms, T } = D;
  if (shot.kind === 'insert') drawInsert(ctx, shot.insert, tau, T);
  else if (shot.kind === 'end') drawEnd(ctx, tau, T.title, T.question);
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
  const { g = 0, s = 0 } = typeof lift === 'number' ? { s: lift } : lift;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (g > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, g); ctx.drawImage(canvas, 0, 0); }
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
