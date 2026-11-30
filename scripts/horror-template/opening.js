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
      box(ctx, '#121f2b', x, y, 49, 49);
      box(ctx, '#263945', x + 3, y + 3, 43, 4);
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
    oval(ctx, '#ecd0b5', -24, -14, 11, 5);
    oval(ctx, '#ccb09b', 22, -17, 10, 4);
    oval(ctx, '#16181e', -24, -15, 3.8 - stare * 1.7, 4 - stare * 1.6);
    oval(ctx, '#16181e', 21, -18, 3.5 - stare * 1.5, 4 - stare * 1.6);
    oval(ctx, '#fff0d4', -25, -17, 1.4, 1.4);
    oval(ctx, '#fce4c5', 20, -19, 1.2, 1.2);
    shape(ctx, '#67504f', [[-2, -15], [-10, 12], [1, 19], [11, 12], [5, 5]]);
    shape(ctx, '#35232c', [[-20, 30], [-6, 31], [20, 23], [14, 35], [-2, 39], [-16, 36]]);
    line(ctx, '#b78c7a', 2, [[-17, 35], [-4, 39], [13, 34]]);
    if (stare > 0) {
      line(ctx, '#735755', 1.4, [[-43, -4], [-34, 3], [-19, 5]]);
      line(ctx, '#605052', 1.2, [[33, -6], [26, 4], [20, 7]]);
      line(ctx, '#8e6e60', 1.4, [[-17, 23], [-23, 30], [-23, 36]]);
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

function witnessAction(ctx, { collapse, local }) {
  const fall = collapse * 1.45;
  oval(ctx, '#131c25a8', 365, 960, 102, 12);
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
  ctx.font = 'bold 42px Consolas, monospace';
  ctx.fillStyle = '#e2c7a0';
  ctx.fillText('1', 564, 418);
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
  if (['call', 'callConnected', 'guardGateCall', 'warnCall', 'warnConnected', 'guardRinging'].includes(shot)) {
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
  const y = 172;
  overlay.save();
  overlay.globalAlpha = entrance * exit;
  box(overlay, '#131b23ee', x, y, 624, 128);
  box(overlay, '#e47861', x, y, 5, 128);
  box(overlay, '#412831', x + 17, y + 15, 85, 24);
  overlay.font = 'bold 16px Consolas, monospace';
  overlay.fillStyle = '#ffb9a2';
  overlay.fillText(`STEP 0${step.number}`, x + 25, y + 33);
  overlay.font = '36px Anton, sans-serif';
  overlay.fillStyle = '#fff0e2';
  overlay.fillText(step.title, x + 17, y + 79);
  overlay.font = '22px sans-serif';
  overlay.fillStyle = '#c9cecd';
  overlay.fillText(step.detail, x + 17, y + 109);
  box(overlay, '#e47861', x, y + 125, 624 * ((step.end - time) / (step.end - step.start)), 3);
  overlay.restore();
}

function drawSecurityFeed(time, cameraFeed, local) {
  overlay.save();
  overlay.globalAlpha = 0.32;
  for (let y = Math.floor(time * 52) % 8; y < height; y += 8) box(overlay, '#0f171c', 0, y, width, 1);
  overlay.restore();
  if (local < 0.18) {
    const scanY = 138 + local * 5100;
    box(overlay, '#b7b9ac22', 0, scanY, width, 17);
  }
  box(overlay, '#121d25e0', 48, 203, 222, 38);
  oval(overlay, Math.floor(time * 2) % 2 ? '#f2846e' : '#8b655f', 65, 222, 4, 4);
  overlay.font = 'bold 17px Consolas, monospace';
  overlay.fillStyle = '#e2ddd0';
  overlay.fillText(cameraFeed + '  LIVE', 77, 228);
  overlay.strokeStyle = '#cdd2c16b';
  overlay.lineWidth = 2;
  overlay.strokeRect(48, 253, 624, 684);
}

function drawTitles(time, outside, motion) {
  const { shot, local, snap, cameraFeed, hands, detail, recap } = motion;
  overlay.clearRect(0, 0, width, height);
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
    overlay.fillText('PART 2', 62, 120);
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
  if (hands && (shot === 'witness' || shot === 'crossing')) {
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
  if (cameraFeed && shot !== 'feedLost') drawSecurityFeed(time, cameraFeed, local);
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
  overlay.font = 'bold 22px Consolas, monospace';
  overlay.fillStyle = '#e5ddd3';
  overlay.fillText(clock + ' AM', 49, 99);
  box(overlay, '#ff8b67', 49, 72, 21, 3);

  if (countdown !== null || opening.part === 2) {
    if (countdown !== null) {
      box(overlay, '#161e25e8', 516, 64, 154, 89);
      overlay.font = 'bold 14px Consolas, monospace';
      overlay.fillStyle = '#c9cfcd';
      overlay.fillText('GUARD ETA', 535, 89);
      overlay.font = '36px Anton, sans-serif';
      overlay.fillStyle = countdown <= 10 ? '#ff8e72' : '#f1ded0';
      overlay.fillText(`00:${String(countdown).padStart(2, '0')}`, 535, 134);
    }
    overlay.font = 'bold 18px Consolas, monospace';
    overlay.fillStyle = '#ff9276';
    overlay.fillText(`PULSE  ${pulse}`, 49, 137);
    if (shot !== 'darkDoor') {
      const points = [];
      for (let x = 0; x <= 112; x += 2) {
        const beat = ((x / 72 + time * pulse / 60) % 1 + 1) % 1;
        const peak = Math.max(0, 1 - Math.abs(beat - 0.4) * 15) * 15;
        const dip = Math.max(0, 1 - Math.abs(beat - 0.49) * 13) * 8;
        points.push([171 + x, 131 - peak + dip]);
      }
      line(overlay, '#e28174', 1.5, points);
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
  overlay.font = '52px Anton, sans-serif';
  const words = captionText.split(' ');
  let x = (width - overlay.measureText(captionText).width) / 2;
  overlay.lineJoin = 'round';
  overlay.lineWidth = 8;
  overlay.strokeStyle = '#0a1018';
  for (const [index, word] of words.entries()) {
    overlay.strokeText(word, x, 1019);
    overlay.fillStyle = index === words.length - 1 ? '#ff9670' : '#fff3e4';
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
  windowFrame.visible = shot === 'witness' || shot === 'crossing' || shot === 'recapWitness';
  switch (shot) {
    case 'hook':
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
    case 'stepAway':
      if (detail) {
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
        if (shot === 'lobbyReturn' || shot === 'lobbyThreat' || shot === 'lobbyFace' || shot === 'killerPhone') {
          if (shot === 'lobbyReturn') {
            box(ctx, '#27343a', 450, 916, 19, 34);
            box(ctx, '#616e71', 462, 902, 4, 17);
            oval(ctx, '#d19875', 459, 925, 3, 3);
          } else {
            const withPhone = shot === 'killerPhone';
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
        const firstLook = opening.part !== 2 && time < 45;
        const jab = firstLook && hold >= 0.46 ? 0.94 : 0;
        zoom = (firstLook ? 2.96 : 2.56) + jab + hold * 0.15;
        centerY = 482;
      }
      repaint(stairActor, (ctx) => {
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
  thresholdShadow.visible = retreating || (opening.part !== 2 && scene === entry && time >= 42.87 && time < 45.14);
  if (thresholdShadow.visible) {
    repaint(thresholdShadow, (ctx) => {
      const shift = retreating ? 91 - Math.min(1, local / 1.1) * 204 : Math.min(1, (time - 42.87) / 0.72) * 115;
      box(ctx, '#9a795829', 181, 942, 350, 4);
      box(ctx, '#11171d', 214 + shift, 942, 51, 4);
      box(ctx, '#11171d', 284 + shift, 942, 38, 4);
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
