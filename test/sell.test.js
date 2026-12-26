'use strict';
// What to sell where, as the service works it out.
const { test } = require('node:test');
const assert = require('node:assert/strict');

// ---- the places themselves, as the service works them out

const { sellAll } = require('../src/data/stops');
const [NOW, DAY] = [Date.UTC(2026, 11, 24), 86400000];
const shop = (place, price, more = {}) => ({ place, system: place.startsWith('Pyro') ? 'Pyro' : 'Stanton', shop: 'Admin', price, updatedAt: NOW - DAY, old: false, stockCode: 3, demand: null, boxes: null, ...more });
const good = (id, sell, more = {}) => ({ id, name: id, kind: 'commodity', illegal: false, sell, ...more });
const list = (...things) => ({ byId: new Map(things.map((t) => [t.id, t])) });
const all = (c) => [...c.byId.keys()].map((id) => ({ id, scu: 10 }));
// Minutes from where the player is. Between two places it takes 5, and into the other star system there is a tunnel.
const AWAY = { Here: 0, Near: 1, Mid: 4, Far: 9, 'Pyro One': 3, 'Pyro Two': 6 };
const trip = (from, to) => { const minutes = from === 'me' ? AWAY[to.place] : 5; return { seconds: minutes * 60, minutes, distance: minutes, jumps: (from === 'me' ? 'Stanton' : from.system) === to.system ? 0 : 1 }; };
const where = (c, more) => sellAll(c, all(c), { now: NOW, from: 'me', trip, ...more });
const names = (p) => p && p.stops.map((x) => x.place);

test('the best single stop is the one that would be the answer alone: through the tunnel only for more than a tenth', () => {
  const single = (...sell) => { const s = where(list(good('Gold', sell))).single; return [s.place, s.pay]; };
  assert.deepEqual(single(shop('Mid', 100), shop('Pyro One', 110)), ['Mid', 1000]);
  assert.deepEqual(single(shop('Mid', 100), shop('Pyro One', 111)), ['Pyro One', 1110]);
  assert.deepEqual(single(shop('Pyro One', 50)), ['Pyro One', 500], 'and when there is no other');
  assert.equal(sellAll(list(good('Gold', [shop('Mid', 100), shop('Pyro One', 110)])), [{ id: 'Gold', scu: 1 }], { now: NOW }).single.place, 'Mid', 'without a place Stanton is home');
  assert.equal(where(list(good('Gold', [shop('Mid', 100), shop('Pyro One', 110)]))).rows[0].place, 'Pyro One', 'the list goes by the sum');
});

test('among places with the same sum the nearer and fresher one is the stop', () => {
  const single = (...sell) => where(list(good('Gold', sell))).single.place;
  assert.deepEqual([single(shop('Far', 100), shop('Mid', 100)), single(shop('Far', 100), shop('Mid', 100, { updatedAt: NOW - 7 * DAY })), single(shop('Mid, Aberdeen', 100), shop('Far', 100))], ['Mid', 'Far', 'Far']);
  const c = list(good('Gold', [shop('Mid', 100)]), good('Medicine', [shop('Pyro One', 200, { updatedAt: NOW - 6 * DAY }), shop('Pyro Two', 200)]));
  assert.deepEqual(where(c).rows.map((r) => [r.place, r.pay]), [['Pyro Two', 2000], ['Pyro One', 2000], ['Mid', 1000]], 'and the list of places goes by the same order, not by the flight alone');
  assert.deepEqual(names(where(c).pair), ['Mid', 'Pyro Two'], 'also as the second of two');
});

test('two stops are named only when they bring more than a tenth more, and a tenth more again when a jump lies between them', () => {
  const pair = (gold, place) => { const { single, pair: p, second } = where(list(good('Gold', [shop('Near', 100), shop(place, gold)]), good('Tin', [shop('Near', 100)]))); return [single.pay, names(p), p?.extra ?? null, names(second), second?.extra ?? null]; };
  assert.deepEqual(pair(120, 'Mid'), [2000, null, null, ['Near', 'Mid'], 200], 'a tenth more is not enough, but can be told');
  assert.deepEqual(pair(121, 'Mid'), [2000, ['Near', 'Mid'], 210, null, null]);
  assert.deepEqual([pair(142, 'Pyro One'), pair(143, 'Pyro One')], [[2000, null, null, ['Near', 'Pyro One'], 420], [2000, ['Near', 'Pyro One'], 430, null, null]]);
  assert.deepEqual(pair(100, 'Mid'), [2000, null, null, null, null], 'a second stop that brings nothing more is not worth a word');
  const both = where(list(good('Gold', [shop('Near', 100), shop('Pyro One', 121)]), good('Tin', [shop('Near', 100), shop('Pyro Two', 118)])));
  assert.deepEqual([both.single.place, both.pair, both.second.pay], ['Near', null, 2390], 'two stops behind a tunnel that the single one does without');
});

test('what two stops bring more is counted against that one', () => {
  const c = list(good('Gold', [shop('Near', 100), shop('Pyro One', 105)]), good('Medicine', [shop('Near', 10), shop('Pyro One', 12), shop('Mid', 90)]));
  const { rows, single, pair } = where(c);
  assert.deepEqual([rows[0].place, rows[0].pay, single.place, single.pay], ['Pyro One', 1170, 'Near', 1100]);
  assert.deepEqual([names(pair), pair.pay, pair.extra], [['Near', 'Mid'], 1900, 800]);
  assert.deepEqual(pair.stops.map((s) => [s.pay, s.flight.minutes]), [[1000, 1], [900, 5]], 'each stop with the flight from the one before');
});

test('a place with too small pads is no stop, and answers only when nobody else buys any of it', () => {
  const lands = (o) => o.place !== 'Near';
  const got = where(list(good('Gold', [shop('Near', 300), shop('Mid', 100)]), good('Tin', [shop('Near', 300), shop('Far', 150)])), { lands });
  assert.deepEqual([got.single.place, names(got.pair), got.rows.map((r) => [r.place, r.tight])], ['Far', ['Mid', 'Far'], [['Near', true], ['Far', false], ['Mid', false]]]);
  const only = where(list(good('Gold', [shop('Near', 300)])), { lands });
  assert.deepEqual([only.single.place, only.single.tight, only.pair], ['Near', true, null]);
  assert.equal(where(list(good('Gold', [shop('Near', 300), shop('Mid', 100, { updatedAt: NOW - 20 * DAY })])), { lands }).single.place, 'Mid', 'nor does its fresh report push another one aside');
});

test('a place that takes only small boxes, or only large ones, counts what can be sold in them', () => {
  const at = (scu, boxes, box = 16, demand = null) => { const { single: s, boxes: limit } = sellAll(list(good('Tin', [shop('Mid', 100, { boxes, demand })])), [{ id: 'Tin', scu }], { now: NOW, box }); return s && [s.pay, s.left.map((l) => [l.amount, l.why]), s.boxes, limit]; };
  assert.deepEqual(at(12, [8, 16, 24, 32]), [800, [[4, 'boxes']], null, null]);
  assert.equal(at(7, [8, 16]), null);
  assert.deepEqual(at(3.5, [1, 2, 4]), [350, [], null, null], 'parts of an SCU go along with the smallest box');
  assert.deepEqual([at(40, [1, 2, 4, 8]), at(12, [1, 2, 4, 8]), at(40, [1, 2, 4, 8], 8), at(40, [1, 2, 4, 8, 16], null)], [[4000, [], 8, 8], [1200, [], null, null], [4000, [], null, null], [4000, [], 16, 16]], 'said only when a larger box could be on board');
  assert.deepEqual(at(40, [1, 2], 16, 30), [3000, [[10, 'room']], 2, 2]);
});

test('less than the smallest box is no sale, and the reason stands where it was dropped without a word', () => {
  const elespo = good('Elespo', [shop('Mid', 100, { boxes: [4, 8] }), shop('Near', 90, { boxes: [2, 4] })]);
  const got = (scu, ...things) => { const { rows, single, nowhere } = sellAll(list(elespo, good('Gold', [shop('Mid', 10)])), [{ id: 'Elespo', scu }, ...things], { now: NOW }); return [rows.map((r) => [r.place, r.pay, r.left.map((l) => [l.why, l.least])]), single?.pay ?? null, nowhere.map((l) => [l.name, l.amount, l.why, l.least, l.offer.place])]; };
  assert.deepEqual(got(1), [[], null, [['Elespo', 1, 'boxes', 2, 'Near']]]);
  assert.deepEqual(got(1, { id: 'Gold', scu: 5 }), [[['Mid', 50, [['boxes', 4]]]], 50, [['Elespo', 1, 'boxes', 2, 'Near']]], 'also when the rest of the load is sold');
  assert.deepEqual(got(3), [[['Near', 180, [['boxes', 2]]]], 180, []], 'what one place takes some of is not nowhere');
  const none = sellAll(list(good('Tin', [shop('Mid', 100, { demand: 0 }), shop('Near', 90, { demand: 3, boxes: [4] })])), [{ id: 'Tin', scu: 9 }], { now: NOW });
  assert.deepEqual([none.rows, none.nowhere.map((l) => [l.why, l.least, l.offer.place])], [[], [['room', null, 'Mid']]]);
});

test('an old report steps back behind a fresh one, and what nobody takes has its reason and the last price', () => {
  const { rows, single, nowhere } = where(list(good('Gold', [shop('Mid', 100), shop('Near', 500, { updatedAt: NOW - 20 * DAY })]), good('Relic', [shop('Far', 35980, { old: true, updatedAt: NOW - 90 * DAY })]), good('Neon', [shop('Near', 5, { stockCode: 7 }), shop('Mid', 6, { stockCode: 7 })]), good('Junk', [])));
  assert.deepEqual([rows.map((r) => r.place), single.place], [['Mid'], 'Mid']);
  assert.deepEqual(nowhere.map((l) => [l.name, l.why, l.offer?.price ?? null]), [['Relic', 'old', 35980], ['Neon', 'full', 6], ['Junk', 'no', null]]);
  assert.equal(where(list(good('Gold', [shop('Mid', 100), shop('Near', 500, { updatedAt: NOW - 20 * DAY })]), good('Tin', [shop('Near', 1)]))).rows.find((r) => r.place === 'Near').left[0].why, 'old');
});

// Security is reported at these. Neon costs the most around the first.
const guard = { watched: (o) => ['Mid', 'Pyro Two'].includes(o.place), fine: (x, o) => (x.id === 'Neon' && x.amount > 0.125 ? { fine: o.place === 'Mid' ? 16000 : 8000, land: 'Crusader', over: 0.125 } : null) };
const load = (neon, ...gold) => list(good('Gold', gold), good('Neon', neon, { illegal: true }));
const seen = (r) => r.watched.map((w) => [w.stop, w.id, w.fine, w.land]);

test('it warns of every stop with security as long as something illegal is on board, with the fine of that place', () => {
  const both = where(load([shop('Pyro One', 200)], shop('Mid', 100)), guard);
  assert.deepEqual([names(both.pair), seen(both)], [['Mid', 'Pyro One'], [['Mid', 'Neon', 16000, 'Crusader']]]);
  assert.deepEqual(seen(where(load([shop('Near', 200)], shop('Mid', 100)), guard)), [], 'its buyer comes first');
  assert.deepEqual(seen(where(load([shop('Mid', 200)], shop('Mid', 100)), guard)), [['Mid', 'Neon', 16000, 'Crusader']], 'where it is sold it is still on board');
  assert.deepEqual(seen(where(load([], shop('Mid', 100)), guard)), [['Mid', 'Neon', 16000, 'Crusader']], 'and when nobody buys it');
  assert.deepEqual(seen(where(load([shop('Mid', 200, { demand: 10 })], shop('Mid', 100)), { ...guard, fine: () => null })), [['Mid', 'Neon', null, null]], 'a place whose fine nobody knows');
  const banned = where(list(good('Seeds', [shop('Mid', 100)])), { ...guard, fine: () => ({ fine: 40000, land: 'Crusader', over: null }) });
  assert.deepEqual(seen(banned), [['Mid', 'Seeds', 40000, 'Crusader']], 'legal elsewhere, banned there');
});

test('the safer order sells it first where nobody reported security, when that brings nearly as much', () => {
  const safer = (near) => { const { safer: s } = where(load([shop('Mid', 200), shop('Near', near)], shop('Mid', 100)), guard); return s && [names(s), s.stops.map((x) => x.pay), s.stops.map((x) => x.flight.minutes), s.pay]; };
  assert.deepEqual([safer(180), safer(179)], [[['Near', 'Mid'], [1800, 1000], [1, 5], 2800], null], 'nine tenths of it');
  assert.equal(where(load([shop('Mid', 200), shop('Pyro One', 200)], shop('Mid', 100)), guard).safer, null, 'not behind a tunnel, nor at another watched place');
  const three = where(list(good('Gold', [shop('Mid', 100)]), good('Medicine', [shop('Pyro One', 300)]), good('Neon', [shop('Pyro One', 60), shop('Near', 57)], { illegal: true })), guard);
  assert.deepEqual([names(three.pair), names(three.safer), three.safer.pay], [['Mid', 'Pyro One'], ['Near', 'Mid', 'Pyro One'], 4570]);
  const own = where(load([shop('Far', 200)], shop('Mid', 150), shop('Far', 1)), guard);
  assert.deepEqual([names(own.pair), names(own.safer), own.safer.pay], [['Mid', 'Far'], ['Far', 'Mid'], 3500], 'a stop of the plan comes first');
  assert.equal(where(load([shop('Near', 200)], shop('Near', 100)), guard).safer, null, 'nothing to make safer');
});

test('of illegal goods the place without reported security goes first at the same price', () => {
  assert.deepEqual([where(load([shop('Mid', 200), shop('Far', 200)]), guard).single.place, where(list(good('Gold', [shop('Mid', 200), shop('Far', 200)])), guard).single.place], ['Far', 'Mid']);
});

// ---- what one thing is worth

const { market, price, gear, AT, idOf, TERMINALS, NOW: TODAY } = require('./market.cjs');
const agricium = 'commodity|agricium';
const told = (o) => o && [o.short, o.price];
/** Agricium: the best place is a minute away, and the player stands where it brings less. */
const PRICES = [
  price('Agricium', 'arc', { sell: 12000, room: 434, usual: 10600 }), price('Agricium', 'tdd', { sell: 10000 }), price('Agricium', 'cru', { sell: 10000 }), price('Agricium', 'samson', { sell: 7200 }), price('Agricium', 'ruin', { sell: 9200 }), price('Agricium', 'ash', { sell: 9100 }),
  price('Agricium', 'hur', { buy: 8978, stock: 11 }), price('Agricium', 'oven', { buy: 8721, stock: 50 }), price('Agricium', 'cru', { buy: 8500, stock: 35 }),
];

test('a thing is worth what the best place pays, beside what is paid here and what is usual', () => {
  const { api, here } = market({ prices: PRICES.filter((p) => p.price_sell) });
  const got = api.worth(agricium, { from: here, amount: 12 });
  assert.deepEqual([got.name, got.kind, got.verdict, told(got.best), got.best.flight.seconds, got.best.demand, told(got.here), got.usual, got.usualSell], ['Agricium', 'cargo', 'sell', ['ARC-L1', 12000], 60, 434, ['Area 18', 10000], { usual: 10600, way: 'high' }, 9200]);
  assert.deepEqual(got.bars.map((b) => [b.is, b.sum, b.place && b.short]), [['best', 144000, 'ARC-L1'], ['here', 120000, 'Area 18'], ['usual', 110400, null]]);
  assert.deepEqual([got.more, got.placesSell, got.placesBuy, got.buy, got.without, got.beyond, got.older, got.last, got.why], [24000, 6, 0, null, null, null, null, null, null]);
  assert.deepEqual([got.marks.map(told), got.elsewhere.map(told)], [[['ARC-L1', 12000], ['Orison', 10000], ['Ruin Station', 9200], ['Ashland', 9100]], [['Ruin Station', 9200]]], 'the best place around each planet, four at most, and the best of the other star system');
  assert.deepEqual(api.worth(agricium, { from: here }).bars, [], 'no sum for an amount that nobody gave');
  assert.doesNotThrow(() => structuredClone(got));
});

/** What the page of a thing, its list of shops, the short sums and the whole load say about an amount: always the same place and the same sum. */
function forAmount({ api, here }, id, amount, o) {
  const [w, { first }, [row], { single }] = [api.worth(id, { from: here, amount, ...o }), api.offers(id, { from: here, amount, ...o }), api.worthOf([{ id, amount }], { from: here, ...o }), api.sellAll([{ id, scu: amount }], { from: here, ...o })];
  const bar = w.bars.find((b) => b.is === 'best');
  for (const x of [[first.short, first.sum, first.sold], [row.short, row.sum, row.sold], [single.short, single.pay, single.sold[0].amount], [w.best.short, w.best.sum, w.best.sold]]) assert.deepEqual(x, [bar.short, bar.sum, bar.sold]);
  return w;
}

test('for an amount the best place is the one that pays the most for all of it, as far as it has room', () => {
  const made = market({ prices: [price('Gold', 'arc', { sell: 1200, room: 5 }), price('Gold', 'tdd', { sell: 1000, room: 8 }), price('Gold', 'cru', { sell: 900, room: 500 })] });
  const got = (amount) => { const { best, bars, more } = forAmount(made, 'commodity|gold', amount); return [told(best), bars.filter((b) => b.place).map((b) => [b.is, b.sum, b.sold]), more]; };
  assert.deepEqual([5, 7, 12].map(got), [
    [['ARC-L1', 1200], [['best', 6000, 5], ['here', 5000, 5]], 1000],
    [['Area 18', 1000], [['best', 7000, 7]], null],
    [['Orison', 900], [['best', 10800, 12], ['here', 8000, 8]], 2800],
  ]);
  const { best, bars } = made.api.worth('commodity|gold', { from: made.here });
  assert.deepEqual([told(best), best.sum, best.sold, bars], [['ARC-L1', 1200], null, null, []], 'without an amount the price for 1 SCU decides');
});

test('all shops of one place count together, and the dearest of them stands for the place', () => {
  const cbd = { ...TERMINALS.find((t) => t.key === 'tdd'), key: 'cbd', id: 299, name: 'CBD' };
  const made = market({ prices: [{ ...price('Gold', 'tdd', { sell: 900, room: 10 }), id_terminal: 299 }, price('Gold', 'tdd', { sell: 1000, room: 5 }), price('Gold', 'arc', { sell: 1100, room: 10 })], more: { uexTerminals: [...TERMINALS, cbd] } });
  const { best, more, bars } = forAmount(made, 'commodity|gold', 12);
  assert.deepEqual([told(best), best.shop, best.sum, bars.map((b) => b.is), more], [['Area 18', 1000], 'TDD', 11300, ['best', 'usual'], null], '5 at 1,000 and 7 at 900, ARC-L1 pays 11,000');
});

test('for an amount a place behind the tunnel, or with small pads, is measured by the sum, too', () => {
  const RUIN = (sell) => market({ prices: [price('Gold', 'arc', { sell: 1200, room: 5 }), price('Gold', 'tdd', { sell: 1000, room: 8 }), price('Gold', 'ruin', { sell })] });
  const got = (sell, amount) => { const { best, without, beyond } = forAmount(RUIN(sell), 'commodity|gold', amount); return [told(best), without && [...told(without), without.sum], beyond && [...told(beyond), beyond.sum]]; };
  assert.deepEqual([got(1100, 5), got(1100, 12), got(720, 12)], [[['ARC-L1', 1200], null, null], [['Ruin Station', 1100], ['Area 18', 1000, 8000], null], [['Area 18', 1000], null, ['Ruin Station', 720, 8640]]], '8,640 is not a tenth more than 8,000');
  const tiny = market({ prices: [price('Gold', 'arc', { sell: 1200, room: 5 }), price('Gold', 'tiny', { sell: 900 })] });
  assert.deepEqual([5, 12].map((n) => { const { best, small } = forAmount(tiny, 'commodity|gold', n); return [told(best), told(small)]; }), [[['ARC-L1', 1200], null], [['ARC-L1', 1200], ['Tiny Camp', 900]]]);
});

test('a place that pays more for 1 SCU, but has not got the room, stands beside the answer', () => {
  const made = market({ prices: [price('Gold', 'arc', { sell: 1200, room: 5 }), price('Gold', 'tdd', { sell: 1000, room: 8 }), price('Gold', 'cru', { sell: 900 })] });
  const got = (amount) => { const { dearer: d } = forAmount(made, 'commodity|gold', amount); return d && [...told(d), d.sum, d.sold]; };
  assert.deepEqual([5, 7, 12].map(got), [null, ['ARC-L1', 1200, 6000, 5], ['ARC-L1', 1200, 6000, 5]]);
  const { best, dearer } = market({ prices: [price('Gold', 'arc', { sell: 1200, boxes: '4,8' }), price('Gold', 'tdd', { sell: 1000 })] }).api.worth('commodity|gold', { amount: 3 });
  assert.deepEqual([told(best), told(dearer), dearer.sum, dearer.why, dearer.least], [['Area 18', 1000], ['ARC-L1', 1200], null, 'boxes', 4]);
  assert.equal(made.api.worth('commodity|gold', { from: made.here }).dearer, null, 'nobody said how much');
});

test('in the list of shops each one says what it pays for the amount, and the one that pays the most comes first', () => {
  const { api, here } = market({ prices: [price('Gold', 'arc', { sell: 1200, room: 5 }), price('Gold', 'tdd', { sell: 1000 }), price('Gold', 'cru', { sell: 900, boxes: '16' }), price('Gold', 'samson', { sell: 800, code: 7 })] });
  const got = (amount) => { const { rows, systems } = api.offers('commodity|gold', { from: here, amount }); return [rows.map((r) => [r.short, r.sum, r.sold, r.why ?? null]), systems[0].top]; };
  assert.deepEqual(got(12), [[['Area 18', 12000, 12, null], ['ARC-L1', 6000, 5, null], ['Orison', null, 0, 'boxes'], ["Samson & Son's", 9600, 12, null]], 1200]);
  assert.deepEqual(got(), [[['ARC-L1', null, null, null], ['Area 18', null, null, null], ['Orison', null, null, null], ["Samson & Son's", null, null, null]], 1200]);
});

test('no gain is told that is none: neither against what is paid here, nor by an older report', () => {
  const made = market({ prices: [price('Gold', 'arc', { sell: 1200, room: 5, days: 20 }), price('Gold', 'tdd', { sell: 1000 }), price('Gold', 'cru', { sell: 900 })] });
  const older = (amount) => told(forAmount(made, 'commodity|gold', amount).older);
  assert.deepEqual([older(5), older(12)], [['ARC-L1', 1200], null], '6,000 for the 5 SCU it had room for are less than 12,000');
});

test('an amount that fits into no box of a place has no sum there, and says why', () => {
  const { api, here } = market({ prices: [price('Elespo', 'arc', { sell: 15000, boxes: '2,4' }), price('Elespo', 'tdd', { sell: 9000, boxes: '4,8' })] });
  const id = 'commodity|elespo';
  const got = (amount) => { const { best, bars, more } = api.worth(id, { from: here, amount }); return [told(best), bars.map((b) => [b.is, b.sum, b.sold, b.why, b.least]), more]; };
  assert.deepEqual([got(1), got(3)], [[['ARC-L1', 15000], [['best', null, 0, 'boxes', 2], ['here', null, 0, 'boxes', 4]], null], [['ARC-L1', 15000], [['best', 30000, 2, null, null], ['here', null, 0, 'boxes', 4]], null]]);
  const rows = api.worthOf([{ id, amount: 1 }, { id, amount: 2 }, { id: 'nothing' }], { from: here });
  assert.deepEqual(rows.map((r) => [r.sum, r.sold, r.why, r.least, r.short]), [[null, 0, 'boxes', 2, 'ARC-L1'], [30000, 2, null, null, 'ARC-L1'], [null, null, null, null, null]]);
  const { nowhere, things } = api.sellAll([{ id, scu: 1 }], { from: here });
  assert.deepEqual([things.length, nowhere.map((l) => [l.name, l.why, l.least, l.offer.short])], [1, [['Elespo', 'boxes', 2, 'ARC-L1']]]);
});

test('beside the shop to take stand the cheapest and the nearest one, for as much as is needed', () => {
  const { api, here } = market({ prices: PRICES });
  const got = (amount) => { const { pick, cheapest, nearest } = api.worth(agricium, { from: here, amount }).buy; return [pick, cheapest, nearest].map((o) => o.short); };
  assert.deepEqual([got(), got(12)], [['Oven', 'Orison', 'Oven'], ['Orison', 'Orison', 'Oven']]);
});

test('without a place, a ship and money the answer stands, and nothing is made up', () => {
  const { api } = market({ prices: PRICES, ship: null, money: null });
  const got = api.worth(agricium, { amount: 1 });
  assert.deepEqual([told(got.best), got.best.flight, got.best.minutes, got.here, got.more, got.fits, got.bars.map((b) => b.is)], [['ARC-L1', 12000], null, null, null, null, null, ['best', 'usual']]);
  const { best, without, beyond } = market({ prices: [price('Gold', 'ruin', { sell: 1200 }), price('Gold', 'arc', { sell: 1000 })], ship: null }).api.worth('commodity|gold');
  assert.deepEqual([told(best), told(without), beyond], [['Ruin Station', 1200], ['ARC-L1', 1000], null], 'then Stanton is home');
});

test('where no report counts there is no price, but the last one and why', () => {
  const got = (...prices) => { const { best, why, last, verdict, placesSell, oldSell } = market({ prices }).api.worth('commodity|gold'); return [best, why, last && [last.price, last.days], verdict, placesSell, oldSell]; };
  assert.deepEqual(got(price('Gold', 'arc', { sell: 35980, days: 90 }), price('Gold', 'hur', { sell: 40000, days: 200 })), [null, 'old', [35980, 90], 'old', 0, 2]);
  assert.deepEqual(got(price('Gold', 'arc', { sell: 100, code: 7, days: 5 }), price('Gold', 'hur', { sell: 90, code: 7, days: 2 })), [null, 'full', [90, 2], 'old', 2, 0]);
  assert.deepEqual(got(price('Gold', 'arc', { buy: 100, stock: 5 })), [null, 'no', null, 'buy', 0, 0]);
});

test('a higher price that is some weeks old is told, but answers nothing', () => {
  const things = [gear('MaxLift Tractor Beam', 'tdd', { sell: 6846, days: 5 }), gear('MaxLift Tractor Beam', 'hur', { sell: 10259, days: 53 }), gear('MaxLift Tractor Beam', 'cru', { sell: 10000, days: 57 })];
  const { api, here } = market({ things });
  const { best, older, usualSell } = api.worth('item|maxlift tractor beam', { from: here });
  assert.deepEqual([told(best), told(older), older.days, usualSell], [['Area 18', 6846], ['HUR-L1', 10259], 53, 10000]);
});

test('a cheap find is not worth a flight, until there are enough of them', () => {
  const things = [gear('Arclight Pistol', 'hur', { sell: 430, days: 54 }), gear('Arclight Pistol', 'cru', { buy: 778 }), gear('Novikov Helmet', 'arc', { sell: 1053, buy: 11734 }), gear('Cambio', 'arc', { sell: 10069 }), gear('Coda', 'tdd', { sell: 90 })];
  const { api, here } = market({ things });
  const got = (name, amount) => { const { band, fly, times, buy } = api.worth(`item|${name}`, { from: here, amount }); return [band, fly, times, buy?.pick.price ?? null]; };
  assert.deepEqual([got('arclight pistol'), got('arclight pistol', 2), got('arclight pistol', 3)], [['leave', false, null, 778], ['leave', false, null, 778], ['leave', true, null, 778]]);
  assert.deepEqual([got('novikov helmet'), got('cambio'), got('coda')], [['slot', true, 11, 11734], ['keep', true, null, null], ['leave', true, null, null]], 'and right here it takes no flight');
  assert.deepEqual([api.worth('item|cambio').cargo, market({ prices: [price('Scrap', 'arc', { sell: 3 })] }).api.worth('commodity|scrap').band], [false, null], 'cargo has no such bands');
});

test('raw ore and what is made of it are two things that know each other', () => {
  const ore = (raw, refined) => {
    const { api, here } = market({ prices: [price('Quantainium', 'cru', { sell: refined })], ores: [price('Quantainium (Raw)', 'arc', { sell: raw })], more: { wikiCommodities: [{ name: 'Quantainium (Raw)', refined: 'Quantainium', tier: 'legendary', methods: ['Ship'], instability: 1, resistance: 0 }] } });
    return (name, amount) => { const { kind, twin, verdict, refine, best } = api.worth(`commodity|${name}`, { from: here, amount }); return [kind, twin, verdict, refine?.scu ?? null, best.price]; };
  };
  const got = ore(55000, 170000);
  assert.deepEqual(got('quantainium raw', 20), ['raw', 'commodity|quantainium', 'refine', 20, 55000]);
  assert.deepEqual([got('quantainium raw')[3], got('quantainium', 9)], [1, ['refined', 'commodity|quantainium raw', 'sell', null, 170000]], 'without an amount it is for one SCU');
  assert.equal(ore(80000, 170000)('quantainium raw')[2], 'sell', 'less than half comes back');
  const { api } = market({ prices: [price('Diamond', 'arc', { sell: 900 })], ores: [price('Diamond (Raw)', 'arc', { sell: 5 })] });
  assert.deepEqual(['diamond', 'diamond raw'].map((name) => [api.worth(`commodity|${name}`).twin, api.worth(`commodity|${name}`).verdict]), [['commodity|diamond raw', 'sell'], ['commodity|diamond', 'sell']], 'the names tell it too, but where nobody knows a refinery it is sold as it is');
});

test('an ore that nobody buys raw is not held against what is made of it', () => {
  const more = { wikiCommodities: [{ name: 'Sadaryx (Raw)', refined: 'Sadaryx', tier: 'rare', methods: ['Hand'], instability: 1, resistance: 0 }], uexRefineryMethods: [{ name: 'Dinyx Solventation', rating_yield: 3, rating_cost: 1, rating_speed: 1 }] };
  const { api, here } = market({ prices: [price('Sadaryx', 'cru', { sell: 500000 }), price('Sadaryx (Raw)', 'arc', {})], more });
  const { verdict, best, why, refine } = api.worth('commodity|sadaryx raw', { from: here });
  assert.deepEqual([verdict, best, why, refine.sum, refine.more, refine.station], ['none', null, 'no', 225000, null, null], 'what comes back is still told, but there is nothing it is better than');
});

test('an ore that nobody buys raw goes to the refinery that takes it: what is made of it has a price, and it is what blueprints ask for', () => {
  const more = { wikiCommodities: [{ name: 'Lindinium (Ore)', refined: 'Lindinium', tier: 'epic', methods: ['Ship'], instability: 1, resistance: 0 }], uexRefineryMethods: [{ name: 'Dinyx Solventation', rating_yield: 3, rating_cost: 1, rating_speed: 1 }], uexRefineryYields: [{ commodity_name: 'Lindinium (Ore)', id_terminal: idOf.arc, value: 0, space_station_name: 'ARC-L1 Wide Forest Station', star_system_name: 'Stanton' }] };
  const { api, here } = market({ prices: [price('Lindinium', 'cru', { sell: 51000 }), price('Lindinium (Ore)', 'arc', {})], more });
  const { verdict, best, refine } = api.worth('commodity|lindinium ore', { from: here });
  assert.deepEqual([verdict, best, refine.sum, refine.more, refine.station.short], ['refine', null, 22950, null, 'ARC-L1']);
});

test('refining says what comes back, how much more than raw that is, and where the nearest refinery buys it raw', () => {
  const yields = [['arc', -5, 'ARC-L1 Wide Forest Station'], ['hur', 8, 'HUR-L1 Green Glade Station']].map(([key, value, space_station_name]) => ({ commodity_name: 'Quantainium (Raw)', id_terminal: idOf[key], value, space_station_name, star_system_name: 'Stanton' }));
  const more = { wikiCommodities: [{ name: 'Quantainium (Raw)', refined: 'Quantainium', tier: 'legendary', methods: ['Ship'], instability: 1, resistance: 0 }], uexRefineryYields: yields, uexRefineryMethods: [{ name: 'Dinyx Solventation', rating_yield: 3, rating_cost: 1, rating_speed: 1 }] };
  const got = (ores, from, amount) => { const { api, here } = market({ prices: [price('Quantainium', 'cru', { sell: 170000 })], ores, more }); const { refine: r, verdict } = api.worth('commodity|quantainium raw', { from: from === undefined ? here : from, amount }); return [verdict, r.sum, r.more, r.station.short, r.near.short]; };
  const raw = [price('Quantainium (Raw)', 'cru', { sell: 55000 })];
  assert.deepEqual(got(raw, undefined, 20), ['refine', 1652400, 552400, 'HUR-L1', 'ARC-L1'], '20 x 0.45 x 1.08 at 170,000, less 20 x 55,000');
  assert.deepEqual(got(raw, null), ['refine', 82620, 27620, 'HUR-L1', 'HUR-L1'], 'nobody knows which one is near');
  assert.deepEqual(got([price('Quantainium (Raw)', 'cru', { sell: 40000, days: 90 })]).slice(0, 3), ['refine', 82620, 42620], 'against the last price there was');
  assert.deepEqual([80000, 83000].map((sell) => got([price('Quantainium (Raw)', 'cru', { sell })]).slice(0, 3)), [['refine', 82620, 2620], ['sell', 82620, -380]], 'the advice goes by the sums that stand beside it');
});

test('the refinery is the one near `from`, as the seller is', () => {
  const yields = [['arc', 3, 'ARC-L1 Wide Forest Station', 'Stanton'], ['ruin', 5, 'Ruin Station', 'Pyro']].map(([key, value, space_station_name, star_system_name]) => ({ commodity_name: 'Quantainium (Raw)', id_terminal: idOf[key], value, space_station_name, star_system_name }));
  const more = { wikiCommodities: [{ name: 'Quantainium (Raw)', refined: 'Quantainium', tier: 'legendary', methods: ['Ship'], instability: 1, resistance: 0 }], uexRefineryYields: yields, uexRefineryMethods: [{ name: 'Dinyx Solventation', rating_yield: 3, rating_cost: 1, rating_speed: 1 }] };
  const { api, here } = market({ prices: [price('Quantainium', 'cru', { sell: 170000 })], ores: [price('Quantainium (Raw)', 'cru', { sell: 55000 })], more });
  api.setSettings({ at: { ...here, name: 'Area 18', by: 'you', seen: NOW } });
  const got = (from) => { const { station, near, sum } = api.worth('commodity|quantainium raw', { from, amount: 20 }).refine; return [station.short, station.flight.seconds, near.short, sum]; };
  const there = { place: AT.ruin, system: 'Pyro' };
  assert.deepEqual([got(), got(there)], [['ARC-L1', 60, 'ARC-L1', 1575900], ['Ruin Station', 0, 'Ruin Station', 1606500]], '20 x 0.45 at 170,000, with 3 % and 5 % on top');
  api.setSettings({ at: { ...there, name: 'Ruin Station', by: 'you', seen: NOW } });
  assert.deepEqual(got(), got(there), 'what somebody gets who stands there');
});

test('a row of a list names the star system of its place, and the band of its page', () => {
  const names = ['Keeper', 'Slot', 'Slotted', 'Junk', 'Old'];
  const { api, here } = market({
    things: [gear('Keeper', 'arc', { sell: 10000 }), gear('Slot', 'ruin', { sell: 9999 }), gear('Slotted', 'arc', { sell: 1000 }), gear('Junk', 'arc', { sell: 999 }), gear('Old', 'arc', { sell: 50000, days: 90 })],
    prices: [price('Gold', 'arc', { sell: 12000, room: 5 }), price('Gold', 'ruin', { sell: 11000 })],
  });
  const rows = api.worthOf([...names.map((name) => ({ id: `item|${name.toLowerCase()}`, amount: 3 })), { id: 'commodity|gold', amount: 5 }, { id: 'commodity|gold', amount: 40 }, { id: 'nothing' }], { from: here });
  assert.deepEqual(rows.map((r) => [r.short, r.system, r.band]), [['ARC-L1', 'Stanton', 'keep'], ['Ruin Station', 'Pyro', 'slot'], ['ARC-L1', 'Stanton', 'slot'], ['ARC-L1', 'Stanton', 'leave'], [null, null, null], ['ARC-L1', 'Stanton', null], ['Ruin Station', 'Pyro', null], [null, null, null]]);
  for (const [i, name] of names.entries()) assert.equal(rows[i].band, api.worth(`item|${name.toLowerCase()}`, { from: here }).band, `${name}: by one piece, however many there are`);
});

test('a painted one that no shop buys leads to the plain one', () => {
  const { api } = market({ things: [gear('P4-AR Rifle', 'arc', { sell: 900 }), gear('P4-AR "Desert Shadow" Rifle', 'arc', { buy: 5000 }), gear('P4-AR "Boneyard" Rifle', 'arc', { sell: 5 }), gear('Coda "Boneyard" Pistol', 'arc', { buy: 9 })] });
  assert.deepEqual(['p4 ar desert shadow rifle', 'p4 ar boneyard rifle', 'coda boneyard pistol', 'p4 ar rifle'].map((name) => api.worth(`item|${name}`).plain), ['item|p4 ar rifle', null, null, null]);
});

const EVERYWHERE = ['UEE', 'ArcCorp', 'Crusader Industries', 'Hurston Dynamics', 'microTech'];
const crime = (fine, where) => ({ crime: 'Trafficking', kind: 'misdemeanor', fine, prison: null, where, note: null, aka: '', over: 0.125, goods: [{ name: 'Neon', where }] });
test('for illegal goods: the fine here first, then elsewhere, and the next place where nobody reported security', () => {
  const { api, here } = market({ prices: [price('Neon', 'cru', { sell: 7100 }), price('Neon', 'samson', { sell: 6900 }), price('Neon', 'tiny', { sell: 7000 })], illegal: ['Neon'], more: { gameLaw: [crime(16000, EVERYWHERE), crime(64000, ['ArcCorp', 'Hurston Dynamics'])] } });
  const { law, best, safer, illegal } = api.worth('commodity|neon', { from: here });
  assert.deepEqual([illegal, told(best), told(safer)], [true, ['Orison', 7100], ["Samson & Son's", 6900]], 'a place with too small pads is no help');
  assert.deepEqual(law, [{ land: 'ArcCorp', fine: 64000, over: 0.125, here: true }, { land: 'Hurston', fine: 64000, over: 0.125, here: false }, { land: 'Crusader', fine: 16000, over: 0.125, here: false }, { land: 'microTech', fine: 16000, over: 0.125, here: false }, { land: 'Stanton', fine: 16000, over: 0.125, here: false }]);
  assert.deepEqual([api.worth('commodity|neon', { from: here, amount: 0.1 }).law, market({ prices: PRICES }).api.worth(agricium).law], [null, null], 'so little is no crime');
});

test('what is on the list and what lies somewhere stand beside it', () => {
  const { api, here } = market({ prices: PRICES });
  assert.deepEqual([api.worth(agricium).owned, api.worth(agricium).left], [0, []]);
  api.setSettings({ selling: `commodity|gold:3,${agricium}:12` });
  api.addStash('Agricium', 'Orison', 5, agricium);
  const { owned, left } = api.worth(agricium, { from: here });
  assert.deepEqual([owned, left.map((l) => [l.place, l.short, l.amount, l.at])], [12, [['Orison', 'Orison', 5, NOW - DAY]]]);
  const before = api.stash();
  api.removeStash(left[0].id);
  assert.deepEqual(api.restoreStash(left[0]), before, 'a line of it is a whole one, so "Undo" can put it back');
});

/** The part alone, with stand-ins for what the others know about a thing. */
function alone(e, { entry, ...more } = {}) {
  const thing = { kind: 'item', name: 'Thing', sell: [], buy: [], rent: [], stats: [], usualSell: null, illegal: false, ...e };
  const ship = { id: 'cutlass', kind: 'ship', name: 'Cutlass Black' };
  const ctx = {
    m: { catalog: { byId: new Map([[thing.id, thing], [ship.id, ship], ...(more.parts ?? []).map((p) => [p.id, p])]), list: [thing] }, places: [], raw: {}, ores: [] }, api: {}, now: () => NOW, on() {}, emit() {}, book: { get: () => ({ stash: [], rented: [] }) },
    settings: { get: () => ({ shipId: ship.id }) }, coach: { player: () => ({ shipId: ship.id, home: null }), guides: () => false }, travel: { flight: () => null }, entry: () => ({ goal: null, wanted: [], usedIn: { count: 0, key: null }, ore: null, ...entry }), ...more,
  };
  for (const part of ['shop', 'trade']) require(`../src/api/${part}`)(ctx);
  return ctx.worth(thing.id);
}
const offer = (n, more = {}) => ({ price: n, place: 'ARC-L1, ArcCorp', system: 'Stanton', updatedAt: NOW - DAY, old: false, stock: null, demand: null, usual: null, ...more });

test('what to do with a thing: the first of these that is true', () => {
  const [sell, buy] = [[offer(500)], [offer(900)]];
  const [goal, wanted, usedIn] = [{ id: 'worm', title: 'The worm' }, [{ count: 3 }, { count: 5 }], { count: 4, key: 'thing' }];
  const say = (e, entry) => alone({ id: 'x', ...e }, { entry }).verdict;
  assert.deepEqual([say({ sell, buy }, { goal, wanted, usedIn }), say({ sell, buy }, { wanted, usedIn }), say({ sell: [offer(500, { old: true })], buy }, { wanted, usedIn }), say({ buy }, { wanted, usedIn }), say({ buy }, { usedIn }), say({ buy }), say({})], ['goal', 'sell', 'old', 'wikelo', 'craft', 'buy', 'none']);
  const got = alone({ id: 'x' }, { entry: { goal, wanted, usedIn } });
  assert.deepEqual([got.goal, got.wanted, got.uses], [goal, 2, { count: 4, keys: ['thing'] }]);
});

test('a part that fits the ship and beats what is in it is kept', () => {
  const drive = (id, kms, size = 2) => ({ id, name: id, component: { type: 'QuantumDrive', size }, stats: [{ key: 'speed', label: 'Speed', value: kms, unit: ' km/s', better: 'high' }, { key: 'fuel', value: 1, better: 'low' }], sell: [offer(15153)] });
  const odyssey = { ...drive('Odyssey', 238314), kind: 'item' };
  const nova = { ...drive('Nova', 210720), kind: 'item' };
  const hangar = (fitted = {}) => ({ slotsOf: () => [{ id: '4', type: 'QuantumDrive', label: 'Quantum drive', min: 2, max: 2, stockUuid: 'Odyssey', stockName: 'Odyssey' }], unasked: () => null, fittedIn: () => fitted, fits: (e, s) => e.component.type === s.type && e.component.size >= s.min && e.component.size <= s.max });
  const got = (e, fitted) => alone(e, { hangar: hangar(fitted), parts: [odyssey, nova] });
  const { fits, verdict } = got(drive('Hemera', 326114));
  assert.deepEqual([verdict, { ...fits, gain: Math.round(fits.gain * 100) }], ['fits', { ok: true, slot: '4', size: 2, mine: 326114, own: 238314, better: true, gain: 37, metric: { key: 'speed', label: 'Speed', unit: ' km/s' }, stock: { id: 'Odyssey', name: 'Odyssey' }, label: 'Quantum drive', ship: { id: 'cutlass', name: 'Cutlass Black' } }]);
  const weaker = got(drive('Slow', 220000));
  assert.deepEqual([weaker.verdict, weaker.fits.better, got(drive('Slow', 220000), { 4: 'Nova' }).verdict], ['sell', false, 'fits'], 'what the player put in counts, not what the ship came with');
  const large = got(drive('Big', 999999, 3));
  assert.deepEqual([large.verdict, large.fits.ok, large.fits.size, large.fits.better], ['sell', false, 2, null]);
  assert.deepEqual([got({ id: 'cooler', component: { type: 'Cooler', size: 2 }, stats: [] }).fits, got({ id: 'rock' }).fits], [null, null], 'no such slot, and nothing for a ship');
});

test('nobody is asked about the ship of the player, the answer says that its slots are not known yet', () => {
  const asked = [];
  const hangar = { slotsOf: () => null, unasked: (id) => ({ id, name: 'Cutlass Black' }), load: async (id) => { asked.push(id); return { data: {} }; } };
  const part = { id: 'drive', component: { type: 'QuantumDrive', size: 2 }, sell: [offer(15153)] };
  const got = (e) => { const { fits, verdict, unasked } = alone(e, { hangar }); return [fits, verdict, unasked]; };
  assert.deepEqual([got(part), got({ id: 'rock', sell: [offer(5)] }), asked], [[null, 'sell', { id: 'cutlass', name: 'Cutlass Black' }], [null, 'sell', null], []], 'only the press on "Look it up" asks, and only a part for a ship needs it');
  const rented = { book: { get: () => ({ stash: [], rented: ['cutlass'] }) } };
  const slot = { id: '4', type: 'QuantumDrive', label: 'Quantum drive', min: 2, max: 2, stockUuid: null, stockName: null };
  const known = { slotsOf: () => [slot], unasked: () => null, fittedIn: () => ({}), fits: () => true };
  assert.deepEqual([alone(part, { hangar: known }).fits.ok, alone(part, { hangar: known, ...rented }).fits, alone(part, { hangar: { ...hangar, unasked: (id) => id && hangar.unasked(id) }, ...rented }).unasked], [true, null, null], 'a rented ship keeps the parts it came with');
  assert.equal(alone(part).unasked, null);
});

test('of a gem that is sold by the SCU the price of one is told', () => {
  const { piece, gem, kind } = alone({ id: 'hadanite', kind: 'commodity', name: 'Hadanite', piece: 0.001, sell: [offer(600000)] });
  assert.deepEqual([kind, piece, gem], ['gem', 0.001, 600]);
  assert.deepEqual([alone({ id: 'gold', kind: 'commodity', sell: [offer(9)] }).piece, alone({ id: 'gold', kind: 'commodity', sell: [offer(9)] }).gem], [null, null]);
});

test('two stations that fly free are two places around the player, not one', () => {
  const gates = ['Pyro Gateway (Stanton)', 'Nyx Gateway (Stanton)'].map((name, i) => ({ id: 301 + i, name: `Admin - ${name}`, star_system_name: 'Stanton', is_available_live: 1, space_station_name: name, id_space_station: 301 + i }));
  const { api } = market({ prices: gates.map(({ id }, i) => ({ ...price('Gold', 'arc', { sell: 100 - i }), id_terminal: id })), more: { uexTerminals: gates, uexStations: gates.map((g) => ({ ...g, name: g.space_station_name })) } });
  assert.deepEqual(api.worth('commodity|gold').marks.map((m) => m.short), ['Pyro Gateway (Stanton)', 'Nyx Gateway (Stanton)']);
});

// --- Guide me ---
/** Bexalite brings most behind the jump tunnel and is cheapest there, too. Tin has only an older report on this side, Lead only pads that are too small, and nobody here buys Cobalt. Of Gold the answer lies here anyway. */
const BOTH = [
  price('Bexalite', 'tdd', { sell: 29000 }), price('Bexalite', 'arc', { sell: 28000 }), price('Bexalite', 'ruin', { sell: 34000 }), price('Bexalite', 'ash', { sell: 31000 }), price('Bexalite', 'cru', { buy: 26000, stock: 90 }), price('Bexalite', 'ruin', { buy: 100, stock: 90 }),
  price('Tin', 'arc', { sell: 40, days: 20 }), price('Tin', 'ruin', { sell: 50 }), price('Lead', 'tiny', { sell: 100 }), price('Lead', 'ruin', { sell: 90 }), price('Cobalt', 'ruin', { sell: 70 }),
  price('Gold', 'arc', { sell: 100 }), price('Gold', 'ruin', { sell: 108 }), price('Gold', 'hur', { buy: 50, stock: 90 }), price('Gold', 'ash', { buy: 49, stock: 90 }),
];
const on = (name) => `commodity|${name.toLowerCase()}`;
const guideOn = (w) => { w.api.coachSet({ on: true, asked: true }); return w; };

test('while "Guide me" is on the best place of the own star system answers, and its name says that others pay more', () => {
  const { api, here } = guideOn(market({ prices: BOTH }));
  const ask = (o, id = on('Bexalite')) => { const w = api.worth(id, { from: here, amount: 12, ...o }); return [told(w.best), told(w.without), w.guided, w.bars.filter((b) => b.is !== 'usual').map((b) => [b.is, b.sum]), w.more, w.marks.map((m) => m.short), w.buy && [told(w.buy.pick), told(w.buy.cheapest), w.buy.guided]]; };
  const free = [['Ruin Station', 34000], ['Area 18', 29000], null, [['best', 408000], ['here', 348000]], 60000, ['Ruin Station', 'Ashland', 'Area 18'], [['Ruin Station', 100], ['Ruin Station', 100], null]];
  assert.deepEqual(ask(), [['Area 18', 29000], null, 'Stanton', [['best', 348000]], null, ['Area 18'], [['Orison', 26000], ['Orison', 26000], 'Stanton']]);
  assert.deepEqual(ask({ guided: false }), free, '"Look everywhere"');
  assert.deepEqual(ask({ from: { place: AT.ruin, system: 'Pyro' } }).slice(0, 3), [['Ruin Station', 34000], null, null], 'the own one is where the player is');
  assert.deepEqual([told(api.worth(on('Bexalite'), { from: { place: AT.ruin, system: 'Pyro' }, guided: true }).best), api.worth(on('Bexalite')).guided], [['Ruin Station', 34000], 'Stanton'], 'and without a place where they live');
  const off = market({ prices: BOTH });
  assert.deepEqual([off.api.worth(on('Bexalite'), { from: off.here, amount: 12 }).guided, off.api.worth(on('Bexalite'), { from: off.here, guided: true }).guided], [null, 'Stanton'], 'the switch is off, or the page says itself that it counts');
});

test('the own star system answers only with a price that counts and a pad for the ship, and nothing is said where the answer is the same', () => {
  const { api, here } = guideOn(market({ prices: BOTH }));
  const ask = (name) => { const w = api.worth(on(name), { from: here }); return [told(w.best), w.guided]; };
  assert.deepEqual(['Tin', 'Lead', 'Cobalt'].map(ask), [[['Ruin Station', 50], null], [['Ruin Station', 90], null], [['Ruin Station', 70], null]]);
  const gold = [undefined, false].map((guided) => api.worth(on('Gold'), { from: here, amount: 5, guided }));
  assert.deepEqual(gold[0], gold[1]);
  assert.deepEqual([told(gold[0].best), told(gold[0].beyond), gold[0].guided], [['ARC-L1', 100], ['Ruin Station', 108], null]);
  assert.deepEqual([told(gold[0].buy.pick), told(gold[0].buy.cheapest), gold[0].buy.guided], [['HUR-L1', 50], ['Ashland', 49], null], 'the shop to buy it in is the same, and a cheaper one elsewhere is a fact beside it');
  const room = guideOn(market({ prices: [price('Gold', 'arc', { sell: 100, room: 5 }), price('Gold', 'tdd', { sell: 60 }), price('Gold', 'ruin', { sell: 105 })] }));
  const all = (o) => { const w = forAmount(room, on('Gold'), 12, o); return [w.best.short, w.guided]; };
  assert.deepEqual([all(), all({ guided: false })], [['Area 18', 'Stanton'], ['Ruin Station', null]], 'the place for the whole amount lies in it, too');
});

test('an amount that nobody in the own star system takes goes to where it is taken, as long as there is such a place', () => {
  const ask = (boxes, amount) => { const w = guideOn(market({ prices: [price('Gold', 'arc', { sell: 100, boxes: '8,16' }), price('Gold', 'ruin', { sell: 120, boxes })] })); const [id, o] = [on('Gold'), { from: w.here, amount }]; const [page, [row], all] = [w.api.worth(id, o), w.api.worthOf([{ id, amount }], o), w.api.sellAll([{ id, scu: amount }], { from: w.here })]; return [page.best.short, page.guided, row.short, row.sum, all.single?.short ?? null]; };
  assert.deepEqual([ask('1,2', 1), ask('8', 1), ask('1,2', 8)], [['Ruin Station', null, 'Ruin Station', 120, 'Ruin Station'], ['ARC-L1', 'Stanton', 'ARC-L1', null, null], ['ARC-L1', 'Stanton', 'ARC-L1', 800, 'ARC-L1']]);
});

test('every function names the same shop with "Guide me" on, and the lists of shops stay whole', () => {
  for (const guided of [undefined, true, false]) {
    const w = market({ prices: BOTH });
    if (guided == null) guideOn(w);
    w.api.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: TODAY } });
    for (const name of ['Bexalite', 'Tin', 'Lead', 'Cobalt', 'Gold']) {
      const [id, o] = [on(name), { from: w.here, amount: 2, guided }];
      const page = w.api.worth(id, o);
      const [row] = w.api.worthOf([{ id, amount: 2 }], o);
      const all = w.api.sellAll([{ id, scu: 2 }], { from: w.here, guided });
      const list = w.api.offers(id, o);
      const buy = w.api.offers(id, { ...o, side: 'buy' });
      const same = [page.best.place, page.guided];
      assert.deepEqual([[row.place, row.guided], [all.single.place, all.guided], [list.first.place, list.guided]], [same, same, same], name);
      assert.deepEqual([buy.first?.place, buy.guided], [page.buy?.pick.place, page.buy?.guided ?? null], name);
      const [hit] = w.api.search(name, { sell: true, guided });
      const chart = w.api.priceDays(id, { from: w.here, guided });
      assert.deepEqual([[hit.best.place, hit.guided], [chart.best.place, chart.guided]], [same, same], name);
      const [asked, paid] = [w.api.priceDays(id, { side: 'buy', from: w.here, guided }), page.buy];
      assert.deepEqual([asked.best?.place, asked.guided], [paid?.pick.place, paid?.guided ?? null], name);
      const [row1] = [w.api.cargo({ guided })].map((rows) => rows.find((r) => r.id === id));
      assert.deepEqual([[row1.sell.place, row1.guided], hit.buy?.place], [same, paid?.pick.place], name);
      const card = w.s.card(id); // the panel has no "Look everywhere"
      if (guided == null) assert.deepEqual([[card.sell[0].place, card.guided], card.buy?.place], [same, paid?.pick.place], name);
      assert.deepEqual([list.rows.length, all.rows.length], [BOTH.filter((p) => p.commodity_name === name && p.price_sell).length, w.api.sellAll([{ id, scu: 2 }], { from: w.here, system: null }).rows.length], name);
    }
  }
});

test('a mixed load stays in the own star system, a page that names the star system itself decides, and what only others buy is told', () => {
  const { api, here } = guideOn(market({ prices: BOTH }));
  const load = ['Bexalite', 'Tin', 'Cobalt'].map((name) => ({ id: on(name), scu: 2 }));
  const ask = (o) => { const got = api.sellAll(load, { from: here, ...o }); return [got.single.short, got.single.pay, got.guided, got.nowhere.map((l) => [l.name, l.why, told(l.elsewhere)])]; };
  assert.deepEqual(ask(), ['Area 18', 58000, 'Stanton', [['Tin', 'old', ['Ruin Station', 50]], ['Cobalt', 'no', ['Ruin Station', 70]]]]);
  const free = ['Ruin Station', 68240, null, []];
  assert.deepEqual([ask({ guided: false }), ask({ system: null }), ask({ system: '' })], [free, free, free]);
  assert.deepEqual(ask({ system: 'Stanton' }), ['Area 18', 58000, null, [['Cobalt', 'no', ['Ruin Station', 70]]]], 'an older report counts for somebody who wants to stay there');
  const [cobalt] = load.slice(-1);
  assert.deepEqual([api.sellAll([cobalt], { from: here }).single.short, api.sellAll([cobalt], { from: here }).guided], ['Ruin Station', null], 'nobody here buys any of it');
});

test('what is not in the data is null, and odd questions do no harm', () => {
  const { api } = market({ prices: PRICES });
  for (const id of [null, undefined, 5, {}, 'commodity|nothing', 'mission:x', '']) assert.equal(api.worth(id), null);
  for (const o of [null, 5, 'x', { from: 5, amount: 'x' }, { from: { place: 5 }, amount: -3 }, { from: 'Nowhere', amount: Infinity }, { amount: [] }, { amount: [12] }, { amount: true }, { amount: { toString: null } }]) assert.deepEqual([told(api.worth(agricium, o).best), api.worth(agricium, o).bars], [['ARC-L1', 12000], []]);
  assert.equal(market({ more: { gameMap: undefined }, prices: PRICES }).api.worth(agricium, { from: { place: AT.tdd, system: 'Stanton' } }).best.price, 12000, 'and without a map');
});

test('no sum grows beyond all bounds, nothing brings nothing, and an amount may come as text', () => {
  const made = market({ prices: PRICES });
  const { api, here } = made;
  const all = (amount) => [api.worth(agricium, { from: here, amount }), api.worthOf([{ id: agricium, amount }], { from: here }), api.offers(agricium, { from: here, amount }), api.offers(agricium, { side: 'buy', from: here, amount }), api.sellAll([{ id: agricium, scu: amount }], { from: here })];
  assert.deepEqual([1e308, 1e10, Infinity, '1e308'].map(all), [1, 2, 3, 4].map(() => all(undefined)), 'nobody has got that much, so it counts as nothing said');
  assert.equal(all(1e9)[0].best.sum, 1e13);
  assert.deepEqual(all('12'), all(12));
  const [none] = api.worthOf([{ id: agricium, amount: 0 }], { from: here });
  assert.deepEqual([none.amount, none.sum, none.sold, none.why, none.short], [0, 0, 0, null, 'ARC-L1']);
  assert.deepEqual([api.worth(agricium, { from: here, amount: 0 }).bars, api.sellAll([{ id: agricium, scu: 0 }], { from: here }).single], [[], null]);
});

test('a list of things shows for each the sum at its best place', () => {
  const { api, here } = market({ prices: [...PRICES, price('Gold', 'arc', { sell: 100, days: 90 }), price('Tin', 'arc', { sell: 10, room: 4 })], things: [gear('CR-60', 'cru', { sell: 37728 })] });
  const got = api.worthOf([{ id: agricium, amount: 12 }, { id: 'item|cr 60', scu: 3 }, { id: 'commodity|gold', amount: 2 }, { id: 'nothing' }, { id: 'commodity|tin', amount: 9 }, null], { from: here });
  assert.deepEqual(got.map((r) => [r.amount, r.sum, r.short, r.sold]), [[12, 144000, 'ARC-L1', 12], [3, 113184, 'Orison', 3], [2, null, null, null], [1, null, null, null], [9, 40, 'ARC-L1', 4], [1, null, null, null]]);
  assert.deepEqual([got[0].place, api.worth(agricium).best.updatedAt], [AT.arc, got[0].updatedAt]);
  const small = market({ prices: [price('Gold', 'arc', { sell: 1200, room: 5 }), price('Gold', 'tdd', { sell: 1000, room: 500, days: 3 })] });
  assert.deepEqual(small.api.worthOf([{ id: 'commodity|gold', amount: 5 }, { id: 'commodity|gold', amount: 12 }], { from: small.here }).map((r) => [r.sum, r.short, r.sold]), [[6000, 'ARC-L1', 5], [12000, 'Area 18', 12]], 'where all of it goes');
  assert.deepEqual([api.worthOf(), api.worthOf('x', 5)], [[], []]);
  assert.deepEqual(api.worthOf([{ id: { toString: null }, scu: { toString: null } }, { id: 5, amount: true }]).map((r) => [r.id, r.amount, r.sum]), [[null, 1, null], [null, 1, null]]);
});

// --- All shops of one thing ---
const MORE = [...PRICES, price('Agricium', 'hur', { sell: 13000, code: 7 }), price('Agricium', 'oven', { sell: 20000, days: 90 }), price('Agricium', 'ruin', { buy: 100, code: 1 }), price('Agricium', 'ash', { buy: 200, days: 61 })];
const listed = (got) => got.rows.map((r) => [r.group, r.short, r.price]);

test('every shop that buys a thing stands in one group, the best first, and each star system says how much it pays', () => {
  const { api, here } = market({ prices: MORE });
  const got = api.offers(agricium, { from: here });
  assert.deepEqual(listed(got), [
    ['open', 'ARC-L1', 12000], ['open', 'Area 18', 10000], ['open', 'Orison', 10000], ['open', 'Ruin Station', 9200], ['open', 'Ashland', 9100], ['open', "Samson & Son's", 7200],
    ['shut', 'HUR-L1', 13000], ['old', 'Oven', 20000],
  ], 'of two that pay the same the nearer one');
  assert.deepEqual([got.side, told(got.first), got.cheapest, got.nearest, got.low, got.usual], ['sell', ['ARC-L1', 12000], null, null, 7200, api.worth(agricium).usualSell]);
  assert.deepEqual(got.systems, [{ system: 'Stanton', n: 4, top: 12000, updatedAt: got.rows[0].updatedAt }, { system: 'Pyro', n: 2, top: 9200, updatedAt: got.rows[3].updatedAt }]);
  assert.deepEqual(got.rows.slice(0, 4).map((r) => [r.minutes, r.jumps, r.here, r.cost, r.load]), [[1, 0, false, null, null], [0, 0, true, null, null], [(45 + 47 * 5) / 60, 0, false, null, null], [4, 1, false, null, null]]);
  assert.deepEqual(api.offers(agricium, { from: { place: AT.ruin, system: 'Pyro' } }).systems.map((s) => s.system), ['Pyro', 'Stanton'], 'their own star system first');
  assert.doesNotThrow(() => structuredClone(got));
});

test('shops that sell a thing go by what the whole amount costs there, with the way', () => {
  const { api, here } = market({ prices: MORE });
  const got = (amount) => api.offers(agricium, { side: 'buy', amount, from: here });
  assert.deepEqual(listed(got(12)), [['open', 'Orison', 8500], ['open', 'Oven', 8721], ['open', 'HUR-L1', 8978], ['shut', 'Ruin Station', 100], ['old', 'Ashland', 200]]);
  assert.deepEqual([got(1), got(12)].map((x) => [x.first, x.cheapest, x.nearest].map((o) => o.short)), [['Oven', 'Orison', 'Oven'], ['Orison', 'Orison', 'Oven']], 'the shop to take depends on how much it is');
  assert.deepEqual([got(12).rows[0].cost, got(12).rows[0].load, got(12).low, got(12).usual, got(12).systems.map((s) => [s.system, s.n, s.top])], [102000, 12, 8500, null, [['Stanton', 3, 8500]]]);
  const boxes = market({ prices: [price('Gold', 'arc', { buy: 10, stock: 40, boxes: '4,8' })] });
  assert.deepEqual(boxes.api.offers('commodity|gold', { side: 'buy', amount: 5, from: boxes.here }).rows.map((r) => [r.load, r.cost]), [[8, 80]], 'whole boxes');
});

test('the shop named first is that of the page of the thing', () => {
  for (const prices of [MORE, PRICES, [price('Agricium', 'ruin', { sell: 111, buy: 5, stock: 90 }), price('Agricium', 'tiny', { sell: 900, buy: 1, stock: 3 }), price('Agricium', 'cru', { sell: 100, buy: 6, days: 9 })]]) {
    for (const amount of [undefined, 1, 12, 80]) {
      const { api, here } = market({ prices });
      const page = api.worth(agricium, { from: here, amount });
      const shops = (o) => o && [o.short, o.price, o.minutes, o.tight];
      assert.deepEqual([api.offers(agricium, { from: here, amount }).first, api.offers(agricium, { side: 'buy', from: here, amount }).first].map(shops), [page.best, page.buy.pick].map(shops));
    }
  }
});

test('a row says at which counter, which boxes it takes, and whether the ship finds a pad', () => {
  const { api, here } = market({ prices: [price('Gold', 'arc', { sell: 90, boxes: '1,2,4', usual: 80 }), price('Gold', 'tiny', { sell: 100, boxes: '1,2,4,8' }), price('Gold', 'hur', { sell: 80, usual: 80 })], things: [gear('Gun', 'tdd', { buy: 50 })] });
  const rows = (amount) => api.offers('commodity|gold', { from: here, amount }).rows;
  assert.deepEqual(rows().map((r) => [r.short, r.counter, r.upTo, r.tight, r.usually]), [['Tiny Camp', null, null, true, null], ['ARC-L1', 'Admin office', 4, false, { usual: 80, way: 'high' }], ['HUR-L1', 'Admin office', null, false, null]], 'one with too small pads stays in the list');
  assert.deepEqual([rows(4), rows(8)].map((list) => list[1].upTo), [null, 4], 'a box larger than the load is none of it');
  assert.equal(market({ prices: [price('Gold', 'arc', { sell: 90, boxes: '1,2,4' })], ship: 'barge' }).api.offers('commodity|gold').rows[0].upTo, 4, 'the largest box of this ship is not known');
  assert.deepEqual(api.offers('item|gun', { side: 'buy', from: here, amount: 3 }).rows.map((r) => [r.short, r.cost, r.load, r.upTo]), [['Area 18', 150, null, null]]);
});

test('ships are for sale and for rent', () => {
  const at = (id_terminal, more) => ({ id_vehicle: 50, id_terminal, date_modified: Math.floor(TODAY / 1000 - 86400), ...more });
  const { api, here } = market({ more: { uexVehicleBuy: [at(idOf.arc, { price_buy: 2000000 }), at(idOf.tdd, { price_buy: 2100000 })], uexVehicleRent: [at(idOf.hur, { price_rent: 50000 })] } });
  const [ship] = api.search('Hauler');
  const got = (side) => { const { first, rows } = api.offers(ship.id, { side, from: here }); return [first && [first.short, first.cost], rows.map((r) => [r.short, r.load])]; };
  assert.deepEqual(['buy', 'rent', 'sell'].map(got), [[['ARC-L1', 2000000], [['ARC-L1', null], ['Area 18', null]]], [['HUR-L1', 50000], [['HUR-L1', null]]], [null, []]]);
});

test('nobody has to say where they are to see the shops, and what is not known is null', () => {
  const { api } = market({ prices: MORE, ship: null, money: null });
  const got = api.offers(agricium);
  assert.deepEqual([listed(got).length, got.rows.map((r) => r.minutes).filter((m) => m != null), told(got.first), got.systems.map((s) => s.system)], [8, [], ['ARC-L1', 12000], ['Stanton', 'Pyro']], 'then Stanton is home');
  const none = market({ prices: [price('Gold', 'arc', { buy: 5, days: 80 })] }).api.offers('commodity|gold');
  assert.deepEqual(none, { side: 'sell', first: null, cheapest: null, nearest: null, guided: null, rows: [], systems: [], low: null, usual: null });
  for (const id of [null, undefined, 5, {}, 'commodity|nothing', '']) assert.equal(api.offers(id), null);
  for (const o of [null, 5, 'x', { side: 'x' }, { from: 5, amount: 'x' }, { from: 'Nowhere', amount: -1 }, { amount: [] }, { amount: { toString: null } }]) assert.equal(api.offers(agricium, o).rows.length, 8);
});

test('one thing alone sells where its page says', () => {
  for (const prices of [PRICES, [price('Agricium', 'ruin', { sell: 110 }), price('Agricium', 'tdd', { sell: 100 })], [price('Agricium', 'ruin', { sell: 111 }), price('Agricium', 'tdd', { sell: 100 })], [price('Agricium', 'tiny', { sell: 900 }), price('Agricium', 'samson', { sell: 100 }), price('Agricium', 'cru', { sell: 100, days: 9 })]]) {
    const { api, here } = market({ prices });
    assert.equal(api.sellAll([{ id: agricium, scu: 4 }], { from: here }).single.place, api.worth(agricium, { from: here, amount: 4 }).best.place);
  }
});
