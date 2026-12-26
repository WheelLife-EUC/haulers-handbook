'use strict';
// One place for a whole packing list, a whole suit from one counter, and one shop for all pens. Made up: counters X and Y here, Z at a gate four minutes away.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { packing, suitOf, oneShop, onePlace, swapped, reasonOf, colorOf, TIPS } = require('../src/data/kit');
const rule = require('../src/data/worth');
const { createService } = require('../src/service');
const { kits } = require('../src/data/coach/kits.json');
const { market, gear, AT } = require('./market.cjs');
const { mission } = require('./world.cjs');

const NOW = Date.UTC(2026, 11, 23);
const WAYS = { Here: { seconds: 0, jumps: 0 }, Gate: { seconds: 240, jumps: 0 }, Far: { seconds: 600, jumps: 1 } };
const pick = (offers, o) => rule.pick(offers, { now: NOW, flight: (p) => WAYS[p.place] ?? null, ...o });
const lost = (offers, o) => rule.pick(offers, { now: NOW, ...o }); // nobody told the place
const offer = (price, place, shop, days = 1, more = {}) => ({ price, place, shop, system: place === 'Far' ? 'Pyro' : 'Stanton', updatedAt: NOW - days * rule.DAY, old: days > 60, stock: null, stockCode: null, ...more });
/** A thing of a list. Offers of another look carry its name. */
const thing = (key, count, must, offers) => ({ key, name: key, count, must, offers: offers.map((o) => ({ id: key, name: key, own: true, ...o })) });

const gun = thing('Gun', 1, true, [offer(1000, 'Here', 'X'), offer(900, 'Here', 'Y'), offer(700, 'Gate', 'Z', 2)]);
const ammo = thing('Ammo', 4, true, [offer(50, 'Here', 'X', 3), offer(40, 'Gate', 'Z', 2)]);
const helmet = thing('Helmet', 1, true, [offer(300, 'Here', 'Y', 2)]);
const medicine = thing('Medicine', 2, false, [offer(20, 'Gate', 'Z', 2)]);

test('needed things go before many things, and many things before the sum', () => {
  const { of, top, rest } = packing([gun, ammo, helmet, medicine], pick);
  assert.deepEqual([of, top.place, top.n, top.must, top.cost], [4, 'Here', 3, 3, 1400], 'the gate has as many things, but the helmet is needed and the medicine is not');
  assert.deepEqual(rest.map((r) => [r.name, r.must, r.count, r.offer.cost, r.offer.place]), [['Medicine', false, 2, 40, 'Gate']]);
  const two = packing([thing('A', 1, true, [offer(900, 'Here', 'X'), offer(800, 'Gate', 'Z')]), thing('B', 1, false, [offer(500, 'Here', 'X')])], pick);
  assert.deepEqual([two.top.place, two.top.n], ['Here', 2]);
  const same = packing([thing('A', 1, true, [offer(9000, 'Here', 'X'), offer(1000, 'Gate', 'Z')])], pick);
  assert.deepEqual([same.top.place, same.top.minutes, same.top.here], ['Gate', 4, false], '8,000 less is worth four minutes');
});
test('each thing at the cheapest counter one visits anyway', () => {
  const { top } = packing([gun, ammo, helmet], pick);
  assert.deepEqual(top.got.map((g) => [g.name, g.price, g.count, g.shop]), [['Gun', 900, 1, 'Y'], ['Ammo', 50, 4, 'X'], ['Helmet', 300, 1, 'Y']]);
  assert.deepEqual(top.shops, [{ shop: 'X', n: 1 }, { shop: 'Y', n: 2 }]);
  assert.deepEqual(top.got.map((g) => (NOW - g.updatedAt) / rule.DAY), [1, 3, 2], 'each price has an age of its own');
  assert.equal(top.oldest, NOW - 3 * rule.DAY);
  const both = packing([thing('A', 1, true, [offer(5, 'Here', 'X'), offer(5, 'Here', 'Y')]), thing('B', 1, true, [offer(5, 'Here', 'Y')])], pick);
  assert.deepEqual(both.top.shops, [{ shop: 'Y', n: 2 }], 'one counter that has both is enough');
});
test('a further counter in the same place counts a thousand', () => {
  const things = [thing('A', 1, true, [offer(100, 'Here', 'X'), offer(700, 'Gate', 'Z')]), thing('B', 1, true, [offer(100, 'Here', 'Y'), offer(100, 'Gate', 'Z')])];
  const near = { Here: { seconds: 60, jumps: 0 }, Gate: { seconds: 60, jumps: 0 } };
  assert.equal(packing(things, (offers, o) => rule.pick(offers, { now: NOW, flight: (p) => near[p.place], ...o })).top.place, 'Gate', '600 more, but everything at one counter');
});
test('another color counts, the own one first', () => {
  const core = { ...thing('Core', 1, true, []), offers: [{ ...offer(3000, 'Gate', 'Z'), id: 'grey', name: 'Core Grey', own: true }, { ...offer(2000, 'Here', 'X'), id: 'purple', name: 'Core Purple', own: false }, { ...offer(1900, 'Here', 'X'), id: 'red', name: 'Core Red', own: false }] };
  const { top } = packing([core], pick);
  assert.deepEqual(top.got.map((g) => [g.key, g.id, g.name, g.price]), [['Core', 'red', 'Core Red', 1900]]);
  const own = packing([{ ...core, offers: [...core.offers, { ...offer(2100, 'Here', 'X'), id: 'grey', name: 'Core Grey', own: true }] }], pick);
  assert.deepEqual(own.top.got.map((g) => [g.id, g.price]), [['grey', 2100]], 'the color of the list, where the counter has it');
});
test('ticked things are left out, and that can change the place', () => {
  const { of, top, rest } = packing([gun, ammo, { ...helmet, ticked: true }, medicine], pick);
  assert.deepEqual([of, top.place, top.n, top.must, top.cost, rest.length], [3, 'Gate', 3, 2, 900, 0]);
});
test('one extra that costs more than all others stands apart', () => {
  const dear = thing('Canister', 1, false, [offer(100000, 'Here', 'X')]);
  const { of, top, apart } = packing([gun, ammo, helmet, dear], pick);
  assert.deepEqual([of, top.n, top.cost, apart.map((a) => [a.name, a.offer.price])], [3, 3, 1400, [['Canister', 100000]]]);
  assert.deepEqual(packing([gun, { ...dear, must: true }], pick).apart, [], 'what is needed is always counted');
  const last = packing([{ ...gun, ticked: true }, { ...ammo, ticked: true }, medicine], pick);
  assert.deepEqual([last.of, last.top.cost, last.apart], [1, 40, []], 'a cheap extra does not stand apart only because everything else is ticked');
});
test('sold out, old and unknown reports: nobody is sent there', () => {
  const things = [thing('A', 1, true, [offer(5, 'Here', 'X', 90), offer(5, 'Here', 'Y', 1, { stock: 0 }), offer(9, 'Gate', 'Z', 1, { stockCode: 1 })]), thing('B', 1, true, [])];
  const { of, top, rest } = packing(things, pick);
  assert.deepEqual([of, top, rest.map((r) => [r.name, r.offer?.price ?? null])], [2, null, [['A', 5], ['B', null]]], 'the old report is at least named beside the thing');
  assert.deepEqual(packing([], pick), { of: 0, top: null, rest: [], apart: [], others: [] });
});
test('nobody told a place: the home system answers, and no minutes are named', () => {
  const things = [thing('A', 1, true, [offer(5, 'Far', 'P'), offer(9, 'Here', 'X')]), thing('B', 1, true, [offer(5, 'Far', 'P'), offer(9, 'Here', 'X')])];
  const { top, others } = packing(things, lost, { home: 'Stanton' });
  assert.deepEqual([top.place, top.cost, top.minutes, top.jumps], ['Here', 18, null, null]);
  assert.deepEqual(others, [], 'and nobody is sent to another star system');
  assert.equal(packing([thing('A', 1, true, [offer(5, 'Far', 'P')])], lost, { home: 'Stanton' }).top.place, 'Far', 'nobody at home sells it');
});
test('the next best places are named, with how much of the list they have', () => {
  const { others } = packing([gun, ammo, helmet, medicine], pick);
  assert.deepEqual(others.map((o) => [o.place, o.n, o.must, o.cost, o.minutes]), [['Gate', 3, 2, 900, 4]]);
});
test('two places with the same name are two places', () => {
  const things = [thing('A', 1, true, [offer(5, 'Beach', 'X', 1, { placeId: 'p4' })]), thing('B', 1, true, [offer(5, 'Beach', 'X', 1, { placeId: 'p5' })])];
  assert.deepEqual([packing(things, pick).top.n, packing(things, pick).rest.length], [1, 1]);
});

const piece = (kind, name, offers, facts = {}) => ({ line: { kind, name, weight: 'light', less: 20, cold: -32, hot: 62, store: 1000, ...facts }, offers: offers.map((o) => ({ id: `${name} ${o.price}`, name, ...o })) });
const SUIT = ['helmet', 'torso', 'arms', 'legs', 'undersuit'];
test('a whole suit comes from one counter, each piece in its cheapest color', () => {
  const pieces = [...SUIT.map((kind, i) => piece(kind, `${kind} a`, [offer(100 * (i + 1), 'Here', 'X'), offer(5000, 'Here', 'X')])), ...SUIT.slice(0, 4).map((kind) => piece(kind, `${kind} b`, [offer(1, 'Here', 'Y')]))];
  const { shop, place, cost, parts, liters, less } = suitOf(pieces, 'light', pick);
  assert.deepEqual([shop, place, cost, less], ['X', 'Here', 1500, 20], 'counter Y is cheaper, but has no undersuit');
  assert.deepEqual(parts.map((p) => [p.slot, p.id, p.price]), SUIT.map((kind, i) => [kind, `${kind} a ${100 * (i + 1)}`, 100 * (i + 1)]));
  assert.equal(liters, 9.8);
  assert.equal(suitOf(pieces, 'heavy', pick), null, 'nobody sells a heavy one');
});
test('the weakest of the four outer pieces says how cold and hot it may get, the undersuit does not count', () => {
  const facts = { helmet: { cold: -60 }, torso: { hot: 40 }, legs: { cold: -20, less: 10 }, undersuit: { weight: null, cold: 0, hot: 10, less: 5 } };
  const { cold, hot, less } = suitOf(SUIT.map((kind) => piece(kind, kind, [offer(10, 'Here', 'X')], facts[kind])), 'light', pick);
  assert.deepEqual([cold, hot, less], [-20, 40, 10]);
});
test('each piece says its color, and in which others this counter has it', () => {
  const look = (name, ...at) => ({ ...offer(...at), id: name, name });
  const core = { line: { kind: 'torso', name: 'ORC-mkV Core', weight: 'light', looks: [['key', 'ORC-mkV Core']] }, offers: [look('ORC-mkV Core', 300, 'Here', 'X'), look('ORC-mkV Core Purple', 200, 'Here', 'X'), look('ORC-mkV Core Red', 250, 'Here', 'Y'), { ...look('ORC-mkV Core Gold', 100, 'Here', 'X'), old: true }] };
  const pieces = [core, ...SUIT.filter((k) => k !== 'torso').map((kind) => piece(kind, `${kind} a`, [offer(10, 'Here', 'X')]))];
  const torso = (parts) => suitOf(pieces, 'light', pick, { parts }).parts.find((p) => p.slot === 'torso');
  const { label, plain, color, key, colors } = torso();
  assert.deepEqual([label, plain, color, key], ['ORC-mkV Purple', 'ORC-mkV Core', 'Purple', 'key']);
  assert.deepEqual(colors, [{ id: 'ORC-mkV Core Purple', name: 'ORC-mkV Core Purple', color: 'Purple', price: 200 }, { id: 'ORC-mkV Core', name: 'ORC-mkV Core', color: null, price: 300 }], 'the red one is at another counter');
  assert.deepEqual([torso({ torso: 'ORC-mkV Core' }).price, torso({ torso: 'ORC-mkV Core' }).label, torso({ torso: 'ORC-mkV Core Red' }).colors.map((c) => c.color)], [300, 'ORC-mkV', ['Red']]);
});
test('a changed piece changes the sum, the range and the room', () => {
  const pieces = [...SUIT.map((kind) => piece(kind, `${kind} a`, [offer(100, 'Here', 'X')])), piece('helmet', 'helmet b', [offer(700, 'Gate', 'Z', 2)], { cold: -10, less: 5, store: 3000 })];
  const other = suitOf(pieces, 'light', pick, { parts: { helmet: 'helmet b 700' } });
  assert.deepEqual([other.cost, other.cold, other.less, other.liters, other.oldest], [1100, -10, 5, 13.7, NOW - 2 * rule.DAY]);
  assert.deepEqual(other.shops.map((s) => [s.shop, s.short, s.n, s.minutes]), [['X', 'Here', 4, 0], ['Z', 'Gate', 1, 4]], 'four here and one from another counter');
  assert.deepEqual([other.shop, other.place, ['slot', 'id', 'name', 'price', 'shop', 'place'].map((k) => other.parts[0][k])], ['X', 'Here', ['helmet', 'helmet b 700', 'helmet b', 700, 'Z', 'Gate']]);
  const same = suitOf([...pieces, piece('helmet', 'helmet c', [offer(150, 'Here', 'X'), offer(120, 'Here', 'Y')])], 'light', pick, { parts: { helmet: 'helmet c 150' } });
  assert.deepEqual([same.cost, same.shops.length], [550, 1]);
  assert.deepEqual(suitOf(pieces, 'light', pick, { parts: { helmet: 'nothing', cape: 'x' } }).cost, 500, 'what nobody knows changes nothing');
});
test('what the player has of a suit is worn as it is: it costs nothing, and the counter need not have one', () => {
  const pieces = [...SUIT.map((kind) => piece(kind, `${kind} a`, [offer(100, 'Here', 'X')], kind === 'undersuit' ? { weight: null } : {})), ...SUIT.slice(1, 4).map((kind) => piece(kind, `${kind} b`, [offer(40, 'Here', 'Y')])), piece('helmet', 'helmet b', [offer(700, 'Gate', 'Z', 2)]),
    piece('undersuit', 'rag', [], { weight: null }), piece('helmet', 'bucket', [], { cold: -10, store: 3000 }), piece('undersuit', 'space suit', [], { weight: 'heavy' })];
  const has = (name, have) => { const { line, offers } = pieces.find((p) => p.line.name === name); const [id] = [...offers.map((o) => o.id), name]; return { line, ids: [id], id, name, have }; };
  const mine = [has('space suit', { place: null }), has('rag', 'start'), has('bucket', { place: 'Lorville' })];
  const suit = suitOf(pieces, 'light', pick, { mine });
  assert.deepEqual([suit.shop, suit.cost, suit.cold, suit.liters, suit.shops.map((s) => [s.shop, s.n])], ['Y', 120, -10, 13.7, [['Y', 3]]], 'without them it is counter X for 500');
  assert.deepEqual(suit.parts.map((p) => [p.name, p.price, p.shop, p.have]), [['bucket', null, null, { place: 'Lorville' }], ...SUIT.slice(1, 4).map((kind) => [`${kind} b`, 40, 'Y', null]), ['rag', null, null, 'start']], 'nobody wears armor over a space suit');
  const other = suitOf(pieces, 'light', pick, { mine, parts: { helmet: 'helmet b 700' } });
  assert.deepEqual([other.shop, other.cost, other.shops.length, other.parts[0].have], ['Y', 820, 2, null], 'another one was chosen, and that one has to be bought');
  const whole = SUIT.map((kind) => has(`${kind} a`, { place: null }));
  const all = suitOf(pieces, 'light', pick, { mine: whole });
  assert.deepEqual([all.cost, all.shop, all.place, all.here, all.oldest, all.shops, all.parts.length], [0, null, null, false, null, [], 5], 'there is nothing to buy and nowhere to go');
  const one = suitOf(pieces, 'light', pick, { mine: whole, parts: { helmet: 'helmet b 700' } });
  assert.deepEqual([one.cost, one.shop, one.place, one.minutes, one.shops.map((s) => s.n), one.oldest], [700, 'Z', 'Gate', 4, [1], NOW - 2 * rule.DAY], 'only the new helmet');
  const two = suitOf(pieces, 'light', pick, { mine: [...mine, has('helmet a', { place: null })], parts: { helmet: 'helmet a 100' } });
  assert.deepEqual([two.cost, two.parts[0].name], [120, 'helmet a'], 'of two helmets the one that was chosen');
});
test('for very cold and very hot worlds the suit that stands the most, with its own helmet', () => {
  const pair = (name, cold, hot, offers) => [piece('undersuit', `${name} Suit`, offers, { weight: 'heavy', cold, hot, less: 40 }), piece('helmet', `${name} Helmet`, offers, { weight: 'heavy', cold, hot, less: 40 })];
  const pieces = [...pair('Novikov', -225, 75, [offer(900, 'Gate', 'Z')]), ...pair('Siebe', -150, 175, [offer(500, 'Here', 'X')]), piece('undersuit', 'Arctic Suit', [offer(1, 'Here', 'X')], { cold: -300, hot: 300 }), ...pair('Pembroke', -75, 225, [])];
  const [cold, hot] = ['cold', 'hot'].map((w) => suitOf(pieces, w, pick));
  assert.deepEqual([cold.parts.map((p) => p.name), cold.cost, cold.cold, cold.hot, cold.less, cold.place], [['Novikov Suit', 'Novikov Helmet'], 1800, -225, 75, 40, 'Gate'], 'a suit without a helmet is no answer');
  assert.deepEqual(hot.parts.map((p) => p.name), ['Siebe Suit', 'Siebe Helmet'], 'nobody sells the Pembroke');
  const { line } = pieces[0];
  const half = suitOf(pieces, 'cold', pick, { mine: [{ line, ids: ['mine'], id: 'mine', name: line.name, have: { place: null } }] });
  assert.deepEqual([half.cost, half.parts.map((p) => p.price)], [900, [null, 900]], 'who has the suit needs its helmet');
});
test('one shop that has everything, or none', () => {
  const pens = [{ key: 'a', offers: [offer(20, 'Here', 'X'), offer(5, 'Gate', 'Z')] }, { key: 'b', offers: [offer(30, 'Here', 'X'), offer(900, 'Here', 'Y')] }];
  const one = oneShop(pens, pick);
  assert.deepEqual([one.place, one.shop, one.cost, one.got.map((g) => g.price)], ['Here', 'X', 50, [20, 30]]);
  assert.equal(oneShop([...pens, { key: 'c', offers: [] }], pick), null);
  assert.equal(oneShop([], pick), null);
});
test('one place that has everything, each thing at its cheapest counter there', () => {
  const [tool, head, tape] = [
    { key: 'tool', offers: [offer(413, 'Here', 'Y', 5), offer(1260, 'Here', 'X', 5), offer(300, 'Gate', 'Z')] }, { key: 'head', offers: [offer(375, 'Here', 'X', 5), offer(400, 'Gate', 'Z')] }, { key: 'tape', offers: [offer(275, 'Here', 'X', 5)] },
  ];
  const all = onePlace([tool, head, tape], pick);
  assert.deepEqual([all.place, all.cost, all.shops, all.got.map((g) => g.shop)], ['Here', 1063, [{ shop: 'X', n: 2 }, { shop: 'Y', n: 1 }], ['Y', 'X', 'X']], 'no thousand for the second counter');
  assert.equal(onePlace([tool, head], pick).place, 'Here', 'four minutes are not worth 88');
  const same = onePlace([{ key: 'a', offers: [offer(9, 'Here', 'X'), offer(9, 'Here', 'Y', 40), offer(9, 'Here', 'Z')] }, { key: 'b', offers: [offer(9, 'Here', 'Y', 40), offer(9, 'Here', 'Z')] }], pick);
  assert.deepEqual([same.shops, same.oldest], [[{ shop: 'Z', n: 2 }], NOW - rule.DAY], 'at the same price the counter that has both, and the newer report');
  assert.equal(onePlace([tape, { key: 'none', offers: [] }], pick), null);
  assert.equal(onePlace([], pick), null);
});

test('what only works with one thing goes along with it', () => {
  const item = (name, ...instead) => ({ entryId: name, name, instead: instead.map((n) => ({ entryId: n, name: n })) });
  const list = [item('P4-AR Rifle', 'C54 SMG', 'P8-SC SMG'), item('P4-AR Magazine', 'C54 SMG Magazine', 'P8-SC SMG Magazine'), item('MacFlex Core', 'Lynx Core'), item('MacFlex Legs', 'Lynx Legs'), item('Novikov Suit', 'Pembroke Suit'), item('Novikov Helmet', 'Pembroke Helmet')];
  const names = (swaps) => swapped(list, swaps).map((i) => i.name);
  assert.deepEqual(names({}), list.map((i) => i.name));
  assert.deepEqual(names({ 'P4-AR Rifle': 'P8-SC SMG' }).slice(0, 2), ['P8-SC SMG', 'P8-SC SMG Magazine'], 'another gun needs its own magazines');
  assert.deepEqual(names({ 'P4-AR Rifle': 'P8-SC SMG', 'P4-AR Magazine': 'C54 SMG Magazine' }).slice(0, 2), ['P8-SC SMG', 'C54 SMG Magazine'], 'unless somebody chose them');
  assert.deepEqual(names({ 'MacFlex Core': 'Lynx Core' }).slice(2, 4), ['Lynx Core', 'MacFlex Legs'], 'legs go with every torso armor');
  assert.deepEqual(names({ 'Novikov Suit': 'Pembroke Suit' }).slice(4), ['Pembroke Suit', 'Pembroke Helmet']);
  assert.deepEqual(names({ 'P4-AR Rifle': 'Railgun' })[0], 'P4-AR Rifle', 'only what the list names does the same');
  const [gun, rounds] = swapped(list, { 'P4-AR Rifle': 'C54 SMG' });
  assert.deepEqual([gun.of.name, gun.instead.map((i) => i.name), rounds.of.name], ['P4-AR Rifle', ['P4-AR Rifle', 'P8-SC SMG'], 'P4-AR Magazine'], 'and the first one can be taken again');
});
test('a color is what the name says beyond the name of the thing', () => {
  assert.deepEqual([colorOf('ORC-mkV Core Purple', 'ORC-mkV Core'), colorOf('P4-AR "Nightstalker" Rifle', 'P4-AR Rifle'), colorOf('MedPen', 'MedPen')], ['Purple', 'Nightstalker', null]);
});
test('a reason fits into a row, and each list has one thing to know', () => {
  const words = (text) => text.split(' ').length;
  assert.deepEqual(kits.flatMap((k) => k.items).map((i) => reasonOf(i.why)).filter((why) => !why || words(why) > 5), []);
  assert.equal(reasonOf('A reason nobody has shortened yet is told in full'), 'A reason nobody has shortened yet is told in full');
  assert.deepEqual(kits.map((k) => k.id).filter((id) => !(words(TIPS[id] ?? 'none '.repeat(14)) <= 13)), []);
});

// --- The lists of the coach, with the shops of the small market ---
const GOODS = { 'Pyro RYT Multi-Tool': 400, 'TruHold Tractor Beam Attachment': 450, 'MacFlex Legs': 1100, 'MedPen (Hemozal)': 280, 'CRUZ Lux': 7, 'TCS-4 Undersuit': 850, 'Horizon Helmet': 1700, 'MaxLift Tractor Beam': 19000 };
const shelf = (goods, key = 'tdd') => Object.entries(goods).map(([name, buy]) => gear(name, key, { buy, id: `i-${name}` }));
/** Somebody in Area 18. */
function packer({ things = shelf(GOODS), here = AT.tdd, ...o } = {}) {
  const made = market({ things, ...o });
  if (here) made.api.setSettings({ at: { place: here, name: here.split(',')[0], system: 'Stanton', by: 'you', seen: NOW } });
  return made;
}
const sum = (p) => [p.of, p.top?.n ?? 0, p.top?.cost ?? null];
const named = (p, name) => p.things.find((t) => t.name === name);

test('undersuit and helmet are ticked until somebody unticks them', () => {
  const { api, dir } = packer();
  const first = api.packing('kit-hauling');
  assert.deepEqual([sum(first), first.things.filter((t) => t.ticked).map((t) => [t.name, t.start])], [[5, 5, 2237], [['TCS-4 Undersuit', true], ['Horizon Helmet', true]]]);
  assert.deepEqual([first.top.place, first.top.here, first.top.shops], [AT.tdd, true, [{ shop: 'TDD', n: 5 }]]);
  const { entryId } = named(first, 'TCS-4 Undersuit');
  assert.equal(api.setHave(entryId, false), false);
  assert.deepEqual(sum(api.packing('kit-hauling')), [6, 6, 3087]);
  const again = createService({ dir, now: () => NOW, net: {} }).api;
  assert.deepEqual(sum(again.packing('kit-hauling')), [6, 6, 3087], 'also after a restart');
  assert.equal(again.setHave(entryId, true), true);
  assert.deepEqual(sum(again.packing('kit-hauling')), [5, 5, 2237]);
  assert.deepEqual(structuredClone(first), first);
});
test('a tick counts in every list, and for every color of the thing', () => {
  const gameKit = { guns: [{ kind: 'pistol', name: 'Gun', looks: [['i-gun', 'Gun']] }], meds: [{ kind: 'food', name: 'Bar', looks: [['i-bar', 'Bar']] }], suits: [{ kind: 'legs', weight: 'light', name: 'MacFlex Legs', looks: [['i-MacFlex Legs', 'MacFlex Legs'], ['i-red', 'MacFlex Legs Red']] }] };
  const { 'MacFlex Legs': _, ...others } = GOODS;
  const { api } = packer({ things: [...shelf(others), gear('MacFlex Legs Red', 'tdd', { buy: 1300, id: 'i-red' }), gear('MacFlex Legs', 'ruin', { buy: 5, id: 'i-MacFlex Legs' })], more: { gameKit } });
  const p = api.packing('kit-hauling');
  assert.deepEqual([sum(p), p.top.got.filter((g) => g.color)], [[5, 5, 2437], [{ entryId: 'i-MacFlex Legs', id: 'i-red', name: 'MacFlex Legs Red', color: 'Red', price: 1300, count: 1, shop: 'TDD', updatedAt: NOW - rule.DAY }]]);
  assert.deepEqual([named(p, 'MacFlex Legs').color, named(p, 'MacFlex Legs').id, named(p, 'MacFlex Legs').price], ['Red', 'i-red', 1300]);
  assert.equal(api.setHave('i-red', true), true);
  assert.deepEqual([sum(api.packing('kit-hauling')), named(api.packing('kit-salvage'), 'MacFlex Legs').ticked], [[4, 4, 1137], true]);
  assert.equal(api.setHave('i-MacFlex Legs', false), false);
  assert.deepEqual(sum(api.packing('kit-hauling')), [5, 5, 2437], 'a tick is taken away from the thing, not from one color of it');
  assert.equal(api.setHave('nothing', true), null);
});
test('another thing in the place of one', () => {
  const { api } = packer();
  const beam = named(api.packing('kit-hauling'), 'TruHold Tractor Beam Attachment');
  assert.deepEqual(beam.instead.map((i) => [i.name, i.offer.price]), [['MaxLift Tractor Beam', 19000]]);
  assert.deepEqual(api.setSwap(beam.entryId, beam.instead[0].id), { [beam.entryId]: 'i-MaxLift Tractor Beam' });
  const p = api.packing('kit-hauling');
  assert.deepEqual([sum(p), named(p, 'TruHold Tractor Beam Attachment')], [[5, 5, 20787], undefined]);
  const lift = named(p, 'MaxLift Tractor Beam');
  assert.deepEqual([lift.entryId, lift.id, lift.of.name, lift.instead.map((i) => i.name), lift.why], [beam.entryId, 'i-MaxLift Tractor Beam', 'TruHold Tractor Beam Attachment', ['TruHold Tractor Beam Attachment'], 'Lifts crates']);
  assert.deepEqual(api.setSwap(beam.entryId, null), {});
  assert.deepEqual(sum(api.packing('kit-hauling')), [5, 5, 2237]);
  assert.deepEqual([api.setSwap(beam.entryId, 'i-CRUZ Lux'), api.setSwap('nothing', beam.entryId), sum(api.packing('kit-hauling'))], [null, null, [5, 5, 2237]], 'a drink lifts no crates');
});
test('vehicles stand apart', () => {
  const more = {
    uexVehicles: [{ id: 70, name: 'ROC', name_full: 'Greycat ROC', uuid: 'v-roc', scu: 1, pad_type: 'XS' }], wikiVehicles: [{ uuid: 'v-roc', name: 'ROC', slug: 'roc', maker: 'Greycat', cargo: 1 }],
    uexVehicleBuy: [{ id_vehicle: 70, id_terminal: 201, price_buy: 98000, date_modified: NOW / 1000 - 86400, vehicle_name: 'ROC' }], uexVehicleRent: [{ id_vehicle: 70, id_terminal: 202, price_rent: 2400, date_modified: NOW / 1000 - 86400, vehicle_name: 'ROC' }],
  };
  const p = packer({ things: shelf({ ...GOODS, 'OreBit Mining Attachment': 320 }), more }).api.packing('kit-vehicle-mining');
  assert.deepEqual([sum(p), p.things.some((t) => t.name === 'ROC')], [[5, 5, 2387], false], 'MedPens twice');
  assert.deepEqual(p.cars.map((c) => [c.name, c.rent.price, c.rent.place, c.buy.price, c.must]), [['ROC', 2400, AT.arc, 98000, true]]);
  assert.match(p.tip, /It fits into a Nomad$/);
});
test('the running job says what to pack, then what the player likes, then the first hours', () => {
  const jobs = [['haul', 'Hauling'], ['dig', 'Mining', 'Lrg. Purchase Order: Hand Mined Materials'], ['ore', 'Mining', 'Ore wanted'], ['strip', 'Salvage'], ['hunt', 'Bounty Hunter'], ['clear', 'Assassination', 'Clear the nest', { debug: 'X_EliminateAll', enemyMax: 9 }], ['patrol', 'Mercenary', 'Patrol', { enemyMax: 4 }], ['fix', 'Other', 'Repair']];
  const { api } = packer({ more: { wikiMissions: jobs.map(([id, type, title = id, more]) => mission(id, title, { type, ...more })) } });
  const of = (job) => { api.game = () => ({ now: { job } }); const { id, because } = api.packing(); return [id, because]; };
  assert.deepEqual(jobs.map(([id]) => of({ id, title: id })[0]), ['kit-hauling', 'kit-hand-mining', 'kit-ship-mining', 'kit-salvage', 'kit-bounties', 'kit-bunkers', 'kit-bounties', 'kit-first-hours']);
  assert.deepEqual([of({ id: 'haul', title: 'haul' })[1], of({ id: 'fix', title: 'Repair' })[1]], ['job', 'start']);
  assert.deepEqual([of({ id: null, title: 'Medical Rescue Needed' }), of({ id: null, title: 'Small Cargo Haul' }), of(null)], [['kit-rescue', 'job'], ['kit-hauling', 'job'], ['kit-first-hours', 'start']], 'a job nobody knows goes by its title');
  api.coachSet({ likes: ['racing', 'salvage'] });
  assert.deepEqual([of(null), of({ id: 'haul', title: 'haul' })], [['kit-salvage', 'likes'], ['kit-hauling', 'job']]);
  assert.equal(api.packing('kit-worm').because, null, 'somebody chose it');
});
test('what lies somewhere already is told, but only a tick takes it off the list', () => {
  const { api } = packer();
  api.addStash('MedPen (Hemozal)', 'Area 18', 3);
  const p = api.packing('kit-hauling');
  assert.deepEqual([sum(p), named(p, 'MedPen (Hemozal)').stash, named(p, 'CRUZ Lux').stash], [[5, 5, 2237], [{ place: 'Area 18', amount: 3 }], []]);
});
test('while the guide is on only shops of the own star system answer, as long as one has something', () => {
  const few = { 'Pyro RYT Multi-Tool': 400, 'CRUZ Lux': 7 };
  const { api } = packer({ things: [...shelf(few), ...shelf(GOODS, 'ruin')] });
  const say = (o) => { const p = api.packing('kit-hauling', o); return [p.top.system, p.top.n, p.guided, p.rest.map((r) => r.offer.system)]; };
  assert.deepEqual(say(), ['Pyro', 5, null, []]);
  api.coachSet({ on: true, asked: true });
  assert.deepEqual(say(), ['Stanton', 2, 'Stanton', ['Pyro', 'Pyro', 'Pyro']], 'and says that the guide decided');
  assert.deepEqual(say({ guided: false }), ['Pyro', 5, null, []]);
  const only = packer({ things: shelf(GOODS, 'ruin') }).api;
  only.coachSet({ on: true, asked: true });
  assert.deepEqual([only.packing('kit-hauling').top.system, only.packing('kit-hauling').guided], ['Pyro', null], 'nobody at home has any of it');
});
test('the kit of a goal is a packing list too', () => {
  const { api } = packer();
  const goal = api.goals().builtIn.find((g) => !g.pack && g.kit.some((k) => k.name === 'TruHold Tractor Beam Attachment'));
  const p = api.packing(goal.id);
  assert.deepEqual([p.id, p.name, sum(p), p.things.map((t) => t.name)], [goal.id, goal.name ?? goal.title, [2, 2, 850], ['Pyro RYT Multi-Tool', 'TruHold Tractor Beam Attachment']]);
  const worm = api.goals().builtIn.find((g) => g.pack);
  assert.equal(api.packing(worm.id).id, worm.pack, 'the goal of the giant worm has a list of its own');
});
test('a list nobody has, a shop without anything, and odd questions', () => {
  const { api } = packer({ things: [], ship: null, money: null, here: null });
  const p = api.packing('kit-hauling');
  assert.deepEqual([p.of, p.top, p.rest.length, p.cars, p.apart, p.others], [5, null, 5, [], [], []]);
  assert.deepEqual([api.packing('nothing'), api.packing('toString'), api.packing(5)], [null, null, null]);
  assert.equal(api.packing(null).id, 'kit-first-hours');
  for (const odd of [undefined, null, 5, 'nope', {}, []]) assert.deepEqual([api.setHave(odd, true), api.setSwap(odd, odd)], [null, null]);
});

/** Two suits from the counter TDD, a backpack for each, the pair for the cold, and medicine and meals. */
const WEAR = { light: 100, medium: 300 };
const worn = (kind, weight, facts = {}) => ({ kind, ...(weight && { weight }), name: `${weight ?? 'thin'} ${kind}`, store: 1000, cold: -30, hot: 60, less: 5, looks: [[`k-${weight}-${kind}`, `${weight ?? 'thin'} ${kind}`]], ...facts });
const SUITS = [...Object.keys(WEAR).flatMap((w) => ['helmet', 'torso', 'arms', 'legs', 'backpack'].map((kind) => worn(kind, w, { less: w === 'light' ? 20 : 30 }))), worn('undersuit', null), ...['undersuit', 'helmet'].map((kind) => worn(kind, 'heavy', { name: `Novikov ${kind}`, cold: -225, hot: 75, less: 40, looks: [[`k-heavy-${kind}`, `Novikov ${kind}`]] }))];
const pen = (name, cure, drug) => ({ kind: 'medicine', name, cure, drug, looks: [[`k-${name}`, name]] });
const meal = (name, food, water) => ({ kind: water > food ? 'drink' : 'food', name, food, water, looks: [[`k-${name}`, name]] });
const MEDS = [pen('MedPen (Hemozal)', 'Coagulant', 30), pen('OxyPen', 'Oxygen', 0), pen('OpioPen', 'Painkiller', 15), pen('BoostPen', 'GoPill', 15), pen('AdrenaPen Xtra', 'AdrenalineT2', 15), pen('AdrenaPen', 'Adrenaline', 15), meal('Bar', 60, 0), meal('Water', 0, 44), meal('Flow', 30, 34), meal('Feast', 90, 90)];
const PENS = { 'MedPen (Hemozal)': 265, OxyPen: 260, OpioPen: 240 };
const sells = (names, price, key = 'tdd') => names.map((name) => gear(name, key, { buy: typeof price === 'function' ? price(name) : price[name], id: `k-${name}` }));
const wardrobe = ({ suits = [], ...o } = {}) => packer({
  things: [...SUITS.filter((l) => l.weight !== 'heavy').map((l) => gear(l.name, 'tdd', { buy: WEAR[l.weight] ?? 50, id: l.looks[0][0] })), ...SUITS.filter((l) => l.weight === 'heavy').map((l) => gear(l.name, 'arc', { buy: 9000, id: l.looks[0][0] })), ...sells(Object.keys(PENS), PENS),
    ...sells(['OxyPen'], { OxyPen: 100 }, 'ruin'), ...sells(['BoostPen'], { BoostPen: 0 }), ...sells(['Bar', 'Water', 'Flow', 'Feast'], { Bar: 14, Water: 4, Flow: 5, Feast: 80 }), ...(o.things ?? [])],
  more: { gameKit: { guns: [{ kind: 'pistol', name: 'Gun', looks: [['i-gun', 'Gun']] }], suits: [...SUITS, ...suits], meds: MEDS } }, ...without(o, 'things'),
});
function without(o, key) { const { [key]: _, ...rest } = o; return rest; }

test('a whole suit by its class, and to start with the one the money pays', () => {
  const { api } = wardrobe();
  const light = api.suit('light');
  assert.deepEqual([light.weight, light.whole, light.cost, light.less, light.shop, light.here, light.parts.map((p) => p.slot)], ['light', true, 450, 20, 'TDD', true, ['helmet', 'torso', 'arms', 'legs', 'undersuit']]);
  assert.deepEqual([api.suit('medium').cost, api.suit('heavy'), api.suit('super'), api.suit('nothing')], [1250, null, null, null], 'nobody has a whole heavy one');
  assert.deepEqual([api.suit('cold').parts.map((p) => p.name), api.suit('cold').place, api.suit('cold').cost], [['Novikov undersuit', 'Novikov helmet'], AT.arc, 18000]);
  assert.deepEqual([light.pack.name, api.suit('medium').pack.name, api.suit('cold').pack], ['light backpack', 'medium backpack', null], 'a backpack this suit can carry');
  const start = (money) => { const s = wardrobe({ money }).api.suit(); return [s.weight, s.whole, s.cost, s.lacks]; };
  assert.deepEqual([start(100000), start(1249), start(449), start(20)], [['medium', true, 1250, null], ['light', true, 450, null], ['light', false, 150, null], ['light', false, 150, 130]], 'at the least a helmet and an undersuit');
  assert.deepEqual(start(null), ['medium', true, 1250, null], 'nobody told how much money there is');
  assert.equal(light.short, 'Area 18', 'the short name of the place, as in every offer');
  const other = api.suit('light', { parts: { helmet: 'k-medium-helmet' } });
  assert.deepEqual([other.cost, other.parts[0].name], [650, 'medium helmet']);
  for (const s of [light, api.suit(), other, api.suit('cold')]) assert.deepEqual(structuredClone(s), s);
});
test('the undersuit and the helmet of the first day are not in the sum of a suit, nor is what was ticked', () => {
  const START = { 'TCS-4 Undersuit': 40, 'Horizon Helmet': 90 };
  const first = (o) => wardrobe({ suits: [worn('undersuit', null, { name: 'TCS-4 Undersuit', looks: [['k-TCS-4 Undersuit', 'TCS-4 Undersuit'], ['k-red', 'TCS-4 Undersuit Red']] }), worn('helmet', 'light', { name: 'Horizon Helmet', looks: [['k-Horizon Helmet', 'Horizon Helmet']] })], things: sells(Object.keys(START), START), ...o }).api;
  const api = first();
  const haves = (s) => s.parts.map((p) => p.have);
  const light = api.suit('light');
  assert.deepEqual([light.cost, light.shops[0].n, haves(light)], [300, 3, ['start', null, null, null, 'start']]);
  assert.deepEqual([api.suit('medium').cost, haves(api.suit('medium'))], [1200, [null, null, null, null, 'start']], 'a light helmet is none of a medium suit');
  assert.deepEqual([first({ money: 1200 }).suit().weight, first({ money: 299 }).suit()].map((s) => (s.parts ? [s.whole, s.cost, s.lacks, haves(s)] : s)), ['medium', [false, 0, null, ['start', 'start']]], 'whoever cannot pay a suit has these two');
  assert.deepEqual(['k-TCS-4 Undersuit', 'k-Horizon Helmet'].map((id) => { api.setHave(id, false); return api.suit('light').cost; }), [340, 430], 'the ticks of the packing lists');
  for (const kind of ['torso', 'legs']) api.addStash(`medium ${kind}`, 'Lorville', 1);
  for (const kind of ['torso', 'arms']) api.setHave(`k-medium-${kind}`, true);
  const medium = api.suit('medium');
  assert.deepEqual([medium.cost, haves(medium)], [640, [null, { place: 'Lorville' }, { place: null }, null, null]]);
  assert.deepEqual(medium.parts.map((p) => p.stash), [[], [{ place: 'Lorville', amount: 1 }], [], [{ place: 'Lorville', amount: 1 }], []], 'what only lies somewhere is told, as on a packing list');
  assert.deepEqual([medium.pack.have, medium.pack.name], [null, 'medium backpack']);
  for (const id of ['k-medium-helmet', 'k-medium-legs', 'k-medium-backpack', 'k-TCS-4 Undersuit']) api.setHave(id, true);
  const all = api.suit();
  assert.deepEqual([all.weight, all.whole, all.cost, all.lacks, all.shop, all.shops, all.guided, all.pack.have], ['medium', true, 0, null, null, [], null, { place: null }], 'nothing is left to buy');
  for (const s of [light, medium, all]) assert.deepEqual(structuredClone(s), s);
});
test('each trouble has the plain medicine against it, and one shop that has them all', () => {
  const { api } = wardrobe();
  const { rows, one, limit, all } = api.cures();
  assert.deepEqual(rows.map((r) => [r.cure, r.trouble, r.name, r.sold, r.offer?.cost ?? null, r.drug]), [
    ['Coagulant', 'Hurt, bleeding', 'MedPen (Hemozal)', true, 265, 30], ['Oxygen', 'No air', 'OxyPen', true, 260, 0], ['Painkiller', 'Cannot walk', 'OpioPen', true, 240, 15], ['Adrenaline', 'Shaky aim', 'AdrenaPen', false, null, 15], ['GoPill', 'Three at once', 'BoostPen', false, null, 15],
  ]);
  assert.deepEqual([one.shop, one.cost, one.n, limit, all], ['TDD', 765, 3, 50, 6]);
  assert.equal(rows[4].get.how, 'nobody');
  assert.deepEqual(structuredClone(api.cures()), api.cures());
  const lost = wardrobe({ here: null }).api.cures();
  assert.deepEqual([lost.rows[1].offer.price, lost.one.minutes], [260, null], 'without a place the shop that has them all');
});
test('medicine and tools keep to the own star system while the guide is on, and can be asked for everywhere', () => {
  const pens = wardrobe({ things: sells(['DetoxPen'], { DetoxPen: 90000 }) }).api;
  const few = ['Pyro RYT Multi-Tool', 'TruHold Tractor Beam Attachment'];
  const kit = packer({ things: [...shelf(Object.fromEntries(few.map((n) => [n, 50000]))), ...shelf(Object.fromEntries(few.map((n) => [n, 400])), 'ruin')] }).api;
  const crates = (o) => { const t = kit.tools(o); return [t.rows[0].cost, t.rows[0].top.system, t.guided]; };
  assert.deepEqual([crates(), pens.cures().guided], [[800, 'Pyro', null], null]);
  for (const api of [kit, pens]) api.coachSet({ on: true, asked: true });
  assert.deepEqual([crates(), crates({ guided: false })], [[100000, 'Stanton', 'Stanton'], [800, 'Pyro', null]]);
  assert.equal(pens.cures().guided, null, 'the same answer as without the guide');
});
test('three meals that are here, fresh and cheap', () => {
  const { api } = wardrobe();
  assert.deepEqual(api.cures().meals.map((m) => [m.most, m.name, m.food, m.water, m.offer.cost]), [['both', 'Flow', 30, 34, 5], ['water', 'Water', 0, 44, 4], ['food', 'Bar', 60, 0, 14]], 'the feast fills more, but for 80');
  assert.deepEqual(wardrobe({ here: AT.arc }).api.cures().meals.map((m) => m.offer.place), [AT.tdd, AT.tdd, AT.tdd], 'where nothing is sold the nearest place answers');
});

const HEADS = { 'Pyro RYT Multi-Tool': 413, 'TruHold Tractor Beam Attachment': 450, 'OreBit Mining Attachment': 319, 'Cambio-Lite SRT Attachment': 375, 'Cambio-Lite SRT Canister': 275, 'MaxLift Tractor Beam': 19175 };
test('a tool for each task: tool, head and what it needs to run, from one place', () => {
  const { api } = packer({ things: shelf(HEADS) });
  const { rows, multi, lists, first } = api.tools();
  const by = (task) => rows.find((r) => r.task === task);
  assert.deepEqual(['Move crates', 'Mine by hand', 'Strip and repair hulls', 'Big, heavy crates'].map((t) => [by(t).cost, by(t).top.here, by(t).sold]), [[863, true, true], [732, true, true], [1063, true, true], [19175, true, true]]);
  assert.deepEqual(by('Strip and repair hulls').pieces.map((p) => [p.role, p.name, p.price, p.ticked]), [['tool', 'Pyro RYT Multi-Tool', 413, false], ['head', 'Cambio-Lite SRT Attachment', 375, false], ['refill', 'Cambio-Lite SRT Canister', 275, false]]);
  assert.deepEqual([by('Cut').sold, by('Cut').cost, by('Cut').missing], [false, null, ['OxyTorch Cutter Attachment']], 'no sum with a piece missing');
  assert.deepEqual([multi.name, multi.ticked, first, by('Move crates').help], ['Pyro RYT Multi-Tool', false, 'Move crates', 'use-tractor-beam']);
  assert.deepEqual(lists.map((l) => l.label), ['Knives, grenades, flares', 'Sights, barrels, lights, magazines', 'Gadgets for mining']);
  assert.deepEqual(structuredClone(api.tools()), api.tools());
  api.setHave(multi.id, true);
  const mine = api.tools();
  assert.deepEqual([mine.multi.ticked, mine.rows.slice(0, 3).map((r) => r.cost)], [true, [450, 319, 650]], 'who has the Multi-Tool pays only for the head');
  api.setHave(by('Move crates').pieces[1].id, true);
  assert.deepEqual([api.tools().rows[0].cost, api.tools().rows[0].owned], [0, true]);
});
test('the first task goes by the running job, then by what the player likes', () => {
  const { api } = packer({ things: shelf(HEADS), more: { wikiMissions: [mission('strip', 'Strip it', { type: 'Salvage' })] } });
  const first = (job) => { api.game = () => ({ now: { job } }); return api.tools().first; };
  assert.deepEqual([first(null), first({ id: 'strip', title: 'x' }), first({ id: null, title: 'Medical Rescue' })], ['Move crates', 'Strip and repair hulls', 'Heal others']);
  api.coachSet({ likes: ['racing', 'mining'] });
  assert.equal(first(null), 'Mine by hand');
});
