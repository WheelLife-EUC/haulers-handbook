'use strict';
// The trade log as the player reads it, over the real service with trades that were noted before.
const test = require('node:test');
const assert = require('node:assert/strict');
const stage = require('./ui/stage.cjs');
const raise = stage.stage; let up = null; stage.stage = async (o) => { up = await raise(o); return up; };
const { open, skip } = require('./page.cjs');
const { faults, count } = require('./faults.cjs');

const LOG = 'sell?tab=log'; const GOLD = 'commodity|gold'; const DAY = 86400000;
const line = (key, way, id, scu, sum, more = {}) => ({ key, way, id, scu, sum, cost: null, place: 'Area 18, ArcCorp', system: 'Stanton', from: null, by: 'money', ...more });
const some = (now) => [
  line('a', 'buy', GOLD, 34, 170000, { place: "Samson & Son's, Hurston", at: now - 3 * DAY }), line('b', 'sell', GOLD, 34, 204000, { cost: 170000, from: "Samson & Son's, Hurston", at: now - 3 * DAY + 3600000 }),
  line('c', 'sell', 'commodity|agricium', 10, 21000, { at: now - DAY }), line('d', 'sell', 'commodity|tin', 5, 900, { cost: 1100, from: 'CRU-L1 Ambitious Dream Station, Crusader', about: true, at: now - 3600000 }),
];
const sound = (page, what) => { assert.deepEqual(faults(page), [], what); assert.ok(count(page.root) <= 225, `${what}: ${count(page.root)} words`); };
let turn = 0;
const at = (trades, o = {}) => open(LOG, { ...o, settings: { budget: 300000 + ++turn, ...o.settings }, before: async (api) => { api.restoreTrades(trades(up.now())); } });

test('nothing noted yet: how it begins, and what has to be on', { skip }, async () => {
  const page = await open(LOG); assert.match(page.big, /^No trade noted yet Buy or sell cargo while the game is connected/); assert.equal(page.main, 'Trade runs'); sound(page, 'empty');
  const off = await open(LOG, { settings: { cargoLog: false } }); assert.match(off.text, /does not keep track of your cargo now/); await off.press('Open the switch'); assert.equal(off.went.tab, 'game');
});
test('what all of it brought, the best runs, the goods, and every trade', { skip }, async () => {
  const page = await at(some); assert.match(page.big, /^33,800 aUEC profit from cargo since/); assert.match(page.text, /Worked out from your money\. For 1 sale the cost is not known\./);
  assert.match(page.text, /What paid you best Gold Samson & Son's to Area 18, once, last 2 days ago \+34,000 aUEC/); assert.match(page.text, /Tin 5 SCU sold, last 1 h ago −200 aUEC/); assert.match(page.text, /Agricium 10 SCU sold, cost not known/);
  assert.match(page.text, /Sold 5 SCU Tin Area 18, 1 h ago, by the reported price, lost 200 aUEC 900 aUEC/); sound(page, 'four trades');
});
test('one trade is taken off and comes back, and so does the whole log', { skip }, async () => {
  const page = await at(some); const rows = async () => (await page.api.tradeLog()).rows.length;
  await page.press('Remove Tin, 1 h ago'); assert.equal(await rows(), 3); assert.match(page.big, /^34,000/); await page.note.undo(); assert.equal(await rows(), 4);
  await page.press('Delete the log'); assert.match(page.text, /Delete the whole log\?/); assert.equal(await rows(), 4); await page.press('Delete it'); assert.equal(await rows(), 0); assert.match(page.big, /^No trade noted yet/); await page.note.undo(); assert.equal(await rows(), 4);
});
test('only bought so far, and a loss', { skip }, async () => {
  const bought = await at((n) => some(n).slice(0, 1)); assert.match(bought.big, /^Bought, and nothing sold yet/); sound(bought, 'bought');
  const lost = await at((n) => some(n).slice(3)); assert.match(lost.big, /^200 aUEC lost/); sound(lost, 'lost');
});
test('the runs say what they brought the last time, and lead to the log', { skip }, async () => {
  const before = await open('sell?tab=runs'); assert.doesNotMatch(before.text, /Your trade log|last time/);
  const { best } = await before.api.runs({}); const page = await open('sell?tab=runs', { settings: { budget: 400001 }, before: async (api) => api.restoreTrades([line('z', 'sell', best.id, 5, 9000, { cost: 4000, from: best.from.place, place: best.to.place, at: up.now() })]) });
  assert.match(page.ear, /You made 5,000 with this last time/i); sound(page, 'runs'); await page.press('Your trade log'); assert.deepEqual([page.went.screen, page.went.tab], ['sell', 'log']);
});
