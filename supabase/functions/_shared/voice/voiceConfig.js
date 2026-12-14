// ONE place for every template's voice (owner, 2026-12-14: "every template's model, voice and style in the single config
// object"). The provider module (provider.js) reads only this. Plain JS: works in Deno (edge functions) and Node (workers).
//
// active: which voice a template really uses today.
//   "current"  the voice it has always used (ElevenLabs or the free local Kokoro), unchanged. EVERY template is here
//              until the owner picks a Gemini voice (owner: "leave the current voices active until I choose").
//   "gemini"   Gemini TTS with gemini.voice + gemini.style; ElevenLabs is the automatic fallback when Gemini fails.
// gemini.voice: the chosen Gemini voice id (null = not chosen yet). candidates: the voices sampled on 2026-12-14
// (artifacts/voice-samples-2026-12-14/LIST.md); copy one candidate's voice + style into gemini to choose it.
// style: HOW to speak. It goes in speech_metadata.style and is never spoken: Gemini 3.8 reads the text word for word.
// Inline vocal tags (<gasp>, <laugh>, <sigh>, <whispers>, <short pause>, <long pause> ...) may go in the text itself.
// Loudness: unchanged. Each template's mix (narration vs music/SFX levels) stays in its own code; this file only
// decides who speaks.

export const GEMINI_MODELS = Object.freeze({
  flash: "gemini-3.8-flash-tts",          // more expressive: acting, horror, whispers
  lite: "gemini-3.8-flash-lite-tts",      // cheaper: plain narration
});
export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS.flash;

/** USD per 1M audio output tokens; 25 audio tokens = 1 second (ai.google.dev pricing, read 2026-12-14). */
export const GEMINI_PRICES = Object.freeze({
  [GEMINI_MODELS.flash]: Object.freeze({ until2026: 9, from2027: 18 }),
  [GEMINI_MODELS.lite]: Object.freeze({ until2026: 6, from2027: 12 }),
});
export const AUDIO_TOKENS_PER_SECOND = 25;

/**
 * Loudness: Gemini takes vary a lot (measured 2026-12-14 on the samples: -14.4 to -30.3 LUFS, whispers quietest), while
 * the ElevenLabs takes the mixes were tuned on sit near -22.6 LUFS (Long Form fixture) and Kokoro near -23.2. So that
 * every template keeps its current narration-vs-music/SFX levels, a Gemini take is brought to this level BEFORE it
 * reaches the template's mix (ffmpeg loudnorm I=-23 on the worker), and the mix itself is not changed.
 */
export const MATCH_VOICE_LUFS = -23;

const c = (voice, style) => Object.freeze({ voice, style });

export const VOICE_CONFIG = Object.freeze({
  "in-this-town": Object.freeze({
    label: "In This Town",
    active: "current",
    current: Object.freeze({ provider: "elevenlabs", where: "_shared/blockyWorlds/config.js NARRATOR (Scruffy Duck, eleven_v3)" }),
    gemini: Object.freeze({
      model: GEMINI_MODELS.flash,
      // The owner makes this voice in Google AI Studio (Voice design or Voice replication) and pastes its id here.
      voice: "voice_PASTE_ID_FROM_AI_STUDIO",
      style: "",
    }),
    candidates: Object.freeze([]),
  }),

  "scary-stories": Object.freeze({
    label: "Scary Stories (narrator)",
    active: "current",
    current: Object.freeze({ provider: "kokoro", where: "scripts/horror-template/free-voice.mjs FREE_VOICES.narrator (am_michael, free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.flash, voice: null, style: "" }),
    candidates: Object.freeze([
      c("algenib", "low, tense, hushed horror narration, slow, every sentence lands"),
      c("enceladus", "breathy, intimate, close to the mic, quietly frightened"),
    ]),
  }),
  "scary-stories-villain": Object.freeze({
    label: "Scary Stories (villain)",
    active: "current",
    current: Object.freeze({ provider: "kokoro", where: "scripts/horror-template/villain-voice.mjs VILLAIN_PRESETS (Kokoro + pitch/whisper chain, free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.flash, voice: null, style: "" }),
    candidates: Object.freeze([
      c("en-gb-storyteller-4", "calm, cold and menacing, slow, a quiet smile in the voice, never shouting"),
      c("orus", "low, slow and threatening, very close, patient"),
      c("en-us-storyteller-13", "amused, intimate, sinister half-whisper, savouring every word"),
    ]),
  }),

  "nightmare-wheel": Object.freeze({
    label: "Nightmare Wheel (narrator)",
    active: "current",   // the Kokoro narrator stays unless the owner picks a Gemini voice
    current: Object.freeze({ provider: "kokoro", where: "scripts/nightmare-wheel/render.mjs NARRATOR (am_michael 1.06, free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.flash, voice: null, style: "" }),
    candidates: Object.freeze([
      c("enceladus", "slow, hushed campfire storyteller, creeping dread"),
      c("algenib", "gravelly, low, ominous storyteller, unhurried"),
      c("en-us-storyteller-12", "old storyteller leaning in close, quiet and unsettling"),
      c("achernar", "soft, calm, eerie whisper-quiet narration"),
    ]),
  }),
  "nightmare-wheel-names": Object.freeze({
    label: "Nightmare Wheel (whispered card names)",
    active: "current",
    current: Object.freeze({ provider: "elevenlabs", where: "scripts/nightmare-wheel/eleven-names.mjs (made once, cached)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.flash, voice: null, style: "" }),
    candidates: Object.freeze([
      c("enceladus", "slow, scary whisper, drawn out"),
      c("en-gb-storyteller-4", "slow, scary whisper, cold and deliberate"),
      c("achernar", "slow, scary whisper, soft and haunting"),
    ]),
  }),

  "reddit-story": Object.freeze({
    label: "Reddit Story (Clipping)",
    active: "current",
    current: Object.freeze({ provider: "kokoro", where: "_shared/clipping/config.js KOKORO_VOICES (default am_michael, free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    candidates: Object.freeze([
      c("en-us-commercial-9", "casual and quick, telling a friend a story, a little amused"),
      c("zubenelgenubi", "casual, laid-back, conversational, quick pace"),
      c("callirrhoe", "easy-going and casual, quick, slightly exasperated"),
      c("leda", "youthful and lively, quick, storytime energy"),
    ]),
  }),
  "document-story": Object.freeze({
    label: "Document Story (Clipping)",
    active: "current",
    current: Object.freeze({ provider: "kokoro", where: "_shared/clipping/config.js KOKORO_VOICES (default am_michael, free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    candidates: Object.freeze([
      c("rasalgethi", "measured true-story documentary narrator, intriguing"),
      c("charon", "steady, informative documentary narrator"),
      c("en-us-storyteller-14", "cool, confident documentary narrator, slight intrigue"),
      c("gacrux", "mature, authoritative narrator of a strange true story"),
    ]),
  }),

  "cutaway": Object.freeze({
    label: "Cutaway Explainer",
    active: "current",
    current: Object.freeze({ provider: "elevenlabs", where: "_shared/cutaway/pricing.js MODELS.voice (TxGEqnHWrfWFTfGW9XjX, eleven_flash_v2_5)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    candidates: Object.freeze([
      c("sadaltager", "clear, curious explainer, steady and friendly"),
      c("iapetus", "clear and crisp explainer, upbeat"),
      c("schedar", "even, calm explainer"),
      c("puck", "upbeat, energetic explainer"),
    ]),
  }),

  "long-form": Object.freeze({
    label: "Long Form",
    active: "current",
    current: Object.freeze({ provider: "elevenlabs", where: "the user's pick (src/lib/voiceCatalog.js), default TxGEqnHWrfWFTfGW9XjX eleven_flash_v2_5" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    candidates: Object.freeze([
      c("algieba", "immersive history narrator, vivid and smooth"),
      c("en-us-storyteller-9", "documentary narrator putting the listener inside the scene"),
      c("en-gb-storyteller-1", "warm British documentary narrator, vivid"),
      c("sadachbia", "lively, engaging storyteller"),
    ]),
  }),

  "ai-cooking": Object.freeze({
    label: "AI Cooking-matic",
    active: "current",
    current: Object.freeze({ provider: "elevenlabs", where: "cooking-voice-generate VALID_VOICES (the user's pick)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    candidates: Object.freeze([
      c("autonoe", "excited, punchy food hook"),
      c("laomedeia", "upbeat, energetic, can't believe how good this is"),
      c("fenrir", "high-energy, passionate food hook"),
    ]),
  }),
});

/** Problems with the config, as sentences (empty = fine). Pure. */
export function voiceConfigProblems(config = VOICE_CONFIG) {
  const out = [];
  const models = new Set(Object.values(GEMINI_MODELS));
  for (const [key, t] of Object.entries(config)) {
    if (!["current", "gemini"].includes(t.active)) out.push(`${key}: active must be "current" or "gemini"`);
    if (!models.has(t.gemini?.model)) out.push(`${key}: unknown Gemini model ${t.gemini?.model}`);
    if (t.active === "gemini" && (!t.gemini.voice || /PASTE/.test(t.gemini.voice))) out.push(`${key}: active is gemini but no voice is chosen`);
    for (const s of [t.gemini?.style, ...(t.candidates ?? []).map((x) => x.style)]) {
      if (/[<>[\]]/.test(String(s ?? ""))) out.push(`${key}: a style is a plain direction (no tags or brackets)`);
    }
  }
  return out;
}
