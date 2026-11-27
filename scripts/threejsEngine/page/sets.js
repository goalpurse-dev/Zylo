// THE SETS LIBRARY (Three.js). Modular pieces in Blender units, the same sizes and colours as our Blender street
// (blenderKit/worlds/worlds.py zw_house / zw_suburb / zw_b_* and town.py's 1.5x taller houses), and the time-of-day
// light from the v2 tables (worlds.py ZW_SKY / ZW_SKY_STD, stage_v2.py ZV_LIGHT). A new set = a new layout function
// that calls the pieces; a new time = a row in TIME. Deterministic: every "random" uses a fixed seed.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { b2t, bEulerQuat, rng } from "./coords.js";
import { Mood, LightPool } from "./mood.js";

const D2R = Math.PI / 180;
// ---------------------------------------------------------------- primitives (Blender units, Blender rotations)
class Kit {
  constructor(scene) { this.scene = scene; this.mats = new Map(); this.root = new THREE.Group(); this.root.name = "set"; scene.add(this.root); }
  m(name, hex, rough = 0.6, metal = 0, emit = null, estr = 0) {
    if (!this.mats.has(name)) {
      const M = new THREE.MeshStandardMaterial({ name, color: new THREE.Color(hex), roughness: rough, metalness: metal });
      if (emit) { M.emissive = new THREE.Color(emit); M.emissiveIntensity = estr; }
      this.mats.set(name, M);
    }
    return this.mats.get(name);
  }
  _put(mesh, name, loc, rot, opts = {}) {
    mesh.name = name;
    mesh.position.copy(b2t(loc));
    if (rot) mesh.quaternion.copy(bEulerQuat(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R));
    if (opts.tall) mesh.scale.y *= opts.tall;          // local z (Blender) = local y (Three): taller, like town.py
    mesh.castShadow = opts.shadow !== false;
    mesh.receiveShadow = true;
    mesh.userData.solid = !!opts.solid;
    (opts.parent ?? this.root).add(mesh);
    return mesh;
  }
  box(name, size, loc, m, bev = 0.06, rot = null, opts = {}) {
    const [x, y, z] = size, r = Math.min(bev, x / 2 - 1e-3, y / 2 - 1e-3, z / 2 - 1e-3);
    const g = r > 0.005 ? new RoundedBoxGeometry(x, z, y, 2, r) : new THREE.BoxGeometry(x, z, y);
    return this._put(new THREE.Mesh(g, m), name, loc, rot, opts);
  }
  cyl(name, r, h, loc, m, verts = 32, rot = null, opts = {}) {
    return this._put(new THREE.Mesh(new THREE.CylinderGeometry(opts.r2 ?? r, r, h, verts), m), name, loc, rot, opts);
  }
  sphere(name, r, loc, m, scale = [1, 1, 1], seg = 24, opts = {}) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(3, seg >> 1));
    const mesh = this._put(new THREE.Mesh(g, m), name, loc, null, opts);   // smooth shading (owner 2026-11-26: the trees matched Blender only smooth)
    mesh.scale.multiply(new THREE.Vector3(scale[0], scale[2], scale[1]));
    return mesh;
  }
  group(name, loc, rotZ = 0, scale = 1) {
    const g = new THREE.Group();
    g.name = name; g.position.copy(b2t(loc)); g.quaternion.copy(bEulerQuat(0, 0, rotZ * D2R)); g.scale.setScalar(scale);
    this.root.add(g);
    return g;
  }
}
const FLAT = new WeakMap();
function flatOf(m) { if (!FLAT.has(m)) { const f = m.clone(); f.flatShading = true; FLAT.set(m, f); } return FLAT.get(m); }

// ---------------------------------------------------------------- THE PIECES (zw_b_*, zw_house)
const HOUSE = ["#ffd27f", "#9fe3c8", "#c3a8f5", "#ff9fbf", "#fff08a", "#8fcaf7", "#ffb48a", "#b5ec8f", "#f4f1ea"];
const ROOF = ["#a8483a", "#4a5568", "#6b4f8a", "#3f6f8f", "#7a4a2e"];
export const PIECES = {
  tree(K, at, rot = 0, s = 1) {
    const g = K.group("tree", at, rot, s);
    K.cyl("trunk", 0.35, 4.2, [0, 0, 2.1], K.m("trunk", "#7a5234", 0.9), 10, null, { parent: g, solid: true });
    const L = K.m("leaf", "#4cbf45", 0.85);
    for (const [r, p] of [[2.6, [0, 0, 5.6]], [1.8, [1.2, 0.4, 6.6]], [1.7, [-1.0, -0.6, 6.4]]]) K.sphere("leaf", r, p, L, [1, 1, 0.9], 12, { parent: g, flat: true });
    return g;
  },
  tree2(K, at, rot = 0, s = 1) {
    const g = K.group("tree2", at, rot, s);
    K.cyl("trunk", 0.4, 5.0, [0, 0, 2.5], K.m("trunk", "#7a5234", 0.9), 10, null, { parent: g, solid: true });
    const L = K.m("leaf2", "#6ad455", 0.85);
    for (const [x, y, z, r] of [[0, 0, 6.2, 2.4], [1.4, 0.6, 5.4, 1.8], [-1.3, 0.4, 5.6, 1.9], [0.2, -1.2, 5.3, 1.8], [0.1, 0.4, 7.6, 1.7]]) K.sphere("leaf2", r, [x, y, z], L, [1, 1, 1], 12, { parent: g, flat: true });
    return g;
  },
  lamp(K, at, on) {
    const g = K.group("lamp", at);
    const P = K.m("lamppost", "#2f3a4a", 0.4, 0.6);
    K.cyl("lamp_pole", 0.14, 6.6, [0, 0, 3.3], P, 10, null, { parent: g, solid: true });
    K.cyl("lamp_base", 0.32, 0.5, [0, 0, 0.25], P, 10, null, { parent: g, solid: true });
    const bm = K.m(`lampbulb_${at[0]}`, "#fff3c4", 0.3, 0, "#ffd27a", on ? 3.2 : 0.6);
    K.sphere("lamp_bulb", 0.42, [0, 0, 6.9], bm, [1, 1, 1], 12, { parent: g, shadow: false });
    (K.lamps ??= []).push({ x: at[0], m: bm, on: 3.2, lit: on, src: { kind: "street", pos: [at[0], at[1], at[2] + 6.6] } });
    return g;
  },
  bush(K, g) {
    const M = K.m("bush", "#3fae3f", 0.85);
    K.sphere("bush", 1.0, [0, 0, 0.8], M, [1.2, 1.0, 0.85], 10, { parent: g, flat: true });
    K.sphere("bush", 0.75, [0.7, 0.3, 1.0], M, [1, 1, 1], 10, { parent: g, flat: true });
  },
  flowers(K, at, k, rot = 0, s = 1) {
    const g = K.group("flowers", at, rot, s);
    PIECES.bush(K, g);
    const cols = [["#ff5fa2", "#ffd23f"], ["#ff6b4a", "#ffffff"], ["#b26bff", "#ff9fd0"]][k % 3], r = rng(100 + k);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      K.sphere("flower", 0.22, [Math.cos(a) * 0.9, Math.sin(a) * 0.75, 1.15 + r() * 0.4], K.m("flower" + cols[i % 2], cols[i % 2], 0.5), [1, 1, 1], 8, { parent: g });
    }
    return g;
  },
  cloud(K, at, k, rot, s, T) {
    const g = K.group("cloud", at, rot, s), [c1, c2, est] = T.cloud, M = K.m("cloud_" + T.id, c1, 0.95, 0, c2, est), r = rng(40 + k);
    K.sphere("cloud", 9.0, [0, 0, 1.5], M, [1.7, 0.75, 0.4], 16, { parent: g, shadow: false });
    for (let i = 0; i < 7; i++) { const rr = 4.5 + r() * 3.5; K.sphere("cloud", rr, [-12 + r() * 24, -3 + r() * 6, 2 + rr * 0.45], M, [1, 0.85, 0.82], 14, { parent: g, shadow: false }); }
    return g;
  },
  house: (K, i, x, side, col, T, opts = {}) => buildHouse(K, i, x, side, col, T, 1.5, opts),
};

// zw_house(i, x, side, col) at the town scale (town.py: walls 1.5x taller; doors, fences, mailboxes, hedges, paths keep)
function buildHouse(K, i, x, side, col, T, tall, opts) {
  const y = 24.0 * side, fy = y - side * 6.0, two = i % 3 !== 1, H = two ? 13.0 : 9.0;
  const t = { tall }, ts = { tall, solid: true }, keep = { solid: true };
  const Mw = K.m("house" + (i % HOUSE.length), col, 0.7), Mtrim = K.m("trimw", "#ffffff", 0.5), Mr = K.m("roof" + (i % ROOF.length), ROOF[i % ROOF.length], 0.65);
  const Z = (z) => z * tall;
  K.box(`zw_h${i}`, [14, 12, H], [x, y, Z(H / 2)], Mw, 0.12, null, ts);
  K.box(`zw_hbase${i}`, [14.3, 12.3, 0.8], [x, y, Z(0.4)], K.m("hbase", "#d9cfc0", 0.8), 0.04, null, ts);
  for (const s of [-1, 1]) K.box(`zw_hr${i}_${s}`, [15.4, 7.6, 0.6], [x, y + s * 3.1, Z(H + 2.0)], Mr, 0.1, [-38 * s, 0, 0], ts);
  K.box(`zw_hgable${i}`, [13.6, 0.4, 0.4], [x, y, Z(H + 4.3)], Mr, 0.1, null, t);
  if (i % 2 === 0) K.box(`zw_hchim${i}`, [1.4, 1.4, 4.4], [x + (i % 4 === 0 ? 4.5 : -4.5), y + 2, Z(H + 3.4)], K.m("chim", "#a5523e", 0.85), 0.08, null, ts);
  if (i % 4 !== 3) {
    K.box(`zw_hdeck${i}`, [10, 3.6, 0.6], [x, fy - side * 1.8, Z(0.3)], K.m("porch", "#b8916a", 0.7), 0.05, null, t);
    for (const px of [-4.6, 4.6]) K.cyl(`zw_hpost${i}`, 0.22, 6.0, [x + px, fy - side * 3.3, Z(3.4)], Mtrim, 10, null, ts);
    K.box(`zw_hproof${i}`, [10.8, 4.2, 0.35], [x, fy - side * 1.9, Z(6.5)], Mtrim, 0.05, null, ts);
    if (!opts.noRails) {
      K.box(`zw_hrail${i}`, [3.2, 0.15, 0.15], [x - 3.0, fy - side * 3.3, Z(1.6)], Mtrim, 0, null, t);
      K.box(`zw_hrail2${i}`, [3.2, 0.15, 0.15], [x + 3.0, fy - side * 3.3, Z(1.6)], Mtrim, 0, null, t);
    }
  } else {
    K.box(`zw_hdeck${i}`, [4, 2.4, 0.5], [x, fy - side * 1.2, Z(0.25)], K.m("porch", "#b8916a", 0.7), 0.05, null, t);
    K.box(`zw_hcan${i}`, [4.4, 2.2, 0.3], [x, fy - side * 1.1, Z(5.4)], Mr, 0.05, null, t);
  }
  K.box(`zw_hdoor${i}`, [2.2, 0.25, 4.0], [x, fy - side * 0.08, 2.6], K.m("hdoor" + (i % 3), ["#c0392b", "#2e6f95", "#3e7b4f"][i % 3], 0.5), 0.05, null, keep);
  const lit = T.windows > 0;
  // per-house light materials, so one house can go dark (the light events in update())
  const plampM = K.m(`plamp_${i}`, "#fff3c4", 0.3, 0, "#ffd27a", lit ? 2.0 : 0.4);
  if (opts.heroLamp) heroLamp(K, plampM);   // Stage A: the house's ball hidden, our own fitting (stage_v2 zv_porch_light)
  else K.sphere(`zw_hplamp${i}`, 0.3, [x + 1.7, fy - side * 0.3, Z(4.6)], plampM, [1, 1, 1], 8, t);
  const Msh = K.m("shutter" + (i % 3), ["#2e6f95", "#3e7b4f", "#8a3a4a"][i % 3], 0.6);
  // (owner 2026-11-27: "shots 10 and 22 are just a glowing window") half the old glow (2.2): lit, never blinding
  const glass = K.m(`hwin_n_${i}`, lit ? "#e8c48c" : "#4f86c6", 0.3, 0, "#ffc070", lit ? 1.0 : 0);
  const lampPos = opts.heroLamp ? LAMP_AT : [x + 1.7, fy - side * 0.3, Z(4.6)];
  (K.houses ??= []).push({ i, x, side, glass, plampM, lit, on: { glass: 2.2, plamp: 2.0 },
    porch: { kind: "porch", pos: [lampPos[0], lampPos[1] - side * 1.5, lampPos[2] - 0.4] }, window: { kind: "window", pos: [x, fy - side * 3.2, Z(3.0)] } });
  for (const wx of [-4.2, 4.2]) {
    K.box(`zw_hwin${i}`, [2.6, 0.2, 2.4], [x + wx, fy - side * 0.06, Z(3.2)], glass, 0.02, null, t);
    K.box(`zw_hwinf${i}`, [3.0, 0.22, 0.3], [x + wx, fy - side * 0.08, Z(4.5)], Mtrim, 0.02, null, t);
    K.box(`zw_hwins${i}`, [3.0, 0.4, 0.22], [x + wx, fy - side * 0.15, Z(1.9)], Mtrim, 0, null, t);
    for (const s of [-1, 1]) K.box(`zw_hsh${i}`, [0.7, 0.18, 2.6], [x + wx + s * 1.75, fy - side * 0.1, Z(3.2)], Msh, 0, null, t);
    const zh = two ? 9.2 : 7.1;
    K.box(`zw_hwin2${i}`, [2.2, 0.2, two ? 2.6 : 2.0], [x + wx, fy - side * 0.06, Z(zh)], glass, 0.02, null, t);
    K.box(`zw_hwin2f${i}`, [2.6, 0.22, 0.25], [x + wx, fy - side * 0.08, Z(zh + (two ? 1.45 : 1.15))], Mtrim, 0.02, null, t);
  }
  if (two) K.box(`zw_hwin3${i}`, [1.8, 0.2, 2.2], [x, fy - side * 0.06, Z(9.2)], glass, 0.02, null, t);
  if (!two) {
    K.box(`zw_hgar${i}`, [6.2, 10, 6.4], [x + 10.1, y + side * 0.6, Z(3.2)], Mw, 0.1, null, ts);
    K.box(`zw_hgarr${i}`, [6.8, 10.6, 0.5], [x + 10.1, y + side * 0.6, Z(6.6)], Mr, 0.05, null, t);
    const gf = y + side * 0.6 - side * 5.0;
    K.box(`zw_hgard${i}`, [5.0, 0.25, 4.6], [x + 10.1, gf - side * 0.1, Z(2.3)], K.m("garage", "#e6e6e2", 0.6), 0.02, null, t);
    K.box(`zw_hdrive${i}`, [5.0, Math.abs(gf - side * 6.0), 0.08], [x + 10.1, (gf + side * 6.0) / 2, 0.05], K.m("path", "#d9d0c0", 0.8), 0, null, {});
  }
  K.box(`zw_hpath${i}`, [2.4, 9, 0.08], [x, fy - side * 8.2, 0.05], K.m("path", "#d9d0c0", 0.8), 0, null, {});
  const Mf = K.m("fence", "#fbfbf6", 0.6), fyy = y - side * 13.0;
  for (let k = -6; k <= 6; k++) if (Math.abs(k) > 1) K.box(`zw_hf${i}`, [0.3, 0.16, 2.2], [x + k * 1.0, fyy, 1.1], Mf, 0.03, null, keep);
  for (const zz of [0.8, 1.7]) for (const s of [-1, 1]) K.box(`zw_hfr${i}`, [4.6, 0.12, 0.18], [x + s * 4.3, fyy - side * 0.12, zz], Mf, 0.01, null, keep);
  const mx = x + 6.6;
  K.cyl(`zw_hmbp${i}`, 0.12, 2.6, [mx, fyy - side * 0.6, 1.3], K.m("mbpost", "#6b4a3a", 0.7), 8, null, keep);
  K.box(`zw_hmb${i}`, [0.9, 1.6, 0.9], [mx, fyy - side * 0.6, 2.9], K.m("mailbox", "#3a5a8a", 0.4, 0.3), 0.25, null, keep);
  K.box(`zw_hmbf${i}`, [0.08, 0.3, 0.8], [mx + 0.5, fyy - side * 0.6, 3.2], K.m("mbflag", "#e2405b", 0.5), 0.02, null, {});
  const Mh = K.m("hedge", "#3a9e3c", 0.85);
  for (const s of [-1, 1]) {
    K.box(`zw_hhedge${i}`, [3.0, 1.2, 1.6], [x + s * 4.6, fy - side * (i % 4 !== 3 ? 4.4 : 1.0), 0.8], Mh, 0.4, null, keep);
    PIECES.flowers(K, [x + s * 3.6, fyy + side * 1.6, 0], (i + (s > 0 ? 1 : 0)) % 3, i * 37 + s * 20, 0.9);
  }
  (i % 2 ? PIECES.tree : PIECES.tree2)(K, [x - 7.5, y - side * 10, 0], 0, 1.15);
}

/** stage_v2 zv_porch_light: a glass globe at ZV_LAMP_AT, a dark metal cap and base, a bracket to the wall, 4 bars */
export const LAMP_AT = [1.9, 17.62, 5.2];
function heroLamp(K, glassM) {
  const [x, y, z] = LAMP_AT, fm = K.m("zv_lampmetal", "#2a2a2e", 0.35, 0.7);
  K.sphere("zv_lampglass", 0.3, [x, y, z], glassM, [1, 1, 1.35], 16, { shadow: false });
  K.cyl("zv_lampcap", 0.42, 0.22, [x, y, z + 0.46], fm, 20, null, { r2: 0.18 });
  K.cyl("zv_lampbase", 0.3, 0.12, [x, y, z - 0.42], fm, 20);
  K.box("zv_lampbracket", [0.12, 0.62, 0.12], [x, y + 0.3, z + 0.5], fm, 0.02);
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; K.box("zv_lampbar", [0.05, 0.05, 0.84], [x + 0.33 * Math.cos(a), y + 0.33 * Math.sin(a), z], fm, 0); }
}

// ---------------------------------------------------------------- TIMES OF DAY (the v2 tables, suburb = Standard look)
const mulc = (a, b) => a.map((x, i) => x * b[i]);
export const TIME = {
  // ZW_SKY_STD x ZV_LIGHT; exposure = the Blender view exposure (stops); grass / cloud = worlds.py ZW_SKY
  dusk: { id: "sunset", sky: [[0.0, [1.0, 0.5, 0.18]], [0.18, [0.9, 0.3, 0.28]], [0.62, [0.16, 0.08, 0.38]]], amb: mulc([1.0, 0.8, 0.68], [1.1, 0.75, 0.65]), ambStr: 0.42 * 0.7,
    sun: { rgb: [1.0, 0.62, 0.42], strength: 2.4 * 0.7, rot: [70, -38] }, fill: 0.25 * 0.7, exposure: -0.3, grass: "#6aa846", cloud: ["#ffb28c", "#ff9a7a", 0.5], windows: 1, lamps: true, charLight: [110, 90] },
  day: { id: "day", sky: [[0.0, [0.4, 0.68, 1.0]], [0.16, [0.12, 0.42, 1.0]], [0.6, [0.03, 0.19, 0.86]]], amb: [0.86, 0.92, 1.0], ambStr: 0.5,
    sun: { rgb: [1.0, 0.97, 0.92], strength: 2.6, rot: [50, -24] }, fill: 0.4, exposure: 0, grass: "#5fcc4c", cloud: ["#ffffff", "#fff8f0", 0.55], windows: 0, lamps: false, charLight: [60, 40] },
  night: { id: "night", sky: [[0.0, [0.03, 0.05, 0.14]], [0.25, [0.008, 0.016, 0.06]], [0.8, [0.002, 0.004, 0.02]]], amb: mulc([0.32, 0.4, 0.8], [0.5, 0.62, 1.0]), ambStr: 0.09 * 0.6,
    sun: { rgb: [0.55, 0.65, 1.0], strength: 0.32 * 0.22, rot: [45, -40] }, fill: 0, exposure: 0, grass: "#2c5a30", cloud: ["#2c3654", "#1e2744", 0.12], windows: 1, lamps: true, charLight: [170, 160] },
};

// ---------------------------------------------------------------- SET: the suburb street (Stage A = zw_suburb)
// set: {kind: "suburb", time: "dusk"|"day"|"night", events: [...], heroLamp, mood}; the mood (dusk -> night) comes from
// the shots' light states (mood.js moodCurve), the practical lights from the houses and lamps
function suburb(renderer, scene, set) {
  const T = TIME[set.time ?? "dusk"], N = TIME.night, K = new Kit(scene);
  const C = (h) => new THREE.Color(h);
  const ground = [K.m("grass" + T.id, T.grass, 0.9), K.m("farground" + T.id, T.grass, 0.95), K.m("hill" + T.id, T.grass, 0.95)];
  const cloudM = K.m("cloud_" + T.id, T.cloud[0], 0.95, 0, T.cloud[1], T.cloud[2]);
  K.box("zw_lawn", [400, 400, 0.4], [0, 0, -0.2], ground[0], 0, null, { shadow: false });
  K.box("zw_sroad", [300, 12, 0.06], [0, 0, 0.03], K.m("asphalt", "#474c5a", 0.85), 0, null, { shadow: false });
  for (let k = 0; k < 30; k++) K.box("zw_sdash", [4, 0.3, 0.02], [-145 + k * 10, 0, 0.07], K.m("dash_y", "#ffcf2a", 0.6), 0, null, { shadow: false });
  for (const s of [-1, 1]) {
    K.box("zw_sedge", [300, 0.22, 0.02], [0, s * 5.5, 0.07], K.m("dash_w", "#fbfaf5", 0.6), 0, null, { shadow: false });
    K.box("zw_swalk", [300, 3.6, 0.25], [0, s * 8.0, 0.12], K.m("sidewalk", "#ece8e1", 0.85), 0, null, { shadow: false });
  }
  const Tl = { ...T, windows: set.windows ?? T.windows };
  [-120, -90, -60, -30, 0, 30, 60, 90, 120].forEach((x, k) => {
    buildHouse(K, 2 * k, x, 1, HOUSE[k % HOUSE.length], Tl, 1.5, { noRails: 2 * k === 8, heroLamp: 2 * k === 8 && set.heroLamp !== false });
    buildHouse(K, 2 * k + 1, x + 12, -1, HOUSE[(k + 4) % HOUSE.length], Tl, 1.5, {});
  });
  const r = rng(21);
  for (const side of [-1, 1]) for (let k = 0; k < 22; k++) {
    const tx = -130 + k * 12 + (r() * 6 - 3), ty = side * (42 + r() * 14), tr = r() * 360, ts = 1.1 + r() * 0.5;
    (k % 3 ? PIECES.tree2 : PIECES.tree)(K, [tx, ty, 0], tr, ts);
  }
  for (let k = 0; k < 12; k++) PIECES.lamp(K, [-110 + k * 20, 10.2, 0.2], T.lamps);
  const rb = rng(9), c = [0, 20];
  for (let k = 0; k < 18; k++) {
    const a = ((k + (rb() * 0.6 - 0.3)) / 18) * Math.PI * 2, rr = 230 + rb() * 140, s = 1.2 + rb() * 1.1;
    PIECES.cloud(K, [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr, 55 + rb() * 60], k % 4, a / D2R + 90, s, T);
  }
  K.box("zw_farground", [3000, 3000, 0.2], [0, 20, -0.5], ground[1], 0, null, { shadow: false });
  for (let k = 0; k < 16; k++) {
    const a = ((k + (rb() * 0.6 - 0.3)) / 16) * Math.PI * 2, rr = 320 + rb() * 80;
    K.sphere("hill", 45 + rb() * 35, [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr, -6], ground[2], [1.5, 1.0, 0.3], 16, { shadow: false });
  }
  const mood = new Mood(renderer, scene, T, N, {
    ground: ground.map((mat) => ({ mat, a: C(T.grass), b: C(N.grass) })),
    cloud: [{ mat: cloudM, a: C(T.cloud[0]), b: C(N.cloud[0]), ea: C(T.cloud[1]), eb: C(N.cloud[1]) }],
  });
  const pool = new LightPool(scene, 10, 4);
  for (const h of K.houses ?? []) { h.porch.h = h; h.window.h = h; pool.add(h.porch); pool.add(h.window); }
  for (const l of K.lamps ?? []) { l.src.l = l; pool.add(l.src); }
  const events = set.events ?? [];
  const fwd = new THREE.Vector3();
  const update = (t, cam, m = 0) => {
    const v = mood.set(m);
    mood.sky.position.copy(cam.position);
    const st = lightEvents(K, events, t, m);
    cam.getWorldDirection(fwd);
    const focus = cam.position.clone().addScaledVector(fwd, 14);
    const n = pool.update((s) => (s.h ? (s.kind === "porch" ? st.porch(s.h) : st.window(s.h)) : st.lamp(s.l)), focus);
    return { ...v, practicalsOn: n };
  };
  const fx = (shot, mv) => {
    const m = Math.min(1, Math.max(0, mood.m ?? 0)), mix = (a, b) => a.map((x, i) => x + (b[i] - x) * m);
    return { haze: { color: mix([0.55, 0.42, 0.5], [0.05, 0.07, 0.14]), density: 0.0016 + 0.0012 * m, base: 0, falloff: 22, sky: 0.35 },
      bloom: { strength: 0.45 + 0.35 * m, radius: 0.5, min: 1.4 } };
  };
  return { fx, look: { toneMapping: "linear", exposure: Math.pow(2, T.exposure), sat: 1.0, con: 1.0 }, charLight: T.charLight, T, mood, update, houses: K.houses, lamps: K.lamps };
}

// ---------------------------------------------------------------- LIGHT EVENTS (a pure function of t)
//   {t, kind: "flicker", house, dur}: the porch light stutters (a fixed pattern), then stays as it was
//   {t, kind: "off", house}: that house's windows and porch light go dark (dark glass, as worlds.py zw_glass "_dk")
//   {t, kind: "wave_off", every | until, skip: [houses], dir: -1|1|0, all}: other houses and street lamps go dark one by
//     one, nearest first (dir -1: only those toward -x); "until" spreads them so the last goes at that time; "all"
//     switches off everything else too at "until" (the street ends dark)
// The practical level (0..1) drives both the glow and the real light; unlit-by-day windows and lamps come on with night.
const LAMP_ON = new THREE.Color("#fff3c4"), LAMP_OFF = new THREE.Color("#28282b");
const DARK_GLASS = new THREE.Color("#1c2742"), LIT_GLASS = new THREE.Color("#ffd9a0"), DAY_GLASS = new THREE.Color("#4f86c6");
const clamp01 = (x) => Math.min(1, Math.max(0, x));
function lightEvents(K, events, t, m = 0) {
  const H = K.houses ?? [], L = K.lamps ?? [];
  const off = new Map(H.map((h) => [h.i, false])), flick = new Map(), lampOff = new Set();
  for (const e of events) {
    if (t < e.t) continue;
    if (e.kind === "off") off.set(e.house, true);
    if (e.kind === "flicker" && t < e.t + e.dur) {
      const k = Math.floor((t - e.t) * 30), pat = [1, 0.15, 1, 1, 0.1, 0.6, 1, 0.05, 0.05, 1, 0.3, 1];
      flick.set(e.house, pat[k % pat.length]);
    }
    if (e.kind === "wave_off") {
      const dirOk = (x) => !e.dir || Math.sign(x) === e.dir || Math.abs(x) < 3;
      const order = [...H.filter((h) => !(e.skip ?? []).includes(h.i) && dirOk(h.x)).map((h) => ({ x: Math.abs(h.x), h })), ...L.filter((l) => dirOk(l.x)).map((l) => ({ x: Math.abs(l.x), l }))].sort((a, b) => (e.order === "far" ? b.x - a.x : a.x - b.x));   // "far": down the street toward us
      const every = e.until ? (e.until - e.t) / Math.max(1, order.length - 1) : e.every ?? 0.1;
      order.forEach((o, r) => { if (t >= e.t + r * every) { if (o.h) off.set(o.h.i, true); else lampOff.add(o.l); } });
      if (e.all && t >= (e.until ?? e.t)) { for (const h of H) if (!(e.skip ?? []).includes(h.i)) off.set(h.i, true); for (const l of L) lampOff.add(l); }
    }
  }
  const nightOn = clamp01((m - 0.15) / 0.3);
  const houseLevel = (h) => (off.get(h.i) ? 0 : h.lit ? 1 : nightOn);
  for (const h of H) {
    const lv = houseLevel(h), f = flick.get(h.i) ?? 1;
    h.glass.emissiveIntensity = h.on.glass * lv;
    h.glass.color.copy(lv > 0 ? LIT_GLASS : off.get(h.i) ? DARK_GLASS : DAY_GLASS);
    h.plampM.emissiveIntensity = h.on.plamp * lv * f;
    h.plampM.color.copy(lv > 0 ? LAMP_ON : LAMP_OFF);   // an off lamp is dark glass (stage_v2 zv_porch_light "off"), not a pale ball catching light
  }
  for (const l of L) { const lv = lampOff.has(l) ? 0 : l.lit ? 1 : nightOn; l.m.emissiveIntensity = l.on * lv; l.m.color.copy(lv > 0 ? LAMP_ON : LAMP_OFF); }
  return {
    porch: (h) => houseLevel(h) * (flick.get(h.i) ?? 1),
    window: (h) => houseLevel(h),
    lamp: (l) => (lampOff.has(l) ? 0 : l.lit ? 1 : nightOn),
  };
}

export const SETS = { suburb };
export function buildSet(renderer, scene, set) {
  const f = SETS[set.kind];
  if (!f) throw new Error(`no set "${set.kind}"`);
  return f(renderer, scene, set);
}
