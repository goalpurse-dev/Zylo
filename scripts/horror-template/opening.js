import * as THREE from 'three';
import { opening, sampleMotion, sampleOverlays } from './motion.mjs';
import { speech } from './episode.mjs';

const width = 720;
const height = 1280;
const picture = document.querySelector('#picture');
const titles = document.querySelector('#titles');
titles.width = width;
titles.height = height;
const overlay = titles.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas: picture, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(width, height);
const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, 200);
camera.position.z = 100;

function box(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function shape(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function line(ctx, color, thickness, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
}

function oval(ctx, color, x, y, rx, ry) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function gradient(ctx, top, bottom) {
  const fill = ctx.createLinearGradient(0, 0, 0, height);
  fill.addColorStop(0, top);
  fill.addColorStop(1, bottom);
  box(ctx, fill, 0, 0, width, height);
}

function glow(ctx, x, y, radius, color) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, color);
  fill.addColorStop(1, 'transparent');
  box(ctx, fill, x - radius, y - radius, radius * 2, radius * 2);
}

function layer(scene, paint, depth, shift = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  paint?.(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  plane.position.z = depth;
  plane.userData.shift = shift;
  scene.add(plane);
  return plane;
}

function repaint(plane, paint, pose) {
  const texture = plane.material.map;
  const context = texture.image.getContext('2d');
  context.clearRect(0, 0, width, height);
  paint(context, pose);
  texture.needsUpdate = true;
}

function skyline(ctx) {
  gradient(ctx, '#142333', '#2e4250');
  glow(ctx, 420, 642, 420, '#99a6a22e');
  shape(ctx, '#23333e', [[0, 280], [100, 235], [235, 260], [310, 212], [449, 258], [510, 225], [720, 295], [720, 880], [0, 880]]);
  box(ctx, '#202d38', 0, 330, 720, 615);
  for (let floor = 0; floor < 6; floor++) {
    const y = 357 + floor * 92;
    box(ctx, '#101e29', 0, y + 67, 720, 5);
    for (let column = 0; column < 8; column++) {
      const x = 26 + column * 95;
      box(ctx, '#3a4950', x - 4, y - 4, 57, 57);
      litWindow(ctx, x, y, 49, 49, floor * 8 + column);
      box(ctx, '#26343a', x + 23, y, 3, 49);
      box(ctx, '#202c32', x - 5, y + 48, 59, 5);
    }
    if (floor % 2) for (let column = 1; column < 8; column += 3) balcony(ctx, 26 + column * 95 - 10, y + 40, 70);
  }
  line(ctx, '#0e1820', 6, [[12, 330], [12, 945]]);
  line(ctx, '#0e1820', 6, [[708, 330], [708, 945]]);
  shape(ctx, '#162631', [[0, 942], [128, 876], [564, 869], [720, 932], [720, 1280], [0, 1280]]);
  shape(ctx, '#526168', [[77, 1128], [299, 876], [488, 876], [684, 1128], [720, 1280], [0, 1280]]);
  glow(ctx, 400, 984, 240, '#ffc58c38');
  for (let i = 0; i < 13; i++) {
    oval(ctx, i % 2 ? '#9a816447' : '#1926327a', 278 + (i * 43) % 280, 911 + i * 18, 19 + (i * 3) % 40, 2 + i / 7);
  }
  courtyardClutter(ctx);
}

// deterministic "random" so every frame paints the same building
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function litWindow(ctx, x, y, w, h, seed) {
  const roll = hash(seed);
  if (roll < 0.5) {
    box(ctx, '#121f2b', x, y, w, h);
    box(ctx, '#263945', x + 3, y + 3, w - 6, 4);
    return;
  }
  const tv = roll > 0.86;
  box(ctx, tv ? '#5d86b8' : roll > 0.7 ? '#f0b764' : '#d99a52', x, y, w, h);
  glow(ctx, x + w / 2, y + h / 2, w * 1.1, tv ? '#7fb4ff2a' : '#ffc06a30');
  const curtain = hash(seed + 9);
  if (curtain > 0.4) {
    box(ctx, tv ? '#2c3e66' : '#8a3f34', x, y, w * 0.26, h);
    box(ctx, tv ? '#2c3e66' : '#8a3f34', x + w * 0.74, y, w * 0.26, h);
  }
  if (curtain < 0.25) {
    // a neighbour standing in the light
    oval(ctx, '#1b1418', x + w * 0.5, y + h * 0.38, w * 0.13, h * 0.15);
    shape(ctx, '#1b1418', [[x + w * 0.3, y + h], [x + w * 0.36, y + h * 0.55], [x + w * 0.64, y + h * 0.55], [x + w * 0.7, y + h]]);
  } else if (hash(seed + 3) > 0.55) {
    box(ctx, '#5a3a28', x + w * 0.2, y + h * 0.72, w * 0.6, h * 0.08);
    oval(ctx, '#3f6a3a', x + w * 0.35, y + h * 0.64, w * 0.12, h * 0.1);
  }
}

function balcony(ctx, x, y, w) {
  box(ctx, '#0f1a22', x, y, w, 4);
  for (let i = 0; i <= w; i += 9) box(ctx, '#0f1a22', x + i, y - 18, 2, 18);
  box(ctx, '#0f1a22', x, y - 20, w, 3);
}

function courtyardClutter(ctx) {
  // bins, a bench, a bike, a camera pole, hedges and puddles fill the yard
  for (const [x, c] of [[92, '#2b4a3a'], [140, '#3a3f45'], [188, '#5b2a2a']]) {
    box(ctx, c, x, 905, 42, 60);
    box(ctx, '#11181e', x - 3, 899, 48, 9);
    box(ctx, '#ffffff22', x + 6, 920, 30, 3);
  }
  box(ctx, '#3a2c22', 560, 950, 110, 10);
  box(ctx, '#2b211b', 568, 960, 8, 26);
  box(ctx, '#2b211b', 652, 960, 8, 26);
  box(ctx, '#3a2c22', 560, 925, 110, 8);
  line(ctx, '#1a242c', 4, [[515, 990], [530, 960], [560, 960], [575, 990]]);
  for (const cx of [515, 575]) {
    ctx.strokeStyle = '#1a242c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, 990, 17, 0, Math.PI * 2);
    ctx.stroke();
  }
  line(ctx, '#121c24', 6, [[640, 600], [640, 905]]);
  box(ctx, '#1d2a33', 612, 590, 40, 22);
  oval(ctx, '#d2453f', 616, 601, 3, 3);
  for (const [x, w] of [[0, 90], [255, 70], [470, 60]]) shape(ctx, '#132219', [[x, 905], [x + w * 0.15, 870], [x + w * 0.5, 858], [x + w * 0.85, 872], [x + w, 905]]);
  for (const [x, y, w] of [[230, 1060, 70], [470, 1130, 90], [330, 1210, 60]]) {
    oval(ctx, '#0d151c', x, y, w, 9);
    oval(ctx, '#e8b77a40', x + 6, y - 1, w * 0.4, 3);
  }
  box(ctx, '#1b2730', 0, 862, 720, 4);
  for (let x = 0; x < 720; x += 18) box(ctx, '#1b2730', x, 842, 3, 22);
}

function witnessWindow(ctx) {
  shape(ctx, '#0f181f', [[0, 0], [69, 0], [101, 1090], [0, 1140]]);
  shape(ctx, '#101920', [[720, 0], [653, 0], [617, 1085], [720, 1140]]);
  shape(ctx, '#0a121a', [[0, 1085], [720, 1085], [720, 1280], [0, 1280]]);
  box(ctx, '#33424a', 0, 1085, 720, 8);
  box(ctx, '#7587825d', 66, 0, 3, 1085);
  box(ctx, '#7587824d', 651, 0, 3, 1085);
  shape(ctx, '#a7c7cb0b', [[530, 0], [633, 0], [409, 1085], [337, 1085]]);
}

function killer(ctx, x, y, scale, { stride = 0, tilt = 0, turned = true, reaching = 0, stare = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  for (const side of [-1, 1]) {
    const strideX = side * stride * 31;
    const footY = 344 - Math.max(0, side * stride) * 22;
    const dark = side < 0 ? '#111923' : '#222932';
    line(ctx, dark, 27, [[side * 27, 204], [side * 27 + strideX * 0.6, 282], [side * 32 + strideX, footY]]);
    line(ctx, dark, 14, [[side * 32 + strideX - 10, footY], [side * 32 + strideX + 16, footY]]);
  }

  shape(ctx, '#24343b', [[-32, 61], [32, 61], [66, 104], [56, 209], [-55, 215], [-70, 103]]);
  shape(ctx, '#14212d', [[0, 68], [31, 65], [64, 106], [54, 209], [4, 213]]);
  line(ctx, '#475157', 29, [[-58, 105], [-75, 146], [-78 + stride * 19, 186 - reaching * 75]]);
  line(ctx, '#202d36', 28, [[54, 107], [73, 142], [82 - stride * 18, 186]]);
  line(ctx, '#af7450', 5, [[-20, 72], [-21, 107], [-27, 138]]);
  line(ctx, '#805138', 5, [[21, 73], [24, 114], [19, 129]]);

  ctx.save();
  ctx.rotate(tilt);
  shape(ctx, '#141c25', [[-70, 3], [-65, -46], [-35, -80], [5, -91], [43, -78], [66, -51], [72, 10], [50, 67], [16, 86], [-36, 75], [-58, 52]]);
  line(ctx, '#566165', 3, [[-65, -35], [-38, -72], [3, -85], [35, -76]]);
  if (turned) {
    shape(ctx, '#87766f', [[-48, -42], [-22, -61], [17, -63], [39, -46], [46, -8], [38, 40], [16, 59], [-12, 57], [-39, 39], [-49, 8]]);
    shape(ctx, '#c6a592', [[-48, -42], [-22, -61], [6, -62], [-4, -26], [-7, 7], [5, 23], [-11, 48], [-37, 34], [-48, 7]]);
    shape(ctx, '#4d4047', [[4, -28], [41, -38], [45, 4], [28, 12], [7, 3]]);
    shape(ctx, '#55454a', [[-44, -30], [-15, -29], [-5, -12], [-13, 3], [-38, -4]]);
    if (stare > 0) {
      // the stare: wide white eyes with pin pupils and a grin full of teeth
      oval(ctx, '#2a1c24', -24, -14, 17, 14);
      oval(ctx, '#2a1c24', 22, -17, 16, 13);
      oval(ctx, '#f6eee0', -24, -14, 13, 10.5);
      oval(ctx, '#e9dccb', 22, -17, 12, 9.5);
      for (const [ex, ey] of [[-24, -14], [22, -17]]) {
        line(ctx, '#c0393b70', 0.9, [[ex - 11, ey + 2], [ex - 5, ey + 1], [ex - 2, ey + 4]]);
        line(ctx, '#c0393b70', 0.9, [[ex + 10, ey - 3], [ex + 5, ey - 1]]);
        oval(ctx, '#b0222a', ex + 1, ey, 4.6, 4.6);
        oval(ctx, '#0a0a0e', ex + 1, ey, 2.2, 2.2);
        oval(ctx, '#ffffff', ex - 0.5, ey - 2, 1.1, 1.1);
      }
      shape(ctx, '#67504f', [[-2, -6], [-9, 12], [1, 17], [10, 12], [5, 4]]);
      shape(ctx, '#1a0f14', [[-33, 22], [-20, 30], [0, 32], [22, 26], [36, 15], [30, 33], [12, 45], [-10, 46], [-28, 36]]);
      shape(ctx, '#efe3cc', [[-29, 25], [-20, 31], [0, 33], [22, 27], [32, 19], [29, 28], [0, 37], [-24, 33]]);
      for (let tx = -24; tx <= 26; tx += 6.5) line(ctx, '#5e4a44', 1.2, [[tx, 26 + Math.abs(tx) * -0.08], [tx + 0.5, 35]]);
      shape(ctx, '#d8c9ad', [[-20, 40], [0, 38], [18, 37], [10, 43], [-8, 44]]);
      line(ctx, '#735755', 1.6, [[-45, -2], [-36, 5], [-21, 7]]);
      line(ctx, '#605052', 1.4, [[37, -6], [30, 4], [24, 8]]);
      line(ctx, '#3a2a30', 2, [[-40, -30], [-24, -34], [-10, -28]]);
      line(ctx, '#3a2a30', 2, [[8, -32], [22, -37], [38, -31]]);
    } else {
      oval(ctx, '#ecd0b5', -24, -14, 11, 5);
      oval(ctx, '#ccb09b', 22, -17, 10, 4);
      oval(ctx, '#16181e', -24, -15, 3.8, 4);
      oval(ctx, '#16181e', 21, -18, 3.5, 4);
      oval(ctx, '#fff0d4', -25, -17, 1.4, 1.4);
      oval(ctx, '#fce4c5', 20, -19, 1.2, 1.2);
      shape(ctx, '#67504f', [[-2, -15], [-10, 12], [1, 19], [11, 12], [5, 5]]);
      shape(ctx, '#35232c', [[-20, 30], [-6, 31], [20, 23], [14, 35], [-2, 39], [-16, 36]]);
      line(ctx, '#b78c7a', 2, [[-17, 35], [-4, 39], [13, 34]]);
    }
  } else {
    shape(ctx, '#252d36', [[-57, -43], [-30, -72], [10, -82], [43, -66], [53, -45], [19, -51], [-28, -34]]);
  }
  ctx.restore();
  ctx.restore();
}

function outdoorLight(ctx) {
  shape(ctx, '#bb99761c', [[349, 576], [384, 576], [502, 988], [223, 988]]);
  glow(ctx, 367, 655, 290, '#c8a37830');
  line(ctx, '#15212a', 5, [[365, 578], [365, 882]]);
  box(ctx, '#bca187', 351, 575, 32, 7);
  box(ctx, '#efd4ab', 354, 580, 25, 4);
}

function witnessAction(ctx, { collapse, local, looksUp, shot }) {
  const fall = collapse * 1.45;
  oval(ctx, '#131c25a8', 365, 960, 102, 12);
  if (collapse > 0.8) oval(ctx, '#3a0d12', 318, 955, 26 + (collapse - 0.8) * 140, 5 + (collapse - 0.8) * 18);
  if (looksUp || shot === 'recapWitness') {
    // the body down, the figure standing over it, face turned up to your window
    ctx.save();
    ctx.translate(332, 947);
    ctx.rotate(-1.45);
    line(ctx, '#25343d', 14, [[-8, -61], [-16, -25], [-16, 0]]);
    line(ctx, '#17232d', 14, [[7, -61], [13, -22], [15, 1]]);
    shape(ctx, '#626c65', [[-24, -112], [20, -112], [17, -56], [-19, -57]]);
    oval(ctx, '#a08a78', 0, -130, 15, 19);
    ctx.restore();
    killer(ctx, 413, 797, 0.44, { turned: true, stare: 1, tilt: 0.12 });
    return;
  }
  ctx.save();
  ctx.translate(349 - collapse * 17, 947);
  ctx.rotate(-fall);
  line(ctx, '#25343d', 14, [[-8, -61], [-16, -25], [-16, 0]]);
  line(ctx, '#17232d', 14, [[7, -61], [13, -22], [15, 1]]);
  shape(ctx, '#626c65', [[-24, -112], [20, -112], [17, -56], [-19, -57]]);
  oval(ctx, '#a08a78', 0, -130, 15, 19);
  line(ctx, '#697067', 10, [[14, -103], [29, -85], [30, -70 - Math.sin(fall) * 20]]);
  ctx.restore();
  killer(ctx, 413, 797, 0.44, { turned: false, tilt: Math.min(1, local / 2.45) * -0.14, reaching: Math.sin(fall) });
}

function tower(ctx) {
  // your whole block from the yard: twelve floors, one of them yours
  gradient(ctx, '#0b1420', '#1d2a35');
  glow(ctx, 360, 90, 380, '#3d5a7a40');
  for (let i = 0; i < 60; i++) oval(ctx, '#ffffff55', hash(i) * 720, hash(i + 50) * 200, 1.2, 1.2);
  box(ctx, '#1a252e', 90, 80, 540, 1020);
  box(ctx, '#222f38', 90, 80, 540, 14);
  for (const [floor, y] of towerFloors()) {
    box(ctx, '#121b22', 90, y + 66, 540, 6);
    ctx.font = 'bold 18px Consolas, monospace';
    ctx.fillStyle = '#6f7c80';
    ctx.fillText(String(floor), 102, y + 42);
    for (let column = 0; column < 6; column++) {
      const x = 140 + column * 80;
      box(ctx, '#33414a', x - 3, y - 3, 56, 56);
      const yours = floor === TOWER_YOURS[0] && column === TOWER_YOURS[1];
      if (yours) {
        box(ctx, '#ffd08a', x, y, 50, 50);
        glow(ctx, x + 25, y + 25, 90, '#ffc06a55');
        box(ctx, '#5a2e2a', x, y, 11, 50);
        box(ctx, '#5a2e2a', x + 39, y, 11, 50);
      } else litWindow(ctx, x, y, 50, 50, 300 + floor * 6 + column);
    }
  }
  box(ctx, '#2f3b42', 300, 1000, 120, 100);
  box(ctx, '#d8b27a', 312, 1012, 96, 88);
  glow(ctx, 360, 1060, 160, '#ffc06a40');
  ctx.font = 'bold 20px Consolas, monospace';
  ctx.fillStyle = '#c9b48f';
  ctx.fillText('ALDER COURT', 296, 990);
  shape(ctx, '#3c4a50', [[0, 1100], [720, 1100], [720, 1280], [0, 1280]]);
  box(ctx, '#53636a', 0, 1100, 720, 6);
  line(ctx, '#121c24', 6, [[600, 820], [600, 1100]]);
  glow(ctx, 600, 830, 200, '#ffc58c30');
  box(ctx, '#bca187', 585, 815, 32, 7);
}

const TOWER_YOURS = [4, 3];
function towerFloors() {
  const rows = [];
  for (let floor = 12; floor >= 1; floor--) rows.push([floor, 110 + (12 - floor) * 74]);
  return rows;
}

function windowTarget(ctx) {
  skyline(ctx);
  witnessWindow(ctx);
  box(ctx, '#30252a', 0, 0, 114, height);
  box(ctx, '#30252a', 606, 0, 114, height);
  line(ctx, '#6d493a', 6, [[115, 0], [115, 1100], [605, 1100], [605, 0]]);
  // The pane reflects the lamp inside the witness's own room.
  glow(ctx, 360, 553, 293, '#d7a26846');
  shape(ctx, '#e9bd7a42', [[315, 457], [380, 457], [406, 543], [286, 543]]);
  line(ctx, '#c1916152', 6, [[346, 543], [346, 655]]);
}

function lobby(ctx) {
  gradient(ctx, '#122630', '#2a343a');
  box(ctx, '#28363f', 65, 155, 604, 785);
  for (let y = 185; y < 940; y += 40) line(ctx, '#1b2932', 2, [[65, y], [669, y]]);
  box(ctx, '#495253', 194, 268, 324, 676);
  box(ctx, '#1b232a', 203, 279, 306, 650);
  box(ctx, '#8a755e', 220, 298, 271, 624);
  shape(ctx, '#bd94704a', [[246, 880], [473, 880], [591, 1170], [101, 1170]]);
  box(ctx, '#1b262d', 209, 195, 297, 51);
  ctx.font = 'bold 22px Consolas, monospace';
  ctx.fillStyle = '#cfb092';
  ctx.fillText('COURTYARD LOBBY', 252, 227);
  box(ctx, '#575752', 546, 491, 57, 95);
  for (let y = 507; y < 557; y += 12) box(ctx, '#212b32', 560, y, 27, 4);
  // post boxes, a notice board, an exit sign, a dead plant, tiles
  for (let row = 0; row < 5; row++) for (let col = 0; col < 2; col++) {
    box(ctx, '#5b6266', 82 + col * 54, 420 + row * 62, 48, 56);
    box(ctx, '#2a3034', 90 + col * 54, 432 + row * 62, 32, 5);
    if ((row + col) % 3 === 0) box(ctx, '#e8e0cc', 96 + col * 54, 426 + row * 62, 20, 8);
  }
  box(ctx, '#6b4a32', 540, 260, 110, 150);
  for (const [x, y, c] of [[550, 272, '#e8e0cc'], [600, 280, '#f0d070'], [556, 340, '#e8e0cc'], [606, 336, '#d26a5a']]) box(ctx, c, x, y, 38, 46);
  box(ctx, '#1e3a2a', 300, 160, 112, 30);
  ctx.font = 'bold 22px Consolas, monospace';
  ctx.fillStyle = '#5be08a';
  ctx.fillText('EXIT', 330, 183);
  glow(ctx, 356, 175, 90, '#5be08a22');
  box(ctx, '#3a2c22', 600, 860, 40, 60);
  line(ctx, '#4a5a32', 4, [[620, 860], [600, 800], [590, 790]]);
  line(ctx, '#4a5a32', 4, [[620, 860], [640, 810], [652, 806]]);
  for (let x = 0; x < 720; x += 60) line(ctx, '#1d272d', 2, [[x, 940], [x - 80, 1280]]);
}

function stairs(ctx) {
  gradient(ctx, '#1c2528', '#354044');
  shape(ctx, '#1c292f', [[0, 0], [123, 92], [162, 815], [0, 1190]]);
  shape(ctx, '#29363b', [[720, 0], [579, 102], [540, 815], [720, 1220]]);
  box(ctx, '#1d262b', 217, 273, 306, 480);
  box(ctx, '#475451', 226, 284, 286, 453);
  box(ctx, '#ac9875', 294, 230, 129, 23);
  glow(ctx, 354, 258, 240, '#dbba7754');
  for (let step = 0; step < 9; step++) {
    const y = 742 + step * 53;
    const spread = step * 18;
    shape(ctx, step % 2 ? '#3d494a' : '#4b5352', [[219 - spread, y], [507 + spread, y], [528 + spread, y + 53], [196 - spread, y + 53]]);
    line(ctx, '#778079', 3, [[197 - spread, y + 50], [529 + spread, y + 50]]);
  }
  line(ctx, '#121e26', 11, [[63, 1095], [212, 774]]);
  line(ctx, '#121e26', 11, [[663, 1095], [512, 774]]);
  box(ctx, '#21353b', 544, 374, 68, 63);
  // tags, an extinguisher, a torn notice and a bin bag on the landing
  ctx.font = 'italic bold 38px sans-serif';
  ctx.fillStyle = '#7a3b4a88';
  ctx.fillText('KZ', 36, 520);
  ctx.fillStyle = '#3f6b7a77';
  ctx.fillText('rex', 58, 610);
  box(ctx, '#a3302c', 600, 590, 30, 66);
  box(ctx, '#2a1416', 606, 578, 18, 14);
  box(ctx, '#e9d9b0', 604, 614, 22, 16);
  box(ctx, '#d9d0b8', 250, 330, 70, 90);
  for (let y = 345; y < 410; y += 12) box(ctx, '#8b8472', 258, y, 54, 3);
  box(ctx, '#b7322c', 250, 330, 70, 14);
  oval(ctx, '#15191c', 470, 735, 34, 26);
  oval(ctx, '#23292d', 462, 726, 14, 8);
  glow(ctx, 354, 258, 120, '#ffd89040');
}
function frontEntry(ctx) {
  gradient(ctx, '#202d30', '#253239');
  glow(ctx, 324, 500, 530, '#b7a98225');
  shape(ctx, '#132026', [[0, 0], [109, 135], [105, 941], [0, 1060]]);
  shape(ctx, '#19262d', [[720, 0], [594, 180], [592, 948], [720, 1099]]);
  shape(ctx, '#474644', [[0, 1060], [108, 942], [594, 948], [720, 1100], [720, 1280], [0, 1280]]);
  shape(ctx, '#333b3d', [[148, 1060], [544, 1060], [608, 1185], [89, 1185]]);
  line(ctx, '#625a4c', 4, [[159, 1072], [532, 1072], [585, 1170], [117, 1170], [159, 1072]]);
  box(ctx, '#343536', 137, 253, 437, 722);
  box(ctx, '#766f60', 151, 269, 408, 687);
  box(ctx, '#233034', 167, 289, 378, 661);
  box(ctx, '#3c5252', 178, 298, 358, 645);
  box(ctx, '#354a4c', 201, 321, 311, 593);
  line(ctx, '#637371', 4, [[201, 913], [201, 321], [512, 321]]);
  oval(ctx, '#9e906e', 355, 485, 8, 8);
  oval(ctx, '#101a1f', 355, 485, 4, 4);
  box(ctx, '#263437', 468, 567, 39, 93);
  oval(ctx, '#baae86', 488, 588, 13, 13);
  line(ctx, '#625c4e', 4, [[480, 588], [495, 588]]);
  line(ctx, '#a39978', 9, [[487, 634], [454, 635]]);
  box(ctx, '#ab9d80', 590, 494, 47, 74);
  for (let i = 0; i < 5; i++) box(ctx, '#253236', 600, 507 + 5 * i, 26, 2);
  oval(ctx, '#392c27', 613, 550, 4, 4);
  // your hallway: warm lamp spill, coats, shoes, a photo, the chain, post on the mat
  glow(ctx, 40, 700, 300, '#ffb4602a');
  line(ctx, '#2a2420', 5, [[18, 430], [92, 438]]);
  shape(ctx, '#7a3a2c', [[24, 440], [56, 436], [70, 560], [60, 690], [18, 700], [12, 560]]);
  shape(ctx, '#5f2c22', [[40, 440], [56, 436], [70, 560], [60, 690], [44, 694]]);
  shape(ctx, '#2f4a5a', [[66, 442], [92, 446], [100, 600], [72, 604]]);
  box(ctx, '#3b2a22', 8, 1000, 95, 8);
  box(ctx, '#3b2a22', 8, 1040, 95, 8);
  for (const [x, c] of [[16, '#c9c2b4'], [46, '#2a2a30'], [74, '#a3423a']]) oval(ctx, c, x + 10, 994, 13, 6);
  box(ctx, '#2a2420', 610, 330, 76, 96);
  box(ctx, '#c9b58f', 618, 338, 60, 80);
  oval(ctx, '#6d8aa0', 636, 362, 9, 10);
  oval(ctx, '#d6a07a', 658, 366, 8, 9);
  box(ctx, '#4d6a4a', 618, 390, 60, 28);
  box(ctx, '#d8d2c2', 612, 640, 22, 34);
  box(ctx, '#9a948a', 618, 650, 10, 14);
  line(ctx, '#b9ae8a', 3, [[455, 540], [470, 560], [488, 548], [503, 566]]);
  shape(ctx, '#e8e2d2', [[250, 1100], [330, 1090], [338, 1130], [258, 1140]]);
  shape(ctx, '#d9cfb6', [[340, 1110], [410, 1104], [414, 1140], [344, 1146]]);
  box(ctx, '#b7322c', 352, 1118, 26, 4);
}

function nightGuard(ctx, x, y, scale, { stride = 0, turn = 0, radio = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  for (const side of [-1, 1]) {
    const footX = side * (26 + stride * 20);
    const footY = 344 - Math.max(0, side * stride) * 18;
    line(ctx, side < 0 ? '#263039' : '#303d46', 26, [[side * 26, 206], [footX + stride * 4, 277], [footX, footY]]);
    line(ctx, '#18232a', 13, [[footX - 6, footY], [footX + 15, footY]]);
  }
  shape(ctx, '#293a48', [[-41, 52], [38, 52], [69, 98], [58, 211], [-55, 215], [-70, 96]]);
  shape(ctx, '#a99549', [[-42, 68], [-24, 76], [-16, 193], [-52, 200], [-56, 103]]);
  shape(ctx, '#b8a653', [[28, 73], [43, 62], [56, 105], [52, 193], [16, 195]]);
  line(ctx, '#d3cf9b', 8, [[-50, 149], [-22, 145]]);
  line(ctx, '#d3cf9b', 8, [[22, 145], [54, 145]]);
  line(ctx, '#22313c', 26, [[-60, 98], [-82, 148], [-76 + stride * 14, 177]]);
  line(ctx, '#344652', 24, [[57, 98], [79, 145], [radio ? 32 : 76, radio ? 107 : 178]]);
  oval(ctx, '#8a6454', radio ? 30 : 76, radio ? 104 : 179, 14, 13);
  if (radio) {
    box(ctx, '#171f28', 19, 80, 19, 35);
    box(ctx, '#43565b', 32, 72, 4, 15);
  }
  ctx.translate(turn * 22, 0);
  ctx.rotate(turn * 0.21);
  shape(ctx, '#ab7b63', [[-39, -36], [40, -36], [43, 5], [28, 41], [-15, 53], [-39, 31]]);
  shape(ctx, '#5e423b', [[-38, 8], [-21, 28], [1, 39], [27, 21], [28, 41], [-15, 53], [-39, 31]]);
  box(ctx, '#252f42', -48, -57, 88, 30);
  line(ctx, '#17232c', 12, [[-46, -31], [56, -34]]);
  oval(ctx, '#c6b56c', 11, -43, 8, 7);
  oval(ctx, '#262329', -16, -12, 4, 3.5);
  oval(ctx, '#262329', 18, -12, 4, 3.5);
  ctx.restore();
}

const courtyard = new THREE.Scene();
layer(courtyard, skyline, 0, 0.4);
layer(courtyard, outdoorLight, 1, 0.4);
const actors = layer(courtyard, null, 2);
const windowFrame = layer(courtyard, witnessWindow, 3, 1.4);
const target = new THREE.Scene();
layer(target, windowTarget, 0);
const curtains = layer(target, null, 1);
const exterior = new THREE.Scene();
layer(exterior, lobby, 0);
const lobbyActor = layer(exterior, null, 1);
const stairwell = new THREE.Scene();
layer(stairwell, stairs, 0);
const stairActor = layer(stairwell, null, 1);
const entry = new THREE.Scene();
layer(entry, frontEntry, 0, 0.7);
const thresholdShadow = layer(entry, null, 1, 0.7);
const towerScene = new THREE.Scene();
layer(towerScene, tower, 0, 0.5);
const towerActor = layer(towerScene, null, 1, 0.5);
const scanPath = [[9, 1], [7, 4], [6, 0], [10, 3], [5, 2], [4, 5], [4, 3]];

const phoneMessages = {
  call: ['NIGHT GUARD', 'Calling…'],
  callConnected: ['NIGHT GUARD', 'Connected'],
  guardText: ['NIGHT GUARD', 'Still outside. Stay put.'],
  gateText: ['NIGHT GUARD', 'At the courtyard gate.'],
  guardGateCall: ['NIGHT GUARD', 'Connected'],
  warnCall: ['NIGHT GUARD', 'Calling…'],
  warnConnected: ['NIGHT GUARD', 'Connected'],
  feedSwitch: ['BUILDING CAMERAS', 'STAIR 02 → LOBBY 01'],
  callEnded: ['NIGHT GUARD', 'Call ended'],
  guardRinging: ['NIGHT GUARD', 'Incoming call…'],
  policeCall: ['POLICE', 'Calling…'],
  policeConnected: ['POLICE', 'Connected'],
  videoMsg: ['UNKNOWN NUMBER', 'Sent you a video'],
};
function witnessHand(ctx, x, y, scale, angle, mirrored = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(mirrored ? -scale : scale, scale);
  shape(ctx, '#345355', [[-41, 106], [42, 97], [69, 284], [-67, 284]]);
  shape(ctx, '#253b40', [[-41, 126], [48, 113], [51, 142], [-42, 158]]);
  const skin = '#be9175';
  shape(ctx, skin, [[-40, 100], [-49, 45], [-26, -6], [24, -13], [50, 40], [40, 101]]);
  for (const [finger, top] of [[-25, -53], [-8, -71], [10, -62], [28, -46]]) {
    line(ctx, skin, 16, [[finger + 3, 27], [finger, top + 16], [finger + 2, top]]);
    line(ctx, '#d7a689', 4, [[finger - 2, top + 4], [finger - 4, top + 19]]);
  }
  line(ctx, '#b08469', 17, [[39, 67], [63, 43], [62, 16]]);
  line(ctx, '#8d665a', 2, [[-17, 54], [-2, 44], [14, 46]]);
  ctx.restore();
}

function phoneInsert(time, shot, clock, detail) {
  const [name, status] = phoneMessages[shot];
  const tilt = Math.sin(time * 2.4) * 0.018 - 0.035;
  overlay.save();
  overlay.translate(360 + Math.sin(time * 1.6) * 7, 597 + Math.cos(time * 2) * 5);
  overlay.rotate(tilt);
  if (detail) overlay.scale(1.19, 1.19);
  witnessHand(overlay, 158, 177, 0.94, 0.27, true);
  overlay.fillStyle = '#171d23';
  overlay.beginPath();
  overlay.roundRect(-187, -276, 374, 566, 32);
  overlay.fill();
  overlay.strokeStyle = '#657371';
  overlay.lineWidth = 3;
  overlay.stroke();
  overlay.fillStyle = '#293c42';
  overlay.beginPath();
  overlay.roundRect(-169, -257, 338, 528, 22);
  overlay.fill();
  box(overlay, '#14242d', -168, -167, 336, 433);
  box(overlay, '#11171c', -53, -244, 106, 8);
  overlay.font = 'bold 19px Consolas, monospace';
  overlay.fillStyle = '#d7e3dd';
  overlay.fillText(clock, -141, -205);
  overlay.font = '22px Anton, sans-serif';
  overlay.fillText(name, -141, -119);
  oval(overlay, '#b28565', -116, -41, 22, 22);
  overlay.fillStyle = '#202c32';
  overlay.fillText('G', -123, -33);
  overlay.font = shot === 'guardText' ? '21px sans-serif' : '24px sans-serif';
  overlay.fillStyle = '#ede3db';
  overlay.fillText(status, -81, -31);
  if (['call', 'callConnected', 'guardGateCall', 'warnCall', 'warnConnected', 'guardRinging', 'policeCall', 'policeConnected'].includes(shot)) {
    oval(overlay, shot === 'guardRinging' ? '#9a453f' : '#a24442', 0, 135, 32, 32);
    line(overlay, '#f4d0c0', 5, [[-19, 140], [-11, 130], [11, 130], [19, 140]]);
    if (shot === 'guardRinging') {
      overlay.strokeStyle = '#d67a656d';
      overlay.lineWidth = 2;
      overlay.beginPath();
      overlay.arc(0, 135, 38 + (time * 46) % 25, 0, Math.PI * 2);
      overlay.stroke();
    }
  } else {
    box(overlay, '#53676c', -140, 16, 280, 1);
    overlay.font = '16px Consolas, monospace';
    overlay.fillStyle = '#a4b9b8';
    overlay.fillText('JUST NOW', -81, 46);
  }
  line(overlay, '#bc9076', 13, [[181, 100], [188, 118], [182, 149]]);
  line(overlay, '#d0a087', 10, [[181, 147], [184, 165], [178, 181]]);
  overlay.restore();
}

function drawStep(time, step) {
  const entrance = Math.min(1, (time - step.start) / 0.22);
  const exit = Math.min(1, (step.end - time) / 0.24);
  const x = 48 - (1 - entrance) * 34;
  const y = 186;
  overlay.save();
  overlay.globalAlpha = entrance * exit;
  box(overlay, '#131b23f2', x, y, 624, 150);
  box(overlay, '#ff3b3b', x, y, 8, 150);
  box(overlay, '#ff3b3b', x + 22, y + 16, 112, 30);
  overlay.font = 'bold 20px Consolas, monospace';
  overlay.fillStyle = '#ffffff';
  overlay.fillText(`STEP 0${step.number}`, x + 32, y + 39);
  overlay.font = '50px Anton, sans-serif';
  overlay.fillStyle = '#fff0e2';
  overlay.fillText(step.title, x + 22, y + 100);
  overlay.font = 'bold 25px sans-serif';
  overlay.fillStyle = '#e6d6cc';
  overlay.fillText(step.detail, x + 22, y + 136);
  box(overlay, '#ff3b3b', x, y + 146, 624 * ((step.end - time) / (step.end - step.start)), 4);
  overlay.restore();
}

function drawFloorTracker(floor) {
  // a strip down the right edge: his floor climbing toward yours
  const top = 340;
  box(overlay, '#0c1218d8', 600, top - 32, 64, 6 * 56 + 42);
  overlay.font = 'bold 13px Consolas, monospace';
  overlay.fillStyle = '#c9cfcd';
  overlay.fillText('FLOOR', 610, top - 12);
  for (let f = 6; f >= 1; f--) {
    const y = top + (6 - f) * 56;
    const his = f === floor;
    const yours = f === opening.yourFloor;
    box(overlay, his ? '#ff3b3b' : yours ? '#3a2a22' : '#1b252c', 610, y, 44, 46);
    if (yours) {
      overlay.strokeStyle = '#ffc06a';
      overlay.lineWidth = 2;
      overlay.strokeRect(611, y + 1, 42, 44);
    }
    overlay.font = (yours ? '24' : '30') + 'px Anton, sans-serif';
    overlay.fillStyle = his ? '#ffffff' : yours ? '#ffc06a' : '#6f7c80';
    overlay.fillText(String(f), yours ? 626 : 624, y + (yours ? 27 : 36));
    if (yours) {
      overlay.font = 'bold 11px Consolas, monospace';
      overlay.fillStyle = his ? '#ffffff' : '#ffc06a';
      overlay.fillText('YOU', 622, y + 41);
    }
  }
}

function drawViewfinder(time, snap) {
  // your phone camera, recording
  overlay.strokeStyle = '#ffffffcc';
  overlay.lineWidth = 4;
  for (const [x, y, dx, dy] of [[40, 170, 1, 1], [680, 170, -1, 1], [40, 1110, 1, -1], [680, 1110, -1, -1]]) {
    overlay.beginPath();
    overlay.moveTo(x + dx * 50, y);
    overlay.lineTo(x, y);
    overlay.lineTo(x, y + dy * 50);
    overlay.stroke();
  }
  overlay.strokeStyle = snap === 2 ? '#ff4a3a' : '#ffd34a';
  overlay.lineWidth = 3;
  const size = 170 - snap * 10;
  overlay.strokeRect(372 - size / 2, 540 - size / 2, size, size);
  oval(overlay, Math.floor(time * 4) % 2 ? '#ff2a2a' : '#7a1a1a', 268, 1150, 9, 9);
  overlay.font = 'bold 26px Consolas, monospace';
  overlay.fillStyle = '#ffffff';
  overlay.fillText('REC  00:00:0' + Math.floor(time + 3), 286, 1160);
  box(overlay, '#000000aa', 318, 1180, 84, 40);
  overlay.font = 'bold 24px Consolas, monospace';
  overlay.fillStyle = '#ffd34a';
  overlay.fillText(['4.0x', '6.0x', '8.0x'][snap], 330, 1209);
  overlay.save();
  overlay.globalAlpha = 0.09;
  for (let i = 0; i < 900; i++) box(overlay, '#ffffff', (i * 977 + time * 5003) % 720, (i * 557 + time * 7919) % 1280, 2, 2);
  overlay.restore();
}

function drawEnding(time, shot, local) {
  box(overlay, '#05070b', 0, 0, width, height);
  overlay.textAlign = 'center';
  if (shot === 'notify') {
    // his message lands on your lock screen as the guard's time runs out
    overlay.font = '130px Anton, sans-serif';
    overlay.fillStyle = '#ffffff26';
    overlay.fillText('01:15', 360, 360);
    overlay.textAlign = 'start';
    const drop = Math.min(1, local / 0.25);
    const y = 470 - (1 - drop) * 80;
    overlay.save();
    overlay.globalAlpha = drop;
    overlay.fillStyle = '#e8e6e2f2';
    overlay.beginPath();
    overlay.roundRect(52, y, 616, 196, 28);
    overlay.fill();
    oval(overlay, '#3a3a40', 104, y + 58, 28, 28);
    overlay.font = '32px Anton, sans-serif';
    overlay.fillStyle = '#ffffff';
    overlay.fillText('?', 97, y + 70);
    overlay.font = 'bold 24px sans-serif';
    overlay.fillStyle = '#1a1a1e';
    overlay.fillText('Unknown number', 148, y + 52);
    overlay.font = '20px sans-serif';
    overlay.fillStyle = '#6a6a70';
    overlay.fillText('now', 604, y + 52);
    overlay.font = 'bold 34px sans-serif';
    overlay.fillStyle = '#1a1a1e';
    overlay.fillText('Nice lamp. Leave it on', 148, y + 112);
    overlay.fillText('for me. Floor 4.', 148, y + 156);
    overlay.restore();
    return;
  }
  const pop = Math.min(1, local / 0.18);
  glow(overlay, 360, 600, 420, '#7a1a2a55');
  overlay.font = 'bold 30px Consolas, monospace';
  overlay.fillStyle = '#ff9a80';
  overlay.fillText('THE WITNESS', 360, 470);
  overlay.save();
  overlay.translate(360, 600);
  overlay.scale(0.8 + pop * 0.2, 0.8 + pop * 0.2);
  overlay.font = '150px Anton, sans-serif';
  overlay.lineWidth = 10;
  overlay.strokeStyle = '#2a0508';
  overlay.strokeText('PART 2', 0, 50);
  overlay.fillStyle = '#ff3b3b';
  overlay.fillText('PART 2', 0, 50);
  overlay.restore();
  overlay.fillStyle = '#ff3b3b';
  overlay.beginPath();
  overlay.roundRect(210, 730, 300, 66, 33);
  overlay.fill();
  overlay.font = '32px Anton, sans-serif';
  overlay.fillStyle = '#ffffff';
  overlay.fillText('FOLLOW FOR IT', 360, 775);
  overlay.textAlign = 'start';
}

function drawSecurityFeed(time, cameraFeed, local, motion) {
  overlay.save();
  overlay.globalAlpha = 0.32;
  for (let y = Math.floor(time * 52) % 8; y < height; y += 8) box(overlay, '#0f171c', 0, y, width, 1);
  overlay.restore();
  if (local < 0.18) {
    const scanY = 138 + local * 5100;
    box(overlay, '#b7b9ac22', 0, scanY, width, 17);
  }
  box(overlay, '#121d25e0', 58, 263, 262, 42);
  oval(overlay, Math.floor(time * 2) % 2 ? '#ff4a3a' : '#8b655f', 77, 284, 6, 6);
  overlay.font = 'bold 21px Consolas, monospace';
  overlay.fillStyle = '#f2ede2';
  overlay.fillText(cameraFeed + '  LIVE', 92, 292);
  if (motion?.floor) drawFloorTracker(motion.floor);
  overlay.strokeStyle = '#cdd2c16b';
  overlay.lineWidth = 2;
  overlay.strokeRect(48, 253, 624, 684);
}

function drawTitles(time, outside, motion) {
  const { shot, local, snap, cameraFeed, hands, detail, recap } = motion;
  overlay.clearRect(0, 0, width, height);
  if (shot === 'notify' || shot === 'nextCard') {
    drawEnding(time, shot, local);
    return;
  }
  if (shot === 'finaleEnd') {
    // the last card of the series: the title, THE END, and the hook for the next story
    box(overlay, '#05070b', 0, 0, width, height);
    glow(overlay, 360, 560, 420, '#7a1a2a55');
    overlay.textAlign = 'center';
    overlay.font = '110px Anton, sans-serif';
    overlay.lineWidth = 10;
    overlay.strokeStyle = '#2a0508';
    overlay.strokeText('THE WITNESS', 360, 580);
    overlay.fillStyle = '#ff3b3b';
    overlay.fillText('THE WITNESS', 360, 580);
    overlay.font = 'bold 34px Consolas, monospace';
    overlay.fillStyle = '#ffd0c4';
    overlay.fillText('THE END', 360, 650);
    overlay.font = '30px Anton, sans-serif';
    overlay.fillStyle = Math.floor(time * 2) % 2 ? '#ffffff' : '#ff9a80';
    overlay.fillText('…OR IS IT?', 360, 740);
    overlay.textAlign = 'start';
    return;
  }
  if (shot === 'partTwoEnd') {
    box(overlay, '#090e15', 0, 0, width, height);
    glow(overlay, 360, 554, 376, '#592f332e');
    oval(overlay, '#593e3d', 360, 395, 35, 35);
    oval(overlay, '#171820', 360, 395, 29, 29);
    oval(overlay, '#bb765e', 361, 393, 6, 6);
    overlay.textAlign = 'center';
    overlay.font = '79px Anton, sans-serif';
    overlay.fillStyle = '#fff0de';
    overlay.fillText('THE WITNESS', 360, 590);
    box(overlay, '#c46b57', 320, 627, 80, 4);
    overlay.font = 'bold 25px Consolas, monospace';
    overlay.fillStyle = '#f3997d';
    overlay.fillText('PART 3 COMING SOON', 360, 691);
    overlay.textAlign = 'start';
    return;
  }
  if (recap) {
    box(overlay, '#101720de', 41, 58, 206, 84);
    box(overlay, '#a95144', 41, 58, 5, 84);
    overlay.font = '46px Anton, sans-serif';
    overlay.fillStyle = '#fff0de';
    overlay.fillText(`PART ${opening.part ?? 2}`, 62, 120);
    box(overlay, '#101720e5', 48, 906, 624, 100);
    overlay.textAlign = 'center';
    overlay.font = 'bold 15px Consolas, monospace';
    overlay.fillStyle = '#ed8b72';
    overlay.fillText('QUICK RECAP', 360, 937);
    overlay.font = '37px Anton, sans-serif';
    overlay.fillStyle = '#fff0de';
    overlay.fillText(recap, 360, 981);
    overlay.textAlign = 'start';
    return;
  }
  const { clock, countdown, pulse, step } = sampleOverlays(time);
  if (shot === 'hook') drawViewfinder(time, snap);
  if (shot === 'videoPlay') {
    drawViewfinder(time, 0);
    box(overlay, '#000000b0', 40, 190, 330, 44);
    overlay.font = 'bold 22px Consolas, monospace';
    overlay.fillStyle = '#ffd34a';
    overlay.fillText('FROM: UNKNOWN NUMBER', 52, 220);
  }
  if (shot === 'acrossFlat' && local > 0.7) {
    box(overlay, '#ff3b3b', 200, 860, 320, 44);
    overlay.font = 'bold 22px Consolas, monospace';
    overlay.fillStyle = '#ffffff';
    overlay.fillText('FLAT ACROSS · 2ND FLOOR', 214, 890);
  }
  if (shot === 'tower') {
    box(overlay, '#ff3b3b', 0, 0, width, 6);
    overlay.font = 'bold 22px Consolas, monospace';
    overlay.fillStyle = '#ffb0a0';
    overlay.fillText('HE IS COUNTING WINDOWS', 222, 884);
  }
  if (outside) {
    overlay.lineWidth = 1.4;
    overlay.strokeStyle = '#b7d4e146';
    overlay.beginPath();
    for (let i = 0; i < 115; i++) {
      const x = ((i * 197 + time * 90) % 800) - 30;
      const y = (i * 173 + time * (350 + i % 7 * 33)) % 1340;
      overlay.moveTo(x, y);
      overlay.lineTo(x - 8, y + 20 + i % 21);
    }
    overlay.stroke();
  }
  if (hands && (shot === 'witness' || shot === 'crossing' || shot === 'sirens')) {
    const sway = Math.sin(time * 2.4) * 7;
    witnessHand(overlay, 85 + sway, 1120, 0.95, 0.32);
    witnessHand(overlay, 639 + sway, 1146, 0.98, -0.28, true);
  } else if (hands && shot === 'curtain') {
    const slide = Math.min(1, local / 1.48) * 211;
    witnessHand(overlay, 119 + slide, 686 + Math.sin(time * 2) * 8, 0.9, -0.30);
    witnessHand(overlay, 601 - slide, 731 + Math.sin(time * 2) * 8, 0.9, 0.22, true);
  } else if (hands && shot === 'bolt') {
    const reach = Math.min(1, local / 0.62) * Math.min(1, (1.98 - local) / 0.48);
    witnessHand(overlay, 503 - reach * 30, 953 - reach * 248, 0.99, 0.58 - reach * 0.13, true);
  } else if (hands && shot === 'entryClose') {
    const reach = Math.min(1, local / 0.8);
    witnessHand(overlay, 581 - reach * 28, 1040 - reach * 158, 0.97, 0.55, true);
  }
  if (hands && phoneMessages[shot]) {
    box(overlay, '#071016a8', 0, 0, width, height);
    phoneInsert(time, shot, clock, detail);
  }
  if (cameraFeed && shot !== 'feedLost') drawSecurityFeed(time, cameraFeed, local, motion);
  if (shot === 'feedLost') {
    box(overlay, '#091017', 0, 0, width, height);
    for (let y = 16; y < height; y += 14) {
      const shift = Math.sin(time * 73 + y * 0.017);
      box(overlay, '#6d7f7b19', 0, y + shift * 12, width, 3);
    }
    overlay.font = 'bold 22px Consolas, monospace';
    overlay.fillStyle = '#ff9276';
    overlay.fillText('LOBBY CAM 01  /  SIGNAL LOST', 62, 592);
  }
  if (shot === 'peephole' || shot === 'darkDoor') {
    const mask = overlay.createRadialGradient(360, 576, 232, 360, 576, 312);
    mask.addColorStop(0, '#070a0f00');
    mask.addColorStop(0.94, '#070a0fee');
    mask.addColorStop(1, '#070a0f');
    box(overlay, mask, 0, 0, width, height);
  }
  const shade = overlay.createRadialGradient(360, 630, 290, 360, 660, 740);
  shade.addColorStop(0, '#060a1200');
  shade.addColorStop(1, '#060a12b8');
  box(overlay, shade, 0, 0, width, height);
  if ((shot === 'hook' && snap === 2) || (shot === 'peephole' && local < 0.23)) {
    const edge = overlay.createRadialGradient(360, 530, 230, 360, 590, 680);
    edge.addColorStop(0, '#410c1300');
    edge.addColorStop(1, '#7b1e2b70');
    box(overlay, edge, 0, 0, width, height);
  }
  box(overlay, '#0a0f15c0', 36, 50, 220, 70);
  oval(overlay, '#ff3b3b', 60, 85, 8, 8);
  overlay.font = '50px Anton, sans-serif';
  overlay.fillStyle = '#ff4a3a';
  overlay.fillText(clock, 80, 106);
  overlay.font = 'bold 22px Consolas, monospace';
  overlay.fillStyle = '#ffd0c4';
  overlay.fillText('AM', 202, 104);

  if (countdown !== null || opening.part >= 2) {
    if (countdown !== null) {
      const urgent = countdown <= 10;
      box(overlay, urgent && Math.floor(time * 2) % 2 ? '#5a1218ee' : '#161e25ee', 478, 50, 206, 116);
      box(overlay, '#ff3b3b', 478, 50, 206, 5);
      overlay.font = 'bold 20px Consolas, monospace';
      overlay.fillStyle = '#ffd0c4';
      overlay.fillText(opening.etaLabel ?? 'GUARD ETA', 498, 84);
      overlay.font = '64px Anton, sans-serif';
      overlay.fillStyle = urgent ? '#ff4a3a' : '#ffffff';
      overlay.fillText(`00:${String(countdown).padStart(2, '0')}`, 498, 152);
    }
    overlay.font = 'bold 22px Consolas, monospace';
    overlay.fillStyle = '#ff9276';
    overlay.fillText(`PULSE ${pulse}`, 40, 152);
    if (shot !== 'darkDoor') {
      const points = [];
      for (let x = 0; x <= 112; x += 2) {
        const beat = ((x / 72 + time * pulse / 60) % 1 + 1) % 1;
        const peak = Math.max(0, 1 - Math.abs(beat - 0.4) * 15) * 15;
        const dip = Math.max(0, 1 - Math.abs(beat - 0.49) * 13) * 8;
        points.push([172 + x, 146 - peak + dip]);
      }
      line(overlay, '#ff6a5a', 2.5, points);
    }
  }
  if (step) drawStep(time, step);
  const caption = speech.find(({ start, length }) => time >= start && time < start + length);
  if (!caption) return;
  const [, chunk] = caption.chunks.findLast(([offset]) => offset <= time - caption.start);
  const captionText = chunk.toUpperCase();
  if (caption.speaker) {
    overlay.font = 'bold 18px Consolas, monospace';
    overlay.fillStyle = caption.speaker === 'GUARD' ? '#9ed3c4' : '#ff987d';
    overlay.fillText(caption.speaker, (width - overlay.measureText(caption.speaker).width) / 2, 944);
  }
  let size = 60;
  overlay.font = `${size}px Anton, sans-serif`;
  while (overlay.measureText(captionText).width > 640 && size > 40) overlay.font = `${--size}px Anton, sans-serif`;
  const words = captionText.split(' ');
  let x = (width - overlay.measureText(captionText).width) / 2;
  overlay.lineJoin = 'round';
  overlay.lineWidth = 10;
  overlay.strokeStyle = '#05080c';
  for (const [index, word] of words.entries()) {
    overlay.strokeText(word, x, 1019);
    overlay.fillStyle = index === words.length - 1 ? '#ff4a3a' : '#ffffff';
    overlay.fillText(word, x, 1019);
    x += overlay.measureText(word + ' ').width;
  }
}

function renderFrame(time) {
  const motion = sampleMotion(time);
  const { shot, local, stride, progress, impact, hoodTilt, fade, detail } = motion;
  let scene = entry;
  let outside = false;
  let zoom = 1.04;
  let centerX = 360;
  let centerY = 640;
  windowFrame.visible = shot === 'witness' || shot === 'crossing' || shot === 'recapWitness' || shot === 'sirens';
  switch (shot) {
    case 'hook':
      // the murder through your phone camera, punching in on every hit
      scene = courtyard;
      outside = true;
      zoom = [2.55, 3.35, 4.1][motion.snap] + local * 0.08;
      centerX = [383, 390, 362][motion.snap];
      centerY = [858, 852, 862][motion.snap];
      repaint(actors, witnessAction, motion);
      break;
    case 'tower':
      scene = towerScene;
      zoom = 1 + Math.min(1, local / 1.7) * 0.06;
      centerX = 360 + Math.min(1, local / 1.7) * 20;
      centerY = 560;
      repaint(towerActor, (ctx) => {
        const hop = Math.min(scanPath.length - 1, Math.floor(local / 0.13));
        const [floor, column] = scanPath[hop];
        const locked = hop === scanPath.length - 1;
        const y = towerFloors().find(([f]) => f === floor)[1];
        const x = 140 + column * 80;
        const pad = locked ? 10 + Math.max(0, 0.3 - (local - 0.78)) * 30 : 8;
        ctx.strokeStyle = locked ? '#ff3b3b' : '#ff6b5bcc';
        ctx.lineWidth = locked ? 5 : 3;
        for (const [cx, cy, dx, dy] of [[x - pad, y - pad, 1, 1], [x + 50 + pad, y - pad, -1, 1], [x - pad, y + 50 + pad, 1, -1], [x + 50 + pad, y + 50 + pad, -1, -1]]) {
          ctx.beginPath();
          ctx.moveTo(cx + dx * 16, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + dy * 16);
          ctx.stroke();
        }
        if (locked) {
          box(ctx, '#ff3b3b', x + 64, y + 8, 120, 34);
          ctx.font = 'bold 20px Consolas, monospace';
          ctx.fillStyle = '#ffffff';
          ctx.fillText('FLOOR ' + floor, x + 72, y + 32);
        }
        // the figure at the foot of the block, head tipped back, counting
        killer(ctx, 470, 1100 - 344 * 0.36, 0.36, { turned: true, stare: 1, tilt: -0.18 });
      });
      break;
    case 'sirens':
      // blue lights in the courtyard below your window
      scene = courtyard;
      outside = true;
      zoom = 1.2 + local * 0.02;
      centerX = 380;
      centerY = 760;
      repaint(actors, (ctx) => {
        for (const [x, c] of [[250, '#3a6aff'], [520, '#ff3a4a']]) glow(ctx, x, 930, 260, Math.floor(time * 4 + (x > 300 ? 1 : 0)) % 2 ? c + '66' : c + '18');
        nightGuard(ctx, 300, 820, 0.42, { stride: Math.sin(local * 9) * 0.7 });
        nightGuard(ctx, 470, 832, 0.42, { stride: Math.cos(local * 9) * 0.7 });
      });
      break;
    case 'videoPlay':
      // his video: your lit window, filmed from the courtyard tonight, with you in it
      scene = towerScene;
      zoom = 2.3 + local * 0.12;
      centerX = 405;
      centerY = 727;
      repaint(towerActor, (ctx) => {
        oval(ctx, '#2a1a14', 405, 720, 9, 11);
        shape(ctx, '#2a1a14', [[392, 752], [396, 730], [414, 730], [418, 752]]);
        oval(ctx, '#fff6dc', 412, 726, 3, 4);
        glow(ctx, 412, 726, 14, '#ffffffaa');
      });
      break;
    case 'acrossFlat':
    case 'acrossClose':
      // the flat opposite yours: dark, and a phone screen glowing in it
      scene = courtyard;
      outside = true;
      zoom = shot === 'acrossClose' ? 7.2 + local * 0.4 : 2.6 + local * 0.35;
      centerX = shot === 'acrossClose' ? 333 : 336;
      centerY = shot === 'acrossClose' ? 568 : 566;
      repaint(actors, (ctx) => {
        box(ctx, '#05080c', 311, 541, 49, 49);
        oval(ctx, '#101418', 330, 560, 7, 8);
        shape(ctx, '#101418', [[320, 590], [323, 570], [337, 570], [340, 590]]);
        box(ctx, '#cfe6ff', 340, 566, 6, 9);
        glow(ctx, 343, 570, 26, '#cfe6ff88');
        if (shot === 'acrossClose') {
          // two eyes catch the phone light, looking straight at you
          oval(ctx, '#f4ecdc', 327.5, 558, 1.6, 1.1);
          oval(ctx, '#f4ecdc', 333, 558, 1.6, 1.1);
          oval(ctx, '#a51f27', 327.7, 558, 0.6, 0.6);
          oval(ctx, '#a51f27', 333.2, 558, 0.6, 0.6);
          shape(ctx, '#ede1c8', [[327, 563], [334, 563], [333, 564.4], [328, 564.4]]);
        }
        if (shot === 'acrossFlat' && local > 0.7) {
          ctx.strokeStyle = '#ff3b3b';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(305, 535, 61, 61);
        }
      });
      break;
    case 'finaleEnd':
    case 'notify':
    case 'nextCard':
      scene = stairwell;
      repaint(stairActor, () => {});
      break;
    case 'look':
    case 'recapLook':
      scene = courtyard;
      outside = true;
      zoom = shot === 'hook' ? [2.4, 3.72, 4.77][motion.snap] : 3.94 + local * 0.18;
      centerX = shot === 'hook' && motion.snap === 2 ? 338 : 360;
      centerY = 482;
      repaint(actors, (ctx) => killer(ctx, 360, 482, 1.1, { tilt: hoodTilt, stare: 1 }));
      break;
    case 'witness':
    case 'recapWitness':
      scene = courtyard;
      outside = true;
      zoom = 1.37 + local * 0.027;
      centerX = 378;
      centerY = 780;
      repaint(actors, witnessAction, shot === 'recapWitness' ? { local: 2.5, collapse: 1 } : motion);
      break;
    case 'recapDoor':
      zoom = 1.55;
      centerY = 480;
      break;
    case 'shadow':
      zoom = 2.0;
      centerY = 905;
      break;
    case 'stepAway':
      if (detail || opening.part === 3) {
        zoom = 2.05;
        centerY = 931;
      }
      break;
    case 'crossing':
      scene = courtyard;
      outside = true;
      zoom = 1.18;
      centerX = 392;
      centerY = 738;
      repaint(actors, (ctx) => {
        oval(ctx, '#14202a', 243, 951, 19, 11);
        line(ctx, '#344046', 14, [[254, 946], [280, 951], [320, 954]]);
        killer(ctx, 394 + progress * 169, 802 + progress * 15 - Math.abs(stride) * 6, 0.44, { stride, turned: false, tilt: hoodTilt });
      });
      break;
    case 'curtain':
      scene = target;
      repaint(curtains, (ctx) => {
        const slide = 108 + Math.min(1, local / 1.48) * 213;
        box(ctx, '#442e32', 0, 0, slide, height);
        box(ctx, '#442e32', width - slide, 0, slide, height);
        for (let fold = 22; fold < slide; fold += 28) {
          box(ctx, '#654047', slide - fold, 0, 6, height);
          box(ctx, '#58383e', width - slide + fold, 0, 7, height);
        }
      });
      break;
    case 'lobby':
      scene = exterior;
      repaint(lobbyActor, (ctx) => {
        const doorEdge = 348 + Math.min(1, local / 5.22) * 142;
        const scale = 1.21 - progress * 0.22;
        const floor = 953 - progress * 58;
        const looksUp = local >= 1.02 && local <= 1.94;
        killer(ctx, 480 - progress * 106, floor - 344 * scale - Math.abs(stride) * 5, scale,
          { stride, turned: looksUp, tilt: looksUp ? 0.11 : hoodTilt, stare: looksUp ? 1 : 0 });
        shape(ctx, '#24343c', [[220, 298], [doorEdge, 318], [doorEdge, 901], [220, 922]]);
        shape(ctx, '#34474c', [[236, 331], [doorEdge - 14, 346], [doorEdge - 14, 591], [236, 602]]);
        line(ctx, '#a08c72', 7, [[doorEdge - 18, 646], [doorEdge - 18, 697]]);
      });
      break;
    case 'guardArrives':
    case 'guardListen':
    case 'guardListenTight':
    case 'behindGuard':
    case 'guardTurns':
    case 'lobbyReturn':
    case 'lobbyThreat':
    case 'lobbyFace':
    case 'killerPhone':
    case 'recapPhone':
    case 'arrest':
      scene = exterior;
      if (shot === 'guardListenTight' || shot === 'guardTurns') {
        zoom = 1.43;
        centerX = 404;
        centerY = 609;
      }
      if (shot === 'lobbyFace') {
        zoom = local < 0.43 ? 2.45 : 3.08;
        centerX = 390;
        centerY = 477;
      }
      if (shot === 'killerPhone') {
        zoom = 1.54 + local * 0.075;
        centerX = 406;
        centerY = 552;
      }
      if (detail) {
        const crops = {
          guardArrives: [1.46, 427, 648], guardListen: [1.70, 418, 551],
          behindGuard: [1.61, 381, 560], lobbyReturn: [2.78, 437, 862],
          lobbyThreat: [1.74, 392, 522], killerPhone: [2.38, 464, 536],
        };
        [zoom, centerX, centerY] = crops[shot];
      }
      repaint(lobbyActor, (ctx) => {
        if (shot === 'arrest') {
          // two officers pin him against the lobby wall; blue light washes through the door
          glow(ctx, 360, 560, 360, Math.floor(time * 5) % 2 ? '#3a6aff55' : '#ff3a4a33');
          nightGuard(ctx, 230 + Math.min(1, local / 0.4) * 30, 540, 1.12, { turn: 0.3, stride: 0.3 });
          nightGuard(ctx, 530 - Math.min(1, local / 0.4) * 30, 540, 1.12, { turn: -0.3, stride: -0.3, radio: true });
          killer(ctx, 380, 600 + Math.min(1, local / 0.5) * 40, 1.0, { tilt: 0.5, turned: true, stare: 1, reaching: 0.4 });
          return;
        }
        if (shot === 'lobbyReturn' || shot === 'lobbyThreat' || shot === 'lobbyFace' || shot === 'killerPhone' || shot === 'recapPhone') {
          if (shot === 'lobbyReturn') {
            box(ctx, '#27343a', 450, 916, 19, 34);
            box(ctx, '#616e71', 462, 902, 4, 17);
            oval(ctx, '#d19875', 459, 925, 3, 3);
          } else {
            const withPhone = shot === 'killerPhone' || shot === 'recapPhone';
            const x = shot === 'lobbyThreat' ? 350 + progress * 40 : 390;
            const y = shot === 'lobbyThreat' ? 505 - progress * 26 : 477;
            killer(ctx, x, y, 1.15, { stride: shot === 'lobbyThreat' ? stride * 0.7 : 0, tilt: hoodTilt, stare: 1 });
            if (withPhone) {
              const raise = Math.min(1, local / 0.7) * 55;
              line(ctx, '#233139', 27, [[x + 60, y + 112], [x + 98, y + 154], [x + 112, y + 157 - raise]]);
              oval(ctx, '#8a6c58', x + 112, y + 157 - raise, 15, 11);
              box(ctx, '#122028', x + 103, y + 121 - raise, 23, 38);
              box(ctx, '#b29178', x + 107, y + 125 - raise, 15, 27);
              glow(ctx, x + 114, y + 137 - raise, 63, '#edab8127');
            }
          }
          return;
        }
        const arriving = shot === 'guardArrives';
        const nearThreat = shot === 'behindGuard' || shot === 'guardTurns';
        const guardX = arriving ? 447 - progress * 35 : 421;
        if (nearThreat) {
          const approach = shot === 'guardTurns' ? 1 : progress;
          killer(ctx, 282 + approach * 49, 533 + approach * 12, 0.94,
            { stride: stride * 0.36, tilt: hoodTilt, turned: true });
        }
        nightGuard(ctx, guardX, arriving ? 504 + progress * 22 : 526, 1.14, {
          stride: arriving ? stride * 0.68 : 0,
          turn: shot === 'guardTurns' ? -Math.min(1, local / 0.9) : Math.sin(local * 1.75) * 0.37,
          radio: !arriving,
        });
      });
      break;
    case 'stairsDown':
    case 'stairsRush':
    case 'emptyStairs':
      scene = stairwell;
      repaint(stairActor, (ctx) => {
        ctx.font = 'bold 42px Consolas, monospace';
        ctx.fillStyle = '#e2c7a0';
        ctx.fillText('1', 564, 418);
        if (shot === 'emptyStairs') return;
        const lower = shot === 'stairsRush';
        const scale = lower ? 0.64 + progress * 0.18 : 0.46 + progress * 0.18;
        const foot = lower ? 928 + progress * 192 : 744 + progress * 182;
        killer(ctx, lower ? 391 + progress * 47 : 356 + progress * 35, foot - scale * 344, scale,
          { stride, tilt: hoodTilt, stare: lower ? 1 : 0 });
      });
      break;
    case 'stairs':
    case 'landing':
    case 'peephole':
    case 'darkDoor':
      scene = stairwell;
      if (shot === 'peephole' || shot === 'darkDoor') {
        const hold = shot === 'darkDoor' ? 2.18 : local;
        const firstLook = opening.part !== 2 && (opening.part === 3 || time < 45);
        const jab = firstLook && hold >= 0.46 ? 0.94 : 0;
        zoom = (firstLook ? 2.96 : 2.56) + jab + hold * 0.15;
        centerY = 482;
      }
      repaint(stairActor, (ctx) => {
        ctx.font = 'bold 42px Consolas, monospace';
        ctx.fillStyle = motion.floor === opening.yourFloor ? '#ff5a4a' : '#e2c7a0';
        ctx.fillText(String(motion.floor ?? 1), 564, 418);
        if (shot === 'stairs') {
          const scale = 0.78 - progress * 0.31;
          const floor = 1055 - progress * 309;
          killer(ctx, 431 - progress * 76, floor - 344 * scale - Math.abs(stride) * 4, scale, { stride, turned: false, tilt: hoodTilt });
        } else if (shot === 'landing') {
          const across = Math.max(0, Math.min(1, (local - 0.62) / 2.45));
          const scale = 0.47 + across * 0.04;
          killer(ctx, 355 + across * 140, 746 + across * 20 - 344 * scale, scale,
            { stride: across > 0 && across < 1 ? Math.sin((local - 0.62) * 8) * 0.72 : 0, tilt: hoodTilt });
        } else {
          killer(ctx, 360, 482 + Math.sin(local * 3) * 3, 1.18, { tilt: hoodTilt, stare: 1 });
        }
      });
      break;
    case 'bolt':
      zoom = 3.14;
      centerX = 459;
      centerY = 594;
      break;
    case 'entryClose':
      zoom = 1.51 + local * 0.11;
      centerY = 520;
      break;
  }
  const retreating = shot === 'stepAway';
  thresholdShadow.visible = retreating || motion.shadow || (!opening.part && scene === entry && time >= 42.87 && time < 45.14);
  if (thresholdShadow.visible) {
    repaint(thresholdShadow, (ctx) => {
      const shift = retreating ? 91 - Math.min(1, local / 1.1) * 204 : motion.shadow ? 60 + Math.sin(time * 1.3) * 8 : Math.min(1, (time - 42.87) / 0.72) * 115;
      box(ctx, '#9a795829', 181, 942, 350, 4);
      if (motion.shadow) {
        // two feet standing still in the light under the door
        box(ctx, '#ffd8a060', 160, 938, 400, 6);
        box(ctx, '#05080b', 200 + shift, 936, 70, 10);
        box(ctx, '#05080b', 296 + shift, 936, 62, 10);
      } else {
        box(ctx, '#11171d', 214 + shift, 942, 51, 4);
        box(ctx, '#11171d', 284 + shift, 942, 38, 4);
      }
    });
  }
  for (const plane of scene.children) {
    const parallax = plane.userData.shift;
    plane.scale.setScalar(zoom);
    plane.position.x = (360 - centerX) * zoom + Math.sin(time * 1.2) * parallax + (scene === entry ? impact * 14 : 0);
    plane.position.y = (centerY - 640) * zoom + Math.sin(time * 1.4) * parallax + (scene === entry ? impact * 5 : 0);
    plane.material.color.setScalar(1 - fade * 0.91);
  }
  renderer.render(scene, camera);
  drawTitles(time, outside, motion);
}

function glitch(time, age) {
  // red/cyan split and torn rows, strongest on the first frames of a reveal
  const strength = 1 - age * 0.7;
  const image = composite.getImageData(0, 0, width, height);
  const src = new Uint8ClampedArray(image.data);
  const out = image.data;
  const split = Math.round(10 * strength + 4);
  const frame = Math.floor(time * 24);
  let tear = 0;
  for (let y = 0; y < height; y++) {
    if (y % 24 === 0) tear = hash(frame * 31 + y) > 0.78 ? Math.round((hash(frame + y * 7) - 0.5) * 70 * strength) : 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const sx = Math.min(width - 1, Math.max(0, x + tear));
      const r = (y * width + Math.min(width - 1, sx + split)) * 4;
      const b = (y * width + Math.max(0, sx - split)) * 4;
      out[i] = Math.min(255, src[r] * 1.15 + 12);
      out[i + 1] = src[(y * width + sx) * 4 + 1] * 0.92;
      out[i + 2] = src[b + 2];
    }
  }
  composite.putImageData(image, 0, 0);
  composite.fillStyle = `rgba(180, 10, 25, ${0.22 * strength})`;
  composite.fillRect(0, 0, width, height);
}

await document.fonts.load('52px Anton');
const capture = document.createElement('canvas');
capture.width = width;
capture.height = height;
const composite = capture.getContext('2d');
window.captureFrame = (time) => {
  renderFrame(time);
  composite.drawImage(picture, 0, 0);
  composite.drawImage(titles, 0, 0);
  const hit = (opening.glitches ?? []).find(([from, to]) => time >= from && time < to);
  if (hit) glitch(time, (time - hit[0]) / (hit[1] - hit[0]));
  return capture.toDataURL('image/jpeg', 0.95).split(',')[1];
};
renderFrame(0);
