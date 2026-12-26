// ONE WAY TO GET THE NARRATION for every In This Town engine (2026-12-26): Gemini first for the accounts it is on for,
// ElevenLabs when Gemini fails, and one plain error when both do (the run is then failed and refunded, never half made).
// The Three.js engine used to call ElevenLabs by itself, so the Gemini switch did nothing for any customer's video.
//   narrate({ lines, outDir, userId, voice: { geminiKey, geminiFor, elevenKey, openaiKey, voiceLog }, eleven, check, book, log })
//     eleven()  the engine's own ElevenLabs take (its chunking and retake rules)
//   -> { made, gemini }   made: the chunkedVoice shape; gemini: its numbers, or null when ElevenLabs spoke
// Every outcome is noted through voiceLog (system_logs, _shared/voice/status.js): the order checks and the alarms read it.
import { geminiTake } from "./geminiVoice.mjs";

const short = (e) => String(e?.message ?? e).slice(0, 300);

export async function narrate({ lines, outDir, userId = null, voice = {}, eleven, take = geminiTake, check = () => {}, book = () => {}, log = () => {} }) {
  const { geminiKey = null, geminiFor = null, elevenKey = null, openaiKey = null, voiceLog = null } = voice;
  const note = async (provider, error = null, model = null) => { try { await voiceLog?.({ provider, template: "in-this-town", model, error }); } catch { /* a note never stops a video */ } };
  const spec = geminiKey && geminiFor ? await Promise.resolve(geminiFor(userId)).catch(() => null) : null;
  let first = null;
  if (spec) {
    try {
      const made = await take({ lines, outDir, geminiKey, elevenKey, openaiKey, voice: spec, check, book, log });
      const g = made.gemini;
      log(`[voice] template=in-this-town provider=gemini model=${g.model} voice=${g.voice} audioSeconds=${g.audioSeconds} tokens=${g.tokens} usd=${g.usd} alignUsd=${g.alignUsd}`);
      await note("gemini", null, g.model);
      return { made, gemini: g };
    } catch (e) {
      // a spending cap or a stopped run is not Gemini's fault, and ElevenLabs must not be paid past it either
      if (["CAP", "AGENT_CAP", "RESERVE", "TIMEOUT", "STOPPED", "WORKER_RESTART"].includes(String(e?.code ?? ""))) throw e;
      first = e;
      // (the take was spoken but could not be timed, or came out cut: Gemini itself answered)
      if (!/^ALIGN_FAILED|came out cut/.test(short(e))) await note("gemini", e, spec.model);
      log(`[voice] template=in-this-town provider=gemini FAILED (${short(e)}): falling back to ElevenLabs`);
    }
  }
  try {
    const made = await eleven();
    await note("elevenlabs");
    return { made, gemini: null };
  } catch (e) {
    if (/VOICE_FAILED|ElevenLabs|quota_exceeded/i.test(short(e))) await note("elevenlabs", e);
    if (first) e.message = `${e.message} (Gemini failed first: ${short(first)})`;
    throw e;
  }
}
