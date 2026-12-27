'use strict';
// What a session of play brought: how long it is, what belongs to which work, and what is kept of it. The test says what comes over the line.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { createBook } = require('../src/data/book');
const S = require('../src/data/sessions');
const { world, mission } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const temp = require('./temp.cjs');

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const HAUL = '2598694a-6283-4800-bd13-a921dba84526';
const RUN = 'commodity|agricium:75:12';
const AMOUNTS = { 'commodity|agricium': 30 };
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from(text), open: async (sealed) => ({ text: sealed.toString(), stale: false }) };
const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const PLACE = { hurston: at('Stanton', 'Hurston'), area18: at('Stanton', 'ArcCorp', 'Area18') };
const job = (title = 'Small haul', more = {}) => ({ revision: 7, details: { id: HAUL, title, from: 'Covalex', step: null, done: 0, total: 2, endsAt: null, ...more } });

async function setup(t, { book, dir = temp(), clock = { now: NOW }, settings = {} } = {}) {
  const data = world();
  data.wikiMissions.push(mission(HAUL, 'Small haul', { giver: 'Covalex', faction: 'Covalex', type: 'Hauling', rewardMax: 50000 }));
  const cache = createStore(path.join(dir, 'cache'));
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  if (book) fs.writeFileSync(path.join(dir, 'book.json'), typeof book === 'string' ? book : JSON.stringify(book));
  const line = { state: 'off' };
  const say = (state) => { if (state !== line.state) { line.state = state; line.given.onState(state); } };
  const dial = (given) => { line.given = given; return { start: () => say('calling'), retry() {}, hurry() {}, stop: () => say('off'), state: () => line.state }; };
  const s = createService({ dir, now: () => clock.now, net: {}, lock: LOCK, dial });
  t.after(() => s.game.stop());
  let news = 0;
  s.on('book', () => { news++; });
  await s.api.gameKey('made-up comet lantern');
  s.api.setSettings({ game: true, shipId: 'u-cutlass', scu: 46, ...settings });
  await s.game.start();
  say('open');
  let sequence = 0;
  function frame({ place = PLACE.area18, state = 'playing', landed = true, ...actor } = {}) {
    line.given.onFrame({
      header: { sequence: ++sequence, time: clock.now }, game: { state, mode: 'SC_Default' },
      actor: { named: true, motion: 'seat', role: 'pilot', money: 100000, crime: 0, food: 0.8, water: 0.8, place, job: null, ...actor },
      vehicle: { name: 'Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed, fuel: 0.9, jumpFuel: 0.9, travel: null }, events: [],
    });
  }
  /** Six seconds are enough for an amount to be believed. */
  function play(what, ms = 6 * SEC) { for (let i = 0; i < ms; i += 500) { clock.now += 500; frame(what); } }
  /** So many minutes, with a frame every ten seconds. */
  function stay(minutes, what) { for (let i = 0; i < minutes * 6; i++) { clock.now += 10 * SEC; frame(what); } }
  const over = () => { say('calling'); clock.now += 2 * MIN; };
  return { dir, s, clock, frame, play, stay, say, over, wait: (ms) => { clock.now += ms; }, rows: () => s.api.sessions().rows, last: () => s.api.sessions().last, saved: () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')).sessions, news: () => news };
}
const acts = (x) => x.acts.map((a) => [a.work, a.got]);

// --- How long it is ---
test('a session goes from the first amount until the game is silent, and is told when it is over', async (t) => {
  const { s, play, stay, over, rows, last, clock } = await setup(t);
  assert.deepEqual(s.api.sessions(), { last: null, rows: [], soon: null });
  play(); stay(30);
  assert.deepEqual(rows(), [], 'it still runs');
  stay(10, { money: 90000 });
  assert.equal(last(), null);
  const ended = clock.now;
  over();
  assert.equal(rows().length, 1);
  const [x] = rows();
  assert.deepEqual([x.ended, x.earned, x.spent, x.cargo, x.best, Math.round(x.played / MIN)], [ended, 0, 10000, 0, null, 40]);
  assert.deepEqual(last(), x);
});
test('a short cut, a crash or a start of the helper anew is the same session, and the time in between is no play', async (t) => {
  const { dir, clock, play, stay, say, over, wait, rows, s } = await setup(t);
  play(); stay(20); say('calling'); wait(8 * MIN); say('open');
  play({ money: 130000 }); stay(10, { money: 130000 }); play({ state: 'menu' }); wait(5 * MIN); stay(10, { money: 130000 });
  over();
  assert.deepEqual([rows().length, Math.round(rows()[0].played / MIN), rows()[0].earned], [1, 40, 30000]);
  s.game.stop();
  const next = await setup(t, { dir, clock });
  next.play({ money: 130000 }); next.stay(20, { money: 130000 }); next.over();
  assert.deepEqual([next.rows().length, Math.round(next.rows()[0].played / MIN)], [1, 60]);
});
test('after ten minutes, or with a clock that was put back, it is a new one, and what changed in between belongs to none', async (t) => {
  const { clock, play, stay, over, wait, say, rows } = await setup(t);
  play(); stay(10); over(); wait(10 * MIN); say('open');
  play({ money: 700000 }); stay(10, { money: 700000 }); over();
  assert.deepEqual(rows().map((x) => [x.earned, x.spent]), [[0, 0], [0, 0]]);
  say('open'); clock.now -= 3 * HOUR; play({ money: 5000 }); stay(10, { money: 5000 }); over();
  assert.equal(rows().length, 3);
});
test('a few minutes in which no money moved are not worth a word', async (t) => {
  const { play, stay, over, rows, last } = await setup(t);
  play(); stay(3); over();
  assert.deepEqual([rows(), last()], [[], null]);
});
test('an amount that is still on its way looks like 0, and what comes after it was not earned', async (t) => {
  const { play, stay, over, rows } = await setup(t);
  play({ money: 0 }, 40 * SEC); play({ money: 300000 }); stay(10, { money: 300000 }); play({ money: 320000 }); over();
  assert.deepEqual([rows()[0].earned, rows()[0].spent], [20000, 0]);
});
test('time is written down now and then, but nobody is told of it', async (t) => {
  const { play, stay, saved, news } = await setup(t);
  play(); stay(1); const was = [news(), saved()[0].played];
  stay(12);
  assert.equal(news(), was[0]);
  assert.ok(saved()[0].played >= was[1] + 9 * MIN);
});

// --- What belongs to which work ---
test('money that comes as a tracked job ends was its pay, sooner or later', async (t) => {
  const { play, stay, over, rows } = await setup(t);
  play({ job: job() }); stay(20, { job: job() });
  play({ money: 100000 }, 10 * SEC); play({ money: 150000 }); // first the job is gone, then the money comes
  stay(10, { money: 150000, job: job() }); play({ money: 200000, job: job() }); play({ money: 200000 }); // and the other way round
  over();
  const [x] = rows();
  assert.deepEqual(acts(x), [['Hauling for Covalex', 100000]]);
  assert.deepEqual([x.earned, x.best.work, x.best.of], [100000, 'Hauling for Covalex', 1]);
  assert.ok(x.best.perHour > 180000 && x.best.perHour < 210000, String(x.best.perHour));
});
test('money that comes while a job goes on, long after it, or that is far from its pay is something else', async (t) => {
  const { play, stay, over, rows } = await setup(t);
  play({ job: job() }); play({ job: job(), money: 150000 }); stay(5, { job: job(), money: 150000 }); // it goes on
  play({ money: 150000 }); play({ money: 153000 }); // 3,000 are not the pay of a job for 50,000
  stay(3, { money: 153000 }); play({ money: 203000 }); // three minutes later
  over();
  assert.deepEqual(acts(rows()[0]).filter(([, got]) => got), [['other', 103000]]);
  assert.equal(rows()[0].best, null, 'nobody knows how long that took');
});
test('a job that is missing for a moment, or a cut of the line, is no end of it', async (t) => {
  const { play, over, say, rows } = await setup(t);
  play({ job: job() }); play({}, SEC); play({ job: job(), money: 150000 }); say('calling'); say('open'); play({ money: 150000 });
  over();
  assert.deepEqual(acts(rows()[0]), [['other', 50000]]);
});
test('a followed way to earn gets what no job has paid', async (t) => {
  const { s, play, stay, over, rows } = await setup(t);
  const [way] = s.api.coachWays().rows;
  s.api.follow({ kind: 'earn', id: way.id });
  play(); stay(30); play({ money: 160000 }); over();
  assert.deepEqual(acts(rows()[0]), [[way.name, 60000]]);
  assert.ok(Math.abs(rows()[0].best.perHour - 120000) <= 10000, String(rows()[0].best.perHour));
});

// --- Cargo, and what is spent ---
test('cargo is no loss until it is sold, then only what is left over was earned', async (t) => {
  const { s, play, stay, over, rows, say } = await setup(t, { settings: { budget: 400000 } });
  const [there, here] = [{ place: PLACE.hurston }, { place: PLACE.area18 }];
  play({ ...there, money: 400000 }); s.api.follow({ kind: 'run', id: RUN, amounts: AMOUNTS }); play({ ...there, money: 400000 });
  play({ ...there, money: 160000 }); play({ ...there, money: 158000 }); // the cargo, then what the loading costs
  stay(15, { ...there, money: 158000 }); over();
  assert.deepEqual([rows()[0].earned, rows()[0].spent, rows()[0].cargo], [0, 2000, 240000]);
  say('open'); const sell = PLACE[Object.keys(PLACE).find((k) => k !== 'hurston')];
  stay(5, { ...here, money: 158000 }); play({ place: sell, money: 443000 }); over();
  const [x] = rows();
  assert.deepEqual([acts(x), x.spent, x.cargo], [[['Trade runs', 45000]], 2000, 0]);
  assert.equal(x.best.work, 'Trade runs');
});
test('cargo that is still in the hold when the game closes is sold in the next session, for what it brought', async (t) => {
  const { s, play, stay, over, rows, say, wait } = await setup(t, { settings: { budget: 400000 } });
  const there = { place: PLACE.hurston };
  play({ ...there, money: 400000 }); s.api.follow({ kind: 'run', id: RUN, amounts: AMOUNTS }); play({ ...there, money: 400000 }); play({ ...there, money: 160000 }); stay(12, { ...there, money: 160000 });
  over(); wait(12 * HOUR); say('open');
  play({ money: 160000 }); play({ money: 445000 }); over();
  const [x, was] = rows();
  assert.deepEqual([acts(x), x.cargo, was.cargo, was.earned], [[['Trade runs', 45000]], 0, 240000, 0]);
  assert.ok(x.best.perHour < 45000 * 6, 'the time of yesterday counts, so it was no lucky minute');
});
test('half of the cargo sold is half of its cost, and what is dropped lies in the hold, but what is ticked off does not', async (t) => {
  const start = async () => { const x = await setup(t, { settings: { budget: 400000 } }); const there = { place: PLACE.hurston }; x.play({ ...there, money: 400000 }); x.s.api.follow({ kind: 'run', id: RUN, amounts: AMOUNTS }); x.play({ ...there, money: 400000 }); x.play({ ...there, money: 160000 }); x.play({ money: 302500 }); return x; };
  const one = await start(); one.s.api.unfollow(); one.stay(3, { money: 302500 }); one.over();
  assert.deepEqual([acts(one.rows()[0]), one.rows()[0].cargo], [[['Trade runs', 22500]], 120000]);
  const two = await start(); while (two.s.api.followed()?.kind === 'run') two.s.api.stepDone(); two.stay(3, { money: 302500 }); two.over();
  assert.deepEqual([acts(two.rows()[0]), two.rows()[0].cargo], [[['Trade runs', -97500]], 0]);
});
test('a ship, gear and fuel are spent, and take nothing off what the work brought', async (t) => {
  const { play, over, rows } = await setup(t);
  play({ job: job() }); play({ money: 150000 }); play({ money: 30000 }); over();
  assert.deepEqual([acts(rows()[0]), rows()[0].earned, rows()[0].spent], [[['Hauling for Covalex', 50000]], 50000, 120000]);
});

// --- An hour of it ---
test('an hour of it is told only for work that ran ten minutes, and the best only of several', () => {
  const s = S.begin(NOW, 0);
  const [haul, run] = [S.workOf('Hauling', 'Covalex'), S.RUNS];
  for (let i = 1; i <= 9; i++) S.pass(s, NOW + i * MIN, [haul]);
  S.pay(s, haul, 50000);
  assert.equal(S.sumUp(s).best, null, 'nine minutes');
  S.pass(s, NOW + 10 * MIN, [haul]);
  assert.deepEqual(S.sumUp(s).best, { work: 'Hauling for Covalex', perHour: 300000, of: 1 });
  for (let i = 11; i <= 40; i++) S.pass(s, NOW + i * MIN, [run]);
  S.pay(s, run, 200000);
  assert.deepEqual(S.sumUp(s).best, { work: 'Trade runs', perHour: 400000, of: 2 });
  S.pay(s, S.workOf('Bounty Hunter', 'Bounty Hunters Guild'), 9e6);
  assert.deepEqual(S.sumUp(s).best.work, 'Trade runs', 'one lucky minute is not compared');
  assert.equal(S.sumUp(s).earned, 9250000);
});
test('what a job is called', () => {
  assert.deepEqual([['Hauling', 'Covalex'], ['Bounty Hunter', 'Bounty Hunters Guild'], ['Other', 'Shubin'], ['Mercenary', null], [null, null], ['Delivery', 'Notice board on Nyx I']].map((x) => S.workOf(...x).work),
    ['Hauling for Covalex', 'Bounties for the Bounty Hunters Guild', 'Jobs for Shubin', 'Mercenary jobs', 'Jobs', 'Deliveries from the notice board on Nyx I']);
});

// --- What is kept ---
const one = (i, more) => ({ ...S.begin(NOW - (60 - i) * HOUR, 1000), played: 30 * MIN, ended: NOW - (60 - i) * HOUR + 30 * MIN, acts: [{ key: 'run', work: 'Trade runs', got: i, paid: 1, played: 30 * MIN, before: 0, idle: 0 }], ...more });
test('the last thirty are kept', () => {
  const file = path.join(temp(), 'book.json');
  const book = createBook(file, { now: () => NOW });
  for (let i = 0; i < 40; i++) book.setSession(one(i));
  assert.deepEqual([book.get().sessions.length, book.get().sessions[0].acts[0].got], [30, 10]);
  book.setSession(one(39, { spent: 5 }));
  assert.deepEqual([book.get().sessions.length, book.get().sessions.at(-1).spent], [30, 5], 'the same one is written anew');
  assert.ok(fs.statSync(file).size < 40000);
});
test('an old notebook has none, and what is damaged is left out while the rest stays', async (t) => {
  assert.deepEqual((await setup(t, { book: { notes: 'Mine', coach: {} } })).s.api.sessions().rows, []);
  for (const sessions of ['no', null, 7, {}]) assert.deepEqual((await setup(t, { book: { notes: 'Mine', sessions } })).rows(), []);
  const { rows, s } = await setup(t, { book: { notes: 'Mine', sessions: [null, 'x', {}, { ...one(1), played: 'long' }, { ...one(2), acts: null }, { ...one(3), acts: [null, ...one(3).acts, { key: 1 }] }, { ...one(4), began: -1 }, one(5)] } });
  assert.deepEqual(rows().map((x) => x.earned), [5, 3]);
  assert.equal(s.api.notes?.() ?? 'Mine', 'Mine');
});
test('what is put away stays away, and comes back when the session goes on', async (t) => {
  const { s, play, stay, over, say, last } = await setup(t);
  play(); stay(20); over();
  s.api.setSessionAway(last().began);
  assert.deepEqual([last(), s.api.sessions().rows.length], [null, 1]);
  say('open'); play(); stay(5); over();
  assert.ok(last());
});
test('Home has the last one for three days and not while they play', async (t) => {
  const { s, clock, play, stay, over, say, last, wait } = await setup(t);
  play(); stay(20); say('calling');
  assert.deepEqual([last(), s.api.sessions().rows.length], [null, 1], 'that may be a cut of a few seconds');
  assert.equal(s.api.sessions().soon, clock.now + MIN);
  over(); const { began } = last(); say('open'); wait(HOUR); play(); assert.equal(last(), null);
  over(); assert.equal(last().began, began, 'a few seconds in the game are no session');
  wait(3 * 24 * HOUR); assert.equal(last(), null);
});
test('they go with the rest that the game told, and with the money', async (t) => {
  for (const how of [(s) => s.api.forget('told'), (s) => s.api.coachSet({ money: null })]) {
    const { s, play, stay, over, rows, saved } = await setup(t);
    play(); stay(20); over();
    assert.ok(s.api.saved().find((r) => r.kind === 'told').what.includes('sessions'));
    await how(s);
    assert.deepEqual([rows(), saved()], [[], []]);
    assert.ok(!s.api.saved().find((r) => r.kind === 'told').what.includes('sessions'));
  }
});
test('deleted while they play it does not come back, and the next amount begins a new one', async (t) => {
  const { s, play, stay, over, rows, saved, say } = await setup(t);
  play(); stay(20); s.api.coachSet({ money: null }); stay(10);
  assert.deepEqual(saved(), []);
  play({ money: 120000 }); stay(10, { money: 120000 }); over();
  assert.deepEqual([rows().length, rows()[0].earned, Math.round(rows()[0].played / MIN)], [1, 0, 10]);
});
test('a damaged copy of the notes keeps nothing of them either, wherever it was cut off, and loses nothing else', async (t) => {
  const { dir, s, saved, play, over, stay } = await setup(t);
  play({ money: 777123, job: job() }); play({ money: 827123 }); stay(6, { money: 827123 }); over();
  assert.equal(saved().length, 1);
  const file = (i) => path.join(dir, `book-damaged-${NOW - 1000 - i}.json`);
  const whole = JSON.stringify({ way: { run: RUN }, sessions: [...saved(), one(3, { cargo: [{ trade: RUN, cost: 654321, left: 654321 }] })], notes: 'Mine' }, null, 1);
  const from = whole.indexOf('"sessions"');
  const cuts = []; for (let i = from + 14; i < whole.length; i += 23) cuts.push(i);
  cuts.forEach((cut, i) => fs.writeFileSync(file(i), whole.slice(0, cut)));
  fs.writeFileSync(file(cuts.length), whole.replace('"way"', '"way" oops'));
  await s.api.forget('told');
  cuts.forEach((cut, i) => { const left = fs.readFileSync(file(i), 'utf8'); assert.doesNotMatch(left, /Covalex|Trade runs|827123|50000|654321/, `cut at ${cut}`); assert.ok(left.includes(RUN)); });
  const left = fs.readFileSync(file(cuts.length), 'utf8');
  assert.doesNotMatch(left, /Covalex|654321|777123/); assert.match(left, /"notes": "Mine"/); assert.ok(left.includes(RUN));
});
