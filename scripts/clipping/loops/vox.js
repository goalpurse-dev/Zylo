// CLIPPING VOXEL ENGINE (owner 2026-12-09, round 5): the first-person block-world loops (day parkour + lava cave).
// Our own pixel-art textures (16x16, drawn here), a voxel world meshed with per-corner ambient occlusion, a sun with
// soft shadows, haze, bloom and a colour grade, and a simulated player (run, sprint jumps, drops, ladders) whose lap
// is exactly one 60 s loop: the course repeats along x with period C and the player is back where he started.
//   buildVoxLoop(renderer, theme) -> { scene, camera, update(t), blur, draw() }   (scenes.js: fpv, lava)
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

export const W = 1080, H = 1920, LOOP = 60;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const pmod = (a, n) => ((a % n) + n) % n;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function h3(x, y, z, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177) ^ Math.imul(s | 0, 1911520717);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ------------------------------------------------------------------ pixel-art textures (16x16, our own)
function canvas16(draw, size = 16) { const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d"); draw(g, size); return c; }
function texOf(c, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 16; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const P = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
function speckle(g, cols, seed, weights = null) {
  const r = rng(seed);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let k = Math.floor(r() * cols.length);
    if (weights) { const v = r(); let acc = 0; for (k = 0; k < weights.length - 1; k++) { acc += weights[k]; if (v < acc) break; } }
    P(g, x, y, cols[k]);
  }
}
const shade = (hex, f) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, f); return `#${c.getHexString()}`; };
function ore(g, seed, col, hi) {
  speckle(g, ["#8f8f8f", "#828282", "#9c9c9c", "#767676"], seed);
  const r = rng(seed + 9);
  for (let k = 0; k < 4; k++) {
    const cx = 2 + Math.floor(r() * 11), cy = 2 + Math.floor(r() * 11);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0]]) if (r() < 0.8) P(g, cx + dx, cy + dy, col);
    P(g, cx, cy, hi);
  }
}
function cobble(g, seed, base) {
  const r = rng(seed), pts = Array.from({ length: 8 }, () => [r() * 16, r() * 16, (r() - 0.5) * 0.16]);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let a = 1e9, b = 1e9, k = 0;
    for (let i = 0; i < pts.length; i++) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
      const d = Math.hypot(x + 0.5 - pts[i][0] - ox, y + 0.5 - pts[i][1] - oy);
      if (d < a) { b = a; a = d; k = i; } else if (d < b) b = d;
    }
    P(g, x, y, b - a < 1.1 ? shade(base, -0.22) : shade(base, pts[k][2] + (r() - 0.5) * 0.05 + (a < 1.6 ? 0.06 : 0)));
  }
}
function wool(g, base, seed) {
  const r = rng(seed);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(g, x, y, shade(base, ((x + y * 2) % 4 === 0 ? 0.05 : (x * 3 + y) % 5 === 0 ? -0.05 : 0) + (r() - 0.5) * 0.05));
}
function plain(g, base, seed, amt = 0.035) { const r = rng(seed); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(g, x, y, shade(base, (r() - 0.5) * amt)); }

export const TEX = {
  grass_top: (g) => speckle(g, ["#5fae3c", "#6cbd45", "#539f34", "#79c94e", "#4c9530"], 1, [0.3, 0.25, 0.2, 0.15, 0.1]),
  grass_side: (g) => {
    speckle(g, ["#8d5b36", "#7b4e2e", "#9b6a41", "#6f4427"], 2);
    const r = rng(3);
    for (let x = 0; x < 16; x++) { const d = 3 + Math.floor(r() * 3) + (x % 5 === 2 ? 1 : 0); for (let y = 0; y < d; y++) P(g, x, y, y === d - 1 ? "#4a9030" : ["#5fae3c", "#6cbd45", "#539f34"][Math.floor(r() * 3)]); }
  },
  dirt: (g) => speckle(g, ["#8d5b36", "#7b4e2e", "#9b6a41", "#6f4427", "#a37548"], 4),
  stone: (g) => { speckle(g, ["#8f8f8f", "#828282", "#9c9c9c", "#777777"], 5); const r = rng(6); for (let k = 0; k < 5; k++) { const x = Math.floor(r() * 13), y = Math.floor(r() * 16); for (let i = 0; i < 3; i++) P(g, x + i, y, "#6a6a6a"); } },
  cobble: (g) => cobble(g, 7, "#8a8a8a"),
  sand: (g) => speckle(g, ["#ead9a2", "#e0cd92", "#f1e3b4", "#d8c486"], 8),
  sandstone_top: (g) => speckle(g, ["#e6d39a", "#ddc98d", "#ecdcaa"], 9),
  sandstone_side: (g) => { speckle(g, ["#dcc68a", "#d3bc7f", "#e4d099"], 10); for (let x = 0; x < 16; x++) { P(g, x, 0, "#eedda8"); P(g, x, 1, "#e8d59e"); P(g, x, 11, "#bfa76c"); P(g, x, 15, "#c9b27a"); } },
  planks: (g) => {
    const r = rng(11);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(g, x, y, shade("#b8874f", (r() - 0.5) * 0.05 + ((y % 4) === 1 && r() < 0.3 ? -0.05 : 0)));
    for (const y of [3, 7, 11, 15]) for (let x = 0; x < 16; x++) P(g, x, y, "#7c5730");
    for (const [x, y0] of [[5, 0], [12, 4], [2, 8], [9, 12]]) for (let y = y0; y < y0 + 3; y++) P(g, x, y, "#86603a");
  },
  log_side: (g) => { const r = rng(12); for (let x = 0; x < 16; x++) { const c = ["#614329", "#523822", "#6e4c2f", "#5a3d25"][Math.floor(r() * 4)]; for (let y = 0; y < 16; y++) P(g, x, y, r() < 0.15 ? shade(c, -0.06) : c); } },
  log_top: (g) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); P(g, x, y, d > 6.6 ? "#5a3d25" : Math.floor(d) % 2 ? "#b88a52" : "#a07443"); } },
  leaves: (g) => {
    const r = rng(13);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (r() < 0.2) continue; P(g, x, y, ["#3f8c2f", "#4fa037", "#2f7425", "#5cb245", "#3a8029"][Math.floor(r() * 5)]); }
  },
  white: (g) => plain(g, "#eef0f2", 14, 0.03),
  white_tile: (g) => { plain(g, "#e8eaee", 15, 0.03); for (let i = 0; i < 16; i++) { P(g, i, 0, "#d3d6dc"); P(g, 0, i, "#d3d6dc"); } },
  stone_brick: (g) => { speckle(g, ["#8a8a8a", "#7f7f7f", "#959595"], 16); for (let x = 0; x < 16; x++) { P(g, x, 7, "#5f5f5f"); P(g, x, 15, "#5f5f5f"); } for (let y = 0; y < 7; y++) P(g, 7, y, "#5f5f5f"); for (let y = 8; y < 15; y++) P(g, 15, y, "#5f5f5f"); },
  tc_orange: (g) => plain(g, "#d9782f", 17, 0.05), tc_yellow: (g) => plain(g, "#e8b23c", 18, 0.05), tc_blue: (g) => plain(g, "#4fa6d8", 19, 0.05),
  tc_magenta: (g) => plain(g, "#c8569a", 20, 0.05), tc_lime: (g) => plain(g, "#86c540", 21, 0.05), tc_red: (g) => plain(g, "#c2432f", 22, 0.05),
  wool_0: (g) => wool(g, "#ff5fa2", 23), wool_1: (g) => wool(g, "#36c8e7", 24), wool_2: (g) => wool(g, "#ffd23f", 25), wool_3: (g) => wool(g, "#9b6bff", 26),
  wool_4: (g) => wool(g, "#7be04a", 27), wool_5: (g) => wool(g, "#ff8a3d", 28), wool_6: (g) => wool(g, "#ff4d5e", 29), wool_7: (g) => wool(g, "#4d7dff", 30),
  ore_coal: (g) => ore(g, 31, "#2a2a2a", "#4a4a4a"), ore_iron: (g) => ore(g, 32, "#d4a98d", "#f1d0b8"), ore_gold: (g) => ore(g, 33, "#f8d93c", "#fff4a8"),
  ore_diamond: (g) => ore(g, 34, "#4fe3ec", "#c8fbff"), ore_emerald: (g) => ore(g, 35, "#1fd062", "#a8ffc8"), ore_red: (g) => ore(g, 36, "#ff2a2a", "#ffb0a0"),
  lamp: (g) => { plain(g, "#ffe08a", 37, 0.08); for (let i = 0; i < 16; i++) { P(g, i, 0, "#8a6a3a"); P(g, i, 15, "#8a6a3a"); P(g, 0, i, "#8a6a3a"); P(g, 15, i, "#8a6a3a"); P(g, i, 7, "#f1b84a"); P(g, 7, i, "#f1b84a"); } },
  deepslate: (g) => { speckle(g, ["#4a4a52", "#3e3e45", "#56565e", "#35353b"], 38); for (const y of [4, 10]) for (let x = 0; x < 16; x++) if ((x + y) % 3) P(g, x, y, "#2e2e34"); },
  basalt: (g) => { const r = rng(39); for (let x = 0; x < 16; x++) { const c = ["#3b3937", "#2f2d2c", "#4a4644", "#353230"][Math.floor(r() * 4)]; for (let y = 0; y < 16; y++) P(g, x, y, r() < 0.2 ? shade(c, 0.05) : c); } },
  obsidian: (g) => speckle(g, ["#1a1128", "#241838", "#130c1e", "#33204d"], 40, [0.4, 0.3, 0.2, 0.1]),
  magma: (g) => { speckle(g, ["#7a2c14", "#66220f", "#8a3518"], 41); const r = rng(42); for (let k = 0; k < 7; k++) { let x = Math.floor(r() * 16), y = Math.floor(r() * 16); for (let i = 0; i < 4; i++) { P(g, x, y, i === 0 ? "#ffd04a" : "#ff8a1e"); x = (x + (r() < 0.5 ? 1 : 0)) % 16; y = (y + 1) % 16; } } },
  lava: (g) => { const r = rng(43); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = Math.sin(x * 0.9 + Math.sin(y * 0.7) * 2) + Math.cos(y * 0.8 + x * 0.3) + (r() - 0.5) * 0.6; P(g, x, y, v > 1.2 ? "#ffe27a" : v > 0.5 ? "#ffa126" : v > -0.5 ? "#f2620f" : "#b8380a"); } },
  crystal: (g) => { const r = rng(44); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(g, x, y, (x + y) % 6 === 0 ? "#f2d6ff" : ["#a865ff", "#8c4ae8", "#c48cff"][Math.floor(r() * 3)]); },
  glow: (g) => { const r = rng(45); speckle(g, ["#c7913c", "#e8b04d", "#ffd77a", "#a87530"], 46); for (let k = 0; k < 6; k++) P(g, Math.floor(r() * 16), Math.floor(r() * 16), "#fff4c0"); },
  water: (g) => { const r = rng(47); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(g, x, y, ((x + y * 3 + Math.floor(r() * 2)) % 7) === 0 ? "#6cc4ff" : ["#2f7fe0", "#3a8cee", "#2a72cf"][Math.floor(r() * 3)]); },
};
// cutout sprites (crossed quads): flowers, tall grass, crystals, the ladder
export const SPRITES = {
  tallgrass: (g) => { const r = rng(50); for (let k = 0; k < 9; k++) { const x = 1 + Math.floor(r() * 14), h = 5 + Math.floor(r() * 9); for (let y = 0; y < h; y++) P(g, x + (y > h / 2 && r() < 0.3 ? 1 : 0), 15 - y, ["#5fae3c", "#4c9530", "#79c94e"][Math.floor(r() * 3)]); } },
  flower_red: (g) => { for (let y = 8; y < 16; y++) P(g, 7, y, "#3f8c2f"); P(g, 6, 11, "#4fa037"); for (const [x, y] of [[7, 5], [6, 6], [8, 6], [7, 7], [6, 4], [8, 4]]) P(g, x, y, "#e8323a"); P(g, 7, 6, "#ffd23f"); },
  flower_yellow: (g) => { for (let y = 9; y < 16; y++) P(g, 8, y, "#3f8c2f"); for (const [x, y] of [[8, 6], [7, 7], [9, 7], [8, 8], [7, 6], [9, 6]]) P(g, x, y, "#ffd23f"); P(g, 8, 7, "#ff8a1e"); },
  flower_blue: (g) => { for (let y = 9; y < 16; y++) P(g, 7, y, "#3f8c2f"); for (const [x, y] of [[7, 6], [6, 7], [8, 7], [7, 8], [6, 5], [8, 5], [7, 5]]) P(g, x, y, "#4fa6ff"); },
  crystal_spr: (g) => { for (const [x0, h, c] of [[4, 9, "#b47cff"], [7, 14, "#d2a6ff"], [10, 10, "#9b5cf0"], [12, 6, "#c48cff"]]) for (let y = 0; y < h; y++) { const w = Math.max(0, Math.round((1 - y / h) * 2)); for (let x = x0 - w; x <= x0 + w; x++) P(g, x, 15 - y, y > h - 3 ? "#f4e4ff" : c); } },
  crystal_cyan: (g) => { for (const [x0, h, c] of [[5, 11, "#4fe3ec"], [9, 14, "#9ff4ff"], [12, 8, "#2fc4d8"]]) for (let y = 0; y < h; y++) { const w = Math.max(0, Math.round((1 - y / h) * 2)); for (let x = x0 - w; x <= x0 + w; x++) P(g, x, 15 - y, y > h - 3 ? "#e8ffff" : c); } },
  ladder: (g) => { for (let y = 0; y < 16; y++) { P(g, 2, y, "#8a6237"); P(g, 3, y, "#7a5530"); P(g, 12, y, "#8a6237"); P(g, 13, y, "#7a5530"); } for (const y of [1, 5, 9, 13]) for (let x = 2; x < 14; x++) { P(g, x, y, "#a3763f"); P(g, x, y + 1, "#7a5530"); } },
};
const EMISSIVE = { lamp: 2.4, lava: 0.95, magma: 1.0, crystal: 2.2, glow: 2.6, ore_red: 0.6, crystal_spr: 2.4, crystal_cyan: 2.4, ore_diamond: 0.08, ore_emerald: 0.06, ore_gold: 0.04 };

// ------------------------------------------------------------------ blocks
const BLOCK_LIST = [
  ["grass", { top: "grass_top", side: "grass_side", bottom: "dirt" }], ["dirt", "dirt"], ["stone", "stone"], ["cobble", "cobble"], ["sand", "sand"],
  ["sandstone", { top: "sandstone_top", side: "sandstone_side", bottom: "sandstone_top" }], ["planks", "planks"], ["log", { top: "log_top", side: "log_side", bottom: "log_top" }],
  ["leaves", "leaves"], ["white", "white"], ["white_tile", "white_tile"], ["stone_brick", "stone_brick"],
  ["tc_orange", "tc_orange"], ["tc_yellow", "tc_yellow"], ["tc_blue", "tc_blue"], ["tc_magenta", "tc_magenta"], ["tc_lime", "tc_lime"], ["tc_red", "tc_red"],
  ...Array.from({ length: 8 }, (_, i) => [`wool_${i}`, `wool_${i}`]),
  ["ore_coal", "ore_coal"], ["ore_iron", "ore_iron"], ["ore_gold", "ore_gold"], ["ore_diamond", "ore_diamond"], ["ore_emerald", "ore_emerald"], ["ore_red", "ore_red"],
  ["lamp", "lamp"], ["deepslate", "deepslate"], ["basalt", "basalt"], ["obsidian", "obsidian"], ["magma", "magma"], ["lava", "lava"], ["crystal", "crystal"], ["glow", "glow"], ["water", "water"],
];
export const B = { air: 0 };
const DEF = [null];
BLOCK_LIST.forEach(([n, f], i) => { B[n] = i + 1; DEF.push({ name: n, faces: typeof f === "string" ? { top: f, side: f, bottom: f } : f }); });
const SEETHROUGH = new Set([B.leaves]);
const opaque = (id) => id !== 0 && !SEETHROUGH.has(id);

// ------------------------------------------------------------------ the voxel grid
export class Grid {
  constructor(x0, x1, y0, y1, z0, z1) { Object.assign(this, { x0, y0, z0, nx: x1 - x0, ny: y1 - y0, nz: z1 - z0 }); this.d = new Uint8Array(this.nx * this.ny * this.nz); }
  i(x, y, z) { x -= this.x0; y -= this.y0; z -= this.z0; return x < 0 || y < 0 || z < 0 || x >= this.nx || y >= this.ny || z >= this.nz ? -1 : (x * this.ny + y) * this.nz + z; }
  get(x, y, z) { const i = this.i(x, y, z); return i < 0 ? 0 : this.d[i]; }
  set(x, y, z, v) { const i = this.i(x, y, z); if (i >= 0) this.d[i] = v; }
  setIfAir(x, y, z, v) { const i = this.i(x, y, z); if (i >= 0 && !this.d[i]) this.d[i] = v; }
}

// faces: normal axis a, sign s; 4 corners with uv and the 3 ambient-occlusion neighbours
const FACES = (() => {
  const out = [];
  for (const a of [0, 1, 2]) for (const s of [1, -1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    let cs = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([cu, cv]) => {
      const p = [0, 0, 0]; p[a] = s > 0 ? 1 : 0; p[u] = cu; p[v] = cv;
      const n = [0, 0, 0]; n[a] = s;
      const s1 = [...n]; s1[u] = cu ? 1 : -1;
      const s2 = [...n]; s2[v] = cv ? 1 : -1;
      const c = [...n]; c[u] = cu ? 1 : -1; c[v] = cv ? 1 : -1;
      // texture coordinates: sides keep y up, tops use x / z
      const uv = a === 1 ? [p[0], p[2]] : a === 0 ? [s > 0 ? 1 - p[2] : p[2], p[1]] : [s > 0 ? p[0] : 1 - p[0], p[1]];
      return { p, s1, s2, c, uv };
    });
    const A = new THREE.Vector3(...cs[0].p), Bv = new THREE.Vector3(...cs[1].p), Cv = new THREE.Vector3(...cs[2].p);
    const nn = new THREE.Vector3(a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0);
    if (new THREE.Vector3().subVectors(Bv, A).cross(new THREE.Vector3().subVectors(Cv, A)).dot(nn) < 0) cs = [cs[0], cs[3], cs[2], cs[1]];
    out.push({ a, s, n: [nn.x, nn.y, nn.z], key: a === 1 ? (s > 0 ? "top" : "bottom") : "side", cs });
  }
  return out;
})();
const AO = [0.32, 0.56, 0.78, 1];

/** meshes for the blocks with x in [xa, xb): one BufferGeometry per texture */
export function meshGrid(grid, xa, xb) {
  const buckets = new Map();
  const bucket = (k) => { let b = buckets.get(k); if (!b) { b = { pos: [], nor: [], uv: [], col: [], idx: [] }; buckets.set(k, b); } return b; };
  for (let x = xa; x < xb; x++) for (let y = grid.y0; y < grid.y0 + grid.ny; y++) for (let z = grid.z0; z < grid.z0 + grid.nz; z++) {
    const id = grid.get(x, y, z);
    if (!id) continue;
    const leaf = SEETHROUGH.has(id);
    for (const f of FACES) {
      const nb = grid.get(x + f.n[0], y + f.n[1], z + f.n[2]);
      if (opaque(nb) || (leaf && nb === id && f.key !== "side" && false)) continue;
      if (!leaf && nb === id) continue;
      if (id === B.lava && nb === B.lava) continue;
      const tex = DEF[id].faces[f.key], b = bucket(tex), base = b.pos.length / 3;
      const ao = f.cs.map((c) => {
        const o = (d) => (opaque(grid.get(x + d[0], y + d[1], z + d[2])) ? 1 : 0);
        const s1 = o(c.s1), s2 = o(c.s2), cc = o(c.c);
        return s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
      });
      for (let k = 0; k < 4; k++) {
        const c = f.cs[k];
        b.pos.push(x + c.p[0], y + c.p[1], z + c.p[2]); b.nor.push(...f.n); b.uv.push(...c.uv);
        const v = id === B.lava ? 1 : AO[ao[k]]; b.col.push(v, v, v);
      }
      if (ao[0] + ao[2] >= ao[1] + ao[3]) b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else b.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  const out = new Map();
  for (const [k, b] of buckets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.idx);
    out.set(k, g);
  }
  return out;
}

/** crossed-quad sprites (flowers, grass, crystals) and wall quads (ladders), merged per texture */
function spriteGeoms(list) {
  const by = new Map();
  for (const s of list) {
    let b = by.get(s.tex); if (!b) { b = { pos: [], nor: [], uv: [], idx: [] }; by.set(s.tex, b); }
    const quad = (pts, n) => { const base = b.pos.length / 3; pts.forEach((p) => b.pos.push(...p)); for (let i = 0; i < 4; i++) b.nor.push(...n); b.uv.push(0, 0, 1, 0, 1, 1, 0, 1); b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); };
    const { x, y, z } = s, sz = s.size ?? 1;
    if (s.kind === "wall") { // a quad on a block face: s.n = normal, height s.h
      const [nx, , nz] = s.n, ox = x + 0.5 + nx * 0.52, oz = z + 0.5 + nz * 0.52, tx = -nz * 0.5, tz = nx * 0.5;
      for (let k = 0; k < s.h; k++) quad([[ox - tx, y + k, oz - tz], [ox + tx, y + k, oz + tz], [ox + tx, y + k + 1, oz + tz], [ox - tx, y + k + 1, oz - tz]], [nx, 0, nz]);
    } else {
      const c = 0.5 * sz * 0.7071;
      quad([[x + 0.5 - c, y, z + 0.5 - c], [x + 0.5 + c, y, z + 0.5 + c], [x + 0.5 + c, y + sz, z + 0.5 + c], [x + 0.5 - c, y + sz, z + 0.5 - c]], [0, 1, 0]);
      quad([[x + 0.5 - c, y, z + 0.5 + c], [x + 0.5 + c, y, z + 0.5 - c], [x + 0.5 + c, y + sz, z + 0.5 - c], [x + 0.5 - c, y + sz, z + 0.5 + c]], [0, 1, 0]);
    }
  }
  const out = new Map();
  for (const [k, b] of by) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    g.setIndex(b.idx);
    out.set(k, g);
  }
  return out;
}

// ------------------------------------------------------------------ post: bloom + colour grade
export function postFX(renderer, scene, camera, { bloom = 0.32, radius = 0.5, threshold = 0.92, sat = 1.2, contrast = 1.06, vignette = 0.16, lift = 0 } = {}) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, camera));
  if (bloom > 0) composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), bloom, radius, threshold));
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, sat: { value: sat }, con: { value: contrast }, vig: { value: vignette }, lift: { value: lift } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, con, vig, lift; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        vec3 col = mix(vec3(l), c.rgb, sat); col = (col - 0.5) * con + 0.5 + lift;
        vec2 d = vUv - 0.5; col *= 1.0 - vig * dot(d, d) * 2.2; gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0); }`,
  }));
  return () => composer.render();
}

// ------------------------------------------------------------------ the course: path cells + the player simulation
/**
 * theme: { seed, V, styles: { name: style }, order: [style names], gapFill, ... } (see scenes.js DAY / CAVE)
 * Returns { cells, C, N } : cells[i] = { x, z, h, floor: "full" | "beam" | "none", style, dir: [dx, dz], ladder }
 */
function layCourse(theme) {
  const r = rng(theme.seed);
  const cells = [];
  let x = 0, z = 0, h = 0, dir = [1, 0];
  const push = (o = {}) => cells.push({ x, z, h, floor: "full", style: cur, dir: [...dir], ...o });
  const fwd = (o) => { x += dir[0]; z += dir[1]; push(o); };
  let cur = theme.first;
  push();
  for (let i = 0; i < 9; i++) fwd();
  const target = theme.cells;
  const styles = theme.order;
  let lastStyle = cur, lastMove = "";
  while (cells.length < target - 40) {
    // a new style every chunk (never the same twice in a row)
    let st; do { st = styles[Math.floor(r() * styles.length)]; } while (st === lastStyle);
    cur = st; lastStyle = st;
    const S = theme.styles[st];
    const moves = S.moves ?? ["run", "turn", "gap", "hop", "drop", "climb"];
    const n = 2 + Math.floor(r() * 2);
    for (let m = 0; m < n; m++) {
      let mv; do { mv = moves[Math.floor(r() * moves.length)]; } while (mv === lastMove && moves.length > 1);
      lastMove = mv;
      if (mv === "turn" && dir[0] === 1) {
        const sgn = Math.abs(z) > 5 ? -Math.sign(z) : r() < 0.5 ? 1 : -1;
        dir = [0, sgn];
        for (let k = 0, n2 = 3 + Math.floor(r() * 4); k < n2; k++) fwd();
        dir = [1, 0];
        for (let k = 0; k < 3; k++) fwd();
      } else if (mv === "gap") {
        const g = 2 + Math.floor(r() * 2);
        for (let k = 0; k < g; k++) fwd({ floor: "none" });
        if (r() < 0.4 && g === 2) h += r() < 0.5 ? 1 : -1;
        for (let k = 0; k < 3; k++) fwd();
      } else if (mv === "hop") {
        const up = h < 6 && (h < -2 || r() < 0.6);
        for (let k = 0, n2 = 2 + Math.floor(r() * 2); k < n2; k++) { h += up ? 1 : -1; fwd(); fwd(); }
        fwd();
      } else if (mv === "drop" && h > -6) {
        h -= 3 + Math.floor(r() * 2); fwd({ drop: true });
        for (let k = 0; k < 4; k++) fwd();
      } else if (mv === "climb" && h < 6) {
        cells[cells.length - 1].ladder = true;
        h += 3 + Math.floor(r() * 2); fwd();
        for (let k = 0; k < 4; k++) fwd();
      } else if (mv === "beam") {
        for (let k = 0, n2 = 7 + Math.floor(r() * 5); k < n2; k++) fwd({ floor: "beam" });
        for (let k = 0; k < 2; k++) fwd();
      } else {
        for (let k = 0, n2 = 4 + Math.floor(r() * 6); k < n2; k++) fwd();
      }
    }
  }
  // back to z 0, h 0, heading +x, then a straight run that ends where the next lap starts (x = C)
  cur = theme.first;
  if (dir[0] !== 1) dir = [1, 0];
  fwd(); fwd();
  if (z !== 0) { dir = [0, -Math.sign(z)]; while (z !== 0) fwd(); dir = [1, 0]; fwd(); fwd(); }
  while (h > 0) { const d = Math.min(4, h); h -= d; fwd({ drop: true }); fwd(); fwd(); fwd(); }
  while (h < 0) { const d = Math.min(4, -h); cells[cells.length - 1].ladder = d > 1; h += d; fwd(); fwd(); fwd(); fwd(); }
  for (let k = 0; k < 6; k++) fwd();
  while ((x + 1) % 16 !== 0 || cells.length < target) fwd();
  // the next cell would be x = C (= cell 0 of the next lap)
  const C = x + 1;
  return { cells, C, N: cells.length };
}

/** the player run: samples { t, s, y, air } at 240 per second; one lap = s from 0 to N */
function simulate(course, V) {
  const { cells, N } = course;
  const cell = (i) => cells[pmod(i, N)];
  const ground = (s) => { const c = cell(Math.round(s)); return c.floor === "none" ? -1e9 : c.h; };
  const G = 30, JUMP = 9.2, HOP = 8.2, CLIMB = 5.2, dt = 1 / 240;
  let s = 0, y = 0, vy = 0, mode = "run", t = 0, climbTo = 0;
  const out = [], jumps = [], lands = [];
  while (s < N) {
    out.push({ t, s, y, air: mode === "air", climb: mode === "climb" });
    const i = Math.round(s), cur = cell(i), nxt = cell(i + 1), e = i + 0.5 - s;
    if (mode === "climb") {
      y += CLIMB * dt;
      if (y >= climbTo) { y = climbTo; mode = "run"; }
    } else {
      s += V * dt;
      if (mode === "run") {
        if (nxt.floor === "none" && e < 0.3) { mode = "air"; vy = JUMP; jumps.push(t); }
        else if (nxt.floor !== "none" && nxt.h === cur.h + 1 && e < 0.42) { mode = "air"; vy = HOP; jumps.push(t); }
        else if (nxt.floor !== "none" && nxt.h >= cur.h + 2 && e < 0.36) { mode = "climb"; climbTo = nxt.h; s = i + 0.5 - 0.36; }
        else {
          const gnd = ground(s);
          if (gnd < y - 0.01) { mode = "air"; vy = 1.5; } else y = gnd;
        }
      }
      if (mode === "air") {
        vy -= G * dt; y += vy * dt;
        const gnd = ground(s);
        if (vy < 0 && y <= gnd) { y = gnd; vy = 0; mode = "run"; lands.push(t); }
      }
    }
    t += dt;
  }
  return { samples: out, T: t, jumps, lands };
}

// ------------------------------------------------------------------ the whole loop
export function buildVoxLoop(renderer, theme) {
  const course = layCourse(theme);
  const { cells, C, N } = course;
  const run = simulate(course, theme.V);
  const { samples, T } = run;
  const R2 = 18;
  // nearest path cell per column (Chebyshev distance), over the base lap and its neighbours (period C)
  const X0 = -28, X1 = C + 28, Z0 = -44, Z1 = 44, Y0 = -34, Y1 = 40;
  const NX = X1 - X0, NZ = Z1 - Z0;
  const near = new Int32Array(NX * NZ).fill(-1), dist = new Uint8Array(NX * NZ).fill(255);
  const hmin = new Int16Array(NX * NZ).fill(999), hmax = new Int16Array(NX * NZ).fill(-999);
  const col = (x, z) => (x - X0) * NZ + (z - Z0);
  for (const lap of [-1, 0, 1]) cells.forEach((c, i) => {
    const cx = c.x + lap * C;
    for (let dx = -R2; dx <= R2; dx++) for (let dz = -R2; dz <= R2; dz++) {
      const x = cx + dx, z = c.z + dz;
      if (x < X0 || x >= X1 || z < Z0 || z >= Z1) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dz)), k = col(x, z);
      if (d < dist[k]) { dist[k] = d; near[k] = i; }
      if (d <= 3) { hmin[k] = Math.min(hmin[k], c.h); hmax[k] = Math.max(hmax[k], c.h); }
    }
  });
  const grid = new Grid(X0, X1, Y0, Y1, Z0, Z1);
  const sprites = [];
  const ctx = { grid, cells, C, h3: (x, y, z, s = 0) => h3(pmod(x, C), y, z, s + theme.seed), sprites, B, near, dist, hmin, hmax, col, X0, X1, Z0, Z1, Y0, Y1 };
  theme.generate(ctx);
  // ladders: on the face the player climbs
  for (const lap of [-1, 0, 1]) cells.forEach((c, i) => {
    if (!c.ladder) return;
    const n = cells[(i + 1) % N];
    if (lap === 0) sprites.push({ kind: "wall", tex: "ladder", x: c.x + c.dir[0], y: c.h, z: c.z + c.dir[1], n: [-c.dir[0], 0, -c.dir[1]], h: n.h - c.h });
  });
  // the camera path (smoothed), then the tunnel it flies through is carved free
  const sx = (s) => { const i = Math.floor(s), f = s - i, a = cells[pmod(i, N)], b = cells[pmod(i + 1, N)]; const la = Math.floor(i / N) * C, lb = Math.floor((i + 1) / N) * C; return [a.x + la + (b.x + lb - a.x - la) * f, a.z + (b.z - a.z) * f]; };
  const NS = samples.length;
  const sampleAt = (t) => {
    const lap = Math.floor(t / T), u = (t - lap * T) / T * NS, i = Math.floor(u), f = u - i;
    const A = samples[pmod(i, NS)], Bs = samples[pmod(i + 1, NS)];
    const sa = A.s + Math.floor(i / NS) * N, sb = Bs.s + Math.floor((i + 1) / NS) * N;
    const s = sa + (sb - sa) * f + lap * N, y = A.y + (Bs.y - A.y) * f;
    return { s, y, air: A.air, climb: A.climb };
  };
  const SMOOTH = [-0.1, -0.066, -0.033, 0, 0.033, 0.066, 0.1];
  const posAt = (t) => {
    let px = 0, pz = 0;
    for (const o of SMOOTH) { const q = sx(sampleAt(t + o).s); px += q[0]; pz += q[1]; }
    const q = sampleAt(t);
    return { x: px / SMOOTH.length + 0.5, y: q.y, z: pz / SMOOTH.length + 0.5, s: q.s, air: q.air, climb: q.climb };
  };
  for (const lap of [-1, 0, 1]) for (let t = 0; t < T; t += 1 / 60) {
    const p = posAt(t), feet = p.y + 0.02, top = p.y + 1.62 + 0.42;
    for (let x = Math.floor(p.x + lap * C - 0.32); x <= Math.floor(p.x + lap * C + 0.32); x++) for (let z = Math.floor(p.z - 0.32); z <= Math.floor(p.z + 0.32); z++) for (let y = Math.floor(feet); y < top; y++) {
      if (y + 1 > feet) grid.set(x, y, z, 0);
    }
  }
  // sprites standing in the carved tunnel are fine (the camera passes through grass); sprites on removed blocks go
  const spr = sprites.filter((s) => s.kind === "wall" || grid.get(s.x, s.y - 1, s.z) !== 0);

  // ---------------------------------------------------------------- the three.js scene
  const scene = new THREE.Scene();
  const textures = {};
  const tex = (k) => (textures[k] ??= texOf(canvas16(TEX[k] ?? SPRITES[k])));
  const mats = {};
  const mat = (k, sprite = false) => {
    if (mats[k]) return mats[k];
    const e = EMISSIVE[k] ?? 0, cut = sprite || k === "leaves";
    const m = new THREE.MeshStandardMaterial({ map: tex(k), vertexColors: !sprite, roughness: k === "lava" || k === "water" ? 0.35 : 0.88, metalness: 0, alphaTest: cut ? 0.5 : 0, side: cut ? THREE.DoubleSide : THREE.FrontSide });
    if (e) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = e; }
    return (mats[k] = m);
  };
  const tile = new THREE.Group();
  for (const [k, g] of meshGrid(grid, 0, C)) { const m = new THREE.Mesh(g, mat(k)); m.castShadow = k !== "lava" && k !== "water"; m.receiveShadow = true; tile.add(m); }
  for (const [k, g] of spriteGeoms(spr)) { const m = new THREE.Mesh(g, mat(k, true)); m.castShadow = k === "ladder"; m.receiveShadow = true; tile.add(m); }
  for (const lap of [-1, 0, 1]) { const c = lap === 0 ? tile : tile.clone(); c.position.x = lap * C; scene.add(c); }
  const lavaTex = textures.lava;

  const camera = new THREE.PerspectiveCamera(theme.fov ?? 96, W / H, 0.04, 260);
  theme.setup?.({ scene, camera, renderer, C, cells, ctx, tex });
  const sun = theme.sun ? new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity) : null;
  if (sun) {
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
    scene.add(sun, sun.target);
  }
  const sunDir = new THREE.Vector3(...(theme.sun?.dir ?? [0.5, 1, 0.35])).normalize();
  const lamp = theme.carry ? new THREE.PointLight(theme.carry.color, theme.carry.intensity, theme.carry.distance, 1.6) : null;
  if (lamp) scene.add(lamp);

  // jumps -> a quick FOV kick; landings -> a small dip
  const kick = (t, list, rise, fall) => { let k = 0; for (const tj of list) { let u = pmod(t - tj, T); if (u > T / 2) continue; k = Math.max(k, u < rise ? u / rise : Math.exp(-(u - rise) * fall)); } return k; };
  const look = new THREE.Vector3();
  const yawAt = (t) => { const a = posAt(t), b = posAt(t + 0.32); let dx = b.x - a.x, dz = b.z - a.z; if (Math.hypot(dx, dz) < 0.4) { const c = cells[pmod(Math.round(a.s), N)]; dx = c.dir[0]; dz = c.dir[1]; } return Math.atan2(dz, dx); };
  function update(tv) {
    const t = pmod(tv, LOOP) * T / LOOP;
    const p = posAt(t);
    const yaw = yawAt(t), yaw2 = yawAt(t + 0.05);
    let dy = yaw2 - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const ahead = posAt(t + 0.4);
    const onGround = !p.air && !p.climb;
    const bobPh = (p.s / 1.25) * Math.PI;
    const bob = onGround ? 0.055 * Math.abs(Math.sin(bobPh)) - 0.03 : 0;
    const dip = -0.16 * kick(t, run.lands, 0.05, 7);
    const eye = p.y + 1.62 + bob + dip;
    camera.position.set(p.x, eye, p.z);
    const pitch = p.climb ? 0.42 : clamp((ahead.y - p.y) * 0.13, -0.35, 0.3) - 0.07;
    look.set(p.x + Math.cos(yaw), eye + Math.tan(pitch), p.z + Math.sin(yaw));
    camera.up.set(0, 1, 0); camera.lookAt(look);
    camera.rotateZ(clamp(-dy * 1.4, -0.12, 0.12) + (onGround ? 0.008 * Math.sin(bobPh) : 0));
    camera.fov = (theme.fov ?? 96) + 9 * kick(t, run.jumps, 0.09, 4.5);
    camera.updateProjectionMatrix();
    if (sun) {
      // the shadow box follows the camera, snapped to its texels (no shimmer)
      const step = 52 / 4096, cx = Math.round(p.x / step) * step, cz = Math.round(p.z / step) * step;
      sun.target.position.set(cx, p.y, cz); sun.position.set(cx + sunDir.x * 70, p.y + sunDir.y * 70, cz + sunDir.z * 70);
    }
    if (lamp) lamp.position.set(p.x + Math.cos(yaw) * 1.2, eye + 0.6, p.z + Math.sin(yaw) * 1.2);
    if (lavaTex) { lavaTex.offset.set((tv / LOOP) * 2, (tv / LOOP) * 6); }
    theme.tick?.(tv, { camera, p });
  }
  const draw = postFX(renderer, scene, camera, theme.post ?? {});
  console.log(`vox ${theme.name}: C ${C}, cells ${N}, lap ${T.toFixed(1)} s, speed x${(T / LOOP).toFixed(2)}, jumps ${run.jumps.length}`);
  return { scene, camera, update, draw, blur: theme.blur ?? { n: 6, shutter: 0.75 / 30 }, info: { C, N, T } };
}
