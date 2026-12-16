// THE CAST in Three.js: our v2 Blender characters (GLB exported from char_v2.py) driven through the same pivots.
// express() and pose() follow char_v2.py's ZChar.express / ZChar.pose exactly (same tables, exported as JSON); the
// animation clips are pure functions of time (no mixer state), so any frame renders the same on its own.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { setLocB, getLocB, setScaleB, bEulerQuat, b2t, clamp, smooth } from "./coords.js";

const D2R = Math.PI / 180;
const srgbLin = (h) => { const c = new THREE.Color(h); return c; }; // THREE.Color(hex) is already linear in r152+
const JOINTS = ["torso", "neck", "thighL", "thighR", "kneeL", "kneeR", "shoulderL", "shoulderR", "elbowL", "elbowR"];
// expression names used by the engine -> the v2 table's names (the v2 face set has no "shocked": terrified is it)
export const FACE_ALIAS = {};
// (owner 2026-11-29) poses the v2 table lacks, for gestures that read in a medium shot: a shrug (palms out, shoulders up,
// head tilted) and one arm straight up (a hand raised in class); same joint numbers as the table (degrees, Blender axes)
// (owner 2026-11-29: "point, hands on head still read as standing") the table's weak ones draw the new poses
export const POSE_SWAP = { point: "point_out", hands_head: "hands_on_head" };
export const EXTRA_POSES = {
  // (owner 2026-11-29, measured on the kid) point = a straight arm at shoulder height, out and a little forward; hands on
  // head = both hands at the temples (the arms are short: the top of the head is out of reach); look down = a nod forward
  point_out: { shoulderR: [-30, 85, 0], elbowR: [0, 0, 0], neck: [0, 0, -6] },
  hands_on_head: { shoulderL: [0, -165, 0], shoulderR: [0, 165, 0], elbowL: [-75, 0, 0], elbowR: [-75, 0, 0] },
  nod_down: { neck: [22, 0, 0] },
  shrug: { shoulderL: [-10, -62, 0], shoulderR: [-10, 62, 0], elbowL: [-95, 0, 0], elbowR: [-95, 0, 0], neck: [0, 0, 14], torso: [0, 0, 0] },
  // (the shoulder's 2nd number lifts the arm out to the side: measured, 2026-11-29)
  arm_up: { shoulderR: [-10, 168, 0], elbowR: [-4, 0, 0], shoulderL: [0, -7, 0], elbowL: [-6, 0, 0], neck: [-6, 0, 0] },
  both_up: { shoulderL: [-8, -158, 0], shoulderR: [-8, 158, 0], elbowL: [-4, 0, 0], elbowR: [-4, 0, 0], neck: [-12, 0, 0], torso: [4, 0, 0] },
};
// (owner 2026-11-29) EXPRESSIONS WITH WHITE EYES, in our own style: each black eye becomes a pupil in front of a white
// eyeball (sclera, its size; pupil, its size; look, where the pupils point; cross, each pupil its own way). The black-eye
// faces above stay as they were. The strongest ones are for the big moments (planner rule).
export const WHITE_EXPR = {
  neutral_white: { brow_z: 0, brow_tilt: 0, lid: 0.05, lid_tilt: 0, low: 0, mouth: "line", white: { sclera: 1.22, pupil: 0.62 } },
  shocked: { brow_z: 0.22, brow_tilt: 16, lid: 0.0001, lid_tilt: 0, low: 0, mouth: "big_o", white: { sclera: 1.5, tall: 1.12, pupil: 0.3 } },
  terrified_white: { brow_z: 0.24, brow_tilt: 32, lid: 0.0001, lid_tilt: 0, low: 0, mouth: "frown_open", white: { sclera: 1.48, tall: 1.08, pupil: 0.24, shake: true } },
  suspicious: { brow_z: -0.06, brow_tilt: -12, lid: 0.46, lid_tilt: 6, low: 0, mouth: "side_line", look: [0.08, 0], asym: { L: { brow_z: 0.1, brow_tilt: 8, lid: -0.1 } }, white: { sclera: 1.18, pupil: 0.55 } },
  crying_white: { brow_z: 0.02, brow_tilt: 26, lid: 0.36, lid_tilt: -16, low: 0, mouth: "frown_open", tears: true, white: { sclera: 1.2, pupil: 0.5, look: [0, -0.03] } },
  angry_white: { brow_z: -0.12, brow_tilt: -32, lid: 0.3, lid_tilt: 24, low: 0, mouth: "grit", white: { sclera: 1.22, pupil: 0.4 } },
  smug_white: { brow_z: 0, brow_tilt: -6, lid: 0.38, lid_tilt: 4, low: 0, mouth: "smirk", look: [0.05, 0], asym: { L: { brow_z: 0.12, brow_tilt: 10 } }, white: { sclera: 1.16, pupil: 0.5 } },
  sleepy_white: { brow_z: -0.05, brow_tilt: 0, lid: 0.74, lid_tilt: 0, low: 0, mouth: "small_line", white: { sclera: 1.12, pupil: 0.55, look: [0, -0.04] } },
  dizzy: { brow_z: 0.06, brow_tilt: 10, lid: 0.12, lid_tilt: 0, low: 0, mouth: "wavy", asym: { L: { brow_z: 0.08, brow_tilt: -14 } }, white: { sclera: 1.32, pupil: 0.36, cross: { L: [0.07, 0.06], R: [0.07, -0.06] } } },
};

export async function loadCharacter(url, metaUrl) {
  const [gltf, meta] = await Promise.all([new GLTFLoader().loadAsync(url), fetch(metaUrl).then((r) => r.json())]);
  return { gltf, meta };
}

export class Actor {
  constructor(asset, opts = {}) {
    const { gltf, meta } = asset;
    this.meta = meta;
    this.group = gltf.scene.clone(true);
    this.id = opts.id ?? meta.char;
    this.eyeEnv = opts.eyeEnv ?? null; this.eyeEnvK = opts.eyeEnvK;
    const by = {};
    this.group.traverse((o) => { by[o.name] = o; });
    const nm = (n) => by[n] ?? by[n.replace(/[.\s]/g, "_")] ?? by[THREE.PropertyBinding.sanitizeNodeName(n)];
    this.J = Object.fromEntries(Object.entries(meta.joints).map(([k, n]) => [k, nm(n)]));
    this.F = {
      eyes: { L: nm(meta.face.eyes.L), R: nm(meta.face.eyes.R) }, lid: { L: nm(meta.face.lid.L), R: nm(meta.face.lid.R) },
      low: { L: nm(meta.face.low.L), R: nm(meta.face.low.R) }, brow: { L: nm(meta.face.brow.L), R: nm(meta.face.brow.R) },
      mouth: Object.fromEntries(Object.entries(meta.face.mouth).map(([k, n]) => [k, nm(n)])),
      blush: meta.face.blush.map(nm), tears: nm(meta.face.tears),
    };
    this.browRest = { L: getLocB(this.F.brow.L), R: getLocB(this.F.brow.R) };
    this.root = this.J.root;
    this.hs = meta.spec.body.head;
    this.k = meta.k;
    // THE BACKGROUND CAST (order runner 2026-11-26): a variant of a main-cast body: its own colours, height, accessories
    this.variant = opts.variant ?? null;
    this.colors = { ...meta.spec.colors, ...(this.variant?.colors ?? {}) };
    this.baseScale = this.variant?.scale ?? 1;
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    });
    this._hairRamp(by);
    this._materials();
    this._whiteEyes();
    if (this.variant) this._variant();
    this._glowHalos();
  }

  /** a variant's own materials (the GLB's are shared by every clone) + accessories on the head / torso */
  _variant() {
    const C = this.colors, own = new Map();
    const pick = (n) => (/_(top|blouse)$/.test(n) ? C.top : /_top2$/.test(n) ? C.top_dark : /_trim$/.test(n) ? C.trim : /_legs$/.test(n) ? C.legs : /_legs2$/.test(n) ? C.legs_dark
      : /_shoe$/.test(n) ? C.shoe : /_(skin|lidskin)$/.test(n) ? C.skin : /_skin2$/.test(n) ? C.skin_dark : null);
    this.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const n = o.material.name || "", c = pick(n);
      if (!c) return;
      if (!own.has(o.material.uuid)) { const m = o.material.clone(); m.color = new THREE.Color(c); if (m.sheenColor) m.sheenColor = m.color.clone().multiplyScalar(0.6); own.set(o.material.uuid, m); }
      o.material = own.get(o.material.uuid);
    });
    if (this.J.badge) this.J.badge.visible = false;   // the Z badge is the narrator's
    const [hw, hd, hh] = this.meta.hdim, H = this.J.head, T = this.J.torso;
    const mat = (c, r = 0.6) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: r });
    const add = (parent, geo, m, pos, rot = [0, 0, 0]) => { const x = new THREE.Mesh(geo, m); x.position.set(...pos); x.rotation.set(...rot); x.castShadow = true; x.frustumCulled = false; x.name = "acc"; parent.add(x); return x; };
    for (const a of this.variant.acc ?? []) {
      const c = a.c ?? "#333333";
      if (a.kind === "cap") { add(H, new THREE.CylinderGeometry(hw * 0.52, hw * 0.54, hh * 0.22, 20), mat(c), [0, hh * 0.56, 0]); add(H, new THREE.BoxGeometry(hw * 0.7, hh * 0.04, hd * 0.45), mat(c), [0, hh * 0.47, hd * 0.6]); }
      if (a.kind === "beanie") add(H, new THREE.SphereGeometry(hw * 0.56, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(c, 0.9), [0, hh * 0.42, 0]);
      if (a.kind === "headband") add(H, new THREE.BoxGeometry(hw * 1.06, hh * 0.09, hd * 1.06), mat(c), [0, hh * 0.36, 0]);
      if (a.kind === "bow") { add(H, new THREE.SphereGeometry(hw * 0.13, 10, 8), mat(c), [hw * 0.33, hh * 0.55, 0]).scale.set(1.6, 1, 0.7); add(H, new THREE.SphereGeometry(hw * 0.13, 10, 8), mat(c), [hw * 0.15, hh * 0.55, 0]).scale.set(1.6, 1, 0.7); }
      if (a.kind === "glasses") for (const sx of [-1, 1]) add(H, new THREE.TorusGeometry(hw * 0.13, hw * 0.022, 8, 20), mat(c, 0.3), [sx * hw * 0.2, hh * 0.04, hd * 0.52]);
      if (a.kind === "backpack" && T) add(T, new THREE.BoxGeometry(hw * 0.75, hh * 0.8, hd * 0.35), mat(c, 0.8), [0, hh * 0.15, -hd * 0.5]);
      if (a.kind === "tophat") { add(H, new THREE.CylinderGeometry(hw * 0.38, hw * 0.38, hh * 0.6, 20), mat(c), [0, hh * 0.85, 0]); add(H, new THREE.CylinderGeometry(hw * 0.6, hw * 0.6, hh * 0.04, 20), mat(c), [0, hh * 0.56, 0]); }
    }
  }

  /** a white eyeball behind each eye (hidden until a white-eye face): the eye's own shape, white, a soft coat */
  _whiteEyes() {
    this.W = {};
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xfbfbf8, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.15 });
    for (const side of ["L", "R"]) {
      const E = this.F.eyes[side]; if (!E) continue;
      let mesh = E.isMesh ? E : null; if (!mesh) E.traverse((o) => { if (!mesh && o.isMesh && /_eye$/.test(o.material?.name ?? "")) mesh = o; });
      if (!mesh || !E.parent) continue;
      const sc = new THREE.Mesh(mesh.geometry, mat); sc.name = `${side}_sclera`; sc.castShadow = false; sc.frustumCulled = false; sc.visible = false;
      if (mesh !== E) { sc.position.copy(mesh.position); sc.quaternion.copy(mesh.quaternion); sc.scale.copy(mesh.scale); const g = new THREE.Group(); g.add(sc); E.parent.add(g); this.W[side] = { sc, holder: g, inner: true }; }
      else { E.parent.add(sc); this.W[side] = { sc, inner: false }; }
      this.W[side].baseScale = E.scale.clone();
    }
  }

  /** the Blender glare on very bright emitters (the Shadow's eyes, emission 14): a soft additive halo sprite on each,
   * the size of the measured Blender glow (~1.8x the eye); normal glints (emission 4) get none */
  _glowHalos() {
    const meshes = [];
    this.group.traverse((o) => { if (o.isMesh && o.material?.emissiveIntensity >= 8) meshes.push(o); });
    if (!meshes.length) return;
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const g = cv.getContext("2d"), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,240,180,0.9)"); grd.addColorStop(0.35, "rgba(255,225,150,0.35)"); grd.addColorStop(1, "rgba(255,210,120,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const m of meshes) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: this.haloK ?? 0.55 }));
      const r = m.geometry.boundingSphere.radius * 3.6;
      sp.scale.set(r, r, r);
      sp.position.copy(m.geometry.boundingSphere.center);
      sp.name = m.name + "_halo";
      m.add(sp);
    }
  }

  /** char_v2.py zc_hair_mat: a lighter band toward the top (head-space height ramp base -> light from 45%) */
  _hairRamp(by) {
    const c = this.colors ?? this.meta.spec.colors, hs = this.hs;
    const top = this.meta.hdim[2] / 2, z0 = top * 0.3, z1 = top + 0.5 * hs;
    const base = srgbLin(c.hair), light = srgbLin(c.hair_light);
    this.group.updateMatrixWorld(true);
    for (const o of Object.values(by)) {
      if (!o.isMesh || !o.material || !/_hair$/.test(o.material.name)) continue;
      const g = o.geometry = o.geometry.clone();
      const pos = g.attributes.position, col = new Float32Array(pos.count * 3), v = new THREE.Vector3();
      // into the head's local space (the hair hangs under the head)
      const toHead = new THREE.Matrix4();
      let p = o, m = new THREE.Matrix4();
      while (p && p !== this.J.head) { m.premultiply(p.matrix); p = p.parent; }
      toHead.copy(m);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toHead);
        const f = clamp((v.y - z0) / (z1 - z0), 0, 1), u = f < 0.45 ? 0 : (f - 0.45) / 0.55;
        const cc = base.clone().lerp(light, u);
        col.set([cc.r, cc.g, cc.b], i * 3);
      }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      o.material = o.material.clone();
      o.material.vertexColors = true;
      o.material.color.set(0xffffff);
    }
  }

  /** the Blender finish on top of the glTF basics: clearcoat on eyes and hair (Principled coat), soft fabric sheen */
  _materials() {
    const seen = new Map();
    this.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const m0 = o.material, key = m0.uuid;
      if (!seen.has(key)) {
        const n = m0.name || "";
        let m = m0;
        if (/_eye$|_hair|_glint/.test(n) || /_hair/.test(o.name)) {
          m = new THREE.MeshPhysicalMaterial().copy(m0);
          m.clearcoat = /_eye$/.test(n) ? 0.6 : 0.25;
          m.clearcoatRoughness = 0.1;
          if (/_eye$/.test(n)) { m.roughness = 0.12; if (this.eyeEnv) { m.envMap = this.eyeEnv; m.envMapIntensity = this.eyeEnvK ?? 1.0;   /* measured: eye area 68 vs Blender 69 */ } else m.envMapIntensity = 0.6; }   // a studio-room reflection: the soft window highlight of the Blender eyes
        }
        if (/_(top|top2|legs)$/.test(n)) { m = new THREE.MeshPhysicalMaterial().copy(m0); m.sheen = 0.35; m.sheenRoughness = 0.8; m.sheenColor = m0.color.clone().multiplyScalar(0.6); }
        if (!/_eye$/.test(n)) m.envMapIntensity = 1.0;
        // Blender spec > 0.5 exports as a specular colour > 1 (KHR_materials_specular): Three.js turns that into chrome
        if (m.specularColor) { const k = Math.max(m.specularColor.r, m.specularColor.g, m.specularColor.b); if (k > 1) m.specularColor.multiplyScalar(1 / k); }
        seen.set(key, m);
      }
      o.material = seen.get(key);
    });
  }

  place(at, rotDeg = 0) {
    this.root.position.copy(b2t(at));
    this.yaw = rotDeg * D2R;
    this.root.quaternion.copy(bEulerQuat(0, 0, this.yaw));
    this.at = at;
  }

  /** face a Blender world point (char_v2 face_to) */
  faceTo(p) {
    const a = Math.atan2(p[0] - this.at[0], -(p[1] - this.at[1]));
    this.place(this.at, a / D2R);
  }

  // ------------------------------------------------------------------ char_v2.py ZChar.express (same numbers)
  express(name, blink = 0) {
    // (owner 2026-11-29) the white-eyed neutral is the default face in every shot; the black-eyed one is "neutral_black"
    const nm0 = !name || name === "neutral" ? "neutral_white" : name === "neutral_black" ? "neutral" : name;
    const X = (nm0 === "neutral" ? null : WHITE_EXPR[nm0]) ?? this.meta.expr[FACE_ALIAS[nm0] ?? nm0] ?? this.meta.expr.neutral, hs = this.hs, e0 = this.meta.eye0, Wx = X.white ?? null;
    for (const [s, side] of [[1, "L"], [-1, "R"]]) {
      const as = (X.asym ?? {})[side] ?? {};
      const b = this.F.brow[side], r = this.browRest[side];
      setLocB(b, [r[0], r[1], e0[side][2] + (0.4 + X.brow_z + (as.brow_z ?? 0)) * hs]);
      b.quaternion.copy(bEulerQuat(0, s * (X.brow_tilt + (as.brow_tilt ?? 0)) * D2R, 0));
      const lid = this.F.lid[side];
      const lv = Math.max(0.0001, Math.min(1, X.lid + (as.lid ?? 0)));
      // (a white-eye face: the lid as wide as the white eyeball and just in front of it, so it closes over it, not a bump)
      setScaleB(lid, Wx ? [Wx.sclera * 1.0, 0.32, Math.max(lv, blink) * (Wx.tall ?? 1) * 1.15] : [1, 1, Math.max(lv, blink)]);
      lid.quaternion.copy(bEulerQuat(0, -s * X.lid_tilt * D2R, 0));
      const [ex0, ey0, ez0] = e0[side];
      setLocB(this.F.low[side], [ex0, ey0 + 0.06 - 0.1 * Math.min(1, X.low * 2.5), ez0 - 0.2 * 1.28 * hs - 0.08 * hs + X.low * 0.36 * hs]);
      const [dx, dz] = X.look ?? [0, 0];
      const es = X.eye_scale ?? 1, Wd = this.W?.[side];
      if (Wx && Wd) {
        // the white eyeball where the eye was (a touch behind), the black eye in front of it as the pupil
        const [px, pz] = Wx.cross?.[side] ?? Wx.look ?? [0, 0], jit = Wx.shake ? 0.012 * Math.sin(performance.now() * 0.09 + (side === "L" ? 0 : 2)) : 0;
        const T = Wd.inner ? Wd.holder : Wd.sc; setLocB(T, [ex0 + dx * hs * 0.4, ey0 + 0.025, ez0 + dz * hs * 0.4]); setScaleB(T, [Wx.sclera, 0.92, Wx.sclera * (Wx.tall ?? 1)]); Wd.sc.visible = true;
        setLocB(this.F.eyes[side], [ex0 + (dx * 0.4 + px) * hs + jit, ey0 - 0.035, ez0 + (dz * 0.4 + pz) * hs]);
        setScaleB(this.F.eyes[side], [Wx.pupil, 1, Wx.pupil]);
      } else {
        if (Wd) Wd.sc.visible = false;
        setLocB(this.F.eyes[side], [ex0 + dx * hs, ey0, ez0 + dz * hs]);
        setScaleB(this.F.eyes[side], [es, 1, es]);
      }
    }
    for (const [k, e] of Object.entries(this.F.mouth)) { const v = k === (this._mouthOverride ?? X.mouth) ? 1 : 0.0001; e.scale.setScalar(v); }
    for (const o of this.F.blush) { const v = X.blush ? 1 : 0.0001; setScaleB(o, [1.3 * v, 0.2 * v, 0.75 * v]); }
    const tv = X.tears ? 1 : 0.0001;
    this.F.tears.scale.setScalar(tv);
    this.expr = name;
  }

  // ------------------------------------------------------------------ char_v2.py ZChar.pose (degrees, Blender axes)
  poseTable(name) {
    const nm = POSE_SWAP[name] ?? name;
    return { ...this.meta.poses.stand, ...(POSE_SWAP[name] ? EXTRA_POSES[nm] : this.meta.poses[nm] ?? EXTRA_POSES[nm] ?? {}) };
  }
  applyPose(P) {
    for (const j of JOINTS) {
      if (!this.J[j]) continue;   // the critter has no body joints
      const r = P[j] ?? [0, 0, 0];
      this.J[j].quaternion.copy(bEulerQuat(r[0] * D2R, r[1] * D2R, r[2] * D2R));
    }
    const b = this.meta.spec.body;
    if (!this.J.hip || this.meta.hipRestZ == null) return;
    setLocB(this.J.hip, [P.hip_dx ?? 0, P.hip_dy ?? 0, this.meta.hipRestZ + (P.hip_dz ?? 0) * (b.thigh + b.shin)]);
  }
}

// ---------------------------------------------------------------- THE ANIMATION LIBRARY (pure functions of time)
// Each clip returns a pose (the v2 table's degrees + time layers) and, for moving clips, metres along the facing.
const add = (P, j, d) => { const r = P[j] ?? [0, 0, 0]; P[j] = [r[0] + (d[0] ?? 0), r[1] + (d[1] ?? 0), r[2] + (d[2] ?? 0)]; };
function breathe(P, t, amp = 1, ph = 0) {
  const s = Math.sin(t * (1.7 / 1.1) + ph);
  add(P, "torso", [1.6 * amp * s, 0, 1.2 * amp * s]);
  add(P, "neck", [-2.0 * amp * s, 1.5 * amp * Math.cos(t * (1.3 / 1.1) + ph), 0]);
}
function gait(P, t, run) {   // zc_walk: legs and arms swing (26 deg walking, 42 running), one step every 0.26 / 0.17 s
  const step = run ? 0.17 : 0.26, sw = run ? 42 : 26, ph = (t / step) * Math.PI;   // a full stride = 2 steps
  const s = Math.cos(ph);
  P.thighL = [-sw * s, 0, 0]; P.thighR = [sw * s, 0, 0];
  P.kneeL = [10 + 30 * Math.max(0, -s), 0, 0]; P.kneeR = [10 + 30 * Math.max(0, s), 0, 0];
  P.shoulderL = [sw * 0.8 * s, -6, 0]; P.shoulderR = [-sw * 0.8 * s, 6, 0];
  P.hip_dz = (P.hip_dz ?? 0) - 0.015 * Math.abs(Math.sin(ph));
}
export const CLIPS = {
  stand: (a) => ({ P: a.poseTable("stand") }),
  idle: (a, t) => { const P = a.poseTable("stand"); breathe(P, t, 1, a.id.length); return { P }; },
  walk: (a, t, o = {}) => { const P = a.poseTable("walk"); gait(P, t, false); return { P, move: (o.speed ?? 2.2) * t }; },
  run: (a, t, o = {}) => { const P = a.poseTable("run"); gait(P, t, true); add(P, "torso", [-10, 0, 0]); return { P, move: (o.speed ?? 5.0) * t }; },
  talk: (a, t) => { const P = a.poseTable("talk"); breathe(P, t, 1.4); add(P, "elbowR", [-10 * Math.sin(t * 5.1), 0, 0]); add(P, "neck", [3 * Math.sin(t * 3.3), 0, 0]); return { P, talking: true }; },
  shocked: (a, t) => { const P = a.poseTable(t < 0.12 ? "stand" : "freeze"); /* flinch threw the head sideways out of a close-up */ const k = smooth((t - 0.12) / 0.15); add(P, "neck", [-6 * k, 0, 0]); return { P, face: "shocked" }; },
  point: (a, t) => { const P = a.poseTable("point"); breathe(P, t, 0.6); return { P }; },
  sit: (a, t) => { const P = a.poseTable("sit"); breathe(P, t, 0.8); return { P }; },
  fall: (a, t) => { const k = smooth(t / 0.45); const A = a.poseTable("stumble"), B = a.poseTable("fall"); const P = lerpPose(A, B, k); return { P }; },
  celebrate: (a, t) => { const P = a.poseTable("cheer"); P.hip_dz = (P.hip_dz ?? 0) + 0.08 * Math.max(0, Math.sin(t * 9)); return { P, face: "big_smile" }; },
  scared: (a, t) => { const P = a.poseTable("back_away"); add(P, "torso", [0, 0, 1.5 * Math.sin(t * 38)]); add(P, "neck", [0, 0, 1.2 * Math.sin(t * 41 + 1)]); return { P, face: "scared" }; },
  // PORT (v2 acting library, acting_v2.py ZV_MOVES): a move = 3 pose tables played across the shot (o.poses, o.dur);
  // walk / run / sprint / stalk poses become the real gait and move the body; idle breathing on top
  move: (a, t, o = {}) => {
    // (2026-11-29, learned moves) optional timing from the reference videos: at = when the move starts (part of the shot),
    // split = when its first change is done, snap = a sudden change (else it eases); none given = as before
    const ps = o.poses ?? ["stand", "stand", "stand"], dur = Math.max(0.4, o.dur ?? 1.5), f0 = Math.min(1, t / dur), st0 = Math.max(0, Math.min(0.7, o.at ?? 0));
    const f = st0 > 0 ? Math.max(0, (f0 - st0) / (1 - st0)) : f0, sp = Math.max(0.1, Math.min(0.8, o.split ?? 0.35));
    const seg = f < sp ? 0 : 1, raw = seg === 0 ? f / sp : (f - sp) / (1 - sp), k = smooth(o.snap ? Math.min(1, raw * 3.5) : raw);
    const nm = ps[seg + 1] ?? ps[seg], gaitK = { walk: [false, 2.2], run: [true, 5.0], sprint: [true, 6.0], sprint_back: [true, 5.0], stalk: [false, 1.4] }[nm];
    const has = (n) => a.meta.poses?.[n] != null || EXTRA_POSES[n] != null;
    const A = a.poseTable(has(ps[seg]) ? ps[seg] : "stand"), B = a.poseTable(has(nm) ? nm : "stand");
    const P = lerpPose(A, B, k);
    if (gaitK) { gait(P, t, gaitK[0]); if (gaitK[0]) { add(P, "torso", [-18, 0, 0]); add(P, "thighL", [-8, 0, 0]); add(P, "kneeR", [12, 0, 0]); } } else breathe(P, t, 0.8, a.id.length);   // a run reads: a strong lean and a long stride
    if (nm === "shiver") add(P, "torso", [0, 0, 1.5 * Math.sin(t * 38)]);
    // (2026-11-29) a glide: the body moves without walking (a rider on a bike, someone on a cart): o.glide units / s
    return gaitK ? { P, move: gaitK[1] * t * (o.travel ?? 0.5) } : o.glide ? { P, move: o.glide * t } : { P };
  },
  /** hold one pose table (v2 POSES_OK: hold_up, press, catch, cover_head ...) */
  pose: (a, t, o = {}) => { const P = a.poseTable(a.meta.poses?.[o.pose] != null || EXTRA_POSES[o.pose] ? o.pose : "stand"); breathe(P, t, 0.7, a.id.length); return { P }; },
};
export function lerpPose(A, B, k) {
  const P = {};
  for (const j of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const a = A[j] ?? (typeof B[j] === "number" ? 0 : [0, 0, 0]), b = B[j] ?? (typeof A[j] === "number" ? 0 : [0, 0, 0]);
    P[j] = typeof a === "number" ? a + (b - a) * k : a.map((x, i) => x + (b[i] - x) * k);
  }
  return P;
}

/** an actor's state at time t from its timeline: clips [[t, name, opts]], faces [[t, name]]; a 0.18 s blend at each
 * clip change, blinks every ~2.6 s (3 frames), the reaction delay of zc_react (face lands 0.27 s after its cue) */
export function actorAt(a, spec, t, fps = 30) {
  const clips = spec.clips ?? [[0, "idle"]];
  let i = 0;
  while (i + 1 < clips.length && clips[i + 1][0] <= t) i++;
  const [c0, name, opts] = clips[i];
  const r = CLIPS[name](a, t - c0, opts);
  let P = r.P;
  if (i > 0 && t - c0 < 0.18) {
    const [p0, pn, po] = clips[i - 1];
    P = lerpPose(CLIPS[pn](a, c0 - p0, po).P, P, smooth((t - c0) / 0.18));
  }
  // where: start + metres along the facing for moving clips (all earlier moving clips add up)
  let at = [...spec.at], dist = 0;
  for (let k = 0; k <= i; k++) {
    const [ck, nk, ok] = clips[k], end = k < i ? clips[k + 1][0] : t;
    const m = CLIPS[nk](a, end - ck, ok).move;
    if (m) dist += m;
  }
  const yaw = (spec.rot ?? 0) * D2R;
  at = [at[0] + Math.sin(yaw) * dist, at[1] - Math.cos(yaw) * dist, at[2]];
  a.place(at, spec.rot ?? 0);
  a.applyPose(P);
  // the face: the timeline's face, a clip's own face wins; blinks; talking flaps the mouth
  const faces = spec.faces ?? [[0, "neutral"]];
  let f = faces[0][1];
  for (const [ft, fn] of faces) if (ft <= t) f = fn;
  if (r.face) f = r.face;
  const bt = (t + (spec.blinkPhase ?? 0.5)) % 2.6;
  const blink = bt < 3 / fps ? 1 : 0;
  a._mouthOverride = r.talking && Math.floor(t * 8) % 2 === 1 ? "small_o" : null;
  a.express(f, blink);
  return { at, P, face: f };
}
