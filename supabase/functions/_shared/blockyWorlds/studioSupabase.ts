// deno-lint-ignore-file no-explicit-any
// Blocky Worlds STUDIO ENGINE: the Supabase side (blocky-worlds-api and blocky-worlds-render). studioRuns.js decides;
// this file reads and writes the tables, and sends "your video is ready" through the ONE email gate (userEmail.ts:
// claim_email_send first, category "account", once per run). The worker itself never sends email and holds no Resend key.
//
// Function secrets read here:
//   BLOCKY_WORLDS_ENGINE=studio        new videos are made by the Studio worker (studio.js engineFrom)
//   BLOCKY_WORLDS_READY_EMAIL=on       the ready email (default off)
import { makeStudioRuns, studioFailAlert } from "./studioRuns.js";
import { readyEmail, readyEmailKind, readyEmailOn, READY_WHY, reviewReminderEmail, reviewReminderKind, studioQueue, workerAlive } from "./studio.js";
import { claimEmail, FINAL_REASONS, sendClaimedEmail } from "../userEmail.ts";
import { checkEmailAddress, REPLY_TO, WELCOME_SENDER } from "../emailRules.js";
import { alertOnce } from "../adminAlert.ts";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const TERMINAL = "(done,failed)";
const now = () => new Date().toISOString();

export function studioDb(admin: any) {
  return {
    async liveStudioRuns(limit: number) {
      const { data, error } = await admin.from("blocky_worlds_runs").select("id,user_id,title,status,engine,created_at,claimed_at,heartbeat_at,stage_at,progress:render->progress,review:render->review,worker_id,credits_charged,refunded_at,length_sec")
        .eq("engine", "studio").not("status", "in", TERMINAL).is("deleted_at", null).order("created_at").limit(limit);
      if (error) throw new Error(`studio runs: ${error.message}`);
      return data ?? [];
    },
    async updateRun(id: string, patch: any, guard: any = {}) {
      let q = admin.from("blocky_worlds_runs").update({ ...patch, updated_at: now() }).eq("id", id);
      if (guard.notTerminal) q = q.not("status", "in", TERMINAL);
      if (guard.worker) q = q.eq("worker_id", guard.worker);
      const { data, error } = await q.select("id").maybeSingle();
      if (error) throw new Error(`studio run update: ${error.message}`);
      return data ?? null;
    },
    async refund(runId: string) {
      const { data, error } = await admin.rpc("blocky_worlds_refund", { p_run: runId });
      if (error) throw new Error(error.message);
      return Number(data) || 0;
    },
    async alert(key: string, subject: string, text: string) { await alertOnce(admin, key, 3600, subject, text); },
    async doneUnnotified(limit: number) {
      const since = new Date(Date.now() - 86400000).toISOString();
      const { data, error } = await admin.from("blocky_worlds_runs").select("id,user_id,title,status,engine,finished_at,notified_at,deleted_at,length_sec")
        .eq("engine", "studio").eq("status", "done").is("notified_at", null).is("deleted_at", null).gt("finished_at", since).order("finished_at").limit(limit);
      if (error) throw new Error(`studio done runs: ${error.message}`);
      return data ?? [];
    },
    async markNotified(id: string) {
      const { data } = await admin.from("blocky_worlds_runs").update({ notified_at: now() }).eq("id", id).is("notified_at", null).select("id").maybeSingle();
      return data ?? null;
    },
  };
}

/**
 * One ready email through the gate: true = done with this run (sent, or a final "never" from the gate: no consent
 * needed for an account email, but a suppressed / bad address is final), false = try again on the next sweep.
 */
export async function sendReadyEmail(admin: any, run: any): Promise<boolean> {
  const { data: u } = await admin.auth.admin.getUserById(run.user_id);
  const address = checkEmailAddress(u?.user?.email ?? "");
  if (!address.ok) return true;
  const claim = await claimEmail(admin, address.email, readyEmailKind(run.id), "account");
  if (!claim.ok) return FINAL_REASONS.has(claim.reason);
  const mail = readyEmail({ title: run.title });
  return await sendClaimedEmail(admin, {
    claimId: claim.id, to: address.email, userId: run.user_id, from: WELCOME_SENDER, replyTo: REPLY_TO.founder,
    subject: mail.subject, why: READY_WHY, render: mail.render,
    tags: [{ name: "kind", value: "blocky_worlds_ready" }],
  });
}

/** (owner 2026-11-28) THE DIRECTOR REVIEW left alone: a reminder email after 24 h; after 72 h the engine's own suggested
 *  fixes on the flagged shots and the video ("autofix" + "continue" in its review_in.json, the run back in line) */
export async function sweepReviews(admin: any, now = Date.now()) {
  const { data, error } = await admin.from("blocky_worlds_runs").select("id,user_id,title,status,render,worker_id").eq("engine", "studio").eq("status", "plan").eq("studio_stage", "review").is("worker_id", null).is("deleted_at", null).limit(50);
  if (error) throw error;
  let reminded = 0, finished = 0;
  for (const run of data ?? []) {
    const rv = run.render?.review; if (!rv?.paused || rv.resume) continue;
    const since = Date.parse(rv.at ?? rv.since ?? ""); if (!since) continue;
    if (now - since > 72 * 3600_000 && !rv.auto) {
      const p = `threejs-live/${run.id}/review_in.json`;
      let cur: any = { actions: [] }; try { const { data: f } = await admin.storage.from("blocky-worlds-renders").download(p); if (f) cur = JSON.parse(await f.text()); } catch { /* none */ }
      cur.actions = [...(cur.actions ?? []), { id: `auto-${now}`, kind: "autofix" }, { id: `auto-go-${now}`, kind: "continue" }];
      await admin.storage.from("blocky-worlds-renders").upload(p, new Blob([JSON.stringify(cur)], { type: "application/json" }), { upsert: true, contentType: "application/json" });
      const { error: e2 } = await admin.from("blocky_worlds_runs").update({ status: "queued", render: { ...run.render, review: { ...rv, resume: true, auto: new Date(now).toISOString() } }, updated_at: new Date(now).toISOString() }).eq("id", run.id).eq("status", "plan").is("worker_id", null);
      if (!e2) finished++;
    } else if (now - since > 24 * 3600_000 && !rv.reminded) {
      let sent = false;
      try {
        const { data: u } = await admin.auth.admin.getUserById(run.user_id);
        const address = checkEmailAddress(u?.user?.email ?? "");
        if (address.ok) {
          const claim = await claimEmail(admin, address.email, reviewReminderKind(run.id), "account");
          if (claim.ok) { const mail = reviewReminderEmail({ title: run.title }); sent = !!(await sendClaimedEmail(admin, { claimId: claim.id, to: address.email, userId: run.user_id, from: WELCOME_SENDER, replyTo: REPLY_TO.founder, subject: mail.subject, why: READY_WHY, render: mail.render, tags: [{ name: "kind", value: "blocky_worlds_review_reminder" }] })); }
          else sent = FINAL_REASONS.has(claim.reason);
        } else sent = true;
      } catch (e) { console.error("[blocky-worlds-studio] review reminder", (e as any)?.message ?? e); }
      if (sent) { await admin.from("blocky_worlds_runs").update({ render: { ...run.render, review: { ...rv, reminded: new Date(now).toISOString() } } }).eq("id", run.id).eq("status", "plan").is("worker_id", null); reminded++; }
    }
  }
  // a review VISIT whose worker went quiet (a crash, a lost machine): the review goes back to waiting, never failed
  let kept = 0;
  const { data: act } = await admin.from("blocky_worlds_runs").select("id,render,heartbeat_at,status").eq("engine", "studio").not("status", "in", "(done,failed)").eq("render->review->>active", "true").is("deleted_at", null).limit(20);
  for (const run of act ?? []) { const beat = Date.parse(run.heartbeat_at ?? ""); if (beat && now - beat < 10 * 60_000) continue;
    const { error: e3 } = await admin.from("blocky_worlds_runs").update({ status: "plan", worker_id: null, studio_stage: "review", render: { ...run.render, review: { ...run.render.review, paused: true, resume: false, active: false, at: new Date(now).toISOString(), broke: "the worker went quiet" } } }).eq("id", run.id); if (!e3) kept++; }
  return { reminded, finished, kept };
}
/** the sweeper's Studio pass (pg_cron every minute): dead workers / stuck runs -> failed + refunded; ready emails */
export async function sweepStudio(admin: any) {
  try { const rv = await sweepReviews(admin); if (rv.reminded || rv.finished) console.log("[blocky-worlds-studio] reviews", rv); } catch (e) { console.error("[blocky-worlds-studio] review pass", (e as any)?.message ?? e); }
  const runs = makeStudioRuns({ db: studioDb(admin), log: (...a: unknown[]) => console.log("[blocky-worlds-studio]", ...a) });
  const swept = await runs.sweep();
  const mail = readyEmailOn((k: string) => env(k)) ? await runs.notifyReady((run: any) => sendReadyEmail(admin, run)) : { sent: 0, off: true };
  // the worker has no Resend key: the runs IT failed in the last ~90 s are mailed to the owner here (alertOnce: one email
  // per failure code an hour; the sweeper's own failures were mailed by failRun already)
  let alerted = 0;
  try {
    const since = new Date(Date.now() - 90000).toISOString();
    const { data } = await admin.from("blocky_worlds_runs").select("id,title,error_code,error_message,credits_refunded,worker_id")
      .eq("engine", "studio").eq("status", "failed").not("worker_id", "is", null).gt("finished_at", since).limit(20);
    for (const r of data ?? []) {
      if (["QUEUE_TIMEOUT", "WORKER_LOST", "TIMEOUT"].includes(r.error_code)) continue; // the sweeper's own: mailed already
      // THE CUSTOMER GATE (owner 2026-11-21: "refund the credits automatically and email me"): one email PER RUN (not one
      // per code an hour), with the pass share and the top failing reasons (the run's error message: studioRuns.js studioFailAlert)
      const m = studioFailAlert(r);
      await alertOnce(admin, m.key, 3600, m.subject, m.text);
      alerted++;
    }
  } catch (e: any) { console.error("[blocky-worlds-studio] failure alerts:", e?.message ?? e); }
  return { ...swept, ...mail, alerted };
}

/** start refuses before any charge unless a Studio worker said hello lately (any error: refused, fail closed) */
export async function studioWorkerAlive(admin: any): Promise<boolean> {
  const { data, error } = await admin.from("blocky_worlds_workers").select("id,seen_at").order("seen_at", { ascending: false }).limit(5);
  if (error) { console.error("[blocky-worlds-studio] workers:", error.message); return false; }
  return workerAlive(data ?? []);
}

/** { [runId]: { queuePosition, etaSec, doneEtaSec } } for working Studio runs (bookkeeping: any error -> {}) */
export async function studioQueueInfo(admin: any, runs: any[]): Promise<Record<string, any>> {
  try {
    const mine = runs.filter((r) => r.engine === "studio" && !["done", "failed"].includes(r.status));
    if (!mine.length) return {};
    const { data, error } = await admin.from("blocky_worlds_runs").select("id,status,worker_id,created_at,length_sec,render").eq("engine", "studio").eq("status", "queued").is("deleted_at", null).order("created_at").limit(100);
    if (error) return {};
    return Object.fromEntries(mine.map((r) => [r.id, studioQueue(r, data ?? [])]));
  } catch { return {}; }
}
