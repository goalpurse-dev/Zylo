// WHERE EVERYONE IS (owner 2026-12-03: "the villain jumps between places with no explanation"). The writer states on
// every beat where you are and where he is (`where: { you, him, him2? }`); this check walks the script and:
// - rejects a villain who changes area without a `move` beat, or moves to an area that isn't connected (set-menu LINKS)
// - rejects you jumping to an unconnected area, a shot of a place you aren't in, or him drawn where he isn't
// - makes every move shown or heard: footsteps / stairs / door get their sounds added here; shadow gets a shadow
//   pass added; empty needs a shot of the now-empty spot; seen needs him on screen while he moves
// - a second villain or a "he was somewhere else all along" twist must be declared, set up early and revealed
import { PLACE_AREAS, linked } from '../set-menu.js';

export const MOVE_HOWS = ['footsteps', 'stairs', 'door', 'shadow', 'empty', 'seen'];
const MOVE_SOUNDS = {
  footsteps: [['footstep', 0.2, 0.25], ['footstep', 0.7, 0.25], ['footstep', 1.2, 0.22]],
  stairs: [['creak', 0.1, 0.3], ['footstep', 0.5, 0.25], ['footstep', 1.0, 0.25]],
  door: [['creak', 0.2, 0.35]],
};

/** who a shot draws: 'him' (the villain: actions without `who`, or who VILLAIN, or the place's own figure), 'him2' */
export function drawnIn(shot) {
  const out = new Set();
  if (shot.o?.threat) out.add('him');
  for (const a of shot.act ?? []) {
    if (!a.who || a.who === 'VILLAIN') out.add('him');
    if (a.who === 'VILLAIN2') out.add('him2');
  }
  return out;
}
const skip = (s) => s.recap || s.panel?.kind === 'flashback';

/**
 * beats (cleaned, with where / move) -> { problems, notes, end: { you, him, him2 } }. Adds move sounds and shadow
 * passes to the beats in place. start = the last episode's end positions.
 */
export function checkWhereabouts(beats, { twist = null, start = {}, episode = 1 } = {}) {
  const problems = [];
  const notes = [];
  const pos = { you: start.you ?? null, him: start.him ?? null, him2: start.him2 ?? null };
  const usedTwo = beats.some((b) => b.where?.him2 || b.shots.some((s) => drawnIn(s).has('him2')));
  beats.forEach((b, i) => {
    const n = `beat ${i + 1}`;
    // the opening hook is a flash-forward (flash: true): not part of the walk
    if (b.flash || b.shots.every(skip)) return;
    const next = { you: b.where?.you ?? pos.you, him: b.where?.him ?? pos.him, him2: b.where?.him2 ?? pos.him2 };
    if (!next.you) problems.push(`${n}: say where you are ("where": {"you": area})`);
    if (!next.him) problems.push(`${n}: say where he is ("where": {"him": area}, or "unknown" before he is first seen)`);
    if (pos.you && next.you && !linked(pos.you, next.you)) problems.push(`${n}: you go from ${pos.you} to ${next.you}, which don't connect: go through the areas in between`);
    const moved = {};
    for (const who of ['him', 'him2']) {
      const from = pos[who];
      const to = next[who];
      if (!from || from === to) continue;
      if (from === 'unknown') continue; // his first appearance
      const label = who === 'him' ? 'he' : 'the second one';
      if (to === 'unknown') { problems.push(`${n}: ${label} can't just vanish from ${from}: say where he goes (a move to a connected area)`); continue; }
      const mv = b.move?.who === who ? b.move : null;
      if (!mv) { problems.push(`${n}: ${label} goes from ${from} to ${to} with no move: add "move": {"who": "${who}", "to": "${to}", "how": one of ${MOVE_HOWS.join('/')}} and show it or let us hear it`); continue; }
      if (!linked(from, to)) { problems.push(`${n}: ${label} moves from ${from} to ${to}, which don't connect: one connected area per move`); continue; }
      moved[who] = from;
      if (MOVE_SOUNDS[mv.how]) {
        b.sfx = [...(b.sfx ?? []), ...MOVE_SOUNDS[mv.how]].slice(0, 6);
        notes.push(`${n}: ${mv.how} sounds added for his move`);
      } else if (mv.how === 'shadow') {
        const s = b.shots.find((x) => !skip(x) && PLACE_AREAS[x.set].shows.some((a) => a === from || a === to));
        if (!s) problems.push(`${n}: a shadow move needs a shot of ${from} or ${to}`);
        else if (!s.act?.some((a) => a.a === 'shadowPass')) { s.act = [...(s.act ?? []), { a: 'shadowPass', x: 360, y: 900, size: 1, side: 1, speed: 1, light: 0.6, from: 0, to: 1 }].slice(0, 2); notes.push(`${n}: shadow pass added for his move`); }
      } else if (mv.how === 'empty') {
        if (!b.shots.some((s) => !skip(s) && PLACE_AREAS[s.set].shows.includes(from) && !drawnIn(s).has(who))) problems.push(`${n}: an "empty" move needs a shot of ${from} with nobody there`);
      } else if (mv.how === 'seen') {
        if (!b.shots.some((s) => drawnIn(s).has(who))) problems.push(`${n}: a "seen" move needs him on screen while he moves`);
      }
    }
    pos.you = next.you; pos.him = next.him; pos.him2 = next.him2;
    for (const s of b.shots) {
      if (skip(s)) continue;
      const place = PLACE_AREAS[s.set];
      if (!place) continue;
      if (!place.remote && pos.you && !place.area.includes(pos.you)) problems.push(`${n}: you are in ${pos.you} but ${s.set} is in ${place.area.join('/')}`);
      for (const who of drawnIn(s)) {
        const ok = [pos[who], moved[who]].filter(Boolean);
        if (!ok.some((a) => place.shows.includes(a))) problems.push(`${n}: ${who === 'him' ? 'he is' : 'the second one is'} drawn in ${s.set} (${place.shows.join('/')}) but the script has him in ${pos[who] ?? 'no area'}`);
      }
    }
  });
  // the opening hook is a flash-forward: what it shows must happen later in this episode (where he is drawn in it)
  const later = new Set(beats.filter((b) => !b.flash).flatMap((b) => [b.where?.him, b.where?.him2]).filter(Boolean));
  beats.forEach((b, i) => {
    if (!b.flash) return;
    for (const s of b.shots) {
      if (!drawnIn(s).size) continue;
      const shows = PLACE_AREAS[s.set]?.shows ?? [];
      if (!shows.some((a) => later.has(a))) problems.push(`beat ${i + 1}: the opening hook shows him in ${s.set} (${shows.join('/')}), but he never gets there in this episode: make the hook a moment from later in the episode`);
    }
  });
  // twists must read as twists: declared, set up early, revealed clearly
  const third = (k) => Math.ceil(beats.length * k);
  if (usedTwo) {
    if (twist?.kind !== 'two') problems.push('there is a second villain (him2 / VILLAIN2) but no "twist": {"kind": "two", "setup": beat, "reveal": beat}');
    else {
      if (!(episode > 1 && twist.earlier) && !(twist.setup >= 1 && twist.setup <= third(0.4))) problems.push(`the second villain must be set up early: a clue in beats 1-${third(0.4)} ("setup")`);
      const r = beats[twist.reveal - 1];
      if (!r || !r.shots.some((s) => drawnIn(s).has('him2'))) problems.push('the reveal beat must show the second one on screen ("reveal" = a beat with a VILLAIN2 action)');
    }
  }
  if (twist?.kind === 'elsewhere') {
    if (!(episode > 1 && twist.earlier) && !(twist.setup >= 1 && twist.setup <= third(0.5))) problems.push(`"he was somewhere else all along" needs a clue early: "setup" in beats 1-${third(0.5)}`);
    if (!(twist.reveal > (twist.setup ?? 0) && twist.reveal <= beats.length)) problems.push('the "elsewhere" twist needs a "reveal" beat after the setup');
  }
  return { problems, notes, end: { ...pos } };
}
