// THE NIGHTMARE WHEEL WORKER (owner 2026-12-05 round 5): an on-demand Fly machine (app zyvo-nightmare-wheel), the same
// pattern as the Scary Stories worker. Woken by nightmare-wheel-api (/wake, Bearer WORKER_TOKEN); claims queued jobs
// one at a time (nw_claim):
//   step 1 (writing): spin / pick, write the script (Claude Sonnet), one still per scene + a sheet -> status review
//   step 2 (rendering): the owner's fixes (1 more writer call, only with fixes) + the final render -> status done
// Files go to the private bucket nightmare-wheel/<user>/<job>/. With nothing queued for IDLE_SEC it exits: the machine
// stops and costs nothing but its disk until the next wake.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, WORKER_TOKEN, ELEVENLABS_API_KEY (only for the
// ElevenLabs narrators), RENDER_WORKERS (Chrome pages in parallel), MACHINE_USD_PER_SEC, IDLE_SEC.
import http from 'node:http';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir, hostname } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { choose, makeStills, makeFinal } from '../make.mjs';
import { renderVideo, setNarrator } from '../render.mjs';
import { PREVIEW_SECONDS, previews } from '../../creator-hub/preview.mjs';

const IDLE_SEC = Number(process.env.IDLE_SEC ?? 90);
const USD_PER_SEC = Number(process.env.MACHINE_USD_PER_SEC ?? 0.0000248);
const WORKERS = Number(process.env.RENDER_WORKERS ?? 3);
const WORKER = process.env.FLY_MACHINE_ID ?? hostname();
const BUCKET = 'nightmare-wheel';
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const log = (...a) => console.log(new Date().toISOString(), ...a);
const update = async (id, patch) => {
  const { error } = await db.from('nw_jobs').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) log('update failed', id, error.message);
};
const upload = async (path, file, type) => {
  const { error } = await db.storage.from(BUCKET).upload(path, await readFile(file), { contentType: type, upsert: true });
  if (error) throw new Error(`UPLOAD ${path}: ${error.message}`);
  return path;
};
// (round 6, owner) Kokoro is the only story narrator for Nightmare Wheel jobs (free); whispered names stay cached ElevenLabs
const narratorOf = () => null;

// (creator hub, owner 2026-12-24) the free preview: the wheel picks (once: the full video keeps the pick) and the first 5
// seconds, the hook, are rendered with the free voice. No writer call. It runs next to a full video (one page of its own).
const hub = previews({
  db, worker: WORKER, template: 'nightmare-wheel', usdPerSec: USD_PER_SEC, log,
  async make(v, out) {
    const hidden = v.job.hidden ?? [];
    const { nightmare, savior } = await choose({ nightmare: v.job.nightmare ?? 'spin', savior: v.job.savior ?? 'spin', hidden });
    await renderVideo({ nightmare, savior, hidden, shots: [] }, out, { hookOnly: true, until: PREVIEW_SECONDS, workers: 1 });
    await rm(out.replace(/\.mp4$/, '_stems'), { recursive: true, force: true });
    await rm(out.replace(/\.mp4$/, '.timeline.json'), { force: true });
    return { saved: { pick: { nightmare, savior } }, usd: 0 };
  },
});

async function stillsStep(job) {
  const dir = join(tmpdir(), 'nw', job.id);
  await rm(dir, { recursive: true, force: true });
  setNarrator(null); // stills time the scenes with the free voice; the chosen narrator is used for the final only
  const p = job.params ?? {};
  // (round 6) real progress on the Maestro card: writing 10%, story written 25%, then each still up to 80%
  let lastPct = 5;
  const onProgress = async (stage, k, n) => {
    const pct = stage === 'writing' ? 10 : stage === 'written' ? 25 : Math.round(25 + 55 * (k / Math.max(1, n)));
    if (pct <= lastPct) return;
    lastPct = pct;
    try { await update(job.id, { progress: pct }); } catch { /* progress is cosmetic */ }
  };
  // (owner 2026-12-07) a free short names a premade story from the pool (nw_story_pool): rendered as written, no writer call
  let script = null;
  if (p.premade) {
    const { data, error } = await db.from('nw_story_pool').select('script').eq('id', p.premade).maybeSingle();
    if (error || !data?.script) log(job.id, 'premade story missing, writing instead', p.premade, error?.message ?? '');
    else script = data.script;
  }
  const r = await makeStills({ nightmare: p.nightmare, savior: p.savior, room: p.room, length: p.length, situation: p.situation, hidden: p.hidden ?? [], job: dir, onProgress, script });
  await update(job.id, { progress: 80 });
  const base = `${job.user_id}/${job.id}`;
  const stills = [];
  for (const s of r.meta.stills) stills.push({ scene: s.scene, say: s.say, path: await upload(`${base}/${s.file}`, join(dir, s.file), 'image/png') });
  const sheet = await upload(`${base}/stills/sheet.png`, join(dir, r.meta.sheet), 'image/png');
  const writer = r.meta.costs.reduce((a, c) => a + c.usd, 0);
  return {
    // (creator hub) a video that was already paid for goes straight on to the final render: nobody waits at a review
    status: p.auto === true ? 'queued_final' : 'review', progress: p.auto === true ? 80 : 100, script: r.script, stills, sheet_path: sheet,
    pick: { nightmare: r.meta.nightmare, savior: r.meta.savior, spun: r.meta.spun, room: r.meta.room },
    cost: { writer, problems: r.meta.problems, stillsSeconds: r.meta.seconds },
  };
}

async function finalStep(job) {
  const dir = join(tmpdir(), 'nw', job.id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'script.json'), JSON.stringify(job.script));
  const p = job.params ?? {};
  await writeFile(join(dir, 'job.json'), JSON.stringify({ nightmare: job.pick?.nightmare, savior: job.pick?.savior, length: p.length, situation: p.situation, costs: [{ step: 'write', usd: job.cost?.writer ?? 0, calls: 1 }] }));
  setNarrator(narratorOf(p));
  const fixes = job.fixes && Object.keys(job.fixes).length ? job.fixes : null;
  const r = await makeFinal({ job: dir, fixes, workers: WORKERS });
  const video = await upload(`${job.user_id}/${job.id}/video.mp4`, r.video, 'video/mp4');
  for (const f of await readdir(dir)) if (/_stems$/.test(f)) await rm(join(dir, f), { recursive: true, force: true });
  const fixesUsd = r.meta.costs.filter((c) => c.step === 'fixes').reduce((a, c) => a + c.usd, 0);
  return { status: 'done', progress: 100, video_path: video, duration_sec: r.meta.duration, script: JSON.parse(await readFile(join(dir, 'script.json'), 'utf8')), cost: { ...(job.cost ?? {}), fixes: fixesUsd, renderSeconds: r.meta.renderSeconds, checks: checksOf(r.meta.after), fixProblems: r.meta.fixProblems ?? null } };
}

// (round 8) the after-render check on the job row (frames counted per problem; 0 everywhere = clean)
const checksOf = (a) => (a ? { captionOverHead: a.captionOverHeadFrames, bannerOverBody: a.bannerOverBodyFrames, endCardOverlap: a.endCardTextOverlapFrames, faceHidden: a.faceHiddenFrames, backClose: a.backCloseFrames, lyingInAir: a.lyingInAirFrames, faceCovered: a.faceCoveredFrames, emptyRunsOver1_5s: a.emptyRunsOver1_5s, black: (a.blackFrames ?? []).length } : null);

async function processJob(job) {
  const t0 = Date.now();
  const step = job.status === 'writing' ? 'stills' : 'final';
  log(job.id, step, JSON.stringify(job.params));
  try {
    const patch = step === 'stills' ? await stillsStep(job) : await finalStep(job);
    const seconds = Math.round((Date.now() - t0) / 1000);
    const server = Number((seconds * USD_PER_SEC).toFixed(4));
    const cost = { ...patch.cost, [`${step}Server`]: server, [`${step}Seconds`]: seconds };
    cost.total = Number(((cost.writer ?? 0) + (cost.fixes ?? 0) + (cost.stillsServer ?? 0) + (cost.finalServer ?? 0)).toFixed(4));
    await update(job.id, { ...patch, cost });
    log(job.id, `${step} done in ${seconds} s ($${server} machine)`);
  } catch (e) {
    log(job.id, 'FAILED', e?.stack ?? e);
    await update(job.id, { status: 'failed', error: String(e?.message ?? e).slice(0, 500) });
  } finally {
    if (step === 'final') await rm(join(tmpdir(), 'nw', job.id), { recursive: true, force: true });
  }
}

let busy = false;
let lastWork = Date.now();
async function drain() {
  hub.drain().then((n) => { if (n) lastWork = Date.now(); }, (e) => log('previews failed', e?.message ?? e));
  if (busy) return;
  busy = true;
  try {
    for (;;) {
      const { data: job, error } = await db.rpc('nw_claim', { p_worker: WORKER });
      if (error) { log('claim failed', error.message); break; }
      if (!job?.id) break;
      await processJob(job);
      lastWork = Date.now();
    }
  } finally { busy = false; }
}

http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200); return res.end('ok'); }
  if (req.url === '/wake' && req.method === 'POST') {
    if (!process.env.WORKER_TOKEN || req.headers.authorization !== `Bearer ${process.env.WORKER_TOKEN}`) { res.writeHead(401); return res.end(); }
    lastWork = Date.now();
    drain();
    res.writeHead(202);
    return res.end('awake');
  }
  res.writeHead(404); res.end();
}).listen(Number(process.env.PORT ?? 8080), () => log(`nightmare-wheel worker ${WORKER} listening`));
drain();
setInterval(() => {
  if (busy) return hub.drain().catch(() => {});
  if (hub.busy()) return;
  if (Date.now() - lastWork > IDLE_SEC * 1000) { log('idle: stopping'); process.exit(0); }
  drain();
}, 10_000);
