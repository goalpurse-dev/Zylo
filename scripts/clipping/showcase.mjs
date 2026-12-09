// CLIPPING SHOWCASE RENDERS (owner 2026-12-09, round 7): makes every example video in the registry
// (supabase/functions/_shared/clipping/showcase.js) with the real templates, exactly what a user gets, and writes the
// site's demo projects. FREE except: a "write" entry's story is written once by Claude Haiku (about $0.0005, then kept
// in scripts/clipping/showcase-written.json) and one Haiku call scores each demo project (about $0.0005).
//   node scripts/clipping/showcase.mjs            (all)      node scripts/clipping/showcase.mjs doc-emu-war   (one)
//   node scripts/clipping/showcase.mjs --upload   (put the files in the public bucket clipping-showcase, no render)
// Writes public/clipping/showcase/<id>/{full.mp4, web.mp4, preview.mp4, poster.webp, source.mp4} and
// public/clipping/showcase/demos.json (the free demo projects: each opens in the editor).
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderJob } from "./job.mjs";
import { FFMPEG, probe, run } from "./render.mjs";
import { rankCandidates } from "./moments.mjs";
import { storyEditorClip } from "./storyEditor.mjs";
import { SHOWCASE, SHOWCASE_BUCKET, SHOWCASE_DIR, SHOWCASE_STORAGE, SHOWCASE_UPLOAD, showcaseFiles } from "../../supabase/functions/_shared/clipping/showcase.js";
import { readWrite, writeRequest } from "../../supabase/functions/_shared/clipping/redditWrite.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const env = Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const PUB = join(root, "public");
const WORK = join(root, "artifacts/clipping/showcase-work");
const WRITTEN = join(root, "scripts/clipping/showcase-written.json");
const LENGTH = 60;

const UPLOAD = process.argv.includes("--upload");
const pick = process.argv.slice(2).find((a) => !a.startsWith("--"));

// --upload: put the laptop copies in the PUBLIC bucket clipping-showcase (made here if missing) and stop; no render.
//   node scripts/clipping/showcase.mjs --upload            (all)    node scripts/clipping/showcase.mjs doc-emu-war --upload
// The live site reads only the bucket (the files are git-ignored). Free (storage). Needs SUPABASE_SERVICE_ROLE_KEY in .env.local.
if (UPLOAD) {
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { error: be } = await db.storage.createBucket(SHOWCASE_BUCKET, { public: true, fileSizeLimit: "50MB", allowedMimeTypes: ["video/mp4", "image/webp"] });
  if (be && !/exist/i.test(be.message)) throw new Error(`bucket: ${be.message}`);
  let n = 0, bytes = 0;
  for (const s of SHOWCASE.filter((x) => !pick || x.id === pick)) {
    for (const [name, type] of SHOWCASE_UPLOAD) {
      const file = join(PUB, SHOWCASE_DIR, s.id, name);
      if (!existsSync(file)) { console.log(`missing ${s.id}/${name}: render it first (node scripts/clipping/showcase.mjs ${s.id})`); continue; }
      const body = readFileSync(file);
      const { error } = await db.storage.from(SHOWCASE_BUCKET).upload(`${s.id}/${name}`, body, { upsert: true, contentType: type, cacheControl: "3600" });
      if (error) { console.log(`upload failed ${s.id}/${name}: ${error.message}`); continue; }
      n++; bytes += body.length;
    }
  }
  console.log(`uploaded ${n} files (${(bytes / 1e6).toFixed(1)} MB) to ${SHOWCASE_STORAGE}`);
  process.exit(0);
}

const written = existsSync(WRITTEN) ? JSON.parse(await readFile(WRITTEN, "utf8")) : {};
const demosFile = join(PUB, "clipping/showcase/demos.json");
const oldDemos = existsSync(demosFile) ? JSON.parse(await readFile(demosFile, "utf8")) : [];
let usd = 0;
const list = [];

/** the story text (title on the first line): typed in the registry, or written once by Haiku and kept */
async function storyOf(s) {
  if (s.recipe.text) return s.recipe.text;
  if (written[s.id]?.text) return written[s.id].text;
  const { mode, idea } = s.recipe.write;
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const r = readWrite(await new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }).messages.create(writeRequest(idea, mode, LENGTH)), mode);
  usd += r.usd;
  const text = [r.title, ...(mode === "ask" ? r.answers : [r.body])].join("\n");
  written[s.id] = { text, usd: r.usd, at: new Date().toISOString() };
  await writeFile(WRITTEN, JSON.stringify(written, null, 1));
  console.log(`${s.id}: Haiku wrote "${r.title}" ($${r.usd})`);
  return text;
}

for (const s of [...SHOWCASE].sort((a, b) => a.sort - b.sort)) {
  if (pick && pick !== s.id) { const old = oldDemos.find((x) => x.id === `demo-${s.id}`); if (old) list.push(old); continue; }
  const f = showcaseFiles(s.id, SHOWCASE_DIR); // the laptop paths (demos.json keeps them; the site re-points them)
  const at = (p) => join(PUB, p);
  const dir = dirname(at(f.full)), work = join(WORK, s.id);
  await rm(work, { recursive: true, force: true }); await mkdir(work, { recursive: true }); await mkdir(dir, { recursive: true });
  const text = await storyOf(s);
  // 1. the finished video (1080x1920, captions burnt in, as a user gets it) + the caption-free editor copy, one pass
  const options = { length: LENGTH, captionStyle: "pop", captions: true, gameVolume: 0, cleanLanguage: true, ...s.recipe.options };
  const t0 = Date.now();
  console.log(`${s.id}: rendering…`);
  const editorOut = join(work, "editor-source.mp4");
  const r = await renderJob({ job: { template: s.template, options, story: { text }, watermark: false, seconds: LENGTH, editorOut }, work: join(work, "render"), out: at(f.full), onStep: () => {} });
  console.log(`${s.id}: rendered in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const dur = (await probe(at(f.full))).duration;
  const posterAt = Math.max(0.6, (r.cardEnd || 2) - 0.6);
  // 2. the light copies
  // (gameplay is busy, so a plain crf gives 15 MB a minute: every copy has a bitrate cap; the popup is 260 px wide, so
  // the web copy is 540x960. full.mp4 (~80 MB) stays on the laptop: public mp4s are git-excluded, never add -f it)
  const x264 = (crf, max) => ["-c:v", "libx264", "-preset", "medium", "-crf", String(crf), "-maxrate", max, "-bufsize", max.replace(/k$/, "") * 2 + "k", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
  await run(FFMPEG, ["-v", "error", "-y", "-i", at(f.full), "-vf", "scale=540:960", ...x264(28, "900k"), "-c:a", "aac", "-b:a", "80k", at(f.web)]);
  await run(FFMPEG, ["-v", "error", "-y", "-i", at(f.full), "-t", "12", "-vf", "scale=432:768,fps=24", ...x264(30, "450k"), "-an", at(f.preview)]);
  await run(FFMPEG, ["-v", "error", "-y", "-ss", posterAt.toFixed(2), "-i", at(f.full), "-frames:v", "1", "-vf", "scale=540:960", "-c:v", "libwebp", "-quality", "72", at(f.poster)]);
  await run(FFMPEG, ["-v", "error", "-y", "-i", editorOut, ...x264(28, "1000k"), "-c:a", "aac", "-b:a", "80k", at(f.source)]);
  // 3. the demo project: the editor clip (like a user's own story render) + a Haiku score for the folder card
  const clip = storyEditorClip({ result: r, title: text.split("\n")[0], watermark: false });
  const spoken = (r.editor?.words ?? []).map((w) => w.w).join(" ");
  let score = null;
  try {
    const ranked = await rankCandidates({ candidates: [{ start: 0, end: dur, text: spoken, loud: null, heat: 1 }], pick: 1, minLen: 15, maxLen: 600, apiKey: env.ANTHROPIC_API_KEY });
    usd += ranked.usd ?? 0;
    score = ranked.clips?.[0] ?? null;
  } catch (e) { console.log(`${s.id}: no score (${e.message})`); }
  list.push({
    id: `demo-${s.id}`, demo: true, showcase: s.id, template: s.template, status: "done", progress: 100,
    params: { prompt: null, seconds: dur, source: { name: s.title } },
    result: { title: s.title, duration: dur, clips: [{ ...clip, why: score?.why ?? null, score: score?.score ?? null, scores: score?.scores ?? null, video_url: f.web, thumb_url: f.poster, source_url: f.source }] },
  });
  console.log(`${s.id}: ${dur.toFixed(1)} s · score ${score?.score ?? "-"} · ${text.split("\n")[0]}`);
}
await writeFile(demosFile, JSON.stringify(list, null, 1));
console.log(`done · ${list.length} demos · Claude spent $${usd.toFixed(4)}`);
