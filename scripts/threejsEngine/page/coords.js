// Blender (x, y, z; Z up) <-> Three.js (x, y, z; Y up). The glTF exporter maps (x, y, z) -> (x, z, -y), a proper
// rotation, so every layout number (Stage A spots, cameras) stays in Blender units and is converted here only.
import * as THREE from "three";

export const b2t = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
export const t2b = (v) => [v.x, -v.z, v.y];
/** Blender Euler XYZ (radians) -> a Three.js quaternion in the converted frame */
export function bEulerQuat(rx, ry, rz) {
  const qb = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "ZYX")); // Blender XYZ = Rz*Ry*Rx
  return new THREE.Quaternion(qb.x, qb.z, -qb.y, qb.w);
}
export const setLocB = (o, p) => o.position.set(p[0], p[2], -p[1]);
export const getLocB = (o) => [o.position.x, -o.position.z, o.position.y];
export const setScaleB = (o, s) => o.scale.set(s[0], s[2], s[1]);
export const setRotB = (o, r) => o.quaternion.copy(bEulerQuat(r[0], r[1], r[2]));
/** vertical FOV of the kit's camera (sensor fit VERTICAL, 24 mm) for a lens in mm */
export const lensFov = (lens) => THREE.MathUtils.radToDeg(2 * Math.atan(12 / lens));
/** a fixed-seed random (mulberry32): every "random" thing is a pure function of its seed */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
