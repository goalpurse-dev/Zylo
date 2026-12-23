// deno-lint-ignore-file no-explicit-any
// pricing-emails/index.ts — the pricing-page emails (_shared/pricingEmails.js has the timing and texts, the migration
// 20270111100000_pricing_emails.sql picks the people and keeps the rules).
//
// Called with the x-ops-secret header (vault ops_health_secret):
//   { action: "tick" }   the cron job pricing-emails, every 10 minutes and only while the switch is on
//   { action: "dry" }    what a tick would do right now: sends and writes nothing, whatever the switch says
//   { action: "test" }   one proof copy of every version to the owner (the first ADMIN_EMAILS address, never another one)
// The owner (ADMIN_EMAILS, signed in) from /admin/checkout-reminders: "stats", "dry", "test" and { action: "switch", on }
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkEmailAddress, REPLY_TO } from "../_shared/emailRules.js";
import { claimEmail, FINAL_REASONS, releaseEmail, sendClaimedEmailWithId } from "../_shared/userEmail.ts";
import { flowOf, nextAction, pricingEmail, pricingStats, samplePricingEmails, versionOf } from "../_shared/pricingEmails.js";
import { PRICING_OFFER } from "../_shared/checkoutOffer.js";
import { dropOffer, grantPricingOffer, hadDiscountEmail, inCheckoutFlow, offerCouponReady, personNow, stripeGetWith } from "../_shared/checkoutPeople.js";
import { siteOfferLive } from "../_shared/siteOffers.js";
import { PLAN_PRICE_IDS } from "../_shared/stripePlanPrices.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const stripeGet = stripeGetWith(Deno.env.get("STRIPE_SECRET_KEY") ?? "");
const DAY = 86400000;
const json = (body: unknown, status = 200, req?: Request) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...(req ? cors(req) : {}) } });
const emails = (name: string) => (Deno.env.get(name) ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const OWNERS = new Set([...emails("ADMIN_EMAILS"), ...emails("CUTAWAY_TEST_USERS")]);
const iso = (t = Date.now()) => new Date(t).toISOString();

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
  const { data, error } = await admin.from("pricing_email_settings").select("*").eq("id", 1).maybeSingle();
  if (error) throw new Error(`settings: ${error.message}`);
  return data ?? { on: false, starts_at: null, daily_cap: 0, per_tick: 0, skip_emails: [] };
}

/** Today's real numbers for the texts: the monthly prices from Stripe, Long Form's credits a minute from tool_prices. Throws when one can't be read. */
async function facts() {
  const plans = Object.entries(PLAN_PRICE_IDS) as [string, any][];
  const [got, lf] = await Promise.all([
    Promise.all(plans.map(([, ids]) => stripeGet(`prices/${ids.monthly}`))),
    rows(admin.from("tool_prices").select("flat_credits").eq("tool_key", "longform:v2").eq("active", true).limit(1)),
  ]);
  const prices = Object.fromEntries(plans.map(([plan], i) => [plan, Number(got[i]?.unit_amount)]));
  const longFormPerMinute = Number(lf[0]?.flat_credits);
  if (!Object.values(prices).every((p) => p > 0) || !(longFormPerMinute > 0)) throw new Error("today's prices could not be read");
  return { prices, currency: String(got[0].currency ?? "eur"), longFormPerMinute };
}

/** The 25 December win-back goes first: nothing leaves here while it is waiting or sending (until an hour after its end). */
async function winbackBusy(now: number) {
  const { data, error } = await admin.from("email_campaigns").select("status, ends_at").eq("id", "checkout_winback1").maybeSingle();
  if (error) throw new Error(`win-back: ${error.message}`);
  return Boolean(data && ["approved", "sending"].includes(data.status) && !(now > Date.parse(data.ends_at) + 3600000));
}

const stop = (id: string, reason: string) => rows(admin.from("pricing_email_series").update({ stopped_at: iso(), stop_reason: reason, updated_at: iso() }).eq("id", id).select("id"));
const skipStep = (r: any, step: number, why: string) => rows(admin.from("pricing_email_sends").insert({ series_id: r.id, step, version: versionOf(step, r.trigger), skipped: why }).select("step"));
/** The database's word on this person right now: a reason to stop for good, or null. Throws when it doesn't answer. */
async function stopReason(r: any): Promise<string | null> {
  const { data, error } = await admin.rpc("pricing_email_stop_reason", { p_user: r.user_id, p_trigger_at: r.trigger_at });
  if (error) throw new Error(`stop reason: ${error.message}`);
  return data ?? null;
}

async function tick(dry: boolean) {
  const s = await settings();
  const now = Date.now();
  if (!dry && (!s.on || !s.starts_at)) return { skipped: "switched off" };
  const result: any = { new: { a: 0, b: 0 }, due: [], sent: 0, skipped: 0, waiting: 0, stopped: 0, errors: [] as string[] };
  if (dry) {
    // before the first "on": as if it had been switched on 3 days ago
    const c = await rows(admin.rpc("pricing_email_candidates", { p_starts_at: s.on && s.starts_at ? s.starts_at : iso(now - 3 * DAY) }));
    for (const x of c) result.new[x.trigger as "a" | "b"]++;
  } else {
    const { data, error } = await admin.rpc("pricing_emails_sync");
    if (error) throw new Error(`sync: ${error.message}`);
    result.sync = data;
  }

  const running = await rows(admin.from("pricing_email_series").select("*").is("stopped_at", null).order("trigger_at", { ascending: true }).limit(1000));
  const sends = await byIds(running.map((r) => r.id), (c) => admin.from("pricing_email_sends").select("series_id, step").in("series_id", c));
  const { count: last24, error: capErr } = await admin.from("pricing_email_sends").select("series_id", { count: "exact", head: true }).not("resend_id", "is", null).gte("sent_at", iso(now - DAY));
  if (capErr) throw new Error(`daily cap: ${capErr.message}`);
  let room = Math.max(0, Math.min(Number(s.per_tick) || 0, (Number(s.daily_cap) || 0) - (last24 ?? 0)));
  let tries = room * 3; // a tick stays short whatever happens
  const hold = await winbackBusy(now);
  let numbers: any = null;

  for (const r of running) {
    const next: any = nextAction({ triggerAt: r.trigger_at }, sends.filter((x) => x.series_id === r.id), now);
    if (next.wait) { result.waiting++; continue; }
    if (next.done) { if (!dry) await stop(r.id, "done"); continue; }
    if (next.skip) { result.skipped++; if (!dry) await skipStep(r, next.skip, next.why); continue; }
    result.due.push(versionOf(next.send, r.trigger));
    if (dry) continue;
    if (hold || room <= 0 || tries <= 0 || (next.send === 2 && siteOfferLive())) { result.waiting++; continue; }
    tries--;
    let outcome: string;
    try { numbers ??= await facts(); outcome = await sendStep(r, next.send, numbers, s); } catch (e) { outcome = `not sent, tried again later: ${e instanceof Error ? e.message : e}`; }
    if (outcome === "sent") { result.sent++; room--; } else if (outcome.startsWith("skipped")) result.skipped++; else if (outcome.startsWith("stopped")) result.stopped++; else if (outcome === "later") result.waiting++; else result.errors.push(outcome);
  }
  if (result.errors.length) console.error("[pricing-emails]", result.errors.join(" | ").slice(0, 800));
  return result;
}

/** One email of one series: everything read fresh, the gate, a last look, Resend, the bookkeeping. */
async function sendStep(r: any, step: number, numbers: any, s: any): Promise<string> {
  const person = await personNow(admin, stripeGet, r.user_id); // our records and Stripe itself; throws when one can't be read
  if (!person) { await stop(r.id, "account_deleted"); return "stopped: account deleted"; }
  if (person.everPaid) { await stop(r.id, "paid"); return "stopped: paid"; }
  if (person.consent !== "yes") { await stop(r.id, "unsubscribed"); return "stopped: unsubscribed"; }
  const address = checkEmailAddress(person.email);
  const skip = new Set([...OWNERS, ...(s.skip_emails ?? []).map((e: string) => String(e).toLowerCase())]);
  if (!address.ok || skip.has(address.email) || address.email.endsWith("@tryzyvo.com")) { await stop(r.id, address.ok ? "owner" : "gate"); return "stopped: address"; }
  if (step === 2) {
    if (await hadDiscountEmail(admin, r.user_id)) { await skipStep(r, step, "had_discount"); return "skipped: had_discount"; }
    if (!(await offerCouponReady(stripeGet, PRICING_OFFER))) return "the 10% coupon is not in Stripe: no offer email sent";
  }
  const onb = (await rows(admin.from("user_onboarding").select("goals, experience").eq("user_id", r.user_id).limit(1)))[0];

  const claim: any = await claimEmail(admin, address.email, `pricing_email_${r.id}_${step}`, "marketing");
  if (!claim.ok) {
    if (!FINAL_REASONS.has(claim.reason)) return "later"; // a limit, or the gate is down: tried again for 48 hours
    if (["already_sent", "unengaged"].includes(claim.reason)) { await skipStep(r, step, claim.reason); return `skipped: ${claim.reason}`; }
    await stop(r.id, claim.reason === "no_consent" ? "unsubscribed" : "gate");
    return `stopped: gate ${claim.reason}`;
  }
  // the last look, right before the send: checkout opened, paid, consent, the win-back
  let offer: any = null, mail: any = null;
  try {
    const why = await stopReason(r);
    if (why) { await releaseEmail(admin, claim.id); await stop(r.id, why); return `stopped: ${why}`; }
    if (await inCheckoutFlow(admin, r.user_id)) { await releaseEmail(admin, claim.id); return "later"; } // true, or it can't tell: the next tick ends the series if it is true
    if (step === 2) {
      offer = await grantPricingOffer(admin, r.user_id, r.id);
      if (!offer) { await releaseEmail(admin, claim.id); return "later"; } // another flow gave one a moment ago (skipped next time)
    }
    mail = pricingEmail(step, { id: r.id, trigger: r.trigger, template: r.template, needed: r.needed, short: r.short, goals: onb?.goals ?? [], experience: onb?.experience ?? null, expiresAt: offer?.expires_at, ...numbers });
  } catch (e) {
    await releaseEmail(admin, claim.id);
    if (offer) await dropOffer(admin, offer.id);
    throw e;
  }
  const flow = flowOf(step, r.trigger);
  const resendId = await sendClaimedEmailWithId(admin, {
    claimId: claim.id, to: address.email, userId: r.user_id, from: mail.from, replyTo: REPLY_TO.founder,
    subject: mail.subject, why: mail.why, render: mail.render,
    tags: [{ name: "kind", value: flow }, { name: "campaign", value: flow }],
  });
  if (resendId === null) { if (offer) await dropOffer(admin, offer.id); return "send failed"; } // the claim was released: a later tick tries again
  const { error } = await admin.from("pricing_email_sends").insert({ series_id: r.id, step, version: mail.version, plan_id: mail.plan, resend_id: resendId || "sent" });
  if (error) console.error("[pricing-emails] bookkeeping failed after a send:", r.id, step, error.message); // the gate's claim still stops a second copy
  return "sent";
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
  const series = await rows(admin.from("pricing_email_series").select("id, trigger, stopped_at, stop_reason").order("trigger_at", { ascending: false }).limit(1000));
  const sends = await byIds(series.map((r) => r.id), (c) => admin.from("pricing_email_sends").select("series_id, step, version, resend_id, skipped, clicked_at").in("series_id", c));
  const opened = new Set((await byIds(sends.map((x) => x.resend_id).filter((x) => x && x !== "sent"), (c) => admin.from("email_events").select("resend_id").eq("type", "email.opened").in("resend_id", c))).map((e) => e.resend_id));
  const count = (list: string[]) => Object.entries(list.reduce((o: Record<string, number>, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {})).map(([reason, n]) => ({ reason, n }));
  return {
    settings: { on: s.on, startsAt: s.starts_at, dailyCap: s.daily_cap, perTick: s.per_tick },
    siteOffer: siteOfferLive(),
    people: { a: series.filter((r) => r.trigger === "a").length, b: series.filter((r) => r.trigger === "b").length, running: series.filter((r) => !r.stopped_at).length },
    emails: pricingStats(sends, opened),
    stops: count(series.map((r) => r.stop_reason).filter(Boolean)), skips: count(sends.map((x) => x.skipped).filter(Boolean)),
  };
}

/** One proof copy of every version to the owner's own address (test claims, 20 a day; no customer, no offer, no bookkeeping). */
async function ownerTest() {
  const to = checkEmailAddress(emails("ADMIN_EMAILS")[0] ?? "");
  if (!to.ok) return { error: "No owner address (ADMIN_EMAILS)" };
  const [numbers, { data: me }] = await Promise.all([facts(), admin.from("profiles").select("id").eq("email", to.email).limit(1).maybeSingle()]);
  const sent: any[] = [];
  for (const { key, mail } of samplePricingEmails(numbers)) {
    const claim: any = await claimEmail(admin, to.email, `pricing_email_test_${key}_${Date.now()}`, "test");
    if (!claim.ok) { sent.push({ step: key, error: claim.reason }); continue; }
    const id = await sendClaimedEmailWithId(admin, {
      claimId: claim.id, to: to.email, userId: me?.id ?? crypto.randomUUID(), from: mail.from, replyTo: REPLY_TO.founder,
      subject: `[TEST ${key}] ${mail.subject}`, why: mail.why, render: mail.render,
      tags: [{ name: "kind", value: "pricing_email_test" }],
    });
    sent.push({ step: key, ok: id !== null });
    await new Promise((ok) => setTimeout(ok, 600)); // Resend takes 2 a second
  }
  return { to: to.email, sent };
}

async function setSwitch(on: boolean) {
  const { data, error } = await admin.rpc("pricing_emails_switch", { p_on: on });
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
      if (body?.action === "tick") return json(await tick(false));
      if (body?.action === "dry") return json(await tick(true));
      if (body?.action === "test") { const t: any = await ownerTest(); return json(t.error ? t : { sent: t.sent }); }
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
    console.error("[pricing-emails] failed:", e instanceof Error ? e.message : e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500, req);
  }
});
