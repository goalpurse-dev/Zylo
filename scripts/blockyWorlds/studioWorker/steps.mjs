// Blocky Worlds STUDIO WORKER: the real steps of one run, as the Studio v3 drivers do them (engine/dev/studio/prepare.mjs
// + direct.mjs), but with the run's own script and the worker's keys. The Studio code in scripts/blockyWorlds/studio/ is
// IMPORTED, never changed here. Each step books its money on the Studio ledger L (studio/ledger.mjs) and every paid call
// is checked against the caps first (L.check, wrapped by runner.mjs).
//   makeSteps({ anthropicKey, elevenKey, cfg }) -> { voice, plan, mix, direct, final, outputs }
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { STUDIO } from "../../../supabase/functions/_shared/blockyWorlds/studio.js";
import { narratorFor } from "../engine/voice/eleven.mjs";
import { planVideo, checkTimeline, checkVisuals, checkSubjects } from "../engine/plan.mjs";
import { directStory } from "../engine/lib/director/index.js";
import { bedFromLoop, mixAudio } from "../engine/audio/mix.mjs";
import { sfxCues } from "../engine/lib/sfx.js";
import { simpleCues, AUDIO_SIMPLE } from "../engine/lib/audioPlan.js";
import { processTake } from "../studio/pace.mjs";
import { tightenTake } from "../studio/tighten.mjs";
import { voiceEndProblem } from "../studio/voiceEnd.mjs";
import { chunkedVoice } from "../studio/voiceChunks.mjs";
import { geminiTake } from "../studio/geminiVoice.mjs";
import { fixAnimalCast } from "../studio/castFix.mjs";
import { directVideo, derive, MODELS } from "../studio/agent.mjs";
import { assemble, allChecks } from "../studio/assemble.mjs";
import { shotMix } from "../studio/shotMix.mjs";
import { makeStudioBundle } from "../studio/bundle.mjs";
import { renderFinal, finalLimits, sheetMaxSec, RATE } from "../studio/render.mjs";
import { StudioStop } from "./runner.mjs";

const FF = process.env.FFMPEG ?? "ffmpeg";
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString()) || null;

export function makeSteps({ anthropicKey, elevenKey, geminiKey = null, geminiFor = null, cfg = STUDIO, deps = {} }) {
  if (MODELS.sonnet !== cfg.model) throw new Error(`studio/agent.mjs's Sonnet is ${MODELS.sonnet}, the launch config says ${cfg.model}`);
  return {
    /** the narration (Gemini for the accounts GEMINI_TTS_ACCESS lets in, else the ElevenLabs narrator IN CHUNKS:
     *  studio/voiceChunks.mjs), then the pace: always 1.25x, the pause cuts (studio/pace.mjs) and the Milo tightening */
    async voice({ script, dir, L, run = null, userId = null, log = () => {} }) {
      const narrator = narratorFor(cfg.narrator);
      const chars = script.lines.map((l) => String(l.text).trim()).join("\n").length;
      const out = path.join(dir, "voice");
      // GEMINI FIRST (owner 2026-12-16, owner-only: studio/geminiVoice.mjs): the same take files; ANY failure -> the
      // ElevenLabs narrator below (the money already spent stays booked)
      let made = null, gemini = null;
      const spec = geminiKey && geminiFor ? await geminiFor(userId ?? run?.user_id ?? null).catch(() => null) : null;
      if (spec) {
        try {
          made = await (deps.geminiTake ?? geminiTake)({ lines: script.lines, outDir: out, geminiKey, elevenKey, voice: spec,
            check: (usd) => L.check("voice", usd), book: (key, usd) => L.add(key, usd), log });
          gemini = made.gemini;
          log(`[voice] template=in-this-town provider=gemini model=${gemini.model} voice=${gemini.voice} audioSeconds=${gemini.audioSeconds} tokens=${gemini.tokens} usd=${gemini.usd} alignUsd=${gemini.alignUsd}`);
        } catch (e) {
          made = null;
          log(`[voice] template=in-this-town provider=gemini FAILED (${String(e?.message ?? e).slice(0, 200)}): falling back to ElevenLabs ${narrator.voiceName}`);
        }
      }
      // THE CHUNKED VOICE (owner 2026-11-21, after two runs failed VOICE_CUT): ~400-character chunks of whole lines, each
      // chunk's end checked; a cut chunk is made again ALONE (eleven_v3 once more, then eleven_multilingual_v2); joined
      // with natural gaps into one take. A cut never fails the video (the least-cut take is used and logged).
      if (!made) made = await (deps.chunkedVoice ?? chunkedVoice)({ lines: script.lines, outDir: out, apiKey: elevenKey, narrator,
        check: (usd) => L.check("voice", usd), book: (usd) => L.add("voice", usd), log });
      const v0 = await processTake({ outDir: out });
      // THE MILO TIGHTENING (owner 2026-11-18, studio/tighten.mjs): the real silences cut like the golden Milo take
      // (free; a failure keeps the take as processed)
      const t = tightenTake({ wav: v0.wav, words: v0.words, lines: script.lines, inPlace: true });
      const v = t.error || !t.duration ? v0 : { ...v0, wav: t.wav, words: t.words, duration: t.duration, tightened: t.removed };
      // THE END CHECK (owner 2026-11-20, studio/voiceEnd.mjs) on the joined take: information only now (each chunk was
      // checked and retaken on its own above)
      let endNote = null;
      try { endNote = voiceEndProblem({ wav: v.wav, words: v.words, duration: v.duration }); } catch (e) { endNote = `end check skipped: ${e?.message ?? e}`; }
      if (endNote) log(`voice: the joined take's end check says: ${endNote} (kept: the video goes on)`);
      if (made.cut) log(`voice: ${made.cut} chunk(s) still cut after every try: the least-cut take is used`);
      L.log({ step: "voice", chars, provider: gemini ? "gemini" : "elevenlabs", voice: gemini?.voice ?? narrator.voiceName, model: gemini?.model ?? narrator.model, gemini, speed: v.speed, duration: v.duration, pace: v.pace, tightened: v.tightened ?? 0,
        chunks: made.chunks.map((c) => ({ lines: `${c.lines[0]}-${c.lines.at(-1)}`, chars: c.chars, model: c.model, tries: c.tries.length, cut: c.cut, problem: c.problem })), retakes: made.retakes, fallbacks: made.fallbacks, endNote });
      return { wav: v.wav, words: v.words, duration: v.duration, chars, retakes: made.retakes, fallbacks: made.fallbacks, chunks: made.chunks.length };
    },
    /** the base plan (free): the real word timings + the free mock director; an animal cast as a person -> the pet */
    async plan({ script, card, words, lengthSec, dir }) {
      const direction = await directStory({ script, idea: card, provider: "mock" });
      const tl0 = await planVideo({ script, words, idea: card, lengthSec, direction, criticalMode: "report" });
      const castFixes = fixAnimalCast(tl0, script);
      fs.writeFileSync(path.join(dir, "base-timeline.json"), JSON.stringify(tl0));
      return { tl0, castFixes, checks: { timeline: checkTimeline(tl0).length, visuals: checkVisuals(tl0, script).length, subjects: checkSubjects(tl0).length } };
    },
    /** music A + the simple-look cues + the mix (local ffmpeg, audio only) */
    async mix({ tl0, script, voiceWav, dir }) {
      const music = path.join(dir, "music.wav"), file = path.join(dir, "mix.m4a");
      await bedFromLoop("A", tl0.duration, music, { tempo: AUDIO_SIMPLE.bedTempo });
      const cues = simpleCues(tl0, sfxCues(tl0), script);
      const a = await mixAudio({ voice: voiceWav, music, out: file, duration: tl0.duration, sfxCues: cues, musicUnderVoiceDb: AUDIO_SIMPLE.musicUnderVoiceDb });
      return { file, lufs: a?.lufs ?? null, cues: cues.length };
    },
    /** ONE Sonnet director for the whole story, ONE fix round (studio/agent.mjs); the reserve keeps the checks, the fix
     *  round and the final render funded inside the caps */
    async direct({ tl0, script, dir, L, log, builds = [] }) {
      const nCuts = Math.round((tl0.duration / 60) * 58);
      const reserve = { finalUsd: finalLimits(tl0, cfg.finalJobs).worstUsd, previewUsd: +(sheetMaxSec(nCuts) * RATE).toFixed(4), checkUsd: 0.06, fixUsd: 0.08 };
      // builds: the run's Studio builds (assets.mjs), each with its approved library entry when found; the brief lists them
      // as delimited data + the approved code (agent.mjs). An empty list still lets the director look up the creature itself.
      return directVideo({ tl0, script, out: dir, L, apiKey: anthropicKey, model: cfg.model, rounds: cfg.rounds, minutes: cfg.directorMinutes, effort: cfg.effort, reserve, log, ...(builds?.length ? { builds } : {}) });
    },
    /** the final timeline + every check; a line without a cut or a cut with invalid code never renders; then the final
     *  on RunPod (parallel frame-pack jobs) + the local encode and mux */
    async final({ plan, tl0, script, dir, L, mix }) {
      const shotRes = derive(plan, tl0);
      const badCode = Object.entries(shotRes).filter(([, r]) => !r.ok && !r.motionOnly);
      const { tl, problems } = assemble(tl0, plan);
      const ac = allChecks(tl, script, plan), mixStats = shotMix(plan, tl, shotRes);
      fs.writeFileSync(path.join(dir, "checks.json"), JSON.stringify({ ...ac, mix: mixStats }));
      const uncovered = problems.filter((p) => /no shot|no word|no line/.test(p));
      if (uncovered.length) throw new StudioStop("UNCOVERED", `${uncovered.length} line(s) without a cut: ${uncovered.slice(0, 5).join("; ")}`.slice(0, 600));
      if (badCode.length) throw new StudioStop("BAD_CODE", `${badCode.length} cut(s) with invalid code: ${badCode.map(([id, r]) => `${id}: ${r.errors?.[0]}`).join("; ")}`.slice(0, 600));
      const code = await makeStudioBundle({ timeline: tl, shots: Object.fromEntries(plan.shots.map((s) => [s.id, s.code])), assets: plan.assets, homes: plan.bible?.homes ?? {}, creatures: plan.creatures ?? [], captions: true });
      const fin = await renderFinal({ code, tl, out: path.join(dir, "final"), mix, jobs: cfg.finalJobs, L });
      if (!fin.ok) throw new StudioStop("RENDER_FAILED", String(fin.error ?? "the final render failed").slice(0, 1200));
      return { final: fin.final, frames: fin.frames, jobs: fin.jobs, wallSec: fin.wallSec, gate: ac.gate, cuts: ac.cuts, mix: mixStats.stats };
    },
    /** the files the page shows: the full final (re-encoded under the upload limit when needed), a light 720p copy, a poster */
    async outputs({ final, dir, maxBytes = cfg.maxUploadBytes }) {
      let file = final;
      for (const crf of [23, 26, 29, 32]) {
        if (fs.statSync(file).size <= maxBytes) break;
        const next = path.join(dir, `final_crf${crf}.mp4`);
        execFileSync(FF, ["-v", "error", "-y", "-i", final, "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf), "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", next]);
        file = next;
      }
      if (fs.statSync(file).size > maxBytes) throw new StudioStop("RENDER_FAILED", `the final is ${fs.statSync(file).size} bytes even at crf 32`);
      const web = path.join(dir, "web.mp4"), poster = path.join(dir, "poster.jpg");
      execFileSync(FF, ["-v", "error", "-y", "-i", file, "-vf", "scale=720:-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", web]);
      execFileSync(FF, ["-v", "error", "-y", "-ss", "0.8", "-i", file, "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "3", poster]);
      return { final: file, web, poster, durationSec: probe(file), bytes: fs.statSync(file).size };
    },
  };
}
