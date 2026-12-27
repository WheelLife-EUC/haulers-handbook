'use strict';
// What to do now, on the card over the game: when it comes, what it gives way to, how it is put away, and that it stays.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createNowCard, QUIET_MS, SOON_MS, HOLD_MS } = require('../src/nowcard');

const here = (more) => ({ state: 'playing', now: { job: null, happened: null, ...more } });
const job = here({ job: { title: 'Small haul' } });
function start(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const is = { on: true, list: ['a', 'b', 'c'], bad: new Set(), again: 0, asked: 0, busy: false };
  const card = createNowCard({ on: () => is.on, ideas: () => { is.asked++; return is.list.map((key) => ({ key })); }, fits: (x) => !is.bad.has(x.key), again: () => { is.again++; } });
  const shows = () => { const x = card.now(is.busy); return x && !x.hidden ? x.key : null; };
  /** They are in the universe, and a minute has gone by. */
  const settled = () => { card.game(here()); shows(); t.mock.timers.tick(QUIET_MS); return shows(); };
  return { is, card, shows, settled, tick: (ms) => t.mock.timers.tick(ms) };
}

test('it comes after a minute in the universe without a job, and says so by itself', (t) => {
  const { is, card, shows, tick } = start(t);
  assert.equal(shows(), null, 'no line to the game'); tick(QUIET_MS); assert.equal(shows(), null);
  for (const state of ['menu', 'loading', 'other', 'soon']) { card.game({ state, now: null }); shows(); tick(QUIET_MS); assert.equal(shows(), null, state); }
  card.game(here()); assert.equal(shows(), null, 'they have just come in'); tick(QUIET_MS - 1); assert.equal(shows(), null); assert.equal(is.asked, 0, 'nothing is worked out before'); const before = is.again;
  tick(1); assert.equal(is.again, before + 1); assert.equal(shows(), 'a');
});
test('it gives way at once to a job, to what is followed and to an accident, and the minute begins anew', (t) => {
  const { is, card, shows, settled, tick } = start(t); assert.equal(settled(), 'a'); let before = is.again;
  card.game(job); assert.equal(is.again, before + 1, 'the card hears of it at once'); assert.equal(shows(), null); tick(QUIET_MS); assert.equal(shows(), null);
  assert.equal(settled(), 'a', 'the job is done'); is.busy = true; assert.equal(shows(), null); tick(QUIET_MS); is.busy = false; assert.equal(shows(), null, 'they have just stopped it'); tick(QUIET_MS); assert.equal(shows(), 'a');
  before = is.again; card.game(here({ happened: { what: 'down' } })); assert.equal(is.again, before + 1); assert.equal(shows(), null); tick(QUIET_MS); assert.equal(shows(), null); assert.equal(settled(), 'a');
});
test('when the last job was dropped the next idea is there within seconds, and it is none of the jobs they just had', (t) => {
  const { is, card, shows, tick } = start(t); const had = (id) => here({ job: { id, title: id } }); is.list = ['job:x', 'job:y', 'b']; assert.ok(SOON_MS <= 5000 && QUIET_MS <= 20000);
  card.game(had('x')); assert.equal(shows(), null); card.game(had('y')); assert.equal(shows(), null); card.game(here()); assert.equal(shows(), null); tick(SOON_MS - 1); assert.equal(shows(), null); const { again } = is;
  tick(1); assert.equal(is.again, again + 1, 'by itself'); assert.equal(shows(), 'b'); is.list = ['job:x', 'job:y']; is.bad.add('b'); assert.equal(shows(), 'job:x', 'better than nothing');
});
test('it comes as quickly after something they followed, and slowly after they were in the menu', (t) => {
  const { is, card, shows, tick } = start(t); is.busy = true; card.game(here()); shows(); is.busy = false; shows(); tick(SOON_MS); assert.equal(shows(), 'a');
  card.game(job); shows(); card.game({ state: 'menu', now: null }); card.game(here()); shows(); tick(SOON_MS); assert.equal(shows(), null); tick(QUIET_MS); assert.equal(shows(), 'a');
});
test('the key puts it away until a job was tracked', (t) => {
  const { is, card, shows, settled, tick } = start(t); settled();
  card.turn(); assert.equal(shows(), null); assert.equal(card.now().hidden, true); card.turn(); assert.equal(shows(), 'a', 'the same key brings it back');
  card.turn(); is.bad.add('a'); card.game(here()); tick(QUIET_MS * 5); assert.equal(shows(), null, 'not by itself, whatever changes');
  is.busy = true; shows(); is.busy = false; shows(); tick(QUIET_MS); assert.equal(shows(), null, 'nor after a way they followed'); card.game({ state: 'menu', now: null }); assert.equal(settled(), null, 'nor after they were in the menu');
  is.list = ['b', 'c']; card.game(job); assert.equal(settled(), 'b');
});
test('it stays while it fits, whatever else would be better by now', (t) => {
  const { is, card, shows, settled } = start(t); settled(); const { asked, again } = is;
  is.list = ['b', 'c', 'a']; for (let i = 0; i < 5; i++) { card.game(here({ money: i })); assert.equal(shows(), 'a'); } is.list = ['c']; assert.equal(shows(), 'a'); assert.deepEqual([is.asked, is.again], [asked, again], 'nothing is worked out again');
  is.bad.add('a'); card.game(here()); assert.equal(is.again, again + 1); assert.equal(shows(), 'c');
});
test('the key for a step that is done brings the next idea, and after the last the first', (t) => {
  const { is, card, shows, settled } = start(t); assert.equal(card.next(), false, 'there is none yet'); settled();
  const seen = []; for (let i = 0; i < 4; i++) { assert.equal(card.next(), true); seen.push(shows()); } assert.deepEqual(seen, ['b', 'c', 'a', 'b']);
  is.bad.add('b'); is.list = ['c', 'a', 'd']; assert.equal(shows(), 'd', 'one they have passed over does not come back by itself');
  is.list = ['d']; assert.equal(card.next(), false); assert.equal(shows(), 'd'); card.game(job); is.list = ['a', 'c']; assert.equal(settled(), 'a', 'after a job all are new again');
});
test('a line that is cut for a moment changes nothing, and a game that is gone takes it off', (t) => {
  const { is, card, shows, settled, tick } = start(t); settled(); const { again } = is; const gone = { state: 'away', now: null };
  is.bad.add('a'); card.game(gone); tick(HOLD_MS - 1); assert.equal(shows(), 'a', 'nobody knows enough for another one now'); is.bad.clear(); card.game(here()); tick(HOLD_MS); assert.deepEqual([shows(), is.again], ['a', again]);
  card.game(gone); card.game({ state: 'calling', now: null }); tick(HOLD_MS); assert.deepEqual([shows(), is.again], [null, again + 1]); assert.equal(settled(), 'a');
  card.game({ state: 'menu', now: null }); assert.equal(shows(), null, 'in the menu at once');
});
test('its switch', (t) => {
  const { is, shows, settled } = start(t); is.on = false; assert.equal(settled(), null); assert.equal(is.asked, 0); is.on = true; assert.equal(shows(), 'a'); is.on = false; assert.equal(shows(), null);
});
