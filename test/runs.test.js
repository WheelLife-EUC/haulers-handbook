'use strict';
// Trade runs: how much of a cargo goes along, which way of it is the best, which run answers, and what speaks against it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFor, waysOf, topWay, howMany, thinkTwice } = require('../src/data/trade');
const { market, price, AT, idOf, TERMINALS, NOW, DAY } = require('./market.cjs');

const off = (cost, place, days = 1, more = {}) => ({ price: cost, shop: 'TDD', place, system: 'Stanton', terminalId: 1, updatedAt: NOW - days * DAY, old: days > 60, stock: null, demand: null, stockCode: null, boxes: null, ...more });
const cargo = (name, buy, sell) => ({ id: name, name, kind: 'commodity', illegal: false, buy, sell });
const X = () => cargo('X',
  [off(100, 'Here', 1, { stock: 30, boxes: [1, 2, 4, 8] }), off(90, 'Gate', 1, { stock: 5, boxes: [1] })],
  [off(150, 'Gate', 1, { demand: 50, boxes: [1, 2, 4, 8, 16] }), off(400, 'Pyro shop', 20, { demand: 50, system: 'Pyro' })]);
const brief = (w) => [w.from.place, w.to.place, w.scu, w.cost, w.profit, w.limit];

// ---- how much goes along

test('the load is the smallest of space, money, stock and room, and says which', () => {
  const ways = (means) => waysOf(X(), { now: NOW, box: 8, ...means }).map(brief);
  assert.deepEqual(ways({ scu: 46, money: 2500 }), [['Here', 'Gate', 25, 2500, 1250, 'money'], ['Gate', 'Gate', 5, 450, 300, 'stock']], 'the report of 20 days ago steps back');
  assert.deepEqual(ways({ scu: 46, money: 2000 })[0], ['Here', 'Gate', 20, 2000, 1000, 'money']);
  assert.deepEqual(ways({ scu: 10, money: 2500 })[0], ['Here', 'Gate', 10, 1000, 500, 'space']);
  const most = (stock, demand) => { const { scu, limit } = loadFor(off(1, 'A', 1, { stock }), off(2, 'B', 1, { demand }), { scu: 40, money: 1e6 }); return [scu, limit]; };
  assert.deepEqual([most(30, 50), most(50, 30), most(null, null), most(40, 40)], [[30, 'stock'], [30, 'room'], [40, 'space'], [40, 'space']], 'what nobody reported limits nothing');
});

test('only boxes that both ends deal in and the ship takes', () => {
  const load = (from, to, box = null) => { const { scu, boxes } = loadFor(off(6000, 'A', 1, { boxes: from }), off(15000, 'B', 1, { boxes: to }), { scu: 46, money: 214500, box }); return [scu, boxes]; };
  assert.deepEqual(load([2], [1, 2, 4]), [34, [2]], '35 could be paid, boxes of 2 make 34');
  assert.deepEqual(load([8, 16], [16], 8), [0, []], 'a box of 16 does not go in');
  assert.deepEqual(load([1, 2, 4, 8, 16], null, 4), [35, [1, 2, 4]], 'nobody said what the other end takes');
  assert.deepEqual(load(null, [16], 4), [35, null], 'nor what it comes in');
  assert.deepEqual(waysOf(cargo('Y', [off(1, 'A', 1, { boxes: [32] })], [off(2, 'B')]), { now: NOW, scu: 20, money: 100 }), []);
  assert.deepEqual([howMany(34, [2]), howMany(46, [1, 2, 4, 8, 16]), howMany(6, [4]), howMany(5, null)], [17, 5, null, null]);
});

test('there is no way without a gain, and none with nothing on board', () => {
  const ways = (means) => waysOf(cargo('Z', [off(10, 'A')], [off(10, 'B'), off(9, 'C')]), { now: NOW, ...means });
  assert.deepEqual([ways({ scu: 5, money: 100 }), waysOf(X(), { now: NOW }), waysOf(X(), { now: NOW, scu: 5, money: 50 })], [[], [], []]);
});

// ---- which way of a cargo

test('of equal ways the one with the least effort and the freshest reports', () => {
  const flights = { A: 60, B: 240, C: 60 };
  const trip = ({ from }) => ({ seconds: flights[from.place], jumps: from.place === 'C' ? 1 : 0 });
  const top = (...buy) => topWay(waysOf(cargo('Y', buy, [off(200, 'Z')]), { now: NOW, scu: 1, money: 1000 }), { now: NOW, trip }).from.place;
  assert.equal(top(off(100, 'B', 1), off(100, 'A', 3)), 'A', '1 and 3 against 4 and 1');
  assert.equal(top(off(100, 'B', 1), off(100, 'A', 6)), 'B');
  assert.equal(top(off(100, 'C', 1), off(100, 'B', 6)), 'B', 'without a jump first');
  assert.equal(top(off(100, 'B', 1), off(99, 'C', 6)), 'C', 'but the gain comes before all of that');
});

test('a way to a place whose pads are too small counts only when there is no other', () => {
  const lands = (o) => o.place !== 'Tiny';
  const ways = (...sell) => waysOf(cargo('Y', [off(100, 'A')], sell), { now: NOW, scu: 10, money: 5000, lands });
  const top = (...sell) => { const w = topWay(ways(...sell), { now: NOW, trip: () => null }); return [w.to.place, w.tight]; };
  assert.deepEqual(top(off(200, 'B'), off(300, 'Tiny')), ['B', []]);
  assert.deepEqual(top(off(300, 'Tiny')), ['Tiny', ['to']]);
  assert.deepEqual(top(off(200, 'B', 30), off(300, 'Tiny', 1)), ['B', []], 'and its fresh report makes no other one step back');
  assert.equal(ways(off(200, 'B'), off(300, 'Tiny')).length, 2, 'both stand in the list');
});

// ---- what speaks against a run

const RUN = () => ({
  from: off(1000, 'A', 1, { stock: 100 }), to: off(2000, 'B', 1, { demand: 100, usual: 2000 }), scu: 10, cost: 10000, profit: 10000, oldest: NOW - DAY, tight: [], byHand: [], boxCount: 10, tunnel: false,
});
const KNOWN = { now: NOW, money: 100000, safe: () => true, fine: () => null, noJump: false };
const against = (run = {}, known = {}) => thinkTwice({ ...RUN(), ...run }, { ...KNOWN, ...known });
const kinds = (...o) => against(...o).map((w) => w.kind);

test('nothing speaks against a run with everything in order', () => assert.deepEqual(against(), []));

test('each warning has its border', () => {
  const each = (kind, under, over, known) => assert.deepEqual([kinds(under, known), kinds(over, known)], [[], [kind]], kind);
  each('pads', { tight: [] }, { tight: ['to'] });
  each('money', { cost: 79999 }, { cost: 80000 });
  each('high', { to: off(2059, 'B', 1, { demand: 100, usual: 2000 }) }, { to: off(2060, 'B', 1, { demand: 100, usual: 2000 }) });
  each('stock', { scu: 60 }, { scu: 61, to: off(2000, 'B', 1, { demand: 1000 }) });
  each('age', { oldest: NOW - 3 * DAY }, { oldest: NOW - 3 * DAY - 1 });
  each('byHand', { byHand: ['from'], boxCount: 4 }, { byHand: ['from'], boxCount: 5 });
  each('room', { scu: 60, from: off(1000, 'A', 1, { stock: 1000 }) }, { scu: 61, from: off(1000, 'A', 1, { stock: 1000 }) });
  each('jump', { tunnel: false }, { tunnel: true }, { noJump: true });
  each('unknown', { from: off(1000, 'A', 1, { stock: null, stockCode: 4 }) }, { from: off(1000, 'A', 1, { stock: null, stockCode: 0 }) });
  assert.deepEqual([kinds({}, { safe: (o) => o.place === 'A' }), kinds({}, { fine: (o) => (o.place === 'B' ? { fine: 40000, land: 'Crusader', over: null } : null) })], [['unsafe'], ['banned']]);
  assert.deepEqual([kinds({ boxCount: 50 }), kinds({ byHand: ['to'], boxCount: null }), kinds({ tunnel: true })], [[], [], []], 'the station moves them, nobody knows how many there are, and the ship can jump');
});

test('each says what a page needs for its sentence', () => {
  const one = (...o) => against(...o)[0];
  assert.deepEqual(one({ tight: ['to'] }), { kind: 'pads', ends: ['to'] });
  assert.deepEqual(one({ cost: 95000 }), { kind: 'money', share: 0.95 });
  assert.deepEqual([one({}, { safe: () => false }), one({}, { safe: (o) => o.place === 'B' })], [{ kind: 'unsafe', ends: ['from', 'to'] }, { kind: 'unsafe', ends: ['from'] }]);
  assert.deepEqual(one({ to: off(2500, 'B', 1, { demand: 100, usual: 1800 }) }), { kind: 'high', usual: 1800, profit: 8000 });
  assert.deepEqual(one({ scu: 90, to: off(2000, 'B') }), { kind: 'stock', scu: 90, stock: 100 });
  assert.deepEqual([one({ oldest: NOW - 4.5 * DAY }), one({ oldest: NOW - 7 * DAY })], [{ kind: 'age', days: 4, red: false }, { kind: 'age', days: 7, red: true }]);
  assert.deepEqual(one({ byHand: ['from', 'to'], boxCount: 17 }), { kind: 'byHand', boxes: 17, ends: ['from', 'to'] });
  assert.deepEqual(one({ scu: 90, from: off(1000, 'A') }), { kind: 'room', scu: 90, room: 100 });
  assert.deepEqual(one({ to: off(2000, 'B'), from: off(1000, 'A') }), { kind: 'unknown', ends: ['from', 'to'] });
  assert.deepEqual(one({}, { fine: () => ({ fine: 40000, land: 'Crusader', over: null }) }), { kind: 'banned', ends: ['from', 'to'], fine: 40000, lands: ['Crusader'] });
});

test('warnings come in their order', () => {
  const all = against({ tight: ['to'], cost: 90000, scu: 90, oldest: NOW - 8 * DAY, byHand: ['to'], boxCount: 9, tunnel: true, to: off(2000, 'B', 8, { demand: 100, usual: 1000 }) }, { safe: () => false, fine: () => ({ fine: 1, land: 'Hurston', over: null }), noJump: true });
  assert.deepEqual(all.map((w) => w.kind), ['banned', 'pads', 'money', 'unsafe', 'high', 'stock', 'age', 'byHand', 'room', 'jump']);
});

// ---- the whole answer

const say = (r) => r && [r.name, r.from.short, r.to.short, r.scu, r.profit];
/** Tin goes to the next station, Gold to the other planet, Lead through the tunnel. */
const GOODS = () => [
  price('Tin', 'tdd', { buy: 100, stock: 500, boxes: '1,2,4,8,16' }), price('Tin', 'arc', { sell: 200, room: 500, boxes: '1,2,4,8,16' }), price('Tin', 'hur', { sell: 150, room: 500 }),
  price('Gold', 'hur', { buy: 1000, stock: 500, boxes: '1,2,4,8' }), price('Gold', 'tdd', { sell: 1300, room: 500 }), price('Gold', 'arc', { sell: 1290, room: 500 }),
  price('Lead', 'samson', { buy: 500, stock: 100, boxes: '1,2' }), price('Lead', 'ruin', { sell: 1000, room: 500 }),
];

test('one row for each cargo, its best way, and how many ways there are', () => {
  const { api, here } = market({ prices: GOODS() });
  const got = api.runs({ from: here });
  assert.deepEqual([got.rows.map(say), got.rows.map((r) => r.ways), got.ways, got.ask], [[['Lead', "Samson & Son's", 'Ruin Station', 40, 20000], ['Gold', 'HUR-L1', 'Area 18', 40, 12000], ['Tin', 'Area 18', 'ARC-L1', 40, 4000]], [1, 2, 2], 5, null]);
  const [lead, gold] = got.rows;
  assert.deepEqual([lead.way.seconds, lead.flight.jumps, lead.tunnel, gold.way.seconds, gold.flight.seconds, gold.tunnel], [180, 1, true, 184, 184, false]);
  assert.deepEqual([gold.boxes, gold.boxCount, gold.limit, gold.cost, gold.oldest], [[1, 2, 4, 8], 5, 'space', 40000, NOW - DAY]);
  assert.equal(gold.key, `${gold.id}:${idOf.hur}:${idOf.tdd}`);
  assert.doesNotThrow(() => structuredClone(got));
});

test('a run behind a tunnel answers only when it brings a tenth more', () => {
  const to = (sell) => { const { api, here } = market({ prices: [price('Gold', 'hur', { buy: 1000, stock: 500 }), price('Gold', 'tdd', { sell: 1100 }), price('Lead', 'samson', { buy: 1000, stock: 500 }), price('Lead', 'ruin', { sell })] }); return api.runs({ from: here }); };
  const [even, more] = [to(1110), to(1111)];
  assert.deepEqual([say(even.best), say(even.near), say(even.rows[0])], [['Gold', 'HUR-L1', 'Area 18', 40, 4000], ['Gold', 'HUR-L1', 'Area 18', 40, 4000], ['Lead', "Samson & Son's", 'Ruin Station', 40, 4400]]);
  assert.deepEqual([say(more.best), say(more.near)], [['Lead', "Samson & Son's", 'Ruin Station', 40, 4440], ['Gold', 'HUR-L1', 'Area 18', 40, 4000]]);
});

test('a run to a place with too small pads is never the answer', () => {
  const prices = [price('Tin', 'tdd', { buy: 100, stock: 500 }), price('Tin', 'tiny', { sell: 900 }), price('Tin', 'arc', { sell: 200 }), price('Wool', 'tdd', { buy: 100, stock: 500 }), price('Wool', 'tiny', { sell: 5000 })];
  const got = (ship) => { const { api, here } = market({ prices, ship }); return api.runs({ from: here }); };
  const hauler = got('hauler');
  assert.deepEqual([say(hauler.best), say(hauler.near), say(hauler.here), hauler.ways], [['Tin', 'Area 18', 'ARC-L1', 40, 4000], ['Tin', 'Area 18', 'ARC-L1', 40, 4000], ['Tin', 'Area 18', 'ARC-L1', 40, 4000], 3]);
  assert.deepEqual(hauler.rows.map((r) => [r.name, r.to.short, r.tight, r.warnings.map((w) => w.kind).includes('pads')]), [['Wool', 'Tiny Camp', ['to'], true], ['Tin', 'ARC-L1', [], false]], 'where nobody else buys it, it stands in the list with the warning');
  assert.equal(got('aurora-mk-i-mr').best.to.short, 'Tiny Camp', 'a small ship lands there');
  const { api, here } = market({ prices: prices.slice(3) });
  assert.deepEqual([api.runs({ from: here }).best, api.runs({ from: here }).rows.length], [null, 1]);
});

test('"From here" holds only what is bought where the player stands, and is not there when nothing sells for more elsewhere', () => {
  const { api, here } = market({ prices: GOODS() });
  assert.deepEqual([say(api.runs({ from: here }).here), api.runs({ from: here, start: here }).rows.map(say)], [['Tin', 'Area 18', 'ARC-L1', 40, 4000], [['Tin', 'Area 18', 'ARC-L1', 40, 4000]]]);
  assert.deepEqual([api.runs({ from: { place: AT.arc, system: 'Stanton' } }).here, api.runs().here], [null, null], 'nor when nobody knows the place');
  assert.deepEqual(['Hurston', AT.hur, 'Nowhere'].map((start) => api.runs({ start }).rows.map((r) => r.name)), [['Lead', 'Gold'], ['Gold'], []], 'a planet stands for every shop around it');
  assert.deepEqual(['hurston', AT.hur.toUpperCase(), { place: 'HURSTON', system: 'Stanton' }, 'Hurs'].map((start) => api.runs({ start }).rows.length), [2, 1, 2, 0], 'however it was written when it was chosen');
});

test('one star system only, one cargo only, and what is not legal', () => {
  const { api, here } = market({ prices: [...GOODS(), price('Maze', 'tdd', { buy: 10, stock: 90 }), price('Maze', 'arc', { sell: 5000 })], illegal: ['Maze'] });
  const names = (o) => api.runs({ from: here, ...o }).rows.map((r) => r.name);
  assert.deepEqual([names({ system: 'Stanton' }), names({ system: 'Pyro' }), names({ legalOnly: false })[0], names({ legalOnly: true }).includes('Maze')], [['Gold', 'Tin'], [], 'Maze', false]);
  const gold = api.search('Gold')[0].id;
  assert.deepEqual([names({ id: gold }), names({ id: 'nobody' })], [['Gold'], []]);
  assert.deepEqual(api.runs({ from: here, id: gold, all: true }).rows.map(say), [['Gold', 'HUR-L1', 'Area 18', 40, 12000], ['Gold', 'HUR-L1', 'ARC-L1', 40, 11600]], 'every way of it');
});

test('no profit an hour where somebody loads by hand or flies through the tunnel', () => {
  const { api, here } = market({ prices: [price('Tin', 'arc', { buy: 100, stock: 500, boxes: '1,2,4,8' }), price('Tin', 'hur', { sell: 200 }), price('Gold', 'arc', { buy: 1000, stock: 500 }), price('Gold', 'tdd', { sell: 1200 }), price('Lead', 'arc', { buy: 500, stock: 500 }), price('Lead', 'ruin', { sell: 1000 })] });
  const [lead, gold, tin] = api.runs({ from: here }).rows;
  const load = 2 * (120 + 5 * 8); // seconds for five boxes of 8, at both ends
  assert.deepEqual([tin.name, tin.byHand, tin.loading, Math.round(tin.perHour)], ['Tin', [], { seconds: 160, fee: 150 + 5 * 190 }, Math.round((4000 * 3600) / (tin.flight.seconds + load))]);
  assert.deepEqual([gold.name, gold.byHand, gold.perHour, gold.loading !== null], ['Gold', ['to'], null, true], 'one end is known to load by itself');
  assert.deepEqual([lead.name, lead.byHand, lead.perHour], ['Lead', [], null]);
});

test('by the hour the ways with a known time come first, then the others by profit, and every answer follows', () => {
  const prices = [
    price('Tin', 'arc', { buy: 100, stock: 500 }), price('Tin', 'hur', { sell: 200 }), price('Tin', 'tdd', { sell: 220 }), // to Area 18 it brings more, but there somebody loads by hand
    price('Zinc', 'hur', { buy: 100, stock: 500 }), price('Zinc', 'arc', { sell: 250 }),
    price('Gold', 'arc', { buy: 1000, stock: 500 }), price('Gold', 'tdd', { sell: 1200 }), price('Lead', 'arc', { buy: 500, stock: 500 }), price('Lead', 'ruin', { sell: 1000 }),
  ];
  const { api } = market({ prices });
  const from = { place: AT.arc, system: 'Stanton' };
  const brief = (r) => r && [r.name, r.to.short, r.profit, r.perHour != null];
  const [profit, hour] = [api.runs({ from }), api.runs({ from, by: 'hour' })];
  assert.deepEqual(profit.rows.map(brief), [['Lead', 'Ruin Station', 20000, false], ['Gold', 'Area 18', 8000, false], ['Zinc', 'ARC-L1', 6000, true], ['Tin', 'Area 18', 4800, false]]);
  assert.deepEqual(hour.rows.map(brief), [['Zinc', 'ARC-L1', 6000, true], ['Tin', 'HUR-L1', 4000, true], ['Lead', 'Ruin Station', 20000, false], ['Gold', 'Area 18', 8000, false]]);
  assert.deepEqual([profit, hour].map((got) => [got.best.name, got.near.name, got.here.name, got.here.to.short, got.with.by]), [['Lead', 'Gold', 'Lead', 'Ruin Station', 'profit'], ['Zinc', 'Zinc', 'Tin', 'HUR-L1', 'hour']]);
  const { id } = hour.rows[1];
  assert.deepEqual(['hour', 'day', null].map((by) => [api.runs({ from, id, all: true, by }).rows.map((r) => r.to.short), api.runs({ from, by }).with.by]), [[['HUR-L1', 'Area 18'], 'hour'], ...Array(2).fill([['Area 18', 'HUR-L1'], 'profit'])]);
  assert.deepEqual(brief(api.runs({ from, by: 'hour', guided: true }).best), ['Zinc', 'ARC-L1', 6000, true]);
});

test('by the hour, too, a run in another star system answers only when it brings a tenth more', () => {
  const to = (sell, near) => {
    const { api, here } = market({ more: { uexTerminals: TERMINALS.map((t) => ({ ...t, is_auto_load: Number(t.key !== 'tdd') })) }, prices: [price('Lead', 'ruin', { buy: 100, stock: 500 }), price('Lead', 'ash', { sell }), ...near] });
    const got = api.runs({ from: here, by: 'hour' });
    return [got.rows[0].name, got.best.name, got.near.name];
  };
  const timed = [price('Zinc', 'hur', { buy: 100, stock: 500 }), price('Zinc', 'arc', { sell: 300 })];
  const byHand = [price('Zinc', 'hur', { buy: 100, stock: 500 }), price('Zinc', 'tdd', { sell: 300 })];
  assert.deepEqual([to(260, timed), to(261, timed)], [['Lead', 'Zinc', 'Zinc'], ['Lead', 'Lead', 'Zinc']], '6,400 in 365 seconds and 6,440, against 8,000 in 500');
  assert.deepEqual([to(319, byHand), to(321, byHand)], [['Lead', 'Zinc', 'Zinc'], ['Lead', 'Lead', 'Zinc']], 'where only one time is known, the profit says it: 8,760 and 8,840 against 8,000');
});

test('nobody is counted with 46 SCU and 50,000 who never said so', () => {
  const prices = GOODS();
  const ask = (o, more) => { const { api, here } = market({ prices, ...o }); const got = api.runs({ from: here, ...more }); return [got.ask, got.rows.length, got.best?.name ?? null]; };
  assert.deepEqual([ask({ ship: null, money: null }), ask({ ship: null }), ask({ money: null })], [['ship', 0, null], ['ship', 0, null], ['money', 0, null]]);
  assert.deepEqual([ask({ ship: null, money: null }, { scu: 10, money: 20000 }), ask({ money: null }, { money: 5000 })], [[null, 3, 'Lead'], [null, 3, 'Lead']], 'a number that was typed for this page counts');
  const dart = market({ prices, ship: 'dart' }).api.runs();
  assert.deepEqual([dart.ask, dart.with.scu, dart.with.ship.name, dart.rows], [null, 0, 'Dart', []], 'a ship without a hold');
  const poor = market({ prices, money: 0 }).api.runs();
  assert.deepEqual([poor.ask, poor.with.money, poor.rows], [null, 0, []]);
});

test('nothing on board and no money are said, too: 0 is no "as much as I have"', () => {
  const { api, here } = market({ prices: GOODS() });
  const ask = (o) => { const { ask: asks, rows, best, near, with: w } = api.runs({ from: here, ...o }); return [asks, rows.length, best && near && best.name, w.scu, w.money]; };
  assert.deepEqual([{ money: 0 }, { money: '0' }, { scu: 0 }].map(ask), [[null, 0, null, 40, 0], [null, 0, null, 40, 0], [null, 0, null, 0, 100000]]);
  assert.deepEqual([{ money: '5000' }, { scu: '10' }].map(ask), [[null, 3, 'Lead', 40, 5000], [null, 3, 'Lead', 10, 100000]], 'a number that came as text');
  for (const none of ['', 'abc', -1, NaN, Infinity, 1e308, null, undefined]) assert.deepEqual(ask({ money: none, scu: none }), ask(), `as nothing said: ${none}`);
  for (const system of [Infinity, 5, {}, '', null]) assert.equal(api.runs({ from: here, system }).with.system, null);
});

test('another ship brings its own hold, and boxes it can take', () => {
  const { api, here } = market({ prices: [price('Tin', 'arc', { buy: 10, stock: 500, boxes: '16,32' }), price('Tin', 'hur', { sell: 20 })] });
  assert.deepEqual([api.runs({ from: here }).rows.length, say(api.runs({ from: here, shipId: 'barge' }).best)], [0, ['Tin', 'ARC-L1', 'HUR-L1', 96, 960]]);
  assert.deepEqual([api.runs({ shipId: 'barge' }).with.scu, api.runs({ shipId: 'barge', scu: 50 }).with.scu, api.runs({ shipId: 'barge' }).with.box], [100, 50, null], 'nobody knows its largest box, so none is left out');
});

test('with "Guide me" it stays in the own star system and takes at most 80 percent of the money', () => {
  const { api, here } = market({ prices: GOODS(), money: 10000 });
  const got = api.runs({ from: here, guided: true });
  assert.deepEqual([say(got.best), got.best.cost, got.rows.some((r) => r.tunnel), got.with.spend, got.with.money], [['Tin', 'Area 18', 'ARC-L1', 40, 4000], 4000, false, 8000, 10000]);
  assert.deepEqual([say(got.unguided), api.runs({ from: here }).unguided], [['Lead', "Samson & Son's", 'Ruin Station', 20, 10000], null], 'what it would be without');
  const same = market({ prices: GOODS().slice(0, 3) });
  assert.equal(same.api.runs({ from: same.here, guided: true }).unguided, null, 'the same answer');
});

test('the way back starts where the run ends, and uses the money made by then', () => {
  const prices = [price('Gold', 'hur', { buy: 1000, stock: 500 }), price('Gold', 'tdd', { sell: 1500 }), price('Silk', 'tdd', { buy: 2000, stock: 500 }), price('Silk', 'hur', { sell: 2100 }), price('Silk', 'arc', { sell: 2400 })];
  const { api, here } = market({ prices, money: 40000 });
  const got = api.runs({ from: here });
  assert.deepEqual([say(got.best), say(got.back), got.back.cost], [['Gold', 'HUR-L1', 'Area 18', 40, 20000], ['Silk', 'Area 18', 'HUR-L1', 30, 3000], 60000], '40,000 and 20,000 pay for 30 SCU, and more is paid elsewhere');
  assert.deepEqual([say(got.here), say(got.here.back)], [['Silk', 'Area 18', 'ARC-L1', 20, 8000], null]);
});

// ---- one run

test('a changed amount changes everything on the page, and stops at the smallest limit', () => {
  const { api, here } = market({ prices: [price('Elespo', 'ash', { buy: 6000, stock: 89, boxes: '2' }), price('Elespo', 'ruin', { sell: 15000, room: 761, boxes: '1,2' })], ship: 'barge', scu: 46, money: 214500 });
  const { key } = api.runs({ from: here }).best;
  const got = (amount) => { const { run, money, safe } = api.run(key, { from: here, amount }); return [run.scu, run.limit, run.cost, run.profit, run.boxCount, money, safe && [safe.scu, safe.cost, safe.profit, safe.keeps]]; };
  assert.deepEqual(got(), [34, 'money', 204000, 306000, 17, { now: 214500, after: 10500, end: 520500 }, [28, 168000, 252000, 46500]]);
  assert.deepEqual(got(99), got());
  assert.deepEqual(got(28), [28, 'money', 168000, 252000, 14, { now: 214500, after: 46500, end: 466500 }, null]);
  assert.deepEqual([got(29)[0], got(1)[0], got(0)[0], got('28')[0], got('many')[0], got(1e308)[0]], [28, 2, 2, 28, 34, 34], 'whole boxes, at least one, and what is no amount is all there can be');
  assert.deepEqual([api.run(key).most, api.run(key).step], [{ scu: 34, limit: 'money' }, 2]);
});

test('of a place on a moon the planet is named too, for the picture of the two worlds', () => {
  const { api } = market({ prices: [price('Gold', 'oven', { buy: 10, stock: 90 }), price('Gold', 'arc', { sell: 100 }), price('Gold', 'hur', { sell: 90 })] });
  const { best, rows: [row] } = api.runs();
  assert.deepEqual([best, row].map((r) => [r.from.around, r.to.around]), Array(2).fill(['Hurston', null]), 'Oven is on Aberdeen, a station flies free');
  const one = api.run(best.key);
  assert.deepEqual([one.run.from.around, one.from.around, one.to.around], ['Hurston', 'Hurston', null]);
});

test('a run knows its way back, or the best one from where it ends', () => {
  const prices = [price('Gold', 'hur', { buy: 1000, stock: 500 }), price('Gold', 'tdd', { sell: 1500 }), price('Silk', 'tdd', { buy: 2000, stock: 500 }), price('Silk', 'arc', { sell: 2400 })];
  const { api, here } = market({ prices });
  const { run } = api;
  const one = run(api.runs({ from: here }).rows.find((r) => r.name === 'Gold').key, { from: here });
  assert.deepEqual([one.back, say(one.onward)], [null, ['Silk', 'Area 18', 'ARC-L1', 40, 16000]]);
});

test('a run that no longer pays, or is not there any more, says so and shows no profit', () => {
  const prices = (more) => [price('Gold', 'hur', { buy: 1000, stock: 500, ...more.buy }), price('Gold', 'tdd', { sell: 1500, ...more.sell })];
  const open = (more) => { const { api, here } = market({ prices: prices(more) }); return api.run(`commodity|gold:${idOf.hur}:${idOf.tdd}`, { from: here }); };
  assert.equal(open({}).gone, null);
  const gone = (more) => { const { run, gone: g, back } = open(more); return [run, back, g.why, g.offer?.short ?? null, g.less]; };
  assert.deepEqual([gone({ sell: { sell: 900 } }), gone({ buy: { code: 1, stock: 0 } }), gone({ sell: { code: 7 } }), gone({ buy: { days: 80 } })], [[null, null, 'price', 'Area 18', 100], [null, null, 'empty', 'HUR-L1', null], [null, null, 'full', 'Area 18', null], [null, null, 'old', 'HUR-L1', null]]);
  assert.equal(open({ buy: { code: 1, days: 2 } }).gone.offer.days, 2, 'and how long ago');
  const { api } = market({ prices: prices({}) });
  assert.deepEqual([api.run('commodity|gold:1:2').gone.why, api.run('nobody:1:2').gone.why, api.run(null).gone.why, api.run('x').gone.why], ['none', 'none', 'none', 'none']);
});

test('of a load that was bought already only the place that buys it can take less, or end the run', () => {
  const bought = { amount: 34, bought: true };
  const open = ({ buy, sell, ...more } = {}, o = bought) => {
    const { api, here } = market({ prices: [price('Elespo', 'ash', { buy: 6000, stock: 89, boxes: '2', ...buy }), price('Elespo', 'ruin', { sell: 15000, room: 761, boxes: '1,2', ...sell }), price('Silk', 'ruin', { buy: 20000, stock: 500 }), price('Silk', 'ash', { sell: 21000 })], ship: 'barge', scu: 46, money: 214500, ...more });
    return api.run(`commodity|elespo:${idOf.ash}:${idOf.ruin}`, { from: here, ...o });
  };
  const load = ({ run }) => run && [run.scu, run.cost, run.profit, run.boxCount, run.limit];
  const whole = [34, 204000, 306000, 17, null];
  const over = {
    'as it was': {}, 'only 10 are left on the shelf': { buy: { stock: 10 } }, 'sold out, often by this very load': { buy: { code: 1, stock: 0 } }, 'an old buying price': { buy: { days: 80 } },
    'the money is paid': { money: 10500 }, 'a smaller ship by now': { ship: 'hauler', scu: 8 }, 'nobody told the ship or the money': { ship: null, money: null },
  };
  for (const [what, world] of Object.entries(over)) { const got = open(world); assert.deepEqual([load(got), got.gone, got.ask, got.most, got.safe], [whole, null, null, { scu: 34, limit: null }, null], what); }

  assert.deepEqual([load(open({ sell: { room: 20 } })), open({ sell: { room: 20 } }).most], [[20, 120000, 180000, 10, 'room'], { scu: 20, limit: 'room' }]);
  const gone = (sell) => { const { run, gone: g, back } = open({ sell }); return [run, back, g.why, g.offer.short, g.less]; };
  assert.deepEqual([gone({ room: 1, boxes: '2,4' }), gone({ code: 7 }), gone({ days: 80 }), gone({ sell: 5000 })], [[null, null, 'room', 'Ruin Station', null], [null, null, 'full', 'Ruin Station', null], [null, null, 'old', 'Ruin Station', null], [null, null, 'price', 'Ruin Station', 1000]]);

  const purse = (world, o) => { const { money, back } = open(world, { ...bought, ...o }); return [money, back.scu]; };
  assert.deepEqual(purse({}), [{ now: 214500, after: 10500, end: 520500 }, 26], 'the money is what they had before');
  assert.deepEqual([purse({ money: 10500 }), purse({ sell: { room: 20 } })], [[null, 25], [{ now: 214500, after: 10500, end: 310500 }, 15]], 'who bought it had that much at least, and all 34 are paid for');

  const kinds = (world, o) => open(world, o).run.warnings.map((w) => w.kind);
  const late = { buy: { days: 5, stock: 0, code: 0 } };
  assert.deepEqual([kinds({ buy: { stock: 40 } }, {}).includes('stock'), kinds({ buy: { stock: 40 } }).includes('stock')], [true, false], 'nobody can be quicker any more');
  assert.deepEqual([kinds(late, {}), kinds(late)].map((all) => all.filter((k) => ['age', 'unknown'].includes(k))), [['age', 'unknown'], []], 'nor does it matter what the shelf and its price were');
  const { api, here } = market({ prices: [price('Wool', 'tiny', { buy: 100, stock: 90 }), price('Wool', 'arc', { sell: 200 })], ship: 'barge' });
  const pads = (o) => { const { run } = api.run(`commodity|wool:${idOf.tiny}:${idOf.arc}`, { from: here, amount: 10, ...o }); return [run.tight, run.warnings.some((w) => w.kind === 'pads')]; };
  assert.deepEqual([pads(), pads({ bought: true })], [[['from'], true], [[], false]], 'they were there');

  for (const o of [{ bought: true }, { amount: 'x', bought: true }, { amount: 0, bought: true }, { amount: 34, bought: 'yes' }]) assert.equal(open({ buy: { stock: 10 } }, o).run?.limit, 'stock', 'bought, but nobody says how much');
});

test('nothing breaks for want of prices, a map, a place or sense', () => {
  const { api } = market({ prices: [], more: { gameMap: undefined } });
  assert.deepEqual([api.runs().rows, api.runs().best, api.runs().back, api.runs(null).ask, api.runs('all').ways], [[], null, null, null, 0]);
  const some = market({ prices: GOODS(), more: { gameMap: undefined } }).api;
  const got = some.runs({ start: 5, system: 7, id: {}, scu: 'x', money: NaN, from: 3 });
  assert.equal(got.rows.length, 0);
  const odd = { toString: null };
  assert.deepEqual([some.runs({ scu: odd, money: odd, shipId: odd, from: odd }).rows.length, some.run(some.runs().best.key, { amount: odd, scu: odd, money: true }).run.scu], [3, some.runs().best.scu]);
  const plain = some.runs();
  assert.deepEqual([plain.rows.length, plain.best.flight, plain.best.way, plain.best.perHour, plain.best.tunnel], [3, null, null, null, true]);
});

test('of a whole page that somebody pastes as the place only the beginning is read, and blanks around a place do not count', () => {
  const w = market({ prices: [price('Metal', 'arc', { sell: 100 })] });
  const from = (f) => w.api.runs({ from: f }).with.from;
  const page = 'Lorville '.repeat(9000);
  assert.deepEqual([from(page), from({ place: page, system: 'Stanton' })].map((x) => x.place.length), [200, 200]);
  assert.deepEqual([from(`  ${AT.arc} `).placeId, from({ place: ` ${AT.arc}`, system: 'Stanton' }).placeId, from({ place: 5 }), from(5)], ['id_space_station:1', 'id_space_station:1', null, null]);
});
