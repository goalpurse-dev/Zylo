// Scan reference videos on this computer with the SAME modules the scan machine runs (render-worker/src/scan).
// The ffmpeg half is free; the transcript (ElevenLabs Scribe) and the vision read (Claude) are PAID: ask first.
//   node scripts/reference/scanLocal.mjs <outDir> <name>=<video> [<name>=<video> ...] [--free]
// Writes <outDir>/<name>/breakdown.json, the contact sheet, the keyframes, and the Director notes it would plan with.
import fs from "node:fs";
import path from "node:path";
import { ffScan } from "../../render-worker/src/scan/ffscan.mjs";
import { analyze, buildBreakdown } from "../../render-worker/src/scan/analyze.mjs";
import { cardSummary, defaultCopy, directorNotes, engineSettings, townNote } from "../../supabase/functions/_shared/reference/breakdown.js";

const env = Object.fromEntries(fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const args = process.argv.slice(2);
const free = args.includes("--free");
const out = args[0];
const jobs = args.slice(1).filter((a) => a.includes("=")).map((a) => a.split("="));
let total = 0;
for (const [name, file] of jobs) {
  const dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  const ff = await ffScan(file, dir);
  const breakdown = free
    ? buildBreakdown({ ff, transcript: null, vision: null, costs: [] })
    : await analyze(ff, { elevenKey: env.ELEVENLABS_KEY, openaiKey: env.OPENAI_API_KEY, anthropicKey: env.ANTHROPIC_API_KEY });
  total += breakdown.cost.usd;
  const copy = defaultCopy();
  fs.writeFileSync(path.join(dir, "breakdown.json"), JSON.stringify(breakdown, null, 1));
  fs.writeFileSync(path.join(dir, "director.json"), JSON.stringify({ card: cardSummary(breakdown), notes: directorNotes(breakdown, copy), town: engineSettings("town", breakdown, copy), townNote: townNote(breakdown, copy), cutaway: engineSettings("cutaway", breakdown, copy) }, null, 1));
  console.log(`${name}: ${breakdown.stats.shots} shots, ${breakdown.stats.seconds}s, avg ${breakdown.stats.avgShot}s, ${breakdown.stats.wordsPerSec} w/s · $${breakdown.cost.usd} · ${Math.round((Date.now() - t0) / 1000)}s`);
}
console.log(`total paid: $${total.toFixed(4)}`);
