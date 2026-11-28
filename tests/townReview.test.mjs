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
  assert.ok(rem.includes(`worldsCall("status", { runId: r.runId })`), "checks it's still waiting before it shows");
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
