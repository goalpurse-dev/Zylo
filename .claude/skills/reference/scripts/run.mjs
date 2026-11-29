// /reference <video>: learn from ONE reference video, grow our owner-only In This Town library (see ../SKILL.md).
// MEASURE (free) -> LOOK (one Sonnet vision call) -> COMPARE (free) -> BUILD (at most one Sonnet call, <= 6 items, each
// tested with stills on the laptop GPU) -> RULEBOOK (free) -> REPORT. Caps: $0.30 and 20 minutes per video.
//   node run.mjs <video> [--step measure|look|compare|build|rulebook|report] [--max 6]
import fs from "node:fs";
import path from "node:path";
import { spawnSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ENGINE = "C:/Users/Public/Zylo-threejs", TJ = `${ENGINE}/reference/blocky-worlds/threejs`, HERE = path.dirname(fileURLToPath(import.meta.url));
const CAP_USD = 0.50, CAP_MIN = 30, MAX_ITEMS = Number(argOf("max", 6));
const video = path.resolve(process.argv[2] ?? ""), STEP = argOf("step", null);
if (!process.argv[2] || !fs.existsSync(video)) { console.error(`no video: ${process.argv[2] ?? "(none)"}`); process.exit(2); }
const ID = path.basename(video).replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "_").slice(0, 60);
const OUT = `${TJ}/references/${ID}`; fs.mkdirSync(OUT, { recursive: true });
const STATE = `${OUT}/state.json`, st = J(STATE, { cost: 0, startedAt: Date.now(), stages: {} });
// the 20 minutes count from the start of a full run (a measure made earlier does not use them up); the cost adds up
if (!STEP) st.startedAt = Date.now();
const env = { ...process.env, ...Object.fromEntries(fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/).map((l) => l.match(/^\s*(ANTHROPIC_API_KEY)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")])) };
delete env.THREEJS_POD;
const imp = (rel) => import(pathToFileURL(`${ENGINE}/${rel}`).href);
function argOf(k, d) { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; }
function J(f, d = null) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } }
const save = () => fs.writeFileSync(STATE, JSON.stringify(st, null, 1));
const minutes = () => (Date.now() - st.startedAt) / 60000;
const capped = (need = 0) => st.cost + need > CAP_USD || minutes() > CAP_MIN;
const say = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}`; console.log(l); fs.appendFileSync(`${OUT}/run.log`, l + "\n"); };
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28, ...opts });
const PRICE = { "claude-sonnet-5-5": { input: 2.0, output: 10.0 } };   // USD per 1M tokens (the engine's llm.js list prices)
const costOf = (u, m = "claude-sonnet-5-5") => ((u?.input_tokens ?? 0) * PRICE[m].input + (u?.output_tokens ?? 0) * PRICE[m].output) / 1e6;

// ------------------------------------------------------------------------------------------- 1. MEASURE (free)
async function measure() {
  const dur = Number(sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]).stdout.trim()) || 0;
  const sc = sh("ffmpeg", ["-hide_banner", "-i", video, "-vf", "select='gt(scene,0.2)',showinfo", "-an", "-f", "null", "-"]).stderr;
  let cuts = [...sc.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1])).filter((t) => t > 0.2 && t < dur - 0.2);
  cuts = cuts.filter((t, i) => i === 0 || t - cuts[i - 1] > 0.4);   // (a 0.2 scene threshold: these blocky videos cut every 1-2 s; 0.32 missed most cuts)
  const bounds = [0, ...cuts, dur], shots = bounds.slice(1).map((b, i) => ({ n: i + 1, t0: +bounds[i].toFixed(2), t1: +b.toFixed(2), len: +(b - bounds[i]).toFixed(2) }));
  // the words (local faster-whisper) and the silences (ffmpeg)
  sh("ffmpeg", ["-v", "error", "-y", "-i", video, "-ac", "1", "-ar", "16000", `${OUT}/audio.wav`]);
  const tr = sh("python", [`${HERE}/transcribe.py`, `${OUT}/audio.wav`, `${OUT}/words.json`]);
  const words = J(`${OUT}/words.json`, []);
  const si = sh("ffmpeg", ["-hide_banner", "-i", `${OUT}/audio.wav`, "-af", "silencedetect=noise=-35dB:d=0.35", "-f", "null", "-"]).stderr;
  const sil = []; let s0 = null; for (const l of si.split("\n")) { const a = l.match(/silence_start: ([\d.]+)/), b = l.match(/silence_end: ([\d.]+)/); if (a) s0 = Number(a[1]); if (b && s0 != null) { sil.push([s0, Number(b[1])]); s0 = null; } }
  const speech = words.length ? words.at(-1).end - words[0].start : 0;
  for (const s of shots) s.line = words.filter((w) => w.start >= s.t0 - 0.05 && w.start < s.t1).map((w) => w.w).join(" ");
  // one frame per shot (at most 36 on the sheet), the spoken line under each
  const pick = shots.length <= 36 ? shots : Array.from({ length: 36 }, (_, k) => shots[Math.round((k * (shots.length - 1)) / 35)]);
  const T = `${OUT}/tiles`; fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T);
  pick.forEach((s, k) => {
    const name = String(k + 1).padStart(3, "0"), txt = wrap(`${s.n}. ${s.line || "(no words)"}`, 26, 3);
    fs.writeFileSync(`${T}/${name}.txt`, txt);
    sh("ffmpeg", ["-v", "error", "-y", "-ss", String((s.t0 + s.t1) / 2), "-i", video, "-frames:v", "1", "-vf", `scale=180:320:force_original_aspect_ratio=decrease,pad=180:320:(ow-iw)/2:(oh-ih)/2,pad=180:384:0:0:black,drawtext=fontfile=../../../../../../scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:textfile=${name}.txt:x=4:y=326:fontsize=11:fontcolor=white:line_spacing=2`, `${name}.png`], { cwd: T });
  });
  const n = fs.readdirSync(T).filter((f) => f.endsWith(".png")).length;
  if (n) sh("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", "%03d.png", "-vf", `tile=6x${Math.ceil(n / 6)}:padding=3:color=black`, "-frames:v", "1", "-q:v", "4", "../sheet.jpg"], { cwd: T });
  const lens = shots.map((s) => s.len).sort((a, b) => a - b), med = lens[Math.floor(lens.length / 2)] ?? 0;
  const numbers = { duration: +dur.toFixed(2), shots: shots.length, medianShot: +med.toFixed(2), meanShot: +(dur / Math.max(1, shots.length)).toFixed(2), firstCut: shots[0]?.len ?? 0, cutsPer10s: +((10 * Math.max(0, shots.length - 1)) / Math.max(1, dur)).toFixed(2),
    words: words.length, wordsPerSec: speech > 0 ? +(words.length / speech).toFixed(2) : 0, silences: sil.length, silenceSec: +sil.reduce((a, [x, y]) => a + (y - x), 0).toFixed(2), longestSilence: +Math.max(0, ...sil.map(([x, y]) => y - x)).toFixed(2), sheetTiles: n };
  fs.writeFileSync(`${OUT}/measure.json`, JSON.stringify({ video: path.basename(video), numbers, shots, silences: sil, transcribe: tr.stdout.trim() }, null, 1));
  say(`measure: ${numbers.shots} shots (median ${numbers.medianShot} s), ${numbers.wordsPerSec} words/s, ${numbers.silences} silences (${numbers.silenceSec} s), sheet ${n} tiles`);
}
function wrap(t, w, maxL) { const out = []; let cur = ""; for (const word of String(t).replace(/[%:\\']/g, " ").split(/\s+/)) { if ((cur + " " + word).trim().length > w) { out.push(cur.trim()); cur = word; } else cur += " " + word; } if (cur.trim()) out.push(cur.trim()); return out.slice(0, maxL).join("\n"); }

// the kinds of line (the engine's show-patterns, port/showPatterns.mjs)
const SP = await imp("scripts/threejsEngine/port/showPatterns.mjs"), KINDS_ENUM = SP.LINE_KINDS.map(([k]) => k);
// ------------------------------------------------------------------------------------------- 2. LOOK (one AI call)
async function look() {
  if (J(`${OUT}/look.json`)) return say("look: already done (one call per video)");
  if (st.cost + 0.12 > 0.30) return say("look: skipped (cap)");
  const M = J(`${OUT}/measure.json`), img = fs.readFileSync(`${OUT}/sheet.jpg`).toString("base64");
  const req = createRequire(`${ENGINE}/scripts/threejsEngine/package.json`), Anthropic = req("@anthropic-ai/sdk").default ?? req("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const S = { type: "string" }, A = (items) => ({ type: "array", items });
  const schema = { type: "object", additionalProperties: false, required: ["shots", "places", "things", "moments", "kid_safe"], properties: {
    kid_safe: { type: "boolean" },
    shots: A({ type: "object", additionalProperties: false, required: ["n", "line_kind", "size", "camera", "move", "place", "who", "what", "doing", "light", "effect"], properties: { n: { type: "integer" }, line_kind: { type: "string", enum: [...KINDS_ENUM, "other"] }, size: { type: "string", enum: ["aerial", "wide", "medium", "two", "close", "insert", "over_shoulder", "low", "pov"] }, camera: S, move: { type: "string", enum: ["locked", "push_in", "pull_out", "pan", "track", "orbit", "handheld", "tilt", "follow"] }, place: S, who: A(S), what: A(S), doing: S, light: S, effect: S } }),
    places: A({ type: "object", additionalProperties: false, required: ["name", "kind", "looks"], properties: { name: S, kind: { type: "string", enum: ["town_street", "room", "outdoor", "transport", "other"] }, looks: S } }),
    things: A({ type: "object", additionalProperties: false, required: ["name", "category", "size", "moves", "looks"], properties: { name: S, category: { type: "string", enum: ["prop", "vehicle", "creature", "animal", "building", "effect"] }, size: { type: "string", enum: ["tiny", "hand", "person", "big", "huge"] }, moves: S, looks: S } }),
    moments: A({ type: "object", additionalProperties: false, required: ["name", "layout", "moves", "camera"], properties: { name: S, layout: S, moves: S, camera: S } }) } };
  const sys = `(line_kind: what KIND of line the shot shows, from its spoken words and picture: ${KINDS_ENUM.join(", ")}, or other.) You study ONE contact sheet of a short vertical story video (one frame per shot, the spoken line under each) for a blocky 3D kids' story engine that builds its OWN versions of categories. Describe CATEGORIES in plain generic words ("a tall thin pale monster", "a black steam train", "a mountain village street"), never a specific creator's character, design, logo, brand, name or on-screen text, and never retell the plot. kid_safe = false if it shows gore. For each shot: size, camera (where it stands, e.g. "low on the pavement"), move, the place, who and what is in frame, what they do, the light, any effect. Then: the places, the things and creatures (with a size next to a person and how they move), and the STAGING MOMENTS: how a moment is laid out (who stands where, what moves where, where the camera is), named generically ("a crowd lined up watching something pass"). Keep every text field short (at most 10 words).`;
  const r = await client.messages.create({ model: "claude-sonnet-5-5", max_tokens: 12000, system: sys, output_config: { format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: img } }, { type: "text", text: `${M.numbers.shots} shots; ${M.numbers.sheetTiles} on the sheet (numbered). Describe them.` }] }] });
  const usd = costOf(r.usage); st.cost += usd; save();
  const raw = r.content.find((b) => b.type === "text")?.text ?? "{}";
  let data; try { data = JSON.parse(raw); } catch (e) { fs.writeFileSync(`${OUT}/look_raw.txt`, raw); say(`look: the answer did not parse (${r.stop_reason}; $${usd.toFixed(3)}; raw kept in look_raw.txt)`); return; }
  fs.writeFileSync(`${OUT}/look.json`, JSON.stringify({ ...data, usage: r.usage, usd }, null, 1));
  say(`look: ${data.shots?.length ?? 0} shots, ${data.places?.length ?? 0} places, ${data.things?.length ?? 0} things, ${data.moments?.length ?? 0} moments, kid-safe ${data.kid_safe} ($${usd.toFixed(3)})`);
}

// ------------------------------------------------------------------------------------------- 3. COMPARE (free, code)
// words, simply stemmed ("suburban" ~ "suburb", "houses" ~ "house", "glowing" ~ "glow")
const stem = (w) => w.replace(/(ings?|ed|an|es|s|y)$/, "").replace(/(.)\1$/, "$1");
const toks = (s) => String(s ?? "").toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 2);
const STOP = new Set(["the", "and", "with", "who", "that", "from", "into", "onto", "its", "their", "his", "her", "one", "two", "some", "very", "near", "behind", "front", "while", "where", "stands", "standing", "seen", "shot", "camera", "frame", "low", "high", "wide", "close", "blocky", "simple", "body", "painted"]);
// how much of the REFERENCE's description our item covers (+0.3 when our item's own name words appear in it)
const overlap = (a, b, name = "") => { const A = new Set(toks(a)), B = new Set(toks(b)); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; const N = toks(name); return Math.min(1, n / A.size + (N.some((w) => A.has(w)) ? 0.3 : 0)); };
async function compare() {
  const L = J(`${OUT}/look.json`); if (!L) return say("compare: no look");
  const cap = J(`${TJ}/capabilities.json`, { things: {}, places: [], moments: [] }), lib = { props: J(`${TJ}/library/props.json`, {}), monsters: J(`${TJ}/library/monsters.json`, {}), places: J(`${TJ}/library/places.json`, {}) };
  const { matchPart } = await imp("scripts/threejsEngine/parts/indexParts.mjs");
  const { RECIPES } = await imp("scripts/threejsEngine/port/staging.mjs");
  const { KINDS, kindOf } = await imp("scripts/threejsEngine/port/things.mjs");
  // the plain last word (2026-11-28: toks() drops short words, so "gold key" had the head "gold" and "yellow bus" "yellow")
  const head = (n) => String(n ?? "").toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 1).pop() ?? "";
  // the catalogue's own descriptions (a town's look, an entity's look) so "a quiet suburban street" finds Our Suburb
  const { buildCatalogue } = await imp("scripts/threejsEngine/v2src/catalogue.mjs"), CAT = await buildCatalogue();
  const out = { places: [], things: [], moments: [] };
  for (const p of L.places ?? []) {
    const all = [...CAT.towns.map((x) => ({ id: x.id, text: `${x.name} ${x.id.replace(/_/g, " ")} ${x.look ?? ""} street road pavement house lawn` })), ...CAT.side_sets.map((x) => ({ id: x.id, text: `${x.name} ${x.id.replace(/_/g, " ")} ${x.look ?? ""}` })), ...Object.entries(lib.places).map(([id, v]) => ({ id, text: `${v.what ?? ""} ${id.replace(/_/g, " ")}` }))];
    const best = all.map((x) => ({ ...x, s: overlap(`${p.name} ${p.looks}`, x.text, `${x.name ?? ""} ${x.id.replace(/_/g, " ")}`) })).sort((a, b) => b.s - a.s)[0];
    // (2026-11-28) a "have" must name the place's head word ("tropical island" is not the under-sea set)
    const ph = head(p.name).replace(/s$/, ""), named = best && String(best.text).toLowerCase().split(/[^a-z]+/).some((w) => w.replace(/s$/, "") === ph);
    out.places.push({ ...p, status: best && best.s >= 0.5 && named ? "have" : best && best.s >= 0.3 ? "close" : "missing", match: best?.id ?? null, score: +(best?.s ?? 0).toFixed(2) });
  }
  const beings = [...(CAT.entities ?? []), ...(CAT.animals ?? []), ...(CAT.giants ?? [])].map((x) => ({ id: x.id, text: `${x.id.replace(/_/g, " ")} ${x.look ?? x.name ?? ""}` }));
  for (const t of L.things ?? []) {
    const h = head(t.name), inCap = cap.things?.[h] ? h : null, inLib = Object.keys({ ...lib.props, ...lib.monsters }).find((k) => k.split("_").includes(h));
    // a person (a dad, a delivery man, a neighbour) is our cast: 36 people
    // (2026-11-28) only when the HEAD word is a person ("white delivery van" is a van, not a delivery man); a person with a
    // body change (long-necked, giant, tiny, stretchy) is close, not have: our cast has no such body yet
    const PERSON = /^(man|woman|men|women|dad|mom|mum|father|mother|kid|kids|boy|boys|girl|girls|person|people|neighbou?rs?|teacher|grandma|grandpa|baby|family|driver|police|chef|worker|workers|crowd|guy|adult|adults|trainer|billionaire|billionaires)$/i;
    const CLOTHES = /^(suit|jacket|cap|hat|dress|hoodie|shirt|coat|uniform|apron|glasses|tie|helmet|sweater|cardigan|vest|overalls)$/i;
    if (PERSON.test(h) || (CLOTHES.test(h) && /\b(man|woman|men|women|kid|boy|girl|adult|person|dad|mom|guy|worker|trainer)\b/i.test(t.name))) {
      const body = /\b(long[- ]?neck(ed)?|neck|giant|tiny|shrunk|stretch\w*|tall[- ]?neck|two[- ]?headed|glowing|invisible|see[- ]?through|floating)\b/i.test(`${t.name} ${t.looks ?? ""}`);
      out.things.push({ ...t, status: body ? "close" : "have", match: body ? "cast person (needs a body change)" : "cast person", part: null, partScore: 0 }); continue;
    }
    const being = ["creature", "animal"].includes(t.category) ? beings.map((x) => ({ ...x, s: overlap(`${t.name} ${t.looks}`, x.text, x.id.replace(/_/g, " ")) })).sort((a, b) => b.s - a.s)[0] : null;
    const part = ["prop", "vehicle", "building"].includes(t.category) ? matchPart(t.name) : null, kind0 = kindOf({ name: t.name });
    // (2026-11-28) a things-table kind counts only when it names the HEAD word ("gold key" is not the kind "gold", "yellow bus" not "yellow")
    const sing = (w) => w.replace(/(ies)$/, "y").replace(/s$/, ""), kind = kind0 && String(kind0).split("_").some((w) => sing(w) === sing(h)) ? kind0 : null;
    const status = inCap || inLib || (KINDS[kind] && !kind.startsWith("part_")) || (being && being.s >= 0.4) ? "have" : (part && part.score >= 1.5) || (being && being.s >= 0.2) ? "close" : "missing";
    if (being && being.s >= 0.2 && !inCap && !inLib) { out.things.push({ ...t, status, match: being.id, part: null, partScore: 0 }); continue; }
    out.things.push({ ...t, status, match: inCap ?? inLib ?? (KINDS[kind] && !kind.startsWith("part_") ? kind : null) ?? part?.part.id ?? null, part: part?.part.id ?? null, partScore: part?.score ?? 0 });
  }
  for (const m of L.moments ?? []) {
    const best = Object.entries(RECIPES).map(([id, R]) => ({ id, s: overlap(`${m.name} ${m.layout} ${m.moves}`, `${id.replace(/_/g, " ")} ${R.what}`) })).sort((a, b) => b.s - a.s)[0];
    out.moments.push({ ...m, status: best && best.s >= 0.45 ? "have" : best && best.s >= 0.25 ? "close" : "missing", match: best?.id ?? null, score: +(best?.s ?? 0).toFixed(2) });
  }
  // HOW OFTEN WE NEEDED IT: the gap log (the 20-topic test's runs + the worker's uploads) and the past orders' words
  const need = new Map(), bump = (w, k = 1) => { for (const x of toks(w)) need.set(x, (need.get(x) ?? 0) + k); };
  try { const { gapsOf } = await imp("scripts/threejsEngine/port/gaps.mjs"); for (const d of fs.readdirSync(`${TJ}/orders`)) if (/^t20_/.test(d)) for (const s of fs.readdirSync(`${TJ}/orders/${d}`)) { const D = `${TJ}/orders/${d}/${s}`; if (fs.existsSync(`${D}/objects.json`)) for (const g of gapsOf(D).gaps) bump(g.what, 3); if (fs.existsSync(`${D}/outline.txt`)) bump(fs.readFileSync(`${D}/outline.txt`, "utf8")); } } catch { /* no gap log yet */ }
  const rank = (x) => toks(`${x.name} ${x.looks ?? x.layout ?? ""}`).reduce((a, w) => a + (need.get(w) ?? 0), 0);
  for (const k of ["places", "things", "moments"]) for (const x of out[k]) x.need = rank(x);
  fs.writeFileSync(`${OUT}/compare.json`, JSON.stringify(out, null, 1));
  const c = (k, s) => out[k].filter((x) => x.status === s).length;
  say(`compare: places ${c("places", "have")} have / ${c("places", "close")} close / ${c("places", "missing")} missing; things ${c("things", "have")}/${c("things", "close")}/${c("things", "missing")}; moments ${c("moments", "have")}/${c("moments", "close")}/${c("moments", "missing")}`);
}

// ------------------------------------------------------------------------------------------- 3b. SHOW-PATTERNS (free, code)
// (owner 2026-11-28) per shot: the kind of line, who / what / where is in the frame, what they do, the camera and its
// move, the shot's length -> learned/show_patterns.json (one pattern per layout, counted over the videos); and the kinds
// of things, creatures and places this video uses that we lack -> learned/wanted.json (counted over the videos)
async function patterns() {
  const L = J(`${OUT}/look.json`), M = J(`${OUT}/measure.json`), C = J(`${OUT}/compare.json`, { places: [], things: [], moments: [] }); if (!L || !M) return say("patterns: no look");
  const { ANIMAL_WORDS } = await imp("scripts/threejsEngine/port/animals.mjs");
  const ms = M.shots, pick = ms.length <= 36 ? ms : Array.from({ length: 36 }, (_, k) => ms[Math.round((k * (ms.length - 1)) / 35)]);
  const PERSON = /\b(man|woman|men|women|dad|mom|mum|father|mother|kid|kids|boy|girl|person|neighbou?r|teacher|grandma|grandpa|baby|driver|police|chef|worker|farmer|baker|child|children|friend|narrator|hero|player|character)\b/i;
  const CROWD = /\b(crowd|everyone|everybody|people|villagers|kids|children|students|neighbou?rs|townsfolk|group|family|families|all)\b/i, CREA = /\b(monster|creature|ghost|giant|figure|shadow|entity|beast)\b/i;
  const isAnimal = (t) => String(t).toLowerCase().split(/[^a-z]+/).some((w) => ANIMAL_WORDS.has(w.replace(/s$/, "")) || ["dog", "cat", "bird", "dogs", "cats", "birds"].includes(w));
  const placeKind = (name) => { const p = (L.places ?? []).find((x) => x.name === name) ?? (L.places ?? []).find((x) => String(name).toLowerCase().includes(String(x.name).toLowerCase().split(" ").pop())); return p?.kind ?? (/street|road|town|square|yard|lawn/i.test(name) ? "town_street" : /room|kitchen|inside|hall|office|shop|class/i.test(name) ? "room" : "other"); };
  // (owner 2026-11-28) one stageable pattern per shot (who does what, the thing and where it sits, what changes, the
  // camera, the length): the engine's showPatterns.mjs; the library is rebuilt from every saved look (a video counts once)
  const list = SP.patternsOfVideo(L, M);
  const all = SP.rebuildPatterns(`${TJ}/references`);
  // WHAT WE LACK, over the videos
  const WF = `${TJ}/learned/wanted.json`, W = J(WF, {});
  for (const x of [...C.things.map((t) => ({ k: ["creature", "animal"].includes(t.category) ? t.category : "thing", name: t.name, st: t.status })), ...C.places.map((p) => ({ k: "place", name: p.name, st: p.status }))]) {
    if (x.st === "have") continue; const key = `${x.k}:${toks(x.name).slice(-2).join(" ")}`; if (key.endsWith(":")) continue;
    const e = (W[key] ??= { kind: x.k, name: x.name, videos: [] }); if (!e.videos.includes(ID)) e.videos.push(ID);
  }
  fs.mkdirSync(path.dirname(WF), { recursive: true }); fs.writeFileSync(WF, JSON.stringify(W, null, 1));
  const kinds = {}; for (const p of list) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
  fs.writeFileSync(`${OUT}/patterns.json`, JSON.stringify({ list, kinds }, null, 1));
  say(`patterns: ${list.length} shots -> ${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(", ")}; the library now has ${Object.values(all.kinds).reduce((a, K) => a + K.patterns.length, 0)} patterns in ${Object.keys(all.kinds).length} kinds`);
}

// ------------------------------------------------------------------------------------------- 3c. MOVEMENT (owner 2026-11-29)
// what moves in every shot: measured for free (movement_measure.py), seen on 4-frame strips (6 shots per AI image),
// joined with the words -> movements.json + movement_sheet.jpg; moves seen in 3+ shots -> learned/moves.json, tested
const MOVE_CAP = Number(process.env.REF_MOVE_CAP) || 0.20;   // (one run may raise it: REF_MOVE_CAP)
async function movement() {
  const M = J(`${OUT}/measure.json`); if (!M) return say("movement: no measure");
  const pm = sh("python", [`${HERE}/movement_measure.py`, video, OUT], { cwd: TJ });
  if (pm.status) return say(`movement: the measure failed (${(pm.stderr || "").slice(-160)})`);
  const MMraw = J(`${OUT}/movement_measured.json`), MM = { byN: Object.fromEntries(MMraw.shots.map((s) => [s.n, s])) };
  say(`movement: measured ${pm.stdout.trim()}`);
  const MV = await import(pathToFileURL(`${HERE}/movement.mjs`).href);
  const req = createRequire(`${ENGINE}/scripts/threejsEngine/package.json`), Anthropic = req("@anthropic-ai/sdk").default ?? req("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }), spent0 = st.movementUsd ?? 0;
  const r = await MV.lookStrips({ OUT, M, MM, video, client, costOf, say, capLeft: () => Math.min(MOVE_CAP - (st.movementUsd ?? 0), CAP_USD - st.cost) });
  st.movementUsd = spent0 + r.usd; st.cost += r.usd; save();
  const list = MV.join({ OUT, M, MM, at: r.at }), sheetF = MV.sheet({ OUT, list });
  const R = await MV.reusable({ OUT, ID, list, say }), addedF = MV.movesSheet(OUT, R.added, R.all);
  const moved = list.filter((s) => s.people.some((p) => p.moves.length) || s.things.length).length;
  fs.writeFileSync(`${OUT}/movement_report.json`, JSON.stringify({ shots: list.length, withMovement: moved, sheet: sheetF, addedSheet: addedF, added: R.added, tested: R.tested, usd: +(st.movementUsd ?? 0).toFixed(4) }, null, 1));
  say(`movement: ${moved} of ${list.length} shots move; sheet ${sheetF}; ${R.added.length} reusable move(s) added ($${(st.movementUsd - spent0).toFixed(3)})`);
}

// ------------------------------------------------------------------------------------------- 4. BUILD (<= one AI call)
async function build() {
  const C = J(`${OUT}/compare.json`), L = J(`${OUT}/look.json`); if (!C) return say("build: no compare");
  if (L?.kid_safe === false) return fs.writeFileSync(`${OUT}/build.json`, JSON.stringify({ added: [], skipped: [{ what: "everything", why: "the video is not kid-safe" }] })) && say("build: skipped (not kid-safe)");
  const cand = [...C.things.filter((x) => x.status !== "have").map((x) => ({ type: x.category === "creature" || x.category === "animal" ? "creature" : "thing", ...x })), ...C.places.filter((x) => x.status === "missing").map((x) => ({ type: "place", ...x })), ...C.moments.filter((x) => x.status === "missing").map((x) => ({ type: "moment", ...x }))]
    .filter((x) => !/blood|gore|wound|dead body|corpse|guts/i.test(`${x.name} ${x.looks ?? ""} ${x.layout ?? ""}`)).sort((a, b) => b.need - a.need || (a.type === "moment" ? -1 : 1)).slice(0, MAX_ITEMS);
  const SB = await imp("scripts/threejsEngine/port/storyBuild.mjs");
  const added = [], skipped = [], plan = [];
  const slug = (s) => toks(s).slice(-3).join("_").slice(0, 32) || "item";
  // THINGS FROM OUR PARTS FIRST (free, our palette): a parts model that fits the category becomes the recipe
  for (const x of cand) if (x.type === "thing") { const pr = SB.partRecipe(x.name, { h: { tiny: 0.6, hand: 1.0, person: 3.0, big: 6.0, huge: 12.0 }[x.size] ?? 2.0 }); if (pr && (x.partScore ?? 0) >= 1.5) { x.recipe = pr; x.from = `part ${pr.fromPart}`; } }
  const BH = await imp("scripts/threejsEngine/port/behave.mjs"), PM = await imp("scripts/threejsEngine/port/placeMap.mjs");
  const PK_KINDS = (await imp("scripts/threejsEngine/order/placeKit.mjs")).PROP_KINDS.join(", ");
  // BEHAVIOUR FOR PLACES WE HAVE (owner 2026-11-28: the engine knows how things act there, never guesses): the 2 places of
  // ours this video uses most get its paths, routines and rules, from what its shots did there (in the same one call)
  const placeShots = (p) => (L?.shots ?? []).filter((s) => { const h = String(p.name).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3); return h.some((w) => String(s.place ?? "").toLowerCase().includes(w)); });
  const know = C.places.filter((p) => p.status !== "missing" && p.match).map((p) => ({ type: "behaviour", ...p, shots: placeShots(p), map: (() => { try { return PM.placeMap(p.match); } catch { return null; } })() }))
    .filter((p) => p.map && p.shots.length >= 2).sort((a, b) => b.shots.length - a.shots.length).slice(0, 2);
  const needAI = [...cand.filter((x) => !x.recipe), ...know];
  let ai = null;
  if (needAI.length && !capped(0.12)) {
    // THE ONE PLANNING CALL: every missing item at once, in our own style (our shapes, our palette), generic names
    const { callJson } = await imp("supabase/functions/_shared/blockyWorlds/llm.js");
    const A = (items) => ({ type: "array", items }), S = { type: "string" }, N = { type: "number" };
    const SIDE = { type: "string", enum: ["lane", "kerb", "pave", "lawn"] };
    const STAGE = { type: "object", additionalProperties: false, required: ["what", "needs", "people", "cams"], properties: { what: S, needs: A({ type: "string", enum: ["vehicle", "crowd", "one person", "two people"] }),
      people: A({ type: "object", additionalProperties: false, required: ["role", "x", "side", "look_x", "look_side", "pose", "face"], properties: { role: { type: "string", enum: ["hero", "other"] }, x: N, side: SIDE, look_x: N, look_side: SIDE, pose: S, face: S } }),
      crowd: { type: "object", additionalProperties: false, required: ["from_x", "to_x", "side", "n", "action", "look_x", "look_side"], properties: { from_x: N, to_x: N, side: SIDE, n: { type: "integer" }, action: { type: "string", enum: ["wave", "point", "cheer", "run", "all_look_up", "freeze_all", "reach"] }, look_x: N, look_side: SIDE } },
      vehicle: { type: "object", additionalProperties: false, required: ["mode", "x"], properties: { mode: { type: "string", enum: ["drive", "stop"] }, x: N } },
      cams: A({ type: "object", additionalProperties: false, required: ["name", "x", "side", "z", "aim_x", "aim_side", "aim_z", "lens", "shot"], properties: { name: S, x: N, side: { type: "string", enum: ["lane", "kerb", "pave", "lawn", "far_pave"] }, z: N, aim_x: N, aim_side: SIDE, aim_z: N, lens: N, shot: { type: "string", enum: ["wide", "medium", "two", "close"] } } }) } };
    const KIND = { type: "object", additionalProperties: false, required: ["h_m", "w_m", "l_m", "where", "moves", "speed_mps"], properties: { h_m: N, w_m: N, l_m: N, where: A(S), moves: A(S), speed_mps: N } };
    // HOW THINGS ACT IN A STAGE (owner 2026-11-28): paths, routines and the place's own rules, in the planner's move words
    const VERB = { type: "string", enum: [...BH.VERBS] };
    const BEHAVE = { type: "object", additionalProperties: false, required: ["paths", "routines", "rules"], properties: {
      paths: A({ type: "object", additionalProperties: false, required: ["who", "how", "from", "to"], properties: { who: S, how: VERB, from: S, to: S, note: S } }),
      routines: A({ type: "object", additionalProperties: false, required: ["who", "does", "at"], properties: { who: S, does: VERB, at: S } }),
      rules: A(S) } };
    const schema = { type: "object", additionalProperties: false, required: ["items"], properties: { items: A({ type: "object", additionalProperties: false, required: ["n", "id"], properties: { n: { type: "integer" }, id: S,
      recipe: SB.RECIPE_SCHEMA, monster: SB.MONSTER_SCHEMA, place: SB.PLACE_SCHEMA, stage: STAGE, kind: KIND, behave: BEHAVE } }) } };
    const sys = `You build OUR OWN versions of categories for a blocky toy-style 3D kids' story engine: never a copy of another creator's character, design, logo, name or text. Kid-safe: eerie, never gory. For each item give exactly the field its type needs (leave the others out):
- thing: recipe (boxes / cylinders / spheres in our flat toy style, units where a kid is 3.04 tall), and kind (its real size in metres, where it can be, how it moves, its speed).
- creature: monster (our monster bases), and kind.
- place: a WHOLE STAGE, not one prop. place = a room or an outdoor set: up to 8 pieces from our kit (${PK_KINDS}), big pieces (houses, towers, machines) on the back / far slots only, pale walls with "dim" or "warm" light; an outdoor stage ALWAYS gets the mood its sky shows (storm, red_sky, dusk_haze, fog, overcast, golden, eerie_green, snow, clear): a stage's name must match its mood (checked on its still). AND behave = how things act there IN ANY STORY (never this video's characters, plot or events): paths (who = a role: a kid, an adult, people, a pet; how = one of our moves; from mark, to a different mark), routines (a role doing one move at one mark, over and over: a worker stands behind the counter), rules (how the place works: where people sit, where vehicles go, what lights up, what can't be done there; never what happens in this story). Marks: center, doorway, hero, two_a, two_b, and <kind>#1:front / back / left / right for each piece (seats <table>#1:a-d, places on a sofa / bed / bench #1:1-3).
- behaviour: a place WE ALREADY HAVE (its map is given): only behave, from what the video's shots did there, using that map's marks.
- moment: stage = how the moment is laid out on OUR town street (x along the road in units, 0 = the middle of the moment; sides: lane = the road, kerb, pave = the pavement, lawn = the front lawns, far_pave = the far pavement) with 3 cameras (x, side, height z, where they aim, lens 18-50).
id = a short generic snake_case name.`;
    const seen = (x) => { const sh = x.shots ?? placeShots(x); return sh.length ? ` (the video's shots there: ${sh.slice(0, 8).map((s) => `${(s.who ?? []).join(" + ") || "nobody"} ${s.doing}`).join("; ").slice(0, 700)})` : ""; };
    const user = needAI.map((x, k) => x.type === "behaviour"
      ? `${k + 1}. behaviour: our place ${x.match} (the video's "${x.name}")${seen(x)}\n   ITS MAP:\n${x.map.text.split("HOW THINGS ACT HERE")[0].slice(0, 2200).replace(/^/gm, "   ")}`
      : `${k + 1}. ${x.type}: ${x.name}${x.looks ? ` (looks: ${x.looks})` : ""}${x.layout ? ` (layout: ${x.layout}; moves: ${x.moves}; camera: ${x.camera})` : ""}${x.size ? ` (size: ${x.size}; moves: ${x.moves})` : ""}${x.type === "place" ? seen(x) : ""}`).join("\n");
    try {
      const r = await callJson({ apiKey: env.ANTHROPIC_API_KEY, model: "claude-sonnet-5-5", system: sys, user: `THE ITEMS (data):\n${user}`, schema, effort: "low", maxTokens: 9000 });
      st.cost += Number(r.costUsd) || 0; save(); ai = r.data;
      say(`build: one planning call for ${needAI.length} item(s) ($${(Number(r.costUsd) || 0).toFixed(3)})`);
    } catch (e) { say(`build: the planning call failed (${String(e.message).slice(0, 120)}): those items are skipped`); }
  } else if (needAI.length) say("build: the planning call is skipped (cap)");
  for (const [k, x] of needAI.entries()) { const it = (ai?.items ?? []).find((y) => y.n === k + 1); if (it) Object.assign(x, { id: it.id, recipe: x.recipe ?? it.recipe, monster: it.monster, place: it.place, stage: it.stage, kindEntry: it.kind, behave: it.behave }); }
  // the behaviour of places we have: checked against the map in code (only our moves, only marks that exist), then saved
  for (const x of know) {
    if (!x.behave) { skipped.push({ what: `how things act in ${x.match}`, why: "no behaviour came back" }); continue; }
    const r = saveBehave(BH, x.match, x.behave, x.map, false);
    if (r.kept) added.push({ type: "behaviour", id: x.match, what: `how things act in ${x.match}`, from: `${r.kept} learned (${r.dropped} dropped: ${r.why.slice(0, 2).join("; ") || "none"})`, sheet: null });
    else skipped.push({ what: `how things act in ${x.match}`, why: `nothing passed the check (${r.why.slice(0, 2).join("; ")})` });
  }
  // TEST EACH ONE (stills on the laptop GPU through our checks), 2 tries (the second a code fix), then save or skip
  const pal = J(`${ENGINE}/reference/blocky-worlds/threejs/parts/palette.json`, null), PAL = (pal?.colours ?? pal ?? []).map((c) => c.hex ?? c).filter((c) => /^#/.test(c));
  const snap = (hex) => { if (!PAL.length || !/^#[0-9a-f]{6}$/i.test(hex ?? "")) return hex; const v = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const a = v(hex); return PAL.reduce((b, c) => { const d = v(c).reduce((s, q, i) => s + (q - a[i]) ** 2, 0); return d < b[1] ? [c, d] : b; }, [hex, Infinity])[0]; };
  // build order (owner 2026-11-23): things and creatures first (a place may use a piece made for this video), then places, then moments
  const ORDER = { thing: 0, creature: 0, place: 1, moment: 2 };
  for (const x of [...cand].sort((a, b) => ORDER[a.type] - ORDER[b.type])) {
    if (capped()) { skipped.push({ what: x.name, why: "the cap ($0.30 / 20 min) was reached" }); continue; }
    const id = x.id ?? slug(x.name), dir = `${OUT}/build_${id}`; fs.mkdirSync(dir, { recursive: true });
    try {
      if (x.type === "thing" || x.type === "creature") {
        if (x.type === "thing" && !x.recipe) { skipped.push({ what: x.name, why: "no recipe came back" }); continue; }
        if (x.type === "creature" && !x.monster) { skipped.push({ what: x.name, why: "no creature spec came back" }); continue; }
        if (x.recipe) x.recipe.prims = (x.recipe.prims ?? []).map((p) => ({ ...p, c: snap(p.c) }));   // our palette
        // (2026-11-28) the stated height is the shapes' own top (the AI's h and its shapes disagreed: "h 12, shapes reach 1.2");
        // too small a thing is scaled up to its size class; a creature's size is kept in our range
        if (x.recipe?.prims?.length) { const top = Math.max(...x.recipe.prims.map((p) => (p.at?.[2] ?? 0) + (p.s ? p.s[2] / 2 : p.r ?? (p.h ?? 0) / 2))); const want = { tiny: 0.6, hand: 1.0, person: 3.0, big: 6.0, huge: 10.0 }[x.size] ?? top; const k = top > 0 && want / top > 1.5 ? Math.min(8, want / top) : 1;
          if (k !== 1) x.recipe.prims = x.recipe.prims.map((p) => ({ ...p, at: (p.at ?? [0, 0, 0]).map((v) => v * k), ...(p.s ? { s: p.s.map((v) => v * k) } : {}), ...(p.r ? { r: p.r * k } : {}), ...(p.r2 ? { r2: p.r2 * k } : {}), ...(p.h ? { h: p.h * k } : {}) }));
          x.recipe.h = +Math.max(0.2, Math.min(12, top * k)).toFixed(2); }
        if (x.monster) x.monster.size = Math.max(1.5, Math.min(20, Number(x.monster.size) || 4));
        let ok = false, why = "";
        for (let tr = 0; tr < 2 && !ok; tr++) {
          const probs = x.type === "thing" ? SB.recipeCheck(id, x.recipe) : SB.monsterCheck(x.monster);
          if (probs.length) { why = probs.slice(0, 2).join("; "); if (x.recipe) x.recipe.prims = (x.recipe.prims ?? []).map((p) => ({ ...p, at: (p.at ?? [0, 0, 0]).map((v) => Math.max(-9.5, Math.min(9.5, v))), ...(p.s ? { s: p.s.map((v) => Math.max(0.05, Math.min(12, v))) } : {}) })); continue; }   // try 2: the sizes clamped into range
          const res = await SB.stillCheck({ dir, props: x.type === "thing" ? { [id]: x.recipe } : {}, monsters: x.type === "creature" ? { [id]: x.monster } : {} });
          const g = viewsOf(res, id); ok = g.ok; why = g.fails.slice(0, 2).join("; ");
          if (!ok && x.recipe) x.recipe.h = Math.max(0.5, (x.recipe.h ?? 2) * 0.8);   // try 2: a little smaller
        }
        if (!ok) { skipped.push({ what: x.name, why: `failed its still twice (${why.slice(0, 100)})` }); continue; }
        SB.saveToLibrary(x.type === "thing" ? "props" : "monsters", id, { ...(x.recipe ?? x.monster), what: x.name, learnedFrom: ID }, `reference:${ID}`);
        if (x.kindEntry) learnKind(id, x.kindEntry, x.category);
        added.push({ type: x.type, id, what: x.name, from: x.from ?? "built", sheet: firstPng(dir) });
      } else if (x.type === "place") {
        if (!x.place) { skipped.push({ what: x.name, why: "no place recipe came back" }); continue; }
        if (!x.place.kind || !['room', 'outdoor'].includes(x.place.kind)) x.place.kind = /under|sea|water|sky|space/i.test(x.name) ? 'outdoor' : 'room';
        // BUILD THE PLACE (owner 2026-11-23): a built place shows the furniture and set pieces it lists, never an empty
        // shell that silently dropped them. Each listed piece comes from the props kit, a parts model, or a thing built for
        // this same video; a piece we can't make is dropped and logged as a miss, never swapped for something unrelated.
        const PK = await imp("scripts/threejsEngine/order/placeKit.mjs");
        const madeHere = Object.fromEntries(cand.filter((y) => y.type === "thing" && y.recipe && added.some((a) => a.id === (y.id ?? slug(y.name)))).map((y) => [y.id ?? slug(y.name), y.recipe]));
        const extra = {}, misses = [], props = [];
        for (const pr of x.place.props ?? []) {
          const k = String(pr.kind ?? "").trim().toLowerCase().replace(/\s+/g, "_");
          if (PK.PROPS[k]) { props.push({ ...pr, kind: k }); continue; }
          const own = madeHere[k] ?? SB.library("props")[k] ?? SB.partRecipe(k.replace(/_/g, " "));
          if (own?.prims?.length) { extra[k] = own; props.push({ ...pr, kind: k }); } else misses.push(k);
        }
        x.place.props = props.slice(0, 8);
        // big pieces (houses, towers, machines, trees, anything over 4.5 tall) stand at the back, never between the camera and
        // the people (the "teal family house" blocked the lens)
        const FAR = ["far_back", "far_left", "far_right", "back_left", "back_right", "back"]; let fi = 0;
        x.place.props = x.place.props.map((p) => ((extra[p.kind]?.h ?? 0) > 4.5 || /house|tower|building|shop|barn|machine|tree|pine|tent|statue|dome/.test(p.kind)) && !/^(far_|back)/.test(p.slot) ? { ...p, slot: FAR[fi++ % FAR.length] } : p);
        if (x.place.props.length < 3) { skipped.push({ what: x.name, why: `only ${x.place.props.length} of its pieces could be made (missing: ${misses.join(", ") || "none listed"})` }); continue; }
        const probs = SB.placeCheck(x.place, () => true);
        if (probs.length) { skipped.push({ what: x.name, why: `place check: ${probs.slice(0, 2).join("; ")}` }); continue; }
        // the test passes only if every listed piece is IN the built place (code: its shapes are there) and the stills pass;
        // try 2 (a code fix, no AI): the pieces move to the back wall behind the hero, so a medium shot isn't empty wall
        let g = { ok: false, fails: [] }, pay = null;
        for (let tr = 0; tr < 2 && !g.ok; tr++) {
          if (tr === 1) {
            // try 2 (code): blown out -> dim light and a darker wall; empty -> the pieces to the back wall behind the hero
            if (g.fails.some((f) => /blown/.test(f))) { x.place.light = "dim"; if (x.place.wall) x.place.wall = darken(x.place.wall, 0.75); if (x.place.floor) x.place.floor = darken(x.place.floor, 0.8); }
            else { const back = ["back", "back_left", "back_right"]; x.place.props = x.place.props.map((p, i) => (i < 3 ? { ...p, slot: back[i] } : p)); }
          }
          pay = SB.buildPlacePayload(id, x.place, extra);   // (2026-11-28) the still check takes the built payload, not the spec
          const inIt = new Set((pay.prims ?? []).map((p) => p.tag).filter(Boolean));
          const absent = x.place.props.map((p) => p.kind).filter((k) => !inIt.has(`prop_${k}`));
          if (absent.length) { g = { ok: false, fails: [`not in the built place: ${absent.join(", ")}`] }; continue; }
          g = viewsOf(await SB.stillCheck({ dir: `${dir}/try${tr + 1}`, places: { [id]: pay } }), id);
        }
        if (!g.ok) { try { fs.rmSync(`${ENGINE}/reference/blocky-worlds/threejs/v2places/${id}.json`, { force: true }); } catch { /* */ } skipped.push({ what: x.name, why: `failed its stills twice (${g.fails.slice(0, 2).join("; ").slice(0, 100)})` }); continue; }
        SB.saveToLibrary("places", id, { ...x.place, what: x.name, learnedFrom: ID, ...(misses.length ? { misses } : {}) }, `reference:${ID}`);
        // the whole stage: how things act there (checked against its own new map)
        let bh = "";
        if (x.behave) { let m = null; try { m = PM.placeMap(id); } catch { /* */ } const r = m ? saveBehave(BH, id, x.behave, m, true) : { kept: 0, dropped: 0, why: ["no map"] }; bh = `; ${r.kept} behaviour line(s)${r.dropped ? `, ${r.dropped} dropped` : ""}`; }
        added.push({ type: "place", id, what: x.name, from: `stage, ${x.place.props.length} pieces${misses.length ? ` (missed: ${misses.join(", ")})` : ""}${bh}`, sheet: firstPng(dir) });
      } else if (x.type === "moment") {
        if (!x.stage) { skipped.push({ what: x.name, why: "no staging came back" }); continue; }
        const r = await testMoment(id, x);
        if (!r.ok) { skipped.push({ what: x.name, why: r.why }); continue; }
        added.push({ type: "moment", id, what: x.name, from: `staging recipe, ${r.pass} of 3 cameras pass`, sheet: r.sheet });
      }
    } catch (e) { skipped.push({ what: x.name, why: `error: ${String(e.message).slice(0, 100)}` }); }
  }
  // the small sheet of what was added
  const pngs = added.map((a) => a.sheet).filter((f) => f && fs.existsSync(f));
  if (pngs.length) { const T = `${OUT}/added_tiles`; fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T); pngs.forEach((f, i) => sh("ffmpeg", ["-v", "error", "-y", "-i", f, "-vf", "scale=216:384:force_original_aspect_ratio=decrease,pad=216:384:(ow-iw)/2:(oh-ih)/2", `${T}/${String(i + 1).padStart(3, "0")}.png`])); sh("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", `${T}/%03d.png`, "-vf", `tile=${Math.min(6, pngs.length)}x${Math.ceil(pngs.length / 6)}:padding=3`, "-frames:v", "1", `${OUT}/added_sheet.jpg`]); }
  fs.writeFileSync(`${OUT}/build.json`, JSON.stringify({ added, skipped, candidates: cand.map((x) => ({ type: x.type, name: x.name, status: x.status, need: x.need })) }, null, 1));
  say(`build: ${added.length} added, ${skipped.length} skipped`);
}
const darken = (hex, k) => (/^#[0-9a-f]{6}$/i.test(hex ?? "") ? `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")}` : hex);
/** a stage's learned behaviour -> learned/behave.json (each path / routine checked on its own: our moves, the map's marks) */
function saveBehave(BH, placeId, B0, map, own = false) {
  // only what holds for any story there (behave.mjs generalize): plain roles, no plot, no creature moves, paths that go somewhere
  const G = BH.generalize(B0, map), B = G, why = [...G.dropped], ok = { paths: [], routines: [], rules: [] };
  for (const p of B?.paths ?? []) { const bad = BH.checkBehave({ paths: [p] }, map); if (bad.length) why.push(...bad); else ok.paths.push({ who: String(p.who).slice(0, 40), how: p.how, from: p.from, to: p.to, ...(p.note ? { note: String(p.note).slice(0, 100) } : {}) }); }
  for (const r of B?.routines ?? []) { const bad = BH.checkBehave({ routines: [r] }, map); if (bad.length) why.push(...bad); else ok.routines.push({ who: String(r.who).slice(0, 40), does: r.does, at: r.at }); }
  for (const r of B?.rules ?? []) { const t = String(r).trim().slice(0, 160); if (t && !/blood|gore|kill|die|dead/i.test(t)) ok.rules.push(t); }
  const kept = ok.paths.length + ok.routines.length + Math.min(6, ok.rules.length);
  if (!kept) return { kept: 0, dropped: why.length, why };
  const F = `${TJ}/learned/behave.json`, all = J(F, {}), cur = all[placeId] ?? { paths: [], routines: [], rules: [], from: [] };
  const uniq = (a, key) => a.filter((x, i) => a.findIndex((y) => key(y) === key(x)) === i);
  all[placeId] = { paths: uniq([...cur.paths, ...ok.paths], (x) => `${x.how}|${x.from}|${x.to}`).slice(-12), routines: uniq([...cur.routines, ...ok.routines], (x) => `${x.does}|${x.at}`).slice(-10),
    // a stage built from this video keeps its rules; a SHARED place only collects votes (shown once 3 videos agree, behave.mjs RULE_VOTES)
    rules: own ? uniq([...cur.rules, ...ok.rules.slice(0, 6)], (x) => x.toLowerCase()).slice(-10) : cur.rules ?? [],
    votes: own ? cur.votes ?? {} : ok.rules.reduce((v, r) => { const k = r.toLowerCase().replace(/[^a-z ]/g, "").trim(); v[k] = [...new Set([...(v[k] ?? []), ID])]; return v; }, { ...(cur.votes ?? {}) }), from: [...new Set([...(cur.from ?? []), ID])] };
  fs.mkdirSync(path.dirname(F), { recursive: true }); fs.writeFileSync(F, JSON.stringify(all, null, 1));
  return { kept, dropped: why.length, why };
}
/** every still view of an item (stillCheck labels them "<id> alone", "<id> on a body", "<id> monster" ...) must pass */
function viewsOf(res, id) { const v = Object.entries(res ?? {}).filter(([k]) => k === id || k.startsWith(`${id} `)).map(([, x]) => x); return v.length ? { ok: v.every((x) => x.ok), fails: v.flatMap((x) => x.fails ?? []) } : { ok: false, fails: ["no still came back"] }; }
function firstPng(dir) { const f = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.png$/.test(e.name)) f.push(p); } }; try { walk(dir); } catch { /* */ } return f[0] ?? null; }
function learnKind(id, k, category) {
  const F = `${TJ}/learned/things.json`; fs.mkdirSync(path.dirname(F), { recursive: true });
  const cur = J(F, {}), U = 1.9, sane = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || lo));
  cur[id] = { size: [sane(k.w_m, 0.05, 30) * U, sane(k.l_m, 0.05, 60) * U, sane(k.h_m, 0.05, 40) * U].map((v) => +v.toFixed(2)), where: (k.where ?? []).slice(0, 6), moves: (k.moves ?? []).slice(0, 6), speed: { [k.moves?.[0] ?? "move"]: +(sane(k.speed_mps, 0, 60) * U).toFixed(2) }, front: category === "vehicle" || category === "animal" || category === "creature" ? "heading" : "model", learnedFrom: ID };
  fs.writeFileSync(F, JSON.stringify(cur, null, 1));
}
/** a learned staging moment: saved to learned/staging.json, tested night + day with stagingTest; kept if 2+ cameras pass both */
async function testMoment(id, x) {
  const F = `${TJ}/learned/staging.json`; fs.mkdirSync(path.dirname(F), { recursive: true });
  const cur = J(F, {}); cur[id] = { ...x.stage, learnedFrom: ID, status: "testing" }; fs.writeFileSync(F, JSON.stringify(cur, null, 1));
  let pass = 3; const sheets = [];
  for (const time of ["night", "day"]) {
    sh(process.execPath, [`${ENGINE}/scripts/threejsEngine/port/stagingTest.mjs`, "--time", time, "--only", id], { cwd: ENGINE, env, timeout: 600000 });
    const T = J(`${TJ}/staging_tested.json`, {})[time]?.[id] ?? {}; pass = Math.min(pass, Object.values(T).filter((v) => v.pass).length);
    const sh0 = `${TJ}/orders/_staging_${time}/staging_sheet.jpg`; if (fs.existsSync(sh0)) { const to = `${OUT}/moment_${id}_${time}.jpg`; fs.copyFileSync(sh0, to); sheets.push(to); }
  }
  const after = J(F, {});
  if (pass < 2) { delete after[id]; fs.writeFileSync(F, JSON.stringify(after, null, 1)); return { ok: false, why: `only ${pass} of 3 cameras pass night and day` }; }
  after[id].status = "tested"; fs.writeFileSync(F, JSON.stringify(after, null, 1));
  return { ok: true, pass, sheet: sheets[0] ?? null };
}

// ------------------------------------------------------------------------------------------- 5. RULEBOOK (free)
const RULES = [   // the numbers a style rule can follow, and how close 3 videos must be to agree
  { key: "medianShot", label: "a cut about every N seconds", tol: 0.2, rule: "cutSec" },
  { key: "wordsPerSec", label: "narration pace, words per second", tol: 0.15, rule: "wps" },
  { key: "firstCut", label: "the first shot's length (seconds)", tol: 0.3, rule: "firstShotSec" },
];
async function rulebook() {
  const M = J(`${OUT}/measure.json`), L = J(`${OUT}/look.json`, {}); if (!M) return say("rulebook: no measure");
  const sizes = {}; for (const s of L.shots ?? []) sizes[s.size] = (sizes[s.size] ?? 0) + 1;
  const LOG = `${TJ}/references/reference_log.jsonl`, rec = { video: ID, at: new Date().toISOString(), ...M.numbers, sizeMix: sizes };
  const prev = fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.video !== ID) : [];
  fs.writeFileSync(LOG, [...prev, rec].map((r) => JSON.stringify(r)).join("\n") + "\n");
  const all = [...prev, rec], RF = `${TJ}/learned/rules.json`, rules = J(RF, {}), changed = [];
  for (const R of RULES) {
    const vals = all.map((r) => Number(r[R.key])).filter((v) => v > 0).slice(-5);
    if (vals.length < 3) continue;
    const med = [...vals].sort((a, b) => a - b)[Math.floor(vals.length / 2)], agree = vals.filter((v) => Math.abs(v - med) <= R.tol * med);
    if (agree.length >= 3 && (rules[R.rule]?.value == null || Math.abs(rules[R.rule].value - med) > R.tol * med * 0.5)) { rules[R.rule] = { value: +med.toFixed(2), from: agree.length, videos: all.slice(-5).map((r) => r.video), at: rec.at }; changed.push(`${R.label}: ${med.toFixed(2)} (${agree.length} videos agree)`); }
  }
  if (changed.length) {
    fs.mkdirSync(path.dirname(RF), { recursive: true }); fs.writeFileSync(RF, JSON.stringify(rules, null, 1));
    const SBF = `${TJ}/STYLE_BIBLE.md`, cur = fs.existsSync(SBF) ? fs.readFileSync(SBF, "utf8") : "", mark = "## Measured from reference videos (3+ agree)";
    const block = `${mark}\n\n${Object.entries(rules).map(([k, v]) => `- ${k}: ${v.value} (${v.from} videos agree, ${v.at.slice(0, 10)})`).join("\n")}\n`;
    fs.writeFileSync(SBF, cur.includes(mark) ? cur.replace(new RegExp(`${mark}[\\s\\S]*?(?=\\n## |$)`), block) : `${cur.trimEnd()}\n\n${block}`);
  }
  fs.writeFileSync(`${OUT}/rulebook.json`, JSON.stringify({ logged: rec, videosInLog: all.length, changed }, null, 1));
  say(`rulebook: logged (${all.length} videos in the log); ${changed.length ? `rules changed: ${changed.join("; ")}` : "no rule changed (needs 3 videos that agree)"}`);
}

// ------------------------------------------------------------------------------------------- 6. REPORT
async function report() {
  const M = J(`${OUT}/measure.json`, { numbers: {} }), L = J(`${OUT}/look.json`, {}), C = J(`${OUT}/compare.json`, { places: [], things: [], moments: [] }), B = J(`${OUT}/build.json`, { added: [], skipped: [] }), R = J(`${OUT}/rulebook.json`, { changed: [] });
  const n = M.numbers, cnt = (k, s) => (C[k] ?? []).filter((x) => x.status === s).length;
  const md = [`# /reference ${M.video}`, "",
    `**Measured** (free): ${n.duration} s, ${n.shots} shots, a cut every ${n.medianShot} s (median; first shot ${n.firstCut} s), ${n.wordsPerSec} words/s, ${n.silences} silences (${n.silenceSec} s, longest ${n.longestSilence} s).`,
    `**Seen** (one AI look): ${L.places?.length ?? 0} places, ${L.things?.length ?? 0} things and creatures, ${L.moments?.length ?? 0} staging moments; shot sizes ${Object.entries((L.shots ?? []).reduce((a, s) => ((a[s.size] = (a[s.size] ?? 0) + 1), a), {})).map(([k, v]) => `${k} ${v}`).join(", ")}.`,
    `**Show-patterns**: ${Object.entries(J(`${OUT}/patterns.json`, { kinds: {} }).kinds).map(([k, v]) => `${k} ${v}`).join(", ") || "none"} (learned/show_patterns.json).`,
    `**Compared**: places ${cnt("places", "have")} have / ${cnt("places", "close")} close / ${cnt("places", "missing")} missing; things ${cnt("things", "have")} / ${cnt("things", "close")} / ${cnt("things", "missing")}; moments ${cnt("moments", "have")} / ${cnt("moments", "close")} / ${cnt("moments", "missing")}.`, "",
    `**Added** (owner-only library, tested with stills):`, ...(B.added.length ? B.added.map((a) => `- ${a.type}: ${a.id} (${a.what}), ${a.from}`) : ["- nothing"]), B.added.length ? `Sheet: ${OUT}/added_sheet.jpg` : "", "",
    `**Skipped**:`, ...(B.skipped.length ? B.skipped.map((s) => `- ${s.what}: ${s.why}`) : ["- nothing"]), "",
    (() => { const MR = J(`${OUT}/movement_report.json`); return MR ? `**Movement**: ${MR.withMovement} of ${MR.shots} shots move (movements.json; sheet ${MR.sheet}); reusable moves added: ${MR.added.length ? MR.added.join(", ") : "none"}${MR.addedSheet ? ` (sheet ${MR.addedSheet})` : ""}; $${MR.usd}.` : "**Movement**: not run."; })(),
    `**Rulebook**: ${R.changed?.length ? R.changed.join("; ") : `logged; no rule changed (${R.videosInLog ?? 1} video(s) in the log, 3 must agree)`}.`,
    `**Cost and time**: $${st.cost.toFixed(3)} of $${CAP_USD}, ${minutes().toFixed(1)} of ${CAP_MIN} minutes.`].filter((l) => l !== undefined).join("\n");
  fs.writeFileSync(`${OUT}/report.md`, md + "\n"); console.log("\n" + md);
}

const steps = { measure, look, compare, patterns, movement, build, rulebook, report };
for (const [k, f] of Object.entries(steps)) {
  if (STEP && STEP !== k) continue;
  if (!STEP && st.stages[k] === "done" && k !== "report") { say(`${k}: done before (kept)`); continue; }
  if (!STEP && capped() && !["rulebook", "report"].includes(k)) { say(`${k}: skipped (cap)`); continue; }
  await f(); st.stages[k] = "done"; save();
}
