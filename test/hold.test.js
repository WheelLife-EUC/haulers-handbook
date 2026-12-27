'use strict';
// What is aboard the ship: worked out from the money, the counter and the run in hand. The test says what comes over the line and what the mouse rested on.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let inside = null; // what the parts of the service share, of the one made last
const you = require.resolve('../src/api/you'); const part = require(you);
require.cache[you].exports = (ctx) => { inside = ctx; return part(ctx); };
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const H = require('../src/data/hold');
const { autoLoad } = require('../src/data/trade');
const { world, mission } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const temp = require('./temp.cjs');

const SEC = 1000;
const MIN = 60 * SEC;
const HAUL = '2598694a-6283-4800-bd13-a921dba84526';
const RUN = 'commodity|agricium:75:12';
const [AGRICIUM, GOLD, TIN] = ['commodity|agricium', 'commodity|gold', 'commodity|tin'];
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from(text), open: async (sealed) => ({ text: sealed.toString(), stale: false }) };
const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const PLACE = { shop: at('Stanton', 'Hurston', "Samson & Son's"), hurston: at('Stanton', 'Hurston'), area18: at('Stanton', 'ArcCorp', 'Area18'), space: at('Stanton') };
const job = (more = {}) => ({ revision: 7, details: { id: HAUL, title: 'Small haul', from: 'Covalex', step: null, done: 0, total: 2, endsAt: null, ...more } });

async function setup(t, { book, dir = temp(), clock = { now: NOW }, settings = {}, game = true } = {}) {
  const data = world();
  data.wikiMissions.push(mission(HAUL, 'Small haul', { giver: 'Covalex', faction: 'Covalex', type: 'Hauling', rewardMax: 50000 }));
  data.wikiVehicles.push(...[['u-cutlass', 'Cutlass Black', 'drak-cutlass-black', 46], ['u-titan', 'Avenger Titan', 'aegs-avenger-titan', 8]].map(([uuid, name, slug, cargo]) => ({ uuid, name, slug, maker: 'Drake', cargo, role: 'Medium Freight', shield: 2000, health: 800, status: 'flight-ready' })));
  const agricium = data.uexCommodities.find((c) => c.name === 'Agricium');
  for (const [id, name, buy, sell] of [[901, 'Gold', 5000, 6000], [902, 'Tin', 300, 400]]) {
    if (!data.uexCommodities.some((c) => c.name === name)) data.uexCommodities.push({ ...agricium, id, name, code: name.toUpperCase() });
    const { id: own } = data.uexCommodities.find((c) => c.name === name);
    data.uexCommodityPrices.push({ id_commodity: own, id_terminal: 75, price_buy: buy, price_sell: 0, scu_buy: 900, status_buy: 3, date_modified: Math.floor(NOW / 1000), commodity_name: name }, { id_commodity: own, id_terminal: 12, price_buy: 0, price_sell: sell, scu_sell: 900, status_sell: 2, date_modified: Math.floor(NOW / 1000), commodity_name: name });
  }
  const cache = createStore(path.join(dir, 'cache'));
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  if (book) fs.writeFileSync(path.join(dir, 'book.json'), typeof book === 'string' ? book : JSON.stringify(book));
  const line = { state: 'off' };
  const say = (state) => { if (state !== line.state) { line.state = state; line.given.onState(state); } };
  const dial = (given) => { line.given = given; return { start: () => say('calling'), retry() {}, hurry() {}, stop: () => say('off'), state: () => line.state }; };
  const s = createService({ dir, now: () => clock.now, net: {}, lock: LOCK, dial });
  t.after(() => s.game.stop());
  const ticks = [];
  s.on('ticked', (x) => ticks.push(...x));
  if (game) await s.api.gameKey('made-up comet lantern');
  s.api.setSettings({ game, shipId: 'u-cutlass', scu: 46, ...settings });
  if (game) { await s.game.start(); say('open'); }
  let sequence = 0;
  const now = { money: 1000000, place: PLACE.shop, job: null, fly: null, happens: [] };
  /** `fly`: null on foot, else { landed, ship }. */
  function frame() {
    const { fly, place, happens, money, job: j } = now;
    line.given.onFrame({
      header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' },
      actor: { named: true, motion: fly ? 'seat' : 'foot', role: fly ? 'pilot' : '', money, crime: 0, food: 0.8, water: 0.8, place, job: j },
      vehicle: fly && { name: fly.ship ?? 'Cutlass Black', model: { 'Avenger Titan': 'AEGS_Avenger_Titan' }[fly.ship] ?? 'DRAK_Cutlass_Black', type: 'ship', landed: fly.landed, fuel: 0.9, jumpFuel: 0.9, travel: null }, events: happens,
    });
    now.happens = [];
  }
  function play(more = {}, ms = 8 * SEC) { Object.assign(now, more); for (let i = 0; i < ms; i += 500) { clock.now += 500; frame(); } }
  /** The money changes by this much. */
  const pays = (sum, more = {}) => play({ ...more, money: now.money - sum });
  /** The mouse rests on the card of these goods at the kiosk, and the price in it is read like this. */
  const look = (id, price, { own = true } = {}) => s.lookedAt({ id, score: 1, box: { x: 100, y: 100, w: 500, h: 160, own } }, [{ text: 'SOMETHING', x: 120, y: 110, w: 100, h: 20 }, ...(price ? [{ text: price, x: 450, y: 150, w: 110, h: 16 }] : []), { text: '9,000/SCU', x: 450, y: 400, w: 110, h: 16 }]);
  const held = () => s.api.cargoAboard().rows.map((r) => [r.id, r.scu, r.cost]);
  if (game) play();
  return { dir, s, a: s.api, clock, play, pays, look, held, ticks, say, now, wait: (ms) => { clock.now += ms; }, ask: () => s.api.cargoAboard().ask, saved: () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')) };
}
const follow = (a, scu = 30) => a.follow({ kind: 'run', id: RUN, amounts: { [AGRICIUM]: scu } });
const kind = (a) => a.followed()?.step.kind ?? null;
const step = (a, is) => a.followed().steps.find((x) => x.kind === is);

// --- The numbers ---
test('the price on a card is read through the usual mistakes of the text reader, or not at all', () => {
  const box = { x: 0, y: 0, w: 100, h: 100 };
  const read = (...texts) => H.priceIn(texts.map((text) => ({ text, x: 10, y: 10, w: 50, h: 10 })), box);
  for (const [text, price] of [['Ä27 , OOO/SCU', 27000], ['Ä5, OOO/SCU', 5000], ['n 60, OOO/SCU', 60000], ['SOO/SCU', 500], ['¤5,000/SCU', 5000], ['1,2S0,000 / SCU', 1250000], ['831 SCU', null], ['¤2.5K/SCU', null], ['¤27,00/SCU', null], ['/SCU', null], ['¤2x,000/SCU', null]]) assert.equal(read(text), price, text);
  assert.equal(read('¤5,000/SCU', '¤6,000/SCU'), null, 'two of them say nothing');
  assert.equal(H.priceIn([{ text: '¤5,000/SCU', x: 200, y: 10, w: 50, h: 10 }], box), null, 'another card');
  assert.deepEqual([H.sane(5000, 5200), H.sane(50000, 5200), H.sane(5000, null), H.sane(null, 5200)], [5000, null, 5000, null]);
});
test('a sum is an amount only when it comes out even, with what the station takes for loading or without', () => {
  const fee = autoLoad(34).fee;
  assert.deepEqual([H.evenly(170000, 5000), H.evenly(170015, 5000), H.evenly(172000, 5000), H.evenly(170000 + fee, 5000), H.evenly(170000 + fee, 5000, { loads: true }), H.evenly(200, 5000), H.evenly(0, 5000), H.evenly(5000, 0)], [34, 34, null, null, 34, null, null, null]);
  assert.equal(H.evenly(3017, 100), null, 'cheap goods come out near something every time, so there it has to fit');
});
test('the same goods in one ship are one line, and what is taken off brings its share of the cost along', () => {
  const x = { id: GOLD, scu: 10, cost: 50000, shipId: 'a', from: null, at: 1, by: 'money' };
  let list = H.add(H.add([], x), { ...x, scu: 20, cost: 130000, at: 5 });
  assert.deepEqual(list.map((y) => [y.scu, y.cost, y.at]), [[30, 180000, 5]]);
  const { list: left, took } = H.off(list, { id: GOLD, scu: 10, shipId: 'a' });
  assert.deepEqual([left[0].scu, left[0].cost, took.scu, took.cost], [20, 120000, 10, 60000]);
  assert.deepEqual(H.add(left, took)[0].cost, 180000);
  assert.deepEqual([H.off(left, { id: GOLD, scu: 99, shipId: 'a' }).list, H.off(left, { id: GOLD, scu: 1, shipId: 'b' }).took], [[], null]);
  list = H.add(list, { ...x, cost: null });
  assert.equal(list[0].cost, null, 'half known is not known');
});
test('a sale is matched with what is aboard: all of it, a part, or everything at once', () => {
  const [gold, tin] = [{ id: GOLD, scu: 30, price: 6000, read: false }, { id: TIN, scu: 40, price: 400, read: false }];
  const of = (got, ...lines) => { const x = H.soldFor(got, lines); return x && [x.sure, ...x.goods.map((g) => [g.id, g.scu])]; };
  assert.deepEqual(of(180000, gold, tin), [false, [GOLD, 30]], 'with the tin it would be nearly the same');
  assert.deepEqual(of(174000, gold), [true, [GOLD, 30]]);
  assert.deepEqual(of(60000, gold), [true, [GOLD, 10]]);
  assert.deepEqual(of(63000, gold), null, 'ten and a half');
  assert.deepEqual(of(61000, { ...gold, price: 6100, read: true }, tin), [true, [GOLD, 10]]);
  assert.equal(of(900000, gold, tin), null);
});

// --- Bought ---
test('bought without a run: the money, and the card the mouse rested on', async (t) => {
  const { a, pays, look, held, ask, s, dir } = await setup(t);
  look(GOLD, 'Ä5, OOO/SCU'); pays(170000);
  assert.deepEqual([held(), ask()], [[[GOLD, 34, 170000]], null]);
  const [row] = a.cargoAboard().rows;
  assert.deepEqual([row.name, row.from.place, row.ship.name, row.mine, row.by], ['Gold', "Samson & Son's, Hurston", 'Cutlass Black', true, 'money']);
  const { best } = a.cargoAboard();
  assert.deepEqual([best.short, best.pay, best.updatedAt], ['Area 18', 204000, Math.floor(NOW / 1000) * 1000]);
  look(GOLD, '¤5,000/SCU'); pays(25000);
  assert.deepEqual(held(), [[GOLD, 39, 195000]], 'more of it goes onto the same line');
  s.game.stop();
  assert.deepEqual((await setup(t, { dir, game: false })).held(), [[GOLD, 39, 195000]], 'and is there at the next start');
});
test('and so it is from the kiosk as the text reader sees it, through the real watch', async (t) => {
  const { s, pays, held } = await setup(t); const { createWatch } = require('../src/hover/watch');
  const lines = [['SHOP INVENTORY', 1704, 268, 176, 17], ['LOCAL MARKET VALUE', 1906, 321, 227, 18], ['TIN', 1796, 406, 45, 19], ['o SCU', 2150, 405, 64, 19], ['OUT OF STOCK', 1796, 437, 123, 13], ['Ä3OO/SCU', 2098, 438, 117, 16], ['AVAILABLE CARGO SIZE cscuj', 1984, 476, 237, 15],
    ['GOLD', 1794, 580, 60, 19], ['100 SCU', 2123, 580, 88, 19], ['INVENTORY', 1867, 610, 91, 15], ['Ä5, OOO/SCU', 2106, 613, 106, 15], ['AVAILABLE CARGO SIZE cscU)', 1982, 651, 237, 15]].map(([text, x, y, w, h]) => ({ text, x, y, w, h }));
  const watch = createWatch({ service: s, panel: { show: async () => {}, hide() {} }, now: () => 42 });
  await watch.read({ why: 'rest', ms: 1, cursor: { x: 1820, y: 640 }, lines });
  pays(170000);
  assert.deepEqual(held(), [[GOLD, 34, 170000]]);
});
test('what the loading costs, fuel, a drink and gear are no cargo', async (t) => {
  const { pays, look, held, ask } = await setup(t);
  look(GOLD, '¤5,000/SCU'); pays(170000); pays(autoLoad(34).fee); pays(autoLoad(34, [1]).fee); pays(2300); pays(12); pays(17400);
  assert.deepEqual([held(), ask()], [[[GOLD, 34, 170000]], null]);
});
test('the price that was read decides which goods it was, also when another card was looked at', async (t) => {
  const { pays, look, held } = await setup(t);
  look(TIN, '¤300/SCU'); look(GOLD, '¤5,100/SCU'); look(GOLD, null); pays(5100 * 7);
  assert.deepEqual(held(), [[GOLD, 7, 35700]]);
});
test('a price that was misread or is on no card counts for nothing, and then the reports have to fit', async (t) => {
  const { pays, look, held, ask } = await setup(t);
  look(GOLD, '¤55,000/SCU'); pays(110000);
  assert.deepEqual(held(), [[GOLD, 22, 110000]], '22 SCU by the reported price, not two');
  look(TIN, null, { own: false }); pays(3000);
  assert.deepEqual([held().length, ask()], [1, null], 'only its name, and a small sum');
});
test('nobody knows what it was: one question, with the likeliest goods', async (t) => {
  const { a, pays, look, held, ask, wait, play } = await setup(t);
  pays(200000);
  assert.deepEqual([held(), ask().kind, ask().sum, ask().from.short, ask().goods.map((g) => [g.name, g.scu])], [[], 'bought', 200000, "Samson & Son's", [['Gold', 40], ['Agricium', 25]]], '667 SCU of tin do not go into a Cutlass');
  pays(30000);
  assert.equal(ask().sum, 200000, 'the larger one stays');
  assert.deepEqual([a.setCargoAnswer(AGRICIUM).ask, held()], [null, [[AGRICIUM, 25, 200000]]]);
  a.undoCargo();
  assert.deepEqual([held(), ask().sum], [[], 200000]);
  a.setCargoAnswer(null);
  assert.deepEqual([held(), ask()], [[], null], 'something else');
  look(GOLD, null); pays(202000);
  assert.deepEqual([held(), ask().goods[0].id], [[], GOLD], 'what they looked at first');
  wait(25 * 60 * MIN); play();
  assert.equal(ask(), null, 'gone after a day');
});
test('elsewhere, or with the switch off, money is only money', async (t) => {
  const { a, pays, look, held, ask, play } = await setup(t);
  look(GOLD, '¤5,000/SCU'); play({ place: PLACE.space }); pays(170000);
  look(GOLD, '¤5,000/SCU'); play({ place: PLACE.area18 }); pays(170000);
  a.setSettings({ cargoLog: false }); play({ place: PLACE.shop }); look(GOLD, '¤5,000/SCU'); pays(170000); pays(200000);
  assert.deepEqual([held(), ask()], [[], null]);
});
test('at an outpost the game may name only the planet', async (t) => {
  const { a, pays, look, held, play } = await setup(t);
  play({ place: PLACE.hurston }); look(GOLD, '¤5,000/SCU'); pays(50000);
  assert.deepEqual([held(), a.cargoAboard().rows[0].from.short], [[[GOLD, 10, 50000]], "Samson & Son's"]);
});
test('the first amount of a session and what comes after a 0 were neither paid nor earned', async (t) => {
  const { say, look, play, held, ask } = await setup(t);
  say('calling'); say('open'); look(GOLD, '¤5,000/SCU'); play({ money: 830000 });
  assert.deepEqual([held(), ask()], [[], null]);
});

// --- A run ---
test('a followed run: the money ticks the purchase, and that is aboard. Undo takes both back', async (t) => {
  const { a, pays, held, look } = await setup(t);
  follow(a); look(AGRICIUM, '¤8,000/SCU'); pays(240000);
  assert.deepEqual([held(), step(a, 'buy').done], [[[AGRICIUM, 30, 240000]], true], 'once, not twice');
  a.stepDone({ undo: true });
  assert.deepEqual([held(), step(a, 'buy').done], [[], false]);
});
test('ticked by hand it is the planned amount, and the money that is told afterwards is the same thing', async (t) => {
  const { a, pays, held, ask, look } = await setup(t);
  follow(a); const buy = step(a, 'buy').n;
  a.stepDone({ n: buy });
  assert.deepEqual(held(), [[AGRICIUM, 30, 240000]]);
  look(AGRICIUM, '¤8,000/SCU'); pays(240000);
  assert.deepEqual([held(), ask()], [[[AGRICIUM, 30, 240000]], null]);
  a.stepDone({ n: buy, on: false });
  assert.deepEqual(held(), [], 'opened again');
});
test('and the money that was told before the tick by hand is the same thing too', async (t) => {
  const { a, pays, held, look } = await setup(t);
  look(AGRICIUM, '¤8,000/SCU'); pays(240000); follow(a);
  a.stepDone({ n: step(a, 'buy').n });
  assert.deepEqual(held(), [[AGRICIUM, 30, 240000]]);
});
test('a shop with less than planned, the rest bought later, and the amount put right by hand', async (t) => {
  const { a, pays, held } = await setup(t);
  follow(a); pays(80000);
  assert.deepEqual(held(), [[AGRICIUM, 10, 80000]]);
  pays(40000);
  assert.deepEqual(held(), [[AGRICIUM, 15, 120000]]);
  follow(a, 14);
  assert.deepEqual(held(), [[AGRICIUM, 14, 120000]], 'they paid that all the same');
  follow(a, 15); a.stepDone({ undo: true });
  assert.deepEqual(held(), [[AGRICIUM, 15, 120000]], 'what is started anew has nothing to undo');
});
test('the run is sold: the money ticks it, and the ship is empty', async (t) => {
  const { a, pays, held, play } = await setup(t);
  follow(a); pays(240000);
  play({ place: PLACE.area18, fly: { landed: true } }); play({ fly: null });
  assert.equal(kind(a), 'sell');
  pays(-114000);
  assert.deepEqual(held(), [[AGRICIUM, 18, 144000]], 'a part of it');
  pays(-171000);
  assert.deepEqual([held(), a.followed()], [[], null]);
  a.stepDone({ undo: true });
  assert.deepEqual([held(), kind(a)], [[[AGRICIUM, 18, 144000]], 'sell']);
});
test('whoever only flew past the shop has bought nothing', async (t) => {
  const { a, held, play } = await setup(t);
  follow(a); play({ place: PLACE.area18, fly: { landed: true } });
  assert.deepEqual([kind(a), held()], ['sell', []]);
});

// --- Loaded ---
test('the ship takes off with it: then it is loaded. Taken back it stays open', async (t) => {
  const { a, pays, play, ticks } = await setup(t);
  play({ fly: { landed: true } }); play({ fly: null });
  follow(a); pays(240000);
  assert.equal(kind(a), 'load');
  const { title } = a.followed().step;
  ticks.length = 0;
  play({ fly: { landed: true } });
  assert.equal(kind(a), 'load', 'on the ground nobody knows');
  play({ fly: { landed: false } });
  assert.notEqual(kind(a), 'load');
  assert.deepEqual(ticks.map((x) => x.title), [title]);
  a.stepDone({ undo: true });
  play(); play({ fly: { landed: null } }); play({ fly: { landed: false } });
  assert.equal(kind(a), 'load');
});
test('another ship, or one that took off somewhere else, has not loaded it', async (t) => {
  const { a, pays, play } = await setup(t);
  play({ fly: { landed: true } }); play({ fly: null });
  follow(a); pays(240000);
  play({ fly: { landed: true, ship: 'Avenger Titan' } }); play({ fly: { landed: false, ship: 'Avenger Titan' } });
  assert.equal(kind(a), 'load');
  play({ place: PLACE.space, fly: { landed: true } }); play({ fly: { landed: false } });
  assert.equal(kind(a), 'load');
});

// --- Sold ---
test('sold without a run: by the reports all of it, or a part that comes out even', async (t) => {
  const { a, pays, held, play, look } = await setup(t);
  a.setSettings({ selling: `${GOLD}:30` });
  look(GOLD, '¤5,000/SCU'); pays(150000); play({ place: PLACE.area18 });
  pays(-60000);
  assert.deepEqual(held(), [[GOLD, 20, 100000]]);
  assert.equal(a.settings().selling, `${GOLD}:20`, 'the list of what they want to sell follows');
  look(GOLD, '¤6,100/SCU'); pays(-30500);
  assert.deepEqual(held(), [[GOLD, 15, 75000]]);
  pays(-88000);
  assert.deepEqual([held(), a.cargoAboard().best], [[], null]);
});
test('the pay of a job at the counter is no sale. If it could be one, they are asked', async (t) => {
  const { a, pays, held, ask, play, look, wait } = await setup(t);
  look(GOLD, '¤5,000/SCU'); pays(150000); play({ place: PLACE.area18, job: job() });
  pays(-50000);
  assert.deepEqual([held(), ask()], [[[GOLD, 30, 150000]], null]);
  play({ job: null }); pays(-180000);
  assert.deepEqual([held(), ask().kind, ask().goods.map((g) => g.scu)], [[[GOLD, 30, 150000]], 'sold', [30]], 'the job has only just ended');
  a.setCargoAnswer(GOLD);
  assert.deepEqual([held(), ask()], [[], null]);
  a.undoCargo(); a.setCargoAnswer(null); wait(2 * MIN); play(); pays(-180000);
  assert.deepEqual(held(), []);
});

// --- Other ships, and a death ---
test('cargo stays with the ship it was in', async (t) => {
  const { a, pays, play, look, ask } = await setup(t);
  play({ fly: { landed: true } }); play({ fly: null }); look(GOLD, '¤5,000/SCU'); pays(150000);
  play({ place: PLACE.area18, fly: { landed: true, ship: 'Avenger Titan' } }); play({ fly: null });
  assert.deepEqual(a.cargoAboard().rows.map((r) => [r.scu, r.ship.name, r.mine]), [[30, 'Cutlass Black', false]]);
  assert.equal(a.cargoAboard().best, null);
  pays(-180000);
  assert.deepEqual([a.cargoAboard().rows[0].scu, ask()], [30, null]);
});
test('whoever dies at the controls of the loaded ship is asked once whether the cargo is gone', async (t) => {
  const { a, pays, play, look, held, ask } = await setup(t);
  look(GOLD, '¤5,000/SCU'); pays(150000); play({ happens: ['dead'] });
  assert.equal(ask(), null, 'on foot it says nothing about the ship');
  play({ fly: { landed: false }, place: PLACE.space }); play({ happens: ['dead'], fly: null });
  assert.deepEqual([ask().kind, ask().ship.name, held().length], ['gone', 'Cutlass Black', 1]);
  a.setCargoAnswer(null); play();
  assert.deepEqual([ask(), held().length], [null, 1]);
  play({ fly: { landed: false } }); play({ happens: ['dead'], fly: null });
  a.setCargoAnswer(true);
  assert.deepEqual(held(), []);
  a.undoCargo();
  assert.equal(held().length, 1);
});

// --- By hand, for the other parts, and what is saved ---
test('written down, put right and taken off by hand, without any line to the game', async (t) => {
  const { a, held } = await setup(t, { game: false });
  assert.throws(() => a.addCargo('Goold', 3), /No cargo has that name/); assert.throws(() => a.addCargo('', 3), /What is it/); assert.throws(() => a.addCargo('gold', 0), /How much/); assert.throws(() => a.addCargo('gold', 1e9), /too much/);
  const [{ key }] = a.addCargo('gold', 12).rows;
  assert.deepEqual(held(), [[GOLD, 12, null]]);
  a.setCargo(key, 9); assert.deepEqual(held(), [[GOLD, 9, null]]);
  a.undoCargo(); assert.deepEqual(held(), [[GOLD, 12, null]]);
  a.removeCargo(key); assert.deepEqual(held(), []);
  a.undoCargo(); a.undoCargo(); assert.deepEqual(held(), [[GOLD, 12, null]]);
  follow(a); a.stepDone({ n: step(a, 'buy').n });
  assert.deepEqual(held().map(([id, scu]) => [id, scu]).sort(), [[AGRICIUM, 30], [GOLD, 12]]);
});
const ONE = { id: GOLD, scu: 34, cost: 170000, shipId: 'u-cutlass', from: { place: "Samson & Son's, Hurston", system: 'Stanton' }, at: NOW - MIN, by: 'money' };
const Q = { kind: 'bought', sum: 204000, from: ONE.from, goods: [{ id: GOLD, scu: 41 }], shipId: 'u-cutlass', at: NOW - MIN };
test('a damaged notebook keeps the lines that make sense', async (t) => {
  const { held, ask, a } = await setup(t, { game: false, book: { hold: [ONE, null, 7, { ...ONE, scu: -3 }, { ...ONE, id: 5 }, { ...ONE, id: TIN, cost: 'x', from: 'there', shipId: null }, { ...ONE, at: 'never' }], holdAsk: { kind: 'what', at: NOW } } });
  assert.deepEqual([held(), ask()], [[[GOLD, 34, 170000], [TIN, 34, null]], null]);
  assert.match(a.home().trouble ?? '', /could not be read/);
  assert.deepEqual((await setup(t, { game: false, book: { hold: 'x', holdAsk: 3 } })).held(), []);
  assert.deepEqual((await setup(t, { game: false, book: { hold: [{ ...ONE, id: 'commodity|gone' }] } })).a.cargoAboard().rows.map((r) => r.name), ['Gone']);
});
test('it goes with what the game told, also out of damaged and deleted copies', async (t) => {
  const { dir, a } = await setup(t, { game: false, book: { hold: [ONE], holdAsk: Q, notes: 'mine alone' } });
  const text = JSON.stringify({ notes: 'mine alone', holdAsk: Q, hold: [ONE] }, null, 1);
  fs.writeFileSync(path.join(dir, 'book-damaged-1796000000001.json'), text.slice(0, -30)); fs.writeFileSync(path.join(dir, 'book-damaged-1796000000002.json'), text.slice(0, text.indexOf('"scu"') + 9));
  const row = () => a.saved().find((r) => r.kind === 'told');
  assert.deepEqual(row().what, ['ship', 'cargo'].filter((x) => row().what.includes(x))); assert.ok(row().what.includes('cargo'));
  await a.forget('told');
  assert.deepEqual([a.cargoAboard().rows, a.cargoAboard().ask, row().what], [[], null, []]);
  for (const f of ['book.json', 'book-damaged-1796000000001.json', 'book-damaged-1796000000002.json']) { const is = fs.readFileSync(path.join(dir, f), 'utf8'); assert.doesNotMatch(is, /204000|170000|Samson|commodity\|gold/, f); assert.match(is, /mine alone/, f); }
});
test('what another part moves in or out, never more than is there', async (t) => {
  const { held, s } = await setup(t, { game: false }); const ctx = inside; let news = 0; s.on('book', () => news++);
  assert.equal(ctx.hold.put({ id: GOLD, scu: 8, cost: 40000, from: { place: 'Area 18, ArcCorp', system: 'Stanton' }, by: 'store' }), 8);
  assert.deepEqual([ctx.hold.take({ id: GOLD, scu: 5, by: 'store' }), held(), news], [5, [[GOLD, 3, 15000]], 2]);
  assert.deepEqual([ctx.hold.take({ id: GOLD, scu: 5 }), ctx.hold.take({ id: GOLD, scu: 5 }), ctx.hold.put({ id: 'commodity|gone', scu: 5 }), ctx.hold.list()], [3, 0, 0, []]);
});
