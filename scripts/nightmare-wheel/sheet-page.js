// NIGHTMARE WHEEL: the turnaround / expression / pose sheet of one character (rendered by sheets.mjs).
import { drawRig } from './rig.js';
import { frameOf, drawFrame, floorShadow, EMPTY } from './puppet.js';
import { HELD } from './held.js';

const canvas = document.getElementById('frame');
const ctx = canvas.getContext('2d');

function label(text, x, y, size = 28, color = '#e8e2d6') {
  ctx.font = `${size}px Anton`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text.toUpperCase(), x, y);
}

function cell(x, y, w, h) {
  ctx.fillStyle = '#23252c';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
}

const EXPRESSIONS = [
  ['neutral', {}], ['blink', { eyes: 'closed' }], ['wide + scream', { eyes: 'wide', mouth: 'scream', brows: 'worried' }],
  ['narrow + angry', { eyes: 'narrow', brows: 'angry', mouth: 'frown' }], ['grin', { mouth: 'grin', brows: 'raised', eyes: 'narrow' }],
  ['glow', { eyes: 'glow', mouth: 'open' }], ['talk A', { mouth: 'talkA' }], ['talk B', { mouth: 'talkB' }], ['talk C', { mouth: 'talkC' }],
  ['worried', { brows: 'worried', mouth: 'frown' }], ['open', { mouth: 'open', brows: 'raised' }], ['smile', { mouth: 'smile' }],
];

/** rig: the rig.json; poses: [{ name, view, at (seconds, default the clip's end), flip }] */
window.drawSheet = (rig, poses) => {
  const W = 2400;
  const viewList = Object.keys(rig.views).filter((v) => !rig.hideViews?.includes(v));
  const turn = [...viewList.map((v) => [v, false]), ['side', true]].filter(([v]) => rig.views[v]);
  const rows = { views: 640, faces: 2 * 300, hands: 260, poses: Math.ceil(poses.length / 6) * 600 };
  const H = 120 + rows.views + 60 + rows.faces + 60 + rows.hands + 60 + rows.poses + 40;
  canvas.width = W; canvas.height = H;
  ctx.fillStyle = '#15161b'; ctx.fillRect(0, 0, W, H);
  label(`${rig.name}  ·  ${rig.role}${rig.card ? `  ·  ${rig.card.rarity}  ${rig.card.power}` : ''}`, W / 2, 80, 56, '#ffffff');
  const h = 320 * (rig.scale?.height ?? 1);
  // 1. turnaround
  let y = 120;
  const fit = Math.min(1.75, 520 / Math.max(h, 200));
  turn.forEach(([v, flip], i) => {
    const cw = W / turn.length;
    const x = cw * i + cw / 2;
    cell(cw * i + 10, y, cw - 20, rows.views - 10);
    const feet = y + rows.views - 70 - (rig.scale?.ground ?? 0) * fit;
    floorShadow(ctx, rig, x, y + rows.views - 70, fit);
    drawFrame(ctx, rig, { x, y: feet, scale: fit, view: v, flip }, frameOf(rig, 'idle', 0.4), 0.4);
    label(flip ? `${v} (flipped)` : v, x, y + rows.views - 24, 26);
  });
  y += rows.views + 60;
  // 2. expressions (head close-ups, front view; q3 when there is one)
  label('expressions (swaps)', W / 2, y - 14, 30, '#9aa3b5');
  const fv = rig.views.q3 && rig.role === 'protagonist' ? ['front', 'q3'] : ['front', rig.views.side ? 'side' : 'front'];
  const per = EXPRESSIONS.length;
  fv.forEach((v, r) => EXPRESSIONS.forEach(([name, swaps], i) => {
    const cw = W / per;
    const x = cw * i + cw / 2;
    const top = y + r * 300;
    cell(cw * i + 6, top, cw - 12, 290);
    const s = rig.faceScale ?? 2.1;
    const head = rig.headLift ?? 265;
    drawRig(ctx, rig, { x, y: top + 150 + head * s * (rig.scale?.height ?? 1), scale: s, view: v, t: 0.01, swaps: { ...swaps }, blink: false, only: rig.faceParts ?? ['head', 'neck'], breathe: 0 });
    label(`${name}`, x, top + 280, 20);
  }));
  y += rows.faces + 60;
  // 3. hands
  label('hands (swaps)', W / 2, y - 14, 30, '#9aa3b5');
  const handSet = Object.keys(rig.swaps?.hand ?? {});
  handSet.forEach((name, i) => {
    const cw = W / Math.max(handSet.length, 6);
    const x = cw * i + cw / 2;
    cell(cw * i + 10, y, cw - 20, rows.hands - 10);
    ctx.save(); ctx.translate(x, y + 60); ctx.scale(5, 5);
    for (const s of rig.swaps.hand[name].front) { ctx.fillStyle = s.fill.includes('#') ? s.fill : rig.palette[s.fill.split('.')[0]]; ctx.fill(new Path2D(s.d)); }
    ctx.restore();
    label(name, x, y + rows.hands - 24, 24);
  });
  y += rows.hands + 60;
  // 4. key actions
  label('actions', W / 2, y - 14, 30, '#9aa3b5');
  poses.forEach((p, i) => {
    const cw = W / 6;
    const col = i % 6, row = Math.floor(i / 6);
    const x = cw * col + cw / 2, top = y + row * 600;
    cell(cw * col + 10, top, cw - 20, 580);
    const clip = rig.actions[p.name];
    const at = p.at ?? (clip ? (clip.loop ? clip.dur * 0.3 : clip.dur) : 0);
    const f = clip ? frameOf(rig, p.name, at) : EMPTY;
    const s = Math.min(1.35, 430 / Math.max(h, 200));
    const feet = top + 520 - (rig.scale?.ground ?? 0) * s;
    floorShadow(ctx, rig, x, top + 520, s);
    const st = drawFrame(ctx, rig, { x, y: feet, scale: s, view: p.view ?? 'front', flip: p.flip, swaps: p.swaps, stone: p.stone, look: p.look }, f, at + 0.01);
    if (st.fx?.beam) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(x, feet - h * s * 0.85, x + 200, feet - h * s * 0.85); g.addColorStop(0, 'rgba(160,255,190,0.9)'); g.addColorStop(1, 'rgba(160,255,190,0)'); ctx.fillStyle = g; ctx.fillRect(x, feet - h * s * 0.85 - 10, 200, 20); ctx.restore(); }
    label(`${p.name}${clip ? '' : ' (missing)'}${p.view ? ` · ${p.view}` : ''}`, x, top + 566, 22, clip ? '#e8e2d6' : '#ff6b6b');
  });
  void HELD;
};

window.nwReady = true;
