// Three.js engine, STEP 1: measure the In This Town reference set into numbers (no adjectives).
// Reads the existing per-video analysis (faster-whisper small word timings, ffmpeg cut detection + tracked camera
// moves, per-shot descriptions), all git-excluded study material in the main folder. Patterns only: nothing copied.
//   node scripts/threejsEngine/bible/measure.mjs [--analysis <dir>] [--out <file>]
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2), arg = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const A = arg("analysis", "C:/Users/Public/Zylo/reference/blocky-worlds/analysis");
const OUT = arg("out", path.resolve("reference/blocky-worlds/threejs/bible/measure.json"));

const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * p, lo = Math.floor(i); return +(s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo)).toFixed(3); };
const stats = (a) => ({ n: a.length, mean: a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : null, p10: q(a, 0.1), median: q(a, 0.5), p90: q(a, 0.9), min: q(a, 0), max: q(a, 1) });
const pct = (o) => { const t = Object.values(o).reduce((x, y) => x + y, 0); return Object.fromEntries(Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, +(100 * v / t).toFixed(1)])); };
const inc = (o, k, v = 1) => { o[k] = (o[k] ?? 0) + v; };

const MOVE_GROUP = { push_in: "push_in", pull_out: "pull_out", static: "locked", static_action: "locked", drift: "locked", shake: "handheld",
  orbit_left: "orbit", orbit_right: "orbit", tilt_up: "tilt", tilt_down: "tilt", track_left: "track", track_right: "track", pan_left: "pan", pan_right: "pan", roll: "whip", unknown: "unknown" };
const WHIP_SPEED = 60; // % of frame width per second: a pan / track this fast reads as a whip

const per = [], wps = [], wpsTalk = [], innerGap = [], innerMax = [], sil = [], silPerMin = [], shotDur = [], cutOffset = [], pushRate = [], pullRate = [];
const moveMix = {}, sizeMix = {}, todMix = {}, heightMix = {}, cutKind = {}, shotsPerMin = [], firstWordAt = [];
const SIL = 0.5; // a gap between words this long or longer = a deliberate silence

for (const id of fs.readdirSync(A).sort()) {
  const dir = path.join(A, id);
  if (!fs.existsSync(path.join(dir, "shots.json")) || !fs.existsSync(path.join(dir, "transcript.json"))) continue;
  const T = JSON.parse(fs.readFileSync(path.join(dir, "transcript.json"), "utf8"));
  const S = JSON.parse(fs.readFileSync(path.join(dir, "shots.json"), "utf8"));
  const Dd = fs.existsSync(path.join(dir, "descriptions.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "descriptions.json"), "utf8")).shots : {};
  const words = T.segments.flatMap((s) => s.words ?? []);
  if (words.length < 20) continue;
  const span = words.at(-1).e - words[0].s;
  // talking time = word durations + gaps under the silence threshold
  let talk = 0, gaps = [], inner = [];
  for (let i = 0; i < words.length; i++) {
    talk += words[i].e - words[i].s;
    if (i) {
      const g = Math.max(0, words[i].s - words[i - 1].e);
      if (g < SIL) talk += g;
      gaps.push(g);
      if (!/[.!?]["')\]]*$/.test(words[i - 1].w)) inner.push(g);
    }
  }
  const sils = gaps.filter((g) => g >= SIL);
  wps.push(words.length / span); wpsTalk.push(words.length / talk);
  innerGap.push(...inner); innerMax.push(Math.max(...inner));
  sil.push(...sils); silPerMin.push(sils.length / (span / 60));
  firstWordAt.push(words[0].s);
  const shots = S.shots.filter((x) => x.dur >= 0.1); // the detector's 1-frame flashes are not shots
  shotsPerMin.push(shots.length / (T.duration / 60));
  for (const x of shots) {
    shotDur.push(x.dur);
    const t = x.move?.type ?? "unknown";
    let g = MOVE_GROUP[t] ?? t;
    if ((g === "pan" || g === "track") && (x.move?.speed ?? 0) >= WHIP_SPEED) g = "whip";
    inc(moveMix, g);
    if (t === "push_in" && x.dur >= 0.5) pushRate.push(100 * x.move.net.zoom / x.dur);
    if (t === "pull_out" && x.dur >= 0.5) pullRate.push(-100 * x.move.net.zoom / x.dur);
    if (x.cut?.kind) inc(cutKind, x.cut.kind);
    if (x.cut && x.cut.kind !== "video_start" && Number.isFinite(x.cut.offset)) cutOffset.push(x.cut.offset);
    const d = Dd[String(x.n)];
    if (d) {
      inc(sizeMix, d.who === "object_only" ? "insert" : d.distance === "extreme_close" ? "close" : d.distance === "extreme_wide" ? "wide" : d.distance);
      inc(todMix, d.timeOfDay === "golden_hour" ? "dusk" : d.timeOfDay);
      inc(heightMix, d.height);
    }
  }
  per.push({ id, dur: +T.duration.toFixed(1), words: words.length, wps: +(words.length / span).toFixed(2), shots: shots.length, medShot: q(shots.map((x) => x.dur), 0.5) });
}

const W = stats(wps), SH = stats(shotDur);
const budget = [30, 45, 60, 90].map((s) => ({ seconds: s, words: Math.round(s * W.median * 0.97), wordsRange: [Math.round(s * W.p10 * 0.97), Math.round(s * W.p90 * 0.97)], shots: Math.round(s / SH.mean), shotsRange: [Math.round(s / SH.p90), Math.round(s / SH.median)] }));
const out = {
  measuredAt: new Date().toISOString(), source: A, videos: per.length, silenceThresholdS: SIL, whipSpeedPctPerS: WHIP_SPEED,
  narration: { wordsPerSecond: W, wordsPerSecondTalking: stats(wpsTalk), innerSentenceGapS: stats(innerGap), longestInnerPausePerVideoS: stats(innerMax), firstWordAtS: stats(firstWordAt) },
  silences: { perMinute: stats(silPerMin), lengthS: stats(sil) },
  shots: { lengthS: SH, perMinute: stats(shotsPerMin), cutOnWord: pct(cutKind), cutOffsetFromWordStartS: stats(cutOffset) },
  shotSizeMixPct: pct(sizeMix), cameraMoveMixPct: pct(moveMix), cameraHeightMixPct: pct(heightMix),
  pushInGrowthPctPerS: stats(pushRate), pullOutShrinkPctPerS: stats(pullRate), timeOfDayMixPct: pct(todMix),
  lengthBudget: budget, perVideo: per,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, perVideo: undefined }, null, 1));
