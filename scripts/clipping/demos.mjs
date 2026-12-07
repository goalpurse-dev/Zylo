// Clipping Studio DEMO PROJECTS (owner 2026-12-07, round 3): ready-made folders that open in the editor for free, so a
// new user can try the editor before uploading anything. ONLY Clipping results (no other Zyvo products).
//   STORIES  a Reddit Story and a Document Story, rendered by the real templates (Kokoro voice, our own three.js
//            gameplay loops, scripts/clipping/loops/), WITHOUT burnt-in captions: the editor adds the big captions and
//            the hook, so the user can restyle them. Words from faster-whisper on the render.
//   STREAMS  Find best moments / Cutout / Split demos: hidden until the owner gives real stream footage (STREAMS = []).
// Writes public/clipping/demos/<id>/{clip-1.mp4, src-1.mp4, thumb-1.jpg} + public/clipping/demos/demos.json, and the
// template card pictures public/clipping/posters/<template>.jpg (the best frame of each render).
// PAID: one Claude Haiku call per demo for the title + virality scores (about $0.0005 each). Everything else is free.
//   node scripts/clipping/demos.mjs            (all)       node scripts/clipping/demos.mjs reddit   (one)
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderJob } from "./job.mjs";
import { FFMPEG, probe, py, run } from "./render.mjs";
import { renderSpec } from "./spec.mjs";
import { rankCandidates } from "./moments.mjs";
import { cleanSpec, defaultSpec } from "../../supabase/functions/_shared/clipping/spec.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const env = Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const OUT = join(root, "public/clipping/demos"), POSTERS = join(root, "public/clipping/posters");
const WORK = join(root, "artifacts/clipping/demos-work");

export const STREAMS = []; // real stream footage from the owner goes here (then: find best moments, cutout, split demos)
export const STORIES = [
  {
    id: "reddit", template: "clipping-reddit", gameplay: "blocky-parkour", voice: "am_adam",
    title: "Reddit Story: the haunted kitchen",
    hook: "My roommate thinks our kitchen is haunted. It's me.",
    clipTitle: "I faked a ghost to stop my roommate stealing my food",
    text: `Am I wrong for letting my roommate believe our kitchen is haunted for six months?
My roommate Jake eats my food. Every single night. I labeled it. I hid it. I bought a mini fridge with a lock, and he picked the lock.
So I got creative. I hid a tiny speaker inside the kitchen vent. Every time the fridge opened after midnight, it whispered his full name. Very slowly.
The first week he laughed it off. The second week he started sleeping with the lights on. By month three he was leaving sticky notes on the fridge that said sorry.
He has not touched my food since March. But last night he told me he is moving out, because he can't live with a ghost that knows his middle name.
Now our friends say I went too far, and my rent is about to double. So, am I wrong?`,
  },
  {
    id: "document", template: "clipping-document", gameplay: "kinetic-sand-cutting", voice: "bm_george",
    title: "Document Story: the man who sold the Eiffel Tower",
    hook: "This man sold the Eiffel Tower. Then he came back for more.",
    clipTitle: "The con man who sold the Eiffel Tower",
    text: `The man who sold the Eiffel Tower
In 1925, a Paris newspaper wrote that the Eiffel Tower was getting very expensive to repair. One con man read that article and saw an opportunity.
Victor Lustig printed fake government letterhead and invited six scrap metal dealers to a secret meeting at a fancy hotel. He told them the city was quietly selling the tower for scrap, and that it had to stay secret to avoid a public outcry.
One dealer, André Poisson, wanted the deal badly. Lustig even hinted that he expected a bribe, because a real official would. That is what convinced him.
Poisson paid. Lustig left for Vienna with a suitcase full of cash.
And here is the wild part. Poisson was so embarrassed that he never went to the police. So Lustig came back to Paris and tried to sell the tower all over again.`,
  },
];

const pick = process.argv[2];
let usd = 0;
const list = [];
for (const d of STORIES) {
  const old = existsSync(join(OUT, "demos.json")) ? JSON.parse(await readFile(join(OUT, "demos.json"), "utf8")).find((x) => x.id === `demo-${d.id}`) : null;
  if (pick && pick !== d.id) { if (old) list.push(old); continue; }
  const work = join(WORK, d.id), dir = join(OUT, d.id);
  await rm(work, { recursive: true, force: true }); await rm(dir, { recursive: true, force: true });
  await mkdir(work, { recursive: true }); await mkdir(dir, { recursive: true });
  // 1. the story video, no captions (the editor adds them)
  console.log(`${d.id}: rendering the story…`);
  const story = join(work, "story.mp4");
  const options = { length: 60, captionStyle: "yellow", captions: false, gameplay: d.gameplay, voice: d.voice, gameVolume: 0 };
  await renderJob({ job: { template: d.template, options, story: { text: d.text }, watermark: false, seconds: 60 }, work: join(work, "render"), out: story, onStep: () => {} });
  const sp = await probe(story);
  // 2. its words (faster-whisper small, free)
  const wf = join(work, "words.json");
  await py("transcribe.py", [story, wf, "small"]);
  const tr = JSON.parse(await readFile(wf, "utf8"));
  // 3. title, why and virality scores: one Haiku call on the whole story
  const text = tr.words.map((w) => w.w).join(" ");
  const ranked = await rankCandidates({ candidates: [{ start: 0, end: sp.duration, text, loud: null, heat: 1 }], pick: 1, minLen: 15, maxLen: 90, apiKey: env.ANTHROPIC_API_KEY });
  usd += ranked.usd ?? 0;
  const c = ranked.clips[0];
  // 4. the editor spec: the whole story, big captions in the gameplay half, the hook card up front
  const base = defaultSpec({ source: sp, keep: [{ s: 0, e: sp.duration }], words: tr.words, layout: "fill", track: false, language: tr.language, title: d.clipTitle });
  const spec = cleanSpec({ ...base, captions: { ...base.captions, style: "yellow", size: 1.35, position: "bottom", keywords: [] }, hook: { on: true, text: d.hook, seconds: 2.6, voice: null } }, { source: sp, words: tr.words, watermark: false });
  const clipOut = join(work, "clip.mp4");
  const r = await renderSpec({ spec, sourceFile: story, work: join(work, "spec"), out: clipOut });
  // 5. site copies: the clip 540x960, the source (the editor reads it) and a thumbnail
  await run(FFMPEG, ["-v", "error", "-y", "-i", clipOut, "-vf", "scale=540:960", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", join(dir, "clip-1.mp4")]);
  await run(FFMPEG, ["-v", "error", "-y", "-i", story, "-vf", "scale=720:1280", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", join(dir, "src-1.mp4")]);
  await run(FFMPEG, ["-v", "error", "-y", "-ss", "4", "-i", clipOut, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", join(dir, "thumb-1.jpg")]);
  // the template card picture: a frame from the middle of the render (card / page on top, gameplay below)
  await mkdir(POSTERS, { recursive: true });
  await run(FFMPEG, ["-v", "error", "-y", "-ss", "9", "-i", story, "-frames:v", "1", "-vf", "scale=300:-2,crop=300:300:0:(ih-300)/2", "-q:v", "3", join(POSTERS, `${d.template.replace("clipping-", "")}-story.jpg`)]);
  const url = (f) => `/clipping/demos/${d.id}/${f}`;
  const clip = { id: "c1", rank: 1, title: d.clipTitle, why: c.why, score: c.score, scores: c.scores, seconds: r.seconds, language: tr.language, layout: "fill", spec: { ...spec, source: { width: 720, height: 1280, duration: sp.duration } }, trackPoints: null, video_url: url("clip-1.mp4"), thumb_url: url("thumb-1.jpg"), source_url: url("src-1.mp4") };
  list.push({ id: `demo-${d.id}`, demo: true, template: d.template, status: "done", progress: 100, params: { prompt: null, seconds: sp.duration, source: { name: d.title } }, result: { title: d.title, duration: sp.duration, clips: [clip] } });
  console.log(`${d.id}: ${Math.round(sp.duration)} s, score ${c.score} · "${d.clipTitle}" · why: ${c.why}`);
}
await writeFile(join(OUT, "demos.json"), JSON.stringify(list, null, 1));
console.log(`done · Haiku spent $${usd.toFixed(4)}`);
