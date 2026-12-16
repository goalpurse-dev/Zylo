// PORT (v2 -> Three.js): THINGS IN A SHOT. Entities and animals (static GLBs from Blender, one per state / pose),
// props from v2-format recipes (box / cyl / sph / light prims, "only" states) held in a hand, on a head / back or on the
// ground, RAINING THINGS (falling copies + a pile), and WEATHER (rain streaks, snow, storm flashes). Pure functions of t.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { b2t, bEulerQuat } from "./coords.js";
import { CAL } from "./lights.js";

const D2R = Math.PI / 180;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const MATS = new Map();
function matOf(p) {
  const key = [p.c, p.e, p.es, p.rough, p.metal, p.alpha].join("|");
  if (!MATS.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.c ?? "#CCCCCC"), roughness: p.rough ?? 0.6, metalness: p.metal ?? 0 });
    if (p.e) { m.emissive = new THREE.Color(p.e); m.emissiveIntensity = p.es ?? 1; }
    if ((p.alpha ?? 1) < 1) { m.transparent = true; m.opacity = p.alpha; }
    MATS.set(key, m);
  }
  return MATS.get(key);
}
/** a recipe (v2 props.mjs format) -> a group in Blender units (base at z 0, front -y); state picks the "only" shapes */
export function recipeGroup(prims, state = null, k = 1) {
  const g = new THREE.Group();
  for (const p of prims ?? []) {
    if (p.only && !String(p.only).split("|").includes(state ?? "")) continue;
    let mesh = null;
    if (p.t === "box") mesh = new THREE.Mesh(new THREE.BoxGeometry(p.s[0] * k, p.s[2] * k, p.s[1] * k), matOf(p));
    else if (p.t === "cyl") mesh = new THREE.Mesh(new THREE.CylinderGeometry((p.r2 ?? p.r) * k, p.r * k, p.h * k, p.v ?? 18), matOf(p));
    else if (p.t === "sph") { mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r * k, 14, 10), matOf(p)); const sc = p.sc ?? [1, 1, 1]; mesh.scale.set(sc[0], sc[2], sc[1]); }
    // (owner 2026-11-29: "a mirror shows the reflection of the person looking into it") a real planar mirror (it faces the
    // recipe's front, -y in Blender = +z here, like a plane's own front)
    else if (p.t === "mirror") { mesh = new Reflector(new THREE.PlaneGeometry((p.w ?? 1.2) * k, (p.h ?? 1.8) * k), { textureWidth: 512, textureHeight: 768, color: new THREE.Color(p.c ?? "#D8E2E8"), clipBias: 0.003 }); mesh.userData.noGate = true; }
    else if (p.t === "cone") mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0, p.r * k, p.h * k, p.v ?? 18), matOf(p));
    else if (p.t === "torus") mesh = new THREE.Mesh(new THREE.TorusGeometry(p.r * k, (p.r2 ?? 0.1) * k, 10, 28), matOf(p));
    else if (p.t === "text") {
      // a flat sign / note with its text (the recipe's body), drawn on a canvas; size = its height in units
      const cv = document.createElement("canvas"), body = String(p.body ?? ""), fs = 96; cv.width = Math.max(256, Math.min(2048, 60 * body.length + 80)); cv.height = 160;
      const g = cv.getContext("2d"); g.fillStyle = p.bg ?? "#F4EEE2"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = p.c ?? "#222222"; g.font = `900 ${fs}px 'Archivo Black', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(body, cv.width / 2, cv.height / 2 + 4);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const hgt = (p.size ?? 0.6) * k; mesh = new THREE.Mesh(new THREE.PlaneGeometry((hgt * cv.width) / cv.height, hgt), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide, ...(p.e ? { emissive: new THREE.Color(p.e), emissiveMap: tex, emissiveIntensity: p.es ?? 1 } : {}) }));
    }
    else if (p.t === "part") {
      // a PARTS LIBRARY model (parts/glb, flat palette colours, base at 0, front -y, metres): h = wanted height (else
      // its real size), sc = extra scale, c = recolour every face (a red version of a chair, a dark version of a body)
      const src = PARTS.get(p.id); if (!src) continue;
      mesh = src.scene.clone(true);
      const s = (p.h ? p.h / Math.max(1e-3, src.h) : 1) * (p.sc ?? 1) * k; mesh.scale.setScalar(s);
      mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (p.c || p.e) { o.material = o.material.clone(); if (p.c) o.material.color = new THREE.Color(p.c); if (p.e) { o.material.emissive = new THREE.Color(p.e); o.material.emissiveIntensity = p.es ?? 1; } } } });
    }
    else if (p.t === "light") { const L = new THREE.PointLight(new THREE.Color(p.c ?? "#FFD27A"), ((p.w ?? 200) / (4 * Math.PI)) * CAL.point * 0.6, 0, 2); L.position.copy(b2t(p.at.map((v) => v * k))); g.add(L); continue; }
    if (!mesh) continue;
    mesh.position.copy(b2t(p.at.map((v) => v * k)));
    mesh.quaternion.copy(bEulerQuat((p.rx ?? 0) * D2R, (p.ry ?? 0) * D2R, (p.rz ?? 0) * D2R));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    if (p.flutter) {
      // a scarf / flag strip: it hangs from its top edge and swings there in the wind (a pivot at the top)
      const piv = new THREE.Group(), hh = p.t === "box" ? (p.s[2] * k) / 2 : 0;
      piv.position.copy(mesh.position); piv.position.y += hh; piv.quaternion.copy(mesh.quaternion);
      mesh.position.set(0, -hh, 0); mesh.quaternion.identity(); piv.add(mesh);
      piv.userData.flutter = { q: piv.quaternion.clone(), ph: (p.at[0] * 7 + p.at[2] * 3) % 6.28 };
      g.add(piv); continue;
    }
    g.add(mesh);
  }
  return g;
}

/** PARTS LIBRARY models used by this job's recipes, loaded once before any recipe is built: id -> { scene, h } */
export const PARTS = new Map();
export async function loadParts(recipes, base = "/reference/blocky-worlds/threejs/parts") {
  const ids = new Set();
  for (const r of Object.values(recipes ?? {})) for (const p of r?.prims ?? []) if (p.t === "part" && p.id) ids.add(p.id);
  await Promise.all([...ids].filter((id) => !PARTS.has(id)).map(async (id) => {
    try { const g = await new GLTFLoader().loadAsync(`${base}/glb/${id}.glb`); const bb = new THREE.Box3().setFromObject(g.scene); PARTS.set(id, { scene: g.scene, h: bb.max.y - bb.min.y }); }
    catch (e) { console.warn("part missing", id); }
  }));
  return ids.size;
}
const GLB = new Map();
export async function loadThing(url) { if (!GLB.has(url)) GLB.set(url, await new GLTFLoader().loadAsync(url)); return GLB.get(url); }
/** an entity / animal: one GLB per state; place(at, rot) + a little life (bob, sway); the glowing eyes stay emissive */
export class Thing {
  constructor(gltf, id) {
    this.group = new THREE.Group(); this.group.name = `thing_${id}`;
    const s = gltf.scene.clone(true);
    s.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.userData.actor = true; o.userData.who = id; } });
    this.group.add(s); this.inner = s; this.id = id;
    const bb = new THREE.Box3().setFromObject(s); this.h = bb.max.y - bb.min.y;
    this._glow();
  }
  /** (owner 2026-11-26: entities failed the GLB gate on glow) Blender's bright emitters bloom and light the body around
   * them; here: an additive halo sprite on each bright emitter (as the cast's eyes) + one warm light at their centre */
  _glow() {
    const em = [];
    this.inner.traverse((o) => { const m = o.material; if (o.isMesh && m?.emissive && (m.emissiveIntensity ?? 1) * Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0.8) em.push(o); });
    if (!em.length) return;
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const g = cv.getContext("2d"), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,240,190,0.85)"); grd.addColorStop(0.4, "rgba(255,225,150,0.3)"); grd.addColorStop(1, "rgba(255,210,120,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const c = new THREE.Vector3(); let n = 0;
    for (const m of em) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0.6, color: m.material.emissive.clone().lerp(new THREE.Color(1, 1, 1), 0.4) }));
      const r = m.geometry.boundingSphere.radius * 3.4; sp.scale.set(r, r, r); sp.position.copy(m.geometry.boundingSphere.center); sp.userData.noGate = true; m.add(sp);
      m.updateWorldMatrix(true, false); c.add(new THREE.Vector3().setFromMatrixPosition(m.matrixWorld)); n++;
    }
    const L = new THREE.PointLight(em[0].material.emissive.clone().lerp(new THREE.Color(1, 0.9, 0.6), 0.5), 14 + 3 * Math.min(20, n), this.h * 1.6, 2);
    L.position.copy(c.multiplyScalar(1 / n)); L.position.z += 0.4 * this.h * 0.1; this.inner.add(L);
  }
  update(t, anim = "idle") {
    if (anim === "still") { this.inner.position.set(0, 0, 0); this.inner.rotation.set(0, 0, 0); return 0; }
    const s = this.inner;
    s.position.set(0, anim === "walk" ? Math.abs(Math.sin(t * 4)) * 0.08 * this.h * 0.05 : Math.sin(t * 1.4) * 0.015 * this.h, 0);
    s.rotation.set(anim === "loom" ? -0.08 * Math.min(1, t) : 0, Math.sin(t * 0.6) * 0.06, anim === "sway" ? Math.sin(t * 1.1) * 0.06 : 0);
    return anim === "walk" ? t * 1.2 : 0;
  }
  place(at, rot = 0, move = 0) { const y = rot * D2R; this.group.position.copy(b2t([at[0] + Math.sin(y) * move, at[1] - Math.cos(y) * move, at[2] ?? 0])); this.group.rotation.set(0, y, 0); }
}

/** RAINING THINGS: n copies of a recipe falling through the camera's view + a pile on the ground around the target */
export class Rain {
  constructor(scene, prims, { amount = 0.8, pile = 0.5, falling = true, seed = 7 } = {}) {
    this.group = new THREE.Group(); scene.add(this.group);
    const r = rng(seed), nFall = falling ? Math.round(14 + 60 * amount) : 0, nPile = Math.round(40 * pile);
    this.fall = []; this.pile = [];
    for (let i = 0; i < nFall; i++) { const g = recipeGroup(prims, null, 1); this.group.add(g); this.fall.push({ g, u: r() * 2 - 1, v: r(), w: r() * 2 - 1, sp: 5 + r() * 4, spin: [r() * 6, r() * 6, r() * 6], ph: r() }); }
    for (let i = 0; i < nPile; i++) { const g = recipeGroup(prims, null, 1); this.group.add(g); this.pile.push({ g, u: r() * 2 - 1, w: r() * 2 - 1, rot: r() * 360 }); }
  }
  update(t, cam) {
    // the fall fills a box in front of the camera; the pile lies on the ground around what it looks at
    const L = cam.loc, T = cam.tgt, d = [T[0] - L[0], T[1] - L[1]], dl = Math.hypot(...d) || 1, f = [d[0] / dl, d[1] / dl], s = [-f[1], f[0]], R = Math.max(6, dl * 0.9);
    for (const x of this.fall) {
      const depth = 3 + (x.w + 1) * 0.5 * R * 1.3, side = x.u * depth * 0.7, H = 22, z = H - ((t * x.sp + x.ph * H) % H) - 1;
      const p = [L[0] + f[0] * depth + s[0] * side, L[1] + f[1] * depth + s[1] * side, z];
      x.g.position.copy(b2t(p)); x.g.rotation.set(x.spin[0] * t, x.spin[1] * t, x.spin[2] * t);
    }
    for (const x of this.pile) { const p = [T[0] + s[0] * x.u * 6 + f[0] * x.w * 4, T[1] + s[1] * x.u * 6 + f[1] * x.w * 4, 0.02]; x.g.position.copy(b2t(p)); x.g.rotation.set(Math.PI / 2 * 0.0, x.rot * D2R, 0); }
  }
  set visible(v) { this.group.visible = v; }
}

/** WEATHER particles around the camera: rain streaks, snow; storm = rain + a lightning flash; returns fx extras */
export class Weather {
  constructor(scene) {
    const n = 1800, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), r = rng(5);
    this.seed = Array.from({ length: n }, () => [r(), r(), r()]);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.55 }));
    this.rain.frustumCulled = false;
    const gs = new THREE.BufferGeometry(); gs.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.snow = new THREE.Points(gs, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.9 }));
    this.snow.frustumCulled = false;
    scene.add(this.rain, this.snow);
    this.rain.visible = this.snow.visible = false;
  }
  update(t, kind, cam) {
    const rainy = kind === "rain" || kind === "storm", snowy = kind === "snow";
    this.rain.visible = rainy; this.snow.visible = snowy;
    if (!rainy && !snowy) return {};
    const L = cam.loc, T = cam.tgt, d = [T[0] - L[0], T[1] - L[1]], dl = Math.hypot(...d) || 1, f = [d[0] / dl, d[1] / dl], s = [-f[1], f[0]];
    const A = (rainy ? this.rain : this.snow).geometry.attributes.position;
    this.seed.forEach(([u, v, w], i) => {
      const depth = 1 + w * 30, side = (u * 2 - 1) * depth * 0.6, H = 20, sp = rainy ? 24 : 1.6;
      const z = H - ((t * sp + v * H) % H), x = L[0] + f[0] * depth + s[0] * side + (snowy ? Math.sin(t + i) * 0.4 : 0), y = L[1] + f[1] * depth + s[1] * side;
      const p = b2t([x, y, z]);
      if (rainy) { const q = b2t([x + 0.05, y, z + 0.9]); A.setXYZ(i * 2, p.x, p.y, p.z); A.setXYZ(i * 2 + 1, q.x, q.y, q.z); } else A.setXYZ(i, p.x, p.y, p.z);
    });
    A.needsUpdate = true;
    const flash = kind === "storm" && (t % 3.1) < 0.12 ? 1 : 0;
    return { flash };
  }
}

/** VISIBLE EFFECTS (owner 2026-11-26: "wind, glow and smoke are visible effects"): particles around what the camera
 * looks at. kind: smoke (soft grey puffs rising), sparks (bright specks flying up), glow (a light + a halo on the
 * subject), wind (leaves and dust streaking sideways), confetti (colour flakes falling) */
export class Effects {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g); this.parts = [];
    const r = rng(9), mk = (c, op, add) => new THREE.SpriteMaterial({ map: Effects.dot(), color: new THREE.Color(c), transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mats = { smoke: mk("#8a8a90", 0.32), sparks: mk("#ffc860", 0.95, true), wind: mk("#c8b890", 0.55), confetti: null };
    for (let i = 0; i < 120; i++) { const s = new THREE.Sprite(this.mats.smoke); s.visible = false; s.userData.noGate = true; this.g.add(s); this.parts.push({ s, a: r(), b: r(), c: r() }); }
    this.glowL = new THREE.PointLight(0xffd27a, 0, 12, 2); this.g.add(this.glowL);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: Effects.dot(), color: 0xffe2a0, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending })); this.halo.userData.noGate = true; this.g.add(this.halo);
  }
  static dot() { if (Effects._t) return Effects._t; const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d"), d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = d; g.fillRect(0, 0, 64, 64); Effects._t = new THREE.CanvasTexture(cv); return Effects._t; }
  update(t, kind, cam, at = null) {
    const on = !!kind; this.glowL.intensity = 0; this.halo.material.opacity = 0;
    const T = at ?? cam.tgt, CONF = ["#ff5a5a", "#ffd23a", "#4ac0ff", "#7aff7a", "#ff7ad8"];
    this.parts.forEach((p, i) => {
      const s = p.s; s.visible = on && kind !== "glow";
      if (!s.visible) return;
      let x, y, z, sz = 0.4;
      if (kind === "smoke") { const u = (t * 0.35 + p.a) % 1; x = T[0] + (p.b - 0.5) * 3 + Math.sin(t + i) * 0.6 * u; y = T[1] + (p.c - 0.5) * 3; z = 0.3 + u * 7; sz = 0.8 + u * 2.6; s.material = this.mats.smoke; s.material.opacity = 0.35 * (1 - u); }
      else if (kind === "sparks") { const u = (t * 0.9 + p.a) % 1; x = T[0] + (p.b - 0.5) * 2.4 * (1 + u); y = T[1] + (p.c - 0.5) * 2.4; z = 0.5 + u * 4.5; sz = 0.12; s.material = this.mats.sparks; }
      else if (kind === "wind") {
        // (owner 2026-11-26 round 5: "wind is drawn as wind") dust STREAKS and tumbling LEAVES flying sideways across the
        // view, fast; half the particles are leaves (green / brown), the rest pale dust streaks stretched along the wind
        const L = cam.loc, d = [T[0] - L[0], T[1] - L[1]], dl = Math.hypot(...d) || 1, f = [d[0] / dl, d[1] / dl], sd = [-f[1], f[0]];
        const u = (t * (1.1 + p.c * 0.9) + p.a) % 1, across = (u - 0.5) * 26, depth = (p.b - 0.5) * 14;
        x = T[0] + sd[0] * across + f[0] * depth; y = T[1] + sd[1] * across + f[1] * depth; z = 0.3 + p.c * 6 + Math.sin(t * 5 + i) * 0.5;
        const leaf = i % 2 === 0;
        s.material = leaf ? (this["leaf" + (i % 3)] ??= new THREE.SpriteMaterial({ map: Effects.dot(), color: new THREE.Color(["#5E8F4A", "#A0703A", "#8DBF63"][i % 3]), transparent: true, opacity: 0.9, depthWrite: false })) : this.mats.wind;
        s.material.rotation = leaf ? t * 6 + i : 0;
        s.position.copy(b2t([x, y, z]));
        if (leaf) s.scale.set(0.22, 0.12, 1); else s.scale.set(1.4 + p.c, 0.06, 1);
        return;
      }
      else { const u = (t * 0.25 + p.a) % 1; x = T[0] + (p.b - 0.5) * 9; y = T[1] + (p.c - 0.5) * 6; z = 8 - u * 8; sz = 0.2; s.material = (this["conf" + (i % 5)] ??= new THREE.SpriteMaterial({ color: new THREE.Color(CONF[i % 5]), transparent: true, opacity: 0.95, depthWrite: false })); }
      s.position.copy(b2t([x, y, z])); s.scale.set(sz, sz, sz);
    });
    if (kind === "glow") { this.glowL.position.copy(b2t([T[0], T[1], (T[2] ?? 2) + 0.5])); this.glowL.intensity = 40; this.halo.position.copy(b2t([T[0], T[1], (T[2] ?? 2)])); this.halo.scale.set(4, 4, 4); this.halo.material.opacity = 0.5; }
  }
}
