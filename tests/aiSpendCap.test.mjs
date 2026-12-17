// The AI spend cap for Maestro + the Director (owner 2026-12-17): $5 a day for free accounts together, $20 a day for
// everyone, an email at 80%, the numbers in ai_spend_settings. No model is ever called here: the fake model throws
// MODEL_CALLED, so "went ahead" means the cap let it through, and nothing is spent.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SPEND_COPY, readSpend, spendAlerts, spendVerdict } from "../supabase/functions/_shared/aiSpendCap.js";
import { makeDirector } from "../supabase/functions/_shared/director/api.js";
import { makeMaestro } from "../supabase/functions/_shared/maestro/brain.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const U = "11111111-1111-4111-8111-111111111111";
const row = (o = {}) => ({ day: "2026-12-17", free_usd: 0, total_usd: 0, free_cap: 5, total_cap: 20, alert_pct: 80, ...o });
const spendFrom = (raw) => async (who) => spendVerdict(readSpend(raw), who);

test("rules: free accounts stop at the free cap, paying accounts don't; the total stops everyone", () => {
  const free = { paid: false }, paid = { paid: true }, owner = { paid: false, owner: true };
  assert.equal(spendVerdict(readSpend(row({ free_usd: 4.99 })), free), null);
  const v = spendVerdict(readSpend(row({ free_usd: 5 })), free);
  assert.equal(v.code, "DAILY_LIMIT");
  assert.equal(v.message, SPEND_COPY.free);
  assert.match(v.message, /^Maestro is taking a break, back tomorrow/);
  assert.equal(v.extra.upgrade_url, "/pricing", "the upgrade button");
  assert.equal(spendVerdict(readSpend(row({ free_usd: 5 })), paid), null, "paying accounts keep working");
  assert.equal(spendVerdict(readSpend(row({ free_usd: 5 })), owner), null);
  for (const who of [free, paid, owner]) {
    const t = spendVerdict(readSpend(row({ total_usd: 20 })), who);
    assert.equal(t.code, "SPEND_PAUSED");
    assert.equal(t.status, 503);
    assert.equal(t.message, SPEND_COPY.total);
  }
  // the test check the owner asked for: the cap set to $0 refuses free accounts at once and lets paying ones through
  assert.equal(spendVerdict(readSpend(row({ free_cap: 0 })), free).code, "DAILY_LIMIT");
  assert.equal(spendVerdict(readSpend(row({ free_cap: 0 })), paid), null);
  assert.equal(spendVerdict(null, free), null, "unreadable spend: the call goes ahead (the per-user limits still apply)");
});

test("alerts: one email each at 80% of the free cap and of the total, keyed by the day", () => {
  assert.deepEqual(spendAlerts(readSpend(row({ free_usd: 3.99, total_usd: 15.99 }))), []);
  const a = spendAlerts(readSpend(row({ free_usd: 4, total_usd: 16 })));
  assert.deepEqual(a.map((x) => x.key), ["ai-spend-free-2026-12-17", "ai-spend-total-2026-12-17"]);
  assert.match(a[0].subject, /\$4\.00 of \$5\.00 \(80%\)/);
  assert.match(a[1].text, /update ai_spend_settings/);
});

function directorFakes(paid, raw) {
  const t = { drafts: [], usage: [] };
  const store = {
    t,
    async getDraft() { return null; }, async countDrafts() { return 0; }, async listDrafts() { return []; },
    async insertDraft(r) { t.drafts.push(r); return r; }, async updateDraft() { return null; },
    async countUsage() { return 0; },
    async logUsage(r) { t.usage.push({ ...r, id: t.usage.length + 1 }); return t.usage.length; },
    async markUsage() {}, async countClaudeVideos() { return 0; },
  };
  const llm = async () => { throw Object.assign(new Error("MODEL_CALLED"), { code: "MODEL_CALLED" }); };
  return { t, director: makeDirector({ store, llm, user: async () => ({ plan: paid ? "pro" : "free", paid }), spend: spendFrom(raw) }) };
}
const plan = { action: "plan", styleId: "in-this-town", idea: "everybody sings", lengthSec: 60 };

test("Director: with the cap at $0 a free account gets the break message, a paying account goes on to the model", async () => {
  const free = directorFakes(false, row({ free_cap: 0 }));
  await assert.rejects(free.director.handle(U, plan), (e) => e.code === "DAILY_LIMIT" && e.message === SPEND_COPY.free && e.extra.upgrade_url === "/pricing");
  assert.equal(free.t.usage.length, 0, "refused before anything is logged or called");
  const paid = directorFakes(true, row({ free_cap: 0 }));
  await assert.rejects(paid.director.handle(U, plan), (e) => !/break|paused/i.test(e.message));
  assert.equal(paid.t.usage[0]?.free, false, "the log row says it was a paying account");
  const everyone = directorFakes(true, row({ total_cap: 0 }));
  await assert.rejects(everyone.director.handle(U, plan), (e) => e.code === "SPEND_PAUSED" && e.status === 503);
  const freeOk = directorFakes(false, row());
  await assert.rejects(freeOk.director.handle(U, plan), (e) => !/break|paused/i.test(e.message));
  assert.equal(freeOk.t.usage[0]?.free, true, "a free account's call is counted toward the free cap");
});

function maestroFakes(paid, raw) {
  const t = { usage: [], calls: 0 };
  const store = {
    async getChat() { return null; }, async createChat(r) { return { id: "00000000-0000-4000-8000-000000000001", ...r }; },
    async updateChat() {}, async listChats() { return []; }, async listMessages() { return []; },
    async insertMessage(r) { return { id: 1, cards: [], ...r }; }, async deleteMessage() {},
    async countUsage() { return 0; }, async logUsage(r) { t.usage.push(r); return t.usage.length; }, async markUsage() {},
  };
  const claude = async () => { t.calls++; throw new Error("MODEL_CALLED"); };
  const m = makeMaestro({ store, claude, director: { async handle() { throw new Error("no"); } }, user: async () => ({ plan: paid ? "pro" : "free", paid, owner: false }), spend: spendFrom(raw) });
  return { t, m };
}

test("Maestro: with the cap at $0 a free account gets the break message, a paying account reaches the model", async () => {
  const free = maestroFakes(false, row({ free_cap: 0 }));
  await assert.rejects(free.m.handle(U, { action: "send", text: "hello" }), (e) => e.code === "DAILY_LIMIT" && e.message === SPEND_COPY.free && e.extra.upgrade_url === "/pricing");
  assert.equal(free.t.calls, 0, "no model call");
  const paid = maestroFakes(true, row({ free_cap: 0 }));
  await paid.m.handle(U, { action: "send", text: "hello" }).catch(() => {});
  assert.ok(paid.t.calls > 0, "a paying account went on to the model");
  assert.equal(paid.t.usage[0]?.free, false);
  const everyone = maestroFakes(true, row({ total_cap: 0 }));
  await assert.rejects(everyone.m.handle(U, { action: "send", text: "hello" }), (e) => e.code === "SPEND_PAUSED");
  assert.equal(everyone.t.calls, 0);
});

test("wiring: both functions use the gate, the numbers live in ai_spend_settings, the Director's cost columns exist", () => {
  assert.match(read("supabase/functions/_shared/director/deno.ts"), /spend: spendGate\(admin\)/);
  assert.match(read("supabase/functions/maestro-api/index.ts"), /spend: spendGate\(admin\)/);
  const sql = read("supabase/migrations/20261217200000_ai_spend_cap.sql");
  assert.match(sql, /free_daily_usd numeric\(10,2\) not null default 5/);
  assert.match(sql, /total_daily_usd numeric\(10,2\) not null default 20/);
  assert.match(sql, /alert_pct int not null default 80/);
  assert.match(sql, /grant execute on function public\.ai_spend_today\(\) to service_role/);
  assert.match(read("supabase/migrations/20261228100000_director_usage_cost.sql"), /ADD COLUMN IF NOT EXISTS cost_usd/);
});
