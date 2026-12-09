// CLIPPING voice previews (owner 2026-12-09): one short sample per free Kokoro voice, made ONCE (free, on this laptop)
// and stored in public/clipping/voices/<id>.mp3 for the ▶ buttons in Options. Re-run only when a voice is added.
//   node scripts/clipping/voiceSamples.mjs
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { FFMPEG, py, run } from "./render.mjs";
import { KOKORO_VOICES } from "../../supabase/functions/_shared/clipping/config.js";

const KOKORO = resolve(process.env.ZYVO_KOKORO_DIR ?? "../Zylo-threejs/reference/blocky-worlds/threejs/tts");
const OUT = resolve("public/clipping/voices");
const LINE = "So I opened the door, and you will not believe who was standing there.";
await mkdir(OUT, { recursive: true });
const work = join(tmpdir(), "zyvo-voice-samples");
await mkdir(work, { recursive: true });
for (const v of KOKORO_VOICES) {
  const wav = join(work, `${v.id}.wav`), job = join(work, `${v.id}.json`);
  await writeFile(job, JSON.stringify({ sentences: [LINE], voice: v.id, speed: 1.08, max_seconds: 12, out: wav }));
  await py("voice.py", [job, KOKORO]);
  // mono 64 kb/s mp3, a soft fade at both ends, loudness like the videos
  await run(FFMPEG, ["-v", "error", "-y", "-i", wav, "-af", "loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.03,areverse,afade=t=in:d=0.08,areverse", "-ac", "1", "-ar", "24000", "-b:a", "64k", join(OUT, `${v.id}.mp3`)]);
  console.log("made", v.id);
}
await rm(work, { recursive: true, force: true });
