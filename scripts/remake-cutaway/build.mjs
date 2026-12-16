// Remake 02: times the plan to the voice and makes the sound ($0, local).
//   node build.mjs <episode dir>        -> build/timeline.json + build/audio.wav (+ prints the length)
// Every scene starts on a line or on a spoken word ({line, word, n, end, d}); headline words with sync:true come in when
// the voice says them. Each voice line is cut to its own speech (ElevenLabs' timings) and placed with a short gap.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(process.argv[2] ?? ".");
const L = JSON.parse(fs.readFileSync(path.join(dir, "lines.json"), "utf8"));
const P = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"));
const V = L.voice, B = path.join(dir, "build");
fs.mkdirSync(path.join(B, "trim"), { recursive: true });
const hash = (b) => crypto.createHash("sha1").update(`${V.id}|${V.model}|${V.stability}|${V.style}|${V.speed}|${b.say}${b.take ? `|take${b.take}` : ""}`).digest("hex").slice(0, 8);
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, "");

/* 1. lines: cut to speech, words with times, placed one after another */
const LINE = {}, WORDS = [], PARTS = [];
let cur = P.lead ?? 0.25;
if (L.continuous) {
  // ONE TAKE (owner, 2026-11-10): the whole script spoken in one go, edited like a pro would: natural pauses stay, only a
  // pause longer than BIG becomes KEEP; a hold (an on-screen moment with no words) adds silence after its line.
  const META = JSON.parse(fs.readFileSync(path.join(B, "voice", "take.meta.json"), "utf8"));
  L.offsets = META.offsets;
  const take = path.join(B, "voice", `take.${META.hash}`), al = JSON.parse(fs.readFileSync(take + ".json", "utf8"));
  const ch = al.characters, st = al.character_start_times_seconds, en = al.character_end_times_seconds;
  const BIG = P.bigGap ?? 0.6, KEEP = P.keepGap ?? 0.42;
  const words = [];
  let w = "", ws = 0, we = 0, wi = 0;
  ch.forEach((c, i) => { if (/\s/.test(c)) { if (w) words.push({ w, t: ws, e: we, i: wi }); w = ""; } else { if (!w) { ws = st[i]; wi = i; } we = en[i]; w += c; } });
  if (w) words.push({ w, t: ws, e: we, i: wi });
  const lineOf = (ci) => [...L.lines].reverse().find((b) => ci >= L.offsets[b.id]).id;
  words.forEach((x) => { x.line = lineOf(x.i); });
  // segments of the take, each placed at its own time
  const segs = [];
  let a = Math.max(0, words[0].t - 0.05);
  for (let i = 0; i < words.length; i++) {
    const x = words[i], nx = words[i + 1];
    const gap = nx ? nx.t - x.e : 0.6, lineEnd = !nx || nx.line !== x.line, hold = lineEnd ? (P.holds?.[x.line] ?? 0) : 0;
    if (!nx || gap > BIG || hold > 0) {
      const half = Math.min(gap, KEEP) / 2;
      segs.push({ a, z: x.e + half, pause: hold });
      if (nx) a = nx.t - half;
    }
  }
  for (const s of segs) { s.at = cur; cur += s.z - s.a + s.pause; }
  const map = (t) => { const s = segs.find((q) => t <= q.z + 1e-6) ?? segs.at(-1); return s.at + Math.max(0, t - s.a); };
  // a word START maps to the segment it begins in (when one line ends exactly where the next starts, a hold sits between them)
  const mapS = (t) => { const s = segs.findLast((q) => t >= q.a - 1e-6) ?? segs[0]; return s.at + Math.max(0, t - s.a); };
  segs.forEach((s, k) => {
    const f = path.join(B, "trim", `take_${String(k).padStart(2, "0")}.wav`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", take + ".mp3", "-af", `atrim=${s.a.toFixed(3)}:${s.z.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.015,areverse,afade=t=in:d=0.04,areverse`, "-ar", "48000", "-ac", "1", f]);
    PARTS.push({ file: f, at: +s.at.toFixed(3) });
  });
  for (const b of L.lines) {
    const ws_ = words.filter((x) => x.line === b.id);
    const at = mapS(ws_[0].t), end = map(ws_.at(-1).e);
    LINE[b.id] = { at, dur: end - at, words: ws_.map((x) => ({ n: norm(x.w), w: x.w, t: mapS(x.t), e: map(x.e) })) };
    for (const x of LINE[b.id].words) WORDS.push({ ...x, line: b.id });
  }
  cur += 0.3;
}
for (const b of L.continuous ? [] : L.lines) {
  const f = path.join(B, "voice", `${b.id}.${hash(b)}`);
  if (!fs.existsSync(f + ".mp3")) throw new Error(`no voice for line ${b.id}: run voice.mjs first`);
  const al = JSON.parse(fs.readFileSync(f + ".json", "utf8"));
  const ch = al.characters, st = al.character_start_times_seconds, en = al.character_end_times_seconds;
  const first = ch.findIndex((c) => c.trim()), last = ch.length - 1 - [...ch].reverse().findIndex((c) => c.trim());
  const c0 = Math.max(0, st[first] - 0.04), c1 = en[last] + 0.1;
  // words: runs of non-space characters, with start and end
  const words = [];
  let w = "", ws = 0, we = 0;
  ch.forEach((c, i) => { if (/\s/.test(c)) { if (w) words.push({ w, t: ws, e: we }); w = ""; } else { if (!w) ws = st[i]; we = en[i]; w += c; } });
  if (w) words.push({ w, t: ws, e: we });
  // NO SILENCE (owner, 2026-11-10): a pause inside a line ("Step one. Open Claude") is squeezed to MAXGAP
  const MAXGAP = P.lineGap?.[b.id] ?? P.maxGap ?? 0.14, segs = [];
  let s0 = c0;
  for (let i = 0; i < words.length - 1; i++) {
    const gap = words[i + 1].t - words[i].e;
    if (gap > MAXGAP + 0.04) { segs.push([s0, words[i].e + MAXGAP / 2]); s0 = words[i + 1].t - MAXGAP / 2; }
  }
  segs.push([s0, c1]);
  const map = (t) => { let out = 0; for (const [a, z] of segs) { if (t <= z) return out + Math.max(0, t - a); out += z - a; } return out; };
  const dur = segs.reduce((a, [x, y]) => a + y - x, 0);
  const trim = path.join(B, "trim", `${b.id}.wav`);
  const fc = segs.map(([a, z], i) => `[0]atrim=${a.toFixed(3)}:${z.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,areverse,afade=t=in:d=0.02,areverse[s${i}]`).join(";") + `;${segs.map((_, i) => `[s${i}]`).join("")}concat=n=${segs.length}:v=0:a=1[o]`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", f + ".mp3", "-filter_complex", fc, "-map", "[o]", "-ar", "48000", "-ac", "1", trim]);
  LINE[b.id] = { at: cur, dur, words: words.map((x) => ({ n: norm(x.w), t: cur + map(x.t) })), trim };
  for (const x of LINE[b.id].words) WORDS.push({ ...x, line: b.id });
  cur += dur + (P.gap ?? 0.12) + (P.holds?.[b.id] ?? 0);
}
const TOTAL = cur + 0.2;

/* 2. time specs -> seconds */
const isSpec = (v) => v && typeof v === "object" && !Array.isArray(v) && typeof v.line === "string";
function abs(sp) {
  if (typeof sp === "number") return sp;
  const ln = LINE[sp.line];
  if (!ln) throw new Error(`no line ${sp.line}`);
  let t = ln.at;
  if (sp.end) t = ln.at + ln.dur;
  else if (sp.word) {
    const hits = ln.words.filter((x) => x.n === norm(sp.word));
    const h = hits[(sp.n ?? 1) - 1];
    if (!h) throw new Error(`line ${sp.line} has no word "${sp.word}" #${sp.n ?? 1}`);
    t = h.t;
  }
  return t + (sp.d ?? 0);
}
const scenes = P.scenes.map((s) => ({ ...s, start: Math.max(0, abs(s.at) - (P.cutBefore ?? (s.at.word ? 0.04 : 0))) }));   // a cut lands a hair before its word
scenes.forEach((s, i) => { s.dur = (scenes[i + 1]?.start ?? TOTAL) - s.start; });
const rel = (v, s) => (isSpec(v) ? abs(v) - s.start : Array.isArray(v) ? v.map((x) => rel(x, s)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rel(x, s)])) : v);
function sync(h, s) {
  if (!h?.sync) return h;
  let after = s.start - 0.4, prev = -0.1;
  const times = h.text.split(" ").map((w) => {
    const hit = WORDS.find((x) => x.n === norm(w) && x.t >= after && x.t < s.start + 8);
    let t = hit ? hit.t - s.start - 0.06 : prev + 0.1;
    if (hit) after = hit.t + 0.01;
    t = Math.max(0.02, t, prev + 0.04);
    prev = t;
    return +t.toFixed(3);
  });
  return { ...h, times };
}
const out = scenes.map((s) => {
  const { at, ...rest } = s;
  const r = rel(rest, s);
  r.start = +s.start.toFixed(3); r.dur = +s.dur.toFixed(3);
  r.headline = sync(r.headline, s);
  if (r.big) r.big = sync(r.big, s);
  if (r.type === "chat") {   // the answer streams so it ends where the plan says
    const n = (r.reply.intro + " " + (r.reply.items ?? []).join(" ") + " " + (r.reply.text ?? "")).split(/\s+/).filter(Boolean).length + (r.reply.items?.length ?? 1);
    r.wps = n / Math.max(0.5, (r.replyEnd ?? r.dur - 0.3) - r.sendAt - (r.think ?? 0.55));
  }
  return r;
});

/* 3. sound: the voice, a soft whoosh on every change of picture, pops/stamps on key moments, typing ticks, the final clip's own sound */
const events = [];
for (const s of out) {
  events.push({ at: Math.max(0, s.start - 0.06), kind: "whoosh" });
  const T = (x) => s.start + x;
  if (s.type === "tiles") s.tiles.forEach((t) => events.push({ at: T(t.at), kind: "pop" }));
  if (s.type === "cards") s.ats.forEach((a) => events.push({ at: T(a), kind: "pop" }));
  if (s.type === "chips") s.ats.forEach((a) => events.push({ at: T(a), kind: "pop" }));
  if (s.type === "pipeline") { s.ats.forEach((a) => events.push({ at: T(a + 0.25), kind: "stamp" })); events.push({ at: T(s.clipAt), kind: "pop" }); }
  if (s.type === "prompt") { for (let x = 0.2; x < 0.2 + s.text.length / 40; x += 0.09) events.push({ at: T(x), kind: "tick" }); events.push({ at: T(s.cardAt + 0.5), kind: "stamp" }); }
  if (s.type === "chat" && s.typeAt >= 0) { for (let x = s.typeAt; x < s.typeEnd; x += 0.085) events.push({ at: T(x), kind: "tick" }); events.push({ at: T(s.sendAt - 0.1), kind: "pop" }); }
  if (s.type === "slam") s.big.times?.forEach((t) => events.push({ at: T(t + 0.14), kind: "stamp" }));
  if (s.type === "duo") s.cards.forEach((c) => { events.push({ at: T(c.at ?? 0), kind: "whoosh" }); if (c.doneAt != null) events.push({ at: T(c.doneAt), kind: "stamp" }); if (c.revealAt != null) events.push({ at: T(c.revealAt), kind: "pop" }); });
  if (s.type === "full" && s.enter === "slice") events.push({ at: T(0.42), kind: "stamp" });
  if (s.type === "checklist" && s.tick != null) events.push({ at: T(s.tickAt), kind: "stamp" });
  if (s.type === "chat" && s.pickAt != null) events.push({ at: T(s.pickAt), kind: "pop" });
  if (s.type === "full") for (const p of s.pills ?? []) events.push({ at: T(p.at), kind: "pop" });
  if (s.type === "crossed") events.push({ at: T(s.xAt ?? 0.45), kind: "stamp" });
  if (s.type === "big" && s.subAt != null) events.push({ at: T(s.subAt + 0.1), kind: "stamp" });
  if (s.type === "browser") for (const c of s.cursor ?? []) if (c.click) events.push({ at: T(c.at), kind: "tick" });
  if (s.type === "trend") { events.push({ at: T(0.02), kind: "stamp" }); if (s.focusAt != null) for (let x = 0.15; x < 1.25; x += 0.07) events.push({ at: T(s.focusAt + x), kind: "tick" }); if (s.daysAt != null) events.push({ at: T(s.daysAt), kind: "stamp" }); }
  if (s.type === "pile") { s.groups.forEach((g) => { for (let j = 0; j < g.n; j++) events.push({ at: T(g.at + j * (g.every ?? 0.16)), kind: j % 2 ? "tick" : "pop" }); }); if (s.xAt != null) events.push({ at: T(s.xAt + 0.2), kind: "stamp" }); }
  // the desktop scenes (video 8)
  for (const p of s.pills ?? []) events.push({ at: T(p.at), kind: p.big ? "stamp" : "pop" });
  for (const k of s.cam ?? []) if (k.at > 0.05) events.push({ at: T(k.at), kind: "whoosh" });
  for (const b of [...(s.boxes ?? []), ...(s.hl ?? [])]) events.push({ at: T(b.at), kind: "tick" });
  for (const x of [...(s.tags ?? []), ...(s.notes ?? [])]) events.push({ at: T(x.at), kind: "pop" });
  for (const m of [...(s.marks ?? []).filter((m) => typeof m === "object"), ...(s.fileMarks ?? [])]) events.push({ at: T(m.at), kind: "tick" });
  if (s.type === "yes") { events.push({ at: T(0.05), kind: "stamp" }); s.cards.forEach((c) => c.doneAt != null && events.push({ at: T(c.doneAt), kind: "pop" })); if (s.pillAt != null) events.push({ at: T(s.pillAt), kind: "stamp" }); }
  if (s.type === "title") { events.push({ at: T(s.l1At ?? 0.02), kind: "stamp" }); if (s.l2) events.push({ at: T(s.l2At ?? 0.25), kind: "stamp" }); }
  if (s.type === "cta") { (s.ats ?? []).forEach((a) => events.push({ at: T(a), kind: "pop" })); if (s.siteAt != null) events.push({ at: T(s.siteAt), kind: "pop" }); }
  if (s.type === "timeline") for (const m of s.marks) events.push({ at: T((m - (s.from ?? 0)) / (s.speed ?? 1)), kind: "tick" });
  if (s.type === "stat") for (let x = 0; x < (s.countDur ?? 1.1); x += 0.07) events.push({ at: T((s.countAt ?? 0.2) + x), kind: "tick" });
  // video 10's creator look
  if (s.type === "reelwall") { for (let i = 0; i < 4; i++) events.push({ at: T((s.first ?? 0) + i * (s.every ?? 0.05) * 3), kind: "pop" }); if (s.bigAt != null) events.push({ at: T(s.bigAt), kind: "stamp" }); if (s.hero) { events.push({ at: T(s.hero.at), kind: "whoosh" }); if (s.hero.tagAt != null) events.push({ at: T(s.hero.tagAt), kind: "pop" }); } for (const c of s.counters ?? []) { events.push({ at: T(c.at), kind: "pop" }); for (let x = 0.08; x < (c.dur ?? 0.9); x += 0.08) events.push({ at: T(c.at + x), kind: "tick" }); } }
  if (s.type === "hostcard") for (const n of s.notes ?? []) if (n.strike != null) events.push({ at: T(n.strike), kind: "stamp" });
  if (s.type === "claudeterm") { for (const l of s.lines ?? []) { if (l.kind === "prompt") for (let x = 0; x < (l.dur ?? 1.2); x += 0.08) events.push({ at: T(l.at + x), kind: "tick" }); else events.push({ at: T(l.at), kind: l.kind === "ok" ? "pop" : "tick" }); } for (const c of s.cards ?? []) events.push({ at: T(c.at), kind: "pop" }); }
  if (s.type === "problem") { events.push({ at: T(0.08), kind: "stamp" }); if (s.fixAt != null) events.push({ at: T(s.fixAt), kind: "stamp" }); }
  // video 12's studio scenes
  if (["studio", "bug", "fixes", "pipe9", "fullv", "phone2"].includes(s.type)) {
    for (const x of [...(s.stages ?? []), ...(s.clips ?? []).filter((c) => c.at != null && c.at > 0.05)]) events.push({ at: T(x.at), kind: "pop" });
    for (const x of s.taps ?? []) events.push({ at: T(x.at), kind: "tick" });
    if (s.type === "studio") for (const n of s.notes ?? []) if (n.strike != null) events.push({ at: T(n.strike), kind: "stamp" });
    if (s.type === "bug") { events.push({ at: T(0.02), kind: "whoosh" }); events.push({ at: T(0.12), kind: "stamp" }); if (s.noteAt != null) for (let x = 0; x < 1; x += 0.08) events.push({ at: T(s.noteAt + x), kind: "tick" }); }
    if (s.type === "fixes") { for (const a of [s.bAt, s.cAt]) if (a != null) { events.push({ at: T(a + 0.35), kind: "whoosh" }); events.push({ at: T(a + 0.5), kind: "stamp" }); } (s.grid ?? []).forEach((_, i) => events.push({ at: T(0.35 + i * 0.18), kind: "tick" })); }
    if (s.big) s.big.text.split(" ").forEach((_, i) => events.push({ at: T((s.big.times?.[i] ?? (s.big.at ?? 0.1) + i * (s.big.step ?? 0.16)) + 0.12), kind: "stamp" }));
    for (const c of s.chips ?? []) events.push({ at: T(c.at), kind: "pop" });
    if (s.typeAt != null && s.typed) for (let x = s.typeAt; x < s.typeEnd; x += 0.07) events.push({ at: T(x), kind: "tick" });
    if (s.cta) { events.push({ at: T(s.cta.at), kind: "stamp" }); events.push({ at: T(s.cta.at + 0.5), kind: "pop" }); }
    if (s.badge) events.push({ at: T(s.badge.at), kind: "pop" });
    if (s.flash) events.push({ at: T(0.02), kind: "stamp" });
  }
  // videos 13/14
  if (["thumbs", "likesub", "counter", "split", "verdict", "oldway", "desk"].includes(s.type)) {
    for (const x of [...(s.items ?? []), ...(s.chips ?? []), ...(s.fails ?? [])]) if (x.at != null) events.push({ at: T(x.at), kind: "pop" });
    for (const x of s.steps ?? []) events.push({ at: T(x.at), kind: "stamp" });
    for (const c of s.clicks ?? []) events.push({ at: T(c.at), kind: "tick" });
    for (const k of ["pressAt", "subbedAt", "vAt", "aAt", "bAt"]) if (s[k] != null) events.push({ at: T(s[k]), kind: "pop" });
    if (s.stampAt != null) events.push({ at: T(s.stampAt), kind: "stamp" });
    if (s.subAt != null) events.push({ at: T(s.subAt), kind: "whoosh" });
    if (s.type === "desk") for (const p of s.pages.slice(1)) events.push({ at: T(p.at), kind: "whoosh" });
    if (s.type === "thumbs") for (const it of s.items) for (let x = 0.2; x < 1.1; x += 0.08) events.push({ at: T(it.at + x), kind: "tick" });
  }
  // video 16
  if (s.type === "stats16") for (const it of (s.items ?? []).filter((x) => x.at >= 0)) { events.push({ at: T(it.at), kind: "pop" }); for (let x = 0.08; x < (it.dur ?? 0.9); x += 0.09) events.push({ at: T(it.at + x), kind: "tick" }); }
  if (s.type === "bars16") for (const r of s.rows ?? []) for (const b of [r.ref, r.ours]) if (b) { events.push({ at: T(b.at), kind: "whoosh" }); events.push({ at: T(b.at + 0.55), kind: "pop" }); }
  if (s.type === "versus16") { for (const c of [s.a, s.b]) if (c) { events.push({ at: T(c.at ?? 0), kind: "pop" }); if (c.chip) events.push({ at: T(c.chipAt ?? 0), kind: "pop" }); } if (s.stampAt != null) events.push({ at: T(s.stampAt), kind: "stamp" }); }
  // video 15
  if (s.type === "phone2") { for (const n of s.notes ?? []) events.push({ at: T(n.at), kind: "pop" }); if (s.url) for (let x = 0; x < s.url.dur; x += 0.08) events.push({ at: T(s.url.at + x), kind: "tick" }); }
  if (s.type === "fullv") for (const x of s.shakes ?? []) events.push({ at: T(x), kind: "stamp" });
  if (s.type === "reveal15") { events.push({ at: T(s.paperAt ?? 0.4), kind: "pop" }); if (s.beamAt != null) events.push({ at: T(s.beamAt), kind: "whoosh" }); }
  if (s.type === "wall15") for (let i = 0; i < 8; i++) events.push({ at: T(i * 0.06 + 0.05), kind: i % 2 ? "tick" : "pop" });
  if (s.type === "scan15") { for (let x = 0.2; x < 1.3; x += 0.1) events.push({ at: T(x), kind: "tick" }); if (s.peekAt != null) events.push({ at: T(s.peekAt), kind: "pop" }); }
  if (s.type === "fix15") { if (s.boxAt != null) events.push({ at: T(s.boxAt), kind: "stamp" }); if (s.fixAt != null) { events.push({ at: T(s.fixAt - 0.04), kind: "whoosh" }); events.push({ at: T(s.fixAt + 0.14), kind: "stamp" }); } }
  if (s.type === "drop15" && s.dropAt != null) { events.push({ at: T(s.dropAt), kind: "whoosh" }); events.push({ at: T(s.dropAt + 0.3), kind: "stamp" }); }
  if (s.type === "comment15") { events.push({ at: T(0.05), kind: "pop" }); if (s.typeAt != null) for (let x = 0; x < (s.typeDur ?? 0.7); x += 0.07) events.push({ at: T(s.typeAt + x), kind: "tick" }); if (s.sendAt != null) events.push({ at: T(s.sendAt), kind: "pop" }); }
  // video 17: the A / B labels, a whoosh on every punch-in, the suspense ticks (they speed up with the flips); the
  // reveal's stamp and the proof card; the comment bubbles and the follow button
  if (s.type === "split17") {
    events.push({ at: T(0.02), kind: "pop" });
    for (const p of s.punches ?? []) events.push({ at: T(p.at), kind: "whoosh" });
    if (s.suspenseAt != null) { const len = s.dur - s.suspenseAt; events.push({ at: T(s.suspenseAt), kind: "stamp" }); for (let k = 1; ; k++) { const x = (-2.2 + Math.sqrt(2.2 * 2.2 + 4 * 1.6 * k)) / (2 * 1.6); if (x >= len - 0.05) break; events.push({ at: T(s.suspenseAt + x), kind: "tick" }); } }
  }
  if (s.type === "reveal17") { events.push({ at: T(0.36), kind: "stamp" }); events.push({ at: T(0.4), kind: "stamp" }); if (s.proofAt != null) { events.push({ at: T(s.proofAt), kind: "whoosh" }); events.push({ at: T(s.proofAt + 0.3), kind: "pop" }); } }
  // video 19: every sound of a tutorial scene is listed in the plan (s.sfx: [{ at, kind }]), each on its own cue
  for (const x of s.sfx ?? []) if (x.at != null) events.push({ at: T(x.at), kind: x.kind ?? "pop" });
  if (s.type === "cta17") for (const k of ["aAt", "bAt", "followAt"]) if (s[k] != null) events.push({ at: T(s[k]), kind: "pop" });
  if (s.type === "calendar") for (let i = 0; i < 7; i++) events.push({ at: T(0.3 + i * ((s.per ?? 0.62)) + 0.33), kind: "pop" });
}
const voice = L.continuous ? [...PARTS] : L.lines.map((b) => ({ file: LINE[b.id].trim, at: +LINE[b.id].at.toFixed(3) }));
// a clip's own sound: after line `line` (or from the scene's start: a cold open) until the scene ends (or `until`).
// align: the clip starts from its first frame and first word right where its sound starts (the scene's picture follows)
(Array.isArray(P.finalClip) ? P.finalClip : P.finalClip ? [P.finalClip] : []).forEach((fc, k) => {
  const fs_ = out.find((s) => s.id === fc.scene);
  if (!fs_) return;
  const fl = fc.line ? LINE[fc.line] : null, from = fl ? fl.at + fl.dur + 0.05 : fs_.start, end = fc.until ? abs(fc.until) : fs_.start + fs_.dur, len = end - from;
  if (fc.align) fs_.from = -(from - fs_.start);
  if (fc.clipAt != null) fs_.from = fc.clipAt - (from - fs_.start);   // the clip's sound starts at clip time clipAt
  const ss = fc.align ? 0 : fc.clipAt != null ? fc.clipAt : (fc.from ?? 0) + (from - fs_.start);
  const src = path.resolve(dir, typeof P.clips[fc.clip] === "string" ? P.clips[fc.clip] : P.clips[fc.clip].src), a = path.join(B, "trim", `final_clip${k ? "_" + k : ""}.wav`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", Math.max(0, ss).toFixed(3), "-t", len.toFixed(3), "-i", src, "-af", `volume=${fc.gain},alimiter=limit=0.9,afade=t=in:d=${fc.line ? 0.25 : 0.02},afade=t=out:st=${(len - 0.4).toFixed(2)}:d=0.4`, "-ar", "48000", "-ac", "1", a]);
  voice.push({ file: a, at: +from.toFixed(3) });
});
for (const e of events) e.at = Math.max(0, e.at);   // a scene that starts "already moving" can put a cue before 0
const plan = { total: TOTAL, voice, events };
fs.writeFileSync(path.join(B, "sound.json"), JSON.stringify(plan, null, 1));
execFileSync("python", [path.join(HERE, "../youtube/sfx.py"), path.join(B, "sound.json"), path.join(B, "voice.wav"), path.join(B, "fx.wav")], { stdio: "inherit" });
const mixInputs = ["-i", path.join(B, "voice.wav"), "-i", path.join(B, "fx.wav")];
let mix = "[1]volume=0.55[f];[0][f]";
if (P.music) {
  mixInputs.push("-i", path.resolve(dir, P.music.src));
  mix = `[2]atrim=duration=${TOTAL},volume=${P.music.gain},afade=t=in:d=0.08,afade=t=out:st=${TOTAL - 0.64}:d=0.64[m];${mix}[m]`;
}
mix += `amix=inputs=${P.music ? 3 : 2}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11`;
execFileSync("ffmpeg", ["-v", "error", "-y", ...mixInputs, "-filter_complex", mix, "-ar", "48000", "-ac", "2", path.join(B, "audio.wav")]);

/* 4. the timeline for film.mjs */
const clips = {};
for (const [k, v] of Object.entries(P.clips)) { const f = path.resolve(dir, typeof v === "string" ? v : v.src); if (fs.existsSync(f)) clips[k] = typeof v === "string" ? f : { src: f, seconds: v.seconds, ...(v.raw ? { raw: true } : {}) }; }   // {src, seconds}: cut only the first seconds
// the narrator's loudness at 30 fps (the host's mouth) and the spoken words (the captions)
let env = [];
if (P.host) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", path.join(B, "voice.wav"), "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { maxBuffer: 1 << 28 });
  const n = raw.length >> 1, per = Math.round(8000 / 30);
  for (let i = 0; i + per <= n; i += per) { let q = 0; for (let j = i; j < i + per; j++) { const v = raw.readInt16LE(j * 2) / 32768; q += v * v; } env.push(+Math.min(1, Math.sqrt(q / per) * 5).toFixed(3)); }
}
// the presenter's mouth shapes: the letter being spoken at each frame (0 rest, 1 open, 2 round, 3 teeth, 4 closed)
let vis = [];
if (P.host) {
  const n = Math.ceil(TOTAL * 30) + 2; vis = new Array(n).fill(0);
  for (const w of WORDS) {
    const s_ = String(w.w ?? "").toLowerCase().replace(/[^a-z]/g, ""); if (!s_) continue;
    const f0 = Math.floor(w.t * 30), f1 = Math.max(f0 + 1, Math.ceil((w.e ?? w.t + 0.3) * 30));
    for (let f = f0; f < f1 && f < n; f++) { const c = s_[Math.min(s_.length - 1, Math.floor((f - f0) / (f1 - f0) * s_.length))]; vis[f] = "mbp".includes(c) ? 4 : "fv".includes(c) ? 3 : "ouw".includes(c) ? 2 : 1; }
  }
}
const words = P.captions ? WORDS.map((x) => ({ w: x.w, t: +x.t.toFixed(3), e: +(x.e ?? x.t + 0.3).toFixed(3) })) : null;
const tl = { W: P.W ?? 1920, H: P.H ?? 1080, tracker: P.tracker ?? null, capMode: P.capMode ?? null, capEm: P.capEm ?? null, capSize: P.capSize ?? null, capY: P.capY ?? null, clipSeconds: P.clipSeconds ?? 60, env, vis, words, punch: !!P.punch, mac: !!P.mac, logo: "C:/Users/Public/Zylo/public/logo.png", claudeSvg: fs.readFileSync(path.join(dir, "assets", "claude-mark.svg"), "utf8"), clips, scenes: out.map((s) => fixPaths(s)) };
function fixPaths(s) {   // screenshots are relative to the episode: every relative image path anywhere in the scene
  const walk = (v) => (typeof v === "string" ? (/\.(png|jpe?g|webp)$/i.test(v) && !path.isAbsolute(v) ? path.join(dir, v).replaceAll("\\", "/") : v) : Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
  if (P.allPaths) return walk(JSON.parse(JSON.stringify(s)));
  const j = JSON.parse(JSON.stringify(s));
  for (const v of j.yt ?? []) v.img = path.join(dir, v.img).replaceAll("\\", "/");
  if (j.img) j.img = path.join(dir, j.img).replaceAll("\\", "/");
  if (j.grid) j.grid = j.grid.map((g) => path.join(dir, g).replaceAll("\\", "/"));
  for (const pr of j.pairs ?? []) { pr.before = path.join(dir, pr.before).replaceAll("\\", "/"); pr.after = path.join(dir, pr.after).replaceAll("\\", "/"); }
  for (const st of j.stages ?? []) if (st.img) st.img = path.join(dir, st.img).replaceAll("\\", "/");
  if (j.fixImg) j.fixImg = path.join(dir, j.fixImg).replaceAll("\\", "/");
  if (j.hero?.img) j.hero.img = path.join(dir, j.hero.img).replaceAll("\\", "/");
  for (const p of j.pages ?? []) { if (p.img) p.img = path.join(dir, p.img).replaceAll("\\", "/"); if (p.frames) p.frames = path.join(dir, p.frames).replaceAll("\\", "/"); }
  return j;
}
fs.writeFileSync(path.join(B, "timeline.json"), JSON.stringify(tl, null, 1));
console.log(`length ${TOTAL.toFixed(1)} s (${Math.floor(TOTAL / 60)}:${String(Math.round(TOTAL % 60)).padStart(2, "0")}), ${out.length} scenes, ${events.length} sounds`);
for (const s of out) console.log(`  ${s.start.toFixed(2).padStart(6)}  ${s.type.padEnd(10)} ${s.headline?.text ?? s.big?.text ?? ""}`);
