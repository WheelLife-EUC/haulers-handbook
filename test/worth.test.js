'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { amount, counted, best, tie, pick, ranked, cheapest, nearest, hot, usual, lone, short, kindOf, band, verdict, landsOn, sells, wayCost } = require('../src/data/worth');
const { NOW } = require('./fixture.cjs');

const DAY = 86400000;
const MIN = 60;
/** A report: the price, the place, how many days old it is, and the flight there. What lies behind the jump tunnel is in Pyro. */
const o = (price, place, days, seconds, jumps = 0, more = {}) => ({
  price, shop: 'Counter', place, system: jumps ? 'Pyro' : 'Stanton', updatedAt: NOW - days * DAY, old: days > 60, stock: null, demand: null, stockCode: null, boxes: null,
  way: seconds == null ? null : { seconds, jumps }, ...more,
});
const from = { now: NOW, flight: (x) => x.way };
const lands = (x) => !x.small;
const sold = (offers, more) => { const b = best(offers, { ...from, ...more }); return b && [b.offer.place, b.beyond?.price ?? null, b.without?.price ?? null, b.small?.price ?? null]; };

// ---- which reports count, and where to sell

test('a report older than two weeks steps back behind a fresh one', () => {
  const offers = [o(1000, 'Here', 3, 0), o(1200, 'Old Place', 53, MIN)];
  assert.deepEqual(sold(offers), ['Here', null, null, null]);
  assert.equal(counted(offers, { now: NOW }).length, 1);
  assert.equal(sold([o(1000, 'Here', 8, 0), o(1200, 'Old Place', 53, MIN)])[0], 'Old Place', 'none of this week, so both count');
});
test('a full shop is no answer, and neither is a report of more than two months', () => {
  assert.equal(best([o(5000, 'Full Place', 1, MIN, 0, { stockCode: 7 }), o(9000, 'Dead Place', 61, MIN)], from), null);
  assert.equal(best([], from), null);
  assert.deepEqual(counted([o(1, 'Empty', 1, 0, 0, { stockCode: 1 }), o(2, 'Bare', 1, 0, 0, { stock: 0 }), o(3, 'Full', 1, 0, 0, { stockCode: 7 })], { side: 'buy', now: NOW }).map((x) => x.place), ['Full'], 'for a buyer a full shelf is a good one');
});
test('a tunnel has to bring more than a tenth', () => {
  assert.deepEqual(sold([o(1000, 'Here', 3, 0), o(1100, 'Ruin Station', 1, 300, 1)]), ['Here', 1100, null, null], 'exactly a tenth more is not enough');
  assert.deepEqual(sold([o(1000, 'Here', 3, 0), o(1101, 'Ruin Station', 1, 300, 1)]), ['Ruin Station', null, 1000, null]);
  assert.deepEqual(sold([o(1101, 'Ruin Station', 1, 300, 1)]), ['Ruin Station', null, null, null], 'nobody buys it on this side');
});
test('at the same price the way and the age decide', () => {
  assert.equal(sold([o(1000, 'Here', 7, 0), o(1000, 'Next door', 1, MIN)])[0], 'Next door', '1 + 1 against 0 + 7');
  assert.equal(sold([o(1000, 'Here', 3, 0), o(1000, 'Next door', 1, 4 * MIN)])[0], 'Here', '0 + 3 against 4 + 1');
  assert.equal(sold([o(1000, 'Nowhere', 1, null), o(1000, 'Next door', 1, 4 * MIN)])[0], 'Next door', 'a way nobody knows counts as long, with a tunnel');
  const row = (x) => ({ ...x, flight: x.way });
  assert.deepEqual([o(1, 'A', 2, 5 * MIN), o(1, 'B', 1, MIN), o(1, 'C', 0, 0, 1)].map(row).sort(tie(NOW)).map((x) => x.place), ['B', 'A', 'C']);
});
test('a boiling moon comes last among equals', () => {
  assert.equal(sold([o(390000, 'HDMS-Norgaard, Aberdeen', 1, 2 * MIN), o(390000, 'HDMS-Edmond, Hurston', 1, 9 * MIN)])[0], 'HDMS-Edmond, Hurston');
  assert.equal(sold([o(390001, 'HDMS-Norgaard, Aberdeen', 1, 2 * MIN), o(390000, 'HDMS-Edmond, Hurston', 1, 9 * MIN)])[0], 'HDMS-Norgaard, Aberdeen');
  assert.deepEqual(['HDMS-Lathan, Arial', 'Arial', 'HDMS-Edmond, Hurston', null].map((place) => hot({ place })), [true, true, false, false]);
});
test('for illegal goods a place without reported security comes first', () => {
  const offers = [o(1000, 'Here', 1, 0, 0, { guard: true }), o(1000, 'Quiet', 1, 10 * MIN)];
  assert.equal(sold(offers, { watched: (x) => !!x.guard })[0], 'Quiet');
  assert.equal(sold(offers)[0], 'Here');
});
test('a place whose pads are too small for the ship is no answer, and is named as what it is', () => {
  const small = { small: true };
  assert.deepEqual(sold([o(7600, 'Terra Mills', 1, 4 * MIN), o(8500, "Seer's Canyon", 1, 9 * MIN, 1, small)], { lands }), ['Terra Mills', null, null, 8500], 'not "more elsewhere": nobody can land there');
  assert.deepEqual(sold([o(7600, 'Terra Mills', 1, 4 * MIN), o(7700, "Seer's Canyon", 1, 9 * MIN, 1, small)], { lands }), ['Terra Mills', null, null, null], 'with larger pads it would not be the answer either');
  assert.deepEqual(sold([o(1000, 'Tiny', 1, 0, 0, small), o(2000, 'Ruin Station', 1, 300, 1)], { lands }), ['Ruin Station', null, null, null], 'nor what one gets without the tunnel');
  assert.deepEqual(sold([o(1000, 'Tiny', 1, 0, 0, small), o(900, 'Far', 30, 300)], { lands }), ['Far', null, null, 1000], 'and it makes no other report step back');
  const only = best([o(1000, 'Tiny', 1, 0, 0, small), o(9000, 'Dead Place', 61, 0)], { ...from, lands });
  assert.deepEqual([only.offer.place, only.offer.tight, only.small], ['Tiny', true, null], 'nobody else buys it: it is named, with the warning');
  assert.equal(best([o(1000, 'Here', 1, 0)], { ...from, lands }).offer.tight, false);
});

// ---- where to buy

const three = () => [o(4994, 'Here', 2, 0), o(4509, 'Gate', 3, 4 * MIN), o(4000, 'Pyro shop', 1, 10 * MIN, 1)];
test('buying counts the way, the tunnel and the age', () => {
  assert.deepEqual(ranked(three(), from).map((x) => [x.place, Math.round(x.total), x.minutes, x.jumps, x.here, x.days]), [['Here', 5194, 0, 0, true, 2], ['Gate', 11809, 4, 0, false, 3], ['Pyro shop', 22100, 10, 1, false, 1]]);
  const forty = pick(three(), { ...from, count: 40 });
  assert.deepEqual([forty.place, forty.cost, Math.round(forty.total)], ['Pyro shop', 160000, 178100]);
  assert.equal(Math.round(pick([o(4000, 'Nowhere', 0, null), o(90000, 'Gate', 1, 4 * MIN)], from).total), 22000, 'a way nobody knows, in the own star system');
  assert.equal(Math.round(pick([o(4000, 'Nowhere', 0, null, 1), o(90000, 'Gate', 1, 4 * MIN)], from).total), 27000, 'in another one there is a tunnel on it, too');
  assert.equal(pick([], from), null);
});
test('from a place that is on no map the shops of its star system go first', () => {
  const lost = { now: NOW, flight: () => null, system: 'Stanton' };
  const offers = [o(1000, 'Here', 1, null), o(1050, 'Pyro shop', 1, null, 1)];
  const sell = (more) => { const { offer, beyond, without } = best([...offers, ...more], lost); return [offer.place, beyond?.place ?? null, without?.place ?? null]; };
  assert.deepEqual([sell([]), sell([o(1200, 'Pyro mine', 1, null, 1)])], [['Here', 'Pyro shop', null], ['Pyro mine', null, 'Here']]);
  const dear = [o(1050, 'Here', 1, null), o(1000, 'Pyro shop', 1, null, 1)];
  for (const how of [pick, nearest, cheapest]) assert.equal(how(dear, lost).place, 'Here');
  assert.deepEqual([pick(dear, { ...lost, system: 'Pyro' }).place, tie(NOW, undefined, 'Pyro')(...dear.map((x) => ({ ...x, flight: null }))) > 0], ['Pyro shop', true]);
});
test('the cheapest and the nearest shop are facts beside the answer', () => {
  assert.equal(cheapest(three(), from).price, 4000);
  assert.equal(nearest(three(), from).price, 4994);
  const twice = cheapest([o(100, 'Far', 0, 5 * MIN), o(100, 'Near', 1, MIN)], from);
  assert.deepEqual([twice.place, Math.round(twice.total)], ['Near', 4200], 'never a second shop with the same price');
  assert.deepEqual([cheapest([], from), nearest([], from)], [null, null]);
});
test('a shelf with less than the load is no answer while another one has enough', () => {
  const offers = [o(100, 'Here', 1, 0, 0, { stock: 11, boxes: [1, 2] }), o(70, 'Pyro shop', 1, 10 * MIN, 1, { stock: 35, boxes: [1] })];
  const at = (scu) => { const p = pick(offers, { ...from, scu }); return [p.place, p.load, p.cost]; };
  assert.deepEqual([5, 12, 40].map(at), [['Here', 5, 500], ['Pyro shop', 12, 840], ['Here', 40, 4000]]);
  assert.equal(pick([o(4000, 'Here', 1, 0, 0, { stockCode: 1 }), o(5000, 'Gate', 1, 4 * MIN)], from).price, 5000, 'sold out here');
});
test('cargo comes in whole boxes', () => {
  const at = (boxes) => { const p = pick([o(8265, 'Mine', 1, 5 * MIN, 0, { boxes })], { ...from, scu: 0.5 }); return [p.load, p.cost]; };
  assert.deepEqual([at([4, 8]), at([1, 2, 4]), at(null)], [[4, 33060], [1, 8265], [1, 8265]]);
  assert.equal(pick([o(10, 'Mine', 1, 0, 0, { boxes: [2, 4] })], { ...from, scu: 6 }).load, 6, 'a load that fits is not made larger');
  assert.equal(pick([o(10, 'Mine', 1, 0)], from).load, null, 'things are no cargo');
});
test('without a place the home system answers and no minutes are named', () => {
  const brief = (p) => [p.price, p.minutes, p.jumps, p.flight, p.here];
  assert.deepEqual(brief(pick(three(), { now: NOW })), [4509, null, null, null, false]);
  assert.equal(pick(three(), { now: NOW, system: 'Pyro' }).price, 4000);
  assert.equal(pick(three(), { now: NOW, system: 'Nyx' }).price, 4000, 'nobody sells it at home');
  const b = best([o(1000, 'A', 9, 0), o(1000, 'B', 1, 0)], { now: NOW });
  assert.deepEqual([b.offer.place, b.offer.minutes, b.offer.flight], ['B', null, null]);
  const two = (price, system) => { const x = best([o(1000, 'Here', 1, 0), o(price, 'Ruin Station', 1, 0, 1)], { now: NOW, system }); return [x.offer.place, x.beyond?.price ?? null, x.without?.price ?? null]; };
  assert.deepEqual([two(1100), two(1101), two(1000), two(900, 'Pyro')], [['Here', 1100, null], ['Ruin Station', null, 1000], ['Here', null, null], ['Here', null, 900]], 'another star system than home lies behind a tunnel');
});
test('another place on the same planet is not here, though the map knows no way', () => {
  const near = { seconds: 0, jumps: 0, here: false };
  const p = pick([o(100, 'HDMS-Edmond, Hurston', 0, 0)], { now: NOW, flight: () => near });
  assert.deepEqual([p.here, p.minutes, p.total, wayCost(near), wayCost({ seconds: 0, jumps: 0 })], [false, 0, 3100, 3000, 0]);
});
test('pads and shelves are taken as players reported them', () => {
  assert.deepEqual([['S,M', 'M'], ['XS,S', 'M'], ['XL', 'XS'], [null, 'M'], ['S', null], ['', 'L']].map(([pads, pad]) => landsOn(pads, pad)), [true, false, true, true, true, true]);
  assert.deepEqual([{}, { old: true }, { stock: 0 }, { stockCode: 1 }, { stockCode: 7, stock: 3 }].map(sells), [true, false, false, false, true]);
});
test('only an old report is left: it answers, and says so', () => {
  const p = pick([o(4000, 'Dead', 90, 0)], from);
  assert.deepEqual([p.price, p.old, p.days], [4000, true, 90]);
  assert.equal(pick([o(4000, 'Dead', 90, 0), o(9000, 'Gate', 1, MIN)], from).price, 9000);
});
test('a shop whose pads are too small stands last, with its mark', () => {
  const offers = [o(100, 'Tiny', 1, 0, 0, { small: true }), o(5000, 'Gate', 1, 4 * MIN), o(9000, 'Farther', 1, 5 * MIN)];
  assert.deepEqual(ranked(offers, { ...from, lands }).map((x) => [x.place, x.tight]), [['Gate', false], ['Farther', false], ['Tiny', true]]);
  assert.deepEqual([pick, cheapest, nearest].map((rule) => rule(offers, { ...from, lands }).place), ['Gate', 'Gate', 'Gate']);
  assert.equal(pick(offers, { ...from, lands }).small.place, 'Tiny', 'it would be the answer, but for its pads');
  assert.equal(pick(offers, from).small, null);
  assert.deepEqual([pick([offers[0]], { ...from, lands })].map((x) => [x.place, x.tight, x.small]), [['Tiny', true, null]], 'nobody else sells it');
  const cargo = [o(100, 'Tiny', 1, 0, 0, { small: true, stock: 90 }), o(120, 'Gate', 1, MIN, 0, { stock: 3 })];
  assert.equal(pick(cargo, { ...from, lands, scu: 40 }).place, 'Gate', 'a shelf that is full is no use where the ship cannot land');
  assert.equal(pick([o(100, 'Tiny', 1, 0, 0, { small: true }), o(90, 'Pyro shop', 1, 0, 1)], { now: NOW, lands }).place, 'Pyro shop', 'nor is one at home');
});
test('what is not known never counts as good', () => {
  const slow = { flight: { seconds: null, jumps: 0 } };
  const rows = ranked([o(100, 'No drive', 1, 0), o(100, 'Timed', 1, 14 * MIN)], { now: NOW, flight: (x) => (x.place === 'Timed' ? x.way : slow.flight) });
  assert.deepEqual(rows.map((x) => [x.place, x.here, x.minutes, x.jumps]), [['Timed', false, 14, 0], ['No drive', false, null, 0]]);
  const undated = pick([o(100, 'Undated', 0, 0, 0, { updatedAt: null, old: true })], from);
  assert.deepEqual([undated.days, Number.isFinite(undated.total)], [null, true]);
  assert.equal(pick([o(100, 'Tomorrow', -2, 0)], from).days, 0, 'the clock of this PC may be behind');
});
test('an answer is plain data and leaves the reports as they are', () => {
  const offers = three();
  const before = structuredClone(offers);
  const far = { seconds: 100, minutes: 2, jumps: 0, legs: [{ system: 'Stanton' }], missing: ['landing'] };
  const { offer } = best(offers, { now: NOW, flight: () => far });
  assert.deepEqual(offer.flight, { seconds: 100, minutes: 2, jumps: 0, here: false }, 'the rest of the way is a matter for the page of the way');
  assert.deepEqual(structuredClone(pick(offers, from)), pick(offers, from));
  assert.deepEqual(offers, before);
});

// ---- what a price means

test('"usually" is said from 3 % on', () => {
  const at = (price, average) => usual({ price, usual: average });
  assert.deepEqual([at(103, 100), at(102.9, 100), at(90, 100)], [{ usual: 100, way: 'high' }, null, { usual: 100, way: 'low' }]);
  assert.deepEqual([at(5, 0), at(5, null), usual({ price: 5 }), usual(null)], [null, null, null, null]);
});
test('a price only one or two places pay is told apart', () => {
  const pays = (...prices) => prices.map((p, i) => o(p, 'ABCD'[i], 1, 0));
  assert.deepEqual(lone(pays(900, 800, 100, 90), { ...from, usualSell: 100 }), { places: ['A', 'B'], others: 100 });
  assert.deepEqual(lone(pays(900, 300), from), { places: ['A'], others: 300 });
  assert.equal(lone(pays(900, 301), from), null);
  assert.deepEqual(lone(pays(900), { ...from, usualSell: 300 }), { places: ['A'], others: null });
  assert.equal(lone([], from), null);
});
test('places go by the name that pilots use', () => {
  const names = {
    'ARC-L4 Faint Glen Station, ArcCorp': 'ARC-L4', "People's Service Station Delta, Nyx": 'PSS Delta', 'Shubin Mining Facility SMCa-6, Calliope': 'SMCa-6', 'ArcCorp Mining Area 056, Wala': 'Mining Area 056',
    "Samson & Son's Salvage Center, Wala": "Samson & Son's", 'Starlight Service Station, Bloom': 'Starlight Service', 'Rayari Deltana Research Outpost, microTech': 'Rayari Deltana', 'Reclamation & Disposal Orinth, Hurston': 'Orinth',
    "Brio's Breaker Yard, Daymar": "Brio's", 'Ruin Station, Terminus': 'Ruin Station', 'Area 18, ArcCorp': 'Area 18', 'Pyro Gateway (Stanton)': 'Pyro Gateway (Stanton)', ArcCorp: 'ArcCorp',
  };
  assert.deepEqual(Object.keys(names).map(short), Object.values(names));
  assert.equal(short(null), '');
  assert.equal(pick([o(1, '', 1, 0, 0, { shop: 'Platinum Bay' })], from).short, 'Platinum Bay', 'some reports name no place');
});
test('every thing is of one kind', () => {
  const cargo = (name, piece = null) => ({ kind: 'commodity', name, piece });
  const twins = new Set(['agricium']);
  assert.deepEqual([cargo('Agricium (Ore)'), cargo('Quantainium (Raw)'), cargo('Raw Silicon'), cargo('Agricium'), cargo('Hadanite', 0.001), cargo('Waste')].map((e) => kindOf(e, 'Cargo', twins)), ['raw', 'raw', 'raw', 'refined', 'gem', 'cargo']);
  const item = (what, name = 'Thing') => kindOf({ kind: 'item', name }, what);
  assert.deepEqual(['Quantum drive', 'Personal weapon', 'Helmet', 'Medical item', 'Hacking tool', 'Ship paint'].map((what) => item(what)), ['part', 'weapon', 'armor', 'supply', 'tool', 'other']);
  assert.equal(item('Personal weapon', 'Cambio SRT'), 'tool', 'the price site files it under weapons');
});
test('a find is worth keeping, a slot, or nothing', () => {
  const gear = (price) => band({ kind: 'item' }, price);
  assert.deepEqual([999, 1000, 9999, 10000].map(gear), ['leave', 'slot', 'slot', 'keep']);
  assert.deepEqual([gear(null), gear(0), band({ kind: 'commodity' }, 50000), band(null, 5)], [null, null, null, null]);
});
test('an amount is a number from nothing to a billion, also as text, and anything else is none at all', () => {
  assert.deepEqual([0, 12, 0.5, 1e9, '0', '46', ' 12.5 ', '1e3'].map(amount), [0, 12, 0.5, 1e9, 0, 46, 12.5, 1000]);
  for (const none of [undefined, null, '', '  ', 'abc', '12 SCU', -1, '-1', 1e9 + 1, 1e308, '1e308', Infinity, -Infinity, NaN, true, [], [5], {}, () => 5, 5n]) assert.equal(amount(none), null);
});
test('what to do with a thing is the first line that is true', () => {
  const all = { goal: { id: 'g' }, fits: { ok: true, better: true }, refine: { refined: 100, raw: 44 }, best: { price: 1 }, reports: 3, wanted: 1, uses: 2, shops: 1 };
  const lines = [];
  for (const key of ['goal', 'fits', 'refine', 'best', 'reports', 'wanted', 'uses', 'shops', null]) { lines.push(verdict(all)); if (key) delete all[key]; }
  assert.deepEqual(lines, ['goal', 'fits', 'refine', 'sell', 'old', 'wikelo', 'craft', 'buy', 'none']);
  assert.equal(verdict({ refine: { refined: 100, raw: 45 }, best: {} }), 'sell', 'refining has to bring more than selling it raw');
  assert.equal(verdict({ fits: { ok: true, better: false } }), 'none');
  assert.equal(verdict(), 'none');
});

// ---- ctx.shop: the same with the clock, the way, the ship and the player filled in

const shopPart = require('../src/api/shop');
const PLACES = [
  { id: 'id_city:1', name: 'Area 18', around: 'ArcCorp', system: 'Stanton', pads: 'S,M,L', monitored: true }, { id: 'id_outpost:2', name: 'Tiny', around: 'Wala, ArcCorp', system: 'Stanton', pads: 'XS,S', monitored: false },
  { id: 'id_city:3', name: 'Lorville', around: 'Hurston', system: 'Stanton', pads: null, monitored: true }, { id: 'id_space_station:4', name: 'Ruin Station', around: 'Pyro VI', system: 'Pyro', pads: 'L', monitored: false },
];
const spots = { a18: ['Area 18, ArcCorp', 'id_city:1'], tiny: ['Tiny, Wala', 'id_outpost:2'], edmond: ['HDMS-Edmond, Hurston', null], lorville: ['Lorville, Hurston', 'id_city:3'], ruin: ['Ruin Station, Pyro VI', 'id_space_station:4'] };
const offer = (price, spot, more) => ({ ...o(price, spots[spot][0], 1, null, 0, more), system: spot === 'ruin' ? 'Pyro' : 'Stanton', placeId: spots[spot][1] });
/** Only what api/shop.js asks for. Every place is two minutes from the next one, and `asked` keeps what the map was asked. */
function shopFor({ at = null, seen = null, shipId = 'cutty', home = null, legalOnly, list = [] } = {}) {
  const asked = [];
  const ships = [{ id: 'cutty', kind: 'ship', pad: 'M' }, { id: 'aurora', kind: 'ship', pad: 'XS' }];
  const ctx = {
    m: { places: PLACES, catalog: { list, byId: new Map([...ships, ...list].map((e) => [e.id, e])) }, raw: { gameMap: { places: [{ name: 'microTech', system: 'Stanton', body: 'Planet' }] } } },
    now: () => NOW, settings: { get: () => ({ at, shipId, legalOnly }) }, coach: { player: () => ({ home }) }, game: { here: () => seen },
    travel: { flight: (a, b, ship) => { asked.push([a.place, b.place, ship]); return b.place === 'Nowhere' ? null : { seconds: 120, minutes: 2, jumps: a.system === b.system ? 0 : 1, legs: [] }; } },
  };
  shopPart(ctx);
  return { shop: ctx.shop, ctx, asked };
}
const A18 = { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW };

test('where the player is: as asked, else as the game says while it runs, else as they said', () => {
  const live = { at: 'Lorville, Hurston', system: 'Stanton', around: false, live: true };
  const at = (o, f) => { const x = shopFor(o).shop.from(f); return x && [x.place, x.system, x.around, x.placeId]; };
  assert.deepEqual(at({ at: A18, seen: live }), ['Lorville, Hurston', 'Stanton', false, 'id_city:3']);
  assert.deepEqual(at({ at: A18, seen: { ...live, live: false } }), ['Area 18, ArcCorp', 'Stanton', false, 'id_city:1'], 'the game is closed');
  assert.deepEqual(at({ at: A18, seen: { ...live, at: null } }), ['Area 18, ArcCorp', 'Stanton', false, 'id_city:1'], 'the game names a place nobody trades at');
  assert.equal(at({}), null);
  assert.deepEqual(at({ at: A18 }, 'Ruin Station'), ['Ruin Station, Pyro VI', 'Pyro', false, 'id_space_station:4'], 'by its name alone it gets its surroundings, or the map finds no way');
  assert.deepEqual(at({ at: A18 }, offer(1, 'ruin')), ['Ruin Station, Pyro VI', 'Pyro', false, 'id_space_station:4']);
  assert.deepEqual([at({}, 'Area18'), at({}, { place: 'RUIN STATION', system: 'Pyro' })], [['Area 18, ArcCorp', 'Stanton', false, 'id_city:1'], ['Ruin Station, Pyro VI', 'Pyro', false, 'id_space_station:4']], 'however the name is written');
  assert.deepEqual(at({}, { place: 'Ruin Station', system: 'Stanton' }), ['Ruin Station', 'Stanton', false, null], 'not in another star system than was said');
  assert.deepEqual(at({}, 'MicroTech'), ['MicroTech', 'Stanton', true, null], 'somewhere around a planet');
  assert.deepEqual(at({}, 'Atlantis'), ['Atlantis', null, false, null]);
});
test('a flight is worked out once, and nobody flies to where they are', () => {
  const { shop, ctx, asked } = shopFor({ at: A18 });
  assert.deepEqual(shop.flight(offer(1, 'a18')), { seconds: 0, minutes: 0, jumps: 0, here: true });
  for (let i = 0; i < 3; i++) assert.deepEqual(shop.flight(offer(1, 'ruin')), { seconds: 120, minutes: 2, jumps: 1, here: false });
  assert.deepEqual(asked, [['Area 18, ArcCorp', 'Ruin Station, Pyro VI', 'cutty']]);
  shop.flight(offer(1, 'ruin'), { shipId: 'aurora' });
  ctx.m = { ...ctx.m };
  shop.flight(offer(1, 'ruin'));
  assert.deepEqual(asked.map((x) => x[2]), ['cutty', 'aurora', 'cutty'], 'another ship or new data are asked anew');
  assert.equal(shop.flight({ place: 'Nowhere', system: 'Stanton' }), null);
  assert.equal(shopFor().shop.flight(offer(1, 'ruin')), null, 'nobody said where the player is');
  assert.equal(shopFor().shop.flight(offer(1, 'ruin'), { from: 'Pyro VI' }).here, false);
});
test('the ship has to find a pad, and the place is known by its id', () => {
  const { shop } = shopFor({ at: A18 });
  const sell = [offer(900, 'tiny'), offer(500, 'edmond')];
  assert.deepEqual([shop.best(sell).offer.price, shop.best(sell).small.price], [500, 900]);
  assert.equal(shop.best(sell, { shipId: 'aurora' }).offer.price, 900);
  assert.equal(shopFor({ at: A18, shipId: '' }).shop.best(sell).offer.price, 900, 'no ship told');
  assert.deepEqual([shop.place(offer(1, 'tiny')).name, shop.place({ place: 'Tiny, Wala', system: 'Stanton' }).name, shop.place(offer(1, 'edmond')), shop.place(null)], ['Tiny', 'Tiny', null, null]);
  assert.deepEqual([shop.lands(offer(1, 'tiny')), shop.lands(offer(1, 'edmond')), shop.lands(offer(1, 'lorville'))], [false, true, true]);
});
test('a thing brings its own side, its amount and the look at security', () => {
  const [cargo, gear] = [{ id: 'maze', kind: 'commodity', name: 'Maze', illegal: true }, { id: 'gun', kind: 'item', name: 'Gun' }];
  cargo.sell = [offer(1000, 'lorville'), { ...offer(1000, 'edmond'), updatedAt: NOW - 5 * DAY }];
  cargo.buy = [offer(10, 'lorville', { boxes: [4, 8] })];
  gear.buy = [offer(10, 'lorville')];
  gear.rent = [offer(3, 'lorville')];
  const { shop } = shopFor({ at: A18 });
  assert.equal(shop.best(cargo).offer.place, 'HDMS-Edmond, Hurston', 'no security there');
  assert.equal(shop.best(cargo.sell).offer.place, 'Lorville, Hurston', 'a list alone says nothing about the law');
  assert.equal(shop.best(cargo.sell, { illegal: true }).offer.place, 'HDMS-Edmond, Hurston');
  assert.deepEqual([shop.pick(cargo, { amount: 5 }).cost, shop.pick(gear, { amount: 5 }).cost, shop.pick(gear, { rent: true }).cost], [80, 50, 3]);
  assert.deepEqual([shop.pick(gear.buy, { count: 2 }).cost, shop.pick(cargo.buy, { scu: 2 }).cost, shop.pick(gear, { amount: 'many' }).cost, shop.pick(gear, { amount: -1 }).cost], [20, 40, 10, 10]);
  assert.equal(shop.pick(gear, { only: 'Pyro' }), null);
  assert.deepEqual([shop.ranked(gear).length, shop.cheapest(gear).price, shop.nearest(gear).price, shop.counted(cargo).length, shop.counted(gear, { side: 'buy' }).length], [1, 10, 10, 2, 1]);
  assert.deepEqual(shop.lone({ ...gear, sell: [offer(900, 'lorville'), offer(200, 'edmond')], usualSell: 500 }), { places: ['Lorville'], others: 200 });
});
test('without a place the star system of home answers', () => {
  const x = [offer(100, 'ruin'), offer(100, 'lorville')];
  assert.deepEqual([shopFor(), shopFor({ home: 'Lorville' }), shopFor({ home: 'Ruin Station' })].map(({ shop }) => [shop.home(), shop.pick(x).system, shop.best(x).offer.system]), [['Stanton', 'Stanton', 'Stanton'], ['Stanton', 'Stanton', 'Stanton'], ['Pyro', 'Pyro', 'Pyro']]);
});
test('the kind of a thing and what the law allows are known by the thing alone', () => {
  const list = ['Agricium', 'Agricium (Ore)', 'Waste'].map((name) => ({ id: name, kind: 'commodity', name }));
  const { shop } = shopFor({ list });
  assert.deepEqual(list.map((e) => shop.kindOf(e)), ['refined', 'raw', 'cargo']);
  assert.equal(shop.kindOf({ kind: 'item', name: 'Odyssey', category: 'Quantum Drives' }), 'part');
  assert.deepEqual([[], [true], [false]].map((v) => shop.allowed({ illegal: true }, ...v)), [false, false, true], 'legal only, as long as nobody chose');
  assert.deepEqual([shopFor({ legalOnly: false }).shop.legalOnly(), shopFor({ legalOnly: false }).shop.legalOnly(true), shop.allowed({ illegal: false })], [false, true, true]);
});
test('nothing breaks because something is missing or odd', () => {
  const { shop } = shopFor();
  for (const x of [undefined, null, [], {}, 'gun', 5]) for (const o of [undefined, null, 'x', { from: 5 }, { from: {} }, { from: [], shipId: 7, amount: {} }]) {
    assert.deepEqual([shop.best(x, o), shop.lone(x, o), shop.pick(x, o), shop.cheapest(x, o), shop.nearest(x, o), shop.ranked(x, o), shop.counted(x, o), shop.flight(x, o)], [null, null, null, null, null, [], [], null]);
  }
  const bare = { m: { places: [], catalog: { list: [], byId: new Map() }, raw: {} }, now: () => NOW, settings: { get: () => ({}) }, travel: { flight: () => null } };
  shopPart(bare);
  assert.deepEqual([bare.shop.from(), bare.shop.home(), bare.shop.best([o(5, 'A', 1, 0)]).offer.price], [null, 'Stanton', 5], 'before the first data and the other parts are there');
});
