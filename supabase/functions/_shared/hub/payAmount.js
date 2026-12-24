// What the hub's pay page may promise as "Pay today": the same order and the same rules as create-checkout-session
// (the Christmas deal, else this person's own one-time offer, else the plain price). Pure: used by hub-api and the tests.
import { launchDealFor } from "../launchDeal.js";
import { xmasDealFor, XMAS_DEAL } from "../xmasDeal.js";
import { checkoutOfferApplies, checkoutOfferPrice, offerOf } from "../checkoutOffer.js";

/**
 * { plan, cents (Stripe's monthly price), planCode, everPaid (true / false / null = couldn't be checked), offer }
 * -> { today, full, percentOff, why } in cents, or null when the amount can't be known for sure (then no number is shown)
 */
export function payToday({ plan, cents, planCode = "free", everPaid = null, offer = null, at = Date.now() }) {
  if (!(Number.isInteger(cents) && cents > 0)) return null;
  const full = { today: cents, full: cents, percentOff: 0, why: null };
  if (launchDealFor({ plan, billing: "monthly", paidBefore: false, at }).apply) return null; // an old deal with its own maths: never guessed
  const activePlan = String(planCode || "free").toLowerCase().trim() !== "free";
  if (xmasDealFor({ plan, billing: "monthly", activePlan, at }).apply) return { today: Math.round((cents * (100 - XMAS_DEAL.percentOff)) / 100), full: cents, percentOff: XMAS_DEAL.percentOff, why: "xmas" };
  if (offer && checkoutOfferApplies({ offer, plan, billing: "monthly", paidBefore: false, at }).apply) {
    if (everPaid === null) return null;
    if (everPaid === false) { const o = offerOf(offer); return { today: checkoutOfferPrice(cents, o), full: cents, percentOff: o.percentOff, why: o.id }; }
  }
  return full;
}

// Stripe shows a buyer their own currency when it can. In these countries that is the euro, the currency of our prices.
export const EURO_COUNTRIES = Object.freeze(["AD", "AT", "BE", "BG", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MC", "ME", "MT", "NL", "PT", "SI", "SK", "SM", "VA", "XK"]);
/** is the euro amount what this buyer's checkout shows? (unknown country = no: the page says it is shown at checkout) */
export const paysInEuro = (country) => EURO_COUNTRIES.includes(String(country ?? "").toUpperCase());
