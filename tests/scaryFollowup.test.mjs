import assert from "node:assert/strict";
import { test } from "node:test";
import { FOLLOWUP, expiresAt, expiryDue, followupEmail, nextAction, timeLeft } from "../supabase/functions/_shared/scary/freeFollowup.js";
import { makeScary } from "../supabase/functions/_shared/scary/api.js";

const MIN = 60000, H = 60 * MIN;
const T0 = Date.parse("2026-12-04T10:00:00Z");
const doneAt = new Date(T0).toISOString();

test("the timeline: 60 min, 1 day (only with a code), 3 days; a missed step is skipped, never sent late", () => {
  const f = { doneAt };
  assert.deepEqual(nextAction(f, [], T0 + 59 * MIN), { wait: true });
  assert.deepEqual(nextAction(f, [], T0 + 61 * MIN), { send: 1 });
  const s1 = [{ step: 1, sentAt: "x" }];
  assert.deepEqual(nextAction(f, s1, T0 + 23 * H), { wait: true });
  assert.deepEqual(nextAction(f, s1, T0 + 25 * H, { hasCode: true }), { send: 2 });
  assert.deepEqual(nextAction(f, s1, T0 + 25 * H, { hasCode: false }), { wait: true }, "email 2 waits for the code");
  assert.deepEqual(nextAction(f, s1, T0 + 61 * H, { hasCode: false }), { skip: 2, why: "no code" });
  const s2 = [...s1, { step: 2, sentAt: "x" }];
  assert.deepEqual(nextAction(f, s2, T0 + 71 * H), { wait: true });
  assert.deepEqual(nextAction(f, s2, T0 + 73 * H), { send: 3 });
  assert.deepEqual(nextAction(f, s2, T0 + 93 * H), { skip: 3, why: "too late" });
  assert.deepEqual(nextAction(f, [], T0 + 21 * H), { skip: 1, why: "too late" }, "turned on late: no stale 'episode 2 is waiting'");
  assert.deepEqual(nextAction({ doneAt, stopped: true }, [], T0 + 2 * H), { done: true });
  assert.deepEqual(nextAction(f, [...s2, { step: 3, sentAt: "x" }], T0 + 80 * H), { done: true });
});

test("the removal: 4 days after the episode, never after a purchase, once", () => {
  const exp = expiresAt(doneAt);
  assert.equal(Date.parse(exp) - T0, FOLLOWUP.keepH * H);
  assert.equal(expiryDue({ expiresAt: exp }, T0 + 95 * H), false);
  assert.equal(expiryDue({ expiresAt: exp }, T0 + 96 * H), true);
  assert.equal(expiryDue({ expiresAt: exp, paidAt: "x" }, T0 + 200 * H), false);
  assert.equal(expiryDue({ expiresAt: exp, expiredAt: "x" }, T0 + 200 * H), false);
  assert.equal(timeLeft(exp, T0 + 73 * H), "in about 23 hours");
  assert.equal(timeLeft(exp, T0 + 24 * H), "in about 3 days");
});

test("the emails: the story's name, the code in email 2, the removal in email 3, the episode page link", () => {
  const f = { runId: "11111111-1111-4111-8111-111111111111", title: "UNDER", expiresAt: expiresAt(doneAt), code: "SCARY10" };
  const footer = { html: "<p>footer</p>", text: "footer" };
  const e1 = followupEmail(1, f, T0 + H);
  assert.equal(e1.subject, "Episode 2 of UNDER is waiting");
  assert.match(e1.render(footer).text, /create\/scary\/11111111-1111-4111-8111-111111111111\?from=email&s=1/);
  const e2 = followupEmail(2, f, T0 + 24 * H);
  assert.equal(e2.subject, "10% off to finish UNDER");
  assert.match(e2.render(footer).html, /SCARY10/);
  const e3 = followupEmail(3, f, T0 + 72 * H);
  assert.equal(e3.subject, "Last chance: UNDER is removed in about 24 hours");
  assert.match(e3.render(footer).text, /episode 2 can't be made any more/);
  assert.match(e3.render(footer).text, /footer/);
});

function scaryWith(extra = {}) {
  const t = { series: [], runs: [], followups: {} };
  const db = {
    price: async () => 15, balance: async () => 0, freeStatus: async () => "OK",
    createSeries: async (row) => { const s = { id: `s${t.series.length + 1}`, ...row }; t.series.push(s); return s; },
    deleteSeries: async () => {},
    startFree: async (u, sid) => { const r = { id: `r${t.runs.length + 1}`, user_id: u, series_id: sid, episode: 1, status: "queued", free: true }; t.runs.push(r); return r; },
    series: async (u, id) => t.series.find((s) => s.id === id) ?? null,
    runs: async (u, sid) => t.runs.filter((r) => r.series_id === sid),
    run: async (u, id) => t.runs.find((r) => r.id === id) ?? null,
    followup: async (id) => t.followups[id] ?? null,
    latestFree: async () => t.runs.find((r) => r.free) ?? null,
    signedUrl: async (p) => `https://signed/${p}`,
    ...extra,
  };
  return { t, db, scary: makeScary({ db }) };
}

test("the free episode never takes the user's own idea", async () => {
  const { t, scary } = scaryWith();
  await scary.handle("u1", { action: "start", scenario: "back-seat", episodes: 3, idea: "my birthday" });
  assert.equal(t.series[0].idea, null);
});

test("status of a free episode: its deadline; once removed: no video, no next episode, and episode 2 is refused", async () => {
  const { t, db, scary } = scaryWith();
  const { run } = await scary.handle("u1", { action: "start", scenario: "back-seat", episodes: 3 });
  Object.assign(t.runs[0], { status: "done", video_path: "u1/x.mp4" });
  db.freeStatus = async () => "USED";
  t.followups[run.id] = { expires_at: "2026-12-08T10:00:00.000Z" };
  const s1 = await scary.handle("u1", { action: "status", runId: run.id });
  assert.deepEqual(s1.free, { expiresAt: "2026-12-08T10:00:00.000Z", removed: false });
  assert.equal(s1.video, "https://signed/u1/x.mp4");
  assert.equal(s1.next.episode, 2);
  assert.deepEqual((await scary.handle("u1", { action: "pending" })).pending, { runId: run.id, title: "BACK SEAT", expiresAt: "2026-12-08T10:00:00.000Z" });

  t.followups[run.id].expired_at = "2026-12-08T10:05:00.000Z";
  const s2 = await scary.handle("u1", { action: "status", runId: run.id });
  assert.equal(s2.free.removed, true);
  assert.equal(s2.video, null);
  assert.equal(s2.next, null);
  assert.equal((await scary.handle("u1", { action: "pending" })).pending, null);
  await assert.rejects(scary.handle("u1", { action: "start", seriesId: t.series[0].id }), (e) => e.code === "EXPIRED");
});

test("after a purchase the free episode is a normal one: no deadline, no popup", async () => {
  const { t, db, scary } = scaryWith();
  const { run } = await scary.handle("u1", { action: "start", scenario: "back-seat", episodes: 3 });
  Object.assign(t.runs[0], { status: "done", video_path: "u1/x.mp4" });
  db.freeStatus = async () => "PAID";
  const s = await scary.handle("u1", { action: "status", runId: run.id });
  assert.equal(s.free, null);
  assert.equal(s.next.episode, 2);
  assert.equal((await scary.handle("u1", { action: "pending" })).pending, null);
});
