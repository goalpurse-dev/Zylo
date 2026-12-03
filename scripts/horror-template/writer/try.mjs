// One writer call on the laptop (counts toward the owner's 5 test scripts): prints the cost, the checks and saves the
// script.   node scripts/horror-template/writer/try.mjs <story id> <episode> <episodes> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { writeEpisode } from './write.mjs';
import { SCARY_SCENARIOS } from '../../../supabase/functions/_shared/director/scaryScenarios.js';

const here = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(readFileSync(resolve(here, '../../../.env.local'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, '')]; }));
const [id = 'doorbell-cam', ep = '1', eps = '3', out] = process.argv.slice(2);
const scenario = SCARY_SCENARIOS.find((s) => s.id === id);
const t0 = Date.now();
const r = await writeEpisode({ scenario, twist: null, idea: null, episode: Number(ep), episodes: Number(eps), title: scenario.title, memory: [], recent: [], country: process.env.COUNTRY ?? 'US', storyNo: 15,
  // REWRITE=<writer json> fixes that script instead of writing a new one
  rewrite: process.env.REWRITE ? { story: JSON.parse(readFileSync(process.env.REWRITE, 'utf8')).story, asks: ['Tell it as "you" (the viewer is the victim), never "I".', 'Give every beat "where", every villain change of area a "move", and mark the opening hook "flash": true.'] } : null,
  seed: Date.now() & 0xffffffff },
  { client: new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }), log: (m) => console.log(m) });
console.log(JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), costUsd: r.costUsd, usage: r.usage, calls: r.calls, words: r.words, beats: r.story.beats.length, problems: r.problems, notes: r.notes, wishes: r.wishes, variety: r.variety }, null, 1));
writeFileSync(out ?? join(here, `../../../artifacts/horror-template/writer-${id}-${ep}.json`), JSON.stringify({ story: r.story, memory: r.memory }, null, 1));
