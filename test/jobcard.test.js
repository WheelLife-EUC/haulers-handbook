'use strict';
// The job that the game tracks, on the card over the game: when it is there, when it is put away, and what a cut line does to it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createJobCard, HOLD_MS } = require('../src/jobcard');

function start(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const is = { job: null, again: 0 };
  const card = createJobCard({ tracked: () => is.job && { key: is.job }, again: () => { is.again++; } });
  card.game(true);
  return { is, card, shows: () => { const x = card.now(); return x && !x.hidden ? x.key : null; } };
}

test('each job that is tracked is there, also after one was put away', (t) => {
  const { is, card, shows } = start(t);
  assert.equal(shows(), null);
  is.job = 'a'; assert.equal(shows(), 'a');
  card.turn(); assert.equal(shows(), null, 'the key hides it');
  card.turn(); assert.equal(shows(), 'a', 'and brings it back');
  card.turn(); is.job = 'b'; assert.equal(shows(), 'b', 'the next one is not hidden');
  is.job = 'a'; assert.equal(shows(), 'a', 'nor the first when it is tracked anew');
  card.turn(); is.job = null; assert.equal(shows(), null); is.job = 'a'; assert.equal(shows(), 'a');
});
test('a line that is cut for a moment does not take it away, and a game that stays silent does', (t) => {
  const { is, card, shows } = start(t);
  is.job = 'a'; assert.equal(shows(), 'a');
  is.job = null; card.game(false);
  t.mock.timers.tick(HOLD_MS - 1); assert.equal(shows(), 'a');
  is.job = 'a'; card.game(true); t.mock.timers.tick(HOLD_MS); assert.deepEqual([shows(), is.again], ['a', 0]);
  is.job = null; card.game(false); t.mock.timers.tick(HOLD_MS); assert.deepEqual([shows(), is.again], [null, 1]);
});
test('one that was put away stays so while the line is cut', (t) => {
  const { is, card, shows } = start(t);
  is.job = 'a'; card.now(); card.turn(); is.job = null; card.game(false); assert.equal(shows(), null);
  is.job = 'a'; card.game(true); assert.equal(shows(), null);
});
