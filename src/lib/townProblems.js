// PROBLEMS IN PLAIN WORDS (owner 2026-11-29): what stops an In This Town video is shown in plain words, with the engine's
// REAL reason (never "something stopped the video") and a button only when there is a specific fix:
//   { label, ask }      a change Maestro makes to the script (only when the script is the problem)
//   { label, seconds }  switch the video's length here
//   { label, retry }    press Generate again (the same script: the problem was on our side or a busy moment)
//   { label, link }     a page that fixes it (credits)
// A daily limit, a paused service, an account limit: no button (nothing the person can press would help).
// The engine's own wording (stack traces, codes, "Blocky Worlds") never shows as it is; Maestro gets the raw text in its ask.
// The engine's length rules (pace.js): over the most words is refused before any charge (a BLOCKER); under the words
// needed is fine (the engine adds lines and keeps every line as written): only a NOTE, never "trim it".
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

const RETRY = { label: "Try again", retry: true };
// the engine's step names in its own messages -> what that step is, in plain words
const STEPS = [
  [/planner|director wrote no cut|plan(ning)? (failed|crashed)|storyboard/i, "Our shot planner crashed while planning your video"],
  [/voice|elevenlabs|narrat/i, "Making the voice failed"],
  [/render|gpu|pod|frames?/i, "The final render failed"],
  [/upload|storage/i, "Saving your video failed"],
  [/time ?out|took too long/i, "It took too long and was stopped"],
];
/** the first plain sentence of an engine message: no stack trace, no file paths, no codes (else null) */
export function plainHead(raw) {
  let t = String(raw ?? "").split(/\n|\s+at\s+(async\s+)?[\w.<>]+\s*\(/)[0];
  t = t.replace(/\b[A-Z]{3,}_[A-Z_]+\b:?\s*/g, "").replace(/[\w./\\-]*\.(m?js|ts|py)(:\d+)*\)?/g, "").replace(/\s+/g, " ").trim();
  // "the director wrote no cut: the Three.js planner failed: ..." -> keep the words before the technical tail
  const head = t.split(/:\s+(?=[a-z/._\\-]*[\\/._])/)[0].replace(/[:\s]+$/, "").trim();
  return head && !/[{}[\]<>]|undefined|null|stack|exception|threejs|three\.js|blocky worlds/i.test(head) ? head : null;
}

/**
 * Any refusal -> { kind, text, fixes } in plain words. `p` = { text (the server's reason or a check problem or an error
 * message), cause (the engine's own sentence, owner), kind (the server's failKind: story | quality | ours | busy | paused),
 * code (the error code) }, or just a string. `charged` = credits were taken (a failed run gives them back).
 */
export function plainProblem(p, { seconds = 60, charged = false } = {}) {
  const P = typeof p === "string" ? { text: p } : p ?? {};
  const t = String(P.text ?? "").trim(), cause = String(P.cause ?? "").trim(), code = String(P.code ?? "").toUpperCase(), kind = String(P.kind ?? "");
  const all = `${cause} ${t}`, after = charged ? "Your credits were given back." : "Nothing was charged.";
  const say = (s) => `${s.replace(/\s*\.?\s*$/, ".")} ${/(charged|given back|refund)/i.test(s) ? "" : after}`.trim();
  // THE SCRIPT IS THE PROBLEM: specific fixes
  const long = all.match(/about (\d+) s of voice; a (\d+) s video can run up to (\d+) s/i);
  if (long) return { kind: "long", text: say(`Your script runs about ${long[1]} s. A ${long[2]} s video can run up to ${long[3]} s`), fixes: [{ label: "Shorten it", ask: `The script is too long for a ${long[2]} s video (about ${long[1]} s of voice, ${long[3]} s at most). Make it shorter: cut or tighten lines, keep the story.` }] };
  const short = all.match(/shorter than (\d+) s|could not be fitted to (\d+) s/i) ?? (code === "SCRIPT_SHORT" ? [] : null);
  if (short) {
    const s = Number(short[1] ?? short[2] ?? seconds), nums = all.match(/(\d+) words; (\d+) needed/);
    return { kind: "short", text: say(`Your script was too short for a ${s} s video${nums ? ` (${nums[1]} words; ${nums[2]} needed)` : ""}, so it wasn't made`), fixes: [{ label: "Make it longer", ask: `In This Town couldn't fill the script to ${s} s${nums ? ` (it has ${nums[1]} words; ${nums[2]} needed)` : ""}. Make it longer: add lines and keep the ones it has.` }] };
  }
  const game = all.match(/Uses "([^"]+)", a game/i);
  if (game) return { kind: "word", text: say(`Your script uses "${game[1]}" like the name of a real game. We can't name real games`), fixes: [{ label: `Change "${game[1]}"`, ask: `Change the script so it never uses "${game[1]}" as the name of a game: reword it everywhere (the narration, the pictures and the title).` }] };
  if (kind === "story" || /couldn't (build|show|film)|can't film|isn't in our block world/i.test(all)) {
    const reason = plainHead(t) ?? plainHead(cause) ?? "Our builder couldn't show something your story needs";
    return { kind: "story", text: say(reason), fixes: [{ label: "Fix it for me", ask: `In This Town couldn't make the video: ${(cause || t).slice(0, 300)}. Change the script so everything in it can be shown, then tell me what you changed.` }] };
  }
  // THE FREE VIDEO's refusals (the engine, 2026-11-29): busy over the $40 day, or the email not confirmed yet: its sentence, no button
  if (code === "BUSY" || /free videos are busy/i.test(all)) return { kind: "busy", text: plainHead(t) ?? "Free videos are busy right now, try again later.", fixes: [] };
  if (code === "NOT_READY" || /confirm your email|real email address/i.test(all)) return { kind: "limit", text: plainHead(t) ?? t, fixes: [] };
  // LIMITS AND MONEY: the plain sentence, and only a button that helps
  if (/^(LIMIT|RATE|DAILY|TOO_MANY)/.test(code) || /today's \d+ (finished )?videos|videos? (a|per) day|daily limit|come back tomorrow|try again (tomorrow|in \d+)|at a time/i.test(all)) return { kind: "limit", text: plainHead(t) ?? t, fixes: [] };
  if (code === "CREDITS" || /not enough credits|you have \d+ credits|credits left/i.test(all)) return { kind: "credits", text: plainHead(t) ?? "You don't have enough credits for this video.", fixes: [{ label: "Get credits", link: "/pricing" }] };
  if (code === "UPGRADE" || /paid plan/i.test(all)) return { kind: "plan", text: "This video needs a paid plan.", fixes: [{ label: "See plans", link: "/pricing" }] };
  if (kind === "paused" || /out of credit|paused/i.test(all)) return { kind: "paused", text: say(plainHead(cause) ?? plainHead(t) ?? "Video making is paused on our side for a moment"), fixes: [] };
  if (kind === "busy") return { kind: "busy", text: say(plainHead(t) ?? "All our video machines were busy, so your video couldn't start in time"), fixes: [RETRY] };
  if (kind === "quality" || code === "QUALITY_GATE") return { kind: "quality", text: say("Some shots didn't come out right, so we stopped before the final video"), fixes: [RETRY, { label: "Simplify the scenes", ask: `In This Town stopped the video because some shots didn't come out right${cause ? ` (${cause.slice(0, 200)})` : ""}. Make the scenes simpler to show: fewer things at once, plainer actions, keep the story.` }] };
  // OUR SIDE: the engine's real step, in plain words (its own sentence when it is plain)
  const step = STEPS.find(([re]) => re.test(all))?.[1];
  const head = plainHead(cause);
  if (kind === "ours" || charged || step) return { kind: "ours", text: say(`${step ?? head ?? "Something broke on our side while making your video"}. It's on our side, not your script`), fixes: [RETRY] };
  // a check before any charge, already in plain words: it names what to change, so Maestro can fix it
  const plain = plainHead(t);
  if (plain) return { kind: "check", text: say(plain), fixes: [{ label: "Fix it for me", ask: `In This Town won't make the video yet: ${t.slice(0, 300)}. Fix the script so it can be made, then tell me what you changed.` }] };
  return { kind: "ours", text: say("Something broke on our side before your video started. It's not your script"), fixes: [RETRY] };
}
