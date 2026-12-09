// REWARDS WHEEL: the migration's SQL, tested offline in an in-memory Postgres (PGlite; not a project dependency).
//   PGLITE=<path to @electric-sql/pglite/dist/index.js> node scripts/rewards/wheelDb.mjs
// Checks: one result per spin (asking again never re-rolls), spending -> levels (refunds taken back, purchases not
// counted), level spins, prize take / give back / used, the daily cap, a start that never made its job.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const { PGlite } = await import(pathToFileURL(process.env.PGLITE ?? "").href);
const pg = new PGlite();
await pg.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users (id uuid primary key, email text);
  create table public.profiles (id uuid primary key references auth.users(id), credit_balance int default 0, credits_spent_today int default 0);
  create or replace function public.deduct_credits(uid uuid, amount int) returns void language plpgsql as $$ begin
    update profiles set credit_balance = credit_balance - amount, credits_spent_today = credits_spent_today + amount where id = uid and credit_balance >= amount;
    if not found then raise exception 'INSUFFICIENT_CREDITS'; end if; end $$;
  create table public.credit_grants (id serial, user_id uuid, reason text, amount int, external_id text unique, created_at timestamptz default now());
  create or replace function public.grant_credits_once(p_user_id uuid, p_amount integer, p_reason text, p_external_id text) returns boolean language plpgsql as $$
  begin insert into credit_grants (user_id, reason, amount, external_id) values (p_user_id, p_reason, p_amount, p_external_id);
    update profiles set credit_balance = credit_balance + p_amount where id = p_user_id; return true; end $$;
  create table public.clip_jobs (id uuid primary key, status text);
  create table public.scary_runs (id uuid primary key default gen_random_uuid(), status text default 'queued', user_id uuid, series_id uuid, episode int, credits_charged int, env text);
  create or replace function public.scary_start(p_user uuid, p_series uuid, p_episode integer, p_credits integer, p_env text) returns public.scary_runs language plpgsql as $$
  declare r public.scary_runs; begin if p_credits <= 0 then raise exception 'INVALID_CREDIT_AMOUNT'; end if;
    perform deduct_credits(p_user, p_credits);
    insert into scary_runs (user_id, series_id, episode, credits_charged, env) values (p_user, p_series, p_episode, p_credits, p_env) returning * into r; return r; end $$;
  create table public.nw_jobs (id uuid primary key, status text);
  create table public.blocky_worlds_runs (id uuid primary key, status text);
  insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'a@x.com'), ('00000000-0000-0000-0000-00000000000b', 'b@x.com');
  insert into public.profiles values ('00000000-0000-0000-0000-00000000000a', 1000), ('00000000-0000-0000-0000-00000000000b', 1000);`);
await pg.exec(readFileSync(new URL("../../supabase/migrations/20270102110000_rewards_wheel.sql", import.meta.url), "utf8"));

const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b";
let pass = 0, fail = 0;
const ok = (name, cond, got) => { (cond ? pass++ : fail++); console.log(`${cond ? "PASS" : "FAIL"}  ${name}${got !== undefined ? `  ${JSON.stringify(got)}` : ""}`); };
const q = async (sql, p = []) => (await pg.query(sql, p)).rows;
const raises = async (sql, p, code) => { try { await q(sql, p); return false; } catch (e) { return String(e.message).includes(code); } };

// 1. spins: earned once, rolled once
const s1 = (await q("select * from wheel_earn_spin($1, 'onboarding')", [A]))[0];
const s1b = (await q("select * from wheel_earn_spin($1, 'onboarding')", [A]))[0];
ok("the onboarding spin is earned once (same spin twice)", s1.id === s1b.id);
const r1 = (await q("select wheel_spin($1, $2, 'reddit', 'clipping-reddit', 60, 100) j", [A, s1.id]))[0].j;
const r2 = (await q("select wheel_spin($1, $2, 'town', 'in-this-town', 60, 9999) j", [A, s1.id]))[0].j;
ok("spinning again returns the FIRST result (no re-roll)", r1.prize.prize === "reddit" && r2.prize.prize === "reddit" && r2.prize.id === r1.prize.id && r1.fresh && !r2.fresh);
ok("someone else's spin is refused", await raises("select wheel_spin($1, $2, 'town', 'in-this-town', 60, 1)", [B, s1.id], "NO_SPIN"));
ok("one prize row per spin", (await q("select count(*)::int n from wheel_prizes where user_id = $1", [A]))[0].n === 1);

// 2. spending -> levels
await q("update profiles set credit_balance = credit_balance - 250 where id = $1", [A]);
ok("spending 250 counts 250", (await q("select spent::int from wheel_levels where user_id = $1", [A]))[0].spent === 250);
await q("update profiles set credit_balance = credit_balance + 100 where id = $1", [A]); // a failed job refunded
ok("a refund of 100 takes it back (150)", (await q("select spent::int from wheel_levels where user_id = $1", [A]))[0].spent === 150);
await q("select grant_credits_once($1, 500, 'topup', 'ch_1')", [A]);
ok("buying 500 credits does not count", (await q("select spent::int from wheel_levels where user_id = $1", [A]))[0].spent === 150);
await q("update credit_grants set created_at = now() - interval '1 minute'"); // the purchase was a while ago
await q("update profiles set credit_balance = credit_balance + 1000 where id = $1", [A]); // a refund bigger than the window
ok("a refund never takes back more than was spent in 24 h (0, not negative)", (await q("select spent::int from wheel_levels where user_id = $1", [A]))[0].spent === 0);

// 3. level spins: baseline first, then one spin per new level
ok("first look sets the baseline (no spins)", (await q("select wheel_award_levels($1, 3) l", [A]))[0].l.length === 0);
const up = (await q("select wheel_award_levels($1, 5) l", [A]))[0].l;
ok("levels 4 and 5 give one spin each", JSON.stringify(up) === "[4,5]", up);
ok("asking again gives nothing new", (await q("select wheel_award_levels($1, 5) l", [A]))[0].l.length === 0);
ok("the spins are there (level:4, level:5)", (await q("select count(*)::int n from wheel_spins where user_id = $1 and source like 'level:%'", [A]))[0].n === 2);

// 4. prizes: take, give back on failure, used on done
const prizeA = r1.prize.id;
ok("another template is refused", await raises("select * from wheel_reserve_prize($1, $2, 'in-this-town', 200)", [A, prizeA], "PRIZE_OTHER_TEMPLATE"));
ok("someone else's prize is refused", await raises("select * from wheel_reserve_prize($1, $2, 'clipping-reddit', 200)", [B, prizeA], "NO_PRIZE"));
await q("select * from wheel_reserve_prize($1, $2, 'clipping-reddit', 200)", [A, prizeA]);
ok("taken twice is refused", await raises("select * from wheel_reserve_prize($1, $2, 'clipping-reddit', 200)", [A, prizeA], "PRIZE_USED"));
const job = "11111111-1111-1111-1111-111111111111";
await q("insert into clip_jobs values ($1, 'running')", [job]);
await q("select wheel_attach_prize($1, 'clip_jobs', $2)", [prizeA, job]);
await q("select wheel_settle($1)", [A]);
ok("while the video is made the prize stays taken", (await q("select status from wheel_prizes where id = $1", [prizeA]))[0].status === "reserved");
await q("update clip_jobs set status = 'failed' where id = $1", [job]);
await q("select wheel_settle($1)", [A]);
ok("a failed video gives the prize back", (await q("select status from wheel_prizes where id = $1", [prizeA]))[0].status === "ready");
await q("select * from wheel_reserve_prize($1, $2, 'clipping-reddit', 200)", [A, prizeA]);
const job2 = "22222222-2222-2222-2222-222222222222";
await q("insert into clip_jobs values ($1, 'done')", [job2]);
await q("select wheel_attach_prize($1, 'clip_jobs', $2)", [prizeA, job2]);
await q("select wheel_settle($1)", [A]);
ok("a made video uses the prize", (await q("select status from wheel_prizes where id = $1", [prizeA]))[0].status === "used");

// 5. the daily cap and a start that never made its job
const sB = (await q("select * from wheel_earn_spin($1, 'onboarding')", [B]))[0];
const pB = (await q("select wheel_spin($1, $2, 'document', 'clipping-document', 60, 5000) j", [B, sB.id]))[0].j.prize.id;
ok("over the daily cap: PRIZE_BUSY (cap 1, one taken today)", await raises("select * from wheel_reserve_prize($1, $2, 'clipping-document', 1)", [B, pB], "PRIZE_BUSY"));
ok("...and the prize stays ready for tomorrow", (await q("select status from wheel_prizes where id = $1", [pB]))[0].status === "ready");
await q("select * from wheel_reserve_prize($1, $2, 'clipping-document', 200)", [B, pB]);
await q("update wheel_prizes set reserved_at = now() - interval '20 minutes' where id = $1", [pB]);
await q("select wheel_settle($1)", [B]);
ok("a start that never made its job gives it back after 15 min", (await q("select status from wheel_prizes where id = $1", [pB]))[0].status === "ready");

// 6. a prize start where the normal start refuses 0 credits (Scary): balance and level stay, the run is charged 0
const before = (await q("select credit_balance, credits_spent_today from profiles where id = $1", [B]))[0];
const spentBefore = (await q("select coalesce((select spent from wheel_levels where user_id = $1), 0)::int s", [B]))[0].s;
const run = (await q("select * from wheel_scary_start($1, gen_random_uuid(), 15, 'prod')", [B]))[0];
const after = (await q("select credit_balance, credits_spent_today from profiles where id = $1", [B]))[0];
const spentAfter = (await q("select coalesce((select spent from wheel_levels where user_id = $1), 0)::int s", [B]))[0].s;
ok("prize start (Scary): the run is charged 0 (a failure refunds nothing)", run.credits_charged === 0);
ok("prize start: the balance and today's spend end where they started", after.credit_balance === before.credit_balance && after.credits_spent_today === before.credits_spent_today, { before, after });
ok("prize start: not counted as spending", spentAfter === spentBefore, { spentBefore, spentAfter });
ok("prize start with a short balance still works (the price is added first)", await (async () => { await q("update profiles set credit_balance = 0 where id = $1", [B]); try { await q("select * from wheel_scary_start($1, gen_random_uuid(), 15, 'prod')", [B]); return (await q("select credit_balance from profiles where id = $1", [B]))[0].credit_balance === 0; } catch { return false; } })());

// 5. (Part B re-check) the profiles trigger: clawbacks are not spending, a purchase right after spending takes nothing
// back, and any error inside it never blocks the balance update
const spentOf = async (u) => (await q("select coalesce((select spent from wheel_levels where user_id = $1), 0)::int s", [u]))[0].s;
await q("update profiles set credit_balance = 500 where id = $1", [B]);
const b0 = await spentOf(B);
await q("update profiles set credit_balance = credit_balance - 40 where id = $1", [B]);
ok("spending 40 counts 40", (await spentOf(B)) === b0 + 40);
await q("select grant_credits_once($1, 300, 'topup', 'ch_2')", [B]);
ok("buying right after spending takes nothing back", (await spentOf(B)) === b0 + 40);
await pg.exec(`do $$ begin insert into credit_grants (user_id, reason, amount, external_id) values ('${B}', 'invite_clawback', -25, 'claw_1');
  update profiles set credit_balance = credit_balance - 25 where id = '${B}'; end $$;`);
ok("a clawback (rewards_take_back) is not spending", (await spentOf(B)) === b0 + 40);
await pg.exec("alter table public.wheel_levels rename to wheel_levels_off");
const bal = (await q("select credit_balance from profiles where id = $1", [B]))[0].credit_balance;
const blocked = await raises("update profiles set credit_balance = credit_balance - 7 where id = $1", [B], "");
ok("an error inside the trigger never blocks the update (fails safe)", !blocked && (await q("select credit_balance from profiles where id = $1", [B]))[0].credit_balance === bal - 7);
await pg.exec("alter table public.wheel_levels_off rename to wheel_levels");

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
