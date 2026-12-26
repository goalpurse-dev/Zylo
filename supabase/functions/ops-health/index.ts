// deno-lint-ignore-file no-explicit-any
// ops-health/index.ts — the owner's health check of every outside service (2026-10-26).
//
// Called every 10 minutes by the cron job ops-health (x-ops-secret; verify_jwt = false):
//   - reads each service: does it answer, its balance, how fast we use it, real users failing
//     (the owner's own accounts — ADMIN_EMAILS, CUTAWAY_TEST_USERS — never count)
//   - keeps a reading of the Runware and ElevenLabs balances every 30 minutes (provider_balance_history),
//     so "days left" comes from what was really used
//   - instant alert when a real problem is found (grouped by adminAlert.ts: once per 6 hours per kind)
//   - the daily email on the first tick from 9:00 Finnish time
//   POST { action: "tick" }                      the cron call
//   POST { action: "report", send?: true }       the report now (JSON; send: also email it, as a preview)
// Reads only: it never pauses, stops or retries anything.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { alertAdmin } from "../_shared/adminAlert.ts";
import { nextPacificMidnight, readVoiceRows, voiceStatus } from "../_shared/voice/status.js";
import { geminiAccessMode } from "../_shared/voice/provider.js";
import { readRunwareBalance } from "../_shared/runwareBalance.ts";
import { servicesFor, runpodLiveFrom, blenderOnFrom, countFailureKinds, dailyReport, maestroAlert, failureKind, helsinkiClock, instantAlerts, judge, ownerEmails, ratePerDay, REPORT_HOUR_HELSINKI, stuckJobsLines, summarizeBackup, streakAlarm, voiceAlarms } from "../_shared/opsHealth.js";

const SECRET = Deno.env.get("OPS_HEALTH_SECRET") ?? "";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const sum = (rows: any[] | null, k: string) => (rows ?? []).reduce((a, r) => a + Number(r?.[k] ?? 0), 0);

async function ping(url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<{ ok: boolean; status: number; body: any; error?: string }> {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    const body = await r.json().catch(() => null);
    // The error code too (OpenAI's "insufficient_quota"): it tells an empty balance from anything else.
    const code = typeof body?.error?.code === "string" ? body.error.code : "";
    return { ok: r.ok, status: r.status, body, error: r.ok ? undefined : `${r.status} ${code} ${String(body?.error?.message ?? body?.detail?.message ?? body?.message ?? "").slice(0, 120)}`.replace(/\s+/g, " ").trim() };
  } catch (e) {
    return { ok: false, status: 0, body: null, error: String((e as any)?.message ?? e).slice(0, 120) };
  }
}

export const OPENAI_PROBE = { model: "gpt-4o-mini", max_tokens: 1, messages: [{ role: "user", content: "ok" }] };

// One slow answer is not an outage (2026-11-05: two lone 10 s timeouts of OpenAI's models list sent
// alerts while every real OpenAI call that day worked): 30 s, then one more try for no answer or a 5xx.
// The second try is shorter so both fit in the cron's 60 s.
async function pingTwice(url: string, init: RequestInit = {}) {
  const first = await ping(url, init, 30_000);
  if (first.ok || (first.status >= 400 && first.status < 500)) return { ...first, tries: 1 };
  await new Promise((res) => setTimeout(res, 1000));
  return { ...(await ping(url, init, 25_000)), tries: 2 };
}

// The owner's own Long Form projects and user ids (their tests never count as real users failing).
async function ownerIds(): Promise<{ users: Set<string>; projects: Set<string> }> {
  const emails = ownerEmails(env("ADMIN_EMAILS"), env("CUTAWAY_TEST_USERS"));
  if (!emails.length) return { users: new Set(), projects: new Set() };
  const { data: profs } = await sb.from("profiles").select("id").in("email", emails);
  const users = new Set((profs ?? []).map((p: any) => p.id));
  const { data: projects } = users.size ? await sb.from("long_form_projects").select("id").in("user_id", [...users]) : { data: [] };
  return { users, projects: new Set((projects ?? []).map((p: any) => p.id)) };
}

async function history(provider: string, value: number | null, unit: string) {
  if (value == null) return [] as { balance: number; at: string }[];
  const { data: last } = await sb.from("provider_balance_history").select("at").eq("provider", provider).order("at", { ascending: false }).limit(1);
  if (!last?.[0] || Date.parse(last[0].at) < Date.now() - 30 * 60_000) await sb.from("provider_balance_history").insert({ provider, balance: value, unit });
  const { data } = await sb.from("provider_balance_history").select("balance, at").eq("provider", provider).gte("at", hoursAgo(72)).order("at");
  return (data ?? []).map((r: any) => ({ balance: Number(r.balance), at: r.at }));
}

// Our own cost records, per day over the last 7 days (until enough balance readings exist).
async function ledgerPerDay(provider: string): Promise<number> {
  const since = hoursAgo(7 * 24);
  // Summed 1,000 rows at a time (PostgREST returns at most 1,000 per call).
  const q = async (table: string, col: string, prov = true) => {
    let total = 0;
    for (let from = 0; from < 200_000; from += 1000) {
      let b = sb.from(table).select(col).gte("created_at", since);
      if (prov) b = b.eq("provider", provider);
      const { data, error } = await b.order("id").range(from, from + 999);
      if (error || !data) break;
      total += sum(data as any, col);
      if (data.length < 1000) break;
    }
    return total;
  };
  let usd = (await q("long_form_cost_ledger", "usd")) + (await q("fruit_ai_calls", "cost_usd")) + (await q("blocky_ai_calls", "cost_usd")) + (await q("cutaway_cost_ledger", "usd"));
  if (provider === "runware") usd += (await q("fruit_jobs", "cost_usd", false)) + (await q("blocky_jobs", "cost_usd", false));
  return usd / 7;
}

let voiceNow: any = null; // what this tick found out about the voices (tick() sends the alarms from it)

/** the last finished orders of each product (real users only), newest first, for the 3-in-a-row alarm */
async function lastOrders(real: (p: unknown, u?: unknown) => boolean) {
  const runs = async (table: string) => {
    const { data } = await sb.from(table).select("id,user_id,status,error_code,error_message,finished_at").eq("env", "prod").in("status", ["done", "failed"]).not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(40);
    return (data ?? []).filter((r: any) => real(null, r.user_id) && !["WORKER_RESTART", "REVIEW_EXPIRED"].includes(r.error_code)).map((r: any) => ({ id: r.id, ok: r.status === "done", code: r.error_code, message: r.error_message, at: r.finished_at }));
  };
  // Long Form: a project that got past its story plan counts as fine; one still at work is left out
  const { data: lf } = await sb.from("long_form_projects").select("id,user_id,status,updated_at").order("updated_at", { ascending: false }).limit(60);
  const longForm = (lf ?? []).filter((p: any) => real(p.id, p.user_id) && (/failed$/.test(p.status) || !/draft|setup|planning|queued/.test(p.status))).map((p: any) => ({ id: p.id, ok: !/failed$/.test(p.status), code: p.status, message: "", at: p.updated_at }));
  return { "In This Town": await runs("blocky_worlds_runs"), "Cutaway": await runs("cutaway_runs"), "Long Form": longForm };
}

async function collect() {
  const own = await ownerIds();
  const real = (projectId: unknown, userId?: unknown) => !(projectId && own.projects.has(String(projectId))) && !(userId && own.users.has(String(userId)));
  const out: Record<string, any> = {};
  // Started first: with its longer wait and retry it runs alongside the other checks.
  // A real request, the smallest there is (owner, 2026-11-05): the free models list answers fine with an
  // empty balance (OpenAI ran dry on 2026-10-27 and the report stayed green for 7 days). A 1-token answer
  // from the cheapest model, about $0.000002 a check; an empty balance answers 429 insufficient_quota.
  const openaiCheck = pingTwice("https://api.openai.com/v1/chat/completions", { method: "POST",
    headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify(OPENAI_PROBE) });

  // Runware: balance, rate, real users' failures in the last hour (Long Form scenes covered, failed tool jobs).
  {
    const balance = env("RUNWARE_API_KEY") ? await readRunwareBalance(env("RUNWARE_API_KEY")) : null;
    const points = await history("runware", balance, "usd");
    const measured = ratePerDay(points);
    const perDay = measured ?? await ledgerPerDay("runware");
    const { data: covered } = await sb.from("system_logs").select("details").eq("source", "render-long-form-scene").eq("event", "scene_covered").gte("created_at", hoursAgo(1)).limit(500);
    const { data: jobsFailed } = await sb.from("jobs").select("user_id, error_code, error").eq("provider", "runware").eq("status", "failed").gte("created_at", hoursAgo(1)).limit(500);
    const lf = (covered ?? []).filter((l: any) => real(l.details?.projectId));
    // A user out of their own credits (or past their free allowance) is not a Runware failure.
    const jf = (jobsFailed ?? []).filter((j: any) => real(null, j.user_id) && failureKind(j.error_code, j.error) !== "user");
    const { data: guard } = await sb.from("provider_balance_guard").select("paused, last_error").eq("provider", "runware").maybeSingle();
    // Why they failed, so the advice fits (only a money refusal says "top up"). A paused guard means
    // Runware refused us for money: every failure then counts as that.
    const failureKinds = countFailureKinds([
      ...lf.map((l: any) => ({ code: null, error: (l.details?.failures ?? []).join(" ") })),
      ...jf.map((j: any) => ({ code: j.error_code, error: j.error })),
    ]);
    if (guard?.paused) failureKinds.balance = Math.max(1, failureKinds.balance ?? 0); // the guard pauses only for money
    // One failed balance read is not an outage (it happened on the first tick, 2026-10-26): unknown, not red.
    // Real trouble shows as real users' failures or a paused guard.
    out.runware = { reachable: balance != null ? true : undefined, balance, unit: "usd", perDay, perDaySource: measured != null ? "measured" : "estimate",
      failures: lf.length + jf.length, failureKinds, failingUsers: new Set([...lf.map((l: any) => l.details?.projectId), ...jf.map((j: any) => j.user_id)]).size,
      note: guard?.paused ? `drawing paused (${String(guard.last_error ?? "").slice(0, 60)})` : undefined };
  }

  // ElevenLabs: the plan's characters left, when the quota resets, the rate, real users' voice failures.
  {
    const r = await ping("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": env("ELEVENLABS_KEY") } });
    const left = r.ok ? Math.max(0, Number(r.body?.character_limit ?? 0) - Number(r.body?.character_count ?? 0)) : null;
    const used = r.ok ? Number(r.body?.character_count ?? 0) : null;
    const points = used != null ? (await history("elevenlabs_used", used, "characters")).map((p) => ({ balance: -p.balance, at: p.at })) : [];
    const measured = ratePerDay(points);
    let perDay = measured;
    if (perDay == null) {
      const { data: v } = await sb.from("long_form_narration_audio_versions").select("provider_metadata").gte("created_at", hoursAgo(7 * 24)).limit(2000);
      perDay = (v ?? []).reduce((a: number, x: any) => a + Number(x.provider_metadata?.characterCount ?? 0), 0) / 7;
    }
    const resetUnix = Number(r.body?.next_character_count_reset_unix ?? 0);
    const { data: vl } = await sb.from("system_logs").select("event, details").eq("source", "generate-long-form-narration-audio").in("event", ["narration_failed", "narration_paused"]).gte("created_at", hoursAgo(1)).limit(500);
    const bad = (vl ?? []).filter((l: any) => real(l.details?.projectId) && (l.event === "narration_failed" || /\b40[123]\b|quota_exceeded|insufficient|payment|invalid_api_key/i.test(String(l.details?.error ?? "")) || Number(l.details?.tries ?? 0) >= 3));
    // A key without the user_read permission can't read the plan: then "working" comes from a
    // voiceover that finished lately, and the balance is unknown (the report says how to fix it).
    // what the last real voice calls were told (also when the balance can't be read: that hid the outage of 20-26 December)
    const rows = await readVoiceRows(sb), status = voiceStatus(rows, { elevenLeft: left });
    const since = nextPacificMidnight() - 24 * 3600_000, calls: Record<string, number> = {};
    for (const v of rows as any[]) if (v.details?.provider === "gemini" && v.event === "ok" && Date.parse(v.created_at) >= since) { const k = /lite/.test(String(v.details.model)) ? "lite" : "flash"; calls[k] = (calls[k] ?? 0) + Number(v.details.calls ?? 1); }
    const onGemini = geminiAccessMode(env("GEMINI_TTS_ACCESS")) === "all";
    // (the Cutaway worker has no database: one call per finished video)
    if (onGemini) { const { count } = await sb.from("cutaway_runs").select("id", { count: "exact", head: true }).eq("status", "done").gte("finished_at", new Date(since).toISOString()); if (count) calls.lite = (calls.lite ?? 0) + count; }
    voiceNow = { status, calls, limit: Number(env("GEMINI_TTS_DAILY_LIMIT")) || 100, eleven: left != null ? { left, total: Number(r.body?.character_limit ?? 0) } : null, customersOnGemini: onGemini, orders: await lastOrders(real) };
    const g = status.gemini as any, heard = (rows as any[]).some((v) => v.details?.provider === "gemini");
    out.gemini = { reachable: !g.ok && g.kind === "quota" ? false : heard && g.ok ? true : undefined, error: g.kind === "quota" ? `402 ${g.why}` : undefined, unit: "usd",
      note: [onGemini ? "on for customers" : "on for the owner only", `voice calls today: ${Object.entries(calls).map(([k, n]) => `${n} ${k}`).join(", ") || "none"}`, !g.ok && g.kind === "daily" ? "daily limit used up" : null].filter(Boolean).join(" · ") };
    const noPermission = r.status === 401 && /user_read|permission/i.test(String(r.error ?? ""));
    let reachable: boolean | undefined = r.ok;
    if (noPermission) {
      const { count } = await sb.from("long_form_narration_audio_versions").select("id", { count: "exact", head: true }).eq("status", "ready").gte("updated_at", hoursAgo(12));
      reachable = (count ?? 0) > 0 ? true : undefined;
    }
    const lastEleven = (rows as any[]).find((v) => v.details?.provider === "elevenlabs" && v.details?.kind !== "input");
    const refused = left == null && lastEleven?.event === "failed" && lastEleven.details?.kind === "quota";
    if (refused) reachable = false;
    out.elevenlabs = { reachable, error: refused ? `402 ${lastEleven.message}` : noPermission ? undefined : r.error, balance: left, unit: "characters", perDay, perDaySource: measured != null ? "measured" : "estimate",
      resetsInDays: resetUnix ? Math.max(0, (resetUnix * 1000 - Date.now()) / 864e5) : undefined, failures: bad.length, failingUsers: new Set(bad.map((l: any) => l.details?.projectId)).size,
      note: r.ok ? `plan ${r.body?.tier ?? "?"}` : noPermission ? "credits left can't be read: give our ElevenLabs API key the \"User: read\" permission (or make a new key with it)" : undefined };
  }

  // OpenAI / Anthropic: no balance can be read with an API key; do they answer, what we spend.
  {
    const r = await openaiCheck;
    // How often Claude stood in for OpenAI (the old backup's log rows, before 2026-12-12): since the last tick → the alert
    // "OpenAI is failing, Claude is covering"; the last 24 h → the daily report.
    const { count: covered } = await sb.from("system_logs").select("id", { count: "exact", head: true }).eq("source", "openai-backup").eq("event", "backup_used").gte("created_at", hoursAgo(24));
    const { data: lately } = await sb.from("system_logs").select("event, details").eq("source", "openai-backup").in("event", ["backup_used", "backup_failed"]).gte("created_at", hoursAgo(10 / 60)).limit(1000);
    const backup = summarizeBackup(lately ?? []);
    out.openai = { reachable: r.ok, error: r.error, tries: r.tries, ...backup, perDay: await ledgerPerDay("openai"), perDaySource: "estimate", unit: "usd",
      note: [r.ok ? "has credit (a real 1-token request answered)" : null, covered ? `Claude covered ${covered} OpenAI call${covered === 1 ? "" : "s"} in 24 h` : null, "keep auto recharge on"].filter(Boolean).join(" · ") };
  }
  {
    // The token count endpoint is free and needs the same permission as real requests (the models
    // list answered "invalid x-api-key" for a key that writes fine, 2026-10-26).
    const r = await ping("https://api.anthropic.com/v1/messages/count_tokens", { method: "POST", headers: { "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-4-5-20251001", messages: [{ role: "user", content: "ping" }] }) });
    // Since 2026-12-12 every former OpenAI text call runs on Claude (ai.js); when Claude fails, OpenAI covers
    // while its key is still set. ai.js logs each switch (source "ai"): since the last tick → the alert.
    const { count: covered } = await sb.from("system_logs").select("id", { count: "exact", head: true }).eq("source", "ai").eq("event", "backup_used").gte("created_at", hoursAgo(24));
    const { data: lately } = await sb.from("system_logs").select("event, details").eq("source", "ai").in("event", ["backup_used", "backup_failed"]).gte("created_at", hoursAgo(10 / 60)).limit(1000);
    out.anthropic = { reachable: r.ok, error: r.error, ...summarizeBackup(lately ?? []), perDay: await ledgerPerDay("anthropic"), perDaySource: "estimate", unit: "usd",
      note: ["balance can't be read by API: keep auto-reload on", covered ? `OpenAI covered ${covered} Claude call${covered === 1 ? "" : "s"} in 24 h` : null].filter(Boolean).join(" · ") };
  }
  // Fly.io: the renderer app answers.
  {
    const app = env("FLY_RENDER_APP");
    const r = app ? await ping(`https://api.machines.dev/v1/apps/${app}/machines`, { headers: { Authorization: `Bearer ${env("FLY_API_TOKEN")}` } }) : { ok: false, error: "FLY_RENDER_APP not set" } as any;
    out.fly = { reachable: r.ok, error: r.error, perDay: await ledgerPerDay("fly"), perDaySource: "estimate", unit: "usd" };
  }
  // RunPod (Cutaway, owner tests only): balance and spend per hour.
  {
    // one RunPod account for Blocky Worlds (gm9eqdkuyc2ofs) and Cutaway: either key reads the same balance
    const key = env("BLOCKY_WORLDS_RUNPOD_API_KEY") || env("CUTAWAY_RUNPOD_API_KEY");
    const r = key ? await ping("https://api.runpod.io/graphql", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: "query { myself { clientBalance currentSpendPerHr } }" }) }) : { ok: false, error: "no key" } as any;
    const me = r.body?.data?.myself;
    out.runpod = { reachable: r.ok && !!me, error: r.ok && !me ? "no balance in the answer" : r.error, balance: me ? Number(me.clientBalance) : null, unit: "usd",
      perDay: me ? Math.max(Number(me.currentSpendPerHr ?? 0) * 24, await ledgerPerDay("runpod")) : null, perDaySource: "estimate" };
  }
  // Resend: emails are going out (delivered events in the last 2 days).
  {
    const { count } = await sb.from("email_events").select("id", { count: "exact", head: true }).eq("type", "email.delivered").gte("created_at", hoursAgo(48));
    const { count: sends } = await sb.from("email_sends").select("id", { count: "exact", head: true }).gte("sent_at", hoursAgo(48));
    out.resend = { reachable: (count ?? 0) > 0 || (sends ?? 0) > 0 ? true : undefined, note: `${sends ?? 0} emails to users in 2 days` };
  }
  // Stripe: answers.
  {
    const r = await ping("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}` } });
    out.stripe = { reachable: r.ok, error: r.error };
  }
  out.supabase = { reachable: true, note: "this check runs on it" };
  {
    const r = await fetch("https://www.tryzyvo.com/", { signal: AbortSignal.timeout(10_000) }).then((x) => ({ ok: x.ok, status: x.status })).catch((e) => ({ ok: false, status: 0, e: String(e) }));
    out.vercel = { reachable: r.ok, error: r.ok ? undefined : `tryzyvo.com answered ${r.status}` };
  }
  // RunPod is live (red alerts) once Blocky Worlds is open beyond the owner (BLOCKY_WORLDS_ACCESS allowlist / everyone)
  return servicesFor({ runpodLive: runpodLiveFrom(env("BLOCKY_WORLDS_ACCESS")), blenderOn: blenderOnFrom(env("BLOCKY_WORLDS_RENDER_ENGINE")) }).filter((s) => s.checked).map((service) => {
    const state = out[service.id] ?? {};
    return { service, state, judged: judge(service, state) };
  });
}

// Jobs the sweeper refunded as stuck in the last 24 h (they no longer get an email each).
async function stuckLines(): Promise<string[]> {
  const { data, error } = await sb.from("system_logs").select("tool_key, details").eq("source", "generation-sweeper").eq("event", "stuck_job_refunded").gte("created_at", hoursAgo(24)).limit(1000);
  return error ? ["Stuck jobs in the last 24 hours: could not be read."] : stuckJobsLines(data ?? []);
}

async function tick() {
  const results = await collect();
  const alerts = instantAlerts(results);
  for (const a of alerts) await alertAdmin(a.subject, a.text, "ops-health"); // grouped: once per 6 h per kind
  // the voices close to a limit, and 3 orders in a row failing for the same reason (owner 2026-12-26)
  const extra = voiceNow ? [...voiceAlarms(voiceNow), ...Object.entries(voiceNow.orders).map(([p, o]) => streakAlarm(p, o as any)).filter(Boolean)] as { subject: string; text: string }[] : [];
  for (const a of extra) await alertAdmin(a.subject, a.text, "ops-health");
  // Maestro: our own ping + the browsers that couldn't reach it since the last tick
  try {
    const mPing = await ping(`${env("SUPABASE_URL")}/functions/v1/maestro-api`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "status" }) });
    const { count: mReports } = await sb.from("marketing_events").select("id", { count: "exact", head: true }).eq("event", "maestro_unreachable").gte("created_at", hoursAgo(10 / 60));
    const m = maestroAlert({ ping: mPing, reports: mReports ?? 0 });
    if (m) await alertAdmin(m.subject, m.text, "ops-health");
  } catch (e) { console.error("[ops-health] maestro check", e); }
  const now = new Date().toISOString();
  const clock = helsinkiClock(now);
  let reportSent = false;
  if (clock.hour === REPORT_HOUR_HELSINKI) {
    const { data: done } = await sb.from("system_logs").select("id").eq("source", "ops-health").eq("event", "daily_report").eq("message", clock.date).limit(1);
    if (!done?.length) {
      await sb.from("system_logs").insert({ source: "ops-health", level: "info", event: "daily_report", message: clock.date, details: { red: results.filter((r) => r.judged.red.length).map((r) => r.service.id) } });
      const rep = dailyReport(results, now, await stuckLines());
      reportSent = await alertAdmin(`${rep.subject} — ${clock.date}`, rep.text, "ops-health");
    }
  }
  return { alerts: [...alerts, ...extra].map((a) => a.subject), reportSent, red: results.filter((r) => r.judged.red.length).map((r) => r.service.id) };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SECRET || req.headers.get("x-ops-secret") !== SECRET) return json({ error: "Unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  try {
    if (body?.action === "report") {
      const results = await collect();
      const rep = dailyReport(results, new Date().toISOString(), await stuckLines());
      const sent = body?.send === true ? await alertAdmin(`[preview] ${rep.subject}`, rep.text, "ops-health") : false;
      return json({ sent, subject: rep.subject, text: rep.text, results: results.map((r) => ({ id: r.service.id, red: r.judged.red, left: r.judged.left, state: r.state })) });
    }
    return json({ ok: true, ...(await tick()) });
  } catch (e) {
    console.error("[ops-health] failed:", String((e as any)?.message ?? e));
    return json({ error: "failed" }, 500);
  }
});
