// The personal 15% of the unfinished-checkout emails (owner, 2026-12-22): 15% off the FIRST payment of the plan and
// interval that person opened, once, only for that account, 48 hours from the email. The database holds it
// (checkout_offers, grant_checkout_offer: one per person per 30 days, whichever email it came from) and
// create-checkout-session applies it: the browser never asks for it. In Stripe it becomes a promotion code locked to
// that customer with one redemption, so Stripe itself refuses a second use. Pure: used by the functions and the tests.
export const CHECKOUT_OFFER = Object.freeze({
  id: "checkout15",
  coupon: "CHECKOUT15_FIRST_PAYMENT", // Stripe: 15% off, duration once, the three plan products (scripts/emails/checkout15Coupon.mjs)
  percentOff: 15,
  hours: 48,
  everyDays: 30,
});
// The personal 10% of the pricing-page emails (pricingEmails.js, owner 2026-12-23): the same table, the same one-use code,
// but for ANY plan, monthly or yearly (plan_id and billing "any", source "pricing").
export const PRICING_OFFER = Object.freeze({
  id: "pricing10",
  coupon: "PRICING10_FIRST_PAYMENT", // Stripe: 10% off, duration once, the three plan products (scripts/emails/checkout15Coupon.mjs --offer 10)
  percentOff: 10,
  hours: 48,
  everyDays: 30,
});
/** Which of the two a checkout_offers row is. */
export const offerOf = (row) => (row?.source === "pricing" ? PRICING_OFFER : CHECKOUT_OFFER);
// Stripe wants an open checkout to live at least 30 minutes: someone who clicks in the last minutes still gets their 15%.
const MIN_OPEN_S = 31 * 60;

/** The first payment in cents: 1800 → 1530. */
export const checkoutOfferPrice = (cents, offer = CHECKOUT_OFFER) => Math.round((cents * (100 - offer.percentOff)) / 100);

/** Does this checkout get this person's offer? offer: their checkout_offers row (or null). */
export function checkoutOfferApplies({ offer, plan, billing, at = Date.now(), siteDeal = false, paidBefore = null }) {
  if (!offer) return { apply: false, why: "no offer" };
  if (siteDeal) return { apply: false, why: "a site offer is on this checkout" };
  if (paidBefore !== false) return { apply: false, why: paidBefore ? "paid before" : "could not check earlier payments" };
  const fits = (want, got) => want === got || (offer.source === "pricing" && want === "any");
  if (!fits(offer.plan_id, plan) || !fits(offer.billing, billing)) return { apply: false, why: "another plan" };
  if (!(Date.parse(offer.expires_at) > at)) return { apply: false, why: "expired" };
  return { apply: true };
}

/** When a checkout with the offer closes (unix seconds): with the offer, at least 31 minutes and at most 23 hours from now. */
export function checkoutOfferExpiry(expiresAt, at = Date.now()) {
  const now = Math.floor(at / 1000);
  return Math.min(now + 23 * 3600, Math.max(now + MIN_OPEN_S, Math.floor(Date.parse(expiresAt) / 1000)));
}
