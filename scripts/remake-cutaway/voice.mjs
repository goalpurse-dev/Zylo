// Remake 02 voice: every line of lines.json through ElevenLabs (with word timings), cached per line + wording.
//   node voice.mjs <episode dir> [--spend-ok <usd>]
// Writes <dir>/build/voice/<id>.<hash>.mp3 + .json (character alignment). The key comes from .env.local (never printed).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const dir = path.resolve(process.argv[2] ?? ".");
const so = process.argv.indexOf("--spend-ok");
const spendOk = so > 0 ? Number(process.argv[so + 1]) || 0 : 0;   // (indexOf -1 once read argv[0] and spent without asking)
const L = JSON.parse(fs.readFileSync(path.join(dir, "lines.json"), "utf8"));
const V = L.voice, out = path.join(dir, "build", "voice");
fs.mkdirSync(out, { recursive: true });
if (L.continuous) {
  // ONE TAKE: the whole script in one request, so it flows like one person talking. A line with para:true starts a new
  // paragraph (a natural, longer breath). take.meta.json keeps where each line starts in the text.
  let text = "";
  const offsets = {};
  L.lines.forEach((b, i) => { if (i) text += b.para ? "\n\n" : " "; offsets[b.id] = text.length; text += b.say; });
  const h = crypto.createHash("sha1").update(`${V.id}|${V.model}|${V.stability}|${V.style}|${V.speed}|${text}`).digest("hex").slice(0, 8);
  const f = path.join(out, `take.${h}`);
  if (!fs.existsSync(f + ".mp3")) {
    const cost = text.length * 0.0002;
    console.log(`one take, ${text.length} characters, about $${cost.toFixed(2)}`);
    if (cost > spendOk) { console.log(`run again with --spend-ok ${Math.ceil(cost * 100) / 100}`); process.exit(2); }
    const env = fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8");
    const key = env.match(/^ELEVENLABS_KEY=(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${V.id}/with-timestamps?output_format=mp3_44100_192`, {
      method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: V.model, voice_settings: { stability: V.stability, similarity_boost: V.similarity, style: V.style, speed: V.speed, use_speaker_boost: true } }),
    });
    if (!r.ok) { console.log(`take: ${r.status} ${(await r.text()).slice(0, 300)}`); process.exit(1); }
    const j = await r.json();
    fs.writeFileSync(f + ".mp3", Buffer.from(j.audio_base64, "base64"));
    fs.writeFileSync(f + ".json", JSON.stringify(j.alignment ?? j.normalized_alignment));
  } else console.log("one take: already voiced");
  fs.writeFileSync(path.join(out, "take.meta.json"), JSON.stringify({ hash: h, offsets }));
  process.exit(0);
}
const hash = (b) => crypto.createHash("sha1").update(`${V.id}|${V.model}|${V.stability}|${V.style}|${V.speed}|${b.say}${b.take ? `|take${b.take}` : ""}`).digest("hex").slice(0, 8);
const fileOf = (b) => path.join(out, `${b.id}.${hash(b)}`);
const todo = L.lines.filter((b) => !fs.existsSync(fileOf(b) + ".mp3"));
const chars = todo.reduce((a, b) => a + b.say.length, 0), cost = chars * 0.0002;
console.log(`${todo.length} lines to voice, ${chars} characters, about $${cost.toFixed(2)}`);
if (todo.length && cost > spendOk) { console.log(`run again with --spend-ok ${Math.ceil(cost * 100) / 100}`); process.exit(2); }

const env = fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8");
const key = env.match(/^ELEVENLABS_KEY=(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
const prev = (i) => L.lines[i - 1]?.say, next = (i) => L.lines[i + 1]?.say;
for (const b of todo) {
  const i = L.lines.indexOf(b);
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${V.id}/with-timestamps?output_format=mp3_44100_192`, {
    method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text: b.say, model_id: V.model, previous_text: b.take ? undefined : prev(i), next_text: b.take ? undefined : next(i), seed: b.take ? 1000 + b.take : undefined,
      voice_settings: { stability: V.stability, similarity_boost: V.similarity, style: V.style, speed: V.speed, use_speaker_boost: true } }),
  });
  if (!r.ok) { console.log(`line ${b.id}: ${r.status} ${(await r.text()).slice(0, 300)}`); process.exit(1); }
  const j = await r.json();
  fs.writeFileSync(fileOf(b) + ".mp3", Buffer.from(j.audio_base64, "base64"));
  fs.writeFileSync(fileOf(b) + ".json", JSON.stringify(j.normalized_alignment ?? j.alignment));
  console.log(`line ${b.id} ok`);
}
