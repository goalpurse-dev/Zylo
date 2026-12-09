// The two worlds for the voxel engine (vox.js), owner 2026-12-09 round 5:
//   DAY   bright first-person parkour: white walls, terracotta, sandstone temple, a mine with ores, wool walls, woods,
//         sky beams; dense trees and flowers, hills and floating islands close by, sun, haze, bloom
//   CAVE  lava cave parkour: dark stone / deepslate / basalt, glowing lava lakes and lava falls, crystals, embers
import * as THREE from "three";
import { B, rng } from "./vox.js";

const pick = (arr, v) => arr[Math.min(arr.length - 1, Math.floor(v * arr.length))];
const ORES = ["ore_coal", "ore_iron", "ore_iron", "ore_gold", "ore_gold", "ore_diamond", "ore_emerald", "ore_red"];

function helpers(ctx) {
  const { grid, h3 } = ctx;
  const vnoise = (x, z, sp, seed) => {
    const gx = Math.floor(x / sp), gz = Math.floor(z / sp), fx = x / sp - gx, fz = z / sp - gz;
    const s = (a, b) => h3(a * sp, 0, b * sp, seed);
    const sm = (t) => t * t * (3 - 2 * t), u = sm(fx), v = sm(fz);
    return (s(gx, gz) * (1 - u) + s(gx + 1, gz) * u) * (1 - v) + (s(gx, gz + 1) * (1 - u) + s(gx + 1, gz + 1) * u) * v;
  };
  const fbm = (x, z, seed = 0) => vnoise(x, z, 16, 70 + seed) * 0.6 + vnoise(x, z, 8, 71 + seed) * 0.3 + vnoise(x, z, 4, 72 + seed) * 0.1;
  const tree = (x, y, z, tall) => {
    for (let k = 0; k < tall; k++) grid.set(x, y + k, z, B.log);
    for (let dy = tall - 3; dy <= tall; dy++) {
      const r = dy >= tall - 1 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (!dx && !dz && dy < tall) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && h3(x + dx, y + dy, z + dz, 90) < 0.7) continue;
        grid.setIfAir(x + dx, y + dy, z + dz, B.leaves);
      }
    }
  };
  return { vnoise, fbm, tree };
}

// ===================================================================== DAY
const WALLS = {
  white: (x, y, z, v) => (v < 0.04 ? B.white_tile : v < 0.055 ? B.tc_orange : v < 0.065 ? B.tc_blue : B.white),
  terra: (x, y, z, v) => (v < 0.06 ? B.white : [B.tc_orange, B.tc_yellow, B.tc_orange, B.tc_red, B.tc_blue, B.tc_orange][((y % 6) + 6) % 6]),
  sandstone: (x, y, z, v) => (v < 0.1 ? B.sand : B.sandstone),
  stone: (x, y, z, v) => (v < 0.05 ? B[pick(ORES, v / 0.05)] : v < 0.25 ? B.cobble : v < 0.3 ? B.stone_brick : B.stone),
  wool: (x, y, z, v, h3) => B[`wool_${Math.floor(h3(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2), 7) * 8)}`],
  brick: () => B.stone_brick,
};
export const DAY = {
  name: "day", seed: 20261209, V: 8.6, cells: 470, first: "woods", fov: 98,
  order: ["white", "garden", "terra", "temple", "mine", "wool", "woods", "sky", "white", "terra"],
  styles: {
    white: { floorTop: ["grass"], under: "dirt", floorR: 2, walls: "both", wallThick: 2, wallH: [5, 9], wall: "white", flowers: 0.1 },
    garden: { floorTop: ["grass"], under: "dirt", floorR: 7, walls: "left", wallThick: 2, wallH: [6, 9], wall: "white", trees: 0.12, treeR: 7, flowers: 0.22 },
    terra: { floorTop: ["sand"], under: "sandstone", floorR: 2, walls: "both", wallThick: 1, wallH: [4, 7], wall: "terra", overhang: 0.25 },
    temple: { floorTop: ["sandstone"], under: "sandstone", floorR: 2, walls: "both", wallThick: 2, wallH: [4, 6], wall: "sandstone", ceil: 4, ceilMat: "sandstone", lamps: true, moves: ["run", "turn", "hop", "gap", "climb"] },
    mine: { floorTop: ["cobble", "stone"], under: "stone", floorR: 2, walls: "both", wallThick: 2, wallH: [4, 6], wall: "stone", ceil: 4, ceilMat: "stone", lamps: true, pillars: 0.18, pillarMat: "log", moves: ["run", "turn", "hop", "gap", "drop", "climb"] },
    wool: { floorTop: ["planks"], under: "planks", floorR: 2, walls: "both", wallThick: 1, wallH: [3, 6], wall: "wool" },
    woods: { floorTop: ["grass"], under: "dirt", floorR: 8, trees: 0.13, treeR: 8, flowers: 0.28, moves: ["run", "turn", "hop", "gap", "drop", "climb"] },
    sky: { floorTop: ["planks", "log"], under: "planks", floorR: 1, depth: 0, beamOnly: true, terrainDrop: 12, islands: true, moves: ["beam", "gap", "hop", "beam"] },
  },
  sun: { color: 0xfff1d6, intensity: 3.4, dir: [0.55, 0.85, 0.32] },
  post: { bloom: 0.34, radius: 0.55, threshold: 0.86, sat: 1.28, contrast: 1.07, vignette: 0.14 },
  blur: { n: 6, shutter: 0.8 / 30 },
  generate(ctx) {
    const { grid, cells, near, dist, hmin, hmax, col, X0, X1, Z0, Z1, sprites, h3 } = ctx;
    const { fbm, tree } = helpers(ctx);
    for (let x = X0; x < X1; x++) for (let z = Z0; z < Z1; z++) {
      const k = col(x, z), d = dist[k];
      if (d === 255) continue;
      const c = cells[near[k]], S = this.styles[c.style];
      const side = c.dir[0] * (z - c.z) - c.dir[1] * (x - c.x);
      const floorR = S.floorR ?? 2, thick = S.wallThick ?? 1;
      const lo = Math.min(hmin[k] === 999 ? c.h : hmin[k], c.h), hi = Math.max(hmax[k] === -999 ? c.h : hmax[k], c.h);
      // the floor
      const hasFloor = c.floor === "full" ? (S.beamOnly ? d <= 1 : d <= floorR) : c.floor === "beam" ? d === 0 : false;
      if (hasFloor) {
        const v = h3(x, 0, z, 1);
        grid.set(x, c.h - 1, z, B[pick(S.floorTop, v)]);
        const depth = (S.depth ?? 3) + (d <= 2 ? c.h - lo : 0);
        for (let dd = 1; dd <= depth; dd++) grid.set(x, c.h - 1 - dd, z, B[S.under]);
        if (S.flowers && d >= 1 && h3(x, 1, z, 2) < S.flowers) sprites.push({ tex: pick(["tallgrass", "tallgrass", "flower_red", "flower_yellow", "flower_blue"], h3(x, 2, z, 3)), x, y: c.h, z, size: 1 });
      }
      if (c.floor === "none" && d <= 1) { grid.set(x, c.h - 6, z, B.water); grid.set(x, c.h - 7, z, B.dirt); }
      // walls (one or both sides), with steps in their height
      const wallSide = S.walls === "both" || (S.walls === "left" && side > 0) || (S.walls === "right" && side < 0);
      if (S.walls && wallSide && d >= 2 && d < 2 + thick) {
        const wh = S.wallH[0] + Math.floor(h3(Math.floor(x / 3), 3, Math.floor(z / 3), 4) * (S.wallH[1] - S.wallH[0] + 1));
        for (let y = lo - 4; y < hi + wh; y++) grid.set(x, y, z, WALLS[S.wall](x, y, z, h3(x, y, z, 5), h3));
      }
      // a ceiling (tunnels), lamps in it
      if (S.ceil && d <= 1 + thick) {
        for (let y = c.h + S.ceil; y < c.h + S.ceil + 2; y++) grid.set(x, y, z, S.lamps && d === 0 && y === c.h + S.ceil && ((x + z) & 3) === 0 ? B.lamp : B[S.ceilMat]);
      }
      if (S.overhang && d <= 1 && h3(Math.floor(x / 2), 9, Math.floor(z / 2), 6) < S.overhang) grid.set(x, c.h + 3, z, WALLS[S.wall](x, c.h + 3, z, h3(x, 4, z, 7), h3));
      if (S.pillars && d === 2 && h3(x, 5, z, 8) < S.pillars) for (let y = c.h - 4; y < c.h + (S.ceil ?? 6); y++) grid.set(x, y, z, B[S.pillarMat]);
      // trees close to the path (they rush past)
      if (S.trees && d >= 3 && d <= S.treeR && h3(x, 6, z, 9) < S.trees) { grid.set(x, c.h - 1, z, B.grass); tree(x, c.h, z, 4 + Math.floor(h3(x, 7, z, 10) * 3)); }
      // the hills around (a valley the course runs through)
      const clear = S.walls === "both" ? 1 + thick : floorR;
      if (d > clear && d < 18) {
        const ht = c.h - 1 - (S.terrainDrop ?? 0) + Math.round((d - clear) * 0.62 + fbm(x, z) * 6 - 1);
        if (ht < c.h + 15 && !(S.walls && wallSide && d < 2 + thick)) {
          grid.setIfAir(x, ht, z, B.grass);
          for (let y = ht - 1; y > ht - 4; y--) grid.setIfAir(x, y, z, B.dirt);
          for (let y = ht - 4; y > ht - 9; y--) grid.setIfAir(x, y, z, h3(x, y, z, 11) < 0.04 ? B[pick(ORES, h3(x, y, z, 12))] : B.stone);
          if (d > clear + 1 && h3(x, 8, z, 13) < 0.05) tree(x, ht + 1, z, 4 + Math.floor(h3(x, 9, z, 14) * 3));
          else if (h3(x, 10, z, 15) < 0.12) sprites.push({ tex: pick(["tallgrass", "tallgrass", "flower_red", "flower_yellow"], h3(x, 11, z, 16)), x, y: ht + 1, z, size: 1 });
        }
      }
    }
    // floating islands beside the open parts of the course
    cells.forEach((c, i) => {
      const S = this.styles[c.style];
      if (!(S.islands || S.trees) || i % 7) return;
      const r = rng(i * 31 + 7), side = r() < 0.5 ? 1 : -1, off = 5 + Math.floor(r() * 7);
      const cx = c.x + (c.dir[0] ? 0 : off * side), cz = c.z + (c.dir[0] ? off * side : 0), cy = c.h + 2 + Math.floor(r() * 7), rad = 2 + Math.floor(r() * 2);
      for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
        if (dx * dx + dz * dz > rad * rad + 1) continue;
        grid.set(cx + dx, cy, cz + dz, B.grass);
        for (let d = 1; d <= rad + 1 - Math.max(Math.abs(dx), Math.abs(dz)); d++) grid.set(cx + dx, cy - d, cz + dz, d > 1 ? B.stone : B.dirt);
      }
      if (r() < 0.7) tree(cx, cy + 1, cz, 4);
    });
  },
  setup({ scene, C }) {
    const c = document.createElement("canvas"); c.width = 8; c.height = 512;
    const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#2f7cf6"); gr.addColorStop(0.45, "#7cc0ff"); gr.addColorStop(0.62, "#cfe9ff"); gr.addColorStop(1, "#f4fbff");
    g.fillStyle = gr; g.fillRect(0, 0, 8, 512);
    const bg = new THREE.CanvasTexture(c); bg.colorSpace = THREE.SRGBColorSpace;
    scene.background = bg;
    scene.fog = new THREE.Fog("#d6ecff", 34, 120);
    scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x7a9a5a, 1.25));
    scene.add(new THREE.AmbientLight(0xffffff, 0.25));
    // clouds: soft puffs on flat planes (repeat with the course)
    const cc = document.createElement("canvas"); cc.width = cc.height = 256;
    const cg = cc.getContext("2d"), r = rng(77);
    for (let k = 0; k < 26; k++) { const x = 40 + r() * 176, y = 90 + r() * 70, rr = 22 + r() * 40; const rg = cg.createRadialGradient(x, y, 0, x, y, rr); rg.addColorStop(0, "rgba(255,255,255,0.95)"); rg.addColorStop(1, "rgba(255,255,255,0)"); cg.fillStyle = rg; cg.fillRect(0, 0, 256, 256); }
    const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace;
    const cm = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false });
    for (const lap of [-1, 0, 1, 2]) for (let k = 0; k < 9; k++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), cm);
      m.rotation.x = Math.PI / 2; m.position.set(lap * C + (k / 9) * C + r() * 20, 48 + r() * 10, (r() - 0.5) * 140);
      scene.add(m);
    }
    // the sun disk (bright: the bloom gives it a glow)
    const sc = document.createElement("canvas"); sc.width = sc.height = 128;
    const sg = sc.getContext("2d"), srg = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
    srg.addColorStop(0, "rgba(255,255,240,1)"); srg.addColorStop(0.25, "rgba(255,248,215,1)"); srg.addColorStop(0.5, "rgba(255,230,170,0.35)"); srg.addColorStop(1, "rgba(255,220,160,0)");
    sg.fillStyle = srg; sg.fillRect(0, 0, 128, 128);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
    this._sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: new THREE.Color(4, 3.8, 3.4), fog: false, depthWrite: false }));
    this._sun.scale.set(60, 60, 1);
    scene.add(this._sun);
  },
  tick(t, { camera }) { const p = camera.position; this._sun?.position.set(p.x + 160, p.y + 95, p.z + 55); },
};

// ===================================================================== CAVE
export const CAVE = {
  name: "cave", seed: 7121, V: 8.2, cells: 450, first: "tunnel", fov: 98,
  order: ["tunnel", "hall", "bridge", "magma", "crystal", "tunnel", "bridge"],
  styles: {
    tunnel: { rw: 2, rh: 4, floor: ["stone", "cobble"], moves: ["run", "turn", "hop", "drop", "climb", "gap"] },
    hall: { rw: 5, rh: 8, floor: ["stone", "deepslate"], falls: 0.12, crystals: 0.07, moves: ["run", "turn", "gap", "hop", "climb"] },
    bridge: { rw: 6, rh: 9, floor: ["basalt"], lake: true, falls: 0.1, moves: ["beam", "gap", "beam", "hop"] },
    magma: { rw: 2, rh: 5, floor: ["magma", "basalt"], wallMat: "basalt", moves: ["run", "turn", "gap", "hop"] },
    crystal: { rw: 4, rh: 7, floor: ["deepslate", "obsidian"], crystals: 0.14, moves: ["run", "turn", "drop", "climb", "gap"] },
  },
  carry: { color: 0xffb070, intensity: 5, distance: 16 },
  post: { bloom: 0.55, radius: 0.55, threshold: 0.8, sat: 1.3, contrast: 1.1, vignette: 0.26 },
  blur: { n: 6, shutter: 0.8 / 30 },
  generate(ctx) {
    const { grid, cells, near, dist, col, X0, X1, Z0, Z1, sprites, h3 } = ctx;
    const { fbm } = helpers(ctx);
    const rock = (x, y, z, c, S) => {
      const v = h3(x, y, z, 21);
      if (v < 0.045) return B[pick(ORES, v / 0.045)];
      if (S.wallMat && v < 0.8) return B[S.wallMat];
      const band = fbm(x + y * 3, z, 5);
      return y < c.h - 3 ? (v < 0.5 ? B.deepslate : B.basalt) : band < 0.4 ? B.stone : band < 0.6 ? B.deepslate : B.basalt;
    };
    for (let x = X0; x < X1; x++) for (let z = Z0; z < Z1; z++) {
      const k = col(x, z), d = dist[k];
      if (d === 255 || d > 14) continue;
      const c = cells[near[k]], S = this.styles[c.style];
      const rw = S.rw, rh = S.rh, nz = fbm(x, z, 2);
      for (let y = c.h - 9; y <= c.h + rh + 4; y++) grid.set(x, y, z, rock(x, y, z, c, S));
      if (d <= rw) {
        const ceil = Math.round(rh * Math.sqrt(Math.max(0, 1 - (d / (rw + 1)) ** 2)) + nz * 2);
        for (let y = c.h; y < c.h + Math.max(3, ceil); y++) grid.set(x, y, z, 0);
        if (d <= 1 && h3(x, 3, z, 22) < 0.05) grid.set(x, c.h + Math.max(3, ceil), z, B.glow);
        const pit = c.floor === "none" || (S.lake && !(c.floor !== "none" && d === 0));
        if (pit) {
          for (let y = c.h - 4; y < c.h; y++) grid.set(x, y, z, 0);
          grid.set(x, c.h - 4, z, B.lava); grid.set(x, c.h - 5, z, B.lava);
        } else if (d === rw && d >= 2 && h3(Math.floor(x / 3), 8, Math.floor(z / 3), 29) < 0.45) {
          // a glowing lava channel along the edge of the floor
          grid.set(x, c.h - 1, z, 0); grid.set(x, c.h - 2, z, B.lava);
        } else grid.set(x, c.h - 1, z, B[pick(S.floor, h3(x, 1, z, 23))]);
        if (S.crystals && d >= rw - 1 && !pit && h3(x, 4, z, 24) < S.crystals) sprites.push({ tex: h3(x, 5, z, 25) < 0.5 ? "crystal_spr" : "crystal_cyan", x, y: c.h, z, size: 1 + h3(x, 6, z, 26) * 0.8 });
      } else if (d === rw + 1) {
        // the room wall: lava falls and crystal blocks in it
        if (S.falls && h3(Math.floor(x / 2), 7, Math.floor(z / 2), 27) < S.falls) for (let y = c.h - 4; y < c.h + rh; y++) grid.set(x, y, z, B.lava);
        else if (S.crystals) for (let y = c.h; y < c.h + rh; y++) if (h3(x, y, z, 28) < S.crystals * 0.6) grid.set(x, y, z, B.crystal);
        // lamps of glowstone in the walls light the way
        if (h3(x, 9, z, 30) < 0.06) grid.set(x, c.h + 1 + Math.floor(h3(x, 10, z, 31) * 3), z, B.glow);
      }
    }
  },
  setup({ scene, C, cells }) {
    scene.background = new THREE.Color("#120806");
    scene.fog = new THREE.Fog("#2a1208", 8, 52);
    scene.add(new THREE.HemisphereLight(0x8a7090, 0xff7a30, 0.95));
    scene.add(new THREE.AmbientLight(0xffd0b0, 0.32));
    // embers: rising sparks along the course (periodic: each rises a whole number of times per loop)
    const n = 900, pos = new Float32Array(n * 3), r = rng(99);
    this._embers = [];
    for (let i = 0; i < n; i++) {
      const c = cells[Math.floor(r() * cells.length)];
      this._embers.push({ x: c.x + (r() - 0.5) * 10 + 0.5, z: c.z + (r() - 0.5) * 10 + 0.5, y0: c.h - 4, hgt: 9 + r() * 5, k: 3 + Math.floor(r() * 5), ph: r(), sway: r() * 6.28 });
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const sc = document.createElement("canvas"); sc.width = sc.height = 32;
    const sg = sc.getContext("2d"), rg = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, "rgba(255,240,180,1)"); rg.addColorStop(0.35, "rgba(255,150,40,0.9)"); rg.addColorStop(1, "rgba(255,80,0,0)");
    sg.fillStyle = rg; sg.fillRect(0, 0, 32, 32);
    const mt = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(sc), size: 0.18, color: new THREE.Color(3, 2, 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const lap of [-1, 0, 1]) { const p = new THREE.Points(geo, mt); p.position.x = lap * C; p.frustumCulled = false; scene.add(p); }
    this._emberGeo = geo;
  },
  tick(t) {
    const a = this._emberGeo.attributes.position;
    this._embers.forEach((e, i) => {
      const u = (t / 60 * e.k + e.ph) % 1;
      a.setXYZ(i, e.x + Math.sin(e.sway + u * 6.283) * 0.4, e.y0 + u * e.hgt, e.z + Math.cos(e.sway + u * 6.283) * 0.4);
    });
    a.needsUpdate = true;
  },
};
