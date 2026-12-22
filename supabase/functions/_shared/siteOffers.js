// The site-wide offers, in one list: a personal offer (checkoutOffer.js) is never sent, and never applied, while one of
// these runs. A new site offer: add it here. Pure (website, edge functions and tests).
import { LAUNCH_DEAL } from "./launchDeal.js";
import { OFFER } from "./offer.js";
import { XMAS_DEAL } from "./xmasDeal.js";

export const SITE_OFFERS = Object.freeze([OFFER, LAUNCH_DEAL, XMAS_DEAL]);

/** The site offer running at this moment (its id), or null. */
export function siteOfferLive(at = Date.now(), offers = SITE_OFFERS) {
  return offers.find((o) => at >= Date.parse(o.startsAt) && at <= Date.parse(o.endsAt))?.id ?? null;
}
