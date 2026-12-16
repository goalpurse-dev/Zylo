// BUILT ON THE SPOT (owner 2026-11-26: "the engine only films what it already has"). Every thing the story depends on
// resolves (a) to a catalogue item, (b) BUILT from a DATA recipe of kit parts (box / cyl / sph / cone / torus / text sign /
// light, colours, glow, its height, where it attaches, its states), or for a creature a MONSTER recipe (page/monsters.js:
// a base + parts + how it moves), or for a place a PLACE recipe (order/placeKit.mjs: ground, walls or sky, 3-8 props, a
// light preset, named spots); the engine builds it, snaps a still, the framing gate checks it is visible and readable,
// and it is saved to the library; (c) only when a build fails twice is the line rewritten. Nothing is dropped silently.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildPlaceSpec, moodOfName, MOODS } from "../order/placeKit.mjs";
import { MONSTER_BASES } from "../page/monsters.js";
import { matchPart } from "../parts/indexParts.mjs";

// PARTS FIRST (owner 2026-11-26 "recipes use these first"): a story thing that a PARTS LIBRARY model covers becomes
// that model (real size, our palette); the model's own recipe keeps only its signs / lights on top. A one- or
// two-colour part takes the colour the story names ("a RED scarf").
const COLOUR_WORDS = { red: "#C0392B", blue: "#4F86C6", green: "#4CAF50", yellow: "#FFD23A", black: "#333333", white: "#FFFFFF", purple: "#5A4A7A", orange: "#E67E22", pink: "#FF5FA2", brown: "#8A5A3A", grey: "#8A9099", gray: "#8A9099", gold: "#E8B830", golden: "#E8B830" };
export const WORLD_SCALE = 1.9;
export function partRecipe(what, { attach = null, h = null, keep = [], states = [], category = null } = {}) {
  const ATT = ["neck", "head", "hand", "wall", "post"].includes(attach) ? attach : null;
  const m = matchPart(what, { attach: ATT, category });
  if (!m) return null;
  // parts are in real metres; our blocky town is ~1.9x real size (dad 3.5 units = a 1.8 m man, the kit table 1.4 = 0.75 m)
  const P = m.part, ph = P.size[2] * WORLD_SCALE, want = h && h > 0.02 ? h : ph;
  const col = String(what).toLowerCase().split(/[^a-z]+/).map((w) => COLOUR_WORDS[w]).find(Boolean);
  const hh = ATT === "neck" ? 0.9 : +(ph * Math.min(1.6, Math.max(0.6, want / Math.max(1e-3, ph)))).toFixed(3);
  // worn on the neck: the ring (top of the part) sits on the neck point, the rest hangs down
  const part = { t: "part", id: P.id, at: [0, 0, ATT === "neck" ? -hh * 0.82 : 0], h: hh, ...(col && (P.colours?.length ?? 9) <= 2 ? { c: col } : {}) };
  const extra = (keep ?? []).filter((q) => q.t === "text" || q.t === "light").map((q) => ({ ...q, at: [q.at[0], q.at[1], Math.min(q.at[2], hh * 1.05)] }));
  return { what, h: hh, attach: P.attach, states: states?.length ? states : ["plain"], prims: [part, ...extra], fromPart: P.id, partScore: m.score, partThumb: P.thumb };
}

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
export const LIB = path.join(ROOT, "reference", "blocky-worlds", "threejs", "library");
const V2P = path.join(ROOT, "reference", "blocky-worlds", "threejs", "v2places");
export const ATTACH = ["hand", "head", "neck", "back", "face", "feet", "ground", "post", "wall", "place", "none"];
const S_ = { type: "string" }, N_ = { type: "number" }, I_ = { type: "integer" }, A_ = (it) => ({ type: "array", items: it });
export const PRIM_SCHEMA = { type: "object", additionalProperties: false, required: ["t", "at", "c"], properties: { t: { type: "string", enum: ["box", "cyl", "sph", "cone", "torus", "text", "light"] }, at: A_(N_), s: A_(N_), r: N_, r2: N_, h: N_, c: S_, e: S_, es: N_, only: S_, rx: N_, ry: N_, rz: N_, sc: A_(N_), body: S_, size: N_, w: N_ } };
// the API allows 24 optional fields per call: every optional field of a piece is required but may be null
// (dropNulls() strips them again before anything reads the recipe)
for (const [k, v] of Object.entries(PRIM_SCHEMA.properties)) if (!PRIM_SCHEMA.required.includes(k)) { PRIM_SCHEMA.properties[k] = { anyOf: [v, { type: "null" }] }; PRIM_SCHEMA.required.push(k); }
export function dropNulls(x) { if (Array.isArray(x)) return x.map(dropNulls); if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null).map(([k, v]) => [k, dropNulls(v)])); return x; }
export const RECIPE_SCHEMA = { type: "object", additionalProperties: false, required: ["what", "h", "attach", "states", "prims"], properties: { what: S_, h: N_, attach: A_({ type: "string", enum: ATTACH }), states: A_(S_), prims: A_(PRIM_SCHEMA) } };
export const MONSTER_SCHEMA = { type: "object", additionalProperties: false, required: ["base", "color", "size", "eyes", "mouth", "horns", "glow", "moves"], properties: {
  base: { type: "string", enum: Object.keys(MONSTER_BASES) }, color: S_, color2: S_, size: N_, eyes: { type: "object", additionalProperties: false, required: ["n", "color", "glow"], properties: { n: I_, color: S_, glow: N_, size: N_ } },
  mouth: { type: "string", enum: ["none", "grin", "teeth", "wide"] }, horns: I_, glow: N_, moves: { type: "string", enum: ["idle", "sway", "reach", "walk", "loom", "swirl"] } } };
export const PLACE_SCHEMA = { type: "object", additionalProperties: false, required: ["what", "kind", "light", "props"], properties: { what: S_, kind: { type: "string", enum: ["room", "outdoor"] }, size: { type: "string", enum: ["small", "medium", "big"] }, wall: S_, floor: S_, ground: S_, light: { type: "string", enum: ["warm", "cold", "dim", "dark"] }, mood: { type: "string", enum: ["clear", "storm", "red_sky", "dusk_haze", "golden", "overcast", "fog", "eerie_green", "snow"] }, windows: I_, door: { type: "boolean" },
  props: A_({ type: "object", additionalProperties: false, required: ["kind", "slot"], properties: { kind: S_, slot: { type: "string", enum: ["back_left", "back", "back_right", "left", "right", "centre", "front_left", "front_right", "far_left", "far_right", "far_back"] }, color: S_ } }) } };

/** the recipe checks (v2's props.mjs rules + cones / tori / text signs, heights up to 12 units) */
export function recipeCheck(id, R) {
  const out = [], T = ["box", "cyl", "sph", "cone", "torus", "text", "light", "part"], hasPart = (R?.prims ?? []).some((p) => p.t === "part");
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(id)) out.push(`id ${id}: lowercase letters / digits / _ only`);
  if (!Array.isArray(R?.prims) || R.prims.length < (hasPart ? 1 : 2) || R.prims.length > 48) out.push("2 to 48 shapes");
  if (!Array.isArray(R?.states) || !R.states.length) out.push("at least one state");
  if (!(R?.h >= 0.2 && R.h <= 12)) out.push("height h between 0.2 and 12 units (a kid is 3.04)");
  if (R?.attach?.includes("hand") && R.h > 2.2) out.push(`a thing held in a hand is at most 2.2 tall (h ${R.h})`);
  let zmax = 0;
  for (const [k, p] of (R?.prims ?? []).entries()) {
    if (!T.includes(p.t)) { out.push(`shape ${k}: unknown type ${p.t}`); continue; }
    if (!Array.isArray(p.at) || p.at.length !== 3 || p.at.some((v) => typeof v !== "number" || Math.abs(v) > 10)) out.push(`shape ${k}: at = 3 numbers within 10 units`);
    if (p.t === "box" && (!Array.isArray(p.s) || p.s.length !== 3 || p.s.some((v) => !(v > 0 && v <= 12)))) out.push(`shape ${k}: box size s = 3 numbers in (0, 12]`);
    if (["cyl", "sph", "cone", "torus"].includes(p.t) && !(p.r > 0 && p.r <= 6)) out.push(`shape ${k}: radius r in (0, 6]`);
    if (["cyl", "cone"].includes(p.t) && !(p.h > 0 && p.h <= 12)) out.push(`shape ${k}: height h in (0, 12]`);
    if (p.t === "text" && !String(p.body ?? "").trim()) out.push(`shape ${k}: a text sign needs its body`);
    if (p.c && !/^#[0-9A-Fa-f]{6}$/.test(p.c)) out.push(`shape ${k}: colour c as #RRGGBB`);
    if (p.only) for (const s of String(p.only).split("|")) if (!R.states?.includes(s)) out.push(`shape ${k}: only "${s}" is not a state`);
    if (p.t === "part") { if (!p.id || !(p.h > 0)) out.push(`shape ${k}: a part needs its id and height h`); else zmax = Math.max(zmax, Math.max(0, p.at?.[2] ?? 0) + p.h); continue; }   // a PARTS LIBRARY model: base at its at, h tall
    if (Array.isArray(p.at)) zmax = Math.max(zmax, p.at[2] + (p.s?.[2] ?? p.h ?? 2 * (p.r ?? 0)) / 2);
  }
  if (R?.prims?.length && Math.abs(zmax - R.h) > Math.max(0.6, 0.4 * R.h)) out.push(`h is ${R.h} but the shapes reach ${zmax.toFixed(2)}`);
  return out;
}
export function monsterCheck(M) {
  const out = [];
  if (!M || !MONSTER_BASES[M.base]) out.push("a monster needs a base of the monster kit");
  if (!(M?.size >= 1.5 && M.size <= 20)) out.push("monster size 1.5-20 units (a kid is 3.04)");
  if (M?.color && !/^#[0-9A-Fa-f]{6}$/.test(M.color)) out.push("colour as #RRGGBB");
  if (!(M?.eyes?.n >= 0 && M.eyes.n <= 4)) out.push("0-4 eyes");
  return out;
}
export function placeCheck(P, known) {
  const out = [];
  if (!P?.what) out.push("a place needs what it is");
  if (!(P?.props?.length >= 3 && P.props.length <= 8)) out.push("3 to 8 props");
  for (const pr of P?.props ?? []) if (!known(pr.kind)) out.push(`prop ${pr.kind} is not in the props kit or the story's builds`);
  return out;
}

/** the still check: a job per kind of build (studio-like day place, the narrator for scale), through the framing gate */
export async function stillCheck({ dir, props = {}, monsters = {}, places = {}, log = () => {} }) {
  // (owner 2026-11-27: "Fly should do no drawing at all") on the worker the stills are drawn on the video's GPU pod
  const POD = process.env.THREEJS_POD ? await (await import("../pod/client.mjs")).openPod(process.env.THREEJS_POD) : null;
  const res = {}, out = path.join(dir, "build_stills"); fs.mkdirSync(out, { recursive: true });
  const C2 = "/reference/blocky-worlds/threejs/cast2", PG = "/reference/blocky-worlds/threejs/v2places/playground.json";
  const shots = [], gate = [], recipes = {}, mons = {};
  let k = 0;
  const add = (label, shot, meta) => { shots.push({ ...shot, t0: k * 1.5, t1: k * 1.5 + 1.5, light: "lit" }); gate.push({ t: k * 1.5 + 0.9, meta, label }); k++; };
  const me = (at = [0, 0, 0]) => ({ id: "me", asset: "me", at, rot: 0, clips: [[0, "idle"]], faces: [[0, "happy"]], gestures: [] });
  for (const [id, R] of Object.entries(props)) {
    recipes[id] = R;
    const onBody = (R.attach ?? []).find((a) => ["hand", "head", "neck", "back", "face"].includes(a));
    const h = Math.max(1, R.h ?? 1), D = Math.max(5, h * 2.6);
    add(`${id} alone`, { size: "insert", cam: { loc: [0, -D, h * 0.6 + 1], tgt: [0, 0, h * 0.5], lens: 35, move: "locked" }, actors: [], props: [{ recipe: id, pos: [0, 0, 0], rot: 0, state: R.states?.[0] }] }, { subjects: [], need: [id], size: "insert", cam: "build" });
    if (onBody) add(`${id} on ${onBody}`, { size: "medium", cam: { loc: [0.8, -8.5, 2.6], tgt: [0, 0, 2.0], lens: 32, move: "locked" }, actors: [me()], props: [{ recipe: id, who: "me", at: onBody === "face" ? "head" : onBody, state: R.states?.[0] }] }, { subjects: ["me"], need: [id], size: "medium", cam: "build" });
  }
  for (const [id, M] of Object.entries(monsters)) {
    mons[id] = M;
    const s = M.size ?? 6;
    add(`${id} monster`, { size: "wide", cam: { loc: [3, -s * 2.4 - 8, s * 0.32], tgt: [0, 0, s * 0.42], lens: 28, move: "locked" }, actors: [me([-3.2, 1.5, 0])], monsters: [{ id, at: [0, 0, 0], rot: 0, anim: M.moves ?? "idle" }] }, { subjects: [], creature: id, entity: true, size: "wide", cam: "build" });
  }
  const jobs = [];
  if (shots.length) jobs.push({ name: "props", set: { kind: "place", payload: PG, time: "day" }, shots, gate });
  for (const [id, pay] of Object.entries(places)) {
    const ps = [], pg = []; let j = 0;
    for (const cn of ["wide", "medium"]) { const c = pay.cameras[cn]; if (!c) continue; ps.push({ t0: j * 1.5, t1: j * 1.5 + 1.5, size: c.shot, light: "lit", cam: { loc: c.loc, tgt: c.tgt, lens: c.lens, move: "locked" }, actors: [me(pay.spots.hero.at)] }); pg.push({ t: j * 1.5 + 0.9, meta: { subjects: ["me"], size: c.shot, cam: cn, indoor: !!pay.indoor }, label: `${id} ${cn}` }); j++; }
    jobs.push({ name: `place_${id}`, set: { kind: "place", payload: `/reference/blocky-worlds/threejs/v2places/${id}.json`, time: "day" }, shots: ps, gate: pg });
  }
  const dirs = [];
  for (const J of jobs) {
    const d = path.join(out, J.name); fs.mkdirSync(d, { recursive: true }); dirs.push([J, d]);
    const job = { width: 540, height: 960, fps: 30, duration: J.shots.length * 1.5, assets: { me: { glb: `${C2}/me.glb`, meta: `${C2}/me.json` } }, recipes, monsters: mons, set: J.set, shots: J.shots, words: [], captions: false };
    fs.writeFileSync(path.join(d, "job.json"), JSON.stringify(job)); fs.writeFileSync(path.join(d, "gate.json"), JSON.stringify(J.gate.map(({ t, meta }) => ({ t, meta }))));
  }
  let podErr = null;
  if (POD && dirs.length) { try { const C = await import("../pod/client.mjs"); await C.stills(POD, dirs.map(([, d]) => d)); } catch (e) { podErr = String(e.message).slice(0, 160); } }
  for (const [J, d] of dirs) {
    if (!POD) {
      const r = spawnSync("node", [path.join(HERE, "gateStills.mjs"), d], { encoding: "utf8", maxBuffer: 1 << 26 });
      if (r.status) { for (const g of J.gate) res[g.label] = { ok: false, fails: [`render error: ${(r.stderr || r.stdout).slice(-160)}`] }; continue; }
    }
    if (podErr || !fs.existsSync(path.join(d, "gate_out.json"))) { for (const g of J.gate) res[g.label] = { ok: false, fails: [`render error: ${podErr ?? "no stills came back"}`] }; continue; }
    const G = JSON.parse(fs.readFileSync(path.join(d, "gate_out.json"), "utf8"));
    J.gate.forEach((g, i) => { res[g.label] = { ok: !G[i].fails.length, fails: G[i].fails, png: G[i].png }; });
  }
  // (2026-11-28) A PLACE LOOKS LIKE ITS NAME: the name's mood matches the place's, and the wide still shows that sky and ground
  for (const [id, pay] of Object.entries(places)) { const k = `${id} wide`; if (res[k]?.png) { const f = lookCheck(res[k].png, pay); if (f.length) res[k] = { ...res[k], ok: false, fails: [...(res[k].fails ?? []), ...f] }; } }
  log(`build stills: ${Object.values(res).filter((x) => x.ok).length}/${Object.keys(res).length} pass`);
  return res;
}
/** sRGB hex / [0-255] -> CIE Lab */
function lab(c) {
  const rgb = (typeof c === "string" ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const [x, y, z] = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]].map((r) => r.reduce((a, k, i) => a + k * rgb[i], 0));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), [fx, fy, fz] = [f(x / 0.95047), f(y), f(z / 1.08883)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const dE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
/** the free "looks like its name" check of a place's wide still (no AI): [] or the reasons it doesn't */
export function lookCheck(png, pay) {
  const out = [], name = String(pay?.name ?? pay?.built?.spec?.what ?? ""), want = moodOfName(name), have = pay?.look?.mood ?? null;
  if (pay?.indoor) return out;
  if (want && want !== have) out.push(`look: the name says "${want.replace("_", " ")}" but the place's sky is ${have ? `"${have.replace("_", " ")}"` : "the plain day sky"}`);
  if (!pay?.look) return out;
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", png, "-vf", "scale=18:32:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 20 });
  if (r.status || !r.stdout?.length) return [...out, "look: the still could not be read"];
  const px = (x, y) => [0, 1, 2].map((c) => r.stdout[(y * 18 + x) * 3 + c]);
  const mean = (y0, y1) => { const s = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < 18; x++) { const p = px(x, y); s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; n++; } return s.map((v) => v / n); };
  // the sky: the top quarter of the frame against the look's own sky (between its top and its horizon), through the haze
  const sky = mean(0, 8), L = pay.look, mid = [1, 3, 5].map((i) => (parseInt(L.top.slice(i, i + 2), 16) + parseInt(L.horizon.slice(i, i + 2), 16)) / 2);
  const dSky = Math.min(dE(sky, L.top), dE(sky, L.horizon), dE(sky, mid));
  if (dSky > 28) out.push(`look: the sky doesn't read as ${L.mood.replace("_", " ")} (colour off by ${Math.round(dSky)}; 28 allowed)`);
  // heavy-cloud moods: the sky must not be one flat colour (the clouds show)
  if ((L.clouds?.n ?? 0) >= 12) { let v = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 18; x++) v += dE(px(x, y), sky); if (v / 144 < 2.5) out.push("look: the clouds don't show (the sky is one flat colour)"); }
  // the ground: the bottom rows against the place's ground
  const gr = mean(26, 32), dG = dE(gr, pay.ground?.c ?? L.ground);
  if (dG > 40) out.push(`look: the ground doesn't read as its colour (off by ${Math.round(dG)}; 40 allowed)`);
  return out;
}
/** the built thing -> the library (reused by later stories) */
export function saveToLibrary(kind, id, data, story) {
  fs.mkdirSync(LIB, { recursive: true });
  const f = path.join(LIB, `${kind}.json`), L = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  L[id] = { ...data, builtFor: story, at: new Date().toISOString() };
  fs.writeFileSync(f, JSON.stringify(L, null, 1));
}
export const library = (kind) => { const f = path.join(LIB, `${kind}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}; };
/** a place recipe -> a payload in the v2 places folder (the planner and the renderer read it like any place) */
export function buildPlacePayload(id, P, extraRecipes = {}) {
  const pay = buildPlaceSpec({ id, ...P }, null, extraRecipes);
  pay.times = ["day", "dusk", "night"];
  pay.built = { spec: { ...P, id } };   // (2026-11-28) the map (placeMap.mjs) reads its pieces and marks from this
  fs.writeFileSync(path.join(V2P, `${id}.json`), JSON.stringify(pay));
  return pay;
}
/** a sheet of the build stills (one small tile each, PASS / FAIL) */
export function buildSheet(dir, res) {
  const tiles = Object.entries(res).filter(([, v]) => v.png);
  if (!tiles.length) return null;
  const f = path.join(dir, "built_sheet.jpg");
  spawnSync("ffmpeg", ["-v", "error", "-y", ...tiles.flatMap(([, v]) => ["-i", v.png]), "-filter_complex", tiles.map(([k, v], i) => `[${i}:v]scale=180:320,drawtext=fontfile=scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:text='${k.replace(/[:'%,]/g, " ").slice(0, 24)} ${v.ok ? "OK" : "FAIL"}':x=4:y=4:fontsize=12:fontcolor=${v.ok ? "yellow" : "red"}:borderw=2[v${i}]`).join(";") + ";" + tiles.map((_, i) => `[v${i}]`).join("") + (tiles.length > 1 ? `xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${(i % 6) * 180}_${Math.floor(i / 6) * 320}`).join("|")}` : "null"), f], { cwd: ROOT });
  return f;
}
