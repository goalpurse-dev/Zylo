// PROBLEMS IN PLAIN WORDS (owner 2026-11-29): what stops an In This Town video is shown BEFORE Generate in plain words,
// each with one-tap fixes ("Your script runs about 78 s: Shorten it / Make it a 90 s video"). The engine's own wording
// ("the script stayed shorter than 60 s after 3 tries...", "Blocky Worlds never names...") is never shown as it is: it goes
// to Maestro, who can read it; the person sees our sentence.
//   fixes: { label, ask } = a message for Maestro (onAsk) | { label, seconds, credits } = switch the video's length here
// The engine's rules (pace.js): over the most words is refused before any charge (a BLOCKER); under the words needed is
// fine (the engine adds lines and keeps every line as written): only a NOTE, never "trim it".
import { lengthFit, paceOf } from "../../supabase/functions/_shared/director/pace.js";

/** the script against the chosen length (In This Town): null when it fits, else { kind, blocks, text, fixes } */
export function lengthProblem(text, seconds, style, published = null) {
  const pace = paceOf(style, published), f = lengthFit(text, seconds, pace);
  if (f.status === "ok") return null;
  const lengthFix = f.fits ? [{ label: `Make it a ${f.fits.seconds} s video`, seconds: f.fits.seconds, credits: f.fits.credits }] : [];
  if (f.status === "long") {
    return { kind: "long", blocks: true, fit: f, text: `Your script runs about ${f.runs} s. A ${seconds} s video can run up to ${f.upTo} s.`,
      fixes: [{ label: "Shorten it", ask: `Make the script shorter: it has ${f.words} words (about ${f.runs} s) and a ${seconds} s video holds at most ${f.most} words. Cut or tighten lines, keep the story.` }, ...lengthFix] };
  }
  return { kind: "short", blocks: false, fit: f, text: `Your script runs about ${f.runs} s. We'll add a few lines to fill the ${seconds} s video (yours stay as written).`,
    fixes: [{ label: "Write the extra lines with Maestro", ask: `Make the script longer: it has ${f.words} words (about ${f.runs} s) and a ${seconds} s video needs ${f.need} to ${f.most} words. Add lines and keep the ones it has.` }, ...lengthFix] };
}

// engine / server words that never reach the screen as they are
const TECH = /\b(fitted|planner|pod|runpod|threejs|worker|tries to add lines|SCRIPT_[A-Z]+|STUDIO_[A-Z]+|QUALITY_GATE|null|undefined|stack|exception|Error:|blocky worlds)\b|[A-Z]{4,}_[A-Z_]+/i;

/**
 * Any refusal (a check problem, a failed run's reason or cause, a thrown error) -> { kind, text, fixes } in plain words.
 * `charged` says whether credits were taken (a failed run refunds them; a check refusal takes nothing).
 */
export function plainProblem(raw, { seconds = 60, charged = false } = {}) {
  const t = String(raw ?? "").trim(), after = charged ? "Your credits were given back." : "Nothing was charged.";
  if (!t) return { kind: "other", text: `It didn't work. ${after}`, fixes: [] };
  // too long for the length (the engine's blocker: "This script is about 76 s of voice; a 60 s video can run up to 72 s")
  const long = t.match(/about (\d+) s of voice; a (\d+) s video can run up to (\d+) s/i);
  if (long) return { kind: "long", text: `Your script runs about ${long[1]} s. A ${long[2]} s video can run up to ${long[3]} s. ${after}`, fixes: [{ label: "Shorten it", ask: `The script is too long for a ${long[2]} s video (about ${long[1]} s of voice, ${long[3]} s at most). Make it shorter: cut or tighten lines, keep the story.` }] };
  // the engine could not fill a short script ("stayed shorter than 60 s after 3 tries to add lines (145 words; 237 needed)")
  const short = t.match(/shorter than (\d+) s|could not be fitted to (\d+) s|SCRIPT_SHORT/i);
  if (short) {
    const s = Number(short[1] ?? short[2] ?? seconds), nums = t.match(/(\d+) words; (\d+) needed/);
    return { kind: "short", text: `Your script was too short for a ${s} s video, so it wasn't made. ${after}`, fixes: [{ label: "Make it longer", ask: `In This Town couldn't fill the script to ${s} s${nums ? ` (it has ${nums[1]} words; ${nums[2]} needed)` : ""}. Make it longer: add lines and keep the ones it has.` }] };
  }
  // a real game's or brand's name ("Uses "Piggy", a game platform's term. Blocky Worlds never names or copies a real game.")
  const game = t.match(/Uses "([^"]+)", a game/i);
  if (game) return { kind: "word", text: `Your script uses "${game[1]}" like the name of a real game. We can't name real games. ${after}`, fixes: [{ label: `Change "${game[1]}"`, ask: `Change the script so it never uses "${game[1]}" as the name of a game: reword it everywhere (the narration, the pictures and the title).` }] };
  // already plain (short, no engine words): keep it, and let Maestro fix it
  const plain = !TECH.test(t) && t.length <= 220;
  const text = plain ? (/(charged|given back|refund)/i.test(t) ? t : `${t.replace(/\.?$/, ".")} ${after}`) : `Something in the script stopped the video. ${after}`;
  return { kind: "other", text, fixes: [{ label: "Fix it for me", ask: `In This Town refused the video with this message (fix the script so it can be made, then tell me what you changed): ${t.slice(0, 300)}` }] };
}
