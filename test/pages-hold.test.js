'use strict';
// The cargo in the ship as the player sees it: the line and the question on Home, and the block under Where I left things.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { faults, count } = require('./faults.cjs');

const ELESPO = 'commodity|elespo'; const G = { game: 'playing' }; const NOW = 1798099373644; // the time of the sample data
const carry = (...list) => ({ before: async (api) => { for (const [id, scu] of list) await api.addCargo(id, scu); } });
const FROM = { place: "Chawla's Beach, microTech", system: 'Stanton', short: "Chawla's Beach" };
const asks = (more) => ({ cargoAboard: () => ({ on: true, ship: null, rows: [], scu: 0, best: null, ask: { kind: 'bought', sum: 204000, at: NOW - 60000, from: FROM, ship: { id: 'x', name: 'Cutlass Black' }, goods: [{ id: ELESPO, scu: 34, name: 'Elespo' }, { id: 'commodity|gold', scu: 12, name: 'Gold' }, { id: 'commodity|tin', scu: 40, name: 'Tin' }], ...more } }) });
const idle = { followed: () => null };
const fine = (page, name) => { assert.deepEqual(faults(page), [], name); assert.ok(count(page.root) <= 225, `${name}: ${count(page.root)} words`); };

test('Home says what is aboard and where it sells best, and leads to the sell page', { skip }, async () => {
  for (const form of ['wide', 'tall', 'narrow']) { const page = await open('home', { ...carry([ELESPO, 34]), form, answers: idle }); assert.match(page.text, /You carry 34 SCU Elespo\. Best place to sell: .+?, about [\d,]+ aUEC, .+? Show me/, form); fine(page, form); }
  const page = await open('home', { ...G, ...carry([ELESPO, 34], ['commodity|agricium', 6]), answers: idle }); assert.match(page.text, /You carry 40 SCU of cargo\./); await page.press('Show me', {}); assert.deepEqual([page.went.screen, page.went.tab, page.went.have], ['sell', 'have', 'commodity|agricium:6,commodity|elespo:34']);
  assert.doesNotMatch((await open('home', { answers: idle })).text, /You carry/);
});
test('Home asks once what was bought, and one press answers', { skip }, async () => {
  const page = await open('home', { answers: { ...idle, ...asks() } }); assert.match(page.text, /You paid 204,000 aUEC at Chawla's Beach\. What did you buy\? (?:just now|1 min ago) 34 SCU Elespo 12 SCU Gold Something else/); fine(page, 'bought');
  await page.press('34 SCU Elespo'); assert.deepEqual(page.calls('setCargoAnswer'), [[ELESPO]]); assert.equal(page.said, '34 SCU Elespo is written down, worked out from what you paid.');
  const other = await open('home', { answers: { ...idle, ...asks() } }); await other.press('Something else'); assert.deepEqual(other.calls('setCargoAnswer'), [[null]]);
  const sold = await open('home', { answers: { ...idle, ...asks({ kind: 'sold', goods: [{ id: ELESPO, scu: 34, name: 'Elespo' }] }) } }); assert.match(sold.text, /You got 204,000 aUEC at Chawla's Beach\. Did you sell your cargo\?.*34 SCU Elespo Something else/); fine(sold, 'sold');
  const gone = await open('home', { answers: { ...idle, ...asks({ kind: 'gone', sum: null, from: null, goods: [] }) } }); assert.match(gone.text, /You died in your Cutlass Black\. Is your cargo gone\? (?:just now|1 min ago) Yes, it is gone No, I still have it/); fine(gone, 'gone'); await gone.press('Yes, it is gone'); assert.deepEqual(gone.calls('setCargoAnswer'), [[true]]);
});
test('the block In your ship stands above the places, and every amount can be changed, sold or taken off', { skip }, async () => {
  const page = await open('sell?tab=left', { ...G, ...carry([ELESPO, 34]) }); assert.match(page.region('cards'), /^In your ship .*Elespo.*written down .*Where to sell it.*Area 18 You are here/); fine(page, 'left');
  const held = async () => (await page.api.cargoAboard()).rows.map((r) => r.scu);
  const field = page.root.querySelector(`[aria-label="How much Elespo in your ship"]`) ?? page.root.querySelector('[data-key^="cargo "]'); field.focus(); field.value = '20'; field.dispatch('input'); field.dispatch('keydown', { key: 'Enter' }); await page.settled(); await new Promise((r) => setTimeout(r, 20)); await page.settled();
  assert.deepEqual(await held(), [20]); await page.note.undo(); await page.settled(); assert.deepEqual(await held(), [34]);
  await page.press('Gone'); assert.equal(page.said, '34 SCU Elespo is off the list.'); assert.deepEqual(await held(), []); assert.doesNotMatch(page.region('cards'), /In your ship/); await page.note.undo(); await page.settled(); assert.deepEqual(await held(), [34]);
  await page.press('Where to sell it'); assert.deepEqual([page.went.tab, page.went.have], ['have', `${ELESPO}:34`]);
});
test('with nothing lying around the cargo is the answer, and it can be written down by hand', { skip }, async () => {
  const none = { answers: { stash: () => [] } }; const page = await open('sell?tab=left', { ...none, ...carry([ELESPO, 34]) }); assert.match(page.big, /^34 SCU Elespo in your ship$/); assert.equal(page.main, 'Where to sell it'); fine(page, 'only cargo');
  const hand = await open('sell?tab=left', none); await hand.press('Write down cargo in my ship'); fine(hand, 'form'); await hand.press('Write it down'); assert.match(hand.text, /What is it/);
await hand.type('Cargo', 'Elespo', { enter: false }); await hand.press('Elespo'); await hand.type('How much', '12'); fine(hand, 'typed'); if (!(await hand.api.cargoAboard()).rows.length) await hand.press('Write it down'); assert.deepEqual((await hand.api.cargoAboard()).rows.map((r) => [r.id, r.scu, r.by]), [[ELESPO, 12, 'you']]); assert.equal(hand.said, '12 SCU Elespo is written down.');
});
test('the switch, the search and what is saved name it', { skip }, async () => {
  const page = await open('settings?tab=game', G); await page.press('Keep track of the cargo in my ship'); assert.deepEqual(page.calls('setSettings').at(-1), [{ cargoLog: false }]);
  for (const [typed, screen] of [['cargo in my ship', 'sell'], ['what do i carry', 'sell'], ['cargo tracking', 'settings']]) { const { card, rows } = await page.api.find(typed); assert.match(JSON.stringify([card, rows[0]]), new RegExp(`"screen":"${screen}"`), typed); }
  const saved = await open('settings?tab=saved', { answers: { saved: () => [{ kind: 'told', bytes: null, count: 1, at: NOW, restorable: null, what: ['cargo'] }] } }); assert.match(saved.text, /What the game told cargo in your ship/);
});
