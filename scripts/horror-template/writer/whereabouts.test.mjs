import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkWhereabouts } from './whereabouts.mjs';
import { SET_MENU, PLACE_AREAS } from '../set-menu.js';

const him = (x = 360) => [{ a: 'stand', x, y: 1000, size: 0.8 }];
const beat = (set, where, extra = {}) => ({ say: 'x', shots: [{ set, o: {}, ...(extra.act ? { act: extra.act } : {}) }], ...(where ? { where } : {}), ...extra });

test('the rebuilt stories pass (UNDER: the brother is set up early and shown)', async () => {
  const { story } = await import('../stories/under-v2.mjs');
  for (const ep of story.episodes) assert.deepEqual(checkWhereabouts(structuredClone(ep.beats), { twist: ep.twist }).problems, []);
});

test('the opening hook must be a moment from later in the episode', () => {
  const r = checkWhereabouts([
    beat('kitchenWindow', { you: 'kitchen', him: 'garden' }, { flash: true, act: him() }),
    beat('bedroom', { you: 'bedroom', him: 'street' }),
  ]);
  assert.ok(r.problems.some((p) => /never gets there/.test(p)));
});

test('every place has its areas', () => {
  for (const id of Object.keys(SET_MENU)) assert.ok(PLACE_AREAS[id], id);
});

test('he can not jump: under the bed, then downstairs with no move', () => {
  const r = checkWhereabouts([
    beat('underBed', { you: 'bedroom', him: 'bedroom' }, { act: him() }),
    beat('landing', { you: 'landing', him: 'hall' }, { act: him() }),
  ]);
  assert.ok(r.problems.some((p) => /goes from bedroom to hall with no move/.test(p)));
});

test('a move must connect, and footsteps are heard', () => {
  const far = checkWhereabouts([
    beat('underBed', { you: 'bedroom', him: 'bedroom' }),
    beat('bedroom', { him: 'kitchen' }, { move: { who: 'him', to: 'kitchen', how: 'footsteps' } }),
  ]);
  assert.ok(far.problems.some((p) => /don't connect/.test(p)));
  const beats = [beat('underBed', { you: 'bedroom', him: 'bedroom' }), beat('bedroom', { him: 'landing' }, { move: { who: 'him', to: 'landing', how: 'footsteps' } })];
  const ok = checkWhereabouts(beats);
  assert.deepEqual(ok.problems, []);
  assert.ok(beats[1].sfx.some(([n]) => n === 'footstep'));
  assert.deepEqual(ok.end, { you: 'bedroom', him: 'landing', him2: null });
});

test('an empty-spot move needs a shot of the empty spot; you can only be where the shot is', () => {
  const r = checkWhereabouts([
    beat('underBed', { you: 'bedroom', him: 'bedroom' }, { act: him() }),
    beat('landing', { you: 'landing', him: 'landing' }, { move: { who: 'him', to: 'landing', how: 'empty' } }),
    beat('kitchenWindow', {}),
  ]);
  assert.ok(r.problems.some((p) => /needs a shot of bedroom with nobody there/.test(p)));
  assert.ok(r.problems.some((p) => /you are in landing but kitchenWindow/.test(p)));
});

test('a second villain needs an early setup and a clear reveal; the hook is a flash-forward', () => {
  const beats = [
    beat('landing', { you: 'landing', him: 'landing' }, { flash: true, act: him() }),
    beat('bedroom', { you: 'bedroom', him: 'bedroom', him2: 'unknown' }),
    beat('bedroom', {}), beat('bedroom', {}), beat('bedroom', {}),
    beat('landing', { you: 'landing', him2: 'hall' }, { act: [{ a: 'stand', who: 'VILLAIN2', x: 150, y: 1000, size: 0.5 }] }),
  ];
  assert.ok(checkWhereabouts(beats).problems.some((p) => /no "twist"/.test(p)));
  const late = checkWhereabouts(beats, { twist: { kind: 'two', setup: 5, reveal: 6 } });
  assert.ok(late.problems.some((p) => /set up early/.test(p)));
  assert.deepEqual(checkWhereabouts(beats, { twist: { kind: 'two', setup: 2, reveal: 6 } }).problems, []);
});
