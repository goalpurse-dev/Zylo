// In This Town's live feed in the chat (docs/in-this-town-live-feed.md): the merge rules the grid depends on.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REVIEW_HINT, THUMB_KEEP_MS, busyWords, fixesWords, flaggedWords, mergeLive, stepLine } from "../src/lib/townLive.js";
import { mockTownReview, mockTownStatus, newMockReview } from "../src/lib/maestroMock.js";

const feedOf = (shots, extra = {}) => ({ v: 1, runId: "r", engine: "threejs", step: { stage: "previews", words: "Test-shooting every shot", detail: "2 of 3 shots" }, count: { done: 2, total: 3, pass: 1, fail: 1 }, shots, video: { ready: false }, ...extra });
const shot = (n, v, state, url) => ({ n, line: n, text: `line ${n}`, state, v, thumbUrl: url });

test("no feed (a customer run, the old engine, before planning): nothing to show, the step line falls back", () => {
  assert.equal(mergeLive(null, undefined), null);
  assert.equal(mergeLive(null, { v: 2, shots: [] }), null, "an unknown feed version is ignored");
  assert.deepEqual(stepLine({ status: "plan", progress: { stage: "previews", detail: "17 of 38 shots" } }, null), { words: "Test-shooting every shot", detail: "17 of 38 shots" });
  assert.deepEqual(stepLine({ status: "voice" }, null), { words: "Recording the voice", detail: "" });
});

test("the grid fills in, the count is the engine's, the step in its words", () => {
  const f = mergeLive(null, feedOf([shot(3, 0, "pending", null), shot(1, 1, "pass", "a1"), shot(2, 1, "fail", "b1")]), 1000);
  assert.deepEqual(f.shots.map((s) => s.n), [1, 2, 3], "in video order");
  assert.equal(f.detail, "2 of 3 shots");
  assert.equal(f.words, "Test-shooting every shot");
  assert.equal(f.shots[2].thumbUrl, null);
});

test("a repaired shot replaces its old still; an older answer never brings the old still back", () => {
  const a = mergeLive(null, feedOf([shot(1, 1, "pass", "a1"), shot(2, 1, "fail", "b1")]), 1000);
  const b = mergeLive(a, feedOf([shot(1, 1, "pass", "a1-resigned"), shot(2, 2, "repaired", "b2")]), 9000);
  assert.equal(b.shots[1].thumbUrl, "b2");
  assert.equal(b.shots[1].state, "repaired");
  assert.equal(b.shots[1].replacedAt, 9000, "flashes once");
  assert.equal(b.shots[0].thumbUrl, "a1", "the same still keeps its link (no reload every 8 s)");
  const c = mergeLive(b, feedOf([shot(1, 1, "pass", "a1"), shot(2, 1, "fail", "b1")]), 17000);
  assert.equal(c.shots[1].thumbUrl, "b2", "version 2 stays");
  const d = mergeLive(b, feedOf([shot(1, 1, "pass", "a1-fresh"), shot(2, 2, "repaired", "b2")]), 1000 + THUMB_KEEP_MS + 1);
  assert.equal(d.shots[0].thumbUrl, "a1-fresh", "an old link is swapped for the new signature before it expires");
});

test("the chat wires it: the status answer's live feed, the grid only for In This Town; the dev mock never ships", () => {
  const card = readFileSync(new URL("../src/components/maestro/MaestroCards.jsx", import.meta.url), "utf8");
  assert.match(card, /setFeed\(\(prev\) => mergeLive\(prev, v\?\.live\)\)/);
  assert.match(card, /card\.how === "town" \? <>.*?<TownLiveFeed runId=\{run\.runId\} feed=\{feed\} line=\{stepLine\(lastStatus, feed\)\} pct=\{run\.pct\} minutes=\{townMinutes\(seconds\)\}/);
  // the director review: every action goes to the In This Town API with the run (contract: docs/in-this-town-live-feed.md)
  assert.ok(card.includes(`worldsCall(action, { runId: run.runId, ...body })`));
  assert.ok(card.includes(`onReview={reviewCall}`));
  const feedSrc = readFileSync(new URL("../src/components/maestro/TownLiveFeed.jsx", import.meta.url), "utf8");
  for (const a of ["reviewContinue", "reviewChange", "reviewScene", "reviewAiFix"]) assert.ok(feedSrc.includes(`"${a}"`), a);
  assert.ok(feedSrc.includes(`text: r?.reply ||`), "the reply in plain words");
  assert.ok(feedSrc.includes(`{ ...(picked ? { shot: picked } : {}), note: note.trim() }`), "a plain instruction needs no shot");
  assert.ok(feedSrc.includes("if (r?.ok !== false) {") && feedSrc.includes(`onSent(ns);
      setNote("");`), "a refusal keeps the note to edit");
  assert.ok(feedSrc.includes(`setNote(prefill.current ?? shot?.flag?.suggest ?? "")`), "an opened shot pre-fills the engine's suggested fix");
  assert.ok(feedSrc.includes("}Make my video"), "one main button");
  assert.ok(feedSrc.includes("Let AI fix the flagged shots · {ai.credits} credits"), "the price before pressing");
  assert.ok(feedSrc.includes("Yes, make it") && feedSrc.includes("Describe the whole scene"));
  assert.doesNotMatch(feedSrc, /carries on by itself|reviewLeft/, "no countdown: it waits for the customer");
  assert.doesNotMatch(feedSrc, /"Simpler"|>Simpler</, "no 'SIMPLER' label");
  assert.match(feedSrc, /label: "Your review"/);
  // the free check before payment: showCheck with the lines as written; checked:false never warns
  assert.ok(card.includes(`worldsCall("showCheck", { lines: townLines(r.draft) })`));
  assert.ok(card.includes(`c?.checked !== false && c?.ok === false`));
  const ch = mergeLive(null, { v: 1, shots: [{ n: 2, v: 2, state: "safe" }, { n: 3, v: 2, state: "repaired", change: "His head was cut off, so this shot is wider." }, { n: 4, v: 1, state: "pass" }] }, 0);
  assert.deepEqual(ch.shots.map((x) => x.change), ["The planned shot didn't come out right, so we used a simpler shot of the same moment.", "His head was cut off, so this shot is wider.", null]);
  // an older engine's countdown is ignored (the review waits for the customer)
  const r = mergeLive(null, { v: 1, shots: [], review: { open: true, until: "2026-11-27T12:00:30Z", seconds: 60, notes: [{ n: 4, note: "closer", state: "queued" }] } }, 0);
  assert.equal(r.review.open, true);
  assert.equal(r.review.until, null);
  assert.deepEqual(r.review.notes, [{ n: 4, note: "closer", state: "queued" }]);
  assert.equal(r.review.aiFix, null, "no AI fix button unless the engine prices it");
  assert.equal(mergeLive(null, { v: 1, shots: [] }).review, null, "no pause unless the engine sends one");
  assert.match(card, /import\.meta\.env\.DEV && MAESTRO_MOCK && run\.kind === "town" \? \(await import\("\.\.\/\.\.\/lib\/maestroMock\.js"\)\)\.mockTownStatus/);
  assert.match(card, /import\.meta\.env\.DEV && MAESTRO_MOCK\s+\? \(await import\("\.\.\/\.\.\/lib\/maestroMock\.js"\)\)\.mockTownReview/);
});

test("the director review: flags, the counters, the fix budget, the AI fix with its refund", () => {
  const f = mergeLive(null, { v: 1, shots: [
    { n: 1, v: 1, state: "pass", flag: { why: "Her face is cut off.", suggest: "move the camera back" }, stillUrl: "big1" },
    { n: 2, v: 1, state: "pass", flag: null }, { n: 3, v: 1, state: "pass", flag: { why: "Too dark." } },
  ], review: { open: true, wait: true, fixes: { used: 3, max: 15 }, quick: [{ id: "closer", label: "Camera closer" }, { id: "" }],
    aiFix: { credits: 40, shots: [1, 3], state: "done", fixed: [1], failed: [3], refunded: 20 } } }, 0);
  assert.deepEqual(f.shots.map((s) => s.flag?.why ?? null), ["Her face is cut off.", null, "Too dark."]);
  assert.equal(f.shots[0].flag.suggest, "move the camera back");
  assert.equal(f.shots[2].flag.suggest, null);
  assert.equal(f.shots[0].stillUrl, "big1");
  assert.equal(f.review.flagged, 2, "counted from the shots when the engine sends no number");
  assert.equal(flaggedWords(f.review.flagged), "2 shots need a look");
  assert.equal(flaggedWords(1), "1 shot needs a look");
  assert.equal(flaggedWords(0), null);
  assert.equal(fixesWords(f.review.fixes), "Fixes left: 12 of 15");
  assert.deepEqual(f.review.quick, [{ id: "closer", label: "Camera closer" }], "a chip without an id is dropped");
  assert.deepEqual(f.review.aiFix, { credits: 40, shots: [1, 3], state: "done", fixing: [], fixed: [1], failed: [3], refunded: 20 });
  assert.ok(REVIEW_HINT.startsWith("What should change?"), "the bar is never empty");
});

test("the dev mock walks the director review: it waits, changes, a scene, AI fix, then Make my video", async () => {
  const st = newMockReview();
  const at = (s) => mockTownStatus(0, s * 1000, st);
  assert.equal(at(1).live.shots.every((x) => x.state === "pending"), true);
  assert.equal(at(20).live.review.open, true, "the review after the test shots");
  assert.equal(at(600).live.review.open, true, "no countdown: still waiting after 10 minutes");
  assert.deepEqual(at(20).live.shots.filter((s) => s.flag).map((s) => s.n), [4, 7, 11]);
  const no = await mockTownReview("reviewChange", { shot: 2, note: "change the music" }, 20000, st);
  assert.equal(no.ok, false); assert.ok(no.cant && no.offer, "can't + the closest offer");
  const ok = await mockTownReview("reviewChange", { shot: 2, quick: "closer" }, 20000, st);
  assert.equal(ok.ok, true);
  // the machine stopped while waiting: "Getting the camera ready…", then shooting, then the re-shot still
  assert.equal(busyWords(mergeLive(null, at(20.5).live).review.busy), "Getting the camera ready…");
  assert.equal(busyWords(mergeLive(null, at(21.5).live).review.busy), "Shooting shot 2…");
  assert.equal(at(20.5).live.review.notes[0].state, "starting");
  assert.equal(at(23).live.shots[1].state, "repaired");
  assert.equal(at(23).live.review.busy, null);
  assert.equal(at(23).live.review.fixes.used, 1);
  // per-shot quick fixes: "Wrong character" only where people are
  const fm = mergeLive(null, at(23).live);
  assert.ok(fm.shots[2].quick.some((q) => q.id === "wrong_character"));
  assert.ok(!fm.shots[3].quick.some((q) => q.id === "wrong_character"));
  // a re-shoot checked against the customer's words that misses: the why, the shot stays flagged
  await mockTownReview("reviewChange", { shot: 7, note: "make it less dark" }, 23000, st);
  const miss = mergeLive(null, at(26).live);
  assert.deepEqual(miss.review.notes.find((x) => x.n === 7).check, { ok: false, why: "it's still too dark to see the monster." });
  assert.ok(miss.shots[6].flag, "still flagged");
  const sc = await mockTownReview("reviewScene", { shot: 5, scene: "Mia flying over the town" }, 23000, st);
  assert.ok(sc.sceneId && sc.shows && sc.cant && sc.offer);
  await mockTownReview("reviewAiFix", {}, 30000, st);
  assert.equal(at(33).live.review.aiFix.state, "running");
  const doneAi = at(37).live.review.aiFix;
  assert.equal(doneAi.state, "done"); assert.deepEqual(doneAi.failed, [11]); assert.equal(doneAi.refunded, 5);
  assert.equal(at(33).live.review.aiFix.credits, 15, "5 credits per flagged shot");
  await mockTownReview("reviewContinue", {}, 40000, st);
  assert.equal(at(41).status, "render");
  assert.equal(at(47).status, "done");
});

test("owner-only cause and warnings: the cause wins over reason, warnings deduped", async () => {
  const { failWords, warningsOf, FAIL_DEFAULT } = await import("../src/lib/townLive.js");
  assert.equal(failWords({ cause: "Our GPU render service (RunPod) is out of credit.", reason: "It didn't work." }), "Our GPU render service (RunPod) is out of credit.");
  assert.equal(failWords({ reason: "It didn't work." }), "It didn't work.");
  assert.equal(failWords({}), FAIL_DEFAULT);
  assert.deepEqual(warningsOf({ warnings: [{ kind: "runpod_low", text: "RunPod is low: $2.10" }, { kind: "runpod_low", text: "RunPod is low: $2.10" }, { text: "" }, null] }), ["RunPod is low: $2.10"]);
  assert.deepEqual(warningsOf({}), []);
  assert.deepEqual(warningsOf({ warnings: "x" }), []);
});

test("the Download saves under the video's title (owner 2026-11-28); cause + warnings + title download owner-only on the In This Town page", async () => {
  const { titleFilename } = await import("../src/lib/townLive.js");
  assert.equal(titleFilename("The Bell at Midnight"), "The Bell at Midnight.mp4");
  assert.equal(titleFilename('Who: rang/the "bell"?', " (no music)"), "Who rang the bell (no music).mp4");
  assert.equal(titleFilename("  ...  "), "In This Town video.mp4");
  assert.equal(titleFilename(null), "In This Town video.mp4");
  assert.ok(titleFilename("x".repeat(200)).length <= 84);
  const bm = readFileSync(new URL("../src/components/viral-tools/blocky-worlds/BlenderMaker.jsx", import.meta.url), "utf8");
  assert.match(bm, /if \(!owner \|\| !url\) return;/, "customers keep the plain link");
  assert.match(bm, /saveByTitle\(e, flow\.access\?\.owner, run\.downloadUrl, run\.title\)/);
  assert.match(bm, /owner=\{Boolean\(flow\.access\?\.owner\)\}/);
  assert.match(bm, /flow\.warnings\?\.length > 0/);
  assert.match(bm, /run\.cause \? failWords\(run\)/);
  const hook = readFileSync(new URL("../src/components/viral-tools/blocky-worlds/hooks/useBlockyWorlds.js", import.meta.url), "utf8");
  assert.match(hook, /setWarnings\(warningsOf\(r\)\)/);
  const mc = readFileSync(new URL("../src/components/maestro/MaestroCards.jsx", import.meta.url), "utf8");
  assert.match(mc, /url: run\.dl \?\? run\.url, filename: titleFilename\(card\.title\)/);
});
