// A small world for tests/creatorHub.test.mjs: the REAL migrations (wheel, Scary Stories, Nightmare Wheel, Reddit Story,
// tracking, creator hub) in a throwaway Postgres (PGlite). Nothing here touches the network.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
export const root = fileURLToPath(new URL("../..", import.meta.url));
const PGLITE = [join(root, "node_modules/@electric-sql/pglite/dist/index.js"), join(root, "dist-kit/release-qa-tools/node_modules/@electric-sql/pglite/dist/index.js")].find((p) => existsSync(p));
export const hasPglite = Boolean(PGLITE);
export const sql = (p) => readFileSync(join(root, "supabase", p), "utf8").replace(/\r\n/g, "\n");
const M = (f) => sql(`migrations/${f}`);

export async function hubWorld({ hub = true } = {}) {
  const { PGlite } = await import(pathToFileURL(PGLITE).href);
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select 'service_role'::text $$;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n, '/') $$;
    create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
    insert into vault.decrypted_secrets values ('ops_health_secret', 'x'), ('ops_health_url', 'https://db.invalid/functions/v1/ops-health');
    create schema net; create table net.calls (url text, body jsonb);
    create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as 'insert into net.calls values (url, body); select 1::bigint';
    create schema cron; create table cron.job (jobid serial, jobname text, schedule text, command text);
    create function cron.schedule(a text, b text, c text) returns bigint language sql as 'insert into cron.job (jobname, schedule, command) values (a, b, c); select 1::bigint';
    create function cron.unschedule(a text) returns boolean language sql as 'delete from cron.job where jobname = a; select true';
    create function cron.unschedule(a bigint) returns boolean language sql as 'delete from cron.job where jobid = a; select true';
    create schema private;
    create table profiles (id uuid primary key references auth.users(id) on delete cascade, email text, plan_code text default 'free', credit_balance int default 0, credits_spent_today int default 0,
      stripe_customer_id text, stripe_subscription_id text, created_at timestamptz default now());
    create table credit_grants (id bigserial, user_id uuid, reason text, external_id text, created_at timestamptz default now());
    create table tool_prices (tool_key text primary key, credits_per_second numeric, flat_credits int, allowed_durations int[], notes text, active boolean default true, updated_at timestamptz default now());
    create table user_onboarding (user_id uuid primary key, survey_done_at timestamptz, survey_skipped_at timestamptz);
    create table funnel_events (id bigserial primary key, user_id uuid not null, event text not null, props jsonb not null default '{}', created_at timestamptz not null default now());
    create table blocky_worlds_runs (id uuid primary key default gen_random_uuid(), user_id uuid, status text, credits_charged int default 0, created_at timestamptz default now(), updated_at timestamptz default now());
    create table system_logs (id bigserial, user_id uuid, source text, event text, level text, message text, metadata jsonb, created_at timestamptz default now());
  `);
  const deduct = M("20260427000000_deduct_credits_track_spent_today.sql"); await db.exec(deduct);
  await db.exec(M("20261205160000_nightmare_wheel_jobs.sql"));
  await db.exec(M("20261206120000_nightmare_wheel_charging.sql"));
  await db.exec(M("20261207180000_clipping_studio.sql"));
  await db.exec(M("20261207210000_clipping_v2.sql"));
  await db.exec(M("20270102100000_clipping_story_prices.sql"));
  const scary = M("20261230100000_scary_stories.sql"); await db.exec(scary);
  await db.exec(M("20261231100000_scary_stories_country_price.sql"));
  await db.exec(M("20270102110000_rewards_wheel.sql"));
  await db.exec(M("20270102130000_wheel_spin_expiry.sql"));
  // the current scary_start (the free first episode), without that file's emails
  const free = M("20270101100000_scary_free_first_episode.sql");
  await db.exec(free.slice(0, free.search(/create table if not exists public\.scary_followup_settings/)));
  // tracking: the log and the event function (the rest of that file is about checkout)
  const track = M("20270108100000_tracking_pricing_checkout.sql");
  const end = track.indexOf("END $$;", track.indexOf("FUNCTION public.track_funnel_event(p_event")) + 7;
  await db.exec(track.slice(0, end));
  if (hub) await db.exec(M("20270112100000_creator_hub.sql"));
  return db;
}

let n = 0;
/** a new account; ago: how long it exists; paid: a Starter plan and its credits */
export async function account(db, { ago = "0 seconds", paid = false, credits = 0 } = {}) {
  const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  await db.query(`insert into auth.users (id, email, created_at) values ($1, $2, clock_timestamp() - $3::interval)`, [id, `u${n}@example.com`, ago]);
  await db.query(`insert into profiles (id, email, plan_code, credit_balance, created_at) values ($1, $2, $3, $4, clock_timestamp() - $5::interval)`, [id, `u${n}@example.com`, paid ? "starter" : "free", credits, ago]);
  return id;
}
export const pay = (db, id, credits = 750) => db.query(`update profiles set plan_code = 'starter', credit_balance = credit_balance + $2 where id = $1`, [id, credits]);
export const one = async (db, q, a = []) => (await db.query(q, a)).rows[0];

// ---------------------------------------------------------------- the real hub-api function, bundled for node
const val = (v) => (v && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);
const plain = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));
const COND = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };
/** just enough of supabase-js over PGlite (real SQL, so wrong columns and values are errors) */
export function client(db, { files = new Map(), user = { id: null } } = {}) {
  const from = (table) => {
    const q = { sets: null, cols: "*", where: [], args: [], tail: "", head: false, single: false, insert: null };
    const arg = (v) => { q.args.push(val(v)); return `$${q.args.length}`; };
    const run = async () => {
      const w = q.where.length ? ` where ${q.where.join(" and ")}` : "";
      try {
        if (q.head) return { count: (await db.query(`select count(*)::int n from ${table}${w}`, q.args)).rows[0].n, error: null };
        const cols = q.cols.replace(/wheel_prizes\([^)]*\)/, "(select jsonb_build_array(to_jsonb(p)) from wheel_prizes p where p.spin_id = wheel_spins.id) as wheel_prizes");
        const text = q.insert ? q.insert : q.sets ? `update ${table} set ${q.sets}${w} returning *` : `select ${cols} from ${table}${w}${q.tail}`;
        const rows = (await db.query(text, q.args)).rows.map(plain);
        return { data: q.single ? rows[0] ?? null : rows, error: null };
      } catch (e) { return { data: null, error: { message: e.message } }; }
    };
    const api = {
      select(c = "*", o = {}) { if (!q.sets && !q.insert) { q.cols = c; q.head = Boolean(o.head); } return api; },
      update(o) { q.sets = Object.entries(o).map(([k, v]) => `"${k}" = ${arg(v)}`).join(", "); return api; },
      insert(o) { const k = Object.keys(o); q.insert = `insert into ${table} (${k.join(",")}) values (${k.map((x) => arg(o[x])).join(",")}) returning *`; return api; },
      ...Object.fromEntries(Object.entries(COND).map(([n, op]) => [n, (c, v) => { q.where.push(`${c} ${op} ${arg(v)}`); return api; }])),
      in(c, l) { q.where.push(`${c} in (${l.map(arg).join(",")})`); return api; },
      is(c, v) { q.where.push(`${c} is ${v}`); return api; },
      or(t) { q.where.push(`(${t.split(",").map((x) => { const [c, op, v] = x.split("."); return `${c} ${COND[op]} ${arg(v)}`; }).join(" or ")})`); return api; },
      order(c, o = {}) { q.tail += `${q.tail.includes("order by") ? "," : " order by"} ${c}${o.ascending === false ? " desc" : ""}`; return api; },
      limit(n) { q.tail += ` limit ${n}`; return api; },
      maybeSingle() { q.single = true; return api; }, single() { q.single = true; return api; },
      then: (a, b) => run().then(a, b),
    };
    return api;
  };
  return {
    from,
    async rpc(fn, args = {}) {
      const k = Object.keys(args);
      try {
        const set = (await db.query(`select proretset s from pg_proc where proname = $1 limit 1`, [fn])).rows[0]?.s;
        const rows = (await db.query(`select * from public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`)})`, k.map((x) => val(args[x])))).rows.map(plain);
        if (set) return { data: rows, error: null };
        const only = Object.keys(rows[0] ?? {});
        return { data: only.length === 1 && only[0] === fn ? rows[0][fn] : rows[0] ?? null, error: null };
      } catch (e) { return { data: null, error: { message: e.message } }; }
    },
    storage: { from: (b) => ({
      createSignedUrl: async (p) => ({ data: { signedUrl: `https://files.invalid/${b}/${p}` } }),
      upload: async (p, body) => { files.set(`${b}/${p}`, body.length); return { error: null }; },
    }) },
    auth: { getUser: async () => ({ data: { user: user.id ? { id: user.id } : null } }), admin: { getUserById: async (id) => ({ data: { user: { id, email: (await db.query(`select email from profiles where id = $1`, [id])).rows[0]?.email } } }) } },
  };
}

/** call(user, body) -> { status, ...answer }; tick(); mails, wakes and the In This Town calls are kept in lists */
export async function hubFunction(db, { town = async () => ({ error: "off", code: "BUSY" }) } = {}) {
  const { build } = await import("esbuild");
  const out = await build({
    entryPoints: [join(root, "supabase/functions/hub-api/index.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent",
    plugins: [{ name: "stubs", setup(b) {
      b.onResolve({ filter: /^(jsr:|https:|npm:)/ }, (a) => ({ path: a.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const createClient = () => globalThis.__hub.client; export default class {}" }));
    } }],
  });
  const user = { id: null }, mails = [], wakes = [], townCalls = [], world = { town };
  const env = { SUPABASE_URL: "https://db.invalid", SUPABASE_SERVICE_ROLE_KEY: "k", SUPABASE_ANON_KEY: "a", STRIPE_SECRET_KEY: "sk", OPS_HEALTH_SECRET: "x", RESEND_MAIL_API_KEY: "r", RESEND_API_KEY: "r", EMAIL_UNSUBSCRIBE_SECRET: "u", ALERT_EMAIL: "owner@tryzyvo.com", ZYVO_MCP_INTERNAL_SECRET: "s".repeat(40) };
  const answer = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  const fetchFake = async (url, init) => {
    const u = String(url);
    if (u.includes("api.resend.com")) { mails.push(JSON.parse(init.body)); return answer({ id: `re_${mails.length}` }); }
    if (u.endsWith("/wake")) { wakes.push(u); return answer({}); }
    if (u.includes("/prices/")) return answer({ unit_amount: u.includes("price_1TmVZZ") ? 1800 : 3800, currency: "eur" });
    if (u.includes("blocky-worlds-api")) { const b = JSON.parse(init.body); townCalls.push(b.action); const r = await world.town(b, init.headers); return answer(r, r.error ? 400 : 200); }
    if (u.includes("/rest/v1/system_logs")) return answer([]);
    throw new Error(`no network in tests: ${u}`);
  };
  const hub = (globalThis.__hub = { client: client(db, { user }) });
  let handler;
  hub.scope = { Deno: { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }, fetch: fetchFake };
  await import(`data:text/javascript;base64,${Buffer.from(`const { Deno, fetch } = globalThis.__hub.scope;\n${out.outputFiles[0].text}`).toString("base64")}#${Math.random()}`);
  const send = async (body, headers = {}) => { const r = await handler(new Request("https://fn.invalid", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
  const call = async (id, body) => { user.id = id; return send(body, { authorization: "Bearer t" }); };
  return { call, tick: (secret = "x") => send({ action: "tick" }, { "x-ops-secret": secret }), mails, wakes, townCalls, world };
}
