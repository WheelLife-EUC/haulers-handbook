'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { first, taskOf, settle } = require('../src/data/first');

const NOW = Date.UTC(2026, 11, 23, 12);
const MIN = 60000;
const states = require('./gamestates.cjs')(NOW);
const spell = (text) => text.replace('Area18', 'Area 18');
const player = { ship: 'cutlass', money: 214500, crime: 0 };
const run = { id: 'commodity|elespo', profit: 306000 };
const work = { uuid: 'ling', perHour: 443000 };
const guide = { id: 'take-off', title: 'Start up and leave the hangar' };
const way = { kind: 'way', id: 'way-1', title: 'Fly to CRU-L1' };
const timer = (id, over = true) => ({ id, text: 'Refinery order', over });

/** What comes first for a player who told everything, with a run and a job for them. */
const at = (o = {}) => first({ now: NOW, game: states.off, player, spell, best: () => run, job: () => work, earn: () => ({ id: 'gems' }), ...o });
const brief = (x) => x && [x.kind, ...x.rest];
const playing = (more) => ({ ...states.playing, now: { ...states.playing.now, ...more } });
const job = states.playing.now.job;

test('a player who was knocked out is helped up, for ten minutes', () => {
  const down = (minutes) => playing({ happened: { what: 'down', at: NOW - minutes * MIN, path: 'Daymar, Crusader, Stanton', help: 'unconscious' } });
  const x = at({ game: down(2) });
  assert.deepEqual([x.kind, x.at, x.path, x.help], ['down', NOW - 2 * MIN, 'Daymar, Crusader, Stanton', 'unconscious']);
  assert.equal(at({ game: down(11) }).kind, 'job', 'by then somebody has come');
});
test('a player who died finds out how to get their things back, for an hour', () => {
  const x = at({ game: states.rough, player: { ...player, money: 950 }, best: () => null });
  assert.deepEqual([x.kind, x.help, x.path], ['dead', 'lost-things-after-dying', 'Daymar, Crusader, Stanton']);
  assert.deepEqual(x.rest, ['low', 'low', 'job', 'work']);
  const later = { ...states.rough, now: { ...states.rough.now, happened: { ...states.rough.now.happened, at: NOW - 61 * MIN } } };
  assert.equal(at({ game: later }).kind, 'low');
});
test('a CrimeStat goes before empty tanks, whoever told it', () => {
  assert.deepEqual([at({ game: playing({ crime: 2, low: states.rough.now.low }) })].map((x) => [x.kind, x.crime, x.help, ...x.rest]), [['wanted', 2, 'wanted-by-law', 'low', 'low', 'job', 'run']]);
  assert.deepEqual(brief(at({ player: { ...player, crime: 2 } })), ['wanted', 'run'], 'typed in, without the game');
  assert.equal(at({ player: { ...player, crime: 2 }, game: states.playing }).kind, 'job', 'the game says 0 now');
  assert.equal(at({ player: { ...player, crime: 2 }, game: playing({ crime: null }) }).kind, 'wanted', 'the game says nothing about it');
});
test('the lowest gauge comes first', () => {
  const x = at({ game: { ...states.rough, now: { ...states.rough.now, happened: null } } });
  assert.deepEqual([x.kind, x.what, x.share, x.help], ['low', 'jump fuel', 0.1, 'refuel-repair-restock']);
  assert.deepEqual(x.more.map((m) => m.what ?? m.kind), ['water', 'job', 'run'], 'the others with all that is known about them');
  assert.equal(at({ game: playing({ low: [{ what: 'food', share: 0.2, help: 'hungry-or-thirsty' }] }) }).kind, 'job', 'a fifth is still enough');
});
test('a tracked job that is about to run out goes before what you follow', () => {
  const x = at({ game: playing({ job: { ...job, endsAt: NOW + 9 * MIN } }), followed: way });
  assert.deepEqual(brief(x), ['hurry', 'follow', 'run'], 'and does not stand there twice');
  assert.deepEqual([x.job.left, x.job.todo.left, x.job.title], [9 * MIN, 2, 'Small cargo haul to Area 18']);
  assert.equal(at({ game: playing({ job: { ...job, endsAt: NOW - MIN } }) }).job.left, 0);
});
test('what you started yourself goes before what the guide or the game says', () => {
  const x = at({ game: states.playing, guide, followed: way });
  assert.deepEqual(brief(x), ['follow', 'guide', 'job', 'run']);
  assert.equal(x.follow, way);
});
test('what you follow is not offered a second time', () => {
  const known = playing({ job: { ...job, id: 'ling' } });
  const same = at({ game: known, followed: { kind: 'job', id: 'ling', tracked: true } });
  assert.deepEqual([brief(same), same.job.todo.left, same.job.left], [['job', 'run'], 2, 35 * MIN], 'of the job that the game tracks it says how far they are');
  assert.deepEqual(brief(at({ game: known, guide, followed: { kind: 'job', id: 'ling', tracked: true } })), ['job', 'guide', 'run'], 'they asked for it, so it goes before the guide');
  assert.deepEqual(brief(at({ game: known, followed: { kind: 'job', id: 'other' } })), ['follow', 'job', 'run']);
  assert.deepEqual(brief(at({ game: known, followed: { kind: 'run', id: 'commodity|elespo' } })), ['follow', 'job']);
});
test('the step of the guide goes before a tracked job', () => {
  const x = at({ game: states.playing, guide });
  assert.deepEqual([brief(x), x.step], [['guide', 'job', 'run'], guide]);
});
test('a tracked job goes before a run', () => {
  const x = at({ game: states.playing });
  assert.deepEqual(brief(x), ['job', 'run']);
  assert.deepEqual([x.job.todo.left, x.job.left, x.job.id], [2, 35 * MIN, null]);
  assert.deepEqual([at({ game: states.rough, away: new Set([`dead:${NOW - 4 * MIN}`, 'low:water:15', 'low:jump fuel:10']) }).job].map((j) => [j.title, j.todo, j.left]), [['A job nobody has written down', null, null]], 'and one without a step or an end is no trouble');
});
test('a timer that is over goes before a run', () => {
  const x = at({ timers: [timer('a'), timer('b', false), timer('c')] });
  assert.deepEqual([brief(x), x.timer.id], [['timer', 'timer', 'run'], 'a']);
});
test('then comes the best run, from 5,000 on', () => {
  const x = at();
  assert.deepEqual([brief(x), x.run], [['run'], run]);
  assert.equal(at({ best: () => ({ profit: 5000 }) }).kind, 'run');
  assert.equal(at({ best: () => ({ profit: 4900 }) }).kind, 'work');
});
test('then the best job, then a way to earn', () => {
  assert.deepEqual([at({ best: () => null })].map((x) => [x.kind, x.work]), [['work', work]]);
  assert.deepEqual([at({ best: () => null, job: () => null })].map((x) => [x.kind, x.way.id]), [['earn', 'gems']]);
  assert.equal(at({ best: () => null, job: () => null, earn: () => null }), null);
});
test('somebody nobody knows is asked for the ship, then for the money', () => {
  const ask = (more) => { const x = at({ player: { ship: null, money: null, crime: null, ...more } }); return [x.kind, x.ask]; };
  assert.deepEqual([ask(), ask({ money: 100 }), ask({ ship: 'cutlass' }), ask({ ship: 'cutlass', money: 0 })[0]], [['ask', 'ship'], ['ask', 'ship'], ['ask', 'money'], 'run'], 'no money at all is an answer too');
});
test('only the line that is needed is worked out', () => {
  const asked = [];
  const say = (what, x) => () => { asked.push(what); return x; };
  const hands = { best: say('run', run), job: say('job', work), earn: say('way', null) };
  at(hands);
  assert.deepEqual(asked.splice(0), ['run']);
  at({ ...hands, best: say('run', null) });
  assert.deepEqual(asked.splice(0), ['run', 'job']);
  at({ ...hands, player: { ship: null, money: null } });
  assert.deepEqual(asked, [], 'and nothing at all for somebody nobody knows');
});
test('"Not now" is over when it happens again or gets worse', () => {
  const rough = (more) => ({ ...states.rough, now: { ...states.rough.now, ...more } });
  const { key } = at({ game: states.rough });
  assert.equal(key, `dead:${NOW - 4 * MIN}`);
  assert.deepEqual(brief(at({ game: states.rough, away: new Set([key]) })), ['low', 'low', 'job', 'run']);
  assert.equal(at({ game: rough({ happened: { ...states.rough.now.happened, at: NOW } }), away: new Set([key]) }).kind, 'dead', 'another accident');

  const wanted = (crime, away) => at({ game: playing({ crime }), away: new Set([away]) }).kind;
  assert.equal(at({ game: playing({ crime: 2 }) }).key, 'wanted:2');
  assert.deepEqual([wanted(2, 'wanted:2'), wanted(1, 'wanted:2'), wanted(3, 'wanted:2')], ['job', 'job', 'wanted']);

  const thirsty = (share, away) => at({ game: playing({ low: [{ what: 'water', share, help: 'hungry-or-thirsty' }] }), away: new Set([away]) });
  assert.equal(thirsty(0.15).key, 'low:water:15');
  assert.deepEqual([0.15, 0.11, 0.1].map((share) => thirsty(share, 'low:water:15').kind), ['job', 'job', 'low'], 'five points less');
  assert.equal(thirsty(0.15, 'low:food:15').kind, 'low', 'another gauge');
});
test('what got better in between is trouble again when it falls back', () => {
  const after = (away, more) => [...settle(new Set(away), playing(more))];
  assert.deepEqual(after(['wanted:3', 'dead:1'], { crime: 0 }), ['wanted:0', 'dead:1']);
  assert.deepEqual(after(['wanted:3'], { crime: null }), ['wanted:3'], 'nobody said so');
  assert.deepEqual(after(['wanted:1'], { crime: 2 }), ['wanted:1']);
  const low = (share) => ({ low: [{ what: 'fuel', share }] });
  assert.deepEqual([after(['low:fuel:8'], low(0.19)), after(['low:fuel:8'], low(0.05)), after(['low:fuel:8'], { low: [] })], [['low:fuel:19'], ['low:fuel:8'], ['low:fuel:8']], 'outside of their ship nobody knows what is in its tanks');
  assert.deepEqual([...settle(new Set(['wanted:3']), states.off)], ['wanted:3']);
});
test('a step of a job says what is left to do', () => {
  assert.deepEqual(taskOf('Deliver 3/5 SCU of Agricium to Area18', spell), { verb: 'Deliver', have: 3, all: 5, left: 2, unit: 'SCU', what: 'Agricium', how: 'to', place: 'Area 18' });
  assert.deepEqual(['Collect 3/5 SCU of Agricium from Area18', 'Destroy 0/3 pieces of Contraband at Yela'].map((step) => { const { how, place } = taskOf(step, spell); return [how, place]; }), [['from', 'Area 18'], ['at', 'Yela']]);
  const left = (step) => taskOf(step)?.left ?? null;
  assert.deepEqual(['Deliver 0/5 SCU of Agricium to Area18', 'Deliver 5/5 SCU of Agricium to Area18', 'Deliver 40/64 SCU of Waste to HDMS-Edmond', 'Deliver 6/5 SCU of Waste to Lorville'].map(left), [5, 0, 24, 0]);
  assert.deepEqual(['Go to the marked place', '', null, undefined, 'Deliver x/5 SCU of Waste to Lorville'].map(left), [null, null, null, null, null], 'the page then shows the words of the game');
});
test('nothing known at all is no reason to fail', () => {
  assert.deepEqual([first({}), first({ game: null, player: null })].map((x) => [x.kind, x.ask]), [['ask', 'ship'], ['ask', 'ship']]);
  assert.equal(structuredClone(at({ game: states.rough })).kind, 'dead');
});

// --- What the service makes of it ---
const { make, world, mission } = require('./world.cjs');
/** A helper whose game, best run and clock are up to the test. */
function home({ state = 'off', profit = null, pay = 60000 } = {}) {
  const data = world();
  data.uexCities = [{ id: 1, name: 'Area 18', star_system_name: 'Stanton', planet_name: 'ArcCorp', is_available: 1, is_available_live: 1, is_visible: 1 }];
  data.wikiMissions.push(mission('j-1', 'Well paid work', { type: 'Delivery', systems: ['Stanton'], rewardMin: pay, rewardMax: pay, minutes: 20 }));
  const now = { state, profit, at: NOW };
  const { s } = make({ data, now: () => now.at });
  Object.assign(s.api, { game: () => states[now.state], runs: () => ({ best: now.profit && { profit: now.profit } }) });
  return { a: s.api, now };
}
test('Home asks for what nobody told it, and then says what pays best', () => {
  const { a, now } = home();
  const told = () => { const f = a.first(); return [f.kind, f.ask ?? f.run?.profit ?? f.work?.title ?? f.way?.id, f.rest]; };
  assert.deepEqual(told(), ['ask', 'ship', []]);
  a.coachSet({ shipId: a.ships({ q: 'Gladius' }).rows[0].id });
  assert.deepEqual(told(), ['ask', 'money', []]);
  a.coachMoney(20000);
  assert.deepEqual(told(), ['work', 'Well paid work', []]);
  now.profit = 4900;
  assert.equal(told()[0], 'work', 'not worth the trip');
  now.profit = 306000;
  assert.deepEqual(told(), ['run', 306000, []]);
  now.state = 'playing';
  assert.deepEqual(told()[2], ['run'], 'the job they track comes before it');
  assert.deepEqual(a.first().job.todo, { verb: 'Deliver', have: 3, all: 5, left: 2, unit: 'SCU', what: 'Agricium', how: 'to', place: 'Area 18' }, 'the game writes Area18');
});
test('without a job that pays a way to earn is the answer, the one that stands on top there', () => {
  const { a } = home({ pay: 0 });
  a.coachSet({ shipId: a.ships({ q: 'Gladius' }).rows[0].id, money: 20000 });
  assert.deepEqual([a.first().kind, a.first().way.id, a.first().rest], ['earn', a.coachWays().answer, []]);
});
test('the path of the guide is the guide there, everything else they follow is that thing', () => {
  const { a } = home();
  a.coachSet({ on: true, asked: true });
  assert.deepEqual([a.first().kind, a.first().step.id, a.first().rest], ['guide', a.coach().step.id, ['ask']]);
  a.follow({ kind: 'earn', id: 'plants-for-rayari' });
  assert.deepEqual([a.first().kind, a.first().follow.id, a.first().rest], ['follow', 'plants-for-rayari', ['guide', 'ask']]);
});
test('"Not now" is kept until the trouble gets worse', () => {
  const { a, now } = home({ state: 'rough' });
  const dead = a.first();
  assert.deepEqual([dead.kind, dead.help, dead.more.slice(0, 2).map((x) => x.what)], ['dead', 'lost-things-after-dying', ['jump fuel', 'water']]);
  assert.deepEqual([a.first({ away: dead.key }).what, a.first().what], ['jump fuel', 'jump fuel']);
  assert.equal(a.first({ away: dead.more.slice(0, 2).map((x) => x.key) }).kind, 'job');
  now.state = 'playing';
  a.setCrime(1);
  assert.equal(a.first().kind, 'job', 'the game says 0');
  now.state = 'off';
  assert.deepEqual([a.first().kind, a.first({ away: 'wanted:1' }).kind], ['wanted', 'ask']);
  a.setCrime(2);
  assert.equal(a.first().crime, 2);
  for (const odd of [null, 5, 'x', { away: 7 }, { away: [null, {}] }]) assert.equal(a.first(odd).crime, 2);
  a.first({ away: 'wanted:2' });
  assert.deepEqual([a.first({ all: true }).kind, a.first().kind], ['wanted', 'ask'], 'Help says what is, also what was put away on Home');
  assert.doesNotThrow(() => structuredClone(a.first()));
});
test('a timer that is over stands there before the money', () => {
  const { a, now } = home();
  a.addTimer('Refinery order', 30);
  assert.equal(a.first().kind, 'ask');
  now.at += 31 * MIN;
  assert.deepEqual([a.first().kind, a.first().timer.text, a.first().rest], ['timer', 'Refinery order', ['ask']]);
});
test('a helper without any data says something all the same', () => {
  const { api } = make({ data: {} }).s;
  assert.deepEqual([api.first().kind, api.first().ask], ['ask', 'ship']);
  assert.doesNotThrow(() => structuredClone(api.first({ away: 'dead:1' })));
});
