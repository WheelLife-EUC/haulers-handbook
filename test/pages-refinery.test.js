'use strict';
// What the pages say about an order that was read off the terminal of a refinery, on the sample data.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');

const [GOLD, TIN] = ['commodity|gold', 'commodity|tin'];
const NOW = 1798099373644; const HOUR = 3600000; // the clock of the pages stands still at this
const order = (until, more) => ({ id: 'o1', text: 'Refinery order of 15.36 SCU Gold, 2.5 SCU Tin at ARC-L1', until, left: Math.max(0, until - NOW), over: until <= NOW, load: { id: GOLD, scu: 15.36, more: [{ id: TIN, scu: 2.5 }] }, ...more });
const show = (address, t, more = {}) => open(address, { game: 'playing', ...more, answers: { timers: () => [t], orderTaken: () => true, undoOrderTaken: () => true, removeTimer: () => [], restoreTimer: () => [], ...more.answers } });

test('a ready order asks where it is now, and can be taken back', { skip }, async () => {
  const page = await show('mine?tab=refine', order(NOW - HOUR)); assert.match(page.region('left'), /Your refinery order of 15\.36 SCU Gold, 2\.5 SCU Tin at ARC-L1 is ready Did you take it\? Then say where it is now\./); assert.ok(page.count <= 225, `${page.count} words`);
  await page.press('In my ship'); assert.deepEqual(page.calls('orderTaken').at(-1), ['o1', 'ship', null]); assert.match(page.said, /It counts as in your ship now\./); await page.note.undo(); assert.equal(page.calls('undoOrderTaken').length, 1);
  await page.press('In storage there'); const [id, to, place] = page.calls('orderTaken').at(-1); assert.deepEqual([id, to], ['o1', 'store']); assert.match(place, /^ARC-L1/); assert.match(page.said, /Where I left things/);
  const off = await show('mine?tab=refine', order(NOW - HOUR), { settings: { cargoLog: false } }); assert.doesNotMatch(off.text, /In my ship/);
  const bare = await show('mine?tab=refine', order(NOW - HOUR, { load: undefined })); assert.doesNotMatch(bare.text, /Did you take it|In my ship|In storage there/); assert.match(bare.text, /Remove/);
});
test('one that runs is removed with all its goods, and comes back with them', { skip }, async () => {
  const page = await show('mine?tab=refine', order(NOW + HOUR), { settings: { stripped: { [GOLD]: 20, [TIN]: 2.5 } } });
  await page.press('Remove Refinery order of 15.36 SCU Gold, 2.5 SCU Tin at ARC-L1'); assert.deepEqual(page.calls('setSettings').at(-1), [{ stripped: { [GOLD]: 4.64 } }]);
});
test('what is still in the refinery is named on the page Sell, each of its goods', { skip }, async () => {
  const page = await show('mine?tab=sell', order(NOW + HOUR), { settings: { stripped: { [GOLD]: 20, [TIN]: 2.5 } } });
  assert.match(page.text, /15\.36 SCU Gold are still in the refinery at ARC-L1/); assert.match(page.text, /2\.5 SCU Tin are still in the refinery at ARC-L1/);
});
test('it has its own switch', { skip }, async () => {
  const page = await open('settings?tab=panel'); await page.press('Start a timer when I look at a refinery order'); assert.deepEqual(page.calls('setSettings').at(-1), [{ readRefinery: false }]);
  assert.equal(require('../src/settings').DEFAULTS.readRefinery, true);
});
test('a price for raw ore says why it does not go to UEX', { skip }, async () => {
  const row = (more) => ({ key: 'sell:x', id: 'commodity|gold ore', name: 'Gold (Ore)', side: 'sell', price: 2400, about: false, scu: null, status: null, level: null, updatedAt: NOW - HOUR + 0.5, on: true, sent: null, maybe: null, lack: 'raw', was: null, ...more });
  const seen = { on: true, panel: true, ready: 0, share: { set: true, app: true, kept: true, who: null }, auto: { on: false, said: null }, visits: [{ id: 1, updatedAt: NOW - HOUR + 0.5, shop: { id: 301, name: 'Refinery Ore Sales - ARC-L1', short: 'ARC-L1', place: 'ARC-L1', system: 'Stanton' }, own: null, reads: [], rows: [row()], ready: 0, picture: false }] };
  const page = await open('sell?tab=seen', { answers: { seen: () => seen } }); assert.match(page.text, /2,400 aUEC/); assert.match(page.text, /shop buys it, UEX takes no prices for raw ore/); assert.doesNotMatch(page.text, /null|undefined|level not read/);
});
