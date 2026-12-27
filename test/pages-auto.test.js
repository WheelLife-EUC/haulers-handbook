'use strict';
// "What updates by itself" over the real service: every line, when it last came, what one has to do for it, and the switch where it is off.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { faults, count } = require('./faults.cjs');
const { TABLE } = require('../src/api/auto');
const { SOURCES } = require('../src/data/sources');

const AUTO = 'settings?tab=auto';
const sound = (page, what) => { assert.deepEqual(faults(page), [], what); assert.ok(count(page.root) <= 225, `${what}: ${count(page.root)} words`); };
test('the table names only lists that exist, and nothing twice', () => {
  const lists = new Set(SOURCES.map((s) => s.name)); const ids = TABLE.map(([, id]) => id); assert.equal(new Set(ids).size, ids.length);
  for (const [group, id, name, how] of TABLE) { assert.ok(['game', 'screens', 'sites'].includes(group) && name, id); if (Array.isArray(how)) for (const n of how) assert.ok(lists.has(n), n); }
});
test('while the game talks its facts say now, and the lists say how often they come', { skip }, async () => {
  const page = await open(AUTO, { game: 'playing' }); assert.equal(page.big, 'This updates by itself'); assert.match(page.text, /The game tells the helper right now\./);
  for (const what of [/Money now/, /CrimeStat now/, /Where you are now/, /The ship you fly now/, /The job you track now/, /Cargo in your ship Worked out from your money not yet/, /Your ranks Open Rep in the mobiGlas/, /What lies in a store Open the Freight Manager there/, /then press Ctrl \+ Alt \+ R/, /Cargo prices Comes every 2 hours 13 h ago/, /Item prices Comes every 6 hours/, /Jobs and blueprints Comes every 7 days and with a new patch/, /Game servers Every time you open Home/]) assert.match(page.ear, what);
  sound(page, 'playing'); await page.press('Game servers'); assert.equal(page.went.screen, 'home');
});
test('without the game it says what is missing, and how to get it', { skip }, async () => {
  const page = await open(AUTO); assert.match(page.text, /so only the lists do that now\./); assert.match(page.ear, /Money off/); sound(page, 'off'); await page.press('Connect the game'); assert.equal(page.went.tab, 'game');
});
test('a switch that is off can be put on here', { skip }, async () => {
  const page = await open(AUTO, { game: 'playing', settings: { readRanks: false, notePrices: false } }); assert.match(page.ear, /Your ranks Open Rep in the mobiGlas off/); sound(page, 'two off');
  await page.press('Switch on, Your ranks'); assert.deepEqual(page.calls('setSettings').at(-1), [{ readRanks: true }]);
});
test('the search and Settings lead there', { skip }, async () => {
  const page = await open('settings'); const { card, rows } = await page.api.find('what updates by itself'); assert.match(JSON.stringify([card, rows[0]]), /"tab":"auto"/); assert.ok(page.find('automatic').some((r) => r.address[1].tab === 'auto'));
  const data = await open('settings?tab=data'); await data.press('What updates by itself'); assert.equal(data.went.tab, 'auto'); const auto = await open(AUTO); assert.deepEqual(auto.find('cargo prices')[0].address, ['settings', { tab: 'data' }]);
});
test('Home asks once whether a job is done', { skip }, async () => {
  const asks = { followed: () => null, jobAsk: () => ({ id: 'x', title: 'Small haul', sum: 25000, at: 1798099373644 - 60000 }) }; const page = await open('home', { answers: asks });
  assert.match(page.text, /You got 25,000 aUEC\. Did you finish "Small haul"\? .*Yes, tick it No/); sound(page, 'asked'); await page.press('Yes, tick it'); assert.deepEqual(page.calls('setJobAnswer').at(-1), [true]); assert.equal(page.said, 'The job is ticked.');
});
