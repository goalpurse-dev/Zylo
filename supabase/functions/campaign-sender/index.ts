// deno-lint-ignore-file no-explicit-any
// campaign-sender/index.ts — sends the scheduled campaigns, one email per 8 seconds at most.
//
// Called every 10 seconds by the cron job email-campaign-sender (x-campaign-secret;
// verify_jwt = false). Each call, for every campaign that is allowed to send
// (status approved or sending, inside its window):
//   0. depends_on: the campaign before it must have finished with 0 spam
//      complaints and bounces under 2%, or this one does not start; and a day
//      does not start while Runware or the voice provider failed in the last 3 hours
//   1. the stop rules (_shared/campaigns.js): any spam complaint, or bounces
//      over 2% of what was sent → the campaign is stopped and the owner is told
//   2. ONE email that is due: the profile must still be ON with the same
//      address, then the email gate (claim_email_send, as marketing), then the
//      send through _shared/userEmail.ts
//   3. nothing left → done, and the owner gets the numbers by email
// A campaign in status "waiting" is never sent: the owner has not said go. Only its seed copy goes
// out (seed_to at seed_at, owner 2026-10-29), so the owner can see where the real email lands.
// min_open_rate: 12 hours after a day started, opens under it stop every later day of the series.
//   POST { action: "tick" }                         the cron call
//   POST { action: "test", campaign, to }           ONE proof copy to one address (subject "[TEST] …")
//        + asSent: true   the subject exactly as users got it (owner, 2026-10-28: a spam-placement check)
//        + offer: false   without the +50 offer line
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { alertAdmin } from "../_shared/adminAlert.ts";
import { BLOCKY_URL, CAMPAIGNS, CUTAWAY_URL, NW_URL, SPIN_URL, SCARY_URL, XMAS_URL, TOWN_FREE_URL, TOWN_URL, campaignNumbers, campaignReportText, trackedLink, campaignStopReason, openRateProblem, ownerEmailsFrom, previousCampaignProblem, providerProblem, realOpenCount, realOpensProblem } from "../_shared/campaigns.js";
import { APP_URL } from "../_shared/emailRules.js";
import { claimEmail, releaseEmail, sendClaimedEmailWithId } from "../_shared/userEmail.ts";
import { checkoutEmail } from "../_shared/checkoutReminders.js";
import { CHECKOUT_OFFER } from "../_shared/checkoutOffer.js";
import { dropOffer, grantOffer, offerCouponReady, personNow, stripeGetWith } from "../_shared/checkoutPeople.js";
import { siteOfferLive } from "../_shared/siteOffers.js";

const SECRET = Deno.env.get("CAMPAIGN_SENDER_SECRET") ?? "";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function finish(c: any, status: "done" | "stopped", reason: string | null) {
  const n = await campaignNumbers(sb, c.id, c.starts_at, { withPurchases: true }); // first: a failed read leaves the campaign open for the next tick
  const { data: changed } = await sb.from("email_campaigns").update({ status, stop_reason: reason, finished_at: new Date().toISOString() })
    .eq("id", c.id).in("status", ["approved", "sending"]).select("id");
  if (!changed?.length) return; // another call got there first: one email to the owner, not two
  const head = status === "stopped" ? `Zyvo campaign ${c.id} STOPPED: ${reason}` : `Zyvo campaign ${c.id} finished: ${n.sent} sent, ${n.opened} opened, ${n.bounced} bounced, ${n.complained} complaints`;
  await alertAdmin(head, `${campaignReportText(c.id, { ...c, status, stop_reason: reason }, n)}\n\n${status === "stopped" ? "Nothing more will be sent for this campaign." : "Opens, purchases, late bounces and unsubscribes still come in: you get these numbers again 48 hours after the last email."}`, "campaign");
}

// The one link of a campaign that sends people to the Cutaway Explainer (linkTo "cutaway"): that page
// while the template is switched on for users (the CUTAWAY_ENABLED secret, the server's twin of the
// page's switch), otherwise tryzyvo.com. Decided for every email at the moment it is sent.
// linkTo "blocky": the Blocky Stories page (live for everyone since 2026-10-09).
// (2026-12-10) the In This Town grand prize can be won only while WHEEL_TOWN_PRIZE is on (the wheel's switch, read the
// same way as _shared/wheel/prize.js townPrizeOn): spin1 names it only then.
const townPrizeOn = () => ["on", "all", "true", "1"].includes(String(Deno.env.get("WHEEL_TOWN_PRIZE") ?? "off").trim().toLowerCase());
function linkFor(def: any): string {
  if (def.linkTo === "blocky") return BLOCKY_URL;
  if (def.linkTo === "town") return TOWN_URL;
  if (def.linkTo === "nw") return NW_URL; // the Nightmare Wheel page, 2026-12-07
  if (def.linkTo === "spin") return SPIN_URL; // the launch spin link (?spin=1 + UTM), 2026-12-10
  if (def.linkTo === "xmas") return XMAS_URL; // the Christmas email: /pricing + UTM, 2026-12-16
  if (def.linkTo === "scary") return SCARY_URL; // the Scary Stories page, 2026-12-02
  if (def.linkTo === "town_free") return TOWN_FREE_URL; // the free In This Town (the free kit), 2026-11-21
  return def.linkTo === "cutaway" && (Deno.env.get("CUTAWAY_ENABLED") ?? "").trim().toLowerCase() === "true" ? CUTAWAY_URL : APP_URL;
}

// The owner's rule of 2026-10-26: no day STARTS while the owner alerts show Runware or the voice
// provider failing in the last 3 hours (_shared/campaigns.js: providerProblem).
// Move a day that may not start, and every campaign scheduled at or after it, one day forward
// (postpone_campaigns: start, end and every queued email +24 hours, in one transaction), then
// email the owner the new dates. Only a campaign that has not sent anything is moved.
async function postpone(c: any, why: string): Promise<string> {
  const { data: moved, error } = await sb.rpc("postpone_campaigns", { p_from: c.id });
  if (error) { console.error("[campaign-sender] postpone failed:", error.message); return `postpone failed: ${error.message}`; }
  const rows = (moved ?? []) as { id: string; starts_at: string }[];
  if (!rows.length) return "not moved (already moved or started)";
  const fi = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/Helsinki", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  await alertAdmin(`Zyvo campaign ${c.id} MOVED one day: ${why.slice(0, 120)}`,
    [`${c.id} did not start: ${why}.`, "", "It and every later day were moved one day forward. Nothing was cancelled; nothing was sent.", "",
      ...rows.map((r) => `${r.id}: now starts ${fi(r.starts_at)} (Finnish time)`), "",
      "At the new start time the same check runs again."].join("\n"), "campaign");
  return `moved: ${rows.map((r) => r.id).join(", ")}`;
}

// Only real users on live templates count: the owner's own accounts (ADMIN_EMAILS,
// CUTAWAY_TEST_USERS) and the Cutaway template are left out (providerProblem).
async function providersFailing(): Promise<string | null> {
  const since = new Date(Date.now() - 3 * 3600_000).toISOString();
  const [{ data: runware }, { data: voiceLogs }, { data: sceneLogs }] = await Promise.all([
    sb.from("provider_balance_guard").select("paused, alerted_at, last_error").eq("provider", "runware").maybeSingle(),
    sb.from("system_logs").select("source, event, details").eq("source", "generate-long-form-narration-audio").in("event", ["narration_failed", "narration_paused"]).gte("created_at", since).limit(1000),
    sb.from("system_logs").select("source, event, details").eq("source", "render-long-form-scene").in("event", ["scene_retry_deferred", "scene_covered"]).gte("created_at", since).limit(1000),
  ]);
  // The Long Form projects (among the ones in these logs) that belong to the owner's own accounts.
  const owners = ownerEmailsFrom(Deno.env.get("ADMIN_EMAILS"), Deno.env.get("CUTAWAY_TEST_USERS"));
  const projectIds = [...new Set([...(voiceLogs ?? []), ...(sceneLogs ?? [])].map((l: any) => l.details?.projectId).filter(Boolean))];
  let ownerProjectIds: string[] = [];
  if (owners.length && projectIds.length) {
    const { data: ownerProfiles } = await sb.from("profiles").select("id, email").in("email", owners);
    const ownerIds = new Set((ownerProfiles ?? []).map((p: any) => p.id));
    for (let i = 0; i < projectIds.length; i += 200) {
      const { data: projects } = await sb.from("long_form_projects").select("id, user_id").in("id", projectIds.slice(i, i + 200));
      ownerProjectIds.push(...(projects ?? []).filter((p: any) => ownerIds.has(p.user_id)).map((p: any) => p.id));
    }
  }
  return providerProblem({ runware, voiceLogs: voiceLogs ?? [], sceneLogs: sceneLogs ?? [], ownerProjectIds, sinceIso: since });
}

// The win-back of 25 Dec 2026 (personal: "checkout_winback"): checked for this one person right before the email. Never
// paid (our records and Stripe), still a yes, not in the automatic series, no site offer running, the coupon in place.
// → { skip: reason } (for good) | { later: reason } (a later tick) | { row, email } (go).
async function winbackPerson(userId: string): Promise<any> {
  const stripeGet = stripeGetWith(Deno.env.get("STRIPE_SECRET_KEY") ?? "");
  try {
    if (siteOfferLive()) return { later: "a site offer is running" };
    if (!(await offerCouponReady(stripeGet, CHECKOUT_OFFER))) return { later: "the 15% coupon is not in Stripe" };
    const { data: row, error } = await sb.from("checkout_winback").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return { skip: "no_checkout_row" };
    const { data: series, error: seriesErr } = await sb.from("checkout_reminders").select("id").eq("user_id", userId).gte("opened_at", new Date(Date.now() - CHECKOUT_OFFER.everyDays * 86400000).toISOString()).limit(1);
    if (seriesErr) throw new Error(seriesErr.message);
    if (series?.length) return { skip: "in_series" };
    const person = await personNow(sb, stripeGet, userId);
    if (!person) return { skip: "account_deleted" };
    if (person.everPaid) return { skip: "paid" };
    if (person.consent !== "yes") return { skip: "no_consent" };
    return { row };
  } catch (e) {
    console.error("[campaign-sender] win-back check failed, tried again later:", e instanceof Error ? e.message : e);
    return { later: "check failed" };
  }
}

async function sendOne(c: any, def: any): Promise<string> {
  const { data: rows, error } = await sb.rpc("claim_campaign_email", { p_campaign: c.id });
  if (error) { console.error("[campaign-sender] claim failed:", error.message); return "claim_failed"; }
  const row = rows?.[0];
  if (!row) return "nothing_due";
  if (c.status === "approved") await sb.from("email_campaigns").update({ status: "sending" }).eq("id", c.id).eq("status", "approved");
  const settle = (status: string, extra: Record<string, unknown> = {}) => sb.from("email_campaign_queue").update({ status, ...extra }).eq("id", row.id);

  // Still ON, still the same address? (The gate checks consent again; this also catches a changed address.)
  const { data: p } = await sb.from("profiles").select("id, email, email_updates").eq("id", row.profile_id).maybeSingle();
  if (!p || p.email_updates !== true) { await settle("skipped", { reason: "no_consent" }); return "skipped"; }
  if (String(p.email ?? "").trim().toLowerCase() !== row.email) { await settle("skipped", { reason: "address_changed" }); return "skipped"; }

  let person: any = null;
  if (def.personal === "checkout_winback") {
    person = await winbackPerson(p.id);
    if (person.later) { await settle("queued", { send_after: new Date(Date.now() + 5 * 60_000).toISOString() }); return `later: ${person.later}`; } // behind the others, 5 minutes
    if (person.skip) { await settle("skipped", { reason: person.skip }); return "skipped"; }
  }

  const claim = await claimEmail(sb, row.email, `campaign:${c.id}`, "marketing");
  if (!claim.ok) {
    // The gate is down: put it back, a later minute tries again. Any rule of the gate: skipped for good.
    if (claim.reason === "gate_unavailable") { await settle("queued", { claimed_at: null }); return "gate_unavailable"; }
    await settle("skipped", { reason: claim.reason });
    return "skipped";
  }
  let mail: any = null, offer: any = null;
  if (person) {
    const w = person.row;
    offer = await grantOffer(sb, { userId: p.id, source: "winback", sourceId: w.id, plan: w.plan_id, billing: w.billing });
    if (!offer) { await releaseEmail(sb, claim.id); await settle("skipped", { reason: "had_offer" }); return "skipped"; }
    mail = checkoutEmail("winback", { id: w.id, plan: w.plan_id, billing: w.billing, amount: w.amount, currency: w.currency, shownCurrency: w.shown_currency, expiresAt: offer.expires_at });
  }
  const link = trackedLink(linkFor(def), c.id);
  let linked = false; // does this email really contain its tracked link? (some have no link)
  const resendId = await sendClaimedEmailWithId(sb, mail ? {
    claimId: claim.id, to: row.email, userId: p.id,
    from: mail.from, replyTo: def.replyTo, subject: mail.subject, why: mail.why, render: mail.render,
    tags: [{ name: "campaign", value: c.id }],
  } : {
    claimId: claim.id, to: row.email, userId: p.id,
    from: def.from, replyTo: def.replyTo, subject: def.subject, why: def.why, plain: def.plain === true, render: (footer: any) => { const m = def.render(footer, { link, townPrize: townPrizeOn() }); linked = String(m.html).includes(`r=${c.id}`); return m; },
    tags: [{ name: "campaign", value: c.id }],
  });
  if (resendId === null) { if (offer) await dropOffer(sb, offer.id); await settle("failed", { reason: "send_failed" }); return "failed"; } // the claim was released by the sender
  await settle("sent", { resend_id: resendId, sent_at: new Date().toISOString() });
  // Once per campaign, for /admin/campaigns: its subject, and that its clicks are recorded. Never in the way of a send.
  if (!mail && "subject" in c && c.subject == null) {
    c.subject = def.subject;
    await sb.from("email_campaigns").update({ subject: def.subject, click_tracked: linked }).eq("id", c.id);
  }
  return "sent";
}

async function tick() {
  const now = new Date().toISOString();
  const { data: campaigns } = await sb.from("email_campaigns").select("*").in("status", ["approved", "sending"]).lte("starts_at", now);
  const out: Record<string, string> = {};
  for (const c of campaigns ?? []) {
    const def = (CAMPAIGNS as any)[c.id];
    if (!def) { await finish(c, "stopped", "no template for this campaign in _shared/campaigns.js"); out[c.id] = "stopped"; continue; }
    // onlyBetween: a campaign for one evening never runs at any other time (moved, or approved again next year).
    if (def.onlyBetween && (now < new Date(def.onlyBetween[0]).toISOString() || now > new Date(def.onlyBetween[1]).toISOString())) {
      await finish(c, "stopped", "outside its one evening"); out[c.id] = "stopped"; continue;
    }
    // A campaign that depends on the one before it: 0 spam complaints and bounces under 2% there,
    // or this one does not start (and stops, if a complaint about the earlier one arrives later).
    if (c.depends_on) {
      const { data: prev } = await sb.from("email_campaigns").select("*").eq("id", c.depends_on).maybeSingle();
      const prevN = prev ? await campaignNumbers(sb, prev.id, prev.starts_at) : null;
      const problem = previousCampaignProblem(prev, prevN, def);
      if (problem) {
        const why = `${c.status === "approved" ? "not started" : "stopped part-way"}: ${problem}`;
        await finish(c, "stopped", why); out[c.id] = `stopped: ${why}`; continue;
      }
      // Real opens (first open over a minute after delivery) the day before: a count and/or a share of what it sent,
      // or the day does not start (_shared/campaigns.js: realOpensProblem).
      if (c.status === "approved" && (def.minRealOpensBefore || def.minRealOpenRateBefore)) {
        const rows: any[] = [];
        let failed = false;
        for (let from = 0; from < 20000; from += 1000) { // PostgREST answers at most 1,000 rows a call
          const { data, error } = await sb.from("email_events").select("resend_id, type, created_at").eq("campaign", c.depends_on).in("type", ["email.delivered", "email.opened"]).order("id").range(from, from + 999);
          if (error) { failed = true; break; }
          rows.push(...(data ?? []));
          if ((data ?? []).length < 1000) break;
        }
        if (failed) { out[c.id] = "real opens could not be read"; continue; } // the next tick reads again
        const opensProblem = realOpensProblem(c.depends_on, realOpenCount(rows), prevN?.sent ?? 0, def);
        if (opensProblem) {
          const why = `not started: ${opensProblem}`;
          await finish(c, "stopped", why); out[c.id] = `stopped: ${why}`; continue;
        }
      }
    }
    // Not started yet: Runware or the voice provider failing in the last 3 hours → this day and every
    // later day move one day forward (nothing is cancelled), and the owner is told (owner, 2026-10-26).
    // skipProviderCheck: a campaign whose link needs neither (the owner's call for that one email, 2026-11-21).
    if (c.status === "approved" && def?.skipProviderCheck !== true) {
      const down = await providersFailing();
      if (down) { out[c.id] = await postpone(c, `${down} in the last 3 hours`); continue; }
    }
    const n = await campaignNumbers(sb, c.id, c.starts_at);
    const stop = campaignStopReason(n);
    if (stop) { await finish(c, "stopped", stop); out[c.id] = `stopped: ${stop}`; continue; }
    // Past the window: what is still waiting is dropped, never sent late.
    if (now >= c.ends_at) {
      await sb.from("email_campaign_queue").update({ status: "skipped", reason: "window_closed" }).eq("campaign", c.id).eq("status", "queued");
      await sb.from("email_campaign_queue").update({ status: "failed", reason: "interrupted" }).eq("campaign", c.id).eq("status", "sending");
      await finish(c, "done", null); out[c.id] = "done (window closed)"; continue;
    }
    out[c.id] = await sendOne(c, def);
    // perTick (spin1, 2026-12-11): a second email in the same tick while there is one due (Resend allows 2 a second)
    for (let k = 1; k < Math.min(Number(def.perTick ?? 1), 3) && out[c.id] === "sent"; k++) out[c.id] = await sendOne(c, def);
    if (out[c.id] === "nothing_due" && n.queued === 0) { await finish(c, "done", null); out[c.id] = "done"; }
  }
  await seedCopies(out);
  await openChecks(out);
  await followUpReports(out);
  return out;
}

// The seed copy of a day that has not started: once, at seed_at, the real email (real subject) to seed_to. One
// that could not go within 2 hours of its time is dropped, never sent late; the owner is told.
async function seedCopies(out: Record<string, string>) {
  const now = new Date();
  // Also for a day the owner approved ahead (owner, 2026-10-29: "the seed still goes, send even if it lands in spam").
  const { data: due } = await sb.from("email_campaigns").select("*").in("status", ["waiting", "approved"]).not("seed_to", "is", null).is("seed_sent_at", null).lte("seed_at", now.toISOString());
  for (const c of due ?? []) {
    const { data: mine } = await sb.from("email_campaigns").update({ seed_sent_at: now.toISOString() }).eq("id", c.id).is("seed_sent_at", null).select("id");
    if (!mine?.length) continue; // another call sent it
    if (Date.parse(c.seed_at) < now.getTime() - 2 * 3600_000) {
      await alertAdmin(`Zyvo campaign ${c.id}: seed copy NOT sent (it is over 2 hours late)`, `The seed copy was due at ${c.seed_at}. Nothing was sent.`, "campaign");
      out[`${c.id}:seed`] = "too late, not sent"; continue;
    }
    const r = await test(c.id, c.seed_to, { asSent: true });
    out[`${c.id}:seed`] = r.sent ? "sent" : `not sent: ${r.reason}`;
    if (!r.sent) await alertAdmin(`Zyvo campaign ${c.id}: seed copy FAILED (${r.reason})`, `The seed copy to the test inbox could not be sent: ${r.reason}.`, "campaign");
  }
}

// 12 hours after a day with min_open_rate started: opens under it → every later day of the same
// series (same id without its trailing number) that has not started is stopped, and the owner is told.
async function openChecks(out: Record<string, string>) {
  const cutoff = new Date(Date.now() - 12 * 3600_000).toISOString();
  const { data: due } = await sb.from("email_campaigns").select("*").not("min_open_rate", "is", null).is("open_check_at", null).in("status", ["sending", "done"]).lte("starts_at", cutoff);
  for (const c of due ?? []) {
    const n = await campaignNumbers(sb, c.id, c.starts_at); // before the claim: a failed read must not use up the check
    const { data: mine } = await sb.from("email_campaigns").update({ open_check_at: new Date().toISOString() }).eq("id", c.id).is("open_check_at", null).select("id");
    if (!mine?.length) continue;
    const problem = openRateProblem(Number(c.min_open_rate), n);
    if (!problem) { out[`${c.id}:opens`] = "ok"; continue; }
    const series = c.id.replace(/\d+$/, "");
    const { data: stopped } = await sb.from("email_campaigns").update({ status: "stopped", stop_reason: `${c.id}: ${problem}`, finished_at: new Date().toISOString(), followup_report_at: new Date().toISOString() })
      .like("id", `${series}%`).in("status", ["waiting", "approved"]).gt("starts_at", c.starts_at).select("id");
    await alertAdmin(`Zyvo campaign ${c.id} STOPPED the later days: ${problem}`,
      [`${c.id}: ${problem}.`, "", `Stopped, nothing more will be sent: ${(stopped ?? []).map((s: any) => s.id).join(", ") || "(no later days were waiting)"}.`].join("\n"), "campaign");
    out[`${c.id}:opens`] = `stopped later days: ${problem}`;
  }
}

// 48 hours after a campaign ended the owner gets its numbers again: by then the opens, the
// purchases within 48 hours of each email, the late bounces and the unsubscribes are in.
// Once per campaign; none if it sent nothing.
async function followUpReports(out: Record<string, string>) {
  const cutoff = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data: ended } = await sb.from("email_campaigns").select("*").in("status", ["done", "stopped"]).is("followup_report_at", null).lt("finished_at", cutoff);
  for (const c of ended ?? []) {
    const n = await campaignNumbers(sb, c.id, c.starts_at, { withPurchases: true }); // before the claim: a failed read must not lose the report
    const { data: mine } = await sb.from("email_campaigns").update({ followup_report_at: new Date().toISOString() }).eq("id", c.id).is("followup_report_at", null).select("id");
    if (!mine?.length) continue; // another call sent it
    if (n.sent === 0) { out[c.id] = "no follow-up (nothing was sent)"; continue; }
    await alertAdmin(`Zyvo campaign ${c.id}, 48 hours later: ${n.sent} sent, ${n.opened} opened, ${n.purchases?.people ?? 0} bought, ${n.bounced} bounced, ${n.complained} complaints, ${n.unsubscribed} unsubscribed`,
      `${campaignReportText(c.id, c, n)}\n\nThese are the numbers 48 hours after the last email.`, "campaign");
    out[c.id] = "follow-up report sent";
  }
}

// One proof copy for the owner, through the same template, sender and gate (category "test": 20 a day, no consent needed).
async function test(campaign: string, to: string, { asSent = false, offer = true } = {}) {
  const def = (CAMPAIGNS as any)[campaign];
  const address = String(to ?? "").trim().toLowerCase();
  if (!def || !address) return { sent: false, reason: "unknown campaign or no address" };
  const { data: p } = await sb.from("profiles").select("id").ilike("email", address.replace(/[%_\\]/g, (ch) => `\\${ch}`)).limit(1).maybeSingle();
  const claim = await claimEmail(sb, address, `test:${campaign}:${Date.now()}`, "test");
  if (!claim.ok) return { sent: false, reason: claim.reason };
  const resendId = await sendClaimedEmailWithId(sb, {
    claimId: claim.id, to: address, userId: p?.id ?? crypto.randomUUID(), // no profile: the unsubscribe page will say the link isn't valid
    from: def.from, replyTo: def.replyTo, subject: asSent ? def.subject : `[TEST] ${def.subject}`, why: def.why, plain: def.plain === true,
    render: (footer: any) => def.render(footer, { link: linkFor(def), townPrize: townPrizeOn(), ...(offer ? {} : { offer: false }) }),
    tags: [{ name: "campaign_test", value: campaign }],
  });
  return resendId === null ? { sent: false, reason: "send_failed" } : { sent: true, resendId };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SECRET || req.headers.get("x-campaign-secret") !== SECRET) return json({ error: "Unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  try {
    if (body?.action === "test") return json(await test(String(body.campaign ?? ""), String(body.to ?? ""), { asSent: body.asSent === true, offer: body.offer !== false }));
    return json({ ok: true, campaigns: await tick() });
  } catch (e) {
    console.error("[campaign-sender] failed:", String((e as any)?.message ?? e));
    return json({ error: "failed" }, 500);
  }
});
