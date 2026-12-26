'use strict';
// The card of the panel over the game and the rows of the search. They name the shops that worth() and offers() name, whatever report stands first in a list.
const test = require('node:test');
const assert = require('node:assert/strict');
const you = require.resolve('../src/api/you');
const part = require(you);
let inside = null; // of the service that was made last, to say where the game has the player
require.cache[you].exports = (ctx) => { inside = ctx; return part(ctx); };
const { market, price, gear, AT, idOf, NOW, DAY } = require('./market.cjs');

const told = (o) => o && [o.place.split(' ')[0], o.price];
const id = 'commodity|gold';
const AREA18 = { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW };
/** Somebody in Area 18. With `here` the game says so, too. */
function stand(world, { here = null, guided = false } = {}) {
  const made = market(world);
  made.api.setSettings({ at: AREA18 });
  if (here) inside.game.here = () => ({ at: AT[here], system: 'Stanton', around: false, live: true, seen: NOW });
  if (guided) made.api.coachSet({ on: true, asked: true });
  return made;
}
/** A field that is too small for the ship pays most, a shop that is full even more, the one in Pyro hardly more than the best on this side, and one report is stale. */
const GOLD = [
  price('Gold', 'tiny', { sell: 120 }), price('Gold', 'hur', { sell: 130, code: 7 }), price('Gold', 'ruin', { sell: 108 }), price('Gold', 'arc', { sell: 100 }), price('Gold', 'cru', { sell: 95, days: 20 }), price('Gold', 'tdd', { sell: 90 }), price('Gold', 'samson', { sell: 200, days: 90 }),
  price('Gold', 'ash', { buy: 10, stock: 90 }), price('Gold', 'cru', { buy: 40, stock: 90 }),
];

test('the card of the panel names the shops of the page: first the answer, then the other places that count', () => {
  const { s, api } = stand({ prices: GOLD });
  const [card, page] = [s.card(id), api.worth(id)];
  assert.deepEqual([card.sell.map(told), told(card.buy), card.profit, card.guided], [[['ARC-L1', 100], ['Ruin', 108], ['Area', 90]], ['Orison,', 40], 60, null]);
  assert.deepEqual([told(card.sell[0]), told(card.buy)], [told(page.best), told(page.buy.pick)]);
  assert.deepEqual([card.sells, card.offers.length], [7, 7], 'all reports still count');
  assert.deepEqual(structuredClone(card), card);
});

test('with "Guide me" on the card keeps to the own star system as the page does, and counts the places there', () => {
  const prices = [...GOLD, price('Gold', 'ash', { sell: 500 })];
  const { s, api } = stand({ prices }, { guided: true });
  const [card, page] = [s.card(id), api.worth(id)];
  assert.deepEqual([card.sell.map(told), told(card.buy), card.guided], [[['ARC-L1', 100], ['Area', 90], ['HUR-L1', 130]], ['Orison,', 40], 'Stanton'], 'what is full comes after those that take it');
  assert.deepEqual([told(card.sell[0]), card.guided], [told(page.best), page.guided]);
  assert.deepEqual([card.sells, new Set(card.offers.map((o) => o.system)).size], [6, 1]);
  assert.deepEqual(told(stand({ prices }).s.card(id).sell[0]), ['Ashland,', 500]);
});

test('where no report counts the card has the last one first, as the page has', () => {
  const { s, api } = stand({ prices: [price('Gold', 'arc', { sell: 100, days: 3, code: 7 }), price('Gold', 'tdd', { sell: 90, days: 2, code: 7 }), price('Tin', 'arc', { sell: 5, days: 90 })] });
  assert.deepEqual([s.card(id), api.worth(id)].map((x) => told(x.last ?? x.sell[0])), [['Area', 90], ['Area', 90]]);
  assert.deepEqual([s.card(id).profit, told(s.card('commodity|tin').sell[0])], [null, ['ARC-L1', 5]]);
});

test('what is paid right here stands beside the answer, and takes its place only where the page says so, too', () => {
  const card = (prices, more) => { const c = stand({ prices, ...more }, { here: 'tdd' }).s.card(id); return [told(c.sell[0]), told(c.here)]; };
  const arc = price('Gold', 'arc', { sell: 100 });
  assert.deepEqual(card([arc, price('Gold', 'tdd', { sell: 100 })]), [['Area', 100], ['Area', 100]]);
  assert.deepEqual(card([arc, price('Gold', 'tdd', { sell: 90 })]), [['ARC-L1', 100], ['Area', 90]]);
  assert.deepEqual(card([arc, price('Gold', 'tdd', { sell: 150, code: 7 })]), [['ARC-L1', 100], ['Area', 150]], 'it is full, and the looks say so');
  assert.deepEqual(card([arc, price('Gold', 'tdd', { sell: 80, days: 20 })]), [['ARC-L1', 100], ['Area', 80]], 'an older report');
  assert.deepEqual(card([arc, price('Gold', 'tdd', { sell: 150, days: 20 })]), [['ARC-L1', 100], null], 'one that says more would send the player to the wrong counter');
  assert.deepEqual(card([price('Gold', 'hur', { sell: 100 }), price('Gold', 'tdd', { sell: 100 })], { illegal: ['Gold'] }), [['HUR-L1', 100], null], 'there is no security there');
  assert.deepEqual(card([arc]), [['ARC-L1', 100], null]);
});

test('a ship is bought and rented where the page says', () => {
  const vehicle = { id_vehicle: 50, vehicle_name: 'Hauler', date_modified: Math.floor((NOW - DAY) / 1000) };
  const more = { uexVehicleBuy: [{ ...vehicle, id_terminal: idOf.ash, price_buy: 999000 }, { ...vehicle, id_terminal: idOf.arc, price_buy: 1000000 }], uexVehicleRent: [{ ...vehicle, id_terminal: idOf.ash, price_rent: 9000 }, { ...vehicle, id_terminal: idOf.tdd, price_rent: 9500 }] };
  const { s, api } = stand({ more });
  const card = s.card('hauler');
  assert.deepEqual([told(card.buy), told(card.rent)], [['ARC-L1', 1000000], ['Area', 9500]]);
  assert.deepEqual(['buy', 'rent'].map((side) => told(api.offers('hauler', { side }).first)), [told(card.buy), told(card.rent)]);
});

test('the rows of the search and of the two lists have the same shops', () => {
  const things = [gear('Coda Pistol', 'arc', { sell: 50, id: 'coda' }), gear('Coda Pistol', 'tdd', { sell: 70, days: 20, id: 'coda' }), gear('Coda Pistol', 'ash', { buy: 400, id: 'coda' }), gear('Coda Pistol', 'hur', { buy: 450, id: 'coda' }), gear('Old Boots', 'arc', { sell: 900, days: 90, id: 'boots' })];
  const { api } = stand({ prices: GOLD, things });
  const brief = (r) => [r.name, told(r.sell), told(r.best), told(r.buy), r.guided];
  const coda = ['Coda Pistol', ['ARC-L1', 50], ['ARC-L1', 50], ['HUR-L1', 450], null];
  assert.deepEqual(['gold', 'coda'].map((q) => api.search(q, { sell: true }).map(brief)), [[['Gold', ['ARC-L1', 100], ['ARC-L1', 100], ['Orison,', 40], null]], [coda]]);
  assert.deepEqual(['gold', 'coda', 'boots'].map((q) => api.search(q).map((r) => [told(r.sell), told(r.buy)])), [[[['ARC-L1', 100], ['Orison,', 40]]], [[['ARC-L1', 50], ['HUR-L1', 450]]], [[['ARC-L1', 900], null]]]);
  assert.deepEqual(api.sellable().map(brief), [coda, ['Old Boots', ['ARC-L1', 900], null, null, null]], 'what has only an old report stands last');
  assert.deepEqual(api.cargo().map((r) => [...brief(r).slice(0, 4), r.profit, r.profitAt]), [['Gold', ['ARC-L1', 100], ['ARC-L1', 100], ['Ashland,', 10], 90, NOW - DAY]], 'here the best price at both ends is meant');
});

test('with "Guide me" on the lists keep to the own star system, too', () => {
  const { api } = stand({ prices: [...GOLD, price('Gold', 'ash', { sell: 500 })] }, { guided: true });
  const brief = (r) => [told(r.sell), told(r.buy), r.guided, r.profit];
  assert.deepEqual([api.cargo(), api.cargo({ guided: false })].map(([r]) => brief(r)), [[['ARC-L1', 100], ['Orison,', 40], 'Stanton', 60], [['Ashland,', 500], ['Ashland,', 10], null, 490]]);
  assert.deepEqual([api.search('gold'), api.search('gold', { guided: false })].map(([r]) => told(r.sell)), [['ARC-L1', 100], ['Ashland,', 500]]);
});

test('what a material is for is counted by kind, in the words of the blueprints', () => {
  const plan = (uuid, name, type, scu = 0.1) => ({ uuid, outputUuid: `u-${uuid}`, name, seconds: 60, time: '1 minute', isDefault: false, missionCount: 0, type, ingredients: [{ name: 'Gold', uuid: null, scu, count: null }] });
  const wikiBlueprints = [plan('p1', 'Pike', 'Weapon Gun'), plan('p2', 'Alba Helmet', 'Char_Armor_Helmet'), plan('p3', 'Vigil Helmet', 'Char_Armor_Helmet'), plan('p4', 'Frost', 'Cooler'), ...Array.from({ length: 14 }, (_, i) => plan(`c${i}`, `Core ${i}`, 'Shield', 2))];
  const { api } = stand({ prices: GOLD, more: { wikiBlueprints } });
  const { usedIn } = api.entry(id);
  assert.deepEqual([usedIn.count, usedIn.list.length, usedIn.kinds], [18, 12, [{ what: 'Shield', count: 14 }, { what: 'Helmet', count: 2 }, { what: 'Cooler', count: 1 }, { what: 'Ship gun', count: 1 }]], 'all of them are counted, the list is cut');
  const { rows } = api.blueprints({ material: usedIn.key, limit: 500 });
  for (const { what, count } of usedIn.kinds) assert.equal(rows.filter((b) => b.what === what).length, count, what);
  assert.deepEqual(stand({ prices: GOLD }).api.entry(id).usedIn, { count: 0, kinds: [], list: [], key: null });
});

test('a sold-out seller and an old price bring no gain', () => {
  const gain = (...prices) => stand({ prices }).api.cargo().map((r) => r.profit)[0];
  const sell = price('Gold', 'arc', { sell: 100 });
  assert.deepEqual([gain(sell, price('Gold', 'cru', { buy: 40, stock: 9 })), gain(sell, price('Gold', 'cru', { buy: 40, code: 1 })), gain(sell, price('Gold', 'cru', { buy: 40, stock: 9, days: 90 })), gain(sell, price('Gold', 'cru', { buy: 100, stock: 9 })), gain(sell)], [60, null, null, null, null]);
});
