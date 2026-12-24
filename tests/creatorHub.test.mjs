import { test } from "node:test";
import assert from "node:assert/strict";
import { hubWorld, account, pay, one, sql, hasPglite } from "./helpers/hubWorld.mjs";

const opt = { skip: hasPglite ? false : "PGlite is not installed here" };
const SCARY = { scenario: "doorbell-cam", twist: "surprise", idea: null, episodes: 3, title: "T", country: "US" };
const start = (db, u, t = "scary-stories", job = SCARY, key = "scary-stories:episode") =>
  one(db, `select hub_start_preview($1, $2, '{}', $3, $4, 0.02) r`, [u, t, JSON.stringify(job), key]).then((x) => x.r);
const claim = (db, t = "scary-stories") => one(db, `select * from hub_claim('w', $1)`, [t]);
const done = (db, v, ok = true, saved = {}, usd = 0.01) => one(db, `select hub_preview_done($1, $2, $3, 'p/a.mp4', $4, $5, 'boom') r`, [v.id, v.attempts, ok, JSON.stringify(saved), usd]).then((x) => x.r);
const row = (db, u, t = "scary-stories") => one(db, `select * from hub_videos where user_id = $1 and template = $2`, [u, t]);
const balance = async (db, u) => (await one(db, `select credit_balance b from profiles where id = $1`, [u])).b;
const on = (db) => db.query(`select hub_switch(true)`);
const ready = async (db, u, saved = { opening: { hook: "x" } }) => { await start(db, u); const v = await claim(db); await done(db, v, true, saved); return row(db, u); };

test("switch off: today's flow; on: only accounts made after it; off again: today's flow at once", opt, async () => {
  const db = await hubWorld();
  const old = await account(db, { ago: "1 day" });
  const forUser = async (u) => (await one(db, `select hub_for($1) r`, [u])).r;
  assert.equal(await forUser(old), false);
  await assert.rejects(start(db, old), /HUB_CLOSED/);
  // the welcome spin still works
  assert.equal((await one(db, `select * from wheel_earn_spin($1, 'onboarding')`, [old])).source, "onboarding");
  await on(db);
  const fresh = await account(db);
  assert.equal(await forUser(fresh), true); assert.equal(await forUser(old), false);
  await assert.rejects(start(db, old), /HUB_CLOSED/);
  await assert.rejects(db.query(`select * from wheel_earn_spin($1, 'onboarding')`, [fresh]), /HUB_ACCOUNT/);
  assert.equal((await one(db, `select * from wheel_earn_spin($1, 'level:2')`, [fresh])).source, "level:2"); // other spins stay
  // an existing user keeps the spin and can still earn one
  const old2 = await account(db, { ago: "1 day" });
  assert.equal((await one(db, `select * from wheel_earn_spin($1, 'onboarding')`, [old2])).source, "onboarding");
  assert.equal((await one(db, `select count(*)::int n from wheel_spins where user_id = $1`, [old])).n, 1);
  await db.query(`select hub_switch(false)`);
  assert.equal(await forUser(fresh), false);
  assert.equal((await one(db, `select * from wheel_earn_spin($1, 'onboarding')`, [fresh])).source, "onboarding");
});

test("one preview per account; a second tab gets the same one; another template is refused", opt, async () => {
  const db = await hubWorld(); await on(db);
  const u = await account(db);
  const [a, b] = await Promise.all([start(db, u), start(db, u)]);
  assert.deepEqual([a.result, b.result].sort(), ["same", "started"]);
  assert.equal(a.video.id, b.video.id);
  assert.equal((await start(db, u, "nightmare-wheel", {}, "nightmare-wheel:60")).result, "used");
  await done(db, await claim(db));
  assert.equal((await start(db, u)).result, "same"); // ready: shown again, never remade
  assert.equal((await start(db, u, "clipping-reddit", {}, "clipping-story:60")).result, "used");
  assert.equal((await one(db, `select count(*)::int n from hub_preview_costs`)).n, 1);
  // also below the function: the index refuses a second row with an attempt
  await assert.rejects(db.query(`insert into hub_videos (user_id, template, price_key, attempts) values ($1, 'nightmare-wheel', 'x', 1)`, [u]), /hub_one_preview/);
  assert.equal((await one(db, `select count(*)::int n from funnel_events where event = 'hub_preview_ready'`)).n, 1);
});

test("a failed preview: one retry, also with another template; then no more", opt, async () => {
  const db = await hubWorld(); await on(db);
  const u = await account(db);
  await start(db, u); await done(db, await claim(db), false, {}, 0.01);
  assert.equal((await row(db, u)).preview, "failed");
  const r = await start(db, u, "nightmare-wheel", { length: 60 }, "nightmare-wheel:60");
  assert.equal(r.result, "started"); assert.equal(r.video.attempts, 2);
  const v = await claim(db, "nightmare-wheel");
  assert.equal(v.id, r.video.id);
  await done(db, v, false);
  assert.equal((await start(db, u, "nightmare-wheel", {}, "nightmare-wheel:60")).result, "used");
  assert.equal((await start(db, u)).result, "used");
  // a machine that stopped is said to have failed; its late answer changes nothing
  const u2 = await account(db); await start(db, u2); const w = await claim(db);
  await db.query(`update hub_videos set updated_at = now() - interval '6 minutes' where id = $1`, [w.id]);
  assert.equal((await one(db, `select hub_sweep() n`)).n, 1);
  assert.equal(await done(db, w), false);
  assert.equal((await row(db, u2)).preview, "failed");
  // nothing waiting: the claim is empty
  assert.equal((await claim(db)).id, null);
});

test("the day's money: refused before anything is made, 80% asks for one email, a free Reddit Story instead", opt, async () => {
  const db = await hubWorld(); await on(db);
  await db.query(`select hub_set_daily_usd(0.10)`);
  const us = []; for (let i = 0; i < 6; i++) us.push(await account(db));
  const rs = await Promise.all(us.map((u) => start(db, u)));
  assert.deepEqual(rs.map((r) => r.result), ["started", "started", "started", "started", "started", "limit"]);
  assert.deepEqual(rs.map((r) => Boolean(r.alert)), [false, false, false, true, false, false]);
  const last = us[5];
  await assert.rejects(db.query(`select * from hub_gift_reddit($1, 0.02)`, [us[0]]), /PREVIEW_USED/);
  const g = await one(db, `select * from hub_gift_reddit($1, 0.02)`, [last]);
  assert.equal(g.template, "clipping-reddit"); assert.equal(g.status, "ready"); assert.equal(g.length_sec, 60);
  assert.equal((await one(db, `select * from hub_gift_reddit($1, 0.02)`, [last])).id, g.id); // twice = the same gift
  // the real cost is lower than what was reserved: there is room again, without a deploy the limit can be raised too
  for (let i = 0; i < 5; i++) await done(db, await claim(db), true, {}, 0.01);
  assert.equal(Number((await one(db, `select hub_spent_today() s`)).s), 0.05);
  assert.equal((await start(db, last)).result, "used"); // took the gift instead
  const u7 = await account(db);
  await assert.rejects(db.query(`select * from hub_gift_reddit($1, 0.02)`, [u7]), /NOT_FULL/);
  assert.equal((await start(db, u7)).result, "started");
});

test("payment finishes the video exactly once, with the preview's opening, for the normal price", opt, async () => {
  const db = await hubWorld(); await on(db);
  const u = await account(db);
  const v = await ready(db, u);
  const due = async () => (await db.query(`select id from hub_due()`)).rows.length;
  await pay(db, u, 0);
  assert.equal(await due(), 0); // not asked for
  await db.query(`update profiles set plan_code = 'free', credit_balance = 500 where id = $1`, [u]);
  await db.query(`select hub_want($1, 'scary-stories', 'starter')`, [u]);
  assert.equal(await due(), 0); // free credits alone never start it
  await assert.rejects(db.query(`select * from hub_finish($1)`, [v.id]), /NOT_PAID/);
  assert.equal((await one(db, `select count(*)::int n from scary_runs`)).n, 0);
  await db.query(`update profiles set credit_balance = 0 where id = $1`, [u]);
  await pay(db, u); assert.equal(await due(), 1);
  await db.query(`select hub_switch(false)`); assert.equal(await due(), 1); // paid is finished, whatever the switch says
  const rs = await Promise.all([1, 2, 3].map(() => one(db, `select * from hub_finish($1)`, [v.id])));
  assert.equal(new Set(rs.map((r) => r.finish_id)).size, 1);
  assert.equal(await balance(db, u), 735);
  assert.equal((await one(db, `select count(*)::int n from scary_runs where user_id = $1`, [u])).n, 1);
  const s = await one(db, `select * from scary_series where user_id = $1`, [u]);
  assert.deepEqual(s.memory.opening, { hook: "x" }); assert.equal(s.scenario, "doorbell-cam"); assert.equal(s.episodes, 3);
  await db.query(`update scary_runs set status = 'done'`); await db.query(`select hub_follow()`); await db.query(`select hub_follow()`);
  assert.equal((await row(db, u)).finish, "done");
  assert.equal((await one(db, `select count(*)::int n from funnel_events where event = 'hub_video_finished'`)).n, 1);
});

test("a video that fails gives the credits back once, for every template", opt, async () => {
  const db = await hubWorld(); await on(db);
  for (const [t, key, price, table, job, saved] of [
    ["scary-stories", "scary-stories:episode", 15, "scary_runs", SCARY, { opening: {} }],
    ["nightmare-wheel", "nightmare-wheel:90", 45, "nw_jobs", { length: 90, room: "auto" }, { pick: { nightmare: "krampus", savior: "gargoyle" } }],
    ["clipping-reddit", "clipping-story:60", 16, "clip_jobs", { template: "clipping-reddit", options: {}, story: { text: "x" } }, { gameplayPick: { id: "g", start: 3 } }],
  ]) {
    const u = await account(db);
    await start(db, u, t, job, key); await done(db, await claim(db, t), true, saved);
    await db.query(`select hub_want($1, $2, 'starter')`, [u, t]); await pay(db, u);
    const f = await one(db, `select * from hub_finish((select id from hub_due($1)))`, [u]);
    assert.equal(f.finish_table, table); assert.equal(f.price, price); assert.equal(await balance(db, u), 750 - price, t);
    if (t === "nightmare-wheel") { const p = (await one(db, `select params from nw_jobs where id = $1`, [f.finish_id])).params; assert.deepEqual([p.nightmare, p.savior, p.length, p.auto], ["krampus", "gargoyle", 90, true]); }
    if (t === "clipping-reddit") { const j = await one(db, `select * from clip_jobs where id = $1`, [f.finish_id]); assert.deepEqual(j.params.gameplayPick, { id: "g", start: 3 }); assert.equal(j.watermark, false); assert.equal(j.kind, "render"); }
    if (table === "scary_runs") await db.query(`update scary_runs set status = 'writing', claimed_at = now() - interval '40 minutes'`); // its machine died
    else await db.query(`update ${table} set status = 'failed' where id = $1`, [f.finish_id]);
    await db.query(`select hub_follow()`); await db.query(`select hub_follow()`);
    assert.equal(await balance(db, u), 750, `${t} refunded`);
    assert.equal((await row(db, u, t)).finish, "failed");
  }
});

test("In This Town: no preview, nothing before a plan, one starter at a time", opt, async () => {
  const db = await hubWorld(); await on(db);
  await db.query(`insert into tool_prices (tool_key, flat_credits) values ('blocky-worlds:video-60', 219) on conflict (tool_key) do update set flat_credits = 219, active = true`);
  const u = await account(db);
  await assert.rejects(start(db, u, "in-this-town", {}, "blocky-worlds:video-60"), /NO_PREVIEW/);
  await db.query(`select hub_save($1, 'in-this-town', '{}', '{"topic":"x"}', 'blocky-worlds:video-60')`, [u]);
  await db.query(`select hub_want($1, 'in-this-town', 'starter')`, [u]);
  const v = await row(db, u, "in-this-town");
  assert.equal((await one(db, `select * from hub_town_take($1)`, [v.id])).id, null);
  await pay(db, u);
  assert.equal((await one(db, `select * from hub_town_take($1)`, [v.id])).finish, "starting");
  assert.equal((await one(db, `select * from hub_town_take($1)`, [v.id])).id, null); // held
  const run = await one(db, `insert into blocky_worlds_runs (user_id, status) values ($1, 'rendering') returning id`, [u]);
  await db.query(`select hub_town_started($1, $2, 219)`, [v.id, run.id]);
  assert.equal((await row(db, u, "in-this-town")).finish, "making");
  await db.query(`update blocky_worlds_runs set status = 'done'`); await db.query(`select hub_follow()`);
  assert.equal((await row(db, u, "in-this-town")).finish, "done");
});

test("not now, changed mind, tester, timer, report, rollback", opt, async () => {
  const db = await hubWorld();
  const u = await account(db, { ago: "2 days" });
  await db.query(`select hub_tester((select email from profiles where id = $1))`, [u]); // the owner's own old account, switch off
  await ready(db, u);
  await db.query(`select hub_save($1, 'nightmare-wheel', '{}', '{"length":60}', 'nightmare-wheel:60')`, [u]);
  await db.query(`select hub_want($1, 'nightmare-wheel', 'pro')`, [u]); await db.query(`select hub_want($1, 'scary-stories', 'starter')`, [u]);
  assert.equal((await db.query(`select 1 from hub_videos where wanted_at is not null`)).rows.length, 1); // only the last one asked for
  await db.query(`select hub_want($1, null, null)`, [u]); await pay(db, u);
  assert.equal((await db.query(`select * from hub_due()`)).rows.length, 0); // "Not now": nothing starts by itself
  await db.query(`select private.trigger_hub()`); assert.equal((await db.query(`select * from net.calls`)).rows.length, 0);
  await db.query(`select hub_want($1, 'scary-stories', 'starter')`, [u]);
  await db.query(`select private.trigger_hub()`); assert.match((await one(db, `select url from net.calls`)).url, /\/hub-api$/);
  await db.query(`set test.uid = '${u}'`);
  assert.deepEqual((await one(db, `select hub_status() s`)).s, { open: true, has: true });
  await db.query(`select track_funnel_event('hub_opened', '{}')`);
  await db.query(`select track_funnel_event('pricing_viewed', '{}')`);
  await assert.rejects(db.query(`select track_funnel_event('hub_preview_ready', '{}')`), /UNKNOWN_EVENT/); // the server's own
  // the report: real people only
  await on(db);
  const p = await account(db); await ready(db, p);
  const rep = (await db.query(`select * from hub_report()`)).rows;
  assert.equal(rep.length, 11);
  const g = Object.fromEntries(rep.map((r) => [r.step, r]));
  assert.equal(Number(g["signed up"].hub_all), 1); assert.equal(Number(g["preview ready"].hub_scary), 1); assert.equal(Number(g["signed up"].before_all), 0);
  assert.match((await one(db, `select hub_reset((select email from profiles where id = $1)) r`, [u])).r, /start over/);
  assert.match((await one(db, `select hub_reset((select email from profiles where id = $1)) r`, [p])).r, /Not a tester/);
  await db.exec(sql("rollbacks/20270112100000_creator_hub_rollback.sql"));
  assert.equal((await one(db, `select count(*)::int n from pg_class where relname like 'hub\\_%'`)).n, 0);
  assert.equal((await one(db, `select count(*)::int n from pg_proc where proname like 'hub\\_%'`)).n, 0);
  await db.query(`select track_funnel_event('pricing_viewed', '{}')`);
  assert.equal((await one(db, `select * from wheel_earn_spin($1, 'onboarding')`, [p])).source, "onboarding");
  await db.exec(sql("migrations/20270112100000_creator_hub.sql")); await db.exec(sql("migrations/20270112100000_creator_hub.sql")); // and in again, twice
});
