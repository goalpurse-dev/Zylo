// deno-lint-ignore-file no-explicit-any
// checkout-reminders/index.ts — the unfinished-checkout emails (_shared/checkoutReminders.js has the rules and texts).
//
// Called with the x-ops-secret header (vault ops_health_secret):
//   { action: "tick" }   the cron job checkout-reminders, every 10 minutes and only while the switch is on: reads the last
//                        8 days of Stripe checkouts, starts a series for each new one opened after the switch went on,
//                        stops the ones who paid or unsubscribed, sends what is due (small numbers: per tick and a day)
//   { action: "winback_fill" }   25 Dec 2026, half an hour before the win-back: writes its list (campaign-sender sends it)
//   { action: "dry" }    what a tick would do right now: sends nothing, whatever the switch says
//   { action: "test" }   one proof copy of every version to the owner (the first ADMIN_EMAILS address, never another one)
// The owner (ADMIN_EMAILS, signed in) from /admin/checkout-reminders: "stats", "dry", "test" and
//   { action: "switch", on }   turns the emails on or off; every "on" counts only checkouts opened from that moment
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkEmailAddress, REPLY_TO } from "../_shared/emailRules.js";
import { claimEmail, FINAL_REASONS, releaseEmail, sendClaimedEmailWithId } from "../_shared/userEmail.ts";
import { checkoutEmail, checkoutShown, checkoutsThatCount, nextAction, planOfPrice, reminderStats, sampleCheckoutEmails, SERIES_EVERY_DAYS, STEP_LABELS, STOP_LABELS, versionFor } from "../_shared/checkoutReminders.js";
import { CHECKOUT_OFFER } from "../_shared/checkoutOffer.js";
import { consentOf, dropOffer, grantOffer, offerCouponReady, PAID_REASONS, personNow, stripeGetWith } from "../_shared/checkoutPeople.js";
import { loadWinback, WINBACK_DAYS, winbackRow } from "../_shared/checkoutWinback.js";
import { siteOfferLive } from "../_shared/siteOffers.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const STRIPE = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const stripeGet = stripeGetWith(STRIPE);
const DAY = 86400000;
const LOOKBACK_DAYS = 8;
const json = (body: unknown, status = 200, req?: Request) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...(req ? cors(req) : {}) } });
const emails = (name: string) => (Deno.env.get(name) ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const OWNERS = new Set([...emails("ADMIN_EMAILS"), ...emails("CUTAWAY_TEST_USERS")]);

function cors(req: Request) {
  return {
    "access-control-allow-origin": req.headers.get("Origin") || "*",
    "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    vary: "Origin",
  };
}

async function rows(q: any): Promise<any[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}
async function byIds(ids: string[], q: (chunk: string[]) => any): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += 100) out.push(...(await rows(q(ids.slice(i, i + 100)))));
  return out;
}

async function settings() {
  const { data, error } = await admin.from("checkout_reminder_settings").select("*").eq("id", 1).maybeSingle();
  if (error) throw new Error(`settings: ${error.message}`);
  return data ?? { on: false, starts_at: null, daily_cap: 250, per_tick: 10, skip_emails: [] };
}

/** Every live checkout session since then (newest first). */
async function stripeSessions(sinceMs: number): Promise<any[]> {
  if (!STRIPE) throw new Error("STRIPE_SECRET_KEY missing");
  const out: any[] = [];
  let after = "";
  for (let page = 0; page < 60; page++) {
    const q = new URLSearchParams({ limit: "100", "created[gte]": String(Math.floor(sinceMs / 1000)) });
    if (after) q.set("starting_after", after);
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions?${q}`, { headers: { Authorization: `Bearer ${STRIPE}` } });
    const j: any = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`stripe: ${j?.error?.message ?? res.status}`);
    out.push(...(j.data ?? []));
    if (!j.has_more || !j.data?.length) break;
    after = j.data[j.data.length - 1].id;
  }
  return out.filter((s) => s.livemode);
}

/** The checkout's plan: the session's line item price, read with one call per session. */
async function sessionPrice(id: string): Promise<{ priceId: string | null; amount: number; currency: string }> {
  const li = (await stripeGet(`checkout/sessions/${id}/line_items?limit=1`))?.data?.[0];
  return { priceId: li?.price?.id ?? null, amount: Number(li?.price?.unit_amount ?? li?.amount_subtotal ?? 0), currency: li?.price?.currency ?? "eur" };
}

/** Consent of many people at once (personNow reads it again for one person right before their email). */
async function consentFor(profiles: Map<string, any>): Promise<Map<string, string>> {
  const ids = [...profiles.keys()];
  const [onb, logs] = await Promise.all([
    byIds(ids, (c) => admin.from("user_onboarding").select("user_id, email_consent_at").in("user_id", c)),
    byIds(ids, (c) => admin.from("system_logs").select("user_id, event, created_at").eq("source", "email-unsubscribe").in("user_id", c).order("created_at", { ascending: true })),
  ]);
  const at = new Map(onb.map((o) => [o.user_id, o.email_consent_at])), last = new Map(logs.map((l) => [l.user_id, l.event]));
  return new Map(ids.map((id) => [id, consentOf({ emailUpdates: profiles.get(id).email_updates, consentAt: at.get(id), lastUnsubscribeEvent: last.get(id) })]));
}

/**
 * 1. new series for checkouts opened after starts_at (one per person per 30 days)  2. paid or unsubscribed: stop
 * 3. what to send now. Returns everything the tick or the dry run needs.
 */
async function plan(s: any, now: number) {
  const startsAt = s.starts_at ? Date.parse(s.starts_at) : NaN;
  const sessions = await stripeSessions(Math.max(now - LOOKBACK_DAYS * DAY, Number.isFinite(startsAt) ? startsAt - DAY : 0));
  const skip = new Set([...OWNERS, ...(s.skip_emails ?? []).map((e: string) => String(e).toLowerCase())]);

  // their payments, and the start of their latest series (a new one: 30 days after it at the earliest)
  const paidAt = new Map<string, number>();
  for (const x of sessions) {
    const uid = x.metadata?.user_id || x.client_reference_id, at = x.created * 1000;
    if (uid && x.status === "complete" && (!paidAt.has(uid) || at > paidAt.get(uid)!)) paidAt.set(uid, at);
  }
  const uids = [...checkoutsThatCount(sessions, { startsAt }).keys()];
  const earlier = await byIds(uids, (c) => admin.from("checkout_reminders").select("id, user_id, opened_at").in("user_id", c).gte("opened_at", new Date(now - (SERIES_EVERY_DAYS + LOOKBACK_DAYS) * DAY).toISOString()).order("opened_at", { ascending: true }));
  const previous = new Map(earlier.map((r) => [r.user_id, Date.parse(r.opened_at)]));
  const fresh = [...checkoutsThatCount(sessions, { startsAt, previous }).entries()];
  const latest = checkoutsThatCount(sessions, { startsAt }); // the running ones: their newest visit

  const existing = await rows(admin.from("checkout_reminders").select("*").is("paid_at", null).gte("opened_at", new Date(now - 14 * DAY).toISOString()).order("opened_at", { ascending: false }).limit(1000));

  // profiles of everyone we may write about or to
  const ids = [...new Set([...fresh.map(([uid]) => uid), ...existing.map((r) => r.user_id)])];
  const profiles = new Map((await byIds(ids, (c) => admin.from("profiles").select("id, email, plan_code, email_updates").in("id", c))).map((p) => [p.id, p]));
  const consent = await consentFor(profiles);
  const grants = await byIds(ids, (c) => admin.from("credit_grants").select("user_id, created_at").in("user_id", c).in("reason", PAID_REASONS).gte("created_at", new Date(now - 30 * DAY).toISOString()));
  for (const g of grants) { const t = Date.parse(g.created_at); if (!paidAt.has(g.user_id) || t > paidAt.get(g.user_id)!) paidAt.set(g.user_id, t); }

  const creates: any[] = [];
  for (const [uid, p] of fresh) {
    const prof = profiles.get(uid);
    const price = await sessionPrice(p.last.id);
    const sold = price.priceId ? planOfPrice(price.priceId) : null;
    if (!sold) continue; // a legacy price: not one we sell now
    if (!prof) continue; // the account is deleted
    const address = checkEmailAddress(prof.email ?? "");
    const openedAt = p.first.created * 1000;
    const stop = !address.ok ? "no_email" : skip.has(address.email) || address.email.endsWith("@tryzyvo.com") ? "owner"
      : (paidAt.get(uid) ?? 0) >= openedAt || String(prof?.plan_code ?? "free").toLowerCase() !== "free" ? "paid"
      : consent.get(uid) === "unsubscribed" ? "unsubscribed" : null;
    creates.push({
      user_id: uid, email: address.email || "-", first_session_id: p.first.id, last_session_id: p.last.id,
      plan_id: sold.plan, billing: sold.billing, price_id: price.priceId, amount: price.amount, currency: price.currency,
      ...checkoutShown(p.last), deal: Boolean(p.last.metadata?.deal), source: /welcome\/first-video/.test(p.last.cancel_url ?? "") ? "onboarding" : /long-form/.test(p.last.cancel_url ?? "") ? "long_form" : "pricing_or_paywall",
      opened_at: new Date(openedAt).toISOString(), last_opened_at: new Date(p.last.created * 1000).toISOString(),
      ...(stop ? { stopped_at: new Date(now).toISOString(), stop_reason: stop, ...(stop === "paid" ? { paid_at: new Date(paidAt.get(uid) ?? now).toISOString() } : {}) } : {}),
    });
  }

  // the running ones: a newer visit to checkout moves "left"; paid, a plan, unsubscribed → stop
  const updates: any[] = [];
  for (const r of existing) {
    const prof = profiles.get(r.user_id);
    const p = latest.get(r.user_id);
    const patch: any = {};
    // a newer visit to checkout: the emails follow the plan they opened last
    if (!r.stopped_at && p && p.last.created * 1000 > Date.parse(r.last_opened_at)) {
      const price = await sessionPrice(p.last.id);
      const sold = price.priceId ? planOfPrice(price.priceId) : null;
      if (sold) Object.assign(patch, { last_opened_at: new Date(p.last.created * 1000).toISOString(), last_session_id: p.last.id, plan_id: sold.plan, billing: sold.billing, price_id: price.priceId, amount: price.amount, currency: price.currency, ...checkoutShown(p.last) });
    }
    const paid = paidAt.get(r.user_id);
    if (!r.paid_at && ((paid && paid >= Date.parse(r.opened_at)) || String(prof?.plan_code ?? "free").toLowerCase() !== "free")) {
      patch.paid_at = new Date(paid ?? now).toISOString();
      if (!r.stopped_at) { patch.stopped_at = new Date(now).toISOString(); patch.stop_reason = "paid"; }
    } else if (!r.stopped_at && consent.get(r.user_id) === "unsubscribed") { patch.stopped_at = new Date(now).toISOString(); patch.stop_reason = "unsubscribed"; }
    if (Object.keys(patch).length) updates.push({ id: r.id, patch });
  }
  return { creates, updates, existing };
}

async function tick(dry: boolean) {
  const s = await settings();
  const now = Date.now();
  if (!dry && !s.on) return { skipped: "switched off" };
  if (!dry && !s.starts_at) return { skipped: "never switched on: no starting time yet" };
  // a dry run before the first "on": as if it had been switched on 3 days ago (nothing is written or sent)
  const { creates, updates, existing } = await plan(s.starts_at ? s : { ...s, starts_at: new Date(now - 3 * DAY).toISOString() }, now);
  const newByReason: Record<string, number> = {};
  for (const c of creates) newByReason[c.stop_reason ?? "will_get_emails"] = (newByReason[c.stop_reason ?? "will_get_emails"] ?? 0) + 1;
  const result: any = { created: creates.length, newByReason, stopped: updates.filter((u) => u.patch.stop_reason).length, due: [], sent: 0, skipped: 0, waiting: 0, errors: [] as string[] };
  if (!dry) {
    for (const c of creates) await rows(admin.from("checkout_reminders").insert(c).select("id")); // the database drops a second series within 30 days
    for (const u of updates) await rows(admin.from("checkout_reminders").update({ ...u.patch, updated_at: new Date().toISOString() }).eq("id", u.id).select("id"));
  }

  // what is due: running sequences, oldest first, within the per-tick and the 24-hour caps
  const running = dry
    ? [...existing.map((r) => ({ ...r, ...(updates.find((u) => u.id === r.id)?.patch ?? {}) })), ...creates.map((c, i) => ({ ...c, id: `new-${i}` }))].filter((r) => !r.stopped_at)
    : await rows(admin.from("checkout_reminders").select("*").is("stopped_at", null).order("opened_at", { ascending: true }).limit(500));
  const sends = await byIds(running.map((r) => r.id).filter((id) => !String(id).startsWith("new-")), (c) => admin.from("checkout_reminder_sends").select("*").in("reminder_id", c));
  const { count: last24 } = await admin.from("checkout_reminder_sends").select("reminder_id", { count: "exact", head: true }).not("resend_id", "is", null).gte("sent_at", new Date(now - DAY).toISOString());
  let room = Math.max(0, Math.min(Number(s.per_tick) || 0, (Number(s.daily_cap) || 0) - (last24 ?? 0)));

  let tries = room * 3; // a tick stays short whatever happens
  for (const r of running) {
    const mine = sends.filter((x) => x.reminder_id === r.id).map((x) => ({ step: x.step, sentAt: x.sent_at, skipped: Boolean(x.skipped) }));
    const next = nextAction({ openedAt: r.opened_at, lastOpenedAt: r.last_opened_at, stopped: Boolean(r.stopped_at) }, mine, now);
    if (next.wait) { result.waiting++; continue; }
    if (next.done) { if (!dry) await admin.from("checkout_reminders").update({ stopped_at: new Date().toISOString(), stop_reason: "done", updated_at: new Date().toISOString() }).eq("id", r.id); continue; }
    if (next.skip) { result.skipped++; if (!dry) await admin.from("checkout_reminder_sends").insert({ reminder_id: r.id, step: next.skip, skipped: next.why }); continue; }
    result.due.push({ step: next.send, plan: r.plan_id, source: r.source });
    if (dry || room <= 0 || tries <= 0) continue;
    if (next.send === 3 && siteOfferLive()) { result.waiting++; continue; } // no 15% while a bigger offer runs
    tries--;
    let outcome = "later";
    try { outcome = await sendStep(r, next.send!); } catch (e) { outcome = `not sent, tried again later: ${e instanceof Error ? e.message : e}`; }
    if (outcome === "sent") { result.sent++; room--; } else if (outcome.startsWith("skipped")) result.skipped++; else if (outcome === "later") result.waiting++; else result.errors.push(outcome);
  }
  return result;
}

const stop = (id: string, reason: string, extra: any = {}) => {
  const at = new Date().toISOString();
  return rows(admin.from("checkout_reminders").update({ stopped_at: at, stop_reason: reason, updated_at: at, ...extra }).eq("id", id).select("id"));
};
const skipStep = (id: string, step: number, why: string) => rows(admin.from("checkout_reminder_sends").insert({ reminder_id: id, step, skipped: why }).select("step"));

/** One email of one series: the person read fresh (paid? unsubscribed? deleted?), the version, the gate, Resend, the bookkeeping. */
async function sendStep(r: any, step: number): Promise<string> {
  const person = await personNow(admin, stripeGet, r.user_id); // throws when anything can't be read: nothing is sent, a later tick tries again
  if (!person) { await stop(r.id, "account_deleted"); return "stopped: account deleted"; }
  if (person.planNow || person.lastPaidAt >= Date.parse(r.opened_at)) { await stop(r.id, "paid", { paid_at: new Date(person.lastPaidAt >= Date.parse(r.opened_at) ? person.lastPaidAt : Date.now()).toISOString() }); return "stopped: paid"; }
  if (person.consent === "unsubscribed") { await stop(r.id, "unsubscribed"); return "stopped: unsubscribed"; }
  const address = checkEmailAddress(person.email);
  if (!address.ok) { await stop(r.id, "no_email"); return "stopped: no usable address"; }

  let paymentFailed = false, hadOffer = false;
  if (step === 1) paymentFailed = (await rows(admin.from("funnel_events").select("id").eq("user_id", r.user_id).eq("event", "checkout_exit_answer").eq("props->>answer", "payment_failed").gte("created_at", r.opened_at).limit(1))).length > 0;
  if (step === 3) hadOffer = (await rows(admin.from("checkout_offers").select("id").eq("user_id", r.user_id).gte("granted_at", new Date(Date.now() - CHECKOUT_OFFER.everyDays * DAY).toISOString()).limit(1))).length > 0;
  const v: any = versionFor(step, { consent: person.consent as "yes" | "no", paymentFailed, everPaid: person.everPaid, hadOffer, siteOffer: siteOfferLive() });
  if (v.skip) { await skipStep(r.id, step, v.skip); return `skipped: ${v.skip}`; }
  if (v.wait) return "later";
  if (v.version === "offer" && !(await offerCouponReady(stripeGet, CHECKOUT_OFFER))) return "the 15% coupon is not in Stripe: no offer email sent";

  const claim: any = await claimEmail(admin, address.email, `checkout_reminder_${r.id}_${step}`, v.category);
  if (!claim.ok) {
    if (!FINAL_REASONS.has(claim.reason)) return "later"; // a daily limit, or the gate is down: a later tick tries again
    if (["already_sent", "unengaged", "no_consent"].includes(claim.reason)) { await skipStep(r.id, step, claim.reason); return `skipped: ${claim.reason}`; }
    await stop(r.id, "gate", { gate_reason: claim.reason });
    return `stopped: gate ${claim.reason}`;
  }
  let offer: any = null;
  if (v.version === "offer") {
    offer = await grantOffer(admin, { userId: r.user_id, source: "series", sourceId: r.id, plan: r.plan_id, billing: r.billing });
    if (!offer) { await releaseEmail(admin, claim.id); return "later"; } // had one a moment ago (skipped next time), or the database didn't answer
  }
  const mail = checkoutEmail(v.version, { id: r.id, plan: r.plan_id, billing: r.billing, amount: r.amount, currency: r.currency, shownCurrency: r.shown_currency, paypal: r.paypal === true, expiresAt: offer?.expires_at });
  const resendId = await sendClaimedEmailWithId(admin, {
    claimId: claim.id, to: address.email, userId: r.user_id, from: mail.from, replyTo: REPLY_TO.founder,
    subject: mail.subject, why: mail.why, render: mail.render,
    tags: [{ name: "kind", value: `checkout_reminder_${step}` }, { name: "campaign", value: `checkout_${v.version}` }],
  });
  if (resendId === null) { if (offer) await dropOffer(admin, offer.id); return "send failed"; } // the claim was released: a later tick tries again
  const { error } = await admin.from("checkout_reminder_sends").insert({ reminder_id: r.id, step, version: v.version, resend_id: resendId || "sent" });
  if (error) console.error("[checkout-reminders] bookkeeping failed after a send:", r.id, step, error.message); // the gate's claim still stops a second copy
  return "sent";
}

/** The win-back's list, written half an hour before it starts. The database takes it only while it is approved and unsent. */
async function winbackFill() {
  const { data: c } = await admin.from("email_campaigns").select("status, starts_at").eq("id", "checkout_winback1").maybeSingle();
  if (c?.status !== "approved") return { skipped: "not scheduled" };
  const now = Date.now();
  const s = await settings();
  const sessions = await stripeSessions(now - WINBACK_DAYS * DAY);
  const owners = new Set([...OWNERS, ...(s.skip_emails ?? []).map((e: string) => String(e).toLowerCase())]);
  const a = await loadWinback(admin, sessions, { now, sendAt: Date.parse(c.starts_at), owners });
  const list: any[] = [];
  for (let i = 0; i < a.people.length; i += 10) { // ten at a time
    for (const row of await Promise.all(a.people.slice(i, i + 10).map(async (p: any) => {
      const price = await sessionPrice(p.session.id);
      const sold = price.priceId ? planOfPrice(price.priceId) : null;
      return sold ? winbackRow(p, { ...sold, amount: price.amount, currency: price.currency }) : null;
    }))) if (row) list.push(row);
  }
  const { data: queued, error } = await admin.rpc("fill_checkout_winback", { p_rows: list });
  if (error) throw new Error(`fill_checkout_winback: ${error.message}`);
  return { unpaid: a.unpaid, yes: a.yes, blocked: a.blocked, queued };
}

async function ownerOf(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  const email = String(data?.user?.email ?? "").toLowerCase();
  return email && emails("ADMIN_EMAILS").includes(email) ? data.user : null;
}

async function stats() {
  const s = await settings();
  const reminders = await rows(admin.from("checkout_reminders").select("id, email, plan_id, billing, source, deal, opened_at, last_opened_at, stopped_at, stop_reason, paid_at").order("opened_at", { ascending: false }).limit(1000));
  const sends = await byIds(reminders.map((r) => r.id), (c) => admin.from("checkout_reminder_sends").select("reminder_id, step, version, resend_id, sent_at, skipped, clicked_at").in("reminder_id", c));
  const resendIds = sends.map((x) => x.resend_id).filter((x) => x && x !== "sent");
  const emailEvents = await byIds(resendIds, (c) => admin.from("email_events").select("resend_id, type, created_at").in("resend_id", c));
  const stops: Record<string, number> = {};
  for (const r of reminders) if (r.stop_reason) stops[r.stop_reason] = (stops[r.stop_reason] ?? 0) + 1;
  const mask = (e: string) => e.replace(/^(.).*?(.)?@/, (_m, a, b) => `${a}…${b ?? ""}@`);
  return {
    settings: { on: s.on, startsAt: s.starts_at, dailyCap: s.daily_cap, perTick: s.per_tick, skipEmails: (s.skip_emails ?? []).length },
    steps: reminderStats({ sends, reminders, emailEvents }),
    sequences: { total: reminders.length, running: reminders.filter((r) => !r.stopped_at).length, paid: reminders.filter((r) => r.paid_at).length, stops: Object.entries(stops).map(([k, n]) => ({ reason: k, label: STOP_LABELS[k as keyof typeof STOP_LABELS] ?? k, n })) },
    latest: reminders.slice(0, 25).map((r) => ({
      email: mask(r.email), plan: r.plan_id, source: r.source, deal: r.deal, openedAt: r.opened_at, stop: r.stop_reason, paidAt: r.paid_at,
      steps: sends.filter((x) => x.reminder_id === r.id).sort((a, b) => a.step - b.step).map((x) => ({ step: x.step, label: STEP_LABELS[x.step as 1 | 2 | 3], sentAt: x.resend_id ? x.sent_at : null, skipped: x.skipped, clicked: Boolean(x.clicked_at) })),
    })),
  };
}

/** One proof copy of every version, the win-back too, to the owner's own address (test claims, 20 a day; no customer, no bookkeeping). */
async function ownerTest() {
  const to = checkEmailAddress(emails("ADMIN_EMAILS")[0] ?? "");
  if (!to.ok) return { error: "No owner address (ADMIN_EMAILS)" };
  const { data: me } = await admin.from("profiles").select("id").eq("email", to.email).limit(1).maybeSingle();
  const sent: any[] = [];
  for (const { key, mail } of sampleCheckoutEmails()) {
    const claim: any = await claimEmail(admin, to.email, `checkout_reminder_test_${key}_${Date.now()}`, "test");
    if (!claim.ok) { sent.push({ step: key, error: claim.reason }); continue; }
    const id = await sendClaimedEmailWithId(admin, {
      claimId: claim.id, to: to.email, userId: me?.id ?? crypto.randomUUID(), from: mail.from, replyTo: REPLY_TO.founder,
      subject: `[TEST ${key}] ${mail.subject}`, why: mail.why, render: mail.render,
      tags: [{ name: "kind", value: "checkout_reminder_test" }],
    });
    sent.push({ step: key, ok: id !== null });
    await new Promise((ok) => setTimeout(ok, 600)); // Resend takes 2 a second
  }
  return { to: to.email, sent };
}

async function setSwitch(on: boolean) {
  const { data, error } = await admin.rpc("checkout_emails_switch", { p_on: on });
  if (error) throw new Error(error.message);
  return { on, note: data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, req);
  const body = await req.json().catch(() => ({}));
  try {
    const secret = Deno.env.get("OPS_HEALTH_SECRET") ?? "";
    if (secret && req.headers.get("x-ops-secret") === secret) {
      if (body?.action === "dry") return json(await tick(true));
      if (body?.action === "tick") return json(await tick(false));
      if (body?.action === "test") { const t: any = await ownerTest(); return json(t.error ? t : { sent: t.sent }); }
      if (body?.action === "winback_fill") return json(await winbackFill());
      return json({ error: "Unknown action" }, 400);
    }
    const owner = await ownerOf(req);
    if (!owner) return json({ error: "Not found" }, 404, req);
    if (body?.action === "stats") return json(await stats(), 200, req);
    if (body?.action === "dry") return json(await tick(true), 200, req);
    if (body?.action === "test") return json(await ownerTest(), 200, req);
    if (body?.action === "switch") return json(await setSwitch(body?.on === true), 200, req);
    return json({ error: "Unknown action" }, 400, req);
  } catch (e) {
    console.error("[checkout-reminders] failed:", e instanceof Error ? e.message : e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500, req);
  }
});
