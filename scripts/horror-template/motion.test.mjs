import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opening, sampleMotion, sampleOverlays } from './motion.mjs';
import { speech } from './episode.mjs';

test('the witness sees the figure still outside before returning to the bedroom door', () => {
  const { hallway, checkWindow, bedroom, handle } = opening.cuts;
  assert.equal(sampleMotion(hallway).shot, 'hallway');
  assert.equal(sampleMotion(checkWindow).shot, 'checkWindow');
  assert.equal(sampleMotion(bedroom).shot, 'hallway');
  assert.equal(sampleMotion(handle).shot, 'handle');
});

test('knocks flex the bedroom door without opening it', () => {
  for (const { time } of opening.knocks) {
    const strike = sampleMotion(time + 0.04).door;
    assert.ok(strike.panelFlex > 1);
    assert.equal(strike.swing, 0);
    assert.equal(strike.latchExtension, 1);
  }
});

test('the latch clears before the door opens and resets after the edge clears', () => {
  const { handleTurn, doorOpens } = opening;
  for (let frame = 0; frame / opening.fps <= doorOpens.start; frame++) {
    assert.equal(sampleMotion(frame / opening.fps).door.swing, 0);
  }

  const unlatched = sampleMotion(handleTurn.latchClear).door;
  assert.ok(unlatched.handleAngle > 0.4);
  assert.equal(unlatched.latchExtension, 0);
  assert.equal(unlatched.swing, 0);
  assert.equal(sampleMotion(doorOpens.start + 0.2).door.latchExtension, 0);
  assert.ok(sampleMotion(handleTurn.release).door.swing > 24);
  assert.equal(sampleMotion(handleTurn.reset).door.latchExtension, 1);
  assert.equal(sampleMotion(doorOpens.end).door.swing, sampleMotion(19.99).door.swing);
});

test('the front-door buzz and the guard text land before the countdown expires', () => {
  const { start, seconds } = opening.guardEta;
  assert.equal(sampleOverlays(start - 0.01).countdown, null);
  assert.equal(sampleOverlays(start).countdown, 30);
  assert.equal(sampleOverlays(start + seconds).countdown, 0);
  assert.ok(sampleOverlays(opening.doorBuzz).countdown > 0);
  assert.ok(sampleOverlays(opening.phoneBuzz.at(-1)).countdown > 0);
  assert.equal(sampleOverlays(23.99).clock, '01:14');
  assert.equal(sampleOverlays(24).clock, '01:15');
  assert.equal(sampleMotion(54).shot, 'guardText');
});

test('the speech slots leave room for every caption chunk and finish by the end', () => {
  for (const [index, line] of speech.entries()) {
    assert.ok(line.start + line.length <= (speech[index + 1]?.start ?? opening.duration));
    assert.equal(line.chunks[0][0], 0);
    assert.ok(line.chunks.at(-1)[0] < line.length);
  }
});
