// Step 5 tracking (owner 2026-12-22): pricing page, checkout, credits ran out, plan cancelled, "What stopped you?".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkoutOpenedRow, cleanCountry, monthsSubscribed, webhookFunnelRow } from "../supabase/functions/_shared/checkoutEvents.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const U = "11111111-2222-3333-4444-555555555555";

test("checkout opened: the session's ref, plan, interval, currency and a clean country", () => {
  const row = checkoutOpenedRow({ userId: U, session: { id: "cs_1", currency: "EUR", amount_total: 1900 }, sold: { kind: "subscription", plan: "pro", interval: "monthly" }, country: "in", source: "/pricing" });
  assert.deepEqual(row, { user_id: U, event: "checkout_opened", props: { ref: "cs_1", kind: "subscription", plan: "pro", interval: "monthly", currency: "eur", amount: 1900, country: "IN", source: "/pricing" } });
  assert.equal(checkoutOpenedRow({ userId: U, session: {} }), null, "no session, no row");
  assert.equal(cleanCountry("Finland"), null);
  assert.equal(cleanCountry("ph"), "PH");
});

test("webhook: paid only when paid, expired = left without paying, country from Stripe first", () => {
  const base = { id: "cs_2", currency: "eur", amount_total: 900, metadata: { kind: "topup", pack: "small", country: "FI" } };
  const paid = webhookFunnelRow({ type: "checkout.session.completed", obj: { ...base, mode: "payment", payment_status: "paid", customer_details: { address: { country: "PH" } } }, userId: U });
  assert.equal(paid.event, "checkout_paid");
  assert.equal(paid.props.country, "PH");
  assert.equal(paid.props.ref, "cs_2");
  assert.equal(webhookFunnelRow({ type: "checkout.session.completed", obj: { ...base, mode: "payment", payment_status: "unpaid" }, userId: U }), null, "an unpaid async payment is not paid");
  const sub = webhookFunnelRow({ type: "checkout.session.completed", obj: { id: "cs_3", mode: "subscription", status: "complete", metadata: { plan: "starter", interval: "yearly" } }, userId: U });
  assert.deepEqual([sub.event, sub.props.plan, sub.props.interval, sub.props.kind], ["checkout_paid", "starter", "yearly", "subscription"]);
  const gone = webhookFunnelRow({ type: "checkout.session.expired", obj: { ...base, mode: "payment" }, userId: U });
  assert.deepEqual([gone.event, gone.props.country], ["checkout_expired", "FI"]);
  assert.equal(webhookFunnelRow({ type: "invoice.paid", obj: base, userId: U }), null);
  assert.equal(webhookFunnelRow({ type: "checkout.session.expired", obj: base, userId: null }), null, "no account, no row");
});

test("webhook: a cancel is recorded once, when it is set (not on every later update), with plan and months", () => {
  const day = 86400, start = 1_700_000_000;
  const sub = { id: "sub_1", start_date: start, cancel_at_period_end: true, current_period_end: start + 95 * day, items: { data: [{ price: { id: "price_pro_m", recurring: { interval: "month" } } }] } };
  const planOf = (id) => (id === "price_pro_m" ? "pro" : null);
  const row = webhookFunnelRow({ type: "customer.subscription.updated", obj: sub, previous: { cancel_at_period_end: false }, userId: U, planOf, nowUnix: start + 70 * day });
  assert.deepEqual([row.event, row.props.ref, row.props.plan, row.props.interval, row.props.months_subscribed, row.props.how], ["plan_cancelled", "sub_1:cancel", "pro", "month", 3, "at_period_end"]);
  assert.equal(webhookFunnelRow({ type: "customer.subscription.updated", obj: sub, previous: { status: "active" }, userId: U, planOf }), null, "another change while cancelled: no new row");
  assert.equal(webhookFunnelRow({ type: "customer.subscription.updated", obj: { ...sub, cancel_at_period_end: false }, previous: { cancel_at_period_end: true }, userId: U, planOf }), null, "taking a cancel back is not a cancel");
  const portal = webhookFunnelRow({ type: "customer.subscription.updated", obj: { ...sub, cancel_at_period_end: false, cancel_at: start + 95 * day }, previous: { cancel_at: null }, userId: U, planOf });
  assert.equal(portal?.event, "plan_cancelled", "the newer cancel_at form counts too");
  const ended = webhookFunnelRow({ type: "customer.subscription.deleted", obj: { ...sub, canceled_at: start + 31 * day }, userId: U, planOf });
  assert.deepEqual([ended.props.ref, ended.props.how, ended.props.months_subscribed], ["sub_1:cancel", "ended", 2], "same ref: a cancel already recorded is not counted twice");
  assert.equal(monthsSubscribed(start, start + 10 * day), 1);
});

test("server writers: never fail a payment, one row per Stripe ref", () => {
  const helper = read("supabase/functions/_shared/checkoutEvents.js");
  assert.match(helper, /error\.code !== "23505"/, "a row already there (same ref) is fine");
  const hook = read("supabase/functions/stripe-webhook/index.ts");
  assert.match(hook, /const body = await handleEvent\(type, eventId, obj\);\s+await trackEvent\(type, obj, event\?\.data\?\.previous_attributes\);\s+await markProcessed\(eventId\);/);
  assert.match(hook, /tracking failed \(ignored\)/);
  const checkout = read("supabase/functions/create-checkout-session/index.ts");
  assert.match(checkout, /await recordFunnelRow\(sbAdmin, checkoutOpenedRow\(/);
  assert.match(checkout, /if \(visitorCountry\) body\.set\("metadata\[country\]", visitorCountry\);/);
});

test("the database side: the existing log, anonymous only for pricing, rate limits, refs only from the server, 12 months", () => {
  const sql = read("supabase/migrations/20270108100000_tracking_pricing_checkout.sql");
  assert.match(sql, /DROP FUNCTION IF EXISTS public\.track_funnel_event\(text, jsonb\);/, "one function: the live 2-argument call stays unambiguous");
  assert.match(sql, /p_anon_id uuid DEFAULT NULL\)/);
  assert.match(sql, /COALESCE\(p_props, '\{\}'::jsonb\) - 'ref'/, "a page can't set a ref (and block the server's row)");
  assert.match(sql, /IF v_user IS NULL AND p_event NOT LIKE 'pricing\\_%' THEN RETURN; END IF;/, "signed out: pricing page only");
  assert.match(sql, />= 120 THEN RETURN/);
  assert.match(sql, />= 60 THEN RETURN/);
  assert.match(sql, />= 600 THEN RETURN/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS funnel_events_ref_once ON public\.funnel_events \(event, \(props->>'ref'\)\) WHERE props \? 'ref';/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS funnel_events_credits_once ON public\.funnel_events \(user_id, event\) WHERE event = 'credits_ran_out';/, "credits ran out: the first time only");
  assert.match(sql, /SELECT credit_balance INTO v_balance FROM public\.profiles WHERE id = v_user;/, "the balance comes from the server");
  assert.match(sql, /interval '12 months'/);
  assert.match(sql, /command := 'select private\.trigger_storage_cleanup\(\); select private\.prune_old_tracking\(\);'/, "the existing nightly clean-up job");
  // "What stopped you?": once per checkout, never to a payer, only the account's own checkout
  assert.match(sql, /lower\(COALESCE\(plan_code, 'free'\)\) <> 'free'/);
  assert.match(sql, /FROM public\.credit_grants WHERE user_id = v_user AND reason IN/);
  assert.match(sql, /event IN \('checkout_paid', 'checkout_exit_shown', 'checkout_exit_answer'\)/);
  assert.match(sql, /IF v_open IS NULL THEN RETURN; END IF;  -- not this account's checkout/);
  assert.match(sql, /'country', v_open->>'country', 'currency', v_open->>'currency'/);
  assert.match(read("supabase/manual/tracking_report_7d.sql"), /'2 what stopped you'/);
});

test("the box: the owner's answers, no discount or promise, closing is saved, built on the app's Dialog", () => {
  const box = read("src/components/billing/ExitQuestion.jsx");
  for (const label of ["What stopped you?", "Payment didn't work", "Too expensive", "Just looking", "Something else", "My card was declined", "My payment method wasn't there"]) assert.ok(box.includes(label), label);
  assert.doesNotMatch(box.replace(/^\/\/.*$/gm, ""), /discount|coupon|promo|% off|free month|deal/i);
  assert.match(box, /import Dialog from "\.\.\/ui\/zyvo\/Dialog";/);
  assert.match(box, /if \(at === "choose"\) onSave\("dismissed"\);/);
  assert.match(box, /min-h-\[60px\]/, "big tap targets");
  const host = read("src/components/billing/SiteTracking.jsx");
  assert.match(host, /!readPendingCheckout\(\)\) return;/, "only right after this browser went to checkout");
  assert.match(host, /supabase\.rpc\("checkout_exit_state"\)/, "the server decides");
  assert.match(host, /if \(!import\.meta\.env\.DEV && !adminPreviewMode\(\)\) return null;/, "the preview is the owner's only");
  assert.match(read("src/App.jsx"), /<SiteTracking \/>/);
});

test("pages: pricing tracked in one place, credits ran out in the live templates, privacy says so", () => {
  assert.match(read("src/pages/Pricing.jsx"), /usePricingTracking\(billing\);/);
  assert.match(read("src/components/pricing/PricingData.jsx"), /trackPricing\("pricing_plan_click"/);
  assert.match(read("src/components/pricing/PricingExtras.jsx"), /trackPricing\("pricing_faq_open"/);
  assert.match(read("src/components/pricing/OutputTables.jsx"), /trackPricing\("pricing_compare_open"\)/);
  const hook = read("src/components/pricing/usePricingTracking.js");
  assert.match(hook, /trackOnLeave\("pricing_visit_summary"/, "one summary row per visit");
  const events = read("src/lib/siteEvents.js");
  assert.match(events, /if \(!cookiesAccepted\(\)\) return pageOnlyId;/, "nothing stored in the browser without Accept");
  for (const [file, tpl] of [["src/lib/nightmareWheelApi.js", "nightmare_wheel"], ["src/lib/clippingApi.js", "clipping"], ["src/lib/scaryStories.js", "scary_stories"],
    ["src/components/viral-tools/cutaway-explainer/api/cutawayApi.js", "cutaway"], ["src/components/viral-tools/blocky-worlds/api/blockyWorldsApi.js", "in_this_town"]]) {
    assert.match(read(file), new RegExp(`noteCreditsShort\\("${tpl}"`), file);
  }
  assert.match(read("src/pages/support/SupportPolicyArticle.jsx"), /We record how the pricing page and checkout are used/);
  assert.match(read("api/geo.js"), /x-vercel-ip-country/);
});
