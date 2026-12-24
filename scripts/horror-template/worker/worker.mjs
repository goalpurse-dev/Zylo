// THE SCARY STORIES WORKER (owner 2026-12-03: "go A", an on-demand Fly machine). Started by a /wake call from
// scary-api when a run is queued; takes queued runs one at a time (scary_claim), writes a fresh script (writer/write.mjs,
// Claude Sonnet 5.5), renders it (engine.mjs, free voice), uploads the MP4, saves the story for the next episode, and
// on any failure marks the run failed and refunds it in full. With nothing queued for IDLE_SEC it exits: the machine
// stops and costs nothing until the next wake.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, WORKER_TOKEN (the /wake password), plus the engine's
// SCARY_CACHE, SCARY_FONT, ZYVO_KOKORO_DIR, PYTHON, CHROME_CHANNEL=none.
import http from 'node:http';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir, hostname } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { renderStory } from '../engine.mjs';
import { writeEpisode } from '../writer/write.mjs';
import { writeOpening } from '../writer/opening.mjs';
import { PREVIEW_SECONDS, previews, turns } from '../../creator-hub/preview.mjs';
import { SCARY_SCENARIOS } from '../../../supabase/functions/_shared/director/scaryScenarios.js';

const IDLE_SEC = Number(process.env.IDLE_SEC ?? 90);
const MACHINE_USD_PER_SEC = Number(process.env.MACHINE_USD_PER_SEC ?? 0.0000248);
const WORKER = process.env.FLY_MACHINE_ID ?? hostname();
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function update(id, patch) {
  const { error } = await db.from('scary_runs').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) log('update failed', id, error.message);
}

// (creator hub, owner 2026-12-24) a free preview may be written while an episode is written; the renders take turns
const turn = turns();
const storyNoOf = (id) => 100 + (parseInt(id.replace(/-/g, '').slice(0, 6), 16) % 900);
const hub = previews({
  db, worker: WORKER, template: 'scary-stories', usdPerSec: MACHINE_USD_PER_SEC, log,
  async make(v, out) {
    const scenario = SCARY_SCENARIOS.find((s) => s.id === v.job.scenario);
    if (!scenario) throw new Error(`UNKNOWN_STORY ${v.job.scenario}`);
    const storyNo = storyNoOf(v.id);
    const r = await writeOpening({ scenario, twist: scenario.twists.find((t) => t.id === v.job.twist) ?? null, idea: v.job.idea, episodes: v.job.episodes, country: v.job.country ?? 'US', seed: parseInt(v.id.replace(/-/g, '').slice(0, 8), 16), storyNo }, { log: (m) => log(v.id, m) });
    try { await turn(() => renderStory(r.story, out, { crf: 23, until: PREVIEW_SECONDS })); } catch (e) { throw Object.assign(e, { costUsd: r.costUsd }); }
    return { saved: { opening: { ...r.opening, storyNo } }, usd: r.costUsd };
  },
});

async function processRun(run) {
  const t0 = Date.now();
  const cost = { writer: 0, server: 0 };
  try {
    const { data: series, error } = await db.from('scary_series').select('*').eq('id', run.series_id).single();
    if (error) throw new Error(`SERIES: ${error.message}`);
    const scenario = SCARY_SCENARIOS.find((s) => s.id === series.scenario);
    if (!scenario) throw new Error(`UNKNOWN_STORY ${series.scenario}`);
    const twist = scenario.twists.find((t) => t.id === series.twist) ?? null;
    // the duplicate guard: the last 40 episodes of this story type, anyone's
    const { data: recentRows } = await db.from('scary_runs').select('fingerprint, scary_series!inner(scenario)')
      .eq('scary_series.scenario', series.scenario).not('fingerprint', 'is', null).order('created_at', { ascending: false }).limit(40);
    const recent = (recentRows ?? []).map((r) => { try { return JSON.parse(r.fingerprint); } catch { return []; } });
    const earlier = Array.isArray(series.memory?.episodes) ? series.memory.episodes : [];

    // (owner 2026-12-03) the script library: an episode 1 without the user's own idea is the same pick for everyone
    // (story + twist + country). A FREE first episode reuses the saved script (no writer: ~$0.01 instead of ~$0.12);
    // any such episode written fresh is saved for the next free one.
    // (creator hub) the user already saw these first seconds: episode 1 starts with exactly them, under the same number
    const opening = run.episode === 1 && series.memory?.opening?.beats?.length ? series.memory.opening : null;
    const storyNo = series.memory?.storyNo ?? opening?.storyNo ?? storyNoOf(series.id);
    const stockKey = run.episode === 1 && !series.idea && !opening ? { scenario: series.scenario, twist: series.twist ?? 'surprise', country: series.country ?? 'US' } : null;
    let stock = null;
    if (run.free && stockKey) {
      const { data } = await db.from('scary_stock_scripts').select('*').match(stockKey).maybeSingle();
      stock = data ?? null;
    }

    log(run.id, `episode ${run.episode}/${series.episodes} of ${series.scenario}: ${stock ? 'from the script library' : 'writing'}`);
    await update(run.id, { status: 'writing', progress: 5 });
    const written = stock ? {
      story: { ...stock.script, storyNo }, memory: stock.memory ?? {}, costUsd: 0, usage: null, calls: 0, notes: ['script library'], wishes: [],
      fingerprint: (() => { try { return JSON.parse(stock.fingerprint ?? '[]'); } catch { return []; } })(),
    } : await writeEpisode({
      scenario, twist, idea: series.idea, episode: run.episode, episodes: series.episodes, title: series.title || scenario.title,
      memory: earlier, recent, seed: parseInt(run.id.replace(/-/g, '').slice(0, 8), 16),
      // (owner 2026-12-03) US by default; the series' number on the STORY #nnn counter stays the same across its episodes
      country: series.country ?? 'US', storyNo, opening,
    }, { log: (m) => log(run.id, m) });
    if (stock) await db.from('scary_stock_scripts').update({ uses: (stock.uses ?? 0) + 1 }).match(stockKey);
    else if (stockKey) {
      const { error: stockErr } = await db.from('scary_stock_scripts').upsert({ ...stockKey, script: written.story, memory: written.memory, fingerprint: JSON.stringify(written.fingerprint), source_run: run.id }, { onConflict: 'scenario,twist,country', ignoreDuplicates: true });
      if (stockErr) log(run.id, 'script library save failed', stockErr.message);
    }
    cost.writer = written.costUsd;
    const story = { ...written.story, part: run.episode, parts: series.episodes };
    await update(run.id, { status: 'rendering', progress: 20, script: story, fingerprint: JSON.stringify(written.fingerprint), cost: { ...cost, writerUsage: written.usage, writerCalls: written.calls, notes: written.notes } });
    if (written.wishes.length) {
      await db.from('scary_action_wishes').insert(written.wishes.map((w) => ({ run_id: run.id, scenario: series.scenario, wanted: w.wanted, used: w.used, why: w.why })));
    }

    const out = join(tmpdir(), `${run.id}.mp4`);
    let last = 0;
    const { duration } = await turn(() => renderStory(story, out, {
      crf: 23,
      // (owner 2026-12-04) the free episode carries the "Made with tryzyvo.com" badge; paid episodes stay clean.
      // Switched on with the Fly secret SCARY_FREE_WATERMARK=on (after the owner approved the still).
      watermark: Boolean(run.free) && process.env.SCARY_FREE_WATERMARK === 'on',
      onProgress: (p) => { const pct = 20 + Math.round(p * 75); if (pct - last >= 5) { last = pct; update(run.id, { progress: pct }); } },
    }));
    const path = `${run.user_id}/${run.series_id}/episode-${run.episode}-${run.id.slice(0, 8)}.mp4`;
    const { error: upErr } = await db.storage.from('scary-stories').upload(path, await readFile(out), { contentType: 'video/mp4', upsert: true });
    await rm(out, { force: true });
    if (upErr) throw new Error(`UPLOAD: ${upErr.message}`);

    // the story so far, for the next episode (nothing re-watches the video)
    const memory = { ...(opening || series.memory?.storyNo ? { storyNo } : {}), episodes: [...earlier.filter((e) => e.episode !== run.episode), { episode: run.episode, ...written.memory }] };
    await db.from('scary_series').update({ memory, title: written.story.title, updated_at: new Date().toISOString() }).eq('id', series.id);
    cost.server = Number((((Date.now() - t0) / 1000) * MACHINE_USD_PER_SEC).toFixed(4));
    const total = Number((cost.writer + cost.server + 0.003).toFixed(4));
    await update(run.id, { status: 'done', progress: 100, video_path: path, duration_sec: duration, cost: { ...cost, storage: 0.003, total, writerUsage: written.usage, writerCalls: written.calls, seconds: Math.round((Date.now() - t0) / 1000) }, cost_usd: total, finished_at: new Date().toISOString() });
    log(run.id, `done in ${Math.round((Date.now() - t0) / 1000)} s, $${total}`);
  } catch (e) {
    log(run.id, 'FAILED', e?.message ?? e);
    cost.server = Number((((Date.now() - t0) / 1000) * MACHINE_USD_PER_SEC).toFixed(4));
    await update(run.id, { status: 'failed', error: String(e?.message ?? e).slice(0, 500), cost, cost_usd: cost.writer + cost.server });
    const { error } = await db.rpc('scary_refund', { p_run: run.id });
    if (error) log(run.id, 'REFUND FAILED, refund by hand:', error.message);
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
      const { data: run, error } = await db.rpc('scary_claim', { p_worker: WORKER });
      if (error) { log('claim failed', error.message); break; }
      if (!run?.id) break;
      await processRun(run);
      lastWork = Date.now();
    }
  } finally {
    busy = false;
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200); return res.end('ok'); }
  if (req.url === '/wake' && req.method === 'POST') {
    if (req.headers.authorization !== `Bearer ${process.env.WORKER_TOKEN}`) { res.writeHead(401); return res.end(); }
    lastWork = Date.now();
    drain();
    res.writeHead(202);
    return res.end('awake');
  }
  res.writeHead(404);
  res.end();
});
server.listen(Number(process.env.PORT ?? 8080), () => log(`worker ${WORKER} listening`));
drain();
// poll a little while awake (a run queued while we work), then stop the machine
setInterval(() => {
  if (busy) return hub.drain().catch(() => {});
  if (hub.busy()) return;
  if (Date.now() - lastWork > IDLE_SEC * 1000) { log('idle: stopping'); process.exit(0); }
  drain();
}, 10_000);
