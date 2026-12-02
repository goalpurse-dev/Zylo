import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SETS } from './sets.js';
import { buildTimeline, chunksFor } from './timeline.mjs';

const IDS = ['under-the-bed', 'doorbell-cam', 'baby-monitor', 'back-seat', 'last-train', 'grandmas-rules', 'voicemail'];

test('caption chunks start at 0, stay short and keep every word', () => {
  const chunks = chunksFor('You stand up. Slowly. Out to the landing.', 2.4);
  assert.equal(chunks[0][0], 0);
  assert.ok(chunks.every(([, c]) => c.split(' ').length <= 4));
  assert.equal(chunks.map(([, c]) => c).join(' '), 'You stand up. Slowly. Out to the landing.');
});

for (const id of IDS) {
  test(`${id}: every shot is a real set, cuts stay quick, lines never overlap, it ends on its card`, async () => {
    const { story } = await import(`./stories/${id}.mjs`);
    const lengths = new Map(story.beats.map((b, i) => [i, b.say.length * 0.055]));
    const T = buildTimeline(story, lengths);
    for (const s of T.shots.slice(0, -1)) {
      assert.ok(SETS[s.set], `${id}: unknown set ${s.set}`);
      assert.ok(s.end - s.start <= 3.2, `${id}: a ${(s.end - s.start).toFixed(2)} s shot at ${s.start.toFixed(1)} s`);
    }
    for (const [i, line] of T.speech.entries()) assert.ok(line.start + line.length <= (T.speech[i + 1]?.start ?? T.duration));
    assert.equal(T.shots.at(-1).card.title, story.end.title);
    assert.ok(T.duration > 25 && T.duration < 70, `${id}: ${T.duration} s`);
    assert.ok(T.glitches.length >= 3, 'at least three glitch hits');
  });
}
