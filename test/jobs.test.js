'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { boxOf, startsOf, hourOf, fitOf } = require('../src/data/jobs');
const { make, mission, world } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');

const DAY = 86400000;
const HOUR = 3600000;

// --- The rules, without a service ---

const job = (more) => mission('j', 'A job', { type: 'Delivery', systems: ['Stanton'], rewardMax: 60000, minutes: 10, ...more });
const FROM = { ArcCorp: [0, 0], Orison: [240, 0], 'Pyro VI': [240, 1], 'Pyro Gateway': [120, 0], 'Nyx I': [600, 1] };
const IN = { ArcCorp: 'Stanton', Orison: 'Stanton', 'Pyro VI': 'Pyro', 'Pyro Gateway': 'Stanton', 'Nyx I': 'Nyx' };
/** Somebody at ArcCorp, with the ways in seconds and jumps. */
const HERE = { home: 'Stanton', flight: ({ place, system }) => (IN[place] === system ? { seconds: FROM[place][0], jumps: FROM[place][1], here: place === 'ArcCorp' } : null) };

test('the largest box is the one the briefing names last or first, whichever holds more', () => {
  const said = ['Bring 24 SCU cargo containers.', 'You need containers up to 8 SCU', 'Some 2 SCU cargo containers, then containers up to 32 SCU.', 'Move 40 SCU of Waste', '', null];
  assert.deepEqual(said.map((description) => boxOf({ description })), [24, 8, 32, null, null, null]);
});

test('a job starts where its data says, at a hub for a board, and nowhere known when only the star system is', () => {
  const starts = [{ places: ['Pyro VI', 'Pyro'] }, { places: ['Stanton'] }, {}, { board: 'guild', places: ['Nyx'] }, { board: 'local' }, { debug: 'SOO2', places: ['Stanton'] }];
  assert.deepEqual(starts.map((m) => startsOf(job(m))), [['Pyro VI'], [], [], ['Nyx I'], ['Nyx I'], ['Orison']]);
});

test('an hour counts the flight to the start, and nothing where nobody knows it', () => {
  const hour = (more, where = HERE) => { const h = hourOf(job(more), where); return [h.perHour, h.start, h.own, h.way && [h.way.to, h.way.system, h.way.minutes, h.way.jumps]]; };
  assert.deepEqual(hour({}), [360000, 'unknown', true, null], '60,000 in ten minutes');
  assert.deepEqual(hour({ places: ['ArcCorp'] }), [360000, 'place', true, ['ArcCorp', 'Stanton', 0, 0]]);
  assert.deepEqual(hour({ places: ['Pyro VI', 'Bloom'], systems: ['Pyro'] }), [257143, 'place', false, ['Pyro VI', 'Pyro', 4, 1]], '14 minutes');
  assert.deepEqual(hour({ places: ['Pyro VI'], systems: ['Pyro', 'Stanton'] }), [257143, 'place', false, ['Pyro VI', 'Pyro', 4, 1]]);
  assert.deepEqual(hour({ places: ['Pyro VI', 'Stanton'], systems: ['Pyro', 'Stanton'] }), [360000, 'unknown', true, null], 'it is on offer anywhere in Stanton, too');
  assert.deepEqual(hour({ systems: ['Pyro'] }), [300000, 'gate', false, ['Pyro Gateway (Stanton)', 'Stanton', 2, 1]], 'up to the gate, which stands on this side, more nobody knows');
  assert.deepEqual(hour({ systems: ['Nyx'] }), [144000, 'gate', false, ['Nyx Gateway (Stanton)', 'Stanton', null, 1]], 'no way there on the map: a quarter of an hour');
  assert.deepEqual(hour({ board: 'local', systems: ['Nyx'] }), [180000, 'place', false, ['Nyx I', 'Nyx', 10, 1]]);
  assert.deepEqual(hour({ places: ['Nowhere'] }), [360000, 'place', true, ['Nowhere', 'Stanton', null, null]], 'a name the map does not know');
});

test('as long as nobody told a place, no minutes stand there', () => {
  const lost = { home: 'Stanton', flight: null };
  const hour = (more) => { const h = hourOf(job(more), lost); return [h.perHour, h.start, h.way && [h.way.to, h.way.minutes, h.way.jumps]]; };
  assert.deepEqual([hour({}), hour({ systems: ['Pyro'] }), hour({ systems: ['Pyro'], places: ['Pyro VI'] }), hour({ places: ['ArcCorp'] })], [[360000, 'unknown', null], [144000, 'unknown', null], [144000, 'place', ['Pyro VI', null, null]], [360000, 'place', ['ArcCorp', null, null]]]);
});

test('a job without a pay or a time brings nothing in an hour', () => {
  assert.deepEqual([{ rewardMax: null }, { minutes: null }, { cost: 60000 }, { currency: 'MER' }].map((m) => hourOf(job(m), HERE).perHour), [null, null, null, null]);
  assert.equal(hourOf(job({ cost: 10000 }), HERE).perHour, 300000, 'what it costs to take goes off');
});

test('what a ship cannot do is said in words', () => {
  const ship = (more) => ({ name: 'Hauler', cargo: 40, box: 8, ore: 0, salvage: false, refuel: false, ...more });
  const boxes = (n) => job({ description: `Move ${n} SCU cargo containers.`, type: 'Hauling' });
  const fit = (m, s) => { const { box, why, unknown } = fitOf(m, s); return [box, why, unknown]; };
  assert.deepEqual([fit(boxes(8), ship()), fit(boxes(16), ship())], [[8, null, false], [16, 'needs a ship for 16 SCU boxes', false]]);
  assert.deepEqual([fit(boxes(8), ship({ box: null })), fit(boxes(48), ship({ box: null })), fit(boxes(1), ship({ cargo: 0, box: null }))], [[8, null, true], [48, 'needs a ship for 48 SCU boxes', false], [1, 'needs a ship for 1 SCU boxes', false]], 'nobody wrote the box down');
  assert.deepEqual([fit(job(), null), fit(boxes(1), null)], [[null, null, false], [1, 'needs a ship for 1 SCU boxes', false]]);
  const wreck = job({ type: 'Salvage' });
  assert.deepEqual([fit(wreck, ship())[1], fit(wreck, ship({ salvage: true }))[1], fit(wreck, null)[1]], ['needs a ship that can salvage', null, 'needs a ship that can salvage']);
  const stranded = job({ type: 'Other', debug: 'Refueling_Nyx_1' });
  assert.deepEqual([fit(stranded, ship())[1], fit(stranded, ship({ refuel: undefined }))[1], fit(stranded, ship({ refuel: true }))[1]], ['needs a ship that can refuel others', null, null]);
  assert.deepEqual([undefined, false].map((refuel) => fitOf(stranded, ship({ refuel })).unknownKit), ['A ship that can refuel others', null], 'where nobody knows whether this ship can do that, no no is made of it');
  const strange = { id: null, name: 'Prototype X', cargo: null }; // the game names it, and no list has it
  assert.deepEqual([fit(boxes(32), strange), fit(job(), strange), fit(wreck, strange), fitOf(wreck, strange).unknownKit], [[32, null, true], [null, null, false], [null, null, false], 'A ship that can salvage']);
  const rocks = job({ type: 'Mining', debug: 'Foxwell_FPSMine_1' });
  assert.deepEqual([fit(rocks, ship())[1], fit(rocks, null)[1]], [null, 'needs a multi-tool with a mining attachment']);
});

// --- The best job for this player ---

/** In million km. A flight of 4 takes 45 seconds, and each million more another five: two minutes to the gate, and from there two more to Pyro VI. */
const on = (name, system, x, y, more = {}) => ({ name, system, x, y, z: 0, ...more });
const MAP = {
  places: [
    on('ArcCorp', 'Stanton', 0, 0, { body: 'Planet', size: 0.001 }), on('Area18', 'Stanton', 0, 0, { on: 'ArcCorp' }), on('Crusader', 'Stanton', 0, 51, { body: 'Planet', size: 0.001 }), on('Orison', 'Stanton', 0, 51, { on: 'Crusader' }), on('Pyro Gateway', 'Stanton', 0, -19),
    on('Stanton Gateway', 'Pyro', 0, 0), on('Pyro VI', 'Pyro', 19, 1, { body: 'Planet', size: 0.001 }), on('Checkmate', 'Pyro', 19, 2),
  ],
  drives: [{ name: 'Plain Drive', speed: 200e6, first: 10e6, second: 10e6, engage: 1500, spool: 5, ships: ['hauler', 'barge', 'dart'] }],
};
const SHIPS = [['hauler', 'Hauler', 40, '1,2,4,8'], ['barge', 'Barge', 100, null], ['dart', 'Dart', 0, null]];
const AREA18 = { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW };
const CHECKMATE = { place: 'Checkmate, Pyro', name: 'Checkmate', system: 'Pyro', by: 'you', seen: NOW };
const EASY = { skill: 2, risk: 1, know: 2, focus: 3 };
/** One job of a delivery company: so many aUEC in so many minutes. */
const work = (uuid, title, pay, minutes, more = {}) => mission(uuid, title, { faction: 'Covalex', type: 'Delivery', systems: ['Stanton'], rewardMax: pay, minutes, ...more });
const boxes = (n) => ({ description: `Bring it over in ${n} SCU cargo containers.`, type: 'Hauling' });
function helper({ jobs, ship = 'hauler', at = AREA18, now, data: more } = {}) {
  const data = { ...world(), gameMap: MAP, wikiMissions: jobs, ...more };
  data.uexVehicles = SHIPS.map(([uuid, name, scu, container_sizes], i) => ({ id: 50 + i, name, name_full: `RSI ${name}`, uuid, scu, container_sizes }));
  data.wikiVehicles = SHIPS.map(([uuid, name, cargo]) => ({ uuid, name, slug: uuid, maker: 'RSI', cargo, role: 'Freight', status: 'flight-ready' }));
  const made = make({ data, now });
  made.s.api.setSettings({ ...(ship && { shipId: ship, scu: SHIPS.find(([id]) => id === ship)[2] }), at });
  return { ...made, api: made.s.api };
}
const best = (o, ask) => helper(o).api.bestJobs(ask);
const rows = (list) => list.map((r) => [r.title, r.perHour]);

test('the best job is the one that brings the most in an hour, the flight to its start counted in', () => {
  const jobs = [work('a', 'Short', 30000, 5), work('b', 'Far', 90000, 8, { systems: ['Pyro'], places: ['Pyro VI'] }), work('c', 'Long', 100000, 60), work('d', 'No pay', null, 5), work('e', 'No time', 9000, null)];
  const got = best({ jobs });
  assert.deepEqual(rows(got.rows), [['Far', 450000], ['Short', 360000], ['Long', 100000]]);
  const [far, short] = got.rows;
  assert.deepEqual([far.start, far.way, far.own], ['place', { to: 'Pyro VI', system: 'Pyro', minutes: 4, jumps: 1 }, false]);
  assert.deepEqual([short.start, short.way, short.own, short.can, short.net, short.minutes, short.from], ['unknown', null, true, 'yes', 30000, 5, 'Covalex']);
  assert.deepEqual([got.first, got.other, got.guided, got.beyond, got.better], [false, [], null, null, 0]);
  assert.deepEqual(structuredClone(got), got);
});

test('a job in another star system has to bring a tenth more', () => {
  const two = (pay, at) => rows(best({ at, jobs: [work('a', 'Here', 60000, 10), work('b', 'Far', pay, 8, { systems: ['Pyro'], places: ['Pyro VI'] })] }).rows).map(([title]) => title);
  assert.deepEqual([two(72000), two(79000), two(80000)], [['Here', 'Far'], ['Here', 'Far'], ['Far', 'Here']], '360,000 here, there about 360,000, 395,000 and 400,000');
  assert.deepEqual(two(60000, CHECKMATE), ['Far', 'Here'], 'for somebody in Pyro it is the other way round');
});

test('a start that nobody knows is said, and so is one behind the gate', () => {
  const got = best({ jobs: [work('a', 'Somewhere', 60000, 10), work('b', 'Beyond', 60000, 10, { systems: ['Pyro'] })] });
  assert.deepEqual(got.rows.map((r) => [r.title, r.start, r.way, r.perHour]), [['Somewhere', 'unknown', null, 360000], ['Beyond', 'gate', { to: 'Pyro Gateway (Stanton)', system: 'Stanton', minutes: 2, jumps: 1 }, 300000]]);
  const lost = best({ at: null, jobs: [work('a', 'Somewhere', 60000, 10), work('b', 'Beyond', 60000, 10, { systems: ['Pyro'], places: ['Pyro VI'] })] });
  assert.deepEqual(lost.rows.map((r) => [r.title, r.start, r.way?.minutes, r.perHour]), [['Somewhere', 'unknown', undefined, 360000], ['Beyond', 'place', null, 144000]], 'nobody told a place: another star system counts a quarter of an hour');
});

test('a box larger than the ship takes is out, and says what it needs', () => {
  const got = best({ jobs: [work('a', 'Large boxes', 90000, 10, boxes(16)), work('b', 'Small boxes', 60000, 10, boxes(8)), work('c', 'Cheap large boxes', 6000, 10, boxes(32)), work('d', 'Wreck', 30000, 10, { type: 'Salvage' })] });
  assert.deepEqual(got.rows.map((r) => [r.title, r.box]), [['Small boxes', 8]]);
  assert.deepEqual(got.other.map((r) => [r.title, r.perHour, r.box, r.why]), [['Large boxes', 540000, 16, 'needs a ship for 16 SCU boxes'], ['Wreck', 180000, null, 'needs a ship that can salvage'], ['Cheap large boxes', 36000, 32, 'needs a ship for 32 SCU boxes']]);
  assert.equal(got.better, 1, 'so many of them pay more than the answer');
});

test('a box nobody wrote down is said and never the answer', () => {
  const jobs = [work('a', 'With boxes', 90000, 10, boxes(8)), work('b', 'Without', 60000, 10), work('c', 'Too large', 90000, 10, boxes(128))];
  const got = best({ jobs, ship: 'barge' });
  assert.deepEqual([got.rows.map((r) => [r.title, r.perHour, r.unknownBox, r.box]), got.other.map((r) => r.why)], [[['Without', 360000, false, null], ['With boxes', 540000, true, 8]], ['needs a ship for 128 SCU boxes']]);
  const none = best({ jobs: jobs.slice(0, 1), ship: 'barge' });
  assert.deepEqual([none.rows, none.other.map((r) => r.why)], [[], ["boxes of 8 SCU, your ship's largest box is not known"]]);
  assert.deepEqual(best({ jobs, ship: 'dart' }).other.map((r) => r.why), ['needs a ship for 128 SCU boxes', 'needs a ship for 8 SCU boxes'], 'without a hold there is no room for a box at all');
});

test('another ship can be asked for', () => {
  const { api } = helper({ jobs: [work('a', 'Large boxes', 90000, 10, boxes(8)), work('b', 'Without', 60000, 10)] });
  assert.deepEqual([api.bestJobs().rows[0].title, api.bestJobs({ shipId: 'dart' }).rows[0].title, api.bestJobs({ shipId: 'nobody' }).rows[0].title], ['Large boxes', 'Without', 'Large boxes']);
});

test('one row for each name, by its best version', () => {
  const got = best({ jobs: [work('a', 'Same', 60000, 10), work('b', 'Same', 90000, 10, boxes(16)), work('c', 'Same', 70000, 10), work('d', 'Same', 50000, 10, { faction: 'Red Wind' }), work('e', 'Same', 80000, 10, { systems: ['Pyro'] })] });
  assert.deepEqual(got.rows.map((r) => [r.uuid, r.from, r.perHour]), [['c', 'Covalex', 420000], ['d', 'Red Wind', 300000]]);
  assert.deepEqual(got.other, [], 'a name that fits stands nowhere else');
});

test('jobs that cannot be taken, and illegal ones, are not offered', () => {
  const jobs = [work('a', 'Outlaw', 90000, 10, { illegal: true }), work('b', 'Rank', 80000, 10, { standing: 'Jr. Contractor', minRep: 800, faction: 'Headhunters' }), work('c', 'Plain', 30000, 10)];
  const { api } = helper({ jobs });
  assert.deepEqual([rows(api.bestJobs().rows), rows(api.bestJobs({ legalOnly: false }).rows)], [[['Plain', 180000]], [['Outlaw', 540000], ['Plain', 180000]]]);
  api.setSettings({ legalOnly: false });
  assert.deepEqual([api.bestJobs().rows.length, api.bestJobs({ legalOnly: true }).rows.length], [2, 1], 'the setting counts where nothing is said');
});

test('with Guide me on only the star system the player is in, and what that leaves out is said', () => {
  const jobs = [work('a', 'Here', 60000, 10), work('b', 'Far', 90000, 8, { systems: ['Pyro'], places: ['Pyro VI'] }), work('c', 'Far, a little', 6000, 8, { systems: ['Pyro'] })];
  const { api } = helper({ jobs });
  assert.deepEqual([api.bestJobs({ guided: true }).rows.map((r) => r.title), api.bestJobs({ guided: true }).guided, api.bestJobs({ guided: true }).beyond.title], [['Here'], 'Stanton', 'Far']);
  assert.equal(api.bestJobs().rows.length, 3, 'the guide is not in use yet');
  api.coachSet({ on: true, asked: true });
  assert.deepEqual([api.bestJobs().guided, api.bestJobs().rows.length, api.bestJobs({ guided: false }).rows.length], ['Stanton', 1, 3], 'where nothing is said it goes by the guide');
  assert.equal(helper({ jobs: jobs.slice(0, 1) }).api.bestJobs({ guided: true }).beyond, null);
  assert.deepEqual(helper({ jobs, at: CHECKMATE }).api.bestJobs({ guided: true }).rows.map((r) => r.title), ['Far', 'Far, a little']);
});

test('without a ship the jobs with boxes wait, and it says how many of them pay more', () => {
  const { api } = helper({ ship: null, jobs: [work('a', 'With boxes', 90000, 10, boxes(1)), work('b', 'Wreck', 80000, 10, { type: 'Salvage' }), work('c', 'Without', 60000, 10), work('d', 'Rank', 6000, 10)] });
  api.setDid(['d'], true);
  const got = api.bestJobs();
  assert.deepEqual([rows(got.rows), got.other.map((r) => r.why), got.better, got.first, got.ask], [[['Without', 360000], ['Rank', 36000]], ['needs a ship for 1 SCU boxes', 'needs a ship that can salvage'], 2, false, 'ship']);
});

test('somebody new gets an easy one', () => {
  const jobs = [work('a', 'Hard', 90000, 10, { hard: { ...EASY, skill: 4 } }), work('b', 'Nobody rated it', 80000, 10), work('c', 'In Pyro', 70000, 10, { hard: EASY, systems: ['Pyro'] }), work('d', 'On a board', 60000, 10, { hard: EASY, board: 'guild' }), work('e', 'With boxes', 50000, 10, { hard: EASY, ...boxes(1) }), work('f', 'Easy', 40000, 10, { hard: EASY })];
  const { api } = helper({ jobs, ship: null, at: null });
  assert.deepEqual([rows(api.bestJobs().rows), api.bestJobs().first], [[['Easy', 240000]], true]);
  api.setRep('Headhunters|FactionReputation', 100);
  assert.deepEqual([rows(api.bestJobs().rows)[0], api.bestJobs().first], [['Hard', 540000], false], 'once something is told, all of them count');
});

test('who plays alone never gets one for a group as the answer', () => {
  const group = { hard: { ...EASY, skill: 7 } };
  const { api } = helper({ jobs: [work('a', 'For many', 90000, 10, group), work('b', 'For one', 60000, 10), work('c', 'Little', 30000, 10)] });
  const names = () => api.bestJobs().rows.map((r) => [r.title, r.group]);
  assert.deepEqual(names(), [['For many', true], ['For one', false], ['Little', false]]);
  api.coachSet({ crew: 'alone' });
  assert.deepEqual(names(), [['For one', false], ['For many', true], ['Little', false]]);
});

test('odd questions and an empty list do no harm', () => {
  const none = helper({ jobs: [] }).api;
  for (const o of [undefined, null, 'x', 7, [], { legalOnly: 'maybe', shipId: 5, guided: 'yes' }]) assert.deepEqual([none.bestJobs(o).rows, none.openers(o), none.unknowns(o).ladders, none.nextRanks(o)], [[], [], [], []]);
  const bare = make({ data: {} }).s.api;
  assert.deepEqual([bare.bestJobs().rows, bare.bestJobs().first, bare.openers(), bare.unknowns(), bare.events(), bare.nextRanks(), bare.opens('x'), bare.opens()], [[], true, [], { ladders: [], unread: 0, blind: 0, settles: 0 }, [], [], { count: 0, pay: null, perHour: null, names: [] }, { count: 0, pay: null, perHour: null, names: [] }]);
});

// --- What opens the most, and what one answer settles ---

const LADDER = (name) => ({ uuid: name, name, scope: 'FactionReputation', ranks: [{ name: 'Neutral', min: 0 }, { name: 'Member', min: 800 }, { name: 'Elite', min: 2000 }] });
const LADDERS = { wikiFactions: ['Covalex', 'Red Wind', 'Adagio'].map(LADDER) };
const after = (...any) => ({ before: [{ any, count: 1, points: false }] });
const asks = (faction, min = 800, max = 2000) => ({ needs: [{ faction, scope: 'FactionReputation', name: min === 800 ? 'Member' : 'Elite', min, max }] });
const gives = (faction, amount) => ({ reputation: [{ faction, scope: 'FactionReputation', amount }] });

test('how many ask for a job, and how many open at once, are two numbers', () => {
  const jobs = [
    work('test', 'Entry test', 9000, 5, { onceOnly: true, hard: EASY }), work('a', 'A', 50000, 10, after('test')), work('b', 'B', 70000, 10, { ...after('test'), ...asks('Covalex') }), work('c', 'C', 80000, 10, { ...after('test'), illegal: true }),
    work('d', 'D', 60000, 10, { before: [...after('test').before, { ...after('gone').before[0], gone: 'Gone' }] }), work('gone', 'Gone', 1, 1, { off: true, released: false }), work('plain', 'Plain', 1000, 5),
  ];
  const { api } = helper({ jobs, data: LADDERS });
  const [row, ...others] = api.openers();
  assert.deepEqual(others, []);
  assert.equal(row.illegal, false);
  assert.deepEqual([row.uuid, row.title, row.from, row.asks, row.now, row.best, row.paid, row.own, row.systems, row.minutes, row.net, row.onceOnly, row.hard.skill], ['test', 'Entry test', 'Covalex', 2, 1, 70000, true, true, ['Stanton'], 5, 9000, true, 2]);
  assert.deepEqual([api.openers({ legalOnly: false })[0].asks, api.openers({ legalOnly: false })[0].now], [3, 2]);
  api.setDid(['test'], true);
  assert.deepEqual(api.openers(), [], 'what is done opens nothing any more');
});

test('of those that open about as much, the one at home comes first, and those that open no pay last', () => {
  const waiting = (id, n, more) => Array.from({ length: n }, (_, i) => work(`${id}${i}`, `${id} ${i}`, 5000, 10, { ...after(id), ...more }));
  const jobs = [work('far', 'Far', 100, 5, { systems: ['Pyro'] }), ...waiting('far', 11), work('slow', 'Slow', 100, 30), ...waiting('slow', 10), work('quick', 'Quick', 100, 5), ...waiting('quick', 10), work('few', 'Few', 100, 1), ...waiting('few', 9), work('trade', 'Trade', null, null), ...waiting('trade', 20, { rewardMax: null }), work('twin', 'Twin', 100, 50), ...waiting('x', 0)];
  for (const m of jobs) if (/^quick\d/.test(m.uuid)) m.before = after('quick', 'twin').before;
  const names = (o, more) => helper({ jobs, ...more }).api.openers(o).map((r) => [r.title, r.asks]);
  assert.deepEqual(names(), [['Quick', 10], ['Far', 11], ['Slow', 10], ['Few', 9], ['Trade', 20]], 'Twin opens the same as Quick, so it does not stand there again');
  assert.deepEqual(names({ system: 'Pyro' })[0], ['Far', 11]);
  assert.deepEqual(names({}, { at: CHECKMATE })[0], ['Far', 11]);
});

test('the rank that settles the most jobs, and what one tick settles, without writing it down', () => {
  const jobs = [
    work('a', 'A', 1, 1, asks('Covalex')), work('a2', 'A', 2, 1, asks('Covalex')), work('b', 'B', 1, 1, { ...asks('Covalex'), systems: ['Pyro'] }), work('c', 'C', 1, 1, asks('Red Wind')), work('d', 'D', 1, 1, { needs: [...asks('Red Wind').needs, ...asks('Covalex').needs] }),
    work('e', 'E', 1, 1, { prison: true }), work('f', 'F', 1, 1, { ...asks('Red Wind'), illegal: true }), work('g', 'G', 1, 1), ...['Covalex', 'Red Wind', 'Adagio'].map((who) => work(who, `For ${who}`, 1, 1, { ...gives(who, 100), faction: who })),
  ];
  const { api } = helper({ jobs, data: LADDERS });
  assert.deepEqual(api.unknowns(), { ladders: [{ id: 'Covalex|FactionReputation', faction: 'Covalex', label: 'Standing', jobs: 2 }, { id: 'Red Wind|FactionReputation', faction: 'Red Wind', label: 'Standing', jobs: 1 }], unread: 4, blind: 1, settles: 4 });
  assert.equal(api.unknowns({ legalOnly: false }).unread, 5);
  assert.deepEqual([api.you().ranks.all, api.you().open.ask], [false, 4], 'nothing was noted for that');
  api.setRep('Covalex|FactionReputation', 900);
  assert.deepEqual([api.unknowns().ladders.map((x) => [x.faction, x.jobs]), api.unknowns().unread], [[['Red Wind', 2]], 2]);
});

// --- Events ---

test('an event that was pressed counts for two weeks', () => {
  let time = NOW;
  const jobs = [work('a', 'Relief one', 60000, 10, { event: true, debug: 'ORS_One' }), work('a2', 'Relief one', 60000, 10, { event: true, debug: 'ORS_One_Pyro', systems: ['Pyro'] }), work('b', 'Relief two', 30000, 10, { event: true, debug: 'ORS_Two' }), work('c', 'Raid', 90000, 10, { event: true, debug: 'RoX_1' }), work('d', 'Party', 1, 1, { event: true, debug: 'Party_1' }), work('e', 'Plain', 6000, 10)];
  const { api, dir } = helper({ jobs, now: () => time });
  assert.deepEqual(api.events(), [['Orison Relief', 'ORS', 2], ['XenoThreat', 'RoX', 1], ['Another event', null, 1]].map(([name, prefix, names]) => ({ name, prefix, names, on: false, until: null })));
  assert.deepEqual(rows(api.bestJobs().rows), [['Plain', 36000]]);
  const got = api.setEvent('Orison Relief', true);
  assert.deepEqual([got[0].on, got[0].until, got[1].on], [true, NOW + 14 * DAY, false]);
  assert.deepEqual([api.mission('a').check.can, api.mission('c').check.can], ['yes', 'ask']);
  assert.deepEqual(rows(api.bestJobs().rows), [['Relief one', 360000], ['Relief two', 180000], ['Plain', 36000]]);
  time += 14 * DAY - HOUR;
  assert.equal(api.events()[0].on, true);
  time += HOUR;
  assert.deepEqual([api.events()[0].on, api.events()[0].until, api.mission('a').check.can], [false, null, 'ask']);
  api.setEvent('XenoThreat', true);
  assert.equal(api.setEvent('XenoThreat', false)[1].on, false, 'and it can be taken back');
  for (const odd of [undefined, null, 'Nothing', 5, '__proto__']) assert.equal(api.setEvent(odd, true).some((x) => x.on), false);
  assert.ok(dir);
});
