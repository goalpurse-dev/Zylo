// PAID (owner's go only, with a cap): one real Claude call per kind of former OpenAI text call, through
// the real ai.js path (Anthropic SDK), to prove Anthropic accepts every request shape and each answer
// parses the way the callers parse it.
//   node --import ./tests/setup.mjs scripts/aiRealCheck.mjs [capUsd=0.25] [only checks whose name contains this]
// OpenAI is never called (no OPENAI_API_KEY here, and any OpenAI request throws). Before each Claude call
// the worst case is reserved against the cap; a call that could cross it is not sent. Sonnet calls are
// capped at 4,000 output tokens for this check. Key: ANTHROPIC_API_KEY from .env.local.
// (Was scripts/openaiBackupRealCheck.mjs, 2026-11-05, when Claude was only OpenAI's backup.)
import fs from "node:fs";
import * as shared from "../supabase/functions/_shared/ai.js";
import * as blockyCopy from "../supabase/functions/_shared/blocky/ai.js";
import { runSceneQA } from "../supabase/functions/_shared/sceneQA.ts";
import { runCanonicalReferenceQA, runCharacterPackQA, runCharacterReferenceSheetQA, runSheetQA } from "../supabase/functions/_shared/referenceQA.ts";
import { pickHeadlines, placementLook } from "../supabase/functions/_shared/stickman/headlines.ts";
import { compileContractBatch } from "../supabase/functions/_shared/narrationVisualContract.ts";
import { callLlm as fruitLlm } from "../supabase/functions/_shared/fruit/llm.js";
import { callLlm as blockyLlm } from "../supabase/functions/_shared/blocky/llm.js";
import { buildOpenAIRequest } from "../src/lib/scriptPrompt.js";

const CAP = Number(process.argv[2] ?? 0.25);
const SONNET_TEST_MAX_TOKENS = 4000;
const key = fs.readFileSync(".env.local", "utf8").split(/\r?\n/).find((l) => l.startsWith("ANTHROPIC_API_KEY="))?.slice(18).trim().replace(/^"|"$/g, "");
if (!key) throw new Error("no ANTHROPIC_API_KEY in .env.local");
process.env.ANTHROPIC_API_KEY = key;
delete process.env.OPENAI_API_KEY;   // no OpenAI fallback: a Claude failure shows as a failure
delete process.env.AI_PROVIDER;
const IMG = `data:image/jpeg;base64,${fs.readFileSync("public/blocky-worlds/clips/street.jpg").toString("base64")}`;

let spent = 0, reserved = 0;
const calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url?.url ?? url);
  if (u.includes("api.openai.com")) throw new Error("OpenAI must not be called in this check");
  if (!u.includes("api.anthropic.com")) return realFetch(u.startsWith("data:") ? u : IMG);   // a picture a feature downloads
  const body = JSON.parse(init.body);
  if (body.model !== "claude-haiku-5-5") body.max_tokens = Math.min(body.max_tokens, SONNET_TEST_MAX_TOKENS);
  const p = shared.CLAUDE_PRICES[body.model];
  const images = body.messages.flatMap((m) => Array.isArray(m.content) ? m.content : []).filter((b) => b.type === "image").length;
  const searches = body.tools?.[0]?.max_uses ?? 0;
  const worst = ((init.body.length / 3 + images * 1600 + searches * 15000) * p.input + body.max_tokens * p.output) / 1e6 + searches * 0.01;
  if (spent + reserved + worst > CAP) { calls.push({ model: body.model, refused: `would risk passing the $${CAP} cap (worst case $${worst.toFixed(4)})` }); throw new Error("cap"); }
  reserved += worst;
  const t0 = Date.now();
  try {
    const r = await realFetch(url, { ...init, body: JSON.stringify(body) });
    const j = await r.clone().json().catch(() => null);
    const usd = shared.claudeCostUsd(body.model, j?.usage) ?? 0;
    spent += usd;
    calls.push({ model: body.model, status: r.status, structured: !!body.output_config?.format, thinking: body.thinking?.type ?? "adaptive", search: !!body.tools, stop: j?.stop_reason, usd, ms: Date.now() - t0, cacheRead: j?.usage?.cache_read_input_tokens ?? 0, error: r.ok ? undefined : String(j?.error?.message ?? "").slice(0, 200) });
    return r;
  } finally { reserved -= worst; }
};

// The callers' own ways of reading an answer.
const CHAT = "https://api.openai.com/v1/chat/completions", RESPONSES = "https://api.openai.com/v1/responses";
const send = async (url, body) => {
  const r = await shared.aiFetch(url, { method: "POST", headers: { Authorization: "Bearer sk-unused", "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
  const j = await r.json();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${j?.error?.message}`);
  return j;
};
const chatText = (j) => { const t = j?.choices?.[0]?.message?.content; if (!t) throw new Error("no content"); return t; };
const chatJson = (j) => JSON.parse(chatText(j));
const respText = (j) => { if (typeof j?.output_text === "string") return j.output_text; throw new Error("no output_text"); };
const citations = (j) => (j?.output ?? []).flatMap((o) => o?.content ?? []).flatMap((c) => c?.annotations ?? []).filter((a) => a?.type === "url_citation" && a?.url);
const searchCalls = (j) => (j?.output ?? []).filter((o) => o?.type === "web_search_call").length;
const img = (detail = "low") => ({ type: "image_url", image_url: { url: IMG, detail } });

const pictureSchema = { type: "object", additionalProperties: false, required: ["characters", "drawnText"], properties: {
  characters: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "visible"], properties: { name: { type: "string" }, visible: { type: "boolean" } } } },
  drawnText: { type: "string" } } };
const beats = Array.from({ length: 8 }, (_, i) => ({ sequence: i + 1, narrationText: ["The street was empty at dawn.", "Then the first shop opened.", "Nobody knew the baker had a secret.", "Every morning he left one loaf on the step.", "On day 30 someone left a note.", "It said: thank you.", "He never found out who.", "But the loaf is still there."][i], contract: { textIntent: { mode: "NO_TEXT" } }, startMs: i * 4000 }));
const verdictSchema = { type: "object", additionalProperties: false, required: ["verdicts"], properties: { verdicts: { type: "array", items: { type: "object", additionalProperties: false, required: ["claimId", "supported", "sourceUrl"], properties: { claimId: { type: "string" }, supported: { type: "boolean" }, sourceUrl: { type: "string" } } } } } };

const FEATURES = [
  // Shared modules, end to end through their own parsers
  ["Long Form scene picture check (sceneQA, 4o-mini → Haiku)", () => runSceneQA({ imageUrl: IMG, sceneType: "location", requiredCharacterNames: [], locationName: "a city street", shotSize: "wide", expectedAction: "an empty street at dawn" })],
  ["Reference sheet check (runSheetQA)", () => runSheetQA("identity_outfit_sheet", IMG, null)],
  ["Character reference sheet check", () => runCharacterReferenceSheetQA(IMG, "main", null)],
  ["Character pack check", () => runCharacterPackQA({ masterUrl: IMG, faceUrl: IMG })],
  ["Canonical reference check", () => runCanonicalReferenceQA(IMG, { setting: "street" }, null)],
  ["Headline placement look", () => placementLook("sk-unused", IMG, "Day 30")],
  ["On-screen headline picks", () => pickHeadlines("sk-unused", beats, "balanced")],
  ["Narration → visual contract (Responses, 5-mini → Haiku)", () => compileContractBatch(beats.slice(0, 3).map((b) => ({ id: `s${b.sequence}`, text: b.narrationText })), "sk-unused", new Set(["s1", "s2", "s3"]))],
  ["Fruit picture check (5-mini → Haiku)", () => fruitLlm({ provider: "openai", model: "gpt-5-mini", apiKey: "sk-unused", system: "List the characters you see and any drawn text.", name: "picture_check", schema: pictureSchema, user: [{ type: "input_text", text: "Who is in this picture?" }, { type: "input_image", image_url: IMG }] })],
  ["Blocky picture check (5-mini → Haiku)", () => blockyLlm({ provider: "openai", model: "gpt-5-mini", apiKey: "sk-unused", system: "List the characters you see and any drawn text.", name: "picture_check", schema: pictureSchema, user: [{ type: "input_text", text: "Who is in this picture?" }, { type: "input_image", image_url: IMG }] })],
  ["Blocky writer (5.6-sol → Sonnet)", () => blockyLlm({ provider: "openai", model: "gpt-5.6-sol", apiKey: "sk-unused", system: "Write a one-line story idea for kids.", name: "idea", user: "A story about a baker.", schema: { type: "object", additionalProperties: false, required: ["title", "logline"], properties: { title: { type: "string" }, logline: { type: "string" } } } })],
  // One per remaining request shape (the edge-function handlers), read the way those handlers read it
  ["Script Builder (generate-script: real prompt, json_object, 4o-mini → Haiku)", async () => chatJson(await send(CHAT, buildOpenAIRequest({ idea: "why cats purr", niche: "pets", platform: "TikTok", audience: "cat owners", tone: "fun", type: "explainer", length: "15s", sceneCount: 2, style: "facts", cta: "follow" }, { name: "Facts", id: "facts" })))],
  ["Plain text (captions, ideas, Runware prompt helper: 4o-mini → Haiku)", async () => chatText(await send(CHAT, { model: "gpt-4o-mini", max_tokens: 60, messages: [{ role: "system", content: "Write one short social caption." }, { role: "user", content: "A cat asleep in a sunbeam." }] }))],
  ["JSON mode (ai-insights, footballer identity: 4o-mini → Haiku)", async () => chatJson(await send(CHAT, { model: "gpt-4o-mini", response_format: { type: "json_object" }, messages: [{ role: "system", content: "Return JSON {\"name\": string, \"country\": string}." }, { role: "user", content: "A made-up footballer from Finland." }] }))],
  ["Vision + JSON mode (Fruit planner, video prompts, viral score: 4o → Sonnet)", async () => chatJson(await send(CHAT, { model: "gpt-4o", response_format: { type: "json_object" }, messages: [{ role: "system", content: "Return JSON {\"scene\": string, \"mood\": string} describing the picture." }, { role: "user", content: [{ type: "text", text: "Describe it." }, img("high")] }] }))],
  ["Vision plain text (image-to-prompt: 4o → Sonnet)", async () => chatText(await send(CHAT, { model: "gpt-4o", max_tokens: 120, messages: [{ role: "user", content: [{ type: "text", text: "Write a one-sentence image prompt that recreates this picture." }, img("high")] }] }))],
  ["JSON schema (cooking captions, 30 Days script: 4o → Sonnet)", async () => chatJson(await send(CHAT, { model: "gpt-4o", response_format: { type: "json_schema", json_schema: { name: "lines", strict: true, schema: { type: "object", additionalProperties: false, required: ["lines"], properties: { lines: { type: "array", maxItems: 3, items: { type: "string" } } } } } }, messages: [{ role: "user", content: "Three caption lines for boiling an egg." }] }))],
  ["Web search, prose + citations (Long Form research retrieval: 5-mini → Haiku)", async () => { const j = await send(RESPONSES, { model: "gpt-5-mini", store: false, instructions: "Search, then report one concise finding with a citation.", input: "In what year did the Eiffel Tower open?", tools: [{ type: "web_search", search_context_size: "medium" }], max_tool_calls: 1 }); const text = respText(j); if (!text) throw new Error("empty"); return { text: text.slice(0, 80), searches: searchCalls(j), citations: citations(j).length }; }],
  ["Web search + JSON schema (claim verify, 30 Days / 2AM planners: 5-mini → Haiku)", async () => { const j = await send(RESPONSES, { model: "gpt-5-mini", store: false, instructions: "Verify each claim with one web search.", input: JSON.stringify([{ claimId: "c1", claim: "The Eiffel Tower opened in 1889." }]), tools: [{ type: "web_search", search_context_size: "medium" }], max_tool_calls: 1, text: { format: { type: "json_schema", name: "claim_verify", strict: true, schema: verdictSchema } } }); const data = JSON.parse(respText(j)); if (!data.verdicts?.length) throw new Error("no verdicts"); return { verdicts: data.verdicts, searches: searchCalls(j), citations: citations(j).length }; }],
];

const only = process.argv[3];   // optional: run only the checks whose name contains this text (a fix check)
const rows = [];
for (const [name, run] of FEATURES.filter(([n]) => !only || n.includes(only))) {
  const failedBefore = shared.aiStats.backup_failed + blockyCopy.aiStats.backup_failed;
  const from = calls.length;
  let outcome, detail = "";
  try { const r = await run(); outcome = r == null ? "returned nothing" : "ok"; detail = JSON.stringify(r).slice(0, 160); }
  catch (e) { outcome = `threw: ${String(e?.message ?? e).slice(0, 200)}`; }
  const failed = shared.aiStats.backup_failed + blockyCopy.aiStats.backup_failed - failedBefore;
  rows.push({ name, outcome, failed, detail, calls: calls.slice(from).map((c) => c.refused ? `REFUSED: ${c.refused}` : `${c.model} ${c.status} thinking=${c.thinking}${c.structured ? " json-format" : ""}${c.search ? " web-search" : ""} ${c.stop ?? ""} $${(c.usd ?? 0).toFixed(5)} ${c.ms}ms${c.cacheRead ? ` cacheRead=${c.cacheRead}` : ""}${c.error ? ` ERR ${c.error}` : ""}`) });
}
globalThis.fetch = realFetch;
for (const r of rows) { console.log(`${r.failed || r.outcome !== "ok" ? "FAIL" : "ok  "} ${r.name}: ${r.outcome}${r.detail ? ` ${r.detail}` : ""}`); for (const c of r.calls) console.log(`       ${c}`); }
for (const n of [...shared.aiStats.notes, ...blockyCopy.aiStats.notes].filter((x) => x.startsWith("backup_failed"))) console.log("  FAILED:", n.slice(0, 300));
console.log(`spent $${spent.toFixed(4)} of the $${CAP} cap on ${calls.filter((c) => !c.refused).length} Claude calls`);
