// CLIPPING GAMEPLAY LOOPS (owner 2026-12-07): three "satisfying" background loops for Reddit / Document stories, made
// by us in three.js and rendered free on the laptop (scripts/clipping/loops/render.mjs). Every scene is a pure function
// of time with all motion periodic in 60 s, so frame 1800 == frame 0 and the video loops without a seam.
//   sand     kinetic sand cutting: a layered block, a knife cuts a slice, it tips over and shows a pattern
//   marble   marble run: an auger lift, a helix of rails, a xylophone run at the bottom, the camera orbits once
//   parkour  blocky parkour runner: an original blocky runner hops floating islands, gems pop as he passes
//   fpv      FAST first-person blocky parkour (owner 2026-12-08): the camera is the player's eyes, quick jumps between
//            colourful blocks, wood, stone and grass, trees rushing past, light motion blur (page.html blends sub-frames)
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const W = 1080, H = 1920, LOOP = 60;
const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const easeIn = (x) => { x = clamp01(x); return x * x; };
const mod = (a, n) => ((a % n) + n) % n;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvasTex(w, h, draw, { srgb = true, nearest = false, repeat = false } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const gradientBg = (stops) => canvasTex(8, 1024, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([at, c]) => gr.addColorStop(at, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
function grain(g, w, h, seed, amt = 0.16, density = 0.09) {
  const r = rng(seed), n = Math.round(w * h * density);
  for (let i = 0; i < n; i++) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(60,30,20,${amt * r()})` : `rgba(255,255,255,${amt * 1.3 * r()})`; g.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
}
function env(renderer, scene, intensity = 0.7) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = intensity;
}
function sun(scene, { color = 0xffffff, intensity = 2.4, pos = [3, 7, 4], size = 4, map = 2048 } = {}) {
  const d = new THREE.DirectionalLight(color, intensity);
  d.position.set(...pos); d.castShadow = true;
  d.shadow.mapSize.set(map, map);
  Object.assign(d.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: 40 });
  d.shadow.bias = -0.0003; d.shadow.normalBias = 0.02;
  scene.add(d, d.target);
  return d;
}

// ===================================================================== KINETIC SAND CUTTING
function sand(renderer) {
  const scene = new THREE.Scene();
  scene.background = gradientBg([[0, "#fde7ef"], [0.55, "#f7dcf3"], [1, "#e9d7ff"]]);
  scene.fog = new THREE.Fog("#f4dcf4", 6.5, 11);
  env(renderer, scene, 0.55);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xf0c8e0, 1.1));
  sun(scene, { intensity: 2.2, pos: [2.5, 6, 3.5], size: 3 });
  const cam = new THREE.PerspectiveCamera(38, W / H, 0.1, 40);
  cam.position.set(1.85, 2.8, 3.85); cam.lookAt(-0.05, 0.28, 0.8);

  const BW = 1.15, BH = 0.82, D = 0.13, Z0 = 0.5, K = 34, P = 3, CUTS = LOOP / P; // 20 cuts per loop
  const BANDS = ["#ff6fae", "#ffbf3c", "#45d38c", "#45b2ff", "#9b7bff", "#ff8a4a"];
  const PAL = ["#ff6fa8", "#ffc145", "#3ddc97", "#46b3ff", "#a978ff", "#ff8a4c", "#ffffff", "#ff5d73"];
  const bandAt = (y01) => BANDS[Math.min(BANDS.length - 1, Math.floor(y01 * BANDS.length))];
  const bands = (g, w, h, seed) => {
    const r = rng(seed), n = BANDS.length;
    for (let i = 0; i < n; i++) { // wavy layer edges: each band fills from its edge down, the next one paints over the rest
      g.fillStyle = BANDS[i]; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, (i * h) / n + Math.sin(x / 37 + i * 1.7) * 3 + (r() - 0.5) * 2);
      g.lineTo(w, h); g.closePath(); g.fill();
    }
  };
  const grainTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#808080"; g.fillRect(0, 0, w, h); grain(g, w, h, 7, 0.9, 0.35); }, { srgb: false, repeat: true });
  const sandMat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0, bumpMap: grainTex, bumpScale: 0.9 });
  const sideMat = sandMat(canvasTex(256, 256, (g, w, h) => { bands(g, w, h, 3); grain(g, w, h, 4); }));
  const topMat = sandMat(canvasTex(128, 128, (g, w, h) => { g.fillStyle = BANDS[0]; g.fillRect(0, 0, w, h); grain(g, w, h, 5, 0.2); }));
  const botMat = sandMat(canvasTex(64, 64, (g, w, h) => { g.fillStyle = BANDS.at(-1); g.fillRect(0, 0, w, h); }));
  // the hidden picture inside the block: one per cut plane, 20 per loop, each a little different
  const pattern = (k) => canvasTex(512, 364, (g, w, h) => {
    bands(g, w, h, 11 + k);
    const r = rng(100 + k), c = (i) => PAL[(i + k * 3) % PAL.length], cx = w / 2, type = k % 5, grow = 0.75 + 0.06 * (k % 5);
    g.save();
    if (type === 0) { for (let i = 6; i >= 1; i--) { g.fillStyle = c(i); g.beginPath(); g.arc(cx, h + 10, (i * h * 0.15) * grow, Math.PI, 0); g.fill(); } }
    else if (type === 1) { const s = 0.55 * grow; g.translate(cx, h * 0.52); g.scale(s, s); for (let i = 4; i >= 1; i--) { const q = i / 4; g.fillStyle = c(i); g.beginPath(); g.moveTo(0, 170 * q); g.bezierCurveTo(-260 * q, 10 * q, -150 * q, -190 * q, 0, -80 * q); g.bezierCurveTo(150 * q, -190 * q, 260 * q, 10 * q, 0, 170 * q); g.fill(); } }
    else if (type === 2) { for (let i = 0; i < 7; i++) { g.strokeStyle = c(i); g.lineWidth = 26; g.beginPath(); const y = h * 0.1 + i * 44 * grow; g.moveTo(30, y + 70); g.lineTo(cx, y); g.lineTo(w - 30, y + 70); g.stroke(); } }
    else if (type === 3) { for (let i = 0; i < 26; i++) { g.fillStyle = c(i); g.beginPath(); g.arc(40 + r() * (w - 80), 40 + r() * (h - 80), (14 + r() * 26) * grow, 0, TAU); g.fill(); } }
    else { for (let i = 7; i >= 1; i--) { g.fillStyle = c(i); g.beginPath(); g.arc(cx, h / 2, i * 24 * grow, 0, TAU); g.fill(); } }
    g.restore();
    grain(g, w, h, 200 + k, 0.2);
  });
  const patMats = Array.from({ length: CUTS }, (_, k) => sandMat(pattern(k)));
  // box faces: +x, -x, +y, -y, +z (front = the previous cut), -z (back = this slice's cut)
  const mats = Array.from({ length: CUTS }, (_, k) => [sideMat, sideMat, topMat, botMat, patMats[mod(k - 1, CUTS)], patMats[k]]);
  const geo = new THREE.BoxGeometry(BW, BH, D);
  const block = Array.from({ length: K }, () => { const m = new THREE.Mesh(geo, mats[0]); m.castShadow = m.receiveShadow = true; scene.add(m); return m; });
  // the slice being cut: in a pivot at its bottom front edge so it tips toward the camera
  const pivot = new THREE.Group(); scene.add(pivot);
  const cut = new THREE.Mesh(geo, mats[0]); cut.position.set(0, BH / 2, -D / 2); cut.castShadow = cut.receiveShadow = true; pivot.add(cut);
  // tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 9), new THREE.MeshStandardMaterial({ color: "#fff6fb", roughness: 0.6 }));
  tray.position.set(0, -0.05, -1.5); tray.receiveShadow = true; scene.add(tray);
  // knife: a shiny blade with a handle
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.5, 0.62, 0.012), new THREE.MeshStandardMaterial({ map: canvasTex(8, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#9aa6b6"); gr.addColorStop(0.45, "#f4f8fc"); gr.addColorStop(0.55, "#dfe6ee"); gr.addColorStop(0.92, "#b9c4d1"); gr.addColorStop(1, "#ffffff"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), metalness: 0.45, roughness: 0.22 }));
  blade.position.y = 0.31; blade.castShadow = true;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.7, 0.12, 0.07), new THREE.MeshStandardMaterial({ color: "#2b2b38", roughness: 0.5 }));
  handle.position.y = 0.66; handle.castShadow = true;
  knife.add(blade, handle); scene.add(knife);
  // crumbs that fall from the cut
  const NC = 46;
  const crumbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), NC * 2);
  crumbs.castShadow = true; scene.add(crumbs);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const REST = BH + 1.25;

  function update(t) {
    t = mod(t, LOOP);
    const n = Math.floor(t / P), p = t / P - n, adv = ease((p - 0.6) / 0.25);
    // the block behind the cut: slice k's front face at Z0 - (k - n - adv) * D
    block.forEach((m, i) => {
      const k = n + 1 + i;
      m.material = mats[mod(k, CUTS)];
      m.position.set(0, BH / 2, Z0 - (k - n - adv) * D - D / 2);
    });
    // the cut slice
    cut.material = mats[mod(n, CUTS)];
    let th = 0;
    if (p >= 0.33 && p < 0.47) th = (Math.PI / 2) * easeIn((p - 0.33) / 0.14);
    else if (p >= 0.47 && p < 0.56) th = Math.PI / 2 - 0.07 * Math.sin((Math.PI * (p - 0.47)) / 0.09);
    else if (p >= 0.56) th = Math.PI / 2;
    pivot.position.set(p >= 0.82 ? 4.2 * easeIn((p - 0.82) / 0.18) : 0, 0, Z0);
    pivot.rotation.x = th;
    // knife: down 0.02-0.28, rests, back up 0.36-0.6
    const down = p < 0.3 ? ease((p - 0.02) / 0.26) : 1 - ease((p - 0.36) / 0.24);
    knife.position.set(0, REST - (REST + 0.015) * down, Z0 - D);
    // crumbs (both this cut's and, for the first part of the cycle, none left over: they shrink away before p = 0.98)
    const r = rng(900 + mod(n, CUTS));
    for (let i = 0; i < NC; i++) {
      const ps = 0.06 + r() * 0.22, x = (r() - 0.5) * BW * 0.95, y0 = BH * (0.15 + r() * 0.85), vz = (r() - 0.5) * 0.7, s = 0.011 + r() * 0.014, hue = bandAt(1 - y0 / BH);
      const tau = (p - ps) * P;
      let y = y0 - 0.5 * 2.9 * tau * tau, sc = s;
      if (tau < 0) sc = 0;
      if (y < s) { y = s; const landed = tau - Math.sqrt((2 * (y0 - s)) / 2.9); sc = s * (1 - clamp01(landed / 0.9)); }
      dummy.position.set(x, y, Z0 - D + vz * Math.min(tau, 0.6) * 0.5);
      dummy.rotation.set(i, i * 2, 0); dummy.scale.setScalar(Math.max(0, sc)); dummy.updateMatrix();
      crumbs.setMatrixAt(i, dummy.matrix); crumbs.setColorAt(i, col.set(hue));
    }
    for (let i = NC; i < NC * 2; i++) { dummy.scale.setScalar(0); dummy.updateMatrix(); crumbs.setMatrixAt(i, dummy.matrix); crumbs.setColorAt(i, col.set("#fff")); }
    crumbs.instanceMatrix.needsUpdate = true; crumbs.instanceColor.needsUpdate = true;
  }
  return { scene, camera: cam, update };
}

// ===================================================================== MARBLE RUN
function marble(renderer) {
  const scene = new THREE.Scene();
  scene.background = gradientBg([[0, "#bfe6ff"], [0.6, "#e5f2ff"], [1, "#ffe3f1"]]);
  scene.fog = new THREE.Fog("#e8f1ff", 11, 20);
  env(renderer, scene, 0.9);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc9d6f0, 0.9));
  const key = sun(scene, { intensity: 2.3, pos: [4, 9, 5], size: 4 });
  key.target.position.set(0, 2, 0);
  const cam = new THREE.PerspectiveCamera(48, W / H, 0.1, 60);

  // the closed path: auger lift up the middle, a short hop, a helix down, a wide xylophone arc back to the lift
  const R = 1.25, yTop = 4.25, yBot = 0.8, turns = 2.25, pts = [];
  for (let i = 0; i <= 10; i++) pts.push(V(0, 0.36 + (4.44 * i) / 10, 0));
  pts.push(V(0.42, 4.74, 0), V(0.92, 4.5, 0));
  for (let i = 1; i <= 90; i++) { const th = (turns * TAU * i) / 90; pts.push(V(R * Math.cos(th), yTop - ((yTop - yBot) * i) / 90, R * Math.sin(th))); }
  pts.push(V(-0.75, 0.7, R + 0.3), V(-1.55, 0.6, 1.05), V(-1.85, 0.52, 0), V(-1.5, 0.45, -1.0), V(-0.65, 0.4, -0.85), V(-0.2, 0.37, -0.25));
  const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
  const M = 3000, S = curve.getSpacedPoints(M), L = curve.getLength();
  const tang = Array.from({ length: M + 1 }, (_, j) => curve.getTangentAt(j / M));
  const lift = tang.map((tg, j) => tg.y > 0.93 && Math.hypot(S[j].x, S[j].z) < 0.1);
  const N = 22, T = 20, m = Math.round(L / (TAU * 0.085)), rM = L / (TAU * m); // radius so a lap is whole turns
  // marble orientation along the path (rolling), closed with the leftover spread over the lap
  const up = V(0, 1, 0), Q = [new THREE.Quaternion()];
  for (let j = 1; j <= M; j++) {
    const q = Q[j - 1].clone();
    if (!lift[j]) { const axis = new THREE.Vector3().crossVectors(up, tang[j]).normalize(); if (axis.lengthSq() > 0.5) q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, L / M / rM)); }
    Q.push(q);
  }
  const fix = Q[M].clone().invert();
  for (let j = 0; j <= M; j++) Q[j] = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), fix, j / M).multiply(Q[j]);
  // rails (2 tubes) wherever it is not the lift
  const railMat = new THREE.MeshStandardMaterial({ color: "#dfe6ee", metalness: 1, roughness: 0.2 });
  const runs = []; let cur = null;
  for (let j = 0; j <= M; j += 6) { if (lift[j]) { cur = null; continue; } if (!cur) runs.push((cur = [])); cur.push(j); }
  for (const run of runs) for (const sgn of [-1, 1]) {
    const rp = run.map((j) => { const side = new THREE.Vector3().crossVectors(tang[j], up).normalize(); return S[j].clone().addScaledVector(side, sgn * 0.072).add(V(0, -0.058, 0)); });
    if (rp.length < 4) continue;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp), rp.length * 2, 0.017, 8, false), railMat);
    tube.castShadow = true; scene.add(tube);
  }
  // the lift: a clear tube with a turning auger inside
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 4.75, 32, 1, true), new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.y = 2.5; scene.add(glass);
  const augerPts = []; for (let i = 0; i <= 400; i++) { const a = i * 0.35; augerPts.push(V(0.11 * Math.cos(a), 0.25 + (4.6 * i) / 400, 0.11 * Math.sin(a))); }
  const auger = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(augerPts), 800, 0.014, 6, false), new THREE.MeshStandardMaterial({ color: "#ffcf4a", metalness: 0.6, roughness: 0.3 }));
  scene.add(auger);
  // supports, base
  const postMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4 });
  for (let i = 0; i < 9; i++) { const th = (i * TAU) / 6 + 0.3, y = yTop - ((yTop - yBot) * (th / (turns * TAU))); if (th > turns * TAU) continue; const h = y - 0.09; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 10), postMat); p.position.set(R * Math.cos(th), h / 2, R * Math.sin(th)); p.castShadow = true; scene.add(p); }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.55, 0.18, 96), new THREE.MeshStandardMaterial({ color: "#f8f4ff", roughness: 0.5 }));
  base.position.y = -0.09; base.receiveShadow = true; scene.add(base);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: "#e9e6fb", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.18; ground.receiveShadow = true; scene.add(ground);
  // xylophone bars under the bottom arc
  const BAR_COLORS = ["#ff5d73", "#ff9f43", "#ffd93d", "#4cd97b", "#3ec7ff", "#6b7bff", "#b36bff", "#ff6fcf"];
  const bars = [];
  const arcStart = S.findIndex((p, j) => j > M * 0.7 && p.y < 0.72);
  for (let i = 0; i < 8; i++) {
    const j = Math.min(M - 40, arcStart + 40 + i * 42); if (lift[j]) continue;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5 - i * 0.03, 0.045, 0.1), new THREE.MeshStandardMaterial({ color: BAR_COLORS[i], roughness: 0.3, metalness: 0.2 }));
    b.position.copy(S[j]).add(V(0, -0.13, 0)); b.lookAt(S[j].clone().add(tang[j]).add(V(0, -0.13, 0))); b.rotateY(Math.PI / 2); b.castShadow = true;
    scene.add(b); bars.push({ mesh: b, j, y: b.position.y });
  }
  // marbles
  const MCOL = ["#ff4d6d", "#ffb703", "#06d6a0", "#118ab2", "#8338ec", "#ff7b00", "#3a86ff", "#fb5607", "#2ec4b6", "#e63946", "#ffd166"];
  const marbles = Array.from({ length: N }, (_, i) => {
    const map = canvasTex(256, 128, (g, w, h) => { g.fillStyle = MCOL[i % MCOL.length]; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 9; for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, h * (0.25 + k * 0.25) + Math.sin((x / w) * TAU * 2 + i + k) * 14); g.stroke(); } });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 20), new THREE.MeshPhysicalMaterial({ map, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 }));
    mesh.castShadow = true; scene.add(mesh); return mesh;
  });
  const at = (u) => { const f = mod(u, 1) * M, j = Math.floor(f), k = f - j; return { p: S[j].clone().lerp(S[j + 1], k), q: Q[j].clone().slerp(Q[j + 1], k), j }; };

  function update(t) {
    t = mod(t, LOOP);
    const pos = [];
    marbles.forEach((mb, i) => { const a = at(i / N + t / T); mb.position.copy(a.p); mb.quaternion.copy(a.q); pos.push(a.j); });
    auger.rotation.y = -TAU * t; // one turn a second
    for (const b of bars) {
      let dip = 0;
      for (const j of pos) { const d = Math.abs(j - b.j) / M * L; if (d < 0.12) dip = Math.max(dip, 1 - d / 0.12); }
      b.mesh.position.y = b.y - 0.025 * dip;
    }
    const a = (TAU * t) / LOOP + 0.7;
    cam.position.set(6.1 * Math.sin(a), 3.0, 6.1 * Math.cos(a)); cam.lookAt(0, 2.35, 0);
  }
  return { scene, camera: cam, update };
}

// ===================================================================== BLOCKY PARKOUR RUNNER
function parkour(renderer) {
  const scene = new THREE.Scene();
  scene.background = gradientBg([[0, "#4aa8ff"], [0.55, "#a9dcff"], [1, "#e9f7ff"]]);
  scene.fog = new THREE.Fog("#cdeaff", 28, 62);
  env(renderer, scene, 0.35);
  scene.add(new THREE.HemisphereLight(0xdff2ff, 0x6a8a5a, 1.3));
  const light = sun(scene, { intensity: 2.6, pos: [0, 0, 0], size: 16, map: 2048 });
  const cam = new THREE.PerspectiveCamera(55, W / H, 0.1, 140);

  const C = 120, VEL = 6; // a lap of the course is 20 s; 3 laps per loop
  // the course: platforms [a, b) at top height h (floating islands), generated once, ending exactly at C
  const r = rng(42), plats = [];
  let x = 0, h = 0;
  plats.push({ a: 0, b: 8, h: 0, kind: "grass" });
  x = 8;
  while (true) {
    const gap = 1.6 + Math.floor(r() * 3) * 0.6, len = r() < 0.3 ? 1 : 3 + Math.floor(r() * 6);
    const nh = Math.max(-1, Math.min(2, h + (r() < 0.45 ? 0 : r() < 0.5 ? 1 : -1)));
    if (x + gap + len > C - 2.2) break;
    const kind = len === 1 ? "gold" : r() < 0.22 ? "stone" : r() < 0.2 ? "sand" : "grass";
    plats.push({ a: x + gap, b: x + gap + len, h: nh, kind }); x += gap + len; h = nh;
  }
  // the last gap lands on the next lap's first platform (h 0)
  const lastH = plats.at(-1).h;
  if (lastH > 1) plats.at(-1).h = 1;
  const takeoff = (p) => p.b - 0.25, landing = (p) => p.a + 0.35;
  const jumps = plats.map((p, i) => {
    const q = plats[i + 1] ?? { ...plats[0], a: plats[0].a + C, b: plats[0].b + C };
    const x0 = takeoff(p), x1 = landing(q), top = Math.max(p.h, q.h) + 1.15;
    return { x0, x1, h0: p.h, h1: q.h, top };
  });
  /** the runner's height at course x, and how far into a jump (0..1, or -1 on the ground) */
  const yAt = (xc) => {
    xc = mod(xc, C);
    for (const j of jumps) {
      const x1 = j.x1, in1 = xc >= j.x0 && xc < x1, in2 = xc + C >= j.x0 && xc + C < x1;
      if (in1 || in2) {
        const u = ((in1 ? xc : xc + C) - j.x0) / (x1 - j.x0);
        // a parabola through h0 (u=0), top (u=.5-ish), h1 (u=1)
        const lin = j.h0 + (j.h1 - j.h0) * u, apex = j.top - (j.h0 + j.h1) / 2;
        return { y: lin + 4 * apex * u * (1 - u), u };
      }
    }
    const p = plats.find((q) => xc >= q.a - 0.5 && xc < q.b + 0.5) ?? plats[0];
    return { y: p.h, u: -1 };
  };

  // pixel textures (16x16, nearest)
  const px = (draw) => canvasTex(16, 16, draw, { nearest: true });
  const noise = (g, base, vary, seed) => { const q = rng(seed); for (let y = 0; y < 16; y++) for (let x2 = 0; x2 < 16; x2++) { const c = new THREE.Color(base).offsetHSL(0, 0, (q() - 0.5) * vary); g.fillStyle = `#${c.getHexString()}`; g.fillRect(x2, y, 1, 1); } };
  const T = {
    grassTop: px((g) => noise(g, "#5fbf3f", 0.12, 1)),
    grassSide: px((g) => { noise(g, "#8a5a36", 0.12, 2); const q = rng(3); for (let x2 = 0; x2 < 16; x2++) { const d = 3 + Math.floor(q() * 3); for (let y = 0; y < d; y++) { g.fillStyle = y < d - 1 ? "#5fbf3f" : "#4a9e30"; g.fillRect(x2, y, 1, 1); } } }),
    dirt: px((g) => noise(g, "#8a5a36", 0.14, 4)),
    stone: px((g) => noise(g, "#9a9fa8", 0.14, 5)),
    sand: px((g) => noise(g, "#ecd9a0", 0.08, 6)),
    gold: px((g) => { noise(g, "#ffcf3a", 0.12, 7); g.fillStyle = "#fff2a8"; g.fillRect(2, 2, 3, 1); g.fillRect(9, 7, 4, 1); g.fillRect(4, 11, 3, 1); }),
  };
  const lam = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.92 });
  const MATS = {
    grass: [lam(T.grassSide), lam(T.grassSide), lam(T.grassTop), lam(T.dirt), lam(T.grassSide), lam(T.grassSide)],
    dirt: lam(T.dirt), stone: lam(T.stone), sand: lam(T.sand), gold: new THREE.MeshStandardMaterial({ map: T.gold, roughness: 0.35, metalness: 0.5 }),
  };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cells = { grass: [], dirt: [], stone: [], sand: [], gold: [] };
  for (const p of plats) {
    const z0 = p.kind === "gold" ? 0 : -1, z1 = p.kind === "gold" ? 0 : 1;
    for (let xx = Math.floor(p.a); xx < Math.ceil(p.b); xx++) for (let z = z0; z <= z1; z++) {
      cells[p.kind === "grass" ? "grass" : p.kind].push([xx + 0.5, p.h - 0.5, z]);
      // a tapering island under it
      const depth = p.kind === "gold" ? 0 : 2 + ((xx * 7 + z * 3) % 3) - Math.abs(z);
      for (let d = 1; d <= depth; d++) cells[p.kind === "stone" ? "stone" : p.kind === "sand" ? "sand" : "dirt"].push([xx + 0.5, p.h - 0.5 - d, z]);
    }
  }
  const COPIES = [-1, 0, 1, 2];
  for (const [k, list] of Object.entries(cells)) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(box, MATS[k], list.length * COPIES.length);
    const d = new THREE.Object3D(); let i = 0;
    for (const c of COPIES) for (const [bx, by, bz] of list) { d.position.set(bx + c * C, by, bz); d.updateMatrix(); im.setMatrixAt(i++, d.matrix); }
    im.castShadow = im.receiveShadow = true; scene.add(im);
  }
  // clouds (periodic in C)
  const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, transparent: true, opacity: 0.92 });
  const rc = rng(9);
  for (let i = 0; i < 10; i++) {
    const cx0 = rc() * C, cy = 9 + rc() * 7, cz = (rc() < 0.5 ? -1 : 1) * (14 + rc() * 14), w = 4 + rc() * 6;
    for (const c of COPIES) { const cl = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, 2.5 + rc() * 2), cloudMat); cl.position.set(cx0 + c * C, cy, cz); scene.add(cl); }
  }
  // gems at each long jump's top
  const gemGeo = new THREE.OctahedronGeometry(0.32, 0), gemMat = new THREE.MeshStandardMaterial({ color: "#5ef2ff", emissive: "#1aa6c9", emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.3 });
  const gems = [];
  jumps.forEach((j, i) => { if (i % 2) return; const gx = (j.x0 + j.x1) / 2; for (const c of COPIES) { const g = new THREE.Mesh(gemGeo, gemMat); g.castShadow = true; scene.add(g); gems.push({ g, x: gx + c * C, y: yAt(gx).y + 1.15 }); } });

  // the runner (our own blocky character: purple hoodie, green shoes)
  const runner = new THREE.Group(); scene.add(runner);
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  const face = canvasTex(16, 16, (g) => { g.fillStyle = "#f2c28f"; g.fillRect(0, 0, 16, 16); g.fillStyle = "#3b2a20"; g.fillRect(0, 0, 16, 4); g.fillStyle = "#ffffff"; g.fillRect(3, 7, 3, 2); g.fillRect(10, 7, 3, 2); g.fillStyle = "#2b4cff"; g.fillRect(4, 7, 2, 2); g.fillRect(11, 7, 2, 2); g.fillStyle = "#b5684a"; g.fillRect(6, 12, 4, 1); }, { nearest: true });
  const skin = mat("#f2c28f"), hair = mat("#3b2a20");
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), [hair, hair, hair, skin, new THREE.MeshStandardMaterial({ map: face, roughness: 0.8 }), hair]);
  // the face looks along +x (the run direction): face on +x side
  head.material = [new THREE.MeshStandardMaterial({ map: face, roughness: 0.8 }), hair, hair, skin, hair, hair];
  head.position.y = 1.55;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.5), mat("#7c5cff")); torso.position.y = 0.99;
  const limb = (w, hgt, c, y, z) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, w), mat(c)); m.position.y = -hgt / 2; m.castShadow = true; g.add(m); g.position.set(0, y, z); return g; };
  const armL = limb(0.2, 0.6, "#7c5cff", 1.28, 0.36), armR = limb(0.2, 0.6, "#7c5cff", 1.28, -0.36);
  const legL = limb(0.23, 0.68, "#2b2f4a", 0.68, 0.13), legR = limb(0.23, 0.68, "#2b2f4a", 0.68, -0.13);
  for (const leg of [legL, legR]) { const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.25), mat("#9cf25e")); shoe.position.set(0.04, -0.66, 0); shoe.castShadow = true; leg.add(shoe); }
  for (const m of [head, torso]) m.castShadow = true;
  runner.add(head, torso, armL, armR, legL, legR);

  function update(t) {
    t = mod(t, LOOP);
    const xr = mod(VEL * t, C), s = yAt(xr), air = s.u >= 0 ? Math.sin(Math.PI * s.u) : 0;
    const ph = (TAU * t) / 0.4, swing = Math.sin(ph) * (1 - air);
    runner.position.set(xr, s.y + (s.u < 0 ? 0.05 * Math.abs(Math.sin(ph)) : 0), 0);
    legL.rotation.z = 0.95 * swing - 0.7 * air; legR.rotation.z = -0.95 * swing - 0.2 * air;
    armL.rotation.z = -0.85 * swing + 2.2 * air * 0.6; armR.rotation.z = 0.85 * swing + 2.2 * air * 0.6;
    torso.rotation.z = -0.12 - 0.1 * air; runner.rotation.z = 0;
    // the camera height follows the runner's ground height smoothly (mean over the last second; periodic)
    let cy = 0; for (let k = 0; k < 12; k++) cy += yAt(mod(VEL * (t - k * 0.09), C)).y; cy /= 12;
    cam.position.set(xr - 6.2, cy + 4.3, 2.6); cam.lookAt(xr + 7, cy + 0.2, -0.3);
    light.position.set(xr + 6, cy + 14, 8); light.target.position.set(xr + 6, cy, 0);
    for (const gm of gems) {
      const passed = xr - gm.x; // >0 = behind the runner
      const pop = passed > 0 ? clamp01(passed / 1.2) : 0;
      gm.g.visible = pop < 1;
      gm.g.position.set(gm.x, gm.y + 0.15 * Math.sin((TAU * t) / 1.5) + pop * 0.8, 0);
      gm.g.rotation.y = (TAU * t) / 1.5;
      gm.g.scale.setScalar(1 + pop * 0.8);
      gm.g.material.opacity = 1;
    }
  }
  return { scene, camera: cam, update };
}

// ===================================================================== FIRST-PERSON BLOCKY PARKOUR (fast)
function fpv(renderer) {
  const scene = new THREE.Scene();
  scene.background = gradientBg([[0, "#3d8bff"], [0.5, "#8fd0ff"], [1, "#e6f6ff"]]);
  scene.fog = new THREE.Fog("#bfe4ff", 30, 75);
  env(renderer, scene, 0.4);
  scene.add(new THREE.HemisphereLight(0xe4f4ff, 0x6a8a5a, 1.35));
  const light = sun(scene, { intensity: 2.5, pos: [0, 0, 0], size: 22, map: 2048 });
  const cam = new THREE.PerspectiveCamera(78, W / H, 0.05, 160);
  scene.add(cam);

  const C = 200, VEL = 10; // a lap is 20 s, 3 laps per 60 s loop: fast, a jump about every second
  const r = rng(808);
  const WOOL = ["#ff5fa2", "#36d6e7", "#ffd23f", "#9b6bff", "#7be04a", "#ff8a3d", "#ff4d5e", "#4d7dff"];
  const plats = [{ a: 0, b: 9, h: 0, z: 0, kind: "grass" }];
  let x = 9, h = 0, z = 0, n = 0;
  while (true) {
    const gap = 2 + Math.floor(r() * 4) * 0.5, len = r() < 0.25 ? 2 : 3 + Math.floor(r() * 5);
    const nh = Math.max(-1, Math.min(3, h + (r() < 0.35 ? 0 : r() < 0.55 ? 1 : -1)));
    const nz = Math.max(-3, Math.min(3, z + (r() < 0.4 ? 0 : r() < 0.5 ? 1 : -1)));
    if (x + gap + len > C - 2.5) break;
    const roll = r(), kind = roll < 0.42 ? `wool${n++ % WOOL.length}` : roll < 0.6 ? "plank" : roll < 0.78 ? "stone" : "grass";
    plats.push({ a: x + gap, b: x + gap + len, h: nh, z: nz, kind }); x += gap + len; h = nh; z = nz;
  }
  if (plats.at(-1).h > 1) plats.at(-1).h = 1; // the last jump lands on the next lap's start (h 0, z 0)
  const next = (i) => plats[i + 1] ?? { ...plats[0], a: plats[0].a + C, b: plats[0].b + C };
  const jumps = plats.map((p, i) => { const q = next(i); return { x0: p.b - 0.2, x1: q.a + 0.4, h0: p.h, h1: q.h, top: Math.max(p.h, q.h) + 1.3 }; });
  /** the player's feet at course x: { y, u (0..1 in a jump, -1 on the ground), since (m since the last landing) } */
  const yAt = (xc) => {
    xc = mod(xc, C);
    for (const j of jumps) {
      const in1 = xc >= j.x0 && xc < j.x1, in2 = xc + C >= j.x0 && xc + C < j.x1;
      if (in1 || in2) {
        const u = ((in1 ? xc : xc + C) - j.x0) / (j.x1 - j.x0), lin = j.h0 + (j.h1 - j.h0) * u, apex = j.top - (j.h0 + j.h1) / 2;
        return { y: lin + 4 * apex * u * (1 - u), u, since: 99 };
      }
    }
    const i = plats.findIndex((q) => xc >= q.a - 0.6 && xc < q.b + 0.6), p = plats[Math.max(0, i)];
    const land = i > 0 ? jumps[i - 1].x1 : jumps.at(-1).x1 - C;
    return { y: p.h, u: -1, since: Math.max(0, xc - land) };
  };
  // the path's side position: a smooth curve through each platform's centre
  const mids = plats.map((p) => ({ m: (p.a + p.b) / 2, z: p.z }));
  const zAt = (xc) => {
    xc = mod(xc, C);
    for (let i = 0; i < mids.length; i++) {
      const A = mids[i], B = mids[i + 1] ?? { m: mids[0].m + C, z: mids[0].z };
      if (xc >= A.m && xc < B.m) return A.z + (B.z - A.z) * ease((xc - A.m) / (B.m - A.m));
    }
    const A = mids.at(-1), B = { m: mids[0].m + C, z: mids[0].z };
    return A.z + (B.z - A.z) * ease((xc + C - A.m) / (B.m - A.m));
  };

  // pixel textures (16x16, nearest)
  const px = (draw) => canvasTex(16, 16, draw, { nearest: true });
  const noise = (g, base, vary, seed) => { const q = rng(seed); for (let y = 0; y < 16; y++) for (let x2 = 0; x2 < 16; x2++) { const c = new THREE.Color(base).offsetHSL(0, 0, (q() - 0.5) * vary); g.fillStyle = `#${c.getHexString()}`; g.fillRect(x2, y, 1, 1); } };
  const edge = (g, col) => { g.fillStyle = col; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16); };
  const T = {
    grassTop: px((g) => noise(g, "#5fc23f", 0.13, 1)),
    grassSide: px((g) => { noise(g, "#8a5a36", 0.12, 2); const q = rng(3); for (let x2 = 0; x2 < 16; x2++) { const d = 3 + Math.floor(q() * 3); for (let y = 0; y < d; y++) { g.fillStyle = y < d - 1 ? "#5fc23f" : "#4a9e30"; g.fillRect(x2, y, 1, 1); } } }),
    dirt: px((g) => noise(g, "#8a5a36", 0.14, 4)),
    stone: px((g) => { noise(g, "#9aa0aa", 0.16, 5); g.fillStyle = "#7d828c"; g.fillRect(2, 5, 5, 1); g.fillRect(9, 11, 5, 1); g.fillRect(10, 2, 1, 4); }),
    plank: px((g) => { noise(g, "#c08a4e", 0.1, 6); g.fillStyle = "#8f5f30"; for (const y of [3, 7, 11, 15]) g.fillRect(0, y, 16, 1); g.fillRect(5, 0, 1, 3); g.fillRect(12, 4, 1, 3); g.fillRect(3, 8, 1, 3); g.fillRect(10, 12, 1, 3); }),
    log: px((g) => { noise(g, "#6b4a2a", 0.14, 7); g.fillStyle = "#4e341c"; for (const x2 of [2, 6, 11, 14]) g.fillRect(x2, 0, 1, 16); }),
    logTop: px((g) => { noise(g, "#c79a5e", 0.08, 8); g.strokeStyle = "#8f6436"; g.lineWidth = 1; g.strokeRect(3.5, 3.5, 9, 9); g.strokeRect(6.5, 6.5, 3, 3); edge(g, "#6b4a2a"); }),
    leaves: px((g) => { noise(g, "#3fae3a", 0.22, 9); const q = rng(10); g.fillStyle = "#2a7a2a"; for (let i = 0; i < 26; i++) g.fillRect(Math.floor(q() * 16), Math.floor(q() * 16), 1, 1); }),
  };
  const lam = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, ...o });
  const woolTex = (c, i) => px((g) => { noise(g, c, 0.1, 20 + i); edge(g, `#${new THREE.Color(c).offsetHSL(0, 0, -0.12).getHexString()}`); });
  const MATS = {
    grass: [lam(T.grassSide), lam(T.grassSide), lam(T.grassTop), lam(T.dirt), lam(T.grassSide), lam(T.grassSide)],
    dirt: lam(T.dirt), stone: lam(T.stone), plank: lam(T.plank),
    log: [lam(T.log), lam(T.log), lam(T.logTop), lam(T.logTop), lam(T.log), lam(T.log)], leaves: lam(T.leaves, { roughness: 1 }),
  };
  WOOL.forEach((c, i) => { MATS[`wool${i}`] = lam(woolTex(c, i), { roughness: 0.95 }); });
  const cells = Object.fromEntries(Object.keys(MATS).map((k) => [k, []]));
  const put = (k, x3, y3, z3) => cells[k].push([x3, y3, z3]);
  const tree = (tx, ty, tz, tall = 4) => {
    for (let k = 0; k < tall; k++) put("log", tx, ty + k + 0.5, tz);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = tall - 2; dy <= tall - 1; dy++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      if (dx === 0 && dz === 0) continue;
      put("leaves", tx + dx, ty + dy + 0.5, tz + dz);
    }
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put("leaves", tx + dx, ty + tall + 0.5, tz + dz);
  };
  const rt = rng(77);
  plats.forEach((p, i) => {
    const top = p.kind === "grass" ? "grass" : p.kind, under = p.kind === "grass" ? "dirt" : p.kind === "plank" ? "plank" : p.kind;
    for (let xx = Math.floor(p.a); xx < Math.ceil(p.b); xx++) for (let zz = p.z - 1; zz <= p.z + 1; zz++) {
      put(top, xx + 0.5, p.h - 0.5, zz);
      const depth = p.kind === "plank" ? 0 : 1 + ((xx * 5 + zz * 3) & 1) - (zz === p.z ? 0 : 1);
      for (let d = 1; d <= depth; d++) put(under, xx + 0.5, p.h - 0.5 - d, zz);
    }
    // a tree right beside the path on long grass / plank platforms (rushes past at eye height)
    if ((p.kind === "grass" || (p.kind === "plank" && i % 3 === 0)) && p.b - p.a >= 5) {
      const side = i % 2 ? 1 : -1, tx = Math.floor((p.a + p.b) / 2) + 0.5, tz = p.z + side * 3;
      for (let xx = Math.floor(tx) - 1; xx <= Math.floor(tx) + 1; xx++) for (let zz = tz - 1; zz <= tz + 1; zz++) put("grass", xx + 0.5, p.h - 0.5, zz);
      tree(tx, p.h, tz, 4 + (i % 2));
    }
  });
  // scenery: floating grass islands with trees on both sides, lower down (periodic in C)
  for (let k = 0; k < 18; k++) {
    const ix = Math.floor(rt() * C), iz = (rt() < 0.5 ? -1 : 1) * (11 + Math.floor(rt() * 14)), iy = -4 - Math.floor(rt() * 6), rad = 2 + Math.floor(rt() * 2);
    for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
      if (dx * dx + dz * dz > rad * rad + 1) continue;
      put("grass", ix + dx + 0.5, iy - 0.5, iz + dz);
      for (let d = 1; d <= rad - Math.max(Math.abs(dx), Math.abs(dz)) + 1; d++) put(d > 2 ? "stone" : "dirt", ix + dx + 0.5, iy - 0.5 - d, iz + dz);
    }
    tree(ix + 0.5, iy, iz, 4 + Math.floor(rt() * 2));
  }
  const COPIES = [-1, 0, 1];
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const [k, list] of Object.entries(cells)) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(box, MATS[k], list.length * COPIES.length);
    const d = new THREE.Object3D(); let i = 0;
    for (const c of COPIES) for (const [bx, by, bz] of list) { d.position.set(bx + c * C, by, bz); d.updateMatrix(); im.setMatrixAt(i++, d.matrix); }
    im.castShadow = im.receiveShadow = true; scene.add(im);
  }
  const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, transparent: true, opacity: 0.9 });
  const rc = rng(19);
  for (let i = 0; i < 14; i++) {
    const cx0 = rc() * C, cy = 12 + rc() * 8, cz = (rc() < 0.5 ? -1 : 1) * (10 + rc() * 22), w = 5 + rc() * 7, dz = 3 + rc() * 3;
    for (const c of COPIES) { const cl = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, dz), cloudMat); cl.position.set(cx0 + c * C, cy, cz); scene.add(cl); }
  }
  // the player's own arm in the bottom right (purple hoodie sleeve, skin hand), swinging with the run
  const arm = new THREE.Group(); cam.add(arm);
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.5), new THREE.MeshStandardMaterial({ color: "#7c5cff", roughness: 0.75 }));
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.105, 0.11), new THREE.MeshStandardMaterial({ color: "#f2c28f", roughness: 0.7 }));
  sleeve.position.z = 0; hand.position.z = -0.3; arm.add(sleeve, hand);

  const look = new THREE.Vector3();
  function update(t) {
    t = mod(t, LOOP);
    const xr = mod(VEL * t, C), s = yAt(xr), air = s.u >= 0 ? Math.sin(Math.PI * s.u) : 0;
    const ph = (TAU * t * 180) / LOOP; // 3 steps a second, periodic in the loop
    const bob = s.u < 0 ? 0.06 * Math.abs(Math.sin(ph)) : 0;
    const dip = s.u < 0 ? -0.22 * Math.exp(-s.since * 1.4) * Math.sin(Math.min(Math.PI, s.since * 2.2)) : 0; // a landing dip
    const zr = zAt(xr), eye = s.y + 1.62 + bob + dip;
    cam.position.set(xr, eye, zr);
    // look ahead along the path (a little down so the next platforms are in view); a mean of the next metres keeps it smooth
    let ly = 0; for (let k = 0; k < 8; k++) ly += yAt(xr + 5 + k * 0.6).y; ly /= 8;
    look.set(xr + 9, Math.min(eye - 0.9, ly + 0.6), zAt(xr + 9));
    cam.up.set(0, 1, 0); cam.lookAt(look);
    cam.rotateZ(0.012 * Math.sin(ph / 2) - (zAt(xr + 4) - zr) * 0.03); // a small sway, lean into the turns
    arm.position.set(0.21 + 0.012 * Math.sin(ph / 2), -0.38 + 0.025 * Math.sin(ph) + 0.12 * air, -0.62 - 0.03 * Math.cos(ph / 2));
    arm.rotation.set(0.12 + 0.12 * Math.sin(ph / 2) - 0.25 * air, -0.15, 0.1);
    light.position.set(xr + 8, eye + 16, zr + 9); light.target.position.set(xr + 10, s.y, zr);
  }
  return { scene, camera: cam, update, blur: { n: 4, shutter: 0.6 / 30 } };
}

export const SCENES = { sand, marble, parkour, fpv };
