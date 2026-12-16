// The daily storage cleanup (owner 2026-12-16): applies rules.js to Supabase Storage and to R2 (Clipping files), oldest first.
// Files go ONLY through the Storage API (storage.from(bucket).remove, batches of 100) and the R2 S3 API; never by
// deleting storage.objects rows. Reading storage.objects (SELECT) is how candidates are found.
//
//   runCleanup({ query, storage, r2, dry, deadline, log, page })
//     query(sql, params) -> rows     a Postgres reader/writer ($1.. params; arrays passed as '{...}' text)
//     storage                        a supabase-js client with the service role (storage.from(..).remove)
//     r2                             r2Config(...) or null (then R2 is skipped)
//     dry                            true = decide and count, delete nothing, mark nothing
//     deadline                       ms timestamp; stops starting new pages/batches after it (the next run continues)
//     onPick(item)                   optional: called for every file picked for deletion (a dry run's list)
//     page                           rows per candidate page (keyset on created_at, name; every page is decided and deleted
//                                    before the next is read, so kept files at the front never stall the job)
import { RULES, ruleFor, bucketsToScan, decide, OWNER_USER_IDS, CLIP_R2_PREFIX } from "./rules.js";
import { r2List, r2Delete } from "../clipping/r2.js";

const DAY = 86_400_000;
export const pgArray = (xs) => `{${[...new Set(xs)].map((x) => `"${String(x).replace(/["\\]/g, "")}"`).join(",")}}`;
const UUID_G = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** the users who ever paid (same test as clip_never_paid, for many users at once) */
async function everPaid(query, userIds) {
  if (!userIds.length) return new Set();
  const rows = await query(
    `select id::text as id from public.profiles where id = any($1::uuid[]) and (coalesce(plan_code, 'free') <> 'free' or stripe_subscription_id is not null)
     union select distinct user_id::text from public.credit_grants where user_id = any($1::uuid[])
       and reason in ('plan_renewal', 'plan_upgrade', 'subscription_create', 'annual_monthly_topup', 'topup', 'invoice_failed')`,
    [pgArray(userIds)],
  );
  return new Set(rows.map((r) => r.id));
}

/** jobs.id -> user_id */
async function jobUsers(query, ids) {
  if (!ids.length) return new Map();
  const rows = await query(`select id::text as id, user_id::text as u from public.jobs where id = any($1::uuid[])`, [pgArray(ids)]);
  return new Map(rows.map((r) => [r.id, r.u]));
}
/** long_form_projects.id -> user_id */
async function projectUsers(query, ids) {
  if (!ids.length) return new Map();
  const rows = await query(`select id::text as id, user_id::text as u from public.long_form_projects where id = any($1::uuid[])`, [pgArray(ids)]);
  return new Map(rows.map((r) => [r.id, r.u]));
}
/** any id found in a Long Form path -> the user of its project (projects, every long_form_* table with project_id, and
 *  one step further through visual_world_version_id). Ids it can't place stay unknown (= the file is kept). */
async function longFormUsers(query, ids) {
  const out = new Map();
  if (!ids.length) return out;
  const arr = pgArray(ids);
  for (const r of await query(`select id::text as id, user_id::text as u from public.long_form_projects where id = any($1::uuid[])`, [arr])) out.set(r.id, r.u);
  const tables = await query(
    `select c.table_name as t, bool_or(c.column_name = 'project_id') as has_project, bool_or(c.column_name = 'visual_world_version_id') as has_vwv
     from information_schema.columns c where c.table_schema = 'public' and c.table_name like 'long\\_form\\_%' and c.table_name <> 'long_form_projects'
       and c.column_name in ('id', 'project_id', 'visual_world_version_id')
     group by 1 having bool_or(c.column_name = 'id') and (bool_or(c.column_name = 'project_id') or bool_or(c.column_name = 'visual_world_version_id'))`,
    [],
  );
  for (const t of tables) {
    if (!/^long_form_[a-z0-9_]+$/.test(t.t)) continue;
    const via = t.has_project
      ? `select x.id::text as id, p.user_id::text as u from public.${t.t} x join public.long_form_projects p on p.id = x.project_id where x.id::text = any($1::text[])`
      : `select x.id::text as id, p.user_id::text as u from public.${t.t} x join public.long_form_visual_world_versions v on v.id = x.visual_world_version_id join public.long_form_projects p on p.id = v.project_id where x.id::text = any($1::text[])`;
    for (const r of await query(via, [arr])) if (!out.has(r.id)) out.set(r.id, r.u);
  }
  return out;
}

/** fills facts.userId for every matched file, by its rule's owner kind */
async function resolveOwners(query, items) {
  const need = { job: [], project: [], longForm: [] };
  for (const it of items) {
    const o = it.rule.owner;
    if (o.user) it.userId = it.m[o.user];
    else if (o.job) need.job.push(it.m[o.job]);
    else if (o.project) need.project.push(it.m[o.project]);
    else if (o.longForm) need.longForm.push(...(it.rel.match(UUID_G) ?? []));
  }
  const [jobs, projects, lf] = await Promise.all([jobUsers(query, need.job), projectUsers(query, need.project), longFormUsers(query, need.longForm)]);
  for (const it of items) {
    const o = it.rule.owner;
    if (o.job) it.userId = jobs.get(it.m[o.job]) ?? null;
    else if (o.project) it.userId = projects.get(it.m[o.project]) ?? null;
    else if (o.longForm) {
      // every id in the path that we can place must be a non-owner's, and at least one must be placed
      const users = (it.rel.match(UUID_G) ?? []).map((id) => lf.get(id)).filter((u) => u !== undefined);
      it.userId = users.length && users.every((u) => u && !OWNER_USER_IDS.includes(u)) ? users[0] : users.some((u) => OWNER_USER_IDS.includes(u)) ? OWNER_USER_IDS[0] : null;
    }
  }
}

async function markExpired(query, done, log) {
  const groups = new Map();
  for (const it of done) {
    const e = it.rule.expire;
    if (!e) continue;
    const k = `${e.table}|${e.column}|${e.idGroup ?? e.match}`;
    if (!groups.has(k)) groups.set(k, { e, vals: [] });
    groups.get(k).vals.push(e.idGroup ? it.m[e.idGroup] : it.storedPath);
  }
  let rows = 0;
  for (const { e, vals } of groups.values()) {
    if (!/^[a-z_]+$/.test(e.table) || !/^[a-z_]+$/.test(e.column)) continue;
    const where = e.idGroup ? `id = any($1::uuid[])` : `(${e.match}) = any($1::text[])`;
    try {
      const r = await query(`with u as (update public.${e.table} set ${e.column} = now() where ${where} and ${e.column} is null returning 1) select count(*)::int as n from u`, [pgArray(vals)]);
      rows += r[0]?.n ?? 0;
    } catch (err) { log(`mark ${e.table}.${e.column} failed: ${err?.message ?? err}`); }
  }
  return rows;
}

/** @param {{ query: (sql: string, params: any[]) => Promise<any[]>, storage: any, r2?: any, dry?: boolean, deadline?: number, log?: (l: string) => void, page?: number, onPick?: (it: any) => void }} opts */
export async function runCleanup({ query, storage, r2 = null, dry = true, deadline = Date.now() + 300_000, log = console.log, page = 2000, onPick = null }) {
  const now = Date.now();
  const sum = { dry, files: 0, bytes: 0, matched: 0, pages: 0, kept: {}, byRule: {}, marked: 0, errors: [], stoppedEarly: false };
  const keep = (why) => { sum.kept[why] = (sum.kept[why] ?? 0) + 1; };
  const tally = (it) => { const r = (sum.byRule[it.rule.id] ??= { files: 0, bytes: 0 }); r.files++; r.bytes += it.size; sum.files++; sum.bytes += it.size; };
  const late = () => { if (Date.now() > deadline) sum.stoppedEarly = true; return sum.stoppedEarly; };

  /** one page of matched files: owners, paid status, decision, then delete (Supabase: batches of 100; R2: 8 at a time) + mark rows */
  async function handle(items) {
    sum.pages++;
    sum.matched += items.length;
    if (!items.length) return;
    await resolveOwners(query, items);
    const paid = await everPaid(query, items.filter((i) => i.userId && (i.rule.freeDays != null || i.rule.onlyFree)).map((i) => i.userId));
    const go = [];
    for (const it of items) {
      const d = decide(it.rule, (now - it.t) / DAY, { userId: it.userId, everPaid: paid.has(it.userId) });
      if (d.del) go.push(it); else keep(d.why);
    }
    if (onPick) for (const it of go) onPick(it); // every file it deletes (or would delete, when dry)
    if (dry) { for (const it of go) tally(it); return; }
    const done = [];
    for (let i = 0; i < go.length; ) {
      if (late()) break;
      const head = go[i];
      const batch = [];
      while (i < go.length && go[i].store === head.store && go[i].bucket === head.bucket && batch.length < 100) batch.push(go[i++]);
      try {
        if (head.store === "supabase") {
          const { data, error } = await storage.storage.from(head.bucket).remove(batch.map((b) => b.name));
          if (error) throw new Error(error.message);
          const gone = new Set((data ?? []).map((d) => d.name));
          for (const b of batch) if (gone.has(b.name)) { done.push(b); tally(b); }
        } else {
          for (let k = 0; k < batch.length; k += 8) {
            await Promise.all(batch.slice(k, k + 8).map(async (b) => { await r2Delete(r2, b.name); done.push(b); tally(b); }));
          }
        }
      } catch (e) {
        sum.errors.push(`${head.store}:${head.bucket ?? "r2"}: ${String(e?.message ?? e).slice(0, 200)}`);
        if (sum.errors.length > 20) { sum.stoppedEarly = true; break; }
      }
    }
    sum.marked += await markExpired(query, done, log);
  }

  // ---- Supabase buckets: EVERY old candidate, oldest first, paged by (created_at, name) (owner 2026-12-16: files kept
  // forever, such as the owner's or paid users' reference images, sit at the front and must not stall the job)
  for (const b of bucketsToScan()) {
    const match = ruleFor({ bucket: b.bucket });
    let after = ["-infinity", ""];
    while (!late() && sum.errors.length <= 20) {
      const rows = await query(
        `select name, created_at::text as c, extract(epoch from created_at) * 1000 as t, coalesce((metadata->>'size')::bigint, 0) as size
         from storage.objects where bucket_id = $1 and created_at < now() - make_interval(days => $2::int) and name ~ any($3::text[])
           and (created_at, name) > ($4::timestamptz, $5::text)
         order by created_at, name limit $6::int`,
        [b.bucket, b.minDays, pgArray(b.patterns), after[0], after[1], page],
      );
      const items = [];
      for (const r of rows) {
        const hit = match(r.name);
        if (hit) items.push({ ...hit, store: "supabase", bucket: b.bucket, name: r.name, storedPath: r.name, t: Number(r.t), size: Number(r.size) });
      }
      await handle(items);
      if (rows.length < page) break;
      const last = rows[rows.length - 1];
      after = [last.c, last.name];
    }
  }

  // ---- R2 (Clipping): every listed page until the end or the deadline
  if (r2) {
    const minDays = Math.min(...RULES.filter((r) => r.clip).map((r) => Math.min(r.days, r.freeDays ?? r.days)));
    let next = null;
    do {
      if (late() || sum.errors.length > 20) break;
      const p = await r2List(r2, CLIP_R2_PREFIX, next);
      const items = [];
      for (const o of p.items) {
        if (now - o.lastModified.getTime() < minDays * DAY) continue;
        const hit = ruleFor({ r2Key: o.key });
        if (hit) items.push({ ...hit, store: "r2", name: o.key, storedPath: `r2:${o.key}`, t: o.lastModified.getTime(), size: o.size });
      }
      await handle(items);
      next = p.next;
    } while (next);
  }

  log(`cleanup: ${sum.matched} matched in ${sum.pages} pages, ${dry ? "would delete" : "deleted"} ${sum.files} files, ${(sum.bytes / 1e9).toFixed(2)} GB, marked ${sum.marked} rows, ${sum.errors.length} errors${sum.stoppedEarly ? " (stopped at the deadline; the next run continues)" : ""}`);
  return sum;
}
