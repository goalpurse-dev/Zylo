import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEpisode, fingerprint, similarity } from './validate.mjs';
import { varietyFor } from './write.mjs';
import { story as voicemail } from '../stories/voicemail.mjs';
import { story as nightShift } from '../stories/night-shift.mjs';

const ctx = (o = {}) => ({ scenario: 'voicemail', episode: 1, episodes: 3, title: 'VOICEMAIL', recent: [], ...o });

test('a finished story passes as written; the end card and the hook are forced', () => {
  const r = validateEpisode({ ...voicemail, title: 'Voicemail', memory: { happened: ['a'], cliffhanger: 'b' } }, ctx());
  // the finished stories predate the action library: the only problem is that the villain has no actions
  assert.deepEqual(r.problems, ['the villain does nothing: give shots villain actions (act)']);
  assert.deepEqual(r.story.end, { title: 'VOICEMAIL', sub: 'PART 2 →', cta: 'FOLLOW FOR PART 2' });
  assert.equal(r.story.beats[0].shots[0].glitch, true);
  assert.ok(r.words > 90);
  assert.deepEqual(r.memory.villainLines, ['Your turn.']);
});

test('broken scripts are repaired: unknown places, options, actions, speakers and sounds', () => {
  const r = validateEpisode({
    title: 'x', villain: { look: 'robot', coat: 'red' },
    voices: { HIM: { villain: true } },
    beats: [{ say: 'One.', speaker: 'NOBODY', sfx: [['explosion', 0, 1], ['creak', 0.5, 9]], shots: [{ set: 'moonBase', o: { threat: 1, lasers: 5 }, zoom: 9, act: [{ a: 'teleports behind you', x: 2000 }] }] }],
  }, ctx({ episode: 2 }));
  const shot = r.story.beats[1].shots[0];
  assert.equal(shot.set, 'voicemailPhone');
  assert.equal(shot.zoom, 4);
  assert.deepEqual(shot.o, {});
  assert.equal(shot.act[0].a, 'jerkyApproach');
  assert.equal(r.story.beats[1].speaker, undefined);
  assert.deepEqual(r.story.beats[1].sfx, [['creak', 0.5, 0.8]]);
  assert.equal(r.story.villain.look, 'hair', 'the story keeps its own villain look');
  assert.ok(r.story.beats[0].shots.every((s) => s.recap), 'episode 2 opens on PREVIOUSLY');
  assert.equal(r.wishes[0].wanted, 'teleports behind you');
  assert.ok(r.problems.some((p) => /spoken lines/.test(p)));
  assert.ok(r.problems.some((p) => /villain never speaks/.test(p)));
});

test('the duplicate guard catches a re-told episode; the last episode ends on THE END', () => {
  const a = validateEpisode({ ...nightShift.episodes[2], ...nightShift, beats: nightShift.episodes[2].beats }, { scenario: 'night-shift', episode: 3, episodes: 3, title: 'NIGHT SHIFT', recent: [] });
  assert.equal(a.story.end.sub, 'THE END');
  const b = validateEpisode({ ...nightShift, beats: nightShift.episodes[2].beats }, { scenario: 'night-shift', episode: 3, episodes: 3, title: 'NIGHT SHIFT', recent: [a.fingerprint] });
  assert.ok(b.problems.some((p) => /too close/.test(p)));
  assert.equal(similarity(fingerprint(a.story), fingerprint(a.story)), 1);
});

test('every run gets its own variety picks', () => {
  const a = varietyFor(1, 'voicemail');
  const b = varietyFor(2, 'voicemail');
  assert.notDeepEqual(a, b);
  assert.equal(a.mustUseActions.length, 3);
});

test('continuity: later episodes keep the villain and the clock; each story has its own villain look', () => {
  const one = validateEpisode({ ...voicemail, villain: { look: 'hat', coat: '#2a1c1c' } }, ctx());
  assert.deepEqual([one.story.villain.look, one.story.villain.coat, one.story.villain.hair], ['hair', '#2a1c1c', '#2a1d16'], 'the story look wins; the writer only picks the coat');
  assert.match(one.memory.endClock, /^\d{2}:\d{2}$/);
  assert.ok(one.memory.endClock > one.story.clock);
  const two = validateEpisode({ ...voicemail, clock: '00:05', villain: { coat: '#ffffff' } }, ctx({ episode: 2, previousVillain: one.memory.villain, previousEndClock: one.memory.endClock }));
  assert.deepEqual(two.story.villain, one.memory.villain);
  assert.equal(two.story.clock, one.memory.endClock, 'the clock never goes back');
});
