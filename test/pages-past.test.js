'use strict';
// Two pages that count on what was reported or noted before: prices over time with the reports of the price site, and the log of refinery orders.
const test = require('node:test');
const assert = require('node:assert/strict');
const stage = require('./ui/stage.cjs');
const raise = stage.stage; let up = null; stage.stage = async (o) => { up = await raise(o); return up; };
const { open, skip } = require('./page.cjs');
const { faults, count } = require('./faults.cjs');

const AGRI = 'commodity|agricium'; const DAY = 86400000; const HOUR = 3600000; const FORMS = ['tall', 'wide', 'narrow'];
const sound = async (page, what) => { for (const form of FORMS) { await page.turn(form); assert.deepEqual(faults(page), [], `${what}, ${form}`); assert.ok(count(page.root) <= 225, `${what}, ${form}: ${count(page.root)} words`); } };

// --- Prices over time ---
/** The lines of the sample data, as if every shop had been reported seven times with these amounts. */
const told = (page, amounts) => async (id, o) => { const got = structuredClone(await page.api.priceDays(id, o)); const now = page.now(); for (const [i, l] of got.lines.entries()) { const list = amounts.map((amount, k) => ({ at: now - (amounts.length - k) * DAY - i * 60000 - 1000, amount })); const all = [...amounts].sort((a, b) => a - b); l.marks = [{ at: now - 7 * DAY, until: now - 4 * DAY, price: l.price - 100 }, { at: now - 3 * DAY, until: now - HOUR, price: l.price }]; l.reports = 7; l.stock = { low: all[0], high: all.at(-1), usual: all[Math.floor(all.length / 2)], reports: all.length, amounts: list }; } got.oldest = now - 7 * DAY; got.reports = 7 * got.lines.length; return got; };
test('the reports of the price site are asked for by the side that is shown, and by the shop that was pressed', { skip }, async () => {
  const first = await open(['sell', { tab: 'time', id: AGRI, side: 'buy', shop: 'Levski' }]); const calls = first.asked.filter(([name]) => name === 'pricePast');
  assert.deepEqual(calls.at(-1), ['pricePast', AGRI, { side: 'buy', shop: 'Levski' }]); assert.match(first.text, /The price site did not answer, so only what is kept on this PC stands here\./);
  const coming = await open(['sell', { tab: 'time', id: AGRI }], { answers: { pricePast: () => ({ asked: 5, got: 0, coming: true, error: null }) } }); assert.match(coming.text, /Older reports are on their way\./);
});
test('what each place had, side by side, and report by report for the one in view', { skip }, async () => {
  const first = await open(['sell', { tab: 'time', id: AGRI, side: 'buy' }]); const answers = { pricePast: () => ({ asked: 5, got: 5, coming: false, error: null }), priceDays: told(first, [85, 83, 6, 63, 0, 283, 84]) };
  const page = await open(['sell', { tab: 'time', id: AGRI, side: 'buy' }], { answers }); const table = page.part('What the best places ask now'); assert.match(table, /Usual stock, SCU/); assert.match(table, /~83 0 to 283/);
  assert.match(page.text, /0 to 283 SCU in 7 reports, mostly around 83\./); assert.match(page.text, /1 day ago 84 SCU 2 days ago 283 SCU 3 days ago none/); await sound(page, 'buying');
  const sell = await open(['sell', { tab: 'time', id: AGRI }], { answers }); assert.match(sell.text, /Usual room, SCU/); await sound(sell, 'selling');
});
test('a run says when its shop usually has less than it wants', { skip }, async () => {
  const list = await open('sell?tab=routes'); const { rows } = await list.api.allRuns({}); const [r] = rows.toSorted((a, b) => b.scu - a.scu); const go = ['sell', { tab: 'runs', run: r.key }];
  const bare = await open(go); assert.doesNotMatch(bare.text, /SCU lately/); assert.equal(bare.asked.filter(([name]) => name === 'pricePast').every(([, , o]) => o.saved === true), true, 'a run asks nobody');
  const page = await open(go, { answers: { priceDays: told(bare, [5, 2, 3]) } }); assert.match(page.text, /had 2 to 5 SCU lately, mostly around 3\./); await sound(page, 'run'); await page.press(/^Stock at/.exec(page.text) ? 'x' : page.presses.find((x) => x.startsWith('Stock at')));
  assert.deepEqual([page.went.tab, page.went.side, typeof page.went.shop], ['time', 'buy', 'string']);
});

// --- Refinery orders ---
const line = (key, goods, more) => ({ key, goods: goods.map(([id, scu]) => ({ id: `commodity|${id}`, scu })), cost: 4120, time: 2.25 * HOUR, method: 'Dinyx Solventation', place: 'ARC-L1', ...more });
const some = (now) => [line('a', [['agricium', 15.36], ['gold', 2.5]], { at: now - 3 * DAY }), line('b', [['gold', 30]], { at: now - DAY, method: 'Cormack', cost: 9000, place: 'CRU-L1' }), line('c', [['agricium', 8]], { at: now - HOUR, cost: null, time: null, method: null }), line('d', [], { at: now - 60000, cost: null, time: null, method: null, place: null })];
let turn = 0; const orders = (list, go = 'mine?tab=orders', o = {}) => open(go, { ...o, settings: { budget: 500000 + ++turn, ...o.settings }, before: async (api) => { api.restoreOrders(list(up.now())); } });
test('no order yet: how it begins, and what has to be on', { skip }, async () => {
  const page = await open('mine?tab=orders'); assert.match(page.big, /^No refinery order noted yet Rest the mouse on your order at the terminal/); assert.equal(page.main, 'Refine or sell raw'); await sound(page, 'empty');
  const off = await open('mine?tab=orders', { settings: { readRefinery: false } }); await off.press('Open the switch'); assert.equal(off.went.screen, 'settings');
});
test('what all orders bring after the fees, what each refinery took, and every order', { skip }, async () => {
  const page = await orders(some); assert.match(page.big, /^~[\d,]+ aUEC is what 4 orders since .+ bring after the fees/); assert.match(page.text, /55\.9 SCU at the best reported price, prices? .+old\. For 1 order the fee is not known\. 1 order without a price is not counted\./);
  assert.match(page.part('What each refinery took'), /CRU-L1 1 30 9,000 300/); assert.match(page.part('What each method took'), /Dinyx Solventation 1 17\.9 4,120 231/); assert.match(page.part('Every order'), /15\.4 SCU Agricium and 1 more ARC-L1, Dinyx Solventation, 2 h 15 min, fee 4,120, 3 days ago/); assert.match(page.part('Every order'), /An order, goods not read/); await sound(page, 'four orders');
});
test('one order is taken off and comes back, and so does the whole log', { skip }, async () => {
  const page = await orders(some); const n = async () => (await page.api.orderLog()).times; await page.press('Remove An order, goods not read, just now'); assert.equal(await n(), 3); await page.note.undo(); assert.equal(await n(), 4);
  await page.press('Delete the log'); assert.equal(await n(), 4); await page.press('Delete it'); assert.equal(await n(), 0); await page.note.undo(); assert.equal(await n(), 4);
});
test('the page about refining says what the own orders cost there, and leads to them', { skip }, async () => {
  const go = ['mine', { tab: 'refine', key: 'gold', scu: 32 }]; const bare = await open(go); assert.doesNotMatch(bare.text, /Your own orders|Your refinery orders/); const { short } = bare.data.all.station; const [m] = bare.data.all.methods;
  const page = await orders((now) => [line('a', [['gold', 10]], { at: now - DAY, place: short, method: m.name, cost: 3000 })], go); assert.match(page.text, /Your own orders there cost ~[\d,]+ for so much\./); await sound(page, 'refine'); await page.press('Your refinery orders'); assert.deepEqual(page.went, { screen: 'mine', tab: 'orders' });
  const other = await orders((now) => [line('a', [['gold', 10]], { at: now - DAY, place: short, method: 'Something', cost: 3000 })], go); assert.match(other.text, /for so much, with other methods\./);
});
