import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opening, sampleMotion, sampleOverlays } from './motion.mjs';
import { speech } from './episode.mjs';

test('the hook jump-cuts twice and the story tracks the same figure to the apartment', () => {
  assert.deepEqual([0, 0.5, 1, 1.5].map(time => sampleMotion(time).snap), [0, 1, 2, 2]);
  assert.deepEqual([2, 11, 16, 31, 35, 41].map(time => sampleMotion(time).shot),
    ['witness', 'crossing', 'lobby', 'stairs', 'landing', 'peephole']);
  assert.ok(sampleMotion(5).collapse > sampleMotion(2).collapse);
});

test('both knocks jolt the view while the front-door bolt stays locked', () => {
  for (const { time } of opening.knocks) {
    assert.ok(sampleMotion(time + 0.04).impact > 0.4);
    assert.equal(sampleMotion(time + 0.04).shot, 'entry');
  }
  for (let frame = 0; frame < opening.duration * opening.fps; frame++) {
    assert.equal(sampleMotion(frame / opening.fps).boltLocked, true);
  }
});

test('the knocks and the guard text land before the countdown expires', () => {
  const { start, seconds } = opening.guardEta;
  assert.equal(sampleOverlays(start - 0.01).countdown, null);
  assert.equal(sampleOverlays(start).countdown, 30);
  assert.equal(sampleOverlays(start + seconds).countdown, 0);
  assert.ok(sampleOverlays(opening.knocks.at(-1).time).countdown > 0);
  assert.ok(sampleOverlays(opening.phoneBuzz.at(-1)).countdown > 0);
  assert.equal(sampleOverlays(23.99).clock, '01:14');
  assert.equal(sampleOverlays(24).clock, '01:15');
  assert.equal(sampleMotion(49).shot, 'guardText');
  assert.equal(sampleMotion(55.25).fade, 1);
});

test('the speech slots leave room for every caption chunk and finish by the end', () => {
  for (const [index, line] of speech.entries()) {
    assert.ok(line.start + line.length <= (speech[index + 1]?.start ?? opening.duration));
    assert.equal(line.chunks[0][0], 0);
    assert.ok(line.chunks.at(-1)[0] < line.length);
  }
});
