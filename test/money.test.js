'use strict';
// The best money now: how an hour of every kind of work is set side by side, what fits into the time there is, when the player's own rounds count, and what the page makes of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/data/money');
const { open, skip, DATA } = require('./page.cjs');
const { faults } = require('./faults.cjs');
const MIN = 60000;

const row = (kind, hour, minutes, more = {}) => ({ id: `${kind} ${hour}`, kind, hour: { low: hour, high: hour }, minutes, start: 0, need: 0, rent: null, can: 'yes', sure: 'prices', once: false, works: [], ...more });
const act = (key, got, minutes, more = {}) => ({ key, work: key, got, paid: got ? 1 : 0, played: minutes * MIN, before: 0, idle: 0, ...more });
const session = (...acts) => ({ began: 1, ended: 2, played: 0, acts });

test('only whole rounds count, and the flight to the start goes off first', () => {
  assert.deepEqual(M.inTime(row('loop', 240000, 25), 60), { rounds: 2, total: 200000 }); assert.deepEqual(M.inTime(row('loop', 240000, 25, { start: 11 }), 60), { rounds: 1, total: 100000 });
  assert.equal(M.inTime(row('loop', 240000, 25, { start: 6 }), 30), null); assert.deepEqual(M.inTime(row('loop', 240000, 25, { start: null }), 30), { rounds: 1, total: 100000 }, 'nobody knows the way there: it is said, not guessed');
});
test('what comes only once counts once, the rent of the day goes off once, and what may pay less counts with the least', () => {
  assert.deepEqual(M.inTime(row('job', 240000, 15, { once: true }), 240), { rounds: 1, total: 60000 }); assert.deepEqual(M.inTime(row('mining', 240000, 60, { rent: { price: 40000 } }), 120), { rounds: 2, total: 440000 });
  assert.equal(M.inTime(row('way', 0, 60, { hour: { low: 60000, high: 900000 } }), 60).total, 60000);
});
test('one row for each kind of work, the best of its kind for that time, the most money first', () => {
  const all = [row('loop', 200000, 50), row('loop', 150000, 20), row('mining', 160000, 28), row('job', 100000, 15)]; const names = (minutes) => M.sideBySide(all, { minutes }).rows.map((r) => r.id);
  assert.deepEqual(names(30), ['mining 160000', 'loop 150000', 'job 100000']); assert.deepEqual(names(240), ['loop 200000', 'mining 160000', 'job 100000']);
  assert.deepEqual(M.sideBySide([row('loop', 200000, 50), row('job', 1000, 20)], { minutes: 30 }).long.map((r) => r.kind), ['loop'], 'what takes too long is named');
});
test('what they cannot do stays away until they ask for all, and never leads', () => {
  const all = [row('mining', 900000, 30, { can: 'no', lacks: 'a MOLE' }), row('mining', 90000, 30), row('job', 50000, 30), row('salvage', 5000, 30, { can: 'no' })];
  assert.deepEqual(M.sideBySide(all, { minutes: 60 }).rows.map((r) => r.id), ['mining 90000', 'job 50000']);
  const whole = M.sideBySide(all, { minutes: 60, all: true }); assert.deepEqual(whole.rows.map((r) => r.id), ['mining 900000', 'mining 90000', 'job 50000', 'salvage 5000']); assert.equal(whole.top.id, 'mining 90000');
  assert.equal(M.sideBySide([row('mining', 10000, 30, { rent: { price: 40000 } })], { minutes: 60 }).rows.length, 0, 'the rent eats it up');
});
test('what may be closed to them does not lead either', () => assert.equal(M.sideBySide([row('job', 900000, 30, { can: 'ask' }), row('loop', 50000, 30)], { minutes: 60 }).top.kind, 'loop'));
test('without a figure there is no row', () => assert.deepEqual(M.sideBySide([row('way', 0, 30, { hour: null }), row('way', 5, null)], { minutes: 60, all: true }).rows, []));

test('own rounds count from half an hour on, over all sessions, and what is not paid yet does not make them look worse', () => {
  const rates = M.ratesOf([session(act('run', 50000, 20)), session(act('run', 100000, 40, { idle: 30 * MIN }), act('dig|mining', 90000, 25))]);
  assert.deepEqual(M.rateOf(rates, ['run']), { perHour: 300000, minutes: 30, paid: 2 }); assert.equal(M.rateOf(rates, ['dig|mining']), null, 'a lucky 25 minutes say little'); assert.equal(M.rateOf(rates, ['dig|salvage']), null);
  assert.equal(M.rateOf(M.ratesOf([session(act('run', 0, 90))]), ['run']), null); assert.equal(M.rateOf(M.ratesOf([session(act('run', -500, 90, { paid: 1 }))]), ['run']), null);
});
test('jobs of one kind count together, whoever gives them', () => {
  const rates = M.ratesOf([session(act('job|Hauling|Covalex', 30000, 20), act('job|Hauling|Ling Family Hauling', 30000, 20), act('job|Delivery|x', 1, 90))]); assert.deepEqual(M.rateOf(rates, ['job|Hauling|']), { perHour: 90000, minutes: 40, paid: 2 });
});
test('their own rate stands in place of the estimate, and the estimate beside it', () => {
  const rates = M.ratesOf([session(act('run', 60000, 60))]); const [mine, other] = M.withOwn([row('loop', 200000, 20, { works: ['run'] }), row('job', 100000, 20, { works: ['job|Hauling|'] })], rates);
  assert.deepEqual([mine.hour, mine.reckoned, mine.sure, mine.own.minutes], [{ low: 60000, high: 60000 }, { low: 200000, high: 200000 }, 'own', 60]); assert.equal(other.sure, 'prices'); assert.equal(other.reckoned, undefined);
});

// --- With the real lists ---
const MONEY = 'jobs?tab=money';
test('every figure is the one of its own page, and never more work than fits', { skip }, async () => {
  const { api } = await open(['home', {}], { game: 'playing' });
  for (const minutes of [30, 60, 120, 240]) for (const all of [false, true]) {
    const d = api.bestMoney({ minutes, all }); assert.equal(d.minutes, minutes); assert.ok(d.rows.length > 5); assert.deepEqual(d.rows.map((r) => r.total), d.rows.map((r) => r.total).sort((a, b) => b - a));
    for (const r of d.rows) { assert.ok(r.hour.low > 0 && r.total > 0 && r.round > 0, r.id); assert.ok((r.used ?? (r.start ?? 0) + r.rounds * r.round) <= minutes + 1e-6, `${r.id} does not fit into ${minutes}`); assert.ok(all || r.can !== 'no', r.id); }
    if (!all) assert.equal(new Set(d.rows.map((r) => r.kind)).size, d.rows.length, 'one row for each kind'); assert.notEqual(d.top.can, 'no');
  }
  const { rows } = api.bestMoney({}); const of = (kind) => rows.find((r) => r.kind === kind); const loop = api.loop(of('loop').begin.loop).loop; assert.deepEqual([of('loop').hour.low, of('loop').need], [loop.perHour, loop.need]);
  for (const what of ['mining', 'salvage']) { const r = of(what); const { row: own } = api.dig(r.begin.id); assert.equal(r.hour.low, own.perHour); if (!r.ship.mine) assert.equal(r.rent.price, api.ship(r.ship.id).rentPick.price); }
  const job = api.bestJobs({}).rows.find((j) => j.uuid === of('job').begin.id); assert.ok(job && of('job').chain > 1 && of('job').hour.low <= Math.max(...api.bestJobs({}).rows.map((j) => j.perHour))); for (const r of rows.filter((x) => x.way)) assert.deepEqual(r.hour, api.coachWays({}).rows.find((w) => w.id === r.way).hour);
});
test('one trade run over and over counts the way back, both landings and both fees', { skip }, async () => {
  const { api } = await open(['home', {}], { game: 'playing' }); const r = api.bestMoney({}).rows.find((x) => x.kind === 'run'); const run = api.allRuns({}).rows.find((x) => x.key === r.begin.id); assert.ok(r.hour.low < run.perHour / 2, 'less than half of what one way alone looks like'); assert.equal(r.profit.low, run.profit - 2 * run.loading.fee);
});
test('the page: a row for each kind, the time one has, and the best one starts with one press', { skip }, async () => {
  const page = await open(MONEY, { game: 'playing' }); assert.match(page.big, /~[\d,]+ aUEC an hour/); const { rows, top } = await page.api.bestMoney({}); assert.equal(page.table.length, rows.length);
  for (const r of rows.filter((x) => x.rent)) assert.ok(page.text.includes(`Rent a ${r.ship.name} at ${r.rent.shop.split(' - ')[0]}`), r.ship.name);
  await page.press('30 min'); assert.equal(page.went.time, 30); await page.settled(); assert.match(page.text, /In 30 min/); await page.press("Also what I can't do yet"); assert.equal(page.went.show, 'all');
  const again = await open(MONEY, { game: 'playing' }); await again.press('Start the best one'); assert.deepEqual([again.calls('follow').at(-1)[0].kind, again.calls('follow').at(-1)[0].id], [top.begin.kind, top.begin.id]);
});
test('who told nothing is asked, and nothing is sold to them as sure', { skip }, async () => {
  const page = await open(MONEY, { who: 'new' }); assert.match(page.text, /Which ship do you fly/); assert.doesNotMatch(page.text, /Trade loop|MOTH|Reclaimer/); assert.match(page.text, /Check first: your money/);
});
test('without prices, without the game and in every width nothing is wrong with it', { skip }, async () => {
  for (const form of ['wide', 'tall', 'narrow']) for (const more of [{}, { game: 'playing' }, { who: 'new' }, { lists: 'down' }, { lists: 'coming', who: 'new' }]) for (const at of [MONEY, `${MONEY}&time=30&show=all`]) { const page = await open(at, { form, ...more }); if (page.root) assert.deepEqual(faults(page), [], `${form} ${JSON.stringify(more)} ${at}`); }
});
test('their own rounds of the last sessions stand in for the estimate, here and where ships are held against each other', { skip }, async () => {
  const fs = require('node:fs'); const path = require('node:path'); const { stage } = require('./ui/stage.cjs'); const dir = require('./ui/room.cjs')(); const first = await stage({ data: DATA, dir }); const now = first.now(); const reckoned = first.api.bestMoney({}).rows.find((r) => r.kind === 'loop').hour.low; first.close();
  const file = path.join(dir, 'book.json'); const book = JSON.parse(fs.readFileSync(file, 'utf8')); book.sessions = [{ began: now - 300 * MIN, ended: now - 100 * MIN, played: 200 * MIN, money: 1, spent: 0, cargo: [], acts: [act('run', 200000, 120)] }]; fs.writeFileSync(file, JSON.stringify(book));
  const { api } = require('../src/service').createService({ dir, now: () => now, net: { refresh: async () => [] } }); const loop = api.bestMoney({}).rows.find((r) => r.kind === 'loop'); assert.deepEqual([loop.hour.low, loop.sure, loop.own.minutes], [100000, 'own', 120]); assert.ok(loop.reckoned.low > 100000 && reckoned > 100000);
  const d = await api.paysOff({}); assert.deepEqual([d.now.perHour, d.now.by], [100000, 'own']); const hull = d.rows.find((r) => r.way.kind === 'loop'); assert.ok(hull.way.perHour < 0.6 * api.loops({ shipId: hull.id }).rows[0].perHour, 'as slow as with the ship they have');
});

test('an evening of jobs is one job after the other, each once, with a few minutes in between', () => {
  const { chain, sideBySide, GAP } = require('../src/data/money'); const job = (name, pay, minutes, more = {}) => ({ id: name, kind: 'job', name, hour: { low: (pay * 60) / minutes, high: (pay * 60) / minutes }, minutes, start: 0, can: 'yes', once: false, sure: 'files', works: [], ...more });
  const [short, long, slow] = [job('short', 45000, 9), job('long', 90000, 30), job('slow', 10000, 60)];
  const one = chain([slow, long, short], 60); assert.deepEqual([one.name, one.chain, one.total, one.sure], ['short', 2, 135000, 'guess']); assert.equal(Math.round(one.hour.low), Math.round((135000 * 60) / (39 + 2 * GAP)));
  assert.equal(chain([short], 240).total, 45000, 'the same job is not counted again'); assert.equal(chain([slow], 30), null); assert.equal(chain([], 60), null);
  assert.deepEqual(sideBySide([short, long, slow, job('shut', 900000, 5, { can: 'no' })], { minutes: 60 }).rows.map((r) => [r.name, r.total]), [['short', 135000]]);
});
