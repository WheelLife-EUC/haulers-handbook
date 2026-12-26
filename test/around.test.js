'use strict';
// Which place has what is needed, nearest first, and the points of a drawn star map.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market, NOW } = require('./market.cjs');

const S = { star_system_name: 'Stanton', is_available_live: 1 };
const P = { star_system_name: 'Pyro', is_available_live: 1 };
const at = (id, name, planet_name, more) => ({ id, name, planet_name, ...S, ...more });
const [clinic, refinery] = [{ has_clinic: 1 }, { has_refinery: 1 }];
/** Million km. A flight of 4 takes 45 seconds, and each million more another five. */
const on = (name, system, x, y, more) => ({ name, system, x, y, z: 0, ...more });
const planet = { body: 'Planet', size: 0.001 };
const MAP = {
  places: [
    on('Stanton', 'Stanton', 60, 60, { body: 'Star', size: 0.7 }), on('Pyro', 'Pyro', 60, 60, { body: 'Star', size: 0.6 }),
    on('ArcCorp', 'Stanton', 0, 0, planet), on('Area18', 'Stanton', 0, 0, { on: 'ArcCorp' }), on('Lyria', 'Stanton', 0, 0.1, { body: 'Moon' }), on('Wala', 'Stanton', 0.2, 0, { body: 'Moon' }),
    on('ARC-L1 Wide Forest Station', 'Stanton', 0, 7), on('ARC-L3 Modern Express Station', 'Stanton', 100, 0), on('microTech', 'Stanton', 31, 0, planet), on('MIC-L1 Shallow Frontier Station', 'Stanton', 31, 7),
    on('Pyro Gateway', 'Stanton', 0, -19), on('Terra Gateway', 'Stanton', 50, -5), on('Stanton Gateway', 'Pyro', 0, 0), on('Pyro VI', 'Pyro', 19, 1, planet), on('Ruin Station', 'Pyro', 19, 0),
  ],
  drives: [{ name: 'Plain Drive', speed: 200e6, first: 10e6, second: 10e6, engage: 1500, spool: 5, ships: ['hauler'] }],
};
const LISTS = {
  gameMap: MAP,
  uexCities: [at(1, 'Area 18', 'ArcCorp', { is_armistice: 1, ...clinic })],
  uexStations: [
    at(1, 'ARC-L1 Wide Forest Station', 'ArcCorp', { is_armistice: 1, ...clinic, ...refinery }), at(2, 'ARC-L3 Modern Express Station', 'ArcCorp', clinic), at(3, 'MIC-L1 Shallow Frontier Station', 'MicroTech', { ...clinic, ...refinery }),
    at(4, 'Pyro Gateway (Stanton)', null, { orbit_name: 'Pyro Gateway (Stanton system)', ...refinery }), at(5, 'Lost Station', 'ArcCorp', clinic), at(6, 'Nowhere Station', 'MicroTech', clinic),
    at(7, 'Terra Gateway (Stanton)', null, { orbit_name: 'Terra Gateway (Stanton system)' }),
    { ...at(8, 'Ruin Station', 'Pyro VI', { ...clinic, ...refinery }), ...P }, { ...at(9, 'Stanton Gateway (Pyro)', null, { orbit_name: 'Stanton Gateway (Pyro system)' }), ...P },
  ],
  uexOutposts: [at(1, 'Buckets', null, { moon_name: 'Lyria', ...clinic }), at(2, 'Loveridge', 'ArcCorp', { moon_name: 'Lyria' }), at(3, 'Oven', 'Hurston', { moon_name: 'Aberdeen', has_repair: 1 }), at(4, 'Fence', 'MicroTech', { has_repair: 1 })],
  uexPoi: [at(1, 'Riker Memorial Spaceport', 'ArcCorp', clinic)],
  uexTerminals: [{ id: 1, name: 'Fence', type: 'commodity', id_outpost: 4, is_nqa: 1, ...S }],
};
const AREA18 = { place: 'Area 18, ArcCorp', system: 'Stanton' };
const world = (more) => market({ more: { ...LISTS, ...more } }).api;
const told = (rows) => rows.map((p) => [p.short, p.flight && p.flight.seconds, p.flight?.jumps ?? null, p.near]);

test('the same planet comes first, then the places without a jump, then the shortest flight', () => {
  const { rows, ask, from } = world().nearestWith('clinic', { from: AREA18 });
  assert.deepEqual(told(rows), [
    ['Lost Station', null, null, true], ['Riker Memorial Spaceport', 0, 0, true], ['Buckets', 11, 0, true], ['ARC-L1', 60, 0, true], ['MIC-L1', 184, 0, false], ['ARC-L3', 525, 0, true], ['Ruin Station', 240, 1, false],
  ], 'Lost Station is at the same planet, though the map does not have it. Nowhere Station is at another one, so nobody can say how far');
  assert.deepEqual([ask, from.place, from.system], [null, 'Area 18, ArcCorp', 'Stanton']);
  assert.deepEqual(rows[3], { id: 'id_space_station:1', name: 'ARC-L1 Wide Forest Station', short: 'ARC-L1', kind: 'Station', type: 'Station', system: 'Stanton', around: 'ArcCorp', planet: 'ArcCorp', moon: null, services: ['refinery', 'clinic'], flight: { seconds: 60, minutes: 1, jumps: 0, here: false }, near: true, hot: false, safe: true, tight: false });
});
test('a station of the own planet on the far side of the star is not called the nearest', () => {
  const { rows } = world().nearestWith('refinery', { from: { place: 'ARC-L3 Modern Express Station', system: 'Stanton' } });
  assert.deepEqual(told(rows).map(([name, , , near]) => [name, near]), [['MIC-L1', false], ['ARC-L1', true], ['Pyro Gateway (Stanton)', false], ['Ruin Station', false]]);
});
test('the player\'s own place counts when none is said, and it is left out itself', () => {
  const api = world();
  assert.deepEqual(api.nearestWith('clinic'), { rows: [], ask: 'place', from: null }, 'nobody said where, so it asks');
  api.setSettings({ at: { place: 'ARC-L1 Wide Forest Station, ArcCorp', name: 'ARC-L1', system: 'Stanton', by: 'you', seen: NOW } });
  const names = api.nearestWith('refinery').rows.map((p) => p.short);
  assert.deepEqual(names, ['Pyro Gateway (Stanton)', 'MIC-L1', 'Ruin Station']);
  assert.equal(api.nearestWith('clinic', { from: 'Area 18' }).rows[0].short, 'Lost Station', 'a place can be said as text');
});
test('around a moon the places of its planet are near too', () => {
  const near = (from) => world().nearestWith('clinic', { from }).rows.filter((p) => p.near).map((p) => p.short);
  const all = ['ARC-L1', 'ARC-L3', 'Area 18', 'Lost Station', 'Riker Memorial Spaceport'];
  assert.deepEqual(near({ place: 'Buckets, Lyria', system: 'Stanton' }).sort(), all, 'one list names the moon alone');
  assert.deepEqual(near({ place: 'Lyria', system: 'Stanton', around: true }).sort(), [...all, 'Buckets'].sort(), 'the game may know no more than the moon');
});
test('with legal only no place that buys stolen cargo is named', () => {
  const api = world();
  const names = (service, o) => api.nearestWith(service, { from: AREA18, ...o }).rows.map((p) => p.short);
  assert.deepEqual([names('repair', { legalOnly: true }), names('repair', { legalOnly: false }), names('stolen', { legalOnly: true }), names('stolen', { legalOnly: false })], [[], ['Fence'], [], ['Fence']]);
  api.setSettings({ legalOnly: false });
  assert.deepEqual(names('repair'), ['Fence'], 'the setting counts when nothing is said');
});
test('what nobody reported is never said to be missing', () => {
  const { rows } = world().nearestWith('clinic', { from: AREA18 });
  assert.deepEqual(rows.map((p) => [p.short, p.safe]).slice(0, 4), [['Lost Station', null], ['Riker Memorial Spaceport', null], ['Buckets', null], ['ARC-L1', true]]);
});
test('several services mean the places that have all of them', () => {
  const names = (service, o) => world().nearestWith(service, { from: AREA18, ...o }).rows.map((p) => p.short);
  assert.deepEqual([names(['clinic', 'refinery']), names(['refinery', 'clinic'])], [['ARC-L1', 'MIC-L1', 'Ruin Station'], ['ARC-L1', 'MIC-L1', 'Ruin Station']]);
  assert.deepEqual(names(['clinic']), names('clinic'));
  assert.deepEqual([names(['clinic', 'sauna']), names([7]), names(['repair', 'stolen'], { legalOnly: true }), names(['repair', 'stolen'], { legalOnly: false })], [[], [], [], ['Fence']]);
});
test('without a service all places come with their flight: the own one first, then by the time, and last those without a known way', () => {
  const api = world();
  const { rows, ask, from } = api.nearestWith(null, { from: AREA18 });
  assert.deepEqual([rows.length, ask, from.place], [api.places({ limit: 99 }).total, null, 'Area 18, ArcCorp']);
  assert.deepEqual([rows[0].short, rows[0].flight.here, rows[0].services], ['Area 18', true, ['clinic']]);
  assert.deepEqual(told(rows).slice(1), [
    ['Lost Station', null, null, true], ['Riker Memorial Spaceport', 0, 0, true], ['Buckets', 11, 0, true], ['Loveridge', 11, 0, true], ['ARC-L1', 60, 0, true], ['Pyro Gateway (Stanton)', 120, 0, false], ['Fence', 180, 0, false], ['MIC-L1', 184, 0, false], ['Terra Gateway (Stanton)', 276, 0, false], ['ARC-L3', 525, 0, true],
    ['Stanton Gateway (Pyro)', 120, 1, false], ['Ruin Station', 240, 1, false], ['Nowhere Station', null, null, false], ['Oven', null, null, false],
  ]);
  for (const all of [undefined, []]) assert.deepEqual(api.nearestWith(all, { from: AREA18 }).rows.length, rows.length);
  assert.deepEqual(api.nearestWith(null), { rows: [], nearest: {}, ask: 'place', from: null }, 'and without a place it asks for one');
});
test('one question tells the nearest place for every sign, by the same rule as a question for that sign alone', () => {
  const api = world();
  for (const legalOnly of [true, false]) {
    const { rows, nearest } = api.nearestWith(null, { from: AREA18, legalOnly, limit: 0 });
    assert.deepEqual([rows, Object.keys(nearest)], [[], api.places().services.map((s) => s.key)]);
    for (const [service, row] of Object.entries(nearest)) assert.deepEqual(row, api.nearestWith(service, { from: AREA18, legalOnly }).rows[0] ?? null, service);
    assert.deepEqual([nearest.clinic.short, nearest.refinery.short, nearest.repair?.short, nearest.stolen?.short, nearest.food], ['Lost Station', 'ARC-L1', ...(legalOnly ? [undefined, undefined] : ['Fence', 'Fence']), null]);
  }
  assert.equal(api.nearestWith('clinic', { from: AREA18, limit: 2 }).rows.length, 2);
});
test('a place says whether the pads reported there are too small for the ship', () => {
  const { api } = market({});
  const tight = (shipId) => api.nearestWith(null, { from: AREA18, shipId }).rows.filter((p) => p.tight).map((p) => p.short);
  assert.deepEqual([tight('hauler'), tight('dart'), tight(null)], [['Tiny Camp'], [], []], 'where nobody named the pads nothing is said against it');
});
test('the answer is a place where the ship finds a pad, and one with too small pads only when there is no other', () => {
  const lift = { has_freight_elevator: 1 };
  const api = world({
    uexTerminals: [], uexStations: LISTS.uexStations.map((s) => (s.id === 3 ? { ...s, ...lift } : s)),
    uexOutposts: [at(1, 'Buckets', null, { moon_name: 'Lyria', pad_types: 'S', ...lift }), at(4, 'Fence', 'MicroTech', { pad_types: 'XS,S', has_repair: 1, ...lift })],
  });
  const names = (shipId) => api.nearestWith('freight', { from: AREA18, shipId }).rows.map((p) => p.short);
  assert.deepEqual([names('hauler'), names('dart')], [['MIC-L1', 'Buckets', 'Fence'], ['Buckets', 'Fence', 'MIC-L1']], 'the ship of the first needs a medium pad');
  const { rows, nearest } = api.nearestWith(null, { from: AREA18, shipId: 'hauler' });
  assert.deepEqual([nearest.freight.short, nearest.repair.short, nearest.repair.tight], ['MIC-L1', 'Fence', true]);
  const order = (name) => rows.findIndex((p) => p.short === name);
  assert.ok(order('Buckets') < order('MIC-L1'), 'the list of all places goes by the time alone');
});
test('from a place that has no position everything is named all the same, only without the way: the own star system first', () => {
  const api = world();
  const names = (from, service = 'refinery') => told(api.nearestWith(service, { from }).rows);
  const halo = { place: 'Aaron Halo', system: 'Stanton' };
  assert.deepEqual(names(halo), [['ARC-L1', null, null, false], ['MIC-L1', null, null, false], ['Pyro Gateway (Stanton)', null, null, false], ['Ruin Station', null, null, false]]);
  assert.deepEqual(names({ place: 'Akiro Cluster', system: 'Pyro' }).map(([name]) => name), ['Ruin Station', 'ARC-L1', 'MIC-L1', 'Pyro Gateway (Stanton)']);
  assert.equal(names({ place: 'Somewhere', system: 'Terra' }).length, 4, 'nobody has a list of that star system');
  const { rows, nearest, ask } = api.nearestWith(null, { from: halo });
  assert.deepEqual([ask, nearest.refinery, nearest.loading], [null, api.nearestWith('refinery', { from: halo }).rows[0], null], 'nobody reported a loading dock');
  assert.deepEqual(rows.map((r) => r.system), ['Stanton', 'Pyro'].flatMap((system) => rows.filter((r) => r.system === system).map(() => system)));
  assert.deepEqual(names({ place: 'Lost Station, ArcCorp', system: 'Stanton' }, 'clinic').slice(0, 2), [['ARC-L1', null, null, true], ['ARC-L3', null, null, true]], 'what lies at the same planet is known to be near');
});
test('odd questions and a helper without its lists get an empty answer', () => {
  const api = world();
  for (const service of ['sauna', '', 7, {}, ['']]) assert.deepEqual(api.nearestWith(service, { from: AREA18 }).rows, []); // null and nothing at all ask for every place
  for (const o of [null, 7, 'x', { from: 7 }, { from: {} }]) assert.deepEqual([api.nearestWith('clinic', o).rows, api.nearestWith('clinic', o).ask], [[], 'place']);
  const page = 'where am I '.repeat(9000);
  for (const from of [page, { place: page, system: 'Stanton' }]) assert.ok(api.nearestWith(null, { from }).from.place.length <= 200, 'a pasted page is read as far as a question goes');
  assert.deepEqual(told(world({ gameMap: undefined }).nearestWith('clinic', { from: AREA18 }).rows).map(([name, , , near]) => [name, near]),
    [['ARC-L1', true], ['ARC-L3', true], ['Buckets', true], ['Lost Station', true], ['Riker Memorial Spaceport', true], ['MIC-L1', false], ['Nowhere Station', false], ['Ruin Station', false]], 'without a map only the own planet is known to be near, but a clinic is not unknown because the way is');
  const got = api.nearestWith('clinic', { from: AREA18 });
  assert.deepEqual(structuredClone(got), got);
});
test('the star map has every place where the game has it, and names those it does not have', () => {
  const map = world().starMap('Stanton');
  assert.deepEqual([map.system, map.star, map.planets], ['Stanton', { name: 'Stanton', x: 60, y: 60, z: 0 }, [{ name: 'ArcCorp', x: 0, y: 0, z: 0, moons: ['Lyria', 'Wala'] }, { name: 'microTech', x: 31, y: 0, z: 0, moons: [] }]]);
  const point = (name) => map.points.find((p) => p.short === name);
  assert.deepEqual(point('ARC-L1'), { id: 'id_space_station:1', name: 'ARC-L1 Wide Forest Station', short: 'ARC-L1', kind: 'Station', x: 0, y: 7, z: 0, near: null, planet: 'ArcCorp', moon: null, where: 'orbit', services: ['refinery', 'clinic'] });
  assert.deepEqual(['Area 18', 'Riker Memorial Spaceport', 'Buckets', 'Loveridge', 'MIC-L1', 'Terra Gateway'].map((name) => { const p = point(name); return [p.x, p.y, p.near, p.planet, p.moon, p.where]; }), [
    [0, 0, null, 'ArcCorp', null, 'ground'], [0, 0, 'ArcCorp', 'ArcCorp', null, 'ground'], [0, 0.1, 'Lyria', 'ArcCorp', 'Lyria', 'moon'], [0, 0.1, 'Lyria', 'ArcCorp', 'Lyria', 'moon'], [31, 7, null, 'microTech', null, 'orbit'], [50, -5, null, null, null, null],
  ]);
  assert.deepEqual(map.missing, [['id_space_station:5', 'Lost Station', 'Station', 'ArcCorp'], ['id_space_station:6', 'Nowhere Station', 'Station', 'microTech'], // the planet as the map writes it, though the list has "MicroTech"
    ['id_outpost:3', 'Oven', 'Outpost', 'Aberdeen, Hurston']].map(([id, name, kind, around]) => ({ id, name, kind, around })));
  assert.equal(map.points.length + map.missing.length, world().places({ system: 'Stanton', limit: 99 }).total);
});
test('a gate leads somewhere only if it can be left on the other side', () => {
  const api = world();
  assert.deepEqual([api.starMap('Stanton').gates, api.starMap('Pyro').gates], [[{ to: 'Pyro', name: 'Pyro Gateway', id: 'id_space_station:4', x: 0, y: -19 }], [{ to: 'Stanton', name: 'Stanton Gateway', id: 'id_space_station:9', x: 0, y: 0 }]]);
});
test('the star map opens where the player is, and shows them', () => {
  const api = world();
  assert.deepEqual([api.starMap().system, api.starMap().here], ['Stanton', null], 'at home as long as nobody said more');
  api.setSettings({ at: { place: 'Ruin Station, Pyro VI', name: 'Ruin Station', system: 'Pyro', by: 'you', seen: NOW } });
  assert.deepEqual([api.starMap().system, api.starMap().here, api.starMap('Stanton').here], ['Pyro', { name: 'Ruin Station', x: 19, y: 0, planet: 'Pyro VI' }, null]);
  assert.deepEqual(structuredClone(api.starMap()), api.starMap());
});
test('without the map of the game, or for a system it does not have, there is nothing to draw', () => {
  const empty = (system) => ({ system, star: null, planets: [], points: [], gates: [], here: null });
  const { missing, ...rest } = world({ gameMap: undefined }).starMap('Pyro');
  assert.deepEqual([rest, missing.map((p) => p.name)], [empty('Pyro'), ['Ruin Station', 'Stanton Gateway (Pyro)']]);
  assert.deepEqual(world().starMap('Terra'), { ...empty('Terra'), missing: [] });
  for (const odd of [7, null, {}, '']) assert.equal(world().starMap(odd).system, 'Stanton');
});
