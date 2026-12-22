// The rules of /admin/campaigns (_shared/campaignStats.js) and who may read it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildCampaigns, campaignsCsv, major, moneyOf, prettyName, readPayment, sumMoney } from "../supabase/functions/_shared/campaignStats.js";
import { CAMPAIGNS, trackedLink } from "../supabase/functions/_shared/campaigns.js";

const NOW = Date.parse("2026-12-22T20:00:00Z");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const flow = (flow, o = {}) => ({ flow, grp: "one_time", sent: 100, first_sent: "2026-12-01T10:00:00Z", last_sent: "2026-12-01T12:00:00Z", open_base: 100, opened: 20, event_base: 100, delivered: 99, bounced: 1, complained: 0, click_base: 100, clicked: 10, came_back: 2, full_video: 1, unsubscribed: 1, ...o });
const charge = (o = {}) => ({ status: "succeeded", currency: "eur", amount: 1800, amount_refunded: 0, presentment_details: { presentment_amount: 2033, presentment_currency: "usd" }, ...o });
const page = (o, money = new Map(), rest = {}) => buildCampaigns({ report: { flows: [], splits: [], payments: [], campaigns: [], switches: { welcome: true, checkout: true, scary_followup: false }, ...o }, money, now: NOW, ...rest });

test("money: Stripe's euros, minus refunds, and the customer's own currency", () => {
  assert.deepEqual(moneyOf(charge()), { eurCents: 1800, refunded: false, paid: { currency: "usd", amount: 20.33 } });
  assert.deepEqual(moneyOf(charge({ amount_refunded: 900 })), { eurCents: 900, refunded: true, paid: { currency: "usd", amount: 10.17 } });
  assert.equal(moneyOf(charge({ amount_refunded: 1800 })).eurCents, 0);
  // an old dollar charge: the euros of its balance entry
  assert.equal(moneyOf({ status: "succeeded", currency: "usd", amount: 2000, amount_refunded: 0, balance_transaction: { currency: "eur", amount: 1717 } }).eurCents, 1717);
  assert.equal(moneyOf({ status: "succeeded", currency: "usd", amount: 2000, balance_transaction: "txn_1" }).eurCents, null);
  assert.equal(moneyOf(charge({ status: "failed" })), null);
  assert.equal(major(500, "jpy"), 500);
  assert.equal(major(1234, "kwd"), 1.234);
});

test("currencies are never added together", () => {
  const usd = { eurCents: 1800, paid: { currency: "usd", amount: 20.33 } }, aud = { eurCents: 699, paid: { currency: "aud", amount: 12.07 } };
  assert.deepEqual(sumMoney([{ money: usd }, { money: aud }, { money: aud }, { money: null }]), { eur: 31.98, byCurrency: [{ currency: "aud", amount: 24.14 }, { currency: "usd", amount: 20.33 }], payments: 4, unconverted: 0, unread: 1 });
});

test("a payment read from Stripe: discounts seen, renewals and test payments left out", async () => {
  const stripe = (map) => async (path) => { const k = Object.keys(map).find((x) => path.startsWith(x)); if (!k) throw new Error(path); return map[k]; };
  assert.deepEqual(await readPayment(stripe({ "invoices/in_1": { billing_reason: "subscription_cycle", charge: "ch_1" } }), "in_1"), { skip: "renewal" });
  const first = await readPayment(stripe({ "invoices/in_2": { billing_reason: "subscription_create", charge: "ch_2", total_discount_amounts: [{ amount: 270 }] }, "charges/ch_2": charge({ amount: 1530 }) }), "in_2");
  assert.equal(first.eurCents, 1530); assert.equal(first.discounted, true);
  const old = await readPayment(stripe({ "checkout/sessions/cs_live_1": { total_details: { amount_discount: 0 }, payment_intent: { charges: { data: [{ id: "ch_3" }] } } }, "charges/ch_3": charge({ amount: 699 }) }), "cs_live_1");
  assert.equal(old.eurCents, 699); assert.equal(old.discounted, false);
  assert.deepEqual(await readPayment(stripe({ "invoices/in_4": { billing_reason: "subscription_create", charge: null } }), "in_4"), { skip: "nothing charged" });
  assert.deepEqual(await readPayment(stripe({ "invoices/in_5": { charge: "ch_5" }, "charges/ch_5": charge({ livemode: false }) }), "in_5"), { skip: "test payment" });
});

test("what wasn't measured is null (\"not tracked\"), never 0", () => {
  const old = page({ flows: [flow("long_form_launch", { click_base: 0, event_base: 0, open_base: 0, opened: 0, bounced: 0, clicked: 0 })] }).rows.find((r) => r.id === "long_form_launch");
  for (const k of ["opened", "clicked", "paid", "eur", "discounts", "cameBack", "bounced", "complained"]) assert.equal(old[k], null, k);
  assert.equal(old.unsubscribed, 1);
  const seen = page({ flows: [flow("x1", { clicked: 0, came_back: 0 })] }).rows.find((r) => r.id === "x1");
  for (const k of ["clicked", "paid", "eur", "discounts"]) assert.equal(seen[k], 0, k);
});

test("paid counts people, money counts payments, the cards go by payment date", () => {
  const m = (c) => ({ eurCents: c, discounted: c === 1530, refunded: false, paid: { currency: "eur", amount: c / 100 } });
  const pay = (ref, mail, at, o = {}) => ({ ref, mail, at, flow: "a1", button: "/pricing", in_period: true, plan: "starter", ...o });
  const d = page({ flows: [flow("a1"), flow("b1", { sent: 10, click_base: 10 })], splits: [{ flow: "a1", dim: "button", key: "/pricing", sent: null, clicked: 10, came_back: null }], payments: [
    pay("in_1", 1, "2026-12-21T10:00:00Z"), pay("cs_live_2", 1, "2026-12-20T10:00:00Z"), pay("in_3", 2, "2026-12-01T10:00:00Z"), pay("in_4", 3, "2026-12-21T10:00:00Z"),
    pay("in_5", 9, "2026-10-01T10:00:00Z", { flow: "b1", in_period: false })] },
  new Map([["in_1", m(1800)], ["cs_live_2", m(699)], ["in_3", m(1530)], ["in_4", { skip: "renewal" }], ["in_5", m(5000)]]));
  const a = d.rows.find((r) => r.id === "a1");
  assert.equal(a.paid, 2); assert.equal(a.eur, 40.29); assert.equal(a.discounts, 1); assert.equal(a.per100, 40.29);
  assert.equal(a.buttons[0].label, "Pricing"); assert.equal(a.buttons[0].eur, 40.29);
  assert.equal(d.last7.eur, 24.99); assert.equal(d.last30.eur, 40.29); assert.equal(d.total.eur, 90.29);
  assert.equal(d.best.name, "A 1"); // b1's payment belongs to an email outside the period
});

test("the best campaign ignores opens and goes by money per 100 emails", () => {
  const m = { eurCents: 1000, paid: { currency: "eur", amount: 10 } };
  const p = (flow, ref) => ({ ref, mail: ref, at: "2026-12-20T10:00:00Z", flow, in_period: true });
  const d = page({ flows: [flow("big", { sent: 1000, click_base: 1000, opened: 900 }), flow("small", { opened: 0 })], payments: [p("big", "in_1"), p("small", "in_2")] }, new Map([["in_1", m], ["in_2", m]]));
  assert.equal(d.best.name, "Small"); assert.equal(d.best.per100, 10);
});

test("a new campaign and a new flow show up by themselves, with their own subject and audience", () => {
  const d = page({ flows: [flow("spring_sale2"), flow("reminder_new_thing", { grp: "automatic", last_sent: "2026-12-22T10:00:00Z" })],
    campaigns: [{ id: "spring_sale2", status: "done", subject: "spring", audience: "everyone" }, { id: "next_one", status: "approved", starts_at: "2027-01-05T10:00:00Z" }, { id: "warmup_day5", status: "stopped" }] });
  const by = Object.fromEntries(d.rows.map((r) => [r.id, r]));
  assert.equal(by.spring_sale2.name, "Spring sale 2"); assert.equal(by.spring_sale2.subject, "spring"); assert.equal(by.spring_sale2.audience, "everyone");
  assert.equal(by.reminder_new_thing.group, "automatic"); assert.equal(by.reminder_new_thing.status, "On");
  assert.equal(by.next_one.status, "Scheduled");
  assert.deepEqual(["checkout_1h", "checkout_24h", "checkout_72h"].map((k) => by[k].status), ["On", "On", "On"]);
  assert.equal(by.scary_followup_1.status, "Off");
  assert.equal(by.warmup_day5, undefined);
  assert.deepEqual(page({ campaigns: [{ id: "warmup_day5", status: "stopped" }] }, new Map(), { allTime: true }).neverSent, ["Warm-up, day 5"]);
  assert.equal(prettyName("easter-gift_1"), "Easter gift 1");
});

test("the CSV: one line per campaign, \"not tracked\" in words, no formulas, no addresses", () => {
  const d = page({ flows: [flow("old1", { click_base: 0 }), flow("evil1")], campaigns: [{ id: "evil1", status: "done", subject: '=HYPERLINK("x"), hi' }] });
  const csv = campaignsCsv(d.rows), lines = csv.trim().split("\r\n");
  assert.equal(lines.length, d.rows.length + 1);
  assert.match(csv, /not tracked/); assert.match(csv, /"'=HYPERLINK\(""x""\), hi"/); assert.doesNotMatch(csv, /@/);
});

test("future one-time campaigns carry their own name in the link; the visible text stays clean", () => {
  assert.equal(trackedLink("https://www.tryzyvo.com/pricing?utm_source=email", "new1"), "https://www.tryzyvo.com/pricing?utm_source=email&from=email&r=new1");
  const f = { html: "", text: "" }, url = "https://www.tryzyvo.com/create/nightmare-wheel";
  const plain = CAMPAIGNS.nw1.render(f, { link: url }).html, tagged = CAMPAIGNS.nw1.render(f, { link: trackedLink(url, "nw1") }).html;
  assert.match(tagged, /r=nw1/);
  assert.equal(tagged.replace(/\?from=email&(amp;)?r=nw1/g, ""), plain);
  const sender = read("supabase/functions/campaign-sender/index.ts");
  assert.match(sender, /if \(!mail && "subject" in c && c\.subject == null\)/); // the win-back has its own click record: untouched
});

test("only the owner gets data: checked on the server before anything is read", () => {
  const fn = read("supabase/functions/campaigns-dashboard/index.ts");
  const gate = fn.indexOf('return err(req, "NOT_FOUND", 404)');
  assert.ok(gate > 0 && gate < fn.indexOf("admin.rpc(") && gate < fn.indexOf("req.json()"));
  assert.doesNotMatch(fn, /\.(insert|update|upsert|delete)\(/);
  assert.match(read("supabase/migrations/20270110100000_campaign_report.sql"), /revoke all on function public\.campaign_report\(timestamptz, timestamptz, text\[\]\) from public, anon, authenticated;/);
  assert.match(read("supabase/migrations/20270110110000_feedback_stats_owner_only.sql"), /revoke execute on function public\.generation_feedback_stats\(\) from public, anon, authenticated;/);
  assert.doesNotMatch(read("src/pages/admin/FeedbackAnalytics.jsx"), /\.rpc\(/);
});
