const test = require('node:test');
const assert = require('node:assert/strict');
const { buildCatalog } = require('../src/data/catalog');
const { slimPlace, buildAreas } = require('../src/data/deposits');
const { buildOres, slimCommodity, slimMiningGear, miningGear, refineEstimate, refineRating, refineryFor, rockWorth, rockSpots, gearFor } = require('../src/data/mining');
const { raw, NOW } = require('./fixture.cjs');
const { market, price, gear: shelf, AT, idOf, DAY } = require('./market.cjs');

const t = Math.floor(NOW / 1000);
const setup = () => {
  const base = raw();
  const catalog = buildCatalog({ ...base, uexCommodities: [...base.uexCommodities, { id: 9, name: 'Pressurized Ice', kind: 'Mineral' }], uexCommodityPrices: [...base.uexCommodityPrices, { id_commodity: 9, id_terminal: 12, price_sell: 150, status_sell: 3, date_modified: t, commodity_name: 'Pressurized Ice' }] }, NOW);
  const areas = buildAreas([slimPlace({ uuid: 'y', name: 'Yela', system: 'Stanton System', type: { name: 'Moon' }, parent: { name: 'Crusader' }, resources: [{ group_name: 'SpaceShip_Mineables', group_probability_max_percent: 6, resources: [
    { name: 'Agricium (Ore)', signature: 3885, tier: 'uncommon', relative_probability_max_percent: 20, provider_names: ['p'], materials: [] },
    { name: 'Raw Ice', signature: 4300, tier: 'common', relative_probability_max_percent: 10, provider_names: ['p'], materials: [] }] }] })]);
  return { catalog, ores: buildOres({
    ...base,
    wikiCommodities: [
      { name: 'Agricium (Ore)', refined_version: { name: 'Agricium', uuid: 'r1' }, tier: 'uncommon', instability: 150, resistance: 0.2, methods: ['Ship'] },
      { name: 'Raw Ice', refined_version: { name: 'Pressurized Ice' }, tier: 'common', methods: ['Ship'] },
      { name: 'Medical Supplies', refined_version: null, methods: [], tier: null },
    ].map(slimCommodity),
    uexRawPrices: [
      { commodity_name: 'Ice (Raw)', id_terminal: 12, price_sell: 40, date_modified: t }, { commodity_name: 'Ice (Raw)', id_terminal: 90, price_sell: 55, date_modified: t },
      { commodity_name: 'Agricium (Ore)', id_terminal: 12, price_sell: 0, date_modified: t }],
    uexRefineryYields: [
      { commodity_name: 'Agricium (Ore)', id_terminal: 75, value: -5, space_station_name: 'ARC-L1', star_system_name: 'Stanton', date_modified: t },
      { commodity_name: 'Agricium (Ore)', id_terminal: 90, value: 6, space_station_name: 'Ruin Station', star_system_name: 'Pyro', date_modified: t }],
    uexRefineryCapacities: [{ id_terminal: 90, value: 64 }],
  }, catalog, areas) };
};

test('ore joins its price, its refineries and where it is found', () => {
  const agri = setup().ores.find((o) => o.key === 'agricium');
  assert.equal(agri.refinedName, 'Agricium');
  assert.equal(agri.refinedPrice, 9500, 'the one that pays 9,900 is full');
  assert.equal(agri.rawPrice, null, 'a zero price is no price');
  assert.deepEqual(agri.refineries.map((r) => [r.station, r.bonus, r.used]), [['Ruin Station', 6, 64], ['ARC-L1', -5, null]]);
  assert.equal(agri.best.area, 'Yela');
  assert.equal(agri.signature, 3885);
});
test('raw prices match across the two spellings, dearest first', () => {
  const ice = setup().ores.find((o) => o.key === 'ice');
  assert.deepEqual(ice.rawSells.map((o) => o.price), [55, 40]);
  assert.equal(ice.refinedPrice, 150);
  assert.match(ice.rawSells[0].place, /Ruin Station/);
});
test('an ore knows the thing that comes out of the rock, and the one the refinery makes of it', () => {
  const names = ['Agricium (Ore)', 'Agricium', 'Ice (Raw)', 'Pressurized Ice', 'Hadanite', 'Saldynium (Ore)', 'Tin', 'Sadaryx (Raw)', 'Sadaryx'];
  const catalog = buildCatalog({ uexCommodities: names.map((name, i) => ({ id: i + 1, name, kind: 'Mineral' })), pieces: { hadanite: 0.001 } }, NOW);
  const wiki = [['Agricium (Ore)', 'Agricium'], ['Raw Ice', 'Pressurized Ice'], ['Hadanite', null], ['Saldynium (Ore)', null], ['Tin (Ore)', 'Tin'], ['Sadaryx', null], ['Nothing', null]].map(([name, refined]) => ({ name, refined, methods: ['Ship'] }));
  const id = (name) => catalog.find('commodity', name).id;
  const known = Object.fromEntries(buildOres({ wikiCommodities: wiki }, catalog, []).map((o) => [o.key, [o.rawId, o.refinedId, o.piece]]));
  assert.deepEqual(known, {
    agricium: [id('Agricium (Ore)'), id('Agricium'), null], ice: [id('Ice (Raw)'), id('Pressurized Ice'), null], hadanite: [id('Hadanite'), null, 0.001], saldynium: [id('Saldynium (Ore)'), null, null], tin: [null, id('Tin'), null], sadaryx: [id('Sadaryx (Raw)'), id('Sadaryx'), null], nothing: [null, null, null],
  }, 'a gem is sold as it is, and nobody knows what Saldynium becomes');
});
test('things you cannot mine are left out', () => {
  assert.equal(setup().ores.find((o) => /medical/i.test(o.name)), undefined);
});
test('mining lasers and modules keep the numbers that matter', () => {
  const laser = slimMiningGear({ uuid: 'l', name: 'Arbor MH1', type: 'WeaponMining', size: 1, mining_laser: { laser_power: { min: 189, max: 1890 }, optimal_range: 60, module_slots: 1, extraction_throughput: 1850, modifiers: [
    { name: 'resistance', display_name: 'Resistance', value: '25%' }, { name: 'laser_instability', display_name: 'Laser Instability', value: -35 },
    { name: 'inert_materials', display_name: 'Inert Materials', value: -30 }, { name: 'all_charge_rates', display_name: 'All Charge Rates', value: 30 }] } });
  assert.equal(laser.kind, 'laser');
  assert.deepEqual(laser.effects.map((e) => [e.key, e.label, e.value, e.good]), [['resistance', 'Rock resistance', '+25%', false], ['instability', 'Instability', '-35%', true], ['inert', 'Waste rock collected', '-30%', true]]);
});
const makeModule = (text, extra = {}) => slimMiningGear({ uuid: 'm', name: 'X Module', type: 'MiningModifier', description_data: text.map(([name, value]) => ({ name, value })), mining_module: { modifiers: [] }, mining_modifier: { type: 'Passive' }, ...extra });
test('a module\'s own text decides which beam its power is for', () => {
  const brandt = makeModule([['Duration', '60 seconds'], ['Item Type', 'Mining Module (Active)'], ['Mining Laser Power', '135%'], ['Resistance', '+15%'], ['Uses', '5']], { mining_modifier: { type: 'Active', charges: 5, duration: 60, power_modifier: 0.35 } });
  assert.deepEqual([brandt.kind, brandt.active, brandt.charges, brandt.seconds], ['module', true, 5, 60]);
  assert.deepEqual(brandt.effects.map((e) => [e.label, e.value]), [['Mining laser power', '+35%'], ['Rock resistance', '+15%']]);
  const fltr = makeModule([['Extraction Laser Power', '85%']], { mining_modifier: { type: 'Passive', power_modifier: -0.15 }, mining_module: { modifiers: [{ name: 'all_charge_rates', display_name: 'All Charge Rates', value: 20 }, { name: 'inert_materials', display_name: 'Inert Materials', value: 20 }] } });
  assert.deepEqual(fltr.effects.map((e) => [e.label, e.value, e.good]), [['Extraction power', '-15%', false], ['Waste rock collected', '-20%', true]]);
});
test('a module with no text falls back to its numbers', () => {
  const m = makeModule([], { mining_modifier: { type: 'Passive', power_modifier: 0.15 }, mining_module: { modifiers: [{ name: 'instability', display_name: 'Instability', value: '-20' }] } });
  assert.deepEqual(m.effects.map((e) => [e.label, e.value]), [['Laser power', '+15%'], ['Instability', '-20%']]);
});
test('gear copies with the same name show once, with the fullest numbers and the shop price', () => {
  const base = raw();
  const gear = (uuid, effects) => ({ uuid, name: 'Arbor MH1 Mining Laser', type: 'WeaponMining', size: 1, requiredTags: [], metrics: [], mining: { uuid, name: 'Arbor MH1 Mining Laser', kind: 'laser', size: 1, effects } });
  base.wikiComponents.push(gear('a', []), gear('b', [{ key: 'resistance' }]), { ...gear('c', []), name: 'Mining Modules' });
  base.uexItemPrices.push({ id_item: 9, id_category: 32, id_terminal: 107, price_buy: 10795, price_sell: 0, date_modified: t, item_name: 'Arbor MH1 Mining Laser', item_uuid: '' });
  const list = miningGear(base, buildCatalog(base, NOW));
  assert.deepEqual(list.map((g) => [g.name, g.effects.length, g.buy?.price]), [['Arbor MH1 Mining Laser', 1, 10795]]);
  assert.ok(list[0].entryId);
});

test('sell raw or refine: what comes back and what each is worth', () => {
  const ore = { rawPrice: 1000, refinedPrice: 5000 };
  assert.deepEqual(refineEstimate(ore, { scu: 100, rating: 3 }), { back: 45, raw: 100000, refined: 225000, better: 'refine' });
  assert.equal(refineEstimate(ore, { scu: 100, rating: 1 }).back, 31.5);
  assert.equal(refineEstimate(ore, { scu: 100, rating: 2, bonus: 10 }).back, 42.075, 'a refinery bonus is a share of what comes back');
  assert.equal(refineEstimate({ rawPrice: 3000, refinedPrice: 5000 }, { scu: 100, rating: 3 }).better, 'raw');
  assert.deepEqual([1, 0.01].map((scu) => { const { back, refined } = refineEstimate({ rawPrice: 1, refinedPrice: 100000 }, { scu, rating: 3, bonus: 5 }); return [back, refined]; }), [[0.473, 47250], [0.005, 473]], 'the sum comes from the exact amount, only what is shown is rounded');
  assert.deepEqual(refineEstimate({ rawPrice: null, refinedPrice: 5000 }, { scu: 10, rating: 3 }), { back: 4.5, raw: null, refined: 22500, better: null });
  for (const bad of [0, -1, 'x', undefined]) assert.equal(refineEstimate(ore, { scu: bad, rating: 3 }), null);
});
test('the newest raw price counts, not an old high one, and a price of 1 is no price', () => {
  const base = raw();
  const catalog = buildCatalog(base, NOW);
  const areas = buildAreas([slimPlace({ uuid: 'y', name: 'Yela', system: 'Stanton System', type: { name: 'Moon' }, resources: [{ group_name: 'SpaceShip_Mineables', group_probability_max_percent: 6, resources: [{ name: 'Gold (Ore)', signature: 3585, relative_probability_max_percent: 20, provider_names: ['p'], materials: [] }] }] })]);
  const [gold] = buildOres({ ...base, uexRawPrices: [
    { commodity_name: 'Gold (Ore)', id_terminal: 12, price_sell: 2672, date_modified: t - 390 * 86400 },
    { commodity_name: 'Gold (Ore)', id_terminal: 90, price_sell: 1932, date_modified: t - 24 * 86400 },
    { commodity_name: 'Gold (Ore)', id_terminal: 75, price_sell: 1, date_modified: t }] }, catalog, areas);
  assert.equal(gold.rawPrice, 1932);
  assert.equal(gold.rawAt, (t - 24 * 86400) * 1000);
  assert.deepEqual(gold.rawSells.map((o) => [o.price, o.old]), [[1932, false], [2672, true]]);
});
test('an ore shows the scanner number most places have, not the one of the first place', () => {
  const place = (name, signature) => ({ id: name, name, system: 'Nyx', groups: [{ kind: 'ship', chance: 6, items: [{ name: 'Copper (Ore)', share: 20, signature, tier: 'common', inside: [] }] }] });
  const [copper] = buildOres({}, buildCatalog({}), [place('Nyx I', 2120), place('Clio', 4240), place('Euterpe', 4240)]);
  assert.equal(copper.signature, 4240);
});
test("how good, dear and fast a refining method is comes from the game, not from what UEX lists", () => {
  const rated = (name, rating_yield, rating_cost, rating_speed) => refineRating({ name, rating_yield, rating_cost, rating_speed });
  assert.deepEqual(rated('Pyrometric Chromalysis', 3, 3, 1), { yield: 3, cost: 3, speed: 2 }, 'the game calls it slightly fast');
  assert.deepEqual([rated('Kazen Winnowing', 1, 2, 2).cost, rated('Thermonatic Deposition', 2, 2, 1).cost], [1, 1], 'both are cheap');
  assert.deepEqual([rated('Cormack', 1, 2, 3), rated('Cormack Method', 1, 2, 3)], [{ yield: 1, cost: 2, speed: 3 }, { yield: 1, cost: 2, speed: 3 }], 'by either name');
  assert.deepEqual(rated('Something New', 2, 1, 3), { yield: 2, cost: 1, speed: 3 }, 'a method the list lacks keeps what UEX says');
});

// --- Which refinery, which rock, which laser ---

const at = (station, bonus, system = 'Stanton') => ({ station, system, bonus });
test('the refinery is the nearest one among the good ones of the star system', () => {
  const all = [at('Far', 9), at('Near', 6), at('Nearer', 5), at('Best of all', 12, 'Pyro')];
  const seconds = { Far: 300, Near: 60, Nearer: 30, 'Best of all': 400 };
  const flight = (r) => ({ seconds: seconds[r.station], jumps: 0 });
  const at3 = (o) => refineryFor(all, o)?.station ?? null;
  assert.equal(at3({ system: 'Stanton', flight }), 'Near', 'six is within three points of nine, five is not');
  assert.equal(at3({ system: 'Stanton' }), 'Far', 'without a place the best one counts');
  assert.equal(at3({ system: 'Nyx', flight }), 'Best of all', 'nothing there: the best anywhere');
  assert.equal(refineryFor([], { system: 'Stanton', flight }), null);
});

/** What lies where: how often a spot there holds any rocks, and how much of the finds is that ore. A rock is all ore, except where it says so. */
const rock = (name, share, inside = 100, more = {}) => ({ name, share, signature: 3000, tier: 'rare', inside: [{ name, min: inside, max: inside }], ...more });
const place = (name, system, chance, items, more = {}) => ({ uuid: name, name, system, type: 'Planet', parent: null, groups: [{ kind: 'ship', chance, lists: [name], items }], ...more });
const PLACES = [
  place('ArcCorp', 'Stanton', 10, [rock('Tin (Ore)', 30), rock('Gold (Ore)', 10)]),
  place('Hurston', 'Stanton', 20, [rock('Gold (Ore)', 20), rock('Tin (Ore)', 5)]),
  place('Aberdeen', 'Stanton', 40, [rock('Gold (Ore)', 30)], { type: 'Moon', parent: 'Hurston' }),
  place('Crusader', 'Stanton', null, [rock('Iron (Ore)', null)]),
  place('Pyro V', 'Pyro', 30, [rock('Gold (Ore)', 40), rock('Riccite (Ore)', 2)], { groups: [{ kind: 'ship', chance: 30, lists: ['v'], items: [rock('Gold (Ore)', 40), rock('Riccite (Ore)', 2)] }, { kind: 'hand', chance: 50, lists: ['h'], items: [rock('Hadanite', 60), rock('Janalite', 40)] }] }),
];
const ORES = ['Tin (Ore)', 'Gold (Ore)', 'Iron (Ore)', 'Riccite (Ore)'].map((name) => ({ name, refined: name.replace(' (Ore)', ''), tier: 'rare', methods: ['Ship'], volatility: name === 'Gold (Ore)' ? 1 : null }));
const yields = (name, ...rows) => rows.map(([key, value, space_station_name, star_system_name = 'Stanton']) => ({ commodity_name: name, id_terminal: idOf[key], value, space_station_name, star_system_name, date_modified: NOW / 1000 - 86400 }));
const METHODS = [['Dinyx Solventation', 3, 1, 1], ['Kazen Winnowing', 1, 1, 2], ['Pyrometric Chromalysis', 3, 3, 2]].map(([name, rating_yield, rating_cost, rating_speed]) => ({ name, rating_yield, rating_cost, rating_speed }));
const AREA18 = { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW };
const stand = (key, name, system = 'Stanton') => ({ place: AT[key], name, system, by: 'you', seen: NOW });
function mine({ from = AREA18, prices = [], ...more } = {}) {
  const { api } = market({
    prices: [price('Gold', 'tdd', { sell: 30000 }), price('Gold', 'cru', { sell: 31000, days: 40 }), price('Gold', 'ruin', { sell: 32000 }), price('Tin', 'hur', { sell: 10000 }), price('Riccite', 'ash', { sell: 90000 }), price('Hadanite', 'tdd', { sell: 600000 }), ...prices],
    ores: [price('Gold (Ore)', 'arc', { sell: 2000, days: 3 })], more: {
      wikiPlaces: PLACES, wikiCommodities: ORES, uexRefineryMethods: METHODS, pieces: { hadanite: 0.001 },
      uexRefineryYields: [...yields('Gold (Ore)', ['arc', 5, 'ARC-L1 Wide Forest Station'], ['hur', 8, 'HUR-L1 Green Glade Station'], ['ruin', 11, 'Ruin Station', 'Pyro']), ...yields('Riccite (Ore)', ['ruin', 2, 'Ruin Station', 'Pyro'])],
      uexRefineryCapacities: [{ id_terminal: idOf.arc, value: 254, date_modified: NOW / 1000 - 2 * 86400 }, { id_terminal: idOf.hur, value: 300, date_modified: NOW / 1000 - 40 * 86400 }], ...more,
    },
  });
  api.setSettings({ at: from });
  return api;
}

test('a load goes to the refinery nearby, and the answer names what comes back and where it sells', () => {
  const api = mine();
  const r = api.refine('gold', 20);
  assert.deepEqual([r.station.station, r.station.system, r.station.bonus, r.station.flight, r.best], ['ARC-L1 Wide Forest Station', 'Stanton', 5, { seconds: 60, minutes: 1, jumps: 0, here: false }, true]);
  assert.deepEqual([r.methods[0].name, r.methods[0].back, r.back, r.sum], ['Dinyx Solventation', 9.45, 9.45, 283500], '20 x 0.45 x 1.05, at 30,000');
  assert.deepEqual([r.sell.place, r.sell.price, r.sell.days, r.ore.refinedPrice], [AT.tdd, 30000, 1, 30000], 'the report of 40 days ago steps back, and Pyro does not pay a tenth more');
  assert.deepEqual([r.methods[0].raw, r.methods[0].better, r.ore.rawAt], [40000, 'refine', NOW - 3 * DAY]);
  assert.deepEqual(r.stations.map((s) => [s.station, s.bonus, s.flight?.minutes, s.flight?.jumps]), [['Ruin Station', 11, 4, 1], ['HUR-L1 Green Glade Station', 8, 3, 0], ['ARC-L1 Wide Forest Station', 5, 1, 0]]);
  assert.deepEqual(structuredClone(r), r);
});
test('how full a refinery is counts for a word only while the report is new', () => {
  const [ruin, hur, arc] = mine().refine('gold', 20).stations;
  assert.deepEqual([[arc.used, arc.usedAt, arc.busy], [hur.used, hur.usedAt, hur.busy], [ruin.used, ruin.usedAt, ruin.busy]], [[254, NOW - 2 * DAY, true], [300, NOW - 40 * DAY, false], [null, null, false]]);
});
test('another refinery can be chosen, and a name nobody knows changes nothing', () => {
  const api = mine();
  const hur = api.refine('gold', 20, 'HUR-L1 Green Glade Station');
  assert.deepEqual([hur.station.bonus, hur.methods[0].back, hur.sum, hur.best], [8, 9.72, 291600, false]);
  for (const odd of ['Nowhere', null, 7, {}, []]) assert.equal(api.refine('gold', 20, odd).station.bonus, 5, String(odd));
  assert.deepEqual([api.refine('gold', 0), api.refine('gold', 'x'), api.refine('nothing', 5), api.refine()], [null, null, null, null]);
});
test('a load is an amount as every other sum takes it: also as text, and nothing that no ship could hold', () => {
  const api = mine();
  assert.deepEqual(api.refine('gold', ' 20 '), api.refine('gold', 20));
  for (const odd of [1e308, 1e10, '1e300', -5, NaN, Infinity, '', ' ', null, true, [20], {}]) assert.equal(api.refine('gold', odd), null, String(odd));
});
test('without a place the home system answers, and in another one its own refineries', () => {
  const lost = mine({ from: null }).refine('gold', 20);
  assert.deepEqual([lost.station.station, lost.station.flight, lost.sell.flight], ['HUR-L1 Green Glade Station', null, null]);
  assert.deepEqual(mine({ from: stand('ruin', 'Ruin Station', 'Pyro') }).refine('gold', 20).station.flight, { seconds: 0, minutes: 0, jumps: 0, here: true });
  assert.deepEqual([mine().refine('riccite', 1).station.station, mine().refine('tin', 1).station, mine().refine('tin', 1).sum], ['Ruin Station', null, 4500], 'nobody listed a refinery for tin, so it is worked out without a bonus');
});

test('the refinery and the shop are those near the place that was asked for, as if the player stood there', () => {
  const api = mine();
  const ruin = { place: AT.ruin, system: 'Pyro' };
  const there = mine({ from: stand('ruin', 'Ruin Station', 'Pyro') }).refine('gold', 20);
  const asked = api.refine('gold', 20, null, { from: ruin });
  assert.deepEqual([asked.station.station, asked.station.flight.here, asked.station.bonus, asked.sell.place, asked.best], ['Ruin Station', true, 11, AT.ruin, true]);
  assert.deepEqual(asked, there);
  assert.deepEqual([api.refine('gold', 20, null, { from: AT.ruin }), api.refine('gold', 20, 'HUR-L1', { from: ruin }).station.flight.jumps], [there, 1], 'as text too, and with a refinery that was chosen');
  for (const odd of [undefined, null, {}, 7, { from: null }]) assert.equal(api.refine('gold', 20, null, odd).station.station, 'ARC-L1 Wide Forest Station', String(odd));
});
test('which ore is worth the time: what it brings times how much of a find it is', () => {
  const api = mine();
  const rows = api.rockWorth('ship', 'Stanton');
  assert.deepEqual(rows.map((r) => [r.key, r.name, r.best?.price ?? null, r.share, r.value]), [['gold', 'Gold', 30000, 30, 9000], ['tin', 'Tin', 10000, 30, 3000], ['iron', 'Iron', null, null, null]], 'where nobody knows how often it turns up it stands last');
  assert.deepEqual([rows[0].spot.place, rows[0].spot.hot, rows[0].go.place, rows[0].go.share, rows[0].go.flight.minutes], ['Aberdeen', true, 'Hurston', 20, 3], 'a boiling moon is never the way to go');
  assert.deepEqual([rows[0].volatility, rows[1].volatility, rows[1].go.flight.seconds], [1, null, 0]);
  assert.deepEqual(api.rockWorth('ship', 'Pyro').map((r) => [r.key, r.best.price, r.value, r.go.flight.jumps]), [['gold', 32000, 12800, 1], ['riccite', 90000, 1800, 1]]);
  assert.deepEqual(structuredClone(rows), rows);
});
test('ice is called ice wherever one looks for rocks, though the refinery makes something of another name of it', () => {
  const api = mine({ wikiCommodities: [...ORES, { name: 'Raw Ice', refined: 'Pressurized Ice', tier: 'common', methods: ['Ship'] }], wikiPlaces: [place('ArcCorp', 'Stanton', 10, [rock('Ice (Ore)', 30), rock('Gold (Ore)', 10)])] });
  assert.deepEqual([api.rockWorth('ship').map((r) => [r.key, r.name]), api.spots('ship')[0].finds.map((f) => f.name)], [[['gold', 'Gold'], ['ice', 'Ice']], ['Ice', 'Gold']]);
  assert.equal(api.ore('ice').refinedName, 'Pressurized Ice');
});
test('one gem is worth its size, and without a size or a buyer nothing is said', () => {
  const caves = [{ id: 'c', name: 'Caves', system: 'Pyro', parent: null, places: ['Caves'], groups: [{ kind: 'hand', chance: 50, items: [rock('Hadanite', 60), rock('Janalite', 40)] }] }];
  const gems = [['hadanite', 'Hadanite', 0.001], ['janalite', 'Janalite', null]].map(([key, name, piece]) => ({ key, name, refinedName: null, piece }));
  const says = (prices) => rockWorth(gems, caves, { how: 'hand', offer: (o) => (prices[o.key] ? { price: prices[o.key] } : null), flight: () => null }).map((r) => [r.key, r.gem, r.value]);
  assert.deepEqual(says({ hadanite: 600000, janalite: 1800000 }), [['hadanite', 600, 360], ['janalite', null, null]], 'one picks pieces, so the price for 1 SCU of something whose size nobody knows says nothing');
  assert.deepEqual(says({ hadanite: 600000 }), [['hadanite', 600, 360], ['janalite', null, null]]);
  const api = mine();
  assert.deepEqual(api.rockWorth('hand', 'Pyro').map((r) => [r.key, r.best, r.gem]), [['hadanite', null, null], ['janalite', null, null]], 'nobody buys it in that star system');
  assert.deepEqual([api.rockWorth('roc'), api.rockWorth('boat'), api.rockWorth(), api.rockWorth('ship', 'Nyx')], [[], [], [], []]);
});
test('while "Guide me" is on the ore sells where the page of the same thing says, in every list, and "Look everywhere" is for all of them', () => {
  const api = mine({ prices: [price('Gold', 'ash', { sell: 40000 })] });
  api.coachSet({ on: true, asked: true });
  for (const [guided, pays, own] of [[undefined, 30000, 'Stanton'], [false, 40000, null]]) {
    const o = { guided };
    const page = api.worth(api.ores().find((x) => x.key === 'gold').refinedId, o);
    assert.deepEqual([page.best.price, page.guided], [pays, own]);
    const load = api.refine('gold', 20, null, o);
    assert.deepEqual([load.sell.price, load.guided, load.sum], [pays, own, pays * 9.45]);
    const row = api.ores(o).find((x) => x.key === 'gold');
    assert.deepEqual([row.refinedPrice, row.best.price, row.guided], [pays, pays, own]);
    const [one, [worth], [spot]] = [api.ore('gold', o), api.rockWorth('ship', '', o), api.spots('ship', 'Pyro', o)];
    assert.deepEqual([one.refinedPrice, one.best.price, one.guided, worth.best.price, worth.guided, spot.finds[0].price], [pays, pays, own, pays, own, 40000], 'who asks for Pyro gets the price of Pyro');
    assert.equal(api.areas(o).find((a) => a.name === 'Aberdeen').worth, pays);
    assert.equal(api.worth(row.rawId, o).refine.sell.price, pays, 'the card of the raw ore hands it on');
  }
});
test('what comes back is sold where that much of it brings most, not where one box does', () => {
  const api = mine({ prices: [price('Gold', 'ash', { sell: 40000, room: 2 })] });
  const r = api.refine('gold', 20);
  assert.deepEqual([r.sell.place, r.sum, r.sell.sold, r.sell.sum], [AT.tdd, 283500, 9.45, 283500], 'Ashland takes 2 SCU for 80,000');
  assert.deepEqual([r.sell.place, r.sum], ((w) => [w.best.place, w.best.sum])(api.worth(r.ore.refinedId, { amount: r.back })), 'as the page of the same thing says for this amount');
  assert.deepEqual(r.methods.map((m) => m.refined), [283500, 283500, 198450], 'and each method with what it leaves');
  assert.equal(api.refine('gold', 1).sell.place, AT.ash);
});
test('what nobody in the chosen star system buys says where it would sell', () => {
  const api = mine();
  const [gem] = api.rockWorth('hand', 'Pyro');
  assert.deepEqual([gem.key, gem.best, gem.value, gem.other], ['hadanite', null, null, { price: 600000, short: 'Area 18', place: AT.tdd, system: 'Stanton', updatedAt: NOW - DAY }]);
  assert.deepEqual([api.rockWorth('hand')[0].other, api.rockWorth('ship', 'Pyro')[0].other], [null, null]);
  assert.deepEqual([api.spots('hand', 'Pyro')[0].soldIn, api.spots('hand')[0].soldIn, api.spots('ship', 'Pyro')[0].soldIn], ['Stanton', null, null]);
});
test('an ore that no shop sells is dug up, and the answer says which one', () => {
  const api = mine();
  const how = (name) => { const { how: is, ore } = api.howToGet(api.search(name)[0].id); return [is, ore]; };
  assert.deepEqual([how('Gold'), how('Hadanite')], [['mine', 'gold'], ['mine', 'hadanite']]);
});
test('at the same worth the shorter ways win', () => {
  const same = [price('Gold', 'tdd', { sell: 10000 }), price('Tin', 'cru', { sell: 10000 })];
  const places = [place('Hurston', 'Stanton', 20, [rock('Gold (Ore)', 20), rock('Tin (Ore)', 20)])];
  assert.deepEqual(mine({ wikiPlaces: places }).rockWorth('ship', 'Stanton').map((r) => r.key).slice(0, 2), ['gold', 'tin']);
  const { api } = market({ prices: same, more: { wikiPlaces: places, wikiCommodities: ORES } });
  api.setSettings({ at: AREA18 });
  assert.deepEqual(api.rockWorth('ship', 'Stanton').map((r) => r.key).slice(0, 2), ['gold', 'tin'], 'gold is sold where the player stands');
  api.setSettings({ at: stand('cru', 'Orison') });
  assert.deepEqual(api.rockWorth('ship', 'Stanton').map((r) => r.key).slice(0, 2), ['tin', 'gold']);
});
test('where to look: what a rock is worth times how often a spot holds any', () => {
  const rows = mine().spots('ship', 'Stanton');
  assert.deepEqual(rows.map((r) => [r.name, r.worth, r.chance, r.value, r.hot]), [['Hurston', 26000, 20, 5200, false], ['Aberdeen', 30000, 40, 12000, true], ['ArcCorp', 15000, 10, 1500, false], ['Crusader', null, null, null, false]], 'the boiling moon is a row, never the answer');
  assert.deepEqual([rows[0].go.place, rows[0].go.flight.minutes, rows[1].go, rows[0].system], ['Hurston', 3, null, 'Stanton']);
  assert.deepEqual([rows[0].top, rows[0].oldest, rows[0].finds.map((f) => [f.key, f.name, f.share, f.price])], [['Gold', 'Tin'], NOW - DAY, [['gold', 'Gold', 20, 30000], ['tin', 'Tin', 5, 10000]]]);
  assert.deepEqual(mine().spots('hand').map((r) => [r.name, r.worth, r.value]), [['Pyro V', 360000, 180000]], 'a gem without a price adds nothing');
  assert.deepEqual([mine().spots('boat'), mine().spots(), mine().spots('roc', 'Stanton')], [[], [], []]);
});
test('without any price the better chance comes first, then the shorter flight, and never a boiling moon', () => {
  const at = (name, chance, more) => place(name, 'Stanton', null, [], { groups: [{ kind: 'ship', chance, lists: [name], items: [rock('Iron (Ore)', 30)] }], ...more });
  const rows = mine({ wikiPlaces: [at('Crusader', 10), at('Hurston', 30), at('ArcCorp', 30), at('Aberdeen', 90)] }).spots('ship', 'Stanton');
  assert.deepEqual(rows.map((r) => [r.name, r.chance, r.value, r.hot]), [['ArcCorp', 30, null, false], ['Aberdeen', 90, null, true], ['Hurston', 30, null, false], ['Crusader', 10, null, false]]);
});
test('a find of which nobody knows the price is not worth nothing, and the nearest of several such places comes first', () => {
  const cave = (name, near, items, chance = 60) => place(name, 'Stanton', null, [], { parent: near, groups: [{ kind: 'hand', chance, lists: [name], items }] });
  const [rich, dark, far] = [cave('Hurston', null, [rock('Hadanite', 10), rock('Janalite', 90)], 5), cave('ArcCorp', null, [rock('Janalite', 100)]), cave('Aberdeen B', null, [rock('Janalite', 100)])];
  assert.deepEqual(mine({ wikiPlaces: [dark, rich] }).spots('hand').map((r) => [r.name, r.worth, r.value, r.finds[0].price]), [['Hurston', 60000, 3000, null], ['ArcCorp', null, null, null]]);
  const ship = place('ArcCorp', 'Stanton', 10, [rock('Iron (Ore)', 30)]);
  assert.deepEqual([mine({ wikiPlaces: [ship] }).spots('ship')[0].worth, mine({ wikiPlaces: [ship] }).areas()[0].worth], [null, null], 'nor is a rock full of an ore without a price');
  assert.deepEqual(mine({ wikiPlaces: [far, dark] }).spots('hand').map((r) => [r.name, r.go.flight?.minutes ?? null]), [['ArcCorp', 0], ['Aberdeen B', null]]);
});
test('of places that are about as good the nearest one is the answer, and none without a chance', () => {
  const spot = (name, chance) => ({ id: name, name, system: 'Stanton', type: 'Belt', parent: null, places: [name], groups: [{ kind: 'ship', chance, items: [rock('Gold (Ore)', 100)] }] });
  const areas = [spot('Best', 100), spot('Near', 96), spot('Nearer', 90), spot('Unknown', null)];
  const seconds = { Best: 300, Near: 60, Nearer: 30, Unknown: 0 };
  const go = (flight) => rockSpots(areas, { how: 'ship', ore: (key) => ({ name: key, offer: { price: 1000, updatedAt: NOW } }), flight }).map((r) => r.name);
  assert.deepEqual(go((name) => ({ seconds: seconds[name], jumps: 0 })), ['Near', 'Best', 'Nearer', 'Unknown']);
  assert.deepEqual(go(() => null), ['Best', 'Near', 'Nearer', 'Unknown'], 'without a place the best one counts');
});
test('the list of ores names the price in the star system that is chosen', () => {
  const api = mine();
  const gold = (o) => api.ores(o).find((x) => x.key === 'gold');
  const id = (name) => api.search(name)[0].id;
  assert.deepEqual([gold().refinedId, gold().piece, gold().volatility, gold().refinedPrice], [id('Gold'), null, 1, 30000]);
  const { area, system, share, price: pays, updatedAt, place: at, placeSystem } = gold({ system: 'Pyro' }).best;
  assert.deepEqual([area, system, share, pays, updatedAt, at, placeSystem], ['Pyro V', 'Pyro', 40, 32000, NOW - DAY, AT.ruin, 'Pyro']);
  assert.deepEqual([gold().best.area, gold().best.price, gold().best.placeSystem], ['Pyro V', 30000, 'Stanton'], 'the most of it lies in Pyro, the best way to sell it is in Stanton');
  assert.deepEqual([api.ores({ system: 'Pyro' }).find((x) => x.key === 'riccite').best.price, api.ores({ system: 'Stanton' }).find((x) => x.key === 'iron').best.price], [90000, null]);
  assert.deepEqual(api.ores().map((o) => o.key).slice(0, 3), ['hadanite', 'riccite', 'gold'], 'the dearest first');
});
test('one ore knows who buys it, how far that is, and where to look for it', () => {
  const api = mine();
  const gold = api.ore('gold', { system: 'Stanton' });
  assert.deepEqual(gold.sells.map((s) => [s.place, s.price, s.flight.minutes]), [[AT.tdd, 30000, 0], [AT.cru, 31000, 5]], 'a report of 40 days ago stands behind the new ones');
  assert.deepEqual([gold.spot.place, gold.go.place, gold.found.map((f) => f.area)], ['Aberdeen', 'Hurston', ['Pyro V', 'Aberdeen', 'Hurston', 'ArcCorp']]);
  assert.deepEqual([api.ore('gold').sells.length, api.ore('gold').go.place], [3, 'Hurston'], 'the star system of the player');
  assert.deepEqual([api.ore('riccite').go.place, api.ore('riccite').go.flight.jumps, api.ore('iron').go.place, api.ore('iron').go.share], ['Pyro V', 1, 'Crusader', null], 'elsewhere if it is not here, and a place where nobody knows how often');
  assert.deepEqual([api.ore('nothing'), api.ore()], [null, null]);
});
test('what a wreck is stripped for sells at the shop of the one rule, and no shop without room for the ship is named', () => {
  const [RMC, SCRAP] = ['Recycled Material Composite', 'Scrap'];
  const { api } = market({ prices: [price(RMC, 'tiny', { sell: 8500 }), price(RMC, 'ruin', { sell: 7700 }), price(RMC, 'arc', { sell: 7600 }), price(RMC, 'cru', { sell: 9000, days: 40 }), price(RMC, 'samson', { sell: 7000 }), price(SCRAP, 'tiny', { sell: 3500 })] });
  api.setSettings({ at: AREA18 });
  const [rmc, scrap, ...none] = api.salvage().goods;
  assert.deepEqual([rmc.name, rmc.best.place, rmc.best.price, rmc.sell.place, api.sellAll([{ id: rmc.id, amount: 16 }]).single.place], [RMC, AT.arc, 7600, AT.arc, AT.arc], 'Pyro does not pay a tenth more, and the ship does not fit into Tiny Camp');
  assert.deepEqual(rmc.sellAt.map((s) => [s.short, s.price, s.flight.minutes, s.flight.jumps, s.days, s.tight, s.counts]), [['ARC-L1', 7600, 1, 0, 1, false, true], ['Ruin Station', 7700, 4, 1, 1, false, true], ["Samson & Son's", 7000, 3, 0, 1, false, true], ['Orison', 9000, 5, 0, 40, false, false]], 'the answer, then by price, and last what is known from an old report');
  assert.deepEqual([scrap.best.place, scrap.sellAt.map((s) => [s.short, s.tight]), none], [AT.tiny, [['Tiny Camp', true]], []], 'nobody else buys it');
  assert.deepEqual(structuredClone([rmc, scrap]), [rmc, scrap]);
});
test('who buys an ore as it comes out of the rock is told like everyone who buys the refined one', () => {
  const api = mine({ uexRawPrices: [price('Gold (Ore)', 'arc', { sell: 2000, days: 3 }), price('Gold (Raw)', 'tiny', { sell: 2000, days: 2 }), price('Gold (Ore)', 'hur', { sell: 2600, days: 90 })] });
  const { rawSells, sells } = api.ore('gold');
  assert.deepEqual(rawSells.map((s) => [s.place, s.short, s.price, s.flight.minutes, s.days, s.tight, s.counts]), [[AT.arc, 'ARC-L1', 2000, 1, 3, false, true], [AT.tiny, 'Tiny Camp', 2000, 3, 2, true, true], [AT.hur, 'HUR-L1', 2600, 3, 90, false, false]]);
  assert.deepEqual([rawSells[0].placeId, rawSells[0].usual], ['id_space_station:1', null], 'nobody keeps an average for raw ore');
  assert.deepEqual(Object.keys(sells[0]).filter((key) => !(key in rawSells[0])), ['stockCode', 'boxes'], 'only cargo has those');
  const uexTerminals = [{ id: 300, name: 'TDD', star_system_name: 'Stanton', planet_name: 'ARCCORP', city_name: 'Area 18' }];
  assert.equal(mine({ uexTerminals, uexRawPrices: [{ ...price('Gold (Ore)', 'arc', { sell: 2000 }), id_terminal: 300 }] }).ore('gold').rawSells[0].place, 'Area 18, ArcCorp', 'the planet as the map of the game writes it, whatever the list has');
});
test('a scanner number that adds up to nothing gets the nearest ones that do', () => {
  const api = mine();
  assert.deepEqual(api.nearNumbers('2,999'), [{ number: 3000, count: 1, names: ['Gold (Ore)', 'Iron (Ore)', 'Riccite (Ore)', 'Tin (Ore)'] }]);
  assert.deepEqual([api.nearNumbers(''), api.nearNumbers(null), api.nearNumbers('rock')], [[], [], []]);
});

const beam = (name, size, power, slots, effects) => slimMiningGear({ uuid: name, name, type: 'WeaponMining', size, mining_laser: { laser_power: { min: 1, max: power }, module_slots: slots, modifiers: Object.entries(effects).map(([effect, value]) => ({ name: effect, value })) } });
const BEAMS = [
  beam('Cool', 1, 3000, null, { resistance: -45, laser_instability: 35 }), beam('Calm', 1, 2000, 1, { resistance: 25, laser_instability: -35, optimal_charge_window_size: 40 }),
  beam('Dear', 1, 3900, 2, { resistance: -30, optimal_charge_window_size: -40, optimal_charge_window_rate: 90 }), beam('Wide', 1, 2600, 1, { resistance: -30, laser_instability: 10, optimal_charge_window_size: 60 }),
  beam('Dream', 1, 2100, 1, { resistance: -60 }), beam('Huge', 2, 4000, 3, { resistance: -50 }), beam('Little', 0, 0.8, null, { resistance: -40 }),
  makeModule([['Resistance', '-25%'], ['Mining Laser Power', '85%']], { name: 'Rime', mining_modifier: { type: 'Active', charges: 10, duration: 20, power_modifier: -0.15 } }),
];
const PAID = { Cool: 10150, Calm: 11363, Dear: 58000, Wide: 12750, Huge: 20150, Little: 4950, Rime: 1045 };
const helps = (ship, problem, kind, paid = PAID) => gearFor(BEAMS, { ship, problem, kind, shop: (g) => ({ offer: paid[g.name] ? { price: paid[g.name] } : null }) });
test('of a page that was pasted into a search only the beginning is read', () => {
  const api = mine({ wikiPlaces: [place('Yela', 'Stanton', 10, [rock('Gold (Ore)', 40)])] });
  const pasted = `yela${' '.repeat(200)}and all the rest of the page`;
  assert.deepEqual([api.areas({ q: pasted }).map((a) => a.name), api.ores({ q: `gold${pasted.slice(4)}` }).map((o) => o.name)], [api.areas({ q: 'yela' }).map((a) => a.name), api.ores({ q: 'gold' }).map((o) => o.name)]);
  assert.deepEqual([api.areas({ q: 'yela' }).length, api.areas({ q: null }).length, api.ores({ q: ['x'] }).length], [1, 1, api.ores({}).length]);
});
test('a problem, a ship or a way to mine that nobody knows has no answer, whatever it is called', () => {
  const api = mine({});
  for (const word of ['constructor', '__proto__', 'nonsense']) assert.deepEqual([helps('mole', word), helps(word, 'heat'), api.spots(word), api.rockWorth(word)], [[], [], [], []], word);
});
test('against a problem with a rock the strongest thing that is sold wins, then what spoils least, then the cheaper one', () => {
  const [best, ...others] = helps('small', 'heat');
  assert.deepEqual([best.name, best.effect, best.key, best.strong, best.bad, best.offer.price], ['Cool', 'Rock resistance -45%', 'resistance', 45, [{ key: 'instability', label: 'Instability', value: '+35%' }], 10150]);
  assert.deepEqual(others.map((g) => [g.name, g.strong, g.offer?.price ?? null]), [['Wide', 30, 12750], ['Dear', 30, 58000], ['Dream', 60, null]], 'what no shop sells stands last');
  assert.deepEqual(others[0].also, [{ key: 'window', label: 'Green zone size', value: '+60%' }]);
  assert.deepEqual(helps('small', 'heat', 'laser', {}).map((g) => g.name), ['Dream', 'Cool', 'Dear', 'Wide'], 'nobody sells any of them');
});
test('a laser fits its ship, and a module only where a laser has room for one', () => {
  assert.deepEqual([helps('mole', 'heat'), helps('roc', 'heat')].map((list) => list.map((g) => g.name)), [['Huge'], ['Little']]);
  const [rime] = helps('small', 'heat', 'module');
  assert.deepEqual([rime.name, rime.active, rime.charges, rime.seconds, rime.bad.map((e) => e.value)], ['Rime', true, 10, 20, ['-15%']]);
  assert.deepEqual([helps('roc', 'heat', 'module'), helps('boat', 'heat'), helps('small', 'rust'), helps(), helps('small', 'waste')], [[], [], [], [], []]);
});
test('what makes the green zone smaller is no help for it, and full power is what a weak laser lacks', () => {
  assert.deepEqual(helps('small', 'zone').map((g) => [g.name, g.effect]), [['Wide', 'Green zone size +60%'], ['Calm', 'Green zone size +40%']]);
  assert.deepEqual(helps('small', 'weak').map((g) => [g.name, g.effect, g.strong]), [['Dear', 'Full power 3,900', 3900], ['Cool', 'Full power 3,000', 3000], ['Wide', 'Full power 2,600', 2600], ['Dream', 'Full power 2,100', 2100]], 'the weakest of its size helps nobody');
  assert.deepEqual(helps('roc', 'weak'), []);
});
test('the shop for a laser is the one of the one rule, and a salvage ship gets the module that keeps the most', () => {
  const part = (name, type, more) => ({ uuid: name, name, type, subType: 'Gun', size: 1, grade: 'A', itemClass: null, maker: 'Somebody', requiredTags: [], lootable: false, metrics: [], ...more });
  const scraper = (name, speed, efficiency) => part(name, 'SalvageModifier', { metrics: [{ key: 'speed', label: 'Scraping speed', value: speed, better: 'high', unit: '×' }, { key: 'efficiency', label: 'Material kept', value: efficiency, better: 'high', unit: '%' }] });
  const { api } = market({
    things: [shelf('Cool', 'ruin', { buy: 9000 }), shelf('Cool', 'arc', { buy: 10150 }), shelf('Slow Scraper', 'tdd', { buy: 100 }), shelf('Fast Scraper', 'arc', { buy: 9000 }), shelf('Lossy Scraper', 'tdd', { buy: 1 })],
    more: { wikiComponents: [part('Cool', 'WeaponMining', { mining: BEAMS[0] }), scraper('Slow Scraper', 0.2, 100), scraper('Fast Scraper', 0.6, 100), scraper('Lossy Scraper', 0.9, 60), scraper('Dream Scraper', 0.8, 100)] },
  });
  api.setSettings({ at: AREA18 });
  assert.deepEqual(api.gearFor('small', 'heat').map((g) => [g.name, g.offer.place, g.offer.flight.minutes]), [['Cool', AT.arc, 1]], 'cheaper behind the tunnel, but not by enough');
  assert.deepEqual(api.gearFor('salvage').map((g) => [g.name, g.effect, g.offer?.place ?? null]), [['Fast Scraper', 'Material kept 100%', AT.arc], ['Slow Scraper', 'Material kept 100%', AT.tdd], ['Lossy Scraper', 'Material kept 60%', AT.tdd], ['Dream Scraper', 'Material kept 100%', null]]);
  assert.deepEqual([api.salvage().parts.find((p) => p.name === 'Fast Scraper').offer.place, api.miningGear()[0].offer.place], [AT.arc, AT.arc]);
  assert.deepEqual([api.gearFor(), api.gearFor(null, {}), api.gearFor('mole', 'heat', 'gadget')], [[], [], []]);
});
test('gems of which nobody knows how often they turn up stand by what one of them brings', () => {
  const gem = (key, piece) => ({ key, name: key, methods: ['By hand'], piece, tier: null });
  const caves = [{ system: 'Nyx', parent: null, places: ['Near', 'Far'], groups: [{ kind: 'hand', items: [{ name: 'Aphorite', share: null }, { name: 'Dolivine', share: null }] }] }];
  const rows = (prices) => rockWorth([gem('aphorite', 0.001), gem('dolivine', 0.001)], caves, { how: 'hand', offer: () => null, other: (o) => ({ price: prices[o.key] }), flight: () => null }).map((r) => r.key);
  assert.deepEqual([rows({ aphorite: 85000, dolivine: 110000 }), rows({ aphorite: 120000, dolivine: 110000 })], [['dolivine', 'aphorite'], ['aphorite', 'dolivine']]);
});
