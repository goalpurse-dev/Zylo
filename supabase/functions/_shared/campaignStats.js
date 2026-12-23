// The rules behind /admin/campaigns (owner, 2026-12-22): turns campaign_report() (the database's counts) and Stripe's own
// charges into the page's rows. Pure, tested in node (tests/campaignStats.test.mjs). No email addresses or user ids go out.
// "Not tracked" is always null here, never 0: a number is only shown when it could have been measured.

const DAY = 86400000;
// Names, subjects and audiences of what was sent before email_campaigns had those columns. A NEW campaign needs nothing
// here: its name comes from its id, its subject and audience from its own row.
const FACELESS = { subject: "you can make this without showing your face" };
const NICHE = { subject: "this niche is blowing up right now", audience: "Email updates on, active in the last 30 days or opened an email since October" };
const WARM = { subject: "quick question", audience: "Newest sign-ups with email updates on" };
const CHECKIN = { subject: "did you get to try it?", audience: "The most engaged people with email updates on" };
export const KNOWN = Object.freeze({
  welcome: { name: "Welcome", subject: "Your first video is waiting", audience: "Every new account" },
  checkout_1h: { name: "Checkout, 1 hour", subject: "Reminder, or \"payment didn't work\"", audience: "Opened a plan checkout and didn't pay" },
  checkout_24h: { name: "Checkout, 24 hours", subject: "What the plan gives, or a plain reminder", audience: "Still hasn't paid a day later" },
  checkout_72h: { name: "Checkout, 72 hours (15% off)", subject: "15% off the first payment", audience: "Still hasn't paid after 3 days, marketing emails on" },
  pricing_24h_a: { name: "Pricing, 24 hours: looked at the prices", subject: "Which plan fits …", audience: "10+ seconds on the pricing page or came back, didn't open checkout, never paid" },
  pricing_24h_b: { name: "Pricing, 24 hours: ran out of credits", subject: "You were … credits short", audience: "Ran out of credits making something, didn't open checkout, never paid" },
  pricing_4d_a: { name: "Pricing, 4 days: looked at the prices (10% off)", subject: "10% off your first payment", audience: "Looked at the prices, still hasn't opened checkout" },
  pricing_4d_b: { name: "Pricing, 4 days: ran out of credits (10% off)", subject: "10% off your first payment", audience: "Ran out of credits, still hasn't opened checkout" },
  scary_followup_1: { name: "Scary follow-up 1", subject: "Episode 2 of … is waiting", audience: "Made a free Scary Stories episode" },
  scary_followup_2: { name: "Scary follow-up 2", subject: "10% off to finish …", audience: "Made a free Scary Stories episode, hasn't paid" },
  scary_followup_3: { name: "Scary follow-up 3", subject: "Last chance: … is removed", audience: "Made a free Scary Stories episode, hasn't paid" },
  reminder_preview_unpaid: { name: "Sign-up reminder: preview made, not paid" },
  reminder_preview_not_made: { name: "Sign-up reminder: no preview yet" },
  reminder_bonus_day2: { name: "Sign-up reminder: bonus ends tomorrow" },
  checkout_winback1: { name: "Win-back, 25 December", subject: "[Plan]: 15% off your first month", audience: "Opened a checkout before and never paid" },
  long_form_launch: { name: "Long Form launch", subject: "Your next YouTube video, made for you 🎬", audience: "Everyone with email updates on" },
  long_form_ideas: { name: "Long Form ideas", subject: "5 YouTube videos you could make tonight", audience: "Everyone with email updates on" },
  long_form_feature: { name: "Long Form feature", audience: "The 200 most engaged people with email updates on" },
  warmup_day1: { name: "Warm-up, day 1", ...WARM }, warmup_day2: { name: "Warm-up, day 2", ...WARM }, warmup_day3: { name: "Warm-up, day 3", ...WARM },
  warmup_day4: { name: "Warm-up, day 4", ...FACELESS, audience: WARM.audience }, warmup_day5: { name: "Warm-up, day 5", ...FACELESS },
  warmup_day6: { name: "Warm-up, day 6", ...FACELESS }, warmup_day7: { name: "Warm-up, day 7", ...FACELESS },
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`checkin_day${n}`, { name: `Check-in, day ${n}`, ...CHECKIN }])),
  ...Object.fromEntries([1, 2, 3].map((n) => [`checkin_root${n}`, { name: `Check-in from the main domain, day ${n}`, subject: CHECKIN.subject, audience: "Email updates on, signed in during the last 48 hours" }])),
  ...Object.fromEntries([1, 2].map((n) => [`still_want_updates_${n}`, { name: `Still want updates? ${n}`, subject: "still want to hear from me?" }])),
  ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`blocky_niche${n}`, { name: `Blocky niche, day ${n}`, ...NICHE }])),
  town_early1: { name: "In This Town early access", subject: "i've been working on this for weeks", audience: "Real openers and people active in the last 30 days" },
  town_launch1: { name: "In This Town launch 1", subject: "in this town is live", audience: "Early-access replies first, then openers and active people" },
  town_launch2: { name: "In This Town launch 2", subject: "in this town is live", audience: "Email updates on, didn't get launch 1" },
  town_free1: { name: "In This Town free 1", subject: "you can try it free now", audience: "Openers, people who came back, and people never emailed before" },
  town_free2: { name: "In This Town free 2", subject: "your in this town video is waiting", audience: "4,000 people with email updates on, warmest first" },
  town_update1: { name: "In This Town update", subject: "in this town got a big update", audience: "Email updates on, warmest first" },
  scary1: { name: "Scary Stories", subject: "we just made something scary", audience: "Everyone eligible with email updates on, warmest first" },
  nw1: { name: "Nightmare Wheel", subject: "this one is going viral", audience: "Everyone with email updates on, warmest first" },
  spin1: { name: "Launch spin", subject: "We added a spin to your account", audience: "Accounts holding the gift spin, email updates on" },
  xmas1: { name: "Christmas gift", subject: "a little christmas gift from me", audience: "Email updates on, no active paid plan" },
});
const ALWAYS = ["welcome", "checkout_1h", "checkout_24h", "checkout_72h", "pricing_24h_a", "pricing_24h_b", "pricing_4d_a", "pricing_4d_b", "scary_followup_1", "scary_followup_2", "scary_followup_3"];
const VERSIONS = { reminder: "1 h: reminder", payment_failed: "1 h: payment didn't work", value: "24 h: what the plan gives", plain: "24 h: plain reminder", offer: "72 h: 15% off" };
const PLANS = { free: "Free", starter: "Starter", pro: "Pro", generative: "Generative" };
const BUTTONS = {
  checkout: "Continue to checkout", "/welcome/first-video": "Start your first video", "/workspace/image-generator": "Image generator", "/create/scary/…": "Open my episode",
  "/create": "Create page", "/create/short-form": "Create page", "/pricing": "Pricing", "/billing/continue": "Continue to checkout", "/": "Zyvo's home page", "/login": "Unknown (had to log in first)", "/signup": "Unknown (had to log in first)",
};

/** "town_update2" → "Town update 2" for a campaign nobody named. */
export const prettyName = (id) => KNOWN[id]?.name ?? String(id).replace(/[_-]+/g, " ").replace(/([a-z])(\d+)$/i, "$1 $2").trim().replace(/^./, (c) => c.toUpperCase());
export const pct = (n, base) => (n == null || !base ? null : Math.round((n / base) * 10000) / 100);

// ---------- money ----------
const ZERO_DECIMAL = new Set(["bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "vnd", "vuv", "xaf", "xof", "xpf"]);
const THREE_DECIMAL = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);
/** Stripe's smallest unit → a normal amount: 1800 eur → 18, 500 jpy → 500. */
export const major = (amount, currency) => amount / (ZERO_DECIMAL.has(currency) ? 1 : THREE_DECIMAL.has(currency) ? 1000 : 100);

/**
 * What one Stripe charge really brought in: after the discount, minus refunds, before Stripe's fee.
 *   eurCents  in euros, with STRIPE'S OWN conversion (the charge itself is in euros, or its balance entry is); null if neither
 *   paid      what the customer saw and paid, in their own currency, minus the refunded share
 */
export function moneyOf(charge) {
  if (!charge || charge.status !== "succeeded" || !(charge.amount > 0)) return null;
  const kept = Math.max(0, 1 - (charge.amount_refunded ?? 0) / charge.amount);
  const bt = charge.balance_transaction && typeof charge.balance_transaction === "object" ? charge.balance_transaction : null;
  const gross = charge.currency === "eur" ? charge.amount : bt?.currency === "eur" ? bt.amount : null;
  const p = charge.presentment_details;
  const currency = p?.presentment_currency ?? charge.currency;
  return { eurCents: gross == null ? null : Math.round(gross * kept), refunded: kept < 1, paid: { currency, amount: major(Math.round((p?.presentment_amount ?? charge.amount) * kept), currency) } };
}

/** One payment (credit_grants ref) read from Stripe → { ...moneyOf, discounted } | { skip: why }. Throws when it can't be read. */
export async function readPayment(stripeGet, ref) {
  let chargeId, discounted;
  if (ref.startsWith("in_")) {
    const inv = await stripeGet(`invoices/${encodeURIComponent(ref)}`);
    if (inv.billing_reason === "subscription_cycle") return { skip: "renewal" }; // it would have been charged without the email
    discounted = (inv.total_discount_amounts ?? []).some((d) => d.amount > 0);
    chargeId = inv.charge;
  } else {
    const cs = await stripeGet(`checkout/sessions/${encodeURIComponent(ref)}?expand[]=payment_intent`);
    discounted = (cs.total_details?.amount_discount ?? 0) > 0;
    const pi = cs.payment_intent;
    chargeId = pi?.latest_charge ?? pi?.charges?.data?.[0]?.id;
  }
  if (!chargeId) return { skip: "nothing charged" };
  const charge = await stripeGet(`charges/${encodeURIComponent(typeof chargeId === "string" ? chargeId : chargeId.id)}?expand[]=balance_transaction`);
  if (charge.livemode === false) return { skip: "test payment" };
  const m = moneyOf(charge);
  return m ? { ...m, discounted } : { skip: "nothing charged" };
}

/** Payments → one sum in euros and what was paid per currency (never added together). */
export function sumMoney(list) {
  const byCurrency = {};
  let eurCents = 0, unconverted = 0, unread = 0;
  for (const p of list) {
    if (!p.money) { unread++; continue; }
    if (p.money.eurCents == null) unconverted++; else eurCents += p.money.eurCents;
    const { currency, amount } = p.money.paid;
    byCurrency[currency] = Math.round(((byCurrency[currency] ?? 0) + amount) * 1000) / 1000;
  }
  return { eur: eurCents / 100, byCurrency: Object.entries(byCurrency).map(([currency, amount]) => ({ currency, amount })).sort((a, b) => b.amount - a.amount), payments: list.length, unconverted, unread };
}

// ---------- the rows ----------
function statusOf(id, grp, c, sent, lastSent, switches, now) {
  if (grp === "automatic") {
    const on = id === "welcome" ? switches?.welcome : id.startsWith("checkout_") ? switches?.checkout : id.startsWith("pricing_") ? switches?.pricing : id.startsWith("scary_followup") ? switches?.scary_followup : null;
    if (on != null) return on ? "On" : "Off";
    return lastSent && now - Date.parse(lastSent) < 7 * DAY ? "On" : "Quiet";
  }
  if (!c) return "Done";
  if (c.status === "stopped") return sent ? "Stopped early" : "Never sent";
  return { waiting: "Waiting for your go", approved: "Scheduled", sending: "Sending now", done: sent ? "Done" : "Never sent" }[c.status] ?? c.status;
}

/**
 * The whole page. report: campaign_report() for the period; money: Map ref → readPayment()'s answer, or null when Stripe
 * couldn't be read; allTime: no period picked (campaigns that never sent anything are listed only then).
 */
export function buildCampaigns({ report, money, now = Date.now(), allTime = false }) {
  const payments = (report.payments ?? []).filter((p) => !money.get(p.ref)?.skip).map((p) => ({ ...p, money: money.get(p.ref) ?? null }));
  const campaigns = new Map((report.campaigns ?? []).map((c) => [c.id, c]));
  const flows = new Map((report.flows ?? []).map((f) => [f.flow, f]));
  const ids = new Set([...flows.keys(), ...ALWAYS]);
  for (const c of campaigns.values()) if (allTime || ["waiting", "approved", "sending"].includes(c.status)) ids.add(c.id);

  const rows = [], neverSent = [];
  for (const id of ids) {
    const f = flows.get(id), c = campaigns.get(id), sent = f?.sent ?? 0;
    const grp = f?.grp ?? (c ? "one_time" : "automatic");
    const status = statusOf(id, grp, c, sent, f?.last_sent, report.switches, now);
    if (status === "Never sent") { neverSent.push(prettyName(id)); continue; }
    const mine = payments.filter((p) => p.flow === id && p.in_period);
    const tracked = (f?.click_base ?? 0) > 0, seen = (f?.event_base ?? 0) > 0;
    const m = sumMoney(mine), people = (list) => new Set(list.map((p) => p.mail)).size;
    const splits = (report.splits ?? []).filter((s) => s.flow === id);
    const split = (dim, label, of) => splits.filter((s) => s.dim === dim).map((s) => {
      const paid = mine.filter((p) => (of(p) ?? "") === s.key);
      return { label: label(s.key), sent: s.sent, clicked: tracked ? s.clicked : null, cameBack: tracked ? s.came_back : null, paid: tracked ? people(paid) : null, eur: tracked ? sumMoney(paid).eur : null };
    }).sort((a, b) => (b.sent ?? b.clicked) - (a.sent ?? a.clicked) || a.label.localeCompare(b.label));
    rows.push({
      id, name: prettyName(id), group: grp, status, stopReason: status === "Stopped early" ? c?.stop_reason ?? null : null,
      date: f?.first_sent ?? c?.starts_at ?? null, lastSent: f?.last_sent ?? null, sent,
      base: { opens: f?.open_base ?? 0, events: f?.event_base ?? 0, clicks: f?.click_base ?? 0 },
      opened: (f?.open_base ?? 0) > 0 ? f.opened : null,
      clicked: tracked ? f.clicked : null, paid: tracked ? people(mine) : null, eur: tracked ? m.eur : null, money: tracked ? m : null,
      discounts: tracked ? mine.filter((p) => p.money?.discounted).length : null,
      cameBack: tracked ? f.came_back : null, fullVideo: tracked ? f.full_video : null,
      unsubscribed: sent ? f.unsubscribed : null, bounced: seen ? f.bounced : null, complained: seen ? f.complained : null,
      per100: tracked && !m.unread ? Math.round((m.eur / f.click_base) * 10000) / 100 : null,
      subject: c?.subject ?? KNOWN[id]?.subject ?? null, audience: c?.audience ?? KNOWN[id]?.audience ?? null,
      plans: split("plan", (k) => PLANS[k] ?? k, (p) => p.plan), countries: split("country", (k) => k, (p) => p.country),
      versions: split("version", (k) => VERSIONS[k] ?? k, (p) => p.variant), buttons: mergeByLabel(split("button", (k) => BUTTONS[k] ?? (k || "Unknown"), (p) => p.button)),
      payments: mine.map((p) => ({ at: p.at, button: BUTTONS[p.button] ?? p.button, eur: p.money?.eurCents == null ? null : p.money.eurCents / 100, paid: p.money?.paid ?? null, discounted: p.money?.discounted ?? null, refunded: p.money?.refunded ?? null })),
    });
  }
  rows.sort((a, b) => (a.group === b.group ? (a.group === "automatic" ? order(a.id) - order(b.id) : String(b.date).localeCompare(String(a.date))) : a.group === "automatic" ? -1 : 1));
  const since = (days) => sumMoney(payments.filter((p) => now - Date.parse(p.at) <= days * DAY));
  const best = rows.filter((r) => r.per100 > 0).sort((a, b) => b.per100 - a.per100)[0];
  return {
    rows, neverSent: neverSent.sort(), last7: since(7), last30: since(30), total: sumMoney(payments),
    best: best ? { name: best.name, per100: best.per100, eur: best.eur, of: best.base.clicks } : null,
    comparable: rows.filter((r) => r.per100 != null).length,
  };
}
const order = (id) => { const i = ALWAYS.indexOf(id); return i < 0 ? 99 : i; };
function mergeByLabel(list) {
  const out = new Map();
  for (const x of list) {
    const o = out.get(x.label);
    if (!o) out.set(x.label, { ...x }); else for (const k of ["clicked", "paid", "eur"]) if (x[k] != null) o[k] = (o[k] ?? 0) + x[k];
  }
  return [...out.values()];
}

// ---------- the download ----------
const cell = (v) => {
  let s = v == null ? "not tracked" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // a sheet must never run a name as a formula
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** The table as CSV for Google Sheets. Counts and percentages in their own columns; no email addresses anywhere. */
export function campaignsCsv(rows) {
  const head = ["Campaign", "Type", "Date", "Status", "Subject", "Sent", "Opened (unreliable)", "Opened %", "Clicked", "Clicked %", "Paid", "Paid %", "Money EUR", "Paid in", "Money per 100 sent EUR", "Discounts used", "Came back", "Came back %", "Unsubscribed", "Unsubscribed %", "Bounced", "Bounced %", "Spam complaints", "Spam complaints %"];
  const body = rows.map((r) => [
    r.name, r.group === "automatic" ? "automatic" : "one-time", String(r.date ?? "").slice(0, 10), r.status, r.subject ?? "", r.sent,
    r.opened, pct(r.opened, r.base.opens), r.clicked, pct(r.clicked, r.base.clicks), r.paid, pct(r.paid, r.base.clicks), r.eur,
    r.money ? r.money.byCurrency.map((m) => `${m.amount} ${m.currency.toUpperCase()}`).join(" + ") : null, r.per100, r.discounts, r.cameBack, pct(r.cameBack, r.base.clicks),
    r.unsubscribed, pct(r.unsubscribed, r.sent), r.bounced, pct(r.bounced, r.base.events), r.complained, pct(r.complained, r.base.events),
  ].map((v, i) => (i > 5 && !r.sent ? "" : v))); // nothing sent yet: empty, not "not tracked"
  return "\ufeff" + [head, ...body].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}
