// Publish a finished Scary Stories episode to the site (free, local ffmpeg):
//   public/styles/scary-stories/<name>.mp4         the template's example (432x768, light)
//   public/styles/scary-stories/clips/<name>.mp4   6 s muted loop of the opening (Home cards, 360x640)
//   public/styles/scary-stories/clips/<name>.webp  its poster
// Usage: node scripts/horror-template/publish-example.mjs <rendered.mp4> <name>   (name = scenario id, or id-part-N)
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const [src, name] = process.argv.slice(2);
if (!src || !name || !/^[a-z0-9-]+$/.test(name)) { console.error("usage: publish-example.mjs <rendered.mp4> <name>"); process.exit(1); }
const out = resolve("public/styles/scary-stories");
mkdirSync(join(out, "clips"), { recursive: true });
const ff = (...a) => execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...a], { stdio: "inherit" });

const full = join(out, `${name}.mp4`);
ff("-i", src, "-vf", "scale=432:768:flags=lanczos", "-c:v", "libx264", "-profile:v", "main", "-crf", "30", "-preset", "slow",
  "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", full);
const clip = join(out, "clips", `${name}.mp4`);
ff("-i", src, "-t", "6", "-an", "-vf", "scale=360:640:flags=lanczos,fps=30", "-c:v", "libx264", "-profile:v", "main", "-crf", "27",
  "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", clip);
const poster = join(out, "clips", `${name}.webp`);
ff("-ss", "1.2", "-i", clip, "-frames:v", "1", "-c:v", "libwebp", "-quality", "80", poster);
for (const f of [full, clip, poster]) console.log(`${f}  ${Math.round(statSync(f).size / 1024)} KB`);
