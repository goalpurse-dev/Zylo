// aiModels.js — the one place for Zyvo's AI text model names and prices (owner, 2026-12-12: every
// OpenAI text call moved to Claude). No imports: the browser bundle reads the prices too (maestroMock).
// Blocky's engine folder holds an IDENTICAL copy (_shared/blocky/aiModels.js); a test checks they match.

export const AI_MODELS = Object.freeze({
  cheap: "claude-haiku-5-5",    // was gpt-4o-mini, gpt-4.1-mini/nano, gpt-5-mini/nano
  mid: "claude-sonnet-5-5",     // was gpt-4o, gpt-4.1, gpt-5
  heavy: "claude-sonnet-5-5",   // was o1/o3/o4 and gpt-5.6-sol; Opus 5.5 only on the owner's say, after a test shows Sonnet can't
});

// USD per 1M tokens (Anthropic list prices, Dec 2026). Haiku 5.5: prompts under 100k tokens (5x above).
export const CLAUDE_PRICES = Object.freeze({
  "claude-haiku-5-5": Object.freeze({ input: 0.10, output: 0.50, cacheRead: 0.01, cacheWrite: 0.125 }),
  "claude-sonnet-5-5": Object.freeze({ input: 2.0, output: 10.0, cacheRead: 0.10, cacheWrite: 2.5 }),
  "claude-opus-5-5": Object.freeze({ input: 4.0, output: 20.0, cacheRead: 0.20, cacheWrite: 5.0 }),
});
export const WEB_SEARCH_USD = 0.01;   // per search, same as OpenAI's web_search fee

/** The Claude model for an OpenAI model name. */
export function claudeModelFor(openaiModel) {
  const m = String(openaiModel ?? "");
  if (/mini|nano/.test(m)) return AI_MODELS.cheap;
  if (/^o\d|^gpt-5\.\d/.test(m)) return AI_MODELS.heavy;
  return AI_MODELS.mid;
}

/** Did the OpenAI model reason before answering (gpt-5 family, o-series)? Then Claude thinks too; otherwise not. */
export const isReasoningModel = (openaiModel) => /^o\d|^gpt-5/.test(String(openaiModel ?? ""));

export function claudeCostUsd(model, usage) {
  const p = CLAUDE_PRICES[model];
  if (!p) return null;
  const u = usage ?? {};
  const usd = (Number(u.input_tokens ?? 0) * p.input + Number(u.cache_read_input_tokens ?? 0) * p.cacheRead
    + Number(u.cache_creation_input_tokens ?? 0) * p.cacheWrite + Number(u.output_tokens ?? 0) * p.output) / 1e6
    + Number(u.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_USD;
  return Number(usd.toFixed(6));
}
