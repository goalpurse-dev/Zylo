import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkoutEmail, checkoutShown, checkoutsThatCount, continueLink, nextAction, offerEnds, planOfPrice, reminderStats, sampleCheckoutEmails, SENDER_OF, versionFor, VERSIONS } from "../supabase/functions/_shared/checkoutReminders.js";
import { CHECKOUT_OFFER, checkoutOfferApplies, checkoutOfferExpiry, checkoutOfferPrice } from "../supabase/functions/_shared/checkoutOffer.js";
import { consentOf, dropOffer, grantOffer, inCheckoutFlow, offerCouponReady, personNow } from "../supabase/functions/_shared/checkoutPeople.js";
import { winbackAudience } from "../supabase/functions/_shared/checkoutWinback.js";
import { siteOfferLive } from "../supabase/functions/_shared/siteOffers.js";
import { CAMPAIGNS } from "../supabase/functions/_shared/campaigns.js";
import { emailFooter } from "../supabase/functions/_shared/emailRules.js";
import { PLAN_CREDITS } from "../supabase/functions/_shared/stripePlanPrices.js";
import { planOutputs } from "../supabase/functions/_shared/planEquivalents.js";
import { checkoutOpenedRow } from "../supabase/functions/_shared/checkoutEvents.js";

// The unfinished-checkout emails (owner, 2026-11-19 and 2026-12-22): 1 h / 24 h / 72 h, and the win-back of 25 Dec 2026.
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");
const H = 3600000, DAY = 24 * H;
const T0 = Date.parse("2027-01-10T10:00:00Z");
const iso = (t) => new Date(t).toISOString();
const seq = (over = {}) => ({ openedAt: iso(T0), lastOpenedAt: iso(T0), ...over });
const footer = emailFooter({ unsubscribeUrl: "https://www.tryzyvo.com/unsubscribe?u=1&t=2", why: "why" });
const row = { id: "11111111-2222-3333-4444-555555555555", plan: "starter", billing: "monthly", amount: 1800, currency: "eur", shownCurrency: "eur", expiresAt: iso(T0 + 48 * H) };
const co = (user, at, over = {}) => ({ id: `cs_${user}_${at}`, livemode: true, mode: "subscription", status: "expired", created: at / 1000, metadata: { user_id: user }, currency: "eur", payment_method_types: ["card"], ...over });

test("timing: 1 h, 24 h and 72 h after they opened, never two within 12 h", () => {
  assert.deepEqual(nextAction(seq(), [], T0 + 30 * 60000), { wait: true });
  assert.deepEqual(nextAction(seq(), [], T0 + 61 * 60000), { send: 1 });
  // they came back to checkout 50 minutes ago: wait for the hour after that visit
  assert.deepEqual(nextAction(seq({ lastOpenedAt: iso(T0 + 70 * 60000) }), [], T0 + 120 * 60000), { wait: true });
  const one = [{ step: 1, sentAt: iso(T0 + H) }];
  assert.deepEqual(nextAction(seq(), one, T0 + 23 * H), { wait: true });
  assert.deepEqual(nextAction(seq(), one, T0 + 24 * H + 1), { send: 2 });
  const two = [...one, { step: 2, sentAt: iso(T0 + 24 * H) }];
  assert.deepEqual(nextAction(seq(), two, T0 + 71 * H), { wait: true });
  assert.deepEqual(nextAction(seq(), two, T0 + 72 * H + 1), { send: 3 });
  assert.deepEqual(nextAction(seq(), [...two, { step: 3, sentAt: iso(T0 + 72 * H) }], T0 + 80 * H), { done: true });
});

test("a step that comes too late is skipped, never sent late", () => {
  assert.deepEqual(nextAction(seq(), [], T0 + 21 * H), { skip: 1, why: "too late" });
  assert.deepEqual(nextAction(seq(), [{ step: 1, skipped: "too late", sentAt: iso(T0 + 21 * H) }], T0 + 25 * H), { send: 2 });
  const late2 = [{ step: 1, sentAt: iso(T0 + H) }, { step: 2, sentAt: iso(T0 + 66 * H) }];
  assert.deepEqual(nextAction(seq(), late2, T0 + 73 * H), { wait: true });
  assert.deepEqual(nextAction(seq(), late2, T0 + 79 * H), { send: 3 });
});

test("paying between emails stops the rest", () => {
  const one = [{ step: 1, sentAt: iso(T0 + H) }];
  for (let h = 0; h < 130; h += 3) assert.deepEqual(nextAction(seq({ stopped: true }), one, T0 + h * H), { done: true });
  // and the function asks again, from our records AND Stripe, before the gate and before the send
  const fn = read("supabase/functions/checkout-reminders/index.ts");
  const send = fn.slice(fn.indexOf("async function sendStep"));
  const order = ["await personNow(", 'await stop(r.id, "paid"', 'person.consent === "unsubscribed"', "await claimEmail(", "await grantOffer(", "await sendClaimedEmailWithId("].map((x) => send.indexOf(x));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), order.join());
});

// a stand-in database: tables → rows, with just the filters personNow uses
const fakeDb = (tables) => ({ from: (t) => {
  let rows = tables[t] ?? [];
  const q = { select: () => q, eq: (k, v) => { rows = rows.filter((r) => r[k] === v); return q; }, in: (k, v) => { rows = rows.filter((r) => v.includes(r[k])); return q; },
    order: (k, o) => { rows = [...rows].sort((a, b) => (o?.ascending === false ? -1 : 1) * String(a[k]).localeCompare(String(b[k]))); return q; }, limit: (n) => { rows = rows.slice(0, n); return q; },
    maybeSingle: async () => ({ data: rows[0] ?? null, error: tables.error ?? null }), then: (ok) => ok({ data: rows, error: tables.error ?? null }) };
  return q;
} });
const nothing = async () => ({ data: [] });

test("right before a send: a payment, an unsubscribe or a deleted account is seen; when Stripe doesn't answer nothing is sent", async () => {
  const profile = { id: "u", email: " A@b.com ", plan_code: "free", email_updates: true, stripe_customer_id: "cus_1" };
  const free = await personNow(fakeDb({ profiles: [profile] }), nothing, "u");
  assert.deepEqual([free.email, free.planNow, free.everPaid, free.lastPaidAt, free.consent], ["a@b.com", false, false, 0, "yes"]);
  const charged = await personNow(fakeDb({ profiles: [profile] }), async (p) => ({ data: p.startsWith("charges") ? [{ paid: true, status: "succeeded", amount: 1800, created: T0 / 1000 }] : [] }), "u");
  assert.equal(charged.lastPaidAt, T0, "paid in Stripe a moment ago, before our webhook wrote it");
  assert.equal((await personNow(fakeDb({ profiles: [profile] }), async (p) => ({ data: p.startsWith("subs") ? [{ status: "active" }] : [] }), "u")).planNow, true);
  assert.equal((await personNow(fakeDb({ profiles: [profile], credit_grants: [{ user_id: "u", reason: "plan_renewal", created_at: iso(T0) }] }), nothing, "u")).everPaid, true);
  assert.equal(await personNow(fakeDb({}), nothing, "u"), null, "account deleted");
  const off = await personNow(fakeDb({ profiles: [{ ...profile, email_updates: false }], system_logs: [{ user_id: "u", source: "email-unsubscribe", event: "email_unsubscribed", created_at: iso(T0) }] }), nothing, "u");
  assert.equal(off.consent, "unsubscribed");
  await assert.rejects(personNow(fakeDb({ profiles: [profile] }), async () => { throw new Error("stripe down"); }, "u"), /stripe down/);
  await assert.rejects(personNow(fakeDb({ profiles: [profile], error: { message: "db down" } }), nothing, "u"), /db down/);
});

test("yes, no and unsubscribed", () => {
  assert.equal(consentOf({ emailUpdates: true }), "yes");
  assert.equal(consentOf({ emailUpdates: false }), "no", "never said yes: plain reminders only");
  assert.equal(consentOf({ emailUpdates: null }), "no");
  assert.equal(consentOf({ emailUpdates: false, consentAt: iso(T0) }), "unsubscribed", "said yes once, off now");
  assert.equal(consentOf({ emailUpdates: false, lastUnsubscribeEvent: "email_unsubscribed" }), "unsubscribed");
  assert.equal(consentOf({ emailUpdates: true, lastUnsubscribeEvent: "email_unsubscribed" }), "yes", "turned on again in settings");
});

test("marketing no never gets the discount, whatever else is true", () => {
  for (const paymentFailed of [true, false]) for (const everPaid of [true, false]) for (const hadOffer of [true, false]) for (const siteOffer of [null, "x"]) {
    const o = { consent: "no", paymentFailed, everPaid, hadOffer, siteOffer };
    assert.deepEqual(versionFor(3, o), { skip: "marketing_no" });
    assert.deepEqual(versionFor(2, o), { version: "plain", category: "account" });
  }
  const yes = { consent: "yes" };
  assert.deepEqual(versionFor(1, yes), { version: "reminder", category: "account" });
  assert.deepEqual(versionFor(1, { ...yes, paymentFailed: true }), { version: "payment_failed", category: "account" });
  assert.deepEqual(versionFor(2, yes), { version: "value", category: "marketing" });
  assert.deepEqual(versionFor(3, yes), { version: "offer", category: "marketing" });
  assert.deepEqual(versionFor(3, { ...yes, siteOffer: "xmas" }), { wait: "site_offer" });
  assert.deepEqual(versionFor(3, { ...yes, hadOffer: true }), { skip: "had_offer" });
  assert.deepEqual(versionFor(3, { ...yes, everPaid: true }), { skip: "paid_before" });
  for (const v of ["reminder", "payment_failed", "plain", "value"]) {
    const { html, text } = checkoutEmail(v, row).render(footer);
    assert.doesNotMatch(html + text, /\d+% off|discount/i, `${v} offers nothing`);
  }
});

test("the automatic series never picks up old checkouts, and one per person per 30 days", () => {
  const on = T0;
  const sessions = [co("old", T0 - H), co("old2", T0 - 20 * DAY), co("new", T0 + H), co("both", T0 - H), co("both", T0 + 2 * H), co("both", T0 + 5 * H),
    co("paid", T0 + H, { status: "complete" }), co("pack", T0 + H, { mode: "payment" }), co("test", T0 + H, { livemode: false }), co(undefined, T0 + H, { metadata: {} })];
  const got = checkoutsThatCount(sessions, { startsAt: on });
  assert.deepEqual([...got.keys()].sort(), ["both", "new"]);
  assert.equal(got.get("both").first.created * 1000, T0 + 2 * H, "counted from the first checkout after the switch");
  assert.equal(got.get("both").last.created * 1000, T0 + 5 * H);
  assert.equal(checkoutsThatCount(sessions, { startsAt: NaN }).size, 0, "never switched on: nobody");
  assert.equal(checkoutsThatCount([co("a", T0 + 29 * DAY)], { startsAt: on, previous: new Map([["a", T0]]) }).size, 0);
  assert.equal(checkoutsThatCount([co("a", T0 + 31 * DAY)], { startsAt: on, previous: new Map([["a", T0]]) }).size, 1);
  const sql = read("supabase/migrations/20270109100000_checkout_emails.sql");
  assert.match(sql, /before insert on public\.checkout_reminders/);
  assert.match(sql, /opened_at > new\.opened_at - interval '30 days'/);
  assert.match(sql, /starts_at = case when p_on and not "on" then now\(\) else starts_at end/, "every switch-on starts from now");
  assert.doesNotMatch(sql, /"on" = true|set "on"=true|checkout_emails_switch\(true\)|select public\.schedule_checkout_winback\(\);\s*$/m, "the migration switches nothing on and schedules nothing");
});

test("no duplicates: one claim per series and step, whatever the version", () => {
  const fn = read("supabase/functions/checkout-reminders/index.ts");
  assert.match(fn, /claimEmail\(admin, address\.email, `checkout_reminder_\$\{r\.id\}_\$\{step\}`, v\.category\)/);
  assert.match(read("supabase/migrations/20261219100000_checkout_reminders.sql"), /primary key \(reminder_id, step\)/);
  assert.doesNotMatch(fn, /abandoned_checkouts|api\.resend\.com/);
  assert.match(read("supabase/migrations/20261219100000_checkout_reminders.sql"), /"on" boolean not null default false/);
  const test_ = fn.slice(fn.indexOf("async function ownerTest"), fn.indexOf("async function setSwitch"));
  assert.match(test_, /emails\("ADMIN_EMAILS"\)\[0\]/);
  assert.doesNotMatch(test_, /body|r\.email/, "a test copy goes to the owner's own address only");
});

test("the emails: the plan, one button to a fresh checkout, unsubscribe, no pictures, no urgency, English only", () => {
  const all = sampleCheckoutEmails(T0);
  assert.deepEqual([...new Set(all.map((e) => e.version))].sort(), [...VERSIONS].sort());
  for (const plan of ["starter", "pro", "generative"]) for (const billing of ["monthly", "yearly"]) for (const v of VERSIONS) {
    const m = checkoutEmail(v, { ...row, plan, billing, amount: 3800 });
    const { html, text } = m.render(footer);
    assert.equal(html.match(/border-radius:999px"><?/g)?.length ?? 0, html.match(/\/billing\/continue\?/g).length, "one button");
    assert.equal(html.match(/\/billing\/continue\?/g).length, 1);
    assert.match(text, new RegExp(`/billing/continue\\?plan=${plan}&billing=${billing}&`));
    assert.match(html, />Unsubscribe</); assert.match(text, /Unsubscribe: /);
    assert.doesNotMatch(html, /<img/);
    assert.doesNotMatch(m.subject + html + text, /undefined|NaN|\bnull\b|hurry|last chance|act now|don't miss|only \d+ left|expires soon/i);
    assert.equal(m.from, SENDER_OF[v]);
    assert.match(m.from, ["reminder", "payment_failed", "plain"].includes(v) ? /@notify\.tryzyvo\.com>$/ : /<niko@tryzyvo\.com>$/);
  }
});

test("PayPal is named only when their checkout had it", () => {
  assert.match(checkoutEmail("payment_failed", { ...row, paypal: true }).render(footer).text, /PayPal/);
  assert.doesNotMatch(checkoutEmail("payment_failed", { ...row, paypal: false }).render(footer).html, /PayPal/i);
  assert.deepEqual(checkoutShown({ payment_method_types: ["card", "paypal"], currency: "eur" }), { shown_currency: "eur", paypal: true });
  assert.deepEqual(checkoutShown({ payment_method_types: ["card"], currency: "eur", presentment_details: { presentment_currency: "INR" } }), { shown_currency: "inr", paypal: false });
});

test("the 24 h numbers come from the plan and price config", () => {
  for (const plan of ["starter", "pro", "generative"]) {
    const { text } = checkoutEmail("value", { ...row, plan }).render(footer);
    const n = planOutputs(PLAN_CREDITS[plan]);
    assert.ok(text.includes(`${PLAN_CREDITS[plan].toLocaleString("en-US")} credits every month`));
    for (const k of ["scary", "story", "wheel", "town"]) assert.ok(text.includes(`- ${n[k]} `), `${plan} ${k}`);
  }
});

test("the 15%: price, end, own account, own plan, once, never stacked", () => {
  assert.equal(checkoutOfferPrice(1800), 1530);
  const { html, text } = checkoutEmail("offer", row).render(footer);
  assert.match(html, /€15\.30 for your first month/);
  assert.match(text, /valid until Tuesday 12 January, 10:00 UTC/);
  assert.equal(offerEnds("2026-12-27T16:05:00Z"), "Sunday 27 December, 16:05 UTC");
  assert.match(checkoutEmail("winback", { ...row, billing: "yearly", amount: 18000 }).render(footer).text, /€153\.00 for your first year/);
  const offer = { plan_id: "pro", billing: "monthly", expires_at: iso(T0 + H) };
  const ok = { offer, plan: "pro", billing: "monthly", at: T0, paidBefore: false };
  assert.equal(checkoutOfferApplies(ok).apply, true);
  for (const bad of [{ offer: null }, { plan: "starter" }, { billing: "yearly" }, { at: T0 + 2 * H }, { paidBefore: true }, { paidBefore: null }, { siteDeal: true }]) assert.equal(checkoutOfferApplies({ ...ok, ...bad }).apply, false, JSON.stringify(bad));
  assert.equal(checkoutOfferExpiry(iso(T0 + 60000), T0), T0 / 1000 + 31 * 60, "Stripe's minimum");
  assert.equal(checkoutOfferExpiry(iso(T0 + 48 * H), T0), T0 / 1000 + 23 * 3600);
  const src = read("supabase/functions/create-checkout-session/index.ts");
  assert.match(src, /if \(sold && !deal && !xmas\) \{\s+const \{ data: offers/, "never with a site deal");
  assert.match(src, /customer: stripeCustomerId, max_redemptions: "1"/);
  assert.match(src, /body\.delete\("allow_promotion_codes"\);\s+body\.set\("discounts\[0\]\[promotion_code\]", promo\)/, "never with a typed code");
  assert.match(src, /from\("checkout_offers"\)\.select\("\*"\)\.eq\("user_id", user\.id\)/, "the signed-in account's own offer");
  assert.equal(checkoutOpenedRow({ userId: "u", session: { id: "cs" }, offer: "o1" }).props.offer, "o1");
  assert.equal("offer" in checkoutOpenedRow({ userId: "u", session: { id: "cs" }, offer: null }).props, false);
});

test("no 15% while a site offer runs, without the coupon, or twice in 30 days", async () => {
  assert.ok(siteOfferLive(Date.parse("2026-12-24T20:00:00Z")), "the Christmas deal");
  assert.equal(siteOfferLive(Date.parse("2026-12-25T16:00:00Z")), null, "over when the win-back goes");
  assert.equal(await offerCouponReady(async () => ({ valid: true, percent_off: 15, duration: "once" }), CHECKOUT_OFFER), true);
  assert.equal(await offerCouponReady(async () => ({ valid: true, percent_off: 15, duration: "forever" }), CHECKOUT_OFFER), false);
  assert.equal(await offerCouponReady(async () => { throw new Error("no such coupon"); }, CHECKOUT_OFFER), false);
  assert.equal(await grantOffer({ rpc: async () => ({ data: [], error: null }) }, { userId: "u" }), null);
  assert.equal(typeof dropOffer, "function");
  const sql = read("supabase/migrations/20270109100000_checkout_emails.sql");
  assert.match(sql, /granted_at > now\(\) - interval '30 days'\) then\s+return;/);
  assert.match(sql, /now\(\) \+ interval '48 hours'/);
});

test("the shared check: can't tell = in the flow", async () => {
  assert.equal(await inCheckoutFlow({ rpc: async () => ({ data: false, error: null }) }, "u"), false);
  assert.equal(await inCheckoutFlow({ rpc: async () => ({ data: true, error: null }) }, "u"), true);
  assert.equal(await inCheckoutFlow({ rpc: async () => ({ data: null, error: { message: "x" } }) }, "u"), true);
});

test("the win-back's people: last 30 days, never paid, yes, not in the series, no 15% in 30 days, the gate's rules", () => {
  const ids = ["ok", "two", "paid", "plan", "no", "unsub", "series", "offer", "cold", "today", "new", "blocked", "gone", "old", "owner"];
  const profiles = new Map(ids.filter((i) => i !== "gone").map((i) => [i, { id: i, email: `${i}@gmail.com`, plan_code: i === "plan" ? "pro" : "free", email_updates: !["no", "unsub"].includes(i), created_at: iso(i === "new" ? T0 - H : T0 - 60 * DAY) }]));
  const sessions = [...ids.map((i) => co(i, i === "old" ? T0 - 31 * DAY : T0 - 5 * DAY)), co("two", T0 - 2 * DAY), co("paid", T0 - 4 * DAY, { status: "complete" })];
  const a = winbackAudience({ sessions, now: T0, profiles, inSeries: new Set(["series"]), hadOffer: new Set(["offer"]), consent: new Map([["unsub", { consentAt: iso(T0) }]]),
    suppressed: new Set(["blocked@gmail.com"]), marketing: new Map([["cold@gmail.com", { n: 2, last: T0 - 9 * DAY }], ["today@gmail.com", { n: 1, last: T0 - H }], ["ok@gmail.com", { n: 3, last: T0 - 8 * DAY }]]), opensAnything: new Set(["ok@gmail.com"]), owners: new Set(["owner@gmail.com"]) });
  assert.deepEqual(a.people.map((p) => p.user_id).sort(), ["ok", "two"]);
  assert.equal(a.people.find((p) => p.user_id === "two").session.created * 1000, T0 - 2 * DAY, "the last plan they opened");
  assert.deepEqual(a.blocked, { in_series: 1, had_offer: 1, suppressed: 1, unengaged: 1, emailed_in_24h: 1, signed_up_today: 1 });
  assert.deepEqual([a.opened, a.unpaid, a.yes], [13, 10, 8]);
});

test("the win-back runs once: one evening in 2026, prepared but not scheduled, its timer removes itself", () => {
  const c = CAMPAIGNS.checkout_winback1;
  assert.equal(c.personal, "checkout_winback");
  assert.equal(c.onlyBetween[0], "2026-12-25T16:00:00Z", "18:00 in Helsinki");
  const sql = read("supabase/migrations/20270109100000_checkout_emails.sql");
  assert.match(sql, /'20,35,50 15 25 12 \*'/);
  assert.match(sql, /if now\(\) >= timestamptz '2026-12-25 15:45\+00' then\s+perform cron\.unschedule/);
  assert.match(sql, /return 'NOT scheduled: it is too late/);
  const fn = read("supabase/functions/campaign-sender/index.ts");
  assert.match(fn, /if \(def\.onlyBetween && \(now < /);
  const one = fn.slice(fn.indexOf("async function sendOne"));
  const order = ["await winbackPerson(p.id)", "await claimEmail(", "await grantOffer(", "await sendClaimedEmailWithId("].map((x) => one.indexOf(x));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), order.join());
});

test("plans and the button's address", () => {
  assert.deepEqual(planOfPrice("price_1TmVZZHtn4q5rIncOuf5aKP4"), { plan: "starter", billing: "monthly" });
  assert.equal(planOfPrice("price_1TGKT6Htn4q5rIncI47V5Ein"), null); // legacy
  const u = new URL(continueLink({ id: row.id, plan: "pro", billing: "yearly", step: 2 }));
  assert.equal(u.pathname, "/billing/continue");
  assert.deepEqual(Object.fromEntries(u.searchParams), { plan: "pro", billing: "yearly", t: row.id, s: "2", from: "email", r: "checkout_2" });
  const page = read("src/pages/billing/Continue.jsx");
  assert.match(page, /if \(!user\) \{\s+saveCheckoutIntent\(intent\);[\s\S]{0,200}Promise\.race\(\[counted\.current,[\s\S]{0,120}window\.location\.replace\("\/login"\)/, "signed out: the click is counted first, then sign in, then on to checkout");
  assert.match(page, /checkout_winback_click/);
});

test("stats: sent, opened, clicked, paid after", () => {
  const s = reminderStats({
    sends: [
      { reminder_id: "a", step: 1, resend_id: "r1", sent_at: "2026-11-25T11:00:00Z", clicked_at: "2026-11-25T11:05:00Z" },
      { reminder_id: "b", step: 1, resend_id: "r2", sent_at: "2026-11-25T11:00:00Z" },
      { reminder_id: "b", step: 2, resend_id: null, skipped: "too late", sent_at: "2026-11-26T11:00:00Z" },
    ],
    reminders: [{ id: "a", paid_at: "2026-11-25T12:00:00Z" }, { id: "b", paid_at: null }],
    emailEvents: [{ resend_id: "r1", type: "email.delivered", created_at: "2026-11-25T11:00:02Z" }, { resend_id: "r1", type: "email.opened", created_at: "2026-11-25T11:04:00Z" }],
  });
  assert.deepEqual([s[0].sent, s[0].opened, s[0].openedLater, s[0].clicked, s[0].paid], [2, 1, 1, 1, 1]);
  assert.equal(s[1].sent, 0);
});
