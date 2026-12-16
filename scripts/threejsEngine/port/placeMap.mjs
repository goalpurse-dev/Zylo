// A MAP OF EVERY PLACE (owner 2026-11-28, the planning method: "the AI sees the set before placing anything"). For each
// place: every piece with an id (chair#2), its position and size (measured from the place's own drawn shapes), and the
// named MARKS people / animals / things stand on: centre, the place's own spots, in front of / behind / left / right of
// each piece, the seats at a table (a-d), the places on a sofa / bed / bench (1-3), the kerb, the doorway. A mark inside a
// piece or a wall is listed as blocked (a note, never a silent move). The text map is what the planner reads.
// Our own code (the place data: v2src places, the built places' specs, the v2places payloads).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SIDESETS } from "../v2src/places/sidesets.mjs";
import { SIDESETS2 } from "../v2src/places/sidesets2.mjs";
import { TOWNS } from "../v2src/places/towns.mjs";
import { SLOTS } from "../order/placeKit.mjs";
import { behaveText } from "./behave.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const V2P = path.join(ROOT, "reference", "blocky-worlds", "threejs", "v2places");
const DEFS = { ...SIDESETS, ...SIDESETS2 };
const SEATS = new Set(["desk", "table", "dining_table", "coffee_table"]), LONG = new Set(["sofa", "bed", "bench", "couch"]);
const NOT_PIECE = new Set(["room", "window", "frame", "poster", "rug", "light", "lamp_wall", "curtain", "sky", "ground", "road", "sign_wall"]);
const r1 = (v) => Math.round(v * 10) / 10;
const J = (f) => { try { const x = JSON.parse(fs.readFileSync(f, "utf8")); return x.__payload ?? x; } catch { return null; } };

/** the boxes of a payload's drawn shapes (world space, no padding): [x0, x1, y0, y1, z0, z1] */
function boxesOf(P) {
  const out = [];
  for (const q of P?.prims ?? []) {
    if (!q.at || q.tag === "ground" || /^backdrop/.test(String(q.tag ?? ""))) continue;
    let w = 0, d = 0, h = 0;
    if (q.t === "box" && q.s) { const sw = Math.abs(((q.rz ?? 0) % 180)) === 90; w = sw ? q.s[1] : q.s[0]; d = sw ? q.s[0] : q.s[1]; h = q.s[2]; }
    else if (q.t === "cyl" && q.r) { w = d = q.r * 2; h = q.h ?? 1; }
    else if (q.t === "sph" && q.r) { w = d = h = q.r * 2; }
    else continue;
    if (h < 0.15 && q.at[2] < 0.3) continue;   // floor tiles, rugs, road paint
    out.push({ b: [q.at[0] - w / 2, q.at[0] + w / 2, q.at[1] - d / 2, q.at[1] + d / 2, q.at[2] - h / 2, q.at[2] + h / 2], wall: q.tag === "wall" || (Math.max(w, d) > 10 && Math.min(w, d) < 0.5 && h > 3), solid: q.solid !== false || q.tag === "wall" });
  }
  return out;
}
/** the measured size of a piece: the shapes whose centre lies inside its reach */
function measure(boxes, at, rx, ry = rx) {
  const hit = boxes.filter((x) => !x.wall && Math.abs((x.b[0] + x.b[1]) / 2 - at[0]) <= rx && Math.abs((x.b[2] + x.b[3]) / 2 - at[1]) <= ry && x.b[5] - x.b[4] < 12 && x.b[4] < 2.6 && (x.b[1] - x.b[0]) < rx * 2 + 1 && (x.b[3] - x.b[2]) < ry * 2 + 1);
  if (!hit.length) return null;
  const b = [Math.min(...hit.map((x) => x.b[0])), Math.max(...hit.map((x) => x.b[1])), Math.min(...hit.map((x) => x.b[2])), Math.max(...hit.map((x) => x.b[3])), Math.min(...hit.map((x) => x.b[4])), Math.max(...hit.map((x) => x.b[5]))];
  return { at: [r1((b[0] + b[1]) / 2), r1((b[2] + b[3]) / 2)], size: [r1(b[1] - b[0]), r1(b[3] - b[2]), r1(b[5] - Math.max(0, b[4]))] };
}
const REACH = { counter: 4.5, sofa: 2.6, bed: 3, desk: 2, table: 2.2, shelf: 2.4, house: 6, barn: 5, fence: 4, tractor: 2.4, cage: 2, bookcase: 1.6 };

/** the map of one place id (v2places/<id>.json + its definition) */
export function placeMap(id) {
  const P = J(path.join(V2P, `${id}.json`)); if (!P) return null;
  const boxes = boxesOf(P), def = DEFS[id] ?? TOWNS[id] ?? null, spec = P.built?.spec ?? null, town = !!TOWNS[id];
  // the pieces: the definition's items (side sets, towns), or the built spec's props on their slots
  const raw = [];
  for (const it of def?.items ?? []) if (it.p && it.at && !NOT_PIECE.has(it.p)) raw.push({ kind: it.p, at: it.at, rx: (it.L ?? it.w ?? 0) / 2 || null, ry: (it.d ?? 0) / 2 || null, rz: it.rz ?? 0 });
  for (const pr of spec?.props ?? []) { const s = SLOTS[pr.slot]; if (s) raw.push({ kind: String(pr.kind).replace(/\s+/g, "_"), at: [s[0], s[1], 0] }); }
  for (const o of def?.base_obstacles ?? []) if (o.n && o.box && !o.floor && !/edge|post_|deck/.test(o.n)) raw.push({ kind: o.n, at: [(o.box[0] + o.box[1]) / 2, (o.box[2] + o.box[3]) / 2, 0], box: o.box });
  const count = {}, pieces = [];
  for (const x of raw) {
    const k = String(x.kind).toLowerCase(), n = (count[k] = (count[k] ?? 0) + 1);
    const m = x.box ? { at: [r1(x.at[0]), r1(x.at[1])], size: [r1(x.box[1] - x.box[0]), r1(x.box[3] - x.box[2]), r1(x.box[5] - x.box[4])] } : measure(boxes, x.at, (Math.abs(x.rz % 180) === 90 ? x.ry : x.rx) ?? REACH[k] ?? 1.3, (Math.abs(x.rz % 180) === 90 ? x.rx : x.ry) ?? (REACH[k] ? Math.min(REACH[k], 1.6) : 1.3)) ?? { at: [r1(x.at[0]), r1(x.at[1])], size: [1, 1, 1] };
    pieces.push({ id: `${k}#${n}`, kind: k, ...m });
  }
  // (one of a kind: "chair" and "chair#1" are the same piece)
  for (const p of pieces) if (count[p.kind] === 1) p.alias = p.kind;
  // the marks: the place's own spots, centre, each piece's four sides, table seats, sofa / bed places, kerb, doorway
  const marks = {};
  const add = (name, at, what) => { marks[name] = { at: [r1(at[0]), r1(at[1]), r1(at[2] ?? 0)], what }; };
  const centre = P.spots?.hero?.at ?? [0, -1.8, 0];
  add("center", centre, "the middle, in front of the camera side");
  for (const [k, s] of Object.entries(P.spots ?? {})) if (s.at) { add(k, s.at, s.tag ?? k); if (/^road/.test(String(s.tag ?? "")) || /^road_/.test(k)) marks[k].vehicle = true; }   // the road lane: vehicles only
  for (const p of pieces) {
    const [w, d] = p.size, at = p.at, gap = 0.9;
    const keys = [p.id, ...(p.alias ? [p.alias] : [])];
    for (const key of keys) {
      add(`${key}:front`, [at[0], at[1] - d / 2 - gap, 0], `in front of the ${p.kind}`);
      add(`${key}:back`, [at[0], at[1] + d / 2 + gap, 0], `behind the ${p.kind}`);
      add(`${key}:left`, [at[0] - w / 2 - gap, at[1], 0], `left of the ${p.kind}`);
      add(`${key}:right`, [at[0] + w / 2 + gap, at[1], 0], `right of the ${p.kind}`);
      if (SEATS.has(p.kind)) [["a", [0, -d / 2 - 0.7]], ["b", [0, d / 2 + 0.7]], ["c", [-w / 2 - 0.7, 0]], ["d", [w / 2 + 0.7, 0]]].forEach(([s, o]) => add(`${key}:${s}`, [at[0] + o[0], at[1] + o[1], 0], `a seat at the ${p.kind} (${s})`));
      if (LONG.has(p.kind)) { const L = Math.max(w, d), along = w >= d; [1, 2, 3].forEach((s) => { const t = (s - 2) * L * 0.3; add(`${key}:${s}`, along ? [at[0] + t, at[1], p.kind === "bed" ? 1.0 : 0.6] : [at[0], at[1] + t, p.kind === "bed" ? 1.0 : 0.6], `place ${s} on the ${p.kind}`); }); }
    }
  }
  if (town && P.spots?.pave_mid) add("kerb", [P.spots.pave_mid.at[0], P.spots.pave_mid.at[1] - 2.2, 0.25], "the kerb, the road's edge");
  if (P.spots?.porch_door) add("doorway", P.spots.porch_door.at, "the front door");
  else if (P.indoor) { const dr = (P.prims ?? []).find((q) => q.t === "box" && q.s && q.s[2] > 3.6 && q.s[2] < 4.6 && q.s[1] < 0.2 && /7A4A2A|7a4a2a/.test(String(q.c ?? ""))); if (dr) add("doorway", [dr.at[0], dr.at[1] - 1.2, 0], "the room's door"); }
  // a mark inside a piece or a wall: blocked (listed, never moved)
  const inside = (m) => boxes.some((x) => x.solid && m.at[0] > x.b[0] + 0.15 && m.at[0] < x.b[1] - 0.15 && m.at[1] > x.b[2] + 0.15 && m.at[1] < x.b[3] - 0.15 && x.b[4] < (m.at[2] ?? 0) + 1.5 && x.b[5] > (m.at[2] ?? 0) + 0.3);
  const walls = boxes.filter((x) => x.wall), inRoom = (m) => !P.indoor || !walls.length || (m.at[0] > Math.min(...walls.map((x) => x.b[0])) && m.at[0] < Math.max(...walls.map((x) => x.b[1])) && m.at[1] < Math.max(...walls.map((x) => x.b[3])));
  // (2026-11-28) a seat ON a sofa / bed / bench (<piece>:1-3) is inside its own piece on purpose: never blocked by it
  for (const [k, m] of Object.entries(marks)) { const seat = /:[1-3]$/.test(k); if ((!seat && inside(m)) || !inRoom(m)) m.blocked = !seat && inside(m) ? "inside a piece" : "outside the walls"; }
  const map = { id, solids: boxes.filter((x) => x.solid || x.wall), name: P.name ?? def?.name ?? id, indoor: !!P.indoor, town, pieces, marks, camSide: "-y", text: mapText(id, P, pieces, marks) };
  // how things act here (behave.mjs): what each piece is for, coming and going with real times, states, what can't be done
  map.behave = behaveText(map, P); map.text = `${map.text}\n${map.behave}`;
  return map;
}
/** the top-down text map (back wall / buildings at the top, the camera side at the bottom) + the piece and mark lists */
function mapText(id, P, pieces, marks) {
  const ms = Object.entries(marks).filter(([, m]) => !m.blocked), pts = [...pieces.map((p) => p.at), ...ms.map(([, m]) => m.at)];
  if (!pts.length) return `PLACE ${id}: no pieces`;
  // a town: only the part where its marks are (around the house front and the cul-de-sac)
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
  const W = 46, H = 18, grid = Array.from({ length: H }, () => Array(W).fill("."));
  const put = (at, ch) => { const c = Math.round(((at[0] - x0) / Math.max(1, x1 - x0)) * (W - 1)), r = Math.round(((y1 - at[1]) / Math.max(1, y1 - y0)) * (H - 1)); if (r >= 0 && r < H && c >= 0 && c < W && grid[r][c] === ".") grid[r][c] = ch; };
  pieces.forEach((p, k) => put(p.at, String.fromCharCode(65 + (k % 26))));
  for (const [k, m] of ms) if (!/:(front|back|left|right|[a-d1-3])$/.test(k)) put(m.at, "o");
  const legend = pieces.map((p, k) => `${String.fromCharCode(65 + (k % 26))} ${p.id}${p.alias ? ` (${p.alias})` : ""} at (${p.at.join(", ")}) ${p.size[0]}x${p.size[1]}, ${p.size[2]} tall`).join("\n");
  const spots = ms.filter(([k]) => !/:/.test(k)).map(([k, m]) => `${k} (${m.at[0]}, ${m.at[1]}): ${m.what}${m.vehicle ? " (THE ROAD: vehicles only, never a person)" : ""}`).join("\n");
  const side = ms.filter(([k]) => /:/.test(k) && !/^[a-z_]+:/.test(k.replace(/#\d+/, "")) === false).map(([k]) => k);
  const blocked = Object.entries(marks).filter(([, m]) => m.blocked).map(([k, m]) => `${k} (${m.blocked})`);
  return [`PLACE ${id} (${P.name ?? id}${P.indoor ? ", a room" : ""}): the back at the top, the camera side at the bottom; x right, y up (away from the camera)`,
    grid.map((r) => r.join("")).join("\n"), `PIECES:\n${legend || "none"}`, `MARKS (people, animals and things stand ONLY on these):\n${spots}`,
    `PIECE MARKS: <piece>:front|back|left|right for every piece${pieces.some((p) => SEATS.has(p.kind)) ? "; seats <table>:a|b|c|d" : ""}${pieces.some((p) => LONG.has(p.kind)) ? "; <sofa|bed|bench>:1|2|3" : ""}. Open: ${side.slice(0, 60).join(", ")}`,
    blocked.length ? `BLOCKED MARKS (never use): ${blocked.join(", ")}` : ""].filter(Boolean).join("\n");
}
if (process.argv[1]?.endsWith("placeMap.mjs")) for (const id of process.argv.slice(2)) { const m = placeMap(id); console.log(m ? m.text : `${id}: no place`); console.log(""); }
