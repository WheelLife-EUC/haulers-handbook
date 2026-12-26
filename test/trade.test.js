const test = require('node:test');
const assert = require('node:assert/strict');
const { findRoutes, bestSells, autoLoad } = require('../src/data/trade');
const { buildCatalog } = require('../src/data/catalog');
const { raw, NOW } = require('./fixture.cjs');
const c = buildCatalog(raw(), NOW);

test('load is the smallest of space, budget, stock and demand', () => {
  const r = (o) => findRoutes(c, { scu: 100, budget: 1e9, ...o }).find((x) => x.commodity === 'Agricium' && x.to.shop === 'TDD Area 18');
  assert.equal(r({}).scu, 30, 'demand is 30');
  assert.equal(r({ scu: 10 }).scu, 10);
  assert.equal(r({ budget: 16500 }).scu, 2);
  assert.equal(r({}).profit, 30 * 1500);
  assert.equal(r({}).cost, 30 * 8000);
});
test('a full terminal is not a destination', () => {
  assert.ok(!findRoutes(c, { scu: 10, budget: 1e9 }).some((x) => x.to.shop === 'Admin Ruin'));
});
test('illegal goods only when asked for', () => {
  assert.ok(!findRoutes(c, { scu: 10, budget: 1e9 }).some((x) => x.commodity === 'WiDoW'));
  assert.ok(findRoutes(c, { scu: 10, budget: 1e9, allowIllegal: true }).some((x) => x.commodity === 'WiDoW'));
});
test('no money or no space means no routes', () => {
  assert.deepEqual(findRoutes(c, { scu: 0, budget: 1e9 }), []);
  assert.deepEqual(findRoutes(c, { scu: 10, budget: 5 }), []);
  assert.deepEqual(findRoutes(c, {}), []);
});
test('system filter keeps both ends inside it', () => {
  assert.deepEqual(findRoutes(c, { scu: 10, budget: 1e9, system: 'Pyro' }), []);
});
test('unknown stock is marked, not assumed', () => {
  const w = findRoutes(c, { scu: 10, budget: 1e9, allowIllegal: true }).find((x) => x.commodity === 'WiDoW');
  assert.equal(w.stockKnown, false);
});
test('best places to sell, gear and cargo alike', () => {
  assert.equal(bestSells(c.find('commodity', 'Agricium'))[0].price, 9900);
  assert.equal(bestSells(c.find('item', 'LH86 Pistol'), { system: 'Stanton' })[0].price, 368);
});
test('prices older than 60 days never make a route', () => {
  const r = raw();
  for (const p of r.uexCommodityPrices) if (p.commodity_name === 'Agricium' && p.price_buy) p.date_modified -= 90 * 86400;
  assert.deepEqual(findRoutes(buildCatalog(r, NOW), { scu: 10, budget: 1e9 }).filter((x) => x.commodity === 'Agricium'), []);
});

/** The trip with Agricium when its seller and its buyer deal in these boxes. The seller has 50 SCU, the buyer takes 30. */
const boxed = (seller, buyer, o = {}) => {
  const r = raw();
  r.uexCommodityPrices[0].container_sizes = seller;
  r.uexCommodityPrices[1].container_sizes = buyer;
  const trip = findRoutes(buildCatalog(r, NOW), { scu: 100, budget: 1e9, ...o }).find((x) => x.commodity === 'Agricium');
  return trip && [trip.scu, trip.boxes];
};
test('a load is made of whole boxes that both ends deal in', () => {
  assert.deepEqual(boxed('8,16,24,32', '1,2,4,8,16'), [24, [8, 16]]);
  assert.deepEqual(boxed('24', ''), [24, [24]]);
  assert.deepEqual(boxed('16,24', '16,24,32'), [24, [16, 24]], 'one 24 is more than one 16');
  assert.equal(boxed('24', '1,2,4'), undefined, 'the buyer takes no box that the seller has');
  assert.equal(boxed('8', '', { scu: 7 }), undefined, 'not even one box fits');
  assert.deepEqual(boxed(null, '8'), [30, null], 'nobody has said what the seller has');
});
test('no box is larger than what goes in the ship', () => {
  assert.equal(boxed('8,16', '', { box: 4 }), undefined);
  assert.deepEqual(boxed('1,2,4,8', '', { box: 4 }), [30, [1, 2, 4]]);
});
test('a trip can start at one place, or anywhere around a planet', () => {
  const from = (start) => findRoutes(c, { scu: 10, budget: 1e9, start }).map((x) => x.from.place);
  assert.deepEqual([...new Set(from("Samson & Son's, Hurston"))], ["Samson & Son's, Hurston"]);
  assert.deepEqual([...new Set(from('Hurston'))], ["Samson & Son's, Hurston"]);
  assert.deepEqual(from('ArcCorp'), []);
});

test('automatic loading takes two minutes, 150 aUEC and so much for each box, in boxes as large as they come', () => {
  assert.deepEqual(autoLoad(174, [1, 2, 4, 8, 16, 24, 32]), { seconds: 120 + 5 * 18 + 8 + 5 + 3, fee: 150 + 5 * 680 + 190 + 100 + 55 });
  assert.deepEqual(autoLoad(10, [1]), { seconds: 140, fee: 450 });
  assert.deepEqual(autoLoad(40, [16, 24, 32]), { seconds: 147, fee: 1005 }, 'one 32 would leave 8 SCU that no box holds');
  assert.deepEqual(autoLoad(30, null), autoLoad(30, [1, 2, 4, 8, 16, 24, 32]), 'nobody has said the sizes, so it takes the usual ones');
  assert.deepEqual(autoLoad(30, null, 8), autoLoad(30, [1, 2, 4, 8]), 'the ship takes none larger than 8');
});

/** The same Agricium goes to Area 18 for 9,500, 30 SCU of it, and to Ruin Station for 9,900, all 50. */
const twoWays = (o) => {
  const r = raw();
  r.uexCommodityPrices[2].status_sell = 2;
  return findRoutes(buildCatalog(r, NOW), { scu: 100, budget: 1e9, ...o }).map((x) => [x.to.place, x.flight?.seconds ?? null, x.hourly == null ? null : Math.round(x.hourly)]);
};
const flights = (a18, ruin) => (from, to) => { const seconds = to.system === 'Pyro' ? ruin : a18; return from.place === "Samson & Son's, Hurston" && seconds != null ? { seconds } : null; };
test('trips by the hour count the flight and the loading at both ends', () => {
  const load = (scu) => 2 * autoLoad(scu, null).seconds;
  const [area, ruin] = [Math.round((45000 * 3600) / (60 + load(30))), Math.round((95000 * 3600) / (3600 + load(50)))];
  assert.deepEqual(twoWays({ trip: flights(60, 3600) }), [['Ruin Station, Pyro VI', 3600, ruin], ['Area 18, ArcCorp', 60, area]], 'by profit');
  assert.deepEqual(twoWays({ trip: flights(60, 3600), by: 'hour' }), [['Area 18, ArcCorp', 60, area], ['Ruin Station, Pyro VI', 3600, ruin]]);
  assert.deepEqual(twoWays({ trip: flights(60, 3600), by: 'hour', limit: 1 }).map(([place]) => place), ['Area 18, ArcCorp'], 'ordered before the list is cut');
  assert.equal(twoWays({ trip: flights(0, 3600), by: 'hour' })[0][2], Math.round((45000 * 3600) / load(30)), 'no quantum travel still takes loading');
});
test('a trip whose flight is not known comes last by the hour and carries no guess', () => {
  assert.deepEqual(twoWays({ trip: flights(3600, null), by: 'hour' }).map(([place, , hourly]) => [place, hourly == null]), [['Area 18, ArcCorp', false], ['Ruin Station, Pyro VI', true]]);
  assert.deepEqual(twoWays({}).map((x) => x.slice(1)), [[null, null], [null, null]], 'without a map');
});
