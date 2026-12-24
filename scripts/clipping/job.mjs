// Clipping Studio: one job = one video. Shared by the local test server (scripts/clipping/localServer.mjs) and the Fly
// worker (scripts/clipping/worker/worker.mjs): analyze an upload (facecam box, length, optional best moments) and
// render a video (render.mjs). The caller decides where files live.
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { GAMEPLAY, gameplayById } from "../../supabase/functions/_shared/clipping/gameplay.js";
import { clippingTemplate, cleanClipOptions } from "../../supabase/functions/_shared/clipping/config.js";
import { GAMEPLAY_DIR } from "./gameplay.mjs";
import { probe, py, renderClip } from "./render.mjs";
import { findMoments } from "./moments.mjs";

/** the gameplay clip for a job: the picked one, or a random one; starts at a random point (loops if too short) */
export function pickGameplay(choice, seconds, { dir = GAMEPLAY_DIR, rnd = Math.random, resolveFile = (g) => join(dir, g.file) } = {}) {
  const g = (choice && choice !== "random" && choice !== "own" ? gameplayById(choice) : null) ?? (GAMEPLAY.length ? GAMEPLAY[Math.floor(rnd() * GAMEPLAY.length)] : null);
  if (!g) return null;
  const room = g.seconds - seconds;
  const start = room > 1 ? rnd() * room : rnd() * Math.max(0, g.seconds - 1);
  return { id: g.id, file: resolveFile(g), duration: g.seconds, start: Math.round(start * 100) / 100, hasAudio: g.hasAudio };
}

/**
 * analyze an upload: { width, height, duration, box, preview, faceSeen, moments?, transcriptWords? }
 * findMomentsToo: transcribe the whole upload (whisper base, fast) and ask Claude Haiku for the best 1-5 moments
 */
export async function analyzeUpload({ source, work, options = {}, findMomentsToo = false, anthropicKey = null, hint = "" }) {
  const p = await probe(source);
  const face = await py("facecam.py", [source, join(work, "preview.jpg")]);
  const out = { width: p.width, height: p.height, duration: p.duration, hasAudio: p.hasAudio, box: face.box, faceSeen: face.faceSeen, samples: face.samples, preview: face.preview, previewTime: face.previewTime, cost: { haiku: 0 } };
  if (findMomentsToo && p.hasAudio) {
    const f = join(work, "transcript.json");
    out.asr = await py("transcribe.py", [source, f, "base"]);
    const tr = JSON.parse(await readFile(f, "utf8"));
    const lens = [Number(options.length) || 30];
    const m = await findMoments({ transcript: tr, duration: p.duration, length: lens[0], hint, apiKey: anthropicKey });
    out.moments = m.moments;
    out.cost.haiku = m.usd;
  }
  return out;
}

/** render one video. job: { template, options, source?, start?, seconds?, box?, story?, watermark } */
export async function renderJob({ job, work, out, gameplayOpts = {}, onStep, beforeRender = null }) {
  const t = clippingTemplate(job.template);
  const o = cleanClipOptions(t, job.options);
  const wantsLibrary = !(t.id === "clipping-cutout" && o.gameplay === "own");
  // Reddit Story: the user's own background video (job.bgFile, found by the caller from options.bgUpload)
  const own = o.gameplay === "upload" && job.bgFile ? await probe(job.bgFile).then((p) => ({ id: "upload", file: job.bgFile, duration: p.duration, start: 0, hasAudio: false })).catch(() => null) : null;
  if (o.gameplay === "upload" && !own) throw new Error("BACKGROUND_UNREADABLE");
  // (creator hub) the preview's gameplay clip and its start second are kept, so the full video opens on the same frames
  const kept = job.gameplayPick && gameplayById(job.gameplayPick.id) && Number.isFinite(job.gameplayPick.start) ? { ...pickGameplay(job.gameplayPick.id, 1, gameplayOpts), start: job.gameplayPick.start } : null;
  const gameplay = own ?? kept ?? (wantsLibrary ? pickGameplay(o.gameplay, Number(job.seconds ?? o.length), gameplayOpts) : null);
  if (wantsLibrary && !gameplay) throw new Error("NO_GAMEPLAY: add clips to assets/clipping/gameplay and run node scripts/clipping/gameplay.mjs");
  // (the worker downloads the picked clip here; on the laptop it is already on disk)
  if (beforeRender && !own) await beforeRender(gameplay ? { ...gameplay, file: gameplayById(gameplay.id)?.file ?? gameplay.file } : null);
  return { ...(await renderClip({ ...job, options: o, gameplay, work, out }, onStep)), gameplay: gameplay?.id ?? "own", gameplayStart: gameplay?.start ?? null };
}
