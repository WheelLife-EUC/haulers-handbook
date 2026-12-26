'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createFacts } = require('../src/game/facts');
const { readFrame } = require('../src/game/wire');
const { frame } = require('./game.cjs');

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const START = Date.UTC(2026, 11, 23, 18);

const step = (id, name) => ({ id, name });
const [STANTON, PYRO, ARCCORP, AREA18, DAYMAR] = [step('StantonStar', 'Stanton'), step('PyroStar', 'Pyro'), step('Stanton3', 'ArcCorp'), step('Stanton3_Area18', 'Area18'), step('Stanton2b', 'Daymar')];
const CITY = { path: [STANTON, ARCCORP, AREA18], law: step('ArcCorp', 'ArcCorp') };
const MOON = { path: [STANTON, DAYMAR], law: step('Crusader', 'Crusader Industries') };
const PERSON = { named: true, motion: 'foot', role: '', money: 214500, crime: 0, food: 0.8, water: 0.4, place: CITY, job: null };
const PILOT = { ...PERSON, motion: 'seat', role: 'pilot' };
const CUTLASS = { name: 'Drake Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: true, fuel: 0.9, jumpFuel: 0.4, travel: null };
const AIR = { ...CUTLASS, landed: false };
const travel = (seconds, to = step('Stanton4', 'microTech'), state = 'traveling') => ({ ...AIR, travel: { state, to, seconds } });
const [GROUND, SKY, JUMP] = [{ actor: PILOT, vehicle: CUTLASS }, { actor: PILOT, vehicle: AIR }, { actor: PILOT, vehicle: travel(60) }];

/** A game that sends 20 frames a second, and a clock that only moves with them or when it is told to. `game` is the clock of the game's server. `over` is the way a frame takes to the helper. */
function play(at = START, over = (sent) => sent) {
  const clock = { now: at, game: START };
  const facts = createFacts({ now: () => clock.now, isSystem: (name) => ['Stanton', 'Pyro', 'Nyx'].includes(name) });
  let sequence = 0;
  const wait = (ms) => { clock.now += ms; clock.game += ms; };
  /** One frame. With `again` it is the one before, sent once more. */
  function send({ state = 'playing', mode = 'SC_Default', actor = PERSON, vehicle = null, events = [], again = false, header = {} } = {}) {
    wait(50);
    if (!again) sequence++;
    return facts.take(over({ header: { sequence, time: clock.game, ...header }, game: { state, mode }, actor, vehicle, events }));
  }
  /** The same for some seconds, or what `what(i)` makes of it. Gives how many times there was something new. */
  const hold = (seconds, what) => { let news = 0; for (let i = 0; i < Math.round(seconds * 20); i++) news += send(typeof what === 'function' ? what(i) : what); return news; };
  return { clock, wait, send, hold, get: facts.get, drop: facts.drop };
}
/** Somebody who is in the universe for a while already. */
const here = (what, at) => { const g = play(at); g.hold(6, what); return g; };
const NOTHING = { where: '', money: null, crime: null, law: null, place: null, ship: null, trip: null, job: null, food: null, water: null, happened: null, signs: [] };

// ---- where the player is

test('before the first frame nothing is known', () => {
  const g = play();
  assert.deepEqual(g.get(), NOTHING);
  assert.equal(g.drop(), false, 'and there is nothing to forget');
});
test('nothing counts until the player is in the universe and the server has sent the character', () => {
  const g = play();
  const empty = { ...PERSON, named: false, money: 0, place: null };
  for (const [what, where] of [[{ state: '', actor: null }, ''], [{ state: 'menu', mode: '', actor: null }, 'menu'], [{ state: 'loading', mode: '', actor: null }, 'loading'], [{ actor: null }, 'soon'], [{ actor: empty }, 'soon'], [{ state: 'loading' }, 'loading']]) {
    g.hold(40, what);
    assert.deepEqual(g.get(), { ...NOTHING, where });
  }
  g.hold(3);
  assert.deepEqual(g.get(), { ...NOTHING, where: 'here', money: 214500, crime: 0, law: 'ArcCorp', place: { path: CITY.path }, food: 0.8, water: 0.4 });
});
test('Arena Commander is not the universe, even at a place that has the name of one', () => {
  const g = play();
  for (const mode of ['EA_Duel', 'EA_FreeFlight', 'ea_racing']) {
    g.hold(40, { mode, actor: PILOT, vehicle: CUTLASS, events: ['seat', 'dead', 'down'] });
    assert.deepEqual(g.get(), { ...NOTHING, where: 'other' }, mode);
  }
});
test('a mode that is empty or new counts when the place is in a star system the helper knows', () => {
  const at = (...path) => ({ ...PERSON, place: { path, law: null } });
  const where = (mode, actor) => { const g = play(); g.hold(3, { mode, actor }); return g.get().where; };
  assert.equal(where('', PERSON), 'here');
  assert.equal(where('XX_Universe', PERSON), 'here');
  assert.equal(where('sc_default', at(step('x', 'Castra'))), 'here', 'the universe has a name, so a new system in it is fine');
  assert.equal(where('XX_Arena', at(step('x', 'Broken Moon'))), 'other');
  assert.equal(where('XX_Arena', { ...PERSON, place: null }), 'other');
  assert.equal(where('', { ...PERSON, place: null }), 'soon', 'nothing says that it is another mode');
  assert.equal(where('', null), 'soon');
});
test('in a mode without a name the player stays in the universe while the place is empty', () => {
  const g = here({ mode: '' });
  g.hold(20, { mode: '', actor: { ...PERSON, place: { path: [], law: CITY.law } } });
  assert.deepEqual([g.get().where, g.get().place, g.get().money], ['here', null, 214500]);
  g.hold(3, { state: 'menu', actor: null });
  g.hold(3, { mode: '', actor: { ...PERSON, place: { path: [], law: CITY.law } } });
  assert.notEqual(g.get().where, 'here', 'a star system from before the menu says nothing about now');
});
test('a moment without the character changes nothing, a longer one means that it is gone', () => {
  for (const gap of [{ actor: null }, { actor: { ...PERSON, named: false, money: 0, place: null } }, { state: '', mode: '', actor: null }]) {
    const g = here({ actor: PILOT, vehicle: CUTLASS });
    const before = g.get();
    assert.equal(g.hold(1.5, gap), 0);
    assert.deepEqual(g.get(), before);
    assert.equal(g.hold(1, { actor: PILOT, vehicle: CUTLASS }), 0);
    g.hold(1.5, gap);
    assert.deepEqual(g.get(), before, 'two short ones are not a long one');
    g.hold(1, gap);
    assert.deepEqual(g.get(), { ...NOTHING, where: gap.state === '' ? '' : 'soon' });
  }
});
test('in the menu, on a loading screen and in Arena Commander nothing is left at once', () => {
  for (const [what, where] of [[{ state: 'menu', actor: null }, 'menu'], [{ state: 'loading' }, 'loading'], [{ mode: 'EA_Duel' }, 'other']]) {
    const g = here({ actor: PILOT, vehicle: CUTLASS });
    assert.equal(g.send(what), true);
    assert.deepEqual(g.get(), { ...NOTHING, where });
  }
});
test('back from the menu, a value from before the menu is not taken for a new one', () => {
  const g = here();
  g.hold(60, { state: 'menu', actor: null });
  g.hold(5, { state: 'loading', actor: null });
  g.hold(1, { actor: { ...PERSON, money: 0, place: { path: [], law: null } } });
  assert.deepEqual([g.get().where, g.get().money, g.get().place, g.get().crime], ['here', null, null, null]);
  g.hold(3, { actor: { ...PERSON, money: 99, place: MOON } });
  assert.deepEqual([g.get().money, g.get().place.path.at(-1).name], [99, 'Daymar']);
});
test('back from the menu, the ship from before is not there and has not stood anywhere', () => {
  const back = () => { const g = here(GROUND); g.hold(5, { state: 'menu', actor: null }); return g; };
  const seated = back();
  seated.send({ actor: PILOT });
  assert.equal(seated.get().ship, null);
  const flying = back();
  flying.hold(10, SKY);
  assert.deepEqual(flying.get().signs, ['seat']);
});

// ---- money

test('an amount counts once it has been the same for two seconds', () => {
  const g = play();
  g.hold(1.9);
  assert.equal(g.get().money, null);
  g.hold(0.2);
  assert.equal(g.get().money, 214500);
  g.hold(1.9, { actor: { ...PERSON, money: 214000 } });
  g.send();
  g.hold(1.9, { actor: { ...PERSON, money: 214000 } });
  assert.equal(g.get().money, 214500, 'it was another one for a moment, so it starts over');
  g.hold(0.2, { actor: { ...PERSON, money: 214000 } });
  assert.equal(g.get().money, 214000);
});
test('no money is believed after half a minute, because an amount that is still on its way looks the same', () => {
  const g = play();
  const broke = { actor: { ...PERSON, money: 0 } };
  g.hold(29, broke);
  assert.equal(g.get().money, null);
  g.hold(3);
  assert.equal(g.get().money, 214500);
  g.hold(29, broke);
  assert.equal(g.get().money, 214500);
  g.hold(2, broke);
  assert.equal(g.get().money, 0);
});
test('an amount that can\'t be read changes nothing', () => {
  const g = here({ actor: { ...PERSON, crime: 3 } });
  assert.equal(g.hold(60, { actor: { ...PERSON, money: null, crime: null } }), 0);
  assert.deepEqual([g.get().money, g.get().crime], [214500, 3]);
});

// ---- CrimeStat

const under = (law, crime) => ({ actor: { ...PERSON, crime, place: { ...CITY, law: law && step(law, law) } } });
test('CrimeStat counts after two seconds, and falls to zero only after five', () => {
  const g = play();
  g.hold(1.9, under('ArcCorp', 0));
  assert.equal(g.get().crime, null);
  g.hold(0.2, under('ArcCorp', 0));
  assert.equal(g.get().crime, 0);
  g.hold(2.1, under('ArcCorp', 3));
  assert.equal(g.get().crime, 3);
  g.hold(4.9, under('ArcCorp', 0));
  assert.equal(g.get().crime, 3);
  g.hold(0.2, under('ArcCorp', 0));
  assert.equal(g.get().crime, 0);
});
test('CrimeStat belongs to the law the player is under', () => {
  const g = here(under('Crusader', 2));
  assert.deepEqual([g.get().crime, g.get().law], [2, 'Crusader']);
  g.hold(6, under('Hurston', 0));
  assert.deepEqual([g.get().crime, g.get().law], [0, 'Hurston']);
  g.hold(1.9, under('ArcCorp', 0));
  assert.equal(g.get().law, 'Hurston', 'flying past the edge of another one is not being there');
  g.hold(0.2, under('ArcCorp', 0));
  assert.equal(g.get().law, 'ArcCorp');
  g.hold(6, under(null, 0));
  assert.deepEqual([g.get().crime, g.get().law], [null, null], 'nobody counts here, so zero says nothing');
  g.hold(6, under(null, 1));
  assert.deepEqual([g.get().crime, g.get().law], [1, null], 'above zero somebody does');
  g.hold(6, { actor: { ...PERSON, crime: 0, place: null } });
  assert.deepEqual([g.get().crime, g.get().law], [null, null]);
});

// ---- the place

test('a place counts once the player has been there for two seconds, and is gone once the game hasn\'t known it for as long', () => {
  const g = here();
  const unknown = { actor: { ...PERSON, place: { path: [], law: CITY.law } } };
  for (let i = 0; i < 5; i++) { g.hold(1.8, unknown); g.hold(0.5); }
  assert.deepEqual(g.get().place, { path: CITY.path }, 'a moment without it changes nothing');
  assert.equal(g.hold(120, unknown), 1);
  assert.equal(g.get().place, null);
  assert.equal(g.hold(3, { actor: { ...PERSON, place: { ...CITY, path: [step('x', ''), step('y', '')] } } }), 0, 'steps without a name don\'t say where that is');
  g.hold(1.9, { actor: { ...PERSON, place: MOON } });
  assert.equal(g.get().place, null);
  g.hold(0.2, { actor: { ...PERSON, place: MOON } });
  assert.deepEqual(g.get().place, { path: MOON.path });
});
test('flying past places makes none of them the place, and the one they came from is over', () => {
  const g = here();
  assert.equal(g.hold(30, (i) => ({ actor: { ...PERSON, place: { ...CITY, path: [STANTON, step(`s${i >> 4}`, `Station ${i >> 4}`)] } } })), 1);
  assert.equal(g.get().place, null);
});
test('a place they have left doesn\'t stay because the game can\'t make up its mind about the next one', () => {
  const at = (path) => ({ actor: { ...PERSON, place: { path, law: CITY.law } } });
  const turns = (long, ...paths) => { let i = 0; return () => at(paths[Math.floor(i++ / long) % paths.length]); };
  for (const [name, what] of [['comes and goes', turns(2, MOON.path, [])], ['slowly', turns(30, MOON.path, [])], ['two in turns', turns(2, MOON.path, [STANTON, ARCCORP])], ['and slowly', turns(30, MOON.path, [STANTON, ARCCORP])]]) {
    const g = here();
    assert.equal(g.hold(4.1, what), 1, name);
    assert.equal(g.get().place, null, name);
    assert.equal(g.hold(60, what), 0, name);
  }
  const stays = here();
  for (const other of [[], MOON.path]) assert.equal(stays.hold(60, turns(2, CITY.path, other)), 0, 'the one they are in may come and go');
  assert.deepEqual(stays.get().place, { path: CITY.path });
});
test('on the way from one place to the next there is no moment without any', () => {
  for (const between of [[], [STANTON]]) {
    const g = here();
    const at = (path) => ({ actor: { ...PERSON, place: { path, law: CITY.law } } });
    assert.equal(g.hold(0.5, at(between)) + g.hold(2.1, at(MOON.path)), 1);
    assert.deepEqual(g.get().place, { path: MOON.path });
  }
});

// ---- food, water and fuel

test('food and water go in steps of five percent, and one on the edge between two stays where it was', () => {
  const g = here({ actor: { ...PERSON, food: 0.824, water: 1 } });
  assert.deepEqual([g.get().food, g.get().water], [0.8, 1]);
  assert.equal(here({ actor: { ...PERSON, food: 0.03 } }).get().food, 0.05);
  assert.equal(g.hold(30, (i) => ({ actor: { ...PERSON, food: i % 2 ? 0.82 : 0.83, water: i % 2 ? 0.98 : 0.97 } })), 0);
  g.send({ actor: { ...PERSON, food: 0.84, water: 0.96 } });
  assert.deepEqual([g.get().food, g.get().water], [0.85, 0.95]);
  assert.equal(g.hold(100, (i) => ({ actor: { ...PERSON, food: 0.85, water: 0.95 - i * 0.0004 } })), 16, 'water that runs from 95 to 15 percent');
  assert.equal(g.get().water, 0.15);
});
test('nobody starves because of a frame or a number that is missing', () => {
  const g = here();
  assert.equal(g.hold(1.5, { actor: { ...PERSON, food: null, water: null } }), 0);
  assert.equal(g.hold(4, { actor: { ...PERSON, food: 0, water: 0 } }), 0);
  g.hold(6, { actor: { ...PERSON, food: 0, water: null } });
  assert.deepEqual([g.get().food, g.get().water], [0, null]);
  const first = play();
  first.hold(3, { actor: { ...PERSON, food: 0, water: 0 } });
  assert.deepEqual([first.get().food, first.get().water], [null, null], 'at the start they may not have arrived yet');
});
test('the tanks belong to the ship', () => {
  const g = here({ actor: PILOT, vehicle: { ...CUTLASS, fuel: 0.521, jumpFuel: null } });
  assert.deepEqual([g.get().ship.fuel, g.get().ship.jumpFuel], [0.5, null]);
  g.send({ actor: PILOT, vehicle: { ...CUTLASS, model: 'DRAK_Vulture', name: 'Drake Vulture', fuel: 0.529, jumpFuel: 1 } });
  assert.deepEqual([g.get().ship.fuel, g.get().ship.jumpFuel], [0.55, 1], 'another ship starts without the give of the one before');
  g.send({ actor: PILOT, vehicle: { ...CUTLASS, fuel: 0 } });
  assert.equal(g.get().ship.fuel, null, 'an empty tank has to stay empty for a while too');
  g.hold(6, { actor: PILOT, vehicle: { ...CUTLASS, fuel: 0 } });
  assert.equal(g.get().ship.fuel, 0);
  g.send({ actor: PILOT, vehicle: { ...CUTLASS, model: 'DRAK_Vulture', name: 'Drake Vulture', fuel: 0 } });
  assert.equal(g.get().ship.fuel, null, 'that was the other ship');
});

// ---- the ship

test('the ship is there from the moment somebody sits in it, and gone when they get up', () => {
  const g = here();
  assert.equal(g.send({ actor: PILOT, vehicle: CUTLASS }), true);
  assert.deepEqual(g.get().ship, { name: 'Drake Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', pilot: true, landed: true, fuel: 0.9, jumpFuel: 0.4 });
  assert.equal(g.send(), true);
  assert.equal(g.get().ship, null);
});
test('only the pilot\'s seat makes somebody the pilot', () => {
  for (const role of ['', 'gunner', 'crew']) {
    const g = here({ actor: { ...PILOT, role }, vehicle: AIR });
    assert.deepEqual([g.get().ship.name, g.get().ship.pilot, g.get().signs], ['Drake Cutlass Black', false, []], role);
  }
});
test('changing seats and ships shows at once', () => {
  const g = here({ actor: { ...PILOT, role: 'gunner' }, vehicle: AIR });
  g.send({ actor: PILOT, vehicle: AIR });
  assert.equal(g.get().ship.pilot, true);
  g.send({ actor: PILOT, vehicle: { ...AIR, name: 'Greycat ROC', model: 'GRIN_ROC', type: 'ground', landed: null, fuel: null, jumpFuel: null } });
  assert.deepEqual(g.get().ship, { name: 'Greycat ROC', model: 'GRIN_ROC', type: 'ground', pilot: true, landed: null, fuel: null, jumpFuel: null });
});
test('a vehicle without any name is none', () => {
  const g = here({ actor: PILOT, vehicle: { ...CUTLASS, name: '', model: '' } });
  assert.deepEqual([g.get().ship, g.get().signs], [null, []]);
});
test('a ship that is missing from some frames while its pilot sits in it is still there', () => {
  const g = here(GROUND);
  assert.equal(g.hold(1.5, { actor: PILOT }), 0);
  assert.equal(g.get().ship.name, 'Drake Cutlass Black');
  for (const [seconds, what] of [[3, SKY], [1, { actor: PILOT }], [2, SKY]]) g.hold(seconds, what);
  assert.deepEqual(g.get().signs, ['seat', 'takeoff'], 'and it can take off meanwhile');
  g.hold(3, { actor: PILOT });
  assert.equal(g.get().ship, null, 'a seat somewhere else');
});
test('a ship that shakes on its landing gear is no news', () => {
  const g = here({ actor: PILOT, vehicle: CUTLASS });
  assert.equal(g.hold(60, (i) => ({ actor: PILOT, vehicle: (i >> 4) % 2 ? AIR : CUTLASS })), 0);
  assert.equal(g.get().ship.landed, true);
});

// ---- quantum travel

test('the arrival is told in steps of ten seconds and moves only when it is off by more', () => {
  const passenger = { ...PILOT, role: '' };
  const g = here({ actor: passenger, vehicle: AIR });
  assert.equal(g.get().trip, null);
  const end = g.clock.now + 95.5 * SEC;
  const flying = (off) => () => ({ actor: passenger, vehicle: travel((end - g.clock.now) / SEC + off) });
  g.send(flying(0)());
  const { to, arrives } = g.get().trip;
  assert.deepEqual(to, step('Stanton4', 'microTech'));
  assert.equal(arrives % (10 * SEC), 0);
  assert.ok(Math.abs(arrives - end) <= 5 * SEC);
  assert.equal(g.hold(4, (i) => flying(i % 2 ? 4 : -4)()), 0, 'the game reckons again and again');
  assert.equal(g.hold(2, flying(25)), 1);
  assert.ok(Math.abs(g.get().trip.arrives - end - 25 * SEC) <= 5 * SEC);
});
test('a trip lasts as long as the travel, whatever the game leaves out', () => {
  const g = here({ actor: PILOT, vehicle: travel(80, step('Stanton4', 'microTech'), 'aligning') });
  assert.equal(g.get().trip, null, 'lining up is not traveling');
  g.send({ actor: PILOT, vehicle: travel(null, null) });
  assert.deepEqual(g.get().trip, { to: null, arrives: null });
  g.send({ actor: PILOT, vehicle: travel(80) });
  assert.equal(g.get().trip.to.name, 'microTech');
  assert.equal(g.send({ actor: PILOT, vehicle: travel(80, null) }), false, 'it is still on its way there');
  for (const state of ['cooldown', 'idle', 'off', '']) { g.send({ actor: PILOT, vehicle: travel(60) }); g.send({ actor: PILOT, vehicle: travel(60, null, state) }); assert.equal(g.get().trip, null, state); }
});

// ---- the tracked job

const HAUL = { id: '8f1c', title: 'Small cargo haul', from: 'Covalex', step: 'Deliver 0/5 SCU', done: 0, total: 5, endsAt: null };
const BOUNTY = { id: '77aa', title: 'Wanted: Bob', from: 'Crusader Security', step: null, done: 0, total: 1, endsAt: null };
const tracking = (revision, details = null, more = {}) => ({ actor: { ...PERSON, job: { revision, details }, ...more } });

test('the details of a job come once and stay until the next ones', () => {
  const g = here();
  assert.equal(g.send(tracking(7, HAUL)), true);
  assert.deepEqual(g.get().job, HAUL);
  assert.equal(g.hold(60, tracking(7)), 0);
  assert.deepEqual(g.get().job, HAUL);
  g.send(tracking(8, { ...HAUL, step: 'Deliver 3/5 SCU', done: 3 }));
  assert.deepEqual([g.get().job.step, g.get().job.done], ['Deliver 3/5 SCU', 3]);
});
test('a new revision keeps the old details until its own come', () => {
  const g = here(tracking(7, HAUL));
  assert.equal(g.hold(3, tracking(8)), 0);
  assert.equal(g.get().job.title, 'Small cargo haul');
  g.send(tracking(8, BOUNTY));
  assert.equal(g.get().job.title, 'Wanted: Bob');
});
test('no job, or one without a revision, means that none is tracked', () => {
  for (const actor of [PERSON, tracking(0).actor, tracking(0, HAUL).actor]) {
    const g = here(tracking(7, HAUL));
    assert.equal(g.send({ actor }), true);
    assert.equal(g.get().job, null);
  }
});
test('back at a job from before, the game does not send its details again', () => {
  const g = here(tracking(7, HAUL));
  g.hold(5, tracking(8, BOUNTY));
  g.hold(5);
  g.send(tracking(7));
  assert.equal(g.get().job.title, 'Small cargo haul');
  g.send(tracking(8));
  assert.equal(g.get().job.title, 'Wanted: Bob');
  g.send();
  g.send(tracking(9));
  assert.equal(g.get().job, null, 'after none, a job without details is not the last one');
});
test('details count that came before the character did, or in a frame that is otherwise empty', () => {
  const g = play();
  g.send(tracking(7, HAUL, { named: false }));
  g.hold(1, tracking(7, null, { named: false }));
  assert.equal(g.get().job, null);
  g.hold(3, tracking(7));
  assert.equal(g.get().job.title, 'Small cargo haul');
  g.send(tracking(8, BOUNTY, { named: false }));
  g.hold(3, tracking(8));
  assert.equal(g.get().job.title, 'Wanted: Bob');
});
test('a number that comes again after the menu is only believed when no details follow', () => {
  const g = here(tracking(1, HAUL));
  g.hold(5, { state: 'menu', actor: null });
  g.hold(1, tracking(1));
  assert.equal(g.get().job, null);
  g.send(tracking(1, BOUNTY));
  g.hold(3, tracking(1));
  assert.equal(g.get().job.title, 'Wanted: Bob');
});
test('details without a name and an id say nothing', () => {
  const g = here(tracking(7, { ...HAUL, id: '', title: '' }));
  assert.equal(g.get().job, null);
});
test('a new line to the game sends the details anew, so the old ones are gone', () => {
  const g = here(tracking(7, HAUL));
  g.drop();
  g.hold(5, tracking(7));
  assert.equal(g.get().job, null);
});

test('a job runs out by this computer\'s clock, however wrong that is', () => {
  for (const wrong of [0, 3 * HOUR + 450, -3 * HOUR]) {
    const g = here(undefined, START + wrong);
    g.send(tracking(7, { ...HAUL, endsAt: g.clock.game + 35 * MIN }));
    const { endsAt } = g.get().job;
    assert.equal(endsAt % SEC, 0);
    assert.ok(Math.abs(endsAt - g.clock.now - 35 * MIN) <= SEC);
  }
});
test('the time a job runs out stays put while frames come late, and moves when the clock is put right', () => {
  const g = here(undefined, START + 450);
  const end = g.clock.game + 35 * MIN;
  g.send(tracking(7, { ...HAUL, endsAt: end }));
  assert.equal(g.hold(30, (i) => { g.clock.now += (i % 3) - 1 ? 300 : -600; return tracking(7); }), 0);
  g.clock.now += 5 * HOUR;
  assert.equal(g.send(tracking(7)), true);
  assert.ok(Math.abs(g.get().job.endsAt - g.clock.now - (end - g.clock.game)) <= 2 * SEC);
  g.send(tracking(8, HAUL));
  assert.equal(g.get().job.endsAt, null, 'a job without an end');
  g.send({ ...tracking(9, { ...HAUL, endsAt: end }), header: { time: null } });
  assert.equal(g.get().job.endsAt, null, 'without the clock of the game nobody knows when that is');
});

// ---- signs for the guide

const flying = (...parts) => { const g = here(); for (const [seconds, what] of parts) g.hold(seconds, what); return g.get().signs; };

test('a whole flight leaves its signs, each of them once', () => {
  assert.deepEqual(flying([1, GROUND]), ['seat']);
  assert.deepEqual(flying([5, GROUND], [4, SKY]), ['seat'], 'not in the air for long');
  assert.deepEqual(flying([5, GROUND], [6, SKY]), ['seat', 'takeoff']);
  assert.deepEqual(flying([5, GROUND], [60, SKY], [30, JUMP], [60, SKY], [4, GROUND]), ['seat', 'takeoff', 'jump']);
  assert.deepEqual(flying([5, GROUND], [60, SKY], [30, JUMP], [60, SKY], [6, GROUND], [60, SKY], [30, JUMP], [10, GROUND]), ['seat', 'takeoff', 'jump', 'landed']);
});
test('a hangar where the ship stands and doesn\'t stand is no take-off and no landing', () => {
  const g = here();
  g.hold(60, (i) => ((i >> 5) % 2 ? SKY : GROUND));
  assert.deepEqual(g.get().signs, ['seat']);
  g.hold(6, SKY);
  assert.deepEqual(g.get().signs, ['seat', 'takeoff'], 'then it takes off');
  g.hold(60, (i) => ((i >> 5) % 2 ? SKY : GROUND));
  assert.deepEqual(g.get().signs, ['seat', 'takeoff']);
});
test('travel that breaks off is no jump', () => {
  assert.deepEqual(flying([5, SKY], [4, JUMP], [1, SKY], [4, JUMP]), ['seat']);
});
test('who never took off has not landed, and who sat down in the air has not taken off', () => {
  assert.deepEqual(flying([20, SKY], [20, GROUND]), ['seat']);
  assert.deepEqual(flying([20, GROUND], [60], [20, SKY]), ['seat'], 'somebody else took off with it');
});
test('getting up in flight and sitting down again belongs to the same flight', () => {
  assert.deepEqual(flying([5, GROUND], [10, SKY], [60], [10, SKY], [6, GROUND]), ['seat', 'takeoff', 'landed']);
});
test('a landing that somebody else flew is not theirs', () => {
  const UNSAID = { actor: PILOT, vehicle: { ...CUTLASS, landed: null } };
  const [open, done] = [['seat', 'takeoff'], ['seat', 'takeoff', 'landed']];
  const started = [[5, GROUND], [10, SKY]];
  assert.deepEqual(flying(...started, [60], [10, GROUND]), open, 'a friend flew on, and they sit down when it stands');
  assert.deepEqual(flying(...started, [60], [1, UNSAID], [10, GROUND]), open, 'also if the game says only a moment later that it stands');
  assert.deepEqual(flying(...started, [1, UNSAID], [60], [10, GROUND]), open, 'or didn\'t say it any more when they got up');
  assert.deepEqual(flying(...started, [60], [10, GROUND], [10, SKY], [10, GROUND]), done, 'the next one is theirs');
  assert.deepEqual(flying(...started, [2, GROUND], [60], [10, GROUND]), done, 'and so is one after which they got up at once');
  assert.deepEqual(flying(...started, [60], [1, SKY], [10, GROUND]), done, 'or for which they took the controls back');
});
test('a frame that leaves out who flies, or in what, takes no take-off and no landing away', () => {
  const [noRole, nobody] = [{ actor: { ...PILOT, role: '' } }, { actor: { ...PILOT, motion: '', role: '' } }];
  const done = ['seat', 'takeoff', 'landed'];
  for (const [what, gap] of [['the role', noRole], ['role and seat', nobody], ['the vehicle', { actor: PILOT, vehicle: null }], ['the type of the ship', { actor: PILOT, vehicle: { type: '' } }]]) {
    const without = (x) => [0.05, { actor: { ...x.actor, ...gap.actor }, vehicle: gap.vehicle === null ? null : { ...x.vehicle, ...gap.vehicle } }];
    assert.deepEqual(flying([5, GROUND], [10, SKY], without(GROUND), [10, GROUND]), done, `${what}, at touch-down`);
    assert.deepEqual(flying([5, GROUND], without(SKY), [10, SKY], [10, GROUND]), done, `${what}, at lift-off`);
  }
  assert.deepEqual(flying([5, GROUND], [10, SKY], [3], [10, GROUND]), ['seat', 'takeoff'], 'three seconds on foot are no missing frame');
  assert.deepEqual(flying([5, GROUND], [3], [10, SKY]), ['seat'], 'and in that time a friend can take off');
});
test('another ship is another flight, and so is one after dying', () => {
  const other = { ...CUTLASS, name: 'Drake Vulture', model: 'DRAK_Vulture' };
  assert.deepEqual(flying([5, GROUND], [2, { actor: PILOT, vehicle: { ...other, landed: false } }], [6, { actor: PILOT, vehicle: { ...other, landed: false } }]), ['seat']);
  assert.deepEqual(flying([5, GROUND], [10, SKY], [10, { actor: PILOT, vehicle: other }]), ['seat', 'takeoff']);
  assert.deepEqual(flying([5, GROUND], [10, SKY], [0.05, { events: ['dead'] }], [10, GROUND]), ['seat', 'takeoff'], 'the new ship only looks the same');
});
test('no signs from another seat, from a ground vehicle or from a ship that doesn\'t say whether it stands', () => {
  for (const role of ['', 'gunner', 'crew']) { const as = (x) => ({ ...x, actor: { ...PILOT, role } }); assert.deepEqual(flying([5, as(GROUND)], [10, as(SKY)], [10, as(JUMP)], [10, as(GROUND)]), []); }
  const roc = (x) => ({ actor: PILOT, vehicle: { ...x.vehicle, type: 'ground' } });
  assert.deepEqual(flying([5, roc(GROUND)], [10, roc(SKY)], [10, roc(GROUND)]), []);
  assert.deepEqual(flying([5, GROUND], [10, { actor: PILOT, vehicle: { ...CUTLASS, landed: null } }]), ['seat']);
});

// ---- down and dead

const motion = (word, more = {}) => ({ actor: { ...PERSON, motion: word, place: MOON }, ...more });
test('going down is told with its time and place, and ends after ten minutes', () => {
  const g = here(motion('foot'));
  assert.equal(g.send(motion('', { events: ['down'] })), true);
  const { at } = g.get().happened;
  assert.deepEqual(g.get().happened, { what: 'down', at: g.clock.now, path: MOON.path });
  g.hold(5, motion(''));
  g.wait(9 * MIN);
  assert.equal(g.send(motion('')), false);
  assert.equal(g.get().happened.at, at);
  g.wait(MIN);
  assert.equal(g.get().happened, null, 'also when no frame has come since');
  assert.equal(g.send(motion('')), true);
});
test('sitting down, waking up in a bed or being sent again means that it is over', () => {
  for (const event of ['seat', 'respawn', 'spawn']) {
    const g = here(motion('foot'));
    g.send(motion('', { events: ['down'] }));
    g.hold(3, motion('', { events: ['unseat'] }));
    assert.equal(g.get().happened.what, 'down');
    assert.equal(g.send(motion('', { events: [event] })), true);
    assert.equal(g.get().happened, null, event);
  }
});
test('nobody says that a friend helped, but walking for ten seconds does', () => {
  for (const word of ['foot', 'seat']) {
    const g = here(motion('foot'));
    g.send(motion('foot', { events: ['down'] }));
    g.hold(30, motion(''));
    g.hold(9, motion(word));
    g.hold(1, motion('')); // down again after two steps
    g.hold(9, motion(word));
    assert.equal(g.get().happened.what, 'down');
    g.hold(2, motion(word));
    assert.equal(g.get().happened, null, word);
  }
});
test('floating is not walking, and a game that calls lying down walking has not said that anybody got up', () => {
  const floating = here(motion('eva'));
  floating.send(motion('', { events: ['down'] }));
  floating.hold(60, motion('eva'));
  assert.equal(floating.get().happened.what, 'down');
  const walking = here(motion('eva'));
  walking.hold(20, motion('foot'));
  walking.send(motion('foot', { events: ['down'] }));
  walking.hold(60, motion('foot'));
  assert.equal(walking.get().happened.what, 'down');
});
test('dying is told for an hour, whatever comes after it', () => {
  const g = here(motion('foot'));
  g.send(motion('', { events: ['down'] }));
  g.hold(5, motion(''));
  g.send({ actor: null, events: ['dead'] });
  const { at } = g.get().happened;
  assert.deepEqual(g.get().happened, { what: 'dead', at: g.clock.now, path: MOON.path });
  g.hold(10, { actor: null });
  assert.equal(g.get().where, 'soon');
  g.send({ events: ['respawn', 'spawn', 'seat'] });
  g.hold(30);
  assert.deepEqual([g.get().happened.at, g.get().place.path.at(-1).name], [at, 'Area18'], 'where it was, not where the bed is');
  g.wait(59 * MIN);
  assert.equal(g.send(), false);
  g.wait(MIN);
  assert.equal(g.send(), true);
  assert.equal(g.get().happened, null);
});
test('who goes down after dying is told about the newest, and after getting up about the other one again', () => {
  const g = here(motion('foot'));
  g.send(motion('foot', { events: ['dead'] }));
  g.hold(60);
  g.send(motion('', { events: ['down'] }));
  assert.equal(g.get().happened.what, 'down');
  g.send(motion('seat', { events: ['seat'] }));
  assert.equal(g.get().happened.what, 'dead');
  g.send(motion('', { events: ['down'] }));
  g.send(motion('', { events: ['dead'] }));
  g.send(motion('foot', { events: ['spawn'] }));
  assert.deepEqual([g.get().happened.what, g.get().happened.at], ['dead', g.clock.now - 50], 'the second time');
});
test('a frame that is sent again has happened once', () => {
  const g = here(motion('foot'));
  g.send(motion('', { events: ['dead'] }));
  const { at } = g.get().happened;
  assert.equal(g.hold(2, motion('', { events: ['dead'], again: true })), 0);
  assert.equal(g.get().happened.at, at);
  g.send(motion('', { events: ['dead'] }));
  assert.ok(g.get().happened.at > at, 'the next frame says it again, so it is so');
});
test('a game that doesn\'t number its frames is still heard', () => {
  const g = here(motion('foot'));
  g.hold(1, motion('foot', { header: { sequence: 0 } }));
  g.send(motion('', { header: { sequence: 0 }, events: ['dead'] }));
  assert.equal(g.get().happened.what, 'dead');
});
test('a frame from before the line was cut has happened once too', () => {
  const g = here(motion('foot'));
  g.send(motion('', { events: ['dead'] }));
  const { at } = g.get().happened;
  g.drop();
  g.send(motion('', { events: ['dead'], again: true }));
  assert.equal(g.get().happened.at, at);
});
test('what happens in Arena Commander or in the menu has not happened', () => {
  const g = play();
  g.hold(5, { mode: 'EA_Duel', events: ['dead'] });
  g.hold(5, { state: 'menu', actor: null, events: ['down'] });
  assert.equal(g.get().happened, null);
});
test('dying is remembered when the game goes to its menu or the line is cut', () => {
  const g = here(motion('foot'));
  g.send(motion('', { events: ['dead'] }));
  g.send({ state: 'loading', actor: null });
  g.send({ state: 'menu', actor: null });
  assert.equal(g.get().happened.what, 'dead');
  assert.equal(g.drop(), true);
  assert.deepEqual(g.get(), { ...NOTHING, happened: g.get().happened });
  assert.equal(g.get().happened.what, 'dead');
  assert.equal(g.drop(), false);
});
test('without a place in the frames there is none for what happened', () => {
  const g = here({ actor: { ...PERSON, place: null } });
  g.send({ actor: { ...PERSON, place: null }, events: ['dead'] });
  assert.deepEqual(g.get().happened.path, []);
  const quick = play();
  quick.send({ actor: { ...PERSON, place: MOON }, events: ['down'] });
  assert.deepEqual(quick.get().happened.path, MOON.path, 'better one that has not been checked than none');
});

// ---- the clock

test('a clock that is put right by hours makes nothing count early or late', () => {
  for (const jump of [5 * HOUR, -5 * HOUR]) {
    const g = here();
    g.hold(1, { actor: { ...PERSON, money: 0, crime: 4, place: MOON } });
    g.clock.now += jump;
    g.hold(0.5, { actor: { ...PERSON, money: 0, crime: 4, place: MOON } });
    assert.deepEqual([g.get().money, g.get().crime, g.get().place.path.at(-1).name], [214500, 0, 'Area18']);
    g.hold(1, { actor: { ...PERSON, money: 0, crime: 4, place: MOON } });
    assert.deepEqual([g.get().money, g.get().crime, g.get().place.path.at(-1).name], [214500, 4, 'Daymar']);
  }
});
test('a clock that is put back doesn\'t move what happened into the future', () => {
  const g = here(motion('foot'));
  g.send(motion('', { events: ['dead'] }));
  g.wait(20 * MIN);
  g.send(motion('foot'));
  g.clock.now -= 5 * HOUR;
  g.send(motion('foot'));
  assert.ok(Math.abs(g.clock.now - g.get().happened.at - 20 * MIN) <= SEC, 'it was twenty minutes ago');
  g.wait(41 * MIN);
  g.send(motion('foot'));
  assert.equal(g.get().happened, null);
});

// ---- the line

test('it means the same when it comes as the bytes that the game sends', () => {
  const [plain, real] = [play(), play(START, (sent) => readFrame(frame(sent)))];
  const flight = { actor: { ...PILOT, crime: 2, job: { revision: 3, details: { ...HAUL, done: 2, endsAt: START + HOUR } } }, vehicle: { ...travel(95.5), fuel: 0.52 } };
  for (const g of [plain, real]) for (const [seconds, what] of [[3, { state: 'loading', mode: '', actor: null }], [6, GROUND], [6, flight], [0.05, { ...flight, events: ['unseat', 'down', 'dead'] }]]) g.hold(seconds, what);
  assert.deepEqual(real.get(), plain.get());
  assert.deepEqual([real.get().happened.what, real.get().signs, real.get().job.done, real.get().crime], ['dead', ['seat', 'jump', 'takeoff'], 2, 2]);
});
test('without a line everything is gone, and nothing from before counts for what comes after', () => {
  const g = here({ actor: PILOT, vehicle: travel(60) });
  assert.equal(g.drop(), true);
  assert.deepEqual(g.get(), NOTHING);
  g.send({ actor: PILOT, vehicle: CUTLASS });
  assert.deepEqual(g.get(), { ...NOTHING, where: 'here', food: 0.8, water: 0.4, ship: { name: CUTLASS.name, model: CUTLASS.model, type: 'ship', pilot: true, landed: true, fuel: 0.9, jumpFuel: 0.4 }, signs: ['seat'] });
});
test('a quiet hour is quiet', () => {
  const g = here();
  const noise = (i, by) => ((i * 7919) % 101) / 101 * by - by / 2;
  assert.equal(g.hold(3600, (i) => ({ actor: { ...PILOT, food: 0.8 + noise(i, 0.03), water: 0.4 + noise(i + 5, 0.03) }, vehicle: { ...AIR, fuel: 0.9 + noise(i + 9, 0.03), jumpFuel: 0.4 + noise(i + 2, 0.03) } })), 1, 'only sitting down is news');
});
test('it says that there is something new exactly when there is, whatever the game sends', () => {
  let seed = 7;
  const pick = (...list) => { seed = (seed * 48271) % 2147483647; return list[seed % list.length]; };
  const g = play();
  let before = g.get();
  let news = 0;
  let what = {};
  for (let i = 0; i < 10000; i++) {
    if (!pick(...Array(12).keys())) what = {
      state: pick('', 'menu', 'loading', 'playing', 'playing', 'playing', 'playing', 'playing'), mode: pick('SC_Default', 'SC_Default', 'SC_Default', '', 'EA_Duel', 'XX_New'),
      actor: pick(null, ...Array(9).fill({ named: pick(true, true, true, false), motion: pick('', 'foot', 'eva', 'seat'), role: pick('', 'pilot', 'pilot', 'gunner'), money: pick(null, 0, 5, 214500), crime: pick(0, 0, 3, null), food: pick(null, 0, 0.31, 0.84), water: pick(null, 0, 0.5), place: pick(null, CITY, MOON, { path: [], law: null }, { path: [PYRO], law: null }), job: pick(null, tracking(0).actor.job, tracking(4).actor.job, tracking(4, HAUL).actor.job, tracking(5, { ...BOUNTY, endsAt: START + HOUR }).actor.job) })),
      vehicle: pick(null, CUTLASS, AIR, travel(50), travel(null, null), { ...CUTLASS, name: 'Greycat ROC', model: 'GRIN_ROC', type: 'ground', landed: null, fuel: null }),
    };
    if (!pick(...Array(900).keys())) g.clock.now += pick(-HOUR, 2 * HOUR, 20 * MIN);
    const said = !pick(...Array(700).keys()) ? g.drop() : g.send({ ...what, events: pick([], [], [], [], [], [], [], [pick('spawn', 'dead', 'seat', 'unseat', 'respawn', 'down')]), again: pick(false, false, false, true) });
    const after = g.get();
    assert.equal(said, !require('node:util').isDeepStrictEqual(before, after), `frame ${i}`);
    if (after.where !== 'here') assert.deepEqual({ ...after, where: '', happened: null }, NOTHING, `frame ${i}`);
    news += said;
    before = after;
  }
  assert.ok(news > 300 && news < 3000, `${news} times`);
});
