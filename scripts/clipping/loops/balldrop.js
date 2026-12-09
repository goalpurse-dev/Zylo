// SATISFYING BALL DROP (owner 2026-12-09, round 5): hundreds of glossy balls fall from three pipes through funnels,
// spinning paddles and peg fields into six sorting tubes that fill up and empty every 20 s.
// Each ball is simulated once (2D physics, its own path: the spinners turn a whole number of times per loop, so a
// ball's path depends only on its start time) and drawn by time, so the loop is seamless. Pegs flash and pop when hit.
//   ballDrop(renderer) -> { scene, camera, update(t), draw(), blur, info }   (scenes.js: balls)
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { W, H, LOOP, rng, postFX } from "./vox.js";

const TAU = Math.PI * 2;
const G = 15, RB = 0.135, RP = 0.075, DT = 1 / 600, SAMPLE = 1 / 120;
const CYCLE = 20, HOLD = [-0.35, 1.1]; // tubes empty every 20 s; no ball may arrive in this window around a flush
const COLS = ["#ff4d5e", "#ff9f1c", "#ffd60a", "#2ec27e", "#3a86ff", "#9b5de5"];
const XW = 4.25, TUBE_TOP = -3.05, TUBE_BOT = -7.55, NT = 6, TW = (2 * XW) / NT;
const pmod = (a, n) => ((a % n) + n) % n;

function layout() {
  const pegs = [];
  const band = (y0, y1, dy, dx, skip = () => false) => {
    let row = 0;
    for (let y = y0; y >= y1; y -= dy, row++) for (let x = -XW + 0.3 + (row % 2) * dx / 2; x <= XW - 0.3; x += dx) if (!skip(x, y)) pegs.push({ x, y });
  };
  band(6.2, 3.3, 0.46, 0.62);
  band(0.1, -2.5, 0.44, 0.66, (x, y) => y < -2.2 && Math.abs(pmod(x + XW, TW) - TW / 2) > TW / 2 - 0.2);
  const segs = []; // static walls: { ax, ay, bx, by, r }
  const seg = (ax, ay, bx, by, r = 0.06) => segs.push({ ax, ay, bx, by, r });
  // three funnels above the spinners
  for (const cx of [-2.75, 0, 2.75]) { seg(cx - 1.25, 2.85, cx - 0.32, 2.05); seg(cx + 1.25, 2.85, cx + 0.32, 2.05); }
  // tube dividers (the walls go a little above the tube tops)
  for (let i = 0; i <= NT; i++) { const x = -XW + i * TW; seg(x, TUBE_TOP + 0.35, x, TUBE_BOT, 0.05); }
  seg(-XW, 8, -XW, TUBE_TOP, 0.05); seg(XW, 8, XW, TUBE_TOP, 0.05);
  // spinners: whole turns per loop (seamless)
  const spinners = [-2.75, 0, 2.75].map((cx, i) => ({ cx, cy: 1.15, L: 0.85, n: 3, w: ((i % 2 ? -1 : 1) * TAU * 42) / LOOP, a0: i * 0.7 }));
  return { pegs, segs, spinners };
}

function closest(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const u = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return [ax + dx * u, ay + dy * u];
}

function simulate({ pegs, segs, spinners }) {
  const grid = new Map(), cell = 0.5, key = (i, j) => i * 1000 + j;
  pegs.forEach((p, k) => { const kk = key(Math.floor(p.x / cell), Math.floor(p.y / cell)); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(k); });
  const r = rng(31337), balls = [], RATE = 15;
  for (let i = 0; i < RATE * LOOP; i++) {
    const ts = i / RATE + (r() - 0.5) * 0.04, em = i % 3;
    let x = [-2.75, 0, 2.75][em] + (r() - 0.5) * 0.35, y = 7.35, vx = (r() - 0.5) * 1.2, vy = -1.5 - r();
    const path = [], hits = [];
    let t = ts, next = ts, ok = false, nextHitOk = 0;
    while (t < ts + 9) {
      vy -= G * DT; x += vx * DT; y += vy * DT; t += DT;
      // pegs
      const ci = Math.floor(x / cell), cj = Math.floor(y / cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of grid.get(key(ci + a, cj + b)) ?? []) {
        const p = pegs[k], dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
        if (d < RB + RP && d > 1e-6) {
          const nx = dx / d, ny = dy / d; x = p.x + nx * (RB + RP); y = p.y + ny * (RB + RP);
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            vx -= 1.55 * vn * nx; vy -= 1.55 * vn * ny; vx += (r() - 0.5) * 0.12; // a tiny nudge so no ball balances on a peg
            if (-vn > 2.2 && t > nextHitOk) { hits.push({ t, k, x: p.x, y: p.y }); nextHitOk = t + 0.08; }
          }
        }
      }
      // static walls
      for (const s of segs) {
        if (y > Math.max(s.ay, s.by) + 0.4 || y < Math.min(s.ay, s.by) - 0.4) continue;
        const [qx, qy] = closest(x, y, s.ax, s.ay, s.bx, s.by), dx = x - qx, dy = y - qy, d = Math.hypot(dx, dy);
        if (d < RB + s.r && d > 1e-6) {
          const nx = dx / d, ny = dy / d; x = qx + nx * (RB + s.r); y = qy + ny * (RB + s.r);
          const vn = vx * nx + vy * ny; if (vn < 0) { vx -= 1.4 * vn * nx; vy -= 1.4 * vn * ny; vx *= 0.985; vy *= 0.985; }
        }
      }
      // spinners
      for (const sp of spinners) {
        const dx0 = x - sp.cx, dy0 = y - sp.cy; if (dx0 * dx0 + dy0 * dy0 > (sp.L + RB + 0.2) ** 2) continue;
        const ang = sp.a0 + sp.w * t;
        for (let k = 0; k < sp.n; k++) {
          const a = ang + (k * TAU) / sp.n, bx = sp.cx + Math.cos(a) * sp.L, by = sp.cy + Math.sin(a) * sp.L;
          const [qx, qy] = closest(x, y, sp.cx, sp.cy, bx, by), dx = x - qx, dy = y - qy, d = Math.hypot(dx, dy);
          if (d < RB + 0.07 && d > 1e-6) {
            const nx = dx / d, ny = dy / d; x = qx + nx * (RB + 0.07); y = qy + ny * (RB + 0.07);
            const cvx = -sp.w * (qy - sp.cy), cvy = sp.w * (qx - sp.cx), rvx = vx - cvx, rvy = vy - cvy, vn = rvx * nx + rvy * ny;
            if (vn < 0) { vx -= 1.5 * vn * nx; vy -= 1.5 * vn * ny; }
          }
        }
        const dc = Math.hypot(x - sp.cx, y - sp.cy); // the hub
        if (dc < RB + 0.16) { const nx = (x - sp.cx) / dc, ny = (y - sp.cy) / dc, vn = vx * nx + vy * ny; x = sp.cx + nx * (RB + 0.16); y = sp.cy + ny * (RB + 0.16); if (vn < 0) { vx -= 1.5 * vn * nx; vy -= 1.5 * vn * ny; } }
      }
      const sp2 = Math.hypot(vx, vy); if (sp2 > 11) { vx *= 11 / sp2; vy *= 11 / sp2; }
      if (t >= next) { path.push(x, y); next += SAMPLE; }
      if (y < TUBE_TOP - 0.1) { ok = true; break; }
    }
    if (!ok) continue;
    const tube = Math.max(0, Math.min(NT - 1, Math.floor((x + XW) / TW)));
    const arrive = t, ph = pmod(arrive, CYCLE);
    if (ph > CYCLE + HOLD[0] || ph < HOLD[1]) continue; // keep the flush clean
    balls.push({ ts, path, hits, tube, arrive, ax: x, avx: vx, avy: vy });
  }
  // stacking: slot by arrival order within its tube and cycle
  const counts = {};
  balls.sort((a, b) => pmod(a.arrive, LOOP) - pmod(b.arrive, LOOP));
  for (const b of balls) {
    const cyc = Math.floor(pmod(b.arrive, LOOP) / CYCLE), k = `${cyc}:${b.tube}`;
    b.slot = counts[k] = (counts[k] ?? -1) + 1; b.cycle = cyc;
  }
  return { balls, counts };
}

const slotPos = (tube, slot) => {
  const row = Math.floor(slot / 4), col = slot % 4, cx = -XW + (tube + 0.5) * TW;
  return [cx + (col - 1.5) * 0.265 + (row % 2 ? 0.066 : -0.066), TUBE_BOT + RB + 0.02 + row * 0.235];
};

export function ballDrop(renderer) {
  const lay = layout(), { balls, counts } = simulate(lay);
  const scene = new THREE.Scene();
  const bg = document.createElement("canvas"); bg.width = 540; bg.height = 960;
  { const g = bg.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 960); gr.addColorStop(0, "#1b1446"); gr.addColorStop(0.5, "#120f33"); gr.addColorStop(1, "#0a0a1f"); g.fillStyle = gr; g.fillRect(0, 0, 540, 960);
    for (const [x, y, c] of [[120, 220, "rgba(155,93,229,0.35)"], [430, 520, "rgba(58,134,255,0.28)"], [200, 820, "rgba(255,77,94,0.22)"]]) { const rg = g.createRadialGradient(x, y, 0, x, y, 300); rg.addColorStop(0, c); rg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = rg; g.fillRect(0, 0, 540, 960); }
    g.fillStyle = "rgba(255,255,255,0.05)"; for (let y = 10; y < 960; y += 22) for (let x = 10; x < 540; x += 22) g.fillRect(x, y, 2, 2); }
  const bgt = new THREE.CanvasTexture(bg); bgt.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 18.2), new THREE.MeshStandardMaterial({ map: bgt, roughness: 0.9 }));
  back.position.z = -0.45; back.receiveShadow = true; scene.add(back);
  scene.background = new THREE.Color("#0a0a1f");
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
  scene.add(new THREE.AmbientLight(0xffffff, 0.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(3, 5, 9); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 10, bottom: -10, near: 1, far: 30 }); key.shadow.radius = 4; key.shadow.bias = -0.0005;
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(20, W / H, 1, 100); camera.position.set(0, 0, 51.5); camera.lookAt(0, 0, 0);

  const gloss = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, ...o });
  // pegs (instanced, colour flashes on hits)
  const pegGeo = new THREE.CylinderGeometry(RP, RP, 0.3, 16); pegGeo.rotateX(Math.PI / 2);
  const pegs = new THREE.InstancedMesh(pegGeo, gloss("#ffffff"), lay.pegs.length); pegs.castShadow = true;
  const mtx = new THREE.Matrix4();
  lay.pegs.forEach((p, k) => { pegs.setMatrixAt(k, mtx.makeTranslation(p.x, p.y, 0)); pegs.setColorAt(k, new THREE.Color(0.42, 0.45, 0.62)); });
  scene.add(pegs);
  // walls: capsules
  const wallMat = gloss("#8f98c8"), addCapsule = (s, mat) => {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay), m = new THREE.Mesh(new THREE.CapsuleGeometry(s.r, len, 6, 16), mat);
    m.position.set((s.ax + s.bx) / 2, (s.ay + s.by) / 2, 0); m.rotation.z = Math.atan2(s.by - s.ay, s.bx - s.ax) - Math.PI / 2; m.castShadow = true; scene.add(m);
  };
  lay.segs.forEach((s, i) => addCapsule(s, i < 6 ? gloss(COLS[[0, 0, 2, 2, 4, 4][i]]) : wallMat));
  // tubes: glass fronts, coloured rims and gates
  const glass = new THREE.MeshPhysicalMaterial({ color: "#cfe6ff", roughness: 0.05, transparent: true, opacity: 0.05, depthWrite: false });
  const gates = [];
  for (let i = 0; i < NT; i++) {
    const cx = -XW + (i + 0.5) * TW;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(TW - 0.1, TUBE_TOP - TUBE_BOT + 0.3), glass); front.position.set(cx, (TUBE_TOP + TUBE_BOT) / 2, 0.28); scene.add(front);
    const hl = new THREE.Mesh(new THREE.PlaneGeometry(0.06, TUBE_TOP - TUBE_BOT), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.12 })); hl.position.set(cx - TW / 2 + 0.22, (TUBE_TOP + TUBE_BOT) / 2, 0.29); scene.add(hl);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(TW - 0.12, 0.14, 0.5), gloss(COLS[i], { emissive: new THREE.Color(COLS[i]), emissiveIntensity: 0.6 })); rim.position.set(cx, TUBE_TOP + 0.38, 0); scene.add(rim);
    const gate = new THREE.Mesh(new THREE.BoxGeometry(TW - 0.12, 0.16, 0.5), gloss(COLS[i])); gate.position.set(cx, TUBE_BOT - 0.08, 0); gate.castShadow = true; scene.add(gate); gates.push({ m: gate, cx });
  }
  // pipes on top
  for (const cx of [-2.75, 0, 2.75]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.4, 24, 1, true), gloss("#c8cfe8", { side: THREE.DoubleSide })); pipe.position.set(cx, 8.2, 0); scene.add(pipe);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.06, 10, 28), gloss("#ffffff")); lip.rotation.x = Math.PI / 2; lip.position.set(cx, 7.5, 0); scene.add(lip);
  }
  // spinners
  const spinMeshes = lay.spinners.map((sp, i) => {
    const g = new THREE.Group(); g.position.set(sp.cx, sp.cy, 0);
    for (let k = 0; k < sp.n; k++) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, sp.L, 4, 12), gloss(COLS[[1, 3, 5][i]])); arm.rotation.z = (k * TAU) / sp.n - Math.PI / 2; arm.position.set(Math.cos((k * TAU) / sp.n) * sp.L / 2, Math.sin((k * TAU) / sp.n) * sp.L / 2, 0); arm.castShadow = true; g.add(arm); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.36, 24), gloss("#ffffff")); hub.rotation.x = Math.PI / 2; g.add(hub);
    scene.add(g); return g;
  });

  // balls (instanced, coloured by tube)
  const ballGeo = new THREE.SphereGeometry(RB, 20, 14);
  const ballMesh = new THREE.InstancedMesh(ballGeo, gloss("#ffffff", { roughness: 0.22, clearcoat: 0.6 }), balls.length * 2); ballMesh.castShadow = true; ballMesh.frustumCulled = false;
  const ballCol = COLS.map((c) => new THREE.Color(c));
  scene.add(ballMesh);
  // pops: small sparks at peg hits
  const hitList = balls.flatMap((b) => b.hits.map((h) => ({ ...h, c: b.tube }))).sort((a, b) => a.t - b.t);
  const NB = 1200, bins = Array.from({ length: NB }, () => []);
  for (const h of hitList) bins[Math.floor(pmod(h.t, LOOP) / LOOP * NB) % NB].push(h);
  const MAXP = 1400, ppos = new Float32Array(MAXP * 3), pcol = new Float32Array(MAXP * 3);
  const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute("position", new THREE.BufferAttribute(ppos, 3)); pgeo.setAttribute("color", new THREE.BufferAttribute(pcol, 3));
  const sc = document.createElement("canvas"); sc.width = sc.height = 32;
  { const g = sc.getContext("2d"), rg = g.createRadialGradient(16, 16, 0, 16, 16, 16); rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(0.4, "rgba(255,255,255,0.6)"); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, 32, 32); }
  const pts = new THREE.Points(pgeo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(sc), size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts);

  const base = new THREE.Color(0.42, 0.45, 0.62), tmp = new THREE.Color(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const FALL_IN = (b) => { // the drop inside the tube to its slot: time and the motion
    const [sx, sy] = slotPos(b.tube, b.slot), h = TUBE_TOP - 0.1 - sy, v0 = -b.avy;
    const T = (-v0 + Math.sqrt(v0 * v0 + 2 * G * h)) / G; return { sx, sy, T };
  };
  balls.forEach((b) => { b.fall = FALL_IN(b); });
  const update = (t) => {
    let n = 0;
    for (const b of balls) {
      let x = null, y = null;
      // in flight (with wrap: the ball may have started in the previous loop)
      for (const lt of [t, t + LOOP]) {
        const a = lt - b.ts, len = b.path.length / 2;
        if (a >= 0 && a < len * SAMPLE) { const f = a / SAMPLE, i = Math.min(len - 2, Math.floor(f)), u = f - i; x = b.path[2 * i] + (b.path[2 * i + 2] - b.path[2 * i]) * u; y = b.path[2 * i + 1] + (b.path[2 * i + 3] - b.path[2 * i + 1]) * u; break; }
        if (a >= len * SAMPLE) {
          // in its tube: falling to its slot, resting, then flushed at the end of its cycle
          const since = lt - b.arrive, flushAt = (b.cycle + 1) * CYCLE - pmod(b.arrive, LOOP) + 0; // seconds after arrival
          if (since < 0) break;
          const { sx, sy, T } = b.fall;
          if (since < T) { const u = since / T; x = b.ax + (sx - b.ax) * Math.min(1, u * 1.6); y = TUBE_TOP - 0.1 + b.avy * since - 0.5 * G * since * since; y = Math.max(y, sy); }
          else if (since < flushAt) { const k = since - T; x = sx; y = sy + Math.abs(Math.sin(k * 22)) * 0.06 * Math.exp(-k * 9); }
          else { const k = since - flushAt; x = sx; y = sy - 0.5 * G * k * k; if (y < -10.5) { x = null; } }
          break;
        }
      }
      if (x === null || y === null) continue;
      ballMesh.setMatrixAt(n, mtx.compose(v.set(x, y, 0), q, one)); ballMesh.setColorAt(n, ballCol[b.tube]); n++;
    }
    ballMesh.count = n; ballMesh.instanceMatrix.needsUpdate = true; if (ballMesh.instanceColor) ballMesh.instanceColor.needsUpdate = true;
    // gates open for the flush
    const ph = pmod(t, CYCLE), open = ph < 1.0 ? Math.min(1, ph / 0.12) * (ph > 0.75 ? 1 - (ph - 0.75) / 0.25 : 1) : 0;
    gates.forEach((g, i) => { g.m.position.x = g.cx + (i % 2 ? 1 : -1) * open * (TW - 0.15); g.m.scale.x = 1 - open * 0.6; });
    // spinners
    lay.spinners.forEach((sp, i) => { spinMeshes[i].rotation.z = sp.a0 + sp.w * t; });
    // peg flashes + pops
    const heat = new Map();
    let p = 0;
    const b0 = Math.floor(pmod(t - 0.3, LOOP) / LOOP * NB);
    for (let j = 0; j <= Math.ceil(0.3 / LOOP * NB) + 1; j++) for (const h of bins[(b0 + j) % NB]) {
      const age = pmod(t - h.t, LOOP); if (age > 0.3) continue;
      const e = Math.max(0, 1 - age / 0.3); if (!heat.has(h.k) || heat.get(h.k).e < e) heat.set(h.k, { e, c: h.c });
      if (age < 0.22) for (let s = 0; s < 6 && p < MAXP; s++, p++) {
        const a = (s / 6) * TAU + h.k, rr = 0.12 + Math.sqrt(age) * 0.75, f = (1 - age / 0.22) * 1.6;
        ppos[3 * p] = h.x + Math.cos(a) * rr; ppos[3 * p + 1] = h.y + Math.sin(a) * rr; ppos[3 * p + 2] = 0.2;
        tmp.set(COLS[h.c]); pcol[3 * p] = tmp.r * f; pcol[3 * p + 1] = tmp.g * f; pcol[3 * p + 2] = tmp.b * f;
      }
    }
    for (let k = p; k < MAXP; k++) { ppos[3 * k + 2] = -50; }
    pgeo.attributes.position.needsUpdate = true; pgeo.attributes.color.needsUpdate = true; pgeo.setDrawRange(0, p);
    lay.pegs.forEach((_, k) => { const hh = heat.get(k); if (hh) { tmp.set(COLS[hh.c]).multiplyScalar(1 + 2.5 * hh.e); pegs.setColorAt(k, tmp.lerp(base, 1 - hh.e)); } else pegs.setColorAt(k, base); });
    pegs.instanceColor.needsUpdate = true;
  };
  const draw = postFX(renderer, scene, camera, { bloom: 0.4, radius: 0.4, threshold: 0.9, sat: 1.3, contrast: 1.1, vignette: 0.16 });
  const per = Object.entries(counts).map(([k, c]) => `${k}=${c + 1}`).join(" ");
  console.log(`vox balls: kept ${balls.length}, pegs ${lay.pegs.length}, hits ${hitList.length}, per cycle:tube ${per}`);
  return { scene, camera, update, draw, blur: { n: 3, shutter: 0.5 / 30 }, info: { balls: balls.length } };
}
