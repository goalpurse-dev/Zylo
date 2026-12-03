// SCARY STORIES SETS: every place a story in supabase/functions/_shared/director/scaryScenarios.js may use, painted
// on a 720x1280 canvas. Each set takes options: `threat` (0 = not there, 1 = there), `t` (seconds, for flicker and
// sway) and set-specific ones. The Witness sets still live in opening.js.
import { DETAILS } from './set-details.js';
import { MORE } from './sets-more.js';
import { WITNESS_SETS } from './sets-witness.js';
import { beam, box, darkness, figure, glow, gradient, hand, hash, line, nightVision, oval, shape, text, width, height } from './paint.js';

const flicker = (t, seed = 0) => (hash(Math.floor(t * 12) + seed) > 0.86 ? 0.35 : 1);

// ---------------------------------------------------------------- UNDER (someone is under your bed)
function bedroom(ctx, { threat = 0, t = 0 } = {}) {
  gradient(ctx, '#151a2a', '#0c0f18');
  // moonlit window with the curtain half open
  box(ctx, '#0a0d16', 420, 170, 230, 300);
  gradient(ctx, '#2a3d66', '#16223d', 180, 460);
  box(ctx, '#0c1020', 0, 0, 430, 1280);
  box(ctx, '#0c1020', 650, 0, 70, 1280);
  gradient(ctx, '#151a2a', '#0c0f18', 0, 170);
  box(ctx, '#151a2a', 430, 470, 220, 810);
  box(ctx, '#2a3d66', 430, 180, 210, 280);
  oval(ctx, '#dfe6ff', 560, 250, 26, 26);
  glow(ctx, 560, 250, 90, '#cfe0ff33');
  for (let i = 0; i < 4; i++) box(ctx, '#0e1426', 430 + i * 70, 180, 6, 280);
  box(ctx, '#0e1426', 430, 316, 210, 6);
  shape(ctx, '#3a2440', [[600, 160], [660, 160], [668, 520], [620, 540]]);
  beam(ctx, 520, 330, 300, 1050, 0.32, '#9fb6ff2a');
  // posters, a shelf, the desk with a dim lamp
  box(ctx, '#2a2238', 60, 220, 120, 160);
  box(ctx, '#4a2a3a', 70, 232, 100, 136);
  oval(ctx, '#d8b26a', 120, 290, 28, 28);
  box(ctx, '#232a3a', 220, 250, 130, 90);
  box(ctx, '#3a5a6a', 230, 260, 110, 70);
  box(ctx, '#2a2230', 40, 470, 230, 12);
  for (let i = 0; i < 7; i++) box(ctx, ['#6a3a3a', '#3a5a6a', '#6a6a3a', '#4a3a6a'][i % 4], 52 + i * 28, 420 + (i % 3) * 8, 22, 50 - (i % 3) * 8);
  // wardrobe, door ajar, a dark gap
  box(ctx, '#1c1a22', 30, 540, 190, 520);
  box(ctx, '#05060a', 124, 548, 18, 504);
  shape(ctx, '#24212c', [[142, 548], [214, 560], [214, 1040], [142, 1052]]);
  oval(ctx, '#b8a27a', 116, 800, 4, 4);
  // the bed: headboard, duvet, the black gap underneath
  box(ctx, '#2a2030', 250, 640, 440, 110);
  shape(ctx, '#3a4a7a', [[230, 760], [700, 760], [720, 930], [210, 930]]);
  shape(ctx, '#2c3a64', [[230, 760], [420, 760], [440, 930], [210, 930]]);
  oval(ctx, '#d8d8e8', 340, 790, 70, 26);
  box(ctx, '#1a1622', 210, 930, 510, 26);
  box(ctx, '#020203', 230, 956, 490, 70);
  box(ctx, '#1a1622', 222, 956, 16, 110);
  box(ctx, '#1a1622', 700, 956, 16, 110);
  // floor, rug, the door with the landing light under it
  gradient(ctx, '#1a1a26', '#0e0e16', 1026, 1280);
  oval(ctx, '#2a2238', 420, 1150, 240, 60);
  if (threat) {
    // two eyes in the gap under the bed
    oval(ctx, '#f4ecdc', 470, 990, 9, 5);
    oval(ctx, '#f4ecdc', 500, 989, 9, 5);
    oval(ctx, '#a51f27', 471, 990, 3, 3);
    oval(ctx, '#a51f27', 501, 989, 3, 3);
    shape(ctx, '#c9c4b8', [[560, 1010], [600, 1004], [640, 1030], [600, 1040], [566, 1030]]);
    for (let i = 0; i < 4; i++) line(ctx, '#c9c4b8', 6, [[600 + i * 9, 1026], [612 + i * 11, 1046]]);
  }
  glow(ctx, 330, 300, 60, `rgba(255, 190, 110, ${0.16 * flicker(t)})`);
  darkness(ctx, 420, 760, 300, 820, '#020308c8');
}

function underBed(ctx, { threat = 1, t = 0, torch = [360, 700] } = {}) {
  // torch POV into the gap under the bed: dust, a box, a shoe, and him
  box(ctx, '#020203', 0, 0, width, height);
  shape(ctx, '#1d1a20', [[0, 330], [720, 300], [720, 360], [0, 400]]);
  for (let i = 0; i < 9; i++) line(ctx, '#2a2530', 4, [[i * 90, 334 - i * 3], [i * 90, 390 - i * 4]]);
  gradient(ctx, '#1a1612', '#0e0b09', 860, 1280);
  shape(ctx, '#2a2218', [[0, 860], [720, 820], [720, 1280], [0, 1280]]);
  box(ctx, '#5a4632', 40, 760, 170, 120);
  box(ctx, '#6a543a', 40, 760, 170, 22);
  text(ctx, 'XMAS', 80, 840, 'bold 30px Consolas, monospace', '#2a1e14');
  shape(ctx, '#7a2a2a', [[560, 880], [680, 868], [700, 900], [570, 920]]);
  box(ctx, '#e8e0cc', 600, 862, 60, 8);
  for (let i = 0; i < 40; i++) oval(ctx, '#ffffff10', hash(i) * 720, 820 + hash(i + 9) * 400, 3 + hash(i + 4) * 8, 1.5);
  if (threat) {
    // his head on the floor, turned sideways toward you, smiling; his body runs back into the dark
    shape(ctx, '#2a2826', [[380, 640], [720, 600], [720, 760], [400, 790]]);
    ctx.save();
    ctx.translate(330, 700);
    ctx.rotate(-0.32);
    ctx.scale(2.6, 2.6);
    oval(ctx, '#d6d0c4', 0, 0, 46, 58);
    oval(ctx, '#00000020', 14, 4, 30, 50);
    for (const [ex, ey] of [[-18, -12], [18, -14]]) {
      oval(ctx, '#1d1218', ex, ey, 14, 11);
      oval(ctx, '#f4ecdc', ex, ey, 11, 8.5);
      oval(ctx, '#a51f27', ex + 1, ey, 4, 4);
      oval(ctx, '#050507', ex + 1, ey, 1.8, 1.8);
    }
    shape(ctx, '#170c11', [[-28, 20], [0, 28], [28, 18], [22, 34], [0, 40], [-22, 32]]);
    shape(ctx, '#ede1c8', [[-24, 22], [0, 29], [24, 20], [20, 27], [0, 33], [-20, 28]]);
    for (let tx = -18; tx <= 18; tx += 6) line(ctx, '#5e4a44', 0.9, [[tx, 23], [tx, 31]]);
    ctx.restore();
    // and his hand, flat on the floor, already halfway to you
    shape(ctx, '#d6d0c4', [[300, 980], [420, 960], [470, 990], [420, 1010], [310, 1012]]);
    for (let i = 0; i < 4; i++) line(ctx, '#d6d0c4', 12, [[430 + i * 10, 976 + i * 6], [500 + i * 16, 966 + i * 14]]);
    line(ctx, '#2a2826', 36, [[300, 996], [120, 1010]]);
  }
  // the torch: everything outside its circle stays black
  const [tx, ty] = torch;
  glow(ctx, tx, ty, 300, '#fff1cc55');
  darkness(ctx, tx, ty, 230, 420, '#020203');
}

function landing(ctx, { threat = 0, t = 0, below = 0, shadow = 0 } = {}) {
  gradient(ctx, '#1c1a24', '#0f0e14');
  // corridor walls in perspective, photos, a night-light, the parents' door, the stairs dropping away
  shape(ctx, '#24212c', [[0, 0], [220, 300], [220, 900], [0, 1280]]);
  shape(ctx, '#1f1c26', [[720, 0], [500, 300], [500, 900], [720, 1280]]);
  box(ctx, '#15131a', 220, 300, 280, 600);
  box(ctx, '#2e2834', 270, 400, 180, 500);
  box(ctx, '#3a3240', 284, 414, 152, 486);
  oval(ctx, '#b8a27a', 422, 670, 6, 6);
  box(ctx, '#ffcf8a', 270, 896, 180, 4);
  glow(ctx, 360, 900, 120, '#ffcf8a30');
  for (const [x, y, w, h] of [[40, 380, 90, 110], [60, 540, 70, 90], [580, 420, 80, 100]]) {
    box(ctx, '#3a2e22', x, y, w, h);
    box(ctx, '#8a8070', x + 8, y + 8, w - 16, h - 16);
    oval(ctx, '#5a6a7a', x + w / 2 - 10, y + h / 2, 10, 12);
    oval(ctx, '#c49a7a', x + w / 2 + 12, y + h / 2 + 4, 9, 11);
  }
  box(ctx, '#e8e0cc', 610, 860, 22, 16);
  glow(ctx, 621, 868, 70, `rgba(140, 200, 255, ${0.35 * flicker(t, 3)})`);
  // banister and the stairs going down on the left
  shape(ctx, '#0a090c', [[0, 960], [300, 930], [300, 1280], [0, 1280]]);
  // the stairs dropping away into the hall; light from downstairs when the front door is open
  for (let i = 0; i < 7; i++) {
    const y = 960 + i * 46;
    shape(ctx, i % 2 ? '#1c1820' : '#241f28', [[0, y + 6], [290 - i * 10, y - 4], [290 - i * 10, y + 40], [0, y + 46]]);
    box(ctx, '#3a3238', 0, y + 4, 290 - i * 10, 3);
  }
  if (below) {
    glow(ctx, 110, 1280, 380 * below, `rgba(255, 200, 120, ${0.5 * below})`);
    shape(ctx, `rgba(255, 200, 120, ${0.14 * below})`, [[0, 1280], [300, 930], [300, 980], [60, 1280]]);
  }
  if (shadow) {
    // a long shadow climbing the wall from the bottom of the stairs
    ctx.save();
    ctx.globalAlpha = 0.85 * shadow;
    ctx.translate(120, 1100);
    ctx.transform(1, 0, -0.55, 1, 0, 0);
    shape(ctx, '#050406', [[-30, 0], [30, 0], [40, -260], [24, -300], [26, -340], [0, -372], [-26, -340], [-24, -300], [-40, -260]]);
    shape(ctx, '#050406', [[30, -250], [90, -330], [104, -320], [40, -230]]);
    ctx.restore();
  }
  for (let i = 0; i < 6; i++) box(ctx, '#2a2420', 30 + i * 48, 940 - i * 4, 10, 140);
  box(ctx, '#3a3028', 10, 930, 300, 14);
  gradient(ctx, '#2a2530', '#18151c', 900, 1280);
  shape(ctx, '#2a2530', [[300, 930], [720, 900], [720, 1280], [300, 1280]]);
  if (threat) figure(ctx, 560, 1010, 0.62, { coat: '#3a3836', coatShade: '#2a2826', skin: '#d6d0c4', look: 'bald', stare: 1, thin: 0.8, tilt: 0.25 });
  darkness(ctx, 360, 700, 300, 860, '#020308b8');
}

function kitchenWindow(ctx, { threat = 0, t = 0 } = {}) {
  gradient(ctx, '#1a1e22', '#0e1114');
  // the window over the sink, the garden black outside, your reflection and maybe his
  box(ctx, '#2a2e30', 120, 220, 480, 470);
  box(ctx, '#060a0c', 136, 236, 448, 438);
  box(ctx, '#2a2e30', 352, 236, 16, 438);
  for (let i = 0; i < 18; i++) oval(ctx, '#0f1a14', 150 + hash(i) * 420, 560 + hash(i + 3) * 110, 30 + hash(i + 7) * 50, 40);
  oval(ctx, '#ffffff10', 250, 400, 40, 52);
  shape(ctx, '#ffffff0c', [[200, 470], [300, 470], [320, 674], [180, 674]]);
  if (threat) figure(ctx, 470, 700, 0.85, { coat: '#1a1c20', skin: '#d6d0c4', look: 'bald', stare: 1, thin: 0.8 });
  box(ctx, '#2a2e30', 100, 690, 520, 26);
  // worktop, sink, kettle, plant, cupboards
  box(ctx, '#3a3a38', 0, 716, 720, 40);
  box(ctx, '#5a5e60', 230, 718, 260, 30);
  box(ctx, '#1a1c1e', 246, 722, 228, 22);
  line(ctx, '#8a9094', 10, [[360, 716], [360, 650], [400, 640]]);
  box(ctx, '#c8c4bc', 560, 640, 70, 76);
  box(ctx, '#2a2a2a', 572, 628, 46, 14);
  box(ctx, '#7a4a32', 60, 668, 50, 48);
  oval(ctx, '#3a6a3a', 85, 650, 36, 26);
  box(ctx, '#2a2c2e', 0, 756, 720, 524);
  for (let x = 20; x < 720; x += 175) {
    box(ctx, '#33363a', x, 790, 160, 440);
    box(ctx, '#8a8a88', x + 130, 980, 8, 60);
  }
  glow(ctx, 360, 150, 300, `rgba(255, 240, 210, ${0.12 * flicker(t, 5)})`);
  darkness(ctx, 360, 520, 300, 900, '#030406c0');
}

// ---------------------------------------------------------------- RING TWICE (doorbell camera at 3 AM)
function bedPhone(ctx, { threat = 1, t = 0 } = {}) {
  // in bed in the dark, the phone in both hands: the doorbell app's motion alert and its live view
  box(ctx, '#03040a', 0, 0, width, height);
  shape(ctx, '#141a2c', [[0, 900], [720, 860], [720, 1280], [0, 1280]]);
  oval(ctx, '#1a2238', 120, 1000, 200, 70);
  glow(ctx, 360, 640, 520, '#7aa0ff22');
  ctx.save();
  ctx.translate(360, 620);
  ctx.rotate(-0.03);
  ctx.fillStyle = '#0d0f14';
  ctx.beginPath();
  ctx.roundRect(-200, -380, 400, 760, 40);
  ctx.fill();
  box(ctx, '#11161e', -180, -350, 360, 700);
  text(ctx, '03:07', 0, -300, 'bold 26px sans-serif', '#d8e0ea', 'center');
  // the motion banner
  ctx.fillStyle = '#e8eaee';
  ctx.beginPath();
  ctx.roundRect(-170, -270, 340, 92, 18);
  ctx.fill();
  oval(ctx, '#3a7aff', -130, -224, 22, 22);
  text(ctx, 'Front Door', -98, -232, 'bold 22px sans-serif', '#111', 'start');
  text(ctx, 'Someone is at your door', -98, -200, '19px sans-serif', '#333', 'start');
  // the live view thumbnail: green porch, a figure
  box(ctx, '#0c140e', -170, -150, 340, 420);
  shape(ctx, '#2a3a2c', [[-50, -60], [50, -60], [170, 270], [-170, 270]]);
  glow(ctx, 0, -120, 160, '#a0ffb030');
  if (threat) figure(ctx, 0, 230, 0.75, { coat: '#1a2a1c', skin: '#a8c8aa', look: 'hat', stare: 1 });
  oval(ctx, Math.floor(t * 3) % 2 ? '#ff3b3b' : '#7a1a1a', -140, -125, 7, 7);
  text(ctx, 'LIVE', -126, -118, 'bold 18px Consolas, monospace', '#ffffff', 'start');
  box(ctx, '#ff3b3b', -170, 290, 160, 46);
  text(ctx, 'Talk', -90, 321, 'bold 22px sans-serif', '#fff', 'center');
  box(ctx, '#2a2e36', 10, 290, 160, 46);
  text(ctx, 'Siren', 90, 321, 'bold 22px sans-serif', '#fff', 'center');
  ctx.restore();
  hand(ctx, 140, 1010, 1, 0.35);
  hand(ctx, 590, 1030, 1, -0.3, true);
  darkness(ctx, 360, 620, 420, 900, '#020306');
}
function porch(ctx, { threat = 1, near = 0.4 } = {}) {
  // the doorbell camera's fish-eye: path, gate, a porch lamp; graded to night vision after painting
  gradient(ctx, '#2a2a2a', '#111');
  box(ctx, '#1e1e1e', 0, 0, 720, 300);
  for (let i = 0; i < 9; i++) oval(ctx, '#151515', 40 + i * 80, 300, 60, 90);
  shape(ctx, '#4a4a4a', [[260, 330], [460, 330], [720, 1280], [0, 1280]]);
  for (let i = 0; i < 9; i++) line(ctx, '#3a3a3a', 3, [[230 - i * 26, 380 + i * 100], [490 + i * 26, 380 + i * 100]]);
  box(ctx, '#3a3a3a', 0, 320, 260, 30);
  box(ctx, '#3a3a3a', 460, 320, 260, 30);
  for (let x = 0; x < 720; x += 40) if (x < 250 || x > 470) box(ctx, '#3a3a3a', x, 300, 8, 60);
  box(ctx, '#5a5a5a', 20, 600, 120, 80);
  box(ctx, '#6a6a6a', 30, 560, 100, 40);
  shape(ctx, '#2a2a2a', [[560, 640], [700, 600], [720, 900], [580, 880]]);
  glow(ctx, 360, 160, 260, '#ffffff40');
  if (threat) {
    const s = 0.5 + near * 1.6;
    figure(ctx, 360, 700 + near * 600, s, { coat: '#2a2a2a', coatShade: '#1a1a1a', skin: '#bdbdbd', look: 'hat', stare: near > 0.3 ? 1 : 0 });
  }
  nightVision(ctx, near * 100, [170, 215, 170]);
}

function gardenCam(ctx, { threat = 0, seed = 1 } = {}) {
  gradient(ctx, '#222', '#0c0c0c');
  box(ctx, '#1a1a1a', 0, 0, 720, 420);
  for (let i = 0; i < 7; i++) oval(ctx, '#121212', 60 + i * 110, 380, 80, 120);
  // fence, shed, trampoline, washing line, the back door at the bottom right
  for (let x = 0; x < 720; x += 46) box(ctx, '#3a3a3a', x, 400, 40, 180);
  box(ctx, '#2a2a2a', 0, 400, 720, 10);
  shape(ctx, '#4a4a4a', [[40, 560], [240, 560], [240, 760], [40, 760]]);
  shape(ctx, '#3a3a3a', [[20, 560], [140, 480], [260, 560]]);
  box(ctx, '#1e1e1e', 110, 640, 60, 120);
  oval(ctx, '#2a2a2a', 470, 760, 170, 48);
  oval(ctx, '#111', 470, 754, 150, 38);
  for (let i = -2; i <= 2; i++) line(ctx, '#3a3a3a', 5, [[470 + i * 60, 770], [470 + i * 68, 860]]);
  line(ctx, '#555', 2, [[0, 470], [720, 520]]);
  for (const x of [180, 260, 380]) box(ctx, '#6a6a6a', x, 478 + x * 0.06, 40, 54);
  box(ctx, '#3a3a3a', 0, 860, 720, 420);
  box(ctx, '#5a5a5a', 520, 940, 200, 340);
  box(ctx, '#7a7a7a', 540, 960, 160, 160);
  if (threat) figure(ctx, 610, 1240, 0.9, { coat: '#2a2a2a', skin: '#bdbdbd', look: 'hat', stare: 1 });
  nightVision(ctx, seed, [170, 215, 170]);
}

function backDoor(ctx, { threat = 0, open = 0 } = {}) {
  gradient(ctx, '#1c1e22', '#0f1114');
  // the kitchen back door from inside: glass panel, key in the lock, the garden black beyond
  box(ctx, '#26292e', 170, 200, 380, 920);
  const swing = open * 160;
  shape(ctx, '#020304', [[190, 220], [530, 220], [530, 1110], [190, 1110]]);
  shape(ctx, '#3a3f46', [[190 + swing, 220], [530, 220 - swing * 0.08], [530, 1110 + swing * 0.08], [190 + swing, 1110]]);
  box(ctx, '#0a0f14', 240 + swing * 0.9, 290, 230 - swing * 0.6, 330);
  line(ctx, '#3a3f46', 6, [[355 + swing * 0.6, 290], [355 + swing * 0.6, 620]]);
  oval(ctx, '#b8a27a', 500, 700, 9, 9);
  box(ctx, '#d8c27a', 497, 700, 6, 30);
  if (threat) {
    // a face pressed to the glass
    oval(ctx, '#bdbab2', 330 + swing * 0.9, 430, 70, 86);
    for (const ex of [-24, 24]) { oval(ctx, '#f4ecdc', 330 + swing * 0.9 + ex, 420, 13, 9); oval(ctx, '#050507', 330 + swing * 0.9 + ex, 420, 3, 3); }
    shape(ctx, '#170c11', [[300 + swing * 0.9, 465], [360 + swing * 0.9, 462], [350 + swing * 0.9, 482], [310 + swing * 0.9, 482]]);
    box(ctx, '#ffffff18', 250 + swing * 0.9, 380, 160, 6);
  }
  box(ctx, '#3a3a38', 0, 1120, 720, 160);
  box(ctx, '#5a3a2a', 230, 1140, 260, 60);
  box(ctx, '#2a2c2e', 0, 600, 150, 520);
  box(ctx, '#2a2c2e', 570, 600, 150, 520);
  box(ctx, '#c8c4bc', 600, 520, 80, 80);
  glow(ctx, 360, 260, 360, '#ffe8c014');
  darkness(ctx, 360, 640, 300, 860, '#030406c8');
}

// ---------------------------------------------------------------- THE MONITOR (a voice on the baby monitor)
function livingRoom(ctx, { t = 0, threat = 0, nv = 0 } = {}) {
  gradient(ctx, '#161a24', '#0b0d12');
  // TV glow, sofa, the monitor on the coffee table, the stairs going up into dark
  box(ctx, '#05070b', 470, 0, 250, 1280);
  shape(ctx, '#0e1016', [[470, 0], [720, 0], [720, 1280], [470, 1280]]);
  for (let i = 0; i < 8; i++) box(ctx, '#1a1c24', 470 + i * 30, 700 - i * 80, 250 - i * 30, 14);
  box(ctx, '#0a0c10', 40, 300, 330, 200);
  box(ctx, '#3a6aa0', 52, 312, 306, 176);
  glow(ctx, 200, 400, 360, `rgba(110, 160, 255, ${0.22 * flicker(t, 2)})`);
  box(ctx, '#1a1c22', 60, 500, 290, 40);
  shape(ctx, '#3a3040', [[0, 760], [460, 740], [470, 960], [0, 980]]);
  shape(ctx, '#2c2432', [[0, 680], [440, 660], [460, 760], [0, 780]]);
  for (const x of [60, 220]) oval(ctx, '#5a3a4a', x + 60, 730, 70, 30);
  box(ctx, '#3a2a20', 120, 1020, 360, 30);
  box(ctx, '#2a1e18', 140, 1050, 20, 120);
  box(ctx, '#2a1e18', 440, 1050, 20, 120);
  // the monitor: a small screen, green night view, signal bars
  box(ctx, '#e8e4dc', 260, 930, 130, 92);
  box(ctx, '#0a140c', 270, 940, 110, 66);
  glow(ctx, 325, 973, 90, '#7aff9a30');
  shape(ctx, '#2a5a34', [[290, 990], [330, 960], [360, 990]]);
  oval(ctx, '#ff3b3b', 378, 1012, 3, 3);
  box(ctx, '#8a8aa0', 420, 1004, 26, 16);
  box(ctx, '#c84a3a', 300, 1000, 40, 20);
  // him, sitting in your place on the sofa, one hand up
  if (threat) figure(ctx, 230, 900, 0.62, { coat: '#2a2a2a', skin: '#d6d0c4', look: 'hair', stare: 1, crouch: 0.9, reach: 1 });
  if (nv) { box(ctx, '#ffffff10', 0, 0, width, height); nightVision(ctx, 4, [180, 225, 180]); return; }
  darkness(ctx, 260, 760, 260, 820, '#020308cc');
}

function nursery(ctx, { threat = 0, seed = 2, rock = 0 } = {}) {
  gradient(ctx, '#2a2a2a', '#151515');
  // the monitor's camera, high in a corner: cot, mobile, chair, window
  box(ctx, '#1c1c1c', 0, 0, 720, 520);
  box(ctx, '#3a3a3a', 480, 140, 180, 220);
  box(ctx, '#5a5a5a', 492, 152, 156, 196);
  box(ctx, '#3a3a3a', 566, 152, 8, 196);
  shape(ctx, '#2a2a2a', [[0, 520], [720, 520], [720, 1280], [0, 1280]]);
  for (let i = 0; i < 10; i++) line(ctx, '#232323', 2, [[i * 80, 520], [i * 80 - 200, 1280]]);
  const sway = Math.sin(rock * 3) * 14 * (threat ? 1 : 0);
  ctx.save();
  ctx.translate(sway, 0);
  box(ctx, '#6a6a6a', 170, 640, 380, 260);
  box(ctx, '#2a2a2a', 186, 656, 348, 190);
  for (let x = 190; x < 540; x += 26) box(ctx, '#7a7a7a', x, 600, 8, 300);
  box(ctx, '#8a8a8a', 160, 590, 400, 16);
  oval(ctx, '#9a9a9a', 360, 800, 90, 34);
  oval(ctx, '#b8b8b8', 300, 790, 26, 24);
  ctx.restore();
  line(ctx, '#7a7a7a', 3, [[360, 420], [360, 520]]);
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + rock; line(ctx, '#5a5a5a', 2, [[360, 520], [360 + Math.cos(a) * 80, 540]]); oval(ctx, '#9a9a9a', 360 + Math.cos(a) * 80, 556, 12, 14); }
  box(ctx, '#4a4a4a', 40, 760, 110, 220);
  box(ctx, '#5a5a5a', 30, 720, 130, 60);
  if (threat) figure(ctx, 600, 980, 1.05, { coat: '#3a3a3a', skin: '#c8c8c8', look: 'hair', stare: 1, reach: 0.7, tilt: -0.12 });
  nightVision(ctx, seed, [180, 225, 180]);
}

function nurseryDoor(ctx, { threat = 0, open = 0.2 } = {}) {
  gradient(ctx, '#121218', '#08080c');
  shape(ctx, '#1a1a22', [[0, 0], [180, 200], [180, 1000], [0, 1280]]);
  shape(ctx, '#16161e', [[720, 0], [560, 200], [560, 1000], [720, 1280]]);
  box(ctx, '#0a0a0e', 220, 220, 300, 760);
  // a star night-light inside, the door ajar, name letters on it
  const gap = 40 + open * 180;
  glow(ctx, 220 + gap / 2, 700, 200, '#ffd08a40');
  box(ctx, '#2a1e18', 220, 220, gap, 760);
  shape(ctx, '#ffd08a', [[220 + gap / 2, 680], [228 + gap / 2, 700], [248 + gap / 2, 702], [232 + gap / 2, 714], [238 + gap / 2, 734], [220 + gap / 2, 722], [202 + gap / 2, 734], [208 + gap / 2, 714], [192 + gap / 2, 702], [212 + gap / 2, 700]]);
  box(ctx, '#3a3440', 220 + gap, 220, 300 - gap, 760);
  for (const [i, c] of ['#d86a6a', '#6aa0d8', '#d8c86a', '#7ad86a'].entries()) {
    box(ctx, c, 290 + gap + i * 46, 360, 36, 44);
  }
  oval(ctx, '#b8a27a', 490, 620, 8, 8);
  if (threat) {
    // fingers curling round the door edge at the gap
    for (let i = 0; i < 4; i++) oval(ctx, '#d6d0c4', 220 + gap - 4, 540 + i * 26, 12, 9);
  }
  gradient(ctx, '#1e1a1c', '#0e0c0e', 980, 1280);
  shape(ctx, '#ffd08a24', [[220, 980], [220 + gap, 980], [260 + gap * 1.6, 1280], [200, 1280]]);
  darkness(ctx, 360, 620, 240, 760, '#020205d8');
}

function alarmPanel(ctx, { armed = false, t = 0 } = {}) {
  gradient(ctx, '#20232a', '#121418');
  box(ctx, '#d8d4cc', 170, 300, 380, 560);
  box(ctx, '#bcb8b0', 170, 300, 380, 20);
  box(ctx, '#0e1a12', 210, 350, 300, 110);
  text(ctx, armed ? 'ARMED' : 'ZONE 3: NURSERY', 360, 400, 'bold 30px Consolas, monospace', '#7aff9a', 'center');
  text(ctx, armed ? '' : 'WINDOW OPEN', 360, 440, 'bold 24px Consolas, monospace', Math.floor(t * 2) % 2 ? '#ff5a4a' : '#7a2a2a', 'center');
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    box(ctx, '#bcb8b0', 220 + c * 98, 500 + r * 84, 82, 66);
    text(ctx, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'][r * 3 + c], 261 + c * 98, 546 + r * 84, 'bold 34px sans-serif', '#3a3a3a', 'center');
  }
  oval(ctx, armed ? '#ff3b3b' : '#3bff6a', 520, 330, 7, 7);
  glow(ctx, 360, 400, 300, '#7aff9a18');
  hand(ctx, 420, 1030, 1.1, -0.3, true);
  darkness(ctx, 360, 600, 300, 800, '#020305b0');
}

// ---------------------------------------------------------------- BACK SEAT (someone in your back seat)
function petrolStation(ctx, { threat = 0, t = 0 } = {}) {
  gradient(ctx, '#05070c', '#0e1118');
  // the canopy of white light in the black, pumps, the kiosk, the worker flashing his torch at you
  box(ctx, '#e8ecef', 0, 260, 720, 50);
  for (let x = 40; x < 720; x += 120) box(ctx, '#ffffff', x, 304, 80, 10);
  glow(ctx, 360, 320, 520, '#e8f0ff30');
  shape(ctx, '#e8f0ff14', [[0, 314], [720, 314], [720, 1100], [0, 1100]]);
  box(ctx, '#b83a32', 0, 240, 720, 22);
  for (const x of [90, 530]) {
    box(ctx, '#d8d8d8', x, 520, 100, 300);
    box(ctx, '#1a1a1a', x + 14, 550, 72, 60);
    text(ctx, '1.59', x + 50, 594, 'bold 26px Consolas, monospace', '#ff8a3a', 'center');
    line(ctx, '#1a1a1a', 7, [[x + 96, 640], [x + 130, 700], [x + 120, 800]]);
  }
  box(ctx, '#2a3038', 250, 420, 230, 260);
  box(ctx, '#f0e6b0', 266, 440, 198, 150);
  figure(ctx, 370, 590, 0.42, { coat: '#b83a32', skin: '#c6a592', look: 'hair', reach: 1 });
  glow(ctx, 330, 470, 90, `rgba(255, 255, 230, ${0.9 * (Math.floor(t * 4) % 2)})`);
  box(ctx, '#2a2c30', 0, 1100, 720, 180);
  // your car's bonnet and the windscreen frame: you are sitting in it
  shape(ctx, '#0a0c10', [[0, 980], [720, 980], [720, 1280], [0, 1280]]);
  shape(ctx, '#1a2a3a', [[60, 1000], [660, 1000], [700, 1100], [20, 1100]]);
  box(ctx, '#05060a', 0, 0, 40, 1280);
  box(ctx, '#05060a', 680, 0, 40, 1280);
  box(ctx, '#05060a', 0, 0, 720, 60);
  if (threat) figure(ctx, 600, 1180, 0.4, { coat: '#111', skin: '#d6d0c4', look: 'bald', stare: 1, crouch: 1 });
}

function driverPOV(ctx, { threat = 0, t = 0, mirrorFace = 0 } = {}) {
  // the empty road in your headlights, the dash, your hands on the wheel, the mirror at the top
  box(ctx, '#020306', 0, 0, width, height);
  shape(ctx, '#1c1e22', [[300, 520], [420, 520], [720, 980], [0, 980]]);
  beam(ctx, 300, 980, 330, 520, 0.5, '#fff6d040');
  beam(ctx, 420, 980, 390, 520, 0.5, '#fff6d040');
  for (let i = 0; i < 6; i++) { const y = 540 + ((i * 80 + t * 300) % 440); box(ctx, '#e8e0b0', 357 - (y - 520) * 0.02, y, 6 + (y - 520) * 0.04, 20 + (y - 520) * 0.08); }
  for (let i = 0; i < 6; i++) { const x = 140 - i * 22; line(ctx, '#0c1410', 26 + i * 6, [[x, 520 - i * 40], [x - 20, 380 - i * 60]]); line(ctx, '#0c1410', 26 + i * 6, [[580 + i * 22, 520 - i * 40], [600 + i * 22, 380 - i * 60]]); }
  // windscreen frame, mirror
  shape(ctx, '#07080b', [[0, 0], [720, 0], [720, 120], [0, 120]]);
  shape(ctx, '#07080b', [[0, 0], [80, 0], [20, 980], [0, 980]]);
  shape(ctx, '#07080b', [[720, 0], [640, 0], [700, 980], [720, 980]]);
  box(ctx, '#15171c', 250, 120, 220, 86);
  box(ctx, '#06070a', 258, 128, 204, 70);
  if (mirrorFace) {
    oval(ctx, '#c9c4b8', 400, 166, 22, 28);
    oval(ctx, '#f4ecdc', 392, 160, 5, 3);
    oval(ctx, '#f4ecdc', 408, 159, 5, 3);
    shape(ctx, '#ede1c8', [[388, 178], [412, 177], [408, 184], [392, 184]]);
  }
  // dashboard, clock, phone on the mount, the wheel and your hands
  shape(ctx, '#0d0f13', [[0, 960], [720, 960], [720, 1280], [0, 1280]]);
  box(ctx, '#14171c', 0, 950, 720, 26);
  box(ctx, '#0a0c10', 470, 1010, 120, 46);
  text(ctx, '01:52', 530, 1044, 'bold 30px Consolas, monospace', '#5ad0ff', 'center');
  box(ctx, '#1a1c22', 560, 880, 120, 200);
  box(ctx, '#2a3a5a', 568, 890, 104, 180);
  glow(ctx, 620, 980, 100, '#5a8aff22');
  ctx.strokeStyle = '#111317';
  ctx.lineWidth = 40;
  ctx.beginPath();
  ctx.arc(330, 1240, 230, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  hand(ctx, 150, 1130, 0.8, 0.2);
  hand(ctx, 510, 1130, 0.8, -0.2, true);
  if (threat) {
    // a pale hand reaching past your shoulder from the seat behind, toward the wheel
    line(ctx, '#111317', 60, [[-20, 760], [150, 860]]);
    shape(ctx, '#d6d0c4', [[140, 830], [200, 840], [228, 870], [196, 890], [140, 884]]);
    for (let i = 0; i < 4; i++) line(ctx, '#d6d0c4', 11, [[200, 846 + i * 11], [250 + i * 3, 856 + i * 16]]);
  }
}

function mirrorClose(ctx, { threat = 1, headlights = 0 } = {}) {
  // the rear-view mirror filling the frame: the back seat, the rear window, and him sitting up
  box(ctx, '#020306', 0, 0, width, height);
  box(ctx, '#2a2c30', 340, 200, 40, 110);
  box(ctx, '#15171c', 10, 300, 700, 560);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(30, 320, 660, 520, 50);
  ctx.clip();
  // the back of the car, lit faintly by the dash: rear window, headrests, the seat
  gradient(ctx, '#2a3444', '#141a24', 320, 840);
  box(ctx, '#0c1018', 30, 320, 660, 230);
  box(ctx, '#1c2230', 110, 350, 500, 170);
  if (headlights) { glow(ctx, 250, 430, 170, '#fff6d0f0'); glow(ctx, 470, 430, 170, '#fff6d0f0'); }
  shape(ctx, '#2a3040', [[30, 600], [690, 600], [690, 840], [30, 840]]);
  for (const x of [80, 540]) { box(ctx, '#3a4254', x, 500, 110, 150); box(ctx, '#2a3040', x + 40, 470, 30, 40); }
  if (threat) {
    figure(ctx, 360, 1260, 1.6, { coat: '#111', coatShade: '#0a0a0a', skin: '#d6d0c4', look: 'bald', stare: 1, tilt: 0.1 });
    glow(ctx, 360, 600, 160, '#ffffff10');
  }
  ctx.restore();
  shape(ctx, '#ffffff10', [[60, 330], [160, 330], [80, 830], [40, 830]]);
}

function layBy(ctx, { threat = 0 } = {}) {
  gradient(ctx, '#04060a', '#0a0d12');
  for (let i = 0; i < 80; i++) oval(ctx, '#ffffff44', hash(i) * 720, hash(i + 20) * 420, 1, 1);
  // one street lamp, your car stopped under it, back door open, trees black around
  for (let i = 0; i < 9; i++) shape(ctx, '#05080a', [[i * 90 - 60, 820], [i * 90 + 20, 420 + (i % 3) * 60], [i * 90 + 100, 820]]);
  line(ctx, '#15181c', 10, [[520, 260], [520, 900]]);
  line(ctx, '#15181c', 8, [[520, 262], [440, 262]]);
  box(ctx, '#ffe0a0', 420, 262, 50, 12);
  beam(ctx, 445, 270, 445, 1000, 0.42, '#ffd89040');
  box(ctx, '#1a1c20', 0, 880, 720, 400);
  box(ctx, '#3a3c40', 0, 880, 720, 8);
  shape(ctx, '#2a3038', [[150, 800], [560, 800], [620, 900], [620, 980], [110, 980], [110, 900]]);
  shape(ctx, '#11151a', [[200, 740], [480, 740], [540, 810], [160, 810]]);
  oval(ctx, '#0a0a0a', 220, 980, 46, 46);
  oval(ctx, '#0a0a0a', 520, 980, 46, 46);
  box(ctx, '#ff3b3b', 600, 880, 18, 22);
  shape(ctx, '#3a4048', [[330, 816], [420, 816], [470, 760], [470, 940], [330, 960]]);
  glow(ctx, 400, 880, 80, '#ffe8c030');
  if (threat) figure(ctx, 640, 1090, 0.5, { coat: '#111', skin: '#d6d0c4', look: 'bald', stare: 1, back: false });
  darkness(ctx, 445, 800, 220, 760, '#020305d0');
}

// ---------------------------------------------------------------- LAST STOP (alone on the last train)
function carriage(ctx, { threat = 1, near = 0, t = 0, lights = 1 } = {}) {
  gradient(ctx, '#2a3038', '#14181e');
  // the aisle running away from you, seats both sides, black windows, yellow poles, him
  shape(ctx, '#d8dcd8', [[0, 0], [720, 0], [460, 300], [260, 300]]);
  for (let i = 0; i < 4; i++) box(ctx, '#ffffff', 300 + i * 30 - i * 2, 120 + i * 50, 120 - i * 18, 10);
  shape(ctx, '#05070a', [[0, 120], [260, 340], [260, 640], [0, 760]]);
  shape(ctx, '#05070a', [[720, 120], [460, 340], [460, 640], [720, 760]]);
  for (const y of [300, 520]) { line(ctx, '#3a3e44', 6, [[0, y - 100], [260, y + 40]]); line(ctx, '#3a3e44', 6, [[720, y - 100], [460, y + 40]]); }
  box(ctx, '#1a1e24', 300, 300, 120, 340);
  box(ctx, '#2a3038', 316, 320, 88, 180);
  for (let i = 0; i < 5; i++) {
    const k = i / 5;
    const y = 640 + k * k * 640;
    const inset = 260 - k * 260;
    shape(ctx, '#2a4a7a', [[inset - 40 - k * 120, y], [inset + 40, y - 40 - k * 80], [inset + 40, y + 60 + k * 100], [inset - 60 - k * 140, y + 100 + k * 140]]);
    shape(ctx, '#2a4a7a', [[720 - inset + 40 + k * 120, y], [720 - inset - 40, y - 40 - k * 80], [720 - inset - 40, y + 60 + k * 100], [720 - inset + 60 + k * 140, y + 100 + k * 140]]);
  }
  shape(ctx, '#3a3c40', [[260, 640], [460, 640], [720, 1280], [0, 1280]]);
  for (const [x, w] of [[250, 8], [470, 8], [140, 14], [580, 14]]) box(ctx, '#e8c23a', x, 0, w, 1280);
  // the stop display at the far end
  box(ctx, '#05070a', 280, 250, 160, 34);
  text(ctx, 'NEXT: ———', 360, 274, 'bold 20px Consolas, monospace', '#ff8a3a', 'center');
  if (threat) figure(ctx, 360 + near * 40, 760 + near * 520, 0.4 + near * 1.3, { coat: '#1c1a1e', coatShade: '#121014', skin: '#cfc8bc', look: 'hat', stare: near > 0.2 ? 1 : 0 });
  const dark = 1 - lights * flicker(t, 7);
  box(ctx, `rgba(2, 3, 6, ${Math.min(0.85, dark)})`, 0, 0, width, height);
  darkness(ctx, 360, 640, 360, 900, '#02030690');
}

function trainWindow(ctx, { threat = 1, t = 0 } = {}) {
  box(ctx, '#020306', 0, 0, width, height);
  // the black window: tunnel lights streaking past, your reflection, and him right behind you in it
  box(ctx, '#2a3038', 0, 0, 720, 160);
  box(ctx, '#2a3038', 0, 1060, 720, 220);
  box(ctx, '#05070b', 40, 180, 640, 860);
  for (let i = 0; i < 5; i++) { const x = ((i * 220 - t * 900) % 900 + 900) % 900 - 100; box(ctx, '#ffd89040', x, 300 + i * 30, 120, 4); }
  ctx.save();
  ctx.globalAlpha = 0.42;
  figure(ctx, 280, 1240, 1.4, { coat: '#345355', skin: '#be9175', look: 'hair', back: false });
  if (threat) figure(ctx, 470, 1180, 1.25, { coat: '#1c1a1e', skin: '#e6e0d4', look: 'hat', stare: 1, tilt: -0.1 });
  ctx.restore();
  shape(ctx, '#ffffff0c', [[100, 180], [200, 180], [60, 1040], [40, 1040]]);
  box(ctx, '#3a3e44', 40, 600, 640, 10);
  box(ctx, '#e8c23a', 0, 1060, 720, 12);
}

function stopDisplay(ctx, { message = 'LAST STOP: YOU', t = 0 } = {}) {
  gradient(ctx, '#2a3038', '#14181e');
  box(ctx, '#0a0c10', 40, 440, 640, 260);
  box(ctx, '#020304', 60, 460, 600, 220);
  for (let y = 470; y < 680; y += 8) for (let x = 70; x < 650; x += 8) oval(ctx, '#1a0e08', x, y, 2, 2);
  const shown = message.slice(0, Math.max(1, Math.floor(t * 12)));
  text(ctx, shown, 360, 596, 'bold 62px Consolas, monospace', '#ff8a3a', 'center');
  glow(ctx, 360, 570, 340, '#ff8a3a22');
  text(ctx, 'NIGHT SERVICE', 360, 420, 'bold 26px Consolas, monospace', '#d8dcd8', 'center');
  box(ctx, '#e8c23a', 0, 780, 720, 14);
  darkness(ctx, 360, 570, 300, 820, '#020306c0');
}

function connectingDoor(ctx, { threat = 0 } = {}) {
  gradient(ctx, '#2a3038', '#14181e');
  // the door between carriages, its window showing the next carriage: empty, lit, then him
  box(ctx, '#3a3e44', 180, 180, 360, 920);
  box(ctx, '#4a4e54', 196, 196, 328, 888);
  box(ctx, '#1a2028', 250, 260, 220, 330);
  box(ctx, '#a8aca8', 266, 276, 188, 298);
  for (let i = 0; i < 4; i++) box(ctx, '#2a4a7a', 270 + (i % 2) * 120, 420 + Math.floor(i / 2) * 80, 60, 50);
  if (threat) {
    // only seen through the door's window, standing right on the other side
    ctx.save();
    ctx.beginPath();
    ctx.rect(266, 276, 188, 298);
    ctx.clip();
    figure(ctx, 360, 900, 1.15, { coat: '#1c1a1e', skin: '#cfc8bc', look: 'hat', stare: 1 });
    ctx.restore();
  }
  box(ctx, '#3a3e44', 250, 260, 220, 16);
  box(ctx, '#c83a32', 420, 700, 80, 120);
  text(ctx, 'PUSH', 460, 770, 'bold 22px sans-serif', '#fff', 'center');
  box(ctx, '#e8c23a', 0, 1100, 720, 14);
  box(ctx, '#3a3c40', 0, 1114, 720, 166);
  darkness(ctx, 360, 600, 300, 820, '#020306b0');
}

function platform(ctx, { threat = 0 } = {}) {
  gradient(ctx, '#05070c', '#10141a');
  // an empty platform at night: the yellow line, a bench, a lamp, the sign, the track dropping away
  line(ctx, '#15181c', 10, [[560, 200], [560, 900]]);
  box(ctx, '#ffe0a0', 520, 200, 80, 14);
  beam(ctx, 560, 210, 560, 1100, 0.4, '#ffd89036');
  box(ctx, '#1a3a6a', 90, 320, 300, 70);
  text(ctx, 'ALDER VALE', 240, 368, 'bold 36px sans-serif', '#ffffff', 'center');
  line(ctx, '#15181c', 6, [[130, 390], [130, 900]]);
  line(ctx, '#15181c', 6, [[350, 390], [350, 900]]);
  shape(ctx, '#2a2c30', [[0, 900], [720, 860], [720, 1280], [0, 1280]]);
  shape(ctx, '#e8c23a', [[0, 1010], [720, 960], [720, 976], [0, 1028]]);
  shape(ctx, '#05060a', [[0, 1100], [720, 1040], [720, 1280], [0, 1280]]);
  box(ctx, '#3a2e22', 400, 820, 200, 16);
  box(ctx, '#3a2e22', 400, 780, 200, 12);
  for (const x of [410, 580]) box(ctx, '#15181c', x, 836, 10, 50);
  if (threat) figure(ctx, 500, 900, 0.75, { coat: '#1c1a1e', skin: '#cfc8bc', look: 'hat', stare: 1 });
  darkness(ctx, 560, 800, 240, 760, '#020306d0');
}

const BASE = {
  bedroom: { story: 'under-the-bed', also: ['voicemail'], paint: bedroom },
  underBed: { story: 'under-the-bed', paint: underBed },
  landing: { story: 'under-the-bed', paint: landing },
  kitchenWindow: { story: 'under-the-bed', paint: kitchenWindow },
  // keepTop (owner 2026-12-03, TikTok): the top of the screen/display in set pixels; the camera keeps it under the clock
  bedPhone: { story: 'doorbell-cam', paint: bedPhone, keepTop: 250 },
  porch: { story: 'doorbell-cam', paint: porch },
  gardenCam: { story: 'doorbell-cam', paint: gardenCam },
  backDoor: { story: 'doorbell-cam', paint: backDoor },
  livingRoom: { story: 'baby-monitor', paint: livingRoom },
  nursery: { story: 'baby-monitor', paint: nursery },
  nurseryDoor: { story: 'baby-monitor', paint: nurseryDoor },
  alarmPanel: { story: 'baby-monitor', paint: alarmPanel, keepTop: 350 },
  petrolStation: { story: 'back-seat', paint: petrolStation },
  driverPOV: { story: 'back-seat', paint: driverPOV },
  mirrorClose: { story: 'back-seat', paint: mirrorClose },
  layBy: { story: 'back-seat', paint: layBy },
  carriage: { story: 'last-train', paint: carriage },
  trainWindow: { story: 'last-train', paint: trainWindow },
  stopDisplay: { story: 'last-train', paint: stopDisplay, keepTop: 395, maxZoom: 1.1 },
  connectingDoor: { story: 'last-train', paint: connectingDoor },
  platform: { story: 'last-train', paint: platform },
};

// every set = its base painting + its details (props, clutter, movement: set-details.js)
export const SETS = Object.fromEntries(Object.entries({ ...BASE, ...MORE, ...WITNESS_SETS }).map(([id, set]) => [id, {
  ...set,
  paint(ctx, options = {}) {
    set.paint(ctx, options);
    DETAILS[id]?.(ctx, { t: 0, ...options });
  },
}]));
