// MORE TO LOOK AT (owner 2026-12-03): props, clutter and background movement painted over each set from sets.js.
// Every function gets the set's options (t = seconds into the shot, so things move). Night-vision sets get grey-green
// details; dark sets get dim ones, and anything a torch or vignette hides is hidden again afterwards.
import { beam, box, darkness, glow, hand, hash, line, oval, shape, text, width, height } from './paint.js';

const NV = '#a8c8aa';
const NV_DIM = '#5f7a62';

function rain(ctx, t, x0, y0, w, h, color = '#c8d8ff', alpha = 0.35, count = 60, speed = 900) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = x0 + hash(i) * w;
    const y = y0 + ((hash(i + 40) * h + t * speed * (0.8 + hash(i + 7) * 0.4)) % h);
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + 18);
  }
  ctx.stroke();
  ctx.restore();
}

function dropsOnGlass(ctx, t, x0, y0, w, h, alpha = 0.5) {
  for (let i = 0; i < 40; i++) {
    const x = x0 + hash(i * 3) * w;
    const y = y0 + ((hash(i * 5) * h + t * 40 * hash(i)) % h);
    oval(ctx, `rgba(200, 220, 255, ${alpha * (0.4 + hash(i + 2) * 0.6)})`, x, y, 2 + hash(i) * 3, 3 + hash(i) * 4);
    if (hash(i + 9) > 0.7) line(ctx, `rgba(200, 220, 255, ${alpha * 0.4})`, 1.5, [[x, y], [x, y - 20 - hash(i) * 30]]);
  }
}

function motes(ctx, t, cx, cy, r, color = 'rgba(255, 240, 200, 0.5)') {
  for (let i = 0; i < 30; i++) {
    const a = hash(i) * Math.PI * 2 + t * (0.2 + hash(i + 1) * 0.3);
    const d = hash(i + 2) * r;
    oval(ctx, color, cx + Math.cos(a) * d, cy + Math.sin(a * 1.3) * d * 0.7 - t * 6 * hash(i + 3), 1.4, 1.4);
  }
}

function coats(ctx, x, y, colors = ['#3a2a2a', '#2a3440', '#4a3a24']) {
  box(ctx, '#2a2420', x - 10, y - 12, colors.length * 46 + 20, 8);
  colors.forEach((c, i) => {
    oval(ctx, '#8a7a60', x + i * 46 + 18, y - 4, 4, 4);
    shape(ctx, c, [[x + i * 46, y], [x + i * 46 + 38, y], [x + i * 46 + 44, y + 220], [x + i * 46 - 4, y + 224]]);
    line(ctx, '#00000040', 3, [[x + i * 46 + 19, y + 10], [x + i * 46 + 21, y + 214]]);
  });
}

export const DETAILS = {
  bedroom(ctx, { t = 0, threat = 0, clock = '00:41' }) {
    rain(ctx, t, 432, 182, 206, 276, '#c8d8ff', 0.25, 40, 700);
    dropsOnGlass(ctx, t, 432, 182, 206, 276, 0.35);
    shape(ctx, '#3a2440', [[600 + Math.sin(t * 1.1) * 8, 160], [660, 160], [668, 520], [620 + Math.sin(t * 1.1 + 0.6) * 12, 540]]);
    for (let i = 0; i < 14; i++) {
      const x = 40 + hash(i) * 640;
      const y = 30 + hash(i + 3) * 120;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 2 + i);
      shape(ctx, '#bfffc8', [[x, y - 6], [x + 2, y - 2], [x + 6, y], [x + 2, y + 2], [x, y + 6], [x - 2, y + 2], [x - 6, y], [x - 2, y - 2]]);
      ctx.restore();
    }
    box(ctx, '#0a0a0c', 168, 432, 86, 34);
    text(ctx, clock, 211, 458, 'bold 24px Consolas, monospace', '#ff3a3a', 'center');
    glow(ctx, 211, 450, 70, 'rgba(255, 40, 40, 0.18)');
    shape(ctx, '#2a2632', [[70, 1110], [190, 1090], [230, 1130], [200, 1160], [60, 1160]]);
    shape(ctx, '#3a3242', [[100, 1100], [160, 1094], [170, 1120], [110, 1124]]);
    box(ctx, '#2a3a4a', 590, 1090, 90, 90);
    box(ctx, '#1e2a36', 600, 1070, 70, 24);
    line(ctx, '#121018', 3, [[700, 960], [714, 1060], [716, 1180]]);
    oval(ctx, '#5affb0', 716, 1180, 3, 3);
    glow(ctx, 360, 880, 140, `rgba(120, 150, 255, ${0.05 + 0.03 * Math.sin(t * 3)})`);
    if (threat) glow(ctx, 485, 990, 40, 'rgba(255, 40, 40, 0.12)');
  },
  underBed(ctx, { t = 0, torch = [360, 700] }) {
    const [tx, ty] = torch;
    shape(ctx, '#d8c8a8', [[480, 1080], [540, 1070], [556, 1092], [490, 1104]]);
    box(ctx, '#c83a2a', 330, 1140, 70, 26);
    oval(ctx, '#111', 345, 1170, 10, 10);
    oval(ctx, '#111', 388, 1170, 10, 10);
    line(ctx, '#151515', 4, [[0, 1000], [200, 1040], [420, 1020], [720, 1060]]);
    for (let i = 0; i < 6; i++) oval(ctx, '#e8d8a0', 100 + hash(i) * 520, 940 + hash(i + 5) * 300, 3, 2);
    motes(ctx, t, tx, ty, 220);
    darkness(ctx, tx, ty, 230, 420, '#020203');
    glow(ctx, tx, ty, 90, `rgba(255, 240, 200, ${0.08 * (1 + Math.sin(t * 17) * 0.3)})`);
  },
  landing(ctx, { t = 0 }) {
    for (let i = 0; i < 6; i++) box(ctx, '#3a3438', 590 + i * 16, 640, 10, 150);
    box(ctx, '#2a2428', 584, 630, 104, 12);
    shape(ctx, '#4a4048', [[470, 960], [560, 955], [552, 1030], [478, 1034]]);
    for (let i = 0; i < 4; i++) shape(ctx, ['#7a5a6a', '#4a6a7a', '#8a7a5a', '#6a4a4a'][i], [[480 + i * 18, 958], [498 + i * 18, 950], [504 + i * 18, 968], [486 + i * 18, 974]]);
    for (let i = 0; i < 7; i++) { const y = 960 + i * 46; shape(ctx, '#4a2028', [[90 - i * 4, y + 6], [200 - i * 10, y + 2], [200 - i * 10, y + 40], [90 - i * 4, y + 44]]); }
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.translate(620, 300);
    ctx.rotate(Math.sin(t * 0.9) * 0.08);
    line(ctx, '#050406', 10, [[0, 0], [-120, 160]]);
    line(ctx, '#050406', 6, [[-60, 80], [-140, 90]]);
    line(ctx, '#050406', 5, [[-90, 120], [-100, 200]]);
    ctx.restore();
    box(ctx, '#2a2420', 300, 260, 120, 30);
    glow(ctx, 360, 275, 60, `rgba(255, 220, 160, ${0.08 + 0.05 * Math.sin(t * 13)})`);
  },
  bedPhone(ctx, { t = 0 }) {
    shape(ctx, '#1a2238', [[0, 980], [180, 940], [360, 990], [540, 940], [720, 980], [720, 1280], [0, 1280]]);
    line(ctx, '#2a3450', 6, [[40, 1060], [200, 1020], [330, 1070]]);
    line(ctx, '#2a3450', 6, [[420, 1080], [560, 1030], [700, 1070]]);
    hand(ctx, 175, 930, 0.95, 0.55);
    hand(ctx, 548, 930, 0.95, -0.55, true);
    glow(ctx, 360, 900, 260, 'rgba(120, 160, 255, 0.10)');
    box(ctx, '#0e1018', 20, 300, 110, 140);
    oval(ctx, '#3a4a6a55', 75, 290, 22, 30);
    box(ctx, '#2a3040', 50, 330, 50, 70);
  },
  porch(ctx, { t = 0 }) {
    rain(ctx, t, 0, 0, width, height, NV, 0.25, 80, 1100);
    const a = t * 7;
    oval(ctx, NV, 360 + Math.cos(a) * 40, 150 + Math.sin(a * 1.7) * 24, 5, 3);
    box(ctx, NV_DIM, 290, 1150, 140, 90);
    line(ctx, '#3a4a3c', 4, [[290, 1195], [430, 1195]]);
    box(ctx, '#3a4a3c', 230, 1250, 260, 30);
    text(ctx, 'WELCOME', 360, 1272, 'bold 22px sans-serif', NV_DIM, 'center');
    for (const x of [70, 630]) { box(ctx, NV_DIM, x - 30, 1080, 60, 70); oval(ctx, '#4a6a4c', x, 1070, 44, 30); }
    text(ctx, '42', 600, 440, 'bold 40px sans-serif', NV_DIM, 'center');
  },
  gardenCam(ctx, { t = 0 }) {
    rain(ctx, t, 0, 0, width, height, NV, 0.2, 70, 1000);
    for (const [i, x] of [180, 260, 380, 460].entries()) {
      ctx.save();
      ctx.translate(x + 20, 478 + x * 0.06);
      ctx.rotate(Math.sin(t * 1.6 + i) * 0.12);
      box(ctx, i === 3 ? '#7a9a7c' : '#6a8a6c', -20, 0, 40, 54);
      ctx.restore();
    }
    box(ctx, NV_DIM, 300, 880, 70, 100);
    box(ctx, '#4a6a4c', 380, 890, 64, 90);
    oval(ctx, NV, 250, 1000, 20, 20);
    oval(ctx, '#e8ffe8', 120, 610 + Math.sin(t) * 2, 3, 2);
    oval(ctx, '#e8ffe8', 132, 610 + Math.sin(t) * 2, 3, 2);
  },
  backDoor(ctx, { t = 0, open = 0 }) {
    dropsOnGlass(ctx, t, 240 + open * 144, 290, 230 - open * 96, 330, 0.45);
    coats(ctx, 6, 640, ['#3a2a2a', '#2a3440']);
    for (const [x, c] of [[40, '#2a2a30'], [96, '#5a3a2a']]) { oval(ctx, c, x, 1110, 26, 10); oval(ctx, c, x + 24, 1104, 22, 9); }
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(t * 2 + i) * 4;
      line(ctx, '#8a8070', 2, [[600 + i * 22, 650], [600 + i * 22 + sway, 690]]);
      box(ctx, '#b8a27a', 596 + i * 22 + sway, 690, 9, 16);
    }
    box(ctx, '#2a2420', 590, 640, 76, 8);
    oval(ctx, '#6a6a7a', 640, 1200, 30, 12);
    oval(ctx, '#3a2a1a', 640, 1196, 22, 6);
    box(ctx, '#d8d0c0', 590, 760, 90, 120);
    for (let r = 0; r < 4; r++) box(ctx, '#3a3a3a', 600, 790 + r * 22, 70, 3);
    box(ctx, '#c83a2a', 590, 760, 90, 18);
  },
  livingRoom(ctx, { t = 0, nv = 0 }) {
    if (nv) {
      for (let i = 0; i < 4; i++) box(ctx, '#7a9a7c', 120 + i * 50, 1200, 34, 34);
      rain(ctx, t, 0, 0, width, height, NV, 0.08, 30, 600);
      return;
    }
    for (let y = 312; y < 488; y += 6) for (let x = 52; x < 358; x += 12) if (hash(Math.floor(t * 18) * 997 + x * 3 + y) > 0.6) box(ctx, `rgba(200, 220, 255, ${0.25 * hash(x + y)})`, x, y, 12, 6);
    for (const [x, w] of [[60, 70], [150, 90], [260, 60]]) { box(ctx, '#2a2218', x, 190, w, 80); box(ctx, '#5a6a7a', x + 6, 196, w - 12, 68); }
    oval(ctx, '#d8d4c8', 410, 220, 34, 34);
    oval(ctx, '#1a1a1a', 410, 220, 30, 30);
    line(ctx, '#d8d4c8', 3, [[410, 220], [410 + Math.cos(t * 2 - 1.57) * 24, 220 + Math.sin(t * 2 - 1.57) * 24]]);
    line(ctx, '#d8d4c8', 4, [[410, 220], [426, 210]]);
    for (const [x, c] of [[90, '#c83a3a'], [140, '#3a7ac8'], [190, '#d8c83a'], [520, '#3ac86a']]) box(ctx, c + '88', x, 1200, 34, 34);
    oval(ctx, '#e8d8b888', 300, 1230, 30, 18);
    box(ctx, '#3a2a20', 380, 900, 70, 40);
    box(ctx, '#d8d0c0', 395, 880, 14, 30);
    box(ctx, '#2a3a2a', 415, 885, 12, 25);
  },
  nursery(ctx, { t = 0 }) {
    oval(ctx, NV, 95, 730, 34, 30);
    oval(ctx, NV, 95, 690, 22, 22);
    oval(ctx, NV, 78, 674, 8, 8);
    oval(ctx, NV, 112, 674, 8, 8);
    box(ctx, NV_DIM, 520, 420, 150, 12);
    for (let i = 0; i < 4; i++) box(ctx, i % 2 ? NV : NV_DIM, 530 + i * 34, 380, 26, 40);
    shape(ctx, NV_DIM, [[470 + Math.sin(t * 0.8) * 6, 130], [492, 130], [496, 380], [470 + Math.sin(t * 0.8 + 0.5) * 8, 390]]);
    glow(ctx, 660, 600, 60, `rgba(200, 255, 200, ${0.12 + 0.04 * Math.sin(t * 2)})`);
    text(ctx, `${(18.5 + Math.sin(t) * 0.1).toFixed(1)}°C`, 640, 1240, 'bold 24px Consolas, monospace', NV, 'end');
  },
  nurseryDoor(ctx, { t = 0 }) {
    for (let x = 200; x < 560; x += 22) line(ctx, '#3a3440', 4, [[x, 990], [x, 1100]]);
    box(ctx, '#3a3440', 196, 985, 368, 8);
    box(ctx, '#3a3440', 196, 1096, 368, 8);
    oval(ctx, '#c8b03a66', 120, 1180, 22, 16);
    oval(ctx, '#c8b03a66', 134, 1166, 10, 9);
    box(ctx, '#3a6ac866', 600, 1170, 30, 30);
    box(ctx, '#c83a3a66', 630, 1186, 26, 26);
    glow(ctx, 640, 860, 50, `rgba(140, 200, 255, ${0.25 + 0.15 * Math.sin(t * 5)})`);
    box(ctx, '#2a2a34', 60, 400, 80, 100);
    box(ctx, '#4a4a5a', 68, 408, 64, 84);
  },
  alarmPanel(ctx, { t = 0 }) {
    coats(ctx, 0, 300, ['#3a2a2a', '#2a3440']);
    box(ctx, '#2a2420', 590, 320, 100, 8);
    for (let i = 0; i < 3; i++) { const sway = Math.sin(t * 2.4 + i) * 5; line(ctx, '#8a8070', 2, [[606 + i * 30, 328], [606 + i * 30 + sway, 370]]); box(ctx, '#b8a27a', 602 + i * 30 + sway, 370, 9, 18); }
    box(ctx, '#e8e0d0', 600, 500, 90, 110);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) box(ctx, (r * 4 + c) % 7 === 3 ? '#c83a3a' : '#bcb4a4', 606 + c * 21, 530 + r * 15, 16, 10);
    text(ctx, 'DEC', 645, 522, 'bold 14px sans-serif', '#3a3a3a', 'center');
    glow(ctx, 360, 400, 200, `rgba(120, 255, 160, ${0.06 + 0.04 * Math.sin(t * 6)})`);
  },
  petrolStation(ctx, { t = 0 }) {
    rain(ctx, t, 0, 320, width, 680, '#e8f0ff', 0.3, 90, 1200);
    for (let i = 0; i < 6; i++) { const a = t * (3 + i) + i; oval(ctx, '#ffffffaa', 120 + i * 100 + Math.cos(a) * 20, 330 + Math.sin(a * 1.4) * 14, 3, 2); }
    shape(ctx, '#15181e', [[560, 760], [720, 740], [720, 900], [560, 910]]);
    box(ctx, '#ffe8a0', 700, 790, 20, 10);
    for (const [x, c] of [[262, '#c83a3a'], [372, '#3a8ac8']]) { box(ctx, c, x, 600, 90, 70); box(ctx, '#ffffff88', x + 10, 612, 70, 8); }
    box(ctx, '#e8e8f0', 486, 610, 50, 70);
    text(ctx, 'ICE', 511, 652, 'bold 18px sans-serif', '#3a6ac8', 'center');
    box(ctx, '#15181c', 30, 380, 50, 380);
    box(ctx, '#0a0c10', 18, 380, 74, 170);
    for (const [i, p] of ['1.59', '1.67', '1.82'].entries()) text(ctx, p, 55, 420 + i * 44, 'bold 26px Consolas, monospace', '#ffb03a', 'center');
  },
  driverPOV(ctx, { t = 0 }) {
    dropsOnGlass(ctx, t, 40, 120, 640, 840, 0.45);
    const sweep = (Math.sin(t * 4.8) + 1) / 2;
    const ang = -2.6 + sweep * 2.2;
    line(ctx, '#050608', 9, [[170, 960], [170 + Math.cos(ang) * 520, 960 + Math.sin(ang) * 520]]);
    line(ctx, '#050608', 9, [[470, 960], [470 + Math.cos(ang) * 420, 960 + Math.sin(ang) * 420]]);
    ctx.save();
    ctx.translate(360, 206);
    ctx.rotate(Math.sin(t * 2.2) * 0.25);
    line(ctx, '#8a8a8a', 2, [[0, 0], [0, 40]]);
    shape(ctx, '#2a8a4a', [[0, 40], [16, 70], [8, 70], [20, 96], [-20, 96], [-8, 70], [-16, 70]]);
    ctx.restore();
    for (let i = 0; i < 4; i++) { const y = 560 + ((i * 110 + t * 260) % 420); oval(ctx, '#ffd040', 300 - (y - 520) * 0.6, y, 2 + (y - 520) * 0.02, 1 + (y - 520) * 0.01); oval(ctx, '#ffd040', 420 + (y - 520) * 0.6, y, 2 + (y - 520) * 0.02, 1 + (y - 520) * 0.01); }
    const sign = (t * 0.6) % 2;
    if (sign < 1) { const s = 0.3 + sign * 2; box(ctx, '#1a5a2a', 560 + sign * 200, 520 - sign * 160, 60 * s, 34 * s); line(ctx, '#2a2a2a', 3 * s, [[590 + sign * 200 + 30 * s - 30, 520 - sign * 160 + 34 * s], [590 + sign * 200 + 30 * s - 30, 620]]); }
    for (const [x, c] of [[90, '#ff8a3a'], [120, '#3a8aff'], [150, '#3aff6a']]) oval(ctx, c, x, 1000, 4, 4);
  },
  mirrorClose(ctx, { t = 0, headlights = 0 }) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(30, 320, 660, 520, 50);
    ctx.clip();
    dropsOnGlass(ctx, t, 110, 350, 500, 170, 0.35);
    const sweepX = ((t * 300) % 1200) - 240;
    shape(ctx, 'rgba(255, 220, 160, 0.10)', [[sweepX, 320], [sweepX + 120, 320], [sweepX - 80, 840], [sweepX - 200, 840]]);
    ctx.restore();
    ctx.save();
    ctx.translate(360, 300);
    ctx.rotate(Math.sin(t * 2.2) * 0.25);
    line(ctx, '#8a8a8a', 2, [[0, 0], [0, 50]]);
    shape(ctx, '#2a8a4a', [[0, 50], [16, 80], [8, 80], [20, 106], [-20, 106], [-8, 80], [-16, 80]]);
    ctx.restore();
    if (headlights) glow(ctx, 360, 430, 300, 'rgba(255, 246, 208, 0.15)');
  },
  layBy(ctx, { t = 0 }) {
    // the stranger's car behind, lights on: you can see the lay-by now
    beam(ctx, 0, 920, 720, 870, 0.16, 'rgba(255, 246, 210, 0.38)');
    glow(ctx, 30, 930, 140, 'rgba(255, 246, 210, 0.6)');
    glow(ctx, 450, 300, 520, 'rgba(255, 216, 144, 0.16)');
    glow(ctx, 360, 860, 170, 'rgba(255, 232, 192, 0.30)');
    glow(ctx, 600, 130, 160, 'rgba(200, 220, 255, 0.18)');
    oval(ctx, '#e8ecf4', 600, 130, 26, 26);
    for (let x = -40; x < 720; x += 120) box(ctx, '#d8d8c8', x + ((t * 40) % 120), 1120, 70, 8);
    box(ctx, '#8a8a7a', 0, 1030, 720, 5);
    line(ctx, '#2a2a2a', 6, [[670, 700], [670, 900]]);
    box(ctx, '#1a4aa0', 630, 640, 80, 60);
    text(ctx, 'P', 670, 685, 'bold 40px sans-serif', '#fff', 'center');
    box(ctx, '#2a3a2a', 60, 860, 50, 70);
    for (let i = 0; i < 5; i++) { const x = ((i * 190 + t * 25) % 900) - 90; oval(ctx, 'rgba(200, 210, 220, 0.07)', x, 1000 + i * 10, 200, 26); }
  },
  carriage(ctx, { t = 0, lights = 1 }) {
    if (lights < 0.5) return;
    for (let i = 0; i < 4; i++) {
      const k = i / 4;
      const c = ['#c83a3a', '#3a8ac8', '#d8b83a', '#3ac87a'][i];
      shape(ctx, c + '88', [[10 + k * 200, 140 + k * 160], [60 + k * 180, 160 + k * 150], [60 + k * 180, 200 + k * 140], [10 + k * 200, 190 + k * 150]]);
      shape(ctx, c + '88', [[710 - k * 200, 140 + k * 160], [660 - k * 180, 160 + k * 150], [660 - k * 180, 200 + k * 140], [710 - k * 200, 190 + k * 150]]);
    }
    shape(ctx, '#e8e4d8', [[80, 900], [170, 880], [180, 920], [90, 944]]);
    for (let r = 0; r < 4; r++) line(ctx, '#8a8678', 2, [[92, 896 + r * 10], [168, 880 + r * 10]]);
    const cx = 300 + Math.sin(t * 1.3) * 80;
    oval(ctx, '#b8bcc0', cx, 1180, 12, 22, Math.PI / 2 + t * 3);
    box(ctx, '#c83a3a', cx - 4, 1166, 8, 28);
    for (const x of [200, 520]) { const sw = Math.sin(t * 2 + x) * 6; line(ctx, '#e8c23a', 3, [[x, 30], [x + sw, 90]]); oval(ctx, '#e8c23a', x + sw, 100, 10, 12); }
  },
  trainWindow(ctx, { t = 0 }) {
    for (let i = 0; i < 3; i++) { const y = 230 + i * 20; line(ctx, '#2a2a30', 3, [[40, y + Math.sin(t * 3 + i) * 6], [680, y + Math.sin(t * 3 + i + 1) * 6]]); }
    for (let i = 0; i < 6; i++) box(ctx, 'rgba(255, 255, 255, 0.12)', 60 + i * 110, 190, 60, 8);
    line(ctx, '#e8c23a66', 10, [[150, 180], [150, 1040]]);
  },
  stopDisplay(ctx, { country = 'US' } = {}) {
    box(ctx, '#c83a3a', 60, 230, 160, 120);
    box(ctx, '#3a8ac8', 500, 230, 160, 120);
    text(ctx, ['UK', 'IE'].includes(country) ? 'MIND THE GAP' : 'WATCH THE GAP', 140, 300, 'bold 18px sans-serif', '#fff', 'center');
    text(ctx, 'NO SMOKING', 580, 300, 'bold 18px sans-serif', '#fff', 'center');
    box(ctx, '#e8c23a', 330, 820, 12, 460);
  },
  connectingDoor(ctx, { t = 0 }) {
    box(ctx, '#c83a2a', 60, 640, 40, 90);
    box(ctx, '#2a1416', 66, 624, 26, 18);
    box(ctx, '#e8e4d8', 580, 300, 110, 150);
    for (let r = 0; r < 6; r++) line(ctx, ['#c83a3a', '#3a8ac8', '#3ac87a'][r % 3], 3, [[590, 320 + r * 22], [680, 330 + r * 20]]);
    oval(ctx, '#1a1a1a', 640, 120, 30, 20);
    oval(ctx, Math.floor(t * 2) % 2 ? '#ff3a3a' : '#5a1a1a', 640, 124, 4, 4);
    box(ctx, '#ffffff', 300, 610, 120, 40);
    text(ctx, 'NO ENTRY', 360, 638, 'bold 18px sans-serif', '#c83a3a', 'center');
  },
  platform(ctx, { t = 0 }) {
    for (let i = 0; i < 5; i++) { const x = ((i * 190 + t * 25) % 900) - 90; oval(ctx, 'rgba(200, 210, 220, 0.06)', x, 1060 + i * 6, 220, 24); }
    box(ctx, '#0a0c10', 60, 520, 140, 60);
    text(ctx, 'NO MORE TRAINS', 130, 556, 'bold 16px Consolas, monospace', '#ff8a3a', 'center');
  },
};
