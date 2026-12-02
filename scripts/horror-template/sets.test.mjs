import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SETS } from './sets.js';
import { SCARY_SCENARIOS } from '../../supabase/functions/_shared/director/scaryScenarios.js';

test('every Scary Stories story except The Witness (opening.js) has at least four painted sets', () => {
  for (const s of SCARY_SCENARIOS.filter((x) => x.id !== 'window-witness')) {
    const mine = Object.values(SETS).filter((set) => set.story === s.id || set.also?.includes(s.id));
    assert.ok(mine.length >= 4, `${s.id} has ${mine.length} sets`);
  }
  for (const set of Object.values(SETS)) assert.ok(SCARY_SCENARIOS.some((s) => s.id === set.story));
});
