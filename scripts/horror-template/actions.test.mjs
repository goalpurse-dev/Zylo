import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTION_NAMES, cleanAction, nearestAction } from './actions.js';

test('the library has 24 actions; an unknown one maps to the closest and is logged as a wish', () => {
  assert.ok(ACTION_NAMES.length >= 24);
  assert.deepEqual(nearestAction('crawl'), { name: 'crawl', exact: true });
  assert.equal(nearestAction('climbs out of the wardrobe and crawls').name, 'crawl');
  assert.equal(nearestAction('whispers in your ear').name, 'behindShoulder');
  assert.equal(nearestAction('juggles knives').name, 'stand');
  const wishes = [];
  const a = cleanAction({ a: 'scuttles along the wall like a spider', x: 9999, size: -3, side: -1, why: 'the script says he scuttles' }, wishes);
  assert.equal(a.a, 'crawl');
  assert.equal(a.x, 820);
  assert.equal(a.size, 0.15);
  assert.equal(a.side, -1);
  assert.deepEqual(wishes, [{ wanted: 'scuttles along the wall like a spider', used: 'crawl', why: 'the script says he scuttles' }]);
  assert.equal(cleanAction({ a: 'peekDoor', from: 0.8, to: 0.2 }, []).to, 1);
});
