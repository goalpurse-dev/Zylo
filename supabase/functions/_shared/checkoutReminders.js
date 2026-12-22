// The unfinished-checkout emails (owner, 2026-11-19; rebuilt 2026-12-22). For anyone who opened checkout for a plan and
// didn't pay, counted from when checkout was opened:
//   1  1 hour, everyone         a short reminder; if they answered "Payment didn't work", that version instead
//   2  24 hours                 marketing yes: what the plan gives them; marketing no: a plain reminder, no selling
//   3  72 hours, marketing yes  15% off their first payment, once, theirs only, 48 hours (checkoutOffer.js)
// and the one-time win-back email of 25 Dec 2026 for older checkouts (checkoutWinback.js picks the people).
// Rules (the owner's): only checkouts opened after the switch went on, one series per person per 30 days, stop the
// moment they pay, unsubscribe or delete the account (checked again right before each send), never the same email
// twice, an unsubscribe link in every one. Pure: timing, versions and texts are tested in node.
import { BILLING_FAQ } from "./billingPolicy.js";
import { checkoutEmailPage } from "./checkoutEmailLayout.js";
import { CHECKOUT_OFFER, checkoutOfferPrice } from "./checkoutOffer.js";
import { APP_URL, NIKO_ROOT_SENDER, WELCOME_SENDER } from "./emailRules.js";
import { PLAN_OUTPUT_UNITS, planOutputs } from "./planEquivalents.js";
import { PLAN_CREDITS, PLAN_PRICE_IDS } from "./stripePlanPrices.js";

const H = 3600000;
export const STEPS = Object.freeze([1, 2, 3]);
export const SERIES_EVERY_DAYS = 30; // the database holds it too (checkout_reminders_one_per_30_days)
// when each email may go, and the last moment it still makes sense (later: that one is skipped, never sent late)
export const TIMING = Object.freeze({
  1: { fromH: 1, untilH: 20 },
  2: { fromH: 24, untilH: 60 },
  3: { fromH: 72, untilH: 120 },
});
export const MIN_GAP_H = 12; // never two of these within 12 hours

export const STEP_LABELS = Object.freeze({ 1: "1 h: reminder", 2: "24 h: what the plan gives / plain reminder", 3: "72 h: 15% off (marketing yes only)" });
export const STOP_LABELS = Object.freeze({
  paid: "Paid",
  done: "All handled",
  unsubscribed: "Unsubscribed",
  account_deleted: "Deleted the account",
  owner: "Owner or test account",
  no_email: "No usable email address",
  gate: "Refused by the email gate (suppressed, bounced…)",
});

export const PLAN_NAMES = Object.freeze({ starter: "Starter", pro: "Pro", generative: "Generative" });

/** "starter"/"monthly" for one of today's plan price ids, or null (a legacy price, a top-up: no reminder). */
export function planOfPrice(priceId) {
  for (const [plan, ids] of Object.entries(PLAN_PRICE_IDS)) {
    if (ids.monthly === priceId) return { plan, billing: "monthly" };
    if (ids.yearly === priceId) return { plan, billing: "yearly" };
  }
  return null;
}

/**
 * Whose series starts now, and the running ones' newer visits → Map user → { first, last } (their first and last unpaid
 * plan checkout that counts). Counts: a live subscription checkout with an account behind it, opened after the switch
 * went on (startsAt) and at least 30 days after the start of their previous series (previous: Map user → opened_at ms).
 */
export function checkoutsThatCount(sessions, { startsAt, previous = new Map() }) {
  const out = new Map();
  if (!Number.isFinite(startsAt)) return out; // never switched on: nobody
  for (const x of sessions) {
    const uid = x.metadata?.user_id || x.client_reference_id;
    const at = x.created * 1000;
    if (!uid || x.livemode === false || x.mode !== "subscription" || x.status === "complete" || at < startsAt) continue;
    if (previous.has(uid) && at < previous.get(uid) + SERIES_EVERY_DAYS * 24 * H) continue;
    const p = out.get(uid) ?? { first: x, last: x };
    if (at < p.first.created * 1000) p.first = x;
    if (at > p.last.created * 1000) p.last = x;
    out.set(uid, p);
  }
  return out;
}

/** What checkout showed them: the currency of the price, and whether PayPal was one of the ways to pay. */
export const checkoutShown = (session) => ({
  shown_currency: String(session?.presentment_details?.presentment_currency ?? session?.currency ?? "").toLowerCase() || null,
  paypal: (session?.payment_method_types ?? []).includes("paypal"),
});

/**
 * What to do now for one sequence → { send: step } | { skip: step, why } | { wait: true } | { done: true }.
 *   r: { openedAt, lastOpenedAt, stopped }   sends: [{ step, sentAt, skipped }]
 */
export function nextAction(r, sends = [], now = Date.now()) {
  if (r?.stopped) return { done: true };
  const opened = Date.parse(r.openedAt), last = Date.parse(r.lastOpenedAt ?? r.openedAt);
  if (!Number.isFinite(opened)) return { done: true };
  const had = new Map(sends.map((s) => [Number(s.step), s]));
  const lastSent = Math.max(0, ...sends.filter((s) => s.sentAt && !s.skipped).map((s) => Date.parse(s.sentAt)));
  for (const step of STEPS) {
    if (had.has(step)) continue;
    const t = TIMING[step];
    if (now > opened + t.untilH * H) return { skip: step, why: "too late" };
    if (now < opened + t.fromH * H) return { wait: true };
    if (now < last + H) return { wait: true }; // they opened checkout again within the last hour: they may be paying now
    if (lastSent && now - lastSent < MIN_GAP_H * H) return { wait: true };
    return { send: step };
  }
  return { done: true };
}

/**
 * Which version of a step this person gets → { version, category } | { skip: why } | { wait: why }.
 *   consent: "yes" | "no" (unsubscribed people never get here)   paymentFailed: they answered "Payment didn't work"
 *   everPaid, hadOffer (a 15% in the last 30 days), siteOffer (the id of a running site offer, or null)
 */
export function versionFor(step, { consent, paymentFailed = false, everPaid = false, hadOffer = false, siteOffer = null }) {
  if (step === 1) return { version: paymentFailed ? "payment_failed" : "reminder", category: "account" };
  if (step === 2) return consent === "yes" ? { version: "value", category: "marketing" } : { version: "plain", category: "account" };
  if (consent !== "yes") return { skip: "marketing_no" };
  if (everPaid) return { skip: "paid_before" }; // "off your first payment" would not be true
  if (hadOffer) return { skip: "had_offer" };
  if (siteOffer) return { wait: "site_offer" }; // goes when that offer is over, or is skipped at 120 h
  return { version: "offer", category: "marketing" };
}

/**
 * The sender of each version. About their own checkout: notify.tryzyvo.com, the address of the welcome email. Marketing:
 * niko@tryzyvo.com, the address of every campaign since November (mail.tryzyvo.com landed in Gmail's spam in October).
 */
export const SENDER_OF = Object.freeze({ reminder: WELCOME_SENDER, payment_failed: WELCOME_SENDER, plain: WELCOME_SENDER, value: NIKO_ROOT_SENDER, offer: NIKO_ROOT_SENDER, winback: NIKO_ROOT_SENDER });
export const VERSIONS = Object.freeze(["reminder", "payment_failed", "plain", "value", "offer", "winback"]);

const money = (cents, currency = "eur") => new Intl.NumberFormat("en-IE", { style: "currency", currency: String(currency || "eur").toUpperCase() }).format(cents / 100);

/** The button's address: our page that opens a FRESH checkout for the same plan (signing in first if needed) and counts the click. */
export function continueLink({ id, plan, billing, step }) {
  const q = new URLSearchParams({ plan, billing, t: id, s: String(step), from: "email", r: step === "w" ? "checkout_winback" : `checkout_${step}` });
  return `${APP_URL}/billing/continue?${q}`;
}

/** "Sunday 27 December, 16:05 UTC" */
export function offerEnds(expiresAt) {
  const d = new Date(expiresAt), o = (x) => d.toLocaleString("en-GB", { timeZone: "UTC", ...x });
  return `${o({ weekday: "long" })} ${o({ day: "numeric", month: "long" })}, ${o({ hour: "2-digit", minute: "2-digit" })} UTC`;
}

const WHY = Object.freeze({
  account: "You're getting this because you opened checkout on Zyvo.",
  marketing: "You're getting this because you opened checkout on Zyvo and updates are turned on for your account.",
});
const SIGN = { type: "p", text: "Niko, Zyvo" };
const faq = (q) => BILLING_FAQ.find((f) => f.q === q)?.a;

/**
 * One email → { subject, why, from, render(footer) → { html, text } }.
 *   r: { id, plan, billing, amount (the plan's price in cents), currency, shownCurrency (what checkout showed), paypal
 *        (PayPal was on their checkout), expiresAt (offer and winback) }
 */
export function checkoutEmail(version, r) {
  const name = PLAN_NAMES[r.plan];
  if (!name || !VERSIONS.includes(version)) throw new Error(`unknown checkout email ${version} / ${r.plan}`);
  const yearly = r.billing === "yearly";
  const credits = PLAN_CREDITS[r.plan].toLocaleString("en-US");
  const step = { reminder: 1, payment_failed: 1, plain: 2, value: 2, offer: 3, winback: "w" }[version];
  const url = continueLink({ id: r.id, plan: r.plan, billing: r.billing, step });
  const price = r.amount > 0 ? `${money(r.amount, r.currency)} a ${yearly ? "year" : "month"}` : "";
  const ownCurrency = r.shownCurrency && String(r.shownCurrency).toLowerCase() !== String(r.currency || "eur").toLowerCase() ? ["Checkout shows the price in your own currency."] : [];
  const plan = { type: "plan", name, price, lines: [`${credits} credits every month`, ...ownCurrency] };
  const make = (subject, category, page) => ({ subject, why: WHY[category], from: SENDER_OF[version], render: (footer) => checkoutEmailPage(page, footer) });

  if (version === "reminder") return make(`Your ${name} plan is ready when you are`, "account", {
    title: "You didn't finish checkout",
    preview: "You weren't charged. Your plan is one tap away.",
    blocks: [
      { type: "p", text: `You opened checkout for ${name} but didn't finish. You weren't charged. If you still want it, this takes you straight back:` },
      plan,
      { type: "button", label: `Continue with ${name}`, url },
      { type: "p", text: "Did something get in the way? Just reply to this email and tell me." },
      SIGN,
    ],
  });

  if (version === "payment_failed") return make(`About your payment for ${name}`, "account", {
    title: "Your payment didn't work",
    preview: r.paypal ? "You weren't charged. Another card or PayPal may work." : "You weren't charged. Another card may work.",
    blocks: [
      { type: "p", text: `You told us your payment for ${name} didn't work. Thank you for saying so. You weren't charged.` },
      { type: "p", text: r.paypal ? "You can try again with another card, or choose PayPal on the checkout page." : "You can try again with another card." },
      plan,
      { type: "button", label: "Try again", url },
      { type: "p", text: "Still not working? Reply to this email and tell me what the checkout page said. I'll help you sort it out." },
      SIGN,
    ],
  });

  if (version === "plain") return make(`You didn't finish your ${name} checkout`, "account", {
    title: `Still want ${name}?`,
    preview: "You can pick up where you left off.",
    blocks: [
      { type: "p", text: `You opened checkout for ${name} recently and didn't finish. If you still want the plan, you can continue here:` },
      plan,
      { type: "button", label: `Continue with ${name}`, url },
      { type: "small", text: "This is the last email about this checkout. If something went wrong, reply and tell me." },
      SIGN,
    ],
  });

  if (version === "value") {
    const n = planOutputs(PLAN_CREDITS[r.plan]);
    const rows = ["scary", "story", "wheel", "town"].map((id) => { const u = PLAN_OUTPUT_UNITS.find((x) => x.id === id); return [`${n[id]}`, `${u.label} (${u.basis})`]; });
    return make(`What you can make with ${name}`, "marketing", {
      title: `What ${name} gives you`,
      preview: `${credits} credits every month: for example ${n.scary} Scary Stories episodes.`,
      blocks: [
        { type: "p", text: `${name} comes with ${credits} credits every month${price ? `, for ${price}` : ""}. If you used a whole month on one thing, that would be about:` },
        { type: "list", rows },
        { type: "small", text: "Each line on its own, or any mix. Counted from today's prices, rounded down." },
        { type: "button", label: `Continue with ${name}`, url },
        { type: "qa", rows: [
          ["Can I cancel anytime?", faq("Can I cancel anytime?")],
          ["Do unused credits roll over?", faq("Do unused credits roll over?")],
          ["Do you offer refunds?", faq("Do you offer refunds?")],
        ] },
        { type: "p", text: "Any other question? Just reply." },
        SIGN,
      ],
    });
  }

  // the 15%: "offer" (72 hours) and "winback"
  const first = `first ${yearly ? "year" : "month"}`;
  const deal = {
    type: "plan", name, price: `${money(checkoutOfferPrice(r.amount), r.currency)} for your ${first}`, was: money(r.amount, r.currency),
    lines: [`${credits} credits every month`, `Then ${price}. Cancel anytime.`, ...ownCurrency],
  };
  const terms = { type: "small", text: `The ${CHECKOUT_OFFER.percentOff}% is only for your account, for ${name} ${yearly ? "yearly" : "monthly"}, and works once. It's valid until ${offerEnds(r.expiresAt)}. The button adds it for you, there's no code to type.` };
  if (version === "offer") return make(`${CHECKOUT_OFFER.percentOff}% off your ${first} of ${name}`, "marketing", {
    title: `${CHECKOUT_OFFER.percentOff}% off your ${first}`,
    preview: `${money(checkoutOfferPrice(r.amount), r.currency)} instead of ${money(r.amount, r.currency)}. Valid for 48 hours.`,
    blocks: [
      { type: "p", text: `You opened checkout for ${name} a few days ago. If the price was the thing, here is ${CHECKOUT_OFFER.percentOff}% off your first payment:` },
      deal,
      { type: "button", label: `Get ${name} with ${CHECKOUT_OFFER.percentOff}% off`, url },
      terms,
      { type: "p", text: "This is the last email about this checkout. If something else stopped you, reply and tell me." },
      SIGN,
    ],
  });
  return make(`${name}: ${CHECKOUT_OFFER.percentOff}% off your ${first}`, "marketing", {
    title: `${CHECKOUT_OFFER.percentOff}% off ${name}`,
    preview: `You looked at ${name} recently. ${money(checkoutOfferPrice(r.amount), r.currency)} for your ${first}, valid for 48 hours.`,
    blocks: [
      { type: "p", text: `You looked at the ${name} plan recently. If you'd still like to try it, here is ${CHECKOUT_OFFER.percentOff}% off your first payment:` },
      deal,
      { type: "button", label: `Get ${name} with ${CHECKOUT_OFFER.percentOff}% off`, url },
      terms,
      { type: "p", text: "Not for you? No problem, you don't need to do anything. Questions? Just reply." },
      SIGN,
    ],
  });
}

/** Every version once, with a made-up checkout: the owner's test copies and the screenshots. */
export function sampleCheckoutEmails(now = Date.now()) {
  const base = { id: "00000000-0000-0000-0000-000000000000", plan: "starter", billing: "monthly", amount: 1800, currency: "eur", shownCurrency: "eur", paypal: true, expiresAt: new Date(now + CHECKOUT_OFFER.hours * H).toISOString() };
  return [
    ["1h-reminder", "reminder", base],
    ["1h-payment-failed-paypal", "payment_failed", base],
    ["1h-payment-failed-no-paypal", "payment_failed", { ...base, paypal: false, shownCurrency: "inr" }],
    ["24h-marketing-yes", "value", base],
    ["24h-marketing-no", "plain", base],
    ["72h-15-off", "offer", base],
    ["winback-15-off", "winback", base],
  ].map(([key, version, r]) => ({ key, version, mail: checkoutEmail(version, r) }));
}

/**
 * The admin numbers, one row per email: sent, opened (and opened more than a minute after delivery: fewer machine
 * opens), clicked (our page counts the click), paid after it. sends: [{ reminder_id, step, resend_id, sent_at,
 * clicked_at }], reminders: [{ id, paid_at }], emailEvents: [{ resend_id, type, created_at }].
 * @param {{ sends?: any[], reminders?: any[], emailEvents?: any[] }} [input]
 */
export function reminderStats({ sends = [], reminders = [], emailEvents = [] } = {}) {
  const first = (type) => {
    const m = new Map();
    for (const e of emailEvents) if (e.type === type) { const t = Date.parse(e.created_at); if (!m.has(e.resend_id) || t < m.get(e.resend_id)) m.set(e.resend_id, t); }
    return m;
  };
  const delivered = first("email.delivered"), opened = first("email.opened"), bounced = first("email.bounced"), spam = first("email.complained");
  const paidAt = new Map(reminders.filter((r) => r.paid_at).map((r) => [r.id, Date.parse(r.paid_at)]));
  const pct = (n, of) => (of > 0 ? Math.round((n / of) * 100) : 0);
  return STEPS.map((step) => {
    const rows = sends.filter((s) => Number(s.step) === step && s.resend_id);
    const r = { step, label: STEP_LABELS[step], sent: rows.length, delivered: 0, bounced: 0, spam: 0, opened: 0, openedLater: 0, clicked: 0, paid: 0 };
    for (const s of rows) {
      const id = s.resend_id, at = Date.parse(s.sent_at);
      if (delivered.has(id)) r.delivered++;
      if (bounced.has(id)) r.bounced++;
      if (spam.has(id)) r.spam++;
      if (opened.has(id)) { r.opened++; if (opened.get(id) - (delivered.get(id) ?? at) > 60000) r.openedLater++; }
      if (s.clicked_at) r.clicked++;
      if (paidAt.has(s.reminder_id) && paidAt.get(s.reminder_id) > at) r.paid++;
    }
    return { ...r, openPct: pct(r.opened, r.sent), clickPct: pct(r.clicked, r.sent), paidPct: pct(r.paid, r.sent) };
  });
}
