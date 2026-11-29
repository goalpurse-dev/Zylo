// THE ENGINE SWITCH (owner-only): the Three.js engine as an OPTION of the Studio worker (scripts/blockyWorlds/
// studioWorker/), built like the Blender kit option (blenderKit/workerSteps.mjs): the same queue, claim, heartbeat,
// stages, ledger, SPEND GUARD (runner.mjs gate() before the voice and the director; L.check() before each paid step
// here) and REFUND ON FAILURE (runner.mjs failRun: failed once, refunded once), with `voice` (it starts the render pod),
// `direct` and `final` swapped for the Three.js port (scripts/threejsEngine/port/).
// OWNER ONLY (owner 2026-11-27: "customers get exactly what they get today"): a run uses Three.js ONLY when its user is
// listed in BLOCKY_WORLDS_THREEJS_OWNER_IDS. Every other run is decided by the worker's existing pickSteps (the
// Blender / Studio choice), untouched. BLOCKY_WORLDS_RENDER_ENGINE (the Blender switch) is not read here.
// FLY DRAWS NOTHING (owner 2026-11-27): ONE RunPod GPU pod per video (pod/client.mjs + pod/server.mjs) draws the build
// stills, the stills, the repair rounds and the final. It is started with the voice (warm when the stills begin),
// replaced up to 3 times when it renders in software or never answers, and ALWAYS terminated.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = path.resolve(HERE, "..", "port");
// the run's Three.js folder lives INSIDE the app (the page server serves the repo root: every place / asset URL of a
// job is root-relative), one per run; the oldest are removed so the worker's disk never fills
const ROOT = path.resolve(HERE, "..", "..", "..");
const ORDERS = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders");
export const threejsDir = (dir) => path.join(ORDERS, `run_${path.basename(dir)}`);
function tidy(keep) {
  try { const old = fs.readdirSync(ORDERS).filter((d) => d.startsWith("run_") && path.join(ORDERS, d) !== keep).map((d) => [d, fs.statSync(path.join(ORDERS, d)).mtimeMs]).sort((a, b) => b[1] - a[1]).slice(1);
    for (const [d] of old) fs.rmSync(path.join(ORDERS, d), { recursive: true, force: true }); } catch { /* never fatal */ }
}

// ("blender-owners" = the same ids as BLOCKY_WORLDS_BLENDER_OWNER_IDS, the owner's auth user id set at the Blender launch)
const idsOf = (v) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const threejsOwners = (env = process.env) => (String(env.BLOCKY_WORLDS_THREEJS_OWNER_IDS ?? "").trim() === "blender-owners" ? idsOf(env.BLOCKY_WORLDS_BLENDER_OWNER_IDS) : idsOf(env.BLOCKY_WORLDS_THREEJS_OWNER_IDS));
/** true only for a listed owner's run; never for anyone else, whatever the other switches say */
// (owner 2026-11-29) the owner's own test account for the release pre-flight
const THREEJS_TEST_IDS = ["6b8349cd-f9b4-48de-948b-1b48265c0938"];
export const usesThreejs = (run, env = process.env) => Boolean(run?.user_id) && (threejsOwners(env).includes(run.user_id) || THREEJS_TEST_IDS.includes(run.user_id) || threejsOwners(env).includes("*") || Boolean(run?.render?.preview) || Boolean(run?.render?.fromPreview));
/** the steps for this run: Three.js for a listed owner, else EXACTLY what `existing(run)` (the worker's pickSteps) gives */
export const stepsForRun = (run, { threejs, existing, env = process.env }) => (threejs && usesThreejs(run, env) ? threejs : existing(run));

/** the run's voice as the port reads it: [{ word, start, end }] */
export function wordsOf(words) {
  return (words ?? []).map((w) => ({ word: String(w.word ?? w.text ?? w.w ?? ""), start: Number(w.start ?? w.s ?? w.t0 ?? 0), end: Number(w.end ?? w.e ?? w.t1 ?? 0) })).filter((w) => w.word);
}

// THE PLANNER'S PROGRESS from its own log lines (no change in the planner): the "directing" band of the page (10-42 %)
const PLANNER_STEPS = [[/script given/, 12, "reading the script"], [/story objects:/, 20, "the story's things"], [/build stills|BUILT:/, 26, "building the story's things"], [/location plan try/, 32, "the places"], [/rows try/, 38, "every shot"], [/free checks:/, 41, "checking the plan"]];
export function progressOf(line) {
  const m = String(line).match(/^PROGRESS (\{.*\})\s*$/);
  if (m) { try { const p = JSON.parse(m[1]); return { stage: p.stage, pct: p.pct, detail: p.detail ?? "" }; } catch { return null; } }
  for (const [re, pct, detail] of PLANNER_STEPS) if (re.test(line)) return { stage: "directing", pct, detail };
  return null;
}

const run = (node, args, env, log, onLine = null, onFeed = null) => new Promise((resolve) => {
  let err = "", buf = "";
  const p = spawn(node, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (b) => { buf += String(b); const parts = buf.split("\n"); buf = parts.pop(); parts.filter(Boolean).forEach((l) => {
    const fm = l.match(/^(FEEDSHOTS|FEEDSHOT|FEEDPICK|REVIEW) (.*)$/); if (fm) { try { onFeed?.(fm[1], JSON.parse(fm[2])); } catch { /* */ } return; }
    const pr = progressOf(l); if (pr) onLine?.(pr); if (!/^PROGRESS /.test(l)) log(`threejs: ${l}`); }); });
  p.stderr.on("data", (b) => { err = (err + String(b)).slice(-6000); });
  p.on("close", (code) => resolve({ code, err }));
});

// THE ORDERED LENGTH (owner 2026-11-27: "the order was 1:00 and the video is 40 s; minimum is 60 s, always"): the script is
// fitted BEFORE the voice: the production voice reads ~3.95 words a second after its 1.25x pace (live run e4c3ee6f:
// 158 words = 40 s), so a 60 s order needs ~250 words. Lengths are 60-120 s.
export const REVIEW_SECONDS = 60;   // the review pause after the stills (owner 2026-11-27)
export const LENGTH = Object.freeze({ minSec: 60, maxSec: 120, wps: 3.95, marginSec: 3 });
export const wordsOf2 = (lines) => lines.map((l) => String(l.text ?? l).trim()).join(" ").split(/\s+/).filter(Boolean).length;
export const targetSec = (run) => Math.min(LENGTH.maxSec, Math.max(LENGTH.minSec, Number(run?.length_sec) || LENGTH.minSec));
/** (owner 2026-11-29: "The Midnight Knock" failed when the fit changed a line) the model's lengthened script with every
 *  original line PUT BACK as written: a line that matches one of ours (or is our line reworded: most of its words) becomes
 *  ours exactly, a line of ours it dropped goes back in its place, our last line ends it. Only the added lines are its. */
export function restoreLines(orig, out) {
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const sim = (a, b) => { const A = norm(a), B = new Set(norm(b)); if (!A.length) return 0; return A.filter((w) => B.has(w)).length / Math.max(A.length, B.size); };
  const res = []; let j = 0;
  const last = orig.length - 1;
  for (const l of out) {
    if (j <= last && (l.trim() === orig[j].trim() || sim(orig[j], l) >= 0.6)) { res.push(orig[j]); j++; continue; }
    // our later line (the model skipped one): the skipped ones go back first, then this one
    const k = orig.findIndex((o, i) => i > j && i <= last && (l.trim() === o.trim() || sim(o, l) >= 0.6));
    if (k > 0) { while (j <= k) res.push(orig[j++]); continue; }
    if (orig.some((o) => sim(o, l) >= 0.6)) continue;   // a second copy of a line already placed
    res.push(l);
  }
  while (j < last) res.push(orig[j++]);
  if (j === last) res.push(orig[last]);
  // our last line is the last line
  const li = res.lastIndexOf(orig[last]); if (li !== res.length - 1) { res.splice(li, 1); res.push(orig[last]); }
  return res;
}
/** the extended lines keep EVERY original line, word for word, in order, and the last line last */
export function keepsLines(orig, out) {
  let j = 0; for (const l of out) if (j < orig.length && l.trim() === orig[j].trim()) j++;
  return j === orig.length && out.at(-1).trim() === orig.at(-1).trim();
}

/** THE FINAL CHECK: black (mean luma < 22 of 255) or blown-out (> 235) frames, 3+ in a row (0.1 s) -> [{ kind, t0, t1 }] */
export function badFrames(file, { black = 22, blown = 235, run = 3, dark = 32, darkRun = 30 } = {}) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-an", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 });
  const out = [], txt = `${r.stdout ?? ""}${r.stderr ?? ""}`; let t = 0, cur = null;
  for (const l of txt.split(/\r?\n/)) {
    const m = l.match(/pts_time:([\d.]+)/); if (m) t = Number(m[1]);
    const y = l.match(/YAVG=([\d.]+)/); if (!y) continue;
    const v = Number(y[1]), kind = v < black ? "black" : v > blown ? "blown-out" : v < dark ? "too dark" : null;
    if (kind && cur?.kind === kind) { cur.t1 = t; cur.n++; } else { if (cur && cur.n >= (cur.kind === "too dark" ? darkRun : run)) out.push(cur); cur = kind ? { kind, t0: t, t1: t, n: 1 } : null; }
  }
  if (cur && cur.n >= (cur.kind === "too dark" ? darkRun : run)) out.push(cur);
  return out;
}
// LOCAL TEST MODE (owner 2026-11-29; scripts/threejsEngine/local/): with THREEJS_LOCAL_CACHE set, a script run before
// gets its saved fitted lines + voice and its saved plan back (a repeat test costs almost nothing). Never set on the
// live workers: there the steps are exactly as before.
import { createHash } from "node:crypto";
const cacheKey = (parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 20);
export function makeThreejsSteps({ base, anthropicKey, elevenKey = null, cfg, env = process.env, node = process.execPath, finalOn = "pod", podClient = null, voiceImpl = null }) {
  // (2026-11-29, local test mode on Windows) the browser that draws the stills finds itself through the user's profile
  // folders; on the live Linux workers these are unset (nothing changes there)
  const childEnv = (pod = null) => ({ PATH: env.PATH, SystemRoot: env.SystemRoot, HOME: env.HOME, TMPDIR: env.TMPDIR, LOCALAPPDATA: env.LOCALAPPDATA, APPDATA: env.APPDATA, USERPROFILE: env.USERPROFILE, TEMP: env.TEMP, TMP: env.TMP, ProgramData: env.ProgramData, ProgramFiles: env.ProgramFiles, ANTHROPIC_API_KEY: anthropicKey, RUNPOD_API_KEY: env.RUNPOD_API_KEY,
    THREEJS_GPU: env.THREEJS_GPU, PLAYWRIGHT_BROWSERS_PATH: env.PLAYWRIGHT_BROWSERS_PATH, ...(env.NODE_OPTIONS ? { NODE_OPTIONS: env.NODE_OPTIONS } : {}),
    // the RunPod client reads its keys from the environment in the worker image (runpod/client.mjs loadEnv)
    BLOCKY_WORLDS_KEYS_FROM_ENV: env.BLOCKY_WORLDS_KEYS_FROM_ENV, SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
    ...(pod?.file ? { THREEJS_POD: pod.file } : {}) });
  const book = (dir, L, key, usd) => { L.costs[key] = +((Number(L.costs[key]) || 0) + (Number(usd) || 0)).toFixed(5); try { fs.writeFileSync(path.join(dir, "costs.json"), JSON.stringify(L.costs)); } catch { /* the runner books from L */ } };
  const client = async () => podClient ?? (await import("../pod/client.mjs"));
  // ONE pod per run folder: started with the voice, used by direct and final, terminated at the end or on a failure
  const PODS = new Map(), PROG = new Map(), FEEDS = new Map();
  // (owner 2026-11-29) THE FREE 10-SECOND PREVIEW: run id -> { lines, nextLine, stoppedAt } (published on the run's render),
  // work folder -> "preview" | { from: <preview run id> } (a full video made from a bought preview)
  const PREVIEWS = new Map(), PVDIR = new Map();
  const liveUrl = (runId, name) => `${env.SUPABASE_URL}/storage/v1/object/blocky-worlds-renders/threejs-live/${runId}/${name}`, LH = () => ({ Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY });
  // (owner 2026-11-29) THE GPU STAYS WARM FOR 10 MINUTES after a review opens: a fix or "Make my video" in that time (on
  // this worker) uses the same pod at once instead of waiting 2-6 minutes for a new one; untouched, it stops on its own
  const WARM = new Map(), WARM_MIN = Number(env.THREEJS_WARM_MIN ?? 10);
  // (owner 2026-11-29: "a breakdown by purpose") a GPU cost that belongs to no run step goes to the ledger directly
  const ledger = async (runId, stage, usd, units = {}) => { if (!(Number(usd) > 0)) return; try { await fetch(`${env.SUPABASE_URL}/rest/v1/blocky_worlds_cost_ledger`, { method: "POST", headers: { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ run_id: runId, stage, provider: "other", usd: +Number(usd).toFixed(5), units }) }); } catch { /* never fatal */ } };
  const parkPod = async (dir, L, log) => {
    const p = PODS.get(dir); if (!p || !(WARM_MIN > 0)) return endPod(dir, L, log);
    PODS.delete(dir); let pod; try { pod = await p; } catch { return 0; }
    const timer = setTimeout(async () => { if (WARM.get(dir)?.pod !== pod) return; WARM.delete(dir); const w = await warmGet(dir); if (w?.adoptedBy && w.podId === pod.id) { log(`threejs: the warm GPU ${pod.id} was taken over by ${w.adoptedBy}: left running`); return; } try { const C = await client(); const usd = await C.terminate(pod, log); log(`threejs: the warm GPU ${pod.id} was not needed in ${WARM_MIN} min: stopped`); await ledger(path.basename(dir), "threejs_gpu_warm", usd, { pod: pod.id, gpu: pod.gpu ?? null }); } catch { /* the sweeper ends it */ } }, WARM_MIN * 60_000);
    timer.unref?.();
    WARM.set(dir, { pod, timer });
    await warmPut(dir, { podId: pod.id, machine: ME, until: new Date(Date.now() + WARM_MIN * 60_000).toISOString() });
    log(`threejs: the GPU ${pod.id} stays warm for ${WARM_MIN} min for the review`);
    return 0;
  };
  // the warm marker in the run's live folder: { podId, machine, until, adoptedBy } (a resume on the OTHER machine takes the
  // parked pod over instead of waiting for a new one; the parking machine's timer then leaves it running)
  const ME = env.FLY_MACHINE_ID ?? "here";
  const warmUrl = (dir) => `${env.SUPABASE_URL}/storage/v1/object/blocky-worlds-renders/threejs-live/${path.basename(dir)}/warm.json`, WH = { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY };
  const warmGet = async (dir) => { try { const r = await fetch(`${warmUrl(dir)}?t=${Date.now()}`, { headers: { ...WH, "cache-control": "no-cache" } }); return r.ok ? await r.json() : null; } catch { return null; } };
  const warmPut = async (dir, x) => { try { await fetch(warmUrl(dir), { method: "POST", headers: { ...WH, "Content-Type": "application/json", "x-upsert": "true" }, body: JSON.stringify(x) }); } catch { /* the timer still ends it */ } };
  const adoptWarm = async (dir, log) => {
    const w = await warmGet(dir), pf = path.join(threejsDir(dir), "pod.json");
    if (!w?.podId || w.adoptedBy || w.machine === ME || Date.parse(w.until) < Date.now() + 20_000 || !fs.existsSync(pf)) return null;
    const C = await client(); if (!(await C.podAlive(w.podId))) return null;
    await warmPut(dir, { ...w, adoptedBy: ME, at: new Date().toISOString() });
    const pod = await C.openPod(pf); if (pod.id !== w.podId) return null;
    log(`threejs: the warm GPU ${pod.id} parked by ${w.machine} is taken over (no new pod)`); return pod;
  };
  // (owner 2026-11-29: "Make my video showed Making your video now and nothing moved": the GPU took 6 minutes to start)
  // while a review waits on the GPU, the review's busy line says what is happening (the chat shows busy.text)
  const podLogOf = (dir, log) => (m) => { log(m); try { const F = FEEDS.get(dir), mm = String(m).match(/render pod (\d+)\/(\d+):/), slow = /not ready in (\d+) s/.exec(String(m));
    if (F?.feed?.review && (mm || slow)) { F.feed.review.busy = { ...(F.feed.review.busy ?? { what: "starting", shots: [] }), text: mm ? `Starting the video machine (try ${mm[1]} of ${mm[2]})` : `The video machine didn't start in ${slow[1]} s: trying another one`, at: new Date().toISOString() }; Promise.resolve(F.review({ ...F.feed.review })).catch(() => {}); } } catch { /* never fatal */ } };
  const ensurePod = (dir, L, log) => {
    if (finalOn !== "pod") return null;
    if (!PODS.has(dir) && WARM.has(dir)) { const w = WARM.get(dir); clearTimeout(w.timer); WARM.delete(dir); if (!w.pod.gone) { PODS.set(dir, Promise.resolve(w.pod)); log(`threejs: the warm GPU ${w.pod.id} is used again (no new pod)`); } }
    if (!PODS.has(dir)) {
      L?.check?.("threejs render pod", cfg.threejsPodWorstUsd ?? 0.2);   // the spend guard before paying for a GPU
      const p = adoptWarm(dir, log).catch(() => null).then((pod) => pod ?? client().then((C) => C.startPod({ log: podLogOf(dir, log), label: path.basename(dir).slice(0, 12) })));
      p.catch(() => {});   // read by direct / final
      PODS.set(dir, p);
    }
    return PODS.get(dir);
  };
  const endPod = async (dir, L, log) => {
    const p = PODS.get(dir); if (!p) return 0;
    PODS.delete(dir);
    try { const pod = await p; const C = await client(); const usd = await C.terminate(pod, log); book(dir, L, "threejs_gpu", usd); if (pod.failedStartsUsd) { book(dir, L, "threejs_gpu_failed_start", pod.failedStartsUsd); pod.failedStartsUsd = 0; } return usd; } catch (e) { if (e?.failedUsd) book(dir, L, "threejs_gpu_failed_start", e.failedUsd); return 0; }
  };
  // THE SCRIPT FITTED TO THE LENGTH: one Sonnet call adds lines (every existing line kept word for word, in order, the
  // last one last); checked in code; a reply that drops or changes a line is tried once more, then the run stops
  async function fitScript(script, sec, L, log, { wps = LENGTH.wps } = {}) {
    const need = Math.ceil((sec + LENGTH.marginSec) * wps), have = wordsOf2(script.lines);
    if (have >= need) return false;
    const orig = script.lines.map((l) => String(l.text ?? l).trim());
    const { callJson } = await import(pathToFileURL(path.join(ROOT, "supabase/functions/_shared/blockyWorlds/llm.js")).href);
    const system = `You lengthen the narration of an "In This Town" story short (a kid narrator, "I", short spoken sentences). Keep EVERY line of the script exactly as written, word for word, in the same order, and keep its LAST line as the last line. Add new lines between them (more of the story's middle: build-up, a clue, a reaction, a turn) until the whole script has at least ${need} words. Same voice, same story, no new characters unless the story needs one, nothing for the viewer to answer. Return JSON {"lines": [every line, old and new, in order]}.`;
    for (let k = 0; k < 3; k++) {
      L?.check?.("threejs length fit", 0.06);
      const r = await callJson({ apiKey: anthropicKey, model: cfg.model ?? "claude-sonnet-5-5", system, user: `THE SCRIPT (${have} words; at least ${need} wanted):\n${orig.map((t, i) => `${i + 1}. ${t}`).join("\n")}`, schema: { type: "object", additionalProperties: false, required: ["lines"], properties: { lines: { type: "array", items: { type: "string" } } } }, effort: "low", maxTokens: 3000 });
      L?.add?.("threejs_writer", Number(r.costUsd) || 0);
      const out = restoreLines(orig, (r.data?.lines ?? []).map((t) => String(t).trim()).filter(Boolean));
      // (a video may run from the ordered length to 20% over it: enough words for the ordered length itself is enough)
      if (keepsLines(orig, out) && wordsOf2(out) >= Math.ceil(sec * wps)) {
        const byText = new Map(script.lines.map((l) => [String(l.text ?? l).trim(), l]));
        script.lines.splice(0, script.lines.length, ...out.map((t) => (byText.has(t) ? byText.get(t) : { text: t, part: "own" })));
        log(`threejs: the script fitted to ${sec} s: ${have} -> ${wordsOf2(out)} words (${out.length - orig.length} lines added, every original line kept)`);
        return true;
      }
      log(`threejs: the length fit came back short (${wordsOf2(out)} of ${Math.ceil(sec * wps)} words, try ${k + 1})`);
    }
    throw Object.assign(new Error(`the script stayed shorter than ${sec} s after 3 tries to add lines (${have} words; ${Math.ceil(sec * wps)} needed)`), { code: "SCRIPT_SHORT" });
  }
  // ONE VOICE, ONE SETTING (owner 2026-11-27: "the voice changes during the video"): the production voice makes ~400-char
  // chunks, each its own ElevenLabs request, and a cut chunk falls back to eleven_multilingual_v2. Here: the whole
  // script in ONE chunk on the narrator's model, a retake is the whole take again on the SAME model and settings,
  // never a fallback model; then the same pace, tightening and end check as the production voice.
  async function oneVoice({ script, dir, L, log = () => {} }) {
    const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
    const [{ narratorFor }, { chunkedVoice, CHUNK }, { processTake }, { tightenTake }, { voiceEndProblem }] = await Promise.all([imp("scripts/blockyWorlds/engine/voice/eleven.mjs"), imp("scripts/blockyWorlds/studio/voiceChunks.mjs"), imp("scripts/blockyWorlds/studio/pace.mjs"), imp("scripts/blockyWorlds/studio/tighten.mjs"), imp("scripts/blockyWorlds/studio/voiceEnd.mjs")]);
    const narrator = narratorFor(cfg.narrator), out = path.join(dir, "voice");
    const C = { ...CHUNK, maxChars: 2900, fallbackModel: narrator.model, primaryTries: 3, fallbackTries: 0 };
    const made = await chunkedVoice({ lines: script.lines, outDir: out, apiKey: elevenKey, narrator, C, check: (usd) => L.check("voice", usd), book: (usd) => L.add("voice", usd), log });
    const v0 = await processTake({ outDir: out });
    const t = tightenTake({ wav: v0.wav, words: v0.words, lines: script.lines, inPlace: true });
    const v = t.error || !t.duration ? v0 : { ...v0, wav: t.wav, words: t.words, duration: t.duration, tightened: t.removed };
    let endNote = null; try { endNote = voiceEndProblem({ wav: v.wav, words: v.words, duration: v.duration }); } catch (e) { endNote = `end check skipped: ${e?.message ?? e}`; }
    const models = [...new Set(made.chunks.map((c) => c.model))];
    log(`threejs: one voice: ${made.chunks.length} chunk(s), model ${models.join(", ")}, ${made.retakes} retake(s), ${Number(v.duration).toFixed(1)} s${endNote ? ` (end check: ${endNote})` : ""}`);
    if (models.length > 1 || made.fallbacks) throw Object.assign(new Error(`the voice mixed models (${models.join(", ")})`), { code: "VOICE_MIXED" });
    fs.writeFileSync(path.join(dir, "voice-record.json"), JSON.stringify({ narrator: { voice: narrator.voiceName, model: narrator.model }, chunks: made.chunks.map((c) => ({ lines: c.lines, chars: c.chars, model: c.model, tries: c.tries.length, cut: c.cut })), retakes: made.retakes, duration: v.duration }));
    return { wav: v.wav, words: v.words, duration: v.duration, chars: script.lines.map((l) => String(l.text).trim()).join("\n").length, retakes: made.retakes, fallbacks: 0, chunks: made.chunks.length };
  }
  /** the cut of a free preview inside the whole take: the last word ending by `max` s, preferably one in the middle of a
   *  sentence (so the line hangs), at least `min` s in. Words are matched to lines by their order (whitespace words). */
  function previewCut(words, lines, { max = 10, min = 6 } = {}) {
    const toks = lines.map((l) => String(l.text ?? "").trim().split(/\s+/).filter(Boolean));
    const lineOf = [], posOf = []; toks.forEach((t, li) => t.forEach((_, k) => { lineOf.push(li); posOf.push(k); }));
    const n = Math.min(words.length, lineOf.length), ends = (w) => /[.!?…]["')\]]*$/.test(String(w ?? "").trim());
    let pick = -1;
    // (owner preview 49c0b8cc: the lock said only "…it.") first a cut that leaves 3+ words of its line, then any mid-sentence cut
    for (let i = n - 2; i >= 0; i--) if (words[i].end <= max && words[i].end >= min && !ends(toks[lineOf[i]][posOf[i]]) && toks[lineOf[i]].length - posOf[i] - 1 >= 3) { pick = i; break; }
    if (pick < 0) for (let i = n - 2; i >= 0; i--) if (words[i].end <= max && words[i].end >= min && !ends(toks[lineOf[i]][posOf[i]])) { pick = i; break; }
    if (pick < 0) for (let i = n - 1; i >= 0; i--) if (words[i].end <= max) { pick = i; break; }
    if (pick < 0) pick = 0;
    const li = lineOf[pick], k = posOf[pick] + 1, all = toks[li];
    return { t: words[pick].end, line: li, word: all[k - 1], head: all.slice(0, k).join(" "), rest: all.slice(k).join(" ") };
  }
  /** does this run's page show the director review? Read fresh (the API marks card.review_ui right after the charge, which
   *  can be after the claim). Unknown -> no (the video is made without a pause, never stuck behind a review nobody sees) */
  async function wantsReview(runId, card, log) {
    if (card?.review_ui) return true;
    try {
      const r = await fetch(`${env.SUPABASE_URL}/rest/v1/blocky_worlds_runs?id=eq.${encodeURIComponent(runId)}&select=card,render`, { headers: LH() });
      const j = r.ok ? (await r.json())?.[0] : null;
      const yes = Boolean(j?.card?.review_ui || j?.render?.fromPreview || j?.render?.review);
      log(`threejs: the review ${yes ? "is shown on this run's page: it pauses for it" : "is not on this run's page (old page): the video is made without the pause"}`);
      return yes;
    } catch (e) { log(`threejs: the review check failed (${e?.message ?? e}): no pause`); return false; }
  }
  /** the preview's whole voice take, kept in the run's live folder for the full video (never fatal) */
  async function keepTake(runId, dir, v, log) {
    try {
      for (const [name, body, type] of [["take_voice.wav", fs.readFileSync(v.wav), "audio/wav"], ["take_words.json", JSON.stringify({ words: v.words, duration: v.duration }), "application/json"]])
        await fetch(liveUrl(runId, name), { method: "POST", headers: { ...LH(), "Content-Type": type, "x-upsert": "true" }, body });
      log(`threejs: the whole voice take (${Number(v.duration).toFixed(1)} s) is kept for the full video`);
    } catch (e) { log(`threejs: the voice take was not kept (${e?.message ?? e}): the full video will voice again`); }
  }
  /** the kept take of preview run `pvId`, put in this run's voice folder: { wav, words, duration } or null */
  async function takeOf(pvId, dir, log) {
    try {
      const w = await fetch(`${liveUrl(pvId, "take_words.json")}?t=${Date.now()}`, { headers: LH() }); if (!w.ok) return null;
      const j = await w.json(), a = await fetch(`${liveUrl(pvId, "take_voice.wav")}?t=${Date.now()}`, { headers: LH() }); if (!a.ok || !Array.isArray(j.words)) return null;
      const out = path.join(dir, "voice"); fs.mkdirSync(out, { recursive: true });
      const wav = path.join(out, "voice.wav"); fs.writeFileSync(wav, Buffer.from(await a.arrayBuffer()));
      fs.writeFileSync(path.join(out, "words.json"), JSON.stringify(j.words));
      return { wav, words: j.words, duration: Number(j.duration), chars: 0, retakes: 0, fallbacks: 0, chunks: 1, reused: pvId };
    } catch (e) { log(`threejs: the preview's voice take could not be read (${e?.message ?? e}): a new voice`); return null; }
  }
  function prog0(a, stage, detail) { try { a.onProgress?.({ stage, pct: 8, detail }); } catch { /* */ } }
  // a resumed run reuses the voice take (runner.mjs), so the lines that take reads are put back before the plan
  function restoreFitted(script, dir, log = console.log) {
    const f = path.join(dir, "script-fitted.json"); if (!fs.existsSync(f)) return;
    const L2 = JSON.parse(fs.readFileSync(f, "utf8"));
    if (Array.isArray(L2) && L2.length && JSON.stringify(L2) !== JSON.stringify(script.lines)) { script.lines.splice(0, script.lines.length, ...L2); log(`threejs: the fitted script (${L2.length} lines) restored`); }
  }
  return {
    previewInfo: PREVIEWS,
    ...base,   // mix, outputs: the Studio steps, unchanged
    plan(a) { restoreFitted(a.script, a.dir); return base.plan(a); },
    /** THE RENDER POD STARTED NOW (warm when the stills begin) + the script fitted to the ordered length + ONE voice */
    async voice(a) {
      const log = a.log ?? console.log;
      // (owner 2026-11-28) an empty RunPod account fails the order BEFORE the voice is paid for, with the plain reason
      if (finalOn === "pod") { const C = await client(), bal = await C.podBalance?.(); if (bal != null && bal < 0.1) throw Object.assign(new Error(`the GPU service (RunPod) account is out of credit (balance $${bal.toFixed(2)})`), { code: "PROVIDER_BALANCE" }); }
      try { ensurePod(a.dir, a.L, log); } catch (e) { log(`threejs: the render pod was not started: ${e?.message ?? e}`); }
      const want = targetSec(a.run);
      // (local test mode) the same script before: its fitted lines + voice, copied back (no writer call, no voice paid)
      const LC = env.THREEJS_LOCAL_CACHE, vkey = LC ? cacheKey(["voice", a.script.title ?? "", a.script.lines.map((l) => String(l.text ?? l).trim()), want, cfg.narrator ?? null]) : null, VC = LC ? path.join(LC, "voice", vkey) : null;
      if (VC && fs.existsSync(path.join(VC, "v.json"))) {
        const c = JSON.parse(fs.readFileSync(path.join(VC, "v.json"), "utf8"));
        a.script.lines.splice(0, a.script.lines.length, ...c.lines); fs.cpSync(path.join(VC, "files"), a.dir, { recursive: true });
        log(`threejs: local cache: the saved fitted lines and voice for this script (${vkey}), no writer call, no voice paid`);
        return { ...c.v, wav: c.v.wav ? path.join(a.dir, c.v.wav) : c.v.wav };
      }
      if (VC && env.THREEJS_LOCAL_CACHE_ONLY === "1") throw Object.assign(new Error(`local test (saved copies only): no saved voice for this script (${vkey}); nothing paid`), { code: "STUDIO_FAILED" });
      const runId = path.basename(a.dir), PV = a.run?.render?.preview ?? null, FP = a.run?.render?.fromPreview ?? null;
      if (PV && !PV.resumedAs) {
        prog0(a, "voice", "fitting the whole script");
        await fitScript(a.script, want, a.L, log);   // the whole script, text only: the lock shows the paid video's real next line
        const full = a.script.lines.map((l) => ({ ...l }));
        fs.writeFileSync(path.join(a.dir, "script-full.json"), JSON.stringify(full));
        // (owner 2026-11-29: "the preview must be the START of the real full video ... exactly the first 10 seconds of that
        // script, the same voice ... it cuts mid-story on a hanging line ... after the purchase, the full video begins with those
        // same seconds") the WHOLE script is voiced once now; that take is kept for the full video (which pays no new voice);
        // the preview plays its first ~10 s, cut after a word in the middle of a sentence
        prog0(a, "voice", "voicing the whole script");
        const vAll = await (voiceImpl ?? oneVoice)(a);
        await keepTake(runId, a.dir, vAll, log);
        const cut = previewCut(vAll.words, full);
        const pvWav = path.join(a.dir, "voice", "voice_preview.wav"), endT = +(cut.t + 0.2).toFixed(3);
        spawnSync("ffmpeg", ["-v", "error", "-y", "-i", vAll.wav, "-t", endT.toFixed(3), "-af", `afade=t=out:st=${Math.max(0, cut.t - 0.05).toFixed(3)}:d=0.25`, "-c:a", "pcm_s16le", pvWav]);
        const j = cut.line, head = cut.head ? `${cut.head.replace(/[,;:]$/, "")}…` : null;
        a.script.lines.splice(0, a.script.lines.length, ...full.slice(0, j), ...(head ? [{ ...full[j], text: head }] : []));
        // the lock: the rest of the cut line; a short rest goes on into the next line, so the lock always reads as the story going on
        const after = String(full[j + 1]?.text ?? "");
        const nextLine = (cut.rest ? `…${cut.rest}${cut.rest.split(/\s+/).length < 6 && after ? ` ${after}` : ""}` : after).slice(0, 300) || null;
        PREVIEWS.set(runId, { lines: Array.from({ length: a.script.lines.length }, (_, i) => i), nextLine, linesTotal: full.length, cutAt: cut.t, partialLine: cut.rest ? j : null });
        PVDIR.set(a.dir, "preview");
        log(`threejs: FREE PREVIEW = the first ${cut.t.toFixed(1)} s of the full take (${Number(vAll.duration).toFixed(1)} s, ${full.length} lines): lines 1-${j + 1}, cut after "${cut.word}"${cut.rest ? " mid-line" : ""}; the lock shows "${String(nextLine).slice(0, 60)}"`);
        try { fs.writeFileSync(path.join(a.dir, "script-fitted.json"), JSON.stringify(a.script.lines)); } catch { /* */ }
        return { ...vAll, wav: pvWav, words: vAll.words.filter((x) => x.end <= cut.t + 0.01), duration: endT };
      }
      if (FP) {
        // the full video of a bought preview: the same fitted script (no new fit), its staging of the first lines reused
        try { const r = await fetch(`${liveUrl(FP, "preview-keep.json")}?t=${Date.now()}`, { headers: LH() }); const keep = r.ok ? await r.json() : null;
          if (keep?.full?.length) { a.script.lines.splice(0, a.script.lines.length, ...keep.full); PVDIR.set(a.dir, { from: FP, keep });
            // (owner 2026-11-29) the same voice take the preview played: the full video opens with exactly those seconds
            const tk = await takeOf(FP, a.dir, log);
            if (tk) { try { fs.writeFileSync(path.join(a.dir, "script-fitted.json"), JSON.stringify(a.script.lines)); } catch { /* */ } log(`threejs: the full video uses the free preview's own voice take (${tk.duration.toFixed(1)} s): no new voice`); return tk; } log(`threejs: the full video of free preview ${FP.slice(0, 8)}: its fitted script (${keep.full.length} lines) and its staging of lines 1-${keep.lines?.length ?? "?"} reused`); } }
        catch (e) { log(`threejs: the free preview's kept work was not found (${e?.message ?? e}): a fresh fit`); }
      }
      if (!PVDIR.has(a.dir)) await fitScript(a.script, want, a.L, log);
      let v = await (voiceImpl ?? oneVoice)(a);
      // still short after the voice (it read faster): the lines are extended once more by what is missing, voiced again
      if (PVDIR.get(a.dir) !== "preview" && (Number(v.duration) < LENGTH.minSec - 0.5 || Number(v.duration) < want - 2)) {
        log(`threejs: the voice is ${Number(v.duration).toFixed(1)} s for a ${want} s order: more lines, a new take`);
        await fitScript(a.script, want, a.L, log, { wps: wordsOf2(a.script.lines) / Math.max(1, Number(v.duration)) });
        v = await (voiceImpl ?? oneVoice)(a);
      }
      if (Number(v.duration) < LENGTH.minSec - 0.5) throw Object.assign(new Error(`the voice is ${Number(v.duration).toFixed(1)} s: under the ${LENGTH.minSec} s minimum`), { code: "VOICE_SHORT" });
      // the fitted lines are kept next to the take: a resumed run reuses the take, so it must get the same lines back
      try { fs.writeFileSync(path.join(a.dir, "script-fitted.json"), JSON.stringify(a.script.lines)); } catch (e) { log(`threejs: the fitted lines were not saved: ${e?.message ?? e}`); }
      if (VC) { try {
        fs.mkdirSync(path.join(VC, "files"), { recursive: true });
        for (const f of ["voice", "voice-record.json", "script-fitted.json", "mix.m4a"]) if (fs.existsSync(path.join(a.dir, f))) fs.cpSync(path.join(a.dir, f), path.join(VC, "files", f), { recursive: true });
        fs.writeFileSync(path.join(VC, "v.json"), JSON.stringify({ lines: a.script.lines, v: { ...v, wav: v.wav ? path.relative(a.dir, v.wav) : v.wav } }));
      } catch (e) { log(`threejs: local cache: the voice was not saved (${e?.message ?? e})`); } }
      return v;
    },
    /** the Three.js port: the v2 planner (one round, repairs in code) + stills through the framing gate + repairs */
    async direct({ script, dir, L, card = null, log = console.log, onProgress = null, reviewResume = false }) {
      // (the director review) a resumed review keeps its folder: the stills, the rows, the review's state
      const D = threejsDir(dir); if (!reviewResume) tidy(D);
      // (owner 2026-11-28, run 64409ce7: the paused review's engine folder was not in the pack and the resume found nothing)
      const BK = path.join(dir, "threejs-review");
      if (reviewResume && !fs.existsSync(path.join(D, "review_state.json")) && fs.existsSync(path.join(BK, "review_state.json"))) { fs.rmSync(D, { recursive: true, force: true }); fs.cpSync(BK, D, { recursive: true }); log("threejs: the review's folder restored from the run's pack"); }
      if (reviewResume && !fs.existsSync(path.join(D, "review_state.json"))) throw Object.assign(new Error("the paused review's engine folder is missing"), { code: "REVIEW_LOST" });
      fs.mkdirSync(path.join(D, "voice"), { recursive: true });
      restoreFitted(script, dir, log);
      // THE LIVE FEED (owner 2026-11-27, docs/in-this-town-live-feed.md): written here only, never fatal
      const F = await import("../pod/feed.mjs").then((m) => m.makeFeed({ runId: path.basename(dir), env, log })).catch(() => null);
      if (reviewResume) await F?.load();
      // (owner 2026-11-29: "after Make my video nothing moved for a while") the visit says at once what it is doing
      if (reviewResume && F?.feed?.review) { try { const acts = JSON.parse(await (await fetch(`${env.SUPABASE_URL}/storage/v1/object/blocky-worlds-renders/threejs-live/${path.basename(dir)}/review_in.json?t=${Date.now()}`, { headers: { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY } })).text()).actions ?? []; const making = acts.some((q) => q?.kind === "continue" && !(F.feed.review.seenIds ?? []).includes(q.id));
        F.feed.review.busy = { ...(F.feed.review.busy ?? { shots: [] }), what: making ? "making" : "shooting", text: making ? "Making your video: starting the video machine" : "Starting the video machine for your change", at: new Date().toISOString() }; await F.review({ ...F.feed.review }); } catch { /* never fatal */ } }
      FEEDS.set(dir, F);
      const prog = (p) => { try { onProgress?.(p); } catch { /* never fatal */ } try { if (p?.stage && p.stage !== "previews" && p.stage !== "fixing") F?.step(p.stage, p.detail ?? ""); else if (p?.stage) F?.step(p.stage, F.feed.step.detail || p.detail || ""); } catch { /* */ } };
      // THE REVIEW PAUSE (owner 2026-11-27): while the renderer waits, the owner's answers (blocky-worlds-api reviewContinue /
      // reviewChange -> threejs-live/<runId>/review_in.json) are copied into the run folder every 2 s for the renderer
      let reviewPoll = null;
      const reviewUrl = `${env.SUPABASE_URL}/storage/v1/object/blocky-worlds-renders/threejs-live/${path.basename(dir)}/review_in.json`;
      const SK = { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY };
      const reviewCopy = async () => { try { const r = await fetch(`${reviewUrl}?t=${Date.now()}`, { headers: { ...SK, "cache-control": "no-cache" } }); if (r.ok) fs.writeFileSync(path.join(D, "review_in.json"), await r.text()); } catch { /* next tick */ } };
      const onFeed = (kind, x) => { try {
        if (kind === "FEEDSHOTS") F?.shots(x);
        else if (kind === "FEEDPICK") F?.pick(x.n, x.v);
        else if (kind === "REVIEW") {
          F?.review(x);
          if (x.open && !x.wait && !reviewPoll) { reviewPoll = "starting"; fs.rmSync(path.join(D, "review_in.json"), { force: true }); fetch(reviewUrl, { method: "DELETE", headers: SK }).catch(() => {}).finally(() => { reviewPoll = setInterval(reviewCopy, 2000); }); }   // a stale answer from an earlier try never counts
          if (!x.open && reviewPoll) { if (typeof reviewPoll !== "string") clearInterval(reviewPoll); reviewPoll = null; }
        } else F?.shot(x.n, x);
      } catch { /* */ } };
      PROG.set(dir, prog);
      prog({ stage: "directing", pct: 10, detail: "starting" });
      fs.writeFileSync(path.join(D, "lines_in.json"), JSON.stringify({ title: script.title, lines: script.lines.map((l) => l.text ?? l) }));
      // the run's voice (paid and timed by the voice step; the runner keeps it in voice-result.json) + the mix
      let voice = null; try { voice = JSON.parse(fs.readFileSync(path.join(dir, "voice-result.json"), "utf8")); } catch { /* none */ }
      const words = wordsOf(voice?.words);
      const stop = async (reason, extra = {}) => { await endPod(dir, L, log); return { plan: null, report: { finished: { reason, ...extra } } }; };
      if (!words.length) return stop("the Three.js engine found no timed voice (voice-result.json)");
      fs.writeFileSync(path.join(D, "voice", "words.json"), JSON.stringify(words));
      const mix = fs.existsSync(path.join(dir, "mix.m4a")) ? path.join(dir, "mix.m4a") : voice?.wav ? path.join(dir, ...String(voice.wav).split(/[\\/]/)) : null;
      if (mix) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", mix, "-ar", "48000", "-ac", "2", path.join(D, "voice", "audio_mix.wav")]);
      // the pod (started with the voice; a "Try again" that reused its voice starts it here)
      let pod = null;
      if (finalOn === "pod") {
        try { pod = await ensurePod(dir, L, log); } catch (e) { PODS.delete(dir); return stop(`no working GPU pod: ${String(e?.message ?? e).slice(0, 300)}`); }
        const C = await client();
        C.savePod(pod, path.join(D, "pod.json"));   // the planner / renderer processes open it from here
        // THE CAST TO THE POD NOW, while the planner works (the first stills round then waits for no files)
        try {
          const CAST = path.join(ROOT, "reference", "blocky-worlds", "threejs", "cast2");
          const cast = fs.readdirSync(CAST).filter((f) => /\.(glb|json)$/.test(f) && !f.startsWith("_")).map((f) => `reference/blocky-worlds/threejs/cast2/${f}`);
          await C.preload(pod, cast, log);
        } catch (e) { log(`threejs: cast preload skipped (${String(e?.message ?? e).slice(0, 120)})`); }
      }
      const cap = Math.min(cfg.runCapUsd ?? 1, Number(card?.cap_usd) > 0 ? Number(card.cap_usd) : Infinity);
      // (local test mode) the same fitted script before: its plan, copied back (no planner call)
      const PLC = env.THREEJS_LOCAL_CACHE ? path.join(env.THREEJS_LOCAL_CACHE, "plan", cacheKey(["plan", script.title ?? "", script.lines.map((l) => String(l.text ?? l).trim())])) : null;
      const PLAN_FILES = ["plan.json", "objects.json", "rows.json", "rows_planner.json", "script.json", "checks.json", "built_props.json", "built_monsters.json", "built_places.json", "dress_prims.json", "dressed.json", "places"];
      let planCached = false;
      if (!reviewResume && PLC && fs.existsSync(path.join(PLC, "rows.json"))) { for (const f of PLAN_FILES) if (fs.existsSync(path.join(PLC, f))) fs.cpSync(path.join(PLC, f), path.join(D, f), { recursive: true }); planCached = true; log("threejs: local cache: the saved plan for this script, no planner call"); }
      if (!reviewResume && !planCached && PLC && env.THREEJS_LOCAL_CACHE_ONLY === "1") return stop(`local test (saved copies only): no saved plan for this script; nothing paid`);
      if (!reviewResume && !planCached) {
        L.check?.("threejs planner", 0.35, { agent: true });   // the worst case of one planner round, before it is sent
        const a = await run(node, [path.join(PORT, "storyV2.mjs"), "--name", "run", "--out", D, "--lines-file", path.join(D, "lines_in.json"), "--cap", String(Math.min(0.35, cap)), "--yes", ...(PVDIR.get(dir) === "preview" ? ["--model", env.THREEJS_PREVIEW_PLANNER ?? "claude-haiku-5-5"] : [])], childEnv(pod), log, prog);
        const calls = fs.existsSync(path.join(D, "calls.json")) ? JSON.parse(fs.readFileSync(path.join(D, "calls.json"), "utf8")) : [];
        book(dir, L, "threejs_planner", calls.reduce((s, c) => s + (Number(c.usd) || 0), 0));
        // (2026-11-29) the REASON is the error's first line, not the end of its stack trace
        if (a.code !== 0) { const why = String(a.err ?? "").split(/\r?\n/).find((l) => /error|refus|invalid|limit|cap|credit/i.test(l) && !/^\s+at /.test(l)) ?? String(a.err ?? "").slice(-300); return stop(`the Three.js planner failed: ${why.trim().slice(0, 400)}`); }
        if (PLC) { try { fs.mkdirSync(PLC, { recursive: true }); for (const f of PLAN_FILES) if (fs.existsSync(path.join(D, f))) fs.cpSync(path.join(D, f), path.join(PLC, f), { recursive: true }); } catch (e) { log(`threejs: local cache: the plan was not saved (${e?.message ?? e})`); } }
      }
      // (owner 2026-11-29) STAGE FIRST, THEN FILM: the stager (port/stager.mjs) directs every line again (the picture, the
      // floor plan, the camera, the parts), checks it in code, looks at the 4-frame strips and re-stages; the planner's rows
      // are kept when it fails. Owner only, switched on by THREEJS_STAGER=1 (local test mode). At most $1.00 of the $1.50.
      const staged = !reviewResume && env.THREEJS_STAGER !== "0";   // (owner 2026-11-29: the new directing on the owner path; THREEJS_STAGER=0 turns it off)
      if (staged) {
        L.check?.("threejs stager", 1.0, { agent: true });
        prog({ stage: "directing", pct: 40, detail: "staging every line" });
        // (the free preview) one light staging pass, no look rounds, its own small budget; the full video of a bought preview
        // starts from the preview's staging of the first lines
        const isPV = PVDIR.get(dir) === "preview", fromPV = typeof PVDIR.get(dir) === "object" ? PVDIR.get(dir) : null;
        if (fromPV?.keep?.board && fromPV.keep.partialLine != null) fromPV.keep.board = fromPV.keep.board.filter((b) => Number(b?.line) <= Number(fromPV.keep.partialLine));   // (board lines count from 1: the cut line is partialLine + 1)
        if (fromPV?.keep?.board?.length && !fs.existsSync(path.join(D, "stage_board.json"))) { fs.writeFileSync(path.join(D, "stage_board.json"), JSON.stringify({ lines: fromPV.keep.board, looked: 0 })); log(`threejs: the free preview's staging of ${fromPV.keep.board.length} line(s) is continued`); }
        // (local test) a staging saved for this script before is continued: only its missing lines are staged again
        if (PLC && fs.existsSync(path.join(PLC, "stage_board.json")) && !fs.existsSync(path.join(D, "stage_board.json"))) { fs.copyFileSync(path.join(PLC, "stage_board.json"), path.join(D, "stage_board.json")); log("threejs: local cache: a saved staging for this script is continued"); }
        const st = await run(node, [path.join(PORT, "stager.mjs"), "--dir", D, "--yes", "--continue", "--no-final-strips", "--costs", path.join(dir, "costs.json"), ...(isPV ? ["--look", "0", "--model", "claude-sonnet-5-5", "--effort", "low", "--cap", "0.3", "--directing", "0.07", "--stage-cap", "0.07"] : [])], childEnv(pod), log, prog);
        if (PLC && fs.existsSync(path.join(D, "stage_board.json"))) try { fs.copyFileSync(path.join(D, "stage_board.json"), path.join(PLC, "stage_board.json")); } catch { /* */ }
        try { book(dir, L, "threejs_stager", Number(JSON.parse(fs.readFileSync(path.join(D, "stage_cost.json"), "utf8")).directing) || 0); } catch { /* nothing was spent */ }
        if (st.code !== 0) { log(`threejs: the stager failed (${String(st.err ?? "").split(/\r?\n/).find((l) => l.trim()) ?? ""}): the planner's rows are used`); if (fs.existsSync(path.join(D, "rows_before_stager.json"))) fs.copyFileSync(path.join(D, "rows_before_stager.json"), path.join(D, "rows.json")); }
      }
      L.check?.("threejs ai look", reviewResume ? 0.6 : 0.2);   // the AI look; a resumed review: up to 15 AI-fixed shots at $0.036
      // THE DIRECTOR REVIEW (owner 2026-11-28; docs/in-this-town-live-feed.md "The director review"): with the live feed the
      // renderer pauses after the stills (exit 10): the review waits for the customer, the pod stops. A resumed review
      // applies the customer's actions (threejs-live/<runId>/review_in.json) and pauses again, or makes the video on
      // "Make my video". Actions sent while it worked are taken in the same visit (no new pod start).
      // (owner 2026-11-29) only a run whose page shows the review pauses for it (card.review_ui from the API, a bought free
      // preview, a review already open); an order from the old page goes straight on to its video, as before the review
      const director = !!F && !!env.SUPABASE_URL && (reviewResume || await wantsReview(path.basename(dir), card, log));
      const seenOf = () => { try { return JSON.parse(fs.readFileSync(path.join(D, "review_state.json"), "utf8")).st?.seen ?? []; } catch { return []; } };
      const unseen = () => { try { const a = JSON.parse(fs.readFileSync(path.join(D, "review_in.json"), "utf8")); const seen = new Set(seenOf()); return (a.actions ?? []).some((q) => q?.id && !seen.has(q.id)); } catch { return false; } };
      let b = null;
      for (let k = 0; k < 8; k++) {
        const resume = reviewResume || k > 0;
        if (resume) await reviewCopy();
        // (on the pod path the same run also writes the final's segment jobs: the stills + repairs are not done twice)
        b = await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--ai", resume || staged || PVDIR.get(dir) === "preview" ? "0" : "5", "--yes", ...(PVDIR.get(dir) === "preview" ? ["--made", "--no-stills"] : director ? ["--director", ...(resume ? ["--resume"] : [])] : ["--made"]), ...(finalOn === "pod" ? ["--final", "--jobs-only"] : [])], childEnv(pod), log, prog, onFeed);
        try { book(dir, L, "threejs_ai_look", JSON.parse(fs.readFileSync(path.join(D, "review_usd.json"), "utf8")).usd ?? 0); fs.rmSync(path.join(D, "review_usd.json"), { force: true }); } catch { /* none */ }
        // A VISIT THAT BREAKS (owner 2026-11-28: "if a re-shoot fails, only that shot fails"): the folder goes back to the
        // last pause, the actions of this visit are marked "couldn't be done" (a paid one is given back), the review waits again
        if (resume && b.code !== 10 && b.code !== 0) {
          log(`threejs: a review visit broke (exit ${b.code}): the review is put back as it was`);
          const actions = (() => { try { return JSON.parse(fs.readFileSync(path.join(D, "review_in.json"), "utf8")).actions ?? []; } catch { return []; } })();
          if (fs.existsSync(path.join(BK, "review_state.json"))) { fs.rmSync(D, { recursive: true, force: true }); fs.cpSync(BK, D, { recursive: true }); }
          try { const SF = path.join(D, "review_state.json"), S0 = JSON.parse(fs.readFileSync(SF, "utf8")), seen = new Set(S0.st.seen ?? []); let back = 0;
            for (const q of actions) { if (!q?.id || seen.has(q.id) || q.kind === "continue") continue; S0.st.seen.push(q.id); if (q.paid) back += 1; if (q.kind === "aifix") back += Number(q.charged) || 0;
              if (q.n) S0.st.notes.push({ n: Number(q.n), note: String(q.note ?? q.words ?? q.quick ?? "the AI fix").slice(0, 300), state: "skipped", why: "Something broke on our side while re-shooting this shot. The old shot is kept; try again." }); }
            S0.st.owed = (S0.st.owed ?? 0) + back; fs.writeFileSync(SF, JSON.stringify(S0));
            const O = path.join(D, "review_owed.json"), o = fs.existsSync(O) ? JSON.parse(fs.readFileSync(O, "utf8")) : { total: 0 }; fs.writeFileSync(O, JSON.stringify({ ...o, total: (o.total ?? 0) + back }));
            // (owner 2026-11-29) a "Make my video" that broke is SAID: the chat shows why and asks to press it again
            const madeTried = actions.some((q) => q?.kind === "continue" && !seen.has(q.id));
            const why = String(b.err ?? "").split(/\r?\n/).find((l) => /REFUSED|error|failed/i.test(l)) ?? "";
            if (F?.feed?.review) { F.feed.review.notes = [...(F.feed.review.notes ?? []), ...S0.st.notes.slice(-actions.length).filter((x) => x.state === "skipped"), ...(madeTried ? [{ n: 0, note: "Make my video", state: "skipped", why: `We couldn't make the video this time${why ? ` (${why.replace(/^\[[^\]]*\]\s*/, "").slice(0, 120)})` : ""}. Your shots are as you left them: press Make my video again.` }] : [])]; F.feed.review.busy = null; F.feed.review.seen = S0.st.seen.length; for (const s of F.feed.shots ?? []) s.busy = false; await F.review({ ...F.feed.review, wait: true, open: true, help: madeTried ? "The video couldn't be made this time. Press Make my video again." : F.feed.review.help, shots: (F.feed.shots ?? []).map((s) => ({ n: s.n, flag: s.flag, quick: s.quick })) }); }
          } catch (e) { log(`threejs: marking the broken visit failed: ${e?.message ?? e}`); }
          b = { code: 10, err: "" };
          break;
        }
        if (b.code !== 10) break;
        await reviewCopy();
        if (!unseen()) break;   // the review waits: nothing new
        log("threejs: the review got new actions while it worked: taking them now");
      }
      if (reviewPoll && typeof reviewPoll !== "string") clearInterval(reviewPoll); reviewPoll = null;
      await F?.flush();
      // the credits owed back since the last visit (AI-fix shots it couldn't improve, paid fixes not made): the runner gives them
      let owed = 0;
      try { const o = JSON.parse(fs.readFileSync(path.join(D, "review_owed.json"), "utf8")).total ?? 0, F2 = path.join(D, "review_refunded.json"), done = fs.existsSync(F2) ? JSON.parse(fs.readFileSync(F2, "utf8")).total ?? 0 : 0; owed = Math.max(0, o - done); fs.writeFileSync(F2, JSON.stringify({ total: o })); } catch { /* none owed */ }
      if (b?.code === 10) {
        // the menus for the API's reviewScene, the credits owed back since the last pause, then the pod stops
        try { await fetch(`${env.SUPABASE_URL}/storage/v1/object/blocky-worlds-renders/threejs-live/${path.basename(dir)}/review_menu.json`, { method: "POST", headers: { ...SK, "Content-Type": "application/json", "x-upsert": "true" }, body: fs.readFileSync(path.join(D, "review_menu.json")) }); } catch (e) { log(`threejs: review menu upload failed: ${e?.message ?? e}`); }
        // the engine's folder is kept INSIDE the run's folder, so the pack the runner uploads has it (stills, rows, state)
        try { fs.rmSync(BK, { recursive: true, force: true }); fs.cpSync(D, BK, { recursive: true, filter: (src) => !/[\\/]final([\\/]|$)/.test(path.relative(D, src)) }); } catch (e) { log(`threejs: backing up the review failed: ${e?.message ?? e}`); throw Object.assign(new Error("the review could not be saved"), { code: "REVIEW_SAVE" }); }
        await parkPod(dir, L, log);
        log(`threejs: THE REVIEW WAITS for the customer (the pod ${WARM.has(dir) ? `stays warm ${WARM_MIN} min` : "is stopped"})${owed ? `; ${owed} credit(s) to give back` : ""}`);
        return { plan: null, pause: true, owed, report: { finished: { reason: "review paused" } } };
      }
      const R = fs.existsSync(path.join(D, "render_result.json")) ? JSON.parse(fs.readFileSync(path.join(D, "render_result.json"), "utf8")) : null;
      book(dir, L, "threejs_ai_look", R?.aiUsd ?? 0);
      // LEARN FROM ORDERS (owner 2026-11-27): a refused or weak order logs what was missing (port/gaps.mjs); never fatal
      try {
        const fb = (R?.repairs ?? []).filter((x) => x.step === "safe shot").length;
        if (R && (R.refused || fb >= 3) && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
          const { gapsOf } = await import("../port/gaps.mjs"), g = gapsOf(D), runId = path.basename(dir), day = new Date().toISOString().slice(0, 10);
          const body = JSON.stringify({ runId, day, verdict: R.refused ? "refused" : "weak", refusedWhy: R.refusedWhy ?? null, fallbacks: fb, gaps: g.gaps });
          await fetch(`${env.SUPABASE_URL}/storage/v1/object/blocky-worlds-renders/threejs-gaps/${day}/${runId}.json`, { method: "POST", headers: { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", "x-upsert": "true" }, body });
          log(`threejs: ${g.gaps.length} gap(s) logged for the weekly list`);
        }
      } catch (e) { log(`threejs: gaps not logged (${String(e?.message ?? e).slice(0, 120)})`); }
      if (!R) return stop(`the Three.js stills failed: ${b.err.slice(-300)}`);
      // REFUSED (a key shot or over 10% still failing after the repairs): no plan -> the runner fails the run -> the refund
      if (R.refused) return { ...(await stop(`Three.js gate: ${R.refusedWhy}`, { code: "QUALITY_GATE" })), report: { finished: { code: "QUALITY_GATE", reason: `Three.js gate: ${R.refusedWhy}` }, threejs: R } };
      prog({ stage: "fixing", pct: 62, detail: `${R.stillsPass ?? "?"} of ${R.rows} shots pass` });
      return { plan: { shots: Array.from({ length: R.rows }, (_, i) => ({ id: i + 1 })), bible: { homes: { threejs: true } } }, owed, report: { threejs: R, repairs: R.repairs, pod: pod ? { id: pod.id, gpu: pod.gpu, readyS: pod.readyS } : null }, threejs: { dir: D } };
    },
    /** the final: on the same GPU pod (one more pod if that one died), the mp4 back here; the pod always terminated */
    async final({ dir, L, log = console.log }) {
      const D = threejsDir(dir), prog = PROG.get(dir) ?? (() => {});
      L.check?.("threejs final", cfg.threejsFinalWorstUsd ?? 0.25);   // the spend guard before paying for the GPU
      try {
        let r;
        // (2026-11-29, local run 927da61e) after a director review the final never refuses again (--made)
        const made = fs.existsSync(path.join(D, "review_state.json")) ? ["--made"] : [];
        if (finalOn === "local") r = await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--final", "--ai", "0", ...made], childEnv(), log);
        else {
          const haveJobs = fs.existsSync(path.join(D, "final")) && fs.readdirSync(path.join(D, "final")).some((s) => /^seg\d+$/.test(s));
          r = haveJobs ? { code: 0, err: "" } : await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--final", "--jobs-only", "--ai", "0", ...made], childEnv(), log);
          if (r.code !== 0) throw Object.assign(new Error(`the Three.js final jobs failed: ${r.err.slice(-300)}`), { code: "RENDER_FAILED" });
          const C = await client(), segDirs = fs.readdirSync(path.join(D, "final")).filter((s) => /^seg\d+$/.test(s)).sort().map((s) => path.join(D, "final", s));
          const go = async (pod) => C.final(pod, { segDirs, audio: path.join(D, "voice", "audio_mix.wav"), out: D }, { onProgress: (d, n) => n && prog({ stage: "rendering", pct: 62 + 30 * (d / n), detail: `${Math.min(d, n - 1)} of ${n - 1} parts` }) });
          prog({ stage: "rendering", pct: 62, detail: "rendering the video" });
          let pod = await ensurePod(dir, L, log);
          if (fs.existsSync(path.join(D, "pod.json"))) { const st = await C.openPod(path.join(D, "pod.json")); pod.box.next = st.box.next; pod.box.sent = st.box.sent; pod.file = st.file; }   // the slots the renderer used
          try { await go(pod); }
          catch (e) {   // the pod died / failed: one fresh pod (it starts with nothing: the files go again)
            log(`threejs: the final failed on pod ${pod.id} (${String(e.message).slice(0, 160)}): one more pod`);
            await endPod(dir, L, log);
            L.check?.("threejs final retry", cfg.threejsFinalWorstUsd ?? 0.25);
            pod = await ensurePod(dir, L, log); await go(pod);
          }
          r = { code: 0, err: "" };
        }
        const f = path.join(D, "video.mp4");
        if (r.code !== 0 || !fs.existsSync(f)) throw Object.assign(new Error(`the Three.js final failed: ${r.err.slice(-300)}`), { code: "RENDER_FAILED" });
        // (owner 2026-11-27, live run 31772b4e: 3 black stretches shipped) NO BLACK OR BLOWN-OUT FRAMES, EVER: the finished
        // video is read frame by frame; a run of them fails the video (the runner refunds it)
        // (owner 2026-11-29, "The Curtains Stay Closed": a night story refused as "too dark") only truly black frames (a
        // failed render reads ~0-10) or blown-out ones fail a video; a dark night picture is the story's own look
        const bad = badFrames(f, { black: 10 }).filter((b) => b.kind !== "too dark");
        if (bad.length) throw Object.assign(new Error(`the finished video has ${bad.length} black / blown-out stretch(es): ${bad.slice(0, 4).map((b) => `${b.kind} ${b.t0.toFixed(1)}-${b.t1.toFixed(1)} s`).join(", ")}`), { code: "RENDER_FAILED" });
        log("threejs: final check: no black or blown-out frames");
        if (PVDIR.get(dir) === "preview") {
          const runId = path.basename(dir), info = PREVIEWS.get(runId) ?? {};
          let full = null; try { full = JSON.parse(fs.readFileSync(path.join(dir, "script-full.json"), "utf8")); } catch { /* */ }
          let board = null; try { board = JSON.parse(fs.readFileSync(path.join(D, "stage_board.json"), "utf8")).lines; } catch { /* */ }
          const dur = (() => { try { return Number(String(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout).trim()) || null; } catch { return null; } })();
          PREVIEWS.set(runId, { ...info, stoppedAt: dur != null ? +Math.min(10, dur).toFixed(1) : 10 });
          try { await fetch(liveUrl(runId, "preview-keep.json"), { method: "POST", headers: { ...LH(), "Content-Type": "application/json", "x-upsert": "true" }, body: JSON.stringify({ full, lines: info.lines ?? null, board, partialLine: info.partialLine ?? null, cutAt: info.cutAt ?? null, at: new Date().toISOString() }) }); log(`threejs: the free preview's work is kept (the whole script, the staging of ${board?.length ?? 0} line(s))`); } catch (e) { log(`threejs: the preview's work was not kept: ${e?.message ?? e}`); }
        }
        prog({ stage: "finishing", pct: 93, detail: "finishing up" });
        try { await FEEDS.get(dir)?.video(); } catch { /* never fatal */ }
        return { final: f, noMusic: null, frames: null, jobs: null, wallSec: null, gate: null, cuts: null, mix: null };
      } catch (e) {
        // (2026-11-29, local run 927da61e) a final that breaks after "Make my video": the runner keeps the review, and the
        // chat's review OPENS again with the reason, so the button can be pressed again (it stayed closed before)
        const F = FEEDS.get(dir);
        if (F?.feed?.review) { try { const why = String(e?.message ?? e).replace(/^the Three\.js final failed:\s*/, "").split(/\r?\n/).find((l) => l.trim()) ?? ""; F.feed.review.notes = [...(F.feed.review.notes ?? []), { n: 0, note: "Make my video", state: "skipped", why: `We couldn't make the video this time${why ? ` (${why.slice(0, 120)})` : ""}. Your shots are as you left them: press Make my video again.` }]; F.feed.review.busy = null; for (const s of F.feed.shots ?? []) s.busy = false; await F.review({ ...F.feed.review, wait: true, open: true, help: "The video couldn't be made this time. Press Make my video again.", shots: (F.feed.shots ?? []).map((s) => ({ n: s.n, flag: s.flag, quick: s.quick })) }); } catch { /* never fatal */ } }
        throw Object.assign(e, { code: e.code ?? "RENDER_FAILED" });
      }
      finally { await endPod(dir, L, log); }
    },
    /** our pods left by a run that died between its steps (older than maxMin): terminated */
    async sweepPods(opts = {}) { if (finalOn !== "pod") return 0; const C = await client(); return C.sweep(opts); },
  };
}
