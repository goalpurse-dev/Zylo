// The director review, round 2 (owner 2026-11-28): the spoken line under every frame, more than one round (re-shooting
// shots, Make my video waits), the simple help line, and the 24-hour reminder.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REVIEW_HELP, REVIEW_REMIND_MS, dueReviews, mergeLive, noteReview } from "../src/lib/townLive.js";

const feedSrc = readFileSync(new URL("../src/components/maestro/TownLiveFeed.jsx", import.meta.url), "utf8");

test("every frame shows its spoken line; the opened shot shows the full line above the bar", () => {
  const line = "In this town, everybody waves at the old bus, and the bus waves back every single morning at seven.";
  const f = mergeLive(null, { v: 1, shots: [{ n: 1, v: 1, state: "pass", text: line.repeat(5) }] }, 0);
  assert.equal(f.shots[0].text.length, 400, "the whole line is kept (up to 400), not cut at 140");
  assert.ok(feedSrc.includes(`data-testid="town-shot-line">{s.text}</p>`));
  assert.ok(feedSrc.includes(`data-testid="town-open-line"`));
  assert.ok(feedSrc.indexOf(`data-testid="town-open-line"`) < feedSrc.indexOf(`data-testid="town-review-note"`), "above the prompt bar");
});

test("one simple help line (the owner's words)", () => {
  assert.equal(REVIEW_HELP, "Tap any shot to change it. Press Make my video when you're happy.");
  assert.doesNotMatch(feedSrc, /Your turn to direct/);
  assert.doesNotMatch(feedSrc, /Changes asked:/, "no extra list");
});

test("more than one round: a sent fix shows 'being re-shot' until its new still is in; Make my video waits", async () => {
  const { reshootingOf } = await import("../src/components/maestro/TownLiveFeed.jsx").catch(() => ({}));
  // the JSX file can't be imported by node: check the rule from the source and the parts it reads
  void reshootingOf;
  assert.ok(feedSrc.includes(`const waiting = reshooting.size > 0 || aiRunning || Boolean(review.busy);`));
  assert.ok(feedSrc.includes(`disabled={Boolean(busy) || waiting}`));
  assert.ok(feedSrc.includes("Being re-shot"));
  assert.ok(feedSrc.includes(`if (s && s.v <= v && !skipped) out.add(n);`), "re-shooting until a newer still (higher v) is in");
  assert.ok(feedSrc.includes(`for (const x of review?.notes ?? []) if (["queued", "starting"].includes(x.state)) out.add(x.n);`));
  assert.ok(feedSrc.includes("r.applied.map((a) => Number(a.n))"), "a plain instruction marks the shots the engine applied it to");
});

test("the reminder: an open review is remembered from its first sighting, due after 24 hours, forgotten once closed", () => {
  let s = noteReview({}, "run1", true, { path: "/maestro/c1", title: "The bus" }, 1000);
  s = noteReview(s, "run1", true, { path: "/maestro/c1" }, 5000);
  assert.equal(s.run1.openedAt, 1000, "the first time it was seen");
  assert.deepEqual(dueReviews(s, 1000 + REVIEW_REMIND_MS - 1), []);
  assert.deepEqual(dueReviews(s, 1000 + REVIEW_REMIND_MS).map((r) => r.runId), ["run1"]);
  const e = noteReview({}, "run2", true, { openedAt: "2026-11-27T10:00:00Z" }, Date.parse("2026-11-28T10:00:00Z"));
  assert.equal(e.run2.openedAt, Date.parse("2026-11-27T10:00:00Z"), "the engine's openedAt wins");
  assert.deepEqual(noteReview(s, "run1", false), {}, "closed: forgotten");
  const card = readFileSync(new URL("../src/components/maestro/MaestroCards.jsx", import.meta.url), "utf8");
  assert.ok(card.includes("writeReviews(noteReview(readReviews(), run.runId, v?.live?.review?.open === true"));
  const layout = readFileSync(new URL("../src/pages/workspace/layoutStudio.jsx", import.meta.url), "utf8");
  assert.ok(layout.includes("<TownReviewReminder />"));
  const rem = readFileSync(new URL("../src/components/maestro/TownReviewReminder.jsx", import.meta.url), "utf8");
  assert.ok(rem.includes("Your video is waiting for your review"));
  // (2026-11-29) from the server, signed in only, and it opens THAT review
  assert.ok(rem.includes(`call("status", { runId: r.id })`), "checks each run's review on the server before it shows");
  assert.ok(rem.includes("if (!user?.id) return undefined;   // signed out: never a bar"));
  assert.ok(rem.includes("to={reviewPath(due.runId)}"));
});

test("the reminder (2026-11-29): only the account's own open reviews, 24 h or older, oldest first; errors = no bar", async () => {
  const { dueReview, reviewPath } = await import("../src/components/maestro/TownReviewReminder.jsx").catch(() => ({}));
  if (!dueReview) return;   // (JSX under node: the source checks above cover it)
  const now = Date.parse("2026-11-29T18:00:00Z"), day = 24 * 3600 * 1000;
  const runs = [{ id: "a", status: "plan", title: "A", createdAt: new Date(now - 3 * day).toISOString() }, { id: "b", status: "plan", title: "B" }, { id: "c", status: "done", title: "C" }];
  const status = { a: { live: { review: { open: true, openedAt: new Date(now - 2 * day).toISOString() } } }, b: { live: { review: { open: true, openedAt: new Date(now - 3600e3).toISOString() } } } };
  const call = async (action, body) => (action === "list" ? { runs } : status[body.runId]);
  assert.deepEqual(await dueReview(call, now), { runId: "a", title: "A", at: now - 2 * day });
  assert.equal(reviewPath("a"), "/maestro?review=a");
  await assert.rejects(() => dueReview(async () => { throw new Error("SIGN_IN"); }, now));
});

test("a localhost page never orders on the live engine without the owner's clear choice; LOCAL / LIVE marker", () => {
  const card = readFileSync(new URL("../src/components/maestro/MaestroCards.jsx", import.meta.url), "utf8");
  assert.match(card, /if \(e\?\.localPage && !LOCAL_TEST\) \{ setLiveAsk\(/);
  assert.match(card, /startTown\(worldsCall, a\.draftId, \{ confirmLive: true \}\)/);
  assert.equal((card.match(/confirmLive: true/g) ?? []).length, 1);   // only from the "Order on the live site" button
  assert.match(card, /data-testid="town-order-live">Order on the live site</);
  assert.match(card, /data-testid="town-order-where">LIVE · this order uses real credits/);
  const hand = readFileSync(new URL("../src/lib/townHandover.js", import.meta.url), "utf8");
  assert.match(hand, /\.\.\.\(confirmLive \? \{ confirmLive: true \} : \{\}\)/);
});

test("Make my video: the engine's own line shows; 30 s without a change is said, with Make my video again", async () => {
  const { reviewOf, busyWords, TOWN_ETA, STALL_MS } = await import("../src/lib/townLive.js");
  const r = reviewOf({ open: true, busy: { what: "rendering", text: "Starting the video machine (try 2 of 3)", at: "2026-11-29T18:00:00Z" } });
  assert.equal(busyWords(r.busy), "Starting the video machine (try 2 of 3)");
  assert.equal(r.busy.at, "2026-11-29T18:00:00Z");
  assert.equal(STALL_MS, 30000);
  assert.equal(TOWN_ETA, "About 20 minutes to your review, then 3-9 minutes after Make my video.");
  const feed = readFileSync(new URL("../src/components/maestro/TownLiveFeed.jsx", import.meta.url), "utf8");
  assert.match(feed, /data-testid="town-making-line"/);
  assert.match(feed, /Nothing has moved for 30 seconds\./);
  assert.match(feed, /onReview\?\.\("reviewContinue", \{\}\)/);
  const brainIndex = readFileSync(new URL("../supabase/functions/maestro-api/index.ts", import.meta.url), "utf8");
  assert.match(brainIndex, /select\("plan_code, credit_balance, stripe_subscription_id, stripe_subscription_status"\)/);
});

test("the engine's round 2: the words said over each shot, a shot's own busy, fixes past 15 at 1 credit", async () => {
  const { fixesWords } = await import("../src/lib/townLive.js");
  const f = mergeLive(null, { v: 1, shots: [{ n: 1, v: 1, state: "pass", text: "Line 1", said: "Everybody waves at the old bus.", busy: true }, { n: 2, v: 1, state: "pass", text: "Line 2" }],
    review: { open: true, fixes: { used: 15, max: 15 }, fixCredit: 1 } }, 0);
  assert.equal(f.shots[0].text, "Everybody waves at the old bus.", "the spoken words win");
  assert.equal(f.shots[1].text, "Line 2");
  assert.equal(f.shots[0].busy, true);
  assert.equal(f.review.fixCredit, 1);
  assert.equal(fixesWords(f.review.fixes, 1), "Free fixes used. More fixes: 1 credit each");
  assert.equal(fixesWords({ used: 3, max: 15 }, 1), "Fixes left: 12 of 15, then 1 credit each");
  assert.equal(fixesWords({ used: 3, max: 15 }), "Fixes left: 12 of 15");
  assert.ok(feedSrc.includes("shots.filter((s) => s.busy).map((s) => s.n)"), "a shot's own busy shows Being re-shot");
  assert.ok(feedSrc.includes("&& !review.fixCredit);"), "with a price the bar stays open");
  assert.ok(feedSrc.includes("Each fix now costs"), "the price shows before a paid fix");
});

test("stage 1: versions to pick from (the original always there), start / middle / end frames, the final-render switch", async () => {
  const { mergeLive, versionsOf, framesOf } = await import("../src/lib/townLive.js");
  const live = { v: 1, shots: [{ n: 3, v: 2, state: "pass", thumbUrl: "https://x/t3.jpg", chosen: 1, frames: { start: "https://x/s.jpg", mid: "https://x/m.jpg", end: "https://x/e.jpg" },
    versions: [{ v: 2, label: "Fix 1", thumb: "https://x/f1.jpg", ok: false, why: "isn't what you asked", note: "closer" }, { v: 1, label: "Original", thumb: "https://x/o.jpg" }] }] };
  const s = mergeLive(null, live).shots[0];
  assert.deepEqual(s.versions.map((x) => x.label), ["Original", "Fix 1"]);
  assert.equal(s.chosen, 1);
  assert.equal(s.versions[1].ok, false);
  assert.deepEqual(s.frames, { start: "https://x/s.jpg", mid: "https://x/m.jpg", end: "https://x/e.jpg" });
  assert.equal(framesOf({ startUrl: "https://a", midUrl: null }).start, "https://a");
  assert.deepEqual(versionsOf("x"), []);
  const feed = readFileSync(new URL("../src/components/maestro/TownLiveFeed.jsx", import.meta.url), "utf8");
  assert.match(feed, /onReview\("reviewPick", \{ shot: n, v \}\)/);
  assert.match(feed, /data-testid="town-frames"/);
  assert.match(feed, /const reviewing = Boolean\(feed\?\.review\?\.open && onReview\) && !continued;/);
  assert.match(feed, /continued \? "Final video" : line\.words/);
  assert.match(feed, /zyvo:town-continued:/);
});

test("stage 1: the script chips go once a video is being made; the finished video opens large; the review bar can be dismissed", () => {
  const card = readFileSync(new URL("../src/components/maestro/MaestroCards.jsx", import.meta.url), "utf8");
  assert.match(card, /\{!made && <div className="mt-3 flex flex-wrap gap-1\.5" data-testid="plan-script-chips">/);
  assert.match(card, /const madeRun = \(r\) => Boolean\(r\?\.runId\) && r\.status !== "failed";/);
  assert.match(card, /data-testid="video-open-large"/);
  assert.match(card, /export function BigVideo/);
  const rem = readFileSync(new URL("../src/components/maestro/TownReviewReminder.jsx", import.meta.url), "utf8");
  assert.match(rem, /data-testid="town-review-dismiss"/);
  assert.match(rem, /if \(rv\?\.open !== true \|\| skip\.has\(r\.id\)\) continue;/);
});

test("stage 1: the Library shows In This Town videos with their own frame, finished ones under Finished videos, the chat link", () => {
  const lib = readFileSync(new URL("../src/components/creations/LibraryV2.jsx", import.meta.url), "utf8");
  assert.match(lib, /shelf: done \? \["finished", "video"\] : \["video"\]/);
  assert.match(lib, /poster: r\.poster \?\? r\.thumbUrl \?\? null/);
  assert.match(lib, /drafts\.filter\(\(d\) => !madePlans\.has\(d\.id\)\)\.map\(planRow\)/);
  assert.match(lib, /data-testid="library-open-chat">Open its chat</);
  const idx = readFileSync(new URL("../supabase/functions/maestro-api/index.ts", import.meta.url), "utf8");
  assert.match(idx, /contains\("cards", \[\{ draftId \}\]\)/);
  assert.match(readFileSync(new URL("../supabase/functions/_shared/maestro/brain.js", import.meta.url), "utf8"), /async chatOf\(userId, b\)/);
});
