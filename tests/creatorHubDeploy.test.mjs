import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUEUES, beingMade, waitUntilQuiet } from "../scripts/creator-hub/quiet.mjs";

const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
const db = (fetch) => ({ url: "https://db.test", key: "k", fetch, now: () => Date.parse("2026-12-25T12:00:00Z") });

test("a video being made on that worker is found; dead rows are left out by age", async () => {
  const urls = [];
  const jobs = await beingMade("nightmare", db(async (u) => { urls.push(decodeURIComponent(u)); return u.includes("nw_jobs") ? reply(200, [{ id: "a", status: "rendering" }]) : reply(200, []); }));
  assert.deepEqual(jobs, [{ table: "nw_jobs", id: "a", status: "rendering" }]);
  assert.match(urls[0], /status=in\.\(queued_stills,writing,queued_final,rendering\)&updated_at=gte\.2026-12-25T11:30:00/);
  assert.match(urls[1], /hub_videos.*template=eq\.nightmare-wheel/);
});
test("no hub table yet = no previews; every other answer that is not a list stops the deploy", async () => {
  assert.deepEqual(await beingMade("clipping", db(async (u) => (u.includes("hub_videos") ? reply(404, { code: "PGRST205" }) : reply(200, [])))), []);
  await assert.rejects(beingMade("scary", db(async () => reply(404, { code: "PGRST205" }))), /could not check scary_runs/);
  await assert.rejects(beingMade("scary", db(async (u) => (u.includes("hub_videos") ? reply(401, {}) : reply(200, [])))), /could not check hub_videos/);
});
test("waits while videos are being made, goes on when they are done, gives up after 20 minutes", async () => {
  const run = async (busyUntil) => {
    let t = 0;
    const said = [];
    const ok = await waitUntilQuiet(async () => (t < busyUntil ? [{}] : []), { now: () => t, sleep: async (ms) => { t += ms; }, say: (s) => said.push(s) });
    return { ok, minutes: t / 60_000, said: said.length };
  };
  assert.deepEqual(await run(0), { ok: true, minutes: 0, said: 0 });
  assert.deepEqual(await run(3 * 60_000), { ok: true, minutes: 3, said: 3 });
  assert.deepEqual(await run(Infinity), { ok: false, minutes: 20, said: 20 });
});
test("the script: the working fly program, the undo line first, the wait right before the swap", () => {
  const s = readFileSync(new URL("../scripts/creator-hub/deploy-worker.mjs", import.meta.url), "utf8");
  const at = (x) => { const i = s.indexOf(x); assert.ok(i > 0, x); return i; };
  assert.match(s, /join\(homedir\(\), "\.fly\/bin\/fly\.exe"\)/);
  assert.ok(at("UNDO, keep this line") < at('"--build-only"') && at('"--build-only"') < at("await waitUntilQuiet(check)") && at("await waitUntilQuiet(check)") < at('"--image", `registry'));
  assert.deepEqual(Object.keys(QUEUES), ["scary", "nightmare", "clipping"]);
});
