// LIGHTING PRESETS. Positions and powers come from the Blender v2 setups (zc_studio, stage_v2 ZV_LIGHT); the units
// are converted once here: an area light of P watts ~ a soft spot of P/pi candela at its centre (Lambertian peak), a
// point light P/(4 pi), a sun's strength = irradiance as is, the world colour x strength = the environment.
// Time-of-day mix follows the bible: day 46%, night 27%, dusk 7% of shots.
import * as THREE from "three";
import { b2t } from "./coords.js";

const lin = (h) => new THREE.Color(h);
export const CAL = { area: 0.28, point: 1.0, sun: 1.0, env: 0.6, char: 3.5, indoor: 2.2, indoorEnv: 3 };   // indoor: measured on the v2 bedroom + living room   // calibration (measured 2026-11-25: 9 Blender stills, dE 36.8 -> 7.x)

function soft(scene, name, loc, target, watts, rgb, size, cast = true, angle = 70) {
  const L = new THREE.SpotLight(new THREE.Color(...rgb), (watts / Math.PI) * CAL.area, 0, THREE.MathUtils.degToRad(angle), 1.0, 2);
  L.name = name;
  L.position.copy(b2t(loc));
  L.target.position.copy(b2t(target));
  L.castShadow = cast;
  if (cast) {
    L.shadow.mapSize.set(2048, 2048);
    L.shadow.radius = 4 + size * 1.5;
    L.shadow.blurSamples = 16;
    L.shadow.bias = -0.0004;
    L.shadow.normalBias = 0.02;
    L.shadow.camera.near = 0.5;
    L.shadow.camera.far = 200;
  }
  scene.add(L, L.target);
  return L;
}
export function point(scene, name, loc, watts, rgb, cast = false, range = 0) {
  const L = new THREE.PointLight(new THREE.Color(...rgb), (watts / (4 * Math.PI)) * CAL.point, range, 2);
  L.name = name;
  L.position.copy(b2t(loc));
  L.castShadow = cast;
  scene.add(L);
  return L;
}
export function sun(scene, { el, az, rgb, strength, center = [0, 8, 0], span = 70 }) {
  const e = THREE.MathUtils.degToRad(el), a = THREE.MathUtils.degToRad(az);
  const dir = [Math.cos(e) * Math.sin(a), -Math.cos(e) * Math.cos(a), Math.sin(e)];
  const L = new THREE.DirectionalLight(new THREE.Color(...rgb), strength * CAL.sun);
  L.position.copy(b2t([center[0] + dir[0] * 120, center[1] + dir[1] * 120, center[2] + dir[2] * 120]));
  L.target.position.copy(b2t(center));
  L.castShadow = true;
  L.shadow.mapSize.set(4096, 4096);
  const c = L.shadow.camera;
  c.left = -span; c.right = span; c.top = span; c.bottom = -span; c.near = 1; c.far = 400;
  L.shadow.bias = -0.0003;
  L.shadow.normalBias = 0.03;
  L.shadow.radius = 3;
  scene.add(L, L.target);
  return L;
}
/** a uniform world colour (Blender World Background) as the environment: diffuse and specular both see it */
export function worldEnv(renderer, scene, hexOrRgb, strength, { gradient = null } = {}) {
  const s = new THREE.Scene();
  const top = Array.isArray(hexOrRgb) ? new THREE.Color(...hexOrRgb) : lin(hexOrRgb);
  const bot = gradient ? (Array.isArray(gradient) ? new THREE.Color(...gradient) : lin(gradient)) : top;
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const col = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const y = geo.attributes.position.getY(i) / 10, c = bot.clone().lerp(top, (y + 1) / 2);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(s, 0.02).texture;
  scene.environmentIntensity = strength * CAL.env;
  pm.dispose();
}

// ---------------------------------------------------------------- the reference-sheet studio (char_v2 zc_studio)
export function studio(renderer, scene, time = "day") {
  worldEnv(renderer, scene, time === "day" ? "#B8C4D8" : "#1E2740", time === "day" ? 0.6 : 0.25);
  scene.background = lin(time === "day" ? "#B8C4D8" : "#1E2740").multiplyScalar(time === "day" ? 0.6 : 0.25);
  const floor = new THREE.MeshStandardMaterial({ color: lin(time === "day" ? "#D9DEE8" : "#2A3350"), roughness: 0.9 });
  const f = new THREE.Mesh(new THREE.BoxGeometry(60, 0.2, 60), floor); f.position.copy(b2t([0, 0, -0.1])); f.receiveShadow = true;
  const w = new THREE.Mesh(new THREE.BoxGeometry(60, 40, 0.2), floor); w.position.copy(b2t([0, 14, 20])); w.receiveShadow = true;
  scene.add(f, w);
  soft(scene, "key", [-6, -9, 10], [0, 0, 3], 1800, [1.0, 0.92, 0.82], 7.0, true);
  soft(scene, "fill", [8, -7, 5], [0, 0, 3], 600, [0.78, 0.86, 1.0], 8.0, false);
  soft(scene, "rim", [3, 9, 9], [0, 0, 4], 1400, [1.0, 0.95, 0.9], 4.0, true);
}

// ---------------------------------------------------------------- the street times (stage_v2 ZV_LIGHT + the sky table)
export const TIMES = {
  day:   { sun: { el: 48, az: 35, rgb: [1.0, 0.96, 0.9], strength: 4.0 }, sky: "#9CC7F0", horizon: "#DCEBFA", env: 1.0, fog: ["#CFE2F5", 140, 420], lamps: 0, windows: 0.0 },
  dusk:  { sun: { el: 5, az: 68, rgb: [0.95, 0.50, 0.42], strength: 1.1 }, sky: "#2A1A3E", horizon: "#E0835A", env: 0.55, fog: ["#5A3A5A", 90, 330], lamps: 850, lampRgb: [1.0, 0.78, 0.55], fill: 450, windows: 1.0, worldRgb: [0.05, 0.04, 0.07] },
  night: { sun: { el: 35, az: 210, rgb: [0.7, 0.6, 1.0], strength: 1.8 }, sky: "#3A2A72", horizon: "#9A6AA8", env: 1.1, fog: ["#4A3A78", 90, 300], lamps: 1200, lampRgb: [1.0, 0.82, 0.55], fill: 2000, windows: 1.0, worldRgb: [0.10, 0.08, 0.17] },   // (owner 2026-11-28) a purple night, every shape readable   // (owner 2026-11-28) a purple night, every shape readable
};
