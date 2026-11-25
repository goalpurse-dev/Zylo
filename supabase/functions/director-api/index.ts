// deno-lint-ignore-file no-explicit-any
// director-api: THE DIRECTOR (docs/studio-v2-plan.md B). Plan a video as a storyboard (free, capped per day), change
// it in chat ("only what was asked changes", enforced in _shared/director/storyboard.js applyRevision), save the
// user's own edits, list / get / delete drafts. The logic is _shared/director/api.js (tested in Node); this file is the
// Deno glue: the user, the tables, the model call. The model call goes through openaiFetch: OpenAI first, Claude
// covers automatically when OpenAI fails (same JSON shape). Deploy with verify_jwt on (a signed-in user only).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, ok, err } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { openaiFetch } from "../_shared/openaiBackup.js";
import { DirectorError, makeDirector } from "../_shared/director/api.js";
import { canWrite } from "../_shared/blockyWorlds/access.js";

const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const must = (r: any) => { if (r.error) throw new Error(r.error.message); return r.data; };

const store = {
  async getDraft(userId: string, id: string) { return (await admin.from("director_drafts").select("*").eq("id", id).eq("user_id", userId).is("deleted_at", null).maybeSingle()).data ?? null; },
  async countDrafts(userId: string) { const { count } = await admin.from("director_drafts").select("id", { count: "exact", head: true }).eq("user_id", userId).is("deleted_at", null); return count ?? 0; },
  async listDrafts(userId: string, n: number) { return (await admin.from("director_drafts").select("*").eq("user_id", userId).is("deleted_at", null).order("updated_at", { ascending: false }).limit(n)).data ?? []; },
  async insertDraft(row: any) { return must(await admin.from("director_drafts").insert(row).select("*").single()); },
  async updateDraft(userId: string, id: string, patch: any) { return must(await admin.from("director_drafts").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", userId).select("*").single()); },
  // only plans / changes that worked count toward the daily cap
  async countUsage(userId: string, kind: string, since: string) { const { count } = await admin.from("director_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", kind).eq("ok", true).gte("created_at", since); return count ?? 0; },
  async logUsage(row: any) { return must(await admin.from("director_usage").insert(row).select("id").single()).id; },
  async markUsage(id: number, okFlag: boolean) { await admin.from("director_usage").update({ ok: okFlag }).eq("id", id); },
  async countClaudeVideos(userId: string, since: string) { const { count } = await admin.from("director_claude_videos").select("draft_id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since); return count ?? 0; },
};

async function llm(request: any, kind: string) {
  if (!OPENAI_KEY) throw new Error("no OpenAI key");
  const res = await openaiFetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(90_000),
  }, { caller: `director-api:${kind}` });
  if (!res.ok) throw new Error(`model ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const raw = data?.choices?.[0]?.message?.content;
  if (!raw) throw new Error("empty answer");
  return JSON.parse(raw);
}

async function user(userId: string) {
  const { data } = await admin.from("profiles").select("plan_code").eq("id", userId).maybeSingle();
  const plan = String(data?.plan_code ?? "free").toLowerCase();
  return { plan, paid: canWrite(plan) };
}

const director = makeDirector({ store, llm, user });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return err(req, "Method not allowed", 405);
  const { user: u, authError } = await requireUser(req);
  if (authError || !u) return err(req, "Sign in to plan a video.", 401, { code: "SIGN_IN" });
  const text = await req.text();
  if (text.length > 60_000) return err(req, "That's too much text.", 413, { code: "BAD_INPUT" });
  let body: any = {};
  try { body = JSON.parse(text || "{}"); } catch { return err(req, "Bad request.", 400, { code: "BAD_INPUT" }); }
  try {
    return ok(req, await director.handle(u.id, body));
  } catch (e) {
    if (e instanceof DirectorError) return err(req, e.message, e.status, { code: e.code, ...e.extra });
    console.error("[director-api]", (e as any)?.message ?? e);
    return err(req, "Something went wrong on our side.", 500, { code: "SERVER" });
  }
});
