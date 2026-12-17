// deno-lint-ignore-file no-explicit-any
// The Director's Deno glue, shared by director-api (the Create pages) and maestro-api (Maestro's make_plan /
// change_plan): the tables, the user's plan, and THE PLANNER. The planner is Claude Sonnet 5.5 (owner 2026-11-26:
// "Sonnet always writes the plans and hooks") with structured outputs on the storyboard schema and the server-side
// refusal fallback; when Claude can't answer, the same request goes to OpenAI (gpt-5-mini, aiFetch) as the backup.
import Anthropic from "npm:@anthropic-ai/sdk@1.14.0";
import { aiFetch } from "../ai.js";
import { makeDirector } from "./api.js";
import { spendGate } from "../aiSpendGate.ts";
import { SPELL } from "./spelling.js";
import { canWrite } from "../blockyWorlds/access.js";

// (owner 2026-11-30: "The Director cost about $15-25 overnight ... Move the Director to Haiku, or keep Sonnet with thinking
// off and a much lower output limit") Claude Haiku 5.5, thinking off, effort low: the same plan test gave a usable 11-scene
// In This Town plan for $0.0008 (Sonnet with thinking off: $0.0154; before, Sonnet with thinking: about $0.03-0.04)
export const PLANNER_MODEL = "claude-haiku-5-5";
export const PLANNER_MAX_TOKENS = 6000;   // a 15-minute Long Form plan fits; an In This Town plan is ~1,400
// $ per million tokens (the Claude API's Haiku 5.5 rate card up to 100K prompt tokens; OpenAI's backup is counted by tokens only)
const PLANNER_PRICE = { input: 0.10, output: 0.50 };
export const plannerCost = (u: any) => +(((Number(u?.input_tokens ?? 0) + Number(u?.cache_creation_input_tokens ?? 0) * 1.25 + Number(u?.cache_read_input_tokens ?? 0) * 0.1) * PLANNER_PRICE.input + Number(u?.output_tokens ?? 0) * PLANNER_PRICE.output) / 1e6).toFixed(6);
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const anthropic = Deno.env.get("ANTHROPIC_API_KEY") ? new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY")! }) : null;
const must = (r: any) => { if (r.error) throw new Error(r.error.message); return r.data; };

export function directorStore(admin: any) {
  return {
    async getDraft(userId: string, id: string) { return (await admin.from("director_drafts").select("*").eq("id", id).eq("user_id", userId).is("deleted_at", null).maybeSingle()).data ?? null; },
    async countDrafts(userId: string) { const { count } = await admin.from("director_drafts").select("id", { count: "exact", head: true }).eq("user_id", userId).is("deleted_at", null); return count ?? 0; },
    async listDrafts(userId: string, n: number) { return (await admin.from("director_drafts").select("*").eq("user_id", userId).is("deleted_at", null).order("updated_at", { ascending: false }).limit(n)).data ?? []; },
    async insertDraft(row: any) { return must(await admin.from("director_drafts").insert(row).select("*").single()); },
    async updateDraft(userId: string, id: string, patch: any) { return must(await admin.from("director_drafts").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId).select("*").single()); },
    // only plans / changes that worked count toward the daily cap
    async countUsage(userId: string, kind: string, since: string) { const { count } = await admin.from("director_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", kind).eq("ok", true).gte("created_at", since); return count ?? 0; },
    async logUsage(row: any) { return must(await admin.from("director_usage").insert(row).select("id").single()).id; },
    // (2026-11-30) every call's model, tokens and cost (meta from the planner); before the migration adds the columns, the
    // numbers ride in the model text so nothing is lost
    async markUsage(id: number, okFlag: boolean, meta: any = null) {
      const extra = meta?.model ? { model: String(meta.model).slice(0, 60), input_tokens: meta.input_tokens ?? null, output_tokens: meta.output_tokens ?? null, cost_usd: meta.cost_usd ?? null } : {};
      const { error } = await admin.from("director_usage").update({ ok: okFlag, ...extra }).eq("id", id);
      if (error && meta?.model) await admin.from("director_usage").update({ ok: okFlag, model: `${meta.model} in=${meta.input_tokens ?? 0} out=${meta.output_tokens ?? 0} ${meta.cost_usd ?? 0}`.slice(0, 120) }).eq("id", id);
    },
    async countClaudeVideos(userId: string, since: string) { const { count } = await admin.from("director_claude_videos").select("draft_id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since); return count ?? 0; },
  };
}

/** the OpenAI-shaped plan / revise request (storyboard.js) -> Claude Sonnet 5.5 with the same JSON schema */
async function viaClaude(request: any, meta: any = {}) {
  if (!anthropic) throw new Error("no Anthropic key");
  const [sys, usr] = request.messages;
  const res: any = await anthropic.messages.create({
    model: PLANNER_MODEL,
    max_tokens: PLANNER_MAX_TOKENS,
    thinking: { type: "disabled" },
    system: sys.content,
    messages: [{ role: "user", content: usr.content }],
    output_config: { effort: "low", format: { type: "json_schema", schema: request.response_format.json_schema.schema } },
  } as any);
  Object.assign(meta, { model: PLANNER_MODEL, input_tokens: Number(res?.usage?.input_tokens ?? 0) + Number(res?.usage?.cache_read_input_tokens ?? 0) + Number(res?.usage?.cache_creation_input_tokens ?? 0), output_tokens: Number(res?.usage?.output_tokens ?? 0), cost_usd: plannerCost(res?.usage) });
  if (res.stop_reason === "refusal") throw new Error("planner refused");
  if (res.stop_reason === "max_tokens") throw new Error("planner ran out of room");
  const text = (res.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  return JSON.parse(text);
}
async function viaOpenAI(request: any, kind: string, meta: any = {}) {
  if (!OPENAI_KEY) throw new Error("no OpenAI key");
  const res = await aiFetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(90_000),
  }, { caller: `director:${kind}` });
  if (!res.ok) throw new Error(`model ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = await res.json();
  const raw = body?.choices?.[0]?.message?.content;
  Object.assign(meta, { model: String(request.model ?? "openai"), input_tokens: Number(body?.usage?.prompt_tokens ?? 0), output_tokens: Number(body?.usage?.completion_tokens ?? 0), cost_usd: null });
  if (!raw) throw new Error("empty answer");
  return JSON.parse(raw);
}
export async function plannerLlm(request: any, kind: string, meta: any = {}) {
  try { return await viaClaude(request, meta); }
  catch (e) {
    console.error("[director] Claude planner failed, using the backup:", (e as any)?.message ?? e);
    // a Claude call that ran and still failed (refused, out of room) is logged as its own cost in console
    if (meta.cost_usd) console.log("[director] cost of the failed Claude call", JSON.stringify(meta));
    return await viaOpenAI(request, kind, meta);
  }
}

export function directorUser(admin: any) {
  return async (userId: string) => {
    const { data } = await admin.from("profiles").select("plan_code").eq("id", userId).maybeSingle();
    const plan = String(data?.plan_code ?? "free").toLowerCase();
    return { plan, paid: canWrite(plan) };
  };
}

// a scanned reference video: only the user's own finished scan (reference_scans, owner 2026-11-26)
const directorReferences = (admin: any) => ({
  async get(userId: string, id: string) {
    const { data } = await admin.from("reference_scans").select("breakdown").eq("id", id).eq("user_id", userId).eq("status", "done").maybeSingle();
    return data?.breakdown ?? null;
  },
});
// (owner 2026-11-29) the spelling check before Generate: Claude Haiku 5.5, JSON only (spelling.js checks every swap)
async function spellLlm(r: any) {
  if (!anthropic) throw new Error("no Anthropic key");
  const res: any = await anthropic.messages.create({
    model: SPELL.model, max_tokens: SPELL.maxTokens, thinking: { type: "disabled" }, system: r.system, messages: [{ role: "user", content: r.user }],
    output_config: { effort: "low", format: { type: "json_schema", schema: r.schema } },
  } as any);
  if (r.meta) Object.assign(r.meta, { model: SPELL.model, input_tokens: Number(res?.usage?.input_tokens ?? 0), output_tokens: Number(res?.usage?.output_tokens ?? 0), cost_usd: plannerCost(res?.usage) });
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") throw new Error(`spell ${res.stop_reason}`);
  return JSON.parse((res.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join(""));
}
export const makeDirectorFor = (admin: any) => makeDirector({ store: directorStore(admin), llm: plannerLlm, user: directorUser(admin), references: directorReferences(admin), spell: spellLlm, spend: spendGate(admin) });
