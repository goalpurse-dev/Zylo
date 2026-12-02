import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opening, sampleMotion, sampleOverlays, steps } from './motion.mjs';
import { speech } from './episode.mjs';
import { opening as secondOpening, sampleMotion as sampleSecond, shots as secondShots, insertCuts } from './part2-motion.mjs';
import { speech as secondSpeech } from './part2-episode.mjs';

test('the hook jump-cuts twice and the story tracks the same figure to the apartment', () => {
  assert.deepEqual([0, 0.5, 1, 1.5].map(time => sampleMotion(time).snap), [0, 1, 2, 2]);
  assert.deepEqual([2, 11, 16, 31, 35, 41].map(time => sampleMotion(time).shot),
    ['witness', 'crossing', 'lobby', 'stairs', 'landing', 'peephole']);
  assert.ok(sampleMotion(1.5).collapse > sampleMotion(0.5).collapse);
  assert.equal(sampleMotion(2).looksUp, false);
  assert.equal(sampleMotion(4).looksUp, true);
  assert.equal(sampleMotion(9).shot, 'tower');
  assert.equal(sampleMotion(36).floor, opening.yourFloor);
  assert.deepEqual([60, 62].map(time => sampleMotion(time).shot), ['notify', 'nextCard']);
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

test('security feeds exclude POV hands, and each step has a fixed number and end', () => {
  for (const time of [16, 31, 35]) {
    const motion = sampleMotion(time);
    assert.ok(motion.cameraFeed);
    assert.equal(motion.hands, false);
  }
  for (const time of [2, 8, 12, 23, 26, 49]) assert.equal(sampleMotion(time).hands, true);
  for (const [index, { start, end }] of steps.entries()) {
    assert.equal(sampleOverlays(start).step.number, index + 1);
    assert.equal(sampleOverlays(end).step, null);
  }
});

test('part two keeps the cuts short and CCTV separate from live POV', () => {
  const cutTimes = [...secondShots, ...insertCuts].map(([time]) => time).sort((a, b) => a - b);
  for (const [index, time] of cutTimes.entries()) {
    assert.ok((cutTimes[index + 1] ?? secondOpening.duration) - time <= 2.4);
  }
  assert.deepEqual([0, 0.5, 1].map(time => sampleSecond(time).recap),
    ['YOU SAW HIM', 'HE SAW YOU', 'HE FOUND YOUR DOOR']);
  assert.equal(sampleSecond(43.5).shot, 'partTwoEnd');
  for (const [index, [start]] of secondShots.entries()) {
    const end = secondShots[index + 1]?.[0] ?? secondOpening.duration;
    assert.ok(end > start && end - start <= 3);
    const shot = sampleSecond((start + end) / 2);
    if (shot.cameraFeed) assert.equal(shot.hands, false);
    assert.equal(shot.boltLocked, true);
  }
  assert.equal(sampleSecond(23.5).shot, 'behindGuard');
  assert.equal(sampleSecond(29).shot, 'feedLost');
  assert.equal(sampleSecond(43).shot, 'killerPhone');
  for (const [index, line] of secondSpeech.entries()) {
    assert.ok(line.start + line.length <= (secondSpeech[index + 1]?.start ?? secondOpening.duration));
    assert.ok(line.chunks.at(-1)[0] < line.length);
  }
});
