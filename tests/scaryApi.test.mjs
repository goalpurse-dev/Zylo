import assert from "node:assert/strict";
import { test } from "node:test";
import { makeScary } from "../supabase/functions/_shared/scary/api.js";

function fakes({ balance = 100, price = 11 } = {}) {
  const t = { series: [], runs: [], wakes: 0, balance };
  const db = {
    price: async () => price,
    balance: async () => t.balance,
    createSeries: async (row) => { const s = { id: `s${t.series.length + 1}`, ...row }; t.series.push(s); return s; },
    deleteSeries: async (id) => { t.series = t.series.filter((s) => s.id !== id); },
    series: async (u, id) => t.series.find((s) => s.id === id && s.user_id === u) ?? null,
    start: async (u, sid, episode, credits) => {
      if (t.balance < credits) throw new Error("INSUFFICIENT_CREDITS");
      t.balance -= credits;
      const r = { id: `r${t.runs.length + 1}`, user_id: u, series_id: sid, episode, status: "queued", progress: 0 };
      t.runs.push(r);
      return r;
    },
    run: async (u, id) => t.runs.find((r) => r.id === id && r.user_id === u) ?? null,
    runs: async (u, sid) => t.runs.filter((r) => r.series_id === sid),
    listSeries: async () => t.series,
    signedUrl: async (p) => `https://signed/${p}`,
  };
  return { t, scary: makeScary({ db, wake: async () => { t.wakes++; } }) };
}

test("a new series: the story is picked from the list, credits are checked first, the run is charged and the worker woken", async () => {
  const { t, scary } = fakes();
  await assert.rejects(scary.handle("u1", { action: "start", scenario: "a dragon", episodes: 3 }), (e) => e.code === "BAD_INPUT");
  await assert.rejects(scary.handle("u1", { action: "start", scenario: "back-seat", episodes: 6 }), (e) => e.code === "BAD_INPUT");
  const r = await scary.handle("u1", { action: "start", scenario: "back-seat", twist: "dash-cam", episodes: 3, idea: "  the car is   my dad's  " });
  assert.equal(r.price, 11);
  assert.equal(t.balance, 89);
  assert.equal(t.wakes, 1);
  assert.deepEqual([t.series[0].twist, t.series[0].idea, t.series[0].episodes], ["dash-cam", "the car is my dad's", 3]);
  const other = await scary.handle("u1", { action: "start", scenario: "back-seat", twist: "not-a-twist", episodes: 2 });
  assert.equal(t.series.find((s) => s.id === other.series.id).twist, "surprise");
});

test("not enough credits: nothing is created and nothing runs", async () => {
  const { t, scary } = fakes({ balance: 10 });
  await assert.rejects(scary.handle("u1", { action: "start", scenario: "voicemail", episodes: 2 }), (e) => e.code === "INSUFFICIENT_CREDITS" && e.status === 402 && e.extra.price === 11 && e.extra.balance === 10);
  assert.equal(t.series.length, 0);
  assert.equal(t.runs.length, 0);
  assert.equal(t.wakes, 0);
});

test("the next episode: only after the previous one is done, never twice at once, never past the last", async () => {
  const { t, scary } = fakes();
  const { series, run } = await scary.handle("u1", { action: "start", scenario: "voicemail", episodes: 2 });
  await assert.rejects(scary.handle("u1", { action: "start", seriesId: series.id }), (e) => e.code === "BUSY");
  t.runs[0].status = "done";
  t.runs[0].video_path = "u1/s1/episode-1.mp4";
  const s = await scary.handle("u1", { action: "status", runId: run.id });
  assert.equal(s.video, "https://signed/u1/s1/episode-1.mp4");
  assert.deepEqual(s.next, { episode: 2, price: 11, title: "VOICEMAIL" });
  const two = await scary.handle("u1", { action: "start", seriesId: series.id });
  assert.equal(two.run.episode, 2);
  t.runs[1].status = "done";
  await assert.rejects(scary.handle("u1", { action: "start", seriesId: series.id }), (e) => e.code === "SERIES_DONE");
  const last = await scary.handle("u1", { action: "status", runId: two.run.id });
  assert.equal(last.next, null, "no popup after the last episode");
  await assert.rejects(scary.handle("u2", { action: "status", runId: run.id }), (e) => e.code === "NOT_FOUND");
});

test("quote: 2-5 episodes x the price", async () => {
  const { scary } = fakes();
  assert.deepEqual(await scary.handle("u1", { action: "quote", episodes: 4 }), { perEpisode: 11, episodes: 4, total: 44 });
});

test("series: Maestro's card gets the saved story (no video needed), the next episode and the price", async () => {
  const { t, scary } = fakes();
  const { series } = await scary.handle("u1", { action: "start", scenario: "last-train", episodes: 3 });
  t.runs[0].status = "done";
  t.series[0].memory = { episodes: [{ episode: 1, happened: ["a", "b", "c", "d"], cliffhanger: "His hand is on your shoulder.", characters: [{ name: "Nina" }] }] };
  const r = await scary.handle("u1", { action: "series", seriesId: series.id });
  assert.equal(r.nextEpisode, 2);
  assert.equal(r.price, 11);
  assert.deepEqual(r.previously, { episode: 1, happened: ["b", "c", "d"], cliffhanger: "His hand is on your shoulder.", characters: ["Nina"] });
});

// (owner 2026-12-03) the free first episode for accounts that never paid

test("free first episode: a never-paid account sees freeFirst and starts episode 1 with nothing charged; the next one is paid", async () => {
  const t = { series: [], runs: [], balance: 0, used: false };
  const db = {
    price: async () => 15, balance: async () => t.balance,
    freeStatus: async () => (t.used ? "USED" : "OK"),
    startFree: async (u, sid, cap) => { assert.equal(cap, 200); t.used = true; const r = { id: "free1", user_id: u, series_id: sid, episode: 1, status: "queued", free: true }; t.runs.push(r); return r; },
    start: async () => { throw new Error("INSUFFICIENT_CREDITS"); },
    createSeries: async (row) => { const s = { id: `s${t.series.length + 1}`, ...row }; t.series.push(s); return s; },
    deleteSeries: async (id) => { t.series = t.series.filter((s) => s.id !== id); },
    series: async (u, id) => t.series.find((s) => s.id === id) ?? null,
    runs: async (u, sid) => t.runs.filter((r) => r.series_id === sid),
  };
  const scary = makeScary({ db });
  assert.deepEqual(await scary.handle("u1", { action: "access" }), { allowed: true, perEpisode: 15, freeFirst: true });
  const r = await scary.handle("u1", { action: "start", scenario: "back-seat", episodes: 3 });
  assert.equal(r.free, true);
  assert.equal(r.price, 0);
  assert.equal(t.balance, 0);
  assert.equal((await scary.handle("u1", { action: "access" })).freeFirst, false);
  // the second story is paid, and 0 credits is not enough
  await assert.rejects(scary.handle("u1", { action: "start", scenario: "voicemail", episodes: 2 }), (e) => e.code === "INSUFFICIENT_CREDITS");
  assert.equal(t.series.length, 1);
});

test("free first episode: busy or already used → a clear message, the empty series removed; no freeStatus → paid as before", async () => {
  for (const [msg, code] of [["FREE_BUSY", "FREE_BUSY"], ["FREE_USED", "FREE_USED"]]) {
    const t = { series: [] };
    const scary = makeScary({ db: {
      price: async () => 15, balance: async () => 100, freeStatus: async () => "OK",
      startFree: async () => { throw new Error(msg); },
      createSeries: async (row) => { const s = { id: "s1", ...row }; t.series.push(s); return s; },
      deleteSeries: async () => { t.series = []; },
    } });
    await assert.rejects(scary.handle("u1", { action: "start", scenario: "back-seat", episodes: 3 }), (e) => e.code === code);
    assert.equal(t.series.length, 0);
  }
  const { scary } = fakes();
  assert.equal((await scary.handle("u1", { action: "access" })).freeFirst, false);
  assert.equal((await scary.handle(null, { action: "access" })).freeFirst, false);
});
