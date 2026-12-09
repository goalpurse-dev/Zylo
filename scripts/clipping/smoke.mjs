// Free smoke test of the v2 spec renderer: every layout, a cut, hook card + Kokoro voice, captions with keywords +
// emojis, text, music, enhance, watermark. Uses a synthetic stream (no download, no paid call).
//   node scripts/clipping/smoke.mjs [source.mp4] [box x,y,w,h]   -> artifacts/clipping/cli/smoke_spec.mp4
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { FFMPEG, probe, run } from "./render.mjs";
import { renderSpec } from "./spec.mjs";
import { cleanSpec, defaultSpec, cutWords } from "../../supabase/functions/_shared/clipping/spec.js";
import { pickGameplay } from "./job.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "artifacts/clipping/cli");
let source = process.argv[2] ?? join(dir, "smoke_source.mp4");
if (!process.argv[2] && !existsSync(source)) {
  // a 1920x1080 "stream": moving test pattern + a bright "webcam" square bottom-right + a tone with loud bursts
  await run(FFMPEG, ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=24", "-f", "lavfi", "-i", "sine=f=330:d=24",
    "-filter_complex", "[0:v]drawbox=x=1440:y=700:w=420:h=330:color=orange@1:t=fill[v];[1:a]volume='0.2+0.6*gt(mod(t,6),5)':eval=frame[a]",
    "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac", source]);
}
const src = await probe(source);
const box = process.argv[3] ? Object.fromEntries(process.argv[3].split(",").map((n, i) => [["x", "y", "w", "h"][i], Number(n)])) : { x: 1440, y: 700, w: 420, h: 330 };
const said = "no way he actually did that this is insane I am dead the money is gone what a clutch win chat".split(" ");
const words = said.map((w, i) => ({ w, s: 0.4 + i * 0.95, e: 0.4 + i * 0.95 + 0.7 }));
words[3].del = true; // "actually" is deleted -> cut out of the video
const spec = defaultSpec({ source: src, words, facecam: box, layout: "fill", title: "He really did that" });
const raw = {
  ...spec,
  keep: cutWords([{ s: 0, e: Math.min(20, src.duration) }], words),
  sections: [{ at: 0, layout: "fill" }, { at: 3.5, layout: "split" }, { at: 7, layout: "fit" }, { at: 10.5, layout: "gameplay" }, { at: 14, layout: "screen" }],
  captions: { ...spec.captions, keywords: ["insane", "money", "clutch"], emojis: true, size: 1.1 },
  texts: [{ text: "PART 1", s: 0, e: 3, y: 0.1, size: 70, color: "#BEF25E" }],
  hook: { on: true, text: "He did NOT expect this", seconds: 2.5, voice: "am_michael" },
  music: { id: "pulse", volume: 20 },
  enhance: true,
};
const clean = cleanSpec(raw, { source: src, words, watermark: true });
const out = join(dir, "smoke_spec.mp4");
const t0 = Date.now();
const r = await renderSpec({ spec: clean, sourceFile: source, work: join(dir, "smoke_spec_work"), out, gameplay: async (g, len) => pickGameplay(g?.id ?? "random", len), onStep: (s) => process.stdout.write(`${s} `) });
console.log("\n", JSON.stringify({ ...r, wallSeconds: Math.round((Date.now() - t0) / 1000) }, null, 1));
