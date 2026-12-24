// The creator hub (owner, 2026-12-24, step 13): the four templates and their real settings. ONE file for the pages and
// for hub-api: the page shows what these lists say, the server checks a choice against the same lists and turns it into
// the exact job the template's own function would make. Prices are not here: priceKey names the tool_prices row.
import { OFFERED_SCENARIOS, SCARY_COUNTRIES } from "../director/scaryScenarios.js";
import { NW_HIDDEN, WITNESS_EPISODES } from "../director/styles.js";
import { CAPTION_STYLES, KOKORO_VOICES, REDDIT_AVATARS, REDDIT_CARD_STYLES, REDDIT_LENGTHS, REDDIT_MODES, clippingTemplate, defaultClipOptions, redditAvatarFor } from "../clipping/config.js";
import { GAMEPLAY, gameplayById } from "../clipping/gameplay.js";
import { renderParams } from "../clipping/requests.js";
import { composeStory, REDDIT_ANSWERS_MAX, REDDIT_TITLE_MAX } from "../clipping/storyClean.js";
import { topicProblem, TOPIC } from "../blockyWorlds/safety.js";
import { MOODS } from "../blockyWorlds/formulas.js";

export const PREVIEW_SECONDS = 5;
/** what one preview is counted as before it is made (its real cost, about $0.01 at most, replaces it afterwards) */
export const PREVIEW_RESERVE_USD = 0.02;

export const HUB_TEMPLATES = Object.freeze([
  { id: "scary-stories", name: "Scary Stories", line: "Narrated horror episodes, 70 to 80 seconds each.", preview: true },
  { id: "nightmare-wheel", name: "Nightmare Wheel", line: "One wheel picks what hunts you, the other what saves you.", preview: true },
  { id: "in-this-town", name: "In This Town", line: "A 3D town with one strange rule.", preview: false },
  { id: "clipping-reddit", name: "Reddit Story", line: "A post read aloud over gameplay.", preview: true },
]);
export const hubTemplate = (id) => HUB_TEMPLATES.find((t) => t.id === id) ?? null;

export const NW_LENGTHS = Object.freeze([60, 90, 120]);
export const TOWN_LENGTHS = Object.freeze([60, 90, 120]);
export const LIMITS = Object.freeze({ scaryIdea: 200, situation: 400, topic: TOPIC.max, title: REDDIT_TITLE_MAX, body: 5000, answers: REDDIT_ANSWERS_MAX, answer: 500 });
export { OFFERED_SCENARIOS, SCARY_COUNTRIES, WITNESS_EPISODES, REDDIT_LENGTHS, REDDIT_MODES, KOKORO_VOICES, CAPTION_STYLES, REDDIT_CARD_STYLES, REDDIT_AVATARS, GAMEPLAY, MOODS };

export class HubError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
const bad = (message) => { throw new HubError("BAD_INPUT", message); };
// eslint-disable-next-line no-control-regex -- control characters are what it takes out
const line = (v, max) => String(v ?? "").replace(/[<>\u0000]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);

/** the settings a template starts with (its own page's defaults) */
export function defaultSettings(id) {
  if (id === "scary-stories") return { scenario: OFFERED_SCENARIOS[0].id, twist: "surprise", idea: "", episodes: 3, country: "US" };
  if (id === "nightmare-wheel") return { nightmare: "spin", savior: "spin", room: "auto", length: 60, situation: "" };
  if (id === "in-this-town") return { topic: "", mood: "horror", length: 60 };
  const d = defaultClipOptions(clippingTemplate("clipping-reddit"));
  return { mode: d.redditMode, title: "", body: "", answers: [], length: d.length, voice: d.voice, gameplay: d.gameplay, captionStyle: d.captionStyle, cardStyle: d.cardStyle, avatar: "random", username: d.username, cleanLanguage: true };
}

/** the tool_prices row of the full video */
export function priceKeyOf(id, s) {
  if (id === "scary-stories") return "scary-stories:episode";
  if (id === "nightmare-wheel") return `nightmare-wheel:${oneOf(Number(s?.length), NW_LENGTHS, 60)}`;
  if (id === "in-this-town") return `blocky-worlds:video-${oneOf(Number(s?.length), TOWN_LENGTHS, 60)}`;
  return `clipping-story:${oneOf(Number(s?.length), REDDIT_LENGTHS, 60)}`;
}
export const HUB_PRICE_KEYS = Object.freeze(["scary-stories:episode", ...NW_LENGTHS.map((l) => `nightmare-wheel:${l}`), ...TOWN_LENGTHS.map((l) => `blocky-worlds:video-${l}`), ...REDDIT_LENGTHS.map((l) => `clipping-story:${l}`)]);

/** what is missing before "Create free preview" / "Continue" can work, in plain words, or null */
export function missing(id, s) {
  if (id === "in-this-town") return topicProblem(line(s?.topic, 400));
  if (id === "clipping-reddit") {
    if (line(s?.title, LIMITS.title).length < 5) return "Write a title for the post first.";
    if (s?.mode === "ask") return (s?.answers ?? []).filter((a) => line(a, LIMITS.answer)).length ? null : "Write at least one answer first.";
    return line(s?.body, LIMITS.body).length < 40 ? "Write the story first (a few sentences)." : null;
  }
  return null;
}

/**
 * The choices of the page -> { settings (cleaned), job (exactly what the full video is made with), priceKey }.
 * seed: the account's id; "random" things that show in the first 5 seconds are settled here, once.
 */
export function checkedJob(id, raw, seed = "") {
  const t = hubTemplate(id);
  if (!t) throw new HubError("BAD_INPUT", "Pick a template from the list.");
  const s = raw && typeof raw === "object" ? raw : {};
  const problem = missing(id, s);
  if (problem) bad(problem);
  if (id === "scary-stories") {
    const scenario = OFFERED_SCENARIOS.find((x) => x.id === s.scenario) ?? bad("Pick a story from the list.");
    const settings = {
      scenario: scenario.id, twist: scenario.twists.some((x) => x.id === s.twist) ? s.twist : "surprise", idea: line(s.idea, LIMITS.scaryIdea),
      episodes: oneOf(Number(s.episodes), WITNESS_EPISODES, 3), country: SCARY_COUNTRIES.some((c) => c.code === s.country) ? s.country : "US",
    };
    return { settings, job: { ...settings, idea: settings.idea || null, title: scenario.title }, priceKey: priceKeyOf(id, settings) };
  }
  if (id === "nightmare-wheel") {
    // (a name that is not in the cast, only possible in a hand-made request, is refused by the machine that draws it)
    const idOr = (v, other) => (/^[a-z0-9_-]{1,40}$/.test(String(v ?? "")) && !NW_HIDDEN.includes(v) ? String(v) : other);
    const settings = {
      nightmare: idOr(s.nightmare, "spin"), savior: idOr(s.savior, "spin"), room: idOr(s.room, "auto"),
      length: oneOf(Number(s.length), NW_LENGTHS, 60), situation: line(s.situation, LIMITS.situation),
    };
    return { settings, job: { ...settings, situation: settings.situation || null, narrator: "kokoro", hidden: [...NW_HIDDEN] }, priceKey: priceKeyOf(id, settings) };
  }
  if (id === "in-this-town") {
    const settings = { topic: line(s.topic, LIMITS.topic), mood: oneOf(s.mood, Object.keys(MOODS), "horror"), length: oneOf(Number(s.length), TOWN_LENGTHS, 60) };
    return { settings, job: settings, priceKey: priceKeyOf(id, settings) };
  }
  // Reddit Story: the same check as its own page (renderParams), without uploads
  const mode = oneOf(s.mode, REDDIT_MODES.map((m) => m.id), "story");
  const settings = {
    // eslint-disable-next-line no-control-regex -- control characters are what it takes out
    mode, title: line(s.title, LIMITS.title), body: mode === "story" ? String(s.body ?? "").replace(/[<>\u0000]/g, "").replace(/\r/g, "").trim().slice(0, LIMITS.body) : "",
    answers: mode === "ask" ? (Array.isArray(s.answers) ? s.answers : []).map((a) => line(a, LIMITS.answer)).filter(Boolean).slice(0, LIMITS.answers) : [],
    length: oneOf(Number(s.length), REDDIT_LENGTHS, 60), voice: oneOf(s.voice, KOKORO_VOICES.map((v) => v.id), KOKORO_VOICES[0].id),
    gameplay: gameplayById(s.gameplay) ? s.gameplay : "random", captionStyle: oneOf(s.captionStyle, CAPTION_STYLES.map((c) => c.id), "pop"),
    cardStyle: oneOf(s.cardStyle, REDDIT_CARD_STYLES.map((c) => c.id), "modern"), avatar: oneOf(s.avatar, REDDIT_AVATARS.map((a) => a.id), "random"),
    username: line(s.username, 24), cleanLanguage: s.cleanLanguage !== false,
  };
  let job;
  try {
    job = renderParams({
      template: id, story: { text: composeStory(settings) },
      options: { ...settings, redditMode: mode, avatar: settings.avatar === "random" ? redditAvatarFor(`${seed}:${settings.title}`) : settings.avatar },
    });
  } catch { bad("The story is too short."); }
  return { settings: { ...settings, username: job.options.username }, job, priceKey: priceKeyOf(id, settings) };
}

/** one line that names the user's video ("The Doorbell, 3 episodes") */
export function videoTitle(id, s) {
  if (id === "scary-stories") return OFFERED_SCENARIOS.find((x) => x.id === s?.scenario)?.label ?? "Scary Stories";
  if (id === "in-this-town") return s?.topic || "In This Town";
  if (id === "clipping-reddit") return s?.title || "Reddit Story";
  return "Nightmare Wheel";
}

/** "Suggest an idea": ready ideas, free, no call */
export const IDEAS = Object.freeze({
  "scary-stories": ["The person I am talking to has been standing behind me the whole time", "I find a second phone in my house and it is still recording", "My neighbor waves at me every night, but the house has been empty for years", "I hear my own voice coming from the room next door", "Someone has been leaving my shoes in a different place every night", "The photos on my phone show me asleep, and I live alone"],
  "nightmare-wheel": ["I am home alone and the power goes out", "I wake up and my bedroom door is open", "I am hiding in the bathroom and hear footsteps", "It is my first night in a new house", "I look in the mirror and something is behind me"],
  "in-this-town": ["In this town, nobody is allowed to close their curtains", "In this town, everyone gets one minute of daylight", "In this town, you have to pay to remember your name", "In this town, the streetlights choose who goes home", "In this town, every door opens to a different house each night", "In this town, silence is the only money"],
  "clipping-reddit": ["My roommate has been secretly renting out my room while I am at work", "I found out why my neighbor never opens the curtains", "My boss fired me and then needed my password", "I got invited to my own surprise funeral", "The wedding guest nobody knew"],
});
