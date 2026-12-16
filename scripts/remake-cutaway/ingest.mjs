// An OWNER-RECORDED narration as the episode's one take ($0, nothing sent anywhere): lines.json "external" (the audio)
// + audio/words.json (local whisper word timings, whwords.py) -> build/voice/take.<hash>.mp3 + .json (character timings
// in ElevenLabs' alignment shape) + take.meta.json, so build.mjs times scenes and captions to the real recording.
// The SCRIPT's words are used (spelling, punctuation), each matched to the recognised word it was heard as.
//   node ingest.mjs <episode dir>
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const dir = path.resolve(process.argv[2] ?? ".");
const L = JSON.parse(fs.readFileSync(path.join(dir, "lines.json"), "utf8"));
const heard = JSON.parse(fs.readFileSync(path.join(dir, "audio", "words.json"), "utf8"));
const out = path.join(dir, "build", "voice"); fs.mkdirSync(out, { recursive: true });
let text = ""; const offsets = {};
L.lines.forEach((b, i) => { if (i) text += b.para ? "\n\n" : " "; offsets[b.id] = text.length; text += b.say; });
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, "");
// script words with their character spans
const sw = []; { const re = /\S+/g; let m; while ((m = re.exec(text))) sw.push({ w: m[0], a: m.index, z: m.index + m[0].length, n: norm(m[0]) }); }
// heard words, glued where whisper split one script word ("in -this -town", "tryxevo .com")
const hw = [];
for (const x of heard) {   // a token that starts with "." or "-" (".com", ".2", "-minute") belongs to the word before it
  const n = norm(x.w); if (!n) continue;
  if (hw.length && /^[.\-]/.test(x.w.trim())) { const p = hw.at(-1); p.w += x.w; p.n += n; p.e = x.e; } else hw.push({ ...x, n });
}
// align by letters: each script word takes heard words until its letters are covered (tolerant: names are misheard)
let j = 0;
for (const s of sw) {
  if (j >= hw.length) break;
  let got = "", t = hw[j].t, e = hw[j].e;
  while (j < hw.length) {
    got += hw[j].n; e = hw[j].e; j++;
    if (got.length >= s.n.length - 1 || (j < hw.length && s.n.startsWith(got + hw[j].n) === false && got.length >= s.n.length * 0.6)) break;
  }
  s.t = t; s.e = e;
}
// any word left without time: spread between its neighbours
for (let i = 0; i < sw.length; i++) if (sw[i].t == null) { const p = sw[i - 1], q = sw.slice(i).find((x) => x.t != null); sw[i].t = p ? p.e : 0; sw[i].e = q ? q.t : sw[i].t + 0.3; }
const ch = [...text], st = new Array(ch.length).fill(0), en = new Array(ch.length).fill(0);
sw.forEach((s, i) => { const n = s.z - s.a, d = Math.max(0.02, s.e - s.t); for (let k = 0; k < n; k++) { st[s.a + k] = +(s.t + d * k / n).toFixed(3); en[s.a + k] = +(s.t + d * (k + 1) / n).toFixed(3); } const nx = sw[i + 1]; for (let k = s.z; k < (nx ? nx.a : ch.length); k++) { st[k] = s.e; en[k] = nx ? nx.t : s.e; } });
const h = crypto.createHash("sha1").update(`external|${fs.statSync(path.join(dir, L.external)).size}|${text}`).digest("hex").slice(0, 8);
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(dir, L.external), "-c:a", "libmp3lame", "-b:a", "192k", "-ar", "44100", path.join(out, `take.${h}.mp3`)]);
fs.writeFileSync(path.join(out, `take.${h}.json`), JSON.stringify({ characters: ch, character_start_times_seconds: st, character_end_times_seconds: en }));
fs.writeFileSync(path.join(out, "take.meta.json"), JSON.stringify({ hash: h, offsets }));
const bad = sw.filter((s, i) => i && s.t < sw[i - 1].t);
console.log(`ingest: ${sw.length} script words on ${hw.length} heard words, ${bad.length} out of order; last word "${sw.at(-1).w}" at ${sw.at(-1).t}-${sw.at(-1).e} s`);
for (const id of Object.keys(offsets)) { const s = sw.find((x) => x.a >= offsets[id]); console.log(`  line ${id} at ${s.t.toFixed(2)} s: ${s.w}`); }
