// CLIPPING STUDIO (owner 2026-12-07): the one list of what Clipping Studio offers. Read by the site (studio page, prompt
// bar, Maestro tags), Maestro's brief, clipping-api and the render pipeline (scripts/clipping). OWNER-ONLY until the
// owner says it's ready: everything here is shown / accepted only on the server's yes (CLIPPING_ACCESS, the same modes
// as STUDIO_V2_ACCESS: owner (default) | all | off; see maestro-api's access answer and clipping-api).
// Kept OUT of STYLES (like Nightmare Wheel) so no one else's Create page or Maestro prompt ever lists it.

import { showcaseVideos } from "./showcase.js";
import { geminiChoices, GEMINI_CHOICE_PREFIX } from "../voice/voiceConfig.js";

// (round 7) the studio's three covers: the first showcase video of the story templates (showcase.js is the one list)
const SHOW_COVERS = [...showcaseVideos("clipping-reddit").slice(0, 2), ...showcaseVideos("clipping-document").slice(0, 1)];

export const CLIPPING_STUDIO = Object.freeze({
  id: "clipping", name: "Clipping Studio", line: "Turn streams and stories into shorts over gameplay.",
  format: "9:16", lengths: [15, 30, 60, 90], defaultLength: 30,
  preview: SHOW_COVERS[0]?.src ?? null, poster: SHOW_COVERS[0]?.poster ?? "/clipping/posters/streamer-cutout.svg", sort: 5,
  covers: SHOW_COVERS.map((v) => ({ src: v.src, poster: v.poster })),
  gate: "clipping",
});

export const CLIPPING_CATEGORIES = Object.freeze([
  { id: "streamer", label: "Streamer" },
  { id: "stories", label: "Stories" },
]);

export const CLIP_LENGTHS = Object.freeze([15, 30, 60, 90]);
// Reddit Story lengths (owner 2026-12-08): longer videos are what earns on TikTok / YouTube
export const REDDIT_LENGTHS = Object.freeze([30, 60, 120, 180, 300]);
export const REDDIT_MODES = Object.freeze([
  { id: "story", label: "Story", hint: "One post: the title on the card, then the story read out" },
  { id: "ask", label: "Ask Reddit", hint: "One question on the card, then the answers read one by one (1., 2., 3.)" },
]);
export const REDDIT_DEFAULT_USER = "AskTheInternet";
// the start card (owner 2026-12-09): two looks, our own art (no Reddit logo); 20 cartoon avatars made by us
// (scripts/clipping/cardArt.mjs -> public/clipping/card/avatars/<id>.png), "random" = one picked per video
export const REDDIT_CARD_STYLES = Object.freeze([
  { id: "modern", label: "Modern card", hint: "Avatar, name with a blue tick, awards, the title" },
  { id: "classic", label: "Classic post", hint: "Community, posted by, the title, upvotes and comments" },
]);
export const REDDIT_COMMUNITY = "AskTheInternet";
export const REDDIT_AVATARS = Object.freeze(["Sunny", "Milo", "Juniper", "Rex", "Ivy", "Kai", "Luna", "Otis", "Pip", "Nova", "Bruno", "Zara", "Fox", "Panda", "Frog", "Robo", "Alien", "Cat", "Pup", "Owl"].map((label, i) => ({ id: `a${String(i + 1).padStart(2, "0")}`, label, file: `/clipping/card/avatars/a${String(i + 1).padStart(2, "0")}.png` })));
export const redditAvatarFor = (seed) => { let h = 2166136261; for (const c of String(seed ?? "")) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return REDDIT_AVATARS[(h >>> 0) % REDDIT_AVATARS.length].id; };
// "Use my own voice": an uploaded voiceover; captions come from it (faster-whisper, free), the length follows it
export const CLIP_AUDIO = Object.freeze({ exts: ["mp3", "wav", "m4a"], maxBytes: 60 * 1024 * 1024, maxSeconds: 300 });
export const REDDIT_DEFAULT_GAMEPLAY = "first-person-parkour";
// Document Story v2 (owner 2026-12-09, round 7): the same inputs, lengths, prices, background picker and Pop captions as
// Reddit Story, a paper start card (file icon + file name + the title), and two layouts
export const DOC_LAYOUTS = Object.freeze([
  { id: "document", label: "Document", hint: "The page scrolls on top with the line being read marked, gameplay below" },
  { id: "fullscreen", label: "Full screen", hint: "Gameplay full screen, the page card while the title is read, then big captions" },
]);
export const DOC_NAME_MAX = 40;
/** the file name on the document card: the user's (cleaned) or one made from the title */
export function docNameFor(name, title) {
  // eslint-disable-next-line no-control-regex -- control characters are taken out of the file name on purpose
  const n = String(name ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim();
  // long names keep their extension (the card's file icon comes from it)
  if (n) { const m = n.match(/^(.*?)(\.[a-z0-9]{2,4})?$/i); return `${m[1].slice(0, DOC_NAME_MAX - 5).trim() || "my-story"}${m[2] ?? ".pdf"}`; }
  const slug = String(title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28).replace(/-+$/, "");
  return `${slug || "my-story"}.pdf`;
}
/** Reddit Story and Document Story share the v2 story inputs (title, cleaning, own voice, background upload) */
export const isStoryV2 = (id) => id === "clipping-reddit" || id === "clipping-document";
// uploads (v1): our own upload only, never a link we download
export const CLIP_UPLOAD = Object.freeze({ maxBytes: 1024 * 1024 * 1024, maxSeconds: 30 * 60, types: ["video/mp4", "video/quicktime", "video/webm"], exts: ["mp4", "mov", "webm"] });
export const CLIP_STORY_MAX = 6000;           // characters of pasted text / extracted document text
export const CLIP_DOC_TYPES = Object.freeze({ exts: ["pdf", "txt", "docx", "md"], maxBytes: 10 * 1024 * 1024 });
export const CLIP_MOMENTS_MAX = 5;

export const CAPTION_STYLES = Object.freeze([
  { id: "bold", label: "Bold white", hint: "White with a black outline" },
  { id: "yellow", label: "Yellow word", hint: "The word being said turns yellow" },
  { id: "big", label: "Big center", hint: "1 to 3 big words in the middle" },
  { id: "pop", label: "Pop words", hint: "1-2 rounded words in the middle, a colour word every few" },
]);
// the free Kokoro voices offered for stories (all in voices-v1.0.bin)
export const KOKORO_VOICES = Object.freeze([
  { id: "am_michael", label: "Michael (US, calm)" },
  { id: "af_heart", label: "Heart (US, warm)" },
  { id: "am_adam", label: "Adam (US, deep)" },
  { id: "af_bella", label: "Bella (US, bright)" },
  { id: "bm_george", label: "George (UK)" },
  { id: "bf_emma", label: "Emma (UK)" },
]);
// (owner 2026-12-15) Reddit Story + Document Story: the user may also pick a Gemini voice (voiceConfig.js choices), stored
// as options.voice "gemini:<voice>". Only the accounts GEMINI_TTS_ACCESS lets in (default: the owner) see or keep one:
// clipping-api swaps it for the default Kokoro voice for anyone else. Preview: public/clipping/voices/<preview>.mp3.
const GEMINI_KEY_OF = Object.freeze({ "clipping-reddit": "reddit-story", "clipping-document": "document-story" });
/** the Gemini voices offered for this Clipping template: [{ id: "gemini:<voice>", voice, label, style, model, preview }] */
export const geminiStoryVoices = (templateId) => (GEMINI_KEY_OF[templateId] ? geminiChoices(GEMINI_KEY_OF[templateId]) : []);
export const isGeminiVoice = (id) => String(id ?? "").startsWith(GEMINI_CHOICE_PREFIX);
/** the Gemini voice behind options.voice for this template, or null (a Kokoro voice, or not offered for it) */
export const geminiStoryVoice = (templateId, id) => geminiStoryVoices(templateId).find((v) => v.id === id) ?? null;
export const CUTOUT_POSITIONS = Object.freeze([
  { id: "top", label: "Top" },
  { id: "middle", label: "Middle" },
  { id: "bottom-left", label: "Bottom left" },
]);
export const SPLIT_RATIOS = Object.freeze([
  { id: "50", label: "50 / 50" },
  { id: "60", label: "60 / 40" },
]);

// which options each kind of template shows (the prompt bar shows only these)
const STREAMER_OPTS = ["length", "gameplay", "captions", "nameTag", "gameVolume", "findMoments"];
const STORY_OPTS = ["length", "gameplay", "captions", "voice", "gameVolume"];

const ROW = { studios: ["clipping"], formats: ["9:16"], lengths: [...CLIP_LENGTHS], defaultLength: 30, gate: "clipping", clipping: true, planningOnly: true, worksInClaude: false, tier: "paid", sceneRules: [], voice: null, variants: [] };
export const CLIPPING_TEMPLATES = Object.freeze([
  ({
    ...ROW, id: "clipping-cutout", name: "Streamer Cutout", category: "streamer", kind: "streamer", sort: 5.1, badge: "NEW",
    poster: "/clipping/posters/streamer-cutout.svg", preview: null, examples: [],
    options: [...STREAMER_OPTS, "cutoutPosition"],
    direction: "The streamer is cut out of their webcam (background removed) and placed over full-screen gameplay, with an optional name tag and word-by-word captions.",
    hook: "Drop your stream clip: we cut you out and put you over gameplay.",
    ideas: ["The funniest reaction", "The biggest clutch play", "When chat lost it"],
    included: { voice: false, captions: true, music: false },
  }),
  ({
    ...ROW, id: "clipping-split", name: "Streamer Split", category: "streamer", kind: "streamer", sort: 5.2, badge: "NEW",
    poster: "/clipping/posters/streamer-split.svg", preview: null, examples: [],
    options: [...STREAMER_OPTS, "splitRatio"],
    direction: "The stream clip (with facecam) on the top half and gameplay on the bottom half, with word-by-word captions.",
    hook: "Your stream on top, gameplay below. Upload a clip.",
    ideas: ["The best rage moment", "A story I told on stream", "The craziest win"],
    included: { voice: false, captions: true, music: false },
  }),
  ({
    ...ROW, id: "clipping-reddit", name: "Reddit Story", category: "stories", kind: "story", sort: 5.3, badge: "NEW",
    poster: "/clipping/posters/reddit-story.svg", preview: null, examples: [],
    lengths: [...REDDIT_LENGTHS], defaultLength: 60,
    options: [...STORY_OPTS, "redditMode", "username", "avatar", "cardStyle", "cleanLanguage", "ownVoice"],
    direction: "Full-screen gameplay; the post card pops in while the title is read, then big word-by-word captions. Story mode reads one post, Ask Reddit reads a question and its answers one by one.",
    hook: "Paste a story or a question with answers. We read it over gameplay.",
    ideas: ["AITA for skipping my sister's wedding?", "My neighbor kept stealing my packages", "TIFU by replying all"],
    included: { voice: true, captions: true, music: false },
  }),
  ({
    ...ROW, id: "clipping-document", name: "Document Story", category: "stories", kind: "story", sort: 5.4, badge: "NEW",
    poster: "/clipping/posters/document-story.svg", preview: null, examples: [],
    lengths: [...REDDIT_LENGTHS], defaultLength: 60,
    options: [...STORY_OPTS, "docLayout", "docName", "cleanLanguage", "ownVoice"],
    direction: "A paper card with the file name and title pops in while the title is read; then either the page scrolls on top with the line being read marked (Document layout) or full-screen gameplay with big captions (Full screen layout). Read by a free AI voice.",
    hook: "Paste text or drop a PDF / Word file. It scrolls while it's read out.",
    ideas: ["My landlord's letter, read out", "The weirdest terms of service", "A school essay, read out"],
    included: { voice: true, captions: true, music: false },
  }),
].map((t) => {
  // (round 7) the example videos come from the showcase registry: the card plays the first one's 12 s cut, the popup
  // shows them all (with sound: .web)
  const shows = showcaseVideos(t.id);
  const media = shows.length ? { poster: shows[0].poster, preview: shows[0].src, examples: shows } : {};
  return Object.freeze({ ...t, ...media, examplePrompt: t.ideas[0] });
}));
export const clippingTemplate = (id) => CLIPPING_TEMPLATES.find((t) => t.id === id) ?? null;
export const isClipping = (id) => Boolean(clippingTemplate(id));

/** the default options for a template (what the bar starts with) */
export function defaultClipOptions(t) {
  return {
    length: 30, gameplay: "random", captions: true, captionStyle: "yellow", nameTag: "", gameVolume: 0,
    findMoments: false, cutoutPosition: "bottom-left", splitRatio: "50", voice: "am_michael", moments: "",
    // Cutout: the stream's own gameplay behind the streamer by default (a library clip is one tap away)
    ...(t?.id === "clipping-cutout" ? { gameplay: "own" } : {}),
    // Reddit Story v2: 60 s, first-person parkour, pop captions, Story mode, our generic name + avatar
    ...(t?.id === "clipping-reddit" ? { length: 60, gameplay: REDDIT_DEFAULT_GAMEPLAY, captionStyle: "pop", redditMode: "story", username: REDDIT_DEFAULT_USER, avatarUpload: null, bgUpload: null, cardStyle: "modern", avatar: "random", cleanLanguage: true, voiceUpload: null } : {}),
    // Document Story v2 (round 7): the same defaults as Reddit Story, Document layout
    ...(t?.id === "clipping-document" ? { length: 60, gameplay: REDDIT_DEFAULT_GAMEPLAY, captionStyle: "pop", docLayout: "document", docName: "", bgUpload: null, cleanLanguage: true, voiceUpload: null } : {}),
  };
}
export const clipLengthsFor = (t) => (t?.lengths?.length ? t.lengths : CLIP_LENGTHS);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** checks and cleans the options the page sends (unknown = default); never trusts a number blindly */
export function cleanClipOptions(t, raw = {}) {
  const d = defaultClipOptions(t);
  const o = { ...d };
  if (clipLengthsFor(t).includes(Number(raw.length))) o.length = Number(raw.length);
  if (typeof raw.gameplay === "string" && /^[a-z0-9-]{1,40}$/.test(raw.gameplay)) o.gameplay = raw.gameplay;
  if (t?.id === "clipping-reddit") {
    if (REDDIT_MODES.some((m) => m.id === raw.redditMode)) o.redditMode = raw.redditMode;
    o.username = String(raw.username ?? "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 24) || REDDIT_DEFAULT_USER;
    o.avatarUpload = UUID_RE.test(String(raw.avatarUpload ?? "")) ? String(raw.avatarUpload) : null;
    if (REDDIT_CARD_STYLES.some((c) => c.id === raw.cardStyle)) o.cardStyle = raw.cardStyle;
    o.avatar = REDDIT_AVATARS.some((a) => a.id === raw.avatar) ? raw.avatar : "random";
  }
  if (t?.id === "clipping-document") {
    if (DOC_LAYOUTS.some((l) => l.id === raw.docLayout)) o.docLayout = raw.docLayout;
    o.docName = String(raw.docName ?? "").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  }
  if (isStoryV2(t?.id)) {
    o.cleanLanguage = raw.cleanLanguage !== false;
    o.voiceUpload = UUID_RE.test(String(raw.voiceUpload ?? "")) ? String(raw.voiceUpload) : null;
    // "upload" = the user's own background video (looped and cropped to 9:16 by the renderer)
    o.bgUpload = o.gameplay === "upload" && UUID_RE.test(String(raw.bgUpload ?? "")) ? String(raw.bgUpload) : null;
    if (o.gameplay === "upload" && !o.bgUpload) o.gameplay = REDDIT_DEFAULT_GAMEPLAY;
    o.brand = cleanBrand(raw.brand);
  } else if (o.gameplay === "upload") o.gameplay = d.gameplay;
  o.captions = raw.captions !== false;
  if (CAPTION_STYLES.some((c) => c.id === raw.captionStyle)) o.captionStyle = raw.captionStyle;
  o.nameTag = String(raw.nameTag ?? "").replace(/[<>{}\\]/g, "").trim().slice(0, 40);
  const vol = Number(raw.gameVolume);
  o.gameVolume = Number.isFinite(vol) ? Math.max(0, Math.min(40, Math.round(vol))) : d.gameVolume;   // percent, quiet only
  o.findMoments = raw.findMoments === true;
  if (CUTOUT_POSITIONS.some((p) => p.id === raw.cutoutPosition)) o.cutoutPosition = raw.cutoutPosition;
  if (SPLIT_RATIOS.some((p) => p.id === raw.splitRatio)) o.splitRatio = raw.splitRatio;
  if (KOKORO_VOICES.some((v) => v.id === raw.voice) || geminiStoryVoice(t?.id, raw.voice)) o.voice = raw.voice;
  o.moments = String(raw.moments ?? "").replace(/[<>]/g, "").trim().slice(0, 200);
  return o;
}

/**
 * (owner 2026-12-09, r8) the brand kit on a story video: the logo (the user's own picture upload, one corner), the caption
 * size, position and accent colour. null = no kit. The caption STYLE itself is the normal captionStyle option.
 */
export const BRAND_CORNERS = Object.freeze(["tl", "tr", "bl", "br"]);
export const BRAND_POSITIONS = Object.freeze(["top", "middle", "bottom"]);
export function cleanBrand(raw) {
  if (!raw || typeof raw !== "object") return null;
  const scale = Number(raw.scale);
  return {
    logoUpload: UUID_RE.test(String(raw.logoUpload ?? "")) ? String(raw.logoUpload) : null,
    corner: BRAND_CORNERS.includes(raw.corner) ? raw.corner : "tr",
    scale: Number.isFinite(scale) ? Math.round(Math.max(0.6, Math.min(1.6, scale)) * 100) / 100 : 1,
    position: BRAND_POSITIONS.includes(raw.position) ? raw.position : null,
    accent: /^#[0-9a-f]{6}$/i.test(String(raw.accent ?? "")) ? String(raw.accent).toUpperCase() : null,
  };
}

/** a facecam box in source pixels, clamped inside the frame (null = none) */
export function cleanBox(raw, w, h) {
  const n = (v) => Math.round(Number(v));
  if (!raw || ![raw.x, raw.y, raw.w, raw.h].every((v) => Number.isFinite(Number(v)))) return null;
  const x = Math.max(0, Math.min(w - 16, n(raw.x))), y = Math.max(0, Math.min(h - 16, n(raw.y)));
  const bw = Math.max(16, Math.min(w - x, n(raw.w))), bh = Math.max(16, Math.min(h - y, n(raw.h)));
  return { x: x - (x % 2), y: y - (y % 2), w: bw - (bw % 2), h: bh - (bh % 2) };
}

// PRICES: credits per video by length (tool_prices clipping:<length>, the server's numbers; these are the page's
// fallback only). PROPOSAL 2026-12-07, waiting for the owner's OK (docs/clipping-studio.md "Prices").
// OWNER OK 2026-12-07 (v2): 2 / 3 / 4 / 5 credits for 15 / 30 / 60 / 90 s; the AI clip finder ("find best moments")
// = 5 credits per STARTED 30 min of searched stream (findPrice).
// Reddit Story's long videos (owner 2026-12-08, migration 20261208120000): 2 / 3 / 5 min = 5 / 6 / 7 credits (our rule
// gives 3 / 4 / 6 from the measured cost; raised so a longer video never costs less than a shorter one)
export const CLIP_PRICES_PROPOSAL = Object.freeze({ 15: 2, 30: 3, 60: 4, 90: 5, 120: 5, 180: 6, 300: 7, moments: 5 });
// STORY PRICES (owner 2026-12-09): Reddit Story + Document Story have their own price rows (tool_prices
// clipping-story:<length>, migration 20270102100000, NOT RUN); the streamer templates keep clipping:<length>. An export
// after editing a story video: the first one free, then the price of the VIDEO's length.
export const CLIP_STORY_PRICES = Object.freeze({ 30: 8, 60: 16, 120: 24, 180: 27, 300: 30 });
/** credits for one video of this template and length; prices / storyPrices = the server's rows (fallback: the tables above) */
export function clipPriceFor(templateId, length, prices = null, storyPrices = null) {
  const l = String(length);
  if (isStoryV2(templateId)) { const v = Number(storyPrices?.[l]); return v > 0 ? v : (CLIP_STORY_PRICES[l] ?? null); }
  const v = Number(prices?.[l]); return v > 0 ? v : (CLIP_PRICES_PROPOSAL[l] ?? null);
}
export const findPrice =(seconds, per30 = CLIP_PRICES_PROPOSAL.moments) => per30 * Math.max(1, Math.ceil(Math.max(0, Number(seconds) || 0) / 1800 - 1e-9));

// ---------------------------------------------------------------- v2 AI CLIP FINDER
export const CLIP_FIND = Object.freeze({
  maxUploadSeconds: 3 * 3600,      // an upload can be a long VOD (still <= 1 GB)
  maxLinkSeconds: 8 * 3600,        // Twitch / Kick / Drive / Dropbox links
  freeMaxSeconds: 30 * 60,         // the free try: the first search of a never-paid account, up to 30 min searched
  freePerDayDefault: 100,          // free searches across ALL users per day (CLIP_FREE_FINDS_PER_DAY), so it can't drain money
  links: ["YouTube", "Twitch VOD", "Kick VOD", "Google Drive", "Dropbox"],
});
export const CLIP_FIND_LENGTHS = Object.freeze([
  { id: "auto", label: "Auto", range: [20, 60] },
  { id: "15-30", label: "15–30 s", range: [15, 30] },
  { id: "30-60", label: "30–60 s", range: [30, 60] },
  { id: "60-90", label: "60–90 s", range: [60, 90] },
]);
export const CLIP_FIND_CHIPS = Object.freeze(["Funniest moments", "When they rage", "Clutch plays and big wins"]);
export const CLIP_FIND_PROMPT_MAX = 200;

// Maestro's brief for accounts CLIPPING_ACCESS lets in (only those get it). round 7: the streamer templates and the AI
// clip finder are only in it for accounts CLIPPING_STREAMER_ACCESS lets in (hidden at launch: Reddit + Document only)
const BRIEF_PARTS = [
  [false, "CLIPPING STUDIO (owner-only templates; only this account sees them): ids clipping-cutout (Streamer Cutout), clipping-split (Streamer Split), clipping-reddit (Reddit Story), clipping-document (Document Story)."],
  [true, "Streamer Cutout: the streamer cut out of their webcam over full-screen gameplay, optional name tag, captions. Streamer Split: stream on top, gameplay below, captions. Both need the user's OWN uploaded clip (mp4/mov/webm, up to 1 GB / 30 min); we never download links (YouTube, TikTok, Twitch): if they paste one, say they need to upload the file."],
  [false, "Reddit Story: full-screen gameplay, the post card shows while the title is read, then big pop captions; two modes: story (one post: the title on the first line, the story below) or ask (an Ask Reddit question on the first line, then one answer per line, read one by one as 1., 2., 3.). Lengths 30 s, 60 s, 2, 3 or 5 min (default 60 s; longer earns more on TikTok / YouTube). Document Story: a paper card with the file name and the title pops in while the title is read, then either their text scrolls on top with the line being read marked and gameplay below (Document layout, the default) or full-screen gameplay with big captions (Full screen); the story text has the title on the first line, the text below; same lengths as Reddit Story (30 s, 60 s, 2, 3 or 5 min, default 60 s)."],
  [false, "Ask in ONE short message (skip what they said; each with a default): length 15, 30, 60 or 90 s (default 30); caption style bold / yellow / big (default yellow); for streamer: a name tag like youtube.com/@name (optional) and, for long streams, whether to find the best moments; for Reddit Story: story or ask mode and the text, or offer to write one from their idea (keep it clean, made up, no real private people; ask mode: a strong question and 3 to 6 short punchy answers)."],
  [false, "Prices per video (keep equal to tool_prices clipping:* and clipping-story:*): Reddit Story and Document Story cost 8 credits for 30 s, 16 for 60 s, 24 for 2 min, 27 for 3 min, 30 for 5 min; the card shows the exact number; never invent one. Finding the best moments of a long upload costs a little extra; the card shows it."],
  [false, "Then answer with a short summary and, on its own line (NOT in a code block), exactly:"],
  [false, "CLIPPING_JOB {\"template\":\"<id>\",\"length\":<15|30|60|90, Reddit Story and Document Story: 30|60|120|180|300>,\"captionStyle\":\"<bold|yellow|big|pop>\",\"redditMode\":<\"story\"|\"ask\" (Reddit Story only) or null>,\"nameTag\":<\"text\" or null>,\"findMoments\":<true|false>,\"story\":<\"the full story text\" or null>}"],
  [false, "The page turns that line into a card with the price: story templates make the video right there; streamer templates open Clipping Studio where they upload the clip. Never make_plan for these templates."],
  [true, "AI CLIP FINDER (the main Clipping feature): finds the best moments of a long stream or video and makes each one a captioned 9:16 clip with a title, a 'why it works' line and a virality score (hook, shareability, story, emotion). Use it when they want clips FROM a stream or long video (\"find the 5 funniest moments in my stream\"), not one of the templates above."],
  [true, "Sources: an upload (mp4/mov/webm, up to 3 h) or a YouTube, Twitch VOD, Kick VOD, Google Drive or Dropbox link (the user ticks that they own the video or have permission to clip it; if YouTube blocks the download they upload the file instead). Price: 5 credits per started 30 min searched; the first search of a never-paid account is free up to 30 min. The card shows the exact price; never invent one."],
  [true, "Do NOT ask questions first: read what they said (what to look for, how many clips 1-10, clip length auto / 15-30 / 30-60 / 60-90 s, English captions or the spoken language, a link if they pasted one) and answer with one short line, then on its own line (NOT in a code block), exactly:"],
  [true, "CLIP_FIND {\"prompt\":\"<what to look for, short, or empty>\",\"count\":<1-10 or null>,\"length\":\"<auto|15-30|30-60|60-90>\",\"link\":<\"https link\" or null>,\"captionsLang\":\"<auto|en>\"}"],
  [true, "The page turns it into the finder with those choices filled in: they add the video (or check the link), see the price and start it; the results open as a folder of ranked clips, each with an Edit button (the editor: transcript cutting, layouts, captions, music, hook, b-roll)."],
  [true, "If they ask to see, open or edit clips they already found: answer one short line and then, on its own line, exactly: CLIP_FIND {\"open\":\"folders\"}"],
];
export function clippingBrief({ streamers = true } = {}) {
  const parts = BRIEF_PARTS.filter(([only]) => streamers || !only).map(([, text]) => text);
  if (!streamers) {
    parts[0] = "CLIPPING STUDIO (templates only this account sees): ids clipping-reddit (Reddit Story) and clipping-document (Document Story). Nothing else of Clipping Studio is open for this account: never offer streamer clips, uploads of streams or finding moments.";
    return parts.map((t) => t.replace(/; for streamer: [^;]*;/, ";")
      .replace("length 15, 30, 60 or 90 s (default 30); caption style bold / yellow / big (default yellow)", "length 30 s, 60 s, 2, 3 or 5 min (default 60 s); for Document Story the layout (Document or Full screen)")
      .replace(" Finding the best moments of a long upload costs a little extra; the card shows it.", "")
      .replace("<15|30|60|90, Reddit Story and Document Story: 30|60|120|180|300>", "<30|60|120|180|300>").replace(/ story templates make the video right there; streamer templates open Clipping Studio where they upload the clip\./, " the video is made right there.")).join("\n");
  }
  return parts.join("\n");
}
export const CLIPPING_BRIEF = clippingBrief({ streamers: true });

// editor media (logo, b-roll pictures; b-roll / intro / outro videos use CLIP_UPLOAD)
export const CLIP_MEDIA = Object.freeze({ imageExts: ["png", "jpg", "jpeg", "webp"], maxImageBytes: 20 * 1024 * 1024 });
