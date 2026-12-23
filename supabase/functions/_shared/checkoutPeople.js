// What the unfinished-checkout emails must know about a person RIGHT BEFORE an email goes out: does the account still
// exist, did they pay, did they say yes, no or unsubscribe. Used by checkout-reminders (the series) and campaign-sender
// (the win-back). admin: a service-role client. stripeGet(path): GET from Stripe → the JSON, or throws.
export const PAID_REASONS = Object.freeze(["plan_renewal", "plan_upgrade", "subscription_create", "topup", "annual_monthly_topup"]);
const LIVE = new Set(["active", "trialing", "past_due", "paid"]);

/**
 * "yes" (updates on), "unsubscribed" (used the unsubscribe link, or said yes once and it is off now: settings, a
 * bounce, a complaint) or "no" (never said yes). Unsubscribed people get nothing; "no" gets only plain reminders.
 */
export function consentOf({ emailUpdates, consentAt = null, lastUnsubscribeEvent = null }) {
  if (emailUpdates === true) return "yes";
  if (lastUnsubscribeEvent === "email_unsubscribed" || consentAt) return "unsubscribed";
  return "no";
}

const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };

/** GET from Stripe with a key; throws on any failure (the caller then sends nothing). */
export const stripeGetWith = (key, fetchFn = fetch) => async (path) => {
  const res = await fetchFn(`https://api.stripe.com/v1/${path}`, { headers: { Authorization: `Bearer ${key}` } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(`stripe: ${body?.error?.message ?? res.status}`), { code: body?.error?.code });
  return body;
};

/**
 * One person, read fresh → null when the account is gone, else { id, email, consent, planNow (a live plan), lastPaidAt
 * (ms or 0), everPaid }. Our own records first, then Stripe itself (a payment made a minute ago, a webhook that is late).
 */
export async function personNow(admin, stripeGet, userId) {
  const profile = must(await admin.from("profiles").select("id, email, plan_code, email_updates, stripe_customer_id, stripe_subscription_id, stripe_subscription_status").eq("id", userId).maybeSingle(), "profile");
  if (!profile) return null;
  const [grants, onboarding, unsub] = await Promise.all([
    admin.from("credit_grants").select("created_at").eq("user_id", userId).in("reason", PAID_REASONS).order("created_at", { ascending: false }).limit(1),
    admin.from("user_onboarding").select("email_consent_at").eq("user_id", userId).limit(1).maybeSingle(),
    admin.from("system_logs").select("event").eq("user_id", userId).eq("source", "email-unsubscribe").order("created_at", { ascending: false }).limit(1),
  ]);
  let lastPaidAt = Date.parse(must(grants, "grants")?.[0]?.created_at ?? "") || 0;
  let planNow = String(profile.plan_code ?? "free").toLowerCase().trim() !== "free" || (Boolean(profile.stripe_subscription_id) && LIVE.has(profile.stripe_subscription_status ?? "active"));
  if (profile.stripe_customer_id) {
    const c = encodeURIComponent(profile.stripe_customer_id);
    try {
      const [subs, charges] = await Promise.all([stripeGet(`subscriptions?customer=${c}&limit=10`), stripeGet(`charges?customer=${c}&limit=50`)]);
      if ((subs.data ?? []).some((s) => LIVE.has(s.status))) planNow = true;
      for (const ch of charges.data ?? []) if (ch.paid && ch.status === "succeeded" && ch.amount > 0) lastPaidAt = Math.max(lastPaidAt, ch.created * 1000);
    } catch (e) {
      if (e?.code !== "resource_missing") throw e; // a customer deleted in Stripe has paid nothing; anything else: don't send
    }
  }
  return {
    id: profile.id, email: String(profile.email ?? "").trim().toLowerCase(), planNow, lastPaidAt,
    everPaid: planNow || lastPaidAt > 0 || Boolean(profile.stripe_subscription_id),
    consent: consentOf({ emailUpdates: profile.email_updates, consentAt: must(onboarding, "consent")?.email_consent_at, lastUnsubscribeEvent: must(unsub, "unsubscribe log")?.[0]?.event }),
  };
}

/** Is this person in the checkout flow (in_checkout_flow in the database)? Can't tell = yes: the other flow waits. */
export async function inCheckoutFlow(admin, userId) {
  const { data, error } = await admin.rpc("in_checkout_flow", { p_user: userId });
  if (error) { console.error("[checkoutPeople] in_checkout_flow:", error.message); return true; }
  return data !== false;
}

/** Is the 15% coupon really there in Stripe, as promised? No 15% email goes out without it. */
export async function offerCouponReady(stripeGet, offer) {
  try {
    const c = await stripeGet(`coupons/${offer.coupon}`);
    return c.valid === true && c.percent_off === offer.percentOff && c.duration === "once";
  } catch (e) {
    console.error("[checkoutPeople] the 15% coupon could not be read:", e?.message ?? e);
    return false;
  }
}

/** The 15% for one person and plan, or null when they had one in the last 30 days (or the database didn't answer). */
export async function grantOffer(admin, { userId, source, sourceId, plan, billing }) {
  const { data, error } = await admin.rpc("grant_checkout_offer", { p_user: userId, p_source: source, p_source_id: sourceId, p_plan: plan, p_billing: billing });
  if (error) console.error("[checkoutPeople] grant_checkout_offer:", error.message);
  return data?.[0] ?? null;
}

/** The pricing emails' 10%, or null when they had any discount email in the last 30 days (or the database didn't answer). */
export async function grantPricingOffer(admin, userId, seriesId) {
  const { data, error } = await admin.rpc("grant_pricing_offer", { p_user: userId, p_series: seriesId });
  if (error) console.error("[checkoutPeople] grant_pricing_offer:", error.message);
  return data?.[0] ?? null;
}

/** THE shared check: a discount email from us in the last 30 days, whichever flow (had_discount_email in the database). Throws when it can't tell. */
export async function hadDiscountEmail(admin, userId) {
  const { data, error } = await admin.rpc("had_discount_email", { p_user: userId });
  if (error || typeof data !== "boolean") throw new Error(`had_discount_email: ${error?.message ?? "no answer"}`);
  return data;
}

/** The email didn't go out: they never saw the offer, so it doesn't count. */
export async function dropOffer(admin, offerId) {
  const { error } = await admin.from("checkout_offers").delete().eq("id", offerId).is("stripe_promo", null);
  if (error) console.error("[checkoutPeople] could not take back offer", offerId, error.message);
}
