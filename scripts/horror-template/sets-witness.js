// THE WITNESS's places for the story engine (copied from opening.js 2026-12-03 so users get fresh Witness episodes;
// opening.js keeps its own copies for the finished series). The villain comes from the action library.
import { box, darkness, glow, gradient, hand, hash, line, oval, shape, width, height } from './paint.js';

const TOWER_YOURS = [4, 3];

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

function outdoorLight(ctx) {
  shape(ctx, '#bb99761c', [[349, 576], [384, 576], [502, 988], [223, 988]]);
  glow(ctx, 367, 655, 290, '#c8a37830');
  line(ctx, '#15212a', 5, [[365, 578], [365, 882]]);
  box(ctx, '#bca187', 351, 575, 32, 7);
  box(ctx, '#efd4ab', 354, 580, 25, 4);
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

function towerFloors() {
  const rows = [];
  for (let floor = 12; floor >= 1; floor--) rows.push([floor, 110 + (12 - floor) * 74]);
  return rows;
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

function courtyardWindow(ctx, { t = 0 } = {}) {
  // from your window at 1 AM: the block across the yard, the lamp, your hands on the glass
  skyline(ctx);
  outdoorLight(ctx);
  witnessWindow(ctx);
  for (let i = 0; i < 40; i++) { const x = hash(i) * 720; const y = (hash(i + 40) * 1280 + t * 700) % 1280; line(ctx, 'rgba(180, 210, 230, 0.25)', 1.4, [[x, y], [x - 6, y + 18]]); }
  hand(ctx, 85 + Math.sin(t * 2.4) * 6, 1120, 0.95, 0.32);
  hand(ctx, 639 + Math.sin(t * 2.4) * 6, 1146, 0.98, -0.28, true);
}

function towerBlock(ctx) {
  tower(ctx);
}

function lobbyCam(ctx) {
  lobby(ctx);
}

function stairCam(ctx, { floor = 1 } = {}) {
  stairs(ctx);
  ctx.font = 'bold 42px Consolas, monospace';
  ctx.fillStyle = floor >= 4 ? '#ff5a4a' : '#e2c7a0';
  ctx.fillText(String(floor), 564, 418);
}

function frontDoor(ctx, { t = 0 } = {}) {
  frontEntry(ctx);
}

function peephole(ctx) {
  // the view through your peephole: the landing, bent by the lens, black all round
  stairs(ctx);
  darkness(ctx, 360, 600, 230, 320, '#030406');
}

export const WITNESS_SETS = {
  courtyardWindow: { story: 'window-witness', paint: courtyardWindow },
  towerBlock: { story: 'window-witness', paint: towerBlock },
  lobbyCam: { story: 'window-witness', paint: lobbyCam },
  stairCam: { story: 'window-witness', paint: stairCam },
  frontDoor: { story: 'window-witness', paint: frontDoor },
  peephole: { story: 'window-witness', paint: peephole },
};
