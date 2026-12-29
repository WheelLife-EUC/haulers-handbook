'use strict';
// The terminal for cargo: what a card says, when nothing is said, and which looks count. The lines are those of a real page (test/matcher.test.js), the rest is made from them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readKiosk, isKiosk, createWitness, createKioskReader } = require('../src/hover/kiosk');
const { createMatcher } = require('../src/hover/matcher');

const page = (text) => text.trim().split('\n').map((row) => { const [, words, at] = /^\s*(.*) @([\d,x]+)$/.exec(row); const [x, y, size] = at.split(','); const [w, h] = size.split('x'); return { text: words, x: +x, y: +y, w: +w, h: +h }; });
const REAL = `
  SHOP INVENTORY @1704,268,176x17
  BUY @1724,321,37x18
  LOCAL MARKET VALUE @1906,321,227x18
  o SCU @2150,405,64x19
  COMPBOARD @1796,406,115x19
  OUT OF STOCK @1796,437,123x13
  Ä27 , OOO/SCU @2098,438,117x16
  AVAILABLE CARGO SIZE cscuj @1984,476,237x15
  ,.unr, @1537,502,38x9
  e @1732,580,19x17
  PARTY FAVORS @1794,580,153x19
  100 SCU @2123,580,88x19
  INVENTORY @1867,610,91x15
  Ä5, OOO/SCU @2106,613,106x15
  AVAILABLE CARGO SIZE cscU) @1982,651,237x15
  MAROK GEM @1793,754,115x19
  o SCU @2146,754,63x19
  OUT OF STOCK @1793,784,122x13
  n 60, OOO/SCU @2093,786,117x16
  AVAILABLE CARGO SIZE @1980,824,182x13
  LARANITE @1793,926,99x19
  831 SCU @2118,927,88x19
  HIGH INVENTORY @1791,957,142x13
  SOO/SCU @2137,959,70x15
  AVAILABLE CARGO SIZE @1978,997,182x12
  amnnoaa @1897,1020,319x35`;
const NAMES = ['Compboard', 'Party Favors', 'Marok Gem', 'Laranite', 'Gold'];
const matcher = createMatcher(NAMES.map((name) => ({ id: name.toLowerCase(), name })));
const only = { 'party favors': 'sell', 'marok gem': 'sell' }; // no shop in the lists sells these to players
const read = (text, sideOf = (id) => only[id] ?? null) => readKiosk(page(text), { identify: matcher.match, sideOf });
const line = ({ id, price, scu, status, side }) => [id, price, scu, status, side].join(' ');
const swap = (from, to) => { assert.ok(REAL.includes(from), from); return REAL.replace(from, to); };
const laranite = (text) => read(text).cards.find((c) => c.id === 'laranite') ?? null;

test('of the real page the three cards with a whole price count, and the one that lost digits does not', () => {
  const got = read(REAL);
  assert.equal(got.open, true);
  assert.deepEqual(got.cards.map(line), ['compboard 27000 0 1 sell', 'party favors 5000 100 4 sell', 'marok gem 60000 0 1 sell'], 'Laranite cost 8,500 there, and "SOO/SCU" is what was read');
  assert.deepEqual(got.cards.map((c) => c.sizes), [null, null, null]);
  assert.ok(got.area.x > 1690 && got.area.y > 380 && got.area.x + got.area.w < 2250 && got.area.y + got.area.h < 920, JSON.stringify(got.area));
});

test('a price has to be there from the sign to the end, and as wide as its digits', () => {
  const price = (text, w) => laranite(swap('SOO/SCU @2137,959,70x15', `${text} @${2207 - w},959,${w}x15`));
  assert.equal(line(price('¤8,500/SCU', 106)), 'laranite 8500 831 5 sell');
  assert.equal(line(price('Ä8, 5OO/SCU', 106)), 'laranite 8500 831 5 sell');
  assert.equal(line(price('o1,234,567/SCU', 148)), 'laranite 1234567 831 5 sell');
  for (const [text, w] of [
    ['8,500/SCU', 96], // the sign is missing, and with it maybe a digit
    ['58,500/SCU', 106], // the sign was taken for a digit
    ['S8,500/SCU', 106], ['B8,500/SCU', 106],
    ['Ä500/SCU', 106], // wider than what was read
    ['Ä8,500/SCU', 127], ['Ä8,50/SCU', 96], ['Ä8,5OOO/SCU', 117], ['Ä8,5G0/SCU', 106], ['Ä8,500', 64], ['Ä0/SCU', 53],
  ]) assert.equal(price(text, w), null, text);
  assert.deepEqual([price('Ä8,SOO/SCU', 106)].map((c) => [c.price, c.unsure]), [[8500, true]], 'an S may be a 5 or an 8');
  assert.deepEqual([price('Ä8.5K/SCU', 96), price('Ä1.2M/SCU', 96)].map((c) => [c.price, c.about]), [[8500, true], [1200000, true]], 'rounded on the screen');
});

test('the stock counts digit by digit, and has to fit what stands under the name', () => {
  const whole = swap('SOO/SCU @2137,959,70x15', '¤8,500/SCU @2101,959,106x15');
  const stock = (text) => { const got = read(whole.replace('831 SCU @2118', `${text} @2118`)).cards.find((c) => c.id === 'laranite'); return got?.scu ?? null; };
  assert.deepEqual(['831 SCU', '1,050 SCU', '1OO SCU'].map(stock), [831, 1050, 100]);
  assert.deepEqual(['83S SCU', '8B1 SCU', '050 SCU', '1,05 SCU', '1.2K SCU', 'SCU', 'o SCU'].map(stock), Array(7).fill(null), 'the last one says 0 beside HIGH INVENTORY');
  const level = (text, x = 1791) => { const got = read(whole.replace('HIGH INVENTORY @1791', `${text} @${x}`)).cards.find((c) => c.id === 'laranite'); return got ? got.status : 'none'; };
  assert.deepEqual(['VERY LOW INVENTORY', 'LOW INVENTORY', 'MEDIUM INVENTORY', 'HIGH INVENTORY', 'VERY HIGH INVENTORY', 'MAX INVENTORY'].map((x) => level(x)), [2, 3, 4, 5, 6, 7]);
  assert.equal(level('LOW INVENTORY', 1840), null, 'its first word may be lost');
  assert.deepEqual(['NEOIun INVENTORY', 'NEDIUM INVENTORY', 'NE-DIUM INVENTORY', 'VERY LOU INVENTORY', 'LOV INVENTORY'].map((x) => level(x)), [4, 4, 4, 2, 3], 'as the reader got them wrong on real pages');
  assert.equal(level('NEW INVENTORY'), null);
  assert.equal(level('OUT OF STOCK'), 'none', 'with 831 SCU beside it');
});

test('the side comes from goods that shops have on one side only, never from the words on the page', () => {
  assert.deepEqual(read(REAL, () => null).cards, [], 'nobody knows');
  assert.deepEqual(read(REAL, (id) => ({ ...only, laranite: 'buy' })[id] ?? null).cards, [], 'the goods contradict each other');
  assert.deepEqual([...new Set(read(REAL, () => 'buy').cards.map((c) => c.side))], ['buy']);
});

test('sizes count only when each was read', () => {
  const sizes = (text) => read(swap('AVAILABLE CARGO SIZE cscU) @1982,651,237x15', `AVAILABLE CARGO SIZE cscU) @1982,651,237x15\n  ${text} @1990,675,220x20`)).cards.find((c) => c.id === 'party favors').sizes;
  assert.deepEqual(['1 2 4 8', '1 2 4 8 16 24 32', '1 2 4 B', '1 24 8', '3 4'].map(sizes), [[1, 2, 4, 8], [1, 2, 4, 8, 16, 24, 32], null, null, null]);
});

test('other pages are none, also with cards that have such a line', () => {
  for (const text of ['Available: 4 @300,300,90x12', '1000 Avg. Q @300,300,90x12', 'SHOP INVENTORY @300,300,90x12', 'AVAILABLE @300,300,90x12']) {
    assert.deepEqual([readKiosk(page(text), { identify: matcher.match }).open, isKiosk(page(text))], [false, false], text);
  }
  assert.equal(isKiosk(page(REAL)), true);
});
test('the same goods twice on a page say nothing', () => {
  const twice = `${REAL}\n  PARTY FAVORS @1794,1100,153x19\n  70 SCU @2135,1100,76x19\n  Ä5, OOO/SCU @2106,1133,106x15\n  AVAILABLE CARGO SIZE cscU) @1982,1171,237x15`;
  assert.deepEqual(read(twice).cards.map((c) => c.id), ['compboard', 'marok gem']);
});

const gold = (more = {}) => ({ id: 'gold', name: 'GOLD', price: 6000, about: false, unsure: false, scu: 40, status: 3, side: 'sell', sizes: null, box: {}, ...more });
test('two looks have to say the same, and three where the price is far from the reported one', () => {
  const w = createWitness({ usual: () => 6100 });
  assert.deepEqual(w.see([gold()]), []);
  assert.equal(w.waits(), true);
  assert.deepEqual(w.see([gold()]).map(line), ['gold 6000 40 3 sell']);
  assert.deepEqual(w.see([gold()]), [], 'it is known by now');
  assert.equal(w.waits(), false);
  assert.deepEqual(w.see([gold({ scu: 30 })]), []);
  assert.deepEqual(w.see([gold({ scu: 40 })]), [], 'and back: nothing new');
  assert.deepEqual([w.see([gold({ price: 60000 })]), w.see([gold({ price: 60000 })])], [[], []]);
  assert.deepEqual(w.see([gold({ price: 60000 })]).map((f) => f.price), [60000]);
  const none = createWitness();
  none.see([gold({ price: 9 })]);
  assert.equal(none.see([gold({ price: 9 })]).length, 1, 'nobody ever reported one');
});
test('a look in between that sees the card otherwise, or not at all, starts anew', () => {
  const w = createWitness();
  w.see([gold()]); w.see([]);
  assert.deepEqual(w.see([gold()]), []);
  assert.deepEqual(w.see([gold({ price: 6001 })]), []);
  assert.deepEqual(w.see([gold({ price: 6001 })]).map((f) => f.price), [6001]);
});
test('how full the shelf is stays open until two looks say so, and comes later', () => {
  const w = createWitness();
  w.see([gold({ status: null })]);
  assert.deepEqual(w.see([gold()]).map((f) => f.status), [null]);
  assert.deepEqual(w.see([gold()]).map((f) => f.status), [3]);
  assert.deepEqual(w.see([gold({ status: 5 })]), []);
});
test('the gap before INVENTORY tells which word was lost, where only one is that long', () => {
  const level = (letters) => read(swap('HIGH INVENTORY @1791,957,142x13', `INVENTORY @${Math.round(1793 + (letters + 0.25) * 10.2)},957,91x13`).replace('SOO/SCU @2137,959,70x15', '¤8,500/SCU @2101,959,106x15')).cards.find((c) => c.id === 'laranite')?.status;
  assert.deepEqual([4, 5, 6, 7, 7.5, 8, 9, 10, 11].map(level), [null, null, null, 4, null, null, 2, 6, null]);
});
test('two looks that read the level count, also with others between them that could not, and not when they disagree', () => {
  const w = createWitness();
  const at = (status) => w.see([gold({ status })]).map((f) => f.status);
  assert.deepEqual([at(3), at(null), at(3), at(null)], [[], [null], [3], []]);
  assert.equal(w.waits(), false);
  const other = createWitness();
  const say = (status) => other.see([gold({ status })]).map((f) => f.status);
  assert.deepEqual([say(null), say(null), say(3)], [[], [null], []]);
  assert.equal(other.waits(), true, 'the level is still missing');
  assert.deepEqual([say(5), say(null), say(5)], [[], [], [5]]);
});
test('a look that misses a card takes one more, and two that miss it start anew', () => {
  const w = createWitness();
  assert.deepEqual([w.see([gold()]), w.see([]), w.see([gold()])], [[], [], []]);
  assert.equal(w.see([gold()]).length, 1);
  const gone = createWitness();
  gone.see([gold()]); gone.see([]); gone.see([]);
  assert.deepEqual(gone.see([gold()]), []);
  assert.equal(gone.see([gold()]).length, 1);
});
test('a nought before the price is the sign of the currency, and then the price counts only where it is the reported one', () => {
  const card = read(swap('n 60, OOO/SCU @2093', '060, OOO/SCU @2093')).cards.find((c) => c.id === 'marok gem');
  assert.deepEqual([card.price, card.unsure], [60000, true]);
});
test('a price with a letter for a digit counts only where it is the reported one', () => {
  for (const [known, times] of [[6000, 1], [5900, 0], [null, 0]]) {
    const w = createWitness({ usual: () => known });
    w.see([gold({ unsure: true })]);
    assert.equal(w.see([gold({ unsure: true })]).length, times, String(known));
  }
});

test('it looks again and again while the page is open, each second time in another size, and stops with the game', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const [sizes, took] = [[], []];
  let [on, open] = [true, true];
  const reader = createKioskReader({ may: () => on, read: async (small) => { sizes.push(small); return { open, cards: [gold()], area: { x: 1 }, lines: [] }; }, take: (facts, more) => { took.push([facts.length, more.area.x]); }, now: () => 5 });
  reader.saw(page('SHOP INVENTORY @1,1,9x9'));
  assert.equal(reader.open(), false);
  reader.saw(page(REAL));
  await settle();
  assert.deepEqual([sizes, took], [[false], []]);
  t.mock.timers.tick(700); await settle();
  assert.deepEqual([sizes, took], [[false, true], [[1, 1]]]);
  t.mock.timers.tick(700); await settle();
  assert.equal(sizes.length, 2, 'nothing is open any more, so it takes its time');
  t.mock.timers.tick(2300); await settle();
  assert.equal(sizes.length, 3);
  open = false;
  t.mock.timers.tick(3000); await settle(); t.mock.timers.tick(700); await settle();
  assert.equal(reader.open(), false, 'the page is closed');
  open = true; reader.saw(page(REAL)); await settle();
  on = false; t.mock.timers.tick(3000); await settle();
  assert.equal(reader.open(), false, 'the game is no longer in front');
  reader.saw(page(REAL));
  assert.equal(reader.open(), false);
});

test('a look that fails ends the visit, and the next rest of the mouse starts a new one', async () => {
  let fails = 1; const took = [];
  const card = { id: 'gold', name: 'GOLD', price: 5000, about: false, unsure: false, scu: 10, side: 'sell', status: 3, sizes: null, box: {} };
  const reader = createKioskReader({ may: () => true, read: async () => ({ open: true, cards: [card], area: null, lines: [] }), take: (facts) => { took.push(facts.length); }, usual: () => { if (fails-- > 0) throw new Error('no list'); return 5000; }, next: 1, sure: 1, enough: 2 });
  const rest = async () => { reader.saw([{ text: 'AVAILABLE CARGO SIZE' }]); await new Promise((go) => setTimeout(go, 80)); };
  await rest();
  assert.deepEqual([reader.open(), took], [false, []]);
  await rest();
  assert.deepEqual(took, [1]);
});

// The same terminal while the player buys, as it was on 2026-12-28: places and sizes are those of the real page, the words and numbers are made up. The name stands higher there, and the amount a line lower, under a label. On the left is the player's own cargo.
const at = (left, u, top) => (rows) => rows.map(([words, x, y, w, h]) => `  ${words} @${Math.round(left + x * u)},${Math.round(top + y * u)},${Math.round(w * u)}x${Math.round(h * u)}`).join('\n');
const shopCard = (top, name, amount, level, price, x = 2550) => at(x, 12.3, top)([['SHOP QUANTITY', 43.3, -10, 12.9, 1.55], [name, 10.8, -9.9, name.length * 1.4, 2.12], [amount, 56.1 - amount.replace(' ', '').length * 1.55, -7.7, amount.replace(' ', '').length * 1.55, 2.45], [level, 10.7, -6.3, level.length * 1.13, 1.55], [price, 56.2 - price.length * 1.16, -4, price.length * 1.16, 1.71], ['AVAILABLE CARGO SIZE (SCU)', 31.2, 0, 26, 1.55]]);
const ownCard = (top, name, amount, price) => at(528, 13.3, top)([[amount, 48.1, -11.2, 8, 1.88], [name, 11.6, -10.9, name.length * 1.4, 1.95], [price, 56.3 - price.length * 1.16, -8, price.length * 1.16, 1.5], ['MAX INVENTORY', 11.4, -7.9, 14.7, 1.5], ['AVAILABLE CARGO SIZE (SCU)', 31.2, 0, 26, 1.65]]);
const HEADS = '  SHOP INVENTORY @2546,434,242x24\n  BUY @2577,505,50x24\n  LOCAL MARKET VALUE @2822,508,303x26';
const buying = { compboard: 'buy', 'party favors': 'buy', gold: 'sell' };
const BUYING = [HEADS, ownCard(1017, 'GOLD', '96 SCU', '¤6,120/SCU'), shopCard(816, 'COMPBOARD', '1,250 SCU', 'MEDIUM INVENTORY', '¤2,750/SCU'), shopCard(1084, 'PARTY FAVORS', '9,800 SCU', 'NAX INVENTORY', '¤4,100/SCU')].join('\n');

test('while the player buys, the amount under its label counts, and their own cargo beside the list does not', () => {
  const got = read(BUYING, (id) => buying[id]);
  assert.equal(got.open, true);
  assert.deepEqual(got.cards.map(line), ['compboard 2750 1250 4 buy', 'party favors 4100 9800 7 buy']);
  assert.ok(got.area.x > 2400, 'the picture shows the list of the shop alone');
});
test('there too the amount has to be read whole, and a space after the comma is none', () => {
  const amounts = (text) => read(BUYING.replace('1,250 SCU', text), (id) => buying[id]).cards.find((c) => c.id === 'compboard')?.scu ?? null;
  assert.deepEqual([amounts('1, 250 SCU'), amounts(', 250 SCU'), amounts('1,25 SCU'), amounts('1,2S0 SCU')], [1250, null, null, null]);
});
test('without the heading of its list nobody knows whose cargo it is', () => {
  const got = read(BUYING.replace('SHOP INVENTORY', 'SH0'), (id) => buying[id]);
  assert.deepEqual([got.open, got.cards], [true, []]);
});
test('the page counts as open while the player still picks a place, before any goods are there', () => {
  const lines = page(HEADS);
  assert.deepEqual([isKiosk(lines), readKiosk(lines, { identify: matcher.match }).open], [true, true]);
});
