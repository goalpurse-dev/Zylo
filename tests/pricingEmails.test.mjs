import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXAMPLES, exampleFor, flowOf, goalOf, LONG_FORM_MINUTES, nextAction, outputRows, pricingEmail, samplePricingEmails, suggestPlan } from "../supabase/functions/_shared/pricingEmails.js";
import { CHECKOUT_OFFER, checkoutOfferApplies, checkoutOfferPrice, offerOf, PRICING_OFFER } from "../supabase/functions/_shared/checkoutOffer.js";
import { SENDER_OF } from "../supabase/functions/_shared/checkoutReminders.js";
import { emailFooter } from "../supabase/functions/_shared/emailRules.js";
import { planOutputs } from "../supabase/functions/_shared/planEquivalents.js";
import { buildCampaigns } from "../supabase/functions/_shared/campaignStats.js";
import { siteOfferLive } from "../supabase/functions/_shared/siteOffers.js";
import { ONBOARDING_EXAMPLES } from "../src/data/onboardingExamples.js";
import { LONG_FORM_HEADLINE_MINUTES } from "../src/lib/pricingMath.js";
import { hasPglite, pricingFunction, world } from "./helpers/pricingEmailsWorld.mjs";

// The pricing-page emails (owner, 2026-12-23, step 8).
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");
const H = 3600000, T0 = Date.parse("2027-01-10T10:00:00Z");
const facts = { prices: { starter: 1800, pro: 3500, generative: 6500 }, currency: "eur", longFormPerMinute: 25 };
const footer = emailFooter({ unsubscribeUrl: "https://www.tryzyvo.com/unsubscribe?u=1&t=2", why: "why" });

test("timing: 24 h and 4 days after the trigger; 48 hours of waiting, then skipped", () => {
  const s = { triggerAt: new Date(T0).toISOString() }, at = (h, sends = []) => nextAction(s, sends, T0 + h * H);
  assert.deepEqual(at(23.9), { wait: true });
  assert.deepEqual(at(24), { send: 1 });
  assert.deepEqual(at(72), { send: 1 });
  assert.deepEqual(at(72.1), { skip: 1, why: "too_late" });
  assert.deepEqual(at(72.1, [{ step: 1 }]), { wait: true });
  assert.deepEqual(at(96, [{ step: 1 }]), { send: 2 });
  assert.deepEqual(at(144.1, [{ step: 1 }]), { skip: 2, why: "too_late" });
  assert.deepEqual(at(200, [{ step: 1 }, { step: 2 }]), { done: true });
});

test("the plan: by what they answered, or the cheapest one that covers what they tried", () => {
  assert.equal(goalOf(["exploring", "longform"]), "longform");
  assert.equal(goalOf(["exploring"]), null);
  assert.deepEqual(suggestPlan({ trigger: "a", goals: ["faceless"], experience: "never" }), { plan: "starter", covers: false });
  assert.equal(suggestPlan({ trigger: "a", goals: ["faceless"], experience: "regular" }).plan, "pro");
  assert.equal(suggestPlan({ trigger: "a", goals: [], experience: "regular" }).plan, "starter");
  assert.deepEqual(suggestPlan({ trigger: "b", needed: 750 }), { plan: "starter", covers: true });
  assert.deepEqual(suggestPlan({ trigger: "b", needed: 751 }), { plan: "pro", covers: true });
  assert.deepEqual(suggestPlan({ trigger: "b", needed: 9999 }), { plan: "generative", covers: false });
  assert.deepEqual(suggestPlan({ trigger: "b", needed: null }), { plan: "starter", covers: false });
});

test("every number comes from the price config", () => {
  assert.equal(LONG_FORM_MINUTES, LONG_FORM_HEADLINE_MINUTES);
  assert.deepEqual(outputRows("longform", "starter", 25)[0][0], "3");
  assert.equal(outputRows("faceless", "pro", 25)[0][0], String(planOutputs(1600).scary));
  assert.equal(checkoutOfferPrice(1800, PRICING_OFFER), 1620);
  assert.equal(checkoutOfferPrice(1800), 1530);
});

test("the texts: links, unsubscribe, sender, no discount in email 1, no urgency", () => {
  const all = samplePricingEmails(facts, T0);
  assert.equal(all.length, 10);
  for (const { key, step, mail } of all) {
    const { html, text } = mail.render(footer);
    assert.equal(mail.from, SENDER_OF.offer, key);
    assert.match(html, /unsubscribe\?u=1/); assert.match(text, /Unsubscribe: /);
    assert.equal(html.match(/<img/g)?.length ?? 0, step === 2 ? 1 : 0);
    assert.doesNotMatch(`${mail.subject} ${text}`, /undefined|NaN|null|hurry|last chance|don't miss|only \d+ left|ends soon|act now/i);
    if (step === 1) { assert.doesNotMatch(text, /\d% off|discount/); assert.match(text, new RegExp(`/pricing\\?plan=${mail.plan}&t=[0-9a-f-]+&s=p1&from=email&r=pricing_24h_[ab]`)); }
    else { assert.match(text, /10% is only for your account/); assert.match(text, /\/billing\/continue\?plan=\w+&billing=monthly&t=[0-9a-f-]+&s=p2&from=email&r=pricing_4d_[ab]/); }
  }
  const b = pricingEmail(1, { id: "x", trigger: "b", template: "clipping", needed: 24, short: 9, ...facts }).render(footer).text;
  assert.match(b, /It takes 24 credits, and you had 15, so you were 9 credits short\./);
});

test("the example is one of ours and its still and video exist", () => {
  for (const [key, ex] of Object.entries(EXAMPLES)) {
    assert.equal(ONBOARDING_EXAMPLES.find((e) => e.key === key)?.video, ex.video);
    assert.ok(existsSync(join(root, "public", ex.video)) && existsSync(join(root, "public", ex.image)), key);
  }
  assert.equal(exampleFor(["longform"]).title, "How a landfill works");
  assert.equal(exampleFor(null).title, EXAMPLES.town_milo.title);
});

test("the 10%: any plan, monthly or yearly, once, never paid before; the 15% stays with its own plan", () => {
  const ten = { source: "pricing", plan_id: "any", billing: "any", expires_at: new Date(T0 + H).toISOString() };
  const ok = (offer, x = {}) => checkoutOfferApplies({ offer, plan: "pro", billing: "yearly", at: T0, paidBefore: false, ...x }).apply;
  assert.equal(offerOf(ten), PRICING_OFFER); assert.equal(offerOf({ source: "series" }), CHECKOUT_OFFER);
  assert.ok(ok(ten)); assert.ok(ok(ten, { plan: "starter", billing: "monthly" }));
  assert.ok(!ok(ten, { at: T0 + 2 * H })); assert.ok(!ok(ten, { paidBefore: true })); assert.ok(!ok(ten, { paidBefore: null })); assert.ok(!ok(ten, { siteDeal: true }));
  assert.ok(!ok({ ...ten, source: "series", plan_id: "starter", billing: "monthly" }));
  const co = read("supabase/functions/create-checkout-session/index.ts");
  assert.match(co, /coupon: offerOf\(offer\)\.coupon, customer: stripeCustomerId, max_redemptions: "1"/);
  assert.match(co, /if \(sold && !deal && !xmas\)/); // never together with a site deal
});

test("the campaigns page: four rows of their own and their switch", () => {
  const r = buildCampaigns({ report: { switches: { pricing: false } }, money: new Map(), now: T0, allTime: true }).rows.filter((x) => x.id.startsWith("pricing_"));
  assert.deepEqual(r.map((x) => [x.id, x.status]), [flowOf(1, "a"), flowOf(1, "b"), flowOf(2, "a"), flowOf(2, "b")].map((id) => [id, "Off"]));
});

// ---------- the real database rules and the real function together ----------
const run = (name, fn) => test(name, { skip: hasPglite ? false : "PGlite is not installed here" }, fn);
let db;
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const q = async (sql, a) => (await db.query(sql, a)).rows;
async function person(n, over = {}) {
  await db.query("insert into auth.users values ($1)", [u(n)]);
  const p = { id: u(n), email: `p${n}@zyvomail.net`, plan_code: "free", email_updates: true, ...over };
  await db.query(`insert into profiles (${Object.keys(p)}) values (${Object.keys(p).map((_, i) => `$${i + 1}`)})`, Object.values(p));
  await db.query("insert into user_onboarding values ($1, '{faceless}', 'never', now())", [u(n)]);
}
const event = (n, name, hoursAgo, props = {}) => db.query("insert into funnel_events (user_id, event, props, created_at) values ($1, $2, $3, now() - $4 * interval '1 hour')", [u(n), name, JSON.stringify(props), hoursAgo]);
const look = (n, h, seconds = 30) => event(n, "pricing_visit_summary", h, { seconds });
const ran = (n, h) => event(n, "credits_ran_out", h, { template: "scary_stories", needed: 15, balance: 0, short: 15 });
const on = (hoursAgo) => db.query(`update pricing_email_settings set "on" = true, starts_at = now() - $1 * interval '1 hour'`, [hoursAgo]);
const series = async () => Object.fromEntries((await q("select user_id, trigger, stop_reason from pricing_email_series")).map((s) => [Number(s.user_id.slice(-6)), s.stop_reason ?? s.trigger]));
const older = (n, h) => db.query("update pricing_email_series set trigger_at = trigger_at - $2 * interval '1 hour' where user_id = $1", [u(n), h]);
const fresh = async () => { db = await world(); return pricingFunction(db); };
const sentTo = (f, n) => f.mails.filter((m) => m.to === `p${n}@zyvomail.net`).map((m) => m.tags.find((t) => t.name === "campaign").value);
// the site offers are real dates: these tests run at a moment without one
const clear = () => { let t = Date.now(); while (siteOfferLive(t)) t += 24 * H; return t; };

run("who: 10 seconds or a real second visit, or out of credits (which wins); views from before the switch are ignored", async () => {
  const f = await fresh();
  for (let i = 1; i <= 8; i++) await person(i);
  await look(1, 5); await look(2, 5, 9);
  await event(3, "pricing_viewed", 6); await event(3, "pricing_viewed", 5.95); // a reload
  await event(4, "pricing_viewed", 6); await event(4, "pricing_viewed", 3);
  await look(5, 5); await ran(5, 4);
  await look(6, 30); await ran(7, 30); // before the switch
  await event(8, "pricing_viewed", 30); await event(8, "pricing_viewed", 3); // the first visit was before the switch
  assert.equal((await f.call("tick")).skipped, "switched off");
  assert.deepEqual(await series(), {});
  await on(10); await f.call("tick"); await f.call("tick");
  assert.deepEqual(await series(), { 1: "a", 4: "a", 5: "b" });
  assert.equal(f.mails.length, 0);
});

run("marketing no, a past payment, a checkout or the win-back: nothing; one series in 60 days", async () => {
  const f = await fresh();
  await person(1, { email_updates: false }); await person(2, { email_updates: null }); await person(3); await person(4); await person(5); await person(6, { plan_code: "pro" }); await person(7); await person(8);
  for (let i = 1; i <= 8; i++) await look(i, 5);
  await db.query("insert into credit_grants (user_id, reason) values ($1, 'topup')", [u(3)]);
  await event(4, "checkout_opened", 5, { kind: "topup" });
  await db.query("insert into checkout_winback (user_id, plan_id, billing, amount, currency, opened_at) values ($1, 'starter', 'monthly', 1800, 'eur', now())", [u(5)]);
  await db.query("insert into pricing_email_series (user_id, trigger, trigger_at, stopped_at, stop_reason) values ($1, 'a', now() - interval '59 days', now(), 'done'), ($2, 'a', now() - interval '61 days', now(), 'done')", [u(7), u(8)]);
  await on(10); await f.call("tick");
  assert.deepEqual((await q("select user_id from pricing_email_series where stopped_at is null")).map((r) => r.user_id), [u(8)]);
});

run("both emails, once each, whatever the number of runs; the 10% is theirs for 48 hours", async () => {
  const f = await fresh(); f.clock.now = Date.now();
  await person(1); await look(1, 25); await person(2); await ran(2, 25); await on(26);
  const first = await f.call("tick"); assert.deepEqual(first.errors, []); await f.call("tick"); await Promise.all([f.call("tick"), f.call("tick")]);
  assert.deepEqual([sentTo(f, 1), sentTo(f, 2)], [["pricing_24h_a"], ["pricing_24h_b"]]);
  assert.equal((await q("select count(*)::int n from checkout_offers"))[0].n, 0);
  await older(1, 72); await older(2, 72); await db.query("update email_sends set sent_at = sent_at - interval '3 days'"); await db.query("update pricing_email_sends set sent_at = sent_at - interval '3 days'");
  // while a site offer runs the discount waits
  const real = f.clock.now;
  if (siteOfferLive(real)) { await f.call("tick"); assert.equal(f.mails.length, 2); await older(1, -(clear() - real) / H); await older(2, -(clear() - real) / H); f.clock.now = clear(); }
  await f.call("tick"); await f.call("tick");
  assert.deepEqual([sentTo(f, 1), sentTo(f, 2)], [["pricing_24h_a", "pricing_4d_a"], ["pricing_24h_b", "pricing_4d_b"]]);
  const offers = await q("select source, plan_id, percent, round(extract(epoch from expires_at - granted_at) / 3600)::int as hours from checkout_offers");
  assert.deepEqual(offers, Array(2).fill({ source: "pricing", plan_id: "any", percent: 10, hours: 48 }));
  await f.call("tick");
  assert.deepEqual(await series(), { 1: "done", 2: "done" });
  // our 10% doesn't count as "in the checkout flow", but it does keep the checkout emails' 15% away
  assert.equal((await q("select in_checkout_flow($1) x", [u(1)]))[0].x, false);
  assert.equal((await q("select * from grant_checkout_offer($1, 'series', null, 'starter', 'monthly')", [u(1)])).length, 0);
  await db.query("update checkout_offers set granted_at = now() - interval '31 days'");
  assert.equal((await q("select * from grant_checkout_offer($1, 'series', null, 'starter', 'monthly')", [u(1)])).length, 1);
  // the campaigns page sees them, with their clicks
  const id = (await q("select id from pricing_email_series where user_id = $1", [u(1)]))[0].id;
  await db.query("select pricing_email_click($1, 1)", [id]);
  const rep = (await q("select campaign_report() r"))[0].r, flows = Object.fromEntries(rep.flows.map((x) => [x.flow, x]));
  assert.deepEqual(["pricing_24h_a", "pricing_24h_b", "pricing_4d_a", "pricing_4d_b"].map((k) => [flows[k].sent, flows[k].clicked]), [[1, 1], [1, 0], [1, 0], [1, 0]]);
  assert.equal(rep.switches.pricing, true);
});

run("opening checkout between the emails ends the series for good: never two flows at once", async () => {
  const f = await fresh();
  await person(1); await look(1, 25); await on(26); await f.call("tick");
  assert.deepEqual(sentTo(f, 1), ["pricing_24h_a"]);
  await event(1, "checkout_opened", 0, { kind: "subscription" });
  await older(1, 72); await f.call("tick"); await look(1, 0); await f.call("tick");
  assert.deepEqual(sentTo(f, 1), ["pricing_24h_a"]);
  assert.deepEqual(await series(), { 1: "checkout" });
  // someone whose checkout emails are running never gets a series
  await person(2); await look(2, 5);
  await db.query(`update checkout_reminder_settings set "on" = true`);
  await db.query("insert into checkout_reminders (user_id, email, first_session_id, plan_id, billing, opened_at, last_opened_at) values ($1, 'x', 'cs', 'starter', 'monthly', now(), now())", [u(2)]);
  await f.call("tick"); assert.equal((await series())[2], undefined);
});

run("checkout opened, paid or unsubscribed in the last second: seen right before the send", async () => {
  const f = await fresh();
  for (let i = 1; i <= 4; i++) { await person(i); await look(i, 25); }
  await on(26);
  // the tick's first look sees nothing; it happens while the email is being prepared (at the sending gate)
  await db.exec(`create function late() returns trigger language plpgsql as $$ begin
    if new.email = 'p1@zyvomail.net' then insert into funnel_events (user_id, event) values ('${u(1)}', 'checkout_opened'); end if;
    if new.email = 'p2@zyvomail.net' then insert into credit_grants (user_id, reason) values ('${u(2)}', 'plan_renewal'); end if;
    if new.email = 'p3@zyvomail.net' then update profiles set email_updates = false where id = '${u(3)}'; end if;
    return new; end $$; create trigger late after insert on email_sends for each row execute function late();`);
  await f.call("tick");
  assert.deepEqual(f.mails.map((m) => m.to), ["p4@zyvomail.net"]);
  assert.deepEqual(await series(), { 1: "checkout", 2: "paid", 3: "unsubscribed", 4: "a" });
  assert.equal((await q("select count(*)::int n from email_sends"))[0].n, 1); // the claims were given back
  await db.query("delete from auth.users where id = $1", [u(4)]); // a deleted account takes its series along
  await f.call("tick"); assert.equal(f.mails.length, 1);
});

run("one discount per 30 days across every flow", async () => {
  const f = await fresh(); f.clock.now = clear();
  for (let i = 1; i <= 5; i++) await person(i);
  await db.query("insert into checkout_offers (user_id, source, plan_id, billing, granted_at, expires_at) values ($1, 'winback', 'starter', 'monthly', now() - interval '29 days', now() - interval '27 days'), ($2, 'series', 'starter', 'monthly', now() - interval '31 days', now() - interval '29 days')", [u(1), u(5)]);
  await db.query("insert into email_campaign_queue (campaign, profile_id, status, sent_at) values ('xmas1', $1, 'sent', now() - interval '6 days')", [u(2)]);
  await db.query("insert into scary_followups values ($1, $1, 'x')", [u(3)]); await db.query("insert into scary_followup_sends values ($1, 2, 're', now())", [u(3)]);
  const had = async (n) => (await q("select had_discount_email($1) x", [u(n)]))[0].x;
  assert.deepEqual([await had(1), await had(2), await had(3), await had(4), await had(5)], [true, true, true, false, false]);
  for (let i = 1; i <= 5; i++) await db.query("insert into pricing_email_series (user_id, trigger, trigger_at) values ($1, 'a', $2)", [u(i), new Date(f.clock.now - 97 * H).toISOString()]);
  await db.query("insert into pricing_email_sends (series_id, step, skipped) select id, 1, 'test' from pricing_email_series");
  await on(100); await f.call("tick");
  assert.deepEqual(f.mails.map((m) => m.to).sort(), ["p4@zyvomail.net", "p5@zyvomail.net"]);
  assert.equal((await q("select count(*)::int n from pricing_email_sends where skipped = 'had_discount'"))[0].n, 3);
  // two flows at the same moment: only one gets it
  assert.equal((await q("select * from grant_pricing_offer($1, null)", [u(4)])).length, 0);
});

run("the limits are waited out, the win-back goes first, no coupon = no discount email, Stripe down = nothing", async () => {
  const f = await fresh(); f.clock.now = Date.now();
  await person(1); await look(1, 25); await on(26);
  await db.query("insert into email_campaigns (id, status, starts_at, ends_at) values ('checkout_winback1', 'approved', now(), now() + interval '1 hour')");
  await f.call("tick"); assert.equal(f.mails.length, 0);
  await db.query("update email_campaigns set status = 'done' where id = 'checkout_winback1'");
  await db.query("insert into email_sends (email, kind, category) values ('p1@zyvomail.net', 'campaign:x', 'marketing')");
  await f.call("tick"); assert.equal(f.mails.length, 0); assert.deepEqual(await series(), { 1: "a" });
  await db.query("update email_sends set sent_at = now() - interval '25 hours'");
  await db.query("update profiles set created_at = now() - interval '20 hours'");
  await f.call("tick"); assert.equal(f.mails.length, 0);
  await db.query("update profiles set created_at = now() - interval '50 hours'");
  await f.call("tick"); assert.equal(f.mails.length, 1);
  assert.match(f.mails[0].headers["List-Unsubscribe"], /unsubscribe/); assert.equal(f.mails[0].from, "Niko <niko@tryzyvo.com>");
  f.clock.now = clear(); await db.query("update pricing_email_series set trigger_at = $1", [new Date(f.clock.now - 100 * H).toISOString()]); await db.query("update email_sends set sent_at = now() - interval '3 days'");
  await db.query("insert into email_events (email, type) values ('p1@zyvomail.net', 'email.opened')");
  f.stripe.coupon = { valid: false };
  assert.match((await f.call("tick")).errors[0], /coupon/); assert.equal(f.mails.length, 1);
});

run("the switch: every on starts the clock again; the timer calls only while on; the test goes to the owner alone", async () => {
  const f = await fresh(); await person(1); await look(1, 5); await on(10); await f.call("tick");
  await db.query("select private.trigger_pricing_emails()"); assert.equal((await q("select count(*)::int n from net.calls"))[0].n, 1);
  await db.query("select pricing_emails_switch(false)"); await db.query("select private.trigger_pricing_emails()");
  assert.equal((await q("select count(*)::int n from net.calls"))[0].n, 1);
  await db.query("select pricing_emails_switch(true)");
  assert.deepEqual(await series(), { 1: "switched_off" });
  await db.query("select pricing_emails_switch(false)");
  assert.match((await q("select pricing_emails_test() t"))[0].t, /your own address only/);
  assert.equal((await q("select url from net.calls order by url desc"))[0].url, "https://db.invalid/functions/v1/pricing-emails");
  const t = await f.call("test"); assert.equal(t.sent.filter((x) => x.ok).length, 10);
  assert.deepEqual([...new Set(f.mails.map((m) => m.to))], ["owner@tryzyvo.com"]);
  assert.ok(!JSON.stringify(t).includes("@")); // no address in an answer to the timer
});

run("anon and signed-in people can only count a click; the rollback leaves the checkout emails whole", async () => {
  await fresh();
  await db.exec("set role authenticated");
  for (const sql of ["select had_discount_email(gen_random_uuid())", "select pricing_emails_switch(true)", "select pricing_emails_test()", "select * from pricing_email_candidates(now())", "select * from pricing_email_series", "select * from grant_pricing_offer(gen_random_uuid(), null)"]) await assert.rejects(db.query(sql), /permission denied/, sql);
  await db.query("select pricing_email_click(gen_random_uuid(), 1)");
  await db.exec("reset role");
  await db.exec(read("supabase/rollbacks/20270111110000_campaign_report_pricing_rollback.sql"));
  await db.exec(read("supabase/rollbacks/20270111100000_pricing_emails_rollback.sql"));
  await person(1); assert.equal((await q("select * from grant_checkout_offer($1, 'series', null, 'starter', 'monthly')", [u(1)])).length, 1);
  assert.equal((await q("select in_checkout_flow($1) x", [u(1)]))[0].x, true);
  assert.ok((await q("select campaign_report() r"))[0].r.flows);
});
