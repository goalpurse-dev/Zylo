// The one-time win-back of 25 Dec 2026 (owner, 2026-12-22): who gets it. People who opened checkout for a plan in the
// last 30 days, never paid, said yes to emails and haven't unsubscribed; one email each, for the last plan they opened.
// winbackAudience is pure (tested); loadWinback reads what it needs. Used by checkout-reminders (action winback_fill)
// and by the read-only count (scripts/emails/checkoutWinbackCount.mjs), so both always give the same people.
import { checkoutsThatCount, checkoutShown } from "./checkoutReminders.js";
import { checkEmailAddress } from "./emailRules.js";
import { consentOf, PAID_REASONS } from "./checkoutPeople.js";
import { CHECKOUT_OFFER } from "./checkoutOffer.js";

const DAY = 86400000;
export const WINBACK_DAYS = 30;

/**
 * → { opened, unpaid, yes, blocked: { reason: n }, people: [{ user_id, email, session }], unpaidPeople, yesPeople }.
 *   sessions: Stripe checkouts of the last 30 days      profiles: Map id → profiles row      sendAt: when it goes out (ms)
 *   paid, inSeries, hadOffer: Set of user ids           consent: Map id → { consentAt, lastUnsubscribeEvent }
 *   suppressed, opensAnything: Set of addresses         marketing: Map address → { n, last (ms) } marketing emails sent
 *   owners: Set of addresses that never count (the owner's own and test accounts)
 */
export function winbackAudience({ sessions, now, sendAt = now, profiles, paid = new Set(), inSeries = new Set(), hadOffer = new Set(), consent = new Map(), suppressed = new Set(), opensAnything = new Set(), marketing = new Map(), owners = new Set() }) {
  const out = { opened: 0, unpaid: 0, yes: 0, blocked: {}, people: [], unpaidPeople: [], yesPeople: [] };
  const block = (why) => { out.blocked[why] = (out.blocked[why] ?? 0) + 1; };
  const openedIds = new Set();
  const paidHere = new Set();
  for (const x of sessions) {
    const uid = x.metadata?.user_id || x.client_reference_id;
    if (!uid || x.livemode === false || x.created * 1000 < now - WINBACK_DAYS * DAY) continue;
    if (x.mode === "subscription") openedIds.add(uid);
    if (x.status === "complete") paidHere.add(uid);
  }
  const isOwner = (p) => owners.has(String(p?.email ?? "").trim().toLowerCase()) || /@tryzyvo\.com$/i.test(String(p?.email ?? "").trim());
  for (const uid of [...openedIds]) if (isOwner(profiles.get(uid))) openedIds.delete(uid);
  out.opened = openedIds.size;
  const seen = new Set();
  for (const [uid, { last }] of checkoutsThatCount(sessions, { startsAt: now - WINBACK_DAYS * DAY })) {
    if (!openedIds.has(uid)) continue;
    const p = profiles.get(uid);
    if (!p) continue; // the account is deleted
    if (paidHere.has(uid) || paid.has(uid) || String(p.plan_code ?? "free").toLowerCase().trim() !== "free" || p.stripe_subscription_id) continue;
    const person = { user_id: uid, email: String(p.email ?? "").trim().toLowerCase(), session: last };
    out.unpaid++; out.unpaidPeople.push(person);
    if (consentOf({ emailUpdates: p.email_updates, ...(consent.get(uid) ?? {}) }) !== "yes") continue;
    out.yes++; out.yesPeople.push(person);
    if (inSeries.has(uid)) { block("in_series"); continue; }
    if (hadOffer.has(uid)) { block("had_offer"); continue; }
    if (!checkEmailAddress(person.email).ok || seen.has(person.email)) { block("bad_address"); continue; }
    // the email gate's own rules (claim_email_send): it checks them again at the moment of sending
    if (suppressed.has(person.email)) { block("suppressed"); continue; }
    if (Date.parse(p.created_at) > sendAt - DAY) { block("signed_up_today"); continue; }
    const m = marketing.get(person.email);
    if (m && m.n >= 2 && !opensAnything.has(person.email)) { block("unengaged"); continue; }
    if (m && m.last > sendAt - DAY) { block("emailed_in_24h"); continue; }
    seen.add(person.email);
    out.people.push(person);
  }
  return out;
}

async function pages(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}
async function inChunks(list, size, build) {
  const parts = [];
  for (let i = 0; i < list.length; i += size) parts.push(list.slice(i, i + size));
  const out = [];
  for (let i = 0; i < parts.length; i += 6) for (const rows of await Promise.all(parts.slice(i, i + 6).map((c) => pages(() => build(c))))) out.push(...rows);
  return out;
}

/** Reads everything and picks. newTables false: before the migration is run (the offers table doesn't exist yet). */
export async function loadWinback(admin, sessions, { now = Date.now(), sendAt = now, owners = new Set(), newTables = true } = {}) {
  const ids = [...new Set(sessions.map((x) => x.metadata?.user_id || x.client_reference_id).filter(Boolean))];
  const since30 = new Date(now - CHECKOUT_OFFER.everyDays * DAY).toISOString();
  const [profileRows, grants, onboarding, unsub, series, offers] = await Promise.all([
    inChunks(ids, 100, (c) => admin.from("profiles").select("id, email, plan_code, email_updates, created_at, stripe_customer_id, stripe_subscription_id").in("id", c).order("id")),
    inChunks(ids, 100, (c) => admin.from("credit_grants").select("id, user_id").in("user_id", c).in("reason", PAID_REASONS).order("id")),
    inChunks(ids, 100, (c) => admin.from("user_onboarding").select("user_id, email_consent_at").in("user_id", c).not("email_consent_at", "is", null).order("user_id")),
    inChunks(ids, 100, (c) => admin.from("system_logs").select("user_id, event, created_at").eq("source", "email-unsubscribe").in("user_id", c).order("created_at")),
    inChunks(ids, 100, (c) => admin.from("checkout_reminders").select("id, user_id").in("user_id", c).gte("opened_at", since30).order("id")),
    newTables ? inChunks(ids, 100, (c) => admin.from("checkout_offers").select("id, user_id").in("user_id", c).gte("granted_at", since30).order("id")) : [],
  ]);
  const consent = new Map();
  for (const o of onboarding) consent.set(o.user_id, { consentAt: o.email_consent_at });
  for (const u of unsub) consent.set(u.user_id, { ...(consent.get(u.user_id) ?? {}), lastUnsubscribeEvent: u.event }); // oldest first: the last one stays
  const yes = profileRows.filter((p) => p.email_updates === true).map((p) => String(p.email ?? "").trim().toLowerCase()).filter(Boolean);
  const [suppressed, sent, opens] = await Promise.all([
    inChunks(yes, 100, (c) => admin.from("email_suppressions").select("email").in("email", c).order("email")),
    inChunks(yes, 100, (c) => admin.from("email_sends").select("id, email, sent_at").in("email", c).eq("category", "marketing").order("id")),
    inChunks(yes, 100, (c) => admin.from("email_events").select("id, email").in("email", c).eq("type", "email.opened").order("id")),
  ]);
  const marketing = new Map();
  for (const s of sent) { const m = marketing.get(s.email) ?? { n: 0, last: 0 }; m.n++; m.last = Math.max(m.last, Date.parse(s.sent_at)); marketing.set(s.email, m); }
  return winbackAudience({
    sessions, now, sendAt, owners, marketing, consent,
    profiles: new Map(profileRows.map((p) => [p.id, p])),
    paid: new Set(grants.map((g) => g.user_id)), inSeries: new Set(series.map((r) => r.user_id)), hadOffer: new Set(offers.map((r) => r.user_id)),
    suppressed: new Set(suppressed.map((r) => r.email)), opensAnything: new Set(opens.map((r) => r.email)),
  });
}

/** One row for fill_checkout_winback. price: { plan, billing, amount, currency } of the session's line item. */
export const winbackRow = (person, price) => ({
  user_id: person.user_id, email: person.email, plan_id: price.plan, billing: price.billing, amount: price.amount, currency: price.currency,
  shown_currency: checkoutShown(person.session).shown_currency, opened_at: new Date(person.session.created * 1000).toISOString(),
});
