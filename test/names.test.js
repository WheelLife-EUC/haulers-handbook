'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createNames } = require('../src/game/names');
const { buildCatalog } = require('../src/data/catalog');
const { buildPlaces, mapOnly } = require('../src/data/places');
const { world, mission, make } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');

// ---- the small world of the other tests, with a few more places and jobs

const day = (ago) => Math.floor(NOW / 1000) - ago * 86400;
const there = (system, planet, more) => ({ star_system_name: system, planet_name: planet, is_available_live: 1, ...more });
const SHOPS = [
  { id: 201, ...there('Pyro', 'Monox', { space_station_name: 'Checkmate Station' }) },
  { id: 202, ...there('Stanton', null, { space_station_name: 'Pyro Gateway (Stanton)' }) },
  { id: 203, ...there('Nyx', null, { space_station_name: 'Pyro Gateway (Nyx)' }) },
  { id: 204, ...there('Stanton', 'Crusader', { outpost_name: "Brio's Breaker Yard", moon_name: 'Daymar' }) },
  { id: 205, ...there('Stanton', 'Crusader', { moon_name: 'Cellin' }) }, // a terminal somewhere on it
  { id: 206, ...there('Stanton', 'Crusader', { outpost_name: 'Jumptown', moon_name: 'Yela' }) },
  { id: 207, ...there('Stanton', 'Crusader', { outpost_name: 'Jumptown', moon_name: 'Daymar' }) },
  { id: 208, ...there('Stanton', 'MicroTech', { space_station_name: 'Port Tressler' }) },
  { id: 209, ...there('Stanton', 'Hurston', { outpost_name: 'HDMS-Forgotten' }) },
  { id: 210, ...there('Stanton', 'Crusader', { moon_name: 'Daymar' }) },
  { id: 211, ...there('Pyro', null, { space_station_name: 'Rest Stop' }) },
  { id: 212, ...there('Stanton', null, { space_station_name: 'Rest Stop' }) }, // this one only sells
];
const HAUL = 'Rookie Rank - Small Cargo Haul';
const COVALEX = { giver: 'Covalex Independent Contractors', faction: 'Covalex' };
function data() {
  const r = world();
  r.uexTerminals.push(...SHOPS.map((t) => ({ name: 'Admin office', ...t })));
  r.uexCommodityPrices.push(...SHOPS.map(({ id }) => ({ id_commodity: 1, id_terminal: id, price_buy: id === 212 ? 8000 : 0, price_sell: id === 212 ? 0 : 9000, status_sell: 2, date_modified: day(id === 209 ? 400 : 1), commodity_name: 'Agricium' })));
  r.uexCities = [{ id: 1, name: 'Area 18', ...there('Stanton', 'ArcCorp') }];
  r.uexStations = [{ id: 1, name: 'Checkmate Station', ...there('Pyro', 'Monox') }, { id: 2, name: 'Pyro Gateway (Stanton)', ...there('Stanton') }, { id: 3, name: 'Pyro Gateway (Nyx)', ...there('Nyx') }, { id: 4, name: 'Port Tressler', ...there('Stanton', 'MicroTech') }];
  r.uexOutposts = [
    { id: 1, name: 'Jumptown', ...there('Stanton', 'Crusader', { moon_name: 'Yela' }) }, { id: 2, name: 'Jumptown', ...there('Stanton', 'Crusader', { moon_name: 'Daymar' }) },
    { id: 3, name: 'Shubin Mining Facility SMCa-6', ...there('Stanton', 'MicroTech', { moon_name: 'Calliope' }) }, { id: 4, name: 'Outpost 54', ...there('Stanton', 'MicroTech') },
  ];
  r.uexPoi = [{ id: 1, name: 'Shubin Mining Facility SMCA-6', ...there('Stanton', null, { moon_name: 'Calliope' }) }];
  const spot = (name, system, on, more) => ({ name, system, x: 1, y: 1, z: 0, ...(on && { on }), ...more });
  r.gameMap = { drives: [], places: [
    spot('Stanton', 'Stanton', null, { body: 'Star' }), spot('Pyro', 'Pyro', null, { body: 'Star' }), spot('Terra', 'Terra', null, { body: 'Star' }), spot('Area18', 'Stanton', 'ArcCorp'), spot('Crusader', 'Stanton', null, { body: 'Planet' }), spot('Cellin', 'Stanton', null, { body: 'Moon' }), spot('Daymar', 'Stanton', null, { body: 'Moon' }),
    spot('Vision Center', 'Stanton', 'Crusader'), spot('Vision Center', 'Stanton', 'microTech'), spot('Contested Zone', 'Pyro'), spot('Contested Zone', 'Pyro', 'Bloom'), spot('Asteroid Mining Base', 'Nyx'),
  ] };
  r.wikiMissions.push(
    mission('2598694a-6283-4800-bd13-a921dba84526', 'A Chance to Impress', { giver: 'Vaughn', faction: 'Vaughn', debug: 'Vaughn_Nyx_Assassination_Intro' }),
    mission('h1', HAUL, { ...COVALEX, debug: 'HaulCargo_Stanton1' }), mission('h2', 'Member Rank - Small Cargo Haul', { ...COVALEX, debug: 'HaulCargo_Twice' }), mission('h3', 'Member Rank - Small Cargo Haul', { ...COVALEX, debug: 'HaulCargo_Twice' }),
    mission('h4', HAUL, { giver: 'Red Wind Linehaul', faction: 'Red Wind Linehaul' }), mission('h5', '第十八区', { giver: 'Covalex', faction: null }),
    mission('n1', 'Pro Tem Suspect Apprehension', { faction: null, debug: 'NorthRock_Bounty_PVP_Intro' }), mission('n2', 'Pro Tem Suspect Apprehension', { faction: 'Northrock Service Group', older: true, debug: 'PU_PVP_Bounty' }),
    mission('n3', 'Rookie Rank - Direct Small Cargo Haul', { ...COVALEX, released: false, off: true, debug: 'HaulCargo_Off' }),
  );
  return r;
}
/** What the service has in hand for its parts, put together from one set of lists. */
function modelsOf(raw) {
  const catalog = buildCatalog(raw, NOW);
  const places = buildPlaces(raw);
  return { raw, catalog, places, spots: mapOnly(raw.gameMap, places), areas: [], missions: new Map([...catalog.missions, ...catalog.events, ...catalog.older, ...catalog.off].map((m) => [m.uuid, m])) };
}
const names = createNames({ m: modelsOf(data()) });
/** A path the way the game sends it, the star system first. */
const at = (...steps) => names.placeOf(steps.map((name, i) => ({ id: `Record_${i}`, name })));

// ---- star systems

test('a star system is known by its name, however it is written', () => {
  for (const name of ['Stanton', 'PYRO', ' Nyx ', 'Stanton System', 'Nyx  Star System', 'Terra']) assert.equal(names.isSystem(name), true, name);
  for (const name of ['ArcCorp', 'Castra', 'System', '', null, undefined, 'constructor', '第十八区']) assert.equal(names.isSystem(name), false, String(name));
});

// ---- ships

test('a ship is found by the name of its class, in any case', () => {
  for (const model of ['AEGS_Gladius', 'aegs_gladius', ' AEGS_GLADIUS ']) assert.equal(names.shipOf({ model, name: '' }).id, 'b6b59889', model);
  assert.equal(names.shipOf({ model: 'AEGS_Gladius', name: 'Something else' }).name, 'Gladius', 'the class goes first');
});
test('a ship of a class nobody has listed is found by its full or its short name', () => {
  for (const name of ['Aegis Gladius', 'aegis  gladius', 'GLADIUS']) assert.equal(names.shipOf({ model: 'AEGS_Gladius_PU_AI_SEC', name }).id, 'b6b59889', name);
});
test('an edition nobody has listed is not taken for the plain ship', () => {
  assert.equal(names.shipOf({ model: 'AEGS_Gladius_Dunlevy', name: 'Aegis Gladius Dunlevy' }), null);
  assert.equal(names.shipOf({ model: 'AEGS_Glad', name: 'Glad' }), null);
  for (const nothing of [undefined, null, {}, { model: '', name: '' }, { model: 'constructor', name: '__proto__' }, { model: null, name: '第十八区' }]) assert.equal(names.shipOf(nothing), null);
});

// ---- places

test('a city is found although the game writes it in another way', () => {
  assert.deepEqual(at('Stanton', 'ArcCorp', 'Area18'), { name: 'Area18', path: 'Area18, ArcCorp, Stanton', system: 'Stanton', at: 'Area 18, ArcCorp', around: false, id: 'id_city:1', sells: true });
  const shouted = at('STANTON SYSTEM', ' ARCCORP', 'AREA  18');
  assert.deepEqual([shouted.name, shouted.path, shouted.system, shouted.at, shouted.id], ['AREA 18', 'AREA 18, ARCCORP, Stanton', 'Stanton', 'Area 18, ArcCorp', 'id_city:1']);
});
test('away from every shop the moon around the player is the next best thing, and it buys nothing itself', () => {
  assert.deepEqual(at('Stanton', 'Crusader', 'Daymar', 'Wreck of the Persephone'), { name: 'Wreck of the Persephone', path: 'Wreck of the Persephone, Daymar, Crusader, Stanton', system: 'Stanton', at: 'Daymar', around: true, id: null, sells: false });
  assert.deepEqual([at('Stanton', 'Hurston').at, at('Stanton', 'Hurston').around], ['Hurston', true]);
  assert.deepEqual([at('Stanton', 'Hurston', 'Aberdeen').at, at('Stanton', 'Hurston', 'Aberdeen').name], ['Hurston', 'Aberdeen'], 'nothing trades on that moon');
});
test('a terminal somewhere on a moon says nothing about where on it the player is', () => {
  const { at: name, around, sells } = at('Stanton', 'Crusader', 'Cellin');
  assert.deepEqual([name, around, sells], ['Cellin, Crusader', true, false]);
});
test('inside a place the player is at that place', () => {
  const inside = at('Stanton', 'ArcCorp', 'Area18', 'Vision Center');
  assert.deepEqual([inside.name, inside.at, inside.around, inside.id, inside.sells], ['Vision Center', 'Area 18, ArcCorp', false, 'id_city:1', true]);
});
test('a place that sells but buys nothing says so, and one with old reports only is not one that trades', () => {
  const samson = at('Stanton', 'Hurston', "Samson & Son's");
  assert.deepEqual([samson.at, samson.around, samson.sells], ["Samson & Son's, Hurston", false, false]);
  assert.deepEqual([at('Stanton', 'Hurston', 'HDMS-Forgotten').at, at('Stanton', 'Hurston', 'HDMS-Forgotten').around], ['Hurston', true]);
});
test('a station that the game has in open space is the one the helper has at a planet', () => {
  const { at: name, around, id } = at('Pyro', 'Checkmate');
  assert.deepEqual([name, around, id], ['Checkmate, Monox', false, 'id_space_station:1']);
});
test('two gateways have one name, and the star system tells which one it is', () => {
  assert.deepEqual([at('Stanton', 'Pyro Gateway').at, at('Stanton', 'Pyro Gateway').id], ['Pyro Gateway (Stanton)', 'id_space_station:2']);
  assert.deepEqual([at('Nyx', 'Pyro Gateway').at, at('Nyx', 'Pyro Gateway').id], ['Pyro Gateway (Nyx)', 'id_space_station:3']);
  assert.deepEqual([at('Pyro', 'Pyro Gateway').at, at('Pyro', 'Pyro Gateway').id], [null, null]);
});
test('two stations of exactly the same name are two places', () => {
  assert.deepEqual([at('Stanton', 'Rest Stop').at, at('Stanton', 'Rest Stop').system, at('Stanton', 'Rest Stop').sells], ['Rest Stop', 'Stanton', false]);
  assert.deepEqual([at('Pyro', 'Rest Stop').at, at('Pyro', 'Rest Stop').system, at('Pyro', 'Rest Stop').sells], ['Rest Stop', 'Pyro', true]);
  assert.deepEqual([at('Rest Stop').at, at('Rest Stop').system], [null, null]);
});
test('of two places with one name it is the one on the same moon', () => {
  assert.deepEqual([at('Stanton', 'Crusader', 'Yela', 'Jumptown').at, at('Stanton', 'Crusader', 'Yela', 'Jumptown').id], ['Jumptown, Yela', 'id_outpost:1']);
  assert.deepEqual([at('Stanton', 'Crusader', 'Daymar', 'Jumptown').at, at('Stanton', 'Crusader', 'Daymar', 'Jumptown').id], ['Jumptown, Daymar', 'id_outpost:2']);
  assert.deepEqual([at('Pyro', 'Contested Zone').id, at('Pyro', 'Bloom', 'Contested Zone').id], ['map:Pyro||Contested Zone', 'map:Pyro|Bloom|Contested Zone']);
  const where = at('Stanton', 'Jumptown');
  assert.deepEqual([where.at, where.id, where.system], [null, null, 'Stanton'], 'it doesn\'t say which');
});
test('a place on another moon than the helper has it is another place', () => {
  const other = at('Stanton', 'Hurston', 'Aberdeen', 'Outpost 54');
  assert.deepEqual([other.at, other.around, other.id], ['Hurston', true, null]);
  assert.equal(at('Stanton', 'Hurston', 'Vision Center').id, null);
  assert.equal(at('Stanton', 'Crusader', 'Cellin', 'Jumptown').at, 'Cellin, Crusader');
});
test('a place in two of the lists has the page that says more', () => {
  assert.equal(at('Stanton', 'microTech', 'Calliope', 'Shubin Mining Facility SMCa-6').id, 'id_outpost:3');
});
test('in a star system the helper doesn\'t know there are only the names', () => {
  assert.deepEqual(at('Castra', 'ArcCorp', 'Area18'), { name: 'Area18', path: 'Area18, ArcCorp, Castra', system: null, at: null, around: false, id: null, sells: false });
  assert.deepEqual(at('Stanton'), { name: 'Stanton', path: 'Stanton', system: 'Stanton', at: null, around: false, id: null, sells: false });
});
test('a path that begins inside a star system is as good', () => {
  assert.deepEqual(at('Hurston', "Samson & Son's"), { name: "Samson & Son's", path: "Samson & Son's, Hurston", system: 'Stanton', at: "Samson & Son's, Hurston", around: false, id: null, sells: false });
});
test('a destination comes alone, and counts when only one star system has it', () => {
  assert.deepEqual(at('Port Tressler'), { name: 'Port Tressler', path: 'Port Tressler', system: 'Stanton', at: 'Port Tressler, MicroTech', around: false, id: 'id_space_station:4', sells: true });
  assert.deepEqual([at('Hurston').at, at('Hurston').around, at('Hurston').system], ['Hurston', true, 'Stanton']);
  assert.deepEqual([at('Pyro Gateway').at, at('Pyro Gateway').system], [null, null]);
  assert.deepEqual([at('Jumptown').at, at('Jumptown').id], [null, null]);
});
test('a name that is only on the star map needs its star system, because there are more of them than the helper has', () => {
  assert.deepEqual([at('Nyx', 'Asteroid Mining Base').id, at('Nyx', 'Asteroid Mining Base').system], ['map:Nyx||Asteroid Mining Base', 'Nyx']);
  assert.deepEqual([at('Asteroid Mining Base').id, at('Asteroid Mining Base').system], [null, null]);
});
test('steps without a name are passed over, and a path without any is no place', () => {
  assert.equal(at('Stanton', '', 'ArcCorp', 'Area18', '').path, 'Area18, ArcCorp, Stanton');
  for (const path of [undefined, null, [], [{ id: 'x', name: '' }], [{ id: 'x' }], [null]]) assert.equal(names.placeOf(path), null);
  assert.equal(at('constructor', '__proto__', '第十八区').at, null);
});
test('a shop that only one other site knows doesn\'t make its city stand on its planet the wrong way round', () => {
  // That site writes "microTech - New Babbage - Shop". The fixture has one such shop, and nothing else in New Babbage.
  assert.deepEqual([at('Stanton', 'microTech').at, at('Stanton', 'microTech').around], ['MicroTech', true]);
  assert.deepEqual([at('Stanton', 'microTech', 'New Babbage').at, at('Stanton', 'microTech', 'New Babbage').around], ['MicroTech', true]);
});
test('whatever place it finds can be chosen as a start', () => {
  const starts = new Set(make({ data: data() }).s.api.starts({ any: true }).map((p) => p.name));
  for (const p of [...starts].map((name) => name.split(', '))) { const got = names.placeOf([...p].reverse().map((name) => ({ id: '', name }))); assert.ok(got.at === null || starts.has(got.at), p.join()); }
  for (const p of [at('Stanton', 'ArcCorp', 'Area18'), at('Stanton', 'Crusader', 'Daymar'), at('Stanton', 'Crusader', 'Cellin'), at('Pyro', 'Checkmate'), at('Nyx', 'Pyro Gateway')]) assert.ok(starts.has(p.at), p.at);
});

// ---- jobs

const VAUGHN = '2598694a-6283-4800-bd13-a921dba84526';
const job = (id, title = '', from = '') => names.jobOf({ id, title, from })?.uuid ?? null;
test('a job is found by its id in every way to write one', () => {
  for (const id of [VAUGHN, VAUGHN.toUpperCase(), `{${VAUGHN.toUpperCase()}}`, VAUGHN.replaceAll('-', ''), ` ${VAUGHN} `]) assert.equal(job(id), VAUGHN, id);
  assert.equal(job(VAUGHN, HAUL, 'Red Wind Linehaul'), VAUGHN, 'the id goes before the title');
});
test('a job is found by its internal name, unless two have the same', () => {
  assert.equal(job('vaughn_nyx_assassination_intro'), VAUGHN);
  assert.equal(job('HaulCargo_Twice'), null);
});
test('a job with an unknown id is found by its title and who gives it', () => {
  const NEW = '00000000-1111-2222-3333-444444444444';
  assert.equal(job(NEW, HAUL, 'Covalex Independent Contractors'), 'h1');
  assert.equal(job('', 'ROOKIE RANK  -  SMALL CARGO HAUL', 'covalex'), 'h1');
  assert.equal(job(NEW, HAUL, 'Red Wind Linehaul'), 'h4');
  assert.equal(job(NEW, 'A Chance to Impress'), VAUGHN, 'only one job has this title');
});
test('a job the game no longer hands out is not the one that is tracked, unless its id says so', () => {
  assert.equal(job('', 'Pro Tem Suspect Apprehension', 'Northrock Service Group'), null, 'of the one that is handed out nobody knows who gives it');
  assert.equal(job('', 'Rookie Rank - Direct Small Cargo Haul', 'Covalex'), null);
  assert.deepEqual([job('n2'), job('PU_PVP_Bounty'), job('n3')], ['n2', 'n2', 'n3']);
});
test('a title that fits two jobs, or a job of somebody else, is nobody\'s', () => {
  assert.equal(job('', HAUL), null, 'two of them give one with this title');
  assert.equal(job('', 'Member Rank - Small Cargo Haul', 'Covalex'), null);
  assert.equal(job('', 'A Chance to Impress', 'Headhunters'), null);
  assert.equal(job('', 'Deal with Bob', 'Headhunters'), null);
  assert.equal(job('', '第十八区的货物', 'Covalex'), null, 'letters the helper can\'t compare');
  for (const nothing of [undefined, null, {}, { id: '', title: '', from: '' }, { id: 'constructor', title: '__proto__' }]) assert.equal(names.jobOf(nothing), null);
});

// ---- the data

test('without any data nothing is found and nothing breaks', () => {
  const none = createNames({ m: modelsOf({}) });
  assert.equal(none.isSystem('Stanton'), false);
  assert.equal(none.shipOf({ model: 'AEGS_Gladius', name: 'Aegis Gladius' }), null);
  assert.equal(none.jobOf({ id: VAUGHN, title: HAUL, from: '' }), null);
  assert.deepEqual(none.placeOf([{ id: '', name: 'Stanton' }, { id: '', name: 'Area18' }]), { name: 'Area18', path: 'Area18, Stanton', system: null, at: null, around: false, id: null, sells: false });
});
test('the lists are gone through once, and again when new data comes', () => {
  const ctx = { m: modelsOf({}) };
  const moving = createNames(ctx);
  assert.equal(moving.shipOf({ model: 'AEGS_Gladius', name: '' }), null);
  const next = modelsOf(data());
  let times = 0;
  const { list } = next.catalog;
  Object.defineProperty(next.catalog, 'list', { get() { times++; return list; } });
  ctx.m = next;
  assert.equal(moving.shipOf({ model: 'AEGS_Gladius', name: '' }).name, 'Gladius');
  const after = times;
  for (let i = 0; i < 50; i++) { moving.isSystem('Stanton'); moving.placeOf([{ id: '', name: 'Stanton' }, { id: '', name: 'Hurston' }]); moving.jobOf({ id: '', title: HAUL, from: '' }); moving.shipOf({ model: 'x', name: 'y' }); }
  assert.equal(times, after);
});
