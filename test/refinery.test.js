'use strict';
// Orders at a refinery, read off its terminal: the page itself, which looks count, the timer that starts by itself, and where the goods go. The words are the game's own. Where they stand on the page is made up, for nobody has shown it yet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market, price, numberOf, TERMINALS, NOW, idOf } = require('./market.cjs');
const { slimCommodity } = require('../src/data/mining');
const { createRefinery, createOrderWitness, createRefineryReader, timeOf } = require('../src/hover/refinery');
const { fold } = require('../src/hover/pages');

const [SEC, MIN, HOUR] = [1000, 60000, 3600000];
const [GOLD, TIN, RAW, RMC] = ['commodity|gold', 'commodity|tin', 'commodity|gold ore', 'commodity|recycled material composite'];
const GOODS = [['Gold', GOLD], ['Gold (Ore)', GOLD], ['Tin', TIN], ['Tin (Ore)', TIN], ['Inert Materials', null], ['Scrap', undefined]].map(([name, to]) => ({ key: fold(name), to }));
const screen = createRefinery({ goods: GOODS });
const at = (rows) => rows.map(([text, x, y, h = 20]) => ({ text, x, y, w: Math.round(text.length * h * 0.55), h }));
const read = (...rows) => screen.read({ lines: at(rows) });
const HEAD = [['REFINEMENT CENTER', 200, 60, 40], ['// REFINERY CAPACITY', 1500, 120]];
const RUNS = [['PROCESSING', 400, 300], ['TIME REMAINING', 400, 340], ['2h 14m 30s', 700, 340]];
const TABLE = [['MATERIALS YIELDED (CSCU)', 400, 500], ['GOLD', 400, 540], ['1,536', 640, 540], ['TIN', 400, 580], ['250', 650, 580]];
const LOAD = [{ id: GOLD, scu: 15.36 }, { id: TIN, scu: 2.5 }];
const OFFER = [['SETUP WORK ORDER', 400, 250], ['DINYX SOLVENTATION', 400, 300], ['TOTAL COST', 400, 700], ['¤4,120', 700, 700], ['PROCESSING TIME', 400, 740], ['2h 15m', 700, 740]];

test('a time counts only when it says what its numbers are', () => {
  const ms = (text) => timeOf(text)?.ms ?? null;
  assert.deepEqual(['2h 14m 30s', '1d 2h 03m', '45m 10s', '12m', '50s', '02:14:30', '1:02:14:30', '2H O5M', '3 hours 5 minutes'].map(ms), [2 * HOUR + 14 * MIN + 30 * SEC, 26 * HOUR + 3 * MIN, 45 * MIN + 10 * SEC, 12 * MIN, 50 * SEC, 2 * HOUR + 14 * MIN + 30 * SEC, 26 * HOUR + 14 * MIN + 30 * SEC, 2 * HOUR + 5 * MIN, 3 * HOUR + 5 * MIN]);
  for (const text of ['14:30', '2h', '1d', '2h 30s', '--', '0m', '2h 75m', '14', '9d 1h 1m', '2h l4m', 'GOLD', '']) assert.equal(ms(text), null, text);
});
test('an order that runs: its time and all that comes back', () => {
  assert.deepEqual(read(...HEAD, ...RUNS, ...TABLE), { here: true, orders: [{ left: 2 * HOUR + 14 * MIN + 30 * SEC, step: SEC, goods: LOAD }], quote: null, offered: false, accepted: false });
  assert.deepEqual(read(...HEAD, ['TIME REMAINING: 02:14:30', 400, 340]).orders.map((o) => [o.left, o.goods]), [[2 * HOUR + 14 * MIN + 30 * SEC, null]]);
  assert.equal(read(...HEAD, ['TIME REMAINING', 400, 340], ['45m 10s', 410, 372]).orders[0].left, 45 * MIN + 10 * SEC, 'or right below');
});
test('another screen is none, and what could belong to two things belongs to none', () => {
  assert.equal(read(...RUNS, ...TABLE).here, false, 'one word alone is not the page');
  assert.equal(read(['TIME REMAINING', 400, 340], ['2h 14m 30s', 700, 340]).here, false);
  assert.deepEqual(read(...HEAD, ['TIME REMAINING', 400, 340], ['2h 14m', 700, 340], ['3h 1m', 400, 372]).orders, [], 'one beside it and another one below');
  assert.deepEqual(read(...HEAD, ['TIME REMAINING', 400, 340], ['--', 700, 340]).orders, []);
  const two = [...HEAD, ['TIME REMAINING', 400, 340], ['2h 14m', 700, 340], ['TIME REMAINING', 400, 440]];
  assert.deepEqual(read(...two, ['3h 1m', 700, 440], ...TABLE).orders.map((o) => [o.left, o.goods]), [[2 * HOUR + 14 * MIN, null], [3 * HOUR + MIN, null]], 'nobody can say to which of them the table belongs');
  assert.deepEqual(read(...two).orders, [], 'one time is missing, so the other may be its');
});
test('the goods count only as a whole', () => {
  const goods = (...table) => read(...HEAD, ...RUNS, ...table).orders[0].goods;
  const without = (i, ...more) => goods(...TABLE.filter((_, n) => n !== i), ...more);
  assert.equal(without(4), null, 'an amount is missing');
  assert.equal(without(3), null, 'a name is missing'); assert.equal(without(1), null);
  assert.equal(without(4, ['25B', 650, 580]), null); assert.equal(without(4, ['2,5', 650, 580]), null);
  assert.equal(without(0), null, 'without the heading nobody knows what the numbers are');
  assert.equal(goods(['MATERIALS YIELDED', 400, 500], ...TABLE.slice(1)), null, 'nor without the unit');
  assert.equal(goods(...TABLE, ['SCRAP', 400, 620], ['100', 650, 620]), null, 'nobody knows what that is refined to');
  assert.deepEqual(goods(...TABLE, ['INERT MATERIALS', 400, 620], ['900', 650, 620]), LOAD, 'waste');
  assert.deepEqual(goods(...TABLE, ['GOLD', 400, 620], ['64', 655, 620]), [{ id: GOLD, scu: 16 }, { id: TIN, scu: 2.5 }], 'the same in another quality');
});
test('what the terminal offers: cost, time, method, and the column with what comes back', () => {
  const table = [['MATERIALS SELECTED', 400, 400], ['QTY', 800, 400], ['YIELD', 1000, 400], ['(cSCU)', 1100, 420], ['GOLD (ORE)', 400, 440], ['3,200', 790, 440], ['1,536', 995, 440]];
  const all = read(...HEAD, ...OFFER, ...table);
  assert.deepEqual([all.offered, all.quote, all.orders], [true, { time: 2 * HOUR + 15 * MIN, step: MIN, cost: 4120, goods: [{ id: GOLD, scu: 15.36 }], method: 'Dinyx Solventation' }, []]);
  assert.equal(read(...HEAD, ...OFFER, ['KAZEN WINNOWING', 400, 330]).quote.method, null, 'the list of them is open');
  assert.deepEqual([read(...HEAD, ['PROCESSING TIME', 400, 740], ['--', 700, 740]).offered, read(...HEAD, ['PROCESSING TIME', 400, 740], ['--', 700, 740]).quote], [true, null]);
  assert.equal(read(...HEAD, ['Work Order Accepted', 900, 200]).accepted, true);
  assert.deepEqual([screen.signs(at([['REFINEMENT CENTER', 0, 0]])), screen.signs(at([['GOLD', 0, 0], ['LOCAL MARKET VALUE', 0, 40]]))], ['Refinement Center', '']);
});
test('two looks have to come to the same end', () => {
  const w = createOrderWitness();
  const found = (left, goods = null) => ({ orders: [{ left, step: SEC, goods }], quote: null, offered: false, accepted: false });
  assert.deepEqual(w.see(found(HOUR), 0).orders, []);
  assert.deepEqual(w.see(found(HOUR - 3 * SEC), 3 * SEC).orders, [{ until: HOUR, step: SEC, goods: null }]);
  assert.deepEqual(w.see(found(HOUR - 60 * SEC), 6 * SEC).orders, [], 'a digit was read as another one');
  assert.deepEqual(w.see(found(HOUR - 63 * SEC, LOAD), 9 * SEC).orders, [], 'and the goods as well');
  const q = (cost) => ({ orders: [], quote: cost && { time: HOUR, cost }, offered: cost !== undefined, accepted: false });
  assert.deepEqual([w.see(q(5), 0).quote, w.see(q(5), 0).quote?.cost, w.see(q(7), 0).quote, w.see(q(undefined), 0).quote], [null, 5, null, undefined]);
});
test('it looks as long as the terminal is open, in two sizes, and never twice at once', async () => {
  const sizes = []; const got = [];
  let open = true;
  const reader = createRefineryReader({ signs: screen.signs, read: async (small) => { sizes.push(small); return open ? read(...HEAD, ['TIME REMAINING', 400, 340], ['45m', 700, 340]) : { here: false, orders: [] }; }, take: (f) => { got.push(f.orders.length); return null; }, show() { assert.fail('nothing was new'); }, may: () => true, next: 5, sure: 5, later: 5 });
  reader.saw(at([['Shop inventory', 0, 0]])); assert.equal(reader.open(), false);
  reader.saw(at([['Time Remaining', 0, 0]])); reader.saw(at([['Time Remaining', 0, 0]]));
  await new Promise((r) => { setTimeout(r, 60); });
  assert.ok(sizes.length > 2 && sizes[0] !== sizes[1]); assert.deepEqual(got.slice(0, 2), [0, 1]);
  open = false; await new Promise((r) => { setTimeout(r, 40); }); assert.equal(reader.open(), false);
});

// --- With the whole service ---
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from(text), open: async (sealed) => ({ text: sealed.toString(), stale: false }) };
const ORE_SALES = { ...TERMINALS.find((t) => t.key === 'arc'), id: 301, name: 'Refinery Ore Sales - ARC-L1', type: 'commodity_raw' };
/** Somebody who plays: `at` the refinery of ARC-L1, with as much money as is said. Without `game` there is no line to it. */
async function start(t, { game = true, place = ['Stanton', 'ArcCorp', 'ARC-L1 Wide Forest Station'], settings = {} } = {}) {
  const clock = { at: NOW }; const line = { state: 'off' }; let [sequence, money, given] = [100, 1000000, null];
  const say = (state) => { if (state !== line.state) { line.state = state; given.onState(state); } };
  const dial = (g) => { given = g; return { start: () => say('calling'), retry() {}, hurry() {}, stop: () => say('off'), state: () => line.state }; };
  const ore = (name, sell) => ({ id_commodity: numberOf(name), commodity_name: name, id_terminal: 301, price_sell: sell, date_modified: Math.floor(NOW / 1000) - 86400 });
  const m = market({
    now: () => clock.at, dial, lock: LOCK, ores: [ore('Gold (Ore)', 1900), ore('Tin (Ore)', 90)],
    prices: [price('Gold', 'arc', { sell: 31000, room: 90 }), price('Tin', 'arc', { sell: 400, room: 900 }), price('Laranite', 'arc', { buy: 2060, stock: 900 }), price('Recycled Material Composite', 'arc', { sell: 7600, room: 90 })],
    more: { uexTerminals: [...TERMINALS, ORE_SALES], wikiCommodities: ['Gold', 'Tin'].map((name) => slimCommodity({ name: `${name} (Ore)`, refined_version: { name }, methods: ['Ship'] })) },
  });
  const notes = []; m.s.on('note', (x) => notes.push(x));
  const frames = (n = 8) => { for (let i = 0; i < n; i++) { clock.at += SEC; given.onFrame({ header: { sequence: ++sequence, time: clock.at }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'foot', role: '', food: 0.8, water: 0.8, job: null, place: { path: place.map((name) => ({ id: `Record_${name}`, name })), law: null }, money, crime: 0 }, vehicle: null, events: [] }); } };
  if (game) { await m.api.gameKey('made-up comet lantern'); m.api.setSettings({ game: true }); await m.s.game.start(); t.after(() => m.s.game.stop()); say('open'); frames(); }
  m.api.setSettings(settings);
  const order = (left, goods = null) => ({ until: clock.at + left, step: SEC, goods });
  return { ...m, clock, notes, frames, order, pays: (sum) => { money -= sum; frames(); }, take: (facts) => m.s.takeRefinery({ orders: [], quote: undefined, accepted: false, ...facts }), timers: () => m.api.timers().map((x) => x.text), stripped: () => m.api.settings().stripped };
}
const quoteOf = (goods = LOAD) => ({ time: 2 * HOUR, step: MIN, cost: 4120, goods, method: 'Dinyx Solventation' });

test('an order that was read starts its timer once, with its goods and the place, and says so', async (t) => {
  const m = await start(t);
  const o = m.order(130 * MIN, LOAD);
  assert.deepEqual(m.take({ orders: [o] }), { ok: true, title: 'The helper counts this order down', lines: ['Refinery order of 15.36 SCU Gold, 2.5 SCU Tin at ARC-L1', 'Ready in 2 h 10 min', "Wrong? Remove it in the helper's window, under Mining and salvage, Refine."], unsure: [] });
  const [timer] = m.api.timers();
  assert.deepEqual([timer.until, timer.load], [o.until, { ...LOAD[0], more: [LOAD[1]] }]);
  assert.deepEqual(m.stripped(), { [GOLD]: 15.36, [TIN]: 2.5 }, 'Sell counts with it, as with one that was typed in');
  m.clock.at += MIN;
  assert.equal(m.take({ orders: [{ ...o, until: o.until + 20 * SEC }] }), null);
  assert.equal(m.take({ orders: [{ ...o, goods: null }] }), null);
  assert.equal(m.timers().length, 1);
  assert.equal(m.take({ orders: [o, m.order(131 * MIN)] }).lines[0], 'Refinery order at ARC-L1', 'two at the same time on one page are two');
});
test('the page goes through the whole helper, with the names the lists have', async (t) => {
  const m = await start(t);
  const shown = at([...HEAD, ...RUNS, ...TABLE]);
  assert.match(m.s.orderSigns(shown), /Refinement Center/);
  const w = createOrderWitness();
  w.see(m.s.seeRefinery({ lines: shown }), m.clock.at);
  assert.equal(m.s.takeRefinery(w.see(m.s.seeRefinery({ lines: shown }), m.clock.at)).lines[0], 'Refinery order of 15.36 SCU Gold, 2.5 SCU Tin at ARC-L1');
});
test('one that the player typed in, or took away again, is left alone', async (t) => {
  const m = await start(t);
  m.api.addTimer('Refinery order of 14.4 SCU Gold at ARC-L1', 132);
  assert.equal(m.take({ orders: [m.order(130 * MIN, LOAD)] }), null);
  m.api.addTimer('Claim', 60);
  const other = m.order(HOUR);
  assert.ok(m.take({ orders: [other] }), 'a claim is no order');
  m.api.removeTimer(m.api.timers().find((x) => x.text === 'Refinery order at ARC-L1').id);
  assert.equal(m.take({ orders: [other] }), null, 'it does not come back');
});
test('a timer without goods gets them when they were read later', async (t) => {
  const m = await start(t);
  const o = m.order(HOUR);
  assert.equal(m.take({ orders: [o] }).lines[0], 'Refinery order at ARC-L1');
  assert.equal(m.stripped(), null);
  assert.equal(m.take({ orders: [{ ...o, goods: LOAD }] }).lines[0], 'Refinery order of 15.36 SCU Gold, 2.5 SCU Tin at ARC-L1');
  assert.deepEqual([m.timers().length, m.stripped()[TIN]], [1, 2.5]);
});
test('what was offered becomes an order when the terminal says so, when its time runs, or when just that is paid', async (t) => {
  const said = await start(t);
  assert.equal(said.take({ quote: quoteOf() }), null, 'a quote is no order');
  assert.deepEqual(said.take({ accepted: true }).lines.slice(0, 3), ['Refinery order of 15.36 SCU Gold, 2.5 SCU Tin at ARC-L1', 'Ready in 2 h', 'Dinyx Solventation, 4,120 aUEC']);
  said.pays(4120);
  said.clock.at += 20 * SEC;
  assert.equal(said.take({ orders: [said.order(2 * HOUR - 28 * SEC)] }), null);
  assert.deepEqual([said.timers().length, said.notes], [1, []]);

  const runs = await start(t);
  runs.take({ quote: quoteOf() }); runs.clock.at += 30 * SEC;
  assert.match(runs.take({ orders: [runs.order(2 * HOUR - 10 * SEC)] }).lines[0], /15\.36 SCU Gold/);
  const older = await start(t);
  older.take({ quote: quoteOf() });
  assert.equal(older.take({ orders: [older.order(HOUR)] }).lines[0], 'Refinery order at ARC-L1', 'that one began long before');

  const paid = await start(t);
  paid.take({ quote: quoteOf() }); paid.pays(4120);
  assert.deepEqual(paid.timers(), ['Refinery order of 15.36 SCU Gold, 2.5 SCU Tin at ARC-L1']);
  assert.deepEqual(paid.notes, ['Your refinery order is ready in 2 h. The helper tells you.']);
  const else_ = await start(t);
  else_.take({ quote: quoteOf() }); else_.take({ quote: null }); else_.pays(4120);
  assert.deepEqual(else_.timers(), [], 'another offer stood there by then');
});
test('the fee is no cargo that was bought', async (t) => {
  const m = await start(t, { settings: { shipId: 'hauler', scu: 40 } });
  m.pays(41200);
  assert.equal(m.api.cargoAboard().ask?.kind, 'bought', 'without the terminal it could have been Laranite');
  const n = await start(t, { settings: { shipId: 'hauler', scu: 40 } });
  n.take({}); n.pays(41200);
  assert.equal(n.api.cargoAboard().ask, null);
});
test('without the line to the game it is a timer without a place, and thirty timers are enough', async (t) => {
  const m = await start(t, { game: false });
  assert.equal(m.take({ orders: [m.order(HOUR, LOAD)] }).lines[0], 'Refinery order of 15.36 SCU Gold, 2.5 SCU Tin');
  for (let i = 0; i < 29; i++) m.api.addTimer(`Claim ${i}`, 60);
  assert.deepEqual(m.take({ orders: [m.order(3 * HOUR)] }), { ok: false, title: 'No timer for this order', lines: ['There are 30 timers already. Remove one first.'], unsure: [] });
});
test('a ready order goes to the ship or into the store, as the player says, and back', async (t) => {
  const m = await start(t, { settings: { shipId: 'hauler', scu: 40 } });
  m.take({ orders: [m.order(HOUR, LOAD)] });
  const [{ id }] = m.api.timers();
  m.clock.at += 2 * HOUR;
  assert.equal(m.api.orderTaken(id, 'ship'), true);
  assert.deepEqual([m.api.cargoAboard().rows.map((r) => [r.id, r.scu, r.cost]).sort(), m.timers()], [[[GOLD, 15.36, null], [TIN, 2.5, null]], []]);
  assert.equal(m.api.undoOrderTaken(), true);
  assert.deepEqual([m.api.cargoAboard().rows, m.timers().length], [[], 1]);
  assert.equal(m.api.orderTaken(id, 'store', 'ARC-L1 Wide Forest Station'), true);
  assert.deepEqual(m.api.stash().map((s) => [s.entryId, s.amount, s.place]).sort(), [[GOLD, 15.36, 'ARC-L1 Wide Forest Station'], [TIN, 2.5, 'ARC-L1 Wide Forest Station']]);
  m.api.undoOrderTaken();
  assert.deepEqual([m.api.stash(), m.timers().length, m.api.orderTaken('nobody', 'ship'), m.api.orderTaken(id, 'moon')], [[], 1, false, false]);
});
test('the Freight Manager shows that it was fetched into the store', async (t) => {
  const m = await start(t);
  const store = (goods) => m.s.takeStore({ here: true, refused: null, store: { sure: true, empty: !goods.length, left: [], goods } });
  store([{ id: GOLD, scu: 3 }]);
  m.take({ orders: [m.order(HOUR, [LOAD[0]])] });
  store([{ id: GOLD, scu: 19 }]);
  assert.equal(m.timers().length, 1, 'it still runs, so that was other gold');
  m.clock.at += 2 * HOUR; m.frames();
  store([{ id: GOLD, scu: 25 }]); assert.equal(m.timers().length, 1, 'too little');
  assert.ok(store([{ id: GOLD, scu: 41 }]).lines.includes('That is your refinery order, so its timer is gone'));
  assert.deepEqual([m.timers(), m.api.stash().map((s) => s.amount)], [[], [41]]);
});

// --- What is mined and salvaged, aboard ---
test('ore, refined ore and salvage come off the record when they are sold', async (t) => {
  for (const [id, scu, each] of [[RAW, 30, 1900], [GOLD, 12, 31000], [RMC, 20, 7600]]) {
    const m = await start(t, { settings: { shipId: 'hauler', scu: 40 } });
    m.api.addCargo(id, scu); m.api.setSettings({ stripped: { [id]: scu + 5, [TIN]: 2 } });
    m.pays(-scu * each);
    assert.deepEqual([m.api.cargoAboard().rows, m.stripped()], [[], { [id]: 5, [TIN]: 2 }], `${id}, also off the load on the page Sell`);
  }
});
test('a price seen at the counter for ore is what the sale is counted with', async (t) => {
  const m = await start(t, { settings: { shipId: 'hauler', scu: 40 } });
  m.api.addCargo(RAW, 30);
  m.s.takeKiosk([{ id: RAW, name: 'GOLD (ORE)', side: 'sell', price: 2700, scu: null, status: null, about: false, sizes: null }], { began: m.clock.at, lines: [] });
  assert.equal(m.api.seen().visits[0].own.id, 301);
  m.pays(-20 * 2700);
  assert.deepEqual(m.api.cargoAboard().rows.map((r) => [r.id, r.scu]), [[RAW, 10]]);
});

// ---- the log of orders
test('every order goes into the log, with what the terminal said of it', async (t) => {
  const m = await start(t);
  m.take({ quote: quoteOf() }); m.take({ accepted: true });
  const [row] = m.api.orderLog().rows;
  assert.deepEqual([row.goods.map((g) => [g.name, g.scu]), row.cost, row.time, row.method, row.place, row.scu], [[['Gold', 15.36], ['Tin', 2.5]], 4120, 2 * HOUR, 'Dinyx Solventation', 'ARC-L1', 17.86]);
  assert.equal(m.take({ orders: [m.order(2 * HOUR)] }), null); assert.equal(m.api.orderLog().times, 1, 'the same one, looked at again');
  const log = m.api.orderLog(); assert.equal(Math.round(log.fee), Math.round(4120 / 17.86)); assert.deepEqual([log.places[0].name, log.methods[0].name], ['ARC-L1', 'Dinyx Solventation']);
  assert.deepEqual(m.api.refineryFee('ARC-L1', 'Cormack').method, null, 'another method there is a hint only'); assert.equal(m.api.refineryFee('ARC-L1', 'Dinyx Solventation').times, 1); assert.equal(m.api.refineryFee('CRU-L1'), null);
});
test('one that ran already is noted without what nobody saw, and its goods come when they are read', async (t) => {
  const m = await start(t); const o = m.order(HOUR);
  m.take({ orders: [o] }); assert.deepEqual(m.api.orderLog().rows.map((r) => [r.goods, r.cost, r.time, r.worth]), [[[], null, null, null]]);
  m.take({ orders: [{ ...o, goods: LOAD }] }); assert.equal(m.api.orderLog().rows[0].scu, 17.86);
});
test('a timer that was taken away while it ran was no order, and comes back with its line. One that was fetched stays', async (t) => {
  const m = await start(t); m.take({ orders: [m.order(HOUR, LOAD)] }); const [timer] = m.api.timers();
  m.api.removeTimer(timer.id); assert.equal(m.api.orderLog().times, 0); m.api.restoreTimer(timer); assert.equal(m.api.orderLog().times, 1);
  m.clock.at += 2 * HOUR; assert.ok(m.api.orderTaken(timer.id, 'ship')); assert.equal(m.api.orderLog().times, 1);
});
test('what they typed in counts too, and a line or the whole log can go and come back', async (t) => {
  const m = await start(t); const [timer] = m.api.addTimer('Refinery order of 10 SCU Gold at ARC-L1', 90, false, { id: GOLD, scu: 10 });
  m.api.noteOrder(timer.id, { method: 'Cormack' }); m.api.noteOrder('nothing'); m.api.noteOrder(timer.id);
  assert.deepEqual(m.api.orderLog().rows.map((r) => [r.scu, r.method, r.place, r.cost, r.time]), [[10, 'Cormack', 'ARC-L1', null, 90 * MIN]]);
  const gone = m.api.removeOrders([timer.id]); assert.equal(m.api.orderLog().times, 0); m.api.restoreOrders(gone); m.api.restoreOrders(gone); assert.equal(m.api.orderLog().times, 1);
  assert.equal(m.api.removeOrders().length, 1); assert.deepEqual([m.api.orderLog().rows, m.api.orderLog().left, m.api.orderLog().since], [[], null, null]);
  for (const x of [null, 'x', [null, {}, { key: 'a' }, { key: 'a', at: 'x' }]]) m.api.restoreOrders(x); assert.equal(m.api.orderLog().times, 0);
});
