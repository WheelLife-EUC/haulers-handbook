'use strict';
// The page of a shop for gear: which prices are read off it, and which are not. The lines are what Windows read on real pages, the same as in matcher.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readShop, isShop } = require('../src/hover/shops');
const { isKiosk, createKioskReader } = require('../src/hover/kiosk');
const { createMatcher } = require('../src/hover/matcher');

const page = (text) => text.trim().split('\n').map((l) => { const [, t, x, y, w, h] = l.trim().match(/^(.*) @(\d+),(\d+),(\d+)x(\d+)$/); return { text: t, x: +x, y: +y, w: +w, h: +h }; });
const SHOP = page(`
  CHOOSE CATEGORY @134,377,300x21
  ALL CATEGORIES @150,422,268x27
  ARCLIGHT PISTOL BATTERY [30 CAPI @1847,351,701x38
  Item Type: Battery @1845,420,190x20
  Capacity: 30 @1846,443,126x20
  This plasma cell has enough capacity for the Klaus b Werner Arclight @1846,492,703x23
  A03 SNIPER RIFLE MAGAZINE @417,534,458x24
  ARCLIGHT PISTOL BATTERY 130 @1260,535,453x26
  CAPI @1261,568,66x25
  Volume: 610 pscu @417,600,225x27
  Volume: go pscu @1259,600,207x28
  Ä 273 @1273,685,124x34
  Ä 396 @432,686,137x35
  QUICK BUY @1039,780,148x25
  QUICK BUY @187,783,153x25
  ARLINGTON RIFLE MAGAZINE @1262,854,429x24
  ARGUS HELMET YELLOW/GREY @420,858,473x26
  (20 CAPI @1262,888,126x27
  Volume: @419,893,93x20
  pscu @617,893,66x26
  Volume: 480 pscu @1262,920,223x26
  Ä 248 @1275,1004,130x35
  1,472 @481,1012,113x40
  QUICK BUY @1040,1101,147x26
  QUICK BUY @188,1110,155x27
  ATZKAV SNIPER RIFLE @1263,1172,322x27
  ARROWHEAD SNIPER RIFLE @422,1183,421x29
  18 CAPI @1263,1208,105x26
  BATTERY 116 CAPI @422,1218,266x27
  Volume: 4BD pscu @1263,1239,222x25
  Volume: @422,1254,94x21
  Ä 471 @1276,1323,117x35
  Ä 520 @435,1338,140x36
  QUICK BUY @1042,1421,147x27`);
const names = createMatcher(['A03 Sniper Rifle Magazine (15 Cap)', 'Arclight Pistol Battery (30 Cap)', 'Argus Helmet Yellow/Grey', 'Arlington Rifle Magazine (20 Cap)', 'Arrowhead Sniper Rifle', 'Arrowhead Sniper Rifle Battery (16 Cap)', 'Atzkav Sniper Rifle', 'Atzkav Sniper Rifle Battery (8 Cap)'].map((name) => ({ id: name, name })));
const read = (lines, identify = (l, at) => names.match(l, at)) => readShop(lines, { identify });
const prices = (lines) => read(lines).cards.map((c) => [c.id, c.price]).sort();
const swap = (from, to) => SHOP.map((l) => (l.text === from ? { ...l, ...to } : l));

test('each card that was read whole gives its price, as one the player pays', () => {
  const got = read(SHOP);
  assert.equal(got.open, true);
  assert.deepEqual(prices(SHOP), [['A03 Sniper Rifle Magazine (15 Cap)', 396], ['Arclight Pistol Battery (30 Cap)', 273], ['Arlington Rifle Magazine (20 Cap)', 248]]);
  assert.ok(got.cards.every((c) => c.side === 'buy'));
  assert.deepEqual(got.area, { x: 187, y: 534, w: 1526, h: 593 }, 'the picture has these cards and nothing else of the screen');
});
test('what is not sure is left out: the sign of the money, the button or half of the name was not read', () => {
  const ids = read(SHOP).cards.map((c) => c.id);
  assert.ok(!ids.includes('Argus Helmet Yellow/Grey'), '"1,472" without its sign may have lost a digit with it');
  assert.ok(!ids.some((id) => /^A(?:tzkav|rrowhead)/.test(id)), 'half a name, and a card without its button');
  assert.deepEqual(prices(swap('1,472', { text: 'Ä 1,472', x: 433, w: 161 })).find(([id]) => /Argus/.test(id)), ['Argus Helmet Yellow/Grey', 1472]);
  assert.deepEqual(prices([...SHOP, ...page('QUICK BUY @190,1430,150x27')]).find(([id]) => /Arrow/.test(id)), ['Arrowhead Sniper Rifle Battery (16 Cap)', 520]);
});
test('a price that lost or won a digit does not fit the width of its line', () => {
  for (const text of ['Ä 72', 'Ä 1472', 'Ä 1,4', 'A 27,3', 'Ä 2,730', 'Ä Z73', 'S 273', '4 273', '4273', '273', 'Ä 273 5']) assert.equal(prices(swap('Ä 273', { text })).some(([id]) => /Arclight/.test(id)), false, text);
  for (const text of ['Ä 273', 'A 273', '¤ 273', 'Ä273']) assert.deepEqual(prices(swap('Ä 273', { text })).find(([id]) => /Arclight/.test(id)), ['Arclight Pistol Battery (30 Cap)', 273], text);
  const [card] = read(swap('Ä 273', { text: 'Ä 27S' })).cards.filter((c) => /Arclight/.test(c.id));
  assert.deepEqual([card.price, card.unsure], [275, true], 'a letter for a digit counts only where that is the known price');
});
test('two prices on one card, one thing on two cards or a page that also buys say nothing', () => {
  assert.equal(prices([...SHOP, ...page('Ä 299 @1273,700,124x34')]).some(([id]) => /Arclight/.test(id)), false);
  const twice = SHOP.map((l) => (/^ARLINGTON/.test(l.text) ? { ...l, text: 'ARCLIGHT PISTOL BATTERY 130', w: 453 } : l.text === '(20 CAPI' ? { ...l, text: 'CAPI', w: 66 } : l));
  assert.equal(prices(twice).some(([id]) => /Arclight/.test(id)), false);
  assert.deepEqual(read([...SHOP, ...page('QUICK SELL @187,1430,153x25')]).cards, []);
});
test('without the button that says the player pays, nothing is read', () => {
  const lines = SHOP.map((l) => (l.text === 'QUICK BUY' ? { ...l, text: 'SELL' } : l));
  assert.deepEqual(read(lines), { open: false, cards: [], area: null });
  assert.equal(isShop(lines), false);
  assert.equal(isShop(SHOP), true);
  assert.equal(isKiosk(SHOP), false);
  assert.equal(isShop(page('AVAILABLE CARGO SIZE cscU) @1982,651,237x15\nPARTY FAVORS @1794,580,153x19')), false);
});
test('the same page in half the size gives the same prices', () => {
  const lines = page(`
    ATZKAV SNIPER RIFLE BATTERY @632,585,229x15
    ARROWHEAD SNIPER RIFLE @210,591,211x13
    18 CAPI @631,604,52x13
    BATTERY 116 CAPI @211,609,133x14
    Volume @632,620,42x10
    pscu @711,620,32x12
    Volume: 480 pscu @210,626,117x13
    Ä 471 @638,662,58x18
    520 @242,669,46x18
    QUICK BUY @520,710,74x14
    BUY @145,719,27x11`);
  assert.deepEqual(prices(lines), [['Atzkav Sniper Rifle Battery (8 Cap)', 471]]);
});
test('while the page is open it is read again and again, and two looks have to agree', async () => {
  const took = [];
  let looks = 0;
  const reader = createKioskReader({
    signs: isShop, may: () => true, usual: () => null, sure: 1, next: 1, enough: 3,
    read: async () => { looks++; return { ...read(swap('Ä 273', { text: looks === 1 ? 'Ä 278' : 'Ä 273' })), lines: SHOP }; }, take: async (facts) => { took.push(...facts); },
  });
  reader.saw(page('BUY @10,10,40x20'));
  assert.equal(reader.open(), false);
  reader.saw(SHOP);
  for (let i = 0; i < 400 && reader.open(); i++) await new Promise((r) => { setTimeout(r, 5); });
  assert.deepEqual(took.filter((f) => /Arclight/.test(f.id)).map((f) => [f.price, f.side]), [[273, 'buy']]);
  assert.equal(took.length, 3);
});
