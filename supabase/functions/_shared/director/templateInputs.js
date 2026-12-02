// ONE DEFINITION PER TEMPLATE (owner 2026-11-29: "Maestro and the new studios must make each template with that template's
// own instructions and inputs, the same as its own page"). What each template's OWN PAGE asks before it can generate
// (read from the pages, 2026-11-29: the file:line of each is in docs/template-inputs.md), with its options, limits and
// defaults. Maestro reads it: it asks every `ask: "chat"` question it doesn't know yet (with the default, so "go" works),
// keeps the answers on the plan (extras.inputs) and won't offer Generate while a required one is missing. `ask: "page"`
// = the template's own page asks it when the plan is opened there (a long picker, photos, per-scene fields).
// Shared by the site, director-api and maestro-api (plain JS). The price stays where it is computed today (`price`).
//   NEXT (after launch): the template pages read their options from here too, so the three can never drift; until then
//   tests/templateInputs.test.mjs fails when a page's own option list stops matching this file.
import { WITNESS_EPISODES } from "./styles.js";
import { OFFERED_SCENARIOS, SCARY_TWIST_IDS } from "./scaryScenarios.js";

const Q = (id, label, o = {}) => ({ id, label, ask: "chat", required: true, ...o });
const QUALITY = (prefix) => Q("quality", "Quality", { options: ["v2", "v3", "v4"].map((v) => (prefix ? `${prefix}-${v}` : v)), default: prefix ? `${prefix}-v2` : "v2", labels: ["Standard", "Better", "Best"], note: "higher plans unlock the better ones", required: false, ask: "page" });

export const TEMPLATE_INPUTS = Object.freeze({
  "the-witness": { made: "plan", questions: [
    // (owner 2026-12-02) picked from a list, never typed: a typed idea can ask for a scene the renderer cannot draw
    Q("scenario", "Which story", { options: OFFERED_SCENARIOS.map((x) => x.id), labels: OFFERED_SCENARIOS.map((x) => x.label), default: "window-witness", strict: true }),
    Q("twist", "The twist", { options: SCARY_TWIST_IDS, labels: ["Surprise me", ...OFFERED_SCENARIOS.flatMap((x) => x.twists.map((t) => t.label))], default: "surprise", strict: true, required: false, note: "only the picked story's own twists, or Surprise me" }),
    Q("episodes", "How many episodes?", { options: WITNESS_EPISODES, default: 3, strict: true }),
    Q("episode", "Episode to plan", { options: [1, ...WITNESS_EPISODES], default: 1, strict: true, required: false, ask: "selection" }),
  ] },
  "in-this-town": { made: "chat", price: "styles.js TOWN_PRICES (the chat) = the server's blocky-worlds:video-<s>", questions: [
    Q("idea", "The idea or your own script", { note: "a topic, or your own lines (they stay word for word)" }),
    Q("length", "Length", { options: [60, 90, 120], default: 60 }),
    Q("version", "Version", { options: ["funny", "spooky", "wholesome"], labels: ["Funny", "Spooky", "Wholesome"], default: "spooky", required: false }),
  ] },
  "cutaway-explainer": { made: "chat", price: "cutaway/quote.js videoCredits (custom 30 / 60)", questions: [
    Q("idea", "What it explains", { max: 120, note: "a thing our cutaway kit can build (no cars, machines or electronics)" }),
    Q("length", "Length", { options: [30, 60], default: 60 }),
  ] },
  "blocky-stories": { made: "page", price: "Blocky Stories' own page estimate (blockyEstimates.js estimateStory)", questions: [
    Q("idea", "The idea", { min: 10, max: 1000 }),
    Q("mode", "One video or a series", { options: ["single", "series"], labels: ["One video", "A series"], default: "single" }),
    Q("episodes", "Episodes in the series", { options: [3, 4, 5, 6, 7, 8, 9, 10], default: 8, when: { mode: "series" } }),
    Q("length", "Length", { options: [15, 20, 30, 45, 60], default: 30 }),
    Q("cast", "Characters (1-3; a series 2-5)", { ask: "page" }),
    QUALITY("v"),
  ] },
  "ai-fruit-story": { made: "page", price: "ai-fruit-story-v2/pricing/fruitV2Estimates.js estimateStory", questions: [
    Q("idea", "The idea", { min: 10, max: 1000 }),
    Q("mode", "One video or a series", { options: ["single", "series"], labels: ["One video", "A series"], default: "single" }),
    Q("episodes", "Episodes in the series", { options: [3, 4, 5, 6, 7, 8, 9, 10], default: 8, when: { mode: "series" }, note: "the plan is free; each episode is made on its own" }),
    Q("length", "Length", { options: [15, 20, 30, 45, 60], default: 20 }),
    Q("format", "Shape", { options: ["9:16", "16:9"], labels: ["Tall", "Wide"], default: "9:16" }),
    Q("cast", "Characters (1-3; a series 2-5)", { ask: "page" }),
    QUALITY("v"),
  ] },
  "two-am": { made: "page", price: "twoAmApi.js totalCreditsForQuality (6 images)", questions: [
    Q("idea", "The prompt", { max: 240 }),
    Q("style", "Style", { options: ["auto", "anime", "realistic", "dreamcore", "cinematic"], labels: ["Auto", "Anime", "Realistic", "Dreamcore", "Cinematic"], default: "auto", required: false }),
    QUALITY("twoam"),
  ] },
  "thirty-days": { made: "page", price: "thirtyDaysApi.js estimateTotalCredits", plan: "starter", questions: [
    Q("idea", "The universe", { min: 2, max: 120 }),
    Q("mode", "One video or a series", { options: ["single", "series"], labels: ["One video", "A 30-day series"], default: "single" }),
    Q("daysPerEpisode", "Days per episode", { options: [1, 2, 3, 5], labels: ["1 (30 episodes)", "2 (15)", "3 (10)", "5 (6)"], default: 1, when: { mode: "series" } }),
    Q("visualStyle", "Look", { ask: "page", required: false }),
    QUALITY("thirtydays"),
  ] },
  "face-asmr": { made: "page", price: "faceAsmrApi.js calcCredits", questions: [
    Q("length", "Length", { options: [15, 30, 45], default: 30 }),
    Q("scenes", "Each scene: a description or a photo", { ask: "page" }),
    Q("background", "Background", { ask: "page", required: false, default: "white-marble" }),
    QUALITY("face"),
  ] },
  "clay-rescue": { made: "page", price: "clayRescueApi.js calcCredits", questions: [
    Q("length", "Length", { options: [30, 45], default: 30 }),
    Q("aiMode", "Who picks the rescues", { options: ["ai", "me"], labels: ["The AI picks them", "I write each one"], default: "ai" }),
    Q("scenes", "Each rescue's problem and fix (20 characters each)", { ask: "page", when: { aiMode: "me" } }),
    QUALITY("clay"),
  ] },
  "micro-camera-animal": { made: "page", price: "microCameraAnimalApi.js calcCredits", questions: [
    Q("idea", "One animal", { max: 40, note: "one animal, up to 4 words" }),
    Q("length", "Length", { options: [15, 30], default: 15 }),
    QUALITY("micro"),
  ] },
  "ai-cooking-matic": { made: "page", price: "cookingMaticApi.js calcVisualCredits + the server's service fee", questions: [
    Q("idea", "The dish (or let the AI choose)", { required: false, default: "AI chooses" }),
    Q("vibe", "Vibe", { ask: "page", required: false, default: "dark-moody" }),
  ] },
  "kit-swap": { made: "page", price: "footballerNationalitySwapApi.js calcCredits", questions: [
    Q("sceneCount", "How many swaps", { options: [3, 4, 5], default: 3 }),
    Q("scenes", "Each swap: the footballer and the nationality", { ask: "page" }),
    QUALITY("footballer"),
  ] },
  "cartoon-drive-by": { made: "page", price: "cartoonDriveByApi.js calcCredits", questions: [
    Q("idea", "The world", { min: 8, max: 180 }),
    Q("vehicle", "Vehicle", { options: ["car", "bus", "train", "camper van"], labels: ["Car", "Bus", "Train", "Camper van"], default: "car", required: false }),
    Q("mood", "Mood", { ask: "page", required: false, default: "golden-dusk" }),
    QUALITY("cartoon-drive"),
  ] },
  "behind-the-scenes": { made: "page", price: "behindTheScenesApi.js calcCredits", questions: [
    Q("idea", "The place", { min: 8, max: 180 }),
    Q("disaster", "What happens on set", { ask: "page", required: false, default: "wave" }),
    Q("vantage", "Camera", { options: ["tank-edge", "gantry", "crane-follow"], labels: ["Tank edge", "Gantry", "Crane follow"], default: "tank-edge", required: false }),
    QUALITY("bts"),
  ] },
  "long-form": { made: "page", price: "the quote-long-form-project function", questions: [
    Q("idea", "The topic"),
    Q("niche", "Niche", { ask: "page" }),
    Q("voice", "Voice", { ask: "page" }),
    Q("length", "Length (minutes)", { options: [480, 600, 720, 900], labels: ["8 min", "10 min", "12 min", "15 min"], default: 600 }),
    Q("depth", "How deep it explains", { options: ["simple", "balanced", "deep"], labels: ["Simple", "Balanced", "Deep"], default: "balanced", required: false }),
  ] },
});

/** the questions of a template that apply with these answers (a "when" follows another answer) */
export function questionsOf(styleId, answers = {}) {
  const t = TEMPLATE_INPUTS[styleId];
  if (!t) return [];
  return t.questions.filter((q) => !q.when || Object.entries(q.when).every(([k, v]) => (answers[k] ?? questionDefault(styleId, k)) === v));
}
const questionDefault = (styleId, id) => TEMPLATE_INPUTS[styleId]?.questions.find((q) => q.id === id)?.default;

/** the chat questions (beyond the idea / length / version the plan itself carries) that are required and not answered yet */
export function missingInputs(styleId, answers = {}) {
  const PLAN = new Set(["idea", "length", "version", "format"]);
  // (a default doesn't count until the person confirmed it: "go" after the question = the default, sent by Maestro)
  return questionsOf(styleId, answers).filter((q) => q.ask === "chat" && q.required && !PLAN.has(q.id) && (answers[q.id] == null || answers[q.id] === ""));
}

/** the answers, cleaned to each question's own options / limits (anything else is dropped; defaults fill what's missing) */
export function cleanInputs(styleId, raw = {}) {
  const out = {};
  for (const q of TEMPLATE_INPUTS[styleId]?.questions ?? []) {
    if (["idea", "length", "version"].includes(q.id)) continue;   // the plan carries these
    // only answers actually given (never a default for an unasked question: that's how a missing one is found)
    if (raw?.[q.id] == null || raw[q.id] === "") continue;
    let v = raw?.[q.id];
    if (q.options) { const hit = q.options.find((o) => String(o) === String(v)); v = hit ?? (q.strict ? null : q.default ?? null); }
    else if (typeof v === "string") v = v.trim().slice(0, q.max ?? 200) || null;
    if (v != null) out[q.id] = v;
  }
  return out;
}

/** one line per template for Maestro: its questions, the chat ones with their options and defaults */
export function questionsLine(styleId) {
  const qs = TEMPLATE_INPUTS[styleId]?.questions ?? [];
  const chat = qs.filter((q) => q.ask === "chat" && !["idea", "length", "version"].includes(q.id))
    .map((q) => `${q.label} [${q.id}] (${q.options ? q.options.map((o, i) => `${q.labels?.[i] ?? o}${o === q.default ? " = default" : ""}`).join(" / ") : "free text"}${q.when ? `; only when ${Object.entries(q.when).map(([k, v]) => `${k} is ${v}`).join(", ")}` : ""})`);
  const page = qs.filter((q) => q.ask === "page").map((q) => q.label);
  return `${chat.length ? `Ask: ${chat.join("; ")}.` : ""}${page.length ? ` Its page asks: ${page.join(", ")}.` : ""}`.trim();
}
