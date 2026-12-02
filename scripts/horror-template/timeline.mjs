// THE STORY ENGINE's timing: a story is BEATS (one spoken line + the shots under it); this turns it into an exact
// timeline once each line's voice length is known. Cuts split each beat's time, so pace follows the voice.
// Pure JS: used by render-story.mjs (Node) and shipped to the page as JSON.

const GAP = 0.22;          // breath between lines
const TAIL = 0.18;         // a cut lands just after the line ends
const CHUNK_WORDS = 3;     // caption chunk size

/** caption chunks: split at punctuation, then into ~3 words, timed by character share of the line */
export function chunksFor(text, seconds) {
  const parts = text.split(/(?<=[.,!?…:])\s+/).flatMap((piece) => {
    const words = piece.split(/\s+/).filter(Boolean);
    const out = [];
    for (let i = 0; i < words.length; i += CHUNK_WORDS) {
      const rest = words.length - i;
      const take = rest === CHUNK_WORDS + 1 ? rest : CHUNK_WORDS;
      out.push(words.slice(i, i + take).join(' '));
      if (take !== CHUNK_WORDS) break;
    }
    return out;
  });
  const total = parts.reduce((n, p) => n + p.length, 0) || 1;
  let at = 0;
  return parts.map((p) => {
    const chunk = [Math.round(at * 100) / 100, p];
    at += (p.length / total) * seconds;
    return chunk;
  });
}

/**
 * story.beats: [{ say, speaker?, shots: [shot...], min?, pause?, step?: {title, detail}, sfx?: [[name, at, gain]] }]
 * lengths: Map(beat index -> voice seconds). Returns { duration, shots, speech, steps, glitches, stings, sfx, buzz }.
 */
export function buildTimeline(story, lengths) {
  const shots = [];
  const speech = [];
  const steps = [];
  const glitches = [];
  const stings = [];
  const sfx = [];
  const buzz = [];
  const clocks = [];
  let t = 0;
  story.beats.forEach((beat, index) => {
    const voice = beat.say ? lengths.get(index) ?? 1.5 : 0;
    const start = t + (beat.lead ?? 0);
    const span = Math.max(beat.min ?? 0, voice + TAIL + (beat.pause ?? 0), 0.6);
    if (beat.say) speech.push({ start, length: voice + 0.05, speaker: beat.speaker, text: beat.say, chunks: chunksFor(beat.say, voice), beat: index, key: beat.key, villain: Boolean(story.voices?.[beat.speaker]?.villain) });
    const weights = beat.shots.map((s) => s.w ?? 1);
    const sum = weights.reduce((a, b) => a + b, 0);
    let at = t;
    beat.shots.forEach((shot, i) => {
      const length = ((span + (beat.lead ?? 0)) * weights[i]) / sum;
      shots.push({ ...shot, start: at, end: at + length });
      if (shot.glitch) glitches.push([at, at + (shot.glitch === true ? 0.32 : shot.glitch)]);
      if (shot.sting) stings.push([at, shot.sting === true ? 0.3 : shot.sting]);
      if (shot.notify || shot.buzz) buzz.push(at + 0.05);
      at += length;
    });
    if (beat.clock) clocks.push([t, beat.clock]);
    if (beat.step) steps.push({ number: steps.length + 1, start: t, end: t + Math.max(2.6, span), ...beat.step });
    for (const [name, offset, gain] of beat.sfx ?? []) sfx.push([name, t + offset, gain]);
    t += span + (beat.lead ?? 0) + GAP;
  });
  // the end card
  const endStart = t;
  shots.push({ set: null, end: endStart + (story.endSeconds ?? 3.2), start: endStart, card: story.end });
  stings.push([endStart, 0.3]);
  glitches.push([endStart, endStart + 0.16]);
  return { duration: Math.round((endStart + (story.endSeconds ?? 3.2)) * 100) / 100, shots, speech, steps, glitches, stings, sfx, buzz, clocks };
}
