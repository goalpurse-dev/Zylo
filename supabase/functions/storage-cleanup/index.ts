// storage-cleanup (owner 2026-12-16): the daily storage cleanup. Called once a day by the cron job "storage-cleanup"
// (pg_cron -> private.trigger_storage_cleanup -> here, header x-ops-secret = vault ops_health_secret), or by hand:
//   POST { action: "run", dry: true }   what WOULD go (nothing deleted)       POST { action: "run" }   the real run
// Rules + allow-list: ../_shared/storageCleanup/rules.js. Deletes only through the Storage API and the R2 S3 API.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL (all built in), OPS_HEALTH_SECRET, R2_S3_URL (R2 Clipping
// files; without it R2 is skipped), STORAGE_CLEANUP (off = do nothing).
import { createClient } from "npm:@supabase/supabase-js@2";
import postgres from "npm:postgres@3.4.5";
import { runCleanup } from "../_shared/storageCleanup/run.js";
import { r2Config } from "../_shared/clipping/r2.js";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  const secret = Deno.env.get("OPS_HEALTH_SECRET") ?? "";
  if (!secret || req.headers.get("x-ops-secret") !== secret) return json({ error: "FORBIDDEN" }, 403);
  if ((Deno.env.get("STORAGE_CLEANUP") ?? "on") === "off") return json({ skipped: "STORAGE_CLEANUP=off" });
  const body = await req.json().catch(() => ({}));
  if (body?.action !== "run") return json({ error: "UNKNOWN_ACTION" }, 400);

  // the cron call (background: true) gets 202 at once and the run goes on in the background (pg_net does not wait 5 min)
  if (body.background === true) {
    (globalThis as any).EdgeRuntime?.waitUntil?.(work(body.dry === true));
    return json({ started: true }, 202);
  }
  const r = await work(body.dry === true);
  return json(r, r.ok ? 200 : 500);
});

async function work(dry: boolean) {
  const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false, idle_timeout: 5 });
  const storage = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const lines: string[] = [];
  try {
    const sum = await runCleanup({
      query: (text: string, params: unknown[]) => sql.unsafe(text, params as any[]),
      storage,
      r2: r2Config((k: string) => Deno.env.get(k)),
      dry,
      deadline: Date.now() + 320_000, // the function has 400 s; stop starting new batches after ~5 min, tomorrow continues
      log: (l: string) => { lines.push(l); console.log(l); },
    });
    const gb = +(sum.bytes / 1e9).toFixed(2);
    await storage.from("storage_cleanup_runs").insert({ dry, files: sum.files, gb, marked: sum.marked, by_rule: sum.byRule, kept: sum.kept, errors: sum.errors, stopped_early: sum.stoppedEarly })
      .then(({ error }: any) => error && console.error("run log failed", error.message));
    return { ok: true, ...sum, gb, log: lines };
  } catch (e) {
    console.error("storage-cleanup failed", e);
    return { ok: false, error: String((e as Error)?.message ?? e).slice(0, 300), log: lines };
  } finally {
    await sql.end({ timeout: 5 }).catch(() => {});
  }
}
