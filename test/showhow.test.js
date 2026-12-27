'use strict';
// What a sentence of the game is about, and that the sentences picked out of Help for the card are still the ones that were meant.
const test = require('node:test');
const assert = require('node:assert/strict');
const { saidOf, showHow, ANSWERS } = require('../src/data/showhow');
const { answers } = require('../src/data/coach/howto.json');

test('a sentence of the game tells what is to be done', () => {
  const said = { 'Go to Levski': 'fly', 'Return to the station': 'fly', 'Return the box': 'down', 'Deliver 0/3 SCU of Tin to Area 18': 'down', 'Eliminate all hostiles': 'fight', 'Clear 0/4 enemy ships': 'fight', 'Retrieve the package': 'up', 'Scan the wreck': 'scan', 'Locate the missing pilot': 'find', 'Mine 5 SCU of Tin': 'mine', 'Calibrate the array': null };
  for (const [text, is] of Object.entries(said)) assert.equal(saidOf(text), is, text); assert.equal(saidOf(null), null);
});
test('the sentences for the card are the right ones of each answer', () => {
  const first = { fly: /NAV/, down: /Freight Manager/, up: /point at the box/, fetch: /Freight Manager/, scan: /scanning mode/, find: /ping/, strip: /salvage mode/, ships: /SCM/, foot: /draw a weapon/, mineShip: /mining mode/, mineHand: /scan it/ };
  for (const [kind, parts] of Object.entries(ANSWERS)) for (let n = 0; n < parts.length; n += 2) { const a = answers.find((x) => x.id === parts[n]); assert.ok(a, parts[n]); const says = parts[n + 1].map((x) => (typeof x === 'string' ? x : a.steps[x])); assert.ok(says.every(Boolean), kind); if (!n) assert.match(says[0], first[kind], kind); }
  const answer = (id) => { const a = answers.find((x) => x.id === id); return { ...a, keys: a.keys ?? [] }; };
  assert.match(showHow('fight', { answer, drawn: { draw: 'ships', big: 'Beat them in your ship' } }).how[0], /SCM/, 'on the way to their ship as well'); assert.match(showHow('fight', { answer, drawn: { draw: 'foot', big: 'Beat them on foot' }, flies: true }).how[0], /draw/);
  assert.deepEqual(showHow(null, { answer }), { how: [], keys: [] });
});
