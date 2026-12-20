// The owner's test 2026-11-29: the spelling check before Generate (only typo swaps, nothing else changes), the engine's
// status line after "Make my video" (the 30-second note only with no status at all), every new sign-up lands in Maestro.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyFixes, cleanFixes, isTypoSwap, spellLines, spellRequest } from "../supabase/functions/_shared/director/spelling.js";
import { makeDirector } from "../supabase/functions/_shared/director/api.js";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const scenes = [
  { narration: "In this town, you never walk trough the park at night.", seconds: 4 },
  { narration: "But tonight I had to tlook ouside.", seconds: 3 },
  { narration: "Grandma says the Glimmerfolk are real.", seconds: 3 },
];

test("only real typo swaps found in that line count; a rewrite or a made-up line is dropped", () => {
  const lines = spellLines(scenes);
  const fixes = cleanFixes(lines, { fixes: [
    { line: 1, from: "trough", to: "through" },
    { line: 2, from: "tlook ouside", to: "look outside" },
    { line: 3, from: "Glimmerfolk are real", to: "monsters exist" },   // a rewrite, not a typo
    { line: 1, from: "forest", to: "forrest" },                          // not in the line
    { line: 9, from: "x", to: "y" },                                     // no such line
    { line: 1, from: "at", to: "at" },                                   // no change
  ] });
  assert.deepEqual(fixes, [{ line: 0, from: "trough", to: "through" }, { line: 1, from: "tlook ouside", to: "look outside" }]);
  assert.equal(isTypoSwap("the", "a dark and stormy"), false);
  assert.equal(cleanFixes(["I was at the throughway"], { fixes: [{ line: 1, from: "through", to: "trough" }] }).length, 0, "never inside another word");
});

test("applying changes those words only: every other character stays", () => {
  const { scenes: next, applied } = applyFixes(scenes, [{ line: 0, from: "trough", to: "through" }, { line: 1, from: "tlook ouside", to: "look outside" }]);
  assert.equal(applied.length, 2);
  assert.equal(next[0].narration, "In this town, you never walk through the park at night.");
  assert.equal(next[1].narration, "But tonight I had to look outside.");
  assert.equal(next[2].narration, scenes[2].narration);
  assert.deepEqual(next.map((s) => s.seconds), [4, 3, 3]);
  assert.equal(scenes[0].narration.includes("trough"), true, "the input isn't changed");
  assert.match(spellRequest(spellLines(scenes)).user, /^The script, one line per number:\n1\. In this town/);
});

test("the director's spellcheck / spellfix: checked once per plan version, a fix re-checked against the plan as it is now", async () => {
  let d = { id: "11111111-1111-4111-8111-111111111111", user_id: "u", style_id: "in-this-town", scenes, updated_at: "a" };
  let calls = 0;
  const store = { getDraft: async () => d, updateDraft: async (_u, _id, patch) => (d = { ...d, ...patch, updated_at: "b" }) };
  const spell = async () => { calls++; return { fixes: [{ line: 1, from: "trough", to: "through" }, { line: 3, from: "Glimmerfolk", to: "Shimmerfolk" }] }; };
  const dir = makeDirector({ store, llm: null, user: async () => ({ plan: "free", paid: false }), spell });
  const a = await dir.handle("u", { action: "spellcheck", draftId: d.id });
  assert.deepEqual(a.fixes.map((x) => x.to), ["through", "Shimmerfolk"]);
  await dir.handle("u", { action: "spellcheck", draftId: d.id });
  assert.equal(calls, 1, "the same plan version is checked once");
  const f = await dir.handle("u", { action: "spellfix", draftId: d.id, fixes: [a.fixes[0], { line: 1, from: "park", to: "a whole new place" }] });
  assert.deepEqual(f.applied, [{ line: 0, from: "trough", to: "through" }], "a non-typo sent by hand is refused");
  assert.equal(d.scenes[0].narration, "In this town, you never walk through the park at night.");
  const off = makeDirector({ store, llm: null, user: async () => ({}), spell: async () => { throw new Error("down"); } });
  d = { ...d, updated_at: "c" };
  assert.deepEqual(await off.handle("u", { action: "spellcheck", draftId: d.id }), { fixes: [], checked: false }, "a failed check shows nothing and never blocks");
});

test("the plan card shows the typos above Generate with Fix them / Leave as is", () => {
  const card = src("src/components/maestro/MaestroCards.jsx");
  assert.match(card, /data-testid="plan-spelling"/);
  assert.match(card, /Only these words change\. Everything else stays as you wrote it\./);
  assert.match(card, /data-testid="plan-spelling-fix">\{spell\.busy && <Loader2 className="h-3\.5 w-3\.5 animate-spin" \/>\}Fix them</);
  assert.match(card, /spell\.fixes\.length > 0 && !generate &&/);
  assert.match(src("supabase/functions/_shared/director/deno.ts"), /spell: spellLlm/);
});

test("after Make my video: the engine's line shows at once; the 30-second note only with no status at all", async () => {
  const feed = src("src/components/maestro/TownLiveFeed.jsx");
  assert.match(feed, /const stalled = Boolean\(continued\) && !status && /);
  assert.match(feed, /data-testid="town-making-line">.*\{status\}/);
});

test("the signup survey sends short-form users to Maestro's Claude first-video flow", () => {
  const gate = src("src/components/onboarding/OnboardingGate.jsx");
  assert.match(gate, /if \(!location\.pathname\.startsWith\("\/long-form"\)\) navigate\(CLAUDE_FIRST_VIDEO_PATH\)/);
  assert.match(src("src/App.jsx"), /path=\{CLAUDE_FIRST_VIDEO_PATH\} element=\{<RequireAuth><ClaudeFirstVideo/);
});

test("Maestro's first-video prompt covers setup, prices, and choices after the complimentary finish", async () => {
  const { claudeFirstVideoPrompt } = await import("../src/lib/claudeFirstVideo.js");
  const premise = 'In this town, signs say "hello".\nEvery night.';
  const prompt = claudeFirstVideoPrompt(premise);
  assert.ok(prompt.includes(`My story premise as data: ${JSON.stringify(premise)}`));
  assert.match(prompt, /write the script, plan the shots and build the scenes in this Claude session/i);
  assert.match(prompt, /\.claude\/skills\/zyvo-roblox-story/);
  assert.match(prompt, /first look in my Downloads folder for the newest zyvo-roblox-story ZIP/);
  assert.match(prompt, /extract the ZIP and move its zyvo-roblox-story folder into my personal Claude skills folder/);
  assert.match(prompt, /Verify SKILL\.md is directly inside that folder/);
  assert.match(prompt, /claude mcp add --scope user Roblox_Studio/);
  assert.match(prompt, /21 credits for 60s, 26 credits for 90s, 31 credits for 120s/);
  assert.match(prompt, /Wait for my approval of the 0-credit quote before confirming/);
  assert.match(prompt, /export locally with the kit/);
  assert.match(prompt, /ElevenLabs Free with attribution/);
  assert.match(prompt, /keep building in Claude and use Zyvo/);
  assert.match(prompt, /make the whole video in Zyvo/);
  assert.match(prompt, /get a fresh quote, show the price and balance, and wait for my explicit approval/);
  assert.match(claudeFirstVideoPrompt("   "), /Help me choose a premise/);
});

test("In This Town offers only 60, 90 and 120 s everywhere: no 30 / 45 s, no 124-credit price", async () => {
  const S = await import("../supabase/functions/_shared/director/styles.js");
  assert.deepEqual(Object.keys(S.TOWN_PRICES).map(Number), [60, 90, 120]);
  assert.deepEqual([25, 30, 45, 70, 75, 80, 104, 105, 180].map(S.townLengthOf), [60, 60, 60, 60, 90, 90, 90, 120, 120]);
  const engine = { lengths: [30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 180], prices: { 30: 124, 60: 219, 90: 313, 120: 407 }, defaultLength: 30 };
  const c = S.townChoices(engine);
  assert.deepEqual(c, { lengths: [60, 90, 120], prices: { 60: 219, 90: 313, 120: 407 }, defaultLength: 60 });
  assert.ok(!Object.values(c.prices).includes(124));
  const { lengthFit, TOWN_PACE } = await import("../supabase/functions/_shared/director/pace.js");
  const long = Array.from({ length: 300 }, () => "word").join(" ");
  const fit = lengthFit(long, 60, { ...TOWN_PACE, lengths: [30, 45, 60, 70, 90, 120], minSec: 30 });
  assert.ok(!fit.fits || [60, 90, 120].includes(fit.fits.seconds), "a fix offers only 60 / 90 / 120");
  const hook = src("src/components/viral-tools/blocky-worlds/hooks/useBlockyWorlds.js");
  assert.match(hook, /const c = townChoices\(a\); setAccess\(\{ \.\.\.a, \.\.\.c \}\); setLengthSec\(c\.defaultLength\);/);
  assert.match(src("supabase/functions/_shared/zyvoMcp/tools.js"), /enum: \[60, 90, 120\]/);
});

test("the engine's live answers: signed frames per shot and version, the capped AI fix price, busy.text after Make my video", async () => {
  const { mergeLive, busyWords } = await import("../src/lib/townLive.js");
  const u = (k) => `https://x.supabase.co/storage/v1/object/sign/b/shot_1_v1_${k}.jpg?token=t`;
  const live = { v: 1, step: { stage: "review" }, shots: [{ n: 1, v: 1, state: "pass", thumbUrl: u("mid"), frames: { start: u("start"), mid: u("mid"), end: u("end") },
    versions: [{ v: 1, label: "Original", stillUrl: u("big"), thumbUrl: u("mid"), frames: { start: u("start"), mid: u("mid"), end: u("end") }, ok: true }], chosen: 1 }],
    review: { open: true, aiFix: { credits: 60, full: 245, cap: 60, shots: [1], state: "ready" }, busy: { what: "making", text: "Making your video: starting the video machine", at: "2026-11-29T19:40:00Z" } } };
  const f = mergeLive(null, live, 1);
  assert.deepEqual(f.shots[0].frames, { start: u("start"), mid: u("mid"), end: u("end") });
  assert.equal(f.shots[0].versions[0].frames.end, u("end"));
  assert.equal(f.review.aiFix.credits, 60);
  assert.equal(f.review.aiFix.full, 245);
  assert.equal(busyWords(f.review.busy), "Making your video: starting the video machine");
  assert.match(src("src/components/maestro/TownLiveFeed.jsx"), /\{ai\.credits\} credits\{ai\.full > ai\.credits \?/);
});

test("one start per plan: Maestro's Generate and the In This Town page drop a second press while the first is on its way", () => {
  const card = src("src/components/maestro/MaestroCards.jsx");
  assert.match(card, /const STARTING = new Set\(\);/);
  assert.match(card, /if \(STARTING\.has\(card\.draftId\)\) return;\s*const cur = readRun\(card\.draftId\);\s*if \(cur\?\.runId && !\["failed", "done"\]\.includes\(cur\.status\)\) \{ setRun\(cur\); return; \}\s*STARTING\.add\(card\.draftId\);/);
  assert.match(card, /\} finally \{ STARTING\.delete\(card\.draftId\); setBusy\(false\); \}/);
  const hook = src("src/components/viral-tools/blocky-worlds/hooks/useBlockyWorlds.js");
  assert.match(hook, /if \(inFlight\.current\) return \{ ok: false, inFlight: inFlight\.current \};/);
  assert.match(src("src/components/viral-tools/blocky-worlds/BlockyWorldsStudio.jsx"), /if \(r && !r\.ok && !r\.inFlight\) handleError\(r\.error\);/);
});

test("the AI fix is hidden unless the engine has it on for this account (aiFixOn)", async () => {
  const { reviewOf } = await import("../src/lib/townLive.js");
  const ai = { credits: 60, full: 245, cap: 60, shots: [1], state: "ready" };
  assert.equal(reviewOf({ open: true, aiFixOn: false, aiFix: ai }).aiFix, null);
  assert.equal(reviewOf({ open: true, aiFixOn: false, aiFix: null }).aiFix, null);
  assert.equal(reviewOf({ open: true, aiFixOn: true, aiFix: ai }).aiFix.credits, 60);
});

test("every new-UI start asks for the director review (review: true); the old In This Town page never does", async () => {
  const { startTown } = await import("../src/lib/townHandover.js");
  const calls = [];
  const call = async (a, b) => { calls.push([a, b]); return { id: "r1" }; };
  await startTown(call, "d1");
  await startTown(call, "d2", { confirmLive: true });
  assert.deepEqual(calls, [["start", { draftId: "d1", review: true }], ["start", { draftId: "d2", review: true, confirmLive: true }]]);
  assert.doesNotMatch(src("src/components/viral-tools/blocky-worlds/hooks/useBlockyWorlds.js"), /review: true/);
});

test("the free preview's paywall shows the engine's note as written (preview.engineNote)", () => {
  const card = src("src/components/maestro/MaestroCards.jsx");
  assert.match(card, /const engineNote = run\.previewInfo\?\.engineNote \? String\(run\.previewInfo\.engineNote\)\.slice\(0, 200\) : null;/);
  assert.match(card, /data-testid="free-engine-note">\{engineNote\}</);
  assert.match(card, /data-testid="free-engine-note-lock">\{engineNote\}</);
});

test("the release: the old In This Town page leads a new-UI account into Maestro (its typed rule along), ?old=1 keeps it", () => {
  const p = src("src/pages/workspace/BlockyWorlds.jsx");
  assert.match(p, /const leave = v2\.on && !keepOld;/);
  assert.match(p, /if \(!v2\.ready && !keepOld\) return null;/);
  assert.match(p, /<Navigate replace to="\/maestro" state=\{topic \? \{ text: `Make an In This Town video: \$\{topic\}` \} : undefined\} \/>/);
  assert.match(p, /return <BlockyWorldsOld \/>;/);
});

test("the new interface for logged-out visitors too: the server's guest answer follows the one switch", async () => {
  const A = await import("../supabase/functions/_shared/studioV2/access.js");
  assert.equal(A.studioV2ForGuests("all"), true);
  for (const m of ["owner", "off", undefined, "everyone"]) assert.equal(A.studioV2ForGuests(m), false, String(m));
  const api = src("supabase/functions/maestro-api/index.ts");
  assert.match(api, /if \(\(authError \|\| !u\) && body\?\.action === "access"\) return ok\(req, \{ studioV2: studioV2ForGuests\(Deno\.env\.get\("STUDIO_V2_ACCESS"\)\), guest: true \}\);/);
  assert.ok(api.indexOf("studioV2ForGuests(Deno") < api.indexOf('"Sign in to chat with Maestro."'), "only the access question is answered for a visitor");
  const v2 = src("src/lib/studioV2.js");
  assert.match(v2, /export const GUEST = "guest";/);
  assert.match(v2, /else askStudioV2\(GUEST\)\.then/);
});

test("a visitor who tries Maestro, a studio, Quick Generate or Home's box gets the offer, and what they typed waits", () => {
  const offer = src("src/components/create/SignUpOffer.jsx");
  assert.match(offer, /export const OFFER_TITLE = "Make an In This Town video";/);
  assert.doesNotMatch(offer, /OFFER_(TITLE|LINE) = "[^"]*free/i, "no free-video promise (owner 2026-11-30)");
  assert.doesNotMatch(offer, />Sign up free</);
  assert.equal((offer.match(/<button /g) ?? []).length, 2, "one sign-up button (and the close cross)");
  assert.match(offer, /returnTo=\{returnTo\}/);
  const m = src("src/pages/maestro/MaestroPage.jsx");
  assert.match(m, /if \(!signedIn\) \{ savePendingPrompt\("maestro", t\); setSignIn\(true\); return; \}/);
  assert.match(m, /<SignUpOffer where="maestro" returnTo=\{`\$\{location\.pathname\}\$\{location\.search\}`\}/);
  for (const f of ["src/components/create/PromptBar.jsx", "src/pages/create/QuickGenerate.jsx", "src/components/home-v2/HomeHero.jsx"]) assert.match(src(f), /<SignUpOffer where="/, f);
  const bar = src("src/components/launch/AnnouncementBar.jsx");
  assert.match(bar, /<Link to="\/maestro"/);
  assert.match(bar, /\{offer \? OFFER_TITLE : BLOCKY_WORLDS_NAME\}/);
});

test("the free preview is off (owner 2026-11-30): the site promises no free video anywhere", async () => {
  const fv = src("src/lib/freeVideo.js");
  assert.match(fv, /export const FREE_VIDEO_UI = false;/);
  assert.match(fv, /if \(!FREE_VIDEO_UI\) return null;\r?\n  if \(raw\) return fv;/);
  const bar = src("src/components/launch/AnnouncementBar.jsx");
  assert.doesNotMatch(bar, /"FREE"|Start free|OFFER_TITLE \} free/);
  // everything that promised it hangs on useFreeVideo (null now): the first message, the reminders, the pointer, the card
  for (const f of ["src/pages/maestro/MaestroPage.jsx", "src/components/maestro/FreeVideoReminder.jsx", "src/components/create/PromptBar.jsx", "src/components/maestro/MaestroCards.jsx"]) assert.match(src(f), /useFreeVideo\(/, f);
});

test("refresh never shows the old UI: the pre-rendered markup isn't painted, the wait shows the last answer (owner 2026-11-30)", async () => {
  const gen = src("scripts/generateSeoHtml.js");
  assert.match(gen, /tags\.push\(`<script>\$\{V2_GUARD\}<\/script>`\);/, "every pre-rendered page carries the guard");
  assert.match(gen, /s\.textContent=\\"#root\{visibility:hidden\}\\"/);
  // (owner 2026-12-20) the pre-render is the signed-out page now: hidden only with a saved session or a visitor told "no"
  assert.match(gen, /if\(!s&&!\(g&&g\.allowed===false\)\)return;/, "a signed-out visitor (not told no) paints the pre-render");
  const v2 = src("src/lib/studioV2.js");
  assert.match(v2, /return r == null \? \{ on: lastAnswer\(userId\) \?\? DEFAULT_ON, ready: false \}/);
  assert.match(v2, /if \(loading\) return \{ on: lastAnswer\(null\) \?\? guestGuess\(\), ready: false \};/);
  assert.match(v2, /if \(!userId && SSR\) return \{ on: PRERENDER_GUEST_V2, ready: !loading \};/, "the pre-render draws the signed-out page");
  assert.match(src("src/main.jsx"), /if \(document\.documentElement\.dataset\.shell === "true"\) \{\s*container\.replaceChildren\(\);\s*document\.getElementById\("shell-hide"\)\?\.remove\(\);/);
});

test("the Director (owner 2026-11-30): Haiku, every call's tokens and cost logged, 3 plans a day free / 30 paying, the outage line", async () => {
  const { makeDirector, DIRECTOR_LIMITS, OUTAGE } = await import("../supabase/functions/_shared/director/api.js");
  assert.deepEqual(DIRECTOR_LIMITS, { plan: { free: 3, paid: 30 }, revise: { free: 10, paid: 60 } });
  assert.equal(OUTAGE, "We're having a short outage, try again soon.");
  const rows = [], marks = [];
  const store = {
    countDrafts: async () => 0, countUsage: async (_u, kind) => rows.filter((r) => r.kind === kind && r.ok).length,
    logUsage: async (r) => { rows.push({ ...r }); return rows.length; }, markUsage: async (id, ok, meta) => { rows[id - 1].ok = ok; marks.push({ ok, meta }); },
    insertDraft: async (d) => ({ ...d, id: "11111111-1111-4111-8111-111111111111", created_at: "x", updated_at: "x" }),
  };
  const llm = async (_req, _kind, meta) => { Object.assign(meta, { model: "claude-haiku-5-5", input_tokens: 1203, output_tokens: 1373, cost_usd: 0.0008 }); return { title: "T", hook: "In this town, nobody whistles.", scenes: [{ narration: "In this town, nobody whistles after dark.", visual: "a town", seconds: 6 }] }; };
  const free = makeDirector({ store, llm, user: async () => ({ plan: "free", paid: false }) });
  const plan = () => free.handle("u", { action: "plan", styleId: "in-this-town", idea: "In this town, nobody whistles after dark", lengthSec: 60 });
  for (let i = 0; i < 3; i++) await plan();
  assert.deepEqual(marks[0], { ok: true, meta: { model: "claude-haiku-5-5", input_tokens: 1203, output_tokens: 1373, cost_usd: 0.0008 } });
  await assert.rejects(plan(), (e) => e.code === "DAILY_LIMIT" && /You've hit today's limit of 3 plans on the free plan/.test(e.message) && e.extra.upgrade_url === "/pricing");
  rows.length = 0;
  const paid = makeDirector({ store, llm, user: async () => ({ plan: "pro", paid: true }) });
  for (let i = 0; i < 30; i++) await paid.handle("u", { action: "plan", styleId: "in-this-town", idea: "In this town, nobody whistles after dark", lengthSec: 60 });
  await assert.rejects(paid.handle("u", { action: "plan", styleId: "in-this-town", idea: "In this town, nobody whistles after dark", lengthSec: 60 }), (e) => e.code === "DAILY_LIMIT" && e.extra.upgrade_url === null);
  const broken = makeDirector({ store: { ...store, countUsage: async () => 0 }, llm: async () => { throw new Error("credit balance is too low"); }, user: async () => ({ paid: false }) });
  await assert.rejects(broken.handle("u", { action: "plan", styleId: "in-this-town", idea: "In this town, nobody whistles after dark", lengthSec: 60 }), (e) => e.message === OUTAGE);
  const dn = src("supabase/functions/_shared/director/deno.ts");
  assert.match(dn, /export const PLANNER_MODEL = "claude-haiku-5-5";/);
  assert.match(dn, /thinking: \{ type: "disabled" \},/);
  assert.match(dn, /max_tokens: PLANNER_MAX_TOKENS,/);
  assert.doesNotMatch(dn, /max_tokens: 8000/);
  assert.match(src("supabase/migrations/20261228100000_director_usage_cost.sql"), /ADD COLUMN IF NOT EXISTS cost_usd/);
});

test("Maestro (owner 2026-11-30): free 15 messages a day, the friendly limit with Upgrade, the outage line; visitors get no Claude call", async () => {
  const { MAESTRO } = await import("../supabase/functions/_shared/maestro/brain.js");
  assert.equal(MAESTRO.limits.free, 15);
  const brain = src("supabase/functions/_shared/maestro/brain.js");
  assert.match(brain, /"We're having a short outage, try again soon\."/);
  assert.match(brain, /cards\.push\(\{ type: "limit", text: e\.message, upgradeUrl: e\.extra\?\.upgrade_url \?\? null \}\)/);
  assert.match(src("src/pages/maestro/MaestroPage.jsx"), /c\.type === "limit" \? <LimitNotice key=\{i\} text=\{c\.text\} upgradeUrl=\{c\.upgradeUrl\} \/>/);
  assert.match(src("src/lib/maestro.js"), /export const MAESTRO_DOWN = "We're having a short outage, try again soon\.";/);
  const api = src("supabase/functions/maestro-api/index.ts");
  const guest = api.indexOf('body?.action === "access") return ok(req, { studioV2: studioV2ForGuests');
  assert.ok(guest > 0 && api.indexOf("maestro.handle(") > guest, "a visitor only gets the yes/no answer, never a model call");
  assert.match(src("supabase/functions/director-api/index.ts"), /requireUser\(req\)/);
});
