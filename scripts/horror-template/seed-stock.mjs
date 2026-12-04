// Seeds the Scary Stories script library (scary_stock_scripts) with the look-2 scripts we already wrote and checked
// (owner 2026-12-03): each premade episode 1 becomes the library script for its story with "Surprise me" in the US, so
// the first free episodes of those picks cost only the render. Free: no writer call. Prints SQL; run it with
//   node scripts/horror-template/seed-stock.mjs > seed.sql && npx supabase db query --linked --yes -f seed.sql
// A pick that already has a library script is left alone.
import { readFileSync } from 'node:fs';

const FILES = [
  'artifacts/horror-template/look2/window-witness-1.json',
  'artifacts/horror-template/look2/doorbell-cam-1.json',
  'artifacts/horror-template/look2/baby-monitor-1.json',
  'artifacts/horror-template/look2/back-seat-1.json',
  'artifacts/horror-template/look2/last-train-1.json',
  'artifacts/horror-template/look2/night-shift-1.json',
  'artifacts/horror-template/look2/grandmas-rules-1.json',
  'artifacts/horror-template/writer-voicemail-v3.json',
];
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const rows = FILES.map((f) => {
  const { story, memory } = JSON.parse(readFileSync(f, 'utf8'));
  if (!story?.scenario || !Array.isArray(story.beats)) throw new Error(`${f}: not a writer script`);
  return `(${q(story.scenario)}, 'surprise', ${q(story.country ?? 'US')}, ${q(JSON.stringify(story))}::jsonb, ${q(JSON.stringify(memory ?? {}))}::jsonb)`;
});
console.log(`INSERT INTO public.scary_stock_scripts (scenario, twist, country, script, memory) VALUES\n${rows.join(',\n')}\nON CONFLICT (scenario, twist, country) DO NOTHING;`);
