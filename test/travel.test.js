'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readMap, createMap, driveTime } = require('../src/data/travel');
const stops = require('../src/data/stops');
const { make, world } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');

/** On the day of the made-up reports, whatever day it is: a report steps back once it is two weeks old. */
const sellAll = (catalog, hold, more) => stops.sellAll(catalog, hold, { now: NOW, ...more });

const near = (got, want, off) => assert.ok(Math.abs(got - want) <= off, `${got} is not within ${off} of ${want}`);

// ---- how long a drive takes

const drive = (speed, first, second, engage, spool = 0) => ({ speed, first, second, engage, spool });
const HURACAN = drive(303537200, 7927542, 10993710, 84e6);
const COLOSSUS = drive(241120000, 11271600, 26944500, 1500);
const TS2 = drive(509717800, 5075606, 6349736, 190e6);
const XL1 = drive(264152600, 8588171, 11693310, 84e6);

test('flights take as long as players measured them in the game', () => {
  // starcitizen.tools, "Guide:Quantum travel mechanics", read off its graphs. Measured in 4.10; the drives are the same in 5.0. The XL-1's label says 40 million km, but its own curve covers 29.3.
  for (const [d, millionKm, seconds] of [[HURACAN, 16, 88.5], [HURACAN, 3.4, 41], [COLOSSUS, 16, 81], [TS2, 120, 331], [XL1, 29.3, 141]]) near(driveTime(millionKm * 1e9, d), seconds, 2);
});

test('a drive reaches its top speed when and where the wiki says', () => {
  const ATLAS = drive(259054500, 9990736, 26053770, 1500);
  const EREBOS = drive(629281300, 4152769, 5772488, 190e6);
  for (const [d, seconds, millionKm] of [[HURACAN, 33.8, 4.8], [TS2, 93.4, 22.8], [ATLAS, 14.4, 1.6], [EREBOS, 134.3, 39.5]]) near(driveTime(2 * millionKm * 1e9, d), 2 * seconds, 1);
  near(driveTime(10e9, ATLAS), 55, 0.5); // the wiki gives this one for 10 million km
});

test('no way takes no time, and a longer way always takes longer', () => {
  assert.equal(driveTime(0, HURACAN), 0);
  const times = [1e5, 1e7, 8e8, 9e8, 9.5e9, 9.7e9, 5e10].map((m) => driveTime(m, HURACAN));
  assert.deepEqual([...times].sort((a, b) => a - b), times);
});

// ---- a small map

const at = (x, y, z = 0) => ({ position: { x: x * 1e9, y: y * 1e9, z: z * 1e9 } });
const loc = (record, displayName, type, parent, more = {}) => ({ recordName: `StarMapObject.${record}`, name: record, displayName, type, ...(parent && { parent: `StarMapObject.${parent}` }), ...more });
const size = (millionKm) => ({ quantum: { obstructionRadius: millionKm * 1e9 } });
const S = { system: 'Stanton' };
const P = { system: 'Pyro' };
const N = { system: 'Nyx' };
const files = () => ({
  starmap: { locations: [
    loc('StantonStar', 'Stanton', 'Star', null, { ...at(0, 0), ...size(0.7) }),
    loc('Stanton1', 'Hurston', 'Planet', 'StantonStar', { ...S, ...at(12, 0), ...size(0.001) }),
    loc('Stanton1_Lorville', 'Lorville', 'LandingZone', 'Stanton1', S),
    loc('Stanton1b', 'Aberdeen', 'Moon', 'Stanton1', { ...S, ...at(12.06, 0), ...size(0.0003) }),
    loc('Hex', 'Grim HEX', 'Manmade', 'Stanton1b', { ...S, ...at(12.0607, 0) }),
    loc('Stash_1', 'Outpost 54', 'Outpost', 'Stanton1b', S),
    loc('Stash_2', 'Outpost 54', 'Outpost', 'Stanton1b', S),
    loc('Stanton4_Stash', 'Outpost 54', 'Outpost', 'Stanton4', S),
    loc('Stanton3', 'ArcCorp', 'Planet', 'StantonStar', { ...S, ...at(20, -21), ...size(0.001) }),
    loc('Stanton3_Area18', 'Area18', 'LandingZone', 'Stanton3', S),
    loc('Stanton4', 'microTech', 'Planet', 'StantonStar', { ...S, ...at(-20, 0), ...size(0.001) }),
    loc('RR_MIC_L1', 'MIC-L1 Shallow Frontier Station', 'Manmade', 'StantonStar', { ...S, ...at(-18, 0) }),
    loc('Dock_1', 'INS Jericho', 'JumpPoint', 'Gate_S_P', { ...S, hiddenInStarmap: true }),
    loc('Dock_2', 'INS Jericho', 'Manmade', 'RR_MIC_L1', S),
    loc('Base_1', 'Mining Base #XJZ-JR2', 'Asteroid', 'StantonStar', { ...S, ...at(1, 9) }),
    loc('Base_2', 'Mining Base #XJZ-JR2', 'Asteroid', 'StantonStar', { ...S, ...at(9, 1) }),
    loc('Base_3', 'Mining Base #LOST', 'Asteroid', 'StantonStar', S),
    loc('NoName', undefined, 'Outpost', 'Stanton1', { ...S, nameStatus: 'empty' }),
    loc('Gate_S_P', 'Pyro Gateway', 'Manmade', 'StantonStar', { ...S, ...at(12, 10) }),
    loc('Gate_S_N', 'Nyx Gateway', 'Manmade', 'StantonStar', { ...S, ...at(12, -5) }),
    loc('Gate_S_T', 'Terra Gateway', 'Manmade', 'StantonStar', { ...S, ...at(50, 0) }),
    loc('PyroStar', 'Pyro', 'Star', null, { ...at(0, 0), ...size(0.6) }),
    loc('Pyro6', 'Pyro VI', 'Planet', 'PyroStar', { ...P, ...at(-44, 44), ...size(0.001) }),
    loc('RR_P6', 'Ruin Station', 'Manmade_VisibleOnInteraction', 'Pyro6', { ...P, ...at(-40, 46) }),
    loc('Gate_P_S', 'Stanton Gateway', 'Manmade', 'PyroStar', { ...P, ...at(-40, 16) }),
    loc('Gate_P_N', 'Nyx Gateway', 'Manmade', 'PyroStar', { ...P, ...at(-40, 41) }),
    loc('NyxStar', 'Nyx', 'Star', null, { ...at(0, 0), ...size(0.4) }),
    loc('Levski', 'Levski', 'Manmade', 'NyxStar', { ...N, ...at(-9, -11) }),
    loc('Gate_N_S', 'Stanton Gateway', 'Manmade', 'NyxStar', { ...N, ...at(-9, -15) }),
    loc('Gate_N_P', 'Pyro Gateway', 'Manmade', 'NyxStar', { ...N, ...at(-9, -14) }),
  ] },
  'ship-components': { quantumDrives: [
    { id: 'QDRV_Test', name: 'Plain Drive', stats: { driveSpeed: 200e6, stageOneAccelRate: 10e6, stageTwoAccelRate: 10e6, engageSpeed: 1500, spoolUpTime: 5 }, stockOn: ['EntityClassDefinition.AEGS_Gladius', 'EntityClassDefinition.RSI_Test_Ship'] },
    { id: 'QDRV_Rare', name: 'Rare Drive', stats: { driveSpeed: 200e6, stageOneAccelRate: 20e6, stageTwoAccelRate: 20e6, engageSpeed: 1500, spoolUpTime: 5 }, stockOn: ['EntityClassDefinition.RSI_Other'] },
    { id: 'QDRV_Broken', name: 'Broken Drive', stats: { driveSpeed: 300e6 }, stockOn: ['EntityClassDefinition.RSI_Broken'] },
  ] },
});
const GLADIUS = { slug: 'aegs-gladius' };
/** The same map without some of its places. */
const without = (...records) => { const f = files(); f.starmap.locations = f.starmap.locations.filter((l) => !records.includes(l.name)); return createMap(readMap(f)); };
const map = createMap(readMap(files()), [{ kind: 'Station', system: 'Stanton', name: 'New Station' }]);
const spot = (p) => p && [p.x, p.y, p.z];

test('the map keeps places a player can name, in million km, and drives whose numbers are all there', () => {
  const { places, drives } = readMap(files());
  const lorville = places.find((p) => p.name === 'Lorville');
  assert.deepEqual(lorville, { name: 'Lorville', system: 'Stanton', x: 12, y: 0, z: 0, on: 'Hurston' });
  assert.equal(places.some((p) => !p.name), false);
  assert.equal(places.some((p) => p.name === 'Mining Base #LOST'), false, 'all that is known is its star, and it is not in there');
  assert.equal(places.filter((p) => p.name === 'Outpost 54').length, 2, 'two on one moon are one spot');
  assert.deepEqual(drives.map((d) => [d.name, d.ships]), [['Plain Drive', ['aegs-gladius', 'rsi-test-ship']], ['Rare Drive', ['rsi-other']]]);
});

test('a damaged map costs only the places that are damaged', () => {
  const f = files();
  f.starmap.locations.push(loc('Loop_1', 'Loop', 'Outpost', 'Loop_2', S), loc('Loop_2', 'Loop', 'Outpost', 'Loop_1', S), loc('Odd', 'Odd', 'Outpost', 'StantonStar', { ...S, position: { x: 'far', y: 0, z: 0 } }));
  assert.deepEqual(readMap(f), readMap(files()));
});

test('a place is found by its own name, however the sites spell it', () => {
  assert.deepEqual(map.place('Area 18, ArcCorp', 'Stanton'), { name: 'Area 18', system: 'Stanton', x: 20, y: -21, z: 0, near: null });
  assert.deepEqual(spot(map.place('Lorville')), [12, 0, 0]);
  assert.deepEqual(spot(map.place('MIC-L1 Shallow Frontier Station, MicroTech', 'Stanton')), [-18, 0, 0]);
  assert.deepEqual(spot(map.place('Ruin Station, Pyro VI', 'Pyro')), [-40, 46, 0]);
});

test('a gateway is taken in the system it stands in', () => {
  assert.deepEqual(spot(map.place('Pyro Gateway (Stanton)', 'Stanton')), [12, 10, 0]);
  assert.deepEqual(spot(map.place('Pyro Gateway (Nyx system)')), [-9, -14, 0]);
  assert.equal(map.place('Pyro Gateway'), null, 'there are two of that name');
  assert.equal(map.place('Lorville', 'Pyro'), null);
});

test('of several places with one name it takes the one on that moon or planet, then the one on the star map', () => {
  assert.deepEqual(spot(map.place('Outpost 54, MicroTech', 'Stanton')), [-20, 0, 0]);
  assert.deepEqual(spot(map.place('Outpost 54, Aberdeen', 'Stanton')), [12.06, 0, 0]);
  assert.deepEqual(spot(map.place('INS Jericho', 'Stanton')), [-18, 0, 0]);
  assert.equal(map.place('Mining Base #XJZ-JR2', 'Stanton'), null, 'two of them lie far apart');
});

test('a place that is not on the map stands at its moon or planet, and says so', () => {
  assert.deepEqual(map.place('Shady Glen, Aberdeen, Hurston', 'Stanton'), { name: 'Shady Glen', system: 'Stanton', x: 12.06, y: 0, z: 0, near: 'Aberdeen' });
  assert.equal(map.place('New Outpost, Hurston', 'Stanton').near, 'Hurston');
  assert.equal(map.place('New Station, Hurston', 'Stanton'), null, 'a station may be millions of km from its planet');
  assert.equal(map.place('Aaron Halo', 'Stanton'), null);
  assert.equal(map.place('Aaron Halo, Stanton', 'Stanton'), null, 'around the star is not in the star');
  assert.equal(map.place(''), null);
  assert.equal(map.place(null), null);
});

test('distances are in million km, through the gateways into other systems', () => {
  assert.equal(map.distance('Lorville', 'Area 18, ArcCorp'), 22.4722);
  assert.equal(map.distance({ place: 'Lorville, Hurston', system: 'Stanton' }, { place: 'Ruin Station, Pyro VI', system: 'Pyro' }), 40, '10 to the gateway and 30 behind it');
  assert.equal(map.distance('Lorville', 'Nowhere'), null);
});

test('it takes the way with the fewest jumps, and a longer one only when there is no other', () => {
  const { legs, jumps } = map.flight('Lorville', { place: 'Ruin Station', system: 'Pyro' });
  assert.equal(jumps, 1, 'by Nyx it would be 11 million km, but two jumps');
  assert.deepEqual(legs.map((l) => [l.system, l.from, l.to, l.distance]), [['Stanton', 'Lorville', 'Pyro Gateway', 10], ['Pyro', 'Stanton Gateway', 'Ruin Station', 30]]);
  const round = without('Gate_S_P').flight('Lorville', { place: 'Ruin Station', system: 'Pyro' });
  assert.deepEqual(round.legs.map((l) => [l.system, l.from, l.to, l.distance]), [['Stanton', 'Lorville', 'Nyx Gateway', 5], ['Nyx', 'Stanton Gateway', 'Pyro Gateway', 1], ['Pyro', 'Nyx Gateway', 'Ruin Station', 5]]);
  assert.equal(round.jumps, 2);
  assert.equal(without('Gate_S_P', 'Gate_S_N').flight('Lorville', { place: 'Ruin Station', system: 'Pyro' }), null, 'no gateway leads there');
});

test('the time is spooling and flying for each leg, with the drive the ship comes with', () => {
  const f = map.flight('Lorville', { place: 'Ruin Station', system: 'Pyro' }, GLADIUS);
  // Full speed after 20 s and 2 million km, so each leg is its distance at full speed and 20 s more, after 5 s of spooling.
  assert.deepEqual(f.legs.map((l) => l.seconds), [75, 175]);
  assert.deepEqual([f.seconds, f.minutes, f.drive], [250, 4, 'Plain Drive']);
  assert.equal(map.tripTime('Lorville', { place: 'Ruin Station', system: 'Pyro' }, GLADIUS), 250);
  assert.deepEqual(f.missing, ['the jump tunnel', 'take-off', 'lining up the ship', 'landing', 'loading']);
});

test('without a known drive there is a distance and no time', () => {
  for (const ship of [undefined, null, { slug: 'rsi-broken' }, { slug: 'nobody-knows' }]) {
    const f = map.flight('Lorville', 'Area 18', ship);
    assert.deepEqual([f.distance > 0, f.seconds, f.minutes, f.drive, f.legs[0].seconds], [true, null, null, null, null]);
  }
  assert.equal(map.tripTime('Lorville', 'Area 18', null), null);
});

test('a special edition that is not in the files has the drive with its speed that most ships have', () => {
  assert.equal(map.flight('Lorville', 'Area 18', { slug: 'aegs-gladius-gold', quantumSpeed: 200000 }).drive, 'Plain Drive');
  assert.equal(map.flight('Lorville', 'Area 18', { slug: 'aegs-gladius-gold', quantumSpeed: 123456 }).drive, null);
});

test('of many ships it finds one with the drive that most of them come with', () => {
  const [plain, gold, rare] = [GLADIUS, { slug: 'aegs-gladius-gold', quantumSpeed: 200000 }, { slug: 'rsi-other' }];
  assert.equal(map.typical([rare, { slug: 'nobody-knows' }, null, gold, plain]), gold);
  assert.equal(map.typical([{ slug: 'nobody-knows' }]), null);
  assert.deepEqual([map.driveOf(rare).name, map.driveOf(gold).name, map.driveOf(null)], ['Rare Drive', 'Plain Drive', null]);
});

test('two places on one moon need no quantum travel, and a short hop is not nothing', () => {
  const same = map.flight('Lorville', 'New Outpost, Hurston', GLADIUS);
  assert.deepEqual([same.distance, same.seconds, same.minutes, same.to.near], [0, 0, 0, 'Hurston']);
  const hop = map.flight('Lorville', 'Aberdeen', GLADIUS);
  assert.deepEqual([hop.distance, hop.minutes], [0.06, 1]);
  near(hop.seconds, 5 + 2 * Math.sqrt(60e6 / 10e6), 1);
});

test('it says when the star is in the way', () => {
  const f = map.flight('Lorville', { place: 'MIC-L1 Shallow Frontier Station', system: 'Stanton' }, GLADIUS);
  assert.equal(f.missing[0], 'the way round the star');
  assert.equal(map.flight('Lorville', 'Area 18', GLADIUS).missing.some((x) => /way round/.test(x)), false);
  const past = map.flight({ place: 'MIC-L1 Shallow Frontier Station', system: 'Stanton' }, 'microTech', GLADIUS);
  assert.equal(past.missing.some((x) => /way round/.test(x)), false, 'you land on it, so it is not in the way');
  const hex = map.flight('Grim HEX', 'Lorville', GLADIUS);
  assert.deepEqual([hex.distance, hex.missing[0]], [0.0607, 'take-off'], 'a station circles its moon, so nobody knows whether that is in the way');
});

// ---- a mixed hold

const DAY = 86400000;
const offer = (place, price, more = {}) => ({ place, system: 'Stanton', shop: 'Admin', price, updatedAt: NOW - DAY, old: false, stockCode: 3, demand: null, ...more });
const thing = (id, sell, kind = 'commodity') => ({ id, name: id, kind, sell });
const catalog = (...things) => ({ byId: new Map(things.map((t) => [t.id, t])) });
const brief = (r) => [r.place, r.pay];

test('places come by what they pay for the whole hold, cargo and gear together', () => {
  const c = catalog(
    thing('Scrap', [offer('Orison', 1500), offer('Lorville', 1400)]),
    thing('Gold', [offer('Lorville', 6000), offer('Orison', 5000, { updatedAt: NOW - 9 * DAY })]),
    thing('Pistol', [offer('Orison', 400, { shop: 'Guns', stockCode: undefined })], 'item'),
  );
  const { rows, pair, nowhere } = sellAll(c, [{ id: 'Scrap', scu: 10 }, { id: 'Gold', scu: 2 }, { id: 'Pistol', scu: 3 }]);
  assert.deepEqual(rows.map(brief), [['Orison', 26200], ['Lorville', 26000]]);
  assert.deepEqual(rows[0].sold.map((s) => [s.name, s.kind, s.amount, s.pay]), [['Scrap', 'commodity', 10, 15000], ['Gold', 'commodity', 2, 10000], ['Pistol', 'item', 3, 1200]]);
  assert.deepEqual(rows[0].left, []);
  assert.deepEqual(rows[1].left.map((l) => [l.name, l.amount, l.why]), [['Pistol', 3, 'no']]);
  assert.deepEqual([rows[0].oldest, rows[1].oldest], [NOW - 9 * DAY, NOW - DAY], 'as old as the oldest price in the sum');
  assert.equal(pair, null, 'two stops would pay 28,200, which is not clearly more');
  assert.deepEqual(nowhere, []);
});

test('it tells what a place does not take from what it is full of, and from what nobody has reported for long', () => {
  const c = catalog(
    thing('Scrap', [offer('Orison', 1500), offer('Lorville', 1600, { stockCode: 7 }), offer('Levski', 9999, { old: true, system: 'Nyx' })]),
    thing('Gold', [offer('Lorville', 6000), offer('Levski', 6100, { system: 'Nyx' })]),
    thing('Junk', []),
    thing('Relic', [offer('Orison', 5, { old: true })]),
  );
  const { rows, nowhere } = sellAll(c, [{ id: 'Scrap', scu: 10 }, { id: 'Gold', scu: 1 }, { id: 'Junk', scu: 4 }, { id: 'Relic', scu: 1 }]);
  const why = (place) => Object.fromEntries(rows.find((r) => r.place === place).left.map((l) => [l.name, l.why]));
  assert.deepEqual(why('Orison'), { Gold: 'no', Junk: 'no', Relic: 'old' });
  assert.deepEqual(why('Lorville'), { Scrap: 'full', Junk: 'no', Relic: 'no' });
  assert.deepEqual(why('Levski'), { Scrap: 'old', Junk: 'no', Relic: 'no' });
  assert.deepEqual(nowhere.map((l) => [l.name, l.why]), [['Junk', 'no'], ['Relic', 'old']]);
});

test('it sells no more than there is room for, and the rest at the next counter of the same place', () => {
  const c = catalog(thing('Gold', [offer('Orison', 6000, { demand: 30 }), offer('Orison', 5000, { shop: 'TDD', demand: 5 })]));
  const [row] = sellAll(c, [{ id: 'Gold', scu: 50 }]).rows;
  assert.equal(row.pay, 30 * 6000 + 5 * 5000);
  assert.deepEqual(row.sold[0].at.map((x) => [x.offer.shop, x.amount]), [['Admin', 30], ['TDD', 5]]);
  assert.deepEqual(row.left.map((l) => [l.name, l.amount, l.why]), [['Gold', 15, 'room']]);
});

test('two stops are named when they pay clearly more than one', () => {
  const c = catalog(
    thing('Scrap', [offer('Orison', 1500), offer('Lorville', 100)]),
    thing('Gold', [offer('Lorville', 6000), offer('Orison', 1000)]),
    thing('Junk', [offer('Levski', 1, { system: 'Nyx' })]),
  );
  const hold = [{ id: 'Scrap', scu: 10 }, { id: 'Gold', scu: 2 }, { id: 'Junk', scu: 1 }];
  const { rows, pair } = sellAll(c, hold);
  assert.deepEqual(rows.map(brief), [['Orison', 17000], ['Lorville', 13000], ['Levski', 1]]);
  assert.deepEqual([pair.pay, pair.extra], [27000, 10000]);
  assert.deepEqual(pair.stops.map((s) => [s.place, s.pay, s.sold.map((x) => x.name)]), [['Orison', 15000, ['Scrap']], ['Lorville', 12000, ['Gold']]]);
  assert.deepEqual(pair.left.map((l) => l.name), ['Junk'], 'what neither of them takes');
});

test('a second stop behind a jump has to pay even more', () => {
  const stops = (...gold) => sellAll(catalog(thing('Scrap', [offer('Orison', 1000)]), thing('Gold', gold)), [{ id: 'Scrap', scu: 10 }, { id: 'Gold', scu: 10 }]).pair?.stops.map((s) => s.place) ?? null;
  const ruin = (price) => offer('Ruin Station', price, { system: 'Pyro' });
  assert.deepEqual(stops(offer('Orison', 1000), offer('Lorville', 1300)), ['Lorville', 'Orison'], '15 percent more in the same system');
  assert.equal(stops(offer('Orison', 1000), ruin(1300)), null, 'the same behind a jump');
  assert.deepEqual(stops(offer('Lorville', 1000), ruin(1050)), ['Lorville', 'Orison'], 'a little less without a jump');
  assert.deepEqual(stops(ruin(1050)), ['Ruin Station', 'Orison'], 'twice as much is worth the jump');
});

test('two stops share what one has no room for', () => {
  const c = catalog(thing('Gold', [offer('Orison', 6100, { demand: 30 }), offer('Lorville', 5000, { demand: 100 })]));
  const { rows, pair } = sellAll(c, [{ id: 'Gold', scu: 60 }]);
  assert.deepEqual(rows.map(brief), [['Lorville', 300000], ['Orison', 183000]]);
  assert.deepEqual(pair.stops.map((s) => [s.place, s.sold[0].amount, s.pay]), [['Orison', 30, 183000], ['Lorville', 30, 150000]]);
});

test('with a starting point every place has its flight, the nearer of two stops comes first, and equal pay goes to the nearer place', () => {
  const c = catalog(thing('Scrap', [offer('Lorville', 1500), offer('Area 18', 10)]), thing('Gold', [offer('Area 18', 6000)]), thing('Tin', [offer('Lorville', 7), offer('Area 18', 7)]));
  const trip = (from, to) => map.flight(from, to, GLADIUS);
  const { rows, pair } = sellAll(c, [{ id: 'Scrap', scu: 10 }, { id: 'Gold', scu: 2 }], { from: 'Aberdeen', trip });
  assert.deepEqual(rows.map((r) => [r.place, r.flight.distance]), [['Lorville', 0.06], ['Area 18', 22.4509]]);
  assert.deepEqual(pair.stops.map((s) => [s.place, s.flight.distance]), [['Lorville', 0.06], ['Area 18', 22.4722]], 'the second flight starts at the first stop');
  assert.deepEqual(sellAll(c, [{ id: 'Tin', scu: 1 }], { from: 'ArcCorp', trip }).rows.map((r) => r.place), ['Area 18', 'Lorville']);
  assert.equal(sellAll(c, [{ id: 'Tin', scu: 1 }], { trip }).rows[0].flight, null);
});

test('one system only, the same thing twice is one, and nonsense is left out', () => {
  const c = catalog(thing('Gold', [offer('Levski', 6100, { system: 'Nyx' }), offer('Orison', 5000)]), thing('Pistol', [offer('Orison', 400)], 'item'));
  assert.deepEqual(sellAll(c, [{ id: 'Gold', scu: 1.5 }, { id: 'Gold', scu: 2 }], { system: 'Stanton' }).rows.map(brief), [['Orison', 17500]]);
  assert.deepEqual(sellAll(c, [{ id: 'Pistol', scu: 2.9 }]).rows.map(brief), [['Orison', 800]], 'nobody buys most of a pistol');
  for (const hold of [null, 'Gold', [null, { id: 'Gold' }, { id: 'Gold', scu: -1 }, { id: 'Gold', scu: Infinity }, { id: 'Gold', scu: true }, { id: 'Gold', scu: { toString: null } }, { id: 'nobody', scu: 3 }]]) assert.deepEqual(sellAll(c, hold), { rows: [], single: null, pair: null, second: null, watched: [], safer: null, boxes: null, nowhere: [] });
});

// ---- what the screens call

test('the screens get flights and the best places for a hold', async () => {
  const { s } = make({ data: { ...world(), gameMap: readMap(files()) } });
  const f = await s.api.flight({ place: "Samson & Son's, Hurston", system: 'Stanton' }, { place: 'Ruin Station, Pyro VI', system: 'Pyro' }, 'b6b59889');
  assert.deepEqual([f.distance, f.seconds, f.jumps, f.from.near, f.to.near], [40, 250, 1, 'Hurston', null]);
  assert.equal((await s.api.flight('Lorville', 'Area 18', '')).seconds, null, 'no ship picked');
  assert.equal(await s.api.flight('Lorville', 'Nowhere', 'b6b59889'), null);

  const id = (name) => s.api.search(name)[0].id;
  const got = await s.api.sellAll([{ id: id('Agricium'), scu: 40 }, { id: id('LH86 Pistol'), scu: 2 }], { from: { place: 'Lorville', system: 'Stanton' }, shipId: 'b6b59889', limit: 1 });
  assert.deepEqual([got.total, got.rows.length, got.pair], [2, 1, null]);
  assert.deepEqual([got.rows[0].place, got.rows[0].pay], ['Area 18, ArcCorp', 30 * 9500]);
  assert.deepEqual(got.rows[0].left.map((l) => [l.name, l.amount, l.why]), [['Agricium', 10, 'room'], ['LH86 Pistol', 2, 'old']], 'the pistol was reported there a month ago, and elsewhere the day before yesterday');
  assert.equal(got.rows[0].flight.seconds, 137);
});

/** The small world with the small map in it, and four ships that carry cargo. */
const hauling = () => {
  const data = { ...world(), gameMap: readMap(files()) };
  for (const [name, slug, more] of [['Hauler', 'rsi-test-ship'], ['Golden Hauler', 'rsi-test-ship-gold', { quantumSpeed: 200000 }], ['Racer', 'rsi-other'], ['Concept', 'rsi-not-built']]) {
    data.wikiVehicles.push({ uuid: name, name, slug, maker: 'RSI', ...more });
    data.uexVehicles.push({ id: 100 + data.uexVehicles.length, name, name_full: `RSI ${name}`, uuid: name, scu: 46 });
  }
  return make({ data }).s;
};
test('flights count with the drive of the chosen ship, or else with the one that most cargo ships have, and they say which', () => {
  const s = hauling();
  const way = ({ drive, kms, own, seconds }) => [drive, kms, own, seconds];
  const flight = (...ship) => way(s.api.flight('Lorville', 'Area 18, ArcCorp', ...ship));
  assert.deepEqual(flight(), ['Plain Drive', 200000, false, 137], 'no ship is chosen');
  assert.deepEqual(flight('Racer'), ['Rare Drive', 200000, true, 127]);
  assert.deepEqual(flight('Concept'), ['Plain Drive', 200000, false, 137], 'nobody knows what that one comes with');
  s.api.setSettings({ shipId: 'Racer' });
  assert.deepEqual(flight(), ['Rare Drive', 200000, true, 127]);
  const pace = () => s.api.routes({ scu: 10, budget: 1e9 }).pace;
  assert.deepEqual(pace(), { drive: 'Rare Drive', kms: 200000, own: true, ship: 'Racer' });
  s.api.setSettings({ shipId: 'Concept' });
  assert.deepEqual(pace(), { drive: 'Plain Drive', kms: 200000, own: false, ship: 'Concept' });
  s.api.setSettings({ shipId: '' });
  assert.deepEqual(pace(), { drive: 'Plain Drive', kms: 200000, own: false, ship: null });
});

test('a trip starts where cargo is for sale, and a player can be wherever something is traded', () => {
  const { api } = make().s;
  const names = (o) => api.starts(o).map((x) => [x.name, x.around]);
  assert.deepEqual(names(), [['Hurston', true], ["Samson & Son's, Hurston", false]]);
  assert.deepEqual(names({ any: true }), [['Pyro VI', true], ['Ruin Station, Pyro VI', false], ['ArcCorp', true], ['Hurston', true], ['Area 18, ArcCorp', false], ["Samson & Son's, Hurston", false]]);
});

test('every trade route comes with its flight, on its own screen and on Home, and says where automatic loading is not known', () => {
  const s = hauling();
  const [r] = s.api.routes({ scu: 10, budget: 1e9 }).rows;
  assert.deepEqual([r.commodity, r.to.place, r.flight.seconds, r.flight.distance], ['Agricium', 'Area 18, ArcCorp', 137, 22.4722]);
  assert.equal(Math.round(r.hourly), Math.round((r.profit * 3600) / (137 + 2 * r.loading.seconds)));
  assert.deepEqual(r.byHand, ['from', 'to']);
  assert.deepEqual(s.api.routes({ scu: 10, budget: 1e9, by: 'hour' }).rows.map((x) => x.to.place), ['Area 18, ArcCorp']);
  s.api.setSettings({ scu: 10, budget: 1e6 });
  assert.deepEqual([s.api.home().routes[0].flight.seconds, s.api.home().pace.drive], [137, 'Plain Drive']);
  const auto = { ...world() };
  auto.uexTerminals = auto.uexTerminals.map((t) => (t.id === 12 ? { ...t, is_auto_load: 1 } : t));
  const [bare] = make({ data: auto }).s.api.routes({ scu: 10, budget: 1e9 }).rows;
  assert.deepEqual([bare.byHand, bare.flight, bare.hourly], [['from'], null, null], 'and without the map there is no flight');
});

test('a hold that is listed on screen comes back with what its things are', () => {
  const s = hauling();
  const id = (name) => s.api.search(name)[0].id;
  const got = s.api.sellAll([{ id: id('Agricium'), scu: 4 }, { id: 'gone', scu: 1 }, { id: id('Aluminum Multi-Tool'), scu: 2 }, { id: id('LH86 Pistol'), scu: 0 }], { from: { place: 'Lorville, Hurston', system: 'Stanton' } });
  assert.deepEqual(got.things.map((t) => [t.name, t.kind, t.sells]), [['Agricium', 'commodity', 2], ['Aluminum Multi-Tool', 'item', 0], ['LH86 Pistol', 'item', 2]]);
  assert.deepEqual([got.rows[0].pay, got.rows[0].flight.seconds, got.pace.own], [4 * 9500, 137, false]);
  // The same thing from another source folds into the first, and a list made before that still asks for it by its old id.
  const data = world();
  data.cstoneIndex.push({ id: 'other', name: 'Agricium', Sold: 0 });
  const old = make({ data }).s.api.sellAll([{ id: 'item|agricium', scu: 4 }]);
  assert.deepEqual([old.things.map((t) => [t.id, t.name, t.kind]), old.rows[0].pay], [[['item|agricium', 'Agricium', 'commodity']], 4 * 9500]);
});

test('before the map is in, selling works and flights are not known', async () => {
  const { s } = make();
  assert.equal(await s.api.flight('Lorville', 'Area 18'), null);
  const agricium = s.api.search('Agricium')[0].id;
  const got = await s.api.sellAll([{ id: agricium, scu: 1 }], { from: 'Lorville' });
  assert.deepEqual(got.things.map((t) => [t.id, t.name]), [[agricium, 'Agricium']]);
  assert.deepEqual([got.rows[0].pay, got.rows[0].flight], [9500, null]);
  assert.deepEqual(await s.api.sellAll(), { rows: [], total: 0, single: null, pair: null, second: null, watched: [], safer: null, boxes: null, nowhere: [], things: [], pace: null, from: null, guided: null });
  assert.equal(s.api.routes({ scu: 10, budget: 1e9 }).pace, null);
});

// ---- the real map, once the app has saved it

const saved = path.join(process.env.HELPER_DATA || path.join(__dirname, '..', 'data'), 'cache', 'gameMap.json');
const real = fs.existsSync(saved) ? createMap(JSON.parse(fs.readFileSync(saved, 'utf8')).data) : null;
const whenSaved = { skip: !real && 'the app has not saved the map yet' };

test('on the real map the distances are those UEX lists', whenSaved, () => {
  const inside = [['Stanton', 'Crusader', 'ArcCorp', 42], ['Stanton', 'microTech', 'Pyro Gateway', 68], ['Pyro', 'Terminus', 'Pyro V', 101], ['Pyro', 'Pyro IV', 'Checkmate', 45], ['Nyx', 'Stanton Gateway', 'Pyro Gateway', 44]];
  for (const [system, from, to, millionKm] of inside) near(real.distance({ place: from, system }, { place: to, system }), millionKm, 1);
  near(real.distance({ place: 'Orison, Crusader', system: 'Stanton' }, { place: 'Checkmate Station, Monox', system: 'Pyro' }), 82, 1); // through the gateway
});

test('on the real map the places are found the way the shops spell them, and each ship has its drive', whenSaved, () => {
  const spelled = [['Area 18, ArcCorp', 'Stanton'], ['ARC-L1 Wide Forest Station, ArcCorp', 'Stanton'], ['Green Imperial Housing Exchange, Yela', 'Stanton'], ['HDMS-Edmond, Hurston', 'Stanton'], ['Pyro Gateway (Stanton)', 'Stanton'], ['Checkmate Station, Pyro II', 'Pyro'], ['Levski, Delamar', 'Nyx']];
  for (const [name, system] of spelled) assert.equal(real.place(name, system)?.near, null, name);
  for (const [slug, drive] of [['drak-cutlass-black', 'Odyssey'], ['crus-starlifter-c2', 'Kama']]) assert.equal(real.flight('Lorville', 'Area 18', { slug }).drive, drive);
});
