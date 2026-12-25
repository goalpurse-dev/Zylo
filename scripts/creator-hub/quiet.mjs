// Is a worker making a video right now? (deploy-worker.mjs: a deploy stops the machine, and a video being made is lost.)
// Read-only. Queued videos count too: an awake worker takes them within seconds.
const min = 60_000;
// table, the statuses that are "being made" or about to be, the column that says since when, and after how long the
// site itself gives such a video up (older rows are dead: nothing is being made any more)
const HUB = (template) => ({ table: "hub_videos", column: "preview", busy: ["queued", "working"], since: "updated_at", dead: 10 * min, filter: `&template=eq.${template}`, optional: true });
export const QUEUES = {
  scary: [{ table: "scary_runs", column: "status", busy: ["queued", "writing", "rendering"], since: "updated_at", dead: 30 * min }, HUB("scary-stories")],
  nightmare: [{ table: "nw_jobs", column: "status", busy: ["queued_stills", "writing", "queued_final", "rendering"], since: "updated_at", dead: 30 * min }, HUB("nightmare-wheel")],
  clipping: [{ table: "clip_jobs", column: "status", busy: ["queued", "running"], since: "updated_at", dead: 30 * min }, HUB("clipping-reddit")],
};

/** The videos being made on this worker: [{ table, id, status }]. Throws when the database can't say. */
export async function beingMade(worker, { url, key, fetch: get = fetch, now = Date.now }) {
  const out = [];
  for (const q of QUEUES[worker]) {
    const since = encodeURIComponent(new Date(now() - q.dead).toISOString());
    const r = await get(`${url}/rest/v1/${q.table}?select=id,${q.column}&${q.column}=in.(${q.busy.join(",")})&${q.since}=gte.${since}${q.filter ?? ""}`,
      { headers: { apikey: key, authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
    const body = await r.json().catch(() => null);
    // the hub's table does not exist until its migration has run: then it has no previews either
    if (q.optional && r.status === 404 && body?.code === "PGRST205") continue;
    if (!r.ok || !Array.isArray(body)) throw new Error(`could not check ${q.table} for videos being made (${r.status} ${body?.code ?? ""})`);
    out.push(...body.map((row) => ({ table: q.table, id: row.id, status: row[q.column] })));
  }
  return out;
}

/** Waits until check() finds nothing. true = quiet now, false = still busy after `limit` ms. */
export async function waitUntilQuiet(check, { limit = 20 * min, every = 5_000, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), say = console.log } = {}) {
  const start = now();
  let said = -Infinity;
  for (;;) {
    const jobs = await check();
    if (!jobs.length) return true;
    if (now() - start >= limit) return false;
    if (now() - said >= min) { said = now(); say(`${jobs.length} video${jobs.length > 1 ? "s" : ""} being made or in the queue, waiting (${Math.round((now() - start) / min)} of ${limit / min} min) ...`); }
    await sleep(every);
  }
}
