// The owner's fixes from the 2026-11-29 morning tests (owner only): the chats in the menu and the Maestro panel, "Make it
// on Zyvo" in the new flow, the Generate card always sending the current script, the engine's pace for In This Town
// scripts, and problems in plain words with one-tap fixes before Generate.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TOWN_PACE, isTownStyle, lengthFit, mostWordsFor, paceOf, sizingRule, withPublished, wordsFor } from "../supabase/functions/_shared/director/pace.js";
import { planRequest, reviseRequest } from "../supabase/functions/_shared/director/storyboard.js";
import { styleById } from "../supabase/functions/_shared/director/styles.js";
import { lengthProblem, plainProblem } from "../src/lib/townProblems.js";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const words = (n) => Array(n).fill("word").join(" ");
const TOWN = styleById("in-this-town");

test("the engine's pace: the same ranges the engine publishes (60 s = 249-284 words, 90 s = 368-426, 120 s = 486-568)", () => {
  assert.ok(isTownStyle(TOWN));
  const p = paceOf(TOWN);
  assert.deepEqual([60, 90, 120].map((s) => [wordsFor(s, p), mostWordsFor(s, p)]), [[249, 284], [368, 426], [486, 568]]);
  // the published numbers win when sane; nonsense keeps ours
  assert.equal(withPublished(TOWN_PACE, { wps: 4.2, marginSec: 2, overK: 1.25 }).wps, 4.2);
  assert.equal(withPublished(TOWN_PACE, { wps: 99 }).wps, 3.95);
  // every other style keeps the Director's planning pace
  assert.equal(paceOf(styleById("cutaway-explainer") ?? { engine: { handoff: "cutaway-topic" } }).wps, 2.7);
});

test("length: over the most words is a blocker with Shorten / a longer video; short is a note (the engine fills it), never 'trim'", () => {
  const long = lengthProblem(words(300), 60, TOWN);
  assert.equal(long.kind, "long"); assert.equal(long.blocks, true);
  assert.match(long.text, /runs about 76 s\. A 60 s video can run up to 72 s\./);
  assert.deepEqual(long.fixes.map((f) => f.label), ["Shorten it", "Make it a 90 s video"]);
  assert.equal(long.fixes[1].credits, 313);
  const short = lengthProblem(words(154), 60, TOWN);
  assert.equal(short.kind, "short"); assert.equal(short.blocks, false);
  assert.match(short.text, /We'll add a few lines/);
  assert.ok(!short.fixes.some((f) => /shorten|trim|cut/i.test(`${f.label} ${f.ask ?? ""}`)));
  assert.equal(lengthProblem(words(260), 60, TOWN), null);
  assert.equal(lengthFit(words(260), 60, paceOf(TOWN)).status, "ok");
});

test("engine wording never shows as it is: plain words + a fix for Maestro", () => {
  const s = plainProblem("the script stayed shorter than 60 s after 3 tries to add lines (145 words; 237 needed)", { charged: true });
  assert.match(s.text, /^Your script was too short for a 60 s video \(145 words; 237 needed\), so it wasn't made\. Your credits were given back\.$/);
  assert.match(s.fixes[0].ask, /145 words; 237 needed/);
  assert.match(plainProblem("the script could not be fitted to 60 s without changing its lines").text, /too short for a 60 s video/);
  const l = plainProblem("This script is about 76 s of voice; a 60 s video can run up to 72 s. Order 90 s, or cut about 16 words.");
  assert.equal(l.kind, "long"); assert.match(l.text, /Nothing was charged\.$/);
  const g = plainProblem('Uses "Piggy", a game platform\'s term. Blocky Worlds never names or copies a real game.');
  assert.doesNotMatch(g.text, /Blocky Worlds|platform's term/);
  assert.match(g.fixes[0].label, /Change "Piggy"/);
  // (round 2) the engine's REAL reason in plain words; a button only when it helps
  const crash = plainProblem({ text: "Something broke on our side while building your video.", kind: "ours", cause: "The planner crashed: the director wrote no cut: the Three.js planner failed: s/_shared/blockyWorlds/llm.js:141:17)\n    at async callJsonLogged" }, { charged: true });
  assert.equal(crash.text, "Our shot planner crashed while planning your video. It's on our side, not your script. Your credits were given back.");
  assert.deepEqual(crash.fixes.map((f) => f.label), ["Try again"]);
  const lim = plainProblem({ text: "That's today's 6 videos. You can make more tomorrow.", code: "LIMIT" });
  assert.equal(lim.text, "That's today's 6 videos. You can make more tomorrow.");
  assert.deepEqual(lim.fixes, []);   // no "Fix it for me" under a daily limit
  assert.deepEqual(plainProblem({ text: "Our GPU render service (RunPod) is out of credit, so the video couldn't be rendered. Nothing was charged.", kind: "paused" }).fixes, []);
  assert.equal(plainProblem({ text: "x", code: "CREDITS" }).fixes[0].link, "/pricing");
  for (const p of [crash, lim, plainProblem("STUDIO_FAILED: pod crashed", { charged: true }), plainProblem("TypeError: cannot read x of undefined")]) assert.doesNotMatch(p.text, /Something in the script stopped|STUDIO_|TypeError|undefined|\.js/);
});

test("the Director sizes In This Town at the engine's pace (other styles keep 2.7 w/s); a revision knows the words now", () => {
  const plan = planRequest({ style: TOWN, idea: "In this town, everybody waves at the bus. Except me.", lengthSec: 60, format: "9:16" });
  assert.match(JSON.stringify(plan), /249 to 284 words for 60 seconds/);
  const other = styleById("cutaway-explainer") ?? Object.values({}).at(0);
  if (other) assert.match(JSON.stringify(planRequest({ style: other, idea: "how a lock works", lengthSec: 60, format: "9:16" })), /2\.7 words a second/);
  const rev = reviseRequest({ style: TOWN, storyboard: { title: "t", hook: "h", scenes: [{ id: "s1", narration: words(154), visual: "v", camera: "c", seconds: 60 }] }, ask: "make it longer", lengthSec: 60 });
  assert.match(JSON.stringify(rev), /The narration has 154 words now/);
  assert.match(JSON.stringify(rev), /Never cut a script that is under its range/);
  assert.match(sizingRule(TOWN, 90), /368 to 426 words/);
});

test("the Generate card sends the CURRENT script every press; an old refusal clears once the plan changed", () => {
  const card = src("src/components/maestro/MaestroCards.jsx");
  assert.doesNotMatch(card, /town \?\? \(await prepareTown/);
  assert.match(card, /const t = await prepareTown\(worldsCall, draft, seconds\);/);
  assert.match(card, /cur\?\.status === "failed" && cur\.draftAt !== r\.draft\.updated_at/);
  assert.match(card, /addEventListener\("zyvo:draft-changed"/);
  assert.match(card, /disabled=\{busy \|\| blocked\}/);
  assert.match(card, /plainProblem\(\{ text: run\.error, cause: run\.cause, kind: run\.failKind, code: run\.errorCode \}/);
  assert.match(card, /else if \(fx\.retry\) go\(\); else if \(fx\.link\) navigate\(fx\.link\);/);
  assert.match(card, /data-testid="town-today"/);
  assert.doesNotMatch(card, /\{run\.error\}<\/p>/);   // never the raw error
  const page = src("src/pages/maestro/MaestroPage.jsx");
  assert.match(page, /new CustomEvent\("zyvo:draft-changed", \{ detail: \{ draftId: c\.draftId \} \}\)/);
  const brain = src("supabase/functions/_shared/maestro/brain.js");
  assert.match(brain, /never cut or trim it to fix a length message/);
  assert.match(brain, /script_length: \{ words: fit\.words, words_needed: fit\.need, words_at_most: fit\.most/);
});

test("Make it on Zyvo: In This Town with the new UI on is made right here in the new flow, never the old page", () => {
  const mc = src("src/components/create/MakeChoice.jsx");
  assert.match(mc, /if \(v2\.on && isTownStyle\(style\)\) return <TownHere draft=\{draft\} style=\{style\} \/>;/);
  assert.match(mc, /how: "town", credits: townPrice\(seconds\)/);
  assert.match(src("src/components/create/StylePreviewModal.jsx"), /!\(v2\.on && isTownStyle\(style\)\) && <a href=\{style\.engine\.path\}/);
  assert.match(src("src/pages/create/DirectorPage.jsx"), /draft\.status === "sent_zyvo" && !\(v2\.on && isTownStyle\(style\)\)/);
});

test("chats: the 3 latest in the menu; all of them in the Maestro page's own panel, newest first", () => {
  // the menu that shows the chats (laptop-transfer: toolshell.jsx; main: the owner copy toolshellStudio.jsx)
  const menus = ["toolshell.jsx", "toolshellStudio.jsx"].map((f) => { try { return src(`src/components/workspace/${f}`); } catch { return ""; } }).filter((s) => s.includes("useMaestroChats("));
  assert.ok(menus.length > 0);
  for (const m of menus) assert.match(m, /useMaestroChats\(3\)/);
  const page = src("src/pages/maestro/MaestroPage.jsx");
  assert.match(page, /data-testid="maestro-chats-panel"/);
  assert.match(page, /\{chats\.map\(\(c\) => \{/);
  assert.match(src("supabase/functions/maestro-api/index.ts"), /order\("updated_at", \{ ascending: false \}\)/);
});

test("round 2: lines are never cut (the card shows them whole; a long scene splits at a full sentence)", async () => {
  const S = await import("../supabase/functions/_shared/director/storyboard.js");
  const long = "The knocking stops when the clock says twelve. Everybody stays in bed and waits for it to leave. But I wanted to know what it wanted, so I got up and walked down the dark hall to the cold front door.";
  for (const part of S.splitNarration(long, 120)) { assert.ok(part.length <= 120); assert.match(part, /[.!?,]$|\w$/); assert.ok(long.includes(part)); }
  const sb = S.cleanStoryboard({ title: "t", hook: "h", scenes: [{ id: "s5", narration: `${long} ${long} ${long}`, visual: "v", camera: "c", seconds: 20 }] });
  assert.ok(sb.scenes.length >= 2);
  for (const sc of sb.scenes) assert.match(sc.narration, /door\.$/);
  assert.doesNotMatch(src("supabase/functions/_shared/maestro/brain.js"), /clean\(s\.narration, 160\)/);
});

test("round 2: the user's own first line is the hook, word for word; 'Except me' is one shape among several", async () => {
  const S = await import("../supabase/functions/_shared/director/storyboard.js");
  const idea = "In this town, something knocks on every door at midnight. Everybody stays quiet. Last night I knocked back.";
  assert.equal(S.ownFirstLine(idea), "In this town, something knocks on every door at midnight.");
  assert.equal(S.ownFirstLine("a town where it never stops raining"), null);
  const out = S.withFirstLine({ title: "t", hook: "x", scenes: [{ id: "s1", narration: "In this town, everybody hears knocks. Except me. I listen at the door.", visual: "v", camera: "c", seconds: 6 }] }, S.ownFirstLine(idea));
  assert.equal(out.hook, "In this town, something knocks on every door at midnight.");
  assert.equal(out.scenes[0].narration, "In this town, something knocks on every door at midnight. I listen at the door.");
  assert.match(JSON.stringify(planRequest({ style: TOWN, idea, lengthSec: 60, format: "9:16" })), /THE USER'S OWN FIRST LINE/);
  assert.ok((TOWN.hookShapes ?? []).length >= 5);
  assert.ok(!TOWN.ideas.every((i) => /Except (me|mine)\.$/.test(i)));
  assert.match(src("supabase/functions/_shared/director/api.js"), /sb = withFirstLine\(sb, ownFirstLine\(idea\)\)/);
  assert.match(src("supabase/functions/_shared/maestro/brain.js"), /never add \\"Except me\\"/);
});

test("round 2: the chats panel closes / opens (remembered); a phone opens the list; no Recent chats under the bar", () => {
  const page = src("src/pages/maestro/MaestroPage.jsx");
  assert.match(page, /const PANEL_KEY = "zyvo:maestro-chats-panel";/);
  assert.match(page, /data-testid="maestro-panel-toggle"/);
  assert.match(page, /data-testid="maestro-panel-open"/);
  assert.match(page, /data-testid="maestro-chats-menu"/);
  assert.match(page, /data-testid="maestro-chats-drawer"/);
  assert.doesNotMatch(page, /Recent chats/);
});

test("the engine's daily count and its new refusals read right (2026-11-29 engine update)", async () => {
  const { todayLine } = await import("../src/components/maestro/MaestroCards.jsx").catch(() => ({}));
  const card = src("src/components/maestro/MaestroCards.jsx");
  assert.match(card, /max == null \? `Videos today: \$\{used\}`/);   // the owner: no limit, no "of"
  if (todayLine) { assert.equal(todayLine({ today: { used: 3, max: null } }), "Videos today: 3"); assert.equal(todayLine({ today: { used: 4, max: 20 } }), "Videos today: 4 of 20"); }
  const lim = plainProblem({ text: "That's today's 20 finished videos. Come back tomorrow." });
  assert.equal(lim.kind, "limit"); assert.deepEqual(lim.fixes, []);
  const cut = plainProblem("Line 5 looks cut off mid-word (\"…I wanted t\"). Finish the line before making the video.");
  assert.match(cut.text, /^Line 5 looks cut off mid-word/); assert.equal(cut.fixes[0].label, "Fix it for me");
  const rp = plainProblem("Our GPU render service (RunPod) is out of credit, so the video can't be made right now. Nothing was charged.");
  assert.deepEqual(rp.fixes, []);
});
