// A CUSTOMER ORDER, HANDS-OFF (owner test 2026-11-26): typed idea -> (idea suggestion) -> the Director's storyboard (our
// production Director code, gpt-5-mini with the Claude backup) -> (one chat edit) -> script -> voice (free Kokoro; the
// ElevenLabs "roblox-story" price is estimated) -> places + casting + shots (the planner on the engine's menu; missing places
// built from kit parts) -> render (laptop GPU) -> automatic checks + the story judge -> automatic retries (each failed shot
// re-planned at most 2 times) -> the final MP4, a contact sheet and a cost report. No hand fixes.
//   node scripts/threejsEngine/order/runOrder.mjs --name t1 --idea "..." --length 60 [--suggest "a scary story"]
//        [--revise "make the ending crazier" --from t1] [--cap 1.5] --yes
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ROOT } from "./menu.mjs";
import { planShots, fixRows } from "./planner.mjs";
import { compileShots, segmentJobs, buildPlace } from "./compile.mjs";
import { judgeShots, judgeCheap, JUDGE_MODEL, CHEAP_MODEL } from "./judgeShots.mjs";
import { localVoice, mix } from "../story/pipeline.mjs";

const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const NAME = arg("name"), LENGTH = Number(arg("length", 60)), CAP = Number(arg("cap", 1.5));
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", NAME);
fs.mkdirSync(OUT, { recursive: true });
const T_START = Date.now();
const say = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}`; console.log(l); fs.appendFileSync(path.join(OUT, "run.log"), l + "\n"); };
const save = (f, v) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, 1));
if (!has("yes")) { console.log("dry run: add --yes (paid LLM calls: Director ~$0.01, ideas ~$0.01, shot plan ~$0.10, judge ~$0.01 a shot)"); process.exit(0); }

// keys: only these two, and never the Supabase ones (nothing is written to production)
const ENV = fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/);
const keyOf = (k) => (ENV.find((l) => l.startsWith(`${k}=`)) ?? "").slice(k.length + 1).trim().replace(/^["']|["']$/g, "");
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENAI_KEY = keyOf("OPENAI_API_KEY"), ANTHROPIC_KEY = keyOf("ANTHROPIC_API_KEY");
process.env.ANTHROPIC_API_KEY = ANTHROPIC_KEY;   // the Director's Claude backup (production has it too)

// ---------------------------------------------------------------- the ledger (every step: seconds + $)
const steps = [];
const spent = () => steps.reduce((a, s) => a + (s.usd ?? 0), 0);
const step = (name, o) => { steps.push({ step: name, ...o }); save("ledger.json", { steps, llmUsd: +spent().toFixed(4) }); };
const meter = { check: (usd, what) => { if (spent() + usd > CAP) throw Object.assign(new Error(`spend cap $${CAP}: ${what} could pass it`), { capped: true }); }, add: () => {} };
const GPU_PER_H = 0.58, ELEVEN_PER_CHAR = 0.0226 / 257;   // RunPod 16 GB serverless; our measured "roblox-story" take

// ---------------------------------------------------------------- 0. the idea suggestion (only when the customer asks for one)
let idea = arg("idea");
if (has("suggest")) {
  const { writeTopicIdeas } = await import(pathToFileURL(path.join(ROOT, "supabase", "functions", "_shared", "blockyWorlds", "llm.js")).href);
  const { KIT_PREFER } = await import(pathToFileURL(path.join(ROOT, "supabase", "functions", "_shared", "blockyWorlds", "studioBuilds.js")).href);
  const t = Date.now();
  const r = await writeTopicIdeas({ apiKey: ANTHROPIC_KEY, provider: "anthropic", topic: arg("suggest"), mood: "horror", seed: 0, avoid: [], meter, board: KIT_PREFER });
  const pick = r.ideas[0];   // hands-off: the customer takes the first card
  idea = `${pick.opener} ${pick.premise ?? ""}`.trim();
  save("ideas.json", r.ideas);
  step("idea suggestion", { seconds: (Date.now() - t) / 1000, usd: r.costUsd, model: "claude-haiku-5-5 (MODELS.ideas)", detail: `${r.ideas.length} cards for "${arg("suggest")}"; picked #1: ${idea}` });
  say(`ideas: ${r.ideas.length} cards ($${r.costUsd}); picked: ${idea}`);
}

// ---------------------------------------------------------------- 1. the Director (production code, Claude Sonnet, in-memory store)
const { makeOrderDirector, wordCount, wordsFor, narrationOf, DIRECTOR_MODEL } = await import("./director.mjs");
let lastCall = null;
const DIR = makeOrderDirector({ meter, onCall: (c) => { lastCall = c; } });
let draft;
if (has("from")) {
  const prev = JSON.parse(fs.readFileSync(path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", arg("from"), "draft.json"), "utf8"));
  DIR.adopt(prev); draft = prev; idea = prev.idea;
  say(`draft from ${arg("from")}: "${prev.title}" (${wordCount(prev)} words)`);
} else {
  const t = Date.now();
  draft = await DIR.plan({ idea, lengthSec: LENGTH });
  step("Director storyboard", { seconds: (Date.now() - t) / 1000, usd: lastCall.usd, model: DIRECTOR_MODEL, tokens: lastCall.usage, detail: `${draft.scenes.length} scenes, ${wordCount(draft)} words (budget ${wordsFor(LENGTH)})` });
  say(`Director: "${draft.title}" ${draft.scenes.length} scenes, ${wordCount(draft)} words ($${lastCall.usd})`);
}
if (has("revise")) {
  const t = Date.now();
  const r = await DIR.revise(draft.id, arg("revise"), LENGTH);
  draft = r.draft;
  step("Director chat edit", { seconds: (Date.now() - t) / 1000, usd: lastCall.usd, model: DIRECTOR_MODEL, tokens: lastCall.usage, detail: `"${arg("revise")}" -> ${r.reply}; ${wordCount(draft)} words` });
  say(`Director edit: ${r.reply} (${wordCount(draft)} words, $${lastCall.usd})`);
}
// THE LENGTH FIT (automatic): the narration within 8% of the voice's word budget, else one automatic resize
async function fitWords(target, why) {
  const n = wordCount(draft);
  if (Math.abs(n - target) / target <= 0.08) return false;
  const t = Date.now();
  const r = await DIR.revise(draft.id, `Make the whole narration about ${target} words in total (it is ${n} now${why ? `; ${why}` : ""}). ${n < target ? "Add words to the scenes that need more" : "Cut words"}; keep the story, every scene's meaning, the scene ids and the twist in the last scene(s).`, LENGTH);
  draft = r.draft;
  step("length fit (automatic Director edit)", { seconds: (Date.now() - t) / 1000, usd: lastCall.usd, model: DIRECTOR_MODEL, tokens: lastCall.usage, detail: `${n} -> ${wordCount(draft)} words (target ${target})` });
  say(`length fit: ${n} -> ${wordCount(draft)} words (target ${target})`);
  return true;
}
await fitWords(wordsFor(LENGTH));
save("draft.json", draft);

// ---------------------------------------------------------------- 2. the script + 3. the voice (Kokoro at speed 1.0)
let lines, scenes, V, W, chars, t = Date.now();
fs.mkdirSync(path.join(OUT, "voice"), { recursive: true });
function voiceNow() {
  lines = narrationOf(draft).split("\n").map((l) => l.trim()).filter(Boolean);
  scenes = lines.length > draft.scenes.length ? [{ narration: lines[0], visual: draft.scenes[0].visual, camera: "wide establishing", seconds: 2 }, ...draft.scenes] : draft.scenes;
  V = localVoice({ lines, dir: path.join(OUT, "voice"), speed: 1.0 });
  W = V.words; chars = lines.join("\n").length;
}
voiceNow();
const dur0 = W.at(-1).end + 0.6;
if ((dur0 < LENGTH * 0.9 || dur0 > LENGTH * 1.08) && await fitWords(Math.round(wordCount(draft) * LENGTH / dur0), `the voice came out ${dur0.toFixed(1)} s for a ${LENGTH} s video`)) { save("draft.json", draft); voiceNow(); }
save("script.json", { title: draft.title, lines, words: wordCount(draft) });
step("voice", { seconds: (Date.now() - t) / 1000, usd: 0, detail: `Kokoro am_liam speed 1.0 (free, laptop) ${W.length} words, ${W.at(-1).end.toFixed(1)} s`, elevenEstimateUsd: +(chars * ELEVEN_PER_CHAR).toFixed(4), chars });
say(`voice: ${W.length} words, ${W.at(-1).end.toFixed(1)} s; ElevenLabs would cost ~$${(chars * ELEVEN_PER_CHAR).toFixed(4)} (${chars} chars)`);

// ---------------------------------------------------------------- 4. places + casting + monster + shots, THE PLAN CHECK before render
t = Date.now();
let P = await planShots({ apiKey: ANTHROPIC_KEY, scenes, meter, log: say, buildFn: (b) => buildPlace(b) });
for (const c of P.calls) step(c.what, { seconds: c.seconds, usd: c.usd, model: c.model, tokens: c.usage });
let plan = P.plan, built = P.built;
save("plan.json", plan); save("plan_check.json", { rounds: P.rounds, left: P.problems });
const M = plan.monster;
const groups = plan.rows.filter((r) => r.group).map((r) => `${r.group.n} ${r.group.kind}`);
const builtLog = [
  M.needed ? `monster "${M.name}": ${M.base}, ${M.size ?? "default"} tall, ${M.color}${M.color2 ? "/" + M.color2 : ""}, ${M.eyes.n} ${M.eyes.color} eyes (glow ${M.eyes.glow}), mouth ${M.mouth}, ${M.horns} horns` : "no monster",
  ...(plan.builds ?? []).map((b) => `place ${b.id} (${b.kind}${b.base ? ` on ${b.base}` : ""}): ${b.what}; props ${b.props.map((p) => p.kind).join(", ") || "none"}${built[b.id] ? "" : " [FAILED to build]"}`),
  `background cast: ${groups.length} group shot(s) (${[...new Set(groups)].join(", ") || "none"})`,
  ...(plan.stand_ins ?? []).map((s) => `stand-in: ${s.story} -> ${s.cast}`)];
say(`built by the pipeline: ${builtLog.join(" | ")}`);

// ---------------------------------------------------------------- 5. render (segments) + 6. checks + judge, 7. retries
const RUN = path.join(ROOT, "scripts", "threejsEngine", "render", "run.mjs"), VERIFY = path.join(ROOT, "scripts", "threejsEngine", "checks", "verify.mjs");
let renderS = 0, frames = 0;
function renderAll(shots, END, tag) {
  const segs = segmentJobs(shots, { W, built, monster: M });
  const files = [];
  for (const s of segs) {
    const d = path.join(OUT, "segs", `seg${String(s.seg).padStart(2, "0")}`), jf = path.join(d, "job.json"), body = JSON.stringify(s.job);
    fs.mkdirSync(d, { recursive: true });
    const same = fs.existsSync(jf) && fs.readFileSync(jf, "utf8") === body && fs.existsSync(path.join(d, "video.mp4"));
    if (!same) {
      fs.writeFileSync(jf, body);
      const r = spawnSync("node", [RUN, "--job", jf, "--out", d, "--video", "--check"], { encoding: "utf8", maxBuffer: 1 << 26 });
      if (r.status) throw new Error(`segment ${s.seg} render failed: ${(r.stderr || r.stdout).slice(-800)}`);
      const tm = JSON.parse(fs.readFileSync(path.join(d, "timing.json"), "utf8"));
      renderS += tm.renderS + (tm.encodeTailS ?? 0) + (tm.loadS ?? 0); frames += tm.frames;
      say(`${tag}: segment ${s.seg} (${s.job.set.kind === "suburb" ? "street" : path.basename(s.job.set.payload, ".json")} ${s.job.set.time}, ${s.job.shots.length} shots, ${s.job.duration.toFixed(1)} s) rendered in ${tm.totalS.toFixed(0)} s (${tm.msPerFrame} ms/frame)`);
    }
    files.push({ d, s });
  }
  // the segments -> one video + the mix; merged frames.json / job.json for the checks
  fs.writeFileSync(path.join(OUT, "concat.txt"), files.map((f) => `file '${path.join(f.d, "video.mp4").replace(/\\/g, "/")}'`).join("\n"));
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(OUT, "concat.txt"), "-c", "copy", path.join(OUT, "video_noaudio.mp4")]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(OUT, "video_noaudio.mp4"), "-i", path.join(OUT, "audio_mix.wav"), "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", path.join(OUT, "video.mp4")]);
  let k0 = 0, i0 = 0;
  const F = [];
  for (const f of files) {
    const fr = JSON.parse(fs.readFileSync(path.join(f.d, "frames.json"), "utf8"));
    for (const x of fr) F.push({ ...x, k: x.k + k0, t: +(x.t + f.s.T0).toFixed(4), shot: x.shot + i0 });
    k0 += fr.length; i0 += f.s.job.shots.length;
  }
  fs.writeFileSync(path.join(OUT, "frames.json"), JSON.stringify(F));
  const job = { width: 1080, height: 1920, fps: 30, duration: END, shots, words: W, captions: true };
  fs.writeFileSync(path.join(OUT, "job.json"), JSON.stringify(job, null, 1));
  return job;
}
let C = compileShots(plan.rows, { lines, W, built, monster: M });
await mix(V.wav, C.END, path.join(OUT, "audio_mix.wav"), OUT);
step("places + casting + shot compile", { seconds: (Date.now() - t) / 1000 - P.calls.reduce((a, c) => a + c.seconds, 0), usd: 0, detail: `${C.shots.length} shots; built: ${builtLog.join("; ") || "nothing"}` });
t = Date.now();
let job = renderAll(C.shots, C.END, "render");
step("render", { seconds: (Date.now() - t) / 1000, usd: +(renderS / 3600 * GPU_PER_H).toFixed(4), gpuNote: `laptop AMD iGPU (ANGLE D3D11); priced at our GPU rate $${GPU_PER_H}/h x ${renderS.toFixed(0)} s render time`, frames, renderS: +renderS.toFixed(1) });

function verify() { const r = spawnSync("node", [VERIFY, OUT], { encoding: "utf8", maxBuffer: 1 << 26 }); return JSON.parse(fs.readFileSync(path.join(OUT, "checks.json"), "utf8")); }
const shotOfT = (tt) => job.shots.findIndex((s) => tt >= s.t0 && tt < s.t1);
function checkFails(ch) {
  const bad = new Map();
  for (const c of [...(ch.cameraInGeometry?.bad ?? []), ...(ch.cutAtFrameEdge?.bad ?? [])]) {
    const i = shotOfT(c.t); if (i < 0) continue;
    const why = [c.inside?.length ? "the camera is inside a solid" : "", c.blocked?.length ? `a solid blocks the subject (${c.blocked.join(", ")})` : "", (c.cut ?? []).length ? `cut at the frame edge (${c.cut.join(", ")})` : ""].filter(Boolean).join("; ");
    if (why && !bad.has(i)) bad.set(i, why);
  }
  return bad;
}
t = Date.now();
let checks = verify();
step("automatic checks (free)", { seconds: (Date.now() - t) / 1000, usd: 0, detail: Object.entries(checks).filter(([k]) => k !== "pass").map(([k, v]) => `${k} ${v.pass ? "pass" : "FAIL"}`).join(", ") });
t = Date.now();
let J = await judgeCheap({ dir: OUT, job, which: job.shots.map((_, i) => i), apiKey: ANTHROPIC_KEY, capLeft: CAP - spent() });
step("story judge, cheap (1 still a shot)", { seconds: (Date.now() - t) / 1000, usd: J.cheap.usd, model: CHEAP_MODEL, tokens: J.cheap.usage, detail: `${J.cheap.shots} shots, ${J.cheap.unsure} unsure -> Opus` });
step("story judge, Opus escalations (3 frames)", { seconds: 0, usd: J.opus.usd, model: JUDGE_MODEL, tokens: J.opus.usage, detail: `${J.opus.shots} shots; all: ${J.rows.filter((r) => r.pass).length}/${J.rows.length} pass` });
let judgeRows = J.rows;
const firstJudge = judgeRows.map((r) => ({ ...r }));
const history = [];
for (let round = 1; round <= 2; round++) {
  const cf = checkFails(checks);
  const failed = job.shots.map((s, i) => ({ i, row: s.row, why: [judgeRows[i]?.pass === false ? `judge: ${judgeRows[i].event_visible === false ? judgeRows[i].event_reason : ""} ${judgeRows[i].character_on_screen && !judgeRows[i].alive ? judgeRows[i].alive_reason : ""}`.trim() : "", cf.get(i) ? `check: ${cf.get(i)}` : ""].filter(Boolean).join(" | ") })).filter((f) => f.why);
  if (!failed.length) break;
  t = Date.now();
  let F;
  try { F = await fixRows({ apiKey: ANTHROPIC_KEY, scenes, plan, built, failed, meter }); } catch (e) { say(`retry ${round}: ${e.message}`); break; }
  step(`retry ${round}: re-plan ${failed.length} failed shot(s)`, { seconds: F.call.seconds, usd: F.call.usd, model: F.call.model, tokens: F.call.usage, detail: `fixed rows ${F.fixed.join(", ") || "none"}` });
  if (!F.fixed.length) { say(`retry ${round}: the re-plan fixed nothing that passes the code checks`); history.push({ round, failed: failed.length, fixed: 0 }); break; }
  plan = F.plan; save("plan.json", plan);
  t = Date.now(); const r0 = renderS;
  C = compileShots(plan.rows, { lines, W, built, monster: M });
  job = renderAll(C.shots, C.END, `retry ${round}`);
  step(`retry ${round}: re-render changed segments`, { seconds: (Date.now() - t) / 1000, usd: +((renderS - r0) / 3600 * GPU_PER_H).toFixed(4), renderS: +(renderS - r0).toFixed(1) });
  checks = verify();
  const redo = job.shots.map((s, i) => (F.fixed.includes(s.row) ? i : -1)).filter((i) => i >= 0);
  t = Date.now();
  const J2 = await judgeCheap({ dir: OUT, job, which: redo, apiKey: ANTHROPIC_KEY, capLeft: CAP - spent() });
  step(`retry ${round}: judge ${redo.length} re-made shot(s)`, { seconds: (Date.now() - t) / 1000, usd: J2.usd, model: `${CHEAP_MODEL} (+${JUDGE_MODEL} for ${J2.opus.shots})`, tokens: J2.cheap.usage, detail: `${J2.rows.filter((r) => r.pass).length}/${J2.rows.length} pass` });
  // the shot list keeps its order (same rows, same words): merge the new verdicts in by shot number
  const byShot = new Map(J2.rows.map((r) => [r.shot, r]));
  judgeRows = job.shots.map((s, i) => byShot.get(i + 1) ?? judgeRows[i] ?? { shot: i + 1, pass: null });
  history.push({ round, failed: failed.length, fixed: F.fixed.length, passNow: J2.rows.filter((r) => r.pass).length });
}
fs.writeFileSync(path.join(OUT, "judge.json"), JSON.stringify({ pass: judgeRows.every((r) => r.pass), model: JUDGE_MODEL, spentUsd: +steps.filter((s) => /judge/.test(s.step)).reduce((a, s) => a + s.usd, 0).toFixed(4), passed: `${judgeRows.filter((r) => r.pass).length}/${judgeRows.length}`, rows: judgeRows }, null, 1));
checks = verify();

// ---------------------------------------------------------------- the contact sheet (one middle frame per shot)
const sheetDir = path.join(OUT, "sheet");
fs.rmSync(sheetDir, { recursive: true, force: true }); fs.mkdirSync(sheetDir);
job.shots.forEach((s, i) => spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", ((s.t0 + s.t1) / 2).toFixed(3), "-i", path.join(OUT, "video.mp4"), "-frames:v", "1", "-vf", `scale=216:384,drawtext=fontfile=scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:text='${i + 1}${judgeRows[i]?.pass ? "" : " X"}':x=8:y=8:fontsize=28:fontcolor=${judgeRows[i]?.pass ? "white" : "red"}:borderw=2`, path.join(sheetDir, `${String(i + 1).padStart(3, "0")}.jpg`)], { cwd: ROOT }));
const cols = 8, rowsN = Math.ceil(job.shots.length / cols);
spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", path.join(sheetDir, "%03d.jpg"), "-vf", `tile=${cols}x${rowsN}:padding=4:color=black`, "-frames:v", "1", path.join(OUT, "contact_sheet.jpg")]);

// ---------------------------------------------------------------- the report
const totalS = (Date.now() - T_START) / 1000, usd = +spent().toFixed(4);
const eleven = steps.find((s) => s.step === "voice").elevenEstimateUsd;
const prodUsd = +(usd + eleven).toFixed(4);
const report = { name: NAME, idea, title: draft.title, lengthAsked: LENGTH, seconds: job.duration, shots: job.shots.length, totalSeconds: +totalS.toFixed(0),
  costActualUsd: usd, costProductionUsd: prodUsd, creditsCost: Math.ceil(prodUsd * 100), creditsCharged: Math.ceil(prodUsd * 100) * 2,
  checks: Object.fromEntries(Object.entries(checks).filter(([k]) => k !== "pass").map(([k, v]) => [k, v.pass])), checksPass: checks.pass,
  judgeFirst: `${firstJudge.filter((r) => r.pass).length}/${firstJudge.length}`, planCheck: P.rounds, planLeft: P.problems, judgeFinal: `${judgeRows.filter((r) => r.pass).length}/${judgeRows.length}`, retries: history,
  built: builtLog, dropped: plan.dropped ?? 0, steps,
  perShot: job.shots.map((s, i) => ({ shot: i + 1, t: [s.t0, s.t1], set: s.set, time: s.time, words: s.words, visual: s.visual, judge: judgeRows[i]?.pass, firstJudge: firstJudge[i]?.pass, reason: judgeRows[i]?.pass ? "" : `${judgeRows[i]?.event_reason ?? ""} ${judgeRows[i]?.character_on_screen && !judgeRows[i]?.alive ? judgeRows[i].alive_reason : ""}`.trim() })) };
save("report.json", report);
say(`DONE ${NAME}: ${job.duration.toFixed(1)} s, ${job.shots.length} shots, judge ${report.judgeFirst} -> ${report.judgeFinal}, checks ${checks.pass ? "pass" : "FAIL"}; $${usd} actual, $${prodUsd} with ElevenLabs; ${totalS.toFixed(0)} s idea -> video`);
