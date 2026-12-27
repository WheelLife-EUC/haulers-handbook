'use strict';
// The trade log: every purchase and sale of cargo that the helper noticed, with what it brought. It writes itself, says when a sum is only reported, and can be deleted.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../src/data/trades');
const { playing, PLACE, job, RUN, AGRICIUM, GOLD, TIN, MIN } = require('./playing.cjs');
const { NOW } = require('./fixture.cjs');

const log = (a) => a.tradeLog().rows.toReversed().map((r) => [r.way, r.id, r.scu, r.sum, r.made]);
const follow = (a, scu = 30) => a.follow({ kind: 'run', id: RUN, amounts: { [AGRICIUM]: scu } });
const SHOP = "Samson & Son's, Hurston"; const TDD = 'Area 18, ArcCorp';

test('sales of one visit are one row, and the totals count a profit only where the cost is known', () => {
  const x = (way, sum, cost, at, more = {}) => ({ key: `k${at}`, way, id: GOLD, scu: 10, sum, cost, place: way === 'buy' ? 'A' : 'B', system: 'Stanton', from: way === 'buy' ? null : 'A', at, by: 'money', ...more });
  const list = [x('buy', 50000, null, 1), x('sell', 30000, 25000, 100), x('sell', 31000, 25000, 200), x('sell', 60000, null, 200 + 60 * MIN), x('sell', 70000, 50000, 300 + 60 * MIN, { from: 'C' })];
  assert.deepEqual(T.visits(list).map((r) => [r.way, r.scu, r.sum, r.cost, r.keys.length]), [['buy', 10, 50000, null, 1], ['sell', 20, 61000, 50000, 2], ['sell', 10, 60000, null, 1], ['sell', 10, 70000, 50000, 1]]);
  const all = T.totals(list);
  assert.deepEqual([all.paid, all.got, all.made, all.open], [50000, 191000, 31000, 1]);
  assert.deepEqual(all.goods, [{ id: GOLD, times: 3, scu: 40, got: 191000, made: 31000, known: 30, open: 1, at: 300 + 60 * MIN }]);
  assert.deepEqual(all.routes.map((r) => [r.from, r.to, r.times, r.made, r.last.made]), [['C', 'B', 1, 20000, 20000], ['A', 'B', 2, 11000, null]], 'the sale without a cost is in the count and in no profit');
});
test('what stands in a file is read as far as it makes sense', () => {
  const good = { key: 'a', way: 'sell', id: GOLD, scu: 3, sum: 9000, cost: 100, place: 'B', system: 'Stanton', from: 'A', at: 5, by: 'run' };
  assert.deepEqual(T.read(good, NOW), good);
  for (const bad of [null, 5, {}, { ...good, way: 'x' }, { ...good, scu: -1 }, { ...good, sum: 'a' }, { ...good, at: 0 }, { ...good, id: '' }]) assert.equal(T.read(bad, NOW), null);
  assert.equal(T.read({ ...good, cost: -4 }, NOW).cost, null);
});

test('bought and sold without a run: both stand in the log with what they brought', async (t) => {
  const { a, pays, look, play, saved, dir } = await playing(t);
  assert.deepEqual([a.tradeLog().rows, a.tradeLog().on], [[], true]);
  look(GOLD, '¤5,000/SCU'); pays(150000); play({ place: PLACE.area18 });
  pays(-60000); pays(-122000);
  assert.deepEqual(log(a), [['buy', GOLD, 30, 150000, null], ['sell', GOLD, 30, 182000, 32000]], 'two payments at one counter are one sale');
  const { goods: [g], routes: [r], made, paid, got } = a.tradeLog();
  assert.deepEqual([made, paid, got, g.name, g.made, r.name, r.from.place, r.to.place, r.from.short, r.to.short, r.last.made], [32000, 150000, 182000, 'Gold', 32000, 'Gold', SHOP, TDD, "Samson & Son's", 'Area 18', 32000]);
  assert.equal(saved().trades.length, 3);
  const again = await playing(t, { dir, game: false });
  assert.equal(again.a.tradeLog().made, 32000, 'and is there at the next start');
});
test('a followed run: what the money ticked is in the log once, and Undo takes it out again', async (t) => {
  const { a, pays, play } = await playing(t);
  follow(a); pays(240000);
  assert.deepEqual(log(a), [['buy', AGRICIUM, 30, 240000, null]]);
  play({ place: PLACE.area18, fly: { landed: true } }); play({ fly: null }); pays(-114000); pays(-171000);
  assert.equal(a.followed(), null);
  assert.deepEqual(log(a), [['buy', AGRICIUM, 30, 240000, null], ['sell', AGRICIUM, 30, 285000, 45000]]);
  a.stepDone({ undo: true });
  assert.deepEqual(log(a).at(-1), ['sell', AGRICIUM, 12, 114000, 18000]);
});
test('less bought than planned is in the log as what was paid', async (t) => {
  const { a, pays } = await playing(t);
  follow(a); pays(80000); pays(40000);
  assert.deepEqual(log(a), [['buy', AGRICIUM, 15, 120000, null]]);
  follow(a, 14);
  assert.deepEqual(log(a), [['buy', AGRICIUM, 14, 120000, null]], 'they put the amount right');
});
test('ticked by hand the sum is the reported one and says so, until the money is told', async (t) => {
  const { a, pays, look } = await playing(t);
  follow(a); a.stepDone({ n: a.followed().steps.find((s) => s.kind === 'buy').n });
  assert.deepEqual(a.tradeLog().rows.map((r) => [r.sum, r.about]), [[240000, true]]);
  look(AGRICIUM, '¤8,000/SCU'); pays(236000);
  assert.deepEqual(a.tradeLog().rows.map((r) => [r.sum, r.about]), [[236000, false]]);
});
test('an answer to the question is a trade too, and taking it back takes it out', async (t) => {
  const { a, pays } = await playing(t);
  pays(200000); assert.deepEqual(log(a), [], 'nobody knows yet');
  a.setCargoAnswer(AGRICIUM); assert.deepEqual(log(a), [['buy', AGRICIUM, 25, 200000, null]]);
  a.undoCargo(); assert.deepEqual(log(a), []);
});
test('cargo whose cost nobody knows brings no profit that is made up', async (t) => {
  const { a, pays, play } = await playing(t);
  a.addCargo('Gold', 30); play({ place: PLACE.area18 }); pays(-180000);
  assert.deepEqual(log(a), [['sell', GOLD, 30, 180000, null]]);
  assert.deepEqual([a.tradeLog().made, a.tradeLog().open, a.tradeLog().goods[0].made], [0, 1, null]);
});
test('several goods sold at once share the sum by what each is worth there', async (t) => {
  const { a, pays, look, play } = await playing(t);
  look(GOLD, '¤5,000/SCU'); pays(50000); look(TIN, '¤300/SCU'); pays(9000);
  play({ place: PLACE.area18 }); pays(-72000);
  assert.deepEqual(log(a).slice(2).map(([way, id, scu, sum]) => [way, id, scu, sum]).sort(), [['sell', GOLD, 10, 60000], ['sell', TIN, 30, 12000]]);
});
test('with the cargo switched off nothing is written, and a job that pays is no sale', async (t) => {
  const { a, pays, look, play } = await playing(t, { settings: { cargoLog: false } });
  look(GOLD, '¤5,000/SCU'); pays(170000);
  assert.deepEqual([a.tradeLog().rows, a.tradeLog().on], [[], false]);
  a.setSettings({ cargoLog: true }); play({ place: PLACE.area18, job: job() }); pays(-50000);
  assert.deepEqual(log(a), []);
});
test('one row or all of it can be deleted, and put back', async (t) => {
  const { a, pays, look } = await playing(t);
  look(GOLD, '¤5,000/SCU'); pays(150000); look(TIN, '¤300/SCU'); pays(9000);
  const [tin] = a.tradeLog().rows; const was = a.removeTrades(tin.keys);
  assert.deepEqual([was.length, log(a).map((r) => r[1])], [1, [GOLD]]);
  a.restoreTrades(was); assert.deepEqual(log(a).map((r) => r[1]), [GOLD, TIN]);
  const all = a.removeTrades(); assert.deepEqual(log(a), []); a.restoreTrades(all); a.restoreTrades(all); assert.equal(log(a).length, 2);
  a.restoreTrades([{ nonsense: true }, null]); a.restoreTrades(5); assert.equal(log(a).length, 2);
  assert.ok(a.saved().find((r) => r.kind === 'told').what.includes('trades'));
  await a.forget('told'); assert.deepEqual(log(a), []);
});
test('a damaged file loses its trades with the rest of what the game told', async (t) => {
  const line = { key: 'a', way: 'sell', id: GOLD, scu: 34, sum: 204000, cost: 170000, place: TDD, system: 'Stanton', from: SHOP, at: NOW - MIN, by: 'money' };
  const { dir, a } = await playing(t, { game: false, book: { notes: 'mine alone', trades: [line, 5, { ...line, scu: 0 }] } });
  assert.equal(a.tradeLog().made, 34000); assert.match(a.home().trouble ?? '', /could not be read/);
  const text = JSON.stringify({ notes: 'mine alone', trades: [line, line] }, null, 1); const file = path.join(dir, 'book-damaged-1796000000003.json'); fs.writeFileSync(file, text.slice(0, -30));
  await a.forget('told'); assert.deepEqual(a.tradeLog().rows, []);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /204000|170000|Samson|commodity\|gold/); assert.match(fs.readFileSync(file, 'utf8'), /mine alone/);
});
