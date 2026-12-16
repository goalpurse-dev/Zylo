// deno-lint-ignore-file no-explicit-any
// scary-followup/index.ts — after a FREE first Scary Stories episode (owner 2026-12-04): the 3 emails, and the removal
// of the free episode at 4 days if nothing was bought (_shared/scary/freeFollowup.js has the timing and the texts).
//
// Called with the x-ops-secret header (vault ops_health_secret) by the cron job scary-followup every 10 minutes, and
// only while scary_followup_settings.on is true (the database doesn't even call it otherwise):
//   { action: "tick" }  1. a follow-up for each free episode finished after starts_at   2. a purchase stops it (nothing
//                       is removed)   3. past expires_at and nothing bought: the video is deleted, episode 2 locked
//                       4. the emails that are due (small numbers: per tick and a day)
// The owner (ADMIN_EMAILS, signed in):
//   { action: "dry" }            what a tick would do now: writes, deletes and sends nothing, whatever the switch says
//   { action: "test" }           one proof copy of each email to the owner's own address (also with x-ops-secret:
//                                always the first ADMIN_EMAILS address, never anyone else)
//   { action: "switch", on }     on/off; the first "on" sets starts_at = now (episodes made before it are never touched)
//   { action: "code", code }     the 10% Stripe promotion code email 2 shows (email 2 waits until it is set)
//   { action: "stats" }          the numbers
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkEmailAddress, REPLY_TO, WELCOME_SENDER } from "../_shared/emailRules.js";
import { claimEmail, FINAL_REASONS, sendClaimedEmailWithId } from "../_shared/userEmail.ts";
import { STEP_LABELS, expiresAt, expiryDue, followupEmail, nextAction } from "../_shared/scary/freeFollowup.js";
import { FREE_FLOWS_CUTOFF, freeFlowMode } from "../_shared/freeFlows.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const DAY = 86400000;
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
const json = (body: unknown, status = 200, req?: Request) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...(req ? cors(req) : {}) } });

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
  const { data, error } = await admin.from("scary_followup_settings").select("*").eq("id", 1).maybeSingle();
  if (error) throw new Error(`settings: ${error.message}`);
  return data ?? { on: false, starts_at: null, code: null, daily_cap: 300, per_tick: 25, skip_emails: [] };
}
// bought anything (a plan, credits): the same rule as scary_free_status's PAID, read for many accounts at once
const PAID_REASONS = ["plan_renewal", "plan_upgrade", "subscription_create", "annual_monthly_topup", "topup", "invoice_failed"];
async function buyers(userIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(userIds)];
  const profs = await byIds(ids, (c) => admin.from("profiles").select("id, plan_code, stripe_subscription_id").in("id", c));
  const grants = await byIds(ids, (c) => admin.from("credit_grants").select("user_id").in("user_id", c).in("reason", PAID_REASONS));
  const out = new Set<string>(grants.map((g) => g.user_id));
  for (const p of profs) if (String(p.plan_code ?? "free").toLowerCase() !== "free" || p.stripe_subscription_id) out.add(p.id);
  return out;
}

async function tick(dry: boolean) {
  const s = await settings();
  const now = Date.now();
  if (!dry && !s.on) return { skipped: "switched off" };
  if (!dry && !s.starts_at) return { skipped: "never switched on" };
  const startsAt = s.starts_at ?? iso(now - 5 * DAY); // a dry run before the first "on": as if on for 5 days
  const skip = new Set([...OWNERS, ...(s.skip_emails ?? []).map((e: string) => String(e).toLowerCase())]);
  const result: any = { created: 0, paid: 0, expired: 0, due: [] as any[], sent: 0, skipped: 0, waiting: 0, errors: [] as string[] };

  // 1. a follow-up for every free episode finished after starts_at
  // (LAUNCH 2026-12-10) SCARY_FOLLOWUP_NEW: "existing" (default) = only episodes finished before the cutoff start a new
  // follow-up, "off" = none, "on" = all as before. Follow-ups already started are never touched by this.
  const newMode = freeFlowMode("SCARY_FOLLOWUP_NEW");
  const until = newMode === "on" || newMode === "all" ? null : newMode === "off" ? startsAt : FREE_FLOWS_CUTOFF;
  let doneQ = admin.from("scary_runs").select("id, user_id, series_id, finished_at").eq("free", true).eq("status", "done").gte("finished_at", startsAt);
  if (until) doneQ = doneQ.lt("finished_at", until);
  const done = await rows(doneQ.order("finished_at", { ascending: true }).limit(500));
  const known = new Set((await byIds(done.map((r) => r.id), (c) => admin.from("scary_followups").select("run_id").in("run_id", c))).map((r) => r.run_id));
  const fresh = done.filter((r) => !known.has(r.id));
  const profiles = new Map((await byIds([...new Set(fresh.map((r) => r.user_id))], (c) => admin.from("profiles").select("id, email, email_updates").in("id", c))).map((p) => [p.id, p]));
  const creates: any[] = [];
  for (const r of fresh) {
    const prof = profiles.get(r.user_id);
    const address = checkEmailAddress(prof?.email ?? "");
    const stop = !address.ok ? "no_email" : skip.has(address.email) || address.email.endsWith("@tryzyvo.com") ? "owner" : prof?.email_updates === false ? "declined" : null;
    creates.push({ run_id: r.id, user_id: r.user_id, series_id: r.series_id, email: address.email || "-", done_at: r.finished_at, expires_at: expiresAt(r.finished_at), ...(stop ? { stopped_at: iso(now), stop_reason: stop } : {}) });
  }
  result.created = creates.length;
  if (!dry && creates.length) await rows(admin.from("scary_followups").upsert(creates, { onConflict: "run_id", ignoreDuplicates: true }).select("run_id"));

  // 2. a purchase stops the emails and keeps the episode for good
  const open = dry
    ? [...(await rows(admin.from("scary_followups").select("*").is("paid_at", null).is("expired_at", null).limit(1000))), ...creates]
    : await rows(admin.from("scary_followups").select("*").is("paid_at", null).is("expired_at", null).limit(1000));
  const live: any[] = [];
  const paidUsers = await buyers(open.map((f) => f.user_id));
  for (const f of open) {
    if (paidUsers.has(f.user_id)) {
      result.paid++;
      if (!dry) await admin.from("scary_followups").update({ paid_at: iso(), ...(f.stopped_at ? {} : { stopped_at: iso(), stop_reason: "paid" }), updated_at: iso() }).eq("run_id", f.run_id);
      continue;
    }
    live.push(f);
  }

  // 3. past the deadline, nothing bought: the video goes and episode 2 is locked (scary-api reads expired_at)
  for (const f of live.filter((x) => expiryDue({ expiresAt: x.expires_at, paidAt: x.paid_at, expiredAt: x.expired_at }, now))) {
    result.expired++;
    if (dry) continue;
    const { data: run } = await admin.from("scary_runs").select("video_path").eq("id", f.run_id).maybeSingle();
    if (run?.video_path) {
      const { error } = await admin.storage.from("scary-stories").remove([run.video_path]);
      if (error) { result.errors.push(`remove ${f.run_id}: ${error.message}`); continue; }
      await admin.from("scary_runs").update({ video_path: null, updated_at: iso() }).eq("id", f.run_id);
    }
    await admin.from("scary_followups").update({ expired_at: iso(), ...(f.stopped_at ? {} : { stopped_at: iso(), stop_reason: "done" }), updated_at: iso() }).eq("run_id", f.run_id);
    f.stopped_at = iso();
  }

  // 4. the emails that are due, oldest first, inside the caps
  const running = live.filter((f) => !f.stopped_at && !f.expired_at);
  const sends = await byIds(running.map((f) => f.run_id), (c) => admin.from("scary_followup_sends").select("*").in("run_id", c));
  const { count: last24 } = await admin.from("scary_followup_sends").select("run_id", { count: "exact", head: true }).not("resend_id", "is", null).gte("sent_at", iso(now - DAY));
  let room = Math.max(0, Math.min(Number(s.per_tick) || 25, (Number(s.daily_cap) || 300) - (last24 ?? 0)));
  const titles = new Map((await byIds([...new Set(running.map((f) => f.series_id))], (c) => admin.from("scary_series").select("id, title").in("id", c))).map((x) => [x.id, x.title]));
  for (const f of running) {
    const mine = sends.filter((x) => x.run_id === f.run_id).map((x) => ({ step: x.step, sentAt: x.sent_at, skipped: Boolean(x.skipped) }));
    const next = nextAction({ doneAt: f.done_at, stopped: Boolean(f.stopped_at) }, mine, now, { hasCode: Boolean(s.code) });
    if (next.wait) { result.waiting++; continue; }
    if (next.done) { if (!dry) await admin.from("scary_followups").update({ stopped_at: iso(), stop_reason: "done", updated_at: iso() }).eq("run_id", f.run_id); continue; }
    if (next.skip) { result.skipped++; if (!dry) await admin.from("scary_followup_sends").insert({ run_id: f.run_id, step: next.skip, skipped: next.why }); continue; }
    result.due.push({ step: next.send });
    if (dry || room <= 0) continue;
    const outcome = await sendStep(f, next.send!, titles.get(f.series_id), s.code);
    if (outcome === "sent") { result.sent++; room--; } else if (outcome !== "later") result.errors.push(outcome);
  }
  return result;
}

async function sendStep(f: any, step: number, title: string, code: string | null): Promise<string> {
  const claim: any = await claimEmail(admin, f.email, `scary_followup_${f.run_id}_${step}`, "account");
  if (!claim.ok) {
    if (FINAL_REASONS.has(claim.reason)) {
      if (claim.reason === "already_sent") await admin.from("scary_followup_sends").insert({ run_id: f.run_id, step, skipped: "already_sent" });
      else await admin.from("scary_followups").update({ stopped_at: iso(), stop_reason: "gate", gate_reason: claim.reason, updated_at: iso() }).eq("run_id", f.run_id);
      return `gate:${claim.reason}`;
    }
    return "later";
  }
  const mail = followupEmail(step, { runId: f.run_id, title, expiresAt: f.expires_at, code });
  const resendId = await sendClaimedEmailWithId(admin, {
    claimId: claim.id, to: f.email, userId: f.user_id, from: WELCOME_SENDER, replyTo: REPLY_TO.founder,
    subject: mail.subject, why: mail.why, render: mail.render, plain: true,
    tags: [{ name: "kind", value: `scary_followup_${step}` }, { name: "campaign", value: `scary_followup_${step}` }],
  });
  if (resendId === null) return "send failed";
  const { error } = await admin.from("scary_followup_sends").insert({ run_id: f.run_id, step, resend_id: resendId || "sent" });
  if (error) console.error("[scary-followup] bookkeeping failed after a send:", f.run_id, step, error.message);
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
  const all = await rows(admin.from("scary_followups").select("run_id, stop_reason, paid_at, expired_at, done_at").order("done_at", { ascending: false }).limit(2000));
  const sends = await byIds(all.map((f) => f.run_id), (c) => admin.from("scary_followup_sends").select("run_id, step, resend_id, skipped").in("run_id", c));
  return {
    settings: { on: s.on, startsAt: s.starts_at, code: s.code, dailyCap: s.daily_cap, perTick: s.per_tick },
    freeEpisodes: all.length, bought: all.filter((f) => f.paid_at).length, removed: all.filter((f) => f.expired_at).length,
    steps: [1, 2, 3].map((step) => ({ step, label: STEP_LABELS[step as 1 | 2 | 3], sent: sends.filter((x) => x.step === step && x.resend_id).length, skipped: sends.filter((x) => x.step === step && x.skipped).length })),
  };
}

async function ownerTest(user: any) {
  const to = checkEmailAddress(user.email ?? "");
  if (!to.ok) return { error: "No owner address" };
  const s = await settings();
  const sample = { runId: "00000000-0000-0000-0000-000000000000", title: "UNDER", expiresAt: iso(Date.now() + 22 * 3600000), code: s.code ?? "SCARY10" };
  const sent: any[] = [];
  for (const step of [1, 2, 3]) {
    const claim: any = await claimEmail(admin, to.email, `scary_followup_test_${step}_${Date.now()}`, "test");
    if (!claim.ok) { sent.push({ step, error: claim.reason }); continue; }
    const mail = followupEmail(step, sample);
    const id = await sendClaimedEmailWithId(admin, {
      claimId: claim.id, to: to.email, userId: user.id, from: WELCOME_SENDER, replyTo: REPLY_TO.founder,
      subject: `[TEST] ${mail.subject}`, why: mail.why, render: mail.render, plain: true, tags: [{ name: "kind", value: "scary_followup_test" }],
    });
    sent.push({ step, ok: id !== null });
  }
  return { to: to.email, sent };
}

async function setSwitch(on: boolean) {
  const s = await settings();
  const patch: any = { id: 1, on, updated_at: iso() };
  if (on && !s.starts_at) patch.starts_at = iso();
  await rows(admin.from("scary_followup_settings").upsert(patch, { onConflict: "id" }).select("id"));
  return { on, startsAt: patch.starts_at ?? s.starts_at };
}
async function setCode(code: unknown) {
  const c = typeof code === "string" && /^[A-Z0-9_-]{3,32}$/i.test(code.trim()) ? code.trim().toUpperCase() : null;
  await rows(admin.from("scary_followup_settings").update({ code: c, updated_at: iso() }).eq("id", 1).select("id"));
  return { code: c };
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
      // the proof copies, to the owner (the first ADMIN_EMAILS address) only: never to anyone else
      if (body?.action === "test") {
        const to = emails("ADMIN_EMAILS")[0];
        const { data: prof } = to ? await admin.from("profiles").select("id, email").ilike("email", to).limit(1).maybeSingle() : { data: null };
        if (!prof) return json({ error: "No owner profile" }, 404);
        return json(await ownerTest({ id: prof.id, email: prof.email }));
      }
      return json({ error: "Unknown action" }, 400);
    }
    const owner = await ownerOf(req);
    if (!owner) return json({ error: "Not found" }, 404, req);
    if (body?.action === "stats") return json(await stats(), 200, req);
    if (body?.action === "dry") return json(await tick(true), 200, req);
    if (body?.action === "test") return json(await ownerTest(owner), 200, req);
    if (body?.action === "switch") return json(await setSwitch(body?.on === true), 200, req);
    if (body?.action === "code") return json(await setCode(body?.code), 200, req);
    return json({ error: "Unknown action" }, 400, req);
  } catch (e) {
    console.error("[scary-followup] failed:", e instanceof Error ? e.message : e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500, req);
  }
});
