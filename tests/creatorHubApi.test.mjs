// The hub's function and the preview part of the render workers, over the real database rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { hubWorld, hubFunction, client, account, pay, one, sql, hasPglite } from "./helpers/hubWorld.mjs";
import { previews, turns } from "../scripts/creator-hub/preview.mjs";
import { checkedJob, defaultSettings, HUB_PRICE_KEYS, HUB_TEMPLATES, missing } from "../supabase/functions/_shared/hub/settings.js";
import { payToday, paysInEuro } from "../supabase/functions/_shared/hub/payAmount.js";
import { townStep, TOWN_MAX_TRIES } from "../supabase/functions/_shared/hub/town.js";

const opt = { skip: hasPglite ? false : "PGlite is not installed here" };
const full = async () => {
  const db = await hubWorld();
  await db.exec(`insert into tool_prices (tool_key, flat_credits) values ('blocky-worlds:video-60', 219), ('blocky-worlds:video-90', 313), ('blocky-worlds:video-120', 407) on conflict (tool_key) do nothing;
    create table if not exists checkout_offers (id uuid default gen_random_uuid(), user_id uuid, plan_id text, billing text, source text, granted_at timestamptz default now(), expires_at timestamptz);
    alter table blocky_worlds_runs add column if not exists draft_id uuid; alter table blocky_worlds_runs add column if not exists pct int; alter table blocky_worlds_runs add column if not exists files jsonb;
    create table email_sends (id bigserial primary key, email text, kind text, category text, sent_at timestamptz default now(), unique (email, kind)); create table email_suppressions (email text);
    alter table profiles add column if not exists email_updates boolean;
    create function claim_email_send(p_email text, p_kind text, p_category text) returns jsonb language plpgsql as $$ declare v bigint; begin
      insert into email_sends (email, kind, category) values (p_email, p_kind, p_category) on conflict do nothing returning id into v;
      return case when v is null then '{"ok":false,"reason":"already_sent"}'::jsonb else jsonb_build_object('ok', true, 'id', v) end; end $$;`);
  await db.query(`select hub_switch(true)`);
  return db;
};
/** a render worker of one template, without drawing: it writes a small file */
const machine = (db, template, make = async () => ({ saved: { opening: { beats: [{ say: "a" }] } }, usd: 0.008 })) =>
  previews({ db: client(db), worker: "m1", template, usdPerSec: 0.00002, make: async (v, out) => { await writeFile(out, "mp4"); return make(v, out); } });

test("settings: the page's own defaults make a valid job for every template, with a price that exists", () => {
  for (const t of HUB_TEMPLATES) {
    const d = defaultSettings(t.id);
    const s = t.id === "in-this-town" ? { ...d, topic: "In this town, nobody sleeps" } : t.id === "clipping-reddit" ? { ...d, title: "My neighbor moved my fence", body: "It started in spring and every week the line moved a little closer to the house." } : d;
    const c = checkedJob(t.id, s, "u1");
    assert.ok(HUB_PRICE_KEYS.includes(c.priceKey), t.id);
    assert.deepEqual(checkedJob(t.id, c.settings, "u1"), c, `${t.id}: cleaning twice changes nothing`);
    assert.doesNotMatch(JSON.stringify(checkedJob(t.id, { ...s, idea: "<script>", situation: "<b>" }, "u1").job), /[<>]/);
  }
  assert.match(missing("in-this-town", { topic: "" }), /Type a topic/);
  assert.throws(() => checkedJob("clipping-reddit", defaultSettings("clipping-reddit")), /title/);
  assert.throws(() => checkedJob("scary-stories", { scenario: "nope" }), /Pick a story/);
  assert.notEqual(checkedJob("clipping-reddit", { ...defaultSettings("clipping-reddit"), title: "A title here", body: "x".repeat(60) }, "u").job.options.avatar, "random"); // settled before the preview
});

test("pay today: exactly what checkout would charge; no number when it can't be known", () => {
  const xmas = Date.parse("2026-12-20T10:00:00Z"), after = Date.parse("2026-12-27T10:00:00Z");
  const p = (o) => payToday({ plan: "starter", cents: 1800, ...o });
  assert.deepEqual(p({ at: xmas }), { today: 1440, full: 1800, percentOff: 20, why: "xmas" });
  assert.equal(p({ at: Date.parse("2026-12-24T21:40:00Z") }).today, 1800); // the last 31 minutes: checkout has the normal price too
  assert.equal(p({ at: after }).today, 1800);
  const o15 = { plan_id: "starter", billing: "monthly", source: "checkout", expires_at: "2026-12-28T00:00:00Z" }, o10 = { ...o15, plan_id: "any", billing: "any", source: "pricing" };
  assert.equal(p({ at: after, offer: o15, everPaid: false }).today, 1530);
  assert.equal(p({ at: after, offer: o15, everPaid: false, plan: "pro", cents: 3800 }).today, 3800);
  assert.equal(p({ at: after, offer: o10, everPaid: false, plan: "pro", cents: 3800 }).today, 3420);
  assert.equal(p({ at: after, offer: o15, everPaid: true }).today, 1800);
  assert.equal(p({ at: after, offer: o15, everPaid: null }), null);
  assert.equal(p({ at: after, cents: undefined }), null);
  assert.ok(paysInEuro("fi")); assert.ok(!paysInEuro("US")); assert.ok(!paysInEuro(null));
});

test("the whole way: preview, not paid, paid with the browser closed, finished once; told nothing twice", opt, async () => {
  const db = await full(), f = await hubFunction(db), u = await account(db);
  const s0 = await f.call(u, { action: "state" });
  assert.equal(s0.open, true); assert.equal(s0.previewLeft, true); assert.equal(s0.prices["scary-stories:episode"], 15);
  const settings = { ...defaultSettings("scary-stories"), idea: "A door that was not there yesterday" };
  const [a, b] = await Promise.all([f.call(u, { action: "preview", template: "scary-stories", settings }), f.call(u, { action: "preview", template: "scary-stories", settings })]);
  assert.deepEqual([a.result, b.result].sort(), ["same", "started"]);
  assert.ok(f.wakes.some((w) => w.includes("scary")));
  assert.equal(await machine(db, "scary-stories").drain(), 1);
  assert.equal(await machine(db, "scary-stories").drain(), 0);
  const s1 = await f.call(u, { action: "state" });
  assert.equal(s1.videos[0].preview, "ready"); assert.match(s1.videos[0].previewUrl, /creator-hub/); assert.equal(s1.previewLeft, false);
  assert.equal(s1.videos[0].saved, undefined); // nothing internal goes to the page
  await f.call(u, { action: "want", template: "scary-stories", plan: "starter" });
  await f.tick(); assert.equal((await one(db, `select count(*)::int n from scary_runs`)).n, 0);
  await pay(db, u); // the webhook's work; the browser is closed
  assert.equal((await f.tick("wrong")).status, 404);
  const r = await Promise.all([f.tick(), f.tick(), f.call(u, { action: "finish", template: "scary-stories" })]);
  assert.equal(r[0].status, 200);
  assert.equal((await one(db, `select count(*)::int n from scary_runs`)).n, 1);
  assert.equal((await one(db, `select credit_balance b from profiles where id = $1`, [u])).b, 735);
  await db.query(`update scary_runs set status = 'done', video_path = 'x/y.mp4'`); await f.tick();
  const s2 = await f.call(u, { action: "state" });
  assert.equal(s2.videos[0].finish, "done"); assert.match(s2.videos[0].videoUrl, /scary-stories\/x\/y\.mp4/);
  assert.equal(f.mails.length, 0);
});

test("a video that fails: credits back, one email, and the page says it", opt, async () => {
  const db = await full(), f = await hubFunction(db), u = await account(db);
  const settings = { ...defaultSettings("clipping-reddit"), title: "My neighbor moved my fence", body: "It started in spring and every week the line moved a little closer to the house." };
  await f.call(u, { action: "preview", template: "clipping-reddit", settings });
  await machine(db, "clipping-reddit", async () => ({ saved: { gameplayPick: { id: "ball-drop", start: 4 } } })).drain();
  await pay(db, u); await f.call(u, { action: "finish", template: "clipping-reddit" });
  const j = await one(db, `select * from clip_jobs`);
  assert.equal(j.params.gameplayPick.id, "ball-drop"); assert.equal(j.credits_charged, 16);
  await db.query(`update clip_jobs set status = 'failed'`);
  await f.tick(); await f.tick();
  assert.equal(f.mails.length, 1); assert.match(f.mails[0].text, /16 credits it took are back/); assert.doesNotMatch(f.mails[0].text, /—/);
  assert.equal((await one(db, `select credit_balance b from profiles where id = $1`, [u])).b, 750);
  assert.equal((await f.call(u, { action: "state" })).videos[0].finish, "failed");
});

test("a preview that fails says so, one retry; someone else's account and a closed hub are refused; the limit offers the story", opt, async () => {
  const db = await full(), f = await hubFunction(db), u = await account(db), old = await account(db, { ago: "3 days" });
  const settings = defaultSettings("nightmare-wheel"), bad = async () => { throw Object.assign(new Error("boom"), { costUsd: 0.01 }); };
  assert.equal((await f.call(old, { action: "preview", template: "nightmare-wheel", settings })).code, "HUB_CLOSED");
  assert.equal((await f.call(null, { action: "state" })).status, 401);
  assert.equal((await f.call(u, { action: "preview", template: "in-this-town", settings: { topic: "a town without doors" } })).code, "NO_PREVIEW");
  await f.call(u, { action: "preview", template: "nightmare-wheel", settings }); await machine(db, "nightmare-wheel", bad).drain();
  let s = await f.call(u, { action: "state" });
  assert.equal(s.videos[0].preview, "failed"); assert.equal(s.videos[0].retry, true); assert.equal(s.previewLeft, true);
  assert.ok(Number((await one(db, `select usd from hub_preview_costs`)).usd) >= 0.01);
  await f.call(u, { action: "preview", template: "nightmare-wheel", settings }); await machine(db, "nightmare-wheel", bad).drain();
  s = await f.call(u, { action: "state" }); assert.equal(s.videos[0].retry, false); assert.equal(s.previewLeft, false);
  assert.equal((await f.call(u, { action: "preview", template: "nightmare-wheel", settings })).result, "used");
  // the day's money
  await db.query(`select hub_set_daily_usd(0.05)`);
  const u2 = await account(db), u3 = await account(db);
  assert.equal((await f.call(u2, { action: "preview", template: "scary-stories", settings: defaultSettings("scary-stories") })).result, "started");
  await new Promise((r) => setTimeout(r, 200)); // the alert goes out next to the answer
  assert.equal(f.mails.filter((m) => /free previews at/.test(m.subject)).length, 1);
  assert.equal((await f.call(u3, { action: "preview", template: "scary-stories", settings: defaultSettings("scary-stories") })).result, "limit");
  assert.equal((await f.call(u3, { action: "state" })).full, true);
  assert.equal((await f.call(u3, { action: "gift" })).gift.status, "ready");
  assert.equal((await f.call(u3, { action: "state" })).previewLeft, false);
  assert.equal((await f.call(u2, { action: "gift" })).code, "NOT_AVAILABLE");
});

test("In This Town: written and started once after the payment, also when an answer gets lost", opt, async () => {
  const db = await full(), u = await account(db), draft = "11111111-1111-4111-8111-111111111111";
  let lose = true;
  const f = await hubFunction(db, { town: async (b, h) => {
    assert.equal(h["x-zyvo-mcp-user"], u);
    if (b.action === "topicIdeas") { assert.equal(b.mood, "funny"); return { ideas: [{ id: "i1" }] }; }
    if (b.action === "writeScript") return { id: draft };
    const r = await one(db, `insert into blocky_worlds_runs (user_id, status, draft_id, credits_charged) values ($1, 'queued', $2, 219) returning id`, [u, draft]);
    if (lose) { lose = false; return { error: "lost", code: "SERVER" }; }
    return { id: r.id };
  } });
  await f.call(u, { action: "save", template: "in-this-town", settings: { topic: "In this town, nobody sleeps", mood: "funny", length: 60 } });
  await f.call(u, { action: "want", template: "in-this-town", plan: "starter" });
  await f.tick(); assert.equal(f.townCalls.length, 0); // nothing before the payment
  await pay(db, u); await Promise.all([f.tick(), f.tick()]);
  assert.deepEqual(f.townCalls, ["topicIdeas", "writeScript", "start"]);
  assert.equal((await f.call(u, { action: "state" })).videos[0].finish, "starting");
  await db.query(`update hub_videos set next_try_at = now() - interval '1 second'`); await f.tick();
  assert.deepEqual(f.townCalls, ["topicIdeas", "writeScript", "start"]); // found its own run again: no second start
  const v = await one(db, `select * from hub_videos`);
  assert.equal(v.finish, "making"); assert.equal(v.price, 219);
});

test("In This Town: waits when busy, gives up honestly", async () => {
  const v = (tries, step = {}) => ({ job: { topic: "t", mood: "funny", length: 60 }, step, tries });
  const w = (code) => ({ call: async () => { throw Object.assign(new Error(code), { code }); }, runOf: async () => null, keep: async () => {} });
  assert.equal((await townStep(v(1), w("BUSY"))).retry, 120000);
  assert.equal((await townStep(v(1), w("BAD_INPUT"))).failed, "BAD_INPUT");
  assert.equal((await townStep(v(TOWN_MAX_TRIES), w("BUSY"))).failed, "BUSY");
  assert.ok((await townStep(v(1), w("NOT_READY"))).retry);
  assert.equal((await townStep(v(2, { rewrites: 2 }), w("NOT_READY"))).failed, "NOT_READY");
});

test("a worker without the hub's tables does its normal work; renders on a small machine take turns", async () => {
  const log = [];
  const p = previews({ db: { rpc: async () => ({ data: null, error: { message: "Could not find the function public.hub_claim" } }) }, worker: "w", template: "scary-stories", usdPerSec: 0, make: async () => assert.fail(), log: (...a) => log.push(a) });
  assert.equal(await p.drain(), 0); assert.equal(log.length, 0); assert.equal(p.busy(), false);
  const turn = turns(), seen = []; let inside = 0;
  await Promise.allSettled([1, 2, 3].map((n) => turn(async () => { inside++; assert.equal(inside, 1); await new Promise((r) => setTimeout(r, 5)); inside--; seen.push(n); if (n === 2) throw new Error("x"); })));
  assert.deepEqual(seen, [1, 2, 3]);
});
