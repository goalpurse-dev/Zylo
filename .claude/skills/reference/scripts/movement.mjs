// /reference MOVEMENT (owner 2026-11-29: "read movement, not only stills"). For every shot of the reference video:
//   1. MEASURED (free, movement_measure.py): the camera's move (push-in / pull-out / pan / tilt / shake / locked), its speed
//      and ease; what moves in the frame (start, stop, eases or snaps, where, which way) and the word it lands on
//   2. SEEN (AI, cheap): a strip of four frames per shot (start, two middle, end), SIX shots per image, so the AI sees the
//      movement for less than one still a shot: each person's moves (walk, run, turn, sit down, reach, hug, fall, gesture
//      ...) and face change, each thing's move (drive, fall, open, appear, grow, fly ...), the camera
//   3. JOINED (code): the AI's frame span refined by the measured start / stop / ease, the spoken word each move lands on
//   -> references/<id>/movements.json (next to the beat cards) + movement_sheet.jpg (the strip per shot, the moves under it)
//   4. REUSABLE MOVES (code + free tests): a move seen in 3+ shots (over every video learned so far) becomes a move the
//      planner can pick, our poses + its timing (when it starts, eases or snaps), tested on our characters (a 4-frame
//      strip on the laptop GPU: the framing gate passes and the body visibly moves) -> learned/moves.json
// Kid-safe and generic: roles ("a kid", "a man in a suit"), never a creator's character, name or plot.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ENGINE = "C:/Users/Public/Zylo-threejs", TJ = `${ENGINE}/reference/blocky-worlds/threejs`, HERE = path.dirname(fileURLToPath(import.meta.url));
const FONT = "C\\:/Users/Public/Zylo-threejs/scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf";
const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28, ...opts });
const imp = (rel) => import(pathToFileURL(`${ENGINE}/${rel}`).href);

export const VERBS = ["walk", "run", "turn", "sit_down", "stand_up", "reach", "grab", "hug", "fall", "jump", "point", "wave", "gesture", "nod", "shake_head", "lean_in", "step_back", "flinch", "crouch", "look_up", "look_down", "look_around", "cover_face", "hands_on_head", "carry", "push", "pull", "eat", "cry", "laugh", "shrug", "freeze", "still"];
export const DIRS = ["none", "left", "right", "toward_camera", "away", "up", "down", "turn_to_camera", "turn_away"];
export const FACES = ["neutral", "happy", "big_smile", "shocked", "scared", "terrified", "sad", "crying", "angry", "smug", "suspicious", "sleepy", "dizzy", "thinking", "worried"];
export const THING_MOVES = ["drive", "stop", "fall", "open", "close", "appear", "disappear", "grow", "shrink", "fly", "spin", "roll", "bounce", "poof", "change_colour", "number_changes", "none"];
export const CAM_MOVES = ["locked", "push_in", "pull_out", "pan_left", "pan_right", "tilt_up", "tilt_down", "follow", "shake", "orbit", "whip"];
// OUR POSES for a seen verb (the engine's move tables; cast.js / acting_v2.py pose names), and how far the body travels
export const VERB_POSES = {
  walk: { poses: ["stand", "walk", "walk"], travel: 0.3 }, run: { poses: ["stand", "run", "run"], travel: 0.5 }, turn: { poses: ["stand", "look_back", "stand"] },
  sit_down: { poses: ["stand", "sit", "sit"] }, stand_up: { poses: ["sit", "stand", "stand"] }, reach: { poses: ["stand", "reach", "reach_up"] }, grab: { poses: ["stand", "reach", "catch"] },
  hug: { poses: ["stand", "hug", "hug"] }, fall: { poses: ["stand", "stumble", "fall"] }, jump: { poses: ["crouch2", "jump", "stand"] }, point: { poses: ["stand", "point", "point"] },
  wave: { poses: ["stand", "wave", "wave2"] }, gesture: { poses: ["talk", "point", "talk"] }, lean_in: { poses: ["stand", "lean_in", "lean_in"] }, step_back: { poses: ["stand", "back_away", "back_away"] },
  flinch: { poses: ["stand", "flinch", "flinch"] }, crouch: { poses: ["stand", "crouch2", "crouch2"] }, look_up: { poses: ["stand", "look_up", "look_up"] }, look_around: { poses: ["stand", "look_back", "peek_side"] },
  cover_face: { poses: ["stand", "cover_eyes", "cover_eyes"] }, hands_on_head: { poses: ["stand", "hands_head", "hands_head"] }, carry: { poses: ["hold_box", "hold_box", "hold_box"], travel: 0.25 },
  push: { poses: ["stand", "lean_in", "press"] }, pull: { poses: ["stand", "back_away", "back_away"] }, cry: { poses: ["stand", "cover_eyes", "cover_eyes"] }, shrug: { poses: ["stand", "hands_head", "stand"] },
  freeze: { poses: ["stand", "freeze", "freeze"] }, nod: { poses: ["stand", "head_tilt", "stand"] }, shake_head: { poses: ["stand", "head_tilt", "stand"] }, look_down: { poses: ["stand", "head_tilt", "head_tilt"] },
};

// ------------------------------------------------------------------------- the strips (free)
/** four frames per shot (start, 1/3, 2/3, end), 120x213 each, labelled; six shots per AI image */
export function strips(video, OUT, M) {
  const D = `${OUT}/move_strips`; fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
  const at = (s) => [s.t0 + Math.min(0.08, s.len * 0.1), s.t0 + s.len / 3, s.t0 + (2 * s.len) / 3, s.t1 - Math.min(0.08, s.len * 0.1)];
  for (const s of M.shots) {
    const n = String(s.n).padStart(3, "0");
    at(s).forEach((t, k) => sh("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(3), "-i", video, "-frames:v", "1", "-vf", "scale=120:213:force_original_aspect_ratio=decrease,pad=120:213:(ow-iw)/2:(oh-ih)/2", `${D}/s${n}_${k + 1}.png`]));
    sh("ffmpeg", ["-v", "error", "-y", ...[1, 2, 3, 4].flatMap((k) => ["-i", `${D}/s${n}_${k}.png`]), "-filter_complex", `[0][1][2][3]hstack=4,pad=iw:ih+22:0:22:black,drawtext=fontfile='${FONT}':text='shot ${s.n}  (${s.len.toFixed(1)} s)':x=6:y=3:fontsize=15:fontcolor=yellow`, `${D}/strip_${n}.png`]);
  }
  const groups = []; for (let i = 0; i < M.shots.length; i += 6) groups.push(M.shots.slice(i, i + 6));
  groups.forEach((g, i) => sh("ffmpeg", ["-v", "error", "-y", ...g.flatMap((s) => ["-i", `${D}/strip_${String(s.n).padStart(3, "0")}.png`]), "-filter_complex", g.length > 1 ? `${g.map((_, k) => `[${k}]`).join("")}vstack=${g.length}` : "null", "-q:v", "4", `${D}/batch_${String(i + 1).padStart(2, "0")}.jpg`]));
  return { dir: D, groups, at };
}

// ------------------------------------------------------------------------- the AI look on the strips
const S = { type: "string" }, A = (items) => ({ type: "array", items }), E = (v) => ({ type: "string", enum: v }), F14 = { type: "integer", enum: [1, 2, 3, 4] };
const SCHEMA = { type: "object", additionalProperties: false, required: ["shots"], properties: { shots: A({ type: "object", additionalProperties: false, required: ["n", "subject", "note", "people", "things", "camera"], properties: {
  n: { type: "integer" }, subject: E(["person", "thing", "place", "none"]), note: S,
  people: A({ type: "object", additionalProperties: false, required: ["who", "moves", "face_from", "face_to"], properties: { who: S,
    moves: A({ type: "object", additionalProperties: false, required: ["verb", "dir", "from_frame", "to_frame", "speed", "feel"], properties: { verb: E(VERBS), dir: E(DIRS), from_frame: F14, to_frame: F14, speed: E(["slow", "normal", "fast"]), feel: E(["eases", "snaps"]) } }),
    face_from: E(FACES), face_to: E(FACES) } }),
  things: A({ type: "object", additionalProperties: false, required: ["what", "move", "from_frame", "to_frame", "speed"], properties: { what: S, move: E(THING_MOVES), from_frame: F14, to_frame: F14, speed: E(["slow", "normal", "fast"]) } }),
  camera: { type: "object", additionalProperties: false, required: ["move", "speed", "feel"], properties: { move: E(CAM_MOVES), speed: E(["slow", "normal", "fast"]), feel: E(["eases", "snaps", "steady"]) } } } }) } };
const SYS = `You read MOVEMENT in a short vertical story video for a blocky 3D kids' story engine. Each image row is ONE shot: four frames left to right (1 = the start, 2 and 3 = the middle, 4 = the end), its number on top. Compare the four frames to see what moves. For each shot: every person (who = a generic role: "the kid", "a man in a suit", "a woman", never a name) with each move they make (verb, direction, the first and last frame it shows in, speed, eases = smooth / snaps = sudden) and their face at frame 1 and frame 4; every thing that moves (a generic noun; drive, fall, open, appear, grow, fly ...); the camera. A person who does not move: verb still. Only what the frames show. Kid-safe words.
SUBJECT FIRST (owner 2026-11-29): subject = what the shot is ABOUT. When a THING fills the frame or leads it (giant slippers stomping, a door shaking, a clock, a burger, a sign), the subject is "thing": put it in things with its move, and never invent a person walking for it. A body part alone (feet, hands) belongs to its person ("the kid's feet"). note = ONE short sentence of what happens in the shot (always, even for a still shot: "a close-up of a giant fluffy slipper stomping on the floor"). The measured numbers (free, from the video itself) are hints: trust them for the camera.`;

export async function lookStrips({ OUT, M, MM, video, client, costOf, capLeft, say }) {
  const { groups, dir, at } = strips(video, OUT, M);
  const seen = J(`${OUT}/movements_seen.json`, { batches: {} }); let usd = 0;
  for (const [i, g] of groups.entries()) {
    const key = String(i + 1); if (seen.batches[key]) continue;
    if (capLeft() < 0.02) { say(`movement: batch ${key} skipped (cap)`); continue; }
    const hints = g.map((s) => { const m = MM.byN[s.n]; return `shot ${s.n} (${s.len.toFixed(1)} s, words: "${(s.line ?? "").slice(0, 80)}"): camera measured ${m?.camera?.move ?? "?"} (speed ${m?.camera?.speed ?? "?"}, ${m?.camera?.ease ?? "?"}); movement in frame: ${(m?.events ?? []).map((e) => `${e.where} ${e.eases}${e.travels !== "none" ? ` travelling ${e.travels}` : ""} ${(e.start - s.t0).toFixed(1)}-${(e.stop - s.t0).toFixed(1)} s`).join("; ") || "little"}`; }).join("\n");
    const img = fs.readFileSync(`${dir}/batch_${key.padStart(2, "0")}.jpg`).toString("base64");
    try {
      const r = await client.messages.create({ model: "claude-sonnet-5-5", max_tokens: 4000, system: SYS, output_config: { format: { type: "json_schema", schema: SCHEMA } },
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: img } }, { type: "text", text: `${g.length} shots (rows top to bottom: ${g.map((s) => s.n).join(", ")}).\nMEASURED:\n${hints}` }] }] });
      const u = costOf(r.usage); usd += u;
      const data = JSON.parse(r.content.find((b) => b.type === "text")?.text ?? "{}");
      seen.batches[key] = { shots: data.shots ?? [], usd: u, usage: r.usage };
      fs.writeFileSync(`${OUT}/movements_seen.json`, JSON.stringify(seen, null, 1));
      say(`movement: batch ${key}/${groups.length} (${g.length} shots) $${u.toFixed(4)}`);
    } catch (e) { say(`movement: batch ${key} failed (${String(e.message).slice(0, 100)})`); }
  }
  return { usd, seen, at };
}

// ------------------------------------------------------------------------- joined: times, eases, words
export function join({ OUT, M, MM, at }) {
  const seen = J(`${OUT}/movements_seen.json`, { batches: {} }), W = J(`${OUT}/words.json`, []);
  const byN = Object.fromEntries(Object.values(seen.batches).flatMap((b) => b.shots).map((s) => [s.n, s]));
  const wordAt = (t) => { if (!W.length) return null; const k = W.reduce((b, w) => (Math.abs(w.start - t) < Math.abs(b.start - t) ? w : b), W[0]); return { w: k.w, t: +k.start.toFixed(2), off: +(t - k.start).toFixed(2) }; };
  const list = M.shots.map((s) => {
    const T = at(s), m = MM.byN[s.n] ?? {}, a = byN[s.n] ?? { people: [], things: [], camera: null }, evs = m.events ?? [];
    // a seen move's span (its frames) refined by the measured event that overlaps it: its start, stop and ease
    const refine = (f0, f1) => { const t0 = T[f0 - 1], t1 = T[Math.max(f0, f1) - 1] + (f1 === f0 ? s.len / 3 : 0); const e = evs.find((x) => x.stop >= t0 - 0.1 && x.start <= t1 + 0.1); return e ? { start: e.start, stop: e.stop, eases: e.eases, measured: true } : { start: +t0.toFixed(2), stop: +Math.min(s.t1, t1).toFixed(2), eases: null, measured: false }; };
    const people = (a.people ?? []).map((p) => ({ who: p.who, face: p.face_from === p.face_to ? p.face_from : `${p.face_from} -> ${p.face_to}`,
      moves: (p.moves ?? []).filter((x) => x.verb !== "still").map((x) => { const r = refine(x.from_frame, x.to_frame); return { verb: x.verb, dir: x.dir, speed: x.speed, feel: r.eases ?? x.feel, start: r.start, stop: r.stop, at: +((r.start - s.t0) / s.len).toFixed(2), len: +((r.stop - r.start) / s.len).toFixed(2), word: wordAt(r.start), measured: r.measured }; }) }));
    const things = (a.things ?? []).filter((x) => x.move !== "none").map((x) => { const r = refine(x.from_frame, x.to_frame); return { what: x.what, move: x.move, speed: x.speed, start: r.start, stop: r.stop, at: +((r.start - s.t0) / s.len).toFixed(2), word: wordAt(r.start) }; });
    // the camera: the measured move wins (free, from the pixels), the AI's when the measure is locked but it saw a follow / orbit
    const mc = m.camera ?? {}, ac = a.camera ?? {}, cam = mc.move && mc.move !== "locked" ? mc.move : ["follow", "orbit", "whip", "shake"].includes(ac.move) ? ac.move : mc.move ?? ac.move ?? "locked";
    return { n: s.n, t0: s.t0, t1: s.t1, len: s.len, line: s.line ?? "", subject: a.subject ?? null, note: a.note ?? "", camera: { move: cam, speed: mc.speed ?? null, ease: mc.ease ?? ac.feel ?? null, seen: ac.move ?? null, measured: mc.move ?? null, cut_on_word: m.cut_word ?? null }, people, things };
  });
  fs.writeFileSync(`${OUT}/movements.json`, JSON.stringify({ video: M.video, shots: list }, null, 1));
  return list;
}

// ------------------------------------------------------------------------- the sheet: the strip per shot, the moves under it
const clean = (t) => String(t).replace(/[:\\',]/g, " ").replace(/->/g, "to").replace(/\s+/g, " ").trim();
export function sheet({ OUT, list }) {
  const D = `${OUT}/move_strips`, T = `${OUT}/move_tiles`; fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
  for (const s of list) {
    const n = String(s.n).padStart(3, "0"), lines = [];
    lines.push(`CAM ${s.camera.move.replace("_", " ")}${s.camera.speed != null && s.camera.move !== "locked" ? ` (${s.camera.ease ?? ""})` : ""}`);
    for (const p of s.people) { const mv = p.moves.map((m) => `${m.verb.replace("_", " ")}${m.dir !== "none" ? ` ${m.dir.replace(/_/g, " ")}` : ""} ${m.feel} @${Math.round(m.at * 100)}%${m.word ? ` on ${clean(m.word.w)}` : ""}`).join(" + "); lines.push(`${clean(p.who).slice(0, 26)}: ${mv || "still"} | ${p.face}`); }
    for (const t of s.things) lines.push(`${clean(t.what).slice(0, 16)}: ${t.move} @${Math.round(t.at * 100)}%${t.word ? ` on ${clean(t.word.w)}` : ""}`);
    if (s.note && lines.length < 5) lines.push(`(${s.subject ?? "?"}) ${clean(s.note)}`);
    const txt = lines.slice(0, 5).map((l) => clean(l).slice(0, 66)).join("\n");
    fs.writeFileSync(`${T}/${n}.txt`, txt);
    sh("ffmpeg", ["-v", "error", "-y", "-i", `${D}/strip_${n}.png`, "-vf", `pad=iw:ih+96:0:0:0x111111,drawtext=fontfile='${FONT}':expansion=none:textfile=${n}.txt:x=6:y=241:fontsize=12:fontcolor=white:line_spacing=4`, `${n}.png`], { cwd: T });
  }
  const files = fs.readdirSync(T).filter((f) => /^\d+\.png$/.test(f)).sort();
  sh("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", "%03d.png", "-vf", `tile=3x${Math.ceil(files.length / 3)}:padding=4:color=black`, "-frames:v", "1", "-q:v", "5", "../movement_sheet.jpg"], { cwd: T });
  return `${OUT}/movement_sheet.jpg`;
}

// ------------------------------------------------------------------------- reusable moves (code) + their test on our characters
/** a move seen in 3+ shots (over every video learned so far) -> learned/moves.json, tested */
export async function reusable({ OUT, ID, list, say }) {
  const F = `${TJ}/learned/moves.json`, all = J(F, { moves: {}, camera: {} });
  const key = (m) => `${m.verb}${m.dir && !["none", "left", "right"].includes(m.dir) ? `_${m.dir}` : ""}_${m.feel === "snaps" ? "snap" : "ease"}`;
  const seenNow = {};
  for (const s of list) for (const p of s.people) for (const m of p.moves) {
    if (!VERB_POSES[m.verb]) continue;
    const k = key(m), e = (seenNow[k] ??= { verb: m.verb, dir: m.dir, feel: m.feel, n: 0, at: [], len: [], speed: {}, faces: {}, words: [] });
    e.n++; e.at.push(m.at); e.len.push(m.len); e.speed[m.speed] = (e.speed[m.speed] ?? 0) + 1; e.faces[p.face] = (e.faces[p.face] ?? 0) + 1; if (m.word) e.words.push(m.word.w);
  }
  const camNow = {}; for (const s of list) { const c = s.camera; if (!c.move || c.move === "locked") continue; const k = `${c.move}_${c.ease ?? "steady"}`; const e = (camNow[k] ??= { move: c.move, ease: c.ease, n: 0, speed: [] }); e.n++; if (c.speed != null) e.speed.push(c.speed); }
  const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
  const added = [];
  for (const [k, e] of Object.entries(seenNow)) {
    const cur = all.moves[k] ?? { verb: e.verb, dir: e.dir, feel: e.feel, shots: 0, videos: [] };
    cur.shots = (cur.videos.includes(ID) ? cur.shots - (cur.byVideo?.[ID] ?? 0) : cur.shots) + e.n; cur.byVideo = { ...(cur.byVideo ?? {}), [ID]: e.n }; if (!cur.videos.includes(ID)) cur.videos.push(ID);
    cur.at = +(med(e.at) ?? 0).toFixed(2); cur.len = +(med(e.len) ?? 0.5).toFixed(2); cur.speed = Object.entries(e.speed).sort((a, b) => b[1] - a[1])[0][0];
    cur.face = Object.entries(e.faces).sort((a, b) => b[1] - a[1])[0][0]; cur.words = [...new Set([...(cur.words ?? []), ...e.words.map((w) => String(w).toLowerCase().replace(/[^a-z]/g, ""))])].filter(Boolean).slice(0, 12);
    const V = VERB_POSES[e.verb]; cur.poses = V.poses; cur.travel = V.travel ?? 0; cur.timing = { at: Math.min(0.6, cur.at), split: Math.max(0.15, Math.min(0.6, cur.len * 0.5 || 0.35)), snap: e.feel === "snaps" };
    all.moves[k] = cur;
  }
  for (const [k, e] of Object.entries(camNow)) { const cur = all.camera[k] ?? { move: e.move, ease: e.ease, shots: 0, videos: [] }; cur.shots = (cur.videos.includes(ID) ? cur.shots - (cur.byVideo?.[ID] ?? 0) : cur.shots) + e.n; cur.byVideo = { ...(cur.byVideo ?? {}), [ID]: e.n }; if (!cur.videos.includes(ID)) cur.videos.push(ID); cur.speed = med(e.speed); all.camera[k] = cur; }
  // the test on our characters (free): each move seen in 3+ shots and not tested yet, on the narrator + an adult
  // (a move whose test broke on the render, not on the move, is tested again)
  const toTest = Object.entries(all.moves).filter(([, m]) => m.shots >= 3 && m.status !== "tested" && (m.status !== "failed" || /render failed/.test(m.test?.why ?? "")));
  if (toTest.length) {
    const res = await testMoves(toTest, `${OUT}/move_tests`);
    for (const [k] of toTest) { const r = res[k]; all.moves[k].status = r?.ok ? "tested" : "failed"; all.moves[k].test = r ?? { ok: false, why: "no result" }; if (r?.ok) all.moves[k].firstVideo ??= ID; }
  }
  // the moves THIS video added (kept after their test), also on a later re-run of the same video
  for (const [k, m] of Object.entries(all.moves)) { if (m.status === "tested" && !m.firstVideo) m.firstVideo = m.videos?.[0] ?? ID; if (m.status === "tested" && m.firstVideo === ID) added.push(k); }
  fs.mkdirSync(path.dirname(F), { recursive: true }); fs.writeFileSync(F, JSON.stringify(all, null, 1));
  say(`movement: ${Object.keys(seenNow).length} kinds of move in this video; ${added.length} new reusable move(s) tested and kept${toTest.length - added.length ? `, ${toTest.length - added.length} failed their test` : ""}`);
  return { added, all, tested: toTest.map(([k]) => k) };
}
/** each move on "me" and "dad": 4 frames across a 1.6 s shot; it passes when the gate passes at the middle frames and the body visibly moves */
async function testMoves(items, dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const C2 = "/reference/blocky-worlds/threejs/cast2", out = {};
  const cam = { loc: [2.6, -8.5, 2.4], tgt: [0, 0, 1.7], lens: 30, move: "locked" };
  const shots = [], gate = [];
  items.forEach(([k, m], i) => {
    for (const [j, who] of ["me", "dad"].entries()) {
      const t0 = (i * 2 + j) * 1.6;
      shots.push({ t0, t1: t0 + 1.6, size: "medium", light: "lit", cam, actors: [{ id: who, asset: who, at: [0, 0, 0], rot: 20, clips: [[0, "move", { poses: m.poses, dur: 1.6, travel: m.travel ?? 0, ...(m.timing ?? {}) }]], faces: [[0, m.face && !m.face.includes("->") && m.face !== "neutral" ? m.face : "neutral"]], gestures: [] }], props: [], things: [], monsters: [] });
      for (const f of [0.08, 0.55, 0.95, 1.5]) gate.push({ t: t0 + f, meta: { subjects: [who], size: "medium", cam: "movetest" }, k, who, f });
    }
  });
  const job = { width: 360, height: 640, fps: 30, duration: shots.length * 1.6, assets: { me: { glb: `${C2}/me.glb`, meta: `${C2}/me.json` }, dad: { glb: `${C2}/dad.glb`, meta: `${C2}/dad.json` } }, things: {}, recipes: {}, monsters: {}, set: { kind: "place", payload: "/reference/blocky-worlds/threejs/v2places/playground.json", time: "day", states: {}, texts: {} }, shots, words: [], captions: false };
  fs.writeFileSync(`${dir}/job.json`, JSON.stringify(job)); fs.writeFileSync(`${dir}/gate.json`, JSON.stringify(gate.map(({ t, meta }) => ({ t, meta }))));
  const r = sh("node", [`${ENGINE}/scripts/threejsEngine/port/gateStills.mjs`, dir], { cwd: ENGINE });
  if (r.status) { for (const [k] of items) out[k] = { ok: false, why: `render failed: ${(r.stderr || r.stdout).slice(-120)}` }; return out; }
  const G = J(`${dir}/gate_out.json`, []);
  const grey = (png) => { const x = sh("ffmpeg", ["-v", "error", "-i", png, "-vf", "scale=36:64,format=gray", "-f", "rawvideo", "-"], { encoding: "buffer" }); return x.stdout; };
  for (const [k] of items) {
    const rows = gate.map((g, i) => ({ ...g, ...G[i] })).filter((g) => g.k === k), why = [];
    for (const who of ["me", "dad"]) {
      const R = rows.filter((g) => g.who === who), mid = R.filter((g) => g.f > 0.3 && g.f < 1.2);
      const bad = mid.flatMap((g) => g.fails ?? []); if (bad.length) why.push(`${who}: ${bad[0]}`);
      const a = grey(R[0].png), b = grey(R.at(-1).png); let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); d /= a.length;
      if (d < 1.2) why.push(`${who}: the body barely moves (${d.toFixed(1)})`);
    }
    // the test strip (me then dad, 4 frames each)
    const pngs = rows.map((g) => g.png);
    sh("ffmpeg", ["-v", "error", "-y", ...pngs.flatMap((p) => ["-i", p]), "-filter_complex", `${pngs.map((_, i) => `[${i}]scale=90:160[v${i}]`).join(";")};${pngs.map((_, i) => `[v${i}]`).join("")}hstack=${pngs.length}`, `${dir}/${k}.jpg`]);
    out[k] = { ok: !why.length, why: why.join("; ") || null, strip: `${dir}/${k}.jpg` };
  }
  return out;
}
/** the sheet of the reusable moves this video added (their test strips, the name under each) */
export function movesSheet(OUT, keys, all) {
  const T = `${OUT}/moves_added_tiles`; fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
  const ok = keys.filter((k) => all.moves[k]?.test?.strip && fs.existsSync(all.moves[k].test.strip));
  ok.forEach((k, i) => { const n = String(i + 1).padStart(3, "0"); fs.writeFileSync(`${T}/${n}.txt`, clean(`${k}  (${all.moves[k].shots} shots, starts at ${Math.round(all.moves[k].at * 100)}%)`)); sh("ffmpeg", ["-v", "error", "-y", "-i", all.moves[k].test.strip, "-vf", `pad=iw:ih+26:0:0:black,drawtext=fontfile='${FONT}':expansion=none:textfile=${n}.txt:x=6:y=166:fontsize=13:fontcolor=yellow`, `${n}.png`], { cwd: T }); });
  if (!ok.length) return null;
  sh("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", "%03d.png", "-vf", `tile=1x${ok.length}:padding=3:color=black`, "-frames:v", "1", "../moves_added_sheet.jpg"], { cwd: T });
  return `${OUT}/moves_added_sheet.jpg`;
}
