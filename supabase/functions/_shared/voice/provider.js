// The ONE voice provider every template is meant to call (owner, 2026-12-14): Gemini TTS first, ElevenLabs as the
// automatic fallback, and one log line per take saying which provider spoke and how many audio seconds Google billed.
// Plain JS: Deno (edge functions, npm: import) and Node (workers, scripts). Nothing here runs on import.
//
// Gemini 3.8 TTS facts (ai.google.dev/gemini-api/docs/speech-generation, read 2026-12-14):
//  - the text is read WORD FOR WORD: delivery directions go in speech_metadata.style, never in the text;
//    inline vocal tags in angle brackets (<gasp>, <laugh>, <sigh>, <whispers>, <short pause>...) are allowed in the text
//  - a unary call returns a WAV (RIFF, 24 kHz, mono, 16-bit PCM); 25 audio tokens per second; 16,384 output tokens max
//    (about 10.9 minutes) and 8,192 input tokens per call
//  - audio only: NO word timings. Templates that time captions to words get them from ElevenLabs forced alignment
//    (audio + the exact text -> word times; exact because Gemini says the text word for word).
import { VOICE_CONFIG, GEMINI_PRICES, AUDIO_TOKENS_PER_SECOND, DEFAULT_GEMINI_MODEL } from "./voiceConfig.js";

/** GEMINI_TTS_ACCESS: owner (default, also for a missing or misspelled value) | all | off. */
export function geminiAccessMode(raw) {
  const v = String(raw ?? "").trim().toLowerCase();
  return v === "off" ? "off" : v === "all" ? "all" : "owner";
}
export function geminiAllowed({ mode, isOwner }) {
  const m = geminiAccessMode(mode);
  return m === "all" || (m === "owner" && Boolean(isOwner));
}

/** Directions written into the spoken text would be READ ALOUD by Gemini 3.8: refuse them before paying. */
export function spokenTextProblems(text) {
  const t = String(text ?? "");
  const out = [];
  if (!t.trim()) out.push("the text is empty");
  if (/\[[^\]]{1,40}\]/.test(t)) out.push("square-bracket directions like [whispers] are read aloud: use <whispers> or the style field");
  if (/^\s*\((whisper|scary|calm|slow|angry|sad|excited)[^)]*\)/i.test(t)) out.push("a (direction) at the start is read aloud: put it in the style field");
  return out;
}

/** RIFF/WAV header -> { sampleRate, channels, bitsPerSample, dataOffset, dataBytes, seconds }. Pure. */
export function wavInfo(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (b.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("VOICE_FAILED: Gemini audio is not a WAV");
  let o = 12, fmt = null;
  while (o + 8 <= b.length) {
    const id = tag(o), size = dv.getUint32(o + 4, true);
    if (id === "fmt ") fmt = { channels: dv.getUint16(o + 10, true), sampleRate: dv.getUint32(o + 12, true), bitsPerSample: dv.getUint16(o + 22, true) };
    if (id === "data" && fmt) {
      const dataBytes = Math.min(size, b.length - (o + 8));
      const seconds = dataBytes / (fmt.sampleRate * fmt.channels * (fmt.bitsPerSample / 8));
      return { ...fmt, dataOffset: o + 8, dataBytes, seconds };
    }
    o += 8 + size + (size % 2);
  }
  throw new Error("VOICE_FAILED: WAV has no data chunk");
}

/** What `seconds` of Gemini audio costs. Billed by the token count Google reports when we have it. Pure. */
export function geminiCost({ model = DEFAULT_GEMINI_MODEL, seconds, outputTokens = null, at = new Date() }) {
  const tokens = Number.isFinite(outputTokens) && outputTokens > 0 ? outputTokens : Math.round(seconds * AUDIO_TOKENS_PER_SECOND);
  const price = GEMINI_PRICES[model] ?? GEMINI_PRICES[DEFAULT_GEMINI_MODEL];
  const perMillion = new Date(at).getUTCFullYear() >= 2027 ? price.from2027 : price.until2026;
  return { tokens, usd: Number(((tokens / 1e6) * perMillion).toFixed(6)), usdFrom2027: Number(((tokens / 1e6) * price.from2027).toFixed(6)) };
}

async function sdkClient(apiKey) {
  // the official Google GenAI SDK (@google/genai 3.9.0; Node resolves the package, Deno the npm: specifier)
  const mod = globalThis.Deno ? await import("npm:@google/genai@3.9.0") : await import("@google/genai");
  return new mod.GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
}

/** One Gemini take -> { wav (Uint8Array), seconds, tokens, usd, model, voice }. A PAID call. */
export async function geminiSpeak({ apiKey, text, voice, style = "", model = DEFAULT_GEMINI_MODEL, client = null }) {
  const problems = spokenTextProblems(text);
  if (problems.length) throw new Error(`VOICE_TEXT: ${problems.join("; ")}`);
  if (!voice || /PASTE/.test(voice)) throw new Error("VOICE_CONFIG: no Gemini voice chosen");
  if (!apiKey && !client) throw new Error("VOICE_CONFIG: GEMINI_API_KEY is missing");
  const ai = client ?? (await sdkClient(apiKey));
  const interaction = await ai.interactions.create({
    model,
    input: [{
      type: "user_input",
      content: [{ type: "text", text, ...(style ? { annotations: [{ type: "speech_metadata", style }] } : {}) }],
    }],
    response_format: { type: "audio" },
    generation_config: { speech_config: [{ voice }] },
  });
  const b64 = interaction?.output_audio?.data;
  if (!b64) throw new Error("VOICE_FAILED: Gemini returned no audio");
  const wav = globalThis.Buffer ? new Uint8Array(globalThis.Buffer.from(b64, "base64")) : Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const { seconds } = wavInfo(wav);
  const reported = interaction?.usage?.output_tokens_by_modality?.find((m) => /audio/i.test(String(m?.modality)))?.tokens
    ?? interaction?.usage?.total_output_tokens ?? null;
  const cost = geminiCost({ model, seconds, outputTokens: Number(reported) || null });
  return { wav, seconds, tokens: cost.tokens, usd: cost.usd, usdFrom2027: cost.usdFrom2027, model, voice };
}

/** ElevenLabs forced alignment: audio + its exact text -> [{w, s, e}] words in seconds (the shape the templates use). */
export async function forcedAlignWords({ elevenKey, audio, text, mime = "audio/wav", fetchImpl = fetch }) {
  const form = new FormData();
  form.append("file", new Blob([audio], { type: mime }), mime === "audio/wav" ? "voice.wav" : "voice.mp3");
  form.append("text", text);
  const res = await fetchImpl("https://api.elevenlabs.io/v1/forced-alignment", {
    method: "POST", headers: { "xi-api-key": elevenKey }, body: form, signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`ALIGN_FAILED: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const words = ((await res.json())?.words ?? [])
    .filter((w) => String(w?.text ?? "").trim())
    .map((w) => ({ w: String(w.text).trim(), s: Number(w.start) || 0, e: Number(w.end) || 0 }));
  if (!words.length) throw new Error("ALIGN_FAILED: no words");
  return words;
}

/** The provider for one template take: { useGemini, reason }. Pure. */
export function choose({ template, isOwner, accessMode, config = VOICE_CONFIG }) {
  const t = config[template];
  if (!t) return { useGemini: false, reason: `unknown template ${template}` };
  if (t.active !== "gemini") return { useGemini: false, reason: "template still on its current voice" };
  if (!geminiAllowed({ mode: accessMode, isOwner })) return { useGemini: false, reason: `GEMINI_TTS_ACCESS=${geminiAccessMode(accessMode)}` };
  return { useGemini: true, reason: "gemini" };
}

/**
 * One take for a template. `current` is the template's existing voice call (ElevenLabs or Kokoro), run unchanged when
 * the template is not on Gemini, when the user may not use it yet, or when Gemini fails (the automatic fallback).
 * With `needWords` the Gemini take gets word timings from forced alignment (a failed alignment also falls back).
 * Returns the current call's result, or { provider: "gemini", wav, words?, seconds, tokens, usd }.
 */
export async function speak({ template, text, isOwner = false, accessMode, geminiKey, elevenKey, needWords = false, current, client = null, log = console.log, config = VOICE_CONFIG }) {
  const pick = choose({ template, isOwner, accessMode, config });
  const fallback = async (why) => {
    const r = await current();
    log(`[voice] template=${template} provider=${r?.provider ?? config[template]?.current?.provider ?? "current"} reason="${why}"`);
    return r;
  };
  if (!pick.useGemini) return fallback(pick.reason);
  const g = config[template].gemini;
  try {
    const take = await geminiSpeak({ apiKey: geminiKey, text, voice: g.voice, style: g.style, model: g.model, client });
    const words = needWords ? await forcedAlignWords({ elevenKey, audio: take.wav, text }) : undefined;
    log(`[voice] template=${template} provider=gemini model=${take.model} voice=${take.voice} audio_seconds=${take.seconds.toFixed(2)} tokens=${take.tokens} usd=${take.usd} usd_from_2027=${take.usdFrom2027}`);
    return { provider: "gemini", ...take, ...(words ? { words } : {}) };
  } catch (e) {
    return fallback(`gemini failed: ${String(e?.message ?? e).slice(0, 200)}`);
  }
}
