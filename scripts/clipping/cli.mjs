// Clipping Studio on the laptop, no site needed (free: ffmpeg, MediaPipe, whisper and Kokoro all run locally).
//   node scripts/clipping/cli.mjs analyze <video> [--moments] [--length 30] [--hint "..."]   (--moments = 1 Haiku call)
//   node scripts/clipping/cli.mjs render <template> --out <file.mp4> [--source <video>] [--start s] [--box x,y,w,h]
//        [--text <story.txt>] [--length 15] [--captions yellow|bold|big] [--tag "youtube.com/@name"]
//        [--position top|middle|bottom-left] [--ratio 50|60] [--gameplay <id>|random|own] [--voice am_michael] [--watermark]
// Work files go to artifacts/clipping/cli/<name>/.
import { readFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeUpload, renderJob } from "./job.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const [cmd, a1, ...rest] = process.argv.slice(2);
const args = [a1, ...rest];
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(`--${k}`);
const envKey = async () => {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  const t = await readFile(join(root, ".env.local"), "utf8");
  return t.match(/^\s*ANTHROPIC_API_KEY\s*=\s*["']?([^"'\r\n]+)/m)?.[1] ?? null;
};

if (cmd === "analyze") {
  const src = resolve(a1);
  const work = join(root, "artifacts/clipping/cli", basename(src).replace(/\W+/g, "_"));
  const r = await analyzeUpload({ source: src, work, options: { length: Number(opt("length", 30)) }, findMomentsToo: flag("moments"), anthropicKey: flag("moments") ? await envKey() : null, hint: opt("hint", "") });
  console.log(JSON.stringify(r, null, 2));
} else if (cmd === "render") {
  const template = a1.startsWith("clipping-") ? a1 : `clipping-${a1}`;
  const out = resolve(opt("out", join(root, "artifacts/clipping/cli", `${template}.mp4`)));
  const work = join(dirname(out), `${basename(out, ".mp4")}_work`);
  const box = opt("box") ? Object.fromEntries(opt("box").split(",").map((v, i) => [["x", "y", "w", "h"][i], Number(v)])) : null;
  const options = { length: Number(opt("length", 15)), captionStyle: opt("captions", "yellow"), captions: !flag("no-captions"), nameTag: opt("tag", ""), cutoutPosition: opt("position", "bottom-left"), splitRatio: opt("ratio", "50"), gameplay: opt("gameplay", "random"), voice: opt("voice", "am_michael"), gameVolume: Number(opt("game-volume", 0)) };
  const t0 = Date.now();
  const r = await renderJob({
    job: { template, options, source: opt("source") ? resolve(opt("source")) : null, start: Number(opt("start", 0)), seconds: Number(opt("seconds", options.length)), box, story: opt("text") ? { text: await readFile(resolve(opt("text")), "utf8") } : null, watermark: flag("watermark") },
    work, out, onStep: (s) => console.log("step:", s),
  });
  console.log(JSON.stringify({ ...r, wallSeconds: Math.round((Date.now() - t0) / 1000) }, null, 2));
} else {
  console.log("usage: node scripts/clipping/cli.mjs analyze <video> | render <template> --out <file> ...");
}
