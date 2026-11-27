// A CUSTOMER ORDER ON THE PORTED v2 BRAINS (Three.js engine, owner 2026-11-26), hands-off:
//   idea (+ the idea step) -> the Director (Sonnet) -> (one chat edit) -> length fit -> script lines -> free Kokoro voice
//   -> port/storyV2.mjs (v2 planner, one round, repairs in code) -> port/renderV2.mjs (stills through the framing gate,
//   code fixes, AI look <= 5 shots, the final only when every shot passes) -> report.json with every cost line + time.
//   node scripts/threejsEngine/port/orderV2.mjs --name t1 --idea "..." --length 60 [--suggest "a scary story"]
//        [--revise "make the ending crazier"] [--script-file <txt>] --yes
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { localVoice, mix } from "../story/pipeline.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const NAME = arg("name"), LENGTH = Number(arg("length", 60)), OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", `v3_${NAME}`);
fs.mkdirSync(path.join(OUT, "voice"), { recursive: true });
const T0 = Date.now();
const say = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}`; console.log(l); fs.appendFileSync(path.join(OUT, "run.log"), l + "\n"); };
const save = (f, v) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, 1));
if (!has("yes")) { console.log("dry run: add --yes"); process.exit(0); }
const ENV = fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/);
const keyOf = (k) => (ENV.find((l) => l.startsWith(`${k}=`)) ?? "").slice(k.length + 1).trim().replace(/^["']|["']$/g, "");
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.ANTHROPIC_API_KEY = keyOf("ANTHROPIC_API_KEY");
const steps = [];
const step = (name, o) => { steps.push({ step: name, ...o }); save("ledger.json", steps); };
const CAP = Number(arg("cap", 0.6));
const spent = () => steps.reduce((a, s) => a + (s.usd ?? 0), 0);
const meter = { check: (usd, what) => { if (spent() + usd > CAP) throw new Error(`order cap $${CAP}: ${what}`); }, add: () => {} };
const GPU_PER_H = 0.58, ELEVEN_PER_CHAR = 0.0226 / 257;

// ---------------------------------------------------------------- 0. THE IDEA: a request picks from the idea library (owner 2026-11-26)
const { promptKind, pickIdea } = await import("./ideaPick.mjs");
let prompt = has("script-file") || has("lines-file") ? null : (arg("idea") ?? "");
let idea = prompt;
if (!has("script-file") && !has("lines-file")) {
  const k = promptKind(prompt);
  if (k.kind !== "story") {
    const t = Date.now();
    const pick = await pickIdea({ mood: k.mood ?? null, log: say });
    if (!pick) { say("NO IDEA: the library has nothing that fits"); process.exit(1); }
    idea = pick.text;
    save("idea.json", { prompt, kind: k.kind, mood: k.mood ?? null, picked: pick.idea, id: pick.id, score: pick.score, skipped: pick.skipped.length, skippedSome: pick.skipped.slice(0, 8) });
    step("idea from the library (free)", { seconds: (Date.now() - t) / 1000, usd: 0, detail: `prompt "${prompt}" is a ${k.kind === "empty" ? "blank order" : `request (mood ${k.mood ?? "any"})`}: "${pick.idea.title}" (score ${pick.score}); ${pick.skipped.length} ideas skipped (the catalogue cannot show them)` });
  } else step("idea (the customer's own story)", { seconds: 0, usd: 0, detail: idea.slice(0, 120) });
}
// ---------------------------------------------------------------- 1. THE SCRIPT (the Director, Sonnet), never under 60 s
const { makeOrderDirector, wordCount, wordsFor, narrationOf, DIRECTOR_MODEL, VOICE_WPS, LEN_MIN, LEN_MAX, LEN_AIM } = await import("../order/director.mjs");
const LEN = Math.max(LEN_MIN, LENGTH);   // (owner 2026-11-26: no video under 60 s)
let last = null;
const D = makeOrderDirector({ meter, onCall: (c) => { last = c; } });
const sentences = (txt) => String(txt).replace(/\s+/g, " ").match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g).map((s) => s.trim()).filter(Boolean);
let t = Date.now(), draft, own = null, given = null;
if (has("lines-file")) {
  given = JSON.parse(fs.readFileSync(arg("lines-file"), "utf8"));
  draft = { id: null, title: given.title, scenes: [] };
  step("script (the same lines as an earlier order)", { seconds: 0, usd: 0, detail: `${given.lines.length} lines from ${arg("lines-file")}` });
} else if (has("script-file")) {
  // THE CUSTOMER'S OWN TEXT: kept word for word as the start; the Director extends it to the length with an ending
  own = fs.readFileSync(arg("script-file"), "utf8").trim();
  draft = await D.plan({ idea: `${own}\n\n(The customer wrote this script themselves. Keep every one of its sentences word for word, in order, as the start of the narration. If it is too short or has no ending, continue the same story to about ${wordsFor(LEN)} words and end it by the ending rule.)`.slice(0, 600), lengthSec: 60 });
  step("Director: extend the customer's text", { seconds: (Date.now() - t) / 1000, usd: last.usd, model: DIRECTOR_MODEL, tokens: last.usage, detail: `${sentences(own).length} sentences given; ${wordCount(draft)} words after` });
} else {
  draft = await D.plan({ idea, lengthSec: 60 });
  step("Director storyboard", { seconds: (Date.now() - t) / 1000, usd: last.usd, model: DIRECTOR_MODEL, tokens: last.usage, detail: `${draft.scenes.length} scenes, ${wordCount(draft)} words (aim ${wordsFor(LEN)})` });
}
if (has("revise") && !given) {
  t = Date.now();
  const before = narrationOf(draft), r = await D.revise(draft.id, arg("revise"), LEN); draft = r.draft;
  step("Director chat edit", { seconds: (Date.now() - t) / 1000, usd: last.usd, model: DIRECTOR_MODEL, tokens: last.usage, detail: `"${arg("revise")}" -> ${r.reply} (${narrationOf(draft) !== before ? "the script changed" : "NOTHING CHANGED"})` });
}
async function resize(target, why) {
  const t1 = Date.now(), n = wordCount(draft);
  const r = await D.revise(draft.id, `Make the whole narration about ${target} words in total (it is ${n} now${why ? `; ${why}` : ""}). ${n < target ? "Extend scenes that need more" : "Tighten: cut words"}; keep the story, the scene ids, the twist and the ending.${own ? " Keep the customer's own sentences at the start word for word." : ""}`, LEN); draft = r.draft;
  step("length fit (automatic Director edit)", { seconds: (Date.now() - t1) / 1000, usd: last.usd, model: DIRECTOR_MODEL, tokens: last.usage, detail: `${n} -> ${wordCount(draft)} words (target ${target}${why ? `; ${why}` : ""})` });
}
if (!given && Math.abs(wordCount(draft) - wordsFor(LEN)) / wordsFor(LEN) > 0.06) await resize(wordsFor(LEN));
const linesOf = () => {
  if (given) return given.lines;
  let L = sentences(narrationOf(draft));
  if (own) {   // the customer's sentences first, word for word (the Director's copy may drift): then its continuation
    const O = sentences(own), key = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const rest = L.filter((s) => !O.some((o) => key(o) === key(s) || key(s).includes(key(o)) || key(o).includes(key(s))));
    L = [...O, ...rest];
  }
  return L;
};
// ---------------------------------------------------------------- 2. THE CHECKED VOICE + THE LENGTH LOOP (60-66 s)
let lines, V, W, chars, END, vt;
const VDIR = path.join(OUT, "voice");
function voiceNow() {
  lines = linesOf();
  fs.writeFileSync(path.join(VDIR, "lines.json"), JSON.stringify(lines));
  const r = spawnSync("python", [path.join(HERE, "voiceChecked.py"), path.join(VDIR, "lines.json"), VDIR], { encoding: "utf8", maxBuffer: 1 << 26 });
  vt = JSON.parse(fs.readFileSync(path.join(VDIR, "take_local.json"), "utf8"));
  W = JSON.parse(fs.readFileSync(path.join(VDIR, "words.json"), "utf8")); chars = lines.join("\n").length; END = W.at(-1).end + 0.6;
  return r.status;
}
t = Date.now();
let vs = voiceNow(), fits = 0;
for (let k = 0; k < 2 && !given && (END < LEN_MIN || END > LEN_MAX); k++) {
  await resize(Math.round(wordCount(draft) * LEN_AIM / END), `the voice came out ${END.toFixed(1)} s; it must be ${LEN_MIN}-${LEN_MAX} s`);
  vs = voiceNow(); fits++;
}
if (vs === 2) { say(`VOICE MISMATCH after 3 tries on ${vt.mismatched} chunk(s): not shipped (automatic refund)`); save("report.json", { name: NAME, refused: "voice mismatch", steps, voice: vt.checks.filter((c) => !c.ok) }); process.exit(5); }
if (END < LEN_MIN || END > LEN_MAX) say(`LENGTH ${END.toFixed(1)} s is outside ${LEN_MIN}-${LEN_MAX} s after ${fits} fits`);
await mix(path.join(VDIR, "voice.wav"), END, path.join(VDIR, "audio_mix.wav"), VDIR);
save("draft.json", draft);
save("lines_in.json", { title: draft.title, lines });
step("voice (checked)", { seconds: (Date.now() - t) / 1000, usd: 0, detail: `Kokoro am_liam 1.0 (free): ${W.length} words, ${END.toFixed(1)} s, ${vt.chunks} chunks; ${vt.retried} re-spoken after a mismatch; ${vt.mismatched} left`, elevenEstimateUsd: +(chars * ELEVEN_PER_CHAR).toFixed(4), chars, voiceChecks: { chunks: vt.chunks, retried: vt.retried, mismatched: vt.mismatched } });
say(`voice: ${W.length} words, ${END.toFixed(1)} s (${fits} length fit(s)); ${vt.retried} chunk(s) re-spoken, ${vt.mismatched} mismatched`);
const title = draft.title;

// ---------------------------------------------------------------- 3. the v2 planner (one round, repairs in code)
t = Date.now();
const p = spawnSync("node", [path.join(HERE, "storyV2.mjs"), "--name", NAME, "--out", OUT, "--lines-file", path.join(OUT, "lines_in.json"), "--cap", "0.3", "--yes"], { encoding: "utf8", env: process.env, maxBuffer: 1 << 26 });
fs.writeFileSync(path.join(OUT, "plan.out"), (p.stdout ?? "") + (p.stderr ?? ""));
const calls = fs.existsSync(path.join(OUT, "calls.json")) ? JSON.parse(fs.readFileSync(path.join(OUT, "calls.json"), "utf8")) : [];
calls.forEach((c) => step(`planner: ${c.what}`, { seconds: c.seconds, usd: c.usd, model: c.model, tokens: c.usage, ...(/recipe|rewrite/.test(c.what) ? { recipes: true } : {}) }));
if (p.status) { say(`PLANNER FAILED: ${(p.stderr || p.stdout).slice(-600)}`); process.exit(1); }
const checks = JSON.parse(fs.readFileSync(path.join(OUT, "checks.json"), "utf8"));
step("free checks + repairs in code", { seconds: (Date.now() - t) / 1000 - calls.reduce((a, c) => a + c.seconds, 0), usd: 0, detail: `${checks.before} problems after the planner, ${checks.after} after ${checks.repairs.length} code repairs (${checks.simplified.length} safe shots)` });
say(`planner: ${checks.before} -> ${checks.after} problems`);
// ---------------------------------------------------------------- 4. stills through the gate, the AI look, the final
t = Date.now();
const r = spawnSync("node", [path.join(HERE, "renderV2.mjs"), "--dir", OUT, "--final", "--ai", "5", "--yes"], { encoding: "utf8", env: process.env, maxBuffer: 1 << 26 });
fs.writeFileSync(path.join(OUT, "render.out"), (r.stdout ?? "") + (r.stderr ?? ""));
const R = fs.existsSync(path.join(OUT, "render_result.json")) ? JSON.parse(fs.readFileSync(path.join(OUT, "render_result.json"), "utf8")) : {};
step("stills + framing gate + code fixes (laptop GPU)", { seconds: R.seconds ?? 0, usd: +(((R.renderStillsS ?? 0) / 3600) * GPU_PER_H).toFixed(4), detail: `${R.stillsPass}/${R.rows} shots pass after ${(R.repairs ?? []).length} repair(s) (${(R.repairs ?? []).filter((x) => x.step === "safe shot").length} safe-shot swaps)`, renderS: R.renderStillsS });
step("AI look (Haiku, only shots the code cannot decide, max 5)", { seconds: 0, usd: +(R.aiUsd ?? 0).toFixed(4), model: "claude-haiku-5-5", detail: `${R.aiLooks ?? (R.ai ?? []).length} looks: ${(R.ai ?? []).filter((x) => x.shows).length} show the action` });
if (R.final) step("final render (laptop GPU)", { seconds: R.final.wallS, usd: +((R.final.renderS / 3600) * GPU_PER_H).toFixed(4), detail: `${R.final.shots} shots, ${R.final.segments} segments, ${R.final.seconds.toFixed(1)} s`, renderS: R.final.renderS });
else step("final render", { seconds: 0, usd: 0, detail: r.status === 3 ? `REFUSED (automatic refund): ${R.refusedWhy}` : `failed (exit ${r.status})` });
// ---------------------------------------------------------------- the report
const usd = +spent().toFixed(4), eleven = steps.find((s) => s.step.startsWith("voice")).elevenEstimateUsd, prod = +(usd + eleven).toFixed(4);
const rep = { name: NAME, prompt, idea: idea ?? "(the customer's own script)", title, lengthAsked: LENGTH, seconds: +END.toFixed(1), lines: lines.length, voiceChecks: vt ? { chunks: vt.chunks, retried: vt.retried, mismatched: vt.mismatched } : null,
  codeChecks: { planProblemsBefore: checks.before, planProblemsAfter: checks.after, repairs: checks.repairs.length, safeShots: checks.simplified.length, stillsPass: `${R.stillsPass}/${R.rows}`, passRate: R.rows ? +(R.stillsPass / R.rows).toFixed(3) : 0, storyPass: R.storyPass, refused: R.refused ?? null, refusedWhy: R.refusedWhy ?? null, keptFailing: R.keptFailing ?? [] },
  repairs: R.repairs ?? [], planRepairs: checks.repairs, refund: R.refund ?? null,
  final: R.final ? path.join(OUT, "video.mp4") : null, contactSheet: path.join(OUT, "contact_sheet.jpg"), totalSeconds: Math.round((Date.now() - T0) / 1000),
  costActualUsd: usd, costRecipesUsd: +steps.filter((x) => x.recipes || /story objects/.test(x.step)).reduce((a, x) => a + (x.usd ?? 0), 0).toFixed(4), costProductionUsd: prod, creditsCost: Math.ceil(prod * 100), creditsCharged: Math.ceil(prod * 100) * 2, steps, fails: R.fails, fixes: R.fixes, castSwaps: R.castSwaps };
{ const ob = fs.existsSync(path.join(OUT, "objects.json")) ? JSON.parse(fs.readFileSync(path.join(OUT, "objects.json"), "utf8")) : [];
  rep.builtOnTheSpot = ob.filter((o) => o.built).map((o) => ({ id: o.id, kind: o.kind, name: o.name, what: o.recipe?.what ?? o.place?.what ?? o.monster?.base, fromLibrary: !!o.fromLibrary, shapes: o.recipe?.prims?.length ?? o.place?.props?.length ?? null }));
  rep.buildFailed = ob.filter((o) => o.build_failed).map((o) => o.id); rep.rewritten = ob.filter((o) => o.resolve === "rewrite").map((o) => o.id);
  rep.builtSheet = fs.existsSync(path.join(OUT, "built_sheet.jpg")) ? path.join(OUT, "built_sheet.jpg") : null; }
save("report.json", rep);
say(`DONE ${NAME}: ${rep.codeChecks.stillsPass} stills pass, plan ${checks.before}->${checks.after}, final ${R.final ? "made" : "NOT made"}; $${usd} actual, $${prod} with ElevenLabs; ${rep.totalSeconds} s`);
