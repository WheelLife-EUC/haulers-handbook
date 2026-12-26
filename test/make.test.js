'use strict';
// Make it or buy it, and how to get a thing at all. The offers are made up: iron comes in boxes of 1 and 2 SCU, a gem is sold nowhere.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeOrBuy, howToGet, asGood } = require('../src/data/blueprints');
const rule = require('../src/data/worth');
const { createService } = require('../src/service');
const { shipyard, looked, plain, TUNG } = require('./yard.cjs');

const NOW = Date.UTC(2026, 11, 23);
const WAYS = { Here: { seconds: 0, jumps: 0 }, Gate: { seconds: 240, jumps: 0 } };
const pick = (offers, o) => rule.pick(offers, { now: NOW, flight: (p) => WAYS[p.place] ?? null, ...o });
const offer = (price, days = 1, more = {}) => ({ price, place: 'Here', shop: 'TDD', system: 'Stanton', updatedAt: NOW - days * rule.DAY, old: days > 60, stock: null, stockCode: null, ...more });

const goods = [
  { id: 'iron', name: 'Iron', buy: [offer(8000, 1, { boxes: [1, 2] })] }, { id: 'gold', name: 'Gold', buy: [offer(3000, 2, { boxes: [1] })] }, { id: 'gem', name: 'Gem', buy: [] },
];
const METAL = [{ name: 'Iron', scu: 0.36, count: null }, { name: 'Gold', scu: 0.02, count: null }];
const GEMS = [{ name: 'Iron', scu: 0.36, count: null }, { name: 'Gem', scu: null, count: 7 }];
const thing = (price, days) => ({ id: 'out', name: 'Out', buy: price ? [offer(price, days, { shop: 'Gunshop' })] : [] });
const go = (ingredients, price, more = {}) => makeOrBuy({ ingredients }, { thing: thing(price, more.days), pick, entryOf: (name) => goods.find((g) => g.name === name) ?? null, given: true, ...more });

test('the ten answers of makeOrBuy', () => {
  const at = (...args) => go(...args).answer;
  assert.equal(at(METAL, 20000), 'make', 'every material is sold, and making is cheaper');
  assert.equal(at(METAL, 15999), 'buy', 'saving less than five minutes of flight are worth');
  assert.equal(at(GEMS, 15461), 'part', 'a shop has it, but not everything it is made of');
  assert.equal(at(METAL, 0), 'only', 'no shop has it');
  assert.equal(at(METAL, 20000, { given: false }), 'nojob');
  assert.equal(at(METAL, 0, { given: false }), 'get');
  assert.equal(at(METAL, 20000, { given: false, owned: true }), 'make', 'the blueprint is there, so no job is needed');
  assert.equal(at(METAL, 20000, { owned: true, stash: [{ entryId: 'iron', amount: 1 }, { entryId: 'gold', amount: 0.02 }] }), 'now');
  assert.equal(at(METAL, 20000, { stash: [{ entryId: 'iron', amount: 1 }, { entryId: 'gold', amount: 0.02 }] }), 'make', 'without the blueprint nothing can be made at once');
  assert.equal(at(METAL, 20000, { better: { name: 'Hemera' } }), 'better', 'My ship names something for the same slot');
  const same = { better: { name: 'Hemera' } };
  assert.deepEqual([at(METAL, 15999, same), at(METAL, 0, { given: false, ...same }), at(METAL, 15999, { fitted: true }), at(METAL, 15999, { fitted: true, ...same }), at(METAL, 15999, { fitted: () => true }), at(METAL, 15999, { fitted: () => false })], ['better', 'better', 'fitted', 'better', 'fitted', at(METAL, 15999, {})], 'no shop and no job goes before what the own ship says');
  assert.equal(at(METAL, 20000, { machine: 100000 }), 'machine', 'what is saved does not pay for the fabricator');
});
test('the fabricator counts until it is ticked', () => {
  const at = (price, more) => go(METAL, price, { machine: 100000, ...more }).answer;
  assert.deepEqual([at(115999), at(116000), at(116000, { machine: 0 })], ['machine', 'make', 'make'], '11,000 for the materials, 100,000 for the machine, and 5,000 to be worth it');
  assert.equal(go(GEMS, 15461, { machine: 100000 }).answer, 'machine');
  assert.equal(at(116000, { machine: null }), 'machine', 'nobody knows what one costs');
  const home = { owned: true, stash: [{ entryId: 'iron', amount: 1 }, { entryId: 'gold', amount: 1 }] };
  assert.deepEqual([at(20000, home), at(20000, { ...home, machine: 0 })], ['machine', 'now']);
  assert.deepEqual([at(15000), at(0), at(0, { given: false }), at(20000, { given: false }), at(20000, { better: { name: 'Hemera' } })], ['buy', 'only', 'get', 'nojob', 'better'], 'it changes nothing about the others');
  assert.equal(go(METAL, 20000, { machine: 100000 }).saves, 9000, 'and nothing about what one saves');
});
test('materials are bought in whole boxes, at one shop each', () => {
  const x = go(METAL, 20000);
  assert.deepEqual([x.make, x.saves, x.upTo], [11000, 9000, null]);
  assert.deepEqual(x.buy.map((b) => [b.name, b.entryId, b.scu, b.count, b.load, b.cost, b.offer.place]), [['Iron', 'iron', 0.36, null, 1, 8000, 'Here'], ['Gold', 'gold', 0.02, null, 1, 3000, 'Here']], 'and each says which thing of the lists it is');
  assert.equal(x.shop.price, 20000);
  assert.equal(x.old, NOW - 2 * rule.DAY, 'the oldest price in it');
});
test('no saving is named with a price missing, only how much it can be at most', () => {
  const x = go(GEMS, 15461);
  assert.deepEqual([x.make, x.saves, x.upTo], [8000, null, 7461]);
  assert.deepEqual(x.missing, [{ name: 'Gem', scu: null, count: 7, entryId: 'gem' }]);
  const none = go(METAL, 0);
  assert.deepEqual([none.shop, none.saves, none.upTo], [null, null, null]);
});
test('copies of a job for other places are one job', async () => {
  const { api } = await looked();
  assert.deepEqual(api.howToGet('p-Huracan').blueprint, { uuid: 'bp-Huracan', jobs: 2 });
  assert.equal(api.blueprints({ q: 'huracan' }).rows[0].missionCount, 2, 'the same number as in the list');
});
test('a material in the stash counts only when all of it is there', () => {
  const x = go(METAL, 20000, { stash: [{ entryId: 'iron', amount: 1 }] });
  assert.deepEqual([x.make, x.saves, x.own.map((o) => o.name)], [3000, 17000, ['Iron']]);
  const half = go(METAL, 20000, { stash: [{ entryId: 'iron', amount: 0.3 }] });
  assert.deepEqual([half.make, half.own], [11000, []], 'the rest of it comes in a whole box anyway');
  const two = go(METAL, 20000, { stash: [{ entryId: 'iron', amount: 0.3 }, { entryId: 'iron', amount: 0.1 }] });
  assert.deepEqual(two.own.map((o) => o.name), ['Iron'], 'two heaps that are enough together');
  const gems = go(GEMS, 15461, { stash: [{ entryId: 'gem', amount: 6 }] });
  assert.deepEqual(gems.missing.map((x) => x.name), ['Gem'], 'six of seven gems are not enough');
});
test('a price nobody confirmed for two months is no price', () => {
  assert.equal(go(METAL, 20000, { days: 90 }).answer, 'only', 'the shop is only known from an old report');
  const stale = [{ id: 'iron', name: 'Iron', buy: [offer(8000, 90, { boxes: [1] })] }];
  assert.deepEqual(makeOrBuy({ ingredients: [METAL[0]] }, { thing: thing(20000), pick, entryOf: () => stale[0], given: true }).missing.map((x) => x.name), ['Iron']);
});
test('a part with a choice of materials takes the cheaper one', () => {
  const opts = [{ part: 'Lattice', names: ['Iron', 'Gem'] }];
  const x = go([...GEMS, METAL[1]], 20000, { opts });
  assert.deepEqual([x.make, x.missing, x.answer], [11000, [], 'make'], 'iron or gems, so nobody needs the gems');
  assert.deepEqual(x.opts, [{ part: 'Lattice', names: ['Iron', 'Gem'], takes: 'Iron' }]);
  const own = go(GEMS, 20000, { opts, stash: [{ entryId: 'gem', amount: 7 }] });
  assert.deepEqual([own.make, own.opts[0].takes], [0, 'Gem'], 'what lies at home costs nothing');
  const neither = go([{ name: 'Gem', scu: null, count: 7 }, { name: 'Unheard of', scu: null, count: 1 }], 20000, { opts: [{ part: 'Lattice', names: ['Gem', 'Unheard of'] }] });
  assert.deepEqual(neither.missing.map((m) => m.name), ['Gem'], 'one of them is enough, also when nobody sells either');
});
test('no list of materials: nobody knows what making one costs, so nothing is saved', () => {
  const x = go([], 20000, { owned: true });
  assert.deepEqual([x.answer, x.make, x.saves, x.upTo], ['buy', null, null, null]);
  assert.equal(go([], 0, { given: false }).answer, 'get');
  assert.equal(makeOrBuy({ ingredients: METAL }, { thing: null, pick, entryOf: () => null, given: true }).answer, 'only');
});

const drive = (id, { speed = 303537, spool = 7.2, fuel = 1, price = 0, ...more } = {}) => ({
  id, name: id, stats: [{ key: 'speed', label: 'Jump speed', value: speed, better: 'high' }, { key: 'spool', label: 'Starts in', value: spool, better: 'low' }, { key: 'fuel', label: 'Fuel', value: fuel, better: 'low' }], buy: price ? [offer(price)] : [], ...more,
});
test('a part is held against the cheapest one that is as good', () => {
  const huracan = drive('Huracan', { price: 226800 });
  const others = [drive('Hemera', { speed: 326114, spool: 6.2, fuel: 3, price: 168000 }), drive('SparkFire', { speed: 301029, price: 115500 }), drive('Slow start', { speed: 400000, spool: 9, price: 1000 }), drive('Nobody sells it', { speed: 400000, spool: 1 })];
  const x = go(METAL, 0, { thing: huracan, others });
  assert.deepEqual([x.instead, x.shop.price, x.saves, x.itself.price], [{ id: 'Hemera', name: 'Hemera' }, 168000, 157000, 226800], 'faster, sooner, only thirstier');
  const own = go(METAL, 0, { thing: drive('Cheap', { price: 9000 }), others });
  assert.deepEqual([own.instead, own.shop.price, own.answer], [null, 9000, 'buy']);
  const gone = go(METAL, 0, { thing: drive('Not sold'), others });
  assert.deepEqual([gone.instead.name, gone.itself, gone.answer], ['Hemera', null, 'make'], 'no shop has the thing, but one that is as good');
});
test('as good means worse in nothing', () => {
  const a = drive('A');
  assert.equal(asGood(drive('B'), a), true, 'the same numbers');
  assert.equal(asGood(drive('B', { speed: 1e6, spool: 7.3 }), a), false);
  assert.equal(asGood(drive('B', { fuel: 99 }), a), true, 'the fuel of a quantum drive is left out');
  assert.equal(asGood({ stats: [] }, a), false, 'nobody has measured it');
  assert.equal(asGood(a, { stats: [] }), false, 'without numbers a thing has no other');
  assert.equal(asGood(a, { stats: [{ key: 'power', label: 'Power', value: 5, better: null }] }), false);
  const module = { type: 'MiningModifier', stats: [{ key: 'power', label: 'Power', value: 5, better: 'high' }] };
  assert.equal(asGood({ ...module }, module), false, 'what a mining module takes is not in its numbers');
});

test('the ten answers to how to get a thing, in their order', () => {
  const e = (buy = [], more = {}) => ({ buy, ...more });
  const from = (how, where) => [{ how, where, chance: 5 }];
  const all = [
    ['buy', e([offer(5)])], ['soldout', e([offer(5, 1, { stockCode: 1 })])], ['listed', e([], { cstoneSold: true })], ['old', e([offer(5, 90)])],
    ['trade', e([], { lootable: true }), { loot: from('Reward from jobs', 'Wikelo Emporium') }], ['job', e([], { lootable: true }), { loot: from('Reward from jobs', 'Recco Battaglia') }],
    ['find', e([], { lootable: true }), { loot: from('Loot crates', 'Hathor') }], ['make', e(), { job: true }], ['chance', e(), { prize: true }], ['nobody', e()],
  ];
  assert.deepEqual(all.map(([, x, o]) => howToGet(x, o)), all.map(([how]) => how));
  const everything = { loot: from('Reward from jobs', 'Wikelo Emporium'), job: true, prize: true };
  assert.equal(howToGet(e([offer(5)], { lootable: true, cstoneSold: true }), everything), 'buy', 'the first that is true');
  assert.equal(howToGet(e([offer(5, 1, { stock: 0 }), offer(4, 90)]), everything), 'soldout');
  assert.equal(howToGet(e([offer(5, 90)], { lootable: true, cstoneSold: true }), everything), 'old');
  assert.equal(howToGet(e([], { lootable: true }), { ...everything, loot: [...from('Loot crates', 'Hathor'), ...everything.loot] }), 'trade', 'what is certain goes before what takes luck');
  assert.equal(howToGet(e([], { lootable: true }), {}), 'find', 'somebody has found one, but nobody wrote down where');
  assert.equal(howToGet(e(), { job: true, prize: true }), 'make');
});

// --- The service, with the shipyard of yard.cjs ---

test('making one thing: what it costs, what it is held against, and what is missing first', async () => {
  const { api } = await looked({ money: 20000 });
  const x = api.makeOrBuy('bp-Huracan');
  assert.deepEqual([x.answer, x.make, x.shop.cost, x.instead.name, x.itself.cost, x.saves, x.upTo], ['make', 10000, 168000, 'Hemera', 226800, 158000, null]);
  assert.deepEqual(x.buy.map((b) => [b.name, b.box, b.load, b.lasts, b.cost]), [['Agricium', 1, 1, 2, 8000], ['Tungsten', 4, 4, 8, 2000]]);
  assert.deepEqual([x.lasts, x.machine, x.after], [2, 100000, 58000], 'a box of everything is enough for two');
  assert.deepEqual([x.than.name, x.than.numbers.map((n) => [n.key, n.value, n.other, Math.round(n.gain * 100)])], ['Hemera', [['speed', 300, 330, 10], ['spool', 7.2, 6.2, 14], ['fuel', 1, 3, -200]]]);
  const { job, ...first } = x.first;
  assert.deepEqual(first, { what: 'blueprint', jobs: 2 });
  assert.deepEqual([job.uuid, job.title, job.kind, job.of, job.chance, job.once, job.copies], ['first-run', 'Entry level courier needed', 'Delivery', 2, 100, false, 2], 'the one in the own star system: the first one, after which the other comes again and again');
  assert.deepEqual([x.fabricator.have, x.fabricator.offer.cost, x.owned], [false, 100000, false]);
  plain(x);
  assert.equal(api.makeOrBuy('nope'), null);
  assert.deepEqual([x.what, x.size, api.makeOrBuy('bp-Lorica').what, api.blueprints({ q: 'lorica' }).rows[0].what], ['Quantum drive', 2, 'Shield', 'Shield'], 'the thing itself says what it is, not the list it stands in');
});
test('the first thing that is missing: the blueprint, the nearest material, the fabricator', async () => {
  const { api } = await looked();
  const first = () => { const f = api.makeOrBuy('bp-Mirage').first; return f && [f.what, f.name ?? null]; };
  assert.deepEqual(first(), ['blueprint', null]);
  api.setOwned('bp-Mirage', true);
  assert.deepEqual(first(), ['material', 'Tungsten']);
  api.addStash('Tungsten', 'Area 18', 1);
  assert.deepEqual(first(), ['fabricator', 'RediMake Item Fabricator']);
  assert.deepEqual(api.makeOrBuy('bp-Mirage').own, [{ name: 'Tungsten', scu: 0.5, count: null, entryId: 'commodity|tungsten', at: [{ place: 'Area 18', amount: 1 }] }]);
  assert.equal(api.setFabricator(true), true);
  assert.deepEqual([first(), api.makeOrBuy('bp-Mirage').answer], [null, 'now'], 'everything is there');
  api.setOwned('bp-Huracan', true);
  assert.deepEqual([api.makeOrBuy('bp-Huracan').first.name, api.makeOrBuy('bp-Bulwark').first.what], ['Agricium', 'blueprint']);
});
test('the fabricator counts until it is ticked, also after a restart', async () => {
  const { api, dir } = await looked({ money: 20000, more: (add, data) => { for (const p of data.uexItemPrices) if (p.item_name === 'Hemera') p.price_buy = 60000; } });
  assert.deepEqual([api.makeOrBuy('bp-Huracan').answer, api.makeOrBuy('bp-Huracan').saves], ['machine', 50000]);
  assert.equal(api.setFabricator(true), true);
  const again = createService({ dir, now: () => NOW, net: {} }).api.makeOrBuy('bp-Huracan');
  assert.deepEqual([again.answer, again.machine, again.fabricator.have, again.after], ['make', 0, true, 50000]);
  assert.equal(api.setFabricator(false), false);
  assert.equal(api.makeOrBuy('bp-Huracan').answer, 'machine');
});
test('what My ship says for the slot wins', async () => {
  const { api } = await looked();
  assert.equal((await api.shipPlan('s-Cutlass')).changes.find((c) => c.type === 'QuantumDrive').name, 'Hemera');
  const x = api.makeOrBuy('bp-Huracan');
  assert.deepEqual([x.answer, x.better.name, x.than.name], ['better', 'Hemera', 'Hemera']);
  api.setRented('s-Cutlass', true);
  assert.equal(api.makeOrBuy('bp-Huracan').answer, 'make', 'a rented ship gets no advice about parts');
  api.setRented('s-Cutlass', false);
  await api.setFitted('s-Cutlass', ['7'], 'p-Hemera');
  const there = api.makeOrBuy('bp-Huracan');
  assert.deepEqual([there.answer, there.better, there.fitted.name, there.fitted.numbers.map((n) => n.key)], ['fitted', null, 'Hemera', ['speed', 'spool', 'fuel']], 'what is as good is in the ship already, so there is nothing to buy and nothing to make');
});
test('a thing no shop has and no job gives leads to how to get it', async () => {
  const { api } = await looked();
  const [rare, bulwark, vaux] = ['bp-Rare', 'bp-Bulwark', 'bp-Vaux'].map((id) => api.makeOrBuy(id));
  assert.deepEqual([rare.answer, rare.get.how, rare.first.job, rare.first.jobs], ['get', 'nobody', null, 0]);
  assert.deepEqual([bulwark.answer, bulwark.get.how, bulwark.missing.map((m) => [m.name, m.count, m.ore])], ['only', 'make', [['Hadanite', 7, null]]]);
  assert.deepEqual([vaux.answer, vaux.instead, vaux.shop.cost, vaux.than], ['buy', null, 2000, null], 'a mining module is held against itself');
});
test('the best thing to make: what can be had, fits the ship and saves something', async () => {
  const { api } = await looked();
  const buying = await api.worthMaking();
  assert.deepEqual([buying.pays, buying.best.name, buying.best.answer, buying.best.better.name], [false, 'Huracan', 'better', 'Hemera'], 'buying is better, and this is the best one there is to make');
  for (const n of buying.best.inShip.numbers) n.gain = Number(n.gain.toFixed(4));
  assert.deepEqual(buying.best.inShip, { id: 'p-Rush', name: 'Rush', numbers: [{ key: 'speed', label: 'speed', unit: '', value: 240, other: 300, gain: 0.25 }, { key: 'spool', label: 'spool', unit: '', value: 7.5, other: 7.2, gain: 0.04 }, { key: 'fuel', label: 'Fuel', unit: '', value: 4, other: 1, gain: 0.75 }] });
  api.setRented('s-Cutlass', true);
  assert.equal((await api.worthMaking()).best, null, 'nothing is built into a rented ship');
  api.setRented('s-Cutlass', false);
  api.coachSet({ money: 20000 });
  const making = await api.worthMaking();
  assert.deepEqual([making.pays, making.best.name, making.best.answer, making.best.saves], [true, 'Huracan', 'make', 158000]);
  assert.deepEqual(making.doors, { worth: 2, open: 4, owned: 1, new: 0, all: 9, nosale: 3, nosaleOpen: 1, material: null });
  api.addStash('Agricium', 'Lorville', 12);
  assert.deepEqual((await api.worthMaking()).doors.material, { key: 'agricium', name: 'Agricium', count: 5 });
  plain(making);
});
test('what is worth making never asks the wiki: it names the ship whose slots nobody has looked up yet', async () => {
  const { s: { api }, calls } = shipyard({ money: 20000, more: (add, data) => data.wikiBlueprints.push({ uuid: 'bp-start', outputUuid: '', name: 'LH86 Pistol', seconds: 60, time: '1 minute', isDefault: true, missionCount: 0, type: 'FPS Weapon', ingredients: [TUNG] }) });
  const before = await api.worthMaking();
  assert.deepEqual([calls, before.unasked, before.pays, before.best.name, before.best.start], [[], { id: 's-Cutlass', name: 'Cutlass' }, false, 'LH86 Pistol', true], 'until then the answer is that of somebody without a ship');
  const ship = (id) => api.makeOrBuy(id).unasked?.id ?? null;
  assert.deepEqual([ship('bp-Huracan'), ship('bp-start')], ['s-Cutlass', null], 'whether My ship names something better is not known yet, a pistol goes into no ship');
  await api.shipPlan('s-Cutlass'); // "Look it up"
  assert.equal(ship('bp-Huracan'), null);
  const after = await api.worthMaking();
  assert.deepEqual([calls.length, after.unasked, after.pays, after.best.name, after.best.fits], [1, null, true, 'Huracan', true]);
  const { api: rents } = shipyard().s;
  rents.setRented('s-Cutlass', true);
  assert.deepEqual([(await rents.worthMaking()).unasked, (await shipyard({ ship: null }).s.api.worthMaking()).unasked], [null, null], 'nothing to look up without an own ship');
});
test('for somebody without a ship buying is better, shown with a blueprint everybody has', async () => {
  const start = (name, ingredients) => ({ uuid: `bp-start-${name}`, outputUuid: '', name, seconds: 60, time: '1 minute', isDefault: true, missionCount: 0, type: 'FPS Weapon', ingredients });
  const { api } = shipyard({ ship: null, money: null, more: (add, data) => { data.wikiBlueprints.push(start('Omnisky III Cannon', [TUNG]), start('LH86 Pistol', [TUNG]), start('Crafted Thing', [TUNG])); } }).s;
  const x = await api.worthMaking();
  assert.deepEqual([x.pays, x.best.name, x.best.start, x.best.make, x.best.shop.cost, x.best.inShip], [false, 'LH86 Pistol', true, 2000, 700, null]);
});
test('while the guide is on only shops of the own star system answer', async () => {
  const { api } = await looked({ more: (add, data) => { for (const p of data.uexItemPrices) if (p.item_name === 'Hemera') p.id_terminal = 90; } });
  assert.deepEqual([api.makeOrBuy('bp-Huracan').shop.system, api.makeOrBuy('bp-Huracan').guided], ['Pyro', null]);
  api.coachSet({ on: true, asked: true });
  const near = api.makeOrBuy('bp-Huracan');
  assert.deepEqual([near.shop.system, near.instead, near.guided, api.makeOrBuy('bp-Huracan', { guided: false }).shop.system], ['Stanton', null, 'Stanton', 'Pyro']);
});
test('a part that is aboard in some slots, and that My ship names for no other, is not worth a way', async () => {
  const { api } = await looked();
  await api.setFitted('s-Cutlass', ['7'], 'p-Huracan');
  const x = api.makeOrBuy('bp-Huracan');
  assert.ok(['fitted', 'better'].includes(x.answer), x.answer);
  if (x.answer === 'fitted') assert.equal(x.fitted.name, 'Huracan');
});
