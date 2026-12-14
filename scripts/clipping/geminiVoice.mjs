// Clipping Studio (owner 2026-12-15): a Reddit / Document story read by the Gemini voice the user picked, in the SAME
// shape as the free Kokoro voice (py/voice.py), so the rest of render.mjs runs unchanged:
//   { seconds, sentences, words: [{w, s, e}], spoken: [sentence...], starts: [second of each sentence] } + the cost.
// One Gemini take for the whole story (one call per ~3,500 characters, joined), levelled to the Kokoro takes' loudness
// (MATCH_VOICE_LUFS: the gameplay ducking and the final -14 LUFS mix stay as they are), word times from ElevenLabs
// forced alignment (Gemini reads the text word for word). Then, like voice.py: 0.25 s of silence first, the Ask Reddit
// pause before an answer, and whole sentences only up to max_seconds. A PAID call (~$0.018 a minute at 2027 prices).
import { writeFile } from "node:fs/promises";
import { geminiSpeakLong, levelWav, forcedAlign, pcmOf, wavFrom, tokensOf } from "../../supabase/functions/_shared/voice/provider.js";
import { MATCH_VOICE_LUFS } from "../../supabase/functions/_shared/voice/voiceConfig.js";

const LEAD = 0.25;

/**
 * Pure: a timed take (pcm + words on the joined text's tokens) cut into sentences and laid out like voice.py.
 * sentences: the text pieces (joined with single spaces into the spoken text); pauses: { sentenceIndex: seconds }.
 */
export function layoutTake({ pcm, rate, words, sentences, pauses = {}, maxSeconds = 60 }) {
  const counts = sentences.map((s) => tokensOf(s).length);
  if (counts.reduce((a, b) => a + b, 0) !== words.length) throw new Error("VOICE_FAILED: the timed words don't match the sentences");
  const spans = [];
  let i = 0;
  counts.forEach((c, si) => { if (c) spans.push({ si, f: i, l: i + c - 1 }); i += c; });
  const dur = pcm.length / rate;
  const cut = (k) => (k === 0 ? Math.max(0, words[spans[0].f].s - 0.05) : k === spans.length ? Math.min(dur, words[spans.at(-1).l].e + 0.15) : (words[spans[k - 1].l].e + words[spans[k].f].s) / 2);
  const parts = [new Int16Array(Math.round(LEAD * rate))], outWords = [], spoken = [], starts = [];
  let t = LEAD;
  for (let k = 0; k < spans.length; k++) {
    const { si, f, l } = spans[k], a = cut(k), b = cut(k + 1), pause = Number(pauses[si] ?? 0);
    if (t + pause + (b - a) > maxSeconds - 0.2 && spoken.length) break;
    if (pause > 0) { parts.push(new Int16Array(Math.round(pause * rate))); t += pause; }
    const shift = t - a;
    starts.push(+(words[f].s + shift).toFixed(3));
    for (let n = f; n <= l; n++) outWords.push({ w: words[n].w, s: +(words[n].s + shift).toFixed(3), e: +(words[n].e + shift).toFixed(3) });
    const seg = pcm.subarray(Math.round(a * rate), Math.round(b * rate));
    parts.push(seg);
    t += seg.length / rate;
    spoken.push(sentences[si].trim());
  }
  const total = parts.reduce((s, p) => s + p.length, 0), out = new Int16Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return { pcm: out, seconds: +(total / rate).toFixed(3), sentences: spoken.length, words: outWords, spoken, starts };
}

/** The paid take -> writes `out` (WAV) and returns voice.py's shape + { provider, model, name, audioSeconds, tokens, usd }. */
export async function geminiStoryVoice({ sentences, voice, pauses = {}, maxSeconds = 60, out, geminiKey = process.env.GEMINI_API_KEY, elevenKey = process.env.ELEVENLABS_KEY ?? process.env.ELEVENLABS_API_KEY }) {
  const list = sentences.map((s) => String(s).trim()).filter(Boolean);
  if (!list.length) throw new Error("NO_STORY_TEXT");
  const text = list.join(" ");
  const take = await geminiSpeakLong({ apiKey: geminiKey, text, voice: voice.voice, style: voice.style ?? "", model: voice.model });
  const lv = levelWav(take.wav, MATCH_VOICE_LUFS);
  const al = await forcedAlign({ elevenKey, audio: lv.wav, text, seconds: take.seconds });
  const { pcm, rate } = pcmOf(lv.wav);
  const laid = layoutTake({ pcm, rate, words: al.words, sentences: list, pauses: remapPauses(sentences, pauses), maxSeconds });
  await writeFile(out, wavFrom(laid.pcm, rate));
  const usd = +(take.usd + al.usd).toFixed(6);
  console.log(`[voice] template=clipping-story provider=gemini model=${take.model} voice=${take.voice} audio_seconds=${take.seconds.toFixed(2)} tokens=${take.tokens} usd=${usd} usd_from_2027=${(take.usdFrom2027 + al.usd).toFixed(6)}`);
  const { pcm: _drop, ...rest } = laid;
  return { ...rest, provider: "gemini", model: take.model, name: take.voice, audioSeconds: +take.seconds.toFixed(2), tokens: take.tokens, usd };
}

/** pauses are keyed by the index in the ORIGINAL sentence list (empty ones included, as render.mjs builds them) */
function remapPauses(sentences, pauses) {
  const map = {};
  let k = 0;
  sentences.forEach((s, i) => { if (String(s).trim()) { if (pauses[i]) map[k] = pauses[i]; k++; } });
  return map;
}
