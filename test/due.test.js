'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dueIn } = require('../src/data/due');
const { SOURCES } = require('../src/data/sources');

const MIN = 60000; const HOUR = 60 * MIN; const NOW = 1796000000000; const USUAL = 30 * MIN;
const all = (more = {}) => SOURCES.map((s) => ({ name: s.name, savedAt: NOW, error: null, ...more[s.name] }));
test('the next look comes when the first list is old enough, a minute later, and never before', () => {
  assert.equal(dueIn(all(), NOW, USUAL), null, 'the cargo prices are good for two hours');
  assert.equal(dueIn(all({ uexCommodityPrices: { savedAt: NOW - 110 * MIN } }), NOW, USUAL), 11 * MIN);
  assert.equal(dueIn(all({ uexItemPrices: { savedAt: NOW - 6 * HOUR + 1 } }), NOW, USUAL), MIN + 1);
});
test('a list that failed, is missing or too old waits for the usual look', () => {
  for (const x of [{ savedAt: NOW - 110 * MIN, error: 'site is down' }, { savedAt: null }, { savedAt: NOW - 2 * HOUR }, { savedAt: NOW - 90 * HOUR }]) assert.equal(dueIn(all({ uexCommodityPrices: x }), NOW, USUAL), null, JSON.stringify(x));
  assert.equal(dueIn([], NOW, USUAL), null); assert.equal(dueIn([{ name: 'gone', savedAt: NOW - HOUR, error: null }], NOW, USUAL), null);
});
