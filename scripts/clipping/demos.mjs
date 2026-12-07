// Clipping Studio DEMO PROJECTS (owner 2026-12-07): ready-made folders of clips that open in the editor for free, so a new
// user can try the editor before uploading anything. Runs the real clip finder on the laptop on our OWN videos and writes
//   public/clipping/demos/<id>/{clip-N.mp4, thumb-N.jpg, src-N.mp4}  +  public/clipping/demos/demos.json
// PAID: one Claude Haiku ranking per demo (about $0.0004 each). Whisper, rendering: free (laptop).
//   node scripts/clipping/demos.mjs            (all)       node scripts/clipping/demos.mjs milo   (one)
// PLACEHOLDERS: swap DEMOS' sources for real stream footage when the owner's test clips are in (same command).
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findClips } from "./finder.mjs";
import { FFMPEG, run } from "./render.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const env = Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const OUT = join(root, "public/clipping/demos");
const WORK = join(root, "artifacts/clipping/demos-work");

export const DEMOS = [
  { id: "milo", title: "In This Town: Milo's laugh", file: "public/in-this-town/stories/milo.mp4", prompt: "the funniest moments", length: "15-30", count: 2 },
  { id: "plane", title: "In This Town: the plane rule", file: "public/in-this-town/stories/plane.mp4", prompt: "the most surprising twist", length: "15-30", count: 2 },
  { id: "landfill", title: "How a landfill really works", file: "public/cutaway-explainer/demo-landfill-clean.mp4", prompt: "the most interesting facts", length: "15-30", count: 2 },
];

const pick = process.argv[2];
const list = existsSync(join(OUT, "demos.json")) ? JSON.parse(await readFile(join(OUT, "demos.json"), "utf8")) : [];
let usd = 0;
for (const d of DEMOS.filter((x) => !pick || x.id === pick)) {
  const work = join(WORK, d.id), dir = join(OUT, d.id);
  await rm(work, { recursive: true, force: true }); await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  console.log(`${d.id}: finding clips…`);
  const r = await findClips({ source: { file: join(root, d.file) }, prompt: d.prompt, lengthPick: d.length, count: d.count, work, anthropicKey: env.ANTHROPIC_API_KEY });
  usd += r.usd ?? 0;
  const clips = [];
  for (const [i, c] of r.clips.entries()) {
    const n = i + 1, url = (f) => `/clipping/demos/${d.id}/${f}`;
    // smaller copies for the site: the clip at 540x960, the source segment as is (the editor reads it)
    await run(FFMPEG, ["-v", "error", "-y", "-i", c.files.video, "-vf", "scale=540:960", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", join(dir, `clip-${n}.mp4`)]);
    await run(FFMPEG, ["-v", "error", "-y", "-i", c.files.source, "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", join(dir, `src-${n}.mp4`)]);
    await copyFile(c.files.thumb, join(dir, `thumb-${n}.jpg`));
    clips.push({ id: `c${n}`, rank: c.rank, title: c.title, why: c.why, score: c.score, scores: c.scores, seconds: c.seconds, language: c.language, spec: { ...c.spec, watermark: false }, trackPoints: c.trackPoints ?? null, video_url: url(`clip-${n}.mp4`), thumb_url: url(`thumb-${n}.jpg`), source_url: url(`src-${n}.mp4`) });
  }
  const entry = { id: `demo-${d.id}`, demo: true, status: "done", progress: 100, params: { prompt: d.prompt, seconds: r.duration, source: { name: d.title } }, result: { title: d.title, duration: r.duration, clips } };
  const at = list.findIndex((x) => x.id === entry.id);
  if (at >= 0) list[at] = entry; else list.push(entry);
  console.log(`${d.id}: ${clips.length} clips (${clips.map((c) => c.score).join(", ")})`);
}
list.sort((a, b) => DEMOS.findIndex((d) => `demo-${d.id}` === a.id) - DEMOS.findIndex((d) => `demo-${d.id}` === b.id));
await writeFile(join(OUT, "demos.json"), JSON.stringify(list, null, 1));
console.log(`done · Haiku spent $${usd.toFixed(4)}`);
