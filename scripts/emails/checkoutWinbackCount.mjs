// READ ONLY: how many people the one-time win-back would reach right now. Prints numbers only, no addresses.
//   node scripts/emails/checkoutWinbackCount.mjs
import { createClient } from "@supabase/supabase-js";
import { loadWinback, WINBACK_DAYS } from "../../supabase/functions/_shared/checkoutWinback.js";
import { checkoutShown } from "../../supabase/functions/_shared/checkoutReminders.js";
import { stripeGetWith } from "../../supabase/functions/_shared/checkoutPeople.js";
import { env } from "./localEnv.mjs";

const admin = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const stripeGet = stripeGetWith(env.STRIPE_SECRET_KEY);
const now = Date.now();
const sessions = [];
for (let after = ""; ;) {
  const j = await stripeGet(`checkout/sessions?limit=100&created[gte]=${Math.floor(now / 1000) - WINBACK_DAYS * 86400}${after ? `&starting_after=${after}` : ""}`);
  sessions.push(...j.data);
  if (!j.has_more || !j.data.length) break;
  after = j.data.at(-1).id;
}
const probe = await admin.from("checkout_offers").select("id").limit(1);
// The server also leaves out the owner's accounts (ADMIN_EMAILS, CUTAWAY_TEST_USERS), which are not known here: up to a few fewer.
const { data: s } = await admin.from("checkout_reminder_settings").select("skip_emails").eq("id", 1).maybeSingle();
const owners = new Set([...(s?.skip_emails ?? []), ...(env.ADMIN_EMAILS ?? "").split(",")].map((e) => e.trim().toLowerCase()).filter(Boolean));
const a = await loadWinback(admin, sessions, { now, owners, newTables: !probe.error });
console.log(`Opened checkout for a plan in the last ${WINBACK_DAYS} days: ${a.opened}`);
console.log(`  and never paid: ${a.unpaid}`);
console.log(`  of them said yes to emails: ${a.yes}`);
console.log(`  left out: ${Object.entries(a.blocked).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`);
console.log(`  would get the email: ${a.people.length}`);

// Countries: stored with a checkout only since 22 Dec 2026, so also the currency checkout showed them.
const { data: rows } = await admin.from("funnel_events").select("user_id, props").eq("event", "checkout_opened").order("created_at", { ascending: false }).limit(1000);
const country = new Map((rows ?? []).filter((r) => r.props?.country).map((r) => [r.user_id, r.props.country]));
const top = (list) => { const m = {}; for (const k of list) m[k] = (m[k] ?? 0) + 1; return Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, n]) => `${k} ${n}`).join(", "); };
console.log(`  top currencies: ${top(a.people.map((p) => (checkoutShown(p.session).shown_currency ?? "?").toUpperCase()))}`);
console.log(`  countries known for ${a.people.filter((p) => country.has(p.user_id)).length}: ${top(a.people.filter((p) => country.has(p.user_id)).map((p) => country.get(p.user_id))) || "-"}`);
