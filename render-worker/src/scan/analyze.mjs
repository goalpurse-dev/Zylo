// THE REFERENCE SCAN, paid half (owner 2026-11-26): the transcript with word timings (ElevenLabs Scribe v2, what the
// site already uses for captions) and ONE vision call (Claude) on the contact sheet, then the Reference breakdown.
// Every call's cost is logged in breakdown.cost. Keys come from the environment; nothing here runs without them.
import { readFile } from "node:fs/promises";
import { REFERENCE, scrubCreatorMarks, shotStats, speechStats } from "../../../supabase/functions/_shared/reference/breakdown.js";

export const SCAN_PRICES = Object.freeze({
  // ElevenLabs Scribe: list price per hour of audio (an estimate: the plan's own rate may be lower)
  scribeUsdPerHour: 0.4,
  // OpenAI whisper-1 (the backup): per minute of audio
  whisperUsdPerMin: 0.006,
  // Claude Sonnet 5.5 per million tokens
  vision: Object.freeze({ model: "claude-sonnet-5-5", input: 2, output: 10 }),
});

/** words [{ word, start, end }] from Scribe v2 (word timestamps) */
export async function transcribe(mp3, { apiKey, fetchImpl = fetch } = {}) {
  const form = new FormData();
  form.append("file", new Blob([await readFile(mp3)], { type: "audio/mpeg" }), "audio.mp3");
  form.append("model_id", "scribe_v2");
  form.append("timestamps_granularity", "word");
  form.append("tag_audio_events", "true");
  const res = await fetchImpl("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": apiKey }, body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`scribe ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
  const all = Array.isArray(body.words) ? body.words : [];
  const words = all.filter((w) => !w.type || w.type === "word").map((w) => ({ word: String(w.text ?? w.word ?? "").trim(), start: Number(w.start), end: Number(w.end) })).filter((w) => w.word);
  const events = all.filter((w) => w.type === "audio_event").map((w) => String(w.text ?? "").toLowerCase());
  return { words, events, language: body.language_code ?? null };
}

/** the backup when Scribe can't answer: OpenAI whisper-1 with word timestamps (the site already uses OpenAI audio) */
export async function transcribeOpenAI(mp3, { apiKey, fetchImpl = fetch } = {}) {
  const form = new FormData();
  form.append("file", new Blob([await readFile(mp3)], { type: "audio/mpeg" }), "audio.mp3");
  form.append("model", "whisper-1");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  const res = await fetchImpl("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${apiKey}` }, body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`whisper ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
  const words = (body.words ?? []).map((w) => ({ word: String(w.word ?? "").trim(), start: Number(w.start), end: Number(w.end) })).filter((w) => w.word);
  return { words, events: [], language: body.language ?? null };
}

const VISION_TOOL = {
  name: "reference_breakdown",
  description: "The director's read of the reference video.",
  input_schema: {
    type: "object", additionalProperties: false,
    required: ["shots", "look", "captions", "hook", "structure"],
    properties: {
      shots: { type: "array", items: { type: "object", additionalProperties: false, required: ["i", "what", "angle", "move", "speed"], properties: {
        i: { type: "integer", description: "the shot number from the list" },
        what: { type: "string", description: "what happens, in under 12 words, no names" },
        angle: { type: "string", enum: ["eye level", "low", "high", "top down", "close-up", "wide", "over the shoulder", "first person"] },
        move: { type: "string", enum: ["static", "push in", "pull out", "pan", "tilt", "orbit", "tracking", "handheld", "zoom", "fly-through", "cut-in effect"] },
        speed: { type: "string", enum: ["still", "slow", "medium", "fast"] },
      } } },
      look: { type: "object", additionalProperties: false, required: ["style", "lighting", "lightingMood", "palette"], properties: {
        style: { type: "string", description: "e.g. blocky 3D game, clean 3D cutaway, 2D cartoon, live action, screen recording" },
        lighting: { type: "string", description: "a few words" },
        lightingMood: { type: "string", enum: ["day", "golden", "dusk", "night", "neon", "dark", "studio"] },
        palette: { type: "string", description: "the main colours in a few words" },
      } },
      captions: { type: "object", additionalProperties: false, required: ["present", "size", "position", "wordsAtATime", "style"], properties: {
        present: { type: "boolean" }, size: { type: "string", enum: ["small", "medium", "large", "huge"] },
        position: { type: "string", enum: ["top", "middle", "lower", "bottom"] }, wordsAtATime: { type: "integer" },
        style: { type: "string", description: "font weight, outline, highlight colour, in a few words" },
      } },
      hook: { type: "object", additionalProperties: false, required: ["kind", "topic"], properties: {
        kind: { type: "string", description: "the KIND of hook in the first 2 seconds (e.g. 'a strange rule stated as fact', 'result first, then why'), never its exact words" },
        topic: { type: "string", description: "the subject in under 8 words, no names" },
      } },
      structure: { type: "array", items: { type: "object", additionalProperties: false, required: ["part", "start", "end", "what"], properties: {
        part: { type: "string", enum: ["hook", "setup", "build", "twist", "payoff", "loop", "call to action"] },
        start: { type: "number" }, end: { type: "number" }, what: { type: "string", description: "under 10 words, no names" },
      } } },
    },
  },
};

/** one vision call: the contact sheet + the shot list + the transcript, read like a director */
export async function visionRead({ sheet, shots, words, seconds, apiKey, fetchImpl = fetch }) {
  const img = (await readFile(sheet.file)).toString("base64");
  const inSheet = new Set(sheet.order);
  const shotList = shots.map((s) => {
    const said = words.filter((w) => w.start >= s.start - 0.05 && w.start < s.end).map((w) => w.word).join(" ");
    return `${s.i}. ${s.start.toFixed(1)}-${s.end.toFixed(1)} s (${s.seconds} s)${inSheet.has(s.i) ? ` [tile ${sheet.order.indexOf(s.i) + 1}]` : ""}${said ? `: "${said.slice(0, 120)}"` : ""}`;
  }).join("\n");
  const req = {
    model: SCAN_PRICES.vision.model, max_tokens: 6000,
    // structured output (Sonnet 5.5 can't be forced to call a tool): the answer IS the breakdown JSON
    output_config: { effort: "low", format: { type: "json_schema", schema: VISION_TOOL.input_schema } },
    system: "You are a film director breaking down a short video so a team can match its rhythm and style with a completely new story. Describe neutrally. Never write any creator name, @handle, watermark, logo text or brand. Describe each tiled shot; skip shots without a tile.",
    messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: img } },
      { type: "text", text: `The image is a contact sheet: the middle frame of each shot, ${sheet.cols} per row, left to right then top to bottom (tile 1 is top left). The video is ${seconds.toFixed(1)} s long with ${shots.length} shots.\n\nSHOTS (number, time, what is said):\n${shotList}\n\nAnswer with the breakdown JSON. The hook is the first 2 seconds. Structure covers the whole video with times in seconds.` },
    ] }],
  };
  const res = await fetchImpl("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" }, body: JSON.stringify(req) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`vision ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
  let input = null;
  try { input = JSON.parse((body.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("")); } catch { input = null; }
  if (!input) throw new Error("vision: no breakdown");
  const u = body.usage ?? {}, p = SCAN_PRICES.vision;
  const usd = ((u.input_tokens ?? 0) * p.input + (u.output_tokens ?? 0) * p.output + (u.cache_creation_input_tokens ?? 0) * p.input * 1.25 + (u.cache_read_input_tokens ?? 0) * p.input * 0.1) / 1e6;
  return { read: input, usd, tokens: { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0 } };
}

/** music / sound under the voice: sound keeps going in the gaps between words (silences cover few of them) */
export function soundUnderVoice(words, silences) {
  const gaps = [];
  for (let i = 1; i < words.length; i++) { const g = [words[i - 1].end, words[i].start]; if (g[1] - g[0] >= REFERENCE.pauseSec) gaps.push(g); }
  if (!gaps.length) return null;
  const covered = gaps.filter(([a, b]) => silences.some(([s, e]) => s <= a + 0.15 && e >= b - 0.15)).length;
  return covered / gaps.length < 0.3;
}

/** the Reference breakdown from the free half + the transcript + the vision read */
export function buildBreakdown({ ff, transcript, vision, costs }) {
  const { info, shots, sound } = ff;
  const words = transcript?.words ?? [];
  const byShot = new Map((vision?.read?.shots ?? []).map((s) => [s.i, s]));
  const outShots = shots.map((s) => {
    const v = byShot.get(s.i);
    return { i: s.i, start: s.start, end: s.end, seconds: s.seconds, keyframes: s.keyframes, what: v ? scrubCreatorMarks(v.what) : null, camera: v ? { angle: v.angle, move: v.move, speed: v.speed } : null };
  });
  const stats = { ...shotStats(shots, info.seconds), ...speechStats(words) };
  const events = transcript?.events ?? [];
  const firstWords = words.filter((w) => w.start < 2.2).map((w) => w.word).join(" ");
  const read = vision?.read ?? {};
  return {
    v: 1,
    source: { hash: ff.hash, seconds: Math.round(info.seconds * 100) / 100, width: info.width, height: info.height, fps: Math.round(info.fps) },
    shots: outShots, stats,
    audio: { voice: words.length >= 5, music: words.length >= 5 ? soundUnderVoice(words, sound.silences) : info.hasAudio && sound.silences.length === 0, sfx: events.length ? true : null, events: [...new Set(events)].slice(0, 8), loudness: sound.lufs },
    transcript: { words: words.length, text: scrubCreatorMarks(words.map((w) => w.word).join(" ")).slice(0, 1500), language: transcript?.language ?? null },
    look: read.look ?? null,
    captions: read.captions ?? null,
    hook: read.hook ? { kind: read.hook.kind, topic: scrubCreatorMarks(read.hook.topic), text: scrubCreatorMarks(firstWords) } : null,
    structure: (read.structure ?? []).map((p) => ({ ...p, what: scrubCreatorMarks(p.what) })),
    cost: { usd: Math.round(costs.reduce((a, c) => a + c.usd, 0) * 10000) / 10000, parts: costs },
  };
}

/** the paid half end to end: transcript (if there is sound) + vision -> breakdown */
export async function analyze(ff, { elevenKey, openaiKey, anthropicKey, fetchImpl = fetch, onStep = () => {}, log = console.warn } = {}) {
  const costs = [];
  let transcript = null;
  if (ff.mp3 && elevenKey) {
    try {
      transcript = await transcribe(ff.mp3, { apiKey: elevenKey, fetchImpl });
      costs.push({ part: "transcript", provider: "elevenlabs", usd: Math.round((ff.info.seconds / 3600) * SCAN_PRICES.scribeUsdPerHour * 10000) / 10000, estimate: true });
    } catch (e) { log(`[reference-scan] Scribe failed, using the backup: ${String(e?.message ?? e).slice(0, 160)}`); }
  }
  if (ff.mp3 && !transcript && openaiKey) {
    transcript = await transcribeOpenAI(ff.mp3, { apiKey: openaiKey, fetchImpl });
    costs.push({ part: "transcript", provider: "openai", usd: Math.round((ff.info.seconds / 60) * SCAN_PRICES.whisperUsdPerMin * 10000) / 10000 });
  }
  await onStep("watching");
  const vision = await visionRead({ sheet: ff.sheet, shots: ff.shots, words: transcript?.words ?? [], seconds: ff.info.seconds, apiKey: anthropicKey, fetchImpl });
  costs.push({ part: "vision", usd: Math.round(vision.usd * 10000) / 10000, tokens: vision.tokens });
  return buildBreakdown({ ff, transcript, vision, costs });
}
