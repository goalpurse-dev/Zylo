// STEP 7: the automatic checks before a video counts as done (numbers from the style bible).
//   node scripts/threejsEngine/checks/verify.mjs <clip dir>   (needs job.json, frames.json, video.mp4; check/stills.json optional)
// Pass = every check passes. Writes <clip dir>/checks.json.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIBLE = JSON.parse(fs.readFileSync(path.resolve(HERE, "..", "..", "..", "reference", "blocky-worlds", "threejs", "bible", "measure.json"), "utf8"));
const DIR = path.resolve(process.argv[2]);
const job = JSON.parse(fs.readFileSync(path.join(DIR, "job.json"), "utf8"));
const frames = JSON.parse(fs.readFileSync(path.join(DIR, "frames.json"), "utf8"));
const stills = fs.existsSync(path.join(DIR, "check", "stills.json")) ? JSON.parse(fs.readFileSync(path.join(DIR, "check", "stills.json"), "utf8")) : [];
const mp4 = path.join(DIR, "video.mp4");
const ff = (args) => spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", mp4, ...args, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 27 });
const clean = (w) => w.replace(/^[^\w']+|[^\w'!?]+$/g, "");
const out = {};

// 1 shot lengths: inside the bible's p10-p90 (0.63-2.50 s) = on style; outside the hard 0.4-4.0 s = fail
const SH = BIBLE.shots.lengthS, lens = job.shots.map((s) => +(s.t1 - s.t0).toFixed(3));
out.shotLengths = { pass: lens.every((d) => d >= 0.4 && d <= 4.0), onStyle: `${lens.filter((d) => d >= SH.p10 && d <= SH.p90).length}/${lens.length}`, styleRange: [SH.p10, SH.p90], hard: [0.4, 4.0], lengths: lens };

// 2 captions land on their words: the frame at each word's middle shows that word; a word first shows within 2 frames
// of its start + 0.02 s
const fps = job.fps, W = job.words, misses = [], onsets = [];
let onWord = 0;
W.forEach((w, i) => {
  const a = i ? w.start + 0.02 : 0, b = i + 1 < W.length ? W[i + 1].start : w.end, f = frames[Math.min(frames.length - 1, Math.round(((a + b) / 2) * fps))];
  if (f.caption === clean(w.word)) onWord++; else misses.push({ i, word: w.word, shown: f.caption });
  const first = frames.find((x) => x.caption === clean(w.word) && x.t >= w.start - 0.2);
  if (first && i) onsets.push(+(first.t - w.start).toFixed(3));
});
out.captions = { pass: onWord === W.length && onsets.every((d) => Math.abs(d - 0.02) <= 2 / fps + 1e-6), onWord: `${onWord}/${W.length}`, firstShownVsWordStartS: [Math.min(...onsets), Math.max(...onsets)], misses };

// 3 no black or empty frames: blackdetect (>= 2 frames under 10% luma) + the darkest frame's mean luma + the flattest
const bd = ff(["-vf", "blackdetect=d=0.06:pix_th=0.10", "-an"]).stderr;
const st = ff(["-vf", "signalstats,metadata=print:file=-", "-an"]).stdout;
// per frame (ffmpeg prints a "frame:" line, then the keys in its own order)
const per = st.split(/frame:\d+/).slice(1).map((b) => ({ avg: Number(b.match(/YAVG=([\d.]+)/)?.[1]), hi: Number(b.match(/YHIGH=([\d.]+)/)?.[1]), lo: Number(b.match(/YLOW=([\d.]+)/)?.[1]) }));
const yavg = per.map((f) => f.avg), ydif = per.map((f) => f.hi - f.lo);
const blackRuns = (bd.match(/black_start/g) ?? []).length;
out.blackOrEmpty = { pass: blackRuns === 0 && Math.min(...yavg) > 20 && Math.min(...ydif) > 30, blackRuns, frames: yavg.length, darkestMeanLuma: +Math.min(...yavg).toFixed(1), flattestLumaSpread: Math.min(...ydif) };

// 4 the camera never inside geometry or behind a prop; 5 nobody cut at the frame edge (every 5th frame + 3 stills a shot)
const C = [...frames.filter((f) => f.checks).map((f) => ({ t: f.t, ...f.checks })), ...stills.map((s) => ({ t: s.t, ...s.checks }))];
out.cameraInGeometry = { pass: C.every((c) => !c.inside.length && !c.blocked.length), checkedFrames: C.length, bad: C.filter((c) => c.inside.length || c.blocked.length) };
out.cutAtFrameEdge = { pass: C.every((c) => !(c.cut ?? []).length), checkedFrames: C.length, bad: C.filter((c) => (c.cut ?? []).length) };

// 6 word count inside the budget for this length (bible words/s p10-p90 x 0.97) + "In this town," on frame 0
const dur = job.duration, wps = BIBLE.narration.wordsPerSecond, lo = Math.round(dur * wps.p10 * 0.97), hi = Math.round(dur * wps.p90 * 0.97);
const opener = W.slice(0, 3).map((w) => w.word).join(" ");
out.wordBudget = { pass: W.length >= lo && W.length <= hi && /^in this town,$/i.test(opener) && W[0].start <= 1 / fps, words: W.length, allowed: [lo, hi], seconds: dur, opener, firstWordAtS: W[0].start };

// 7 loudness of the finished file (-14 LUFS, the v2 master; bible reference median -17.3)
const lu = ff(["-af", "ebur128", "-vn"]).stderr.match(/I:\s+(-?[\d.]+) LUFS/g);
const lufs = lu ? Number(lu.at(-1).match(/-?[\d.]+/)[0]) : null;
out.loudness = { pass: lufs != null && Math.abs(lufs + 14) <= 1, lufs, target: -14 };

// 8 shot variety: never the same setup twice in a row, <= 2 inserts of one prop, varied angles (story/variety.mjs)
const { varietyCheck } = await import("../story/variety.mjs");
out.shotVariety = varietyCheck(job.shots, BIBLE);
// 9 the story judge (checks/judge.mjs, paid, run separately): every shot shows its event and a living character
const J = fs.existsSync(path.join(DIR, "judge.json")) ? JSON.parse(fs.readFileSync(path.join(DIR, "judge.json"), "utf8")) : null;
out.storyJudge = J ? { pass: J.pass, passed: J.passed, spentUsd: J.spentUsd, failed: J.rows.filter((r) => !r.pass).map((r) => `s${r.shot}: ${r.event_visible ? "" : r.event_reason} ${r.character_on_screen && !r.alive ? r.alive_reason : ""}`.trim()) } : { pass: false, note: "not run yet: node checks/judge.mjs <dir> --yes" };
out.pass = Object.values(out).every((c) => c.pass);
fs.writeFileSync(path.join(DIR, "checks.json"), JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out)) if (k !== "pass") console.log(`${v.pass ? "PASS" : "FAIL"}  ${k}  ${JSON.stringify(Object.fromEntries(Object.entries(v).filter(([x]) => !["pass", "bad", "misses", "lengths", "problems"].includes(x))))}`);
console.log(out.pass ? "ALL CHECKS PASS" : "SOME CHECKS FAIL");
