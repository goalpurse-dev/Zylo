// WHO gets In This Town's Gemini voice on the Studio worker (owner 2026-12-16: owner-only). The same rule as every other
// template (_shared/voice/access.js): GEMINI_TTS_ACCESS owner (default) | all | off; "owner" = the run's user has a
// VERIFIED email in BLOCKY_WORLDS_OWNER_EMAILS (or the built-in owner list). The user is read with the service key over
// the Auth admin REST API (the worker has no supabase-js). Fails closed: any error = ElevenLabs.
//   geminiGate({ supabaseUrl, serviceKey, geminiKey }) -> async (userId) => voice spec | null
import { geminiForUserId } from "../../../supabase/functions/_shared/voice/access.js";
import { voiceRow } from "../../../supabase/functions/_shared/voice/status.js";
import { townGeminiVoice } from "../studio/geminiVoice.mjs";
import { VOICE_CONFIG } from "../../../supabase/functions/_shared/voice/voiceConfig.js";

export function restAdmin({ supabaseUrl, serviceKey, fetchImpl = fetch }) {
  return {
    auth: { admin: { async getUserById(id) {
      const r = await fetchImpl(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(id)}`, { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`auth admin ${r.status}`);
      return { data: { user: await r.json() }, error: null };
    } } },
  };
}

/** what every voice step gets: the keys, the gate and the note-taker (system_logs rows, _shared/voice/status.js) */
export function voiceTools(cfg, { fetchImpl = fetch } = {}) {
  const { supabaseUrl, serviceKey, geminiKey, openaiKey } = cfg;
  const H = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
  return {
    geminiKey, openaiKey, geminiFor: geminiGate({ supabaseUrl, serviceKey, geminiKey, fetchImpl }),
    voiceLog: async (row) => { await fetchImpl(`${supabaseUrl}/rest/v1/system_logs`, { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify(voiceRow(row)), signal: AbortSignal.timeout(10_000) }); },
  };
}

export function geminiGate({ supabaseUrl, serviceKey, geminiKey, env = process.env, fetchImpl = fetch, config = VOICE_CONFIG, admin = null }) {
  const spec = townGeminiVoice(config);
  const a = admin ?? restAdmin({ supabaseUrl, serviceKey, fetchImpl });
  return async (userId) => {
    if (!spec || !geminiKey || !userId) return null;
    const ok = await geminiForUserId(a, userId, { mode: env.GEMINI_TTS_ACCESS, ownersRaw: env.BLOCKY_WORLDS_OWNER_EMAILS });
    return ok ? spec : null;
  };
}
