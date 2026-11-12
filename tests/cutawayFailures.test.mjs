// Real failures, replayed free (the owner's rule of 2026-10-30: the same bug never costs money twice). Each folder in
// scripts/cutaway/proto3d/m3/failures is a failed production run's recorded replies (m3/failureCase.mjs); its plan is
// replayed through the planner here, and the whole video by m3/replayFailures.mjs (the harness).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chainProblems } from "../scripts/cutaway/proto3d/m2/chain.js";
import { guard, isBug, splitBugs } from "../scripts/cutaway/proto3d/m2/bookkeeping.js";

const M3 = path.join(path.dirname(fileURLToPath(import.meta.url)), "../scripts/cutaway/proto3d/m3");
const FAILURES = path.join(M3, "failures");

for (const name of fs.existsSync(FAILURES) ? fs.readdirSync(FAILURES).sort() : []) {
  const c = JSON.parse(fs.readFileSync(path.join(FAILURES, name, "case.json"), "utf8"));
  test(`real failure ${name} (${c.topic}, ${c.lengthSec} s, ${c.failed.code} after $${c.costUsd}): its plan passes, free`, () => {
    const p = spawnSync(process.execPath, [path.join(M3, "replayPlan.mjs"), path.join(FAILURES, name)], { encoding: "utf8", timeout: 240000 });
    const line = (p.stdout ?? "").split("\n").find((l) => l.startsWith("RESULT "));
    assert.ok(line, `no result: ${(p.stderr ?? "").slice(-800)}`);
    const r = JSON.parse(line.slice(7));
    assert.equal(r.error ?? null, null, r.error);
    // (a rewrite the newer free checks ask of an old plan is fine: it is cheap and they never fail it; anything else is new)
    // (and a plan that failed its checks now passing them reaches the next step, one the real run never got to: the
    // ancient bridge's fact research after the rig-on-a-rig fix of 2026-11-04; the plan is fixed, there is nothing to replay)
    const further = r.pending && c.failed.code === "PLAN_FAILED" && !fs.existsSync(path.join(FAILURES, name, "answers", `${r.pending.split(":")[0]}.json`));
    // (an old 60 s plan with fewer than 8 loops now gets the length repair first: the owner's rule of 2026-11-12, short is
    // a repair, never a pass; its reply was never recorded, so the replay stops there)
    const lengthRepair = /^beats_repair_length/.test(r.pending ?? "") && c.lengthSec === 60;
    assert.ok(r.pending == null || /^words_repair/.test(r.pending) || further || lengthRepair, `it asks a paid call the real run never made: ${r.pending}`);
    assert.deepEqual(r.problems, [], `it still stops: ${r.problems.join("; ")}`);
  });
}

test("chain: a 60 s plan's \"But now…\" stakes line is not a problem, its \"Then a storm…\" problem3 is (swimming pool, 2026-10-29)", () => {
  const S = [["hook", "If you dig a hole in the yard and fill it with water, you have a pool."], ["problem", "But the water soaks into the soil and leaks away."], ["stakes", "But now the wet walls slump in, since soil is heavy."],
    ["fix1", "So you pour a concrete floor and walls."], ["fix2", "So you fill the shell with water."], ["problem2", "But now the water turns green in the sun."], ["problem3", "Then a storm blows leaves and mud in, and the water gets murkier."], ["fix3", "So you add chlorine."], ["name", "This is a swimming pool."]]
    .map(([role, text]) => ({ role, text }));
  const chain = [{ problem: 1, causedBy: -1, shows: "water seeps down through the soil", stakes: "the pool never holds water", size: 4 }, { problem: 5, causedBy: 4, shows: "the clear water turns green", stakes: "swimmers cannot see", size: 6 }, { problem: 6, causedBy: 4, shows: "a storm drops mud into the water", stakes: "the pool turns filthy", size: 8 }];
  const bugs = [];
  assert.deepEqual(chainProblems({ sentences: S, chain }, { strict: false, lengthSec: 60, bugs }), []);
  assert.deepEqual(bugs, []);
  // an entry the chain lacks is our bookkeeping: logged, never a problem
  const left = [];
  assert.deepEqual(chainProblems({ sentences: S, chain: chain.slice(0, 2) }, { strict: false, lengthSec: 60, bugs: left }), []);
  assert.match(left.join(), /no entry for problem sentence 6 \(problem3\)/);
});

test("a retry replays the earlier attempt's paid planner replies, and the run keeps why each attempt failed (swimming pool 60 s: planned twice, $1.59, attempt 1's error lost)", async () => {
  const { jobFor, paths } = await import("../supabase/functions/_shared/cutaway/jobs.js");
  const { failOrRetry } = await import("../supabase/functions/_shared/cutaway/orchestrate.js");
  const run = { id: "r1", user_id: "u", env: "test", topic: "swimming pool", length_sec: 60, kind: "custom", attempt: 1, provider: "runpod", status: "scene", plan_ready: false };
  assert.match(paths(run).plan.steps, /\/plan\/steps\.json$/);
  const urls = { planPut: { steps: "put-steps" }, resume: "get-steps" };
  assert.equal(jobFor(run, { role: "video", urls }).plan.resume, undefined, "a first attempt replays nothing");
  assert.equal(jobFor({ ...run, attempt: 2 }, { role: "video", urls }).plan.resume, "get-steps");
  assert.equal(jobFor({ ...run, attempt: 2 }, { role: "video", urls }).plan.put.steps, "put-steps", "and keeps its own for the next");
  const r1 = failOrRetry(run, { code: "RENDER_FAILED", message: "TypeError: x is undefined" });
  assert.equal(r1.patch.attempt, 2);
  assert.match(r1.patch.error_message, /^attempt 1: RENDER_FAILED TypeError: x is undefined/);
  const r2 = failOrRetry({ ...run, ...r1.patch }, { code: "PLAN_FAILED", message: "the plan did not pass: a content problem", retryable: false });
  assert.match(r2.patch.error_message, /^the plan did not pass: a content problem\n\nEarlier: attempt 1: RENDER_FAILED TypeError/);
});

test("the voice has no money cap: a 60 s narration is voiced (attempt 1 of the swimming pool 60 s run was refused before the call by a $0.40 cap, then retried and re-planned)", async () => {
  const { VOICE_MAX_CHARS } = await import("../scripts/cutaway/proto3d/m2/voice.mjs");
  const src = fs.readFileSync(path.join(M3, "../m2/voice.mjs"), "utf8");
  assert.doesNotMatch(src, /capUsd/);
  assert.ok(VOICE_MAX_CHARS >= 2 * 1400, "well above a 60 s narration (about 1,400 characters)");
});

test("bookkeeping never fails a run: a mismatch or a crashed check is a logged bug, a content problem stays a problem", () => {
  for (const p of ["chain: no entry for problem sentence 3", "surprise \"A pool holds 83 tons…\": no beat fix9", "beat finish: the script has no sentence with that role", "card \"83 TONS\": the word \"83\" is not in sentence 5", "fix2: no such sentence", "layout check crashed: Cannot read properties of undefined (reading 'x0')"]) assert.ok(isBug(p), p);
  for (const p of ["problem \"But the pool…\" is not something you can see happen: say the visible consequence", "the story needs at least 3 problems (\"But…\" sentences), each caused by the fix before it; it has 2", "chain: every problem must be bigger than the one before (sizes 4, 3)"]) assert.ok(!isBug(p), p);
  const bugs = [];
  assert.deepEqual(splitBugs(["chain: no entry for problem sentence 3", "the hook is 30 words"], bugs), ["the hook is 30 words"]);
  assert.deepEqual(guard("timeline check", () => { throw new TypeError("x is undefined"); }, bugs, () => ({ problems: [] })), { problems: [] });
  assert.equal(bugs.length, 2);
  assert.match(bugs[1], /^timeline check crashed: x is undefined/);
});

test("60 s free harness fixes (2026-10-30): tall thin subjects framed whole, card years as written, the yellow lamp alone, road markings stay, reversed moves play in turn", async () => {
  const { frameBox, projectBox } = await import("../scripts/cutaway/proto3d/m2/director.js");
  const shaft = { min: [-0.7, -13, -1.4], max: [0.7, 0, 0] };
  const f = frameBox(shaft, { width: 0.8, fit: "loose" });
  assert.ok(projectBox(f.pos, f.tgt, shaft).h <= 0.92, "a 13 m shaft is whole in height, not a slice of soil");
  const { cardNumber } = await import("../scripts/cutaway/proto3d/m2/planner.mjs");
  assert.equal(cardNumber("1993", "Sectional doors became common in 1993."), "1993");
  assert.equal(cardNumber("1500", "It holds 1,500 gallons."), "1,500");
  assert.equal(cardNumber("10000", "about 10000 cycles"), "10000");
  const { VERBS } = await import("../scripts/cutaway/proto3d/m2/verbs.js");
  assert.deepEqual(VERBS.trafficLight.yellow.map((r) => [r.c ?? r[0] ?? r.ch, r.amp ?? r[3]].join()).length, 3, "yellow turns red and green off");
  const src = fs.readFileSync(path.join(M3, "../m2/layoutRules.js"), "utf8");
  assert.match(src, /crosswalk\|stopLine/);
  assert.match(fs.readFileSync(path.join(M3, "../m2/compile.mjs"), "utf8"), /a move that reverses the one before it/);
});

test("the salvage (swimming pool 60 s refused at the gate after $1.40, 2026-10-30): failing extras dropped with the chain kept whole, the hook reworded, nothing left anchored to a dropped line", async () => {
  const { salvagePlan, dropFrom } = await import("../scripts/cutaway/proto3d/m2/salvage.mjs");
  const roles = ["hook", "problem", "flood", "stakes", "fix1", "fix2", "fix3", "fix4", "name", "name2", "how", "fact", "factProof", "problem2", "problem3", "fix5", "myth", "mythFact", "finish", "congrats"];
  const sp = salvagePlan(roles, ["hook", "flood", "stakes", "problem3", "fix5"]);
  assert.deepEqual(sp.reword, ["hook"]);
  assert.deepEqual(sp.drop, ["flood", "stakes", "problem2", "problem3", "fix5"], "problem2 lost its only fix (fix5): it goes too");
  for (const r of ["hook", "problem", "fix1", "name", "congrats"]) assert.ok(sp.keep.includes(r));
  assert.deepEqual(salvagePlan(roles, ["name", "fix1"]).drop, [], "the name and the first fix are reworded, never dropped");
  const L = { beats: roles.map((s) => ({ s, do: [] })), roles, parts: [], audio: { rain: { from: { s: "problem3" }, to: { s: "fix5" } }, sfx: [{ lib: "rain", at: { s: "problem3" } }, { lib: "pop", at: { s: "fix1" } }], cards: [] } };
  const S = { sentences: roles.map((role) => ({ role, text: `${role}.` })), cards: [] };
  const d = dropFrom(S, L, sp.drop);
  assert.equal(d.script.sentences.length, 15);
  assert.equal(d.layout.audio.rain, undefined, "the rain anchored to a dropped line goes");
  assert.deepEqual(d.layout.audio.sfx.map((x) => x.lib), ["pop"]);
  assert.ok(!JSON.stringify(d.layout).includes("problem3"));
});

test("first finished 60 s video (78.6 s, black frames, labels piled on the house, 2026-10-30): the length limits, one label at a time, cards as said, commas in captions, blank frames re-rendered", async () => {
  const { LENGTH, cardsAsSaid } = await import("../scripts/cutaway/proto3d/m2/planner.mjs");
  const PACE = 288 / 76.47, END = 2.2, len = (w) => w / PACE + END;
  assert.ok(len(LENGTH[60].words[0]) >= 55 && len(LENGTH[60].words[1]) <= 65, "200-235 words land at 55-65 s at the real pace");
  assert.ok(LENGTH[60].maxSpeech + END <= 65.01);
  assert.deepEqual(cardsAsSaid([{ text: "20,000 TONS", at: { s: "problem", w: "20,000" } }, { text: "8 HOURS", at: { s: "fact", w: "8" } }, { text: "99 LB", at: { s: "fact", w: "99" } }], [{ role: "problem", text: "But the soil will soak up 20,000 gallons, and it falls." }, { role: "fact", text: "It runs about once every 8 hours." }]).map((c) => c.text), ["20,000 GALLONS", "8 HOURS"]);
  const { stateCards } = await import("../scripts/cutaway/proto3d/m2/compile.mjs");
  const words = [{ w: "But", s: 3.4, e: 3.6 }, { w: "it", s: 3.6, e: 3.8 }, { w: "leaks", s: 4.2, e: 4.6 }];
  const S = [{ role: "problem", text: "But it leaks away.", t0: 3.4, t1: 7.2 }];
  const up = stateCards(S, words, [{ s: "problem", state: { text: "LEAKING", w: "leaks" } }], [{ text: "83 TONS", s: 4.6, e: 6.4 }]);
  assert.equal(up.length, 1); assert.ok(up[0].s >= 6.4, "the state waits for the number card");
  assert.deepEqual(stateCards(S, words, [{ s: "problem", state: { text: "LEAKING", w: "leaks" } }], [{ text: "83 TONS", s: 4.6, e: 7.0 }]), [], "no room left: no state label");
  const { captionWord } = await import("../render-worker/src/cutawayFinalPlan.mjs");
  assert.deepEqual(["20,000", "2,500,", "hours.", "3.5"].map(captionWord), ["20,000", "2,500", "Hours", "3.5"]);
  const src = fs.readFileSync(path.join(M3, "../render.mjs"), "utf8");
  assert.match(src, /re-rendered/); assert.match(src, /gl\?\.finish\?\.\(\)/);
});

test("the first finished video's review (2026-10-31): chlorine falls into the water and dissolves, a rig's unused appear runs with its show, narration never describes the graphics", async () => {
  const { layoutRules } = await import("../scripts/cutaway/proto3d/m2/layoutRules.js");
  const { sentenceProblems } = await import("../scripts/cutaway/proto3d/m2/planner.mjs");
  const L = { world: { cut: { x0: -6, x1: 6, z0: -8, depth: 5 } }, parts: [
    { id: "water2", kind: "water", params: { box: { x0: -5, x1: 5, y0: -3, y1: -0.4, z0: -7, z1: 0 } } },
    { id: "chlorine", kind: "boxPop", params: { size: [0.4, 0.3, 0.4], pos: [6, 0.2, -0.4], mat: "tankBlue" } },
    { id: "lamp", kind: "rig", params: { pos: [0, -3, -1], nodes: [{ id: "n", at: [0, 0, 0], shapes: [{ shape: "box", size: [0.5, 0.3, 0.4], at: [0, 0.15, 0] }], moves: [{ name: "appear", type: "appear" }] }] } }],
    beats: [{ s: "fix5", shows: { p: "chlorine", does: "x" }, do: [{ p: "chlorine", v: "show", w: "chlorine" }, { p: "water2", v: "clean", w: "soon" }] }, { s: "finish", do: [{ p: "lamp", v: "show", w: "light" }] }], audio: {} };
  const r = layoutRules(L).layout, fix5 = r.beats.find((b) => b.s === "fix5"), fin = r.beats.find((b) => b.s === "finish");
  assert.equal(r.parts.find((p) => p.id === "chlorine").kind, "drops");
  assert.equal(fix5.shows.p, "water2");
  assert.deepEqual(fix5.do.filter((a) => a.p === "chlorine").map((a) => a.v), ["fall", "hide"]);
  assert.deepEqual(fin.do.map((a) => a.v), ["show", "appear"]);
  assert.ok(r.parts.find((p) => p.id === "lamp").params.scale > 1.5, "a small finishing rig is made big enough to see");
  assert.ok(sentenceProblems("And a strong chlorine smell is not a sign of a clean pool, as the page says.", {}).length);
  assert.ok(sentenceProblems("This is a swimming pool, and a glowing outline traces its whole shape.", {}).length);
  assert.deepEqual(sentenceProblems("And a strong chlorine smell does not mean a clean pool.", {}), []);
});

test("the owner's contact-sheet review (2026-10-31): story logic and fact drift are caught for free, a second name line gets its card, a caption leaves a counter's band, planned shots hold the subject whole, wet soil is brown", async () => {
  const { chainProblems } = await import("../scripts/cutaway/proto3d/m2/chain.js");
  const { factDrift } = await import("../scripts/cutaway/proto3d/m2/planner.mjs");
  const chain = [{ problem: 1, causedBy: -1, shows: "water drains into the soil", stakes: "the pool empties", size: 2 }];
  const S = (text) => ({ sentences: [{ role: "hook", text: "If you dig a hole, you have a pool." }, { role: "problem", text: "But the water drains away." }, { role: "fix3", text }], chain });
  assert.ok(chainProblems(S("But dirt keeps falling in, so you add a pump that pulls water through a pipe."), { strict: false, lengthSec: 60 }).some((p) => /does not solve/.test(p)));
  assert.ok(!chainProblems(S("But dirt keeps falling in, so you add a filter that catches the dirt."), { strict: false, lengthSec: 60 }).some((p) => /does not solve/.test(p)));
  assert.equal(factDrift("A home pump runs the pool about once every 8 hours.", "about once every 8 to 10 hours").length, 1);
  assert.deepEqual(factDrift("A home pump runs the pool every 8 to 10 hours.", "about once every 8 to 10 hours"), []);
  const { nameCards } = await import("../scripts/cutaway/proto3d/m2/compile.mjs");
  assert.equal(nameCards([{ role: "name2", text: "The box at the edge that pulls in surface water is a skimmer.", t0: 35, t1: 38 }], [{ w: "skimmer.", s: 37.5, e: 38 }])[0].text, "SKIMMER");
  const { buildAss } = await import("../render-worker/src/cutawayFinalPlan.mjs");
  assert.ok(buildAss({ words: [{ w: "pump", s: 1, e: 1.4, y: 0.68 }] }).includes(`pos(540,${Math.round(1920 * 0.68)})`));
  const { directCamera, projectBox } = await import("../scripts/cutaway/proto3d/m2/director.js");
  const L = { key: "t", codeShots: true, world: { cut: { x0: -6, x1: 6, z0: -8, depth: 3 }, house: [-4, 0, -24] }, parts: [{ id: "dig", kind: "dig", main: true, params: {} }, { id: "pump", kind: "boxPop", params: { pos: [7, 0.6, -0.5], size: [1.4, 1.2, 1.2] } }], beats: [] };
  const d = directCamera(L, [{ focus: ["pump", "dig"], width: 0.94, t: 5, at: { s: "fix3" } }], { speechEnd: 20, lengthEnd: 22, signPop: 20.4 });
  const k = d.end.find((x) => x[0] >= 5) ?? d.end.at(-1), r = projectBox(k[1], k[2], { min: [-6, -3, -8], max: [6, 0, 0] });
  assert.ok(r.w >= 0.75, `the pool holds the frame with its pump, not lost at the edge: ${r.w}`);
  const { makePage } = await import("../scripts/cutaway/proto3d/m2/makePage.mjs");
  assert.match(makePage({ key: "t", codeShots: true, world: {}, parts: [] }), /c \* vec3\(0\.46, 0\.38, 0\.32\)/);
});

test("launch check (2026-10-31): a layout approved on /admin/ops travels with its script, and two failures in a row alert from the first videos", () => {
  const root = path.join(M3, "../../../..");
  assert.match(fs.readFileSync(path.join(root, "supabase/functions/_shared/cutaway/runtime.ts"), "utf8"), /approvedScript: \{ title: data\.script\.title/);
  assert.match(fs.readFileSync(path.join(M3, "../m2/planner.mjs"), "utf8"), /const A = saved\.approvedScript\?\.sentences \? saved\.approvedScript : approvedScript\(key\)/);
  assert.match(fs.readFileSync(path.join(root, "supabase/functions/cutaway-watchdog/index.ts"), "utf8"), /\(runs\.length >= 5 && rate > 0\.2\) \|\| twoInARow/);
});

test("Beta: 3 custom videos per user per 24 hours, failed (refunded) ones not counted, closed when unreadable; premade and the owner are exempt in the start check", async () => {
  const { customDayLimit } = await import("../supabase/functions/_shared/cutaway/guard.js");
  const now = Date.parse("2026-10-31T12:00:00Z"), at = (h, status = "done") => ({ created_at: new Date(now - h * 3600000).toISOString(), status });
  // (the owner's rule of 2026-11-05: 5 a day on the paid plans, a run in progress counts, failed runs do not)
  for (const plan of ["starter", "pro", "affiliate", null]) {
    assert.equal(customDayLimit([at(1), at(2), at(3), at(4)], now, plan).ok, true);
    const full = customDayLimit([at(23), at(20), at(4), at(2), at(1, "rendering")], now, plan);
    assert.equal(full.ok, false); assert.equal(full.code, "LIMIT"); assert.equal(full.retryAfterSec, 3600); assert.match(full.message, /5 custom videos a day/);
    assert.equal(customDayLimit([at(5, "failed"), at(4, "failed"), at(3), at(2), at(1)], now, plan).ok, true);
    assert.equal(customDayLimit(null, now, plan).ok, false);
  }
  // (6 runs: free again when the second-oldest turns 24 h old)
  assert.equal(customDayLimit([at(23), at(22), at(4), at(3), at(2), at(1)], now, "pro").retryAfterSec, 7200);
  // the highest plan: no limit, not even an unreadable list
  assert.equal(customDayLimit(Array.from({ length: 40 }, (_, i) => at(i / 2)), now, "generative").ok, true);
  assert.equal(customDayLimit(null, now, "Generative").ok, true);
  const src = fs.readFileSync(path.join(M3, "../../../../supabase/functions/cutaway-api/index.ts"), "utf8");
  assert.match(src, /quote\.kind === "custom" && !who\.owner && customDayCap\(who\.plan\) !== Infinity/);
  assert.match(src, /customDayLimit\(rErr \? null : recent, Date\.now\(\), who\.plan\)/);
  assert.match(src, /select\("created_at, status"\)\.eq\("user_id", who\.user\.id\)\.eq\("kind", "custom"\)/);
});

test("a 60 s video is about 60 s (the owner's rule of 2026-11-05: a customer's 60 s video ran 40 s): a short narration is a problem the words repair fixes, and a premade grows each approved sentence", () => {
  const src = fs.readFileSync(path.join(M3, "../m2/planner.mjs"), "utf8");
  // (60 s: under 200 words is short since 2026-11-12, the owner's rule: a 60 s order is 55-68 s)
  assert.match(src, /const SHORT_SLACK = \{ 30: 2, 60: 0 \};/);
  assert.match(src, /export const MIN_LOOPS = \{ 60: 8 \};/);
  assert.match(src, /export const LENGTH_RANGE = \{ 60: \[55, 68\] \};/);
  assert.match(src, /too short for \$\{lengthSec\} s: write/);
  assert.match(src, /aim: Math\.min\(30, Math\.round/);
  assert.match(src, /say the same thing in about \$\{b\.aim\} words/);
});

test("a 30 s video is 27-35 s (the owner's rule of 2026-11-05: a 30 s washer of 151 words ran 41 s): too long is a problem, a far-over plan drops beats, the voice is cut past 32.8 s, and a long premade shrinks", async () => {
  const { LENGTH, WORD_TOLERANCE } = await import("../scripts/cutaway/proto3d/m2/planner.mjs");
  // (the voice reads 3.77 words a second, then a 2.2 s end card)
  const sec = (w) => w / 3.77 + 2.2, L = LENGTH[30];
  assert.ok(sec(L.words[0] - 2) >= 26.8, `${sec(L.words[0] - 2)}`); assert.ok(sec(Math.round(L.words[1] * (1 + WORD_TOLERANCE))) <= 35.7);
  assert.ok(sec(L.over) <= 35.7);
  assert.equal(L.over, 126); assert.equal(L.maxSpeech, 32.8); assert.ok(L.maxSpeech + 2.2 <= 35);
  const src = fs.readFileSync(path.join(M3, "../m2/planner.mjs"), "utf8");
  assert.match(src, /too long for \$\{lengthSec\} s: write/);
  assert.match(src, /total > LENGTH\[lengthSec\]\.over \? want \/ total : 1/);
  assert.match(src, /This video is shorter than the approved one/);
});
