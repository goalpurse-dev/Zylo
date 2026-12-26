// WHICH VOICE SERVICE WORKS RIGHT NOW (2026-12-26, after 6 days of orders that failed on an empty ElevenLabs account).
// Every real voice call that answers or is refused leaves one system_logs row (source "voice"); the order checks (before a
// charge), the worker's health file and the owner's alarms (ops-health) all read the same rows through voiceStatus().
// Plain JS: Deno (edge functions) and Node (workers).
import { creditsLeft, geminiAccessMode, voiceFailure } from "./provider.js";

export const VOICE_LOG = "voice";
export const RECHECK_MIN = 30;                 // a service out of credits is tried again after this long
export const VOICE_LOOKBACK_H = 26;            // a daily limit lasts at most a day
const FAIL_STREAK = 3, STREAK_MIN = 15;        // short hiccups count as down only when 3 in a row happened just now

/** one outcome -> the system_logs row. error: null = it worked. */
export function voiceRow({ provider, template, error = null, model = null, calls = 1 }) {
  const message = error ? String(error?.message ?? error).slice(0, 300) : null;
  return { source: VOICE_LOG, level: error ? "warn" : "info", event: error ? "failed" : "ok", message: message ?? `${provider} ok`,
    details: { provider, template, model, calls, ...(error ? { kind: voiceFailure(error), left: creditsLeft(message) } : {}) } };
}

/** the next midnight in California (Google's daily limits start again then) */
export function nextPacificMidnight(now = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now)).map((x) => [x.type, Number(x.value)]));
  return Math.ceil((now + (86400 - (p.hour * 3600 + p.minute * 60 + p.second)) * 1000) / 60000) * 60000;
}

/**
 * rows: the voice rows, newest first. elevenLeft: the credits left when the account could be read, else null.
 * -> { gemini: { ok, why, until }, elevenlabs: { ok, why, until, left } }
 */
export function voiceStatus(rows, { now = Date.now(), elevenLeft = null, needCredits = 1000 } = {}) {
  const of = (provider) => {
    const mine = (rows ?? []).filter((r) => r.details?.provider === provider && r.details?.kind !== "input"), last = mine[0];
    if (!last || last.event === "ok") return { ok: true, why: null, until: null };
    const at = Date.parse(last.created_at), why = String(last.message ?? "").slice(0, 200), kind = last.details?.kind;
    if (kind === "daily" || kind === "quota") {
      const until = kind === "daily" ? nextPacificMidnight(at) : at + RECHECK_MIN * 60_000;
      return { ok: now >= until, kind, why, until: new Date(until).toISOString() };
    }
    const streak = mine.slice(0, FAIL_STREAK), until = at + STREAK_MIN * 60_000;
    const down = streak.length === FAIL_STREAK && streak.every((r) => r.event === "failed") && now < until;
    return { ok: !down, kind: down ? "transient" : null, why, until: down ? new Date(until).toISOString() : null };
  };
  const elevenlabs = { ...of("elevenlabs"), left: elevenLeft };
  // a balance we can read beats what the last call said (a top-up counts at once)
  if (elevenLeft != null) Object.assign(elevenlabs, elevenLeft >= needCredits ? (elevenlabs.kind === "quota" ? { ok: true, why: null, until: null } : {}) : { ok: false, kind: "quota", why: `${elevenLeft} credits left`, until: null });
  return { gemini: of("gemini"), elevenlabs };
}

/** can a customer's order get a voice now? Gemini counts only when it is on for everyone and its key is set. */
export function customerVoice(status, { mode, geminiKey }) {
  const gemini = geminiAccessMode(mode) === "all" && Boolean(geminiKey) && status.gemini.ok;
  return { ok: gemini || status.elevenlabs.ok, gemini, elevenlabs: status.elevenlabs.ok };
}

/** supabase-js helpers (edge functions). Neither ever throws: a log or a check that fails never stops a video. */
export async function logVoice(admin, row) { try { await admin.from("system_logs").insert(voiceRow(row)); } catch { /* never fatal */ } }
export async function readVoiceRows(admin, now = Date.now()) {
  // (the Cutaway render worker has no database: its voice refusals are read from its failed runs)
  let cutaway = [];
  try {
    const { data } = await admin.from("cutaway_runs").select("finished_at,error_message").eq("env", "prod").eq("error_code", "PROVIDER_BALANCE").gte("finished_at", new Date(now - VOICE_LOOKBACK_H * 3600_000).toISOString()).order("finished_at", { ascending: false }).limit(20);
    cutaway = (data ?? []).filter((r) => /^voice failed/i.test(String(r.error_message ?? ""))).map((r) => ({ ...voiceRow({ provider: "elevenlabs", template: "cutaway", error: r.error_message }), created_at: r.finished_at }));
  } catch { /* the other rows still count */ }
  try {
    const { data } = await admin.from("system_logs").select("created_at,event,message,details").eq("source", VOICE_LOG).gte("created_at", new Date(now - VOICE_LOOKBACK_H * 3600_000).toISOString()).order("created_at", { ascending: false }).limit(200);
    return [...(data ?? []), ...cutaway].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  } catch { return cutaway; }
}
/** before a charge: { ok, why }. Reads the rows only (no call to a voice service); an unreadable log never blocks an order. */
export async function voiceGate(admin, { mode, geminiKey, now = Date.now() }) {
  const status = voiceStatus(await readVoiceRows(admin, now), { now }), can = customerVoice(status, { mode, geminiKey });
  return { ok: can.ok, why: can.ok ? null : `gemini: ${status.gemini.why ?? "not on for customers"} | elevenlabs: ${status.elevenlabs.why}` };
}
export const VOICE_DOWN_MESSAGE = "Our voice service is down right now, so we can't make your video. Nothing was charged. Please try again in an hour.";
