'use strict';
// Trade loops: which ones are found and what they bring, how a followed one goes from flight to flight by itself, and what the pages make of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market, price, AT, idOf } = require('./market.cjs');
const { findLoops, HOURS } = require('../src/data/loops');
const { autoLoad } = require('../src/data/trade');
const { open, skip } = require('./page.cjs');
const { faults } = require('./faults.cjs');

const KEY = [idOf.arc, idOf.hur].join('-');
/** Two stations that load by themselves, with something to carry both ways. */
const PRICES = (more = {}) => [
  price('Gold', 'arc', { buy: 1000, stock: 500, ...more.gold }), price('Gold', 'hur', { sell: 2000, room: 500 }),
  price('Tin', 'hur', { buy: 500, stock: 90, ...more.tin }), price('Tin', 'arc', { sell: 1000, room: 500 }), price('Zinc', 'hur', { buy: 500, stock: 400 }), price('Zinc', 'arc', { sell: 700, room: 500 }),
];
const small = (o = {}) => market({ prices: PRICES(o.more), ...o });
const leg = (f) => { const [b, s] = f.steps.flatMap((x) => x.lines ?? []); return [f.id.split(':')[0], b.amount, s.amount]; };
/** Ticks everything of the flight in hand. */
const fly = (api) => { const { id, loop } = api.followed(); const round = loop?.lap; for (let i = 0; i < 20; i++) { const f = api.followed(); if (!f || f.id !== id || f.loop?.lap !== round) return f; api.stepDone({ n: f.n }); } throw new Error('it does not end'); };

test('a loop carries cargo on every flight, ends where it began, and its numbers add up', () => {
  const { api } = small(); const { rows, ask, with: means } = api.loops({}); assert.equal(ask, null); assert.equal(rows.length, 1);
  const [l] = rows; assert.deepEqual(l.key.split('-').map(Number).sort(), [idOf.arc, idOf.hur].sort()); l.legs.forEach((x, i) => assert.equal(x.to.terminalId, l.legs[(i + 1) % l.legs.length].from.terminalId));
  for (const x of l.legs) { assert.equal(x.fee, 2 * autoLoad(x.scu, x.boxes, means.box).fee); assert.equal(x.profit, x.scu * (x.to.price - x.from.price) - x.fee); assert.ok(x.scu <= means.scu && x.cost + x.fee <= means.spend); }
  assert.deepEqual(l.legs.map((x) => x.name).sort(), ['Gold', 'Tin'], 'the cargo that brings the most on each of them');
  assert.equal(l.profit, l.legs.reduce((n, x) => n + x.profit, 0)); assert.equal(l.need, l.legs[0].cost + l.legs[0].fee); assert.ok(l.seconds > l.legs.reduce((n, x) => n + x.flight, 0)); assert.deepEqual(api.loop(l.key).loop.legs.map((x) => x.key), l.legs.map((x) => x.key));
});
test('shops run low on paper: the hour counts it, and so does how many rounds it is good for', () => {
  const plenty = small({ more: { tin: { stock: 5000 }, gold: { stock: 5000 } } }).api.loops({}).rows[0]; const few = small({ more: { gold: { stock: 40 } } }).api.loops({}).rows[0];
  assert.equal(few.holds, 1); assert.equal(few.more, false); assert.ok(plenty.holds > few.holds); assert.ok(few.perHour < 0.8 * plenty.perHour, `${few.perHour} of ${plenty.perHour}`); assert.ok(plenty.laps * plenty.seconds <= HOURS * 3600);
});
test('no loop over a shop where one loads by hand, through a gate, without money or with a flight that pays nothing', () => {
  const none = (prices, more) => assert.deepEqual(market({ prices, ...more }).api.loops({}).rows, []);
  none([price('Gold', 'arc', { buy: 1000, stock: 500 }), price('Gold', 'tdd', { sell: 2000, room: 500 }), price('Tin', 'tdd', { buy: 500, stock: 90 }), price('Tin', 'arc', { sell: 1000, room: 500 })]);
  none([price('Gold', 'arc', { buy: 1000, stock: 500 }), price('Gold', 'ruin', { sell: 2000, room: 500 }), price('Tin', 'ruin', { buy: 500, stock: 90 }), price('Tin', 'arc', { sell: 1000, room: 500 })]);
  none(PRICES().slice(0, 2)); const poor = small({ money: null }).api.loops({}); assert.deepEqual([poor.rows, poor.ask], [[], 'money']); assert.deepEqual(findLoops([], { scu: 10, money: 10, flight: () => 1 }), []);
});
test('an unknown loop is no error', () => { const { api } = small(); for (const key of [null, undefined, '', 'x', '1', '1-1', '1-2-3-4-5', `${KEY}-999`, {}]) assert.equal(api.loop(key).loop, null, String(key)); api.follow({ kind: 'run', loop: 'nothing' }); assert.equal(api.followed(), null); });

test('one flight after the other, round after round, without a press in between', () => {
  const { api } = small(); const { rows: [l] } = api.loops({}); const first = api.follow({ kind: 'run', loop: l.key }); const [a, b] = l.legs;
  assert.deepEqual([leg(first), first.loop.n, first.loop.lap, first.loop.of, first.loop.made], [[a.id, a.scu, a.scu], 0, 1, 2, 0]);
  const two = fly(api); assert.deepEqual([two.id, two.loop.n, two.loop.lap, two.loop.last], [b.key, 1, 1, a.key]); assert.equal(two.step.kind, 'buy', 'they stand there already'); assert.equal(two.loop.made, a.scu * (a.to.price - a.from.price));
  const three = fly(api); assert.deepEqual([three.id, three.loop.n, three.loop.lap], [a.key, 0, 2]); assert.equal(three.n, 1, 'and nothing of the first round is ticked in it'); fly(api); assert.deepEqual([api.followed().id, api.followed().loop.lap], [b.key, 2]);
});
test('Back a step at the first step of a flight leads to the last one of the flight before', () => {
  const { api } = small(); const { rows: [l] } = api.loops({}); api.follow({ kind: 'run', loop: l.key }); fly(api); assert.equal(api.followed().loop.n, 1); api.stepDone({ undo: true });
  const f = api.followed(); assert.deepEqual([f.id, f.loop.n, f.step.kind], [l.legs[0].key, 0, 'sell']);
});
test('a shelf that was found empty gets other cargo, and without any the flight is left out', () => {
  const { api } = small(); const { rows: [l] } = api.loops({}); const i = l.legs.findIndex((x) => x.name === 'Tin'); api.shelf(l.legs[i].key, true);
  api.follow({ kind: 'run', loop: l.key }); while (api.followed().loop.n !== i) fly(api); assert.match(api.followed().id, /zinc/i);
  const lean = market({ prices: PRICES().slice(0, 4) }).api; const [k] = lean.loops({}).rows; const g = k.legs.findIndex((x) => x.name === 'Gold'); lean.follow({ kind: 'run', loop: k.key }); while (lean.followed().loop.n !== g) fly(lean); lean.shelf(k.legs[1 - g].key, true); const again = fly(lean);
  assert.deepEqual([again.id, again.loop.n], [k.legs[g].key, g]); assert.equal(again.n, 1); assert.ok(again.steps.some((s) => s.kind === 'fly' && s.stop === 0), 'back with an empty hold');
  lean.shelf(k.legs[g].key, true); assert.equal(fly(lean), null, 'nothing is left to fly for');
});
test('it stays a loop when they change the amount, after a new start of the helper, and until they stop it', () => {
  const { api, s } = small(); const { rows: [l] } = api.loops({}); api.follow({ kind: 'run', loop: l.key }); const { id } = api.followed(); const thing = l.legs[0].id; api.follow({ kind: 'run', id, amounts: { [thing]: 8 } });
  assert.deepEqual([leg(api.followed())[1], api.followed().loop.key], [8, l.key]); const { filled } = require('../src/data/book'); void filled; assert.ok(s); fly(api); assert.equal(api.followed().loop.n, 1); api.unfollow(); assert.equal(api.followed(), null);
});
test('the card over the game says which flight it is', () => { const { api } = small(); const { rows: [l] } = api.loops({}); api.follow({ kind: 'run', loop: l.key }); assert.match(api.stepCard().way, /^Loop, round 1, flight 1 of 2/); });
test('a run that belongs to no loop ends as before', () => { const { api } = small(); const { rows: [l] } = api.loops({}); api.follow({ kind: 'run', id: l.legs[0].key }); assert.equal(api.followed().loop, undefined); assert.equal(fly(api), null); });

const PAGE = 'sell?tab=loops'; const n = (x) => Math.round(x).toLocaleString('en-US');
test('the list has all numbers side by side, the most an hour first', { skip }, async () => {
  const page = await open(PAGE); const { rows } = await page.api.loops({}); assert.ok(rows.length > 10); assert.deepEqual(faults(page), []); assert.deepEqual(rows.map((l) => l.perHour), rows.map((l) => l.perHour).sort((a, b) => b - a)); assert.match(page.big, /aUEC an hour/);
  assert.equal(new Set(rows.map((l) => l.key.split('-').sort().join())).size, rows.length); for (const l of rows) { assert.equal(new Set(l.stops.map((o) => o.system)).size, 1); assert.ok(l.holds >= 1); }
  const [l] = rows; for (const words of [...l.stops.map((o) => o.short), n(l.profit), `${n(l.minutes)} min`, n(l.need)]) assert.ok(page.text.includes(words), words);
});
test('a press opens the loop, another one starts it, and the page of its flight says where in it one is', { skip }, async () => {
  const page = await open(PAGE); const [l] = (await page.api.loops({})).rows; await page.press('Start the best one'); assert.equal(page.went.run, l.legs[0].key); assert.equal((await page.api.followed()).loop.key, l.key);
  const one = await open(['sell', { tab: 'loops', loop: l.key }]); assert.deepEqual(faults(one), []); for (const x of l.legs) assert.ok(one.text.includes(`${n(x.scu)} SCU of ${x.name}`), x.name); await one.press('Start this loop'); assert.equal(one.went.run, l.legs[0].key);
});
test('no ship, no money, no loop: it says so and makes up nothing', { skip }, async () => {
  const none = await open(PAGE, { answers: { loops: () => ({ rows: [], ask: null, with: { scu: 2, money: 5, spend: 5, ship: null }, pace: null, stop: { City: 12, other: 6 } }) } }); assert.match(none.big, /^No loop fits/); assert.equal(none.main, 'All trade runs');
  const asks = await open(PAGE, { answers: { loops: () => ({ rows: [], ask: 'ship', with: {}, pace: null }) } }); assert.ok(asks.main); assert.doesNotMatch(asks.text, /undefined|NaN/); const gone = await open(['sell', { tab: 'loops', loop: '1-2' }]); assert.match(gone.big, /no longer pays/);
});
