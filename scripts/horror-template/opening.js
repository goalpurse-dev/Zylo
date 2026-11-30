import * as THREE from 'three';
import { opening, sampleMotion } from './motion.mjs';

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

function torso(ctx, x, y) {
  shape(ctx, '#37444a', [[x - 32, y + 3], [x - 17, y - 11], [x + 20, y - 12], [x + 31, y + 5], [x + 30, y + 57], [x - 28, y + 61]]);
  shape(ctx, '#607070', [[x - 31, y + 4], [x - 16, y - 11], [x - 18, y + 10], [x - 27, y + 39]]);
}

function walkingFigure(ctx, { x, bob, swing, tug }) {
  const y = 858 + bob;
  const hand = [x - 52, y + 82];
  const boot = x - 103 + tug;
  const personX = boot - 79;
  oval(ctx, '#14212bc0', x - 81, 975, 137, 11);
  shape(ctx, '#303943', [[personX - 21, 944], [personX + 25, 929], [personX + 63, 946], [personX + 57, 960], [personX - 8, 970]]);
  oval(ctx, '#202c36', personX - 22, 959, 17, 15);
  line(ctx, '#1a2732', 15, [[personX + 39, 949], [boot - 22, 958], [boot, 945 + bob * 0.4]]);
  line(ctx, '#52606a', 13, [[personX + 40, 944], [boot - 29, 946], [hand[0], hand[1]]]);

  for (const side of [-1, 1]) {
    const step = swing * side;
    const footX = x + side * 13 + step * 29;
    const footY = 969 - Math.max(0, step) * 19;
    const shoeColor = side < 0 ? '#13212a' : '#27343b';
    line(ctx, shoeColor, 17, [[x + side * 14, y + 48], [x + side * 12 + step * 18, y + 78], [footX, footY]]);
    line(ctx, shoeColor, 11, [[footX - 3, footY], [footX + 13, footY + 1]]);
  }
  torso(ctx, x, y);
  line(ctx, '#28363b', 14, [[x + 24, y + 4], [x + 42, y + 29], [x + 40 - swing * 21, y + 54]]);
  line(ctx, '#465759', 15, [[x - 22, y + 8], [x - 41, y + 38], hand]);
  oval(ctx, '#817668', ...hand, 8, 7);
  oval(ctx, '#192630', x + 8, y - 22, 28, 33);
  shape(ctx, '#879193', [[x - 13, y - 36], [x - 5, y - 47], [x + 8, y - 49], [x - 5, y - 39]]);
}

function closeFigure(ctx, { facing, blink, breath }) {
  oval(ctx, '#101b26b8', 420, 977, 72, 10);
  line(ctx, '#17242b', 24, [[401, 903], [395, 968], [407, 970]]);
  line(ctx, '#25343a', 26, [[434, 904], [457, 968], [468, 968]]);
  torso(ctx, 421, 854 + breath);
  line(ctx, '#27343b', 17, [[447, 855 + breath], [463, 884], [466, 902]]);
  line(ctx, '#435155', 17, [[396, 857 + breath], [378, 889], [371, 906]]);

  ctx.save();
  ctx.translate(423 + (1 - facing) * 11, 831 + (1 - facing) * 16 + breath);
  ctx.rotate((1 - facing) * 0.37 - facing * 0.08);
  oval(ctx, '#121e28', 0, 0, 33, 38);
  ctx.scale(0.13 + facing * 0.87, 1);
  shape(ctx, '#b4967e', [[-22, -15], [-10, -27], [13, -25], [22, -11], [18, 15], [6, 25], [-12, 20], [-20, 8]]);
  shape(ctx, '#796252', [[7, -25], [13, -25], [22, -11], [18, 15], [6, 25], [12, 4]]);
  oval(ctx, '#fff0d3', -9, -5, 5, 3 * blink);
  oval(ctx, '#fff0d3', 10, -5, 5, 3 * blink);
  oval(ctx, '#121e28', -9, -5 - facing, 1.9, 2 * blink);
  oval(ctx, '#121e28', 10, -5 - facing, 1.9, 2 * blink);
  shape(ctx, '#302925', [[-6, 13], [10, 12], [4, 17], [-3, 17]]);
  ctx.restore();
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
  line(ctx, '#5b5850', 5, [[0, 1114], [124, 946], [158, 946]]);
  line(ctx, '#514f47', 5, [[561, 946], [593, 946], [720, 1070]]);
  shape(ctx, '#332d32', [[175, 1280], [276, 1000], [462, 1000], [596, 1280]]);
  line(ctx, '#8a6c58', 3, [[202, 1280], [284, 1009], [452, 1009], [568, 1280]]);
  shape(ctx, '#4a3e34', [[10, 525], [99, 514], [102, 632], [13, 648]]);
  shape(ctx, '#777366', [[20, 535], [89, 527], [91, 623], [23, 636]]);
  oval(ctx, '#454643', 57, 568, 15, 20);
  oval(ctx, '#565552', 57, 605, 26, 19);
  box(ctx, '#12191d', 157, 261, 405, 702);
  box(ctx, '#50453c', 170, 272, 378, 677);
  box(ctx, '#151c22', 189, 288, 345, 661);
  box(ctx, '#2c2927', 520, 291, 11, 653);
  box(ctx, '#957960', 522, 583, 6, 48);
  box(ctx, '#2a2726', 523, 598, 4, 13);
  oval(ctx, '#c7a687', 525, 586, 1, 1);
  oval(ctx, '#c7a687', 525, 628, 1, 1);
  box(ctx, '#18232a', 565, 571, 34, 45);
  box(ctx, '#a49b88', 570, 574, 23, 35);
  box(ctx, '#d0c0a9', 576, 581, 11, 16);
}

function swingingDoor(ctx, { swing, panelFlex, handleAngle, latchExtension }) {
  const edge = 520 - swing;
  if (swing > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(edge, 292, swing, 652);
    ctx.clip();
    box(ctx, '#a17a5b', edge, 292, swing, 652);
    box(ctx, '#eab58b', 461, 384, 59, 271);
    box(ctx, '#694a3c', 461, 474, 59, 4);
    box(ctx, '#654b40', edge, 790, swing, 154);
    // The person is inside the room. Their silhouette stays behind the jamb as the opening widens.
    oval(ctx, '#26272b', 515, 438, 22, 30);
    shape(ctx, '#26272b', [[503, 460], [520, 459], [540, 502], [533, 673], [491, 673], [491, 510]]);
    line(ctx, '#202329', 18, [[503, 642], [498, 808], [491, 843], [507, 843]]);
    ctx.restore();
    shape(ctx, '#e3b08156', [[edge, 937], [520, 940], [520 + swing * 1.3, 1160], [520 - swing * 1.52, 1159]]);
    shape(ctx, '#172027b8', [[520 - swing * 0.18, 938], [519, 940], [520 + swing * 1.1, 1158], [520 + swing * 0.55, 1159]]);
    ctx.save();
    ctx.globalAlpha = Math.min(1, swing / 30);
    glow(ctx, edge, 932, 26 + swing, '#ff997e25');
    ctx.restore();
  }
  const hinge = 197;
  ctx.save();
  ctx.translate(hinge, 0);
  ctx.transform(1 - swing / 323, -swing * 0.0007 + panelFlex * 0.0015, 0, 1, 0, 0);
  ctx.translate(-hinge, 0);
  box(ctx, '#53463e', 197, 292, 323, 652);
  box(ctx, '#4b3b34', 205, 300, 306, 635);
  for (const y of [327, 634]) {
    box(ctx, '#2b292a', 226, y, 262, 266);
    box(ctx, '#59453b', 234, y + 7, 246, 251);
    box(ctx, '#665145', 235, y + 8, 244, 4);
  }
  for (let i = 0; i < 13; i++) {
    const x = 214 + i * 22;
    line(ctx, i % 2 ? '#6d56402d' : '#1f24232c', 1, [[x, 305], [x + 2, 492], [x - 2, 680], [x + 1, 930]]);
  }
  if (swing > 24) {
    box(ctx, '#241d1c', 508, 292, 12, 652);
    box(ctx, '#8c7764', 510, 585, 10, 37);
    box(ctx, '#322c2a', 513, 598, 7, 10);
    box(ctx, '#bda88b', 519, 599, 10 * latchExtension, 8);
  }
  box(ctx, '#272628', 455, 598, 23, 55);
  oval(ctx, '#8d7964', 467, 602, 1, 1);
  oval(ctx, '#8d7964', 467, 648, 1, 1);
  ctx.translate(464, 613);
  ctx.rotate(handleAngle);
  line(ctx, '#3c312c', 12, [[0, 2], [33, 2], [38, 5]]);
  line(ctx, '#ab957c', 8, [[0, 0], [33, 0], [38, 3]]);
  line(ctx, '#ddc3a0', 2, [[5, -2], [29, -2]]);
  oval(ctx, '#ccb097', 0, 0, 5, 5);
  ctx.restore();
}

const courtyard = new THREE.Scene();
layer(courtyard, skyline, 0, 0.4);
const distantFigure = layer(courtyard, null, 1);
const face = layer(courtyard, null, 2);
const windowFrame = layer(courtyard, witnessWindow, 3, 1.4);

const hall = new THREE.Scene();
layer(hall, landing, 0, 0.7);
const door = layer(hall, null, 1, 0.7);

const captions = [
  [0.14, 0.93, 'YOU SAW', 'SAW'],
  [0.93, 1.78, 'HIM DRAG', 'DRAG'],
  [1.78, 3.04, 'SOMEONE INTO THE DARK.', 'DARK.'],
  [3.16, 4.07, 'THEN HE LOOKED', 'LOOKED'],
  [4.07, 4.63, 'STRAIGHT AT', 'STRAIGHT'],
  [4.63, 5.57, 'YOUR WINDOW.', 'WINDOW.'],
  [5.82, 6.55, 'NOW SOMEONE’S', 'SOMEONE’S'],
  [6.55, 7.13, 'KNOCKING.', 'KNOCKING.'],
  [8.05, 9.68, 'HE’S STILL OUTSIDE.', 'OUTSIDE.'],
  [10.08, 11.18, 'THAT KNOCK CAME', 'KNOCK'],
  [11.18, 12.62, 'FROM YOUR BEDROOM.', 'BEDROOM.'],
  [13.03, 13.79, 'THEN THE HANDLE', 'HANDLE'],
  [13.79, 14.56, 'TURNS.', 'TURNS.'],
  [15.0, 16.25, 'FROM THE OTHER SIDE.', 'OTHER'],
  [17.36, 18.22, 'YOU STEP BACK.', 'BACK.'],
  [18.78, 19.86, 'THE DOOR STOPS.', 'STOPS.'],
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
  const motion = sampleMotion(time);
  const lookingUp = motion.shot === 'closeup' || motion.shot === 'checkWindow';
  const inHall = motion.shot !== 'courtyard' && !lookingUp;
  const scene = inHall ? hall : courtyard;
  const { closeup, hallway, handle, doorway } = opening.cuts;
  let zoom = 1.04 + time * 0.024;
  let centerX = 360;
  let centerY = 640;
  switch (motion.shot) {
    case 'closeup':
      zoom = 2.68 + (time - closeup) * 0.086;
      centerX = 487;
      centerY = 828;
      break;
    case 'checkWindow':
      zoom = 1.49;
      centerX = 428;
      centerY = 750;
      break;
    case 'hallway':
      zoom = 1.06 + (time - hallway) * 0.025;
      break;
    case 'handle':
      zoom = 3.48 + (time - handle) * 0.035;
      centerX = 474;
      centerY = 620;
      break;
    case 'doorway':
      zoom = 1.32 + Math.min(time - doorway, 1.7) * 0.027 - motion.retreat * 0.27;
      centerX = 383 - motion.retreat * 18;
      centerY = 632 - Math.sin(Math.PI * motion.retreat) * 15;
      break;
  }
  distantFigure.visible = !lookingUp;
  face.visible = lookingUp;
  windowFrame.visible = motion.shot !== 'closeup';

  if (inHall) repaint(door, swingingDoor, motion.door);
  else if (lookingUp) repaint(face, closeFigure, motion.face);
  else repaint(distantFigure, walkingFigure, motion.walker);

  for (const plane of scene.children) {
    const parallax = plane.userData.shift;
    plane.scale.setScalar(zoom);
    plane.position.x = (360 - centerX) * zoom + Math.sin(time * 1.2) * parallax + (inHall ? motion.door.shake : 0);
    plane.position.y = (centerY - 640) * zoom + Math.sin(time * 1.4) * parallax;
  }
  if (lookingUp) face.position.x += 64 * zoom;
  renderer.render(scene, camera);
  drawTitles(time, inHall);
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
  return capture.toDataURL('image/jpeg', 0.95).split(',')[1];
};
renderFrame(0);
