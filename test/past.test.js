'use strict';
// What players reported of one shop before the helper kept prices itself: how the answer of the price site is read, laid beside the own marks, and asked for once, without the place of the player having a say in it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { slimPast, isPast, joined, amountsOf, stockOf } = require('../src/data/past');
const { market, price, idOf, numberOf, NOW, DAY } = require('./market.cjs');

const T = 1790000000;
const H = 3600;
const row = (at, more) => ({ date_added: at, price_buy: 0, price_sell: 0, scu_buy: 0, scu_sell: 0, status_buy: 0, status_sell: 0, ...more });

test('the reports of a shop: by their day, and an amount only where somebody gave one', () => {
  const got = slimPast([row(T + H, { price_buy: 90, scu_buy: 5, status_buy: 2 }), row(T, { price_buy: 100, scu_buy: 0, status_buy: 1 }), row(T + 2 * H, { price_buy: 90, scu_buy: 0, status_buy: 3 }), row(T + 3 * H, {}), row(null, { price_buy: 5 }), null, 'x']);
  assert.deepEqual(got, [[T, 0, 100, 0, null], [T + H, 0, 90, 5, null], [T + 2 * H, 0, 90, null, null]]);
  assert.deepEqual(slimPast([row(T, { price_sell: 50, scu_sell: 12, status_sell: 4 }), row(T + 1, { price_sell: 50, status_sell: 7 })]), [[T, 50, 0, null, 12], [T + 1, 50, 0, null, 0]], 'a full buyer has room for none');
  assert.deepEqual([slimPast([]), slimPast(null), slimPast('x')], [[], null, null]);
  assert.deepEqual([isPast({ rows: got }), isPast({ rows: [[1, 2]] }), isPast({}), isPast(null)], [true, false, false, false]);
});
test('own marks and those reports are one line, and the same report is not in it twice', () => {
  const own = [[T, T + 2 * H, 100, 0], [T + 9 * H, T + 9 * H, 110, 0]];
  assert.deepEqual(joined(own, [[T - 5 * H, 90, 0, null, null], [T, 100, 0, null, null], [T + H, 100, 0, null, null], [T + 5 * H, 105, 0, null, null], [T + 9 * H + 60, 110, 0, null, null]]),
    { marks: [[T - 5 * H, T - 5 * H, 90, 0], [T, T + 2 * H, 100, 0], [T + 5 * H, T + 5 * H, 105, 0], [T + 9 * H, T + 9 * H, 110, 0]], times: [T - 5 * H, T, T + H, T + 2 * H, T + 5 * H, T + 9 * H] });
  assert.deepEqual(joined(own, []).marks, own);
  assert.deepEqual(joined([], []), { marks: [], times: [] });
});
test('what lay on the shelf: least, most and the middle one, which needs three reports', () => {
  const rows = [[T, 0, 9, 29, null], [T + H, 0, 9, 5, null], [T + 2 * H, 0, 9, null, null], [T + 3 * H, 0, 9, 65, null], [T + 4 * H, 0, 9, 19, null], [T + 5 * H, 0, 9, 14, null]];
  assert.deepEqual(amountsOf(rows, 'buy').map((x) => x.amount), [29, 5, 65, 19, 14]);
  assert.deepEqual(stockOf(rows, 'buy'), { low: 5, high: 65, usual: 19, reports: 5, amounts: amountsOf(rows, 'buy') });
  assert.equal(stockOf(rows.slice(0, 2), 'buy').usual, null);
  assert.equal(stockOf(rows, 'sell'), null);
});

// ---- through the service
const S = (ms) => Math.floor(ms / 1000);
const agricium = 'commodity|agricium';
const PRICES = ['arc', 'tdd', 'cru', 'hur', 'samson', 'ruin', 'ash'].map((at, i) => price('Agricium', at, { sell: 12000 - i * 100, days: 1 })).concat(price('Agricium', 'oven', { buy: 9000, stock: 40 }));
const start = (pricePast, more = {}) => market({ prices: PRICES, net: { pricePast }, ...more });
const asked = (m) => m.calls.filter(([name]) => name === 'pricePast').map(([, terminal, thing]) => [terminal, thing]);

test('the five best shops are asked, wherever the player is, and the one that was pressed', async () => {
  const m = start(async () => [row(S(NOW - 5 * DAY), { price_sell: 11000 })]);
  const got = await m.api.pricePast(agricium, { side: 'sell' });
  assert.deepEqual(asked(m).sort(), ['arc', 'tdd', 'cru', 'hur', 'samson'].map((k) => [idOf[k], numberOf('Agricium')]).sort());
  assert.deepEqual([got.asked, got.got, got.coming, got.error], [5, 5, false, null]);
  await m.api.pricePast(agricium, { side: 'sell', shop: 'Ashland' });
  assert.deepEqual(asked(m).slice(5), [[idOf.ash, numberOf('Agricium')]], 'the others are there already');
  const line = m.api.priceDays(agricium, { days: null }).lines.find((l) => l.short === 'Ashland');
  assert.deepEqual([line.marks.map((x) => x.price), line.reports, line.change.before], [[11000, 11400], 2, 11000]);
  assert.equal(m.api.priceDays(agricium, { days: null }).oldest, S(NOW - 5 * DAY) * 1000);
});
test('what lay on the shelf comes with the line of its shop', async () => {
  const m = start(async () => [3, 2, 1].map((d, i) => row(S(NOW - d * DAY), { price_buy: 9000, scu_buy: [80, 0, 12][i], status_buy: [4, 1, 2][i] })));
  await m.api.pricePast(agricium, { side: 'buy' });
  const { lines } = m.api.priceDays(agricium, { side: 'buy', days: null });
  assert.deepEqual({ ...lines[0].stock, amounts: lines[0].stock.amounts.length }, { low: 0, high: 80, usual: 12, reports: 3, amounts: 3 });
  assert.equal(m.api.priceDays(agricium, { days: null }).lines[0].stock, null, 'nobody was asked for that side of another shop');
});
test('without an answer the page has what was there before, and the site is left alone for a while', async () => {
  let clock = NOW;
  const m = start(async () => { throw new Error('api.uexcorp.space answered 500'); }, { now: () => clock });
  const got = await m.api.pricePast(agricium, { side: 'sell' });
  assert.deepEqual([got.asked, got.got, got.coming], [5, 0, false]); assert.match(got.error, /500|not/);
  const n = asked(m).length; await m.api.pricePast(agricium, { side: 'sell' }); assert.equal(asked(m).length, n);
  assert.equal(m.api.priceDays(agricium).lines.length, 7);
  clock += 11 * 60000; await m.api.pricePast(agricium, { side: 'sell' }); assert.ok(asked(m).length > n);
});
test('a slow answer holds no page up, and the page hears of it when it is there', async () => {
  let free; const wait = new Promise((r) => { free = r; });
  const m = start(async () => { await wait; return [row(S(NOW - 5 * DAY), { price_sell: 11000 })]; }); const news = []; m.s.on('history', () => news.push(1));
  const got = await m.api.pricePast(agricium, { side: 'sell', patience: 20 });
  assert.deepEqual([got.coming, got.got], [true, 0]);
  free(); await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual([news.length, (await m.api.pricePast(agricium, { side: 'sell' })).got], [1, 5]);
});
test('with `saved` nobody is asked, and neither for gear, raw ore or what does not exist', async () => {
  const m = start(async () => []);
  assert.equal((await m.api.pricePast(agricium, { side: 'buy', saved: true })).got, 0);
  for (const id of ['item|coda', 'nothing', null, undefined, {}]) assert.deepEqual(await m.api.pricePast(id, id), { asked: 0, got: 0, coming: false, error: null });
  assert.deepEqual(asked(m), []);
});
