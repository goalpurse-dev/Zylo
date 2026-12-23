// A whole small world for tests/pricingEmails.test.mjs: the real migrations in a throwaway Postgres (PGlite), the real
// pricing-emails function bundled for node, and stand-ins for Stripe and Resend. Nothing here touches the network.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = fileURLToPath(new URL("../..", import.meta.url));
const PGLITE = [join(root, "node_modules/@electric-sql/pglite/dist/index.js"), join(root, "dist-kit/release-qa-tools/node_modules/@electric-sql/pglite/dist/index.js")].find((p) => existsSync(p));
export const hasPglite = Boolean(PGLITE);
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");

export async function world() {
  const { PGlite } = await import(pathToFileURL(PGLITE).href);
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
    create schema net; create table net.calls (url text, body jsonb);
    create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as 'insert into net.calls values (url, body); select 1::bigint';
    create schema cron; create table cron.job (jobid serial, jobname text, schedule text, command text);
    create function cron.schedule(a text, b text, c text) returns bigint language sql as 'insert into cron.job (jobname, schedule, command) values (a, b, c); select 1::bigint';
    create function cron.unschedule(a text) returns boolean language sql as 'delete from cron.job where jobname = a; select true';
    create function cron.unschedule(a int) returns boolean language sql as 'delete from cron.job where jobid = a; select true';
    create schema private;
    insert into vault.decrypted_secrets values ('ops_health_secret', 'x'), ('ops_health_url', 'https://db.invalid/functions/v1/ops-health');
    create table profiles (id uuid primary key references auth.users(id) on delete cascade, email text, plan_code text default 'free', email_updates boolean, stripe_customer_id text, stripe_subscription_id text, stripe_subscription_status text, created_at timestamptz default now() - interval '60 days');
    create table funnel_events (id bigserial primary key, user_id uuid, event text, props jsonb default '{}', created_at timestamptz default now());
    create table credit_grants (id bigserial, user_id uuid, reason text, external_id text, created_at timestamptz default now());
    create table user_onboarding (user_id uuid, goals text[], experience text, email_consent_at timestamptz);
    create table system_logs (id bigserial, user_id uuid, source text, event text, created_at timestamptz default now());
    create table tool_prices (tool_key text, flat_credits int, active boolean); insert into tool_prices values ('longform:v2', 25, true);
    create table email_campaigns (id text primary key, status text, planned int, starts_at timestamptz, ends_at timestamptz, stop_reason text, finished_at timestamptz, followup_report_at timestamptz);
    create table email_campaign_queue (campaign text, profile_id uuid, email text, status text default 'queued', reason text, send_after timestamptz, resend_id text, sent_at timestamptz);
    insert into email_campaigns (id, status) values ('xmas1', 'done');
    create table email_sends (id bigserial primary key, email text, kind text, category text, sent_at timestamptz default now(), unique (email, kind));
    create table email_events (id bigserial, resend_id text, type text, email text, campaign text, created_at timestamptz default now());
    create table email_suppressions (email text);
    create table scary_followups (run_id uuid primary key, user_id uuid, email text);
    create table scary_followup_sends (run_id uuid, step int, resend_id text, sent_at timestamptz default now());
    create table scary_followup_settings (id int, "on" boolean); create table onboarding_settings (id int, welcome_email_on boolean);
    insert into scary_followup_settings values (1, true); insert into onboarding_settings values (1, true);
    create table cutaway_runs (user_id uuid, created_at timestamptz, status text, free_preview boolean);
    ${["scary_runs", "blocky_worlds_runs", "nw_jobs", "clip_jobs", "long_form_projects"].map((t) => `create table ${t} (user_id uuid, created_at timestamptz, status text);`).join("\n")}
    create table fruit_stories (user_id uuid, created_at timestamptz, final_status text); create table blocky_stories (user_id uuid, created_at timestamptz, final_status text);
    create table zyvo_studio_jobs (user_id uuid, created_at timestamptz, status text, kind text); create table jobs (user_id uuid, created_at timestamptz, type text, status text); create table creations (user_id uuid, created_at timestamptz, type text);`);
  await db.exec(read("supabase/migrations/20261219100000_checkout_reminders.sql"));
  await db.exec(read("supabase/migrations/20270109100000_checkout_emails.sql"));
  const gate = read("supabase/migrations/20270104100000_xmas1.sql");
  const at = gate.indexOf("CREATE OR REPLACE FUNCTION public.claim_email_send");
  await db.exec(gate.slice(at, gate.indexOf("$function$;", at) + 11)); // the real sending gate
  await db.exec(read("supabase/migrations/20270110100000_campaign_report.sql"));
  await db.exec(read("supabase/migrations/20270111100000_pricing_emails.sql"));
  await db.exec(read("supabase/migrations/20270111110000_campaign_report_pricing.sql"));
  return db;
}

/** Just enough of supabase-js over PGlite: the calls the function makes, with real column names checked by Postgres. */
function client(db) {
  const val = (v) => (v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v) ? JSON.stringify(v) : v);
  const plain = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));
  const from = (table) => {
    const q = { what: "select", cols: "*", where: [], args: [], tail: "", opts: {} };
    const arg = (v) => { q.args.push(val(v)); return `$${q.args.length}`; };
    const cond = (c, op, v) => { q.where.push(v === null ? `${c} ${op} null` : `${c} ${op} ${arg(v)}`); return api; };
    const run = async () => {
      const w = q.where.length ? ` where ${q.where.join(" and ")}` : "";
      try {
        if (q.what === "select" && q.opts.head) return { count: (await db.query(`select count(*)::int n from ${table}${w}`, q.args)).rows[0].n, error: null };
        const sql = q.what === "select" ? `select ${q.cols} from ${table}${w}${q.tail}` : q.what === "delete" ? `delete from ${table}${w}` : q.sql(w);
        const rows = (await db.query(sql, q.args)).rows.map(plain);
        return { data: q.single ? rows[0] ?? null : rows, error: null };
      } catch (e) { return { data: null, error: { message: e.message } }; }
    };
    const api = {
      select(c = "*", o = {}) { if (q.what === "select") { q.cols = c; q.opts = o; } return api; },
      insert(row) { q.what = "insert"; const k = Object.keys(row); const v = k.map((x) => arg(row[x])); q.sql = () => `insert into ${table} (${k.map((x) => `"${x}"`)}) values (${v}) returning *`; return api; },
      update(row) { q.what = "update"; const set = Object.keys(row).map((x) => `"${x}" = ${arg(row[x])}`); q.sql = (w) => `update ${table} set ${set}${w} returning *`; return api; },
      delete() { q.what = "delete"; return api; },
      eq: (c, v) => cond(c, "=", v), gte: (c, v) => cond(c, ">=", v), is: (c, v) => cond(c, "is", v), not: (c, op, v) => cond(c, `${op} not`, v),
      in(c, list) { q.where.push(`${c}::text = any(${arg(list)}::text[])`); return api; },
      order(c, o) { q.tail += `${q.tail.includes("order") ? "," : " order by"} ${c} ${o?.ascending === false ? "desc" : "asc"}`; return api; },
      limit(n) { q.tail += ` limit ${n}`; return api; },
      maybeSingle() { q.single = true; return api; },
      then: (ok, no) => run().then(ok, no),
    };
    return api;
  };
  return {
    from,
    async rpc(fn, args = {}) {
      const k = Object.keys(args);
      try {
        const rows = (await db.query(`select * from public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`)})`, k.map((x) => args[x]))).rows.map(plain);
        const scalar = rows.length === 1 && Object.keys(rows[0]).length === 1 && Object.keys(rows[0])[0] === fn;
        return { data: scalar ? rows[0][fn] : rows, error: null };
      } catch (e) { return { data: null, error: { message: e.message } }; }
    },
    auth: { getUser: async () => ({ data: { user: null } }) },
  };
}

/** The real function, callable: call(action) → its answer. mails: what "Resend" got. stripe: what Stripe answers. */
export async function pricingFunction(db, { clock = { now: Date.now() } } = {}) {
  const { build } = await import("esbuild");
  const out = await build({
    entryPoints: [join(root, "supabase/functions/pricing-emails/index.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent",
    plugins: [{ name: "stubs", setup(b) {
      b.onResolve({ filter: /^(jsr:|https:)/ }, (a) => ({ path: a.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const createClient = () => globalThis.__pe.client;" }));
    } }],
  });
  const mails = [], stripe = { charges: [], coupon: { valid: true, percent_off: 10, duration: "once" }, beforeSend: null };
  const env = { SUPABASE_URL: "https://db.invalid", SUPABASE_SERVICE_ROLE_KEY: "k", STRIPE_SECRET_KEY: "sk", OPS_HEALTH_SECRET: "x", ADMIN_EMAILS: "owner@tryzyvo.com", RESEND_MAIL_API_KEY: "r", EMAIL_UNSUBSCRIBE_SECRET: "u" };
  const answer = (o) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
  const fetchFake = async (url, init) => {
    const u = String(url);
    if (u.includes("api.resend.com")) { mails.push(JSON.parse(init.body)); return answer({ id: `re_${mails.length}` }); }
    if (u.includes("/prices/")) return answer({ unit_amount: 1800, currency: "eur" });
    if (u.includes("/coupons/")) return answer(stripe.coupon);
    if (u.includes("/charges?")) return answer({ data: stripe.charges });
    if (u.includes("/subscriptions?")) return answer({ data: [] });
    throw new Error(`no network in tests: ${u}`);
  };
  const pe = (globalThis.__pe = { client: client(db) });
  let handler;
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.now); } static now() { return clock.now; } }
  const code = out.outputFiles[0].text;
  // the function's own Deno, fetch and clock, given to its module only
  pe.scope = { Deno: { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }, fetch: fetchFake, Date: Clock };
  await import(`data:text/javascript;base64,${Buffer.from(`const { Deno, fetch, Date } = globalThis.__pe.scope;\n${code}`).toString("base64")}#${Math.random()}`);
  const call = async (action) => (await handler(new Request("https://fn.invalid", { method: "POST", headers: { "x-ops-secret": "x" }, body: JSON.stringify({ action }) }))).json();
  return { call, mails, stripe, handler, clock };
}
