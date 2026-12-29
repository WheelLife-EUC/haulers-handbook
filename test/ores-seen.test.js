'use strict';
// Ore that is sold as it comes out of the rock: its prices seen at a kiosk count where mining is worked out, and never go to UEX, which has no word for such a report.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market, price, numberOf, idOf, TERMINALS, NOW, DAY } = require('./market.cjs');
const { slimCommodity } = require('../src/data/mining');
const { isSight, shopsOf } = require('../src/data/sights');
const { buildCatalog } = require('../src/data/catalog');
const { readKiosk } = require('../src/hover/kiosk');

const [RAW, GOLD, RMC] = ['commodity|gold ore', 'commodity|gold', 'commodity|recycled material composite'];
const counter = (id, key, name) => { const { key: _, ...t } = TERMINALS.find((x) => x.key === key); return { ...t, id, name: `Refinery Ore Sales - ${name}`, type: 'commodity_raw' }; };
const COUNTERS = [counter(301, 'arc', 'ARC-L1'), counter(302, 'hur', 'HUR-L1'), counter(303, 'ruin', 'Ruin Station')];
const ore = (name, id_terminal, sell, days = 24) => ({ id_commodity: numberOf(name), commodity_name: name, id_terminal, price_sell: sell, date_modified: Math.floor(NOW / 1000 - days * 86400) });
const ORES = () => [ore('Gold (Ore)', 301, 1932), ore('Gold (Ore)', 302, 1932), ore('Gold (Ore)', 303, 1900, 30)];
const PRICES = () => [price('Gold', 'arc', { sell: 31000, room: 90, days: 4 }), price('Gold', 'hur', { sell: 30000, room: 90, days: 4 }), price('Gold', 'ruin', { sell: 29000, room: 90, days: 4 }), price('Recycled Material Composite', 'arc', { sell: 7600, room: 90, days: 4 })];
function start({ at = 'HUR-L1', place = 'HUR-L1 Green Glade Station, Hurston', ...more } = {}) {
  const wiki = [['Gold (Ore)', 'Gold'], ['Raw Ice', 'Pressurized Ice']].map(([name, refined]) => slimCommodity({ name, refined_version: { name: refined }, methods: ['Ship'], tier: 'rare' }));
  const m = market({ prices: PRICES(), ores: ORES(), now: () => NOW, more: { uexTerminals: [...TERMINALS, ...COUNTERS], wikiCommodities: wiki, uexRefineryMethods: [{ id: 1, name: 'Dinyx Solventation', rating_yield: 3, rating_cost: 1, rating_speed: 1 }], ...more } });
  if (at) m.api.setSettings({ at: { place, name: at, system: 'Stanton', by: 'you', seen: NOW } });
  return m;
}
const fact = (id, name, cost, scu, status = null, side = 'sell') => ({ id, name, side, price: cost, scu, status, about: false, sizes: null });
const look = (m, ...facts) => m.s.takeKiosk(facts, { began: NOW, lines: [] });

test('a price for raw ore seen at its counter is the newest one, with its age, wherever mining is worked out', () => {
  const m = start();
  assert.deepEqual([m.api.ore('gold').rawPrice, m.api.refine('gold', 10).methods.length > 0], [1932, true]);
  look(m, fact(RAW, 'GOLD (ORE)', 2400, null));
  const o = m.api.ore('gold');
  assert.deepEqual([o.rawPrice, isSight(o.rawAt), Math.floor(o.rawAt)], [2400, true, NOW]);
  assert.deepEqual(o.rawSells.map((x) => [x.terminalId, x.price]).sort((a, b) => a[0] - b[0]), [[301, 1932], [302, 2400], [303, 1900]], 'it took the place of the old one');
  assert.equal(m.api.refine('gold', 10).methods[0].raw, 24000, 'Refine');
  assert.equal(m.api.ores({}).find((x) => x.key === 'gold').rawPrice, 2400, 'the list of ores');
  assert.equal(m.s.card(RAW).offers.find((x) => x.terminalId === 302).price, 2400, 'the panel');
  const [v] = m.api.seen().visits;
  assert.deepEqual([v.own.id, v.rows[0].price, v.rows[0].scu, v.rows[0].was.price], [302, 2400, null, 1932]);
  m.api.removeSeen(v.id, null);
  assert.deepEqual([m.api.ore('gold').rawPrice, m.api.ore('gold').rawSells.length], [1932, 3], 'taken back');
});
test('refined ore and what is salvaged count for mining as well', () => {
  const m = start({ at: 'ARC-L1', place: 'ARC-L1 Wide Forest Station, ArcCorp' });
  look(m, fact(GOLD, 'GOLD', 36000, 40, 4), fact(RMC, 'RECYCLED MATERIAL COMPOSITE', 9100, 12, 3));
  assert.deepEqual([m.api.ore('gold').refinedPrice, isSight(m.api.ore('gold').refinedAt), m.api.salvage().goods[0].best.price], [36000, true, 9100]);
  assert.equal(m.api.seen().visits[0].own.id, idOf.arc, 'the counter for cargo, not the one for ore');
});
test('a price for raw ore stays on this PC, and the page says so', async () => {
  const m = start({ at: null });
  const id = look(m, fact(RAW, 'GOLD (ORE)', 2400, 12, 3));
  m.api.setSeenShop(id, 302);
  const { visits: [v], ready } = m.api.seen();
  assert.deepEqual([v.rows[0].lack, v.ready, ready], ['raw', 0, 0]);
});
test('a counter for ore with amounts and levels tells nothing it does not know', () => {
  const { byId, list } = buildCatalog({ uexTerminals: [...TERMINALS, ...COUNTERS], uexCommodityPrices: PRICES(), uexRawPrices: ORES() }, NOW);
  assert.deepEqual([byId.get(RAW).sell[0].raw, byId.get(GOLD).sell[0].raw], [true, undefined]);
  assert.deepEqual([...shopsOf(list).values()].map((s) => [s.terminalId, s.raw ?? false]).sort((a, b) => a[0] - b[0]), [[idOf.arc, false], [idOf.hur, false], [idOf.ruin, false], [301, true], [302, true], [303, true]]);
});

// The card of a kiosk, as in test/kiosk.test.js. Whether the counter for ore looks like it, nobody has shown yet.
const CARD = ['SHOP INVENTORY @1704,268,176x17', 'LARANITE (RAW) @1793,926,150x19', '¤4,500/SCU @2101,959,106x15', 'AVAILABLE CARGO SIZE @1978,997,182x12'];
const lines = (rows) => rows.map((row) => { const [, text, at] = /^(.*) @([\d,x]+)$/.exec(row); const [x, y, size] = at.split(','); const [w, h] = size.split('x'); return { text, x: +x, y: +y, w: +w, h: +h }; });
const read = (rows, raw) => readKiosk(lines(rows), { identify: () => ({ id: 'x', raw }), sideOf: () => 'sell' }).cards.map((c) => [c.price, c.scu, c.side]);
test('raw ore without an amount on its card is still a price, cargo without one is not', () => {
  assert.deepEqual(read(CARD, true), [[4500, null, 'sell']]);
  assert.deepEqual(read(CARD, false), []);
  assert.deepEqual(read(['831 SCU @2118,927,88x19', ...CARD], true), [[4500, 831, 'sell']]);
  assert.deepEqual(read(['83S SCU @2118,927,88x19', ...CARD], true), [], 'an amount that was misread is no amount left out');
});

test('the names the game has for raw ore lead to what the lists call it', () => {
  const uexCommodities = [['Ice (Raw)', 1, 0], ['Stileron (Raw)', 1, 1], ['Hadanite', 1, 0], ['Gold (Ore)', 1, 1], ['Gold', 0, 0], ['Silicon', 0, 0], ['Ice', 0, 0]].map(([name, is_raw, is_refinable], i) => ({ id: i + 1, name, kind: 'Metal', is_raw, is_refinable }));
  const m = market({ prices: [], more: { uexCommodities, uexTerminals: TERMINALS } });
  const named = (text) => m.s.identify([{ text, x: 100, y: 100, w: text.length * 11, h: 18 }], { x: 120, y: 108 })?.id ?? null;
  assert.deepEqual(['RAW ICE', 'ICE (RAW)', 'STILERON (ORE)', 'HADANITE (RAW)', 'HADANITE', 'GOLD (RAW)', 'GOLD', 'SILICON', 'RAW SILICON', 'SILICON (RAW)'].map(named), ['commodity|ice raw', 'commodity|ice raw', 'commodity|stileron raw', 'commodity|hadanite', 'commodity|hadanite', RAW, GOLD, 'commodity|silicon', null, null], 'what is refined is never taken for the rock');
});
