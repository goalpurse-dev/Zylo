// SCARY STORIES SETS, round 2 (owner 2026-12-03: three new kinds of story). Same kit as sets.js, with their details
// and movement built in. NIGHT SHIFT (a closed shopping centre), GRANDMA'S RULES (a note on the fridge), VOICEMAIL.
import { beam, box, darkness, figure, glow, gradient, hand, hash, line, nightVision, oval, shape, text, width, height } from './paint.js';

const HAND = 'italic bold 29px "Segoe Print", "Comic Sans MS", cursive';
const flicker = (t, seed = 0) => (hash(Math.floor(t * 12) + seed) > 0.86 ? 0.35 : 1);
const mannequin = (ctx, x, y, s, o = {}) => figure(ctx, x, y, s, { coat: '#d8d2c6', coatShade: '#bdb6a8', skin: '#e2dccf', legs: '#c8c2b4', look: 'bald', faceless: true, thin: 0.85, ...o });

// ---------------------------------------------------------------- NIGHT SHIFT
function mallScene(ctx, x, y, w, h, { mannequinAt = null, seed = 0, label = '' } = {}) {
  // one small CCTV picture of the mall: shutters, floor, a mannequin somewhere
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  box(ctx, '#1c2024', x, y, w, h);
  for (let i = 0; i < 4; i++) {
    box(ctx, '#2a3036', x + i * (w / 4) + 4, y + h * 0.2, w / 4 - 8, h * 0.5);
    for (let k = 0; k < 6; k++) box(ctx, '#20262c', x + i * (w / 4) + 4, y + h * 0.2 + k * h * 0.08, w / 4 - 8, 2);
  }
  shape(ctx, '#2e3438', [[x, y + h], [x + w, y + h], [x + w * 0.7, y + h * 0.7], [x + w * 0.3, y + h * 0.7]]);
  if (mannequinAt) mannequin(ctx, x + w * mannequinAt[0], y + h * mannequinAt[1], (h / 344) * mannequinAt[2]);
  ctx.restore();
  box(ctx, '#000000', x, y, w, 18);
  ctx.font = 'bold 12px Consolas, monospace';
  ctx.fillStyle = '#e8e8e8';
  ctx.fillText(label, x + 6, y + 13);
  oval(ctx, hash(seed) > 0.5 ? '#ff3a3a' : '#7a1a1a', x + w - 10, y + 9, 3, 3);
}

function cctvWall(ctx, { t = 0, moved = 0, threat = 0, behind = 0, gone = 0 } = {}) {
  // the security room: six monitors, the desk, the logbook, a cold coffee
  gradient(ctx, '#0c1014', '#151a1e');
  box(ctx, '#05070a', 40, 140, 640, 640);
  const cams = [
    ['CAM 1 · ATRIUM', null], ['CAM 2 · FOOD COURT', null], ['CAM 3 · H&B STORE', gone ? null : [0.35 + moved * 0.25, 0.85, 0.55]],
    ['CAM 4 · ESCALATOR', null], ['CAM 5 · CAR PARK', null], ['CAM 6 · SECURITY', 'office'],
  ];
  cams.forEach(([label, what], i) => {
    const x = 52 + (i % 2) * 318;
    const y = 152 + Math.floor(i / 2) * 208;
    if (what === 'office') {
      box(ctx, '#1a1e22', x, y, 306, 196);
      box(ctx, '#2a3036', x + 40, y + 120, 220, 40);
      oval(ctx, '#3a4248', x + 150, y + 100, 26, 30);
      if (behind) mannequin(ctx, x + 205, y + 190, 0.5, { faceless: behind < 1, stare: behind >= 1 ? 1 : 0, skin: '#e2dccf' });
      box(ctx, '#000000', x, y, 306, 18);
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillStyle = '#e8e8e8';
      ctx.fillText(label, x + 6, y + 13);
    } else mallScene(ctx, x, y, 306, 196, { mannequinAt: what, seed: i + Math.floor(t * 2), label });
    if (hash(i * 7 + Math.floor(t * 8)) > 0.93) box(ctx, '#ffffff18', x, y, 306, 196);
  });
  for (let yy = 140; yy < 780; yy += 4) box(ctx, '#00000030', 40, yy, 640, 1);
  glow(ctx, 360, 460, 420, 'rgba(140, 190, 255, 0.10)');
  // the desk
  shape(ctx, '#2a241e', [[0, 860], [720, 860], [720, 1280], [0, 1280]]);
  box(ctx, '#3a3028', 0, 850, 720, 18);
  box(ctx, '#e8e0cc', 90, 930, 220, 150);
  for (let r = 0; r < 7; r++) line(ctx, '#7a7468', 2, [[104, 960 + r * 16], [290, 960 + r * 16]]);
  text(ctx, 'NIGHT LOG', 200, 952, 'bold 18px sans-serif', '#3a3a3a', 'center');
  oval(ctx, '#e8e4dc', 470, 960, 34, 14);
  box(ctx, '#e8e4dc', 436, 900, 68, 60);
  oval(ctx, '#3a2414', 470, 902, 30, 8);
  box(ctx, '#1a1a1e', 560, 880, 60, 120);
  oval(ctx, '#ff3a3a', 590, 900, 4, 4);
  glow(ctx, 590, 900, 20, `rgba(255, 60, 60, ${0.3 * flicker(t, 2)})`);
  hand(ctx, 250, 1150, 0.95, 0.2);
  if (threat) mannequin(ctx, 640, 1240, 1.3, { stare: 1 });
  darkness(ctx, 360, 600, 380, 900, '#020305a0');
}

function mallCorridor(ctx, { t = 0, near = 0, threat = 1, lights = 1, torch = 0 } = {}) {
  // the closed mall at night: shutters down, emergency lights, a mannequin that wasn't there before
  gradient(ctx, '#0a0d12', '#151a20');
  shape(ctx, '#11151a', [[0, 0], [260, 420], [260, 760], [0, 1280]]);
  shape(ctx, '#11151a', [[720, 0], [460, 420], [460, 760], [720, 1280]]);
  for (let i = 0; i < 4; i++) {
    const k = i / 4;
    const x1 = k * 260;
    const x2 = (k + 0.25) * 260;
    shape(ctx, '#2a3038', [[x1, 120 + k * 300], [x2, 120 + (k + 0.25) * 300], [x2, 900 - (k + 0.25) * 140], [x1, 900 - k * 140]]);
    for (let s = 0; s < 10; s++) { const y = 140 + k * 300 + s * (60 - k * 30); line(ctx, '#20262c', 2, [[x1, y], [x2, y + 20]]); }
    shape(ctx, '#2a3038', [[720 - x1, 120 + k * 300], [720 - x2, 120 + (k + 0.25) * 300], [720 - x2, 900 - (k + 0.25) * 140], [720 - x1, 900 - k * 140]]);
    box(ctx, ['#c83a3a', '#3a8ac8', '#d8b83a', '#8a3ac8'][i] + '44', x1 + 10, 90 + k * 300, (x2 - x1) - 20, 24);
  }
  // one shop still lit: the window with mannequins in it
  box(ctx, '#0a0c10', 280, 380, 160, 300);
  box(ctx, '#d8d4c8', 290, 390, 140, 280);
  glow(ctx, 360, 520, 160, `rgba(255, 250, 230, ${0.35 * flicker(t, 4)})`);
  mannequin(ctx, 320, 660, 0.42);
  mannequin(ctx, 400, 660, 0.42);
  shape(ctx, '#3a4048', [[0, 1280], [720, 1280], [460, 760], [260, 760]]);
  for (let i = 0; i < 6; i++) line(ctx, '#ffffff10', 2, [[260 - i * 40, 760 + i * 90], [460 + i * 40, 760 + i * 90]]);
  oval(ctx, '#ffffff14', 360, 1040, 160, 30);
  // the emergency exit sign and its green spill
  box(ctx, '#0e3a1e', 300, 40, 120, 40);
  text(ctx, 'EXIT', 360, 70, 'bold 26px sans-serif', '#5aff8a', 'center');
  glow(ctx, 360, 60, 160, 'rgba(90, 255, 138, 0.12)');
  if (threat) mannequin(ctx, 360 + near * 30, 780 + near * 480, 0.3 + near * 1.3, { stare: near > 0.85 ? 1 : 0, tilt: near > 0.5 ? 0.18 : 0 });
  if (torch) { glow(ctx, 360, 900, 260, 'rgba(255, 244, 210, 0.25)'); darkness(ctx, 360, 900, 220, 520, '#020305'); }
  box(ctx, `rgba(2, 3, 6, ${Math.min(0.85, 1 - lights * flicker(t, 9))})`, 0, 0, width, height);
  darkness(ctx, 360, 700, 300, 860, '#020306b0');
}

function mannequinClose(ctx, { t = 0, turn = 0, stare = 0 } = {}) {
  // too close: its blank face, the shop light behind, a price tag on its wrist
  gradient(ctx, '#1a1c20', '#0c0e12');
  glow(ctx, 360, 300, 500, 'rgba(255, 250, 230, 0.18)');
  ctx.save();
  ctx.translate(360, 1500);
  mannequin(ctx, 0, 0, 3.2, { tilt: turn * 0.35, stare });
  ctx.restore();
  box(ctx, '#e8e0cc', 560, 1050, 70, 46);
  text(ctx, '£49', 595, 1082, 'bold 22px sans-serif', '#3a3a3a', 'center');
  line(ctx, '#e8e0cc', 2, [[560, 1060], [520, 1020]]);
  darkness(ctx, 360, 640, 320, 820, '#020305c0');
}

function staffCorridor(ctx, { t = 0, threat = 0, door = 0 } = {}) {
  // the long staff corridor to the security room, tube light flickering, the door at the end
  gradient(ctx, '#14181c', '#0a0c10');
  shape(ctx, '#1e2428', [[0, 0], [300, 420], [300, 820], [0, 1280]]);
  shape(ctx, '#1a2024', [[720, 0], [420, 420], [420, 820], [720, 1280]]);
  for (let i = 0; i < 5; i++) { const k = i / 5; box(ctx, `rgba(230, 240, 255, ${0.5 * flicker(t, i)})`, 300 - (1 - k) * 200, 60 + k * 340, 120 + (1 - k) * 400, 6); }
  box(ctx, '#2a3036', 300, 420, 120, 400);
  box(ctx, '#3a4048', 310 + door * 60, 430, 100 - door * 60, 390);
  box(ctx, '#e8e0cc', 330, 500, 60, 30);
  text(ctx, 'SECURITY', 360, 520, 'bold 11px sans-serif', '#3a3a3a', 'center');
  shape(ctx, '#2a3036', [[0, 1280], [720, 1280], [420, 820], [300, 820]]);
  for (const [x, y] of [[60, 700], [640, 680]]) { box(ctx, '#c83a2a', x - 14, y, 28, 60); box(ctx, '#2a1416', x - 8, y - 12, 16, 14); }
  box(ctx, '#3a3a2a', 120, 980, 120, 90);
  box(ctx, '#4a4a3a', 130, 940, 100, 50);
  if (threat) mannequin(ctx, 360, 820, 0.36, { stare: 1 });
  darkness(ctx, 360, 640, 280, 820, '#020305b8');
}

// ---------------------------------------------------------------- GRANDMA'S RULES
function grandmaKitchen(ctx, { t = 0, threat = 0 } = {}) {
  // Grandma's kitchen at night: the old fridge with the note, a ticking clock, the cellar door, the garden window
  gradient(ctx, '#1c1a16', '#100e0c');
  for (let y = 0; y < 760; y += 40) for (let x = (y / 40) % 2 ? 0 : 20; x < 720; x += 40) box(ctx, '#221e18', x, y, 20, 20);
  box(ctx, '#d8d0b8', 60, 300, 200, 560);
  box(ctx, '#c8c0a8', 60, 300, 200, 200);
  box(ctx, '#8a8270', 70, 510, 180, 4);
  box(ctx, '#9a927e', 230, 380, 12, 80);
  box(ctx, '#f4ecd4', 100, 560, 120, 150);
  for (let r = 0; r < 6; r++) line(ctx, '#3a3a6a', 2, [[110, 590 + r * 18], [200 - (r % 3) * 20, 590 + r * 18]]);
  for (const [x, y, c] of [[90, 340, '#c83a3a'], [180, 360, '#3a8ac8'], [130, 420, '#d8b83a']]) oval(ctx, c, x, y, 10, 10);
  box(ctx, '#5a5a5a', 150, 548, 20, 16);
  // the clock
  oval(ctx, '#e8e0cc', 400, 180, 50, 50);
  oval(ctx, '#2a2418', 400, 180, 46, 46);
  oval(ctx, '#e8e0cc', 400, 180, 42, 42);
  line(ctx, '#1a1a1a', 4, [[400, 180], [400, 150]]);
  line(ctx, '#c83a2a', 2, [[400, 180], [400 + Math.cos(t * 6.28 / 6 - 1.57) * 36, 180 + Math.sin(t * 6.28 / 6 - 1.57) * 36]]);
  line(ctx, '#1a1a1a', 5, [[400, 180], [420, 192]]);
  // the garden window, the sink, a plant, a radio
  box(ctx, '#2a2418', 320, 300, 300, 260);
  box(ctx, '#0a1218', 336, 316, 268, 228);
  box(ctx, '#2a2418', 464, 316, 12, 228);
  oval(ctx, '#e8ecf4', 560, 360, 16, 16);
  glow(ctx, 560, 360, 80, 'rgba(220, 230, 255, 0.18)');
  for (let i = 0; i < 6; i++) oval(ctx, '#0c140e', 350 + i * 50, 520, 40, 30);
  if (threat) figure(ctx, 420, 520, 0.42, { coat: '#d8d4cc', coatShade: '#bcb8ae', skin: '#d6d0c4', look: 'hair', hair: '#b8b4ac', stare: 1, reach: 1 });
  box(ctx, '#3a3026', 300, 560, 420, 30);
  box(ctx, '#6a6a6a', 380, 562, 160, 22);
  box(ctx, '#2a2420', 600, 500, 70, 60);
  oval(ctx, '#3a6a3a', 635, 490, 34, 24);
  box(ctx, '#3a2a1a', 320, 590, 400, 670);
  for (let x = 330; x < 720; x += 130) { box(ctx, '#4a3624', x, 620, 120, 300); oval(ctx, '#b8a27a', x + 100, 760, 5, 5); }
  shape(ctx, '#2a2a2a', [[0, 1100], [720, 1080], [720, 1280], [0, 1280]]);
  glow(ctx, 160, 700, 300, 'rgba(255, 210, 140, 0.10)');
  darkness(ctx, 360, 620, 300, 860, '#020203b8');
}

function rulesNote(ctx, { t = 0, flip = 0, rules = [] } = {}) {
  // the handwritten note, close: lined paper on the fridge, under a magnet
  box(ctx, '#c8c0a8', 0, 0, width, height);
  for (let y = 0; y < height; y += 90) box(ctx, '#bcb49c', 0, y, width, 3);
  ctx.save();
  ctx.translate(360, 640);
  ctx.rotate(-0.03 + Math.sin(t * 0.8) * 0.006);
  box(ctx, '#00000030', -286, -446, 580, 900);
  box(ctx, flip ? '#efe6cc' : '#f6eed6', -290, -450, 580, 900);
  for (let y = -380; y < 440; y += 56) line(ctx, '#9ab0d0', 2, [[-290, y], [290, y]]);
  line(ctx, '#d89a9a', 2, [[-220, -450], [-220, 450]]);
  oval(ctx, '#c83a3a', 0, -440, 30, 30);
  oval(ctx, '#e86a6a', -8, -448, 10, 8);
  ctx.font = HAND;
  ctx.fillStyle = '#1e2a5a';
  rules.forEach((r, i) => {
    let y = -350 + i * 132;
    const words = r.split(' ');
    let row = '';
    for (const w of words) {
      if (ctx.measureText(row + w).width > 470) { ctx.fillText(row, -205, y); row = ''; y += 42; }
      row += w + ' ';
    }
    ctx.fillText(row, -205, y);
  });
  ctx.restore();
  darkness(ctx, 360, 640, 360, 900, '#0a0806a0');
}

function cellarDoor(ctx, { t = 0, light = 0, knock = 0 } = {}) {
  // the cellar door: two bolts, a chain, light under it that shouldn't be there
  gradient(ctx, '#1a1814', '#0c0b09');
  for (let y = 0; y < 1280; y += 34) box(ctx, '#201c16', 0, y, 720, 2);
  const shake = knock ? Math.sin(t * 60) * knock * 4 : 0;
  ctx.save();
  ctx.translate(shake, 0);
  box(ctx, '#2a2218', 160, 160, 400, 960);
  box(ctx, '#4a3a28', 180, 180, 360, 920);
  for (const y of [240, 560, 860]) box(ctx, '#3e3022', 210, y, 300, 220);
  for (const y of [420, 760]) { box(ctx, '#8a8a8a', 440, y, 90, 16); box(ctx, '#6a6a6a', 470, y - 8, 20, 32); }
  line(ctx, '#9a9a9a', 4, [[200, 600], [260, 640], [320, 600]]);
  oval(ctx, '#b8a27a', 220, 660, 12, 12);
  box(ctx, '#e8e0cc', 290, 300, 140, 60);
  text(ctx, 'CELLAR', 360, 340, 'bold 26px sans-serif', '#3a3026', 'center');
  ctx.restore();
  if (light) { box(ctx, `rgba(255, 200, 120, ${0.9 * light})`, 180, 1096, 360, 6); shape(ctx, `rgba(255, 200, 120, ${0.18 * light})`, [[180, 1102], [540, 1102], [640, 1280], [80, 1280]]); }
  shape(ctx, '#1a1612', [[0, 1100], [720, 1100], [720, 1280], [0, 1280]]);
  if (light) shape(ctx, `rgba(255, 200, 120, ${0.15 * light})`, [[180, 1102], [540, 1102], [660, 1280], [60, 1280]]);
  darkness(ctx, 360, 700, 300, 820, '#020203c0');
}

function hallMirror(ctx, { t = 0, threat = 0, light = 1 } = {}) {
  // the hall mirror in its heavy frame; the dark hallway behind you, reflected
  gradient(ctx, '#1a1612', '#0c0a08');
  for (let x = 0; x < 720; x += 60) box(ctx, '#1e1a14', x, 0, 30, 1280);
  box(ctx, '#5a4428', 130, 180, 460, 720);
  box(ctx, '#7a6038', 146, 196, 428, 688);
  box(ctx, '#0e1014', 166, 216, 388, 648);
  // inside the mirror: the hallway behind you, the stairs, a doorway
  shape(ctx, '#1a1c22', [[166, 216], [300, 420], [300, 760], [166, 864]]);
  shape(ctx, '#16181e', [[554, 216], [420, 420], [420, 760], [554, 864]]);
  box(ctx, '#0a0a0e', 300, 420, 120, 340);
  oval(ctx, '#2a3a4a', 280, 600, 60, 80);
  shape(ctx, '#2a3a4a', [[220, 864], [240, 700], [320, 700], [340, 864]]);
  if (threat) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(166, 216, 388, 648);
    ctx.clip();
    figure(ctx, 430, 900, 0.95, { coat: '#d8d4cc', coatShade: '#bcb8ae', skin: '#d6d0c4', look: 'hair', hair: '#b8b4ac', stare: 1, tilt: -0.2 });
    ctx.restore();
  }
  shape(ctx, '#ffffff10', [[180, 216], [260, 216], [190, 864], [166, 864]]);
  box(ctx, '#3a2a1a', 200, 940, 320, 30);
  box(ctx, '#b8a27a', 300, 900, 40, 40);
  oval(ctx, '#e8e0cc', 420, 920, 22, 16);
  box(ctx, `rgba(2, 2, 3, ${0.75 * (1 - light)})`, 0, 0, width, height);
  darkness(ctx, 360, 560, 300, 820, '#020203c0');
}

function gardenWindow(ctx, { t = 0, threat = 1, near = 0 } = {}) {
  // looking out at Grandma's garden: moon, washing line, the path, and her at the end of it in her nightgown
  gradient(ctx, '#0c1420', '#05080c');
  oval(ctx, '#e8ecf4', 560, 220, 34, 34);
  glow(ctx, 560, 220, 200, 'rgba(220, 230, 255, 0.2)');
  for (let i = 0; i < 9; i++) shape(ctx, '#05080a', [[i * 90 - 50, 720], [i * 90 + 30, 400 + (i % 3) * 50], [i * 90 + 110, 720]]);
  shape(ctx, '#0e1a12', [[0, 720], [720, 700], [720, 1280], [0, 1280]]);
  shape(ctx, '#3a3a34', [[330, 720], [390, 720], [560, 1280], [160, 1280]]);
  line(ctx, '#3a3a3a', 2, [[0, 640], [720, 600]]);
  for (const [i, x] of [120, 200, 520].entries()) { ctx.save(); ctx.translate(x, 640 - x * 0.055); ctx.rotate(Math.sin(t * 1.4 + i) * 0.15); box(ctx, '#c8c4bc', -20, 0, 40, 60); ctx.restore(); }
  if (threat) {
    const s = 0.3 + near * 1.1;
    figure(ctx, 360, 740 + near * 420, s, { coat: '#e0dcd4', coatShade: '#c4c0b8', skin: '#d6d0c4', look: 'hair', hair: '#b8b4ac', stare: near > 0.3 ? 1 : 0, reach: 1 });
    glow(ctx, 360, 740 + near * 420 - 200 * s, 120 * s, 'rgba(220, 230, 255, 0.15)');
  }
  // the window frame and the net curtain
  box(ctx, '#2a2418', 0, 0, 720, 60);
  box(ctx, '#2a2418', 0, 1220, 720, 60);
  box(ctx, '#2a2418', 0, 0, 50, 1280);
  box(ctx, '#2a2418', 670, 0, 50, 1280);
  box(ctx, '#2a2418', 352, 0, 16, 1280);
  ctx.save();
  ctx.globalAlpha = 0.18;
  for (let x = 50; x < 670; x += 14) line(ctx, '#e8e4dc', 6, [[x + Math.sin(t + x) * 3, 60], [x + Math.sin(t * 1.2 + x) * 6, 1220]]);
  ctx.restore();
  for (let i = 0; i < 30; i++) oval(ctx, 'rgba(200, 220, 255, 0.35)', 60 + hash(i) * 600, 80 + ((hash(i + 5) * 1100 + t * 30 * hash(i)) % 1100), 2, 3);
}

// ---------------------------------------------------------------- VOICEMAIL
function voicemailPhone(ctx, { t = 0, count = 3, playing = -1, from = 'You', when = 'Tomorrow, 03:33' } = {}) {
  // the voicemail screen, held in both hands in the dark: messages from your own number, dated tomorrow
  box(ctx, '#020306', 0, 0, width, height);
  glow(ctx, 360, 620, 520, 'rgba(120, 160, 255, 0.12)');
  ctx.save();
  ctx.translate(360, 600);
  ctx.fillStyle = '#0d0f14';
  ctx.beginPath();
  ctx.roundRect(-220, -420, 440, 840, 44);
  ctx.fill();
  box(ctx, '#f2f2f6', -200, -390, 400, 780);
  text(ctx, 'Voicemail', -170, -320, 'bold 40px sans-serif', '#111', 'start');
  for (let i = 0; i < count; i++) {
    const y = -270 + i * 120;
    box(ctx, i === playing ? '#e4ecff' : '#f2f2f6', -200, y, 400, 116);
    box(ctx, '#d8d8de', -200, y + 114, 400, 2);
    oval(ctx, '#c83a3a', -176, y + 40, 7, 7);
    text(ctx, from, -156, y + 48, 'bold 30px sans-serif', '#111', 'start');
    text(ctx, when, -156, y + 86, '22px sans-serif', i === count - 1 ? '#c83a3a' : '#666', 'start');
    text(ctx, `0:0${3 + i * 2}`, 180, y + 48, '22px sans-serif', '#666', 'end');
    if (i === playing) {
      for (let k = 0; k < 40; k++) box(ctx, '#3a6ae8', -150 + k * 8, y + 100 - Math.abs(Math.sin(k * 0.7 + t * 9)) * 18 * hash(k + Math.floor(t * 10)), 5, Math.abs(Math.sin(k * 0.7 + t * 9)) * 18 * hash(k + Math.floor(t * 10)) + 2);
    }
  }
  ctx.restore();
  hand(ctx, 150, 1000, 1, 0.5);
  hand(ctx, 572, 1000, 1, -0.5, true);
}

function streetBelow(ctx, { t = 0, threat = 0 } = {}) {
  // from your window, looking down: the wet street, one lamp, a parked car, a phone box, and someone looking up
  gradient(ctx, '#05070c', '#0e1218');
  for (let i = 0; i < 3; i++) box(ctx, '#0a0c10', i * 260 - 20, 0, 220, 300 + i * 30);
  shape(ctx, '#1a1e24', [[0, 500], [720, 440], [720, 1280], [0, 1280]]);
  shape(ctx, '#262a30', [[0, 560], [720, 500], [720, 620], [0, 690]]);
  shape(ctx, '#262a30', [[0, 1040], [720, 960], [720, 1080], [0, 1170]]);
  for (let i = 0; i < 6; i++) box(ctx, '#d8d8c8', 60 + i * 120, 820 - i * 14, 60, 6);
  line(ctx, '#15181c', 8, [[560, 220], [560, 560]]);
  box(ctx, '#ffe0a0', 528, 216, 64, 12);
  beam(ctx, 560, 226, 560, 900, 0.5, 'rgba(255, 216, 144, 0.22)');
  oval(ctx, 'rgba(255, 216, 144, 0.25)', 560, 780, 160, 40);
  shape(ctx, '#2a3240', [[90, 900], [330, 880], [350, 960], [70, 980]]);
  shape(ctx, '#141a22', [[130, 880], [290, 870], [300, 900], [120, 910]]);
  box(ctx, '#a82a22', 420, 600, 60, 140);
  box(ctx, '#e8d8a0', 430, 620, 40, 50);
  for (let i = 0; i < 50; i++) { const x = hash(i) * 720; const y = ((hash(i + 3) * 1280 + t * 800) % 1280); line(ctx, 'rgba(200, 220, 255, 0.25)', 1.5, [[x, y], [x - 3, y + 16]]); }
  if (threat) figure(ctx, 560, 780, 0.35, { coat: '#345355', skin: '#be9175', look: 'hair', stare: 1, tilt: -0.4 });
  // the window ledge you're leaning on
  box(ctx, '#e8e4dc', 0, 1180, 720, 100);
  box(ctx, '#c8c4bc', 0, 1180, 720, 10);
  hand(ctx, 160, 1260, 0.9, 0.1);
  darkness(ctx, 360, 700, 340, 860, '#020306b0');
}

function wardrobe(ctx, { t = 0, open = 0.1, threat = 0 } = {}) {
  // the wardrobe across your room, door ajar, coat hangers, and in the gap, a face that's yours
  gradient(ctx, '#121522', '#080a12');
  box(ctx, '#1c1a24', 140, 120, 440, 1040);
  box(ctx, '#2a2632', 156, 136, 408, 1008);
  const gap = 20 + open * 220;
  box(ctx, '#030305', 360 - gap / 2, 150, gap, 980);
  for (let i = 0; i < 4; i++) line(ctx, '#3a3a40', 3, [[360 - gap / 2 + 10 + i * 12, 200], [360 - gap / 2 + 4 + i * 12, 240]]);
  if (threat) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(360 - gap / 2, 150, gap, 980);
    ctx.clip();
    figure(ctx, 360, 1200, 1.4, { coat: '#345355', coatShade: '#253b40', skin: '#be9175', look: 'hair', stare: 1, tilt: 0.12 });
    ctx.restore();
  }
  shape(ctx, '#2e2a36', [[160, 150], [360 - gap / 2, 150], [360 - gap / 2, 1130], [160, 1130]]);
  shape(ctx, '#2e2a36', [[360 + gap / 2, 150], [560, 150], [560, 1130], [360 + gap / 2, 1130]]);
  for (const x of [330 - gap / 2, 390 + gap / 2]) oval(ctx, '#b8a27a', x, 640, 8, 8);
  box(ctx, '#2a2632', 120, 1160, 480, 20);
  shape(ctx, '#1a1622', [[0, 1180], [720, 1160], [720, 1280], [0, 1280]]);
  shape(ctx, '#3a3242', [[40, 1210], [180, 1196], [200, 1240], [60, 1250]]);
  glow(ctx, 650, 300, 200, `rgba(130, 160, 255, ${0.08 + 0.02 * Math.sin(t)})`);
  darkness(ctx, 360, 640, 260, 780, '#020306c8');
}

export const MORE = {
  cctvWall: { story: 'night-shift', paint: cctvWall },
  mallCorridor: { story: 'night-shift', paint: mallCorridor },
  mannequinClose: { story: 'night-shift', paint: mannequinClose },
  staffCorridor: { story: 'night-shift', paint: staffCorridor },
  grandmaKitchen: { story: 'grandmas-rules', paint: grandmaKitchen },
  rulesNote: { story: 'grandmas-rules', paint: rulesNote, keepTop: 230, maxZoom: 1.2 },
  cellarDoor: { story: 'grandmas-rules', paint: cellarDoor },
  hallMirror: { story: 'grandmas-rules', paint: hallMirror },
  gardenWindow: { story: 'grandmas-rules', paint: gardenWindow },
  voicemailPhone: { story: 'voicemail', paint: voicemailPhone, keepTop: 200 },
  streetBelow: { story: 'voicemail', paint: streetBelow },
  wardrobe: { story: 'voicemail', paint: wardrobe },
};
