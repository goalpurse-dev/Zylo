// REDDIT STORY TEXT CLEANING (owner 2026-12-09). Used by the renderer before the voice reads the story (and so the
// captions), and by the page (the live card preview + the "what the voice will say" hint). Pure functions, no I/O.
//   cleanForVoice(text, { clean })  -> what the voice says: no EDIT / TL;DR paragraphs, no links / markdown,
//                                      abbreviations spelled out (AITA -> "Am I the jerk"), swears swapped when clean
//   cleanTitle(title, { clean })     -> the card's title: links / markdown out, swears swapped when clean
//                                      (abbreviations stay as written: a real post says "AITA")
//   composeStory({ mode, title, body, answers }) -> the one text the renderer reads (title on the first line)

// Spelled out so the voice says them right. Whole words only, case-sensitive where the lower-case form is a real word.
export const ABBREVIATIONS = Object.freeze([
  ["AITAH", "Am I the jerk"], ["AITA", "Am I the jerk"], ["WIBTAH", "Would I be the jerk"], ["WIBTA", "Would I be the jerk"],
  ["TIFU", "Today I messed up"], ["NTA", "Not the jerk"], ["YTA", "You're the jerk"], ["ESH", "Everyone's in the wrong here"],
  ["NAH", "No jerks here"], ["INFO", "More info needed"], ["TL;DR", ""], ["TLDR", ""],
  ["BF", "boyfriend"], ["GF", "girlfriend"], ["BFF", "best friend"], ["DH", "husband"], ["DW", "wife"],
  ["MIL", "mother-in-law"], ["FIL", "father-in-law"], ["SIL", "sister-in-law"], ["BIL", "brother-in-law"],
  ["DIL", "daughter-in-law"], ["SIL's", "sister-in-law's"], ["MIL's", "mother-in-law's"], ["BF's", "boyfriend's"], ["GF's", "girlfriend's"],
  ["LO", "little one"], ["DS", "son"], ["DD", "daughter"], ["OP", "the poster"], ["OOP", "the original poster"],
  ["PSA", "Public service announcement"], ["DM", "message"], ["DMs", "messages"], ["DMed", "messaged"],
  ["IMO", "in my opinion"], ["IMHO", "in my honest opinion"], ["TBH", "to be honest"], ["TBF", "to be fair"],
  ["IDK", "I don't know"], ["NGL", "not gonna lie"], ["BTW", "by the way"], ["FWIW", "for what it's worth"],
  ["IIRC", "if I remember right"], ["AFAIK", "as far as I know"], ["IRL", "in real life"], ["ASAP", "as soon as possible"],
  ["FYI", "for your information"], ["OMG", "oh my gosh"], ["SMH", "shaking my head"], ["ICYMI", "in case you missed it"],
  ["LMAO", "haha"], ["LMFAO", "haha"], ["ROFL", "haha"], ["LOL", "haha"], ["WTF", "what the heck"], ["WTH", "what the heck"],
  ["STFU", "shut up"], ["GTFO", "get out"], ["JK", "just kidding"], ["NSFW", "not safe for work"], ["PPL", "people"],
  ["bc", "because"], ["b/c", "because"], ["w/", "with"], ["w/o", "without"], ["tho", "though"], ["thru", "through"],
  ["ppl", "people"], ["smth", "something"], ["sth", "something"], ["rn", "right now"], ["tbh", "to be honest"],
  ["idk", "I don't know"], ["imo", "in my opinion"], ["ngl", "not gonna lie"], ["btw", "by the way"], ["lol", "haha"],
  ["omg", "oh my gosh"], ["wtf", "what the heck"], ["irl", "in real life"], ["fyi", "for your information"],
]);

// "Clean language" (on by default): TikTok-safe swaps, keeping the first letter's case. Longer words first.
export const SWEARS = Object.freeze([
  ["motherfucker", "jerk"], ["motherfucking", "freaking"], ["fucking", "freaking"], ["fuckin", "freakin"], ["fucked", "messed"],
  ["fucker", "jerk"], ["fuck", "frick"], ["f\\*cking", "freaking"], ["f\\*\\*king", "freaking"], ["f\\*\\*\\*ing", "freaking"],
  ["f\\*ck", "frick"], ["f\\*\\*k", "frick"], ["bullshit", "nonsense"], ["shitty", "crappy"],
  ["shit", "crap"], ["sh\\*t", "crap"], ["assholes", "jerks"], ["asshole", "jerk"], ["a\\*\\*hole", "jerk"], ["dumbass", "dummy"],
  ["jackass", "jerk"], ["badass", "tough"], ["bitches", "jerks"], ["bitchy", "rude"], ["bitch", "jerk"], ["b\\*tch", "jerk"],
  ["bastards", "jerks"], ["bastard", "jerk"], ["dickhead", "jerk"], ["dick", "jerk"], ["cunt", "jerk"], ["prick", "jerk"],
  ["whore", "jerk"], ["slut", "jerk"], ["goddamn", "gosh darn"], ["goddamnit", "gosh darn it"], ["dammit", "dang it"],
  ["damn", "dang"], ["hell", "heck"], ["pissed", "ticked off"], ["piss", "pee"], ["retarded", "silly"], ["retard", "dummy"],
  ["killed myself", "unalived myself"], ["kill myself", "unalive myself"], ["kill himself", "unalive himself"],
  ["kill herself", "unalive herself"], ["suicide", "unaliving"], ["porn", "corn"],
]);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const keepCase = (from, to) => (from[0] && from[0] === from[0].toUpperCase() && from[0] !== from[0].toLowerCase() ? to.charAt(0).toUpperCase() + to.slice(1) : to);

/** links, markdown, HTML entities, zero-width characters, emoji-heavy noise */
function strip(text) {
  return String(text ?? "")
    .replace(/\r/g, "")
    .replace(/[​-‍﻿]/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x200B;/g, "").replace(/&nbsp;/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")                       // images
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]*\)/g, "$1")    // [text](link) -> text
    .replace(/(?:https?:\/\/|www\.)[^\s)\]]*[^\s)\].,!?;:'"]/gi, "") // bare links (not the full stop after one)
    .replace(/(^|\s)\/?[ru]\/([A-Za-z0-9_-]+)/g, "$1$2")         // r/sub, u/name -> sub, name
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")                           // headings
    .replace(/^\s{0,3}>\s?/gm, "")                                // quotes
    .replace(/^\s*[-*+]\s+/gm, "")                                // bullets
    .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, "")              // rules
    .replace(/(\*\*|__)(.+?)\1/g, "$2").replace(/(?<![\w*])\*(?![\s*])([^*\n]+?)(?<!\s)\*(?![\w*])/g, "$1") // bold / italic
    .replace(/(?<!\w)_(?!\s)([^_\n]+?)(?<!\s)_(?!\w)/g, "$1")
    .replace(/~~(.+?)~~/g, "$1").replace(/`{1,3}([^`]*)`{1,3}/g, "$1").replace(/\^(\S+)/g, "$1")
    .replace(/[ \t]+/g, " ");
}

/** drops EDIT / TL;DR paragraphs (thank-yous and repeats); keeps an UPDATE's story but drops the label */
function dropEdits(text) {
  const paras = text.split(/\n+/);
  const out = [];
  for (const p0 of paras) {
    const p = p0.trim();
    if (!p) continue;
    if (/^\(?\s*(?:edit|eta|edited|edit\s*\d+)\s*\d*\s*[:\-–)]/i.test(p)) continue;
    if (/^\(?\s*(?:tl;?\s?dr|too long;? didn'?t read)\b/i.test(p)) continue;
    out.push(p.replace(/^\(?\s*update\s*\d*\s*[:\-–)]\s*/i, "").replace(/\s*(?:edit|tl;?dr)\s*:.*$/i, "").trim());
  }
  return out.filter(Boolean).join("\n");
}

/** "I (25F)" / "my brother (30 M)" / "[28m]" -> "I, 25 female," style */
function ages(text) {
  return text.replace(/\s?[([]\s*(\d{1,2})\s*([MFmf]|NB|nb)\s*[)\]]/g, (_, n, g) => `, ${n} ${/^m$/i.test(g) ? "male" : /^f$/i.test(g) ? "female" : "non-binary"},`)
    .replace(/\s?[([]\s*([MFmf])\s*(\d{1,2})\s*[)\]]/g, (_, g, n) => `, ${n} ${/^m$/i.test(g) ? "male" : "female"},`);
}

function abbreviate(text) {
  // "SO" only after my / his / her / your / their (in capitals alone it is often just "SO angry")
  let t = text.replace(/\b(my|his|her|your|their|our)\s+SO\b/gi, (_, p) => `${p} partner`);
  for (const [a, full] of ABBREVIATIONS) {
    const re = new RegExp(`(^|[^\\w'])${escape(a)}(?![\\w'])`, "g");
    // at the start of a sentence the spelled-out words start with a capital ("TBH his mom" -> "To be honest his mom")
    t = t.replace(re, (_, pre, off, all) => `${pre}${/(^|[.!?]["')]?)\s*$/.test(all.slice(0, off + pre.length)) && full ? full[0].toUpperCase() + full.slice(1) : full}`);
  }
  return t.replace(/\?\s*\?+/g, "?").replace(/!{2,}/g, "!");
}

function swaps(text) {
  let t = text;
  for (const [w, to] of SWEARS) {
    const re = new RegExp(`\\b${w}\\b`, "gi");
    t = t.replace(re, (m) => keepCase(m, to));
  }
  return t;
}

const tidy = (t) => t.replace(/\b(and|or)\s*([.!?])/gi, "$2").replace(/\s*[,;:]\s*([.!?])/g, "$1").replace(/\s+([,.!?;:])/g, "$1")
  .replace(/(^|\n)([a-z])/g, (_, p, c) => p + c.toUpperCase()).replace(/,\s*,/g, ",").replace(/([.!?]),/g, "$1").replace(/([!?])\.+/g, "$1").replace(/(?<!\.)\.\.(?!\.)/g, ".").replace(/^[,\s]+/gm, "").replace(/[ \t]{2,}/g, " ").replace(/\n{2,}/g, "\n").trim();

/** what the voice reads (and the captions show) */
export function cleanForVoice(text, { clean = true } = {}) {
  let t = dropEdits(strip(text));
  t = ages(t);
  t = abbreviate(t);
  if (clean) t = swaps(t);
  return tidy(t);
}

/** the card's title: as written (abbreviations stay), only links / markdown out, swears swapped when clean */
export function cleanTitle(title, { clean = true } = {}) {
  let t = strip(title).replace(/\n+/g, " ");
  if (clean) t = swaps(t);
  return tidy(t);
}

export const REDDIT_TITLE_MAX = 120;
export const REDDIT_ANSWERS_MAX = 10;

/** the one text the renderer reads: the title on the first line, then the story, or one answer per line */
export function composeStory({ mode = "story", title = "", body = "", answers = [] } = {}) {
  const t = String(title ?? "").replace(/\s+/g, " ").trim().slice(0, REDDIT_TITLE_MAX);
  if (mode === "ask") {
    const list = (answers ?? []).map((a) => String(a ?? "").replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, REDDIT_ANSWERS_MAX);
    return [t, ...list].join("\n");
  }
  return [t, String(body ?? "").replace(/\r/g, "").trim()].filter(Boolean).join("\n");
}

/** the other way: a text (old saved state, Maestro card) -> { title, body, answers } */
export function splitComposed(text, mode = "story") {
  const lines = String(text ?? "").replace(/\r/g, "").split("\n");
  const title = (lines.shift() ?? "").trim();
  if (mode === "ask") return { title, body: "", answers: lines.map((l) => l.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean) };
  return { title, body: lines.join("\n").trim(), answers: [] };
}
