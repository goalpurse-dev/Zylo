// CITY RUNNER (owner 2026-12-09, round 5): a third-person endless runner on a colourful city street, our own design.
// Three rail lanes, parked and oncoming trains, low barriers (jump), high barriers (slide), coin rows, lane switches.
// Our own runner "Zip" (orange hoodie, teal headphones, yellow backpack). The street repeats every P units and the
// runner covers exactly P in 60 s, so frame 0 and frame 60 s are the same picture.
//   cityLoop(renderer) -> { scene, camera, update(t), draw(), blur, info }   (scenes.js: city)
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { W, H, LOOP, rng, postFX } from "./vox.js";

const TAU = Math.PI * 2;
const S = 15, P = S * LOOP; // run speed (units/s) and the street's period
const LANES = [-2.6, 0, 2.6];
const VT = 11; // oncoming train speed
const pmod = (a, n) => ((a % n) + n) % n;
const wrapC = (a, n) => pmod(a + n / 2, n) - n / 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

// ------------------------------------------------------------------ textures (drawn here)
function ctex(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function speckle(g, w, h, cols, n, seed, size = 1) { const r = rng(seed); for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), size, size); } }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

const PALS = [
  { wall: "#f27a6b", trim: "#fff4e6", brick: true, shop: "#2e7dd1", awn: "#ffd23f", word: "CAFE" },
  { wall: "#ffcf5c", trim: "#ffffff", shop: "#e2453c", awn: "#e2453c", word: "PIZZA" },
  { wall: "#7fd3c4", trim: "#ffffff", shop: "#ff8a3d", awn: "#ff8a3d", word: "BOOKS" },
  { wall: "#9b8cf2", trim: "#f6f1ff", shop: "#ffd23f", awn: "#3cc47c", word: "GAMES" },
  { wall: "#f4a6c8", trim: "#ffffff", brick: true, shop: "#3cc47c", awn: "#ffffff", word: "FLOWERS" },
  { wall: "#6fb7ff", trim: "#eaf6ff", shop: "#ff5f7e", awn: "#ff5f7e", word: "NOODLES" },
  { wall: "#ffa25c", trim: "#fff7ea", brick: true, shop: "#6a5cff", awn: "#ffd23f", word: "BAKERY" },
  { wall: "#c9e86b", trim: "#ffffff", shop: "#2bb0c9", awn: "#2bb0c9", word: "SHOES" },
];
// a facade tile = 4 x 4 units: 2 x 2 windows
function facadeTex(p, seed) {
  return ctex(128, 128, (g, w, h) => {
    g.fillStyle = p.wall; g.fillRect(0, 0, w, h);
    if (p.brick) {
      g.fillStyle = "rgba(0,0,0,0.10)";
      for (let y = 0; y < h; y += 8) { g.fillRect(0, y, w, 1); for (let x = (y / 8) % 2 ? 0 : 8; x < w; x += 16) g.fillRect(x, y, 1, 8); }
    }
    speckle(g, w, h, ["rgba(255,255,255,0.10)", "rgba(0,0,0,0.07)"], 500, seed);
    const r = rng(seed + 1);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * 64 + 14, y = j * 64 + 10, ww = 36, hh = 42;
      g.fillStyle = "rgba(0,0,0,0.18)"; g.fillRect(x - 3, y - 3, ww + 6, hh + 9); // reveal shadow
      g.fillStyle = p.trim; g.fillRect(x - 4, y - 4, ww + 8, hh + 8);
      g.fillRect(x - 7, y + hh + 3, ww + 14, 5); // sill
      const lit = r() < 0.25;
      const gr = g.createLinearGradient(x, y, x + ww, y + hh);
      if (lit) { gr.addColorStop(0, "#ffe9b0"); gr.addColorStop(1, "#f0b65a"); } else { gr.addColorStop(0, "#bfe6ff"); gr.addColorStop(0.5, "#5d9fd6"); gr.addColorStop(1, "#2f5f94"); }
      g.fillStyle = gr; g.fillRect(x, y, ww, hh);
      g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.moveTo(x + 6, y + hh); g.lineTo(x + 16, y); g.lineTo(x + 22, y); g.lineTo(x + 12, y + hh); g.fill();
      g.fillStyle = p.trim; g.fillRect(x + ww / 2 - 1.5, y, 3, hh); g.fillRect(x, y + hh * 0.45, ww, 3);
      if (r() < 0.3) { g.fillStyle = r() < 0.5 ? "#3cc47c" : "#ff5f7e"; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x - 2 + k * 9, y + hh + 1, 4, 0, TAU); g.fill(); } }
    }
  });
}
// a shopfront tile = 8 units wide x 3.5 tall
function shopTex(p, seed) {
  return ctex(512, 224, (g, w, h) => {
    g.fillStyle = p.shop; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ["rgba(255,255,255,0.08)", "rgba(0,0,0,0.08)"], 900, seed);
    // sign band
    g.fillStyle = "#ffffff"; rrect(g, 40, 10, 432, 46, 10); g.fill();
    g.fillStyle = p.shop; g.font = "bold 38px Arial Black, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.word, 256, 35);
    // windows with shelves inside
    for (const [x0, x1] of [[24, 236], [330, 488]]) {
      const gr = g.createLinearGradient(0, 70, 0, 210); gr.addColorStop(0, "#ffe7b8"); gr.addColorStop(1, "#c98b4a");
      g.fillStyle = "#ffffff"; g.fillRect(x0 - 6, 64, x1 - x0 + 12, 152);
      g.fillStyle = gr; g.fillRect(x0, 70, x1 - x0, 140);
      const r = rng(seed + x0);
      for (let row = 0; row < 3; row++) { g.fillStyle = "#8a5a36"; g.fillRect(x0, 104 + row * 38, x1 - x0, 4); for (let x = x0 + 6; x < x1 - 14; x += 14 + r() * 10) { g.fillStyle = ["#e2453c", "#3cc47c", "#2e7dd1", "#ffd23f", "#ff8a3d", "#9b8cf2"][Math.floor(r() * 6)]; g.fillRect(x, 104 + row * 38 - 12 - r() * 12, 9, 24); } }
      g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.moveTo(x0 + 20, 210); g.lineTo(x0 + 70, 70); g.lineTo(x0 + 95, 70); g.lineTo(x0 + 45, 210); g.fill();
    }
    // door
    g.fillStyle = "#ffffff"; g.fillRect(250, 62, 68, 162); g.fillStyle = "#3b2b25"; g.fillRect(256, 68, 56, 156);
    g.fillStyle = "#9fd3ff"; g.fillRect(262, 76, 44, 70); g.fillStyle = "#ffd23f"; g.fillRect(300, 150, 6, 14);
  });
}
const awningTex = (p) => ctex(64, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#ffffff" : p.awn; g.fillRect(i * 8, 0, 8, h); } g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, h - 10, w, 10); });

function trackTex() { // one lane: 2.6 wide x 2 long; gravel + one sleeper
  return ctex(128, 96, (g, w, h) => {
    g.fillStyle = "#8d8179"; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ["#6f655e", "#a59a90", "#7d726b", "#b8ada2", "#5e554f"], 2600, 11, 2);
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(12, 36, 104, 26);
    g.fillStyle = "#8a5a36"; g.fillRect(12, 32, 104, 26);
    g.fillStyle = "#a06c41"; g.fillRect(12, 32, 104, 5);
    speckle(g, 104, 26, ["rgba(0,0,0,0.18)", "rgba(255,255,255,0.08)"], 120, 12, 1);
    g.fillStyle = "#4b4b52"; g.fillRect(28, 34, 10, 22); g.fillRect(90, 34, 10, 22); // tie plates
  });
}
const sidewalkTex = () => ctex(128, 128, (g, w, h) => {
  g.fillStyle = "#d9d4cc"; g.fillRect(0, 0, w, h);
  speckle(g, w, h, ["#cfc9c0", "#e6e1da", "#c4bdb3"], 1800, 21, 2);
  g.fillStyle = "#b5aea4"; for (let i = 0; i <= 2; i++) { g.fillRect(i * 64 - 1, 0, 2, h); g.fillRect(0, i * 64 - 1, w, 2); }
});
const stripeTex = (a, b) => ctex(128, 32, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; for (let x = -32; x < w + 32; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, 0); g.lineTo(x + 32, 0); g.lineTo(x + 16, h); g.fill(); } g.strokeStyle = "rgba(0,0,0,0.3)"; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2); }, { repeat: false });
function trainSideTex(col, stripe) { // 13 x 2.9 units
  return ctex(512, 128, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    const sh = g.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, "rgba(255,255,255,0.18)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,0.22)");
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    g.fillStyle = stripe; g.fillRect(0, 86, w, 10); g.fillStyle = "#ffffff"; g.fillRect(0, 98, w, 4);
    for (let i = 0; i < 6; i++) {
      const x = 22 + i * 80; if (i === 3) continue;
      g.fillStyle = "#20252e"; rrect(g, x, 20, 58, 50, 8); g.fill();
      const gr = g.createLinearGradient(x, 20, x + 58, 70); gr.addColorStop(0, "#9fd8ff"); gr.addColorStop(1, "#33557a");
      g.fillStyle = gr; rrect(g, x + 4, 24, 50, 42, 6); g.fill();
      g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(x + 10, 26, 6, 38);
    }
    g.fillStyle = "#2a2f38"; g.fillRect(262, 14, 46, 104); g.fillStyle = "#7fb6e0"; g.fillRect(268, 22, 15, 50); g.fillRect(288, 22, 15, 50);
    g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h);
    for (let x = 0; x < w; x += 32) { g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x + 8, 116, 2, 2); }
  }, { repeat: false });
}
function trainFrontTex(col, stripe) { // 2.3 x 2.9
  return ctex(128, 160, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    g.fillStyle = "#1d222b"; rrect(g, 10, 14, 108, 62, 12); g.fill();
    const gr = g.createLinearGradient(0, 14, 0, 76); gr.addColorStop(0, "#a8dcff"); gr.addColorStop(1, "#2c4d70");
    g.fillStyle = gr; rrect(g, 14, 18, 100, 54, 10); g.fill();
    g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(24, 22, 10, 46);
    g.fillStyle = stripe; g.fillRect(0, 104, w, 14);
    g.fillStyle = "#fff8d0"; g.beginPath(); g.arc(26, 128, 9, 0, TAU); g.arc(102, 128, 9, 0, TAU); g.fill();
    g.fillStyle = "#30343c"; g.fillRect(40, 140, 48, 14);
  }, { repeat: false });
}

// ------------------------------------------------------------------ geometry helpers
const M = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
class Bucket {
  constructor() { this.m = new Map(); }
  add(mat, geo, mtx) { const g = (geo.index ? geo.toNonIndexed() : geo.clone()); if (mtx) g.applyMatrix4(mtx); if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); }
  build(group, { cast = true } = {}) {
    for (const [mat, gs] of this.m) {
      for (let i = 0; i < gs.length; i += 4000) {
        const g = mergeGeometries(gs.slice(i, i + 4000)); const m = new THREE.Mesh(g, mat);
        m.castShadow = cast && !mat.userData.noCast; m.receiveShadow = true; group.add(m);
      }
    }
  }
}
/** a box whose texture repeats every `tile` units on its faces (u along its long side, v up) */
function tiledBox(wx, hy, wz, tile = 4, tileV = tile) {
  const g = new THREE.BoxGeometry(wx, hy, wz), uv = g.attributes.uv;
  const sizes = [[wz, hy], [wz, hy], [wx, wz], [wx, wz], [wx, hy], [wx, hy]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * sizes[f][0] / tile, uv.getY(i) * sizes[f][1] / tileV); }
  return g;
}
function canopyGeo(seed) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.IcosahedronGeometry(0.9 + r() * 0.5, 1), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (1 + (r() - 0.5) * 0.25), p.getY(k) * (0.85 + (r() - 0.5) * 0.2), p.getZ(k) * (1 + (r() - 0.5) * 0.25));
    g.translate((r() - 0.5) * 1.2, (r() - 0.5) * 0.6 + (i === 3 ? 0.7 : 0), (r() - 0.5) * 1.2); g.computeVertexNormals(); parts.push(g);
  }
  return mergeGeometries(parts);
}

// ------------------------------------------------------------------ the plan: the runner's moves and what is on the track
function plan() {
  const r = rng(20261209);
  const ev = [], obst = []; // ev: {s, type, a, b} ; obst: {lane, s0, s1, kind}
  let lane = 1, s = 46;
  const blockedUntil = [-1, -1, -1];
  while (s < P - 90) {
    const x = r();
    const nbrs = [lane - 1, lane + 1].filter((l) => l >= 0 && l < 3 && blockedUntil[l] < s - 4);
    if (x < 0.36 && nbrs.length) {
      const to = nbrs[Math.floor(r() * nbrs.length)];
      ev.push({ s, type: "switch", a: lane, b: to });
      const len = 13 * (1 + Math.floor(r() * 3)) + 0.8 * 2;
      obst.push({ lane, s0: s + 7, s1: s + 7 + len, kind: "train", cars: Math.round((len - 1.6) / 13) });
      blockedUntil[lane] = s + 7 + len; lane = to;
    } else if (x < 0.62) { ev.push({ s, type: "jump", a: lane }); obst.push({ lane, s0: s - 0.2, s1: s + 0.2, kind: "low" }); }
    else if (x < 0.84) { ev.push({ s, type: "slide", a: lane }); obst.push({ lane, s0: s - 0.2, s1: s + 0.2, kind: "high" }); }
    else if (nbrs.length) { const to = nbrs[Math.floor(r() * nbrs.length)]; ev.push({ s, type: "switch", a: lane, b: to }); lane = to; }
    s += S * (0.7 + r() * 0.55);
  }
  while (lane !== 1) { const to = lane < 1 ? lane + 1 : lane - 1; while (blockedUntil[to] > s - 4) s += 5; ev.push({ s, type: "switch", a: lane, b: to }); lane = to; s += 14; }
  const xs = new Float32Array(P + 1); // the runner's x at each unit of s
  let cur = LANES[1], li = 0;
  const sw = ev.filter((e) => e.type === "switch");
  for (let i = 0; i <= P; i++) {
    let x = LANES[1];
    for (const e of sw) { if (i >= e.s + 3) x = LANES[e.b]; else if (i > e.s - 3) { x = LANES[e.a] + (LANES[e.b] - LANES[e.a]) * smooth((i - e.s + 3) / 6); break; } else break; }
    xs[i] = x;
  }
  void cur; void li;
  return { ev, obst, xs };
}

export function cityLoop(renderer) {
  const { ev, obst, xs } = plan();
  const xAt = (s) => { s = pmod(s, P); const i = Math.floor(s), f = s - i; return xs[i] + (xs[Math.min(P, i + 1)] - xs[i]) * f; };
  const jumps = ev.filter((e) => e.type === "jump"), slides = ev.filter((e) => e.type === "slide");
  const JL = 5.4, SL0 = 5, SL1 = 3;
  const poseAt = (s) => {
    s = pmod(s, P);
    for (const j of jumps) { const u = (s - (j.s - JL)) / (2 * JL); if (u >= 0 && u <= 1) return { y: 2.1 * 4 * u * (1 - u), mode: "jump", u }; }
    for (const q of slides) { const u = (s - (q.s - SL0)) / (SL0 + SL1); if (u >= 0 && u <= 1) return { y: 0, mode: "slide", u }; }
    return { y: 0, mode: "run", u: 0 };
  };

  // oncoming trains: in lanes the runner is not in while it passes, and clear of parked things
  const r = rng(77), oncoming = [];
  const freeOf = (lane, a, b) => !obst.some((o) => o.lane === lane && o.s1 > a && o.s0 < b);
  for (let k = 0; k < 600 && oncoming.length < 10; k++) {
    const tc = 4 + r() * 52, sc = S * tc, lane = Math.floor(r() * 3), cars = 2 + Math.floor(r() * 2), len = cars * 13 + (cars - 1) * 0.8;
    const by = S * len / (S + VT);
    let ok = sc > 60 && sc < P - 120 && freeOf(lane, sc - 6, sc + 60 + len);
    for (let s = sc - 8; ok && s < sc + by + 8; s += 1) if (Math.abs(xAt(s) - LANES[lane]) < 2.3) ok = false;
    if (ok && oncoming.every((o) => o.lane !== lane || Math.abs(o.tc - tc) > 7)) { oncoming.push({ tc, lane, cars, len }); obst.push({ lane, s0: sc - 6, s1: sc + 60 + len, kind: "reserved" }); }
  }
  // fillers in the other lanes: parked trains and barriers, never where the runner goes
  const runnerIn = (lane, a, b) => { for (let s = a; s < b; s += 1) if (Math.abs(xAt(s) - LANES[lane]) < 2.4) return true; return false; };
  for (let s = 30; s < P - 50; s += 9) for (let lane = 0; lane < 3; lane++) {
    const x = r();
    if (x < 0.2) {
      const cars = 1 + Math.floor(r() * 3), len = cars * 13 + (cars - 1) * 0.8;
      if (s + len < P - 30 && freeOf(lane, s - 6, s + len + 6) && !runnerIn(lane, s - 4, s + len + 4)) obst.push({ lane, s0: s, s1: s + len, kind: "train", cars });
    } else if (x < 0.3) {
      if (freeOf(lane, s - 4, s + 4) && !runnerIn(lane, s - 3, s + 3)) obst.push({ lane, s0: s - 0.2, s1: s + 0.2, kind: r() < 0.5 ? "low" : "high" });
    }
  }

  // ---------------------------------------------------------------- scene
  const scene = new THREE.Scene();
  scene.background = ctex(8, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#3d8bff"); gr.addColorStop(0.45, "#86c3ff"); gr.addColorStop(0.75, "#cfe7ff"); gr.addColorStop(1, "#ffe3c4"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { repeat: false });
  scene.fog = new THREE.Fog("#d4e6ff", 70, 230);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  scene.add(new THREE.HemisphereLight(0xd8ecff, 0xb89a7a, 1.05));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.7);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 40, bottom: -40, near: 1, far: 160 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const sunDir = new THREE.Vector3(0.62, 1, 0.38).normalize();

  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });
  const mats = {
    track: std({ map: trackTex() }),
    walk: std({ map: sidewalkTex() }),
    curb: std({ color: "#b9b2a8" }),
    rail: std({ color: "#c9ced8", metalness: 0.85, roughness: 0.28 }),
    railBase: std({ color: "#5a4a40" }),
    pole: std({ color: "#2f5d50", roughness: 0.5, metalness: 0.4 }),
    bulb: std({ color: "#fff6d0", emissive: new THREE.Color("#fff1c0"), emissiveIntensity: 1.6 }),
    trunk: std({ color: "#7a5232" }),
    leafA: std({ color: "#4cb848", flatShading: true }), leafB: std({ color: "#2f9a4a", flatShading: true }), leafC: std({ color: "#7fd03f", flatShading: true }),
    planter: std({ color: "#c9734a" }), soil: std({ color: "#5a3a24" }),
    red: std({ color: "#e2453c", roughness: 0.45 }), white: std({ color: "#ffffff", roughness: 0.6 }), dark: std({ color: "#2a2d33", roughness: 0.7 }),
    concrete: std({ color: "#cfc8bd" }), concreteDark: std({ color: "#a69e93" }),
    lowBoard: std({ map: stripeTex("#ffffff", "#e2453c") }), highBoard: std({ map: stripeTex("#202226", "#ffd23f") }),
    tile: std({ map: ctex(64, 64, (g) => { g.fillStyle = "#eef2f5"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#c3ccd4"; for (let i = 0; i < 4; i++) { g.fillRect(i * 16, 0, 1, 64); g.fillRect(0, i * 16, 64, 1); } g.fillStyle = "#3aa6b9"; g.fillRect(0, 40, 64, 8); }) }),
    lightStrip: std({ color: "#ffffff", emissive: new THREE.Color("#fff6e0"), emissiveIntensity: 2.2 }),
    glass: std({ color: "#9fd3ff", roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.55 }),
    roofTop: std({ color: "#8c8f96" }),
    bridge: std({ map: stripeTex("#3cc47c", "#2ea866") }),
    signA: std({ map: ctex(256, 128, (g, w, h) => { g.fillStyle = "#ff5f7e"; rrect(g, 0, 0, w, h, 18); g.fill(); g.fillStyle = "#fff"; g.font = "bold 54px Arial Black, Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("RUN!", w / 2, h / 2 + 2); }, { repeat: false }), emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.25 }),
    signB: std({ map: ctex(256, 128, (g, w, h) => { g.fillStyle = "#2e7dd1"; rrect(g, 0, 0, w, h, 18); g.fill(); g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(64, 64, 34, 0, TAU); g.fill(); g.fillStyle = "#fff"; g.font = "bold 46px Arial Black, Arial"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("CITY", 112, 66); }, { repeat: false }), emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.25 }),
  };
  mats.bulb.userData.noCast = true; mats.lightStrip.userData.noCast = true; mats.glass.userData.noCast = true;
  const palMats = PALS.map((p, i) => ({ face: std({ map: facadeTex(p, 100 + i) }), shop: std({ map: shopTex(p, 200 + i) }), awn: std({ map: awningTex(p) }), roof: std({ color: new THREE.Color(p.wall).multiplyScalar(0.7) }) }));
  palMats.forEach((m) => { m.shop.map.wrapT = THREE.ClampToEdgeWrapping; });

  const tile = new THREE.Group(), bk = new Bucket();
  // ground: track bed per lane, gravel outside, sidewalks, curbs, rails
  const lanePlane = new THREE.PlaneGeometry(2.6, P); lanePlane.rotateX(-Math.PI / 2);
  { const uv = lanePlane.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * P / 2); }
  for (const x of LANES) bk.add(mats.track, lanePlane, M(x, 0, -P / 2));
  const walk = new THREE.PlaneGeometry(4.8, P); walk.rotateX(-Math.PI / 2);
  { const uv = walk.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.8 / 4, uv.getY(i) * P / 4); }
  for (const sd of [-1, 1]) {
    bk.add(mats.walk, walk, M(sd * 6.3, 0.28, -P / 2));
    bk.add(mats.curb, new THREE.BoxGeometry(0.3, 0.32, P), M(sd * 4.05, 0.14, -P / 2));
    const edge = new THREE.PlaneGeometry(0.2, P); edge.rotateX(-Math.PI / 2);
    bk.add(mats.track, edge, M(sd * 3.98, 0.001, -P / 2));
  }
  for (const x of LANES) for (const d of [-0.72, 0.72]) { bk.add(mats.rail, new THREE.BoxGeometry(0.1, 0.12, P), M(x + d, 0.12, -P / 2)); bk.add(mats.railBase, new THREE.BoxGeometry(0.2, 0.05, P), M(x + d, 0.04, -P / 2)); }

  // overhead pieces (bridges, station canopies, tunnels): close passes
  const r2 = rng(4242), over = [];
  for (let s = 90; s < P - 80;) { const kind = ["bridge", "canopy", "tunnel", "bridge"][Math.floor(r2() * 4)]; const len = kind === "bridge" ? 3.2 : kind === "canopy" ? 34 : 42; over.push({ kind, s, len }); s += len + 70 + r2() * 70; }
  const inTunnel = (s) => over.some((o) => o.kind === "tunnel" && s > o.s - 2 && s < o.s + o.len + 2);
  for (const o of over) {
    const z0 = -o.s, zc = -(o.s + o.len / 2);
    if (o.kind === "bridge") {
      bk.add(mats.bridge, tiledBox(18, 0.7, o.len, 4, 1), M(0, 6.4, zc));
      for (const sd of [-1, 1]) { bk.add(mats.concrete, new THREE.BoxGeometry(0.7, 6.1, 0.7), M(sd * 4.6, 3.05, zc)); bk.add(mats.white, new THREE.BoxGeometry(18, 0.12, 0.08), M(0, 7.6, zc + sd * (o.len / 2 - 0.1))); }
      for (let x = -8.5; x <= 8.5; x += 0.8) for (const sd of [-1, 1]) bk.add(mats.white, new THREE.BoxGeometry(0.06, 0.8, 0.06), M(x, 7.15, zc + sd * (o.len / 2 - 0.1)));
      bk.add(r2() < 0.5 ? mats.signA : mats.signB, new THREE.PlaneGeometry(3.4, 1.7), M(0, 5.25, z0 + 0.02));
    } else if (o.kind === "canopy") {
      bk.add(mats.roofTop, new THREE.BoxGeometry(11.5, 0.35, o.len), M(0, 6.3, zc));
      bk.add(palMats[Math.floor(r2() * 8)].roof, new THREE.BoxGeometry(11.7, 0.5, o.len + 0.4), M(0, 6.7, zc));
      for (let z = 0; z <= o.len; z += 5.6) for (const sd of [-1, 1]) bk.add(mats.pole, new THREE.CylinderGeometry(0.16, 0.16, 6.2, 10), M(sd * 4.5, 3.1, z0 - z));
      for (let z = 1; z < o.len; z += 2.8) for (const x of LANES) bk.add(mats.lightStrip, new THREE.BoxGeometry(1.6, 0.06, 0.25), M(x, 6.1, z0 - z));
    } else {
      for (const sd of [-1, 1]) { bk.add(mats.tile, tiledBox(4.6, 6.2, o.len, 2), M(sd * 6.4, 3.1, zc)); for (let z = 1; z < o.len; z += 2.2) bk.add(mats.lightStrip, new THREE.BoxGeometry(0.1, 0.18, 1.4), M(sd * 4.08, 4.6, z0 - z)); }
      bk.add(mats.concreteDark, new THREE.BoxGeometry(17.6, 1.2, o.len), M(0, 6.8, zc));
      for (let z = 1.5; z < o.len; z += 3) bk.add(mats.lightStrip, new THREE.BoxGeometry(6.5, 0.08, 0.3), M(0, 6.18, z0 - z));
      for (const zz of [z0, z0 - o.len]) { bk.add(mats.concrete, new THREE.BoxGeometry(17.8, 1.4, 0.6), M(0, 7.2, zz)); for (const sd of [-1, 1]) bk.add(mats.concrete, new THREE.BoxGeometry(0.8, 6.4, 0.6), M(sd * 4.3, 3.2, zz)); }
      bk.add(mats.signB, new THREE.PlaneGeometry(3.4, 1.7), M(0, 8.6, z0 + 0.32));
    }
  }

  // buildings, shops, awnings, both sides, exactly filling P
  for (const sd of [-1, 1]) {
    const rb = rng(sd > 0 ? 9 : 10);
    let s = 0;
    while (s < P - 0.5) {
      let w = 5 + Math.floor(rb() * 4) * 2; if (P - s - w < 5) w = P - s;
      const pi = Math.floor(rb() * PALS.length), pm2 = palMats[pi];
      const h = 8 + Math.floor(rb() * 7) * 3, d = 8, xc = sd * (8.7 + d / 2), zc = -(s + w / 2);
      const tunnel = inTunnel(s + w / 2);
      bk.add(pm2.face, tiledBox(d, h - 3.5, w - 0.3, 4), M(xc, 3.5 + (h - 3.5) / 2, zc));
      bk.add(pm2.roof, new THREE.BoxGeometry(d + 0.3, 0.5, w), M(xc, h + 0.25, zc));
      bk.add(pm2.roof, new THREE.BoxGeometry(d + 0.5, 0.25, w + 0.1), M(xc, 3.55, zc));
      if (!tunnel) {
        const shop = tiledBox(0.6, 3.5, w - 0.4, 8, 3.5);
        bk.add(pm2.shop, shop, M(sd * 8.95, 1.75, zc));
        const aw = tiledBox(1.6, 0.12, w - 1, 1, 1);
        bk.add(pm2.awn, aw, M(sd * 8.1, 3.15, zc, 0, 0, sd * 0.32));
      }
      // rooftop bits
      if (rb() < 0.5) bk.add(mats.roofTop, new THREE.BoxGeometry(2, 1.2, 2), M(xc + sd * (rb() * 2 - 1), h + 1.1, zc + (rb() - 0.5) * (w - 3)));
      if (rb() < 0.25) { bk.add(mats.trunk, new THREE.CylinderGeometry(1, 1, 2.2, 12), M(xc, h + 2.4, zc)); bk.add(mats.dark, new THREE.ConeGeometry(1.1, 0.8, 12), M(xc, h + 3.9, zc)); }
      s += w;
    }
  }

  // street furniture: lamps, trees, planters, hydrants, benches
  const canopies = [canopyGeo(1), canopyGeo(2), canopyGeo(3)], leafMats = [mats.leafA, mats.leafB, mats.leafC];
  const rf = rng(55), flowerMats = ["#ff5f7e", "#ffd23f", "#ffffff", "#9b8cf2"].map((c) => std({ color: c }));
  for (const sd of [-1, 1]) {
    for (let s = 4; s < P - 2; s += 18) {
      if (inTunnel(s)) continue;
      const z = -s;
      bk.add(mats.pole, new THREE.CylinderGeometry(0.09, 0.13, 5.6, 10), M(sd * 4.7, 3.08, z));
      bk.add(mats.pole, new THREE.BoxGeometry(1.4, 0.1, 0.1), M(sd * 4.1, 5.8, z));
      bk.add(mats.pole, new THREE.BoxGeometry(0.6, 0.18, 0.36), M(sd * 3.45, 5.72, z));
      bk.add(mats.bulb, new THREE.BoxGeometry(0.5, 0.05, 0.28), M(sd * 3.45, 5.61, z));
      bk.add(mats.pole, new THREE.BoxGeometry(0.4, 0.5, 0.4), M(sd * 4.7, 0.53, z));
    }
    for (let s = 12; s < P - 4; s += 7 + rf() * 6) {
      if (inTunnel(s)) continue;
      const z = -s, k = rf();
      if (k < 0.55) {
        const ci = Math.floor(rf() * 3), sc = 0.9 + rf() * 0.4;
        bk.add(mats.planter, new THREE.BoxGeometry(1.3, 0.5, 1.3), M(sd * 5.6, 0.53, z));
        bk.add(mats.soil, new THREE.BoxGeometry(1.1, 0.05, 1.1), M(sd * 5.6, 0.79, z));
        bk.add(mats.trunk, new THREE.CylinderGeometry(0.12, 0.18, 2.6, 8), M(sd * 5.6, 2.0, z));
        bk.add(leafMats[ci], canopies[ci], M(sd * 5.6, 3.7, z, rf() * TAU, 0, 0, sc));
      } else if (k < 0.7) {
        bk.add(mats.red, new THREE.CylinderGeometry(0.16, 0.2, 0.6, 10), M(sd * 4.6, 0.58, z)); bk.add(mats.red, new THREE.SphereGeometry(0.17, 10, 8), M(sd * 4.6, 0.9, z));
      } else if (k < 0.85) {
        bk.add(mats.trunk, new THREE.BoxGeometry(0.5, 0.08, 1.8), M(sd * 7.6, 0.75, z)); bk.add(mats.trunk, new THREE.BoxGeometry(0.08, 0.5, 1.8), M(sd * 7.85, 1.05, z));
        for (const dz of [-0.75, 0.75]) bk.add(mats.dark, new THREE.BoxGeometry(0.5, 0.45, 0.08), M(sd * 7.6, 0.5, z + dz));
      } else {
        bk.add(mats.planter, new THREE.BoxGeometry(0.9, 0.45, 2.2), M(sd * 7.7, 0.5, z));
        for (let i = 0; i < 7; i++) bk.add(flowerMats[i % 4], new THREE.SphereGeometry(0.17, 8, 6), M(sd * 7.7 + (rf() - 0.5) * 0.5, 0.8, z + (i - 3) * 0.3));
      }
    }
  }

  // parked trains and barriers
  const TRAIN_COLS = [["#e2453c", "#ffd23f"], ["#2bb0c9", "#ffffff"], ["#ffd23f", "#2e7dd1"], ["#6a5cff", "#ff8a3d"], ["#3cc47c", "#ffffff"]];
  const trainMats = TRAIN_COLS.map(([c, st]) => ({ side: std({ map: trainSideTex(c, st), roughness: 0.4, metalness: 0.2 }), front: std({ map: trainFrontTex(c, st), roughness: 0.4, metalness: 0.2 }), roof: std({ color: new THREE.Color(c).multiplyScalar(0.75), roughness: 0.5 }) }));
  const sidePlane = new THREE.PlaneGeometry(13, 2.9), endPlane = new THREE.PlaneGeometry(2.3, 2.9);
  /** one car into a bucket, centred at (x, zc) */
  const addCar = (b, tm, x, zc) => {
    b.add(tm.side, sidePlane, M(x + 1.15, 1.95, zc, Math.PI / 2)); b.add(tm.side, sidePlane, M(x - 1.15, 1.95, zc, -Math.PI / 2));
    b.add(tm.front, endPlane, M(x, 1.95, zc - 6.5, Math.PI)); b.add(tm.front, endPlane, M(x, 1.95, zc + 6.5, 0));
    b.add(tm.roof, new RoundedBoxGeometry(2.3, 0.4, 13, 2, 0.15), M(x, 3.35, zc));
    b.add(mats.roofTop, new THREE.BoxGeometry(1.2, 0.25, 3), M(x, 3.65, zc + 3));
    b.add(mats.dark, new THREE.BoxGeometry(1.9, 0.45, 12), M(x, 0.42, zc));
    for (const dz of [-4.6, -3.4, 3.4, 4.6]) for (const dx of [-0.72, 0.72]) b.add(mats.dark, new THREE.CylinderGeometry(0.32, 0.32, 0.14, 14), M(x + dx, 0.36, zc + dz, 0, 0, Math.PI / 2));
  };
  const rt = rng(91);
  for (const o of obst) {
    const x = LANES[o.lane];
    if (o.kind === "train") { const tm = trainMats[Math.floor(rt() * trainMats.length)]; for (let c = 0; c < o.cars; c++) addCar(bk, tm, x, -(o.s0 + 6.5 + c * 13.8)); }
    else if (o.kind === "low") {
      for (const dx of [-1.05, 1.05]) { bk.add(mats.white, new THREE.BoxGeometry(0.12, 1.05, 0.12), M(x + dx, 0.53, -o.s0)); bk.add(mats.dark, new THREE.BoxGeometry(0.5, 0.08, 0.6), M(x + dx, 0.04, -o.s0)); }
      bk.add(mats.lowBoard, new THREE.BoxGeometry(2.4, 0.5, 0.1), M(x, 0.8, -o.s0));
    } else if (o.kind === "high") {
      for (const dx of [-1.1, 1.1]) bk.add(mats.dark, new THREE.BoxGeometry(0.14, 2.7, 0.14), M(x + dx, 1.35, -o.s0));
      bk.add(mats.highBoard, new THREE.BoxGeometry(2.5, 0.6, 0.12), M(x, 2.3, -o.s0));
      bk.add(mats.red, new THREE.BoxGeometry(2.5, 0.12, 0.14), M(x, 1.95, -o.s0));
    }
  }
  bk.build(tile);
  for (const lap of [-1, 0, 1]) { const c = lap === 0 ? tile : tile.clone(); c.position.z = -lap * P; scene.add(c); }

  // blinking lights on the high barriers (one InstancedMesh over the 3 copies)
  const highs = obst.filter((o) => o.kind === "high");
  const blinkMat = std({ color: "#ff3020", emissive: new THREE.Color("#ff2a10"), emissiveIntensity: 0 });
  const blink = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 8), blinkMat, highs.length * 6);
  { let i = 0; for (const lap of [-1, 0, 1]) for (const o of highs) for (const dx of [-1.1, 1.1]) blink.setMatrixAt(i++, M(LANES[o.lane] + dx, 2.8, -o.s0 - lap * P)); }
  scene.add(blink);

  // oncoming trains (moving groups)
  const movers = oncoming.map((o, i) => {
    const b = new Bucket(), tm = trainMats[(i + 2) % trainMats.length], g = new THREE.Group();
    for (let c = 0; c < o.cars; c++) addCar(b, tm, 0, -(6.5 + c * 13.8));
    for (const dx of [-0.75, 0.75]) b.add(mats.bulb, new THREE.SphereGeometry(0.16, 10, 8), M(dx, 0.98, 0.02));
    b.build(g); scene.add(g); g.position.x = LANES[o.lane]; return { ...o, g };
  });

  // coins along the runner's path between events
  const coinS = [];
  { const busy = (s) => ev.some((e) => Math.abs(e.s - s) < 7); for (let s = 30; s < P - 30; s += 1.9) if (!busy(s) && Math.floor(s / 28) % 3 !== 2) coinS.push(s); for (const j of jumps) for (let k = -3; k <= 3; k++) coinS.push(j.s + k * 1.7); }
  const coinMat = std({ color: "#ffc61a", metalness: 0.9, roughness: 0.25, emissive: new THREE.Color("#ff9a00"), emissiveIntensity: 0.35 });
  const coinGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.09, 22); coinGeo.rotateX(Math.PI / 2);
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, coinS.length * 3); coins.castShadow = true; coins.frustumCulled = false;
  scene.add(coins);
  const coinBase = coinS.map((s) => { const p = poseAt(s); return { s, x: xAt(s), y: p.mode === "slide" ? 0.6 : 1.05 + p.y }; });

  // ---------------------------------------------------------------- Zip, our runner
  const zip = new THREE.Group(); scene.add(zip);
  const cm = { hood: std({ color: "#ff7a2f", roughness: 0.85 }), hood2: std({ color: "#e65f18" }), pants: std({ color: "#2d3a8c" }), skin: std({ color: "#c98d5e", roughness: 0.6 }), hair: std({ color: "#2a1a14" }), shoe: std({ color: "#ffffff", roughness: 0.5 }), sole: std({ color: "#3cc47c" }), phones: std({ color: "#2bb0c9", roughness: 0.35, metalness: 0.2 }), pack: std({ color: "#ffd23f", roughness: 0.7 }) };
  const part = (geo, mat, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };
  const body = joint(zip, 0, 0.95, 0);
  const pelvis = part(new RoundedBoxGeometry(0.5, 0.28, 0.32, 2, 0.08), cm.pants, body, 0, 0, 0);
  const chest = joint(body, 0, 0.12, 0);
  part(new RoundedBoxGeometry(0.6, 0.62, 0.38, 3, 0.12), cm.hood, chest, 0, 0.32, 0);
  part(new RoundedBoxGeometry(0.62, 0.1, 0.4, 2, 0.04), cm.hood2, chest, 0, 0.05, 0);
  part(new RoundedBoxGeometry(0.44, 0.52, 0.2, 2, 0.08), cm.pack, chest, 0, 0.34, 0.27);
  part(new RoundedBoxGeometry(0.34, 0.16, 0.08, 2, 0.04), cm.hood2, chest, 0, 0.2, 0.39);
  part(new RoundedBoxGeometry(0.46, 0.18, 0.2, 2, 0.08), cm.hood2, chest, 0, 0.62, 0.12); // the hood
  const head = joint(chest, 0, 0.72, 0);
  part(new THREE.SphereGeometry(0.25, 20, 16), cm.skin, head, 0, 0.2, 0);
  part(new THREE.SphereGeometry(0.265, 20, 16, 0, TAU, 0, Math.PI * 0.55), cm.hair, head, 0, 0.24, 0.02);
  for (const sx of [-1, 1]) part(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), cm.phones, head, sx * 0.27, 0.2, 0).rotation.z = Math.PI / 2;
  part(new THREE.TorusGeometry(0.27, 0.03, 8, 20, Math.PI), cm.phones, head, 0, 0.22, 0);
  const limb = (side, isArm) => {
    const root = joint(isArm ? chest : body, side * (isArm ? 0.36 : 0.15), isArm ? 0.55 : -0.1, 0);
    const up = part(new RoundedBoxGeometry(isArm ? 0.16 : 0.2, isArm ? 0.36 : 0.42, isArm ? 0.16 : 0.2, 2, 0.07), isArm ? cm.hood : cm.pants, root, 0, isArm ? -0.16 : -0.2, 0);
    void up;
    const mid = joint(root, 0, isArm ? -0.34 : -0.4, 0);
    part(new RoundedBoxGeometry(isArm ? 0.14 : 0.18, isArm ? 0.32 : 0.4, isArm ? 0.14 : 0.18, 2, 0.06), isArm ? cm.hood : cm.pants, mid, 0, isArm ? -0.15 : -0.2, 0);
    if (isArm) part(new THREE.SphereGeometry(0.085, 12, 10), cm.skin, mid, 0, -0.34, 0);
    else { part(new RoundedBoxGeometry(0.22, 0.14, 0.36, 2, 0.06), cm.shoe, mid, 0, -0.42, -0.06); part(new THREE.BoxGeometry(0.23, 0.04, 0.37), cm.sole, mid, 0, -0.49, -0.06); }
    return { root, mid };
  };
  const armL = limb(-1, true), armR = limb(1, true), legL = limb(-1, false), legR = limb(1, false);
  void pelvis;

  // ---------------------------------------------------------------- camera + update
  const camera = new THREE.PerspectiveCamera(70, W / H, 0.1, 400);
  const STEPS = 160; // run cycles per loop (whole number: the loop stays seamless)
  const update = (t) => {
    const s = S * t, z = -s, x = xAt(s), pose = poseAt(s);
    const ph = (t / LOOP) * STEPS * TAU;
    zip.position.set(x, pose.y, z);
    const dx = (xAt(s + 1) - xAt(s - 1)) / 2;
    zip.rotation.set(0, -dx * 0.5, -dx * 0.25);
    body.position.y = 0.95; body.rotation.set(0, 0, 0); chest.rotation.set(-0.16, 0, 0);
    if (pose.mode === "run") {
      const sw = Math.sin(ph);
      body.position.y = 0.95 + Math.abs(Math.cos(ph)) * 0.09;
      legL.root.rotation.x = sw * 0.95; legR.root.rotation.x = -sw * 0.95;
      legL.mid.rotation.x = 0.25 + Math.max(0, -Math.sin(ph + 0.9)) * 1.3; legR.mid.rotation.x = 0.25 + Math.max(0, Math.sin(ph + 0.9)) * 1.3;
      armL.root.rotation.x = -sw * 0.9; armR.root.rotation.x = sw * 0.9; armL.mid.rotation.x = -1.2; armR.mid.rotation.x = -1.2;
      chest.rotation.y = sw * 0.12;
    } else if (pose.mode === "jump") {
      const k = Math.sin(pose.u * Math.PI);
      legL.root.rotation.x = -1.1 * k; legR.root.rotation.x = -0.3 * k + 0.3; legL.mid.rotation.x = 1.5 * k; legR.mid.rotation.x = 1.1 * k + 0.2;
      armL.root.rotation.x = -2.4 * k; armR.root.rotation.x = -2.0 * k; armL.mid.rotation.x = -0.4; armR.mid.rotation.x = -0.4;
      armL.root.rotation.z = -0.3 * k; armR.root.rotation.z = 0.3 * k; chest.rotation.y = 0;
    } else {
      const k = smooth(Math.min(pose.u / 0.2, (1 - pose.u) / 0.2, 1));
      body.position.y = 0.95 - 0.55 * k; body.rotation.x = 1.0 * k;
      legL.root.rotation.x = -1.3 * k; legR.root.rotation.x = -1.0 * k; legL.mid.rotation.x = 0.1; legR.mid.rotation.x = 0.6 * k;
      armL.root.rotation.x = 0.6 * k; armR.root.rotation.x = 0.9 * k; armL.mid.rotation.x = -0.3; armR.mid.rotation.x = -0.3; chest.rotation.y = 0;
    }
    if (pose.mode !== "jump") { armL.root.rotation.z = 0; armR.root.rotation.z = 0; }

    // camera: behind and above, a little lag on lane switches, small sway
    const cx = xAt(s - 4) * 0.85, cy = 3.5 + pose.y * 0.35 + Math.sin(ph * 2) * 0.025;
    camera.position.set(cx, cy, z + 6.6);
    camera.lookAt(x * 0.75, 1.25 + pose.y * 0.3, z - 9);
    camera.rotateZ((xAt(s - 1) - xAt(s + 3)) * 0.035);

    sun.target.position.set(0, 0, z - 22); sun.position.set(sunDir.x * 70, sunDir.y * 70, z - 22 + sunDir.z * 70);

    // oncoming trains
    for (const m of movers) {
      const w = wrapC(t - m.tc, LOOP), rel = -(S + VT) * w;
      m.g.position.z = -(s + rel); m.g.visible = rel > -40 && rel < 320;
    }
    // coins: spin, pop when the runner passes, gone after
    const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), mtx = new THREE.Matrix4();
    let i = 0;
    for (const lap of [-1, 0, 1]) for (const c of coinBase) {
      const cs = c.s + lap * P, after = (s - cs) / S;
      let k = 1, up = 0;
      if (after > 0.22 || cs - s > 260) k = 0; else if (after > 0) { const u = after / 0.22; k = (1 - u) * (1 + u * 0.4); up = u * 0.5; }
      e.set(0, (t / LOOP) * 90 * TAU + c.s * 0.3, 0); q.setFromEuler(e);
      v.set(c.x, c.y + up, -cs); sc.setScalar(k);
      coins.setMatrixAt(i++, mtx.compose(v, q, sc));
    }
    coins.instanceMatrix.needsUpdate = true;
    blinkMat.emissiveIntensity = Math.sin((t / LOOP) * 75 * TAU + 0.6) > 0 ? 3 : 0.3;
  };

  const draw = postFX(renderer, scene, camera, { bloom: 0.28, radius: 0.5, threshold: 0.88, sat: 1.2, contrast: 1.06, vignette: 0.14 });
  console.log(`vox city: P ${P}, events ${ev.length}, obstacles ${obst.length}, oncoming ${oncoming.length}, coins ${coinS.length}`);
  return { scene, camera, update, draw, blur: { n: 4, shutter: 0.5 / 30 }, info: { P, events: ev.length } };
}
