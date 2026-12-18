import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AI_MODELS, aiFetch, aiStats, callerFromStack, claudeCostUsd, claudeFailureReason, claudeModelFor, claudeSchema, conform,
  BACKUP_MODEL, backupBody, setClaudeTransportForTests, toClaudeRequest, toOpenAIResponse,
} from "../supabase/functions/_shared/ai.js";
import { alertGroupKey } from "../supabase/functions/_shared/adminAlert.ts";
import { SERVICES, instantAlerts, judge, summarizeBackup } from "../supabase/functions/_shared/opsHealth.js";

// Every OpenAI text call answered by Claude (owner, 2026-12-12: "move every OpenAI text/chat call in Zyvo
// over to Claude"). Free: Claude and OpenAI are stand-ins here; nothing leaves the machine.
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const CHAT = "https://api.openai.com/v1/chat/completions";
const RESPONSES = "https://api.openai.com/v1/responses";

const checkSchema = {
  type: "object", additionalProperties: false, required: ["ok", "score", "issues", "note"],
  properties: {
    ok: { type: "boolean" },
    score: { type: "number", minimum: 0, maximum: 1 },
    issues: { type: "array", maxItems: 2, items: { type: "string", enum: ["text", "hands", "face"] } },
    note: { type: ["string", "null"], maxLength: 10 },
  },
};
const chatBody = {
  model: "gpt-4o-mini", temperature: 0.2, max_tokens: 400,
  messages: [
    { role: "system", content: "You check pictures." },
    { role: "user", content: [{ type: "text", text: "Check this." }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA", detail: "low" } }, { type: "image_url", image_url: { url: "https://x.supabase.co/a.png" } }] },
  ],
  response_format: { type: "json_schema", json_schema: { name: "check", strict: true, schema: checkSchema } },
};
const claudeAnswer = (text, extra = {}) => ({ id: "msg_1", model: "claude-haiku-5-5", type: "message", role: "assistant", content: [{ type: "text", text }], stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 200 }, ...extra });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const OK = '{"ok":true,"score":0.5,"issues":[],"note":null}';

// Claude answers from `claude` (in turn: {status, json} or a JSON answer); OpenAI answers `openai`.
const realFetch = globalThis.fetch;
function stub({ claude = [], openai = json(200, { choices: [{ message: { content: "{}" } }] }) } = {}) {
  const calls = { claude: [], openai: [] };
  const queue = [...claude];
  setClaudeTransportForTests(async (plan) => {
    calls.claude.push(plan);
    const next = queue.shift() ?? { status: 500, json: null };
    return next.status ? { error: next.status >= 400 ? `${next.status} stand-in` : null, ms: 1, ...next } : { status: 200, json: next, error: null, ms: 1 };
  });
  globalThis.fetch = async (url, init) => {
    calls.openai.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    if (openai instanceof Error) throw openai;
    return openai.clone();
  };
  return calls;
}
const ENV = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "AI_PROVIDER", "AI_OPENAI_BACKUP"];
const setup = (env = {}) => { for (const k of ENV) delete process.env[k]; Object.assign(process.env, { ANTHROPIC_API_KEY: "test-key", ...env }); };
const teardown = () => { globalThis.fetch = realFetch; setClaudeTransportForTests(null); for (const k of ENV) delete process.env[k]; };
const post = (url, body) => aiFetch(url, { method: "POST", headers: { Authorization: "Bearer sk-x" }, body: JSON.stringify(body) });

test("the model map: cheap → Haiku 5.5, mid and heavy → Sonnet 5.5 (Opus only on the owner's say)", () => {
  assert.equal(claudeModelFor("gpt-4o-mini"), "claude-haiku-5-5");
  assert.equal(claudeModelFor("gpt-5-mini"), "claude-haiku-5-5");
  assert.equal(claudeModelFor("gpt-4.1-nano"), "claude-haiku-5-5");
  assert.equal(claudeModelFor("gpt-4o"), "claude-sonnet-5-5");
  assert.equal(claudeModelFor("gpt-5"), "claude-sonnet-5-5");
  assert.equal(claudeModelFor("gpt-5.6-sol"), "claude-sonnet-5-5");
  assert.equal(claudeModelFor("o3"), "claude-sonnet-5-5");
  assert.ok(!Object.values(AI_MODELS).includes("claude-opus-5-5"));
  assert.equal(claudeCostUsd("claude-haiku-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 }), 0.6);
  assert.equal(claudeCostUsd("claude-sonnet-5-5", { input_tokens: 0, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 1_000_000, output_tokens: 0, server_tool_use: { web_search_requests: 2 } }), 2.62);
});

test("a chat request with pictures and a JSON schema, as Claude takes it (no thinking: gpt-4o-mini didn't reason)", () => {
  const plan = toClaudeRequest(CHAT, chatBody);
  assert.equal(plan.kind, "chat");
  assert.equal(plan.request.model, "claude-haiku-5-5");
  assert.equal(plan.request.system, "You check pictures.");
  assert.deepEqual(plan.request.messages[0].content, [
    { type: "text", text: "Check this." },
    { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } },
    { type: "image", source: { type: "url", url: "https://x.supabase.co/a.png" } },
  ]);
  assert.equal(plan.request.temperature, undefined, "no sampling settings (current models refuse them)");
  assert.equal(plan.request.max_tokens, 16000);
  assert.deepEqual(plan.request.thinking, { type: "disabled" });
  assert.equal(plan.request.output_config.effort, "low");
  const s = plan.request.output_config.format.schema;
  assert.equal(s.properties.score.minimum, undefined, "number ranges are enforced on the answer, not sent");
  assert.equal(s.properties.issues.maxItems, undefined);
  assert.equal(s.additionalProperties, false);
  assert.equal(plan.request.fallbacks, undefined, "Haiku has no refusal fallback");
  const sonnet = toClaudeRequest(CHAT, { ...chatBody, model: "gpt-4o" }).request;
  assert.equal(sonnet.model, "claude-sonnet-5-5");
  assert.deepEqual(sonnet.thinking, { type: "between_tools" }, "Sonnet 5.5's thinking-off mode");
  assert.equal(sonnet.fallbacks, undefined, "between_tools is Sonnet 5.5's own: no fallback model with it");
});

test("a Responses request from a reasoning model: Claude thinks too, at the asked effort", () => {
  const plan = toClaudeRequest(RESPONSES, {
    model: "gpt-5-mini", instructions: "Rules.", reasoning: { effort: "medium" }, max_output_tokens: 30000, store: false,
    input: [{ role: "user", content: [{ type: "input_text", text: "Is it right?" }, { type: "input_image", image_url: "https://x/y.png", detail: "high" }] }],
    text: { format: { type: "json_schema", name: "a", strict: true, schema: { type: "object", properties: { a: { type: "string" } }, required: ["a"], additionalProperties: false } } },
  });
  assert.equal(plan.kind, "responses");
  assert.equal(plan.request.system, "Rules.");
  assert.equal(plan.request.max_tokens, 30000);
  assert.equal(plan.request.thinking, undefined, "adaptive (the default)");
  assert.equal(plan.request.output_config.effort, "medium");
  assert.equal(plan.request.messages[0].content[1].source.url, "https://x/y.png");
  const sol = toClaudeRequest(RESPONSES, { model: "gpt-5.6-sol", input: "hi" }).request;
  assert.equal(sol.model, "claude-sonnet-5-5");
  assert.equal(sol.fallbacks, "default", "a Sonnet refusal is retried on another Claude model");
});

test("a long fixed system prompt is cached; a short one is sent as plain text", () => {
  const long = "Rule. ".repeat(2000);
  const plan = toClaudeRequest(RESPONSES, { model: "gpt-5-mini", instructions: long, input: "x" });
  assert.deepEqual(plan.request.system, [{ type: "text", text: long, cache_control: { type: "ephemeral" } }]);
  assert.equal(typeof toClaudeRequest(RESPONSES, { model: "gpt-5-mini", instructions: "Short.", input: "x" }).request.system, "string");
});

test("web search: Claude's search tool (basic on Haiku, the newer one on Sonnet), at most the asked searches", () => {
  const haiku = toClaudeRequest(RESPONSES, { model: "gpt-5-mini", input: "x", tools: [{ type: "web_search", search_context_size: "medium" }], max_tool_calls: 1 });
  assert.deepEqual(haiku.request.tools, [{ type: "web_search_20250305", name: "web_search", max_uses: 1 }]);
  assert.equal(haiku.webSearch, true);
  assert.deepEqual(toClaudeRequest(RESPONSES, { model: "gpt-5", input: "x", tools: [{ type: "web_search" }] }).request.tools, [{ type: "web_search_20260209", name: "web_search", max_uses: 5 }]);
  assert.match(toClaudeRequest(RESPONSES, { model: "gpt-5-mini", input: "x", tools: [{ type: "function", name: "f" }] }).skip, /function tools/);
  assert.match(toClaudeRequest(CHAT, { ...chatBody, stream: true }).skip, /streaming/);
  assert.match(toClaudeRequest(CHAT, { ...chatBody, n: 2 }).skip, /several/);
  assert.match(toClaudeRequest("https://api.openai.com/v1/audio/transcriptions", {}).skip, /not a chat/);
});

test("a web-search answer comes back as OpenAI's: one web_search_call per search, url_citation annotations, only the final text", () => {
  const body = { model: "gpt-5-mini", input: "Who built it?", tools: [{ type: "web_search" }] };
  const plan = toClaudeRequest(RESPONSES, body);
  const claude = claudeAnswer("", { content: [
    { type: "text", text: "Let me search." },
    { type: "server_tool_use", id: "srv_1", name: "web_search", input: { query: "who built the tower" } },
    { type: "web_search_tool_result", tool_use_id: "srv_1", content: [{ type: "web_search_result", url: "https://a.org/t", title: "Tower" }] },
    { type: "text", text: "It was built in 1889 ", citations: [{ type: "web_search_result_location", url: "https://a.org/t", title: "Tower", cited_text: "1889" }] },
    { type: "text", text: "by Eiffel's company." },
  ], usage: { input_tokens: 900, output_tokens: 100, server_tool_use: { web_search_requests: 1 } } });
  const r = toOpenAIResponse(plan, body, claude);
  assert.equal(r.output_text, "It was built in 1889 by Eiffel's company.");
  assert.deepEqual(r.output[0], { type: "web_search_call", id: "ws_srv_1", status: "completed", action: { type: "search", query: "who built the tower" } });
  assert.deepEqual(r.output[1].content[0].annotations, [{ type: "url_citation", url: "https://a.org/t", title: "Tower", start_index: 0, end_index: 21 }]);
  assert.equal(r.zyvo_ai.usage.webSearches, 1);
  assert.equal(r.zyvo_ai.usd, 0.01014);
  // A JSON answer cites nothing: the pages the search really returned stand in as citations.
  const jb = { ...body, text: { format: { type: "json_schema", name: "a", schema: { type: "object", properties: { a: { type: "string" } }, required: ["a"], additionalProperties: false } } } };
  const j = toOpenAIResponse(toClaudeRequest(RESPONSES, jb), jb, claudeAnswer("", { content: [claude.content[1], claude.content[2], { type: "text", text: '{"a":"Eiffel"}' }] }));
  assert.equal(j.output_text, '{"a":"Eiffel"}');
  assert.equal(j.output[1].content[0].annotations[0].url, "https://a.org/t");
});

test("a schema with a dictionary goes in the prompt; the answer is made to fit the schema", () => {
  const plan = toClaudeRequest(CHAT, { ...chatBody, response_format: { type: "json_schema", json_schema: { name: "m", schema: { type: "object", additionalProperties: { type: "number" } } } } });
  assert.equal(plan.structured, false);
  assert.equal(plan.request.output_config.format, undefined);
  assert.match(plan.request.system, /matching this JSON schema exactly/);
  assert.equal(claudeSchema({ type: "object", properties: { a: { type: "string", format: "regex" } } }).properties.a.format, undefined);
  assert.deepEqual(conform({ ok: true, score: 1.7, issues: ["text", "hands", "face"], note: "a very long note", extra: 1 }, checkSchema),
    { ok: true, score: 1, issues: ["text", "hands"], note: "a very lon" });
  assert.throws(() => conform({ ok: true, score: 0.5, issues: ["feet"], note: null }, checkSchema), /not in the list/);
  assert.throws(() => conform({ ok: true, score: 0.5, issues: [] }, checkSchema), /note: missing/);
});

test("Claude's answer in OpenAI's exact shape, with the real model and cost on zyvo_ai", () => {
  const plan = toClaudeRequest(CHAT, chatBody);
  const chat = toOpenAIResponse(plan, chatBody, claudeAnswer('```json\n{"ok":true,"score":0.9,"issues":[],"note":null}\n```'));
  assert.equal(chat.object, "chat.completion");
  assert.equal(chat.model, "gpt-4o-mini", "the asked name stays: callers' own checks keep working");
  assert.deepEqual(JSON.parse(chat.choices[0].message.content), { ok: true, score: 0.9, issues: [], note: null });
  assert.deepEqual([chat.usage.prompt_tokens, chat.usage.completion_tokens], [1000, 200]);
  assert.equal(chat.zyvo_ai.model, "claude-haiku-5-5");
  assert.equal(chat.zyvo_ai.usd, 0.0002);
  const rb = { model: "gpt-5-mini", input: "x", text: { format: { type: "json_schema", name: "a", schema: { type: "object", properties: { a: { type: "string" } }, required: ["a"], additionalProperties: false } } } };
  const resp = toOpenAIResponse(toClaudeRequest(RESPONSES, rb), rb, claudeAnswer('{"a":"b"}'));
  assert.equal(resp.status, "completed");
  assert.equal(resp.output_text, '{"a":"b"}');
  assert.throws(() => toOpenAIResponse(plan, chatBody, claudeAnswer("{}", { stop_reason: "max_tokens" })), /cut off/);
  assert.throws(() => toOpenAIResponse(plan, chatBody, claudeAnswer("", { stop_reason: "refusal" })), /refused/);
  assert.throws(() => toOpenAIResponse(plan, chatBody, claudeAnswer("not json")), /not JSON/);
});

test("aiFetch: Claude answers, OpenAI is never reached", async () => {
  setup({ OPENAI_API_KEY: "sk-x" });
  try {
    const calls = stub({ claude: [claudeAnswer('{"ok":true,"score":2,"issues":["text"],"note":null}')] });
    const r = await post(CHAT, chatBody);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("x-zyvo-ai"), "anthropic");
    assert.deepEqual(JSON.parse((await r.json()).choices[0].message.content), { ok: true, score: 1, issues: ["text"], note: null });
    assert.equal(calls.claude.length, 1);
    assert.equal(calls.openai.length, 0);
  } finally { teardown(); }
});

test("aiFetch backup: OpenAI 404 for the asked model (the key can't use gpt-5-mini) → once more on gpt-4o-mini, logged with OpenAI's reason", async () => {
  setup({ OPENAI_API_KEY: "sk-x" });
  try {
    const answers = [json(404, { error: { message: "The model `gpt-5-mini` does not exist or you do not have access to it." } }), json(200, { choices: [{ message: { content: "{}" } }] })];
    const calls = { openai: [] };
    setClaudeTransportForTests(async () => ({ status: 400, json: null, error: "400 Your credit balance is too low", ms: 1 }));
    globalThis.fetch = async (url, init) => { calls.openai.push(JSON.parse(init.body)); return answers.shift(); };
    const used = aiStats.backup_used;
    const r = await post(CHAT, { ...chatBody, model: "gpt-5-mini", reasoning_effort: "low" });
    assert.equal(r.status, 200);
    assert.equal(calls.openai.length, 2);
    assert.equal(calls.openai[0].model, "gpt-5-mini");
    assert.equal(calls.openai[1].model, BACKUP_MODEL);
    assert.equal(calls.openai[1].reasoning_effort, undefined, "gpt-5-only fields left out");
    assert.deepEqual(calls.openai[1].messages, chatBody.messages);
    assert.equal(aiStats.backup_used, used + 1);
    assert.match(aiStats.notes.at(-1), /on gpt-4o-mini/);
    // already on the backup model: no second try; the failure line carries OpenAI's reason
    answers.push(json(404, { error: { message: "no access" } }));
    calls.openai.length = 0;
    const failed = aiStats.backup_failed;
    assert.equal((await post(CHAT, { ...chatBody, model: BACKUP_MODEL })).status, 404);
    assert.equal(calls.openai.length, 1);
    assert.equal(aiStats.backup_failed, failed + 1);
    assert.match(aiStats.notes.at(-1), /OpenAI failed too: 404 no access/);
  } finally { teardown(); }
});

test("backupBody: the model swapped, gpt-5-only fields dropped, nothing else touched", () => {
  const b = backupBody({ model: "gpt-5-mini", reasoning: { effort: "low" }, text: { verbosity: "low", format: { type: "json_schema" } }, input: "x", max_output_tokens: 9 });
  assert.deepEqual(b, { model: "gpt-4o-mini", text: { format: { type: "json_schema" } }, input: "x", max_output_tokens: 9 });
});

test("aiFetch: Claude refuses the schema → once more with the schema in the prompt", async () => {
  setup();
  try {
    const calls = stub({ claude: [{ status: 400, json: null }, claudeAnswer(OK)] });
    assert.equal((await post(CHAT, chatBody)).status, 200);
    assert.equal(calls.claude.length, 2);
    assert.ok(calls.claude[0].request.output_config.format);
    assert.equal(calls.claude[1].request.output_config.format, undefined);
    assert.match(calls.claude[1].request.system, /matching this JSON schema exactly/);
  } finally { teardown(); }
});

test("aiFetch: Claude fails → OpenAI covers while its key is set (logged); without it the caller gets Claude's error", async () => {
  setup({ OPENAI_API_KEY: "sk-x" });
  try {
    let calls = stub({ claude: [{ status: 529, json: null }] });
    const used = aiStats.backup_used;
    const r = await post(CHAT, chatBody);
    assert.equal(r.status, 200);
    assert.equal(calls.openai.length, 1, "the same request to OpenAI");
    assert.equal(calls.openai[0].body.model, "gpt-4o-mini");
    assert.equal(aiStats.backup_used, used + 1);
    // OpenAI fails too: its answer, as before
    calls = stub({ claude: [{ status: 500, json: null }], openai: json(503, { error: { message: "down" } }) });
    const failed = aiStats.backup_failed;
    assert.equal((await post(CHAT, chatBody)).status, 503);
    assert.equal(aiStats.backup_failed, failed + 1);
    // No OpenAI key (or AI_OPENAI_BACKUP=off): Claude's own status, an OpenAI-like error body
    for (const env of [{}, { OPENAI_API_KEY: "sk-x", AI_OPENAI_BACKUP: "off" }]) {
      setup(env);
      calls = stub({ claude: [{ status: 429, json: null }] });
      const e = await post(CHAT, chatBody);
      assert.equal(e.status, 429);
      assert.match((await e.json()).error.message, /^Claude:/);
      assert.equal(calls.openai.length, 0);
    }
    // An answer that doesn't fit the schema counts as a failure too
    setup();
    stub({ claude: [claudeAnswer('{"ok":"yes"}')] });
    assert.equal((await post(CHAT, chatBody)).status, 502);
  } finally { teardown(); }
});

test("aiFetch: AI_PROVIDER=openai rolls everything back to OpenAI; no Anthropic key also goes to OpenAI; other URLs untouched", async () => {
  setup({ AI_PROVIDER: "openai" });
  try {
    let calls = stub();
    assert.equal((await post(CHAT, chatBody)).status, 200);
    assert.deepEqual([calls.claude.length, calls.openai.length], [0, 1]);
    setup();
    delete process.env.ANTHROPIC_API_KEY;
    calls = stub();
    const before = aiStats.claude_unavailable;
    await post(CHAT, chatBody);
    assert.deepEqual([calls.claude.length, calls.openai.length], [0, 1]);
    assert.equal(aiStats.claude_unavailable, before + 1);
    setup();
    calls = stub();
    await aiFetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST" });
    assert.deepEqual([calls.claude.length, calls.openai.length], [0, 1], "Whisper stays on OpenAI");
  } finally { teardown(); }
});

test("failure reasons in plain words; the email says Claude is failing and OpenAI is covering, once per kind", () => {
  assert.equal(claudeFailureReason(0, "Request timed out."), "Claude didn't respond in time");
  assert.equal(claudeFailureReason(529, "Overloaded"), "Claude is overloaded");
  assert.equal(claudeFailureReason(400, "Your credit balance is too low"), "Claude credit is empty");
  assert.equal(claudeFailureReason(401, "invalid x-api-key"), "Claude refused our API key");
  const anthropic = SERVICES.find((s) => s.id === "anthropic");
  const rows = (n, event, reason) => Array.from({ length: n }, () => ({ event, details: { reason } }));
  const covering = judge(anthropic, { reachable: true, ...summarizeBackup(rows(14, "backup_used", "Claude error 500")) });
  assert.deepEqual(covering.red, ["failing, OpenAI is covering (14 in the last 10 minutes)"]);
  assert.match(covering.todo, /their requests go to OpenAI until Anthropic \(Claude\) answers again\. Check status\.anthropic\.com\./);
  const alert = instantAlerts([{ service: anthropic, state: {}, judged: covering }])[0];
  const one = judge(anthropic, { reachable: true, ...summarizeBackup(rows(1, "backup_used", "Claude error 500")) });
  assert.equal(alertGroupKey(instantAlerts([{ service: anthropic, state: {}, judged: one }])[0].subject), alertGroupKey(alert.subject));
  assert.equal(judge(anthropic, { reachable: true, ...summarizeBackup(rows(2, "backup_used", "Claude credit is empty")) }).todo, anthropic.fix);
  assert.match(judge(anthropic, { reachable: true, ...summarizeBackup(rows(1, "backup_failed", "Claude error 500")) }).red[0], /the OpenAI backup failed too .*users are seeing failures/);
  // The OpenAI row keeps its old wording for anything still logged the old way
  assert.deepEqual(judge(SERVICES.find((s) => s.id === "openai"), { reachable: true, ...summarizeBackup(rows(1, "backup_used", "x")) }).red, ["failing, Claude is covering (1 in the last 10 minutes)"]);
  const fn = read("supabase/functions/ops-health/index.ts");
  assert.match(fn, /\.eq\("source", "ai"\)\.in\("event", \["backup_used", "backup_failed"\]\)/);
  assert.equal(callerFromStack("Error\n    at aiFetch (file:///x/_shared/ai.js:1:1)\n    at checkScene (file:///x/functions/_shared/sceneQA.ts:459:20)"), "sceneQA.ts");
});

// Every edge-function file, scanned: no OpenAI chat/responses call left outside ai.js.
function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|js|mjs)$/.test(n)) out.push(p);
  }
  return out;
}

test("every OpenAI text call in the edge functions goes through aiFetch; nothing imports the old backup", () => {
  const files = walk(join(root, "supabase/functions"));
  const direct = /\bfetch\((OPENAI_RESPONSES|OPENAI_CHAT|"https:\/\/api\.openai\.com\/v1\/(chat\/completions|responses)")/;
  let users = 0;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    if (/[\\/]_shared[\\/](blocky[\\/])?ai\.js$/.test(f)) continue;
    assert.doesNotMatch(src, direct, `${f}: a direct OpenAI text call`);
    assert.doesNotMatch(src, /openaiBackup\.js|openaiFetch/, `${f}: still on the old backup`);
    if (/import \{ aiFetch \} from "(\.\/|\.\.\/|\.\.\/_shared\/)ai\.js";/.test(src)) users++;
  }
  assert.ok(users >= 42, `${users} files call aiFetch`);
  assert.match(read("supabase/functions/_shared/stickman/teaser.ts"), /post: typeof fetch = aiFetch\)/);
  assert.match(read("supabase/functions/_shared/blocky/llm.js"), /import \{ aiFetch \} from "\.\/ai\.js";/);
});

test("Blocky's copies are the same files; the model file imports nothing (the browser reads it)", () => {
  for (const f of ["ai.js", "aiModels.js"]) assert.equal(read(`supabase/functions/_shared/blocky/${f}`), read(`supabase/functions/_shared/${f}`), `change both ${f} copies together`);
  assert.doesNotMatch(read("supabase/functions/_shared/aiModels.js"), /^\s*import\s|\bimport\(/m);
  assert.match(read("supabase/functions/_shared/ai.js"), /import Anthropic from "npm:@anthropic-ai\/sdk@1\.14\.0";/);
  assert.match(read("supabase/functions/_shared/maestro/brain.js"), /from "\.\.\/aiModels\.js"/);
});
