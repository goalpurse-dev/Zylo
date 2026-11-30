import * as THREE from 'three';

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
  paint(canvas.getContext('2d'));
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
      const lit = (floor * 5 + column * 3) % 11 < 2;
      box(ctx, '#3a4950', x - 4, y - 4, 57, 57);
      box(ctx, lit ? '#887458' : '#121f2b', x, y, 49, 49);
      box(ctx, lit ? '#c1a076' : '#263945', x + 3, y + 3, 43, 4);
      box(ctx, '#26343a', x + 23, y, 3, 49);
      box(ctx, '#202c32', x - 5, y + 48, 59, 5);
    }
  }
  shape(ctx, '#162631', [[0, 942], [128, 876], [564, 869], [720, 932], [720, 1280], [0, 1280]]);
  shape(ctx, '#526168', [[77, 1128], [299, 876], [488, 876], [684, 1128], [720, 1280], [0, 1280]]);
  glow(ctx, 400, 984, 240, '#ffc58c38');
  for (let i = 0; i < 13; i++) {
    oval(ctx, i % 2 ? '#9a816447' : '#1926327a', 278 + (i * 43) % 280, 911 + i * 18, 19 + (i * 3) % 40, 2 + i / 7);
  }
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

function figure(ctx, direction) {
  const x = 410;
  const y = direction === 'up' ? 840 : 868;
  oval(ctx, '#101b26b8', 417, 981, 93, 10);
  shape(ctx, '#101921', [[388, y + 43], [452, y + 39], [475, 974], [458, 980], [423, y + 73], [407, 975], [387, 975]]);
  shape(ctx, '#202c32', [[374, y + 10], [396, y - 8], [438, y - 8], [459, y + 13], [450, y + 64], [389, y + 69]]);
  shape(ctx, '#465453', [[374, y + 10], [396, y - 8], [395, y + 12], [384, y + 40]]);
  oval(ctx, '#121e28', x + 8, y - 20, 33, 38);
  if (direction === 'up') {
    shape(ctx, '#b4967e', [[399, y - 35], [423, y - 42], [440, y - 28], [437, y - 10], [427, y + 3], [407, y - 4]]);
    oval(ctx, '#fff0d3', 416, y - 25, 4, 2.4);
    oval(ctx, '#fff0d3', 430, y - 27, 4, 2.4);
    oval(ctx, '#121e28', 416, y - 26, 1.7, 1.7);
    oval(ctx, '#121e28', 430, y - 28, 1.7, 1.7);
    shape(ctx, '#302925', [[418, y - 8], [432, y - 10], [428, y - 6]]);
  } else {
    shape(ctx, '#8990936e', [[400, y - 44], [412, y - 49], [420, y - 48], [402, y - 39]]);
    shape(ctx, '#101a23', [[249, 943], [309, 916], [367, 922], [395, 934], [422, 934], [418, 944], [350, 958], [271, 962]]);
    oval(ctx, '#171f28', 243, 951, 20, 15);
  }
}

function landing(ctx) {
  gradient(ctx, '#1e2b30', '#17232b');
  glow(ctx, 332, 569, 420, '#eab58b40');
  shape(ctx, '#111d25', [[0, 0], [126, 118], [126, 947], [0, 1130]]);
  shape(ctx, '#101920', [[720, 0], [593, 115], [593, 944], [720, 1070]]);
  shape(ctx, '#303a3e', [[0, 1120], [124, 947], [592, 947], [720, 1060], [720, 1280], [0, 1280]]);
  for (const x of [75, 235, 403, 564]) {
    shape(ctx, '#17232a', [[326 + (x - 326) * 0.35, 948], [329 + (x - 326) * 0.35, 948], [x + 4, 1280], [x, 1280]]);
  }
  box(ctx, '#12191d', 157, 261, 405, 702);
  box(ctx, '#50453c', 170, 272, 378, 677);
  box(ctx, '#151c22', 189, 288, 345, 661);
  box(ctx, '#53463e', 197, 292, 323, 652);
  box(ctx, '#4b3b34', 205, 300, 306, 635);
  for (const y of [327, 634]) {
    box(ctx, '#2b292a', 226, y, 262, 266);
    box(ctx, '#59453b', 234, y + 7, 246, 251);
    box(ctx, '#665145', 235, y + 8, 244, 4);
  }
  oval(ctx, '#211d1e', 364, 468, 8, 8);
  oval(ctx, '#9d8a75', 362, 467, 5, 5);
  box(ctx, '#272628', 455, 598, 23, 55);
  box(ctx, '#a0876c', 462, 604, 42, 8);
  box(ctx, '#18232a', 568, 565, 36, 61);
  box(ctx, '#9f8c75', 574, 572, 24, 35);
  oval(ctx, '#fc9774', 586, 598, 4, 4);
}

function threshold(ctx) {
  box(ctx, '#f1b591', 518, 328, 6, 611);
  shape(ctx, '#dca07045', [[519, 924], [525, 940], [667, 1127], [410, 1130]]);
  glow(ctx, 527, 845, 85, '#ff997e55');
  shape(ctx, '#121b24eb', [[521, 937], [530, 940], [583, 1104], [471, 1112]]);
}

const courtyard = new THREE.Scene();
layer(courtyard, skyline, 0, 0.4);
const distantFigure = layer(courtyard, (ctx) => figure(ctx, 'away'), 1);
const face = layer(courtyard, (ctx) => figure(ctx, 'up'), 2);
const windowFrame = layer(courtyard, witnessWindow, 3, 1.4);

const hall = new THREE.Scene();
layer(hall, landing, 0, 0.7);
const leak = layer(hall, threshold, 1);

const captions = [
  [0.14, 0.93, 'YOU SAW', 'SAW'],
  [0.93, 1.78, 'HIM DRAG', 'DRAG'],
  [1.78, 3.04, 'SOMEONE INTO THE DARK.', 'DARK.'],
  [3.16, 4.07, 'THEN HE LOOKED', 'LOOKED'],
  [4.07, 4.63, 'STRAIGHT AT', 'STRAIGHT'],
  [4.63, 5.57, 'YOUR WINDOW.', 'WINDOW.'],
  [5.82, 6.55, 'NOW SOMEONE’S', 'SOMEONE’S'],
  [6.55, 7.13, 'KNOCKING.', 'KNOCKING.'],
  [7.89, 9.84, 'FROM INSIDE YOUR FLAT.', 'INSIDE'],
];

function drawTitles(time, inHall) {
  overlay.clearRect(0, 0, width, height);
  if (!inHall) {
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
  const shade = overlay.createRadialGradient(360, 630, 290, 360, 660, 740);
  shade.addColorStop(0, '#060a1200');
  shade.addColorStop(1, '#060a12b8');
  box(overlay, shade, 0, 0, width, height);
  overlay.font = 'bold 22px Consolas, monospace';
  overlay.fillStyle = '#e5ddd3';
  overlay.fillText('02:14 AM', 49, 99);
  box(overlay, '#ff8b67', 49, 72, 21, 3);

  const caption = captions.find(([start, end]) => time >= start && time < end);
  if (!caption) return;
  const [, , line, emphasis] = caption;
  overlay.font = '52px Anton, sans-serif';
  const words = line.split(' ');
  let x = (width - overlay.measureText(line).width) / 2;
  overlay.lineJoin = 'round';
  overlay.lineWidth = 8;
  overlay.strokeStyle = '#0a1018';
  for (const word of words) {
    overlay.strokeText(word, x, 1019);
    overlay.fillStyle = word === emphasis ? '#ff9670' : '#fff3e4';
    overlay.fillText(word, x, 1019);
    x += overlay.measureText(word + ' ').width;
  }
}

function renderFrame(time) {
  const inHall = time >= 5.57;
  const lookingUp = time >= 3.04;
  const scene = inHall ? hall : courtyard;
  const push = inHall ? (time - 5.57) * 0.025 : lookingUp ? 0.08 + (time - 3.04) * 0.086 : time * 0.024;
  const zoom = (inHall ? 1.06 : lookingUp ? 2.6 : 1.04) + push;
  const centerX = lookingUp && !inHall ? 421 : 360;
  const centerY = lookingUp && !inHall ? 828 : 640;
  const knock = Math.max(0, 1 - Math.abs(time - 7.23) * 15) - Math.max(0, 1 - Math.abs(time - 7.55) * 15);
  distantFigure.visible = !lookingUp;
  face.visible = lookingUp;
  windowFrame.visible = !lookingUp;
  leak.visible = time >= 7.77;

  for (const plane of scene.children) {
    const parallax = plane.userData.shift;
    plane.scale.setScalar(zoom);
    plane.position.x = (360 - centerX) * zoom + Math.sin(time * 1.2) * parallax + (inHall ? knock * 4 : 0);
    plane.position.y = (centerY - 640) * zoom + Math.sin(time * 1.4) * parallax;
  }
  if (!inHall && !lookingUp) distantFigure.position.x += time * 4;
  renderer.render(scene, camera);
  drawTitles(time, inHall);
}

await document.fonts.load('52px Anton');
window.renderFrame = renderFrame;
renderFrame(0);
