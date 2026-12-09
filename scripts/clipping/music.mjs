// Clipping Studio music library: four 60 s loops SYNTHESIZED by ffmpeg (our own sounds: no licence, no download).
//   node scripts/clipping/music.mjs        -> public/clipping/music/<id>.m4a (the editor previews them; the worker image copies the folder)
// Ids match MUSIC in supabase/functions/_shared/clipping/spec.js. Replace a file with a better royalty-free track of the
// same name any time (keep it loopable, about 60 s).
import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FFMPEG, run } from "./render.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const MUSIC_DIR = process.env.CLIP_MUSIC_DIR ?? join(root, "public/clipping/music");

// each: a beat (kick/hat made from sine bursts + noise) and a chord pad; expressions are evaluated per sample
const kick = (bpm) => `0.9*sin(2*PI*(50+90*exp(-30*mod(t,60/${bpm})))*t)*exp(-9*mod(t,60/${bpm}))`;
const hat = (bpm) => `0.12*(random(0)-0.5)*exp(-60*mod(t+30/${bpm},60/${bpm}))`;
const pad = (notes, bar) => notes.map((f, i) => `0.07*sin(2*PI*${f}*t)*(0.6+0.4*sin(2*PI*t/${bar}+${i}))`).join("+");
export const TRACKS = {
  pulse: `${kick(124)}+${hat(124)}+${pad([110, 164.8, 220], 3.9)}`,
  drift: `0.5*${kick(84)}+${pad([130.8, 196, 261.6, 329.6], 5.7)}`,
  tension: `0.6*${kick(96)}*lt(mod(t,2.5),1.25)+${pad([98, 103.8, 146.8], 2.5)}+0.03*sin(2*PI*1568*t)*lt(mod(t,0.625),0.05)`,
  bounce: `${kick(132)}+${hat(132)}+0.1*sin(2*PI*(220+110*lt(mod(t,0.45),0.225))*t)*exp(-6*mod(t,0.2273))`,
};

export async function makeMusic() {
  await mkdir(MUSIC_DIR, { recursive: true });
  for (const [id, expr] of Object.entries(TRACKS)) {
    const out = join(MUSIC_DIR, `${id}.m4a`);
    await run(FFMPEG, ["-v", "error", "-y", "-f", "lavfi", "-i", `aevalsrc='${expr}':s=44100:d=60`, "-af", "afade=t=in:d=0.05,lowpass=f=9000,loudnorm=I=-18:TP=-2", "-ac", "2", "-c:a", "aac", "-b:a", "128k", out]);
    console.log("made", out);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await makeMusic();
