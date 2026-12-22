// The Stripe coupon behind the personal 15% of the unfinished-checkout emails: 15% off, first payment only, the three
// plans only. Nobody can use it by itself: create-checkout-session makes a one-use code for one customer from it.
//   node scripts/emails/checkout15Coupon.mjs            shows whether it exists (changes nothing)
//   node scripts/emails/checkout15Coupon.mjs --create   creates it in the live Stripe account
//   node scripts/emails/checkout15Coupon.mjs --delete   undo: deletes it (payments already made keep their discount)
import { CHECKOUT_OFFER } from "../../supabase/functions/_shared/checkoutOffer.js";
import { PLAN_PRICE_IDS } from "../../supabase/functions/_shared/stripePlanPrices.js";
import { env } from "./localEnv.mjs";

async function stripe(method, path, body) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, { method, headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, body });
  return { ok: res.ok, data: await res.json() };
}
const show = (c) => console.log(`${c.id}: ${c.percent_off}% off, duration ${c.duration}, valid ${c.valid}, used ${c.times_redeemed} times`);

const found = await stripe("GET", `coupons/${CHECKOUT_OFFER.coupon}`);
if (process.argv.includes("--delete")) {
  if (!found.ok) console.log("There is no such coupon: nothing to delete.");
  else { const r = await stripe("DELETE", `coupons/${CHECKOUT_OFFER.coupon}`); console.log(r.ok ? "Deleted. No 15% email goes out without it." : `Stripe said no: ${r.data?.error?.message}`); }
} else if (found.ok) show(found.data);
else if (found.data?.error?.code !== "resource_missing") { console.error(`Stripe said no: ${found.data?.error?.message}`); process.exitCode = 1; }
else if (!process.argv.includes("--create")) console.log("The coupon does not exist yet. Create it with --create.");
else {
  const products = new Set();
  for (const id of Object.values(PLAN_PRICE_IDS).flatMap((p) => [p.monthly, p.yearly])) {
    const price = await stripe("GET", `prices/${id}`);
    if (!price.ok) throw new Error(`price ${id}: ${price.data?.error?.message}`);
    products.add(price.data.product);
  }
  const body = new URLSearchParams({ id: CHECKOUT_OFFER.coupon, name: "15% off your first payment", percent_off: String(CHECKOUT_OFFER.percentOff), duration: "once" });
  [...products].forEach((p, i) => body.set(`applies_to[products][${i}]`, p));
  const made = await stripe("POST", "coupons", body);
  if (!made.ok) { console.error(`Stripe said no: ${made.data?.error?.message}`); process.exitCode = 1; } else show(made.data);
}
