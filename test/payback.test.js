'use strict';
// Which ship pays for itself: what it brings more than the one they fly, how long its price takes, and when renting is smarter.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/data/payback');
const { open, skip } = require('./page.cjs');
const { faults } = require('./faults.cjs');

const now = { perHour: 100000, by: 'reckoned' };
const way = (perHour, more = {}) => ({ kind: 'loop', perHour, need: 50000, full: null, sure: 'prices', ...more });
const ship = (price, ways, rent = null) => ({ id: 'x', name: 'X', buy: { price, cost: price }, rent: rent && { price: rent, cost: rent }, ways });
const judge = (s, money, base = now) => P.judge(s, { now: base, money });

test('hours until it has paid for itself: its price over what it brings more', () => {
  const r = judge(ship(800000, [way(120000, { kind: 'mining' }), way(200000)]), 1000000); assert.deepEqual([r.way.kind, r.gain, r.payback, r.afford, r.advice], ['loop', 100000, 8, 0, 'buy']);
});
test('hours until they can afford it, at what they make now', () => {
  const r = judge(ship(800000, [way(200000)]), 300000); assert.equal(r.afford, 5); assert.equal(r.advice, 'save'); assert.equal(judge(ship(800000, [way(200000)]), 300000, null).afford, null); assert.equal(judge(ship(800000, [way(200000)]), null).afford, null, 'nobody told the money');
});
test('money for the ship and nothing left for goods is not enough to buy it', () => { assert.equal(judge(ship(800000, [way(200000)]), 820000).advice, 'save'); assert.equal(judge(ship(800000, [way(200000, { kind: 'mining', need: 0 })]), 820000).advice, 'buy'); });
test('rent it when buying takes more than ten hours to come back, or when they cannot afford it', () => {
  assert.equal(judge(ship(1200000, [way(200000)], 40000), 5000000).advice, 'rent'); assert.equal(judge(ship(800000, [way(200000)], 40000), 300000).advice, 'rent');
  assert.equal(judge(ship(800000, [way(200000)], 40000), 20000).advice, 'save', 'too little for goods, too'); assert.equal(judge(ship(8000000, [way(500000, { kind: 'salvage', need: 0 })], 40000), 30000).advice, 'lease', 'only the rent is missing'); assert.equal(judge(ship(800000, [way(105000)], 40000), 300000).advice, 'slow', 'the rent costs more than an evening with it brings more'); assert.equal(judge(ship(5000000, [way(200000)]), 9000000).advice, 'slow');
});
test('a bigger hold brings nothing while the money does not fill it, and it says how much does', () => {
  const r = judge(ship(800000, [way(100000, { full: { perHour: 400000, need: 900000 } })]), 300000); assert.deepEqual([r.gain, r.payback, r.advice], [0, null, 'fill']); assert.deepEqual(r.full, { perHour: 400000, need: 900000, gain: 300000, payback: 800000 / 300000 });
  assert.equal(judge(ship(800000, [way(90000)]), 300000).advice, 'no'); assert.equal(judge(ship(800000, []), 300000), null);
});
test('without a figure for what they make now nothing is compared', () => { const r = judge(ship(800000, [way(200000)]), 300000, null); assert.deepEqual([r.gain, r.payback, r.advice], [null, null, null]); });
test('whoever is slower than the estimate with their own ship is so with the next one, too, and nobody is made faster', () => {
  assert.equal(P.pace({ perHour: 50000 }, 100000), 0.5); assert.equal(P.pace({ perHour: 300000 }, 100000), 1); assert.equal(P.pace(null, 100000), 1); assert.equal(P.pace({ perHour: 5 }, null), 1);
  assert.deepEqual(P.scaled(way(200000, { full: { perHour: 400000, need: 9 } }), 0.5), way(100000, { full: { perHour: 200000, need: 9 } }));
});
test('the rent is not there for goods any more', () => { const r = (money) => judge(ship(1200000, [way(200000, { need: 200000 })], 40000), money).advice; assert.equal(r(240000), 'rent'); assert.equal(r(120000), 'slow'); });
test('a ship that costs more than another one and carries no more is not worked out', () => {
  const s = (id, price, cargo, pad = 'M', boxes = '1,2,4,8') => ({ id, price, cargo, pad, boxes }); const left = (...all) => P.worthALook(all).map((x) => x.id);
  assert.deepEqual(left(s('a', 100, 64), s('b', 200, 64), s('c', 300, 128)), ['a', 'c']); assert.deepEqual(left(s('a', 100, 64, 'L'), s('b', 200, 64, 'S')), ['a', 'b'], 'it lands where the other one does not');
  assert.deepEqual(left(s('a', 100, 64, 'M', '1,2'), s('b', 200, 64)), ['a', 'b'], 'larger boxes'); assert.deepEqual(left(s('a', 100, 64, 'M', null), s('b', 200, 64)), ['a', 'b'], 'nobody knows'); assert.deepEqual(left(s('a', 100, 64), s('b', 100, 64)), ['a']);
});

// --- With the real lists ---
const PAYS = 'ships?tab=pays'; const FORTUNE = '3d371fd4-50e2-4b5e-859f-1086e905c946';
test('the figures are those of the pages about loops, and the sums add up', { skip }, async () => {
  const { api } = await open(['home', {}], { game: 'playing' }); const d = await api.paysOff({}); assert.ok(d.rows.length > 8); assert.equal(d.now.by, 'reckoned'); assert.equal(d.now.perHour, api.loops({}).rows[0].perHour, 'their own best loop');
  for (const r of d.rows) { const s = api.ship(r.id); assert.equal(r.buy.price, s.buyPick.price, r.name); assert.equal(r.rent?.price ?? null, s.rentPick?.price ?? null); assert.ok(Math.abs(r.gain - (r.way.perHour - d.now.perHour)) < 1e-6); if (r.gain > 0) assert.ok(Math.abs(r.payback * r.gain - r.buy.price) < 1); if (r.afford > 0) assert.ok(Math.abs(r.afford * d.now.perHour - (r.buy.cost - d.money)) < 1); }
  for (const r of d.rows.filter((x) => x.way.kind !== 'loop')) assert.equal(r.way.perHour, api.digs({ what: r.way.kind, ship: r.id }).rows[0].perHour);
  for (const r of d.rows.filter((x) => x.way.kind === 'loop').slice(0, 4)) { const best = api.loops({ shipId: r.id }).rows[0].perHour; assert.ok(r.way.perHour <= best + 1e-6 && r.way.perHour > 0.97 * best, `${r.name}: ${r.way.perHour} of ${best}`); } // fewer loops are flown on paper here
  const back = d.rows.map((r) => r.payback).filter(Boolean); assert.deepEqual(back, back.toSorted((a, b) => a - b)); const all = await api.paysOff({ all: true }); assert.equal(all.rows.length + all.less, d.rows.length + d.less + d.dear);
});
test('it is worked out once, and in slices that leave the window its turn', { skip }, async () => {
  const { api } = await open(['home', {}], { game: 'playing' }); await api.paysOff({}); const at = performance.now(); await api.paysOff({}); assert.ok(performance.now() - at < 300);
});
test('the page: one answer, every shop by its name, and the way there', { skip }, async () => {
  const page = await open(PAYS, { game: 'playing' }); const d = await page.api.paysOff({}); assert.equal(page.table.length, Math.min(10, d.rows.length)); const top = ['buy', 'rent', 'lease', 'save'].map((x) => d.rows.find((r) => r.advice === x)).find(Boolean); assert.ok(page.big.includes(top ? top.name : 'Keep your'), page.big);
  for (const cells of page.table) assert.match(cells[0], /Sold at .+, .+/); assert.match(page.text, /You make ~[\d,]+ aUEC an hour now: worked out for trade loops with your Cutlass Black/); assert.match(page.text, /with ~[\d,]+ for goods/);
  await page.press('Also ships that cost more and carry no more'); assert.equal(page.went.show, 'all');
});
test('the page of a ship says it too, and saving for it says how long', { skip }, async () => {
  const page = await open(`ships?id=${FORTUNE}`, { game: 'playing', before: () => {} }); const words = page.presses.find((x) => /^Save for it/.test(x)); assert.match(words, /^Save for it, about \d+ more hours?$/); assert.match(page.text, /Does it pay for itself\?/);
  await page.press(words); assert.deepEqual(page.calls('addGoalFrom').at(-1), ['entry', FORTUNE]); await page.press('In your goals');
});
test('nothing is wrong with it in any width, and without prices it says less', { skip }, async () => {
  for (const form of ['wide', 'tall', 'narrow']) for (const more of [{}, { game: 'playing' }, { who: 'new' }, { lists: 'down' }, { lists: 'coming', who: 'new' }]) for (const at of [PAYS, `${PAYS}&show=all`, `ships?id=${FORTUNE}`]) { const page = await open(at, { form, ...more }); if (page.root) assert.deepEqual(faults(page), [], `${form} ${JSON.stringify(more)} ${at}`); }
});
