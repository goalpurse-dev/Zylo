import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opening, sampleMotion } from './motion.mjs';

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
