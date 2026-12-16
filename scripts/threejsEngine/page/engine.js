// IN THIS TOWN, Three.js engine (engine flag "threejs"). One page renders any frame of a job as a pure function of t:
//   await ENGINE.load(job); ENGINE.frame(t) -> {shot, checks}; ENGINE.capture("jpeg"|"png") -> data URL
// Job: {width, height, fps, assets: {id: {glb, meta}}, set: {kind, time}, shots: [{t0, t1, cam, actors, set?}], words,
//   fx: {haze, bloom, grade, lens}, blur: {samples, shutter, auto}}; a shot may override fx / grade / lens / blur.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { loadCharacter, Actor } from "./cast.js";
import { actorAt } from "./acting.js";
import { camAt, applyCam, camCheck } from "./camera.js";
import { captionAt, drawCaption } from "./captions.js";
import { studio, CAL } from "./lights.js";
import { b2t, lensFov } from "./coords.js";
import { buildSet } from "./sets.js";
import { moodCurve } from "./mood.js";
import { buildPlace } from "./places.js";
import { city } from "./city.js";
import { Post } from "./post.js";
import { gradeOf } from "./grade.js";
import { Solver, SOLVE_W, SOLVE_H } from "./solver.js";
import { distanceOf } from "./edges.js";

import { BLOCKED_CAST } from "./blocked.js";
import { Monster } from "./monsters.js";
import { Thing, loadThing, loadParts, recipeGroup, Rain, Weather, Effects } from "./things.js";
import { gate, darkness } from "./gate.js";
import { makeTag, updateTag } from "./tags.js";
import { applyAct, pageGroup } from "./acts.js";

const E = (window.ENGINE = {
  async load(job) {
    this.job = job;
    try { await document.fonts.load("900 90px 'Archivo Black'"); } catch { /* the caption font (Linux has no Arial Black) */ }
    const W = job.width, H = job.height;
    const canvas = document.getElementById("gl");
    canvas.width = W; canvas.height = H;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }));
    r.setPixelRatio(1);
    r.setSize(W, H, false);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;   // (soft PCF in r187) VSM streaked the studio backdrop
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = job.exposure ?? 1.0;
    Object.assign(CAL, job.cal ?? {});
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 2500);
    // the cast (a blocked character never loads into a story)
    this.assets = {};
    for (const id of Object.keys(job.assets ?? {})) if (BLOCKED_CAST[id] && !job.allowBlocked) throw new Error(`"${id}" is blocked from stories: ${BLOCKED_CAST[id]}`);
    for (const [id, a] of Object.entries(job.assets ?? {})) this.assets[id] = await loadCharacter(a.glb, a.meta);
    { const pm = new THREE.PMREMGenerator(r); this.eyeEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.actors = {};
    for (const s of job.shots) for (const ac of s.actors ?? []) {
      if (this.actors[ac.id]) continue;
      const A = new Actor(this.assets[ac.asset ?? ac.id], { id: ac.id, eyeEnv: this.eyeEnv, eyeEnvK: job.eyeEnvK, variant: ac.variant ?? null });
      A.group.traverse((o) => { o.userData.actor = true; o.userData.who = ac.id; });
      this.actors[ac.id] = A;
      this.scene.add(A.group);
    }
    // the monsters (page/monsters.js): job.monsters = {id: spec}; a shot lists who is in it (shot.monsters)
    this.monsters = {};
    for (const [id, spec] of Object.entries(job.monsters ?? {})) { const Mo = new Monster(spec, id); Mo.group.traverse((o) => { o.userData.who = id; }); this.monsters[id] = Mo; this.scene.add(Mo.group); }
    // PORT: entities / animals (static GLBs per state), recipe props, raining things, weather
    this.things = {};
    for (const [id, t] of Object.entries(job.things ?? {})) { const T = new Thing(await loadThing(t.glb), id); this.things[id] = T; this.scene.add(T.group); }
    await loadParts(job.recipes);   // PARTS LIBRARY models used by the recipes (part prims)
    this.propGroups = [];
    job.shots.forEach((s, i) => (s.props ?? []).forEach((pr) => {
      // (owner 2026-11-29, acts.js) a page with text is its own sheet; an open / close act has its second state ready
      const mk = (st) => (pr.recipe === "_page" ? pageGroup(pr.text ?? "", pr.page ?? {}) : recipeGroup(job.recipes?.[pr.recipe]?.prims ?? [], st, pr.scale ?? 1));
      const g = mk(pr.state ?? job.recipes?.[pr.recipe]?.states?.[0] ?? null); g.name = `prop_${pr.recipe}`; g.traverse((o) => { o.userData.prop = pr.recipe; }); g.visible = false; this.scene.add(g);
      let g2 = null; if (pr.act?.to && ["open", "close"].includes(pr.act.kind)) { g2 = mk(pr.act.to); g2.name = `prop_${pr.recipe}_2`; g2.traverse((o) => { o.userData.prop = pr.recipe; }); g2.visible = false; this.scene.add(g2); }
      this.propGroups.push({ shot: i, pr, g, g2 });
    }));
    this.rains = {};
    for (const s of job.shots) if (s.rain && !this.rains[s.rain.kind] && job.recipes?.[s.rain.kind]) { const R = new Rain(this.scene, job.recipes[s.rain.kind].prims, s.rain); R.visible = false; this.rains[s.rain.kind] = R; }
    if (job.shots.some((s) => ["rain", "storm", "snow"].includes(s.weather))) this.weather = new Weather(this.scene);
    if (job.shots.some((s) => s.effect)) this.effects = new Effects(this.scene);
    // the set + its light
    const set = job.set ?? { kind: "studio", time: "day" };
    if (set.kind === "studio") studio(r, this.scene, set.time);
    else if (set.kind === "mask") { this.scene.background = new THREE.Color(0, 0, 0); this.scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.scene.traverse((o) => { if (o.isSprite) o.visible = false; }); }   // PORT: the GLB gate silhouette (the subject alone on black)
    else if (set.kind === "city") this.setInfo = city(r, this.scene, set);
    else if (set.kind === "place") {   // any v2 place
      const P = await fetch(set.payload).then((x) => x.json());
      await loadParts({ place: { prims: P.prims } });   // a place built from parts
      if (P.base === "suburb") {
        // PORT (set_v2.py zv_build_set: "the suburb is Stage A's street + our own additions"): our Stage A street with
        // its own light table, then the payload's pieces on top
        const T = { day: "day", morning: "day", golden: "dusk", dusk: "dusk", night: "night", storm: "night" }[set.time ?? "day"] ?? "day";
        this.setInfo = buildSet(r, this.scene, { kind: "suburb", time: T, events: set.events ?? [] });
        const add = buildPlace(r, this.scene, P, { ...set, primsOnly: true });
        Object.assign(this.setInfo, { indoor: false, spots: add.spots, cameras: add.cameras });
      } else this.setInfo = buildPlace(r, this.scene, P, set);
    }
    else this.setInfo = buildSet(r, this.scene, set);
    this.moodAt = moodCurve(job.shots);   // the shots' light states (lit / dimming / dark / night) -> mood m(t)
    const lk = (this.lookCfg = { ...(this.setInfo?.look ?? {}), ...(job.look ?? {}) });
    if (lk.toneMapping === "linear") r.toneMapping = THREE.LinearToneMapping;   // Blender "Standard" view transform
    if (lk.exposure != null) r.toneMappingExposure = lk.exposure * (job.exposure ?? 1);
    this.baseExposure = r.toneMappingExposure;
    // the v2 character light (char_v2 zc_char_light): a warm key from the camera side, a cool rim from behind
    this.charLights = {};
    if (this.setInfo?.charLight) for (const id of Object.keys(this.actors)) {
      // a narrow soft cone on the head and torso: a 70 deg cone flooded the ground white at night (owner 2026-11-26)
      const mk = (rgb) => { const L = new THREE.SpotLight(new THREE.Color(...rgb), 0, 0, THREE.MathUtils.degToRad(24), 1, 2); this.scene.add(L, L.target); return L; };
      this.charLights[id] = { key: mk([1.0, 0.86, 0.72]), rim: mk([0.7, 0.8, 1.0]) };
    }
    this.post = new Post(r, W, H);
    // the 2D output (the frame + its caption)
    const out = document.getElementById("out");
    out.width = W; out.height = H;
    this.ctx = out.getContext("2d");
    return { actors: Object.keys(this.actors), gl: r.getContext().getParameter(r.getContext().VERSION), renderer: this.rendererName() };
  },
  rendererName() {
    const gl = this.renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  },
  shotAt(t) {
    const S = this.job.shots;
    for (let i = 0; i < S.length; i++) if (t >= S[i].t0 && t < S[i].t1) return i;
    return S.length - 1;
  },
  /** the world at time t (actors, camera, set, character light): no rendering */
  pose(t) {
    const i = this.shotAt(t), s = this.job.shots[i], u = t - s.t0;
    for (const [id, A] of Object.entries(this.actors)) A.group.visible = false;
    const heads = [];
    for (const ac of s.actors ?? []) {
      const A = this.actors[ac.id];
      A.group.visible = true;
      const st = actorAt(A, { t0: s.t0, ...ac }, u, this.job.fps ?? 30);
      heads.push([st.at[0], st.at[1], st.at[2] + A.meta.spec.height * 0.86 * (A.scaleNow ?? 1)]);
    }
    for (const Mo of Object.values(this.monsters ?? {})) Mo.group.visible = false;
    for (const mo of s.monsters ?? []) {
      const Mo = this.monsters[mo.id]; if (!Mo) continue;
      Mo.group.visible = true;
      const mv = Mo.update(u, mo.anim ?? "idle", mo.speed ?? 1);
      Mo.place(mo.at, mo.rot ?? 0, mv);
      Mo.group.updateMatrixWorld(true);
      heads.push(Mo.headWorld());
    }
    for (const T of Object.values(this.things ?? {})) T.group.visible = false;
    for (const th of s.things ?? []) { const T = this.things[th.id]; if (!T) continue; T.group.visible = true; const mv = T.update(u, th.anim ?? "idle"); T.place(th.at, th.rot ?? 0, mv); T.group.updateMatrixWorld(true); const v = new THREE.Vector3(); T.group.getWorldPosition(v); heads.push([v.x, -v.z, v.y + T.h * 0.8]); }
    const cs = camAt(s.cam.face ? this.faceCam(s.cam) : s.cam, u, s.t1 - s.t0);
    applyCam(this.cam, cs);
    // props: on the ground at a point, or at a person's hand / head / back (follows the joint every frame)
    for (const P of this.propGroups ?? []) {
      P.g.visible = P.shot === i; if (P.g2) P.g2.visible = false;
      if (!P.g.visible) continue;
      const pr = P.pr;
      if (pr.who && this.actors[pr.who]) {
        const A = this.actors[pr.who]; A.group.updateMatrixWorld(true);
        const j = pr.at === "head" ? A.J.head : pr.at === "back" ? A.J.torso : pr.at === "neck" ? (A.J.neck ?? A.J.torso) : (A.J.handR ?? A.J.elbowR);
        const w = new THREE.Vector3(); j.getWorldPosition(w);
        if (pr.at === "head") { const g = A.J.head.geometry; if (!g.boundingBox) g.computeBoundingBox(); const top = new THREE.Vector3(0, g.boundingBox.max.y, 0).applyMatrix4(A.J.head.matrixWorld); w.copy(top); }
        if (pr.at === "back") w.add(new THREE.Vector3(-Math.sin(A.yaw) * 0.4, 0.3, -Math.cos(A.yaw) * -0.4));
        P.g.position.copy(w); P.g.rotation.set(0, A.yaw, 0);
        if (pr.at === "hand" && pr.act?.kind !== "hold_up") {
          P.g.position.y -= 0.15 * (pr.scale ?? 1);
          // (owner 2026-11-26 round 6) "no prop over a face": a carried thing sits at chest or hip height, a little in
          // front of the body (the raised hand of a pose does not lift it over the face)
          const head = new THREE.Vector3(); A.J.head.getWorldPosition(head); const base = A.group.position.y, chest = base + (head.y - base) * 0.58;
          const bb = new THREE.Box3().setFromObject(P.g), top = bb.max.y - P.g.position.y;
          if (P.g.position.y + top > chest) { P.g.position.y = Math.max(base + (head.y - base) * 0.3, chest - top); P.g.position.x += Math.sin(A.yaw) * 0.35; P.g.position.z += Math.cos(A.yaw) * 0.35; }
        }
      } else if (pr.path) {
        // (owner 2026-11-27) A THING THAT MOVES in its shot (a vehicle driving, slowing and stopping): from path[0] to
        // path[1] over the shot; stop = it slows to a halt at path[1] (ease out), else a steady speed
        const k = Math.min(1, Math.max(0, u / Math.max(0.01, s.t1 - s.t0))), e = pr.stop ? 1 - (1 - k) * (1 - k) : k, a = pr.path[0], b = pr.path[1];
        P.g.position.copy(b2t([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * e]));
        P.g.rotation.set(0, (pr.rot ?? 0) * Math.PI / 180, 0);
      } else if (pr.pos) { P.g.position.copy(b2t(pr.pos)); P.g.rotation.set(0, (pr.rot ?? 0) * Math.PI / 180, 0); }
      if (pr.act) applyAct(P, u, this.actors, cs);   // the thing's own move, on its word (acts.js)
    }
    // HEAD TAGS (owner 2026-11-29, tags.js): a bubble above the head of each actor whose shot entry has a tag
    this.tagSprites ??= {};
    for (const T of Object.values(this.tagSprites)) T.sp.visible = false;
    for (const ac of s.actors ?? []) {
      const A = this.actors[ac.id]; if (!ac.tag || !A) continue;
      let T = this.tagSprites[ac.id]; if (!T) { T = makeTag(); this.tagSprites[ac.id] = T; this.scene.add(T.sp); }
      A.group.updateMatrixWorld(true); const g = A.J.head.geometry; if (!g.boundingBox) g.computeBoundingBox();
      const top = new THREE.Vector3(0, g.boundingBox.max.y, 0).applyMatrix4(A.J.head.matrixWorld); top.y += ac.tag.lift ?? 0;   // (a hat on the head: the tag floats above the hat)
      updateTag(T, ac.tag, u, top, (A.meta.spec.height ?? 3.04) * (A.scaleNow ?? 1)); T.sp.visible = true;
    }
    for (const [k, R] of Object.entries(this.rains ?? {})) { R.visible = s.rain?.kind === k; if (R.group.visible) R.update(t, cs); }
    if (this.weather) { const wx = this.weather.update(t, s.weather, cs); this.flash = wx.flash ?? 0; }
    if (this.effects) this.effects.update(t, s.effect ?? null, cs, s.effectAt ?? null);
    // WIND IS DRAWN AS WIND (owner 2026-11-26 round 5): scarves / flags flap, trees bend while the shot is windy
    {
      const windy = s.effect === "wind" || s.weather === "wind";
      if (!this._wind) { this._wind = { fl: [], bd: [] }; this.scene.traverse((o) => { if (o.userData.flutter) this._wind.fl.push(o); if (o.userData.bend) this._wind.bd.push(o); }); }
      for (const o of this._wind.fl) { const f = o.userData.flutter; o.quaternion.copy(f.q); if (windy) o.rotateX(Math.sin(t * 9 + f.ph) * 0.35 + 0.25); }
      for (const o of this._wind.bd) { const b = o.userData.bend; o.position.copy(b.p); if (windy) o.position.x += (Math.sin(t * 2.2 + b.ph) * 0.5 + 0.6) * b.k; }
    }
    // LIGHTS THAT CHANGE ON A WORD (owner 2026-11-26): "the whole room went dark" goes dark from its word (0.25 s fade)
    // (owner 2026-11-29, staging) a room "in the dark": dim from the start (s.dimK), the lamps and the light under a door still glow
    this.darkK = s.dimK != null ? s.dimK : s.darkAt != null && u >= s.darkAt ? Math.max(0.16, 1 - ((u - s.darkAt) / 0.25) * 0.84) : 1;
    let mv = null;
    this.renderer.toneMappingExposure = this.baseExposure * (this.flash ? 2.4 : 1) * (this.darkK ?? 1);
    if (this.setInfo?.update) {
      mv = this.setInfo.update(t, this.cam, this.moodAt(t), s);
      if (mv?.exposure != null) this.renderer.toneMappingExposure = mv.exposure * (this.job.exposure ?? 1) * (this.darkK ?? 1);   // (2026-11-29) a dim / dark room stays dim when the place has its own light curve
    }
    for (const [id, A] of Object.entries(this.actors)) {
      const CL = this.charLights[id];
      if (!CL) continue;
      CL.key.visible = CL.rim.visible = A.group.visible;
      if (!A.group.visible) continue;
      A.group.updateMatrixWorld(true);
      const g = A.J.head.geometry; if (!g.boundingBox) g.computeBoundingBox();
      const m = g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(A.J.head.matrixWorld), c = [m.x, -m.z, m.y];
      let d = [cs.loc[0] - c[0], cs.loc[1] - c[1]]; const dl = Math.hypot(...d) || 1; d = [d[0] / dl, d[1] / dl];
      const sd = [-d[1], d[0]], k = A.k, [kw, rw] = mv?.charLight ?? this.setInfo.charLight;
      CL.key.position.copy(b2t([c[0] + d[0] * 6 * k + sd[0] * 3 * k, c[1] + d[1] * 6 * k + sd[1] * 3 * k, c[2] + 3 * k]));
      CL.rim.position.copy(b2t([c[0] - d[0] * 5 * k - sd[0] * 2 * k, c[1] - d[1] * 5 * k - sd[1] * 2 * k, c[2] + 4 * k]));
      CL.key.target.position.copy(m); CL.rim.target.position.copy(m);
      CL.key.intensity = (kw / Math.PI) * CAL.area * CAL.char; CL.rim.intensity = (rw / Math.PI) * CAL.area * CAL.char;
    }
    this.scene.updateMatrixWorld(true);
    return { i, s, u, cs, heads, mv };
  },
  /** the effects of a shot: job defaults < the set's (per time of day) < the shot's own */
  fx(s, mv) {
    const J = this.job.fx ?? {}, S = this.setInfo?.fx?.(s, mv) ?? {}, O = s.fx ?? {};
    const lk = this.lookCfg ?? {};
    const grade = gradeOf(O.grade ?? s.grade ?? S.grade ?? J.grade, { saturation: lk.sat ?? 1.2, contrast: lk.con ?? 1.08, pivot: 0.5 });
    if (s.tint) grade.gain = (grade.gain ?? [1, 1, 1]).map((g, i) => g * s.tint[i]);   // a light that changes colour on its word ("turned red")
    if (s.dimK != null) grade.gain = (grade.gain ?? [1, 1, 1]).map((g) => g * s.dimK);   // (2026-11-29) a room "in the dark": the whole picture dimmed in the grade (the exposure alone did not show)
    const pick = (k) => (O[k] !== undefined ? O[k] : S[k] !== undefined ? S[k] : J[k]);
    return { haze: pick("haze") ?? null, bloom: pick("bloom") ?? null, dof: pick("dof") ?? null, grade, lens: { barrel: s.cam?.barrel ?? O.lens?.barrel ?? J.lens?.barrel ?? 0 } };
  },
  /** motion blur for this frame: the shot's / job's setting; "auto" blurs only when the camera moves > 1% of the frame
   * per frame (a whip, a dive, a fast push) */
  blurFor(s, t) {
    const B = { samples: 6, shutter: 0.5, auto: true, threshold: 0.01, ...(this.job.blur ?? {}), ...(s.blur ?? {}) };
    if (s.blur === false || this.job.blur === false || B.samples <= 1) return { samples: 1, shutter: 0 };
    if (!B.auto) return B;
    const fps = this.job.fps ?? 30, u = t - s.t0, dur = s.t1 - s.t0;
    if (s.cam.face) return { samples: 1, shutter: 0 };
    const a = camAt(s.cam, u, dur), b = camAt(s.cam, Math.min(dur, u + 1 / fps), dur);
    const da = a.tgt.map((x, k) => x - a.loc[k]), db = b.tgt.map((x, k) => x - b.loc[k]);
    const na = Math.hypot(...da), nb = Math.hypot(...db), ang = Math.acos(Math.min(1, (da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) / (na * nb))) * 180 / Math.PI;
    const fov = lensFov(a.lens), move = Math.hypot(...a.loc.map((x, k) => x - b.loc[k])) / Math.max(1, na);
    const speed = Math.max(ang / fov, move, Math.abs((b.roll ?? 0) - (a.roll ?? 0)) / 90);
    return speed > B.threshold ? { ...B, speed } : { samples: 1, shutter: 0, speed };
  },
  frame(t, { check = false } = {}) {
    const i0 = this.shotAt(t), s0 = this.job.shots[i0], fps = this.job.fps ?? 30;
    const bl = this.blurFor(s0, t), N = bl.samples;
    let P = null;
    for (let k = 0; k < N; k++) {
      // sub-frames across the shutter, never across a cut
      const tk = N > 1 ? Math.min(s0.t1 - 1e-4, Math.max(s0.t0, t + ((k + 0.5) / N - 0.5) * (bl.shutter / fps))) : t;
      P = this.pose(tk);
      this.post.sub(this.scene, this.cam, this.fx(P.s, P.mv), 1 / N, k === 0);
    }
    if (N > 1) P = this.pose(t);
    this.post.finish(this.fx(P.s, P.mv));
    const { i, s, cs, heads, mv } = P;
    const W = this.job.width, H = this.job.height;
    this.ctx.drawImage(this.renderer.domElement, 0, 0, W, H);
    let cap = null;
    if (this.job.captions !== false && this.job.words?.length) cap = drawCaption(this.ctx, W, H, captionAt(this.job.words, t), this.job.captionStyle);
    const res = { shot: i, cam: cs, caption: cap ? captionAt(this.job.words, t) : null, mood: mv ? +this.moodAt(t).toFixed(3) : null, practicals: mv?.practicalsOn ?? null, blur: N };
    if (check) {
      res.checks = camCheck(this.scene, cs, heads);
      // THE FRAME-EDGE CHECK: a head box partly off the left / right / top edge is a cut; outside close-ups the whole
      // body must be inside left / right / top too (the bottom edge may crop the legs of a medium)
      res.checks.cut = [];
      const scr = (box, mw = null) => { const p = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const v = new THREE.Vector3(x, y, z); if (mw) v.applyMatrix4(mw); v.project(this.cam); p.push([(v.x + 1) / 2, (1 - v.y) / 2, v.z]); } return p; };   // mw: the box's own corners (a turned head's world-aligned box is too big)
      const part = (p) => { const inF = p.filter((q) => q[0] >= 0 && q[0] <= 1 && q[1] >= 0 && q[2] < 1).length; return inF > 0 && inF < p.length && p.some((q) => q[0] < -0.005 || q[0] > 1.005 || q[1] < -0.005); };
      for (const ac of s.angle === "ots" ? [] : s.actors ?? []) {   // over the shoulder: a cut head is the framing
        const A = this.actors[ac.id], g = A.J.head.geometry; if (!g.boundingBox) g.computeBoundingBox();
        if (part(scr(g.boundingBox, A.J.head.matrixWorld))) res.checks.cut.push(`${ac.id}: head`);
        else if (s.size !== "close") {   // every visible part by its own corners (a turned body's world-aligned box is too big)
          const pts = [];
          A.group.traverse((o) => { if (!o.isMesh) return; const ws = new THREE.Vector3(); o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), ws); if (Math.min(ws.x, ws.y, ws.z) < 0.01) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); pts.push(...scr(o.geometry.boundingBox, o.matrixWorld)); });
          if (part(pts)) res.checks.cut.push(`${ac.id}: body`);
        }
      }
    }
    return res;
  },
  /** THE CAMERA SOLVER: solve the camera at time t against a reference edge map (Uint8 array, 180x320, top-down) */
  solveFrame(t, refEdges, init, opts = {}) {
    this.solver ??= new Solver(this);
    const e = Uint8Array.from(refEdges), ref = { e, dt: distanceOf(e, SOLVE_W, SOLVE_H) };
    return this.solver.solve(t, ref, init, opts);
  },
  /** our own render's edges at time t from camera c (a known answer, for the accuracy test) */
  selfRef(t, c) {
    this.solver ??= new Solver(this);
    this.solver.t = t; this.pose(t);
    return Array.from(this.solver.edgesFor(c));
  },
  /** the hand camera of the shot at time t (the solver's start) */
  camAtT(t) { const i = this.shotAt(t), s = this.job.shots[i]; return camAt(s.cam.face ? this.faceCam(s.cam) : s.cam, t - s.t0, s.t1 - s.t0); },
  /** char_v2 zc_face_cam: in front of where the head really is (side = degrees round it), aimed 0.04 below its centre */
  faceCam(c) {
    const A = this.actors[c.face];
    A.group.updateMatrixWorld(true);
    const g = A.J.head.geometry;   // the head mesh's own box (Blender bound_box), not its children
    if (!g.boundingBox) g.computeBoundingBox();
    const m = g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(A.J.head.matrixWorld);
    const h = [m.x, -m.z, m.y], a = A.yaw + ((c.side ?? 0) * Math.PI) / 180, d = c.dist ?? 2.2;
    return { ...c, loc: [h[0] + Math.sin(a) * d, h[1] - Math.cos(a) * d, h[2] + (c.up ?? 0.06)], tgt: [h[0], h[1], h[2] - 0.04 + (c.dz ?? 0)], lens: c.lens ?? 50 };
  },
  /** PORT: THE FRAMING GATE of the frame just rendered at t (page/gate.js); meta from the shot's row */
  gateAt(t, meta) {
    const fr = this.frame(t, { check: true });
    const g = gate(this, { ...meta, indoor: meta.indoor ?? this.setInfo?.indoor ?? false });
    // (owner 2026-11-26: computed views) a camera inside anything fails
    if (fr.checks?.inside?.length) g.fails.push(`camera: inside ${fr.checks.inside.slice(0, 2).join(", ")}`);
    const d = meta.dark ? null : darkness(this.ctx, this.job.width, this.job.height, g.boxes);   // a shot whose words say the lights went out is dark on purpose
    return { fails: d ? [...g.fails, d] : g.fails, boxes: g.boxes };
  },
  capture(kind = "jpeg", q = 0.92) {
    return document.getElementById("out").toDataURL(kind === "png" ? "image/png" : "image/jpeg", q);
  },
  /** where a world point lands on screen (0..1), for the frame-edge check */
  project(p) {
    const v = new THREE.Vector3(p[0], p[2], -p[1]).project(this.cam);
    return [(v.x + 1) / 2, (1 - v.y) / 2, v.z];
  },
});
window.ENGINE_READY = true;
