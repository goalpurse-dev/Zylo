// Gemini voice samples for the owner to pick from (2026-12-14). One short take per candidate in
// supabase/functions/_shared/voice/voiceConfig.js, using a REAL line from that template; one at a time (no parallel jobs).
// A PAID call per clip (~$0.0015-0.0023 per 10 s): runs only with --yes. Never remakes a file that exists, and never
// goes past 35 clips in the folder. Writes LIST.md (what each file is + the real seconds and cost).
//   node scripts/voice/geminiSamples.mjs --yes
import fs from "node:fs";
import path from "node:path";
import { VOICE_CONFIG } from "../../supabase/functions/_shared/voice/voiceConfig.js";
import { geminiSpeak } from "../../supabase/functions/_shared/voice/provider.js";

const ROOT = "C:/Users/Public/Zylo";
const OUT = path.join(ROOT, "artifacts/voice-samples-2026-12-14");
const MAX_CLIPS = 35;

// a real line from each template (source in brackets); kept short so every take stays under 10 s
export const LINES = {
  "scary-stories": "His phone is calling you. The guard’s number. You don’t answer. You call the police.", // part3-episode.mjs
  "scary-stories-villain": "<breath> Forty seconds... is a long time.", // part3-episode.mjs, AT YOUR DOOR
  "nightmare-wheel": "Your phone keeps getting texts from an unknown number. Never say her name three times.", // pool.mjs + a card
  "nightmare-wheel-names": "Bloody Mary... Chupacabra... Dullahan.", // the wheel's character cards
  "reddit-story": "My neighbor keeps mowing a few inches more of my lawn every week, so I started measuring it at night.", // showcase reddit-modern-lava
  "document-story": "The Great Emu War. Western Australia, 1932. Farmers near Campion had a problem.", // showcase doc-emu-war
  "cutaway": "If you dig a gap and lay a plank across, you have a bridge. But a car rolls onto the plank, and it snaps.", // Cutaway bridge run
  "long-form": "You're gripping a shield, screaming down a hillside toward a shieldwall, and two long curved horns jut off your helmet.", // Long Form myth-vs-reality
  "ai-cooking": "Wait — this garlic butter pasta? Life changing. You NEED to make this right now.", // cooking-voice-preview SAMPLE_TEXT
};

const key = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").match(/^GEMINI_API_KEY=(.+)$/m)?.[1]?.trim();
if (!process.argv.includes("--yes")) { console.log("paid: add --yes"); process.exit(1); }
if (!key) throw new Error("GEMINI_API_KEY missing in .env.local");
fs.mkdirSync(OUT, { recursive: true });

const rows = [];
const wavCount = () => fs.readdirSync(OUT).filter((f) => f.endsWith(".wav")).length;
let spent = 0, spent2027 = 0, seconds = 0;
for (const [template, t] of Object.entries(VOICE_CONFIG)) {
  const line = LINES[template];
  for (const [i, cand] of (t.candidates ?? []).entries()) {
    const file = `${template}_${i + 1}_${cand.voice}.wav`;
    const row = { file, template: t.label, model: t.gemini.model, voice: cand.voice, style: cand.style, line };
    if (fs.existsSync(path.join(OUT, file))) { rows.push({ ...row, note: "already made (not remade)" }); continue; }
    if (wavCount() >= MAX_CLIPS) { console.log(`stop: ${MAX_CLIPS} clips`); break; }
    try {
      const take = await geminiSpeak({ apiKey: key, text: line, voice: cand.voice, style: cand.style, model: t.gemini.model });
      fs.writeFileSync(path.join(OUT, file), take.wav);
      spent += take.usd; spent2027 += take.usdFrom2027; seconds += take.seconds;
      rows.push({ ...row, seconds: take.seconds, tokens: take.tokens, usd: take.usd });
      console.log(`${file}  ${take.seconds.toFixed(1)} s  ${take.tokens} tokens  $${take.usd}`);
    } catch (e) {
      rows.push({ ...row, note: `FAILED: ${String(e.message).slice(0, 160)}` });
      console.log(`${file}  FAILED ${String(e.message).slice(0, 160)}`);
    }
  }
}

const md = [
  "# Gemini voice samples, 2026-12-14",
  "",
  `${rows.filter((r) => r.seconds).length} Gemini clips, ${seconds.toFixed(1)} s of audio, $${spent.toFixed(4)} at today's price ($${spent2027.toFixed(4)} at the 2027 price).`,
  "To choose: copy the voice + style into that template's `gemini` in supabase/functions/_shared/voice/voiceConfig.js.",
  "",
  "| File | Template | Model | Voice | Style | Seconds | Cost | Line |",
  "|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.file} | ${r.template} | ${r.model} | ${r.voice} | ${r.style} | ${r.seconds?.toFixed(1) ?? r.note} | ${r.usd != null ? "$" + r.usd : ""} | ${r.line} |`),
  "",
];
fs.writeFileSync(path.join(OUT, "LIST.md"), md.join("\n"));
console.log(`done: ${seconds.toFixed(1)} s, $${spent.toFixed(4)} (2027 price $${spent2027.toFixed(4)})`);
