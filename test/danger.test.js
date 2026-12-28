'use strict';
// Places the player marked because they were attacked there: how long a note warns, which stops it is about, and what runs, loops, rounds and the card make of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { read, said, warns, ago } = require('../src/data/danger');
const { market, price, AT, idOf } = require('./market.cjs');
const { NOW } = require('./fixture.cjs');

const DAY = 86400000;
const note = (more = {}) => read({ id: 'a', place: 'Ruin Station', system: 'Pyro', at: NOW - 2 * DAY, ...more }, NOW);
/** Two stations with cargo both ways, and a third that pays a little less than the second. */
const PRICES = () => [
  price('Gold', 'arc', { buy: 1000, stock: 500 }), price('Gold', 'hur', { sell: 2000, room: 500 }), price('Gold', 'cru', { sell: 1900, room: 500 }),
  price('Tin', 'hur', { buy: 500, stock: 90 }), price('Tin', 'arc', { sell: 1000, room: 500 }),
];
const HUR = { place: AT.hur, system: 'Stanton' };

test('a note warns for seven days, and for good when it is kept', () => {
  assert.deepEqual([warns(note(), NOW), warns(note(), NOW + 5 * DAY), warns(note({ keep: true }), NOW + 500 * DAY)], [true, false, true]);
  assert.equal(said(note(), NOW), 'You were attacked here 2 days ago');
  assert.equal(said(note({ how: 'killed' }), NOW, 'Ruin Station'), 'You were killed at Ruin Station 2 days ago');
  assert.equal(said(note({ how: 'camping', at: NOW - 3 * 3600000 }), NOW), 'You saw pirates waiting here 3 h ago');
  assert.deepEqual([ago(NOW, NOW), ago(NOW - 5 * 60000, NOW), ago(NOW - DAY, NOW), ago(NOW - 90 * DAY, NOW)], ['just now', '5 min ago', '1 day ago', '2 months ago']);
});
test('a saved line that makes no sense is left out, and what is only odd is put right', () => {
  assert.deepEqual([read(null, NOW), read({ id: 'a', at: NOW }, NOW), read({ id: 'a', place: 'X', at: NOW + DAY }, NOW), read({ place: 'X', at: NOW }, NOW)], [null, null, null, null]);
  assert.deepEqual(note({ how: 'eaten', words: ` two  Cutlass ${'x'.repeat(200)}`, keep: 'yes' }), { id: 'a', place: 'Ruin Station', system: 'Pyro', placeId: null, at: NOW - 2 * DAY, how: 'attacked', words: `two Cutlass ${'x'.repeat(108)}`, keep: false });
});
test('a place is the same however it is written, and another one with that name in another system is not', () => {
  const s = market({ prices: PRICES() }); const { api } = s;
  api.addDanger({ place: 'HUR-L1', system: 'Stanton', how: 'attacked' });
  assert.equal(api.dangerAt(HUR).said, 'You were attacked here just now');
  assert.ok(api.dangerAt({ place: 'HUR-L1 Green Glade Station' }));
  assert.equal(api.dangerAt({ place: AT.arc, system: 'Stanton' }), null);
  api.addDanger({ place: 'Some Belt', system: 'Pyro' });
  assert.ok(api.dangerAt({ place: 'Some Belt', system: 'Pyro' })); assert.equal(api.dangerAt({ place: 'Some Belt', system: 'Stanton' }), null);
  assert.throws(() => api.addDanger({ place: ' ' }), /Which place/);
});
test('without a mark nothing is said, and a run, a list and a loop warn of a marked stop', () => {
  const { api } = market({ prices: PRICES() }); const kinds = (w) => w.map((x) => x.kind);
  assert.ok(!kinds(api.runs({}).best.warnings).includes('marked')); assert.ok(!kinds(api.loops({}).rows[0].legs[0].warnings).includes('marked'));
  const { best } = api.runs({}); assert.equal(best.to.terminalId, idOf.hur);
  api.addDanger({ place: AT.hur, system: 'Stanton', how: 'killed', words: 'two Cutlasses' });
  const after = api.runs({}).best; assert.equal(after.key, best.key, 'the numbers still decide');
  assert.deepEqual([after.warnings[0].kind, after.warnings[0].words, after.warnings[0].own], ['marked', 'You were killed at HUR-L1 just now', 'two Cutlasses']);
  assert.ok(api.allRuns({}).rows.some((r) => kinds(r.warnings).includes('marked')));
  assert.ok(api.loops({}).rows[0].legs.every((l) => kinds(l.warnings).includes('marked')));
  assert.ok(kinds(api.run(best.key).run.warnings).includes('marked'));
});
test('the switch takes marked places out of the lists and out of the best one, but not out of what was picked', () => {
  const { api } = market({ prices: PRICES() }); const { best } = api.runs({}); const [loop] = api.loops({}).rows;
  const { id } = api.addDanger({ place: AT.hur, system: 'Stanton' });
  api.setSettings({ avoidMarked: true });
  assert.equal(api.runs({}).best.to.terminalId, idOf.cru); assert.ok(api.allRuns({}).rows.every((r) => ![r.from, r.to].some((o) => o.terminalId === idOf.hur))); assert.deepEqual(api.loops({}).rows, []);
  assert.ok(api.run(best.key).run); assert.ok(api.loop(loop.key).loop);
  assert.ok(api.follow({ kind: 'run', loop: loop.key }).loop, 'a loop picked by hand can still be flown');
  api.dropDanger(id); assert.equal(api.runs({}).best.key, best.key); assert.equal(api.loops({}).rows.length, 1);
});
test('a note that faded no longer warns or leaves out, and stands in the list until it is deleted', () => {
  let now = NOW; const { api } = market({ prices: PRICES(), more: { now: () => now } });
  const x = api.addDanger({ place: AT.hur, system: 'Stanton', at: NOW - 8 * DAY });
  assert.deepEqual([api.dangerAt(HUR), api.dangers().rows.map((r) => r.warns)], [null, [false]]);
  api.setDanger(x.id, { keep: true }); assert.ok(api.dangerAt(HUR)); api.setDanger(x.id, { keep: false }); assert.equal(api.dangerAt(HUR), null);
  const line = api.dropDanger(x.id); assert.deepEqual(api.dangers().rows, []); api.backDanger(line); assert.equal(api.dangers().rows.length, 1); now += 1;
});
test('the card over the game warns of the next stop, once', () => {
  const { api } = market({ prices: PRICES() }); const { best } = api.runs({});
  api.addDanger({ place: AT.arc, system: 'Stanton', how: 'camping' });
  api.follow({ kind: 'run', id: best.key });
  const { how } = api.stepCard();
  assert.equal(how.filter((x) => x === 'Careful: you saw pirates waiting at ARC-L1 just now.').length, 1, JSON.stringify(how));
});
