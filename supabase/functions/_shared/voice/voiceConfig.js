// ONE place for every template's voice (owner, 2026-12-14: "every template's model, voice and style in the single config
// object"). The provider module (provider.js) reads only this. Plain JS: works in Deno (edge functions) and Node (workers).
//
// active: which voice a template uses.
//   "current"  the voice it has always used (ElevenLabs or the free local Kokoro), unchanged.
//   "gemini"   Gemini TTS with gemini.voice + gemini.style, for the accounts GEMINI_TTS_ACCESS lets in (default: the
//              owner only); everyone else, and any Gemini failure, gets the current voice (the automatic fallback).
//   "choice"   the user picks (Reddit Story, Document Story): the current Kokoro voices plus `choices` (Gemini).
// style: HOW to speak. It goes in speech_metadata.style and is never spoken: Gemini 3.8 reads the text word for word.
// Inline vocal tags (<gasp>, <laugh>, <sigh>, <whispers>, <short pause>, <long pause> ...) may go in the text itself.
// Word timings: Gemini gives none; a Gemini take is timed by ElevenLabs forced alignment (provider.js forcedAlign).
// Loudness: every Gemini take is levelled to MATCH_VOICE_LUFS before it reaches the template's own mix, so the
// narration vs music/SFX levels stay what they are today.
//
// Owner decisions 2026-12-15: Cutaway -> Iapetus (lite); Long Form -> en-us-storyteller-9 (lite); In This Town waits for
// the owner's voice_ id; Reddit + Document Story -> the user chooses; Kokoro templates (Scary Stories, Nightmare Wheel
// narrator AND names) stay as they are; AI Cooking-matic stays on ElevenLabs.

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
 * reaches the template's mix (ffmpeg loudnorm on the workers, provider.js levelWav in the edge function).
 */
export const MATCH_VOICE_LUFS = -23;

const c = (voice, style, label = null, preview = null) => Object.freeze({ voice, style, ...(label ? { label } : {}), ...(preview ? { preview } : {}) });

export const VOICE_CONFIG = Object.freeze({
  "in-this-town": Object.freeze({
    label: "In This Town",
    active: "gemini",    // owner 2026-12-16 (owner-only through GEMINI_TTS_ACCESS); the ElevenLabs narrator is the automatic fallback
    current: Object.freeze({ provider: "elevenlabs", where: "_shared/blockyWorlds/config.js NARRATOR (roblox-story) via studio/voiceChunks.mjs" }),
    gemini: Object.freeze({
      model: GEMINI_MODELS.flash,   // Flash, not Flash-Lite: the story needs acting (owner 2026-12-16)
      // owner 2026-12-16 (sample in-this-town_5c): "Young Storyteller", a Voice Design voice made with the API key's
      // project (voice_b0sorrnq5eup, the first pick, was dropped); lasts until 2027-12-16 (1-year TTL): remake before then
      voice: "voice_0o3l0o0jsood",
      style: "fun, lively young storyteller, quick pace, consistent tone and volume",
      // the raw ElevenLabs roblox-story takes measure -14 to -18 LUFS: the Gemini take is levelled to that before the mix
      matchLufs: -16,
      // ... and raised 3 semitones, formants kept (ffmpeg rubberband; same length, so the word timings hold): brighter,
      // less husky (owner 2026-12-16: "more high pitched")
      pitchSemitones: 3,
    }),
    candidates: Object.freeze([]),
  }),

  "cutaway": Object.freeze({
    label: "Cutaway Explainer",
    active: "gemini",    // owner 2026-12-15 (owner-only through GEMINI_TTS_ACCESS)
    current: Object.freeze({ provider: "elevenlabs", where: "scripts/cutaway/proto3d/m2/voice.mjs (cjVigY5qzO86Huf0OWal, eleven_multilingual_v2)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: "iapetus", style: "clear and crisp explainer, upbeat" }),
    candidates: Object.freeze([
      c("sadaltager", "clear, curious explainer, steady and friendly"),
      c("iapetus", "clear and crisp explainer, upbeat"),
      c("schedar", "even, calm explainer"),
      c("puck", "upbeat, energetic explainer"),
    ]),
  }),

  "long-form": Object.freeze({
    label: "Long Form",
    active: "gemini",    // owner 2026-12-15 (owner-only through GEMINI_TTS_ACCESS)
    current: Object.freeze({ provider: "elevenlabs", where: "the user's pick (src/lib/voiceCatalog.js), default TxGEqnHWrfWFTfGW9XjX eleven_flash_v2_5" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: "en-us-storyteller-9", style: "documentary narrator putting the listener inside the scene" }),
    candidates: Object.freeze([
      c("algieba", "immersive history narrator, vivid and smooth"),
      c("en-us-storyteller-9", "documentary narrator putting the listener inside the scene"),
      c("en-gb-storyteller-1", "warm British documentary narrator, vivid"),
      c("sadachbia", "lively, engaging storyteller"),
    ]),
  }),

  "reddit-story": Object.freeze({
    label: "Reddit Story (Clipping)",
    active: "choice",    // default = the current Kokoro voice; Gemini voices for the accounts GEMINI_TTS_ACCESS lets in
    current: Object.freeze({ provider: "kokoro", where: "_shared/clipping/config.js KOKORO_VOICES (default am_michael, free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    choices: Object.freeze([
      c("en-us-commercial-9", "casual and quick, telling a friend a story, a little amused", "Casey (US, casual)", "reddit-story_1_en-us-commercial-9"),
      c("zubenelgenubi", "casual, laid-back, conversational, quick pace", "Zuben (US, laid-back)", "reddit-story_2_zubenelgenubi"),
      c("callirrhoe", "easy-going and casual, quick, slightly exasperated", "Callie (US, easy-going)", "reddit-story_3_callirrhoe"),
      c("leda", "youthful and lively, quick, storytime energy", "Leda (US, lively)", "reddit-story_4_leda"),
    ]),
  }),
  "document-story": Object.freeze({
    label: "Document Story (Clipping)",
    active: "choice",
    current: Object.freeze({ provider: "kokoro", where: "_shared/clipping/config.js KOKORO_VOICES (default am_michael, free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    choices: Object.freeze([
      c("rasalgethi", "measured true-story documentary narrator, intriguing", "Ras (US, documentary)", "document-story_1_rasalgethi"),
      c("en-us-storyteller-14", "cool, confident documentary narrator, slight intrigue", "Theo (US, confident)", "document-story_3_en-us-storyteller-14"),
      c("gacrux", "mature, authoritative narrator of a strange true story", "Grace (US, authoritative)", "document-story_4_gacrux"),
    ]),
  }),

  // ---- stay as they are (owner 2026-12-15) ----
  "scary-stories": Object.freeze({
    label: "Scary Stories (narrator + villain)",
    active: "current",   // free Kokoro stays
    current: Object.freeze({ provider: "kokoro", where: "scripts/horror-template/free-voice.mjs + villain-voice.mjs (free)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.flash, voice: null, style: "" }),
    candidates: Object.freeze([]),
  }),
  "nightmare-wheel": Object.freeze({
    label: "Nightmare Wheel (narrator + whispered names)",
    active: "current",   // Kokoro for both; no Gemini candidate was good (owner 2026-12-15)
    current: Object.freeze({ provider: "kokoro", where: "scripts/nightmare-wheel/render.mjs NARRATOR (am_michael 1.06) + audio.mjs cached name whispers" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.flash, voice: null, style: "" }),
    candidates: Object.freeze([]),
  }),
  "ai-cooking": Object.freeze({
    label: "AI Cooking-matic",
    active: "current",   // stays on ElevenLabs (owner 2026-12-15)
    current: Object.freeze({ provider: "elevenlabs", where: "cooking-voice-generate VALID_VOICES (the user's pick)" }),
    gemini: Object.freeze({ model: GEMINI_MODELS.lite, voice: null, style: "" }),
    candidates: Object.freeze([]),
  }),
});

/** "gemini:<voice>" = a Gemini voice the user picked (Reddit / Document Story options.voice). */
export const GEMINI_CHOICE_PREFIX = "gemini:";
/** the Gemini voices a user may pick for this template: [{ id: "gemini:<voice>", voice, label, style, model, preview }] */
export function geminiChoices(templateKey, config = VOICE_CONFIG) {
  const t = config[templateKey];
  if (!t || t.active !== "choice") return [];
  return (t.choices ?? []).map((x) => ({ id: `${GEMINI_CHOICE_PREFIX}${x.voice}`, voice: x.voice, label: x.label ?? x.voice, style: x.style, model: t.gemini.model, preview: x.preview ?? null }));
}

/** Problems with the config, as sentences (empty = fine). Pure. */
export function voiceConfigProblems(config = VOICE_CONFIG) {
  const out = [];
  const models = new Set(Object.values(GEMINI_MODELS));
  for (const [key, t] of Object.entries(config)) {
    if (!["current", "gemini", "choice"].includes(t.active)) out.push(`${key}: active must be "current", "gemini" or "choice"`);
    if (!models.has(t.gemini?.model)) out.push(`${key}: unknown Gemini model ${t.gemini?.model}`);
    if (t.active === "gemini" && (!t.gemini.voice || /PASTE/.test(t.gemini.voice))) out.push(`${key}: active is gemini but no voice is chosen`);
    if (t.active === "choice" && !(t.choices ?? []).length) out.push(`${key}: active is choice but there are no choices`);
    for (const s of [t.gemini?.style, ...[...(t.candidates ?? []), ...(t.choices ?? [])].map((x) => x.style)]) {
      if (/[<>[\]]/.test(String(s ?? ""))) out.push(`${key}: a style is a plain direction (no tags or brackets)`);
    }
  }
  return out;
}
