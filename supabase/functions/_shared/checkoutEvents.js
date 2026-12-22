// Checkout and plan tracking (owner 2026-12-22, step 5), written by the server into the funnel event log
// (funnel_events). Every row carries a "ref" (the Stripe checkout session or subscription id): the unique index
// funnel_events_ref_once keeps one row per ref and event, so a Stripe retry never adds a second one.
// Never throws and never fails what it reports on: a lost tracking row must not stop a payment.
//   checkout_opened   create-checkout-session, when Stripe gave a checkout page (plan, interval, country, currency)
//   checkout_paid     stripe-webhook, checkout.session.completed and paid
//   checkout_expired  stripe-webhook, checkout.session.expired (left without paying; Stripe sends it after 24 h)
//   plan_cancelled    stripe-webhook, a subscription set to end (cancel at period end / cancel_at) or deleted outright

const COUNTRY = /^[A-Z]{2}$/;
export const cleanCountry = (v) => (typeof v === "string" && COUNTRY.test(v.trim().toUpperCase()) ? v.trim().toUpperCase() : null);
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ""));

/** The row for a checkout page Stripe just made. session: Stripe's reply; sold: { kind, plan, interval, pack }. */
// offer: the id of the personal 15% on it (checkout_offers), so "discount used" = this row's checkout paid.
export function checkoutOpenedRow({ userId, session, sold, country, source, deal, offer }) {
  if (!userId || !session?.id) return null;
  return {
    user_id: userId, event: "checkout_opened",
    props: strip({
      ref: session.id, kind: sold?.kind, plan: sold?.plan, interval: sold?.interval, pack: sold?.pack,
      currency: session.currency ? String(session.currency).toLowerCase() : null,
      amount: Number.isFinite(session.amount_total) ? session.amount_total : null,
      country: cleanCountry(country), source: typeof source === "string" ? source.slice(0, 80) : null, deal: deal ? true : null, offer,
    }),
  };
}

/** Whole months from a subscription's start to its end (or now), at least 1. */
export function monthsSubscribed(startUnix, endUnix) {
  if (!Number.isFinite(startUnix) || !Number.isFinite(endUnix) || endUnix <= startUnix) return 1;
  return Math.max(1, Math.ceil((endUnix - startUnix) / (30.44 * 86400)));
}

/**
 * The tracking row for one verified Stripe event, or null. userId: the account (already resolved);
 * planOf(priceId) → plan code (the webhook's PRICE_MAP). nowUnix: for "months subscribed" of a cancel.
 */
export function webhookFunnelRow({ type, obj, previous = {}, userId, planOf = () => null, nowUnix = Math.floor(Date.now() / 1000) }) {
  if (!userId || !obj) return null;
  const meta = obj.metadata ?? {};
  if (type === "checkout.session.completed" || type === "checkout.session.expired") {
    const paid = type === "checkout.session.completed";
    if (paid && !((obj.mode === "payment" && obj.payment_status === "paid") || (obj.mode === "subscription" && obj.status === "complete"))) return null;
    return {
      user_id: userId, event: paid ? "checkout_paid" : "checkout_expired",
      props: strip({
        ref: obj.id, kind: meta.kind ?? (obj.mode === "payment" ? "topup" : "subscription"), plan: meta.plan, interval: meta.interval, pack: meta.pack,
        currency: obj.currency ? String(obj.currency).toLowerCase() : null,
        amount: Number.isFinite(obj.amount_total) ? obj.amount_total : null,
        country: cleanCountry(obj.customer_details?.address?.country) ?? cleanCountry(meta.country),
      }),
    };
  }
  const cancelRow = (how) => {
    const item = obj.items?.data?.[0];
    const end = Number.isFinite(obj.canceled_at) ? obj.canceled_at : nowUnix;
    return {
      user_id: userId, event: "plan_cancelled",
      props: strip({
        ref: `${obj.id}:cancel`, how, plan: planOf(item?.price?.id) ?? null, interval: item?.price?.recurring?.interval ?? null,
        months_subscribed: monthsSubscribed(obj.start_date, end),
        ends_at: Number.isFinite(obj.cancel_at) ? new Date(obj.cancel_at * 1000).toISOString()
          : Number.isFinite(obj.current_period_end) ? new Date(obj.current_period_end * 1000).toISOString() : null,
      }),
    };
  };
  if (type === "customer.subscription.updated") {
    const nowEnds = obj.cancel_at_period_end === true || Number.isFinite(obj.cancel_at);
    const wasEnding = previous.cancel_at_period_end === true || Number.isFinite(previous.cancel_at);
    const changed = "cancel_at_period_end" in previous || "cancel_at" in previous;
    return nowEnds && changed && !wasEnding ? cancelRow("at_period_end") : null;
  }
  // deleted outright (no earlier "set to end"): the same ref, so a cancel already recorded is not counted twice
  if (type === "customer.subscription.deleted") return cancelRow("ended");
  return null;
}

/** Writes one row. A row that is already there (same ref) is fine; any other problem is only logged. */
export async function recordFunnelRow(admin, row, where = "tracking") {
  if (!row) return false;
  try {
    const { error } = await admin.from("funnel_events").insert(row);
    if (error && error.code !== "23505") console.error(`[${where}] funnel row ${row.event} not saved:`, error.message);
    return !error;
  } catch (e) {
    console.error(`[${where}] funnel row ${row?.event} not saved:`, e instanceof Error ? e.message : String(e));
    return false;
  }
}
