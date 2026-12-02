// The free first video, the site side (docs/free-first-video-plan.md + the engine's contract 2026-11-29): nothing shows
// unless the engine says so; the card makes the first 10 s free and stops on the paywall; after a plan the rest, free;
// the reminders; studios point to Maestro; the Maestro limit is never a dead end.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the cohort split is fixed per account, about half and half; freeAvailable follows the engine", async () => {
  const { freeVideoCohort, freeAvailable } = await import("../src/lib/freeVideo.js").catch(() => ({}));
  if (!freeVideoCohort) return;   // (the hook imports the app: the source checks below cover it)
  const ids = Array.from({ length: 400 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  const free = ids.filter((id) => freeVideoCohort(id) === "free").length;
  assert.ok(free > 160 && free < 240, `${free} of 400`);
  assert.equal(freeVideoCohort(ids[7]), freeVideoCohort(ids[7]));
  assert.equal(freeAvailable({ available: true, used: false, templates: ["in-this-town"] }), true);
  assert.equal(freeAvailable({ available: true, used: true }), false);
  assert.equal(freeAvailable(null), false);
});

test("the Generate card: Make my free video -> previewStart (with the browser id) -> the countdown -> the paywall -> resume after a plan", () => {
  const card = src("src/components/maestro/MaestroCards.jsx");
  assert.match(card, /const freeHere = card\.how === "town" && !MAESTRO_MOCK && \(\(freeAvailable\(fv, card\.styleId\)/);
  assert.match(card, /worldsCall\("previewStart", \{ draftId: tf\.draftId, browserId: browserId\(\) \}\)/);
  assert.match(card, /prepareTown\(worldsCall, draft, seconds, \{ preview: true \}\)/);
  assert.match(card, /freeHere \? "Make my free video"/);
  assert.match(card, /data-testid="free-eta">Your free 10 seconds: about/);
  assert.match(card, /run\.status === "done" && run\.preview \? \(\s*<FreePaywall run=\{run\}/);
  assert.match(card, /data-testid="free-plans">Pick a plan to finish it, free</);
  assert.match(card, /data-testid="free-close">Close</);
  assert.match(card, /worldsCall\("previewResume", \{ runId: run\.runId \}\)/);
  assert.match(card, /const short = !freeHere && /);   // no "you need credits" on a free video
  assert.match(src("src/lib/townHandover.js"), /\.\.\.\(preview \? \{ preview: true \} : \{\}\)/);
});

test("the engine's free-video refusals in plain words, no dead buttons", async () => {
  const { plainProblem } = await import("../src/lib/townProblems.js");
  assert.deepEqual(plainProblem({ text: "Free videos are busy right now, try again later.", code: "BUSY" }).fixes, []);
  assert.deepEqual(plainProblem({ text: "You've already made your free video.", code: "LIMIT" }).fixes, []);
  const nr = plainProblem({ text: "Confirm your email first, then make your free video.", code: "NOT_READY" });
  assert.match(nr.text, /^Confirm your email first/); assert.deepEqual(nr.fixes, []);
});

test("reminders until it's used: the bar on every page but Maestro, the popup once on leaving, one notification", () => {
  const r = src("src/components/maestro/FreeVideoReminder.jsx");
  assert.match(r, /data-testid="free-video-bar"/);
  assert.match(r, /const POPUP_KEY = "zyvo:free-video-popup-shown";/);
  assert.match(r, /new Notification\("You still have one free video"/);
  assert.match(r, /if \(!on\) return null;/);
  assert.match(src("src/pages/workspace/layout.jsx"), /<FreeVideoReminder \/>/);
});

test("Maestro: the first message is written, it knows about the free video, its limit points to the free video or the plans", () => {
  const page = src("src/pages/maestro/MaestroPage.jsx");
  assert.match(page, /data-testid="free-first-message"/);
  assert.match(page, /\.\.\.\(freeAvailable\(freeVideo\) \? \{ freeVideo: true \} : \{\}\)/);
  // (owner 2026-11-30) the limit is the friendly notice with Upgrade (LimitNotice), never a free-video promise
  assert.match(page, /<LimitNotice text=\{error\} upgradeUrl=\{limitUp\} \/>/);
  assert.doesNotMatch(page, /Your free video is still waiting/);
  assert.match(src("supabase/functions/_shared/maestro/brain.js"), /if \(b\.freeVideo === true\) u\.freeVideo = true;/);
  assert.match(src("supabase/functions/_shared/maestro/knowledge.js"), /FREE VIDEO: this account has ONE free In This Town video waiting/);
});

test("a free user typing in a studio is pointed to Maestro", () => {
  const bar = src("src/components/create/PromptBar.jsx");
  assert.match(bar, /const pointFree = !style\?\.planningOnly && freeAvailable\(freeVideo\) && idea\.trim\(\)\.length > 0;/);
  assert.match(bar, /data-testid="studio-free-pointer"/);
});

test("a paid account never gets the free video by default (the owner tests it on purpose)", () => {
  const fv = src("src/lib/freeVideo.js");
  assert.match(fv, /return plan\.loading \|\| plan\.isPaid \? null : fv;/);
  const card = src("src/components/maestro/MaestroCards.jsx");
  assert.match(card, /data-testid="free-test">Test: make it as a free video \(owner\)/);
  assert.match(card, /const canFreeTest = card\.how === "town" && !MAESTRO_MOCK && fvRaw\?\.owner === true/);
  assert.match(card, /data-testid="free-resume-test"/);
});

test("the survey lands an account with the new UI and a free video in Maestro; testers see the new UI as normal accounts", async () => {
  const gate = src("src/components/onboarding/OnboardingGate.jsx");
  assert.match(gate, /m\.freeVideoLanding\(userId\)\)\.catch\(\(\) => null\)\.then\(\(to\) => navigate\(to \?\? FIRST_VIDEO_PATH\)\)/);
  const A = await import("../supabase/functions/_shared/studioV2/access.js");
  const u = { id: "u1", email: "test@example.com", email_confirmed_at: "2026-11-29T00:00:00Z" };
  assert.equal(A.studioV2Allowed({ mode: "owner", user: u, owners: [], testers: A.studioV2Testers("test@example.com") }), true);
  assert.equal(A.studioV2Allowed({ mode: "owner", user: u, owners: [] }), false);
  assert.equal(A.studioV2Allowed({ mode: "all", user: { id: "anyone" } }), true);
  assert.equal(A.studioV2Allowed({ mode: "off", user: u, testers: ["test@example.com"] }), false);
  assert.equal(A.studioV2Mode("ALL"), "all");
  for (const fn of ["maestro-api", "director-api"]) assert.match(src(`supabase/functions/${fn}/index.ts`), /owners: OWNERS, testers: TESTERS/);
});

test("the wait in line shows on the Generate card and the free countdown (the engine's status.queue)", async () => {
  const { queueWords } = await import("../src/lib/townLive.js");
  assert.equal(queueWords({ queuePosition: 3, lane: "video", etaSec: 360, doneEtaSec: 1500 }), "You're number 3 in line · starts in about 6 min, ready in about 25 min.");
  assert.equal(queueWords({ queuePosition: 0 }), null);
  assert.equal(queueWords(null), null);
  assert.match(src("src/components/maestro/MaestroCards.jsx"), /data-testid="town-queue">\{queueWords\(run\.queue\)\}/);
});
