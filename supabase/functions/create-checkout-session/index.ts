// deno-lint-ignore-file no-explicit-any
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PLAN_PRICE_IDS, TOPUP_PRICE_IDS } from "../_shared/stripePlanPrices.js";
import { allowedAppUrl, appOriginFor, originOf, withCheckoutSessionId } from "../_shared/appOrigins.js";
import { LAUNCH_DEAL, launchDealCheckoutExpiry, launchDealFor } from "../_shared/launchDeal.js";
import { XMAS_DEAL, xmasDealCheckoutExpiry, xmasDealFor } from "../_shared/xmasDeal.js";
import { checkoutOfferApplies, checkoutOfferExpiry, offerOf } from "../_shared/checkoutOffer.js";
import { checkoutOpenedRow, cleanCountry, recordFunnelRow } from "../_shared/checkoutEvents.js";

/* ---------- CORS helpers ---------- */
function cors(req: Request) {
  const origin = req.headers.get("Origin") || "*";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers":
      req.headers.get("Access-Control-Request-Headers") ||
      "authorization, x-client-info, apikey, content-type",
    "content-type": "application/json",
    vary: "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors(req) });

/* ---------- ENV ---------- */
const STRIPE_SECRET = Deno.env.get("STRIPE_SECRET_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Optional extra origin Stripe may return to (besides tryzyvo.com and localhost).
const EXTRA_ORIGINS = [originOf(Deno.env.get("APP_ORIGIN") ?? "")].filter(Boolean) as string[];

/** The plan prices checkout sells: today's six (monthly + yearly). Legacy prices
 *  stay in PLAN_PRICE_MAP for existing subscribers and are not sold here. */
const PLAN_PRICES_ON_SALE = new Set(Object.values(PLAN_PRICE_IDS as Record<string, { monthly: string; yearly: string }>).flatMap((p) => [p.monthly, p.yearly]));
const TOPUP_PACKS: Record<string, string> = TOPUP_PRICE_IDS;

/** A subscription in one of these states already pays (or owes) for a plan: a second one would double-bill. */
const LIVE_SUBSCRIPTION = new Set(["active", "trialing", "past_due"]);

async function stripe(method: "GET" | "POST", path: string, body?: URLSearchParams) {
  const res = await fetch(`https://api.stripe.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${STRIPE_SECRET}`,
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body,
  });
  const data: any = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

/** Stripe's answer when the stored customer id no longer exists (deleted, or from test mode). */
function isMissingCustomer(data: any) {
  const err = data?.error;
  return err?.code === "resource_missing" && (err?.param === "customer" || /no such customer/i.test(String(err?.message ?? "")));
}

/** Which plan and billing a sold price is ("starter", "monthly"), or null. */
function planOfPrice(priceId: string) {
  for (const [plan, ids] of Object.entries(PLAN_PRICE_IDS as Record<string, { monthly: string; yearly: string }>)) {
    if (ids.monthly === priceId) return { plan, billing: "monthly" };
    if (ids.yearly === priceId) return { plan, billing: "yearly" };
  }
  return null;
}

/** Credit grants that only a payment makes (a plan bought or renewed, a top-up). */
const PAID_GRANT_REASONS = ["plan_renewal", "plan_upgrade", "subscription_create", "topup", "annual_monthly_topup", "offer_bonus"];

/**
 * Has this account ever paid Zyvo? Our grants first, then Stripe: a successful charge on the stored customer or on any
 * Stripe customer with the same email. true / false, or null when it couldn't be checked (then: no launch deal).
 */
async function paidBefore(sbAdmin: any, userId: string, email: string, customerId: string): Promise<boolean | null> {
  const { data: grants, error } = await sbAdmin.from("credit_grants").select("id").eq("user_id", userId).in("reason", PAID_GRANT_REASONS).limit(1);
  if (error) { console.error("[create-checkout-session] launch deal: grant check failed:", error.message); return null; }
  if ((grants ?? []).length) return true;
  const customers = new Set<string>(customerId ? [customerId] : []);
  if (email) {
    const found = await stripe("GET", `/v1/customers?email=${encodeURIComponent(email)}&limit=20`);
    if (!found.ok) { console.error("[create-checkout-session] launch deal: customer search failed:", found.data?.error?.message); return null; }
    for (const c of found.data?.data ?? []) if (c?.id) customers.add(c.id);
  }
  for (const id of customers) {
    const charges = await stripe("GET", `/v1/charges?customer=${encodeURIComponent(id)}&limit=100`);
    if (!charges.ok) {
      if (isMissingCustomer(charges.data)) continue;
      console.error("[create-checkout-session] launch deal: charge check failed:", charges.data?.error?.message);
      return null;
    }
    if ((charges.data?.data ?? []).some((ch: any) => ch?.paid && ch?.status === "succeeded" && Number(ch?.amount) > 0)) return true;
  }
  return false;
}

/* ---------- main ---------- */
export default {
  async fetch(req: Request) {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
    if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

    try {
      if (!STRIPE_SECRET) return json(req, { error: "Stripe key missing" }, 500);

      // Only these fields are read. A customer id, user id or email sent by the
      // browser is ignored: identity comes from the signed-in user alone.
      // (country and source are tracking only, owner 2026-12-22: the visitor's country as the site saw it, and the page
      // the checkout was started from; they decide nothing here.)
      const { type, priceId, pack, successUrl, cancelUrl, country, source } = await req.json().catch(() => ({}));

      const isSubscription = type === "subscription";
      const isTopup = type === "topup"; // one-time payment
      if (!isSubscription && !isTopup) return json(req, { error: "Missing required params" }, 400);

      let finalPriceId: string;
      if (isTopup) {
        finalPriceId = TOPUP_PACKS[pack];
        if (!finalPriceId) return json(req, { error: "Invalid pack" }, 400);
      } else {
        if (!PLAN_PRICES_ON_SALE.has(priceId)) return json(req, { error: "Invalid plan", code: "INVALID_PLAN" }, 400);
        finalPriceId = priceId;
      }

      // get current user from the Authorization header sent by your frontend
      const authHeader = req.headers.get("Authorization") || "";
      const sb = createClient(SUPABASE_URL, SUPABASE_ANON, {
        global: { headers: { Authorization: authHeader } },
      });
      const sbAdmin = createClient(SUPABASE_URL, SERVICE_ROLE);
      const { data: { user } } = await sb.auth.getUser();

      /* 🔒 Prevent checkout if not logged in */
      if (!user?.id) {
        return json(req, { error: "User must be logged in to purchase.", code: "NOT_SIGNED_IN" }, 401);
      }

      const { data: prof, error: profErr } = await sbAdmin
        .from("profiles")
        .select("email, stripe_customer_id, plan_code")
        .eq("id", user.id)
        .maybeSingle();
      if (profErr || !prof) {
        // No profile row = the webhook could not give this user what they pay for.
        console.error("[create-checkout-session] profile lookup failed:", user.id, profErr?.message ?? "no profile row");
        return json(req, { error: "Your account isn't ready yet. Please try again in a moment.", code: "PROFILE_UNAVAILABLE" }, 500);
      }

      const email = user.email ?? prof.email ?? "";
      let stripeCustomerId: string = prof.stripe_customer_id || "";
      let customerIsNew = false;

      /** A new Stripe customer for this user, saved on the profile. */
      const createCustomer = async () => {
        const customerBody = new URLSearchParams();
        if (email) customerBody.set("email", email);
        customerBody.set("metadata[supabase_user_id]", user.id);
        const created = await stripe("POST", "/v1/customers", customerBody);
        if (!created.ok) throw new Error(created.data?.error?.message || "could not create the Stripe customer");
        const { error: saveErr } = await sbAdmin
          .from("profiles")
          .update({ stripe_customer_id: created.data.id })
          .eq("id", user.id);
        if (saveErr) throw new Error(`could not save the Stripe customer: ${saveErr.message}`);
        stripeCustomerId = created.data.id;
        customerIsNew = true;
      };

      if (!stripeCustomerId) await createCustomer();

      // One subscription per user: someone who already has one changes it in the
      // billing portal. Asked from Stripe, not the profile, so it is never stale.
      if (isSubscription && !customerIsNew) {
        const subs = await stripe("GET", `/v1/subscriptions?customer=${encodeURIComponent(stripeCustomerId)}&limit=20`);
        if (subs.ok) {
          const live = (subs.data?.data ?? []).find((s: any) => LIVE_SUBSCRIPTION.has(s?.status));
          if (live) {
            return json(req, {
              error: "You already have an active subscription. You can change it in billing.",
              code: "ALREADY_SUBSCRIBED",
            }, 409);
          }
        } else if (isMissingCustomer(subs.data)) {
          console.warn("[create-checkout-session] stored customer is gone in Stripe, creating a new one:", stripeCustomerId, "user", user.id);
          await createCustomer();
        } else {
          // Not worth blocking a purchase over: the webhook copes with a second subscription.
          console.error("[create-checkout-session] subscription check failed:", subs.data?.error?.message);
        }
      }

      // Stripe may only send the customer back to our own site. Anything else
      // falls back to the standard pages on the caller's (or the main) origin.
      const appOrigin = appOriginFor(req.headers.get("Origin") || "", EXTRA_ORIGINS);
      const finalSuccessUrl = withCheckoutSessionId(allowedAppUrl(successUrl, EXTRA_ORIGINS) ?? `${appOrigin}/billing/success`);
      const finalCancelUrl = allowedAppUrl(cancelUrl, EXTRA_ORIGINS) ?? `${appOrigin}/billing/cancel`;

      // Build Checkout Session request
      const body = new URLSearchParams({
        success_url: finalSuccessUrl,
        cancel_url: finalCancelUrl,
        mode: isSubscription ? "subscription" : "payment",
        "line_items[0][price]": finalPriceId,
        "line_items[0][quantity]": "1",
        allow_promotion_codes: "true",
        // Automatic tax is off: not VAT-registered yet (turnover under the Finnish
        // EUR 20,000 limit), so no VAT is charged and checkout doesn't ask for an address.
        // Turn back on after VAT registration.
        // "automatic_tax[enabled]": "true",
        "customer_update[address]": "auto",
        customer: stripeCustomerId,
      });

      // Attach identity & helpful metadata for webhook fulfillment
      const userId = user.id;
      body.set("client_reference_id", userId);
      body.set("metadata[user_id]", userId);
      if (email) body.set("metadata[email]", email);
      // tag kind so webhook can branch
      body.set("metadata[kind]", isTopup ? "topup" : "subscription");

      // Also tag the created PaymentIntent (for mode=payment)
      if (!isSubscription) {
        body.set("payment_intent_data[metadata][user_id]", userId);
        if (email) body.set("payment_intent_data[metadata][email]", email);
        body.set("payment_intent_data[metadata][kind]", "topup");
      }

      if (isSubscription) {
        body.set("subscription_data[metadata][user_id]", userId);
        if (email) body.set("subscription_data[metadata][email]", email);
        body.set("subscription_data[metadata][kind]", "subscription");
      }

      // The In This Town launch deal (_shared/launchDeal.js): Starter monthly, never paid before, until Sunday 23:59
      // Finnish. Added by the server, never by the browser; Stripe allows a coupon or a code box, not both.
      const sold = isSubscription ? planOfPrice(finalPriceId) : null;
      // Tracking (owner 2026-12-22): what was opened, also on the session so the webhook's paid / expired rows carry it.
      const tracked = { kind: isTopup ? "topup" : "subscription", plan: sold?.plan, interval: sold?.billing, pack: isTopup ? String(pack) : undefined };
      const visitorCountry = cleanCountry(country);
      if (tracked.plan) body.set("metadata[plan]", tracked.plan);
      if (tracked.interval) body.set("metadata[interval]", tracked.interval);
      if (tracked.pack) body.set("metadata[pack]", tracked.pack);
      if (visitorCountry) body.set("metadata[country]", visitorCountry);
      let deal = false;
      if (sold && launchDealFor({ plan: sold.plan, billing: sold.billing, paidBefore: false }).apply) {
        const before = await paidBefore(sbAdmin, user.id, email, customerIsNew ? "" : stripeCustomerId);
        deal = launchDealFor({ plan: sold.plan, billing: sold.billing, paidBefore: before }).apply;
        if (!deal) console.log("[create-checkout-session] launch deal not applied:", user.id, before == null ? "check failed" : "paid before");
      }
      const withDeal = () => {
        body.delete("allow_promotion_codes");
        body.set("discounts[0][coupon]", LAUNCH_DEAL.coupon);
        body.set("expires_at", String(launchDealCheckoutExpiry()));
        body.set("metadata[deal]", LAUNCH_DEAL.id);
        body.set("subscription_data[metadata][deal]", LAUNCH_DEAL.id);
      };
      const withoutDeal = () => {
        body.set("allow_promotion_codes", "true");
        body.delete("discounts[0][coupon]");
        body.delete("discounts[0][promotion_code]");
        body.delete("metadata[offer]");
        body.delete("subscription_data[metadata][offer]");
        body.delete("expires_at");
        body.delete("metadata[deal]");
        body.delete("subscription_data[metadata][deal]");
      };
      if (deal) withDeal();

      // The Christmas deal (_shared/xmasDeal.js, owner 2026-12-16): Starter, Pro or Generative monthly, 20% off the first
      // month, for accounts without an active paid plan, until Thu 24 Dec 23:59 Finnish. A live Stripe subscription was
      // already turned away above (409), so "active plan" here = a paid plan_code without one. Added by the server only;
      // the checkout itself expires by the deadline, so nobody pays with it after 23:59.
      let xmas = false;
      if (sold && !deal) {
        const activePlan = String(prof.plan_code || "free").toLowerCase().trim() !== "free";
        const x = xmasDealFor({ plan: sold.plan, billing: sold.billing, activePlan });
        xmas = x.apply;
        if (!xmas && x.why === "has an active plan") console.log("[create-checkout-session] xmas deal not applied:", user.id, x.why);
      }
      const withXmas = () => {
        body.delete("allow_promotion_codes");
        body.set("discounts[0][coupon]", XMAS_DEAL.coupon);
        body.set("expires_at", String(xmasDealCheckoutExpiry()));
        body.set("metadata[deal]", XMAS_DEAL.id);
        body.set("subscription_data[metadata][deal]", XMAS_DEAL.id);
      };
      if (xmas) withXmas();

      // The personal 15% of the unfinished-checkout emails (_shared/checkoutOffer.js, owner 2026-12-22): this account, the
      // plan and interval of the email, inside its 48 hours, never paid before, and never together with a site deal or a
      // typed code. The pricing-page emails' 10% (owner 2026-12-23) is the same, but for any plan. As a promotion code locked to this Stripe customer with ONE redemption: Stripe refuses a second use.
      let offerId: string | null = null;
      if (sold && !deal && !xmas) {
        const { data: offers, error: offerErr } = await sbAdmin.from("checkout_offers").select("*").eq("user_id", user.id)
          .gt("expires_at", new Date().toISOString()).order("granted_at", { ascending: false }).limit(1);
        if (offerErr) console.error("[create-checkout-session] offer lookup failed, normal checkout:", offerErr.message);
        const offer = offers?.[0] ?? null;
        if (checkoutOfferApplies({ offer, plan: sold.plan, billing: sold.billing, paidBefore: false }).apply) {
          const before = await paidBefore(sbAdmin, user.id, email, customerIsNew ? "" : stripeCustomerId);
          const verdict = checkoutOfferApplies({ offer, plan: sold.plan, billing: sold.billing, paidBefore: before });
          let promo: string | null = verdict.apply && offer.stripe_customer === stripeCustomerId ? offer.stripe_promo : null;
          if (verdict.apply && !promo) {
            const made = await stripe("POST", "/v1/promotion_codes", new URLSearchParams({
              coupon: offerOf(offer).coupon, customer: stripeCustomerId, max_redemptions: "1",
              expires_at: String(Math.floor(Date.parse(offer.expires_at) / 1000) + 3600), // a checkout opened in the last minute may still be paid
              "metadata[offer]": offer.id, "metadata[user_id]": user.id,
            }));
            if (made.ok) {
              promo = made.data.id;
              const { error: keepErr } = await sbAdmin.from("checkout_offers").update({ stripe_promo: promo, stripe_customer: stripeCustomerId }).eq("id", offer.id);
              if (keepErr) console.error("[create-checkout-session] could not keep the promotion code:", keepErr.message);
            } else console.error("[create-checkout-session] personal offer's promotion code refused, normal checkout:", offerOf(offer).id, made.data?.error?.message, "user", user.id);
          }
          if (promo) {
            offerId = offer.id;
            body.delete("allow_promotion_codes");
            body.set("discounts[0][promotion_code]", promo);
            body.set("expires_at", String(checkoutOfferExpiry(offer.expires_at)));
            body.set("metadata[offer]", offer.id);
            body.set("subscription_data[metadata][offer]", offer.id);
          } else if (!verdict.apply) console.log("[create-checkout-session] personal offer not applied:", offerOf(offer).id, user.id, verdict.why);
        }
      }

      let session = await stripe("POST", "/v1/checkout/sessions", body);

      // "No such customer": the stored id is dead. Make a new customer and try once more.
      if (!session.ok && isMissingCustomer(session.data) && !customerIsNew) {
        console.warn("[create-checkout-session] stored customer is gone in Stripe, creating a new one:", stripeCustomerId, "user", user.id);
        await createCustomer();
        body.set("customer", stripeCustomerId);
        session = await stripe("POST", "/v1/checkout/sessions", body);
      }

      // Stripe turned the coupon down (it ended a moment ago, or was removed): the normal checkout, never no checkout.
      if (!session.ok && (deal || xmas || offerId) && /coupon|discount|promotion/i.test(`${session.data?.error?.message ?? ""} ${session.data?.error?.param ?? ""}`)) {
        console.warn("[create-checkout-session] launch deal coupon refused, normal checkout:", session.data?.error?.message, "user", user.id);
        deal = false;
        xmas = false;
        offerId = null;
        withoutDeal();
        session = await stripe("POST", "/v1/checkout/sessions", body);
      }

      if (!session.ok) {
        console.error("[create-checkout-session] Stripe refused the session:", session.status, JSON.stringify(session.data?.error ?? null), "user", user.id);
        return json(req, { error: session.data?.error?.message || "Stripe error", code: "STRIPE_ERROR" }, session.status);
      }

      // checkout opened (funnel_events, ref = the session id); never holds up or fails the checkout
      await recordFunnelRow(sbAdmin, checkoutOpenedRow({ userId: user.id, session: session.data, sold: tracked, country: visitorCountry, source, deal: deal || xmas, offer: offerId }), "create-checkout-session");
      return json(req, { url: session.data.url, deal: deal || xmas, offer: Boolean(offerId) });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[create-checkout-session] failed:", msg);
      return json(req, { error: `Failed to create session: ${msg}` }, 500);
    }
  },
};
