// MOOD + PRACTICAL LIGHTS (owner 2026-11-25: "when a light goes out, the scene really gets darker").
// Mood m: 0 = the set's start time (dusk), 1 = night; the sky, ambient, sun / moon, ground and cloud colours, exposure and
// the character light all blend with m. Practical lights: every porch lamp, lit window and street lamp is a REAL light
// source; a fixed pool of lights (no shader recompiles) is given, each frame, to the nearest sources that are on.
// Everything is a pure function of t (the levels and the camera come from t).
import * as THREE from "three";
import { b2t, clamp } from "./coords.js";
import { CAL } from "./lights.js";

const lerp = (a, b, m) => a + (b - a) * m;
const lerp3 = (a, b, m) => a.map((x, i) => lerp(x, b[i], m));
const D2R = Math.PI / 180;

export function sunDir(rx, rz) {
  const a = rx * D2R, c = rz * D2R, v = [0, Math.sin(a), -Math.cos(a)];
  const t = [v[0] * Math.cos(c) - v[1] * Math.sin(c), v[0] * Math.sin(c) + v[1] * Math.cos(c), v[2]];
  return [-t[0], -t[1], -t[2]];
}
function skyColors(pos, R, stops) {
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getY(i) / R;
    let c = z <= stops[0][0] ? stops[0][1] : stops.at(-1)[1];
    for (let k = 0; k + 1 < stops.length; k++) {
      const [p0, c0] = stops[k], [p1, c1] = stops[k + 1];
      if (z >= p0 && z <= p1) c = lerp3(c0, c1, (z - p0) / (p1 - p0));
    }
    col.set(c, i * 3);
  }
  return col;
}

export class Mood {
  /** A = the start time row, B = the night row (sets.js TIME); mats = {grass: [materials], cloud: [materials]} */
  constructor(renderer, scene, A, B, mats) {
    Object.assign(this, { renderer, scene, A, B, mats, envCache: new Map() });
    const R = 900, g = new THREE.SphereGeometry(R, 64, 48);
    this.sky0 = skyColors(g.attributes.position, R, A.sky);
    this.sky1 = skyColors(g.attributes.position, R, B.sky);
    g.setAttribute("color", new THREE.BufferAttribute(this.sky0.slice(), 3));
    this.sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.name = "sky"; this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    scene.add(this.sky);
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 1));
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
    sun.name = "sun";
    scene.add(sun, sun.target);
    sun.target.position.copy(b2t([0, 10, 0]));
    this.fills = [0, 1].map((k) => { const L = new THREE.DirectionalLight(new THREE.Color(...(k ? [0.92, 0.95, 1.0] : [1.0, 0.97, 0.94])), 0); const d = sunDir(72, k ? -80 : 80); L.position.copy(b2t(d.map((x) => x * 100))); scene.add(L, L.target); return L; });
    this.m = -1;
    this.set(0);
  }
  env(rgb, q) {
    if (!this.envCache.has(q)) {
      const s = new THREE.Scene();
      s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), side: THREE.BackSide })));
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.envCache.set(q, pm.fromScene(s, 0.02).texture);
      pm.dispose();
    }
    return this.envCache.get(q);
  }
  /** values at mood m (m > 1 = darker than night: "dark") */
  at(m) {
    const A = this.A, B = this.B, k = clamp(m, 0, 1), extra = Math.max(0, m - 1);
    const dA = sunDir(...A.sun.rot), dB = sunDir(...B.sun.rot), d = lerp3(dA, dB, k), dl = Math.hypot(...d);
    return {
      amb: lerp3(A.amb, B.amb, k), ambStr: lerp(A.ambStr, B.ambStr, k) * (1 - 0.6 * extra), sunRgb: lerp3(A.sun.rgb, B.sun.rgb, k),
      sunStr: lerp(A.sun.strength, B.sun.strength, k) * (1 - 0.6 * extra), sunDir: d.map((x) => x / dl), fill: lerp(A.fill, B.fill, k),
      exposure: Math.pow(2, lerp(A.exposure, B.exposure, k)) * (1 - 0.35 * extra), charLight: lerp3(A.charLight, B.charLight, k).slice(0, 2).map((w) => w * (1 - 1.6 * extra)),   // "dark": the glow on the cast drops too
    };
  }
  set(m) {
    if (Math.abs(m - this.m) < 1e-4) return this.v;
    this.m = m;
    const v = (this.v = this.at(m)), k = clamp(m, 0, 1);
    const c = this.sky.geometry.attributes.color;
    for (let i = 0; i < c.array.length; i++) c.array[i] = lerp(this.sky0[i], this.sky1[i], k);
    c.needsUpdate = true;
    const q = Math.round(k * 20);
    this.scene.environment = this.env(lerp3(this.A.amb, this.B.amb, q / 20), q);
    this.scene.environmentIntensity = v.ambStr * CAL.env;
    this.sun.color.setRGB(...v.sunRgb);
    this.sun.intensity = v.sunStr * CAL.sun;
    this.sun.position.copy(b2t([v.sunDir[0] * 120, 10 + v.sunDir[1] * 120, v.sunDir[2] * 120]));
    this.fills.forEach((L) => (L.intensity = v.fill));
    for (const [key, arr] of Object.entries(this.mats)) for (const { mat, a, b, ea, eb } of arr) {
      mat.color.copy(a).lerp(b, k);
      if (ea) mat.emissive.copy(ea).lerp(eb, k);
      void key;
    }
    return v;
  }
}

/** the mood curve of a video: shot light states -> m(t). lit = 0, night = 1, dark = 1.25 (night with less light),
 * dimming = a ramp across the shot from the state before to the state after */
export const LIGHT_STATE = { lit: 0, night: 1, dark: 1.25 };
export function moodCurve(shots) {
  const keys = [];
  shots.forEach((s, i) => {
    const st = s.light ?? "lit";
    if (st !== "dimming") { keys.push([s.t0, LIGHT_STATE[st]], [s.t1 - 1e-3, LIGHT_STATE[st]]); return; }
    const prev = keys.length ? keys.at(-1)[1] : 0;
    const nxt = shots.slice(i + 1).find((x) => (x.light ?? "lit") !== "dimming");
    keys.push([s.t0, prev], [s.t1 - 1e-3, s.dimTo != null ? s.dimTo : nxt ? LIGHT_STATE[nxt.light ?? "lit"] : 1]);
  });
  return (t) => {
    if (!keys.length) return 0;
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i + 1 < keys.length; i++) if (t >= keys[i][0] && t <= keys[i + 1][0]) {
      const [t0, a] = keys[i], [t1, b] = keys[i + 1];
      return t1 > t0 ? lerp(a, b, (t - t0) / (t1 - t0)) : b;
    }
    return keys.at(-1)[1];
  };
}

// ---------------------------------------------------------------- practical lights (a pool given to the nearest sources)
export const PRACTICAL = {
  porch: { watts: 70, rgb: [1.0, 0.76, 0.45], range: 12 },   // 220 W burned the wall beside the lamp white
  window: { watts: 260, rgb: [1.0, 0.78, 0.5], range: 18 },   // 520 W burned the facade
  street: { watts: 160, rgb: [1.0, 0.8, 0.55], range: 16, spotWatts: 450, spotAngle: 58 },   // 900 W still whitened the sidewalk (owner 2026-11-26)   // 5500 / 1800 W blew the pavement to white
};
export class LightPool {
  constructor(scene, nPoint = 10, nSpot = 4) {
    this.sources = [];
    this.points = Array.from({ length: nPoint }, () => { const L = new THREE.PointLight(0xffffff, 0, 0, 2); scene.add(L); return L; });
    this.spots = Array.from({ length: nSpot }, () => {
      const L = new THREE.SpotLight(0xffffff, 0, 0, THREE.MathUtils.degToRad(PRACTICAL.street.spotAngle), 0.95, 2);
      scene.add(L, L.target); return L;
    });
  }
  add(src) { this.sources.push(src); return src; }
  /** levels: source -> 0..1; focus: a Three.js point (what the camera looks at) */
  update(level, focus) {
    const on = this.sources.map((s) => ({ s, l: level(s), d: b2t(s.pos).distanceTo(focus) })).filter((x) => x.l > 0.01).sort((a, b) => a.d - b.d);
    this.points.forEach((L, i) => {
      const x = on[i];
      if (!x) { L.intensity = 0; return; }
      const P = PRACTICAL[x.s.kind];
      L.position.copy(b2t(x.s.pos)); L.color.setRGB(...P.rgb); L.distance = P.range * 2.5;
      L.intensity = (P.watts / (4 * Math.PI)) * CAL.point * x.l;
    });
    const streets = on.filter((x) => x.s.kind === "street");
    this.spots.forEach((L, i) => {
      const x = streets[i];
      if (!x) { L.intensity = 0; return; }
      L.position.copy(b2t(x.s.pos)); L.target.position.copy(b2t([x.s.pos[0], x.s.pos[1] - 2, 0]));
      L.color.setRGB(...PRACTICAL.street.rgb); L.intensity = (PRACTICAL.street.spotWatts / Math.PI) * CAL.area * x.l;
    });
    return on.length;
  }
}
