const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPlaces, searchPlaces, mapOnly } = require('../src/data/places');
const live = { is_available_live: 1, is_visible: 1 };
const raw = {
  uexCities: [{ id: 1, name: 'Area 18', star_system_name: 'Stanton', planet_name: 'ArcCorp', has_clinic: 1, has_shops: 1, is_armistice: 1, ...live }],
  uexStations: [
    { id: 1, name: 'ARC-L1 Wide Forest Station', nickname: 'ARC-L1', star_system_name: 'Stanton', planet_name: 'ArcCorp', has_refinery: 1, has_refuel: 1, pad_types: 'S,M,L', ...live },
    { id: 2, name: 'Old Station', star_system_name: 'Stanton', is_available_live: 0, is_visible: 1 },
    { id: 3, name: 'Dead Station', star_system_name: 'Stanton', is_decommissioned: 1, ...live },
  ],
  uexOutposts: [{ id: 1, name: 'HDMS-Ryder', star_system_name: 'Stanton', planet_name: 'Hurston', moon_name: 'Ita', ...live }],
  uexPoi: [{ id: 1, name: 'The Pit', type: 'Racetrack', subtype: 'Racetrack', star_system_name: 'Stanton', planet_name: 'ArcCorp', has_quantum_marker: 0, ...live }],
  uexTerminals: [{ id: 50, name: 'ARC-L1', id_space_station: 1, type: 'fuel' }, { id: 51, name: 'Refinery Shop ARC-L1', displayname: 'Refinery Shop', id_space_station: 1, type: 'item' }],
  uexFuel: [{ id_terminal: 50, commodity_name: 'Quantum Fuel', price_buy: 1795, date_modified: 1797822468 }, { id_terminal: 50, commodity_name: 'Hydrogen Fuel', price_buy: 100, date_modified: 1797822468 }],
};
const places = buildPlaces(raw);

test('every kind of place is in one list, closed ones are not', () => {
  assert.deepEqual(places.map((p) => p.name).sort(), ['ARC-L1 Wide Forest Station', 'Area 18', 'HDMS-Ryder', 'The Pit']);
});
test('services, fuel and shops belong to the right place', () => {
  const s = places.find((p) => p.kind === 'Station');
  assert.deepEqual(s.services, ['refinery', 'refuel']);
  assert.deepEqual([s.fuel.quantum.price, s.fuel.hydrogen.price], [1795, 100]);
  assert.deepEqual(s.shops, ['Refinery Shop']);
  assert.equal(places.find((p) => p.name === 'Area 18').fuel, null, 'the city with the same id number is not the station');
});
test('a pasted page is read as far as a question goes, and one endless word breaks nothing', () => {
  const names = (q) => searchPlaces(places, q).map((p) => p.name);
  assert.deepEqual(names(`${'area '.repeat(40)}and the rest of the page`), ['Area 18']);
  assert.deepEqual([names('x'.repeat(90000)), names('area18'.repeat(9000))], [[], []]);
  const { api } = market({});
  assert.deepEqual(api.places({ q: `${'area '.repeat(40)}and the rest of the page` }).rows.map((p) => p.name), ['Area 18']);
});
test('search by name, nickname, moon and service', () => {
  const names = (q, o) => searchPlaces(places, q, o).map((p) => p.name);
  assert.deepEqual(names('arc-l1'), ['ARC-L1 Wide Forest Station']);
  assert.deepEqual(names('ita'), ['HDMS-Ryder']);
  assert.deepEqual(names('', { services: ['refinery'] }), ['ARC-L1 Wide Forest Station']);
  assert.deepEqual(names('', { services: ['refinery', 'clinic'] }), []);
  assert.deepEqual(names('', { system: 'Pyro' }), []);
  assert.deepEqual(names('race'), ['The Pit']);
});
test('missing files do not crash it', () => assert.deepEqual(buildPlaces({}), []));

const more = buildPlaces({
  ...raw,
  uexStations: [...raw.uexStations, { id: 4, name: 'Green Imperial Housing Exchange', nickname: 'GrimHEX', star_system_name: 'Stanton', planet_name: 'Crusader', moon_name: 'Yela', is_monitored: 0, ...live }, { id: 5, name: 'Everus Harbor', star_system_name: 'Stanton', planet_name: 'Hurston', is_monitored: 1, ...live }],
  uexOutposts: [...raw.uexOutposts, { id: 2, name: 'Goldenrod Workcenter', type: 'Outpost', star_system_name: 'Stanton', planet_name: 'MicroTech', has_refuel: 1, pad_types: 'M,L', ...live }],
  uexPoi: [...raw.uexPoi, { id: 2, name: 'Goldenrod Workcenter', type: 'Distribution Centre', star_system_name: 'Stanton', planet_name: 'MicroTech', has_freight_elevator: 1, has_quantum_marker: 1, ...live }],
  uexTerminals: [...raw.uexTerminals, { id: 60, name: 'Admin', id_space_station: 4, type: 'commodity', is_nqa: 1 }, { id: 61, name: 'Refuel', id_poi: 2, type: 'fuel' }],
  uexFuel: [...raw.uexFuel, { id_terminal: 61, commodity_name: 'Hydrogen Fuel', price_buy: 77, date_modified: 1797822468 }],
});
const find = (q) => searchPlaces(more, q);
test('a place that is in two of the lists is there once, with all that both know', () => {
  const all = more.filter((p) => p.name === 'Goldenrod Workcenter');
  assert.equal(all.length, 1);
  const [p] = all;
  assert.deepEqual([p.kind, p.type, p.services, p.pads, p.marker, p.fuel.hydrogen.price], ['Outpost', 'Distribution Centre', ['refuel', 'freight'], 'M,L', true, 77]);
  assert.deepEqual(find('distribution').map((x) => x.name), ['Goldenrod Workcenter']);
});
test('where crimes count, and who takes stolen goods', () => {
  const [hex] = find('grim hex');
  assert.deepEqual([hex.name, hex.monitored, hex.services.includes('stolen')], ['Grim HEX', false, true]);
  assert.equal(find('everus')[0].monitored, true);
  assert.deepEqual(searchPlaces(more, '', { services: ['stolen'] }).map((p) => p.name), ['Grim HEX']);
});
test('one spelling for one thing: a planet is written as on the star map, who runs a place has one name, and nothing lies around itself', () => {
  const at = (name, star_system_name, more) => ({ id: ids++, name, star_system_name, ...more, ...live });
  let ids = 1;
  const lists = {
    uexCities: [at('New Babbage', 'Stanton', { planet_name: 'MicroTech', faction_name: 'United Empire of Earth', jurisdiction_name: 'microTech' }), at('Levski', 'Nyx', { orbit_name: 'Delamar', jurisdiction_name: 'People&apos;s Alliance' })],
    uexStations: [at('Pyro Gateway (Stanton)', 'Stanton', { orbit_name: 'Pyro Gateway (Stanton system)', jurisdiction_name: 'UEE' }), at("People's Service Station Alpha", 'Nyx', { orbit_name: "People's Service Station Alpha", faction_name: "People's Alliance" })],
    uexOutposts: [at('Rayari Anvik Research Outpost', 'Stanton', { moon_name: 'Calliope', planet_name: 'Microtech', faction_name: 'Rough & Ready' }), at('Old Camp', 'Stanton', {})],
  };
  const gameMap = { places: [{ name: 'microTech', system: 'Stanton', body: 'Planet' }, { name: 'Calliope', system: 'Stanton', body: 'Moon' }, { name: 'Rayari Anvik Research Outpost', system: 'Stanton', on: 'Calliope' }] };
  const said = (raw, key) => Object.fromEntries(buildPlaces(raw).map((p) => [p.name, p[key]]));
  assert.deepEqual(said({ ...lists, gameMap }, 'around'), { Levski: 'Delamar', "People's Service Station Alpha": '', 'New Babbage': 'microTech', 'Old Camp': '', 'Pyro Gateway (Stanton)': '', 'Rayari Anvik Research Outpost': 'Calliope, microTech' });
  assert.equal(said(lists, 'around')['New Babbage'], 'MicroTech', 'without the map as the list has it');
  assert.deepEqual(said(lists, 'faction'), { Levski: "People's Alliance", "People's Service Station Alpha": "People's Alliance", 'New Babbage': 'United Empire of Earth', 'Old Camp': null, 'Pyro Gateway (Stanton)': 'United Empire of Earth', 'Rayari Anvik Research Outpost': 'Rough & Ready' });
  assert.deepEqual(['uee', 'pyro gateway stanton system', 'microtech'].map((q) => searchPlaces(buildPlaces({ ...lists, gameMap }), q).map((p) => p.name)), [['Pyro Gateway (Stanton)'], ['Pyro Gateway (Stanton)'], ['New Babbage', 'Rayari Anvik Research Outpost']], 'the words of the lists still find it');
});
test('a place is found when its name is typed in one word, or with a letter wrong', () => {
  assert.deepEqual(find('grimhex').map((p) => [p.name, !!p.near]), [['Grim HEX', false]]);
  assert.deepEqual(find('area18').map((p) => p.name), ['Area 18']);
  assert.deepEqual(find('green imperial medical').map((p) => [p.name, !!p.near]), [['Grim HEX', false]], 'the name of its clinic, which jobs send you to');
  assert.deepEqual(mapOnly({ places: [{ name: 'Green Imperial Medical', system: 'Stanton', on: 'Yela', x: 1, y: 1, z: 0, hidden: true }] }, more), [], 'and it is no place of its own');
  assert.deepEqual(find('evrus harbor').map((p) => [p.name, p.near]), [['Everus Harbor', true]]);
  assert.deepEqual(find('zzzz'), []);
  assert.equal(more.some((p) => p.near), false, 'the list itself stays as it was');
});
test('the short names players use for two cities come first', () => {
  const cities = buildPlaces({ uexCities: [{ id: 1, name: 'Area 18', star_system_name: 'Stanton', planet_name: 'ArcCorp', ...live }, { id: 2, name: 'New Babbage', star_system_name: 'Stanton', planet_name: 'microTech', ...live }], uexOutposts: [{ id: 3, name: 'Cluster NBD-102', star_system_name: 'Stanton', planet_name: 'microTech', ...live }] });
  const names = (q) => searchPlaces(cities, q).map((p) => p.name);
  assert.deepEqual([names('a18'), names('nb')], [['Area 18'], ['New Babbage', 'Cluster NBD-102']]);
});
test('the place that is called exactly as typed comes before those that only have the same words', () => {
  const at = (id, name, star_system_name = 'Stanton') => ({ id, name, star_system_name, ...live });
  const all = buildPlaces({ uexStations: [at(1, 'Stanton Gateway (Pyro)', 'Pyro'), at(2, 'Pyro Gateway (Stanton)'), at(3, 'Annex MIC-L1'), at(4, 'MIC-L1 Shallow Frontier Station')], uexOutposts: [at(1, 'Shubin Processing Facility SPMC-10'), at(2, 'Shubin Processing Facility SPMC-1')] });
  assert.deepEqual(['Pyro Gateway (Stanton)', 'mic-l1', 'Shubin Processing Facility SPMC-1'].map((q) => searchPlaces(all, q).map((p) => p.name)), [
    ['Pyro Gateway (Stanton)', 'Stanton Gateway (Pyro)'], ['MIC-L1 Shallow Frontier Station', 'Annex MIC-L1'], ['Shubin Processing Facility SPMC-1', 'Shubin Processing Facility SPMC-10'],
  ]);
});
test('what only the star map has: places to go to, each name once for each moon', () => {
  const at = (name, on, more = {}) => ({ name, system: 'Pyro', x: 1, y: 2, z: 0, ...(on && { on }), ...more });
  const map = { drives: [], places: [
    at('Farro Data Center II', 'Pyro IV'), at('Farro Data Center I', 'Pyro IV'), at('Derelict Outpost', 'Monox', { hidden: true }), at('Derelict Outpost', 'Monox', { hidden: true, x: 3 }), at('Derelict Outpost', 'Bloom', { hidden: true }),
    at('Pyro IV', null, { body: 'Planet' }), at('Dudley Clinic', null, { hidden: true }), at('PYR1 L1', null), at('PYR1 L1-A Entrance', null, { hidden: true }), at('Mining Claim #2JR-IH4', 'Monox', { hidden: true }), at('Pyro - Nyx Jump Point', null), at('RSI Event Platform', null), at('ArcCorp Security Post 017', 'Bloom'),
    { ...at('Area18', 'ArcCorp'), system: 'Stanton' }, at('RMB-ALME', null),
  ] };
  const spots = mapOnly(map, places);
  assert.deepEqual(spots.map((p) => [p.name, p.around, p.hidden, p.times]), [
    ['ArcCorp Security Post 017', 'Bloom', false, 1], ['Derelict Outpost', 'Bloom', true, 1], ['Derelict Outpost', 'Monox', true, 2], ['Farro Data Center I', 'Pyro IV', false, 1], ['Farro Data Center II', 'Pyro IV', false, 1], ['RMB-ALME', '', false, 1],
  ], 'no clinic inside a station, no bare point in space, no claim, and nothing that is in the other lists under another spelling');
  assert.equal(new Set(spots.map((p) => p.id)).size, spots.length);
  assert.deepEqual(searchPlaces(spots, 'farro center').map((p) => p.name), ['Farro Data Center I', 'Farro Data Center II']);
  assert.deepEqual(searchPlaces(spots, 'bunker').map((p) => p.name), ['ArcCorp Security Post 017'], 'the word players use');
  assert.deepEqual(mapOnly(null, places), []);
});

// --- One place ---
const { shopsOf, shopName, stepAt } = require('../src/data/places');
const { createSpell } = require('../src/data/spell');
const { market, price, gear, AT, NOW } = require('./market.cjs');
const DAY = 86400000;

test('the shops of a place, the largest first, each with what it has the most of', () => {
  const thing = (what, shop, days = 1, more) => ({ kind: 'item', what, shop, offer: { updatedAt: NOW - days * DAY, old: days > 60 }, ...more });
  const [blast, mass, dogs] = ['Cubby Blast', 'CenterMass, IO North Tower', 'Hot Dogs'];
  const sells = [...Array.from({ length: 3 }, () => thing('Helmet', blast)), ...Array.from({ length: 2 }, () => thing('Magazine', blast, 5)), thing('Food', blast), thing('Drink', blast), thing('Missile', mass, 3), thing('Food', dogs, 90), thing('Light freight', 'Astro Armada', 2, { kind: 'ship' })];
  const got = shopsOf({ gearBuy: sells, gearSell: [thing('Missile', mass, 2), thing('Missile', 'Dumper')] });
  assert.deepEqual(got.map((s) => [s.shop, s.sells, s.buys, s.kinds.map((k) => `${k.count} ${k.name}`).join(', '), (NOW - s.updatedAt) / DAY, s.old]), [
    ['Cubby Blast', 7, 0, '3 Helmet, 2 Magazine, 1 Drink', 1, false], ['CenterMass, IO North Tower', 1, 1, '1 Missile', 2, false], ['Astro Armada', 1, 0, '1 Ship', 2, false], ['Hot Dogs', 1, 0, '1 Food', 90, true], ['Dumper', 0, 1, '1 Missile', 1, false],
  ]);
  assert.deepEqual(shopsOf({ gearBuy: [], gearSell: [] }), []);
});
test('a shop is named by its counter and the building, as in the steps of a way', () => {
  const read = (shop, place, source = 'UEX') => shopName({ shop, place, source }, { name: place.split(', ')[0] });
  assert.deepEqual([read('CenterMass - IO North Tower - Area 18', 'Area 18, ArcCorp'), read('Cubby Blast - Area18', 'Area 18, ArcCorp'), read('Ship Weapons - HUR-L3', 'HUR-L3 Thundering Express Station, Hurston')], ['CenterMass, IO North Tower', 'Cubby Blast', 'Ship Weapons']);
  assert.deepEqual([read('Pharmacy - Orison General Hospital', 'Orison, Crusader'), read('Plaza - IO-North tower - Centermass', 'Area 18, ArcCorp', 'CStone')], ['Pharmacy, Orison General Hospital', 'Centermass, IO-North tower'], 'the hospital was lost, and "Plaza" stood for the counter'); // each of the two pages about a shop had its own rule
  assert.deepEqual([read("Samson & Son's", "Samson & Son's, Hurston"), read(null, 'Levski')], ["Samson & Son's", 'Levski'], 'one called like its place keeps the name');
});
test('the step of the job on hand, where it names this place, says what is left to do there', () => {
  const [area18, arc] = [{ name: 'Area 18', system: 'Stanton' }, { name: 'ARC-L1 Wide Forest Station', system: 'Stanton' }];
  const gate = { name: 'Pyro Gateway (Stanton)', system: 'Stanton' };
  const spell = createSpell([area18, arc, gate, { name: 'Lorville', system: 'Stanton' }]);
  const job = (step) => ({ id: 'j', title: 'Small haul to Area18', from: 'Covalex', step, done: 2, total: 5, endsAt: NOW + 5 });
  const at = (p, step, system = 'Stanton') => stepAt(p, job(step), { spell, system });
  const step = at(area18, 'Deliver 3/5 SCU of Agricium to Area18');
  assert.deepEqual(step, { text: 'Deliver 2 more SCU of Agricium here', left: 2, unit: 'SCU', what: 'Agricium', id: 'j', title: 'Small haul to Area 18', from: 'Covalex', endsAt: NOW + 5 }, 'the title spelled like the step');
  assert.equal(at(arc, 'Deliver 3/5 SCU of Agricium to Area18'), null);
  assert.equal(at(area18, 'Deliver 0/5 SCU of Agricium to Area18').text, 'Deliver 5 SCU of Agricium here');
  assert.equal(at(arc, 'Collect 1/4 SCU of Waste from ARC-L1').text, 'Collect 3 more SCU of Waste here');
  assert.equal(at(area18, 'Deliver 1/2 SCU of Waste to Area18 on ArcCorp').text, 'Deliver 1 more SCU of Waste here');
  assert.deepEqual([at(area18, 'Deliver 5/5 SCU of Agricium to Area18'), at(area18, 'Go to Area18')].map((x) => [x.text, x.left]), [['Deliver 5/5 SCU of Agricium to Area 18', 0], ['Go to Area 18', null]], 'the words of the game where nothing can be counted');
  assert.deepEqual([at(area18, 'Go to the marked place'), at(area18, null), stepAt(area18, null, { spell }), stepAt(area18, undefined), stepAt({ name: 'Lorville', system: 'Stanton' }, job('Bring the Lorvilleans home'))], [null, null, null, null, null]);
  assert.deepEqual([at(gate, 'Deliver 0/2 SCU of Waste to Pyro Gateway')?.left, at(gate, 'Deliver 0/2 SCU of Waste to Pyro Gateway', 'Nyx')], [2, null], 'two star systems have a gate of that name');
});
const idAt = (api, name) => api.places({ q: name }).rows.find((p) => p.name === name).id;
test('what is worth buying here is sold where the ship can land, after a flight that is worth it', () => {
  const { api } = market({ prices: [
    price('Waste', 'tdd', { buy: 100, stock: 50 }), price('Waste', 'tiny', { sell: 900, room: 50 }), price('Waste', 'arc', { sell: 150, room: 50 }), price('Waste', 'ruin', { sell: 160, room: 50 }),
    price('Scrap', 'tdd', { buy: 200, stock: 50 }), price('Scrap', 'arc', { sell: 190, room: 50 }), price('Gold', 'tdd', { sell: 500, room: 50 }), price('Iron', 'tdd', { buy: 10, stock: 50 }), price('Iron', 'tdd', { sell: 99, room: 5 }),
  ] });
  const { cargoBuy, cargoSell } = api.place(idAt(api, 'Area 18'));
  assert.deepEqual(cargoBuy.map((r) => [r.name, r.offer.price, r.best?.price ?? null, r.best?.short ?? null, r.profit]), [['Waste', 100, 150, 'ARC-L1', 50], ['Iron', 10, null, null, null], ['Scrap', 200, 190, 'ARC-L1', null]], 'the camp pays most but its pads are too small, and one more jump for 10 is none');
  assert.deepEqual(cargoSell.map((r) => r.name), ['Gold', 'Iron']);
});
test('with `guided` a cargo from here is sold in the star system of the place, and the answer names it where that changed something', () => {
  const { api } = market({ prices: [
    price('Waste', 'tdd', { buy: 100, stock: 50 }), price('Waste', 'arc', { sell: 150, room: 50 }), price('Waste', 'ruin', { sell: 900, room: 50 }),
    price('Gold', 'tdd', { buy: 100, stock: 50 }), price('Gold', 'ruin', { sell: 500, room: 50 }), price('Iron', 'arc', { buy: 10, stock: 50 }), price('Iron', 'tdd', { sell: 99, room: 5 }),
  ] });
  const goes = (x, o) => { const { cargoBuy, guided } = api.place(x, o); return [guided, ...cargoBuy.map((r) => [r.name, r.best?.short ?? null, r.profit])]; };
  assert.deepEqual(goes('Area 18'), [null, ['Waste', 'Ruin Station', 800], ['Gold', 'Ruin Station', 400]]);
  assert.deepEqual(goes('Area 18', { guided: true }), ['Stanton', ['Waste', 'ARC-L1', 50], ['Gold', null, null]], 'nobody in Stanton takes the gold');
  assert.deepEqual(goes('ARC-L1', { guided: true }), [null, ['Iron', 'Area 18', 89]], 'the same answer as without it, so nothing is said');
  for (const odd of [null, 7, 'x', { guided: null }]) assert.deepEqual(goes('Area 18', odd), goes('Area 18'));
});
test('a place says on what it stands, whether the ship finds a pad there, and whether they are there', () => {
  const { api } = market({});
  const told = (x) => { const p = api.place(x); return [p.short, p.planet, p.moon, p.tight, p.here]; };
  assert.deepEqual([told('Oven'), told(AT.arc), told('Pyro Gateway'), told('Tiny Camp')], [['Oven', 'Hurston', 'Aberdeen', false, false], ['ARC-L1', 'ArcCorp', null, false, false], ['Pyro Gateway', null, null, false, false], ['Tiny Camp', 'Hurston', null, true, false]], 'a gate flies free, and nobody said where they are');
  api.setSettings({ shipId: 'dart', at: { place: AT.tiny, name: 'Tiny Camp', system: 'Stanton', by: 'you', seen: NOW } });
  assert.deepEqual([told('Tiny Camp').slice(3), told('Oven').slice(3)], [[false, true], [false, false]], 'a small ship fits, and now they are there');
  api.setSettings({ at: { place: 'Pyro Gateway', name: 'Pyro Gateway', system: 'Stanton', by: 'you', seen: NOW } });
  assert.deepEqual([api.place('Pyro Gateway').here, api.place('Tiny Camp').here], [true, false], 'also at one that only the star map has');
  const { game } = api;
  api.game = () => ({ state: 'playing', now: { place: { id: 'id_space_station:1', at: AT.arc, system: 'Stanton' }, job: null } });
  assert.deepEqual([api.place(AT.arc).here, api.place('Pyro Gateway').here], [true, false], 'the game knows better');
  api.game = game;
  assert.deepEqual(structuredClone(api.place('Oven')), api.place('Oven'));
});
test('a name as it was typed goes before what begins with it, also where only the star map has it', () => {
  const drives = [{ name: 'Plain Drive', speed: 200e6, first: 10e6, second: 10e6, engage: 1500, spool: 5, ships: ['hauler'] }]; // a map without any is taken for a broken one
  const gameMap = { drives, places: ['Mining Facility SMC-1', 'Old Mining Facility SMC-1'].map((name) => ({ name, system: 'Stanton', on: 'Hurston', x: 1, y: 1, z: 0 })) };
  const { api } = market({ more: { gameMap, uexOutposts: [{ id: 1, name: 'Mining Facility SMC-10', star_system_name: 'Stanton', planet_name: 'Hurston', ...live }] } });
  assert.deepEqual(api.places({ q: 'Mining Facility SMC-1' }).rows.map((p) => p.name), ['Mining Facility SMC-1', 'Mining Facility SMC-10', 'Old Mining Facility SMC-1']);
});
test('a list of places says the same about each: its short name, and on what it stands', () => {
  const { api } = market({});
  const { rows } = api.places({ limit: 99 });
  const said = ({ short, planet, moon }) => [short, planet, moon];
  assert.deepEqual(rows.map(said), rows.map((r) => said(api.place(r.id))));
  assert.deepEqual([said(rows.find((r) => r.name === 'Oven')), said(api.places({ q: 'Pyro Gateway' }).rows[0])], [['Oven', 'Hurston', 'Aberdeen'], ['Pyro Gateway', null, null]], 'also for one that only the star map has');
});
test('a place that nobody called safe or watched is not said to be the opposite', () => {
  const { api } = market({ things: [gear('Helmet', 'tdd', { buy: 90 }), gear('Rifle', 'tdd', { buy: 900, sell: 100 })] });
  const [city, camp, oven] = ['Area 18', 'Tiny Camp', 'Oven'].map((name) => api.place(idAt(api, name)));
  assert.deepEqual([city, camp, oven].map((p) => [p.safe, p.watched, p.hot, p.armistice]), [[true, true, false, true], [null, null, false, false], [null, null, true, false]]);
  assert.deepEqual([city.gearShops.map((s) => [s.shop, s.sells, s.buys]), city.gearBuy.map((r) => [r.name, r.shop])], [[['TDD', 2, 1]], [['Helmet', 'TDD'], ['Rifle', 'TDD']]]);
  assert.deepEqual([camp.gearShops, camp.step], [[], null]);
  assert.deepEqual(structuredClone(city), city);
  assert.deepEqual(['nowhere', null, undefined, {}, 7].map((id) => api.place(id)), Array(5).fill(null));
});
const gate = (id, name, star_system_name) => ({ id, name: `${name} (${star_system_name})`, orbit_name: `${name} (${star_system_name} system)`, star_system_name, is_available_live: 1 });
const twice = [['Hurston', 'Ita'], ['Crusader', 'Yela']].map(([planet_name, moon_name], i) => ({ id: 8 + i, name: 'Jumptown', planet_name, moon_name, star_system_name: 'Stanton', is_available_live: 1 }));
test('a place opens by its id and by every name that an offer, a stop, the game or a page has for it', () => {
  const stations = [[1, 'ARC-L1 Wide Forest Station', 'ArcCorp'], [2, "People's Service Station Alpha", null], [3, 'Checkmate Station', 'Monox']].map(([id, name, planet_name]) => ({ id, name, planet_name, star_system_name: 'Stanton', is_available_live: 1 }));
  const { api } = market({ more: { uexStations: [...stations, gate(4, 'Pyro Gateway', 'Stanton'), gate(5, 'Pyro Gateway', 'Nyx'), gate(6, 'Stanton Gateway', 'Pyro')], uexOutposts: twice } });
  const id = (x) => api.place(x)?.id ?? null;
  assert.deepEqual(['id_space_station:1', 'ARC-L1', 'arc l1', 'ARC-L1 Wide Forest Station', 'ARC-L1 Wide Forest Station, ArcCorp', { place: AT.arc, system: 'Stanton' }, { place: 'ARC-L1', system: 'Stanton' }, { placeId: 'id_space_station:1' }].map(id), Array(8).fill('id_space_station:1'));
  assert.deepEqual(['Area 18', 'Area18', 'Area18, ArcCorp', 'PSS Alpha', "People's Service Station Alpha", 'Checkmate', 'Checkmate Station, Monox'].map(id), ['id_city:1', 'id_city:1', 'id_city:1', 'id_space_station:2', 'id_space_station:2', 'id_space_station:3', 'id_space_station:3']);
  assert.deepEqual(['Pyro Gateway (Stanton)', 'Pyro Gateway (Nyx)', 'Pyro Gateway, Nyx', 'Pyro Gateway (Nyx system)', { place: 'Pyro Gateway', system: 'Nyx' }].map(id), ['id_space_station:4', 'id_space_station:5', 'id_space_station:5', 'id_space_station:5', 'id_space_station:5'], 'two star systems have a gate of that name, and a search finds the one on the other side first');
  assert.deepEqual([id('Pyro Gateway'), api.setSettings({ at: { place: 'Pyro Gateway (Nyx)', name: 'Pyro Gateway', system: 'Nyx', by: 'you', seen: NOW } }) && id('Pyro Gateway')], ['id_space_station:4', 'id_space_station:5'], 'when nobody says which, the one in the own star system');
  assert.deepEqual([id('Jumptown, Yela'), id('Jumptown, Ita'), id('Jumptown, Nowhere')], ['id_outpost:9', 'id_outpost:8', 'id_outpost:8'], 'what stands around it decides, as far as it is known');
  assert.deepEqual([{ place: 'Area 18', system: 'Pyro' }, 'ArcCorp', 'Area', 'Aera 18', 'Service Station', '', ' ', { place: 7 }, { placeId: 'x' }, [], () => 1].map(id), Array(11).fill(null), 'no guess: a planet, a part of a name and one with a slip are for the search');
  assert.deepEqual(api.place('ARC-L1'), api.place('id_space_station:1'));
});
test('a place that only the star map has opens by its name too', () => {
  const { api } = market({});
  assert.deepEqual([api.place('Pyro Gateway'), api.place({ place: 'Stanton Gateway', system: 'Pyro' })].map((p) => [p.kind, p.system]), [['Only on the star map', 'Stanton'], ['Only on the star map', 'Pyro']]);
});
test('two places of one name on two moons keep their prices apart, and one place in two lists shows them on both', () => {
  const { api } = market({ prices: [price('Waste', 'samson', { sell: 200, room: 9 })], more: { uexOutposts: [
    { id: 1, name: 'Jumptown', planet_name: 'Hurston', moon_name: 'Ita', star_system_name: 'Stanton', is_available_live: 1 }, { id: 9, name: 'Jumptown', planet_name: 'Crusader', moon_name: 'Yela', star_system_name: 'Stanton', is_available_live: 1 },
  ], uexPoi: [{ id: 5, name: 'Jumptown', moon_name: 'Ita', star_system_name: 'Stanton', is_available_live: 1 }] } });
  const sold = (id) => api.place(id).cargoSell.length;
  assert.deepEqual(['id_outpost:1', 'id_outpost:9', 'id_poi:5'].map(sold), [1, 0, 1]);
});
test('the step of the job that the game tracks stands on the page of its place', () => {
  const { api } = market({});
  const game = api.game;
  api.game = () => ({ state: 'playing', now: { place: { at: 'Area 18, ArcCorp', system: 'Stanton' }, job: { id: null, title: 'Small haul', from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium to Area18', done: 2, total: 5, endsAt: NOW + 60000 } } });
  assert.deepEqual([api.place(idAt(api, 'Area 18')).step.text, api.place(idAt(api, 'Orison')).step], ['Deliver 2 more SCU of Agricium here', null]);
  api.game = game;
  assert.equal(api.place(idAt(api, 'Area 18')).step, null, 'not connected');
});
test('what flies close to a planet or a moon belongs to it, also where the lists don\'t say so', () => {
  const free = (id, name, more) => ({ id, name, star_system_name: 'Nyx', is_available_live: 1, ...more });
  const on = (name, x, more) => ({ name, system: 'Nyx', x, y: 0, z: 0, ...more });
  const gameMap = { drives: [], places: [on('Nyx I', 10, { body: 'Planet', size: 0.001 }), on('Nyx II', 30, { body: 'Planet', size: 0.001 }), on('Stony', 31, { body: 'Moon' }), on('Delta', 10.03), on('Far Out', 20), on('Base', 31.1)] };
  const got = buildPlaces({ gameMap, uexStations: [free(1, 'Delta'), free(2, 'Far Out'), free(3, 'Base'), free(4, 'Not Drawn'), free(5, 'Told', { planet_name: 'Nyx II' })] });
  assert.deepEqual(got.map((p) => [p.name, p.around, !!p.floats]), [['Base', 'Stony, Nyx II', true], ['Delta', 'Nyx I', true], ['Far Out', '', false], ['Not Drawn', '', false], ['Told', 'Nyx II', false]]);
  assert.equal(searchPlaces(got, 'nyx i')[0].name, 'Delta', 'and is found by it');
});
