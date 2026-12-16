// THE RENDER PIPELINE (offline, per frame):
//   for each sub-frame (motion blur): pose the world at its time -> render the scene to an HDR target with depth
//     -> height haze from the depth (thicker low and far; horizon haze on the sky) -> + selective bloom (only strong
//     emitters: lamps, lit windows, glowing faces, the sun disc; drawn alone, blurred over 5 levels) -> accumulate
//   -> tone mapping (the renderer's: AgX or Standard) -> colour grade (gain, contrast, saturation, lift) -> lens
//      (barrel / fisheye) -> the canvas.
// Every setting is plain data: haze {color, density, base, falloff, sky}, bloom {strength, radius, min}, grade
// {gain, contrast, saturation, lift, pivot}, lens {barrel}, blur {samples, shutter}.
import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });

const HAZE_FS = `
uniform sampler2D tColor; uniform sampler2D tDepth; uniform mat4 invProj; uniform mat4 camWorld; uniform vec3 camPos;
uniform vec3 hazeColor; uniform float density; uniform float base; uniform float falloff; uniform float skyHaze; uniform float on;
uniform float dofOn; uniform float focus; uniform float dofK; uniform float maxR; uniform vec2 texel;
varying vec2 vUv;
void main(){
  vec4 c = texture2D(tColor, vUv);
  float d = texture2D(tDepth, vUv).x;
  if (on < 0.5 && dofOn < 0.5) { gl_FragColor = c; return; }
  vec4 ndc = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 vp = invProj * ndc; vp /= vp.w;
  vec3 wp = (camWorld * vec4(vp.xyz, 1.0)).xyz;
  vec3 ray = wp - camPos; float dist = length(ray); vec3 dir = ray / max(dist, 1e-4);
  float f;
  if (d >= 0.99999) {
    // the sky: haze toward the horizon
    f = skyHaze * pow(1.0 - clamp(dir.y, 0.0, 1.0), 6.0);
  } else {
    // height fog: density falls off with height (the average height along the ray)
    float h = 0.5 * (camPos.y + wp.y) - base;
    float k = density * exp(-max(h, 0.0) / falloff);
    f = 1.0 - exp(-k * dist);
  }
  if (on < 0.5) f = 0.0;
  vec3 col = mix(c.rgb, hazeColor, clamp(f, 0.0, 1.0));
  // DEPTH OF FIELD (owner 2026-11-26: the close-up's background blurred): behind the focus a disc blur that grows with
  // the distance past it; the sky fully soft; in front of the focus sharp
  if (dofOn > 0.5) {
    float coc = d >= 0.99999 ? 1.0 : clamp((dist - focus * 1.1) / max(focus, 0.01) * dofK, 0.0, 1.0);
    if (coc > 0.02) {
      vec3 acc = vec3(0.0);
      for (int i = 0; i < 20; i++) { float a = float(i) * 2.39996; float rr = sqrt((float(i) + 0.5) / 20.0) * maxR * coc; acc += texture2D(tColor, vUv + vec2(cos(a), sin(a)) * rr * texel).rgb; }
      col = mix(acc / 20.0, hazeColor, clamp(f, 0.0, 1.0));
    }
  }
  gl_FragColor = vec4(col, c.a);
}`;
const BLUR_FS = `uniform sampler2D tIn; uniform vec2 dir; varying vec2 vUv;
void main(){ vec3 s = texture2D(tIn, vUv).rgb * 0.2270270270;
  s += texture2D(tIn, vUv + dir * 1.3846153846).rgb * 0.3162162162; s += texture2D(tIn, vUv - dir * 1.3846153846).rgb * 0.3162162162;
  s += texture2D(tIn, vUv + dir * 3.2307692308).rgb * 0.0702702703; s += texture2D(tIn, vUv - dir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(s, 1.0); }`;
const COMBINE_FS = `uniform sampler2D tBase; uniform sampler2D b0; uniform sampler2D b1; uniform sampler2D b2; uniform sampler2D b3; uniform sampler2D b4;
uniform float strength; uniform float radius; uniform float weight; varying vec2 vUv;
void main(){
  vec3 b = texture2D(b0, vUv).rgb * mix(1.0, 0.2, radius) + texture2D(b1, vUv).rgb * mix(0.8, 0.4, radius) + texture2D(b2, vUv).rgb * 0.6
         + texture2D(b3, vUv).rgb * mix(0.4, 0.8, radius) + texture2D(b4, vUv).rgb * mix(0.2, 1.0, radius);
  gl_FragColor = vec4((texture2D(tBase, vUv).rgb + b * strength) * weight, weight);
}`;
const GRADE_FS = `uniform sampler2D tIn; uniform vec3 gain; uniform float contrast; uniform float saturation; uniform vec3 lift; uniform float pivot;
uniform float barrel; uniform float zoom; uniform float vignette; varying vec2 vUv;
void main(){
  vec2 uv = vUv;
  if (barrel != 0.0) { vec2 p = (uv - 0.5) * vec2(1.0, 1.0); float r2 = dot(p * vec2(0.5625, 1.0), p * vec2(0.5625, 1.0)) * 4.0; uv = 0.5 + p * (1.0 + barrel * r2) * zoom; }
  vec3 c = texture2D(tIn, uv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = (c - pivot) * contrast + pivot;
  c = c * gain + lift;
  if (vignette > 0.0) { vec2 q = vUv - 0.5; c *= 1.0 - vignette * dot(q, q) * 2.0; }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export class Post {
  constructor(renderer, W, H) {
    this.r = renderer; this.W = W; this.H = H;
    const hdr = (w, h, depth = false, samples = 0) => {
      const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
      if (depth) { t.depthTexture = new THREE.DepthTexture(w, h); t.depthTexture.type = THREE.UnsignedIntType; }
      return t;
    };
    this.rtScene = hdr(W, H, true, 4);
    this.rtHaze = hdr(W, H);
    this.rtBloom = hdr(W, H, true, 4);
    this.rtAcc = hdr(W, H);
    this.rtLdr = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType });
    this.mips = [];
    let w = W >> 1, h = H >> 1;
    for (let k = 0; k < 5; k++) { this.mips.push([hdr(Math.max(2, w), Math.max(2, h)), hdr(Math.max(2, w), Math.max(2, h))]); w >>= 1; h >>= 1; }
    this.qHaze = new FullScreenQuad(mat(HAZE_FS, { tColor: { value: null }, tDepth: { value: null }, invProj: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
      hazeColor: { value: new THREE.Color() }, density: { value: 0 }, base: { value: 0 }, falloff: { value: 30 }, skyHaze: { value: 0 }, on: { value: 0 }, dofOn: { value: 0 }, focus: { value: 5 }, dofK: { value: 1.2 }, maxR: { value: 9 }, texel: { value: new THREE.Vector2(1 / W, 1 / H) } }));
    this.qBlur = new FullScreenQuad(mat(BLUR_FS, { tIn: { value: null }, dir: { value: new THREE.Vector2() } }));
    this.qCombine = new FullScreenQuad(mat(COMBINE_FS, { tBase: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, b4: { value: null }, strength: { value: 0 }, radius: { value: 0.5 }, weight: { value: 1 } }));
    this.qCombine.material.blending = THREE.CustomBlending;   // accumulate: dst + src (weights sum to 1)
    this.qCombine.material.blendEquation = THREE.AddEquation; this.qCombine.material.blendSrc = THREE.OneFactor; this.qCombine.material.blendDst = THREE.OneFactor;
    this.qCombine.material.transparent = true;
    this.qGrade = new FullScreenQuad(mat(GRADE_FS, { tIn: { value: null }, gain: { value: new THREE.Vector3(1, 1, 1) }, contrast: { value: 1 }, saturation: { value: 1 }, lift: { value: new THREE.Vector3() }, pivot: { value: 0.45 },
      barrel: { value: 0 }, zoom: { value: 1 }, vignette: { value: 0 } }));
    this.output = new OutputPass();
    this.black = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.bloomMats = new WeakMap();
  }
  /** the emissive-only look of a mesh for the bloom pass (null = black) */
  bloomMat(o, min) {
    if (o.userData.bloom === false) return null;
    const m = o.material;
    if (o.userData.bloom || m.userData?.bloom) return m;   // already an emitter (sun disc, halos)
    if (!m.emissive || m.emissiveIntensity * Math.max(m.emissive.r, m.emissive.g, m.emissive.b) < min) return null;
    // the glow follows the LIVE material every frame (a lamp switched off stops glowing at once)
    let b = this.bloomMats.get(m);
    if (!b) { b = new THREE.MeshBasicMaterial({ fog: false }); this.bloomMats.set(m, b); }
    b.color.copy(m.emissive).multiplyScalar(m.emissiveIntensity);
    if (b.map !== (m.emissiveMap ?? null)) { b.map = m.emissiveMap ?? null; b.needsUpdate = true; }
    return b;
  }
  renderBloomScene(scene, cam, min, actorMin) {
    const swapped = [], bg = scene.background, fog = scene.fog;
    scene.background = null; scene.fog = null;
    scene.traverse((o) => {
      if (!(o.isMesh || o.isSprite) || !o.visible) return;
      const isActor = o.userData.actor;
      const b = o.isSprite ? (o.material.blending === THREE.AdditiveBlending ? o.material : null) : this.bloomMat(o, isActor ? actorMin : min);
      if (b === o.material) return;
      swapped.push([o, o.material]); o.material = b ?? this.black;
    });
    this.r.setRenderTarget(this.rtBloom); this.r.setClearColor(0x000000, 1); this.r.clear(); this.r.render(scene, cam);
    for (const [o, m] of swapped) o.material = m;
    scene.background = bg; scene.fog = fog;
    // the blur chain
    let src = this.rtBloom;
    for (const [a, b] of this.mips) {
      this.qBlur.material.uniforms.tIn.value = src.texture; this.qBlur.material.uniforms.dir.value.set(1 / a.width, 0); this.r.setRenderTarget(a); this.qBlur.render(this.r);
      this.qBlur.material.uniforms.tIn.value = a.texture; this.qBlur.material.uniforms.dir.value.set(0, 1 / a.height); this.r.setRenderTarget(b); this.qBlur.render(this.r);
      src = b;
    }
  }
  /** one sub-frame: scene -> haze -> (+ bloom) -> accumulate with weight w (first = clear) */
  sub(scene, cam, o, w, first) {
    const r = this.r;
    r.setRenderTarget(this.rtScene); r.setClearColor(0x000000, 1); r.clear(); r.render(scene, cam);
    const H = this.qHaze.material.uniforms, hz = o.haze;
    H.tColor.value = this.rtScene.texture; H.tDepth.value = this.rtScene.depthTexture;
    H.invProj.value.copy(cam.projectionMatrixInverse); H.camWorld.value.copy(cam.matrixWorld); H.camPos.value.copy(cam.position);
    H.on.value = hz ? 1 : 0;
    const df = o.dof; H.dofOn.value = df ? 1 : 0; if (df) { H.focus.value = df.focus ?? 5; H.dofK.value = df.k ?? 1.2; H.maxR.value = df.maxR ?? 9; }
    if (hz) { H.hazeColor.value.setRGB(...hz.color); H.density.value = hz.density ?? 0.002; H.base.value = hz.base ?? 0; H.falloff.value = hz.falloff ?? 40; H.skyHaze.value = hz.sky ?? 0.5; }
    r.setRenderTarget(this.rtHaze); this.qHaze.render(r);
    const bl = o.bloom;
    if (bl && bl.strength > 0) this.renderBloomScene(scene, cam, bl.min ?? 1.5, bl.actorMin ?? 8);
    const C = this.qCombine.material.uniforms;
    C.tBase.value = this.rtHaze.texture;
    this.mips.forEach(([, b], k) => (C["b" + k].value = b.texture));
    C.strength.value = bl?.strength > 0 ? bl.strength : 0; C.radius.value = bl?.radius ?? 0.5; C.weight.value = w;
    r.setRenderTarget(this.rtAcc);
    if (first) { r.setClearColor(0x000000, 0); r.clear(); }
    r.autoClear = false; this.qCombine.render(r); r.autoClear = true;
  }
  /** tone mapping + grade + lens -> the canvas */
  finish(o) {
    const r = this.r;
    this.output.render(r, this.rtLdr, { texture: this.rtAcc.texture });
    const G = this.qGrade.material.uniforms, g = o.grade ?? {};
    G.tIn.value = this.rtLdr.texture;
    G.gain.value.set(...(g.gain ?? [1, 1, 1])); G.contrast.value = g.contrast ?? 1; G.saturation.value = g.saturation ?? 1;
    G.lift.value.set(...(g.lift ?? [0, 0, 0])); G.pivot.value = g.pivot ?? 0.45; G.vignette.value = g.vignette ?? 0;
    const k = o.lens?.barrel ?? 0; G.barrel.value = k; G.zoom.value = k > 0 ? 1 / (1 + k * 1.3) : 1;
    r.setRenderTarget(null); this.qGrade.render(r);
  }
}
