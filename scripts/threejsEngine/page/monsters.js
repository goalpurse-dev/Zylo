// THE MONSTER KIT (order runner 2026-11-26): 5 bases built from kit shapes, each varied by parts, so every story's
// monster gets its own look. Pure functions of time (idle breath, sway, reach, walk, loom, wave), like the cast.
//   spec = { base: tall_thin | furry | giant | crawler | blob, color, color2, size (height in units; kid = 3.04),
//            eyes: { n: 1-4, color, glow 0-20, size }, mouth: none | grin | teeth | wide, horns: 0 | 2 | 4, glow: 0-6 (body glow) }
// Front = Blender -y (the cast's convention); at = feet on the ground; rot = degrees like the cast.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { b2t } from "./coords.js";

const D2R = Math.PI / 180;
export const MONSTER_BASES = {
  tall_thin: { h: 9, desc: "a tall thin figure with long arms" },
  furry: { h: 6, desc: "a big round furry beast" },
  giant: { h: 16, desc: "a blocky giant, house-sized" },
  crawler: { h: 2.6, desc: "a low many-legged crawler" },
  blob: { h: 3.6, desc: "a wobbly blob" },
  swirl: { h: 10, desc: "a tall swirling dark shape (a wind, smoke, a storm) with eyes" },
};
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Monster {
  constructor(spec, id = "monster") {
    this.spec = spec; this.id = id;
    const B = MONSTER_BASES[spec.base] ?? MONSTER_BASES.tall_thin;
    this.k = (spec.size ?? B.h) / B.h;
    this.group = new THREE.Group(); this.group.name = `monster_${id}`;
    this.body = new THREE.Group(); this.group.add(this.body);
    const col = new THREE.Color(spec.color ?? "#2A2238"), col2 = new THREE.Color(spec.color2 ?? spec.color ?? "#3A3050");
    this.M = new THREE.MeshStandardMaterial({ color: col, roughness: 0.75, emissive: col.clone(), emissiveIntensity: (spec.glow ?? 0) * 0.08 });
    this.M2 = new THREE.MeshStandardMaterial({ color: col2, roughness: 0.8 });
    const ec = new THREE.Color(spec.eyes?.color ?? "#FFE27A");
    this.ME = new THREE.MeshStandardMaterial({ color: ec, emissive: ec, emissiveIntensity: Math.min(2.2, 0.25 * (spec.eyes?.glow ?? 6)), roughness: 0.3, toneMapped: false });
    this.MD = new THREE.MeshStandardMaterial({ color: "#0B0608", roughness: 0.9 });
    this.MT = new THREE.MeshStandardMaterial({ color: "#F4F0E4", roughness: 0.4 });
    this.parts = {};
    if (typeof this[`_${spec.base}`] === "function") this[`_${spec.base}`](); else this._tall_thin();
    this.group.scale.setScalar(this.k);
    this.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.userData.actor = true; } });
  }
  box(parent, s, at, m = this.M, r = 0.08) { const g = new RoundedBoxGeometry(s[0], s[2], s[1], 2, Math.min(r, s[0] / 2.1, s[1] / 2.1, s[2] / 2.1)); const x = new THREE.Mesh(g, m); x.position.copy(b2t(at)); parent.add(x); return x; }
  sph(parent, r, at, m = this.M, sc = [1, 1, 1]) { const x = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m); x.position.copy(b2t(at)); x.scale.set(sc[0], sc[2], sc[1]); parent.add(x); return x; }
  pivot(parent, at) { const p = new THREE.Group(); p.position.copy(b2t(at)); parent.add(p); return p; }
  /** eyes + mouth + horns on a head-like group: face centre at [0, -fy, fz] (front = -y) */
  face(head, w, fy, fz, er) {
    const E = this.spec.eyes ?? {}, n = Math.max(1, Math.min(4, E.n ?? 2)), r = er * (E.size ?? 1);
    for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : (i / (n - 1) - 0.5) * w * 0.55, z = fz + (n > 2 && i % 2 ? -r * 1.6 : 0); this.sph(head, r, [x, -fy, z], this.ME, [1, 0.5, 1]); }
    const m = this.spec.mouth ?? "grin", mw = w * (m === "wide" ? 0.7 : 0.45), mz = fz - er * 3.2;
    if (m !== "none") this.box(head, [mw, 0.06, er * (m === "wide" ? 1.6 : 0.7)], [0, -fy - 0.01, mz], this.MD, 0.02);
    if (m === "teeth" || m === "wide") for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(er * 0.28, er * 0.7, 6), this.MT); t.position.copy(b2t([(i / 5 - 0.5) * mw * 0.85, -fy - 0.04, mz + er * 0.3])); t.rotation.x = Math.PI; head.add(t); }
    const hn = this.spec.horns ?? 0;
    for (let i = 0; i < hn; i++) { const s = i % 2 ? 1 : -1, row = Math.floor(i / 2); const c = new THREE.Mesh(new THREE.ConeGeometry(w * 0.09, w * 0.45, 8), this.M2); c.position.copy(b2t([s * w * (0.32 - row * 0.12), row * 0.1, fz + er * 3 + w * 0.2])); c.rotation.z = -s * 0.35; head.add(c); }
  }
  _tall_thin() {
    const P = this.parts, b = this.body;
    P.hipL = this.pivot(b, [-0.35, 0, 4.6]); P.hipR = this.pivot(b, [0.35, 0, 4.6]);
    for (const [p] of [[P.hipL], [P.hipR]]) this.box(p, [0.32, 0.32, 4.6], [0, 0, -2.3], this.M);
    P.torso = this.pivot(b, [0, 0, 4.6]);
    this.box(P.torso, [1.2, 0.6, 2.9], [0, 0, 1.45]);
    P.head = this.pivot(P.torso, [0, 0, 3.2]);
    this.box(P.head, [0.95, 0.85, 1.15], [0, 0, 0.55], this.M, 0.2);
    this.face(P.head, 0.95, 0.43, 0.7, 0.11);
    P.shL = this.pivot(P.torso, [-0.75, 0, 2.75]); P.shR = this.pivot(P.torso, [0.75, 0, 2.75]);
    for (const p of [P.shL, P.shR]) { this.box(p, [0.26, 0.26, 3.6], [0, 0, -1.8]); for (let f = 0; f < 3; f++) this.box(p, [0.06, 0.06, 0.55], [(f - 1) * 0.09, -0.05, -3.85]); }
  }
  _furry() {
    const P = this.parts, b = this.body, r = rng(11);
    P.torso = this.pivot(b, [0, 0, 1.0]);
    this.sph(P.torso, 2.1, [0, 0, 2.1], this.M, [1.1, 0.9, 1.05]);
    for (let i = 0; i < 70; i++) { const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), R = 2.15; const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 5), i % 3 ? this.M : this.M2); const p = [Math.sin(v) * Math.cos(u) * R * 1.1, Math.sin(v) * Math.sin(u) * R * 0.9, 2.1 + Math.cos(v) * R * 1.05]; c.position.copy(b2t(p)); c.lookAt(b2t([p[0] * 2, p[1] * 2, 2.1 + (p[2] - 2.1) * 2])); c.rotateX(Math.PI / 2); P.torso.add(c); }
    P.head = this.pivot(P.torso, [0, 0, 2.6]);
    this.face(P.head, 2.0, 1.95, 0.3, 0.26);
    P.hipL = this.pivot(b, [-0.8, 0, 1.1]); P.hipR = this.pivot(b, [0.8, 0, 1.1]);
    for (const p of [P.hipL, P.hipR]) this.box(p, [0.7, 0.7, 1.1], [0, 0, -0.55], this.M2, 0.2);
    P.shL = this.pivot(P.torso, [-2.1, 0, 2.6]); P.shR = this.pivot(P.torso, [2.1, 0, 2.6]);
    for (const p of [P.shL, P.shR]) this.box(p, [0.6, 0.6, 2.0], [0, 0, -1.0], this.M, 0.25);
  }
  _giant() {
    const P = this.parts, b = this.body;
    P.hipL = this.pivot(b, [-1.2, 0, 6.2]); P.hipR = this.pivot(b, [1.2, 0, 6.2]);
    for (const p of [P.hipL, P.hipR]) this.box(p, [1.8, 1.8, 6.2], [0, 0, -3.1], this.M2, 0.3);
    P.torso = this.pivot(b, [0, 0, 6.2]);
    this.box(P.torso, [5.2, 2.8, 5.0], [0, 0, 2.5], this.M, 0.4);
    P.head = this.pivot(P.torso, [0, 0, 5.2]);
    this.box(P.head, [3.6, 3.2, 3.4], [0, 0, 1.7], this.M, 0.5);
    this.face(P.head, 3.6, 1.62, 2.0, 0.34);
    P.shL = this.pivot(P.torso, [-3.2, 0, 4.4]); P.shR = this.pivot(P.torso, [3.2, 0, 4.4]);
    for (const p of [P.shL, P.shR]) this.box(p, [1.5, 1.5, 5.4], [0, 0, -2.7], this.M, 0.3);
  }
  _crawler() {
    const P = this.parts, b = this.body;
    P.torso = this.pivot(b, [0, 0, 1.3]);
    this.box(P.torso, [2.2, 5.2, 1.3], [0, 0.8, 0], this.M, 0.4);
    P.head = this.pivot(P.torso, [0, -1.9, 0.2]);
    this.box(P.head, [1.8, 1.4, 1.3], [0, -0.6, 0.1], this.M2, 0.35);
    this.face(P.head, 1.8, 1.32, 0.3, 0.16);
    P.legs = [];
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, y = -1 + Math.floor(i / 2) * 1.8; const p = this.pivot(P.torso, [s * 1.1, y, 0]); this.box(p, [1.6, 0.25, 0.25], [s * 0.8, 0, 0.3], this.M2); this.box(p, [0.25, 0.25, 1.6], [s * 1.55, 0, -0.5], this.M2); P.legs.push([p, s, i]); }
  }
  _blob() {
    const P = this.parts, b = this.body;
    P.torso = this.pivot(b, [0, 0, 0]);
    P.blob = this.sph(P.torso, 1.9, [0, 0, 1.6], this.M, [1.2, 1.0, 0.95]);
    P.blob.material = this.M.clone(); P.blob.material.transparent = true; P.blob.material.opacity = 0.92; P.blob.material.roughness = 0.25;
    P.head = this.pivot(P.torso, [0, 0, 2.2]);
    this.face(P.head, 2.0, 1.85, 0.2, 0.24);
  }
  _swirl() {
    // stacked rings and cones that turn at different speeds around a dark core; eyes near the top (owner 2026-11-26:
    // "a huge dark wind is a tall swirling dark shape with eyes, not a black person")
    const P = this.parts, b = this.body; P.rings = [];
    P.torso = this.pivot(b, [0, 0, 0]);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.2, 9.5, 20, 1, true), this.M2.clone()); core.material.transparent = false; core.material.side = THREE.DoubleSide; core.position.y = 4.75; core.material.depthWrite = false; core.renderOrder = 10; P.torso.add(core);
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group(); g.position.y = 0.6 + i * 1.05; P.torso.add(g);
      const m = (i % 2 ? this.M : this.M2).clone(); m.transparent = false; m.depthWrite = true;   // (round 6) see-through, drawn in a FIXED order: the same video renders the same frames twice
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4 - i * 0.12 + (i % 3) * 0.3, 0.18 + (i % 2) * 0.1, 8, 30), m); ring.rotation.x = Math.PI / 2 + (i % 2 ? 0.25 : -0.2); ring.renderOrder = 20 + i; g.add(ring);
      const wisp = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 6), m); wisp.position.set(2.2 - i * 0.1, 0, 0); wisp.rotation.z = -1.2; wisp.renderOrder = 20 + i; g.add(wisp);
      P.rings.push([g, 0.6 + (i % 3) * 0.35, i % 2 ? 1 : -1]);
    }
    P.head = this.pivot(P.torso, [0, 0, 8.6]);
    this.face(P.head, 1.8, 1.0, 0.0, 0.2);
  }
  /** the pose at local time t: anim = idle | sway | reach | walk | loom | wave | crouch | sit */
  update(t, anim = "idle", speed = 1) {
    const P = this.parts, br = Math.sin(t * 1.6) * 0.5 + 0.5;
    this.body.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0);
    for (const k of ["shL", "shR", "hipL", "hipR", "head", "torso"]) if (P[k]) P[k].rotation.set(0, 0, 0);
    if (P.torso) P.torso.scale.set(1, 1 + br * 0.03, 1);
    if (P.head) P.head.rotation.set(Math.sin(t * 0.7) * 0.06, Math.sin(t * 0.45) * 0.18, 0);
    let move = 0;
    if (anim === "sway") this.body.rotation.z = Math.sin(t * 1.1) * 0.08;
    if (anim === "reach" || anim === "loom") { const e = Math.min(1, t / 0.8); if (P.shL) P.shL.rotation.x = P.shR.rotation.x = -1.35 * e; if (anim === "loom" && P.torso) P.torso.rotation.x = 0.35 * e; }
    if (anim === "wave" && P.shR) { P.shR.rotation.x = -2.6; P.shR.rotation.z = Math.sin(t * 6) * 0.35; }
    if (anim === "walk") { const ph = t * 4 * speed; if (P.hipL) { P.hipL.rotation.x = Math.sin(ph) * 0.45; P.hipR.rotation.x = -Math.sin(ph) * 0.45; } if (P.shL) { P.shL.rotation.x = -Math.sin(ph) * 0.35; P.shR.rotation.x = Math.sin(ph) * 0.35; } this.body.position.y = Math.abs(Math.sin(ph)) * 0.12; move = t * 1.3 * speed; }
    if (anim === "crouch" || anim === "sit") { this.body.position.y = -(anim === "sit" ? 0.35 : 0.2) * (MONSTER_BASES[this.spec.base]?.h ?? 9) * 0.5; if (P.hipL) { P.hipL.rotation.x = P.hipR.rotation.x = -1.3; } if (P.torso) P.torso.rotation.x = 0.25; }
    // (owner 2026-11-28, the director review: "creatures need poses: crouch, lean in, peek, reach, loom, turn the head")
    if (anim === "lean_in" && P.torso) { const e = Math.min(1, t / 0.6); P.torso.rotation.x = 0.55 * e; if (P.head) P.head.rotation.x = -0.25 * e; if (P.shL) P.shL.rotation.x = P.shR.rotation.x = -0.5 * e; }
    if (anim === "peek") { const e = Math.min(1, t / 0.7); this.body.rotation.z = 0.32 * e; if (P.head) { P.head.rotation.z = 0.25 * e; P.head.rotation.y = -0.35 * e; } }
    if (anim === "turn_head" && P.head) { const e = Math.min(1, t / 0.5); P.head.rotation.y = -1.1 * e; }
    if (anim === "crouch_look" && P.torso) { this.body.position.y = -0.22 * (MONSTER_BASES[this.spec.base]?.h ?? 9) * 0.5; if (P.hipL) P.hipL.rotation.x = P.hipR.rotation.x = -1.3; P.torso.rotation.x = 0.6; if (P.head) P.head.rotation.x = -0.45; }
    if (P.legs) for (const [p, s, i] of P.legs) p.rotation.y = Math.sin(t * (anim === "walk" ? 9 : 1.5) + i) * 0.25 * s;
    if (P.rings) for (const [g, sp, dir] of P.rings) g.rotation.y = dir * t * sp * (anim === "swirl" ? 2.4 : 1.2);
    if (P.blob) { const w = Math.sin(t * 3.1) * 0.06; P.blob.scale.set(1.2 + w, 0.95 - w, 1.0 + w * 0.5); }
    return move;
  }
  place(at, rotDeg, move = 0) {
    const yaw = rotDeg * D2R;
    const p = [at[0] + Math.sin(yaw) * move, at[1] - Math.cos(yaw) * move, at[2] ?? 0];
    this.group.position.copy(b2t(p));
    this.group.rotation.set(0, yaw, 0);
    return p;
  }
  headWorld() { const v = new THREE.Vector3(); (this.parts.head ?? this.group).getWorldPosition(v); return [v.x, -v.z, v.y]; }
}
