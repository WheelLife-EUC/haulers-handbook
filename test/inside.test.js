'use strict';
// From the hangar to the counter: the way on foot in a station or a city, and the photo another player took of the terminal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ways, plans } = require('../src/data/coach/inside.json');
const { wayInside, photoOf, planOf } = require('../src/data/inside');
const { okLink } = require('../src/links');
const { market, price, AT } = require('./market.cjs');

const S = 'Stanton';
const step = (w, kind) => w.steps.find((s) => s.kind === kind);
const MAP = 'Press F2, then 1, for the map of the place. It can guide you there.';
const walkOf = (counter, place) => ways.find((w) => w.counter === counter && w.places.some((p) => place.startsWith(p)));

test('the step at the counter begins with the way there, before one has even landed', () => {
  const w = market({ prices: [price('Metal', 'arc', { sell: 100 })] });
  const id = w.s.api.search('Metal').find((e) => e.name === 'Metal').id;
  const sell = step(w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [id]: 12 } }], from: w.here }), 'sell');
  const walk = walkOf('Admin office', 'ARC-L1');
  assert.ok(walk.how.length > 0);
  assert.deepEqual(sell.how, [...walk.how, MAP, 'In the terminal, choose your ship as the source.']);
  assert.deepEqual(sell.keys.map((k) => k.keys), ['F2', '1', 'F']);
});

test('who is there already gets the same way, and at an outpost there is none to tell', () => {
  const w = market({ prices: [price('Metal', 'arc', { sell: 100 }), price('Metal', 'samson', { sell: 80 })] });
  const id = w.s.api.search('Metal').find((e) => e.name === 'Metal').id;
  const at = (key, from) => step(w.api.way({ stops: [{ place: AT[key], system: S, sell: { [id]: 12 } }], from }), 'sell');
  assert.deepEqual(at('arc', { place: AT.arc, system: S }).how, at('arc', w.here).how);
  assert.ok(!at('samson', w.here).how.includes(MAP));
});

test('a place whose inside nobody described gets the map of the game and no guess', () => {
  assert.equal(wayInside({ place: 'Nowhere Station, Hurston', counter: 'Admin office' }), null);
  assert.equal(wayInside({ place: 'ARC-L1 Wide Forest Station, ArcCorp', counter: 'Juice Bar' }), null);
  assert.equal(wayInside({ place: 'ARC-L1 Wide Forest Station, ArcCorp', counter: null }), null);
  assert.equal(wayInside({ place: 'ARC-L10 Station, ArcCorp', counter: 'Admin office' }), null, 'ARC-L1 is not ARC-L10');
});

test('no place has two ways to one counter', () => {
  const all = ways.flatMap((w) => w.places.map((p) => `${p} ${w.counter} ${w.inside ?? ''}`));
  assert.deepEqual(all.filter((x, i) => all.indexOf(x) !== i), []);
});

test('the photo of a terminal is the page of UEX that has it', () => {
  const at = (name, screenshot = 'x.jpg') => photoOf({ name, screenshot });
  assert.equal(at('Admin - ARC-L1'), 'https://uexcorp.space/terminals/info?name=admin-arc-l1');
  assert.equal(at("Admin - Rod's Fuel 'N Supplies"), 'https://uexcorp.space/terminals/info?name=admin-rod-s-fuel-n-supplies');
  assert.equal(at('Admin - Pyro Gateway (Stanton)'), 'https://uexcorp.space/terminals/info?name=admin-pyro-gateway-stanton');
  assert.equal(at('Admin - Dudley & Daughters'), 'https://uexcorp.space/terminals/info?name=admin-dudley-daughters');
  assert.equal(at('Admin - ARC-L1', ''), null, 'no page without a photo on it');
  assert.equal(okLink(at("Admin - Rod's Fuel 'N Supplies")), true);
});

test('the floor plan is a link to the page that draws it, and of that site nothing else opens', () => {
  const page = 'https://quattrobaje3na-png.github.io/Star-Citizen-Location-Finder/interiors/index.html?z=';
  assert.equal(planOf('CRU-L1 Ambitious Dream Station'), `${page}cru-l1`);
  assert.deepEqual(['Pyro Gateway (Stanton)', 'Pyro Gateway (Nyx)', 'Stanton Gateway (Pyro)'].map(planOf), ['stanton-pyro-gateway', 'nyx-pyro-gateway', 'pyro-stanton-gateway'].map((z) => page + z), 'each side of a tunnel has its own');
  assert.equal(planOf('Shady Glen Farms'), null);
  for (const place of Object.keys(plans)) assert.equal(okLink(planOf(place)), true, place);
  for (const url of ['https://quattrobaje3na-png.github.io/', 'https://quattrobaje3na-png.github.io/Star-Citizen-Location-Finder/interiors/data/levski.json', 'https://somebody.github.io/Star-Citizen-Location-Finder/interiors/index.html']) assert.equal(okLink(url), false, url);
});

test('a counter without a name of its own has its way too', () => {
  assert.match(wayInside({ place: 'Levski', counter: null }).how.join(' '), /Cargo Office/);
});
