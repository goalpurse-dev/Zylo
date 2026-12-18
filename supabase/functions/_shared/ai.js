// ai.js — every AI text call in Zyvo goes to Claude through this file (owner, 2026-12-12: "move every
// OpenAI text/chat call in Zyvo over to Claude, so we drop OpenAI"). The model names and prices live in
// aiModels.js and nowhere else. Blocky's engine folder holds IDENTICAL copies of both files
// (_shared/blocky/ai.js + aiModels.js: Blocky imports only from its own folder); a test checks they
// match, so change both together.
//
// aiFetch(url, init, { caller }) is a drop-in for fetch() on an api.openai.com chat/completions or
// responses call. The request is translated and sent to Claude with the Anthropic SDK; Claude's answer
// comes back in OpenAI's exact shape (same JSON fields, the JSON schema's shape enforced, web search
// calls and url_citation annotations included), so every caller's parsing runs unchanged. The real
// Claude model, token counts and cost are on the answer as zyvo_ai.
//
//   - text, JSON mode, json_schema      → Claude structured output (output_config.format), or the schema
//                                          in the prompt when Claude can't take that schema
//   - images (image_url, input_image)   → Claude image blocks
//   - web_search tool (Responses API)   → Claude's web search tool
//   - a long fixed system prompt        → cached (cache_control), so repeated calls read it at 0.1x
//   - Claude fails (after the SDK's own 2 retries) → the same request to OpenAI while OPENAI_API_KEY is
//     still set (rollback safety, owner 2026-12-12: keep the key for now); every such switch is logged
//     (system_logs, source "ai") and ops-health emails it
//
// Switches (Supabase secrets):
//   AI_PROVIDER=openai       roll back: every call goes to OpenAI as before this change
//   AI_OPENAI_BACKUP=off     no OpenAI fallback when Claude fails (the caller sees Claude's error)

import Anthropic from "npm:@anthropic-ai/sdk@1.14.0";

const OPENAI_HOST = "https://api.openai.com/";
const CLAUDE_TIMEOUT_MS = 120_000;

// (2026-12-18) The backup's model. Every backup call from 2026-12-12 to 12-18 (356) answered 404: the server's OpenAI
// key can't use gpt-5-mini, which the Director, Long Form and the story apps ask for. gpt-4o-mini is the model
// ops-health sends a real 1-token request to on every run (OPENAI_PROBE), so it is known to answer with that key.
// A backup that gets 404 for its model tries once more on this one, with the gpt-5-only fields left out.
export const BACKUP_MODEL = "gpt-4o-mini";
export function backupBody(body) {
  const b = { ...body, model: BACKUP_MODEL };
  for (const k of ["reasoning_effort", "reasoning", "verbosity"]) delete b[k];
  if (b.text && typeof b.text === "object" && "verbosity" in b.text) { const { verbosity: _v, ...t } = b.text; b.text = t; }
  return b;
}
/** OpenAI's own error line ("The model `x` does not exist or you do not have access to it."), for the log */
async function openaiErrorOf(res) {
  try { const j = await res.clone().json(); return String(j?.error?.message ?? j?.error?.code ?? "").slice(0, 200) || null; } catch { return null; }
}
const CACHE_SYSTEM_MIN_CHARS = 6000;   // shorter system prompts are under Claude's minimum cacheable size anyway

// Model names and prices live in aiModels.js (no imports there: the browser reads the prices too).
import { AI_MODELS, CLAUDE_PRICES, WEB_SEARCH_USD, claudeModelFor, isReasoningModel, claudeCostUsd } from "./aiModels.js";
export { AI_MODELS, CLAUDE_PRICES, WEB_SEARCH_USD, claudeModelFor, isReasoningModel, claudeCostUsd };

// ---------------------------------------------------------------------------------------------
// Request: OpenAI (chat/completions or responses) → Claude Messages. → { kind, model, request, schema,
// jsonMode, structured, webSearch } or { skip: why } when the call can't be made the same way on Claude.

const CLAUDE_UNSUPPORTED = new Set(["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength",
  "minItems", "maxItems", "uniqueItems", "pattern", "minProperties", "maxProperties", "$schema", "default", "examples", "strict"]);
const CLAUDE_FORMATS = new Set(["date-time", "time", "date", "duration", "email", "hostname", "uri", "ipv4", "ipv6", "uuid"]);

// Does the schema hold a dictionary (additionalProperties with a schema)? Claude's JSON output can't take one.
function hasOpenObjects(s) {
  if (Array.isArray(s)) return s.some(hasOpenObjects);
  if (!s || typeof s !== "object") return false;
  if (s.additionalProperties !== undefined && s.additionalProperties !== false) return true;
  return Object.values(s).some(hasOpenObjects);
}

// The schema as Claude's JSON output takes it: the limits it doesn't support are removed here and
// enforced on the answer afterwards (conform), and every object is closed.
export function claudeSchema(s) {
  if (Array.isArray(s)) return s.map(claudeSchema);
  if (!s || typeof s !== "object") return s;
  const out = {};
  for (const [k, v] of Object.entries(s)) {
    if (CLAUDE_UNSUPPORTED.has(k)) continue;
    if (k === "format" && !CLAUDE_FORMATS.has(v)) continue;
    out[k] = k === "properties" || k === "$defs" || k === "definitions" ? Object.fromEntries(Object.entries(v ?? {}).map(([pk, pv]) => [pk, claudeSchema(pv)])) : claudeSchema(v);
  }
  const isObject = out.type === "object" || (Array.isArray(out.type) && out.type.includes("object")) || out.properties;
  if (isObject) out.additionalProperties = false;
  return out;
}

function imageBlock(url) {
  const u = typeof url === "string" ? url : url?.url;
  if (!u) return null;
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(u);
  return m ? { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } } : { type: "image", source: { type: "url", url: u } };
}

// One OpenAI content (a string or a list of parts) → Claude content blocks; null when a part can't be carried over.
function claudeContent(content) {
  if (typeof content === "string") return content ? [{ type: "text", text: content }] : [];
  if (!Array.isArray(content)) return null;
  const blocks = [];
  for (const p of content) {
    if (typeof p === "string") { blocks.push({ type: "text", text: p }); continue; }
    if (["text", "input_text", "output_text"].includes(p?.type)) { if (p.text) blocks.push({ type: "text", text: p.text }); continue; }
    if (p?.type === "image_url" || p?.type === "input_image") { const b = imageBlock(p.image_url); if (!b) return null; blocks.push(b); continue; }
    return null; // audio, files, refusals: not the same request on Claude
  }
  return blocks;
}

const textOf = (blocks) => (blocks ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
const WEB_SEARCH_TOOLS = new Set(["web_search", "web_search_preview"]);

export function toClaudeRequest(url, body) {
  const kind = /\/v1\/responses(\?|$)/.test(url) ? "responses" : /\/v1\/chat\/completions(\?|$)/.test(url) ? "chat" : null;
  if (!kind) return { skip: "not a chat or responses call" };
  if (!body || typeof body !== "object") return { skip: "no JSON body" };
  if (body.stream) return { skip: "streaming" };
  const tools = body.tools ?? [];
  if (body.functions?.length || tools.some((t) => !WEB_SEARCH_TOOLS.has(t?.type))) return { skip: "uses function tools" };
  const webSearch = tools.length > 0;
  if (webSearch && kind !== "responses") return { skip: "web search outside the Responses API" };
  if ((body.n ?? 1) > 1) return { skip: "asks for several answers" };
  if (body.previous_response_id) return { skip: "continues an earlier OpenAI response" };

  const system = [];
  const messages = [];
  const add = (role, content) => {
    const blocks = claudeContent(content);
    if (blocks == null) return false;
    if (role === "system" || role === "developer") { const t = textOf(blocks); if (t) system.push(t); return true; }
    if (role !== "user" && role !== "assistant") return false;
    if (blocks.length) messages.push({ role, content: blocks });
    return true;
  };
  if (kind === "chat") {
    for (const m of body.messages ?? []) if (!add(m?.role, m?.content)) return { skip: `a ${m?.role ?? "?"} message Claude can't take` };
  } else {
    if (body.instructions) system.push(String(body.instructions));
    if (typeof body.input === "string") messages.push({ role: "user", content: [{ type: "text", text: body.input }] });
    else for (const item of body.input ?? []) {
      if (item?.type && item.type !== "message") return { skip: `an input item of type ${item.type}` };
      if (!add(item?.role ?? "user", item?.content)) return { skip: `a ${item?.role ?? "?"} input Claude can't take` };
    }
  }
  if (!messages.length) return { skip: "no messages" };
  if (messages[0].role !== "user") messages.unshift({ role: "user", content: [{ type: "text", text: "Continue." }] });
  if (messages.at(-1).role !== "user") return { skip: "ends with an assistant message" };

  const format = kind === "chat" ? body.response_format : body.text?.format;
  const schema = format?.type === "json_schema" ? (kind === "chat" ? format.json_schema?.schema : format.schema) : null;
  const jsonMode = format?.type === "json_object";
  if (format?.type === "json_schema" && !schema) return { skip: "a JSON schema format without a schema" };

  const model = claudeModelFor(body.model);
  const reasoning = isReasoningModel(body.model);
  const effort = { minimal: "low", none: "low", low: "low", medium: "medium", high: "high", xhigh: "high" }[body.reasoning?.effort ?? body.reasoning_effort] ?? "low";
  const asked = Number(body.max_output_tokens ?? body.max_completion_tokens ?? body.max_tokens ?? 0);
  const structured = !!schema && !hasOpenObjects(schema);
  const rules = [];
  if (jsonMode) rules.push("Answer with one JSON object only: no other text, no code fences.");
  if (schema && !structured) rules.push(`Answer with JSON only (no other text, no code fences), matching this JSON schema exactly:\n${JSON.stringify(schema)}`);
  // Claude may answer a known fact from memory; these callers keep only facts with real search citations.
  if (webSearch) rules.push("Use the web_search tool before you answer, even when you think you know: base every fact on what the search returns and cite those pages. Never answer from memory alone.");
  const systemText = [...system, ...rules].join("\n\n");
  // The same fixed instructions come with every call of a feature: a long one is cached.
  const systemParam = !systemText ? null
    : systemText.length >= CACHE_SYSTEM_MIN_CHARS ? [{ type: "text", text: systemText, cache_control: { type: "ephemeral" } }] : systemText;
  // A model that didn't reason on OpenAI doesn't think on Claude either (same speed, never dearer):
  // Haiku 5.5 takes "disabled", Sonnet 5.5 "between_tools" (its thinking-off mode).
  const thinking = reasoning ? null : model === AI_MODELS.cheap ? { type: "disabled" } : { type: "between_tools" };
  const searchTool = webSearch ? [{ type: model === AI_MODELS.cheap ? "web_search_20250305" : "web_search_20260209", name: "web_search",
    max_uses: Math.max(1, Math.min(10, Number(body.max_tool_calls ?? 5))) }] : null;
  const request = {
    model,
    max_tokens: Math.min(64_000, Math.max(16_000, asked)),   // thinking counts here too; a higher cap costs nothing unused
    ...(systemParam ? { system: systemParam } : {}),
    messages,
    ...(thinking ? { thinking } : {}),
    ...(searchTool ? { tools: searchTool } : {}),
    output_config: { effort, ...(structured ? { format: { type: "json_schema", schema: claudeSchema(schema) } } : {}) },
    // A Sonnet/Opus refusal is retried by the API on another Claude model (Haiku has no such fallback;
    // between_tools is Sonnet 5.5's own mode, so no fallback with it).
    ...(model !== AI_MODELS.cheap && !thinking ? { fallbacks: "default" } : {}),
  };
  return { kind, model, request, schema, jsonMode, structured, webSearch };
}

// The same request with the schema written into the prompt instead of Claude's JSON output (used once
// when Claude refuses the schema itself, e.g. one too large to compile).
export function plainJsonRequest(plan) {
  const { format, ...output } = plan.request.output_config;
  const rule = `Answer with JSON only (no other text, no code fences), matching this JSON schema exactly:\n${JSON.stringify(plan.schema)}`;
  const sys = plan.request.system;
  const system = Array.isArray(sys) ? [...sys, { type: "text", text: rule }] : [sys, rule].filter(Boolean).join("\n\n");
  return { ...plan, structured: false, request: { ...plan.request, system, output_config: output } };
}

// ---------------------------------------------------------------------------------------------
// Answer: the JSON schema's shape, enforced (Claude's JSON output can't take number ranges, lengths or
// list sizes): numbers clamped, too-long text and lists cut, extra keys of a closed object dropped;
// anything that can't be made to fit throws.

function resolveRef(s, root) {
  let cur = s;
  for (let i = 0; cur?.$ref && i < 20; i++) {
    const path = String(cur.$ref).replace(/^#\/?/, "").split("/").filter(Boolean);
    cur = path.reduce((o, k) => o?.[k.replace(/~1/g, "/").replace(/~0/g, "~")], root);
  }
  return cur ?? {};
}

const typeOk = (t, v) => t === "null" ? v === null : t === "array" ? Array.isArray(v) : t === "object" ? !!v && typeof v === "object" && !Array.isArray(v)
  : t === "integer" ? typeof v === "number" && Number.isFinite(v) : t === "number" ? typeof v === "number" && Number.isFinite(v) : typeof v === t;

export function conform(value, schema, root = schema, path = "$") {
  const s = resolveRef(schema, root);
  for (const key of ["anyOf", "oneOf"]) if (Array.isArray(s[key])) {
    let last;
    for (const branch of s[key]) { try { return conform(value, branch, root, path); } catch (e) { last = e; } }
    throw last ?? new Error(`${path}: no branch fits`);
  }
  if (Array.isArray(s.allOf)) for (const part of s.allOf) value = conform(value, part, root, path);
  if ("const" in s && JSON.stringify(value) !== JSON.stringify(s.const)) throw new Error(`${path}: not ${JSON.stringify(s.const)}`);
  if (Array.isArray(s.enum) && !s.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) throw new Error(`${path}: ${JSON.stringify(value)} not in the list`);
  const types = Array.isArray(s.type) ? s.type : s.type ? [s.type] : null;
  if (!types) return value;
  const t = types.find((x) => typeOk(x, value));
  if (!t) throw new Error(`${path}: expected ${types.join("|")}`);
  if (t === "object") {
    const out = {};
    for (const k of s.required ?? []) if (!(k in value)) throw new Error(`${path}.${k}: missing`);
    for (const [k, v] of Object.entries(value)) {
      if (s.properties?.[k]) out[k] = conform(v, s.properties[k], root, `${path}.${k}`);
      else if (s.additionalProperties === false) continue;
      else out[k] = s.additionalProperties && typeof s.additionalProperties === "object" ? conform(v, s.additionalProperties, root, `${path}.${k}`) : v;
    }
    return out;
  }
  if (t === "array") {
    let arr = value.map((v, i) => conform(v, s.items ?? {}, root, `${path}[${i}]`));
    if (Number.isFinite(s.maxItems)) arr = arr.slice(0, s.maxItems);
    if (Number.isFinite(s.minItems) && arr.length < s.minItems) throw new Error(`${path}: ${arr.length} items, at least ${s.minItems} needed`);
    return arr;
  }
  if (t === "string") {
    let str = value;
    if (Number.isFinite(s.maxLength) && str.length > s.maxLength) str = str.slice(0, s.maxLength);
    if (Number.isFinite(s.minLength) && str.length < s.minLength) throw new Error(`${path}: too short`);
    if (s.pattern) { let re = null; try { re = new RegExp(s.pattern, "u"); } catch { /* a pattern JS can't read: not checked */ } if (re && !re.test(str)) throw new Error(`${path}: doesn't match ${s.pattern}`); }
    return str;
  }
  if (t === "number" || t === "integer") {
    let n = t === "integer" ? Math.round(value) : value;
    if (Number.isFinite(s.minimum)) n = Math.max(n, s.minimum);
    if (Number.isFinite(s.maximum)) n = Math.min(n, s.maximum);
    if (Number.isFinite(s.exclusiveMinimum) && n <= s.exclusiveMinimum) n = t === "integer" ? s.exclusiveMinimum + 1 : s.exclusiveMinimum + 1e-9;
    if (Number.isFinite(s.exclusiveMaximum) && n >= s.exclusiveMaximum) n = t === "integer" ? s.exclusiveMaximum - 1 : s.exclusiveMaximum - 1e-9;
    return n;
  }
  return value;
}

function parseJsonText(text) {
  const t = String(text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(t); } catch { /* below */ }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("Claude's answer is not JSON");
}

// The answer text with its web citations: only the text after the last search result (the "let me
// search" lines before it are not the answer). Citations become OpenAI url_citation annotations; when
// Claude cites nothing (a JSON answer), the pages the search really returned stand in.
function answerOf(content) {
  const blocks = content ?? [];
  let start = 0;
  blocks.forEach((b, i) => { if (b?.type === "web_search_tool_result") start = i + 1; });
  let text = "";
  const annotations = [];
  for (const b of blocks.slice(start)) {
    if (b?.type !== "text") continue;
    const from = text.length;
    text += b.text ?? "";
    for (const c of b.citations ?? []) if (c?.url) annotations.push({ type: "url_citation", url: c.url, title: c.title ?? c.url, start_index: from, end_index: text.length });
  }
  if (!annotations.length) {
    const seen = new Set();
    for (const b of blocks) if (b?.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content) if (r?.url && !seen.has(r.url)) { seen.add(r.url); annotations.push({ type: "url_citation", url: r.url, title: r.title ?? r.url, start_index: 0, end_index: 0 }); }
    }
  }
  const searches = blocks.filter((b) => b?.type === "server_tool_use" && b.name === "web_search")
    .map((b) => ({ type: "web_search_call", id: `ws_${b.id}`, status: "completed", action: { type: "search", query: b.input?.query ?? "" } }));
  return { text, annotations, searches };
}

// Claude's answer → the body OpenAI would have sent for this request. Throws when it can't stand in.
export function toOpenAIResponse(plan, body, claude) {
  if (claude?.stop_reason === "refusal") throw new Error("Claude refused");
  if (claude?.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off");
  let { text, annotations, searches } = answerOf(claude?.content);
  if (plan.schema || plan.jsonMode) {
    let data = parseJsonText(text);
    if (plan.schema) data = conform(data, plan.schema);
    else if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Claude's answer is not a JSON object");
    text = JSON.stringify(data);
    if (!plan.webSearch) annotations = [];
  }
  if (!text) throw new Error("Claude's answer is empty");
  const u = claude?.usage ?? {};
  const cached = Number(u.cache_read_input_tokens ?? 0);
  const inputTokens = Number(u.input_tokens ?? 0) + cached + Number(u.cache_creation_input_tokens ?? 0);
  const outputTokens = Number(u.output_tokens ?? 0);
  const zyvo_ai = { provider: "anthropic", model: claude?.model ?? plan.model, id: claude?.id ?? null, usd: claudeCostUsd(plan.model, u),
    usage: { input: Number(u.input_tokens ?? 0), cacheRead: cached, cacheWrite: Number(u.cache_creation_input_tokens ?? 0), output: outputTokens, webSearches: searches.length } };
  const created = Math.floor(Date.now() / 1000);
  if (plan.kind === "chat") {
    return { id: `chatcmpl-${claude?.id ?? created}`, object: "chat.completion", created, model: body.model,
      choices: [{ index: 0, message: { role: "assistant", content: text, refusal: null }, logprobs: null, finish_reason: "stop" }],
      usage: { prompt_tokens: inputTokens, completion_tokens: outputTokens, total_tokens: inputTokens + outputTokens, prompt_tokens_details: { cached_tokens: cached }, completion_tokens_details: { reasoning_tokens: 0 } },
      zyvo_ai };
  }
  return { id: `resp_${claude?.id ?? created}`, object: "response", created_at: created, status: "completed", model: body.model,
    output: [...searches, { type: "message", id: `msg_${claude?.id ?? created}`, status: "completed", role: "assistant", content: [{ type: "output_text", text, annotations }] }],
    output_text: text,
    usage: { input_tokens: inputTokens, output_tokens: outputTokens, total_tokens: inputTokens + outputTokens, input_tokens_details: { cached_tokens: cached }, output_tokens_details: { reasoning_tokens: 0 } },
    zyvo_ai };
}

// ---------------------------------------------------------------------------------------------
// The call.

const envGet = (k) => { try { return String(globalThis.Deno?.env?.get(k) ?? globalThis.process?.env?.[k] ?? "").trim(); } catch { return ""; } };
let claudeTransport = null;
/** Tests only: (plan, url, init) => {status, json, error, ms} in place of the real Claude call (null: the real one). */
export function setClaudeTransportForTests(fn) { claudeTransport = fn; }
/** What happened since the start: claude answers, OpenAI fallbacks, failures, with notes. */
export const aiStats = { claude: 0, backup_used: 0, backup_failed: 0, claude_unavailable: 0, notes: [] };

// Bookkeeping never fails the request it describes, and is not waited for where the runtime allows.
function background(p) {
  const done = Promise.resolve(p).catch((e) => console.error("[ai] bookkeeping failed:", String(e?.message ?? e)));
  const er = globalThis.EdgeRuntime;
  if (er?.waitUntil) { er.waitUntil(done); return Promise.resolve(); }
  return done;
}

async function logEvent(event, level, message, details) {
  aiStats[event] = (aiStats[event] ?? 0) + 1;
  if (aiStats.notes.length < 200) aiStats.notes.push(`${event} ${details?.caller}: ${message}`);
  if (!claudeTransport) console.warn(`[ai] ${event}: ${message} ${JSON.stringify(details)}`);
  const url = envGet("SUPABASE_URL"), sk = envGet("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !sk) return;
  await fetch(`${url}/rest/v1/system_logs`, { method: "POST", signal: AbortSignal.timeout(5000),
    headers: { apikey: sk, Authorization: `Bearer ${sk}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ source: "ai", level, event, message: String(message).slice(0, 300), details }) }).then((r) => r.body?.cancel());
}

// Which feature called: "sceneQA.ts" or "generate-long-form-ideas/index.ts", from the first stack frame outside this file.
export function callerFromStack(stack = new Error().stack) {
  for (const line of String(stack ?? "").split("\n").slice(1)) {
    const m = /([\w.-]+\/[\w.-]+\.(?:ts|js|mjs))(?::\d+)+\)?\s*$/.exec(line);
    if (m && !/(^|\/)ai\.js$/.test(m[1])) return m[1].replace(/^(functions|_shared)\//, "");
  }
  return "unknown";
}

// Why Claude's answer failed, in plain words (the ops-health email reads "credit is empty" as "top up").
export function claudeFailureReason(status, text = "") {
  const t = String(text ?? "");
  if (!status) return /timed? ?out|timeout|abort/i.test(t) ? "Claude didn't respond in time" : "Claude couldn't be reached";
  if (status === 402 || /credit balance|billing/i.test(t)) return "Claude credit is empty";
  if (status === 429) return "Claude rate limit";
  if (status === 529 || /overloaded/i.test(t)) return "Claude is overloaded";
  if (status >= 500) return `Claude error ${status}`;
  if (status === 401 || status === 403) return "Claude refused our API key";
  return `Claude refused the request (${status})`;
}

let client = null;
const sdk = (key) => (client && client.apiKey === key ? client : (client = new Anthropic({ apiKey: key, maxRetries: 2, timeout: CLAUDE_TIMEOUT_MS })));

// One Claude call through the SDK (its own 2 retries on 429/5xx/dropped connections), continuing a
// paused web-search turn up to 3 times. → { status, json, error, ms }
async function askClaude(plan, key, signal) {
  const t0 = Date.now();
  const { fallbacks, ...req } = plan.request;
  let messages = req.messages, last = null;
  const content = [], usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, server_tool_use: { web_search_requests: 0 } };
  try {
    for (let turn = 0; turn < 4; turn++) {
      const body = { ...req, messages };
      last = fallbacks
        ? await sdk(key).beta.messages.create({ ...body, fallbacks, betas: ["server-side-fallback-2026-07-01"] }, { signal })
        : await sdk(key).messages.create(body, { signal });
      content.push(...(last.content ?? []));
      for (const k of ["input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"]) usage[k] += Number(last.usage?.[k] ?? 0);
      usage.server_tool_use.web_search_requests += Number(last.usage?.server_tool_use?.web_search_requests ?? 0);
      if (last.stop_reason !== "pause_turn") break;
      messages = [...messages, { role: "assistant", content: last.content }];
    }
    return { status: 200, json: { ...last, content, usage }, error: null, ms: Date.now() - t0 };
  } catch (e) {
    const status = Number(e?.status ?? 0);
    return { status, json: null, error: `${status || ""} ${String(e?.error?.error?.message ?? e?.message ?? e).slice(0, 200)}`.trim(), ms: Date.now() - t0 };
  }
}

const errorResponse = (status, message) => new Response(JSON.stringify({ error: { message, type: "claude_error" } }),
  { status: status >= 400 ? status : 502, headers: { "content-type": "application/json" } });

/**
 * fetch() for an OpenAI chat/completions or responses call: answered by Claude, in OpenAI's shape.
 * @param {string} url
 * @param {RequestInit} init
 * @param {{caller?: string}} opts caller: which feature, for the log and the email
 * @returns {Promise<Response>}
 */
export async function aiFetch(url, init = {}, opts = {}) {
  if (!String(url).startsWith(OPENAI_HOST) || envGet("AI_PROVIDER").toLowerCase() === "openai") return fetch(url, init);
  const caller = opts.caller ?? callerFromStack();
  let body = null;
  try { body = typeof init.body === "string" ? JSON.parse(init.body) : null; } catch { /* not JSON */ }
  const plan = body ? toClaudeRequest(String(url), body) : { skip: "no JSON body" };
  const key = envGet("ANTHROPIC_API_KEY");
  if (plan.skip || !key) {
    // Not a request Claude can take the same way (none left in Zyvo on 2026-12-12), or no key: OpenAI, logged.
    await background(logEvent("claude_unavailable", "warn", `sent to OpenAI: ${plan.skip ?? "no ANTHROPIC_API_KEY"}`, { caller, openaiModel: body?.model ?? null }));
    return fetch(url, init);
  }

  let p = plan, claude = null, answer = null, failure = null;
  const ask = (pl) => claudeTransport ? claudeTransport(pl, url, init) : askClaude(pl, key, init.signal ?? undefined);
  try {
    claude = await ask(p);
    // Claude refused the schema itself (one too large or too complex to compile): once more with the
    // schema in the prompt. A refused request costs nothing, and the answer is checked here either way.
    if (claude.status === 400 && p.structured) { p = plainJsonRequest(p); claude = await ask(p); }
    if (claude.status >= 400 || !claude.json) throw new Error(claude.error ?? "Claude answered with no JSON");
    answer = toOpenAIResponse(p, body, claude.json);
  } catch (e) { failure = String(e?.message ?? e).slice(0, 300); }

  if (!failure) {
    aiStats.claude++;
    return new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json", "x-zyvo-ai": "anthropic" } });
  }

  // Claude failed. While the OpenAI key is still there, OpenAI answers instead (rollback safety); the
  // email comes from ops-health ("Claude is failing, OpenAI is covering" / "... failed too").
  const answered = claude?.status === 200 && !!claude.json;
  const reason = answered ? `Claude's answer didn't fit: ${failure}` : claudeFailureReason(claude?.status ?? 0, claude?.error ?? failure);
  const details = { caller, reason, claudeModel: p.model, claudeStatus: claude?.status ?? 0, claudeError: failure, claudeMs: claude?.ms ?? null, openaiModel: body?.model ?? null };
  const canBackUp = !!envGet("OPENAI_API_KEY") && envGet("AI_OPENAI_BACKUP").toLowerCase() !== "off";
  if (canBackUp) {
    let res = null, thrown = null;
    try { res = await fetch(url, init); } catch (e) { thrown = e; }
    // the key can't use the asked model (404): once more on BACKUP_MODEL
    if (res?.status === 404 && body && body.model !== BACKUP_MODEL) {
      details.openaiFirst = { model: body.model ?? null, status: 404, error: await openaiErrorOf(res) };
      await res.body?.cancel?.().catch?.(() => {});
      res = null;
      try { res = await fetch(url, { ...init, body: JSON.stringify(backupBody(body)) }); details.openaiModel = BACKUP_MODEL; } catch (e) { thrown = e; }
    }
    if (res?.ok) {
      await background(logEvent("backup_used", "warn", `${reason}; OpenAI answered (${caller}${details.openaiFirst ? `, on ${BACKUP_MODEL}` : ""})`, details));
      return res;
    }
    if (res) details.openaiError = await openaiErrorOf(res);
    await background(logEvent("backup_failed", "error", `${reason}; OpenAI failed too: ${res ? `${res.status}${details.openaiError ? ` ${details.openaiError}` : ""}` : String(thrown?.message ?? thrown)}`, details));
    if (res) return res;
    return errorResponse(claude?.status ?? 0, `Claude: ${failure}`);
  }
  await background(logEvent("backup_failed", "error", `${reason}; no OpenAI backup`, details));
  return errorResponse(claude?.status ?? 0, `Claude: ${failure}`);
}
