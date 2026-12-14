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

/** The same documented call without the SDK (POST /v1beta/interactions), for a machine whose image has no SDK yet. */
export function restClient(apiKey, fetchImpl = fetch) {
  return {
    interactions: {
      create: async (req) => {
        const r = await fetchImpl("https://generativelanguage.googleapis.com/v1beta/interactions", {
          method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" }, body: JSON.stringify(req), signal: AbortSignal.timeout(180_000),
        });
        if (!r.ok) throw new Error(`GEMINI ${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`);
        const j = await r.json();
        const audio = (j.steps ?? []).filter((s) => s?.type === "model_output").flatMap((s) => s.content ?? []).filter((c) => c?.type === "audio").at(-1);
        return { ...j, output_audio: audio ?? null };
      },
    },
  };
}

async function sdkClient(apiKey) {
  // the official Google GenAI SDK (@google/genai 3.9.0; Node resolves the package, Deno the npm: specifier)
  try {
    const mod = globalThis.Deno ? await import("npm:@google/genai@3.9.0") : await import("@google/genai");
    return new mod.GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
  } catch {
    return restClient(apiKey);
  }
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

/** ElevenLabs forced alignment is billed like its speech-to-text: $0.20 per hour of audio (elevenlabs.io, 2026-12-15). */
export const ALIGN_USD_PER_SECOND = 0.2 / 3600;

/** Our own words (the text split on spaces, punctuation kept, as every template's captions use) with their offsets. */
export function tokensOf(text) {
  const out = [];
  for (const m of String(text).matchAll(/\S+/g)) out.push({ w: m[0], i: m.index, j: m.index + m[0].length });
  return out;
}
const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Forced alignment answer -> a time for each of OUR words ([{w, s, e}], seconds). Pure.
 * 1) the characters line up with the text we sent: exact; 2) the same number of words: in order; 3) the non-space
 * characters line up; 4) otherwise spread over the aligned span by letter count (never fails, never invents a word).
 */
export function tokenTimes(text, payload) {
  const toks = tokensOf(text);
  const chars = Array.isArray(payload?.characters) ? payload.characters : [];
  const aw = (payload?.words ?? []).filter((w) => String(w?.text ?? "").trim());
  const t = (v) => Math.max(0, Number(v) || 0);
  if (chars.length === String(text).length && chars.length) return toks.map((k) => ({ w: k.w, s: t(chars[k.i].start), e: t(chars[k.j - 1].end) }));
  if (aw.length === toks.length) return toks.map((k, n) => ({ w: k.w, s: t(aw[n].start), e: t(aw[n].end) }));
  const solid = chars.filter((ch) => String(ch?.text ?? "").trim());
  const letters = toks.reduce((a, k) => a + k.w.length, 0);
  if (solid.length === letters && letters) {
    let p = 0;
    return toks.map((k) => { const a = solid[p], b = solid[p + k.w.length - 1]; p += k.w.length; return { w: k.w, s: t(a.start), e: t(b.end) }; });
  }
  const s0 = t(aw[0]?.start ?? chars[0]?.start), s1 = Math.max(s0 + 0.1, t(aw.at(-1)?.end ?? chars.at(-1)?.end));
  const weights = toks.map((k) => Math.max(1, norm(k.w).length) + 1.5), total = weights.reduce((a, b) => a + b, 0) || 1;
  let s = s0;
  return toks.map((k, n) => { const e = s + ((s1 - s0) * weights[n]) / total; const r = { w: k.w, s: +s.toFixed(3), e: +e.toFixed(3) }; s = e; return r; });
}

/** Our word times -> ElevenLabs' `alignment` shape (characters + start/end times), so code built on it runs unchanged. */
export function elevenAlignmentFrom(text, words) {
  const str = String(text), toks = tokensOf(str);
  const characters = [...str].length === str.length ? str.split("") : Array.from(str);
  const starts = new Array(str.length).fill(0), ends = new Array(str.length).fill(0);
  let prevEnd = 0;
  toks.forEach((k, n) => {
    const w = words[n] ?? { s: prevEnd, e: prevEnd };
    for (let c = k.i - 1; c >= 0 && /\s/.test(str[c]) && ends[c] === 0; c--) { starts[c] = prevEnd; ends[c] = w.s; }
    const len = k.j - k.i, step = (w.e - w.s) / Math.max(1, len);
    for (let c = 0; c < len; c++) { starts[k.i + c] = +(w.s + step * c).toFixed(3); ends[k.i + c] = +(w.s + step * (c + 1)).toFixed(3); }
    prevEnd = w.e;
  });
  for (let c = (toks.at(-1)?.j ?? 0); c < str.length; c++) { starts[c] = prevEnd; ends[c] = prevEnd; }
  return { characters, character_start_times_seconds: starts, character_end_times_seconds: ends };
}

/** ElevenLabs forced alignment: audio + its exact text -> { words: [{w, s, e}] on OUR words, raw, usd }. A paid call. */
export async function forcedAlign({ elevenKey, audio, text, seconds = null, mime = "audio/wav", fetchImpl = fetch }) {
  if (!elevenKey) throw new Error("ALIGN_FAILED: ELEVENLABS key missing");
  const form = new FormData();
  form.append("file", new Blob([audio], { type: mime }), mime === "audio/wav" ? "voice.wav" : "voice.mp3");
  form.append("text", text);
  const res = await fetchImpl("https://api.elevenlabs.io/v1/forced-alignment", {
    method: "POST", headers: { "xi-api-key": elevenKey }, body: form, signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`ALIGN_FAILED: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const raw = await res.json();
  const words = tokenTimes(text, raw);
  if (!words.length || !(words.at(-1).e > 0)) throw new Error("ALIGN_FAILED: no words");
  const secs = Number(seconds) > 0 ? Number(seconds) : words.at(-1).e;
  return { words, raw, usd: Number((secs * ALIGN_USD_PER_SECOND).toFixed(6)) };
}
/** (kept for the first tests) just the words */
export async function forcedAlignWords(args) { return (await forcedAlign(args)).words; }

// ---- WAV + loudness, plain JS (the Long Form edge function has no ffmpeg) ----

/** 16-bit mono PCM samples of a WAV (a copy). */
export function pcmOf(wav) {
  const b = wav instanceof Uint8Array ? wav : new Uint8Array(wav);
  const info = wavInfo(b);
  if (info.bitsPerSample !== 16 || info.channels !== 1) throw new Error("VOICE_FAILED: expected 16-bit mono WAV");
  const out = new Int16Array(info.dataBytes >> 1);
  new Uint8Array(out.buffer).set(b.subarray(info.dataOffset, info.dataOffset + out.length * 2));
  return { pcm: out, rate: info.sampleRate };
}
/** 16-bit mono PCM -> a WAV file. */
export function wavFrom(pcm, rate = 24000) {
  const n = pcm.length * 2, b = new Uint8Array(44 + n), dv = new DataView(b.buffer);
  const put = (o, s) => { for (let i = 0; i < 4; i++) b[o + i] = s.charCodeAt(i); };
  put(0, "RIFF"); dv.setUint32(4, 36 + n, true); put(8, "WAVE"); put(12, "fmt "); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); put(36, "data"); dv.setUint32(40, n, true);
  b.set(new Uint8Array(pcm.buffer, pcm.byteOffset, n), 44);
  return b;
}
/** WAV takes joined with `gap` seconds of silence between them (same rate). */
export function joinWavs(wavs, gap = 0.3) {
  const parts = wavs.map(pcmOf), rate = parts[0].rate, g = Math.round(gap * rate);
  const total = parts.reduce((a, p) => a + p.pcm.length, 0) + g * Math.max(0, parts.length - 1);
  const out = new Int16Array(total);
  let o = 0;
  parts.forEach((p, i) => { out.set(p.pcm, o); o += p.pcm.length + (i < parts.length - 1 ? g : 0); });
  return { wav: wavFrom(out, rate), offsets: parts.reduce((acc, p, i) => (acc.push(i ? acc[i - 1] + parts[i - 1].pcm.length / rate + gap : 0), acc), []) };
}

/** Integrated loudness (LUFS, ITU-R BS.1770: K-weighting, 400 ms blocks, -70 / -10 LU gates) of mono 16-bit PCM. */
export function loudnessLufs(pcm, rate) {
  const biquad = (b, a) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (x) => { const y = b[0] * x + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
  let K = Math.tan((Math.PI * 1681.974450955533) / rate), Q = 0.7071752369554196;
  const Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416), a0 = 1 + K / Q + K * K;
  const shelf = biquad([(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0], [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]);
  K = Math.tan((Math.PI * 38.13547087602444) / rate); Q = 0.5003270373238773;
  const d = 1 + K / Q + K * K;
  const hp = biquad([1, -2, 1], [1, (2 * (K * K - 1)) / d, (1 - K / Q + K * K) / d]);
  const step = Math.round(rate * 0.1), sums = new Float64Array(Math.ceil(pcm.length / step) + 1);
  for (let i = 0; i < pcm.length; i++) { const y = hp(shelf(pcm[i] / 32768)); sums[(i / step) | 0] += y * y; }
  const blocks = [];
  for (let k = 0; k + 4 <= Math.floor(pcm.length / step); k++) blocks.push((sums[k] + sums[k + 1] + sums[k + 2] + sums[k + 3]) / (4 * step));
  const L = (ms) => -0.691 + 10 * Math.log10(ms);
  const abs = blocks.filter((z) => z > 0 && L(z) > -70);
  if (!abs.length) return -70;
  const rel = L(abs.reduce((a, z) => a + z, 0) / abs.length) - 10;
  const kept = abs.filter((z) => L(z) > rel);
  return L(kept.reduce((a, z) => a + z, 0) / kept.length);
}
/** A WAV brought to `target` LUFS (the gain is held back so peaks stay under -1 dBFS). -> { wav, before, gainDb } */
export function levelWav(wav, target) {
  const { pcm, rate } = pcmOf(wav);
  const before = loudnessLufs(pcm, rate);
  let peak = 1;
  for (let i = 0; i < pcm.length; i++) { const v = Math.abs(pcm[i]); if (v > peak) peak = v; }
  const gainDb = Math.min(target - before, 20 * Math.log10((0.891 * 32767) / peak));
  const g = Math.pow(10, gainDb / 20), out = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(pcm[i] * g)));
  return { wav: wavFrom(out, rate), before: +before.toFixed(1), gainDb: +gainDb.toFixed(1) };
}

/** Long text -> pieces of whole sentences, each at most `max` characters (Gemini: 8,192 input tokens, ~10.9 min out). */
export function chunkText(text, max = 3500) {
  const sentences = String(text).match(/[^.!?…]+(?:[.!?…]+["'”’)]*|$)\s*/g) ?? [String(text)];
  const out = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + s).length > max) { out.push(cur.trim()); cur = ""; }
    if (s.length > max) { for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max).trim()); continue; }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

/** A take of any length: one Gemini call per chunk, one after another, joined. -> geminiSpeak's shape + chunks */
export async function geminiSpeakLong({ apiKey, text, voice, style = "", model = DEFAULT_GEMINI_MODEL, client = null, maxChars = 3500, gap = 0.3 }) {
  const pieces = chunkText(text, maxChars);
  if (pieces.length === 1) return { ...(await geminiSpeak({ apiKey, text: pieces[0], voice, style, model, client })), chunks: 1 };
  const ai = client ?? (await sdkClient(apiKey));
  const takes = [];
  for (const p of pieces) takes.push(await geminiSpeak({ apiKey, text: p, voice, style, model, client: ai }));
  const { wav } = joinWavs(takes.map((t) => t.wav), gap);
  const sum = (k) => takes.reduce((a, t) => a + t[k], 0);
  return { wav, seconds: wavInfo(wav).seconds, tokens: sum("tokens"), usd: +sum("usd").toFixed(6), usdFrom2027: +sum("usdFrom2027").toFixed(6), model, voice, chunks: takes.length };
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
    const words = needWords ? (await forcedAlign({ elevenKey, audio: take.wav, text, seconds: take.seconds })).words : undefined;
    log(`[voice] template=${template} provider=gemini model=${take.model} voice=${take.voice} audio_seconds=${take.seconds.toFixed(2)} tokens=${take.tokens} usd=${take.usd} usd_from_2027=${take.usdFrom2027}`);
    return { provider: "gemini", ...take, ...(words ? { words } : {}) };
  } catch (e) {
    return fallback(`gemini failed: ${String(e?.message ?? e).slice(0, 200)}`);
  }
}
