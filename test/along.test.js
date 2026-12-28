'use strict';
// Hauling jobs that go the same way as a trade run or loop: where a job goes as far as anybody knows, how well that fits, and what its boxes cost of the cargo.
const test = require('node:test');
const assert = require('node:assert/strict');
const { isErrand, createReader, seatOf, loadOf, fitOf, roomFor, alongJobs } = require('../src/data/along');
const { market, price, AT, idOf } = require('./market.cjs');
const { open, skip } = require('./page.cjs'); const { faults } = require('./faults.cjs');

const place = (name, kind, system, around) => ({ id: name, name, kind, system, around });
const PLACES = [
  place('Lorville', 'City', 'Stanton', 'Hurston'), place('Everus Harbor', 'Station', 'Stanton', 'Hurston'), place('Baijini Point', 'Station', 'Stanton', 'ArcCorp'), place('Area 18', 'City', 'Stanton', 'ArcCorp'), place('Pyro Gateway', 'Station', 'Stanton', ''),
  place('Gaslight', 'Station', 'Pyro', 'Pyro V'), place("Chawla's Beach", 'Outpost', 'Pyro', 'Pyro IV'), place('Ruin Station', 'Station', 'Pyro', 'Terminus'), place('Stanton Gateway (Pyro)', 'Station', 'Pyro', ''), place('Stanton Gateway (Nyx)', 'Station', 'Nyx', ''),
];
const P = Object.fromEntries(PLACES.map((p) => [p.name, p])); const reader = createReader(PLACES); const planetOf = (p) => p.around || null;
const haul = (o = {}) => ({ uuid: o.uuid ?? 'x', title: 'A haul', type: 'Hauling', faction: 'Covalex', debug: 'HaulCargo_AToB', description: '', systems: ['Stanton'], places: ['Stanton'], hauling: [], reputation: [], rewardMax: 50000, rewardMin: 50000, ...o });
const seat = (o, kin) => seatOf(haul(o), reader, kin);
const at = (name) => ({ place: P[name], system: P[name].system, planet: planetOf(P[name]) });
const RUN = { stops: [at('Everus Harbor'), at('Area 18')] }; const BACK = { stops: [at('Area 18'), at('Everus Harbor')] };

test('what is lost has to be found first, and raids are no errand', () => {
  assert.ok(isErrand(haul())); for (const debug of ['Hauling_RecoverItem_Pyro', 'X_BlackBox_Y', 'HH_PAF_Raid']) assert.ok(!isErrand(haul({ debug })), debug); assert.ok(!isErrand(haul({ type: 'Mercenary' })));
});
test('a briefing tells the begin from the end, by its words or by its headings', () => {
  const names = (s) => [s.from.places.map((p) => p.name), s.to.places.map((p) => p.name)];
  const a = seat({ description: 'We need goods taken from Everus Harbor to Baijini Point.' }); assert.deepEqual(names(a), [['Everus Harbor'], ['Baijini Point']]); assert.deepEqual([a.from.open, a.to.open, a.exact], [false, false, 'place']);
  const b = seat({ description: 'PICK UP LOCATIONS (ANY ORDER)\n- Freight elevator at Baijini Point\n\nDROP OFF LOCATIONS (ANY ORDER)\n- Freight elevator at Everus Harbor' }); assert.deepEqual(names(b), [['Baijini Point'], ['Everus Harbor']]);
  const c = seat({ description: 'Pick it up at Everus Harbor and bring it to ~mission(Destination).' }); assert.deepEqual(names(c)[0], ['Everus Harbor']); assert.ok(c.to.open);
  assert.deepEqual(names(seat({ description: 'Take the box to Teasa Spaceport.' })), [[], ['Lorville']]);
});
test('a name that two star systems have counts only where the job is, and no place comes out of another word', () => {
  assert.deepEqual(seat({ systems: ['Pyro'], description: 'Bring it to Stanton Gateway.' }).to.places, [P['Stanton Gateway (Pyro)']]);
  assert.equal(seat({ systems: [], description: 'Bring it to Stanton Gateway.' }).to.places.length, 0); assert.equal(seat({ description: 'Bring the Lorvilles to me.' }).exact, 'system');
});
test('the code name tells the one place or the planet, but never for a haul that stands for many', () => {
  const local = seat({ systems: ['Pyro'], debug: 'CFP_Pyro_ChawlasBeach_Local_1box_Courier' }); assert.equal(local.at, P["Chawla's Beach"]);
  const own = seat({ debug: 'HaulCargo_AToB_Stanton3_SmallGrade' }); assert.deepEqual([own.planets, own.own, own.exact], [['ArcCorp'], true, 'planet']);
  const many = { debug: 'HaulCargo_AToB_Stanton3_SmallGrade', versions: { count: 3, scuMin: 2, scuMax: 8 } }; assert.equal(seat(many).exact, 'system');
  const kin = [haul({ debug: 'HaulCargo_AToB_Stanton1_SmallGrade' }), haul({ debug: 'HaulCargo_AToB_Stanton_SmallGrade' })]; const some = seat(many, kin); assert.equal(some.exact, 'some'); assert.deepEqual([some.some.all, [...some.some.by]], [3, [['ArcCorp', 1], ['Hurston', 1]]]);
  assert.deepEqual(seat({ places: ['Hurston'] }).planets, ['Hurston']); assert.equal(seat({ systems: [], places: [] }).exact, 'nothing');
});
test('how well it fits: both ends, one end, the planet, some versions, only the star system', () => {
  const fit = (o, route = RUN, kin) => fitOf(seat(o, kin), route, planetOf); const from = (a, b) => ({ description: `Goods from ${a} to ${b}.` });
  assert.deepEqual([fit(from('Everus Harbor', 'Area 18')).level, fit(from('Everus Harbor', 'Area 18')).begin, fit(from('Everus Harbor', 'Area 18')).end], ['both', 0, 1]);
  assert.ok(fit(from('Everus Harbor', 'Area 18'), BACK).away, 'the way back'); assert.equal(fit(from('Everus Harbor', 'Area 18'), { ...BACK, round: true }).level, 'both', 'a loop comes round');
  assert.equal(fit(from('Everus Harbor', '~mission(Location)')).level, 'stop'); assert.ok(fit({ description: 'Bring it to Everus Harbor.' }).away, 'it ends where the run begins');
  assert.equal(fit(from('Everus Harbor', 'Baijini Point')).level, 'planet'); assert.equal(fit({ places: ['ArcCorp'] }).level, 'planet'); assert.ok(fit({ places: ['Crusader'] }).away);
  assert.equal(fit({}).level, 'system'); assert.ok(fit({ systems: ['Pyro'], places: ['Pyro'] }).away); assert.ok(fit({ debug: 'HaulCargo_AToB_Interstellar_Small' }).away, 'it leaves the star system');
  const some = fit({ debug: 'x', versions: { scuMin: 1, scuMax: 2 } }, RUN, [haul({ debug: 'A_Stanton1_x' })]); assert.deepEqual([some.level, some.planet, some.some], ['some', 'Hurston', { count: 1, all: 2 }]);
});
test('how much it brings: as said, worked out from its boxes, or not known', () => {
  assert.deepEqual(loadOf(haul({ versions: { scuMin: 6, scuMax: 32 } })), { min: 6, max: 32, boxes: null, most: false });
  assert.equal(loadOf(haul({ hauling: [{ name: 'Gold', min_amount: 4, max_amount: 8, unit: 'SCU' }, { name: 'Tin', max_amount: 2, unit: 'SCU' }] })).max, 10);
  assert.deepEqual(loadOf(haul({ hauling: [{ name: 'Gold', min_amount: null, max_amount: null }] })), { min: null, max: null, boxes: null, most: false });
  const boxes = loadOf(haul({ description: 'Three boxes of .25 SCU.', hauling: [{ name: 'Box', max_amount: 3 }] })); assert.deepEqual([boxes.max, boxes.boxes, boxes.most], [0.75, 3, true]);
});
test('what has to stay behind for it, and the profit that goes with it', () => {
  const run = { legs: [{ scu: 40, gain: 100 }], hold: 46 }; const load = (min, max = min) => ({ min, max, most: false }); const both = { level: 'both', begin: 0, end: 1 };
  assert.deepEqual(roomFor(load(6), both, run), { free: 0, lost: 0, up: false }); assert.deepEqual(roomFor(load(10), both, run), { free: 4, lost: 400, up: false });
  assert.deepEqual(roomFor(load(2, 10), both, { ...run, step: 8 }), { free: 8, lost: 800, up: true }, 'whole boxes of the trade goods'); assert.deepEqual(roomFor(load(null), both, run), { free: null, lost: null, up: false });
  assert.equal(roomFor(load(30), { level: 'stop', begin: 1 }, run).free, 0, 'it begins where the hold is empty again'); assert.equal(roomFor(load(30), { level: 'both', begin: 0, end: 0 }, run).free, 0, 'it never comes aboard with the goods');
  assert.equal(roomFor(load(null), { level: 'both', begin: 0, end: 0 }, run).lost, 0, 'however much it is');
  const loop = { legs: [{ scu: 46, gain: 10 }, { scu: 20, gain: 500 }], hold: 46, round: true }; assert.equal(roomFor(load(10), { level: 'both', begin: 0, end: 1 }, loop).lost, 100); assert.equal(roomFor(load(30), { level: 'system', begin: null }, loop).lost, 2000, 'the dearest flight counts'); assert.equal(roomFor(load(30), { level: 'both', begin: 1, end: 0 }, loop).lost, 2000);
});
test('the better fit first, then what is left after the lost cargo; what cannot be taken or does not fit is left out', () => {
  const route = { ...RUN, legs: [{ scu: 40, gain: 1000 }], hold: 40, step: 1 }; const boxes = (n) => [{ name: 'Gold', min_amount: n, max_amount: n, unit: 'SCU' }]; const seats = (m) => seatOf(m, reader);
  const jobs = [
    haul({ uuid: 'far', title: 'Somewhere', rewardMax: 900000 }), haul({ uuid: 'best', title: 'On the way', description: 'From Everus Harbor to Area 18.', hauling: boxes(10) }), haul({ uuid: 'dear', title: 'Dear', description: 'From Everus Harbor to Area 18.', hauling: boxes(30), rewardMax: 60000 }),
    haul({ uuid: 'dark', title: 'Dark', description: 'From Everus Harbor to Area 18.', rewardMax: 70000 }), haul({ uuid: 'shut', title: 'Shut' }), haul({ uuid: 'big', title: 'Big', hauling: boxes(100) }), haul({ uuid: 'bad', title: 'Bad', illegal: true }), haul({ uuid: 'gone', title: 'Gone', places: ['Crusader'] }), haul({ uuid: 'once', title: 'Once', onceOnly: true }),
  ];
  const ask = (more) => alongJobs(jobs, route, { seat: seats, planetOf, look: (m) => ({ can: m.uuid === 'shut' ? 'no' : 'yes' }), legalOnly: true, isDone: (id) => id === 'once', ...more });
  const { rows, counts } = ask(); assert.deepEqual(rows.map((r) => [r.m.uuid, r.adds]), [['best', 40000], ['dear', 30000], ['dark', null], ['far', null]], 'no number where nobody knows how much it brings'); assert.deepEqual(counts, { away: 1, shut: 2, big: 1, illegal: 1 });
  assert.deepEqual(ask({ loaded: true }).rows.map((r) => r.m.uuid), ['dark', 'far'], 'what is aboard already is paid for'); assert.ok(ask({ legalOnly: false }).rows.some((r) => r.m.uuid === 'bad')); assert.equal(ask({ ship: () => ({ why: 'needs a ship' }) }).rows.length, 0);
});
test('versions of one name are one row, and the one in the middle stands for them', () => {
  const route = { ...RUN, legs: [{ scu: 1, gain: 1 }], hold: 40 }; const jobs = [10000, 20000, 90000].map((rewardMax, i) => haul({ uuid: `v${i}`, rewardMax, hauling: [{ name: 'Gold', min_amount: 1, max_amount: 1, unit: 'SCU' }] }));
  const { rows } = alongJobs(jobs, route, { seat: (m) => seatOf(m, reader), planetOf, look: () => ({ can: 'yes' }) }); assert.equal(rows.length, 1); assert.deepEqual([rows[0].net, rows[0].like, rows[0].versions], [20000, 3, 3]);
});

const JOB = (o) => haul({ released: true, giver: 'Covalex', currency: 'UEC', url: '', ...o });
const small = (jobs, o) => market({ prices: [price('Gold', 'arc', { buy: 100, stock: 500 }), price('Gold', 'hur', { sell: 300, room: 500 })], more: { wikiMissions: jobs }, ...o }).api;
const KEY = `commodity|gold:${idOf.arc}:${idOf.hur}`;
test('the service puts the jobs at a run, with the cargo of the ship that is flown', () => {
  const api = small([JOB({ uuid: 'a', title: 'Gold to go', description: 'From ARC-L1 Wide Forest Station to HUR-L1 Green Glade Station.', hauling: [{ name: 'Iron', min_amount: 8, max_amount: 8, unit: 'SCU' }] }), JOB({ uuid: 'b', title: 'Back', description: 'From HUR-L1 Green Glade Station to ARC-L1 Wide Forest Station.' })]);
  const { run } = api.run(KEY, {}); assert.equal(run.scu, 40); const got = api.alongRun(KEY, {}); assert.deepEqual(got.rows.map((r) => r.uuid), ['a']); const [r] = got.rows; assert.deepEqual([r.level, r.begin, r.end, r.free, r.lost, r.adds], ['both', 'ARC-L1', 'HUR-L1', 8, 1600, 48400]); assert.equal(got.counts.away, 1);
  assert.equal(api.alongRun(KEY, { amount: 32 }).rows[0].free, 0); assert.deepEqual(small([]).alongRun(KEY, {}).rows, []); assert.deepEqual(api.alongRun('commodity|gold:1:2', {}).rows, []); assert.equal(small([], { ship: null }).alongRun(KEY, {}).rows.length, 0);
});

const NUMBERS = 'commodity|processed food:12:1'; const run = (more = {}) => ['sell', { tab: 'runs', run: NUMBERS, ...more }]; const LOOP = '523-450-443';
const FORMS = ['wide', 'tall', 'narrow'];
test('the pages of a run and of a loop name the jobs, each leads to its own page and to the full list', { skip }, async () => {
  for (const address of [run(), ['sell', { tab: 'loops', loop: LOOP }]]) for (const form of FORMS) {
    if (form === 'narrow') { const page = await open(address, { game: 'playing', form }); assert.deepEqual(faults(page), []); await page.press(`${page.data.along.got.rows.length} jobs this way`); assert.ok(page.went.along); continue; } // one line, else the page would fold it away
    const page = await open(address, { game: 'playing', form }); assert.match(page.text, /Jobs that go the same way/, form); assert.deepEqual(faults(page), []); const { rows } = page.data.along.got; const shown = rows.filter((r) => page.text.includes(r.title)); assert.ok(shown.length > 0);
    await page.press(shown[0].title); assert.equal(page.went.screen, 'jobs'); assert.equal(page.went.id, rows.find((r) => r.title === shown[0].title).uuid);
    const again = await open(address, { game: 'playing', form }); await again.press(`All ${rows.length} jobs`); assert.ok(again.went.along); assert.equal(again.went.run ?? again.went.loop, address[1].run ?? address[1].loop);
  }
});
test('the full list holds every job with its numbers, and no word promises a place nobody knows', { skip }, async () => {
  for (const form of FORMS) {
    const page = await open(run({ along: 1 }), { game: 'playing', form }); const { rows, counts } = page.data.got; assert.deepEqual(faults(page), []); assert.equal(page.big.match(/^\d+/)[0], String(rows.length)); assert.ok(rows.length > 5 && counts.away > 0);
    for (const r of rows.filter((x) => x.level === 'system')) assert.ok(!r.begin && !r.end && !r.planet); assert.match(page.text, /The game shows the exact places when you accept a job/); await page.press(rows[0].title); assert.equal(page.went.id, rows[0].uuid);
  }
});
test('without such a job the pages say nothing of it', { skip }, async () => {
  const none = { hold: 46, system: ['Stanton'], stops: ['A', 'B'], counts: { away: 3, shut: 0, big: 0, illegal: 0 }, tracked: null, rows: [] };
  const page = await open(run(), { answers: { alongRun: () => none } }); assert.doesNotMatch(page.text, /Jobs that go the same way/); const list = await open(run({ along: 1 }), { answers: { alongRun: () => none } }); assert.match(list.big, /No job goes this way/); assert.deepEqual(faults(list), []);
});
test('the job the game tracks stands there when its next step is at a stop of the way', { skip }, async () => {
  const page = await open(run(), { game: 'playing' }); const { got } = page.data; const told = { ...page.data.along.got, tracked: { title: 'Senior Rank', id: null, verb: 'Deliver', left: 4, unit: 'SCU', what: 'Tin', place: got.to.short, stop: 1 } };
  const again = await open(run(), { answers: { alongRun: () => told } }); assert.ok(again.text.includes(`Your job \u201cSenior Rank\u201d also leads to ${got.to.short}.`), again.text);
});
