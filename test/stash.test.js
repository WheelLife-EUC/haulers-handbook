'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { make: open, world } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const { createBook } = require('../src/data/book');
const temp = require('./temp.cjs');

/** The small world with two cities, and two outposts that share a name. */
function make(more = {}) {
  const spot = (id, name, star_system_name, planet_name) => ({ id, name, star_system_name, planet_name, is_available_live: 1 });
  return open({ data: { ...world(), uexCities: [spot(1, 'Lorville', 'Stanton', 'Hurston'), spot(2, 'Area 18', 'Stanton', 'ArcCorp')], uexOutposts: [spot(3, 'Onyx Facility', 'Stanton', 'Hurston'), spot(4, 'Onyx Facility', 'Pyro', 'Bloom')] }, ...more });
}
const brief = (rows) => rows.map((s) => [s.what, s.amount, s.place, s.system]);

test('what is put away is listed with its place, the newest first, and leads to both pages', () => {
  let now = NOW;
  const { s } = make({ now: () => now });
  const cannon = s.api.search('omnisky iii')[0];
  const [lorville] = s.api.places({ q: 'lorville' }).rows;
  assert.deepEqual(s.api.stash(), []);
  s.api.addStash(cannon.name, lorville.name, 2, cannon.id);
  now += 60000;
  const [mine, first] = s.api.addStash('  My good helmet ', "Dad's Cutlass");
  assert.deepEqual([mine.what, mine.amount, mine.place, mine.placeId, mine.entryId, mine.at], ['My good helmet', 1, "Dad's Cutlass", null, null, now], 'things and places of their own naming are fine too');
  assert.deepEqual([first.what, first.entryId, first.kind, first.placeId, first.system, first.amount], [cannon.name, cannon.id, 'item', lorville.id, lorville.system, 2]);
});

test('names are recognized however they are typed', () => {
  const { s } = make();
  const [place] = s.api.places({ q: 'area 18' }).rows;
  const [row] = s.api.addStash('agricium', place.name.toUpperCase(), 12.5);
  assert.deepEqual([row.what, row.kind, row.place, row.placeId, row.amount], ['Agricium', 'commodity', place.name, place.id, 12.5]);
  assert.deepEqual([s.api.addStash('Rifle', 'onyx facility')[0]].map((x) => [x.place, x.placeId]), [['Onyx Facility', null]], 'two places have that name, so it leads to neither');
});

test('more of the same in the same place is one line', () => {
  const { s } = make();
  const [[a], [b]] = ['lorville', 'area 18'].map((q) => s.api.places({ q }).rows);
  s.api.addStash('Agricium', a.name, 4);
  s.api.addStash('Agricium', b.name, 1);
  const rows = s.api.addStash('agricium', a.name.toLowerCase(), 6);
  assert.deepEqual(rows.map((r) => [r.placeId, r.amount]).sort(), [[a.id, 10], [b.id, 1]].sort());
});

test('the amount can be put right, and none left takes it off the list', () => {
  const { s } = make();
  const [row] = s.api.addStash('Agricium', 'Somewhere', 4);
  assert.deepEqual(brief(s.api.setStash(row.id, 3)), [['Agricium', 3, 'Somewhere', null]]);
  for (const odd of ['many', null, undefined, '', ' ', [], { toString: null }]) assert.deepEqual(brief(s.api.setStash(row.id, odd)), [['Agricium', 3, 'Somewhere', null]], 'what is no number changes nothing');
  assert.deepEqual(s.api.setStash(row.id, 0), []);
  const [again] = s.api.addStash('Agricium', 'Somewhere', 4);
  assert.deepEqual(s.api.removeStash('nobody').length, 1);
  assert.deepEqual(s.api.removeStash(again.id), []);
});

test('what was just taken off can be put back as it was, with its day', () => {
  let now = NOW;
  const { s } = make({ now: () => now });
  s.api.addStash('Agricium', 'Lorville', 4);
  now += 60000;
  s.api.addStash('Helmet', 'my Cutlass', 2);
  now += 7 * 3600000;
  const before = s.api.stash();
  const [row] = before.filter((x) => x.what === 'Agricium');
  s.api.removeStash(row.id);
  assert.deepEqual(s.api.restoreStash(row), before, 'the same line, seven hours old');
  assert.deepEqual(s.api.restoreStash(row), before, 'pressed twice it is there once');
  s.api.removeStash(row.id);
  s.api.addStash('Agricium', 'Lorville', 1);
  assert.deepEqual(s.api.restoreStash(row).filter((x) => x.what === 'Agricium').map((x) => [x.amount, x.at]), [[5, now]], 'onto what was put there since');
  assert.deepEqual([now + 5, 'x', undefined].map((at) => s.api.restoreStash({ what: 'Rifle', place: `at ${at}`, amount: 1, at })[0].at), [now, now, now], 'a day that cannot be is today');
  assert.equal(s.api.restoreStash({ what: 'Old rifle', place: 'Lorville', amount: 1, at: null }).at(-1).at, null, 'nobody knows its day');
  for (const odd of [null, undefined, 5, {}, { what: 'Rifle' }]) assert.throws(() => s.api.restoreStash(odd), /Put in a (?:name|place) first/);
});

test('without a name or a place nothing is written down, and it says what is missing', () => {
  const { s } = make();
  assert.throws(() => s.api.addStash(' ', 'Lorville'), /What is it\?/);
  assert.throws(() => s.api.addStash('Helmet', ''), /Where is it\?/);
  for (const odd of [-2, Infinity, 'many', { toString: null }]) assert.throws(() => s.api.addStash('Helmet', 'Lorville', odd), /How many\?/);
  for (const odd of [{}, NaN, Infinity, ['a']]) { assert.throws(() => s.api.addStash(odd, 'Lorville'), /What is it\?/); assert.throws(() => s.api.addStash('Helmet', odd), /Where is it\?/); }
  for (const many of [5e9, '5000000000', 1e300]) assert.throws(() => s.api.addStash('Helmet', 'Lorville', many), /That is too many\. Put in a number up to 1,000,000,000\./);
  assert.deepEqual(s.api.stash(), []);
  const [row] = s.api.addStash('Waste', 'Lorville', 1e9);
  assert.throws(() => s.api.addStash('Waste', 'Lorville', 1), /That is too many/);
  assert.throws(() => s.api.setStash(row.id, 1e300), /That is too many/);
  assert.equal(s.api.stash()[0].amount, 1e9);
  s.api.removeStash(row.id);
  assert.equal(s.api.addStash('x'.repeat(300), 'Lorville')[0].what.length, 80);
});

test('the list lasts, and what is damaged in it is left out', (t) => {
  t.mock.method(console, 'error', () => {});
  const file = path.join(temp(), 'book.json');
  fs.writeFileSync(file, JSON.stringify({ stash: [{ id: 'a', what: 'Helmet', place: 'Lorville', amount: '2', at: 5 }, { what: 'No place' }, 7, { what: 'Rifle', place: 'Area 18', amount: -1 }] }));
  const book = createBook(file);
  assert.deepEqual(book.get().stash.map((x) => [x.what, x.place, x.amount, x.at, typeof x.id]), [['Helmet', 'Lorville', 2, 5, 'string'], ['Rifle', 'Area 18', 1, null, 'string']], 'without a date nobody knows when it was put there');
  assert.match(book.trouble, /left out/);
  book.setStash(book.get().stash.slice(1));
  assert.deepEqual(createBook(file).get().stash.map((x) => x.what), ['Rifle']);
});
