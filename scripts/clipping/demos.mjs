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
    // v2 (owner 2026-12-08): the new Reddit Story style, Ask Reddit mode: full-screen first-person parkour, the post
    // card while the question is read, then pop captions with a big "1." / "2." / "3." before each answer
    // round 6 (owner 2026-12-09): the new modern start card (our avatar, blue tick, glossy awards)
    id: "reddit", template: "clipping-reddit", gameplay: "first-person-parkour", voice: "am_adam", mode: "ask", cardStyle: "modern", avatar: "a03", username: "quietlyjudging",
    title: "Ask Reddit: instantly lost respect",
    clipTitle: "The smallest thing that made you lose all respect",
    text: `What's the smallest thing someone did that made you instantly lose respect for them?
My boss took credit for my project in front of the whole company. He talked about it for ten minutes like it was his own baby. Then the CEO asked him one simple question about how it actually worked, and he slowly turned around and stared at me. I just smiled, leaned back in my chair, and said, go ahead, tell them.
A guy on a first date snapped his fingers at the waiter all night long. He sent his steak back twice and called her sweetheart every single time she came over. When the bill finally came, he asked if we could split it. I left the waiter a fifty percent tip, put on my coat, and left him the rest.
My roommate ate my leftovers, then wrote my name on the empty container and put it back in the fridge, like I would think I did it myself. When I asked him about it, he told me I must be sleep eating. He moved out a month later. I did not help him pack.`,
  },
  {
    // round 6 (owner 2026-12-09): the "Classic post" start card, Story mode (an AITA post: the title says AITA, the
    // voice says "Am I the jerk"), first-person parkour
    id: "reddit-classic", template: "clipping-reddit", gameplay: "first-person-parkour", voice: "af_heart", mode: "story", cardStyle: "classic", username: "eggs_are_mine", noPoster: true,
    title: "Reddit Story: the labelled eggs",
    clipTitle: "My roommate labels every single egg",
    text: `AITA for eating one of my roommate's labelled eggs?
I came home from a long shift and wanted scrambled eggs. I opened the fridge and every single egg had a tiny label on it. Every one said MARCUS. Except one. That one said DEREK, with a little smiley face. I'm Derek.
So I ate my egg. Then I ate one of his, because I was starving and he owes me twenty dollars anyway.
The next morning there was a note on the fridge. It was an invoice. One egg, two dollars, plus a five dollar late fee for not asking first. TBH I laughed so hard I almost dropped my coffee.
So I paid him. In eggs. I bought a carton, labelled every single one DEREK, and put them right next to his. Now we have a fridge that looks like a tiny election, and neither of us will eat the other one's eggs.`,
  },
  {
    id: "document", template: "clipping-document", gameplay: "ball-drop", voice: "bm_george",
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
  const v2 = d.template === "clipping-reddit";
  const options = { length: 60, captionStyle: v2 ? "pop" : "yellow", captions: false, gameplay: d.gameplay, voice: d.voice, gameVolume: 0, ...(v2 ? { redditMode: d.mode ?? "story", cardStyle: d.cardStyle ?? "modern", avatar: d.avatar ?? "random", username: d.username ?? "", cleanLanguage: true } : {}) };
  const t0 = Date.now();
  const made = await renderJob({ job: { template: d.template, options, story: { text: d.text }, watermark: false, seconds: 60 }, work: join(work, "render"), out: story, onStep: () => {} });
  console.log(`${d.id}: story rendered in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  // v2: the real template output (captions burned in, exactly what a user gets) is the demo clip itself
  const full = join(work, "clip.mp4");
  if (v2) await renderJob({ job: { template: d.template, options: { ...options, captions: true }, story: { text: d.text }, watermark: false, seconds: 60 }, work: join(work, "render-full"), out: full, onStep: () => {} });
  const sp = await probe(story);
  // 2. its words (faster-whisper small, free)
  const wf = join(work, "words.json");
  await py("transcribe.py", [story, wf, "small"]);
  const tr = JSON.parse(await readFile(wf, "utf8"));
  // 3. title, why and virality scores: one Haiku call on the whole story
  const text = tr.words.map((w) => w.w).join(" ");
  // (Haiku picks the scores; the title is ours)
  const ranked = await rankCandidates({ candidates: [{ start: 0, end: sp.duration, text, loud: null, heat: 1 }], pick: 1, minLen: 15, maxLen: 90, apiKey: env.ANTHROPIC_API_KEY });
  usd += ranked.usd ?? 0;
  const c = ranked.clips[0];
  // 4. the editor spec: the whole story, big captions in the gameplay half, the hook card up front
  // v2: no captions while the card shows (the words after it only), pop captions in the middle, the numbers as texts
  const words = v2 ? tr.words.filter((w) => w.s >= made.cardEnd - 0.05) : tr.words;
  const base = defaultSpec({ source: sp, keep: [{ s: 0, e: sp.duration }], words, layout: "fill", track: false, language: tr.language, title: d.clipTitle });
  const spec = v2
    ? cleanSpec({ ...base, captions: { ...base.captions, style: "pop", size: 1, position: "middle", keywords: [] }, hook: { on: false, text: "", seconds: 2.6, voice: null }, texts: (made.marks ?? []).map((m) => ({ text: m.text, s: m.s, e: m.e, y: 0.5, size: 160, color: "#FFE234" })) }, { source: sp, words, watermark: false })
    : cleanSpec({ ...base, captions: { ...base.captions, style: "yellow", size: 1.35, position: "bottom", keywords: [] }, hook: { on: true, text: d.hook, seconds: 2.6, voice: null } }, { source: sp, words: tr.words, watermark: false });
  const clipOut = v2 ? full : join(work, "clip.mp4");
  const r = v2 ? { seconds: (await probe(full)).duration } : await renderSpec({ spec, sourceFile: story, work: join(work, "spec"), out: clipOut });
  // 5. site copies: the clip 540x960, the source (the editor reads it) and a thumbnail
  await run(FFMPEG, ["-v", "error", "-y", "-i", clipOut, "-vf", "scale=540:960", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", join(dir, "clip-1.mp4")]);
  await run(FFMPEG, ["-v", "error", "-y", "-i", story, "-vf", "scale=720:1280", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", join(dir, "src-1.mp4")]);
  await run(FFMPEG, ["-v", "error", "-y", "-ss", v2 ? "1.6" : "4", "-i", clipOut, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", join(dir, "thumb-1.jpg")]);
  // the template card picture: a frame from the middle of the render (card / page on top, gameplay below)
  await mkdir(POSTERS, { recursive: true });
  if (!d.noPoster)
  // (v2 Reddit: the card on the gameplay, at 1.6 s, from the finished clip)
  await run(FFMPEG, ["-v", "error", "-y", "-ss", v2 ? "1.6" : "9", "-i", v2 ? full : story, "-frames:v", "1", "-vf", "scale=300:-2,crop=300:300:0:(ih-300)/2-20", "-q:v", "3", join(POSTERS, `${d.template.replace("clipping-", "")}-story.jpg`)]);
  const url = (f) => `/clipping/demos/${d.id}/${f}`;
  const clip = { id: "c1", rank: 1, title: d.clipTitle, why: c.why, score: c.score, scores: c.scores, seconds: r.seconds, language: tr.language, layout: "fill", spec: { ...spec, source: { width: 720, height: 1280, duration: sp.duration } }, trackPoints: null, video_url: url("clip-1.mp4"), thumb_url: url("thumb-1.jpg"), source_url: url("src-1.mp4"), ...(v2 ? { mode: d.mode } : {}) };
  list.push({ id: `demo-${d.id}`, demo: true, template: d.template, status: "done", progress: 100, params: { prompt: null, seconds: sp.duration, source: { name: d.title } }, result: { title: d.title, duration: sp.duration, clips: [clip] } });
  console.log(`${d.id}: ${Math.round(sp.duration)} s, score ${c.score} · "${d.clipTitle}" · why: ${c.why}`);
}
await writeFile(join(OUT, "demos.json"), JSON.stringify(list, null, 1));
console.log(`done · Haiku spent $${usd.toFixed(4)}`);
