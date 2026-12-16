// _shared/xmasDeal.js — the Christmas deal (owner, 2026-12-16): 20% off the first month of Starter, Pro or Generative
// (monthly), for accounts without an active paid plan, applied by itself at checkout (no code), until Thursday
// 24 Dec 2026 23:59 Finnish time. ONE file read by everything: create-checkout-session (the real limit), the news bar,
// the news popup, the pricing page and the email. The Stripe coupon also stops at the same moment (redeem_by) and
// applies once (duration "once" = the first invoice only; renewals are full price). After endsAt everything turns
// itself off: no discount, nothing shown, no deploy needed. Plain JS (no imports): website, edge functions and tests
// share it.

export const XMAS_DEAL = {
  id: "xmas_first_month20_2026_12",
  // The Stripe coupon (live): percent_off 20, duration once, redeem_by = endsAt, the three plan products only.
  coupon: "XMAS20_FIRST_MONTH",
  percentOff: 20,
  plans: ["starter", "pro", "generative"],
  // "first month only" = the monthly plans (a yearly plan's first invoice is the whole year).
  billing: "monthly",
  // From Wednesday 16 Dec 2026 20:00 in Helsinki (when it goes live) …
  startsAt: "2026-12-16T18:00:00.000Z",
  // … until Thursday 24 Dec 2026 23:59:59 in Helsinki (EET, UTC+2) = 21:59:59.999 UTC.
  endsAt: "2026-12-24T21:59:59.999Z",
};

// Stripe wants an open checkout to live at least 30 minutes. The deal is only put on a checkout that ends (expires_at)
// by the deadline, so nobody can pay with it after 23:59: in the last 31 minutes checkout is the normal one.
export const XMAS_LAST_CHECKOUT_MS = 31 * 60 * 1000;

const ms = (t) => (t instanceof Date ? t.getTime() : typeof t === "number" ? t : Date.parse(t));

/** Is the deal running at this moment? */
export function xmasDealLive(at = Date.now(), deal = XMAS_DEAL) {
  const t = ms(at);
  return Number.isFinite(t) && t >= ms(deal.startsAt) && t <= ms(deal.endsAt);
}

/** Milliseconds left (0 when over or not started). */
export function xmasDealMsLeft(at = Date.now(), deal = XMAS_DEAL) {
  return xmasDealLive(at, deal) ? Math.max(0, ms(deal.endsAt) - ms(at)) : 0;
}

/** The first month's price for a monthly price (same unit): 18 → 14.4, 1800 cents → 1440. */
export function xmasDealPrice(amount, deal = XMAS_DEAL) {
  return Math.round(amount * (100 - deal.percentOff)) / 100;
}

/**
 * Does this checkout get the deal? → { apply: true } or { apply: false, why }.
 *   plan, billing   what is being bought ("pro", "monthly")
 *   at              the checkout time (now)
 *   activePlan      true if the account has a paid plan right now (a live Stripe subscription, or a paid plan_code);
 *                   null = couldn't be checked: no deal
 */
export function xmasDealFor({ plan, billing, at = Date.now(), activePlan }, deal = XMAS_DEAL) {
  if (!xmasDealLive(at, deal)) return { apply: false, why: "outside the deal window" };
  if (ms(deal.endsAt) - ms(at) < XMAS_LAST_CHECKOUT_MS) return { apply: false, why: "less than 31 minutes left" };
  if (!deal.plans.includes(plan) || billing !== deal.billing) return { apply: false, why: "not a monthly plan" };
  if (activePlan == null) return { apply: false, why: "could not check the current plan" };
  if (activePlan) return { apply: false, why: "has an active plan" };
  return { apply: true };
}

/** When a checkout with the deal stops working (unix seconds): 23 h from now at most, never after the deadline. */
export function xmasDealCheckoutExpiry(at = Date.now(), deal = XMAS_DEAL) {
  const now = Math.floor(ms(at) / 1000);
  const end = Math.floor(ms(deal.endsAt) / 1000);
  return Math.min(now + 23 * 3600, end);
}

/** Shown to this viewer? Only while live, and only to someone without an active paid plan (guests included). */
export const xmasDealForViewer = (live, account) => Boolean(live) && !account?.loading && !account?.hasSub && !account?.isPaid;
