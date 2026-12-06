// NIGHTMARE WHEEL: the frame page (headless Chrome). Node calls loadVideo(data) once, then captureFrame(t) per frame.
// data: { rigs, rooms, T: { duration, hook:{ nightmare, savior, question } | null, offset, shots, caps, reveals, title, question } }
import { drawShot, shotBoxes, SCALE, frameBoxes } from './scene.js';
import { drawHook, drawInsert, drawCctv, drawCaptions, drawReveal, drawEnd, endLayers, finish, captionBand, REVEAL_BAND } from './overlays.js';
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
    // (round 4) never over an insert screen: the last calm story (scene) frame
    const last = [...T.shots].reverse().find((s) => s.kind !== 'end' && s.kind !== 'insert' && !s.insertOver && !s.cctv);
    if (last) { drawContent(last, Math.max(0, last.end - last.start - 0.02), W, H); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    drawEnd(ctx, tau, T.title, T.question, { under: Boolean(last) });
    frameBoxes.length = 0;
    return;
  }
  else {
    drawShot(ctx, W, H, rigs, rooms[shot.room], shot, tau);
    if (shot.cctv) drawCctv(ctx, shot.cctv.label, shot.cctv.clock, tau);
    if (shot.insertOver && !shot.insertSpan) { ctx.save(); ctx.globalAlpha = 0.92; drawInsert(ctx, shot.insertOver, tau, T); ctx.restore(); }
    // (round 5) a partial insert covers the frame only while its words are spoken (no faces / boxes under it)
    if (shot.insertSpan && tau >= shot.insertSpan[0] && tau < shot.insertSpan[1] + 0.12) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); drawInsert(ctx, shot.insertOver, tau, T); ctx.restore(); frameBoxes.length = 0; }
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
// (round 5, Fly) every call draws the whole frame; Fly has no GPU (software canvas, one core), so the planner's
// thousands of repeat samples took 15+ min there. Same moment + same camera + same lift = same boxes: remembered.
const boxMemo = new Map();
window.boxStats = { draws: 0, hits: 0 };
/** the boxes drawContent would leave in frameBoxes, without painting (inserts and a speaking partial insert: none) */
function measureBoxes(shot, tau) {
  if (shot.kind === 'insert') return [];
  if (shot.insertSpan && tau >= shot.insertSpan[0] && tau < shot.insertSpan[1] + 0.12) return [];
  shotBoxes(canvas.width, canvas.height, D.rigs, shot, tau);
  return frameBoxes.map((b) => ({ ...b }));
}
/** (check) painted vs measured boxes at n moments: the largest difference in px */
window.boxCheck = (n = 60) => {
  let worst = 0;
  for (let k = 0; k < n; k++) {
    const t = (D.T.duration ?? D.T.shots.at(-1).end) * (k + 0.5) / n;
    const shot = D.T.shots.find((x) => t >= x.start && t < x.end);
    if (!shot || shot.kind === 'end') continue;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    drawContent(shot, t - shot.start, canvas.width, canvas.height);
    const a = frameBoxes.map((b) => ({ ...b })), b = measureBoxes(shot, t - shot.start);
    if (a.length !== b.length) return { k, t, painted: a.length, measured: b.length };
    a.forEach((x, i) => ['head', 'body'].forEach((key) => x[key].forEach((v, j) => { worst = Math.max(worst, Math.abs(v - b[i][key][j])); })));
  }
  return { worst };
};
function boxesAt(t) {
  const shot = D.T.shots.find((s) => t >= s.start && t < s.end);
  if (!shot || shot.kind === 'end') return [];
  const key = `${t.toFixed(4)}|${JSON.stringify(shot.cam ?? null)}|${JSON.stringify(shot.lift ?? null)}`;
  const hit = boxMemo.get(key);
  if (hit) { window.boxStats.hits++; return hit.map((b) => ({ ...b })); }
  window.boxStats.draws++;
  const out = measureBoxes(shot, t - shot.start);
  boxMemo.set(key, out);
  return out.map((b) => ({ ...b }));
}
window.boxesAt = (t) => boxesAt(t); // (debug + tests)
const CAP_YS = [560, 400, 1480, 760], REVEAL_YS = [1330, 1520, 400];
// every allowed caption height (preferred first; nothing above 330 or under 1500: platform UI)
const CAP_ALL = [...CAP_YS, ...Array.from({ length: 20 }, (_, i) => 340 + i * 60).filter((y) => !CAP_YS.includes(y) && y <= 1500)];

// ---- cameras (logical 720 x 1280 frame; content moves by -d px on screen when the camera moves +d / (zoom*SCALE))
const camCopy = (shot) => ({ from: { ...shot.cam.from }, to: shot.cam.to && shot.cam.to !== shot.cam.from ? { ...shot.cam.to } : null });
const camRestore = (shot, k) => { Object.assign(shot.cam.from, k.from); if (k.to && shot.cam.to !== shot.cam.from) Object.assign(shot.cam.to, k.to); };
function camClamp(shot, c) {
  const room = D.rooms[shot.room];
  if (!room?.size) return;
  const [RW, RH] = room.size, hw = 360 / c.zoom, hh = 640 / c.zoom;
  if (c.zoom < 1) c.zoom = 1;
  c.cx = Math.max(hw, Math.min(RW - hw, c.cx)); c.cy = Math.max(hh, Math.min(RH - hh, c.cy));
}
/** move the camera so the content slides by (dxPx, dyPx) canvas px, zooming by zf first */
function camMove(shot, dxPx, dyPx, zf = 1, which = null) {
  const cams = which ? [shot.cam[which]] : [...new Set([shot.cam.from, shot.cam.to].filter(Boolean))];
  for (const c of cams) { c.zoom *= zf; c.cx -= dxPx / (c.zoom * SCALE); c.cy -= dyPx / (c.zoom * SCALE); camClamp(shot, c); }
}

// ---- faces (round 4): a character that fills the frame must show its face (eyes / mouth), never only fur or spikes
// sampled every frame (1/30 s), the same moments the after-render check looks at
const frameTimes = (a, b) => { const out = []; for (let t = Math.ceil(a * 30) / 30; t < b - 1e-6; t += 1 / 30) out.push(t); return out.length ? out : [a]; };
/** the problem with the biggest character's face in these boxes, or null */
const faceInside = (x, W = canvas.width, H = canvas.height) => x.face && x.face[0] > 0.03 * W && x.face[0] < 0.97 * W && x.face[1] > 0.04 * H && x.face[1] < 0.92 * H;
/** (round 8) a character filling the frame with its back to the camera (only fur, no face) */
const backClose = (boxes, H = canvas.height) => boxes.some((b) => b.view === 'back' && (b.faceR * 2 > 0.16 * H || b.body[3] - b.body[1] > 0.75 * H));
/** (round 9, owner) a character drawn in FRONT whose body covers another character's face (the werewolf standing
 *  in front of the kid). Boxes come in draw order (later = in front); the front one's core is its body box without
 *  the outer quarter on each side (arms reaching out are fine). Returns { front, back } or null. */
function covers(boxes, W = canvas.width, H = canvas.height) {
  for (let j = 1; j < boxes.length; j++) {
    const f = boxes[j], fw = f.body[2] - f.body[0], core = [f.body[0] + fw * 0.25, f.body[1], f.body[2] - fw * 0.25, f.body[3]];
    for (let i = 0; i < j; i++) {
      const b = boxes[i];
      if (!b.face || b.id === f.id || !faceInside(b, W, H)) continue;
      if (b.face[0] > core[0] && b.face[0] < core[2] && b.face[1] > core[1] && b.face[1] < core[3]) return { front: f, back: b, core };
    }
  }
  return null;
}
function faceIssue(boxes, W = canvas.width, H = canvas.height) {
  const b = boxes.reduce((m, x) => (!m || x.faceR > m.faceR ? x : m), null);
  if (!b || !b.face) return null;
  const big = b.faceR * 2 > 0.16 * H || b.body[3] - b.body[1] > 0.75 * H;
  // (round 8) only scenery in the picture (sky + a roof): nobody's face inside the frame -> the camera goes to them
  if (!big) return boxes.some((x) => faceInside(x)) ? null : { b, why: 'nobody in the picture (only scenery)' };
  const [fx, fy] = b.face;
  if (fx < 0.06 * W || fx > 0.94 * W || fy < 0.05 * H || fy > 0.86 * H) return { b, why: 'face out of frame' };
  if (b.faceR * 2 > 0.62 * H) return { b, why: 'face too close (only texture)' };
  return null;
}
function facesOk(shot) {
  const dur = shot.end - shot.start;
  return frameTimes(shot.start, shot.end).every((t) => !faceIssue(boxesAt(t)));
}
function facePass(out) {
  const W = canvas.width, H = canvas.height;
  D.T.shots.forEach((shot, si) => {
    if (shot.kind === 'insert' || shot.kind === 'end' || !shot.cam?.from) return;
    const dur = shot.end - shot.start;
    let first = null;
    for (let it = 0; it < 5; it++) {
      // the face's whole path over the shot (it moves with the action): every frame's biggest-character face
      const pts = [];
      let bad = null;
      for (const t of frameTimes(shot.start, shot.end)) {
        const bx = boxesAt(t);
        const f = faceIssue(bx);
        if (f && !bad) bad = f;
        const big = bx.reduce((m, x) => (!m || x.faceR > m.faceR ? x : m), null);
        if (big?.face) pts.push([big.face[0], big.face[1], big.faceR]);
      }
      if (!bad) { if (first) out.faces.push({ shot: si, at: Math.round(shot.start * 100) / 100, problem: first, fixed: true }); return; }
      first ??= bad.why;
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), R = Math.max(...pts.map((q) => q[2]));
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      // centre the path, then zoom out until it fits (face centres inside 12-88% wide, 10-78% high; face <= 45% high)
      camMove(shot, W / 2 - (x0 + x1) / 2, 0.44 * H - (y0 + y1) / 2);
      const zf = Math.min(1, (0.76 * W) / Math.max(1, x1 - x0), (0.68 * H) / Math.max(1, y1 - y0), (0.45 * H) / (2 * R)) * (it ? 0.92 : 1);
      if (zf < 1) camMove(shot, 0, 0, zf);
      out.cams.push({ shot: si, face: bad.why, zoom: Math.round(zf * 100) / 100 });
    }
    out.faces.push({ shot: si, at: Math.round(shot.start * 100) / 100, problem: first, fixed: facesOk(shot) });
  });
}
/** (owner 2026-12-05) captions never over a head, the name banner never over a body: pick the free place per caption /
 *  reveal from boxes sampled across its time; returns the decisions + anything that could not be kept clear */
/** (round 9) nobody's face behind another character: the one in front steps aside for the whole shot (its start
 *  place and every path move by the same amount, away from the covered face); still covered after 3 tries = the
 *  camera zooms out a step. Runs before the face pass (which then frames the new places). */
function coverPass(out) {
  D.T.shots.forEach((shot, si) => {
    if (shot.kind !== 'scene' || !shot.cam?.from) return;
    const times = frameTimes(shot.start, shot.end).filter((_, k) => k % 3 === 0);
    const moved = new Map(); // id -> direction it already slid
    for (let it = 0; it < 4; it++) {
      let hit = null;
      for (const t of times) { hit = covers(boxesAt(t)); if (hit) break; }
      if (!hit) {
        // (round 9) the one that stepped aside stays in the picture: the camera slides toward its face and zooms out
        // a step (max 2) while that face is out of frame mid-shot, as long as no face gets covered again
        for (const id of moved.keys()) {
          for (let k = 0; k < 2; k++) {
            const tm = times[Math.floor(times.length / 2)], b = boxesAt(tm).find((x) => x.id === id);
            if (!b?.face || faceInside(b)) break;
            const keep = camCopy(shot);
            camMove(shot, (canvas.width / 2 - b.face[0]) * 0.5, 0, 0.85);
            if (times.some((t) => covers(boxesAt(t)))) { camRestore(shot, keep); break; }
            out.covers.push({ shot: si, reframe: id, zoom: 0.85 });
          }
        }
        if (it) out.covers.push({ shot: si, fixed: true });
        return;
      }
      const ch = (shot.chars ?? []).find((c) => c.id === hit.front.id);
      if (!ch || it === 3) { camMove(shot, 0, 0, 0.85); boxMemo.clear(); out.covers.push({ shot: si, front: hit.front.id, back: hit.back.id, zoom: 0.85, fixed: !times.some((t) => covers(boxesAt(t))) }); return; }
      // canvas px the front's core must slide so the face (plus its radius) is clear, then into world units
      // it steps aside on its OWN side (the two keep their left/right order, so it still faces the one it acts on)
      const bc = (shot.chars ?? []).find((c) => c.id === hit.back.id);
      const fx = hit.back.face[0], mid = (hit.core[0] + hit.core[2]) / 2;
      const dir = ch && bc && ch.base.x !== bc.base.x ? (ch.base.x > bc.base.x ? 1 : -1) : mid < fx ? -1 : 1;
      const need = (dir < 0 ? hit.core[2] - fx : fx - hit.core[0]) + hit.back.faceR + 20;
      let dx = dir * need / ((shot.cam.from.zoom ?? 1) * SCALE);
      // stuck between two (the kid between Death and the wolf): sliding the front one back would cover the other face,
      // so the covered one steps away from it instead
      let mover = ch, who = hit.front.id;
      if (moved.get(ch.id) === -dir) { const b = (shot.chars ?? []).find((c) => c.id === hit.back.id); if (b) { mover = b; who = hit.back.id; dx = -dx; } }
      moved.set(mover.id, Math.sign(dx));
      mover.base.x += dx;
      for (const sg of mover.segs ?? []) if (sg.path) { sg.path = { ...sg.path, from: [sg.path.from[0] + dx, sg.path.from[1]], to: [sg.path.to[0] + dx, sg.path.to[1]] }; }
      boxMemo.clear();
      out.covers.push({ shot: si, front: who, back: who === hit.front.id ? hit.back.id : hit.front.id, dx: Math.round(dx) });
    }
  });
}
window.planOverlays = () => {
  const out = { moved: [], blocked: [], cams: [], faces: [], covers: [] };
  coverPass(out);
  facePass(out);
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
  // (round 4) captions: sampled every 0.1 s; more heights; if no height is free the camera slides (then zooms out)
  // so the heads clear the caption; a last pass re-places every caption on the final cameras
  const capScore = (c, y, boxes) => {
    const band = captionBand(ctx, c, y);
    const reveals = (D.T.reveals ?? []).filter((rv) => rv.at < c.end && rv.at + rv.dur > c.start).map((rv) => REVEAL_BAND(rv.y ?? 1330));
    return boxes.reduce((n, b) => n + xOverlap(band, b.head), 0) + reveals.reduce((n, r) => n + Math.max(0, Math.min(band[1], r[1]) - Math.max(band[0], r[0])) * 3, 0);
  };
  const capBoxes = (c) => frameTimes(c.start, c.end).flatMap((t) => boxesAt(t));
  const place = (c) => { const bx = capBoxes(c); return CAP_ALL.map((y, i) => [y, capScore(c, y, bx), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2])[0]; };
  for (const c of D.T.caps) {
    let best = place(c);
    if (best[1] > 0) {
      const si = D.T.shots.findIndex((s) => (c.start + c.end) / 2 >= s.start && (c.start + c.end) / 2 < s.end);
      const shot = D.T.shots[si];
      if (shot?.cam?.from && shot.kind !== 'insert') {
        const keep = camCopy(shot);
        let done = false;
        for (const zf of [1, 0.85, 0.72]) {
          for (const d of [90, -90, 180, -180, 270, -270]) {
            camRestore(shot, keep); camMove(shot, 0, d, zf);
            if (!facesOk(shot)) continue;
            const b2 = place(c);
            if (b2[1] === 0) { best = b2; done = true; out.cams.push({ shot: si, dyPx: d, zoom: zf }); out.moved.push({ what: 'camera for caption', at: Math.round(c.start * 100) / 100, shot: si, px: d, zoom: zf }); break; }
          }
          if (done) break;
        }
        if (!done) camRestore(shot, keep);
      }
    }
    c.y = best[0];
  }
  // final placement on the final cameras
  for (const c of D.T.caps) {
    const best = place(c);
    c.y = best[0];
    if (c.y !== CAP_YS[0]) out.moved.push({ what: 'caption', at: Math.round(c.start * 100) / 100, y: c.y });
    if (best[1] > 0) out.blocked.push({ what: 'caption over a head', at: Math.round(c.start * 100) / 100, px: Math.round(best[1]) });
  }
  out.capY = D.T.caps.map((c) => c.y); out.revealY = (D.T.reveals ?? []).map((r) => r.y);
  out.finalCams = D.T.shots.map((s) => (s.cam ? { from: s.cam.from, to: s.cam.to } : null));
  return out;
};
window.setOverlays = (caps, reveals) => { caps.forEach((y, i) => { if (D.T.caps[i]) D.T.caps[i].y = y; }); reveals.forEach((y, i) => { if (D.T.reveals[i]) D.T.reveals[i].y = y; }); return true; };
/** after-render check, frame by frame: caption over a head, banner over a body, story frames with nobody, black frames */
const frameLog = { capHead: 0, revealBody: 0, endOverlap: 0, faceHidden: 0, faceHiddenAt: [], empty: 0, black: [], frames: 0, emptyRuns: [], backClose: 0, backCloseAt: [], air: 0, airAt: [], covered: 0, coveredAt: [] };
let emptyRun = null;
window.frameLog = () => { if (emptyRun) { frameLog.emptyRuns.push(emptyRun); emptyRun = null; } return frameLog; };
function checkFrame(t, shot) {
  frameLog.frames++;
  const boxes = frameBoxes.map((b) => b);
  const c = D.T.caps.find((k) => t >= k.start && t < k.end);
  if (c && shot.kind !== 'end') { const band = captionBand(ctx, c, c.y ?? 560); if (boxes.some((b) => xOverlap(band, b.head) > 0)) frameLog.capHead++; }
  // (round 6) end card: the title never shares a frame with the question or a story caption
  if (shot.kind === 'end') { const L = endLayers(t - shot.start, D.T.question); if (L.title > 0 && (L.question > 0 || c)) frameLog.endOverlap++; }
  const rv = (D.T.reveals ?? []).find((r) => t >= r.at && t < r.at + r.dur);
  if (rv) { const band = REVEAL_BAND(rv.y ?? 1330); if (boxes.some((b) => xOverlap(band, b.body) > 0)) frameLog.revealBody++; }
  if (shot.kind !== 'insert' && shot.kind !== 'end' && faceIssue(boxes)) { frameLog.faceHidden++; if (frameLog.faceHiddenAt.length < 20) frameLog.faceHiddenAt.push(Math.round(t * 100) / 100); }
  const tau = t - shot.start;
  const underInsert = shot.insertSpan && tau >= shot.insertSpan[0] && tau < shot.insertSpan[1] + 0.12;
  const empty = shot.kind === 'scene' && (!boxes.length || !boxes.some((b) => faceInside(b))) && !shot.emptyOk && !underInsert;
  // (round 8) a back filling the frame (no face) / a turned-over body off its floor line (mid-air)
  if (shot.kind === 'scene' && !underInsert && backClose(boxes)) { frameLog.backClose++; if (frameLog.backCloseAt.length < 20) frameLog.backCloseAt.push(Math.round(t * 100) / 100); }
  if (shot.kind === 'scene' && !underInsert && boxes.some((b) => b.air > 12)) { frameLog.air++; if (frameLog.airAt.length < 20) frameLog.airAt.push(Math.round(t * 100) / 100); }
  // (round 9) a face hidden behind another character drawn in front of it
  if (shot.kind === 'scene' && !underInsert && covers(boxes)) { frameLog.covered++; if (frameLog.coveredAt.length < 20) frameLog.coveredAt.push(Math.round(t * 100) / 100); }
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
