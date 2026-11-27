// deno-lint-ignore-file no-explicit-any
// reference-api (owner 2026-11-26): scan a reference video like a director would.
//   POST { action: "start", path?, link?, sha256? }   (signed in)  -> { scan }   a new scan, or the cached breakdown
//   POST { action: "status", id }                     (signed in)  -> { scan }   progress, the card, the breakdown
//   POST { action: "scan_report", scanId, token, … }  (the scan machine, HMAC token)
//   POST { action: "cleanup" } + x-cleanup-secret     (the hourly cron): files older than 72 h are deleted
// The logic is _shared/reference/api.js; the scan itself runs on a render-app machine (render-worker/src/scan).
// Secrets: FLY_API_TOKEN, FLY_RENDER_APP, REFERENCE_SCAN_IMAGE, REFERENCE_SCAN_SECRET, REFERENCE_CLEANUP_SECRET.
// The machine needs ELEVENLABS_KEY, OPENAI_API_KEY (transcript backup) and ANTHROPIC_API_KEY (Fly secrets on the render app).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, ok, err } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { ReferenceError, makeReferenceApi } from "../_shared/reference/api.js";
import { scanMachineConfig } from "../_shared/reference/job.js";
import { canWrite } from "../_shared/blockyWorlds/access.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const FLY_API_TOKEN = Deno.env.get("FLY_API_TOKEN") ?? "";
const FLY_APP = Deno.env.get("FLY_RENDER_APP") ?? "zyvo-render";
const SCAN_IMAGE = Deno.env.get("REFERENCE_SCAN_IMAGE") ?? `registry.fly.io/${FLY_APP}:scan`;
const SECRET = Deno.env.get("REFERENCE_SCAN_SECRET") ?? "";
const CLEANUP_SECRET = Deno.env.get("REFERENCE_CLEANUP_SECRET") ?? "";
const must = (r: any) => { if (r.error) throw new Error(r.error.message); return r.data; };

const store = {
  async insert(row: any) { return must(await admin.from("reference_scans").insert(row).select("*").single()); },
  async update(id: string, patch: any) { return must(await admin.from("reference_scans").update(patch).eq("id", id).select("*").single()); },
  async get(id: string) { return (await admin.from("reference_scans").select("*").eq("id", id).maybeSingle()).data ?? null; },
  async findDoneByHash(hash: string) { return (await admin.from("reference_scans").select("id, breakdown").eq("hash", hash).eq("status", "done").is("cached_from", null).order("created_at", { ascending: false }).limit(1).maybeSingle()).data ?? null; },
  // scans that count toward the day: started by the user, not failed, not served from the cache
  async countToday(userId: string, since: string) { const { count } = await admin.from("reference_scans").select("id", { count: "exact", head: true }).eq("user_id", userId).neq("status", "failed").is("cached_from", null).gte("created_at", since); return count ?? 0; },
  async dueForCleanup(before: string) { return (await admin.from("reference_scans").select("id, files").is("files_deleted_at", null).lt("created_at", before).limit(200)).data ?? []; },
};

const files = {
  async signDownload(path: string) { return must(await admin.storage.from("user-assets").createSignedUrl(path, 3600)).signedUrl; },
  async signUpload(path: string) { return must(await admin.storage.from("reference-scans").createSignedUploadUrl(path, { upsert: true })).signedUrl; },
  async sign(path: string) { return must(await admin.storage.from("reference-scans").createSignedUrl(path, 3600)).signedUrl; },
  async remove(entries: string[]) {
    const by: Record<string, string[]> = {};
    for (const e of entries) { const i = e.indexOf(":"); if (i > 0) (by[e.slice(0, i)] ??= []).push(e.slice(i + 1)); }
    for (const [bucket, paths] of Object.entries(by)) if (["user-assets", "reference-scans"].includes(bucket)) await admin.storage.from(bucket).remove(paths);
  },
};

const machine = {
  async start(job: any) {
    if (!FLY_API_TOKEN) return { ok: false, error: "FLY_API_TOKEN missing" };
    const res = await fetch(`https://api.machines.dev/v1/apps/${FLY_APP}/machines`, {
      method: "POST", headers: { Authorization: `Bearer ${FLY_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(scanMachineConfig({ image: SCAN_IMAGE, job })), signal: AbortSignal.timeout(30_000),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e?.message ?? e) }) as any);
    if (!res.ok) return { ok: false, error: `${res.status} ${(await res.text()).slice(0, 200)}` };
    const m = await res.json().catch(() => ({}));
    return { ok: true, id: m?.id ?? null };
  },
};

async function user(userId: string) {
  const { data: p } = await admin.from("profiles").select("plan_code").eq("id", userId).maybeSingle();
  return { paid: canWrite(String(p?.plan_code ?? "free").toLowerCase()) };
}

const api = makeReferenceApi({ store, files, machine, user, secret: SECRET, callbackUrl: `${Deno.env.get("SUPABASE_URL")}/functions/v1/reference-api` });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return err(req, "Method not allowed", 405);
  const text = await req.text();
  if (text.length > 2_000_000) return err(req, "That's too much.", 413);
  let body: any = {};
  try { body = JSON.parse(text || "{}"); } catch { return err(req, "Bad request.", 400); }
  try {
    if (body.action === "scan_report") return ok(req, await api.scanReport(body));
    if (body.action === "cleanup") {
      if (!CLEANUP_SECRET || req.headers.get("x-cleanup-secret") !== CLEANUP_SECRET) return err(req, "Forbidden", 403);
      return ok(req, await api.cleanup());
    }
    const { user: u, authError } = await requireUser(req);
    if (authError || !u) return err(req, "Sign in to scan a video.", 401, { code: "SIGN_IN" });
    return ok(req, await api.handle(u.id, body));
  } catch (e) {
    if (e instanceof ReferenceError) return err(req, e.message, e.status, { code: e.code });
    console.error("[reference-api]", (e as any)?.message ?? e);
    return err(req, "Something went wrong on our side.", 500, { code: "SERVER" });
  }
});
