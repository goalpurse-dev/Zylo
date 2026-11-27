// THE DIRECTOR for orders: our production Director (supabase/functions/_shared/director/api.js, plan / revise, an
// in-memory store, nothing written anywhere) with its model call on Claude Sonnet 5.5 instead of gpt-5-mini (owner
// 2026-11-26), the word budget of the voice we really use, and the twist rule. The request the Director builds (its
// system + user text + schema) is sent as is, with two edits: the pace line and the extra rules.
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./menu.mjs";

const SH = path.join(ROOT, "supabase", "functions", "_shared");
const { makeDirector } = await import(pathToFileURL(path.join(SH, "director", "api.js")).href);
const { narrationOf } = await import(pathToFileURL(path.join(SH, "director", "storyboard.js")).href);
const { callJson } = await import(pathToFileURL(path.join(SH, "blockyWorlds", "llm.js")).href);
export const DIRECTOR_MODEL = "claude-sonnet-5-5";
export const VOICE_WPS = 3.29;   // the CHECKED voice (port/voiceChecked.py, Kokoro am_liam 1.0) measured WITH the pauses between lines (test 2: 171 words in 52.0 s); 4.05 was the words alone
export const LEN_MIN = 60, LEN_MAX = 66, LEN_AIM = 63;   // owner 2026-11-26: no video under 60 s; a 60 s order lands between 60 and 66 s
export const wordsFor = (sec) => Math.round(Math.max(LEN_AIM, sec + 3) * VOICE_WPS);
const EXTRA = (sec) => [
  `THE WORD BUDGET (checked): our narrator speaks about ${VOICE_WPS} words a second, so the whole narration of this ${sec} s video is ${wordsFor(sec) - 8}-${wordsFor(sec) + 8} words. Spread them over the scenes by their seconds.`,
  "THE TWIST (checked): if the story has a twist, it is said plainly in the LAST 10 SECONDS (the last one or two scenes), in words a 12-year-old gets at once. Never earlier.",
  "TIKTOK-CLEAN: scary is fine, but nothing graphic: no blood, no gore, no one hurt or killed on screen, no weapons. Suspense, the dark, being taken, a reveal.",
  "THE FIRST WORDS are \"In this town,\". One kid tells it in first person.",
  // (2026-11-26 fixes) test 1's "make the ending crazier" came back as a question and changed nothing
  "A CHANGE THE USER ASKS FOR IS ALWAYS MADE, in this answer: never ask a question back, never say you will do it later. If it pulls against a rule above, make the change and keep the rule as well as you can.",
  // (owner 2026-11-26: taken back) the old "show only what a blocky town video has" rule: the engine now BUILDS story things, places and creatures on the spot (storyBuild.mjs + the parts library)
  "WHAT CAN BE SHOWN: anything a blocky toy town can build: objects, places, one creature or a strange force, weather, lights. Still never gore, fights, cars crashing or crowds of hundreds.",
  "Short sentences, 4-12 words each: each sentence is one thing we can see.",
].join("\n");

export function makeOrderDirector({ meter, onCall }) {
  const drafts = new Map();
  const store = {
    countDrafts: async () => 0, countUsage: async () => 0, logUsage: async () => 1, markUsage: async () => {}, countClaudeVideos: async () => 0,
    insertDraft: async (d) => { const row = { ...d, id: crypto.randomUUID(), status: "draft", chat: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; drafts.set(row.id, row); return row; },
    getDraft: async (u, id) => drafts.get(id) ?? null,
    updateDraft: async (u, id, patch) => { const row = { ...drafts.get(id), ...patch, updated_at: new Date().toISOString() }; drafts.set(id, row); return row; },
    listDrafts: async () => [...drafts.values()],
  };
  let lengthSec = 60;
  async function llm(request, kind) {
    const sys = String(request.messages[0].content).replace(/Size each scene's narration to its seconds at about [\d.]+ words a second\./, `Size each scene's narration to its seconds at about ${VOICE_WPS} words a second.`);
    const user = String(request.messages[1].content);
    const schema = request.response_format.json_schema.schema;
    const t = Date.now();
    const r = await callJson({ apiKey: process.env.ANTHROPIC_API_KEY, model: DIRECTOR_MODEL, system: [sys, EXTRA(lengthSec)], user, schema, effort: "low", maxTokens: 8000, meter });
    onCall?.({ kind, model: DIRECTOR_MODEL, usd: r.costUsd, usage: r.usage, seconds: (Date.now() - t) / 1000 });
    return r.data;
  }
  const D = makeDirector({ store, llm, user: async () => ({ plan: "creator", paid: true }) });
  const USER = crypto.randomUUID();
  return {
    store: drafts,
    adopt(d) { drafts.set(d.id, { ...d, user_id: USER }); },
    async plan(o) { lengthSec = o.lengthSec; return (await D.handle(USER, { action: "plan", styleId: "in-this-town", studioId: "3d", format: "9:16", ...o })).draft; },
    async revise(draftId, ask, sec) { lengthSec = sec; const r = await D.handle(USER, { action: "revise", draftId, ask }); return { draft: r.draft, reply: r.reply }; },
  };
}
export const wordCount = (draft) => narrationOf(draft).split(/\s+/).filter(Boolean).length;
export { narrationOf };
