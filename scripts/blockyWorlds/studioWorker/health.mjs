// ORDER HEALTH (owner 2026-12-02: "before charging any order, check that a GPU machine can start, Claude answers and the
// voice key works ... if 3 orders in a row fail for the same reason, alert me and show the outage message on new orders").
//   threejs-live/_status/health.json  every ~5 min from an idle worker: Claude (a tiny Haiku call), the voice account's
//                                     credits left (ElevenLabs subscription, free), the RunPod balance, the GPU engine bundle's
//                                     download link (fetched); the API refuses an order before the charge when one is bad
//   threejs-live/_status/streak.json  the last paid orders' outcomes; 3 failures in a row for the same reason ->
//   threejs-live/_status/outage.json  { on, why, since, until (30 min) } + an alert to the owner; the API refuses new orders
//                                     while it is on; a finished order clears it; after 30 min one order may try again
import { geminiSpeak } from "../../../supabase/functions/_shared/voice/provider.js";
import { customerVoice, VOICE_LOG, VOICE_LOOKBACK_H, voiceRow, voiceStatus } from "../../../supabase/functions/_shared/voice/status.js";

const STATUS = "blocky-worlds-renders/threejs-live/_status";
const H = () => ({ Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: process.env.SUPABASE_SERVICE_ROLE_KEY });
const url = (name) => `${process.env.SUPABASE_URL}/storage/v1/object/${STATUS}/${name}`;
async function readJson(name) { try { const r = await fetch(`${url(name)}?t=${Date.now()}`, { headers: H() }); return r.ok ? await r.json() : null; } catch { return null; } }
async function writeJson(name, body) { try { await fetch(url(name), { method: "POST", headers: { ...H(), "Content-Type": "application/json", "x-upsert": "true" }, body: JSON.stringify(body) }); } catch { /* never fatal */ } }

/** the reason class of a failed order (the same class 3 times in a row = an outage) */
export function failClass(code, message) {
  const m = `${code ?? ""} ${message ?? ""}`;
  if (/no working GPU pod|BOOT FAILED|render pod|RunPod|GPU service/i.test(m)) return "gpu";
  if (/VOICE|ElevenLabs|quota_exceeded/i.test(m)) return "voice";
  if (/anthropic|credit balance|planner failed|claude|overloaded|rate.?limit/i.test(m)) return "claude";
  return null;   // anything else (a story the engine refused, a restart) is not an outage (ops-health still counts 3 in a row)
}

/** after a paid order (not a free preview): the streak, the outage switch, the alert */
export async function afterOrder({ run, result, db, say = console.log }) {
  if (run?.render?.preview) return;
  const s = (await readJson("streak.json")) ?? { cls: null, n: 0, runs: [] };
  if (result?.ok) {
    if (s.n || (await readJson("outage.json"))?.on) { await writeJson("streak.json", { cls: null, n: 0, runs: [], at: new Date().toISOString() }); await writeJson("outage.json", { on: false, cleared: new Date().toISOString(), by: run.id }); say("health: an order finished: the outage switch is off"); }
    return;
  }
  const cls = failClass(result?.code, result?.message); if (!cls) return;
  const n = s.cls === cls ? s.n + 1 : 1, runs = [...(s.cls === cls ? s.runs : []), run.id].slice(-5);
  await writeJson("streak.json", { cls, n, runs, at: new Date().toISOString() });
  if (n >= 3) {
    const now = Date.now(), was = await readJson("outage.json");
    await writeJson("outage.json", { on: true, why: cls, since: was?.on ? was.since : new Date(now).toISOString(), until: new Date(now + 30 * 60_000).toISOString(), runs });
    if (!was?.on) await db.alert?.(`itt_outage_${cls}`, `In This Town orders stopped: ${n} failed in a row (${cls})`, `The last ${n} paid orders failed for the same reason (${cls}): ${runs.join(", ")}. New orders now see "We're having a short outage, try again soon" and are not charged. Every 30 minutes one order may try again; a finished order switches this off. Last error: ${String(result?.message ?? "").slice(0, 400)}`).catch(() => {});
    say(`health: OUTAGE ON (${cls}, ${n} in a row): new orders are refused before the charge`);
  }
}

/** the voice services as the last real calls left them. A Gemini that was refused is asked again with one word (a
 *  thousandth of a cent) once its wait is over, so orders open again by themselves; a working one is never asked. */
async function voiceNow({ geminiKey, elevenLeft }) {
  const base = `${process.env.SUPABASE_URL}/rest/v1/system_logs`;
  const since = new Date(Date.now() - VOICE_LOOKBACK_H * 3600_000).toISOString();
  const r = await fetch(`${base}?source=eq.${VOICE_LOG}&created_at=gte.${since}&select=created_at,event,message,details&order=created_at.desc&limit=200`, { headers: H(), signal: AbortSignal.timeout(10_000) });
  let rows = r.ok ? await r.json() : [];
  const last = rows.find((x) => x.details?.provider === "gemini" && x.details?.kind !== "input");
  if (geminiKey && last?.event === "failed" && voiceStatus(rows, { elevenLeft }).gemini.ok) {
    let error = null;
    try { await geminiSpeak({ apiKey: geminiKey, text: "Okay.", voice: "iapetus", model: last.details.model ?? undefined }); } catch (e) { error = e; }
    const row = voiceRow({ provider: "gemini", template: "health", model: last.details.model ?? null, error });
    await fetch(base, { method: "POST", headers: { ...H(), "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) }).catch(() => {});
    rows = [{ ...row, created_at: new Date().toISOString() }, ...rows];
  }
  return voiceStatus(rows, { elevenLeft });
}

let lastHealth = 0;
/** from an idle worker: the checks, at most every ~5 min across all workers (the file's own time decides) */
export async function healthCheck({ anthropicKey, elevenKey, geminiKey = null, podBalance, bundleUrl, say = console.log, force = false } = {}) {
  if (!force && Date.now() - lastHealth < 60_000) return null; lastHealth = Date.now();
  const cur = await readJson("health.json");
  if (!force && cur?.at && Date.now() - Date.parse(cur.at) < 4.5 * 60_000) return cur;
  const out = { at: new Date().toISOString() };
  // Claude: one tiny call (a few tokens on Haiku)
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": anthropicKey, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 8, thinking: { type: "disabled" }, output_config: { effort: "low" }, messages: [{ role: "user", content: "Reply OK." }] }) });
    const j = await r.json().catch(() => ({}));
    out.claude = r.ok ? { ok: true } : { ok: false, status: r.status, why: String(j?.error?.message ?? j?.error?.type ?? "").slice(0, 160) };
  } catch (e) { out.claude = { ok: false, why: String(e?.message ?? e).slice(0, 160) }; }
  // the voice: Gemini (when it is on for everyone) or ElevenLabs; an order is refused only when neither can speak
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": elevenKey } });
    const j = await r.json().catch(() => ({}));
    const left = r.ok ? Number(j.character_limit) - Number(j.character_count) : null;
    const status = await voiceNow({ geminiKey, elevenLeft: left });
    const can = customerVoice(status, { mode: process.env.GEMINI_TTS_ACCESS, geminiKey });
    const why = String(j?.detail?.message ?? j?.detail?.status ?? "").slice(0, 160);
    // a key without the "read subscription" permission can still make voices: only a clearly invalid key or too few credits count
    if (/invalid api key/i.test(why)) can.ok = can.gemini;
    // `left` only when ElevenLabs has to speak: the API compares it with the order's length
    out.voice = { ok: can.ok, gemini: can.gemini, elevenlabs: can.elevenlabs, ...(r.ok && !can.gemini ? { left } : {}), ...(can.ok ? {} : { why: [status.gemini.why, status.elevenlabs.why ?? why].filter(Boolean).join(" | ").slice(0, 300) }) };
  } catch (e) { out.voice = { ok: false, why: String(e?.message ?? e).slice(0, 160) }; }
  // the GPU: the RunPod balance and the engine bundle's link (what the pod downloads first)
  try { const b = await podBalance(); out.runpod = { ok: b == null || b >= 1, balance: b }; } catch (e) { out.runpod = { ok: true, why: `not read: ${e?.message ?? e}` }; }
  try { const u = await bundleUrl(); const r = u ? await fetch(u, { method: "GET", headers: { Range: "bytes=0-1" } }) : null; out.bundle = { ok: Boolean(r && (r.ok || r.status === 206)), status: r?.status ?? null }; } catch (e) { out.bundle = { ok: false, why: String(e?.message ?? e).slice(0, 160) }; }
  out.ok = [out.claude, out.voice, out.runpod, out.bundle].every((x) => x?.ok);
  await writeJson("health.json", out);
  if (!out.ok) say(`health: NOT OK ${JSON.stringify(out).slice(0, 300)}`);
  return out;
}
