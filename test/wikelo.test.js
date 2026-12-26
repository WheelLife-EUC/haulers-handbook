const test = require('node:test');
const assert = require('node:assert/strict');
const { slimJob, wikeloTrades } = require('../src/data/wikelo');
const { buildCatalog } = require('../src/data/catalog');
const { raw, NOW, O3 } = require('./fixture.cjs');

const detail = {
  uuid: 'w1',
  hauling_orders: [
    { name: 'Wikelo Favor', uuid: 'fav', min_amount: null, max_amount: 2, min_scu: null, max_scu: null },
    { name: 'Agricium', uuid: null, min_amount: null, max_amount: null, min_scu: 36, max_scu: 36 },
    { name: 'Omnisky III Cannon', uuid: O3, min_amount: 2, max_amount: 2 },
    {},
  ],
  reward_items: [{ name: 'Argo ATLS IKTI', uuid: 'atls', amount: 1 }],
  combat: { spawns: [{ group_name: 'SalvageableShip', ships: [{ name: 'Aegis Hammerhead' }, { name: 'Origin M80' }] }, { group_name: 'SalvageableShip', ships: [{ name: 'Origin M80' }] }, { group_name: 'Wave1', ships: [] }] },
  prerequisite_groups: [{ missions: [{ title: 'Wikelo Arrive to System' }] }],
};
const mission = { uuid: 'w1', title: 'Make ATLS shoot', faction: 'Wikelo Emporium', reputation: [{ faction: 'Wikelo Emporium', scope: 'Wikelo', amount: 20 }], onceOnly: false, standing: null, released: true };

test('job details keep amounts, SCU, rewards and wrecks', () => {
  const j = slimJob(detail);
  assert.deepEqual(j.wants, [{ name: 'Wikelo Favor', uuid: 'fav', count: 2, scu: null }, { name: 'Agricium', uuid: null, count: null, scu: 36 }, { name: 'Omnisky III Cannon', uuid: O3, count: 2, scu: null }]);
  assert.deepEqual(j.gives, [{ name: 'Argo ATLS IKTI', uuid: 'atls', count: 1 }]);
  assert.deepEqual(j.wrecks, ['Aegis Hammerhead', 'Origin M80']);
  assert.deepEqual(j.after, ['Wikelo Arrive to System']);
});
test('trades link to entries so prices and shops are one click away', () => {
  const catalog = buildCatalog(raw(), NOW);
  const [t] = wikeloTrades([mission, { ...mission, uuid: 'x', faction: 'Someone else' }], { w1: slimJob(detail) }, catalog);
  assert.equal(t.title, 'Make ATLS shoot');
  assert.equal(t.rep, 20);
  assert.equal(t.group, 'Ships and vehicles');
  assert.equal(t.wants[1].entryId, catalog.find('commodity', 'Agricium').id);
  assert.equal(t.wants[2].entryId, O3);
  assert.equal(t.wants[0].entryId, null);
});
test('a trade whose details did not load is left out, not shown empty', () => {
  assert.deepEqual(wikeloTrades([mission], {}, buildCatalog(raw(), NOW)), []);
  assert.deepEqual(slimJob({ uuid: 'e' }), { uuid: 'e', wants: [], gives: [], wrecks: [], after: [] });
});
test('trades say whether they are new or ask for something else than before', () => {
  const catalog = buildCatalog(raw(), NOW);
  const got = wikeloTrades([{ ...mission, isNew: true }, { ...mission, uuid: 'w2' }, { ...mission, uuid: 'w3' }], { w1: slimJob(detail), w2: { ...slimJob(detail), changed: true }, w3: slimJob(detail) }, catalog);
  assert.deepEqual(got.map((t) => [t.uuid, t.isNew, t.changed]), [['w1', true, false], ['w2', false, true], ['w3', false, false]]);
});
test('a trade names the rank it needs only when it is more than the lowest', () => {
  const catalog = buildCatalog(raw(), NOW);
  const need = (min, name) => ({ ...mission, uuid: `n${min}`, standing: name, minRep: min, needs: [{ faction: 'Wikelo Emporium', scope: 'Wikelo', name, min, max: null }] });
  const got = wikeloTrades([need(0, 'New Customer'), need(340, 'Very Good Customer')], { n0: slimJob(detail), n340: slimJob(detail) }, catalog);
  assert.deepEqual(got.map((t) => [t.uuid, t.needs]), [['n0', null], ['n340', 'Very Good Customer']]);
});
test('a prize drawn at random is told as sets, the near impossible ones last', () => {
  const group = (weight, ...items) => ({ weight, items: items.map(([name, amount]) => ({ name, uuid: name, amount })) });
  const d = { uuid: 'r', reward_items: [{ name: 'Hat', uuid: 'Hat', amount: 1 }], reward_groups: [group(0, ['Burrito', 69]), group(1, ['Hat', 1], ['Shirt', 1]), group(1, ['Pistol', 1], ['Pistol Magazine', 20])] };
  const j = slimJob(d);
  assert.deepEqual(j.sets.map((s) => [s.rare, s.items.map((i) => `${i.count} ${i.name}`)]), [[false, ['1 Hat', '1 Shirt']], [false, ['1 Pistol', '20 Pistol Magazine']], [true, ['69 Burrito']]]);
  assert.equal(slimJob({ uuid: 'one', reward_groups: [group(1, ['Hat', 1])] }).sets, undefined, 'one set is simply what you get');
  const [t] = wikeloTrades([{ ...mission, uuid: 'r' }], { r: { ...j, wants: [{ name: 'Water', uuid: null, count: 1, scu: null }] } }, buildCatalog(raw(), NOW));
  assert.equal(t.group, 'Random prize');
  assert.equal(t.sets.length, 3);
  assert.ok('entryId' in t.sets[0].items[0]);
});

// --- The nearest trade, from the service ---
const { market, gear, price } = require('./market.cjs');
const world = require('./world.cjs');
const want = (name, count, scu = null) => ({ name, uuid: null, count, scu });
const FIRST = ['gate', 'Arrive', want('Vestal Water', 1)];
/** Trades as [id, title, ...what he wants]. All of them wait for the first one. */
function emporium(trades, { settings, ...goods } = {}) {
  const jobs = trades.map(([uuid, title]) => world.mission(uuid, title, { faction: 'Wikelo Emporium', type: 'Other', reputation: [{ faction: 'Wikelo Emporium', amount: 20, scope: 'Wikelo' }], ...(uuid !== 'gate' && { before: [{ any: ['gate'], count: 1, points: false }] }) }));
  const { api } = market({ ...goods, more: { wikiMissions: jobs, wikiJobs: Object.fromEntries(trades.map(([uuid, , ...wants]) => [uuid, { uuid, wants, gives: [{ name: 'Prize', uuid: null, count: 1 }], wrecks: [], after: [] }])) } });
  api.setSettings({ at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW }, ...settings });
  return api;
}
const nearest = (api) => api.wikelo().filter((t) => t.order).sort((a, b) => a.order - b.order).map((t) => t.title);

test('the first trade is the nearest until it is done, then the one that costs the least in the shops, then the one that asks for the least', () => {
  const api = emporium([FIRST, ['d', 'Fangs', want('Fang', 10)], ['e', 'Two', want('Fang', 1), want('Horn', 1)], ['f', 'Fang', want('Fang', 10)], ['b', 'Thirsty', want('Water', 3)], ['a', 'Hungry', want('Smoothie', 1), want('Ice', 1)], ['c', 'Rare', want('Shard', 1)]],
    { things: [gear('Smoothie', 'tdd', { buy: 7 }), gear('Smoothie', 'ruin', { buy: 1 }), gear('Ice', 'arc', { buy: 6 }), gear('Water', 'tdd', { buy: 5 })] });
  assert.deepEqual(nearest(api), ['Arrive']);
  api.setDid('gate', true);
  assert.deepEqual(nearest(api), ['Hungry', 'Thirsty', 'Rare', 'Fang', 'Fangs', 'Two']);
  const { sum, share, wants } = api.wikelo().find((t) => t.uuid === 'a');
  assert.deepEqual([sum, share, wants.map((w) => [w.name, w.have, w.offer.cost, w.offer.place])], [13, 0, [['Smoothie', 0, 7, 'Area 18, ArcCorp'], ['Ice', 0, 6, 'ARC-L1 Wide Forest Station, ArcCorp']]], 'nobody flies through a tunnel for six aUEC');
  assert.deepEqual(api.wikelo().filter((t) => !t.sum).map((t) => [t.uuid, t.sum]).sort(), [['c', null], ['d', null], ['e', null], ['f', null], ['gate', null]], 'what no shop sells has no sum');
  api.setDid('a', true);
  assert.deepEqual([nearest(api)[0], api.wikelo().find((t) => t.uuid === 'a').order], ['Thirsty', null]);
});
test('what is written down goes first: by the thing that is the furthest from being enough', () => {
  const api = emporium([FIRST, ['a', 'Cheap', want('Water', 1)], ['b', 'Ten fangs', want('Fang', 10)], ['c', 'Fang and horn', want('Fang', 1), want('Horn', 2)], ['d', 'Four fangs', want('Fang', 4)], ['e', 'Load', want('Agricium', null, 8)]], { things: [gear('Water', 'tdd', { buy: 5 })], prices: [price('Agricium', 'arc', { sell: 100 })] });
  api.setDid('gate', true);
  api.addStash('fang', 'Area 18', 3);
  api.addStash('Fang', 'Orison', 2);
  api.addStash('Agricium', 'Orison', 2);
  const got = Object.fromEntries(api.wikelo().map((t) => [t.uuid, [t.share, ...t.wants.map((w) => w.have)]]));
  assert.deepEqual([got.b, got.c, got.d, got.e, got.a], [[0.5, 5], [0, 5, 0], [1, 5], [0.25, 2], [0, 0]]);
  assert.deepEqual(nearest(api), ['Four fangs', 'Ten fangs', 'Load', 'Cheap', 'Fang and horn']);
});
test('a sum counts only what can be bought: loads by the SCU, no price for a number of pieces that are sold by weight, and nothing illegal with legal only', () => {
  const trades = [FIRST, ['a', 'Load', want('Copper', null, 8)], ['b', 'Pieces', want('Copper', 20)], ['c', 'Powder', want('Slam', null, 2)]];
  const goods = { prices: [price('Copper', 'tdd', { buy: 100, stock: 50 }), price('Slam', 'tdd', { buy: 1000, stock: 50 })], illegal: ['Slam'] };
  const sums = (settings) => Object.fromEntries(emporium(trades, { ...goods, settings }).wikelo().map((t) => [t.uuid, t.sum]));
  assert.deepEqual(sums({}), { a: 800, b: null, c: null, gate: null });
  assert.deepEqual(sums({ legalOnly: false }), { a: 800, b: null, c: 2000, gate: null });
});
