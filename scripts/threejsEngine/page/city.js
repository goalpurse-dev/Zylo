// THE CITY KIT (reusable pieces, Blender units: x / y ground, z up). A city = blocks of skyscrapers around a plaza and
// avenues; every piece is a function (tower, plaza, street, searchlight + beam, billboard with a live counter, clock
// tower, hatch, police car, taxi, tank, tree, lamp post) and the crowd is instanced (hundreds of blocky people stay
// fast). Light per shot: "day" | "sunset" | "night" (shot.tod), with a haze. Deterministic: fixed seeds, f(t) only.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { b2t, bEulerQuat, rng } from "./coords.js";
import { CAL } from "./lights.js";
import { buildGiant } from "./giant.js";

const D2R = Math.PI / 180;
const C = (h) => new THREE.Color(h);
// ---------------------------------------------------------------- textures (one canvas each, cached)
const TEX = {};
function windowTex(style, night, glowOnly = false) {
  const key = style + (night ? "_n" : "_d") + (glowOnly ? "_g" : "");
  if (TEX[key]) return TEX[key];
  const S = { concrete: ["#e9e6df", "#c9d3dc", "#2a3646"], brick: ["#9a5a3e", "#c9d3dc", "#2a2a33"], glass: ["#3f6fa8", "#7fb0de", "#1c2a40"], sand: ["#d8c7a4", "#c9d3dc", "#2a3040"] }[style];
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256;
  const g = cv.getContext("2d"), r = rng(style.length * 97 + (night ? 7 : 0));
  g.fillStyle = glowOnly ? "#000000" : S[0]; g.fillRect(0, 0, 256, 256);   // glowOnly: the emissive map (lit windows on black)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const lit = night && r() < 0.32;
    g.fillStyle = night ? (lit ? (r() < 0.5 ? "#ffd98a" : "#fff0c4") : glowOnly ? "#000000" : S[2]) : (style === "glass" ? S[1] : r() < 0.15 ? S[2] : S[1]);
    if (style === "glass") g.fillRect(x * 32 + 2, y * 32 + 3, 28, 26); else g.fillRect(x * 32 + 8, y * 32 + 7, 16, 19);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return (TEX[key] = t);
}
function plazaTex() {
  if (TEX.plaza) return TEX.plaza;
  const cv = document.createElement("canvas"); cv.width = cv.height = 1024;
  const g = cv.getContext("2d");
  g.fillStyle = "#d9cdb8"; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = "rgba(120,105,90,0.35)"; g.lineWidth = 2;
  for (let k = 0; k <= 1024; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 1024); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(1024, k); g.stroke(); }
  g.strokeStyle = "#5a5148"; g.lineWidth = 7;
  for (const rr of [70, 150, 240, 340, 450]) { g.beginPath(); g.arc(512, 512, rr, 0, Math.PI * 2); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (TEX.plaza = t);
}
function textTex(lines, w = 512, h = 256, bg = "#1a3e8a", fg = "#ffffff", accent = "#ff5a3c") {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.textAlign = "center"; g.textBaseline = "middle";
  lines.forEach(([txt, size, col], i) => { g.font = `900 ${size}px 'Archivo Black','Arial Black',sans-serif`; g.fillStyle = col === "a" ? accent : col ?? fg; g.fillText(txt, w / 2, (h * (i + 1)) / (lines.length + 1)); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a SOFT BEAM: additive, brightest where the cone faces the lens (its axis), soft at the edges, fading along its length
export function softBeamMaterial(len, color = [1.0, 0.96, 0.86]) {
  return new THREE.ShaderMaterial({
    uniforms: { intensity: { value: 0.1 }, color: { value: new THREE.Color(...color) }, len: { value: len } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; uniform float len;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y / len; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vY; uniform float intensity; uniform vec3 color;
      void main(){ float soft = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float fade = pow(clamp(1.0 - vY, 0.0, 1.0), 1.4) * smoothstep(0.0, 0.03, vY);
        gl_FragColor = vec4(color * intensity * soft * fade, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}

// ---------------------------------------------------------------- the kit
class Kit {
  constructor(scene) { this.scene = scene; this.root = new THREE.Group(); this.root.name = "city"; scene.add(this.root); this.mats = new Map(); this.towers = []; this.beams = []; this.fx = []; }
  m(hex, rough = 0.7, metal = 0, emit = null, es = 0) {
    const k = [hex, rough, metal, emit, es].join("|");
    if (!this.mats.has(k)) { const M = new THREE.MeshStandardMaterial({ color: C(hex), roughness: rough, metalness: metal }); if (emit) { M.emissive = C(emit); M.emissiveIntensity = es; } this.mats.set(k, M); }
    return this.mats.get(k);
  }
  put(mesh, at, rot = null, { solid = true, shadow = true, parent = null } = {}) {
    mesh.position.copy(b2t(at));
    if (rot) mesh.quaternion.copy(bEulerQuat(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R));
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.userData.solid = solid;
    (parent ?? this.root).add(mesh);
    return mesh;
  }
  box(size, at, m, bev = 0.05, rot = null, o = {}) {
    const [x, y, z] = size, r = Math.min(bev, x / 2 - 1e-3, y / 2 - 1e-3, z / 2 - 1e-3);
    return this.put(new THREE.Mesh(r > 0.01 ? new RoundedBoxGeometry(x, z, y, 2, r) : new THREE.BoxGeometry(x, z, y), m), at, rot, o);
  }
  cyl(r, h, at, m, v = 16, rot = null, o = {}) { return this.put(new THREE.Mesh(new THREE.CylinderGeometry(o.r2 ?? r, r, h, v), m), at, rot, o); }
  sph(r, at, m, sc = [1, 1, 1], o = {}) { const s = this.put(new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), m), at, null, o); s.scale.set(sc[0], sc[2], sc[1]); return s; }
  group(at, rotZ = 0, s = 1) { const g = new THREE.Group(); g.position.copy(b2t(at)); g.quaternion.copy(bEulerQuat(0, 0, rotZ * D2R)); g.scale.setScalar(s); this.root.add(g); return g; }
}

export const CITY = {
  /** a skyscraper: w x d footprint, h tall, a window style; a darker crown band; night windows lit by seed */
  tower(K, at, w, d, h, style = "concrete") {
    const mats = { day: new THREE.MeshStandardMaterial({ map: windowTex(style, false).clone(), roughness: 0.8 }), night: new THREE.MeshStandardMaterial({ map: windowTex(style, true).clone(), emissiveMap: windowTex(style, true, true).clone(), emissive: C("#ffffff"), emissiveIntensity: 1.2, roughness: 0.8 }) };
    for (const M of Object.values(mats)) for (const t of [M.map, M.emissiveMap].filter(Boolean)) { t.repeat.set(Math.max(1, w / 9), Math.max(1, h / 9)); t.needsUpdate = true; }
    const mesh = K.box([w, d, h], [at[0], at[1], h / 2], mats.day, 0.02);
    K.box([w + 0.6, d + 0.6, 2.2], [at[0], at[1], h + 1.1], K.m(style === "brick" ? "#6e3c2a" : "#8d8a84", 0.8), 0.1);
    K.towers.push({ mesh, mats });
    return mesh;
  },
  plaza(K, r = 46) {
    const m = new THREE.MeshStandardMaterial({ map: plazaTex(), roughness: 0.85 });
    return K.put(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.3, 96), m), [0, 0, 0.15], null, { solid: false, shadow: false });
  },
  ground(K) {
    K.box([1200, 1200, 0.2], [0, 0, -0.1], K.m("#6d6f76", 0.9), 0, null, { solid: false, shadow: false });   // asphalt
    for (const s of [-1, 1]) for (const ax of [0, 1]) for (let k = -30; k <= 30; k++) {   // lane dashes on the 2 avenues
      const p = k * 12, at = ax ? [p, s * 3, 0.03] : [s * 3, p, 0.03];
      if (Math.abs(p) < 60) continue;
      K.box(ax ? [5, 0.4, 0.04] : [0.4, 5, 0.04], at, K.m("#f2f0e6", 0.6), 0, null, { solid: false, shadow: false });
    }
  },
  sidewalk(K, x0, x1, y0, y1) { return K.box([x1 - x0, y1 - y0, 0.4], [(x0 + x1) / 2, (y0 + y1) / 2, 0.2], K.m("#d8d6d0", 0.85), 0, null, { solid: false, shadow: false }); },
  hatch(K, at, r = 1.6) {
    K.cyl(r, 0.08, [at[0], at[1], (at[2] ?? 0) + 0.05], K.m("#8c8a86", 0.4, 0.5), 32, null, { solid: false });
    K.cyl(r * 1.12, 0.05, [at[0], at[1], (at[2] ?? 0) + 0.03], K.m("#f2c418", 0.6), 32, null, { solid: false });
  },
  shutter(K, at, w = 6, h = 5, rotZ = 0) {
    const g = K.group(at, rotZ);
    for (let k = 0; k < 10; k++) K.box([w, 0.2, h / 10 - 0.05], [0, 0, (k + 0.5) * (h / 10)], K.m(k % 2 ? "#6c6f74" : "#7d8085", 0.5, 0.6), 0, null, { parent: g });
    return g;
  },
  tree(K, at, s = 1) {
    const g = K.group(at, 0, s);
    K.cyl(0.35, 4.5, [0, 0, 2.25], K.m("#6b4a2e", 0.9), 10, null, { parent: g });
    for (const [r, p] of [[2.6, [0, 0, 6.0]], [1.9, [1.1, 0.5, 6.9]], [1.8, [-1.0, -0.6, 6.6]]]) K.sph(r, p, K.m("#5fb04a", 0.85), [1, 1, 0.9], { parent: g });
    return g;
  },
  lampPost(K, at) { K.cyl(0.18, 9, [at[0], at[1], 4.5], K.m("#2e3238", 0.5, 0.6), 10); K.box([2.6, 0.3, 0.3], [at[0] + 1.2, at[1], 9], K.m("#2e3238", 0.5, 0.6)); },
  car(K, at, rotZ, kind = "taxi") {
    const g = K.group(at, rotZ), col = { taxi: "#f2c01a", police: "#f4f4f2", sedan: "#3d6fc0" }[kind];
    K.box([4.6, 2.2, 1.3], [0, 0, 0.95], K.m(col, 0.4, 0.2), 0.25, null, { parent: g });
    K.box([2.7, 2.0, 1.0], [-0.2, 0, 2.05], K.m(kind === "police" ? "#f4f4f2" : col, 0.4, 0.2), 0.25, null, { parent: g });
    K.box([2.8, 2.05, 0.6], [-0.2, 0, 2.0], K.m("#2a3a4c", 0.1, 0.3), 0.1, null, { parent: g });
    if (kind === "police") { K.box([4.62, 2.22, 0.35], [0, 0, 1.0], K.m("#1e3f9a", 0.4), 0.05, null, { parent: g }); K.box([0.4, 1.2, 0.25], [-0.2, 0, 2.7], K.m("#e8303a", 0.3, 0, "#ff2030", 2.5), 0.05, null, { parent: g }); }
    if (kind === "taxi") K.box([0.9, 0.5, 0.35], [-0.2, 0, 2.7], K.m("#fffbe0", 0.3, 0, "#fff2b0", 0.6), 0.05, null, { parent: g });
    for (const sx of [-1.5, 1.5]) for (const sy of [-1.1, 1.1]) K.cyl(0.55, 0.4, [sx, sy, 0.55], K.m("#1c1c1e", 0.8), 14, [90, 0, 0], { parent: g });
    return g;
  },
  tank(K, at, rotZ, aimDeg = 25) {
    const g = K.group(at, rotZ), M = K.m("#4f6b33", 0.8), D = K.m("#3c5228", 0.85);
    K.box([9, 5, 2.2], [0, 0, 1.4], M, 0.3, null, { parent: g });
    for (const s of [-1, 1]) K.box([9.6, 1.3, 1.6], [0, s * 2.8, 0.8], D, 0.3, null, { parent: g });
    const tur = new THREE.Group(); tur.position.copy(b2t([0.5, 0, 3.0])); g.add(tur);
    K.box([4.2, 3.6, 1.6], [0, 0, 0], M, 0.3, null, { parent: tur });
    const barrel = K.cyl(0.32, 9, [4.2 + 0.5, 0, 0.2], D, 12, [0, 90 - aimDeg, 0], { parent: tur });
    const flash = K.sph(1.4, [9.2, 0, 2.2 + 0.2], K.m("#fff1b0", 0.3, 0, "#ffd060", 6), [1.4, 1, 1], { parent: tur, solid: false, shadow: false });
    flash.visible = false;
    return { g, tur, barrel, flash };
  },
  /** a searchlight on a stand + its beam (an additive soft cone); aim = a world point */
  searchlight(K, at, aim, len = 260) {
    const g = K.group(at);
    K.box([1.6, 1.6, 2.0], [0, 0, 1.0], K.m("#2c3a52", 0.5, 0.4), 0.1, null, { parent: g });
    K.cyl(1.0, 1.4, [0, 0, 2.6], K.m("#d8dbe0", 0.3, 0.7), 18, null, { parent: g });
    const from = b2t([at[0], at[1], at[2] + 2.8]), to = b2t(aim), dir = to.clone().sub(from).normalize();
    const geo = new THREE.CylinderGeometry(9, 0.5, len, 32, 12, true); geo.translate(0, len / 2, 0);
    const mat = softBeamMaterial(len);
    const beam = new THREE.Mesh(geo, mat); beam.position.copy(from); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); beam.userData.solid = false; beam.name = "beam";
    beam.userData.bloom = false;
    K.scene.add(beam); K.beams.push(beam);
    return beam;
  },
  /** the big screen: "NIGHTS SURVIVED" / "FOUND" with live numbers; face = the side it faces (deg about z) */
  billboard(K, at, w, h, rotZ, counts = { survived: 2911, found: 214 }) {
    const g = K.group(at, rotZ);
    K.box([w + 0.8, 0.8, h + 0.8], [0, 0, 0], K.m("#1c1c20", 0.5), 0.1, null, { parent: g });
    const tex = textTex([["NIGHTS SURVIVED", 46], [String(counts.survived), 110, "#ffd23f"], ["FOUND: " + counts.found, 52, "a"]], 512, 384);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: C("#ffffff"), emissiveIntensity: 0.9, roughness: 0.4 }));
    screen.position.copy(b2t([0, -0.45, 0])); g.add(screen);
    return { g, screen, set: (c) => { screen.material.map = screen.material.emissiveMap = textTex([["NIGHTS SURVIVED", 46], [String(c.survived), 110, "#ffd23f"], ["FOUND: " + c.found, 52, "a"]], 512, 384); screen.material.needsUpdate = true; } };
  },
  /** the giant stand: a low blue platform, a ring of blue barriers, a blue bus and a DO NOT TOUCH sign */
  stand(K, at, r = 9) {
    K.cyl(r * 0.7, 0.6, [at[0], at[1], at[2] + 0.3], K.m("#2b4f9a", 0.6), 40);
    for (let k = 0; k < 22; k++) { const a = (k / 22) * Math.PI * 2; K.box([r * 0.3, 0.3, 1.4], [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2] + 0.7], K.m("#2f5fd0", 0.5), 0.05, [0, 0, (a * 180) / Math.PI + 90]); }
    const bus = K.group([at[0], at[1] - r * 0.25, at[2] + 0.6], 0);
    K.box([9, 3.6, 3.4], [0, 0, 1.9], K.m("#1e3f9a", 0.5, 0.2), 0.3, null, { parent: bus });
    K.box([9.05, 3.65, 1.0], [0, 0, 2.6], K.m("#e8eef8", 0.5), 0.1, null, { parent: bus });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.8), new THREE.MeshStandardMaterial({ map: textTex([["DO NOT", 70], ["TOUCH", 70]], 256, 128, "#1e3f9a"), roughness: 0.5 }));
    sign.position.copy(b2t([at[0], at[1] - r * 0.25 - 1.86, at[2] + 2.6])); K.root.add(sign);
  },
  /** a clock face on a tower wall at hh:mm */
  clock(K, at, r, rotZ, hh = 9, mm = 0) {
    const g = K.group(at, rotZ);
    K.cyl(r, 0.4, [0, 0, 0], K.m("#f4efe2", 0.5), 48, [90, 0, 0], { parent: g });
    K.cyl(r * 1.08, 0.3, [0, 0.1, 0], K.m("#3a2a1c", 0.5), 48, [90, 0, 0], { parent: g });
    const hand = (len, wdt, deg) => { const p = new THREE.Group(); p.position.copy(b2t([0, -0.35, 0])); p.quaternion.copy(bEulerQuat(0, deg * D2R, 0)); g.add(p); K.box([wdt, 0.12, len], [0, 0, len / 2], K.m("#1a1a1a", 0.5), 0.02, null, { parent: p }); };
    hand(r * 0.55, r * 0.09, ((hh % 12) + mm / 60) * 30); hand(r * 0.8, r * 0.06, mm * 6);
    return g;
  },
};

// ---------------------------------------------------------------- THE CROWD (instanced blocky people, 8 body variants)
const SHIRTS = ["#e84a5f", "#3d8bfd", "#2fbf71", "#f2c01a", "#a45ee5", "#ff8a3c", "#f4f4f2", "#2b2d42", "#ff5fa2", "#22b5a3", "#8bd3a0", "#c0392b"];
const SKINS = ["#f3c9a1", "#e0ac69", "#c68642", "#8d5524", "#f6d2b0", "#ffdbac"];
const LEGS = ["#2d4a7a", "#3a3f5c", "#1e1e24", "#5a3a24", "#6e747c", "#2c5a30", "#7a2e3a"];
const HAIRS = ["#2a1a10", "#4a2c1c", "#9a6440", "#e8c15a", "#1e1a18", "#b5562a", "#d8d8dc"];
const HATS = ["#1c1c22", "#c0392b", "#2e6f95", "#f2c01a", "#3e7b4f", "#f4f4f2"];
// variant: [name, height (legs) k, torso width k, torso height k, head k, extras]
export const BODY_VARIANTS = [
  ["kid", 0.78, 0.92, 0.9, 1.08, []],
  ["tall", 1.28, 1.0, 1.12, 1.0, ["hair"]],
  ["broad", 1.05, 1.38, 1.05, 1.02, []],
  ["thin", 1.32, 0.8, 1.15, 0.95, ["hair"]],
  ["long_hair_skirt", 1.08, 0.95, 1.0, 1.0, ["longhair", "skirt"]],
  ["cap", 1.1, 1.05, 1.0, 1.0, ["cap"]],
  ["top_hat", 1.15, 1.08, 1.08, 1.0, ["tophat"]],
  ["long_coat", 1.15, 1.12, 1.45, 1.0, ["hair"]],
];
export class Crowd {
  constructor(scene, n, seed = 5) {
    this.n = n; this.r = rng(seed);
    const part = (w, d, h) => new THREE.BoxGeometry(w, h, d);
    const M = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    const G = { head: part(1.0, 1.0, 1.0), torso: part(1.6, 0.8, 1.5), arm: part(0.6, 0.6, 1.5), leg: part(0.75, 0.75, 1.5),
      hair: part(1.08, 1.08, 0.35), longhair: part(1.06, 0.4, 1.3), skirt: part(1.75, 0.95, 0.75), cap: part(1.06, 1.06, 0.3), brim: part(0.9, 0.5, 0.08), tophat: new THREE.CylinderGeometry(0.42, 0.42, 1.1, 14) };
    this.meshes = {};
    for (const [k, g] of Object.entries(G)) {
      const cnt = k === "arm" || k === "leg" ? n * 2 : n;
      const im = new THREE.InstancedMesh(g, M, cnt); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.userData.solid = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); this.meshes[k] = im;
      const z = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < cnt; i++) im.setMatrixAt(i, z);
      im.setColorAt(0, new THREE.Color(1, 1, 1));
    }
    this.people = [];
    this.tmp = new THREE.Object3D();
  }
  /** a person: home [x, y, z], walk {dir deg, speed units/s, loop s} | stands, scale (1 = a ~4.4-unit adult) */
  add(at, { dir = 0, speed = 0, loop = 6, scale = 1.25, phase = null, run = false, variant = null } = {}) {
    const r = this.r, i = this.people.length;
    if (i >= this.n) return;
    const reach = (speed * loop) / 2 + 1.5;
    if ((this.clear ?? []).some(([x, y, rr]) => Math.hypot(at[0] - x, at[1] - y) < rr + reach)) { r(); r(); r(); r(); r(); return; }
    const pick = (a) => a[Math.floor(r() * a.length)];
    const V = BODY_VARIANTS[variant ?? Math.floor(r() * BODY_VARIANTS.length)];
    const p = { at, dir, speed, loop, scale, ph: phase ?? r() * 10, run, V, shirt: pick(SHIRTS), skin: pick(SKINS), legs: pick(LEGS), hair: pick(HAIRS), hat: pick(HATS) };
    this.people.push(p);
    const c = (h) => new THREE.Color(h), m = this.meshes;
    m.head.setColorAt(i, c(p.skin)); m.torso.setColorAt(i, c(p.shirt));
    for (const s of [0, 1]) { m.arm.setColorAt(2 * i + s, c(p.V[0] === "long_coat" ? p.shirt : p.skin)); m.leg.setColorAt(2 * i + s, c(p.legs)); }
    m.hair.setColorAt(i, c(p.hair)); m.longhair.setColorAt(i, c(p.hair)); m.skirt.setColorAt(i, c(p.legs)); m.cap.setColorAt(i, c(p.hat)); m.brim.setColorAt(i, c(p.hat)); m.tophat.setColorAt(i, c("#1c1c22"));
  }
  scatter(cx, cy, r0, r1, n, opts = {}) {
    for (let k = 0; k < n; k++) { const a = this.r() * Math.PI * 2, rr = r0 + (r1 - r0) * Math.sqrt(this.r()); this.add([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, opts.z ?? 0.3], { dir: this.r() * 360, speed: this.r() < (opts.walkers ?? 0.6) ? (opts.speed ?? 2.2) : 0, loop: 4 + this.r() * 6, ...opts }); }
  }
  update(t) {
    const T = this.tmp, m = this.meshes;
    this.people.forEach((p, i) => {
      // a ping-pong walk along its direction (stays near home), legs and arms swing with the step
      const u = p.speed ? ((t + p.ph) % (2 * p.loop)) : 0, back = u > p.loop, d = p.speed ? (back ? 2 * p.loop - u : u) * p.speed - (p.loop * p.speed) / 2 : 0;
      const yaw = (p.dir + (back ? 180 : 0)) * D2R;
      const base = [p.at[0] + Math.sin(p.dir * D2R) * d, p.at[1] - Math.cos(p.dir * D2R) * d, p.at[2]];
      const sw = p.speed ? Math.sin((t + p.ph) * (p.run ? 13 : 8)) * (p.run ? 0.9 : 0.55) : 0, s = p.scale;
      const [, hk, wk, tk, headk, ex] = p.V;
      const legH = 1.5 * hk, torH = 1.5 * tk, hip = legH, top = hip + torH;
      const put = (mesh, idx, off, sc, rx = 0) => {
        T.position.copy(b2t([base[0] + (off[0] * Math.cos(yaw) - off[1] * Math.sin(yaw)) * s, base[1] + (off[0] * Math.sin(yaw) + off[1] * Math.cos(yaw)) * s, base[2] + off[2] * s]));
        T.quaternion.copy(bEulerQuat(rx, 0, yaw)); T.scale.set(sc[0] * s, sc[2] * s, sc[1] * s); T.updateMatrix(); mesh.setMatrixAt(idx, T.matrix);
      };
      put(m.leg, 2 * i, [-0.4 * wk, 0, legH / 2], [1, 1, hk], sw); put(m.leg, 2 * i + 1, [0.4 * wk, 0, legH / 2], [1, 1, hk], -sw);
      put(m.torso, i, [0, 0, hip + torH / 2], [wk, wk > 1.2 ? 1.2 : 1, tk]); put(m.head, i, [0, 0, top + 0.5 * headk], [headk, headk, headk]);
      put(m.arm, 2 * i, [-(0.8 * wk + 0.3), 0, top - 0.75], [1, 1, 1], -sw); put(m.arm, 2 * i + 1, [0.8 * wk + 0.3, 0, top - 0.75], [1, 1, 1], sw);
      const z = [0, 0, 0], has = (k) => ex.includes(k), ht = top + headk;
      put(m.hair, i, [0, 0.03, ht + 0.1], has("hair") || has("longhair") ? [headk, headk, 1] : z);
      put(m.longhair, i, [0, 0.42 * headk, ht - 0.6 * headk], has("longhair") ? [headk, 1, headk] : z);
      put(m.skirt, i, [0, 0, hip - 0.25], has("skirt") ? [wk, 1, 1] : z);
      put(m.cap, i, [0, 0, ht + 0.12], has("cap") ? [headk, headk, 1] : z); put(m.brim, i, [0, -0.7 * headk, ht + 0.02], has("cap") ? [headk, 1, 1] : z);
      put(m.tophat, i, [0, 0, ht + 0.55], has("tophat") ? [1, 1, 1] : z);
    });
    for (const im of Object.values(m)) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- light per shot (day / sunset / night) + haze
export function skyDome(scene) {
  const R = 1500, g = new THREE.SphereGeometry(R, 48, 32);
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10; m.frustumCulled = false; scene.add(m);
  m.paint = (top, horizon) => { const a = C(top), b = C(horizon), c = g.attributes.color; for (let i = 0; i < c.count; i++) { const z = Math.max(0, g.attributes.position.getY(i) / R), k = Math.pow(z, 0.55); const col = b.clone().lerp(a, k); c.setXYZ(i, col.r, col.g, col.b); } c.needsUpdate = true; };
  return m;
}
export const CITY_TOD = {
  day: { sky: ["#2f7fe0", "#cfe4f8"], fog: ["#dfe8f0", 260, 1300], sun: { rgb: [1.0, 0.95, 0.86], e: 3.2, el: 62, az: -30 }, env: [0.55, 0.62, 0.72], envK: 0.9, beams: 0.05, night: false, exposure: 1.0 },
  sunset: { sky: ["#5a4a8a", "#ff9a5a"], fog: ["#e08a5a", 160, 900], sun: { rgb: [1.0, 0.6, 0.34], e: 3.0, el: 8, az: 70 }, env: [0.8, 0.5, 0.36], envK: 0.8, beams: 0.06, night: false, exposure: 1.0 },
  haze: { sky: ["#7f8794", "#dccfb8"], fog: ["#d2c6b0", 70, 620], sun: { rgb: [1.0, 0.92, 0.8], e: 1.7, el: 50, az: -20 }, env: [0.62, 0.6, 0.56], envK: 1.0, beams: 0.08, night: false, exposure: 1.0 },
  night: { sky: ["#05081a", "#1a2448"], fog: ["#10183a", 200, 1000], sun: { rgb: [0.55, 0.65, 1.0], e: 0.45, el: 40, az: 20 }, env: [0.06, 0.07, 0.13], envK: 1.0, beams: 0.14, night: true, exposure: 1.0 },
};

// ---------------------------------------------------------------- SET: the city with a plaza (the giant's plaza)
export function city(renderer, scene, set) {
  const K = new Kit(scene), R = rng(set.seed ?? 11);
  CITY.ground(K);
  const sky = skyDome(scene);
  // the sun disc: seen only by the bloom (a glare), placed on the sky toward the sun
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(28, 24, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  sunDisc.userData.bloom = true; sunDisc.userData.solid = false; sunDisc.renderOrder = -9; sunDisc.userData.dir = new THREE.Vector3(0, 1, 0);
  scene.add(sunDisc);
  CITY.plaza(K, 46);
  // blocks of towers around the plaza and down 4 avenues (cross streets every 40 units)
  const styles = ["concrete", "brick", "glass", "sand", "concrete", "brick"];
  for (let bx = -6; bx <= 6; bx++) for (let by = -6; by <= 6; by++) {
    const cx = bx * 40, cy = by * 40;
    if (Math.hypot(cx, cy) < 70) continue;           // the plaza and its ring of street
    if (Math.abs(cx) < 12 || Math.abs(cy) < 12) continue;   // the 2 avenues
    if (Math.hypot(cx - (set.clockTower ?? [-30, 82])[0], cy - (set.clockTower ?? [-30, 82])[1]) < 24) continue;   // room for the clock tower
    const w = 16 + R() * 12, d = 16 + R() * 12, h = 50 + R() * 160 * (1 - Math.min(1, Math.hypot(cx, cy) / 320) * 0.4);
    CITY.tower(K, [cx + (R() - 0.5) * 6, cy + (R() - 0.5) * 6], w, d, h, styles[Math.floor(R() * styles.length)]);
    if (R() < 0.35) CITY.tower(K, [cx + (R() - 0.5) * 14, cy + (R() - 0.5) * 14], w * 0.6, d * 0.6, h * (0.4 + R() * 0.4), styles[Math.floor(R() * styles.length)]);
  }
  // sidewalks along the avenues, trees, lamp posts, hatches
  for (const s of [-1, 1]) {
    CITY.sidewalk(K, -400, 400, s * 9 - 2.5, s * 9 + 2.5);
    CITY.sidewalk(K, s * 9 - 2.5, s * 9 + 2.5, -400, 400);
    for (let k = -8; k <= 8; k++) {
      if (Math.abs(k) < 2) continue;
      const free = (x, y) => !(set.clear ?? []).some((c) => Math.hypot(c[0] - x, c[1] - y) < 9 && !(set.keepTrees ?? []).some((q) => Math.hypot(q[0] - x, q[1] - y) < 1));   // nothing big right in front of a lens
      if (free(k * 22 + 6, s * 9.5)) CITY.tree(K, [k * 22 + 6, s * 9.5, 0.4], 0.9);
      if (free(s * 9.5, k * 22 + 6)) CITY.tree(K, [s * 9.5, k * 22 + 6, 0.4], 0.9);
      CITY.hatch(K, [k * 22 - 4, s * 8.5, 0.42], 1.1);
      if (k % 2 === 0) { CITY.lampPost(K, [k * 22 + 14, s * 11]); }
    }
  }
  for (const [x, y] of [[-14, -4], [9, 11], [18, -20], [-24, 18], [2, -30], [30, 8]]) CITY.hatch(K, [x, y, 0.31], 1.6);
  // the plaza's things: searchlights round the giant, police cars, a billboard, the clock tower
  const giantAt = set.giantAt ?? [0, 0, 0.3];
  const sl = [];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + 0.2; sl.push(CITY.searchlight(K, [Math.cos(a) * 26, Math.sin(a) * 26, 0.3], [giantAt[0] + Math.cos(a) * 2, giantAt[1] + Math.sin(a) * 2, 55])); }
  for (const p of set.extraSearchlights ?? []) CITY.searchlight(K, [p[0], p[1], 0.3], [giantAt[0], giantAt[1], 45]);
  for (const p of set.hatches ?? []) CITY.hatch(K, [p[0], p[1], p[2] ?? 0.42], p[3] ?? 1.3);
  CITY.car(K, [16, -24, 0.3], 30, "police"); CITY.car(K, [-20, -16, 0.3], -60, "police"); CITY.car(K, [22, 14, 0.3], 120, "police");
  for (let k = 0; k < 14; k++) CITY.car(K, [(k - 7) * 18 + 4, k % 2 ? 4 : -4, 0.1], k % 2 ? 90 : -90, k % 3 ? "taxi" : "sedan");
  for (let k = 0; k < 10; k++) CITY.car(K, [k % 2 ? 4 : -4, (k - 5) * 22 + 90, 0.1], k % 2 ? 0 : 180, "taxi");
  CITY.stand(K, giantAt, 9);
  const board = CITY.billboard(K, [52, 30, 40], 26, 19, -120, set.counts);
  const CT = set.clockTower ?? [-30, 82];   // the clock tower: behind the giant as the plaza cameras see it
  CITY.tower(K, CT, 16, 16, 84, "sand");
  CITY.clock(K, [CT[0], CT[1] - 8.3, 66], 6.5, 0, 9, 0);   // on its south face (the towers are axis-aligned)
  // the army (only when a shot calls it: shot.army)
  const tanks = (set.tanks ?? [[-9, -40], [9, -39], [1, -28]]).map(([x, y]) => CITY.tank(K, [x, y, 0.3], (Math.atan2(-x, y) * 180) / Math.PI + 90, 28));
  for (const T of tanks) T.g.visible = false;
  const falling = K.box([20, 16, 30], [10, 6, 140], K.m("#b9b3a6", 0.8), 0.2); falling.visible = false; falling.userData.solid = false;
  const missiles = Array.from({ length: 6 }, () => { const m = K.cyl(0.45, 5, [0, 0, -50], K.m("#dfe2e6", 0.4, 0.5, "#ff9a3c", 1.5), 10); m.userData.solid = false; return m; });
  // the crowd
  const crowd = new Crowd(scene, set.crowd ?? 420, 7);
  crowd.clear = [...(set.clear ?? []).map((p) => [p[0], p[1], 7]), [giantAt[0], giantAt[1], 11]];
  crowd.scatter(0, 0, 10, 44, 260, { walkers: 0.7 });
  for (const s of [-1, 1]) for (let k = 0; k < 40; k++) crowd.add([s * 9 + (crowd.r() - 0.5) * 4, -300 + crowd.r() * 600, 0.45], { dir: crowd.r() < 0.5 ? 0 : 180, speed: 2.2, loop: 8 });
  for (const s of [-1, 1]) for (let k = 0; k < 40; k++) crowd.add([-300 + crowd.r() * 600, s * 9 + (crowd.r() - 0.5) * 4, 0.45], { dir: crowd.r() < 0.5 ? 90 : -90, speed: 2.2, loop: 8 });
  // the giant
  const giant = buildGiant(scene, { at: giantAt, height: set.giantH ?? 62 });
  // light
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 900 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x666055, 0.0); scene.add(hemi);
  const envs = {};
  const envOf = (rgb) => { const k = rgb.join(","); if (!envs[k]) { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), side: THREE.BackSide }))); const pm = new THREE.PMREMGenerator(renderer); envs[k] = pm.fromScene(s, 0.02).texture; pm.dispose(); } return envs[k]; };
  let curTod = null;
  const applyTod = (tod) => {
    if (tod === curTod) return; curTod = tod;
    const L = CITY_TOD[tod];
    sky.paint(L.sky[0], L.sky[1]);
    scene.fog = new THREE.Fog(C(L.fog[0]), L.fog[1], L.fog[2]);
    sun.color.setRGB(...L.sun.rgb); sun.intensity = L.sun.e * CAL.sun;
    const e = L.sun.el * D2R, a = L.sun.az * D2R;
    sun.position.copy(b2t([Math.cos(e) * Math.sin(a) * 300, -Math.cos(e) * Math.cos(a) * 300, Math.sin(e) * 300])); sun.target.position.set(0, 0, 0);
    scene.environment = envOf(L.env); scene.environmentIntensity = L.envK * CAL.env;
    for (const T of K.towers) T.mesh.material = L.night ? T.mats.night : T.mats.day;
    for (const b of K.beams) b.material.uniforms.intensity.value = L.beams * 2.2;
    sunDisc.visible = L.sun.el > 0 && !L.night;
    if (sunDisc.visible) { const e2 = L.sun.el * D2R, a2 = L.sun.az * D2R; sunDisc.userData.dir = b2t([Math.cos(e2) * Math.sin(a2), -Math.cos(e2) * Math.cos(a2), Math.sin(e2)]).normalize(); sunDisc.material.color.setRGB(...L.sun.rgb.map((x) => x * 9)); }
  };
  applyTod(set.tod ?? "day");
  const update = (t, cam, m, shot) => {
    applyTod(shot?.tod ?? set.tod ?? "day");
    sky.position.copy(cam.position);
    sunDisc.position.copy(cam.position).addScaledVector(sunDisc.userData.dir, 1300);
    const u = shot ? t - shot.t0 : t;
    crowd.update(t);
    giant.update(shot?.giant ?? {}, u);
    // the army: tanks fire on a beat, missiles fly in, the building drops on the giant
    const army = !!shot?.army;
    for (const [k, T] of tanks.entries()) { T.g.visible = army; T.flash.visible = army && ((u * 3 + k * 0.33) % 1) < 0.18; }
    missiles.forEach((M, k) => {
      const f = ((u * 0.9 + k / missiles.length) % 1);
      M.visible = army && u > 0.6;
      const from = [-60 + k * 20, -80, 4], to = [giantAt[0], giantAt[1], 30 + k * 4], p = from.map((x, j) => x + (to[j] - x) * f);
      M.position.copy(b2t(p)); M.lookAt(b2t(to)); M.rotateX(Math.PI / 2);
    });
    falling.visible = army && u > 1.2;
    if (falling.visible) { const f = Math.min(1, (u - 1.2) / 1.4); falling.position.copy(b2t([giantAt[0] + 8, giantAt[1] + 4, 140 - 90 * f * f])); falling.quaternion.copy(bEulerQuat(f * 0.6, f * 0.3, 0)); }
    if (shot?.counts) board.set(shot.counts);
    return { charLight: null };
  };
  const FX = {
    day: { haze: { color: [0.86, 0.88, 0.9], density: 0.0016, base: 0, falloff: 55, sky: 0.55 }, bloom: { strength: 0.55, radius: 0.55, min: 1.5 }, grade: "warm_day" },
    sunset: { haze: { color: [1.0, 0.62, 0.42], density: 0.0026, base: 0, falloff: 60, sky: 0.7 }, bloom: { strength: 0.7, radius: 0.6, min: 1.5 }, grade: "sunset" },
    haze: { haze: { color: [0.82, 0.78, 0.7], density: 0.006, base: 0, falloff: 80, sky: 0.85 }, bloom: { strength: 0.8, radius: 0.7, min: 1.2 }, grade: "overcast_haze" },
    night: { haze: { color: [0.05, 0.07, 0.14], density: 0.0022, base: 0, falloff: 50, sky: 0.4 }, bloom: { strength: 0.9, radius: 0.55, min: 0.9 }, grade: "night_blue" },
  };
  const fx = (shot) => FX[shot?.tod ?? set.tod ?? "day"] ?? FX.day;
  return { fx, look: { toneMapping: "linear", exposure: 0.95, sat: 1.0, con: 1.0 }, charLight: [60, 40], update, giant, crowd, board, kit: K };
}
