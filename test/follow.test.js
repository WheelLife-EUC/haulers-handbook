'use strict';
// The one thing the player follows: the path of the guide, a way to a shop, a run, a way to earn or a job.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { world, mission } = require('./world.cjs');
const { NOW, O3 } = require('./fixture.cjs');
const { market, price, gear, AT, idOf } = require('./market.cjs');
const temp = require('./temp.cjs');

const HOUR = 3600000;
const AGRICIUM = 'commodity|agricium';
const SELL = { place: 'Port Tressler', system: 'Stanton', sell: { [AGRICIUM]: 12 } };
const BUY = { place: 'Area 18, ArcCorp', system: 'Stanton', buy: { id: O3, count: 1 } };
const HAUL = 'j-haul';

const DRAWN = [{ draw: 'take', big: 'Take the job', small: 'F1, Contracts, Hauling' }, { draw: 'crate', way: 'up', big: 'Load the boxes', small: null }, { draw: 'crate', way: 'down', big: 'Hand it over', small: 'where the contract says' }];

/** A helper whose clock the test moves. `again()` is the next start of it. */
function start({ book, settings, missions = [], dir = temp(), clock = { now: NOW } } = {}) {
  const data = world();
  data.wikiVehicles.push({ uuid: 'u-cutlass', name: 'Cutlass Black', slug: 'drak-cutlass-black', maker: 'Drake', cargo: 46, role: 'Medium Freight', status: 'flight-ready' });
  data.wikiMissions.push(mission(HAUL, 'Small haul', { giver: 'Covalex', faction: 'Covalex' }), mission('j-other', 'Another haul'), ...missions);
  const cache = createStore(path.join(dir, 'cache'));
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  const write = (name, value) => value && fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(value));
  write('book', book);
  write('settings', settings);
  const s = createService({ dir, now: () => clock.now, net: {} });
  const { mission: about } = s.api;
  s.api.mission = (id) => { const m = about(id); return m && { ...m, steps: DRAWN }; };
  const told = [];
  s.on('followed', (x) => told.push(structuredClone(x)));
  return { a: s.api, s, told, clock, read: () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')), again: () => start({ dir, clock }) };
}
const guided = (a) => a.coachSet({ on: true, asked: true });
/** What stands on the card: whose step it is, its number, and what waits. */
const card = (f) => f && [f.kind, f.title, f.step?.title ?? null, f.n, f.of, f.waits?.title ?? null];

test('whoever starts nothing follows nothing, and with Guide me on it is its path', () => {
  const { a } = start();
  assert.equal(a.followed(), null);
  guided(a);
  const { step, done } = a.coach();
  assert.equal(done, 0);
  assert.deepEqual(a.followed(), { kind: 'path', id: step.id, title: 'Guide me', headline: step.title, to: null, flight: null, sold: null, money: null, step: { ...step, doneBy: step.sign }, n: step.n, of: step.of, steps: null, go: { screen: 'guide', params: {} }, since: null, ask: false, waits: null });
  assert.deepEqual([card(a.stepDone()).slice(0, 4), a.coach().done], [['path', 'Guide me', a.coach().step.title, 2], 1], 'the same tick as on its own page');
});

test('a way is followed step by step, each in the form of the guide', () => {
  const { a, read } = start();
  const f = a.follow({ kind: 'way', stops: [SELL] });
  assert.deepEqual(card(f), ['way', 'Fly to Port Tressler', 'Plan the route', 1, 4, null]);
  assert.deepEqual(f.step, { ...a.way({ stops: [SELL] }).steps[0], n: 1, of: 4, done: false });
  assert.deepEqual([f.to, f.headline, f.flight, f.since, f.ask, f.steps.map((x) => [x.n, x.title, x.done])], ['Port Tressler', 'Nobody at Port Tressler buys it', null, NOW, false, [[1, 'Plan the route', false], [2, 'Fly there', false], [3, 'Land', false], [4, 'Sell there', false]]]);
  assert.deepEqual(a.followed(), f);
  assert.deepEqual(card(a.stepDone()), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null]);
  const { follow, way } = read();
  assert.deepEqual([follow.kind, way.kind, way.stops[0].place, way.stops[0].sell, way.done.length], ['way', 'way', 'Port Tressler', { id: AGRICIUM, count: 12 }, 1]);
  assert.equal(a.coach().done, 0, 'and it has nothing to do with the guide');
});

test('two stops: the title goes along with the player', () => {
  const { a } = start();
  a.follow({ kind: 'way', stops: [SELL, BUY] });
  for (let i = 0; i < 4; i++) a.stepDone();
  const f = a.followed();
  assert.deepEqual([card(f), f.headline, f.steps.map((x) => x.stop)], [['way', 'Fly on to Area 18', 'Plan the route', 5, 8, null], 'Fly on to Area 18 and buy the Omnisky III Cannon for 15,461 aUEC', [0, 0, 0, 0, 1, 1, 1, 1]]); // by its name: on Home nothing before that line says what "it" is
});

test('its page opens at the next stop and has all of the way', () => {
  const { a } = start();
  a.follow({ kind: 'way', stops: [SELL, BUY] });
  const { go, steps, id } = a.stepDone({ n: 4 });
  const { screen, params: { place, system, buy, stops } } = go;
  assert.deepEqual([screen, place, system, buy.id, stops.map((x) => x.place)], ['way', BUY.place, 'Stanton', O3, [SELL.place, BUY.place]]);
  const page = a.way(go.params);
  assert.deepEqual([page.follow.id, page.steps], [id, steps.map(({ n, of, done, ...x }) => ({ ...x, lines: x.lines.map(({ done: sold, ...l }) => l) }))]);
});

test('whoever is there already goes nowhere, and the way keeps where it began', () => {
  const { a } = start({ settings: { at: { place: 'Port Tressler', name: 'Port Tressler', system: 'Stanton', by: 'you', seen: NOW } } });
  assert.deepEqual(card(a.follow({ kind: 'way', stops: [SELL] })), ['way', 'Go to Port Tressler', 'Sell there', 1, 1, null]);
  a.follow({ kind: 'way', stops: [BUY] });
  a.stepDone();
  a.setSettings({ at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } });
  assert.deepEqual(card(a.followed()), ['way', 'Fly to Area 18', 'Fly there', 2, 4, 'Go to Port Tressler'], 'its steps stay the same when the player says where they are now');
});

test('one thing at a time: what was started before waits, and comes back after the last step', () => {
  const { a } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  a.stepDone();
  assert.deepEqual(card(a.follow({ kind: 'job', id: HAUL })), ['job', 'Small haul', 'Take the job', 1, 3, 'Fly to Port Tressler']);
  a.stepDone();
  a.stepDone();
  assert.deepEqual(card(a.stepDone()), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null], 'with its ticks');
  for (let i = 0; i < 3; i++) a.stepDone();
  assert.equal(a.followed(), null);
});

test('"Go back to it" brings the first one back with its ticks, and then the other one waits', () => {
  const { a } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  a.stepDone();
  a.stepDone();
  a.follow({ kind: 'job', id: HAUL });
  const { waits } = a.stepDone();
  assert.deepEqual(card(a.follow(waits)), ['way', 'Fly to Port Tressler', 'Land', 3, 4, 'Small haul']);
  assert.deepEqual(card(a.follow(a.followed().waits)), ['job', 'Small haul', 'Load the boxes', 2, 3, 'Fly to Port Tressler']);
});

test('with Guide me on its path waits behind everything, and it can be taken up again', () => {
  const { a } = start();
  guided(a);
  assert.deepEqual(card(a.follow({ kind: 'way', stops: [SELL] })), ['way', 'Fly to Port Tressler', 'Plan the route', 1, 4, 'Guide me'], 'a way stands without the guide and before it');
  assert.deepEqual(card(a.follow({ kind: 'path' })).toSpliced(1, 4), ['path', 'Fly to Port Tressler']);
  a.coachSet({ on: false });
  assert.equal(a.followed().kind, 'way', 'with the switch off nothing speaks of the path');
  assert.equal(a.follow({ kind: 'path' }).kind, 'way');
  a.coachSet({ on: true });
  assert.equal(a.followed().kind, 'path');
  assert.equal(a.follow({ kind: 'way', id: a.followed().waits.id }).kind, 'way');
  assert.equal(a.unfollow().kind, 'path');
  assert.equal(a.unfollow().kind, 'path', 'the path has its own switch');
});

test('"Stop this way" ends it, and "Go back to it" takes that back', () => {
  const { a } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  const { kind, id } = a.stepDone();
  assert.equal(a.unfollow(), null);
  assert.deepEqual(card(a.follow({ kind, id })), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null]);
  a.follow({ kind: 'job', id: HAUL });
  assert.deepEqual(card(a.unfollow()), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null], 'what waited is on again');
});

test('what was stopped, taken up again and brought to its end begins anew the next time', () => {
  const { a } = start();
  const way = { kind: 'way', stops: [SELL] };
  a.follow(way);
  a.stepDone();
  a.unfollow();
  assert.equal(a.follow(way).n, 2);
  while (a.followed()) a.stepDone();
  assert.equal(a.follow(way).n, 1);
});

test('it is still there after a restart, and so is what waits', () => {
  const one = start();
  one.a.follow({ kind: 'way', stops: [SELL] });
  one.a.stepDone();
  one.a.follow({ kind: 'job', id: HAUL });
  one.a.stepDone();
  const { a } = one.again();
  assert.deepEqual(card(a.followed()), ['job', 'Small haul', 'Load the boxes', 2, 3, 'Fly to Port Tressler']);
  assert.deepEqual(card(a.unfollow()), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null]);
});

test('after a day without a tick it asks, and "Yes" is to follow it again', () => {
  const { a, clock } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  clock.now += 24 * HOUR - 1;
  assert.equal(a.followed().ask, false);
  clock.now += 1;
  const { ask, kind, id } = a.followed();
  assert.equal(ask, true);
  assert.deepEqual([a.follow({ kind, id }).ask, a.followed().waits, a.followed().since], [false, null, clock.now]);
  clock.now += 23 * HOUR;
  a.stepDone();
  clock.now += 23 * HOUR;
  assert.deepEqual([a.followed().ask, a.followed().n], [false, 2], 'a tick says it as well');
  a.unfollow();
  guided(a);
  clock.now += 100 * HOUR;
  assert.equal(a.followed().ask, false, 'nobody is asked whether they are still on their way through the guide');
});

test('whoever presses twice ticks one step, not two, as long as the page says which one it shows', () => {
  const { a, told } = start();
  guided(a);
  a.follow({ kind: 'way', stops: [SELL] });
  for (const kind of ['way', 'path']) {
    a.follow({ kind });
    told.length = 0;
    const { n } = a.followed();
    a.stepDone({ n });
    assert.deepEqual([a.stepDone({ n }).n, told.length], [n + 1, 1], kind);
    a.stepDone({ undo: true });
    assert.equal(a.stepDone({ undo: true }).n, n, `${kind}: and one Undo is all there is to take back`);
  }
});

test('every number ticks, one that is ticked opens again, and each tick can be taken back', () => {
  const { a } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  const lit = (f) => [f.n, f.steps.map((x) => x.done)];
  assert.deepEqual(lit(a.stepDone({ n: 3 })), [4, [true, true, true, false]], 'whoever has landed has flown there');
  assert.deepEqual(lit(a.stepDone({ n: 2, on: false })), [2, [true, false, false, false]]);
  assert.deepEqual(lit(a.stepDone({ undo: true })), [4, [true, true, true, false]]);
  assert.deepEqual(lit(a.stepDone({ undo: true })), [1, [false, false, false, false]]);
  assert.deepEqual(lit(a.stepDone({ undo: true })), [1, [false, false, false, false]], 'nothing more to take back');
  a.stepDone({ n: 3 });
  assert.equal(a.stepDone(), null);
  assert.deepEqual(lit(a.stepDone({ undo: true })), [4, [true, true, true, false]], 'the last one, too');
});

test('a tick of the guide can be taken back the same way', () => {
  const { a } = start();
  guided(a);
  const { id } = a.followed();
  assert.notEqual(a.stepDone().id, id);
  assert.deepEqual([a.stepDone({ undo: true }).id, a.coach().done], [id, 0]);
});

test('a way to earn is followed by its goal, which is made once and stays', () => {
  const { a } = start();
  const w = a.coachWay('plants-for-rayari');
  const f = a.follow({ kind: 'earn', id: w.id });
  assert.deepEqual([f.kind, f.id, f.title, f.n, f.of, f.go], ['earn', w.id, w.name, 1, w.steps.length, { screen: 'jobs', params: { tab: 'ways', way: w.id } }]);
  assert.deepEqual([f.step.title, f.step.how, f.step.keys], ['Press F1, open Contracts and find "Interested in Building a Better Future?"', [], []]);
  const [goal] = a.goals().own;
  assert.deepEqual([goal.title, goal.from, goal.steps.map((s) => s.text)], [w.name, { screen: 'coach', tab: 'money', id: w.id }, w.steps]);
  assert.equal(a.stepDone({ n: 1 }).n, 2);
  assert.deepEqual(a.goals().own[0].steps.map((s) => s.done), w.steps.map((_, i) => !i), 'the tick stands at the goal');
  a.check(goal.id, goal.steps[1].id, true);
  assert.equal(a.followed().n, 3, 'and one that is made there counts here');
  a.unfollow();
  assert.deepEqual([a.goals().own.length, a.follow({ kind: 'earn', id: goal.id }).n], [1, 3], 'stopping it leaves the goal');
  assert.deepEqual([a.follow({ kind: 'earn', id: w.id }).n, a.followed().waits, a.goals().own.length], [3, null, 1], 'the goal and its way are the same thing');
  for (let i = 3; i <= w.steps.length; i++) a.stepDone({ n: i });
  assert.equal(a.followed(), null);
  assert.deepEqual([a.follow({ kind: 'earn', id: w.id }).n, a.goals().own.length], [1, 1], 'once more from the start');
});

test('the last step of a way that comes only once marks its jobs as done, too, and one Undo takes both back', () => {
  const { a, told } = start({ missions: [mission('j-once', 'Interested in Building a Better Future?', { faction: 'Rayari Incorporated', onceOnly: true })] });
  const did = () => a.you().did.map((d) => d.uuid);
  const { of } = a.follow({ kind: 'earn', id: 'plants-for-rayari' });
  for (let i = 1; i < of; i++) a.stepDone({ n: i });
  while (a.followed().point && a.followed().point.n < a.followed().point.of) a.stepDone();
  assert.deepEqual(did(), [], 'one step is left');
  told.length = 0;
  a.stepDone();
  assert.deepEqual([did(), told], [['j-once'], [null]], 'however it is ticked: by the key over the game, too');
  assert.deepEqual([a.stepDone({ undo: true }).n, did(), told.length], [of, [], 2]);
  a.setDid(['j-once'], true);
  a.stepDone();
  a.stepDone({ undo: true });
  assert.deepEqual(did(), ['j-once'], 'what stood there before stays');
});

test('a way with short steps shows them, each with its drawing, its keys and the sentence behind it', () => {
  const { a } = start();
  a.follow({ kind: 'earn', id: 'rented-salvage-ship' });
  assert.deepEqual([card(a.followed()), a.followed().step.done, a.followed().go], [['earn', 'Scrape wrecks with a rented ship', 'Rent a Fortune', 1, 5, null], false, { screen: 'mine', params: { tab: 'start', way: 'rented-salvage-ship' } }]);
  for (let i = 0; i < 3; i++) a.stepDone();
  const { step } = a.followed();
  assert.deepEqual([step.title, step.small, step.sign, step.way, step.n, step.of], ['Scrape the hull', 'M, left button', 'beam', null, 4, 5]);
  assert.deepEqual(step.keys, [{ action: 'Next industrial mode, such as mining or salvage', keys: 'M' }, { action: 'Fire the chosen salvage tools', keys: 'Left Mouse' }]);
  assert.equal(step.how[0], 'Press M to switch on salvage mode.');
  const [goal] = a.goals().own;
  assert.deepEqual(goal.steps.map((s) => s.text), ['Rent a Fortune', 'Take the job', 'Fly to the wreck', 'Scrape the hull', 'Hand in the RMC']);
  assert.equal(goal.steps[3].tips.length, 3, 'under Goals they stand there in full');
});
test('whoever has such a ship begins behind the step that rents one', () => {
  const { a } = start();
  a.coachSet({ shipId: a.ships({ q: 'Cutlass' }).rows[0].id });
  assert.deepEqual([a.follow({ kind: 'earn', id: 'trial-hauls-pyro' }).n, a.goals().own[0].steps.map((s) => s.done).slice(0, 2)], [2, [true, false]]);
  while (a.followed()) a.stepDone();
  assert.equal(a.follow({ kind: 'earn', id: 'trial-hauls-pyro' }).n, 2, 'and once more');
});

test('without its goal, its job or its steps nothing is followed, and what waited is', () => {
  const { a } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  a.follow({ kind: 'earn', id: 'plants-for-rayari' });
  a.removeGoal(a.goals().own[0].id);
  assert.deepEqual(card(a.followed()), ['way', 'Fly to Port Tressler', 'Plan the route', 1, 4, null]);
  const { way } = a;
  a.way = () => null;
  assert.equal(a.followed(), null);
  delete a.way;
  assert.equal(a.followed(), null);
  a.way = way;
  assert.equal(a.followed().kind, 'way', 'it was only not known for a while');
});

test('a run is known by its key, and goes from the shop that sells to the one that buys', () => {
  const { api: a } = market({ prices: [price('Food', 'arc', { buy: 10, stock: 40 }), price('Food', 'hur', { sell: 30, room: 40 })] });
  const { id } = a.search('Food').find((x) => x.name === 'Food');
  const key = [id, idOf.arc, idOf.hur].join(':');
  const f = a.follow({ kind: 'run', id: key });
  assert.deepEqual([card(f), f.id, f.headline, f.go], [['run', 'Food to HUR-L1', 'Plan the route', 1, 9, null], key, 'Fly to ARC-L1 and buy 40 SCU of Food for 400 aUEC', { screen: 'sell', params: { tab: 'runs', run: key, amount: 40 } }]);
  const amounts = (x) => x.steps.flatMap((s) => s.lines).map((l) => [l.kind, l.amount]);
  const less = a.follow({ kind: 'run', id: key, amounts: { [id]: 28 } });
  assert.deepEqual([amounts(f), amounts(less), less.waits, less.go.params.amount], [[['buy', 40], ['sell', 40]], [['buy', 28], ['sell', 28]], null, 28], 'the same run with a smaller load');
  assert.equal(a.follow({ kind: 'run', id: 'nobody:1:2' }).id, key);
});

test('what they have left counts what was ticked by hand, until they tell another sum', () => {
  const made = market({ money: null, prices: [price('Food', 'arc', { buy: 10, stock: 40 }), price('Food', 'hur', { sell: 30, room: 40 })] });
  const { api: a } = made;
  const { id } = a.search('Food').find((x) => x.name === 'Food');
  const run = { kind: 'run', id: [id, idOf.arc, idOf.hur].join(':'), amounts: { [id]: 40 } };
  assert.equal(a.follow(run).money, null, 'nobody told it');
  a.coachMoney(1000);
  const has = (f = a.followed()) => f.money && [f.money.now, f.money.after, f.money.end];
  const tick = (kind, on) => has(a.stepDone({ n: a.followed().steps.findLast((s) => s.kind === kind).n, on }));
  assert.deepEqual(a.followed().money, { now: 1000, after: 600, end: 1800 });
  assert.deepEqual([tick('buy'), has(a.stepDone({ undo: true })), tick('buy'), has(a.stepDone())], [[600, 600, 1800], [1000, 600, 1800], [600, 600, 1800], [600, 600, 1800]], 'the settings still have the sum of before');
  a.coachMoney(590);
  assert.deepEqual(has(), [590, 590, 1790], 'now they said it themselves');
  a.unfollow();
  a.follow(run);
  assert.deepEqual(has(), [590, 590, 1790], '"Go back to it" is still the same run');
  const next = createService({ dir: made.dir, now: () => NOW, net: {} }).api;
  assert.equal(next.followed().money, null, 'after a restart nobody can say whether that sum is from before or from after');
  next.coachMoney(585);
  assert.deepEqual(has(next.followed()), [585, 585, 1785]);
  a.stepDone();
  while (a.followed()) a.stepDone();
  a.follow(run);
  assert.deepEqual([has(), tick('buy')], [[590, 190, 1390], [190, 190, 1390]], 'the same run once more begins with what they have now');
});

test('whoever changes the star system keeps the ticks of a job on the steps they were made on', () => {
  const { a } = start();
  const about = a.mission;
  let away = true;
  const [take, load, over] = DRAWN;
  a.mission = (id) => ({ ...about(id), steps: [take, ...(away ? [{ draw: 'fly', big: 'Fly to Pyro', small: 'one jump' }] : []), load, over] });
  a.follow({ kind: 'job', id: HAUL });
  const steps = () => a.followed().steps.map((s) => `${s.done ? '+' : '-'} ${s.title}`);
  a.stepDone();
  a.stepDone();
  assert.deepEqual(steps(), ['+ Take the job', '+ Fly to Pyro', '- Load the boxes', '- Hand it over']);
  away = false;
  assert.deepEqual([steps(), a.followed().n], [['+ Take the job', '- Load the boxes', '- Hand it over'], 2], 'they have come there');
  a.stepDone();
  away = true;
  assert.deepEqual(steps(), ['+ Take the job', '+ Fly to Pyro', '+ Load the boxes', '- Hand it over'], 'and back');
});
test('a way that was begun before the helper knew where the player is ticks no tunnel at the gate', () => {
  const { api: a } = market({ prices: [price('Food', 'ruin', { sell: 30, room: 40 })] });
  const at = (place, name) => a.setSettings({ at: { place, name, system: 'Stanton', by: 'you', seen: NOW } });
  const steps = () => a.followed().steps.map((s) => [s.title.replace(/ to (?:the )?/, ' > '), s.done]);
  a.follow({ kind: 'way', stops: [{ place: AT.ruin, system: 'Pyro' }] });
  const open = steps();
  assert.deepEqual(open.filter(([, done]) => done), []);
  at(AT.tdd, 'Area 18');
  a.stepDone();
  a.stepDone();
  assert.deepEqual([steps().length, a.followed().n], [open.length, 3]);
  at('Pyro Gateway', 'Pyro Gateway');
  assert.deepEqual([steps().length, a.followed().n, a.followed().step.title], [open.length, 3, 'Fly through the jump tunnel to Pyro'], 'it began in Area 18');
});
test('what was asked for in an odd form is written down so that the next start can read it', () => {
  const { a, read, again } = start();
  a.follow({ kind: 'way', stops: [{ place: 'Port Tressler', system: 'Stanton', refine: true, load: [{ id: AGRICIUM, count: 2, place: 'Area 18', at: 0, stash: 5 }] }] });
  a.setCrime(2, { at: 0, law: 'UEE' });
  a.hangarSeen('at', 0.4);
  a.startGoal('worm', true);
  a.startGoal('worm', false);
  assert.deepEqual([read().way.stops[0].refine, read().told.crime, read().hangar], [{ key: null, scu: null, method: null }, undefined, null]);
  const next = again().a;
  assert.deepEqual([next.home().trouble, next.goals().builtIn.find((g) => g.id === 'worm').begun, next.followed().kind], [null, false, 'way']);
});
test('two ways to the same place are two things, the same way started twice is one', () => {
  const { a } = start();
  const one = a.follow({ kind: 'way', stops: [SELL] });
  assert.deepEqual([a.follow({ kind: 'way', stops: [SELL] }).id, a.followed().waits], [one.id, null]);
  const two = a.follow({ kind: 'way', stops: [{ ...SELL, sell: undefined, buy: { id: O3, count: 1 } }] });
  assert.notEqual(two.id, one.id);
  assert.equal(two.waits.id, one.id);
});

test('a damaged note follows nothing, and something else can be started', () => {
  const PORT = { place: 'Port Tressler', system: 'Stanton' };
  for (const kind of ['way', 'run']) {
    const way = (id, more) => ({ kind, id, since: NOW, ...more });
    for (const book of [
      { follow: way('x') }, { follow: way('x'), way: {} }, { follow: way('x'), way: { kind, stops: 'x', done: 7 } }, { follow: way('x'), way: { kind, stops: [null, 7, {}], done: [null] } }, { follow: { kind: 'toString', id: 'x' } },
      { follow: { kind: 'earn', id: 'gone', before: way('x') } }, { follow: { kind: 'job', id: 'gone', before: way('x', { way: { stops: [null, 'x', {}], done: 5 } }) } }, { follow: { kind: 'job', id: 'gone', before: way('x', { way: 7 }) } },
    ]) {
      const { a } = start({ book });
      assert.deepEqual([a.followed(), a.stepDone(), a.stepDone({ line: 0 }), a.unfollow(), a.first().kind], [null, null, null, null, 'ask'], JSON.stringify(book));
      a.setNotes('and whatever else is written down goes on');
      assert.equal(a.follow({ kind: 'way', stops: [SELL] }).n, 1);
    }
  }
  const { a } = start({ book: { follow: { kind: 'earn', id: 'gone', before: { kind: 'way', id: 'x', since: 'x', way: { kind: 'way', stops: [PORT], done: 'x' } } } } });
  assert.deepEqual([card(a.followed()), a.followed().since, a.followed().ask], [['way', 'Fly to Port Tressler', 'Plan the route', 1, 3, null], null, false], 'what is left of it still works, and since when nobody knows');
});

test('each change is told once, with the new step', () => {
  const { a, told } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  a.stepDone();
  a.setNotes('nothing to do with it');
  a.followed();
  a.unfollow();
  assert.deepEqual(told.map(card), [['way', 'Fly to Port Tressler', 'Plan the route', 1, 4, null], ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null], null]);
  guided(a);
  a.coachStep(a.coach().step.id, 'done');
  assert.deepEqual(told.slice(3).map((x) => [x.kind, x.n]), [['path', 1], ['path', 2]], 'a tick on the page of the guide is told as well');
});

test('whoever shows the step hears of it, too, when it changes because of what the player says about themselves', () => {
  const { api: a, s } = market({ prices: [price('Food', 'arc', { buy: 10, stock: 40 }), price('Food', 'hur', { sell: 30, room: 40 })] });
  const told = [];
  s.on('followed', (f) => told.push(structuredClone(f)));
  const { id } = a.search('Food').find((x) => x.name === 'Food');
  a.follow({ kind: 'run', id: [id, idOf.arc, idOf.hur].join(':') });
  assert.deepEqual([told.length, told[0].flight], [1, null], 'nobody knows yet where they are');
  a.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } });
  assert.deepEqual([told.length, told[1]?.flight?.minutes > 0], [2, true]);
  a.setSettings({ scu: 12 });
  assert.deepEqual([told.length, told[2]?.headline], [3, 'Fly to ARC-L1 and buy 12 SCU of Food for 120 aUEC']);
  a.setSettings({ onTop: true });
  assert.equal(told.length, 3, 'and nothing of what has nothing to do with it');
});

test('with a full disk every change counts all the same: it is told, and one Undo takes back this one and no other', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { a, told, read } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  a.stepDone();
  const full = t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('no room'), { code: 'ENOSPC' }); });
  const fails = async (change) => { assert.throws(change, /Is the disk full/); await null; return card(told.at(-1)); };
  assert.deepEqual(await fails(() => a.stepDone()), ['way', 'Fly to Port Tressler', 'Land', 3, 4, null]);
  assert.deepEqual(await fails(() => a.stepDone({ undo: true })), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null]);
  assert.deepEqual(await fails(() => a.follow({ kind: 'job', id: HAUL })), ['job', 'Small haul', 'Take the job', 1, 3, 'Fly to Port Tressler']);
  assert.deepEqual(card(a.stepDone({ undo: true })), card(a.followed()), 'a tick from before belongs to something else');
  assert.deepEqual(await fails(() => a.unfollow()), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null]);
  assert.equal(await fails(() => a.unfollow()), null);
  full.mock.restore();
  a.setNotes('room again');
  assert.deepEqual([read().follow, read().way], [null, null]);
});

// --- What only borrows the card over the game ---
const HURT = { kind: 'answer', id: 'hurt-or-bleeding' };
test('an answer of Help borrows the card without Guide me, in the form of a step', () => {
  const { a, told, read } = start();
  assert.equal(a.lent(), null);
  const { title, steps, keys } = a.coachAnswer(HURT.id);
  const card = { ...HURT, title, step: { id: HURT.id, title, way: null, how: steps, keys, sign: null, doneBy: null, n: null, of: null, done: false }, back: null };
  assert.deepEqual([a.follow(HURT), a.lent(), a.followed()], [card, card, null], 'nobody follows it');
  assert.deepEqual(told, [null], 'whoever shows the card hears of it');
  assert.throws(read, /ENOENT/, 'and nothing is written down');
  const word = a.coachHelp({}).rows.find((r) => r.part === 'word').id;
  assert.deepEqual(a.follow({ kind: 'answer', id: word }).step.how, [a.coachAnswer(word).short], 'one without steps has its sentence');
  for (const id of ['nobody', undefined, null, 5, {}]) assert.equal(a.follow({ kind: 'answer', id }).id, word);
  assert.deepEqual([a.unfollow({ kind: 'answer' }), a.lent()], [null, null]);
});
test('what is followed goes on under it, Home stays as it was, and the step comes back with nothing ticked off', () => {
  const { a, told, again } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  const was = [a.stepDone(), a.first({})];
  told.length = 0;
  assert.equal(a.follow(HURT).back, 'Fly there');
  assert.deepEqual([a.followed(), a.first({})], was);
  a.stepDone();
  assert.deepEqual([a.lent().id, a.lent().back, card(a.followed())], [HURT.id, 'Land', ['way', 'Fly to Port Tressler', 'Land', 3, 4, null]], 'a tick on a page is none of its business');
  assert.deepEqual([card(a.unfollow({ kind: 'answer' })), a.lent()], [['way', 'Fly to Port Tressler', 'Land', 3, 4, null], null]);
  assert.deepEqual(told.map((f) => f.step.title), ['Fly there', 'Land', 'Land']);
  a.unfollow({ kind: 'answer' });
  assert.equal(told.length, 3, 'given back once');
  assert.deepEqual(card(a.stepDone({ undo: true })), ['way', 'Fly to Port Tressler', 'Fly there', 2, 4, null]);
  a.follow(HURT);
  assert.equal(again().a.lent(), null, 'nobody bleeds until the next start');
});
test('what is started last stands on the card, so whatever was lent goes', () => {
  const { a, told } = start();
  a.follow({ kind: 'way', stops: [SELL] });
  a.follow(HURT);
  told.length = 0;
  a.follow({ kind: 'way', stops: [SELL] });
  assert.deepEqual([a.lent(), told.length], [null, 1], 'also when it was followed already');
  a.follow(HURT);
  assert.deepEqual([a.follow({ kind: 'job', id: 'nobody' }).kind, a.lent()?.id], ['way', HURT.id], 'but not for what nobody knows');
  a.unfollow();
  assert.deepEqual([a.followed(), a.lent()?.id, a.lent()?.back], [null, HURT.id, null], '"Stop this way" ends the way');
});

test('odd arguments change nothing', () => {
  const { a } = start();
  for (const odd of [undefined, null, 'way', 7, [], {}, { kind: 'x' }, { kind: 'way' }, { kind: 'way', stops: 'a' }, { kind: 'way', stops: [null, 7, {}] }, { kind: 'way', id: 'nobody' }, { kind: 'run' }, { kind: 'run', id: 5 }, { kind: 'earn', id: 'nobody' }, { kind: 'job', id: 'nobody' }, { kind: 'job' }, { kind: 'path' }]) assert.equal(a.follow(odd), null, JSON.stringify(odd));
  assert.deepEqual([a.unfollow(), a.stepDone(), a.stepDone({ undo: true })], [null, null, null]);
  a.follow({ kind: 'job', id: HAUL });
  for (const odd of [{ n: 0 }, { n: 9 }, { n: 'x' }, { n: 1.5 }]) assert.equal(a.stepDone(odd).n, 1, JSON.stringify(odd));
  assert.equal(structuredClone(a.followed()).id, HAUL);
});

test('a place alone is a way, too', () => {
  const { a } = start();
  assert.deepEqual(card(a.follow({ kind: 'way', stops: ['Port Tressler'] })), ['way', 'Fly to Port Tressler', 'Plan the route', 1, 3, null]);
  assert.deepEqual([a.followed().go.params.place, a.followed().headline, a.followed().sold], ['Port Tressler', 'Fly to Port Tressler', null]);
});

// --- What is sold ---
const S = 'Stanton';
/** Metal and a gun that ARC-L1 buys, and HUR-L1 buys metal for less. The player stands in Area 18. */
function seller({ prices = [], ...settings } = {}) {
  const w = market({ prices: [price('Metal', 'arc', { sell: 100, room: 50 }), price('Metal', 'hur', { sell: 90 }), ...prices], things: [gear('Gun', 'arc', { sell: 40 })] });
  const [metal, gun] = ['Metal', 'Gun'].map((name) => w.api.search(name).find((e) => e.name === name).id);
  w.api.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: S, by: 'you', seen: NOW }, ...settings });
  const arc = (...sell) => ({ place: AT.arc, system: S, sell });
  const lists = () => [w.api.settings().selling, w.api.stash().map((s) => [s.place, s.amount]).sort()];
  return { ...w, metal, gun, arc, hur: (count) => ({ place: AT.hur, system: S, sell: { id: metal, count } }), lists };
}
/** The step that is lit, what is ticked on the receipts, and what it brought. */
const receipt = (f) => [f.step.title, f.n, f.steps.filter((s) => s.kind === 'sell').map((s) => s.lines.map((l) => l.done)), f.sold];

test('each thing that is sold is ticked by itself, and the last one ticks the step', () => {
  const { api: a, metal, gun, arc, hur } = seller();
  assert.deepEqual(receipt(a.follow({ kind: 'way', stops: [arc({ id: metal, count: 12 }, { id: gun, count: 3 }), hur(5)] })), ['Plan the route', 1, [[false, false], [false]], { sum: 0, of: 1770 }]);
  const one = receipt(a.stepDone({ n: 4, line: 1 }));
  assert.deepEqual(one, ['Sell in the station', 4, [[false, true], [false]], { sum: 120, of: 1770 }], 'whoever sold something there has landed');
  const next = a.stepDone({ line: 0 });
  assert.deepEqual([receipt(next), next.headline, next.flight.seconds], [['Plan the route', 5, [[true, true], [false]], { sum: 1320, of: 1770 }], 'Fly on to HUR-L1 and sell for 450 aUEC', 180]);
  assert.deepEqual(receipt(a.stepDone({ undo: true })), one);
  assert.deepEqual(receipt(a.stepDone({ line: 1, on: false })), ['Sell in the station', 4, [[false, false], [false]], { sum: 0, of: 1770 }]);
  for (const line of [7, -1, 'length', null, 0.5]) assert.deepEqual(receipt(a.stepDone({ line })).slice(1, 3), [4, [[false, false], [false]]], String(line));
  assert.deepEqual(receipt(a.stepDone()), receipt(next), 'the whole step is all of its things');
  assert.deepEqual(receipt(a.stepDone({ n: 4, line: 0, on: false })), one, 'one of them can be opened again');
});

test('what is sold is on no list any more, and one Undo puts it back on both', () => {
  const { api: a, metal, gun, arc, lists } = seller();
  a.setSettings({ selling: `${metal}:12.5,${gun}:3,commodity|other` });
  a.addStash('Metal', 'ARC-L1 Wide Forest Station', 20, metal);
  a.addStash('Metal', 'Orison', 5, metal);
  a.addStash('Gun', 'my Hauler', 1, gun);
  const before = lists();
  a.follow({ kind: 'way', stops: [arc({ id: metal, count: 12.1 }, { id: gun, count: 3 })] });
  assert.deepEqual(lists(), before, 'nothing is sold yet');
  a.stepDone({ n: 4, line: 0 });
  assert.deepEqual(lists(), [`${metal}:0.4,${gun}:3,commodity|other`, [['ARC-L1 Wide Forest Station', 7.9], ['Orison', 5], ['my Hauler', 1]]], 'what lies in another place was not sold');
  a.stepDone();
  assert.deepEqual([a.followed(), lists()], [null, [`${metal}:0.4,commodity|other`, [['ARC-L1 Wide Forest Station', 7.9], ['Orison', 5]]]]);
  a.stepDone({ undo: true });
  a.addStash('Gun', 'Area 18', 9, gun);
  a.stepDone({ undo: true });
  const [selling, stash] = lists();
  assert.deepEqual([selling.split(',').sort(), stash], [before[0].split(',').sort(), [...before[1], ['Area 18', 9]].sort()], 'and what was written down since then stays');
});

test('what was fetched first is taken off where it lay', () => {
  const { api: a, metal, arc, lists } = seller();
  a.addStash('Metal', 'HUR-L1 Green Glade Station', 12, metal);
  const f = a.follow({ kind: 'way', stops: [arc({ id: metal, count: 10 })] });
  assert.deepEqual([card(f), f.headline, f.to], [['way', 'Fetch 10 SCU Metal at HUR-L1', 'Fetch it at HUR-L1', 1, 5, null], 'Fetch 10 SCU Metal at HUR-L1', 'ARC-L1'], 'the first thing to do');
  a.addStash('Metal', 'Orison', 40, metal);
  assert.deepEqual(card(a.stepDone()), ['way', 'Fly to ARC-L1', 'Plan the route', 2, 5, null], 'what is written down later changes nothing on the way');
  a.stepDone({ n: 5 });
  assert.deepEqual([a.followed(), lists()[1]], [null, [['HUR-L1 Green Glade Station', 2], ['Orison', 40]]]);
});

test('a load that was bought on the way was on no list', () => {
  const { api: a, metal, lists } = seller({ prices: [price('Metal', 'tdd', { buy: 10, stock: 40 })] });
  a.setSettings({ selling: `${metal}:12` });
  a.follow({ kind: 'run', id: [metal, idOf.tdd, idOf.arc].join(':') });
  while (a.followed()) a.stepDone();
  assert.equal(lists()[0], `${metal}:12`);
});

test('a sale that is opened again is on the lists again', () => {
  const { api: a, metal, arc, hur, lists } = seller();
  a.setSettings({ selling: `${metal}:17` });
  a.follow({ kind: 'way', stops: [arc({ id: metal, count: 12 }), hur(5)] });
  a.stepDone({ n: 4 });
  assert.equal(lists()[0], `${metal}:5`);
  a.stepDone({ n: 3, on: false });
  assert.equal(lists()[0], `${metal}:17`);
  a.stepDone({ undo: true });
  assert.equal(lists()[0], `${metal}:5`);
});

test('when a stop is gone from the data, its ticks go with it', () => {
  const { api: a, metal, arc, hur } = seller();
  const f = a.follow({ kind: 'way', stops: [arc({ id: metal, count: 12 }), hur(5)] });
  a.stepDone({ n: 2 });
  const { way } = a;
  a.way = (o) => { const w = way(o); return { ...w, stops: w.stops.slice(1), steps: w.steps.filter((s) => s.stop).map((s) => ({ ...s, stop: s.stop - 1 })) }; };
  assert.deepEqual([card(f), card(a.followed())], [['way', 'Fly to ARC-L1', 'Plan the route', 1, 8, null], ['way', 'Fly to HUR-L1', 'Plan the route', 1, 4, null]]);
});

test('the setting that was called follow means something else and keeps its value', () => {
  const { a } = start({ settings: { follow: true } });
  assert.deepEqual([a.settings().hoverFollow, a.settings().follow, a.followed()], [true, undefined, null]);
});

test('the step where a job hands its goods over says where the cargo area is, when the briefing names the place', () => {
  const { waySpot } = require('../src/data/inside');
  const at = (small) => {
    const { a, s } = start(); const { mission: about } = s.api;
    s.api.mission = (id) => { const m = about(id); return m && { ...m, steps: DRAWN.with(2, { ...DRAWN[2], small }) }; };
    a.follow({ kind: 'job', id: HAUL }); a.stepDone(); a.stepDone();
    return a.followed().step;
  };
  const known = at('Port Tressler');
  const walk = waySpot('Port Tressler', 'cargo').how;
  assert.equal(known.title, 'Hand it over');
  assert.deepEqual(known.how, ['Port Tressler', ...walk, 'Press F2, then 1, for the map of the place. It can guide you there.']);
  assert.deepEqual(at('where the contract says').how, ['where the contract says'], 'an unnamed place is not guessed at');
});
test('a job with trouble says so before it is taken and where it is handed over', () => {
  const { a, s } = start(); const { mission: about } = s.api; const trouble = 'Nobody could hand this in.';
  s.api.mission = (id) => { const m = about(id); return m && { ...m, steps: DRAWN, trouble }; };
  a.follow({ kind: 'job', id: HAUL });
  const how = () => a.followed().step.how.includes(trouble);
  const seen = [how()]; a.stepDone(); seen.push(how()); a.stepDone(); seen.push(how());
  assert.deepEqual(seen, [true, false, true]);
});
