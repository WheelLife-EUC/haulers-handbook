'use strict';
// The helper's side of the line to the game: what the screens are told, and what is written down. Here the test says what comes over the line. Once, at the end, a stand-in for the game does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { world, mission } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const { standIn } = require('./game.cjs');
const statesAt = require('./gamestates.cjs');
const { createNowCard, QUIET_MS } = require('../src/nowcard');
const temp = require('./temp.cjs');

const SEC = 1000;
const MIN = 60 * SEC;
const KEY = 'made-up comet lantern'; // no real one. It is never compared in a way that would print it
const [GLADIUS, CUTLASS, TITAN] = ['b6b59889', 'u-cutlass', 'u-titan'];
const HAUL = '2598694a-6283-4800-bd13-a921dba84526';
const BOARDED = ['walk-to-hangars', 'call-ship', 'find-hangar', 'board-ship'];

/** One more shop that buys something. The higher its number, the better it pays. `status` 7 is a full one. */
function sold(r, id, where, { status = 2, what = 'Agricium' } = {}) {
  r.uexTerminals.push({ id, name: `Admin ${id}`, star_system_name: 'Stanton', ...where });
  r.uexCommodityPrices.push({ id_commodity: r.uexCommodities.find((c) => c.name === what).id, id_terminal: id, price_buy: 0, price_sell: 8000 + id, status_sell: status, date_modified: Math.floor(NOW / 1000), commodity_name: what });
}
/** The small world of the other tests with a few more ships and places, and a job that has an id as in the game. */
function lists() {
  const r = world();
  sold(r, 208, { planet_name: 'microTech', space_station_name: 'Port Tressler' });
  sold(r, 205, { planet_name: 'Crusader', moon_name: 'Daymar' });
  r.gameMap = { drives: [{ name: 'Atlas', speed: 2e8, first: 1e6, second: 2e6, engage: 2e7, spool: 5, ships: [] }], places: [{ name: 'Daymar', system: 'Stanton', body: 'Moon', x: 1, y: 1, z: 0 }] };
  const ship = (uuid, name, slug, cargo) => r.wikiVehicles.push({ uuid, name, slug, maker: 'Somebody', cargo, role: 'Medium Freight', shield: 2000, health: 800, status: 'flight-ready' });
  ship(CUTLASS, 'Cutlass Black', 'drak-cutlass-black', 46);
  ship(TITAN, 'Avenger Titan', 'aegs-avenger-titan', 8);
  ship('u-hullc', 'Hull C', 'misc-hull-c', 4608);
  r.wikiMissions.push(mission(HAUL, 'Small haul', { giver: 'Covalex', faction: 'Covalex' }));
  return r;
}

/** Does what link.js does when it is started, stopped or asked to try again. The rest is up to the test. */
function played() {
  const line = { state: 'off', calls: 0, hurried: 0 };
  const say = (name) => { if (name !== line.state) { line.state = name; line.given.onState(name); } };
  const call = () => { line.calls++; line.port = line.given.port(); say(line.given.key() ? 'calling' : 'key'); };
  const dial = (given) => { line.given = given; return { start() { if (line.state === 'off') call(); }, retry() { if (line.state !== 'off') call(); }, hurry() { line.hurried++; }, stop: () => say('off'), state: () => line.state }; };
  return Object.assign(line, { say, dial });
}
/** Stands in for Windows. */
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };
const swallow = (t) => { const said = []; for (const how of ['log', 'warn', 'error']) t.mock.method(console, how, (...x) => said.push(x.map((y) => y?.stack ?? String(y)).join(' '))); return said; };

const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const AREA18 = { ...at('Stanton', 'ArcCorp', 'Area18'), law: { id: 'l', name: 'ArcCorp' } };
const ship = (name, model, more) => ({ name, model, type: 'ship', landed: null, fuel: 0.9, jumpFuel: 0.9, travel: null, ...more });
const PILOT = { motion: 'seat', role: 'pilot' };
const CUTLASS_SEEN = ship('Cutlass Black', 'DRAK_Cutlass_Black');
const TITAN_SEEN = ship('Avenger Titan', 'AEGS_Avenger_Titan');
const GLADIUS_SEEN = ship('Gladius', 'AEGS_Gladius');
const job = (title, endsAt, more) => ({ revision: 7, details: { id: '', title, from: '', step: null, done: 0, total: 0, endsAt, ...more } });

/** A helper with a line to nobody. Its clock stands still unless frames come in. */
async function setup(t, { data = lists(), book, settings, net = {}, lock = LOCK, up = true } = {}) {
  const dir = temp();
  const cache = createStore(path.join(dir, 'cache'));
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  if (book) fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify(book));
  if (settings) fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(settings));
  const clock = { now: NOW };
  const line = played();
  const s = createService({ dir, now: () => clock.now, net, lock, dial: line.dial });
  t.after(() => s.game.stop());
  const events = [];
  for (const name of ['game', 'book', 'settings', 'note', 'ticked', 'followed']) s.on(name, (what) => events.push({ name, what: structuredClone(what), at: clock.now - NOW }));
  let sequence = 0;
  /** One frame. What isn't given is as with somebody on foot in Area18. */
  function frame({ vehicle = null, happens = [], game, ...actor } = {}) {
    line.given.onFrame({
      header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default', ...game },
      actor: { named: true, motion: 'foot', role: '', money: 214500, crime: 0, food: 0.8, water: 0.8, place: AREA18, job: null, ...actor }, vehicle, events: happens,
    });
  }
  /** Ten frames a second for so long. A function says what is in each. */
  function play(ms, what) { for (let i = 0; i < ms; i += 100) { clock.now += 100; frame(typeof what === 'function' ? what() : what); } }
  /** So many minutes in which the game tells the same. */
  function stay(minutes, what) { for (let i = 0; i < minutes; i++) { clock.now += MIN; frame(what); } }
  if (up) {
    await s.api.gameKey(KEY);
    s.api.setSettings({ game: true });
    await s.game.start();
    line.say('open');
    events.length = 0;
  }
  return {
    dir, s, line, clock, events, frame, play, stay, wait: (ms) => { clock.now += ms; },
    of: (name) => events.filter((e) => e.name === name), log: () => s.api.coach().log, now: () => s.api.game().now,
  };
}
/** What was told since the last time. */
const taken = (events) => events.splice(0).map((e) => e.name);

// --- The states ---
test('every state has the very words the screens were made for', async (t) => {
  const data = lists();
  data.uexCities = [{ id: 1, name: 'Area 18', planet_name: 'ArcCorp', star_system_name: 'Stanton', is_available_live: 1, is_visible: 1 }];
  const { s, line, clock, frame, play, wait } = await setup(t, { data, up: false });
  const states = () => statesAt(clock.now);
  const same = (name) => assert.deepEqual(s.api.game(), states()[name], name);
  same('off');
  await s.game.start();
  same('off');
  s.api.setSettings({ game: true });
  same('key');
  assert.deepEqual(await s.api.gameKey(KEY), states().calling);
  for (const name of ['away', 'wrong', 'unset', 'odd', 'calling']) { line.say(name); same(name); }
  s.game.front(true);
  line.say('away');
  same('calling');
  wait(2 * MIN);
  same('asleep');
  line.say('open');
  same('menu'); // a game in its main menu may not send a frame
  for (const [name, what] of [
    ['loading', { game: { state: 'loading' } }], ['menu', { game: { state: 'menu' } }], ['other', { game: { mode: 'EA_FreeFlight' }, place: null }], ['soon', { named: false, place: null }],
  ]) { frame(what); wait(3 * SEC); frame(what); same(name); }

  const endsAt = clock.now + 40 * MIN;
  play(3 * SEC, { vehicle: CUTLASS_SEEN, ...PILOT, job: job('Small cargo haul to Area18', endsAt, { from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium to Area18', done: 2, total: 5 }) });
  const { playing } = statesAt(endsAt - 35 * MIN);
  [playing.now.ship.id, playing.now.place.id] = [CUTLASS, 'id_city:1']; // the ids that this small world has
  assert.deepEqual(s.api.game(), playing);
});
test('a bad hour in the words of the screens: a ship and a job nobody knows, thirst, and a death', async (t) => {
  const { s, clock, frame, play } = await setup(t);
  const rough = { money: 950, water: 0.15, place: at('Stanton', 'Crusader', 'Daymar', 'Wreck of the Persephone'), job: job('A job nobody has written down', null) };
  play(3 * SEC, { ...rough, place: at('Stanton', 'Crusader', 'Daymar') });
  frame({ ...rough, place: at('Stanton', 'Crusader', 'Daymar'), happens: ['dead'] });
  const died = clock.now;
  const arrives = died + 6 * MIN;
  clock.now = arrives - 2 * MIN - 6 * SEC;
  play(6 * SEC, () => ({ ...rough, ...PILOT, vehicle: ship('Prototype X', 'XXXX_Prototype', { fuel: 0.6, jumpFuel: 0.1, travel: { state: 'traveling', to: { id: 'p', name: 'Port Tressler' }, seconds: (arrives - clock.now) / SEC } }) }));
  const want = statesAt(clock.now).rough;
  want.now.trip.arrives = Math.round(arrives / 10000) * 10000; // said to ten seconds, or it would change all the time
  want.now.happened.at = died;
  assert.deepEqual(s.api.game(), want);
});
test('what the game leaves out is not there, and what isn\'t the player\'s concern neither', async (t) => {
  const { now, play } = await setup(t);
  play(3 * SEC, { place: null, food: null, water: null });
  assert.deepEqual([now().place, now().ship, now().trip, now().job, now().low, now().happened], [null, null, null, null, [], null]);
  const empty = ship('Gladius', 'AEGS_Gladius', { fuel: 0.05, jumpFuel: 0.05 });
  play(6 * SEC, { vehicle: empty, motion: 'seat', role: 'gunner' });
  assert.deepEqual([now().ship, now().low], [{ id: GLADIUS, name: 'Gladius', cargo: 0, pilot: false }, []], 'somebody else flies it, and looks after its tanks');
  play(6 * SEC, { vehicle: empty, ...PILOT });
  assert.deepEqual(now().low, [{ what: 'fuel', share: 0.05, help: 'refuel-repair-restock' }, { what: 'jump fuel', share: 0.05, help: 'refuel-repair-restock' }]);
  play(6 * SEC, { vehicle: { ...ship('Nobody Knows It', 'XXXX_Car'), type: 'ground' }, ...PILOT, food: 0.1 });
  assert.deepEqual([now().ship.pilot, now().low], [false, [{ what: 'food', share: 0.1, help: 'hungry-or-thirsty' }]], 'a car is no ship');
  play(3 * SEC, { vehicle: ship('Gladius', 'AEGS_Gladius', { travel: { state: 'traveling', to: null, seconds: null } }), ...PILOT });
  assert.deepEqual(now().trip, { to: null, at: null, arrives: null });
});
test('of two places with one name a trip leads to the one in the same star system', async (t) => {
  const data = lists();
  sold(data, 301, { space_station_name: 'Twin Station', planet_name: 'Hurston' });
  sold(data, 302, { space_station_name: 'Twin Station', planet_name: 'Bloom', star_system_name: 'Pyro' });
  const { now, play } = await setup(t, { data });
  const flight = { vehicle: ship('Gladius', 'AEGS_Gladius', { travel: { state: 'traveling', to: { id: 't', name: 'Twin Station' }, seconds: 60 } }), ...PILOT };
  play(3 * SEC, { ...flight, place: at('Pyro', 'Pyro VI') });
  assert.deepEqual([now().trip.to, now().trip.at], ['Twin Station', 'Twin Station, Bloom']);
  play(3 * SEC, { ...flight, place: at('Stanton', 'ArcCorp') });
  assert.equal(now().trip.at, 'Twin Station, Hurston');
  play(3 * SEC, { ...flight, place: at() });
  assert.deepEqual([now().place, now().trip.at], [null, 'Twin Station, Hurston'], 'between two places it is the star system they were in last');
});
test('only a place that buys something is one to sell at on the way', async (t) => {
  const data = lists();
  data.uexTerminals.push({ id: 401, name: 'Shop', star_system_name: 'Stanton', planet_name: 'Hurston', space_station_name: 'Quiet Outpost' });
  data.uexCommodityPrices.push({ id_commodity: data.uexCommodities.find((c) => c.name === 'Agricium').id, id_terminal: 401, price_buy: 9000, price_sell: 0, status_buy: 2, date_modified: Math.floor(NOW / 1000), commodity_name: 'Agricium' });
  const { now, play } = await setup(t, { data });
  for (const [name, where] of [['Quiet Outpost', null], ['Port Tressler', 'Port Tressler, microTech'], ['Daymar', 'Daymar, Crusader'], ['Nowhere', null]]) {
    play(3 * SEC, { ...PILOT, vehicle: ship('Gladius', 'AEGS_Gladius', { travel: { state: 'traveling', to: { id: name, name }, seconds: 60 } }), place: at('Stanton') });
    assert.deepEqual([now().trip.to, now().trip.at], [name, where]);
  }
});
test('the tracked job and the place lead to their pages, where the helper has them', async (t) => {
  const data = lists();
  data.uexCities = [{ id: 1, name: 'Area 18', star_system_name: 'Stanton', planet_name: 'ArcCorp', is_available_live: 1 }];
  const { now, play } = await setup(t, { data });
  play(3 * SEC, { job: job('Something translated', null, { id: `{${HAUL.toUpperCase()}}` }) });
  assert.deepEqual([now().place.id, now().job.id, now().job.title, now().job.from], ['id_city:1', HAUL, 'Something translated', null]);
  play(3 * SEC, { job: { ...job('', null, { id: HAUL }), revision: 8 } });
  assert.equal(now().job.title, 'Small haul', 'the game gave no name for it');
  play(3 * SEC, { happens: ['down'] });
  assert.deepEqual([now().happened.what, now().happened.path, now().happened.near, now().happened.help], ['down', 'Area18, ArcCorp, Stanton', now().place.at, 'unconscious']);
});

// --- The line ---
test('nobody is called before the helper has started, and only while it is switched on', async (t) => {
  const { s, line, of } = await setup(t, { up: false, settings: { game: true } });
  assert.deepEqual([line.calls, line.state, s.api.game().state, s.api.game().on], [0, 'off', 'off', true]);
  s.game.front(true);
  assert.deepEqual(of('game'), [], 'nothing has changed yet');
  await s.api.gameKey(KEY);
  assert.deepEqual(of('game').map((e) => e.what.key), [true], 'every window hears that there is one now');
  s.api.gameRetry();
  s.api.setSettings({ gamePort: 5000 });
  assert.equal(line.calls, 0);
  await s.game.start();
  assert.deepEqual([line.calls, line.port, s.api.game().state], [1, 5000, 'calling']);
  s.api.setSettings({ game: false });
  assert.deepEqual([line.state, s.api.game().state, s.api.game().key], ['off', 'off', true]);
  s.api.setSettings({ game: true });
  assert.equal(line.calls, 2);
  s.game.stop();
  s.api.setSettings({ gamePort: 6000 });
  assert.deepEqual([line.calls, line.state], [2, 'off'], 'the helper is closing');
});
test('another port and another passphrase count at once, and other settings disturb nobody', async (t) => {
  const { s, line, play, now, events } = await setup(t);
  play(3 * SEC);
  taken(events);
  const calls = line.calls;
  s.api.setSettings({ legalOnly: false, gameNotes: false, gamePort: 2942 });
  assert.deepEqual([line.calls, line.state], [calls, 'open']);
  s.api.setSettings({ gamePort: 5000 });
  assert.deepEqual([line.calls, line.port, line.state, now()], [calls + 1, 5000, 'calling', null]);
  assert.deepEqual(events.filter((e) => e.name === 'game').map((e) => e.what.state), ['calling'], 'nobody is told that it is off in between');
  line.say('open');
  await s.api.gameKey(`${KEY} two`);
  assert.deepEqual([line.calls, line.state], [calls + 2, 'calling']);
  const forgotten = await s.api.gameForget();
  assert.deepEqual([forgotten.state, forgotten.key, line.state], ['key', false, 'key']);
});
test('a passphrase is there again after a restart, before anybody is called', async (t) => {
  const { dir } = await setup(t);
  const line = played();
  const s = createService({ dir, now: () => NOW, net: {}, lock: LOCK, dial: line.dial });
  t.after(() => s.game.stop());
  const states = [];
  s.on('game', (g) => states.push(g.state));
  await s.game.start();
  assert.deepEqual([states, s.api.game().key, line.calls], [['calling'], true, 1]);
});
test('a stop while the helper still starts leaves the line off', async (t) => {
  const { s, line } = await setup(t, { up: false, settings: { game: true } });
  const starting = s.game.start();
  s.game.stop();
  await starting;
  assert.deepEqual([line.calls, line.state], [0, 'off']);
});
test('"Try again" calls once more, but a second press doesn\'t cut the line it has just got', async (t) => {
  const { s, line } = await setup(t);
  const { calls } = line;
  assert.equal(s.api.gameRetry().state, 'menu');
  assert.equal(line.calls, calls);
  line.say('away');
  assert.equal(s.api.gameRetry().state, 'calling');
  assert.equal(line.calls, calls + 1);
});
test('what can\'t be a passphrase is refused in words, and what isn\'t even text is answered with the state', async (t) => {
  const { s, line } = await setup(t);
  await assert.rejects(s.api.gameKey(''), /This can't be the passphrase/);
  await assert.rejects(s.api.gameKey('x'.repeat(129)), (err) => /This can't be the passphrase/.test(err.message) && !err.message.includes('xxx'));
  assert.equal(line.state, 'open', 'the one there was goes on');
  for (const junk of [undefined, null, 5, {}]) assert.equal((await s.api.gameKey(junk)).key, true);
});
test('without Windows to lock it the passphrase counts until the helper closes, and it says so', async (t) => {
  const { s, dir } = await setup(t, { lock: null });
  assert.deepEqual([s.api.game().key, s.api.game().kept], [true, false]);
  assert.equal(fs.existsSync(path.join(dir, 'game.key')), false);
});
test('a game that has just come up gets two minutes to answer, and is looked for at once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { s, line, wait, of, events } = await setup(t);
  const pass = (ms) => { wait(ms); t.mock.timers.tick(ms); };
  const states = () => of('game').map((e) => e.what.state);
  assert.equal(line.given.near(), false);
  line.say('away');
  events.length = 0;
  s.game.front(true);
  assert.deepEqual([states(), line.hurried, line.given.near()], [['calling'], 1, true], 'it may need a while from its window to its answer');
  s.game.front(true); // it moved to the other screen
  assert.equal(line.hurried, 1);
  pass(MIN);
  s.game.front(false);
  assert.equal(line.given.near(), false);
  pass(30 * SEC);
  s.game.front(true);
  assert.deepEqual([states(), line.hurried], [['calling'], 2], 'whoever looks something up meanwhile starts no new wait');
  pass(29 * SEC);
  assert.deepEqual(states(), ['calling']);
  pass(SEC);
  assert.deepEqual(states(), ['calling', 'asleep'], 'after that there is something to do about it, and the screens hear of it without asking');
  s.game.front(false);
  s.game.front(true);
  assert.equal(s.api.game().state, 'asleep', 'it is still the same game');
  wait(-60 * MIN);
  assert.equal(s.api.game().state, 'asleep', 'nor does a clock that was put back make it a new one');
});
test('the line knows that the game is in front, also of one that came up while it stood', async (t) => {
  const { s, line } = await setup(t);
  s.game.front(true);
  line.say('away');
  assert.equal(line.given.near(), true, 'it is called again soon');
  s.game.front(false);
  assert.equal(line.given.near(), false);
});
test('a clock that is put back by months neither sets the helper spinning nor keeps the game running', async (t) => {
  const { s, line, wait } = await setup(t);
  const state = () => s.api.game().state;
  line.say('away');
  s.game.front(true);
  wait(3 * MIN);
  s.game.front(false);
  assert.equal(state(), 'asleep');
  const waits = t.mock.method(globalThis, 'setTimeout', () => ({ unref() {} }));
  for (const [back, is] of [[6 * MIN, 'asleep'], [60 * 24 * 60 * MIN, 'away']]) {
    wait(-back);
    s.api.setSettings({ gamePort: is === 'away' ? 3001 : 3000 }); // looks at everything anew
    line.say('away');
    wait(2 * SEC);
    s.game.front(false);
    assert.equal(state(), is);
  }
  const long = waits.mock.calls.map((c) => c.arguments[1]);
  assert.ok(long.length > 0 && long.every((ms) => ms <= 20 * MIN), `${long}`); // Node takes more than 24 days for no time at all
  s.game.front(true);
  assert.equal(state(), 'calling', 'and one that comes up now has just come up');
});
test('a game that was in front a short while ago is running, so it says what to do', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { s, line, wait, events, of } = await setup(t);
  const pass = (ms) => { wait(ms); t.mock.timers.tick(ms); };
  line.say('away');
  assert.equal(s.api.game().state, 'away');
  pass(5 * SEC);
  s.game.front(true);
  events.length = 0;
  pass(2 * MIN);
  assert.deepEqual(of('game').map((e) => e.what.state), ['asleep']);
  pass(30 * MIN);
  assert.equal(s.api.game().state, 'asleep', 'it still is in front');
  s.game.front(false);
  pass(9 * MIN);
  assert.equal(s.api.game().state, 'asleep');
  pass(2 * MIN);
  assert.equal(s.api.game().state, 'away');
  assert.deepEqual(of('game').map((e) => e.what.state), ['asleep', 'away'], 'and the screens hear of it without asking');
  s.game.front(false);
  assert.equal(s.api.game().state, 'away', 'something else in front is no sign of the game');
});

test('a game that answered until a moment ago has been closed, however short ago it was in front', async (t) => {
  const does = { cut: ({ line }) => line.say('away'), gone: ({ s }) => s.game.front(false), back: ({ s }) => s.game.front(true) };
  for (const evening of [['cut', 'gone'], ['gone', 'cut'], ['gone', 'back', 'cut', 'gone'], ['gone', 'back', 'gone', 'cut']]) {
    const it = await setup(t);
    it.line.say('away');
    it.s.game.front(true);
    assert.equal(it.s.api.game().state, 'calling', 'it is only starting yet');
    it.line.say('open');
    it.play(3 * SEC);
    for (const what of evening) { does[what](it); it.wait(100); assert.ok(['playing', 'away'].includes(it.s.api.game().state), `${what} of ${evening}`); }
    assert.equal(it.s.api.game().state, 'away');
    it.wait(MIN);
    it.s.game.front(true);
    it.wait(2 * MIN);
    assert.equal(it.s.api.game().state, 'asleep', 'it runs again, but does not answer');
  }
});

// --- Telling ---
test('whoever is in the middle of a game is not said to be in its main menu first', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { s, line, of, frame, wait } = await setup(t, { up: false });
  await s.api.gameKey(KEY);
  s.api.setSettings({ game: true });
  await s.game.start();
  line.say('open');
  frame();
  assert.deepEqual(of('game').map((e) => e.what.state).filter((x) => x !== 'off'), ['calling', 'playing']);
  line.say('away');
  line.say('open');
  assert.equal(of('game').at(-1).what.state, 'away', 'nothing is known yet');
  wait(SEC);
  t.mock.timers.tick(SEC);
  assert.equal(of('game').at(-1).what.state, 'menu', 'a game that says nothing for a second is in its main menu');
});
test('a new state is told at once, facts once a second, and nothing twice', async (t) => {
  const { events, of, frame, play, wait, line } = await setup(t);
  frame({ game: { state: 'loading' } });
  frame();
  line.say('away');
  assert.deepEqual(of('game').map((e) => e.what.state), ['loading', 'playing', 'away']);
  line.say('open');
  events.length = 0;
  frame();
  let far = 0;
  play(10 * SEC, () => ({ vehicle: ship(`Ship ${far++}`, 'XXXX_Other'), ...PILOT })); // a new one in every frame
  const times = of('game').map((e) => e.at);
  assert.ok(times.length >= 9 && times.length <= 11, String(times.length));
  assert.ok(times.every((x, i) => !i || x - times[i - 1] >= SEC), String(times));
  play(3 * SEC, {});
  events.length = 0;
  play(20 * SEC, {});
  assert.deepEqual(events, [], 'nothing happens, nothing is said');
  wait(-60 * MIN); // the clock was put back
  play(3 * SEC, { vehicle: CUTLASS_SEEN, motion: 'seat', role: 'crew' });
  assert.equal(of('game').at(-1).what.now.ship.name, 'Cutlass Black');
});
test('what had to wait is told a moment later, even if the game says nothing more', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { of, frame, wait } = await setup(t);
  frame();
  wait(200);
  frame({ vehicle: CUTLASS_SEEN, motion: 'seat', role: 'crew' });
  assert.equal(of('game').at(-1).what.now.ship, null);
  wait(SEC);
  t.mock.timers.tick(SEC);
  assert.equal(of('game').at(-1).what.now.ship.name, 'Cutlass Black');
});

// --- Money ---
test('an amount is written down when it is sure, after that at most every 5 seconds, always the newest', async (t) => {
  const { s, events, of, play, frame, log } = await setup(t);
  play(1900, { money: 1000 });
  assert.deepEqual([s.api.you().money, of('book').length], [null, 0]);
  play(300, { money: 1000 });
  assert.deepEqual([s.api.you().money, s.api.settings().budget, of('book').length, of('settings').length], [1000, 1000, 1, 2], 'the settings have the money and, one frame later, the place');
  const first = of('book')[0].at;
  let money = 1000;
  events.length = 0;
  for (let i = 0; i < 8; i++) play(2500, { money: money += 100 }); // a new one every two and a half seconds
  play(6 * SEC, { money });
  const times = [first, ...of('book').map((e) => e.at)];
  assert.ok(times.every((x, i) => !i || x - times[i - 1] >= 5 * SEC), String(times));
  assert.deepEqual([s.api.you().money, s.api.settings().budget, log().gained], [1800, 1800, 800]);
  assert.deepEqual(log().list.map((x) => x.money), [1000, 1800], 'the first, and of the next five minutes the newest');
  events.length = 0;
  play(60 * SEC, { money });
  frame({ money });
  assert.deepEqual(taken(events), [], 'no news');
});
test('the last amount before the game closes, or goes to its menu, is written down too', async (t) => {
  const { s, line, play, frame, events, clock, log } = await setup(t);
  play(3 * SEC, { money: 1000 });
  play(2500, { money: 5000 }); // sure, but the five seconds aren't over
  assert.equal(s.api.you().money, 1000);
  const last = clock.now;
  clock.now += 20 * SEC;
  events.length = 0;
  line.say('away');
  assert.deepEqual([s.api.you().money, log().at, taken(events).filter((x) => x === 'book').length], [5000, last, 1]);
  line.say('open');
  play(3 * SEC, { money: 6000 });
  play(2500, { money: 7000 });
  frame({ game: { state: 'menu' } });
  assert.equal(s.api.you().money, 7000);
  play(3 * SEC, { money: 7000 });
  play(2500, { money: 8000 });
  s.game.stop();
  assert.equal(s.api.you().money, 8000, 'and when the helper closes');
});
test('every connection starts a session of its own, and what is earned counts from its first amount', async (t) => {
  const { line, play, stay, wait, log, frame, clock } = await setup(t);
  play(3 * SEC, { money: 1000 });
  const began = log().since;
  stay(50, { money: 1000 });
  play(3 * SEC, { money: 6000 });
  clock.now = began + 60 * MIN;
  frame({ money: 6000 });
  assert.deepEqual([log().gained, log().since, log().at, log().perHour], [5000, began, clock.now, 5000], 'the last ten minutes brought nothing, and count');
  frame({ game: { state: 'menu' } });
  play(3 * SEC, { money: 6500 });
  assert.deepEqual([log().gained, log().since], [5500, began], 'a look at the main menu is no new session');
  line.say('away');
  wait(20 * MIN);
  line.say('open');
  play(3 * SEC, { money: 6500 });
  assert.deepEqual([log().gained, log().perHour, log().since > began], [null, null, true]);
});
test('whoever empties their money while they play begins a new session with the next amount', async (t) => {
  for (const menu of [false, true]) {
    const { s, play, frame, log } = await setup(t);
    s.api.coachMoney(500);
    play(3 * SEC, { money: 1000 });
    if (menu) frame({ game: { state: 'menu' } });
    s.api.coachSet({ money: null });
    play(10 * SEC, { money: 1000 });
    play(10 * SEC, { money: 3000 });
    assert.deepEqual([log().list.map((x) => x.money), log().gained], menu ? [[500, 1000, 3000], 2000] : [[500, 3000], null], 'what they once typed is not where this evening began');
    assert.ok(log().list[1].start);
  }
});
test('a balance that comes long after the character was not earned', async (t) => {
  const { play, stay, log } = await setup(t);
  play(33 * SEC, { money: 0 });
  play(6 * SEC, { money: 100000 });
  assert.deepEqual([log().money, log().gained, log().perHour], [100000, null, null]);
  const began = log().since;
  stay(30, { money: 100000 });
  play(3 * SEC, { money: 110000 });
  assert.deepEqual([log().gained, log().since, Math.round(log().perHour / 1000)], [10000, began, 20]);
});
test('time in which the game told nothing is no part of a session', async (t) => {
  const { play, stay, wait, frame, log } = await setup(t);
  const earned = () => [log().gained, Math.round(log().perHour / 1000)];
  play(3 * SEC, { money: 1000 });
  stay(30, { money: 1000 });
  play(3 * SEC, { money: 61000 });
  assert.deepEqual(earned(), [60000, 120]);
  wait(60 * MIN); // the computer sleeps, and the line holds
  play(3 * SEC, { money: 61000 });
  assert.deepEqual(earned(), [null, 0]);
  stay(30, { money: 61000 });
  play(3 * SEC, { money: 66000 });
  assert.deepEqual(earned(), [5000, 10]);
  frame({ game: { state: 'menu' } });
  wait(4 * 60 * MIN); // the game stands in its main menu
  play(3 * SEC, { money: 66900 });
  stay(30, { money: 66900 });
  play(3 * SEC, { money: 71900 });
  assert.deepEqual(earned(), [5000, 10]);
});
test('a clock that is put back starts a new session, and none of the next amounts gets lost', async (t) => {
  const { play, stay, wait, clock, log } = await setup(t);
  play(3 * SEC, { money: 1000 });
  stay(20, { money: 1000 });
  play(3 * SEC, { money: 2000 });
  wait(-60 * MIN);
  play(SEC, { money: 2000 });
  const began = log().since;
  assert.ok(began <= clock.now, 'not since a time that is still to come');
  for (const money of [3000, 4000, 5000]) { stay(6, { money: money - 1000 }); play(3 * SEC, { money }); }
  assert.deepEqual([log().list.map((x) => x.money), log().since, log().gained], [[1000, 2000, 2000, 3000, 4000, 5000], began, 3000]);
});
test('what the player types stays until the game has something new to say', async (t) => {
  const { s, play, frame } = await setup(t);
  play(3 * SEC, { money: 1000, crime: 2 });
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.you().told.law, s.api.you().told.live], [1000, 2, 'ArcCorp', true]);
  s.api.coachMoney(700);
  s.api.setCrime(0);
  play(20 * SEC, { money: 1000, crime: 2 });
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.you().told.money, s.api.you().told.crime], [700, 0, null, null]);
  play(6 * SEC, { money: 1100, crime: 3 });
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.you().told.money != null, s.api.you().told.law], [1100, 3, true, 'ArcCorp']);
  frame({ game: { state: 'menu' } });
  s.api.coachMoney(5);
  play(3 * SEC, { money: 1100, crime: 3 });
  assert.equal(s.api.you().money, 1100, 'whoever comes back into the universe hears it anew');
});
test('while the game tells money and CrimeStat, what is read off a page changes neither, and the rest of the page counts', async (t) => {
  const { s, line, play, log } = await setup(t);
  const read = (jobs, unsure = []) => s.takePage({ page: 'contracts', ranks: [], jobs, money: 1100000, crime: 4, unsure: unsure.map((text) => ({ text, why: 'It could not be read.' })) }); // one digit too many, and a 4 for a 0
  const known = () => { const { money, crime, told } = s.api.you(); return [money, crime, told.money != null, told.law, s.api.settings().budget, log().gained]; };
  const right = [100000, 0, true, 'ArcCorp', 100000, null];
  play(3 * SEC, { money: 100000, crime: 0 });
  assert.deepEqual([read([HAUL]).lines, known()], [['Done: Small haul'], right]);
  const nothing = read([], ['Your money', 'Your CrimeStat', 'The rank at the top']);
  assert.deepEqual([nothing.ok, nothing.unsure, known()], [false, ['The rank at the top'], right], 'nobody is asked to put in by hand what the game tells');
  assert.deepEqual(read([]), { ok: true, title: 'Nothing new here', lines: ['Your money and your CrimeStat, the game tells them by itself'], unsure: [], doubts: [] }, 'nothing went wrong on a page that shows only that');
  assert.deepEqual(nothing.doubts, [{ text: 'The rank at the top', why: 'It could not be read.' }]);
  play(3 * SEC, { money: 100000, crime: 0, place: at('Pyro', 'Pyro VI') });
  read([]);
  play(3 * SEC, { money: 100000, crime: 0 });
  assert.deepEqual(known(), right, 'nor where nobody counts crimes: back under the law it would stand there until the next one');
  line.say('away');
  read([]);
  assert.deepEqual(known(), [1100000, 4, false, null, 1100000, 1000000], 'once nobody tells, a page is all there is');
});
test('what the game hasn\'t told, a page may, even while they play', async (t) => {
  const { s, play } = await setup(t);
  const read = () => s.takePage({ page: 'contracts', ranks: [], jobs: [], money: 1100000, crime: 4, unsure: [{ text: 'Your money', why: '' }, { text: 'Your CrimeStat', why: '' }] });
  const known = () => { const { money, crime } = s.api.you(); return [money, crime]; };
  play(3 * SEC, { money: null, crime: null });
  assert.equal(s.api.game().state, 'playing');
  assert.deepEqual([read().unsure, known()], [['Your money', 'Your CrimeStat'], [1100000, 4]]);
  play(6 * SEC, { money: 5000, crime: 0, place: at('Pyro', 'Pyro VI') });
  s.api.setCrime(1);
  assert.deepEqual([read().unsure, known()], [['Your CrimeStat'], [5000, 4]], 'where nobody counts crimes only the money comes from the game');
});
test('whoever forgets the passphrase and empties money, CrimeStat and ship has nothing of the game left on the disk', async (t) => {
  const { s, dir, play, frame, stay, clock } = await setup(t);
  s.api.coachMoney(1200);
  clock.now += MIN;
  s.api.coachMoney(150000);
  clock.now += MIN;
  const FLIES = { ...PILOT, vehicle: ship('Hull C', 'MISC_Hull_C') };
  play(3 * SEC, { ...FLIES, money: 7654321, crime: 2 });
  stay(20, { ...FLIES, money: 7000123, crime: 2 });
  assert.deepEqual([s.api.settings().shipId, s.api.settings().scu, s.api.settings().at.name], ['u-hullc', 4608, 'Area 18']);
  frame({ game: { state: 'menu' } });
  s.takePage({ page: 'reputation', ranks: [], jobs: [], money: 6999999, crime: 1, unsure: [] });
  s.api.undoRead(s.api.you().reads[0].at);
  assert.equal(s.api.coach().log.list.length, 4);
  await s.api.gameForget();
  assert.equal(s.api.settings().at, null, 'the place goes with the passphrase');
  s.api.setSettings({ game: false });
  for (const empty of [() => s.api.setCrime(null), () => s.api.coachSet({ money: null }), () => s.api.coachSet({ shipId: null })]) empty();
  const { told, coach, crime } = JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8'));
  assert.deepEqual([told, crime, coach.money, coach.shipId, coach.log.map((x) => x.money), Object.keys(coach.reached)], [{}, null, null, null, [1200, 150000], ['money-100000']], 'what they typed themselves stays');
  for (const name of ['book.json', 'settings.json']) assert.doesNotMatch(fs.readFileSync(path.join(dir, name), 'utf8'), /7654321|7000123|6999999|u-hullc|4608|ArcCorp/, name);
  s.api.coachMoney(1000);
  const { log } = s.api.coach();
  assert.deepEqual(log.list.map((x) => x.money), [1200, 150000, 1000], 'and nothing of it comes back');
});
test('a milestone the game told and a page showed too is gone once both are taken back, whichever goes first', async (t) => {
  for (const order of [['empty', 'back'], ['back', 'empty']]) {
    const { s, dir, play, line, clock } = await setup(t);
    play(3 * SEC, { money: 1200000 });
    line.say('away');
    clock.now += MIN;
    s.takePage({ page: 'contracts', ranks: [], jobs: [], money: 1200001, crime: null, unsure: [] });
    const [{ at: read }] = s.api.you().reads;
    const does = { empty: () => s.api.coachSet({ money: null }), back: () => s.api.undoRead(read) };
    for (const what of order) does[what]();
    const { coach } = JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8'));
    assert.deepEqual([coach.money, coach.log, coach.reached], [null, [], {}], order.join());
  }
});
test('an amount to spend that the player chose stays, and an older reading taken back undoes nothing of this', async (t) => {
  const { s, play, clock } = await setup(t);
  s.takePage({ page: 'reputation', ranks: [], jobs: [], money: 300, crime: 1, unsure: [] });
  const [{ at: read }] = s.api.you().reads;
  clock.now += MIN;
  s.api.setSettings({ budget: 77 });
  play(3 * SEC, { money: 1000, crime: 2 });
  assert.deepEqual([s.api.you().money, s.api.settings().budget], [1000, 77]);
  s.api.undoRead(read);
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.settings().budget, s.api.coach().log.list.map((x) => x.money)], [1000, 2, 77, [1000]]);
});
test('when the line is cut, the marks say until when it was true', async (t) => {
  const { s, line, play, stay, wait, clock } = await setup(t);
  const all = { vehicle: CUTLASS_SEEN, ...PILOT, money: 1000, crime: 1 };
  /** Nothing changes for a long time, then the game closes. */
  const cut = () => { stay(40, all); const last = clock.now; wait(5 * MIN); line.say('away'); return last; };
  play(3 * SEC, all);
  const first = cut();
  assert.deepEqual(s.api.you().told, { money: first, crime: first, law: 'ArcCorp', ship: first, live: false });
  line.say('open');
  play(3 * SEC, all);
  s.api.setCrime(null);
  const second = cut();
  assert.deepEqual(s.api.you().told, { money: second, crime: null, law: null, ship: second, live: false }, 'and what the player has said since stays theirs');
});
test('whoever leaves right after something was written down has nothing more to write', async (t) => {
  const { play, frame, events, line } = await setup(t);
  play(2100, { money: 1000, crime: 1 });
  assert.equal(events.at(-1).name, 'book');
  events.length = 0;
  frame({ game: { state: 'menu' } });
  line.say('away');
  assert.deepEqual(taken(events), ['game', 'game']);
});

// --- CrimeStat ---
test('a CrimeStat is written down with the law it counts for, and without a law nothing is', async (t) => {
  const { s, play, events, of } = await setup(t);
  play(3 * SEC, { crime: 2 });
  assert.deepEqual([s.api.you().crime, s.api.you().told.law], [2, 'ArcCorp']);
  events.length = 0;
  play(10 * SEC, { crime: 0, place: at('Pyro', 'Pyro VI') });
  assert.deepEqual([s.api.you().crime, s.api.you().told.law, of('book').length, s.api.game().now.crime], [2, 'ArcCorp', 0, null], 'nobody counts crimes there');
  play(6 * SEC, { crime: 0, place: { ...at('Stanton', 'Hurston'), law: { id: 'h', name: 'Hurston Dynamics' } } });
  assert.deepEqual([s.api.you().crime, s.api.you().told.law, of('book').length], [0, 'Hurston Dynamics', 1]);
  play(3 * SEC, { crime: 0 });
  assert.deepEqual([s.api.you().crime, s.api.you().told.law, of('book').length], [0, 'ArcCorp', 2], 'the same number under another law');
});

// --- The ship ---
test('the ship they fly becomes theirs in the whole helper, once', async (t) => {
  const { s, events, play } = await setup(t);
  const flies = () => { const { shipId, scu } = s.api.settings(); return [shipId, scu, s.api.you().ship?.name ?? null]; };
  play(3 * SEC);
  s.api.setSettings({ scu: 5 });
  taken(events);
  play(SEC, { vehicle: CUTLASS_SEEN, ...PILOT });
  assert.deepEqual(flies(), [CUTLASS, 46, 'Cutlass Black']);
  assert.deepEqual(taken(events).filter((x) => x !== 'game').sort(), ['book', 'settings']);
  s.api.setSettings({ shipId: TITAN, scu: 8 });
  taken(events);
  play(5 * SEC, { vehicle: CUTLASS_SEEN, ...PILOT });
  assert.deepEqual([flies(), s.api.you().told.ship], [[TITAN, 8, 'Avenger Titan'], null], 'the one they plan with stays');
  play(SEC, { vehicle: GLADIUS_SEEN, ...PILOT });
  assert.deepEqual(flies(), [GLADIUS, 8, 'Gladius'], 'one without a hold leaves the cargo space alone');
  play(SEC, { vehicle: CUTLASS_SEEN, ...PILOT });
  assert.deepEqual(flies(), [CUTLASS, 46, 'Cutlass Black']);
});
/** The small world with a ship that takes modules. */
const modular = () => { const r = lists(); const { wikiVehicles } = r; for (const [uuid, slug, cargo, medical = null] of [['g', 'rsi-galaxy', 64], ['g-cargo', 'rsi-galaxy-temp-cargo', 720], ['g-med', 'rsi-galaxy-temp-medical', 68, 'T3']]) wikiVehicles.push({ ...wikiVehicles.at(-1), uuid, name: 'Galaxy', slug, cargo, medical }); return r; };
const GALAXY_SEEN = ship('RSI Galaxy', 'RSI_Galaxy');
test('a class that names the module of the ship is enough: nobody is asked', async (t) => {
  const { s, play, now } = await setup(t, { data: modular() });
  play(3 * SEC, { vehicle: ship('RSI Galaxy', 'RSI_Galaxy_Temp_Cargo'), ...PILOT });
  assert.deepEqual([now().ship.id, now().ship.cargo, s.api.settings().shipId, s.api.settings().scu, s.api.you().ship.module], ['g-cargo', 720, 'g-cargo', 720, 'g-cargo']);
});
test('a module the game does not name is said once, counts at once, and stays through other ships and a new start', async (t) => {
  const { s, dir, play, now } = await setup(t, { data: modular() });
  const flies = () => [now().ship.id, now().ship.cargo, s.api.settings().shipId, s.api.settings().scu, s.api.you().ship.module];
  play(3 * SEC, { vehicle: GALAXY_SEEN, ...PILOT });
  assert.deepEqual(flies(), ['g', 64, 'g', 64, null], 'nobody has said it yet');
  assert.deepEqual(s.api.you().ship.modules.map((m) => m.name), ['No module', 'Cargo module', 'Medical module']);
  s.api.setModule('g-cargo');
  assert.deepEqual(flies(), ['g-cargo', 720, 'g-cargo', 720, 'g-cargo'], 'before the next word of the game');
  assert.ok(s.api.you().told.ship, 'it is still the ship the game named');
  play(5 * SEC, { vehicle: GALAXY_SEEN, ...PILOT });
  play(SEC, { vehicle: TITAN_SEEN, ...PILOT });
  assert.deepEqual([s.api.settings().shipId, s.api.settings().scu, s.api.you().ship.modules], [TITAN, 8, null]);
  play(SEC, { vehicle: GALAXY_SEEN, ...PILOT });
  assert.deepEqual(flies(), ['g-cargo', 720, 'g-cargo', 720, 'g-cargo']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')).modules, { g: 'g-cargo' });
  s.api.setModule('g');
  assert.deepEqual(flies(), ['g', 64, 'g', 64, 'g'], 'without one is an answer too');
  const again = await setup(t, { data: modular(), book: { modules: { g: 'g-med', x: 5 } } });
  again.play(3 * SEC, { vehicle: GALAXY_SEEN, ...PILOT });
  assert.deepEqual([again.s.api.settings().shipId, again.s.api.settings().scu], ['g-med', 68]);
});
test('a ship with a module that somebody picks to plan with is remembered, and what is no such ship says nothing', async (t) => {
  const { s, play } = await setup(t, { data: modular() });
  s.api.coachSet({ shipId: 'g-cargo' });
  play(3 * SEC, { vehicle: GALAXY_SEEN, ...PILOT });
  assert.deepEqual([s.api.settings().shipId, s.api.settings().scu], ['g-cargo', 720]);
  for (const odd of [TITAN, 'nothing', null, undefined, {}]) s.api.setModule(odd);
  assert.deepEqual([s.api.settings().shipId, s.api.settings().scu], ['g-cargo', 720]);
});
test('a ship that somebody else flies, a car, or one nobody knows changes nothing', async (t) => {
  const { s, events, play } = await setup(t);
  play(3 * SEC);
  taken(events);
  for (const what of [{ role: 'gunner' }, { role: 'crew' }, { role: '' }]) play(SEC, { vehicle: CUTLASS_SEEN, motion: 'seat', ...what });
  play(SEC, { vehicle: { ...CUTLASS_SEEN, type: 'ground' }, ...PILOT });
  play(SEC, { vehicle: ship('Prototype X', 'XXXX_Prototype'), ...PILOT });
  assert.deepEqual([s.api.settings().shipId, taken(events).filter((x) => x !== 'game')], ['', []]);
});
test('in a ship nobody knows the last one is still there to plan with, and the one the game names is the ship they are in', async (t) => {
  const { s, events, play } = await setup(t);
  const has = () => { const { ship: own, told } = s.api.you(); return [own.name, told.ship != null, s.api.settings().shipId]; };
  play(3 * SEC, { vehicle: TITAN_SEEN, ...PILOT });
  play(SEC, { vehicle: CUTLASS_SEEN, motion: 'seat', role: 'crew' });
  play(SEC, { vehicle: { ...CUTLASS_SEEN, type: 'ground' }, ...PILOT });
  assert.deepEqual(has(), ['Avenger Titan', true, TITAN], 'a guest, or somebody in a car, still has their own');
  taken(events);
  play(5 * SEC, { vehicle: ship('Prototype X', 'XXXX_Prototype'), ...PILOT });
  assert.deepEqual([has(), taken(events).filter((x) => x !== 'game')], [['Prototype X', false, TITAN], ['book']], 'the jobs are held against it, so it is named');
  play(SEC, { vehicle: TITAN_SEEN, ...PILOT });
  assert.deepEqual(has(), ['Avenger Titan', true, TITAN]);
});
test('the copy of a ship that the game made for its computer players has no hold, and is nobody\'s own', async (t) => {
  const { s, play, now } = await setup(t);
  play(3 * SEC, { vehicle: TITAN_SEEN, ...PILOT });
  for (const model of ['DRAK_Cutlass_Black_Unmanned_NineTails', 'DRAK_Cutlass_Black_PU_AI_CIV', 'DRAK_Cutlass_Black_AI_Super']) {
    play(SEC, { vehicle: ship('Cutlass Black', model), ...PILOT });
    assert.deepEqual(now().ship, { id: CUTLASS, name: 'Cutlass Black', cargo: null, pilot: true }, model);
    assert.deepEqual([s.api.settings().shipId, s.api.settings().scu, s.api.you().told.ship], [TITAN, 8, null], model);
  }
  play(SEC, { vehicle: CUTLASS_SEEN, ...PILOT });
  assert.deepEqual([now().ship.cargo, s.api.settings().shipId, s.api.settings().scu], [46, CUTLASS, 46]);
});
test('a ship that comes with new data is known from then on', async (t) => {
  const net = { refresh: async (cache) => { const { wikiVehicles } = lists(); cache.write('wikiVehicles', [...wikiVehicles, { ...wikiVehicles.at(-1), uuid: 'u-new', name: 'Prototype X', slug: 'xxxx-prototype', cargo: 12 }]); return [{ name: 'wikiVehicles', ok: true, fetched: true }]; } };
  const { s, play, now, of, wait } = await setup(t, { net });
  const what = { vehicle: ship('Prototype X', 'XXXX_Prototype'), ...PILOT };
  play(3 * SEC, what);
  assert.deepEqual([now().ship.id, s.api.settings().shipId], [null, '']);
  wait(SEC);
  await s.api.refresh();
  assert.equal(of('game').at(-1).what.now.ship.id, 'u-new', 'the screens hear of it at once');
  play(SEC, what);
  assert.deepEqual([now().ship.id, now().ship.cargo, s.api.settings().shipId, s.api.settings().scu], ['u-new', 12, 'u-new', 12]);
});

test('all that is new in one frame is one save and one event', async (t) => {
  const { events, play } = await setup(t);
  const saves = t.mock.method(fs, 'renameSync');
  const saved = () => { const names = saves.mock.calls.map((c) => path.basename(c.arguments[1])).sort(); saves.mock.resetCalls(); return names; };
  play(2 * SEC, { crime: 1, money: 1000 });
  assert.deepEqual(saved(), []);
  play(SEC / 10, { crime: 1, money: 1000 });
  assert.deepEqual([taken(events).filter((x) => x !== 'game').sort(), saved()], [['book', 'settings'], ['book.json', 'settings.json']]);
  play(SEC, { crime: 1, money: 1000 });
  assert.deepEqual([taken(events).filter((x) => x !== 'game'), saved()], [['settings'], ['settings.json']], 'the place goes into the same file, so it comes with the next one');
});

// --- Where they are ---
test('the place goes with the passphrase, also out of the way that began there', async (t) => {
  const { s, dir, line, play, of } = await setup(t);
  const known = () => ['book', 'settings'].filter((name) => fs.readFileSync(path.join(dir, `${name}.json`), 'utf8').includes('Area 18'));
  play(3 * SEC);
  s.api.follow({ kind: 'way', stops: [{ place: 'Port Tressler, microTech', system: 'Stanton' }] });
  s.api.stepDone();
  assert.deepEqual(known(), ['book', 'settings']);
  line.say('away');
  const before = of('book').length;
  await s.api.gameForget();
  assert.deepEqual([known(), of('book').length - before, s.api.followed().title, s.api.followed().n], [[], 1, 'Fly to Port Tressler', 2]);
  s.api.stepDone({ undo: true });
  assert.deepEqual(known(), []);
  await s.api.gameForget();
  assert.equal(of('book').length - before, 1, 'and nothing more happens');
});
test('whoever deletes what the game told has it out of the memory, too', async (t) => {
  const { s, line, play } = await setup(t);
  const { id } = s.api.search('Agricium').find((e) => e.kind === 'commodity');
  const last = () => [s.api.entry(id).here?.place ?? null, s.api.settings().at?.name ?? null];
  play(3 * SEC);
  line.say('away');
  assert.deepEqual(last(), ['Area 18, ArcCorp', 'Area 18']);
  await s.api.forget('told');
  assert.deepEqual([last(), s.api.entry(id).hereAt], [[null, null], null], 'where they were a moment ago, too');
  line.say('open');
  play(3 * SEC);
  assert.deepEqual(last(), ['Area 18, ArcCorp', 'Area 18'], 'what the game says after that counts again');
  await s.api.forget('told');
  const said = swallow(t);
  line.say('away');
  assert.deepEqual([last(), said], [[null, null], []], 'cut off before it could say so once more');
});
test('the place they are in is written down, for the time when the game is closed', async (t) => {
  const data = lists();
  sold(data, 211, { planet_name: 'Hurston', space_station_name: 'HUR-L1 Green Glade Station' });
  const { s, line, clock, play, stay } = await setup(t, { data });
  const last = () => s.api.settings().at;
  assert.equal(last(), null);
  play(3 * SEC);
  assert.deepEqual([last(), clock.now - last().seen < SEC], [{ place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'game', seen: last().seen }, true]);
  play(6 * SEC, { place: at('Stanton', 'microTech', 'Port Tressler') });
  assert.deepEqual([last().place, last().name], ['Port Tressler, microTech', 'Port Tressler']);
  play(6 * SEC, { place: at('Stanton') });
  assert.equal(last().name, 'Port Tressler', 'between the planets there is no other');
  play(6 * SEC, { place: at('Stanton', 'HUR-L1 Green Glade Station') });
  assert.deepEqual([last().place, last().name], ['HUR-L1 Green Glade Station, Hurston', 'HUR-L1'], 'by the short name every page has for it');
  const wreck = { place: at('Stanton', 'Crusader', 'Daymar', 'Wreck of the Persephone') };
  play(6 * SEC, wreck);
  assert.deepEqual([last().place, last().name], ['Daymar, Crusader', 'Daymar'], 'nobody knows that wreck, but the moon it lies on');
  s.api.setSettings({ at: { place: 'Lorville, Hurston', name: 'Lorville', system: 'Stanton', by: 'you', seen: clock.now } });
  play(6 * SEC, wreck);
  assert.equal(last().name, 'Lorville', 'what they say themselves stays as long as they go nowhere');
  stay(5, wreck);
  const here = clock.now;
  line.say('away');
  assert.deepEqual(last(), { place: 'Daymar, Crusader', name: 'Daymar', system: 'Stanton', by: 'game', seen: here }, 'and in the end the game knows better, and until when');
});
test('nothing is written about a place while the game is in its menu or closed', async (t) => {
  const { line, frame, play, wait, events } = await setup(t);
  play(3 * SEC);
  line.say('away');
  events.length = 0;
  line.say('open');
  for (let i = 0; i < 40; i++) { wait(SEC); frame({ game: { state: 'menu' } }); }
  line.say('away');
  assert.deepEqual(events.filter((e) => e.name === 'settings'), []);
});

// --- The way they follow ---
test('the job that the game tracks goes on where the game is, not at its first step', async (t) => {
  const { s, play, of, line, wait } = await setup(t);
  const about = s.api.mission;
  s.api.mission = (id) => { const m = about(id); return m && { ...m, steps: [{ draw: 'take', big: 'Take the job', small: 'F1, Contracts' }, { draw: 'crate', way: 'up', big: 'Load the boxes', small: null }, { draw: 'crate', way: 'down', big: 'Hand it over', small: 'where the contract says' }] }; };
  let revision = 1;
  const plays = (step, id = HAUL) => { revision++; const now = { revision, details: { id, title: 'Small haul to Area18', from: 'Covalex', step, done: 0, total: 1, endsAt: null } }; play(2 * SEC, () => ({ job: now })); };
  const card = (f) => [f.kind, f.title, f.step.title, f.n, f.of, f.step.how, !!f.tracked];
  plays('Pick up 5 SCU of Agricium');
  assert.deepEqual(card(s.api.follow({ kind: 'job', id: HAUL })), ['job', 'Small haul', 'Load the boxes', 2, 3, ['Pick up 5 SCU of Agricium'], true], 'it is taken, and what the game asks for stands below');
  const told = of('followed').length;
  plays('Deliver 3/5 SCU of Agricium to Area18');
  assert.deepEqual([card(of('followed').at(-1).what), of('followed').length - told], [['job', 'Small haul', 'Deliver 2 more SCU of Agricium to Area18', 3, 3, ['3 of 5 delivered'], true], 1]);
  const first = s.api.first();
  assert.deepEqual([first.kind, first.job.todo.left, first.more.some((x) => x.kind === 'follow')], ['job', 2, false], 'Home says how much is left');
  plays('Deliver 1/9 SCU of Tin to Lorville', 'another');
  assert.deepEqual(card(s.api.followed()), ['job', 'Small haul', 'Hand it over', 3, 3, ['where the contract says'], false], 'another one is tracked: what is behind them stays so');
  line.say('away'); wait(MIN);
  assert.equal(s.api.followed().n, 3, 'and so it does when the game is closed');
});

/** Stands in for the part that knows how to get somewhere. */
const legs = ({ stops, amounts }) => ({
  stops: stops.map(({ place, system }) => ({ place, system, short: place.split(',')[0], title: `Fly to ${place}`, here: false, flight: null })), from: null, follow: { kind: 'way', id: 'w-1', stops, amounts },
  steps: stops.flatMap(({ system, buy, sell = {}, to }, stop) => [['route'], ...(system === 'Pyro' ? [['jump', 'jump']] : []), ['fly', 'place', to], ['land', 'landed'], [buy ? 'buy' : 'sell']].map(([kind, doneBy = null, end]) => (
    { kind, title: kind, how: [], keys: [], doneBy, sign: null, stop, ...(end && { to: end }), lines: ['buy', 'sell'].includes(kind) ? Object.entries(buy ?? sell).map(([id, sum]) => ({ id, name: id, amount: 1, sum })) : [] }))),
});
const flown = (landed, ...path) => ({ vehicle: { ...CUTLASS_SEEN, landed }, ...PILOT, place: at(...path) });
async function following(t, stops) {
  const made = await setup(t);
  made.s.api.way = legs;
  made.play(3 * SEC);
  made.s.api.follow({ kind: 'way', stops });
  made.events.length = 0;
  return { ...made, lit: () => { const f = made.s.api.followed(); return f && [f.step.title, f.n]; } };
}
const TRESSLER = { place: 'Port Tressler, microTech', system: 'Stanton' };
test('whoever lands where they want to go has done the steps up to there', async (t) => {
  const { s, play, of, lit } = await following(t, [TRESSLER, { place: 'Ruin Station, Pyro VI', system: 'Pyro' }]);
  play(6 * SEC, flown(false, 'Stanton', 'microTech'));
  assert.deepEqual([lit(), of('followed').length], [['route', 1], 0], 'the planet is not the station');
  play(6 * SEC, flown(false, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual([lit(), of('followed').map((e) => e.what.n), of('ticked').map((e) => e.what)], [['land', 3], [3], [[{ id: null, title: 'route' }, { id: null, title: 'fly' }]]], 'they are there and still in the air');
  play(6 * SEC, flown(true, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual([lit(), of('followed').map((e) => e.what.n)], [['sell', 4], [3, 4]]);
  s.api.stepDone({ undo: true });
  play(6 * SEC, flown(true, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual(lit(), ['land', 3], '"Not yet" holds as long as nothing else happens');
  s.api.stepDone();
  s.api.stepDone();
  play(6 * SEC, flown(false, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual(lit(), ['route', 5], 'the first stop is behind them');
  play(6 * SEC, flown(false, 'Pyro', 'Pyro VI'));
  assert.deepEqual(lit(), ['fly', 7], 'through the jump point');
  play(6 * SEC, { place: at('Pyro', 'Pyro VI', 'Ruin Station') });
  assert.deepEqual(lit(), ['sell', 9], 'on foot they have landed, whoever flew');
});
test('what the game says of the money is all they have, whatever is ticked and by whom', async (t) => {
  const { s, play } = await following(t, [{ ...TRESSLER, buy: { food: 4000, gun: 500 } }, { place: 'Orison', system: 'Stanton', sell: { food: 9000 } }]);
  const has = () => { const { now, after, end } = s.api.followed().money; return [now, after, end]; };
  play(6 * SEC, { ...flown(true, 'Stanton', 'microTech', 'Port Tressler'), money: 10000 });
  assert.deepEqual(has(), [10000, 5500, 14500]);
  play(6 * SEC, { ...flown(true, 'Stanton', 'microTech', 'Port Tressler'), money: 6000 });
  assert.deepEqual([s.api.followed().step.lines.map((l) => l.done), has()], [[true, false], [6000, 5500, 14500]], 'the game showed that the food was bought');
  s.api.stepDone();
  assert.deepEqual(has(), [6000, 6000, 15000], 'they say the gun, too, and the game does not');
  s.api.setSettings({ game: false });
  assert.deepEqual(has(), [6000, 6000, 15000], 'and that sum is the one that counts from then on');
});
test('whoever comes to a jump gate has flown there, whether something is sold at the gate or not', async (t) => {
  for (const shop of [true, false]) {
    const data = lists();
    sold(data, 209, { star_system_name: 'Pyro', planet_name: 'Pyro VI', space_station_name: 'Ruin Station' });
    if (shop) sold(data, 210, { space_station_name: 'Pyro Gateway (Stanton)' });
    const point = (name, system, x) => ({ name, system, x, y: 0, z: 0 });
    data.gameMap.places.push(point('Area18', 'Stanton', 5), point('Pyro Gateway', 'Stanton', 9), point('Stanton Gateway', 'Pyro', 0), point('Ruin Station', 'Pyro', 4));
    const { s, play, of } = await setup(t, { data });
    const lit = () => { const { n, step } = s.api.followed(); return [n, step.title]; };
    play(3 * SEC);
    s.api.follow({ kind: 'way', stops: [{ place: 'Ruin Station, Pyro VI', system: 'Pyro' }] });
    assert.deepEqual(lit(), [1, 'Plan the route to Pyro Gateway (Stanton)']);
    play(6 * SEC, flown(false, 'Stanton'));
    assert.equal(lit()[0], 1, 'on the way to it they are not there');
    play(6 * SEC, flown(false, 'Stanton', 'Pyro Gateway'));
    assert.deepEqual([lit(), of('ticked').at(-1)?.what.map((x) => x.title)], [[3, 'Fly through the jump tunnel to Pyro'], ['Plan the route to Pyro Gateway (Stanton)', 'Fly to Pyro Gateway (Stanton)']]);
    play(6 * SEC, flown(false, 'Pyro', 'Stanton Gateway'));
    assert.deepEqual(lit(), [4, 'Plan the route to Ruin Station']);
  }
});
test('of a mining area the point they fly to counts, by the name the game has for it', async (t) => {
  const CAVE = { place: 'Derelict Outpost (Adir), caves', system: 'Stanton', to: { place: 'Derelict Outpost, Adir', system: 'Stanton' } };
  const { play, lit } = await following(t, [CAVE, { place: 'microTech', system: 'Stanton', to: { place: 'microTech', system: 'Stanton' } }, { place: 'Aaron Halo', system: 'Stanton', to: { place: 'Stanton', system: 'Stanton' } }]);
  play(6 * SEC, flown(false, 'Stanton', 'Vuur', 'Derelict Outpost'));
  assert.deepEqual(lit(), ['route', 1], 'on another moon there is one of the same name');
  play(6 * SEC, flown(false, 'Stanton', 'Adir'));
  assert.deepEqual(lit(), ['route', 1], 'somewhere on that moon is not there yet');
  play(6 * SEC, flown(false, 'Stanton', 'Adir', 'Derelict Outpost'));
  assert.deepEqual(lit(), ['land', 3]);
  play(6 * SEC, flown(true, 'Stanton', 'Adir', 'Derelict Outpost'));
  assert.deepEqual(lit(), ['sell', 4]);
  play(6 * SEC, flown(true, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual(lit(), ['sell', 4], 'a station of a planet is not on it');
  play(6 * SEC, flown(false, 'Stanton', 'MicroTech', 'Some valley'));
  assert.deepEqual(lit(), ['land', 7], 'wherever on it they are');
  play(6 * SEC, flown(true, 'Stanton', 'MicroTech', 'Some valley'));
  play(6 * SEC, flown(false, 'Stanton', 'ArcCorp'));
  assert.deepEqual(lit(), ['sell', 8], 'the list has the star as a point of the belt, and nobody comes to that');
  play(6 * SEC, flown(false, 'Stanton', 'Aaron Halo'));
  assert.deepEqual(lit(), ['land', 11], 'a belt has one name for all of its points');
});
test('a way that ends with the landing is over then, and what waited is on again', async (t) => {
  const { s, play, of } = await following(t, [TRESSLER]);
  s.api.way = (o) => ({ ...legs(o), steps: legs(o).steps.slice(0, 3) });
  play(6 * SEC, flown(true, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual([s.api.followed(), of('followed').at(-1).what], [null, null]);
});
test('whoever flies on is done with the stop before, but only the player says that something is sold', async (t) => {
  const { s, play, of, lit } = await following(t, [{ ...TRESSLER, sell: { 'commodity|agricium': 96000 } }, { place: 'Area 18, ArcCorp', system: 'Stanton' }]);
  s.api.setSettings({ selling: 'commodity|agricium:1' });
  play(6 * SEC, flown(true, 'Stanton', 'ArcCorp', 'Area18'));
  assert.deepEqual(lit(), ['route', 1], 'the second stop does not count before the first one');
  play(6 * SEC, flown(true, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual(lit(), ['sell', 4]);
  play(6 * SEC, flown(true, 'Stanton', 'ArcCorp', 'Area18'));
  assert.deepEqual([lit(), of('ticked').at(-1).what.map((x) => x.title), s.api.settings().selling], [['sell', 8], ['sell', 'route', 'fly', 'land'], 'commodity|agricium:1']);
  assert.deepEqual([s.api.stepDone({ undo: true }).n, s.api.stepDone().n, s.api.settings().selling], [4, 5, '']);
});
test('as soon as about as much money is gone as the goods cost, they are bought', async (t) => {
  const { play, lit, of } = await following(t, [{ ...TRESSLER, buy: { 'commodity|agricium': 96000 } }, { place: 'Area 18, ArcCorp', system: 'Stanton' }]);
  const there = flown(true, 'Stanton', 'microTech', 'Port Tressler');
  play(6 * SEC, there);
  assert.deepEqual(lit(), ['buy', 4]);
  play(6 * SEC, { ...there, money: 214000 });
  assert.deepEqual(lit(), ['buy', 4], 'that was a drink');
  play(6 * SEC, { ...there, money: 214000 - 98500 });
  assert.deepEqual([lit(), of('ticked').at(-1).what], [['route', 5], [{ id: null, title: 'buy' }]]);
});
test('of several things the one is bought that costs as much, or all of them when it is about the sum', async (t) => {
  const { s, play, lit, of } = await following(t, [{ ...TRESSLER, buy: { gun: 4000, metal: 96000 } }]);
  const there = flown(true, 'Stanton', 'microTech', 'Port Tressler');
  const bought = () => s.api.followed().steps.at(-1).lines.map((l) => l.done);
  play(6 * SEC, { ...there, money: 214000 });
  play(6 * SEC, { ...there, money: 210100 });
  assert.deepEqual([lit(), bought(), of('ticked').at(-1).what], [['buy', 4], [true, false], [{ id: null, title: 'gun' }]]);
  s.api.stepDone({ undo: true });
  assert.deepEqual(bought(), [false, false]);
  play(6 * SEC, { ...there, money: 110600 });
  assert.deepEqual([s.api.followed(), of('ticked').at(-1).what], [null, [{ id: null, title: 'buy' }]]);
});
test('money that is spent somewhere else buys nothing at the stop they are on the way to', async (t) => {
  const { s, play } = await following(t, [{ ...TRESSLER, buy: { gun: 4600 } }]);
  const bought = () => s.api.followed()?.steps.at(-1).done ?? 'all done';
  play(6 * SEC, { ...flown(true, 'Stanton', 'ArcCorp', 'Area18'), money: 200000 });
  play(6 * SEC, { ...flown(true, 'Stanton', 'ArcCorp', 'Area18'), money: 195400 });
  assert.equal(bought(), false);
  play(6 * SEC, { place: null, money: 190800 });
  assert.equal(bought(), false, 'and on the way it is not there either');
  play(6 * SEC, { ...flown(true, 'Stanton', 'microTech', 'Port Tressler'), money: 190800 });
  play(6 * SEC, { ...flown(true, 'Stanton', 'microTech', 'Port Tressler'), money: 186200 });
  assert.equal(bought(), 'all done');
});
test('a run is ticked as bought and keeps its load, however little money that leaves', async (t) => {
  const { s, play, of } = await setup(t, { settings: { shipId: CUTLASS, scu: 46 } });
  const [id, there] = ['commodity|agricium', { ...flown(true, 'Stanton', 'Hurston') }];
  play(6 * SEC, { ...there, money: 400000 });
  s.api.follow({ kind: 'run', id: `${id}:75:12`, amounts: { [id]: 30 } });
  const has = () => { const { steps, money } = s.api.followed(); return [...steps.flatMap((x) => x.lines).map((l) => [l.kind, l.amount, l.sum, l.done]), Object.values(money)]; };
  assert.deepEqual(has(), [['buy', 30, 240000, false], ['sell', 30, 285000, false], [400000, 160000, 445000]]);
  play(6 * SEC, { ...there, money: 160000 });
  assert.deepEqual([has(), of('ticked').length], [[['buy', 30, 240000, true], ['sell', 30, 285000, false], [160000, 160000, 445000]], 1], 'the rest pays for 20 SCU');
  play(6 * SEC, { ...there, money: 90000 });
  s.api.setSettings({ scu: 10 });
  assert.deepEqual(has(), [['buy', 30, 240000, true], ['sell', 30, 285000, false], [90000, 90000, 375000]], 'whatever they spend or fly after that, it lies in the hold');
});
test('a shop that has less than planned: what was paid says how much it was, the run goes on with that, and more of it is added', async (t) => {
  const { s, play, of } = await setup(t, { settings: { shipId: CUTLASS, scu: 46 } });
  const [id, there] = ['commodity|agricium', { ...flown(true, 'Stanton', 'Hurston') }]; const run = `${id}:75:12`;
  const has = () => { const f = s.api.followed(); return [...f.steps.flatMap((x) => x.lines).map((l) => [l.kind, l.amount, l.done]), f.plan]; };
  play(6 * SEC, { ...there, money: 400000 }); s.api.follow({ kind: 'run', id: run, amounts: { [id]: 30 } });
  play(6 * SEC, { ...there, money: 399000 }); assert.deepEqual(has(), [['buy', 30, false], ['sell', 30, false], null], 'that was a drink');
  play(6 * SEC, { ...there, money: 319000 }); assert.deepEqual(has(), [['buy', 10, true], ['sell', 10, false], 30], '80,000 of 240,000 are 10 of 30 SCU');
  assert.match(of('ticked').at(-1).what.at(-1).says, /10 of 30 SCU/); assert.ok(s.api.shelf(run), 'the next runs do not count on that shelf');
  play(6 * SEC, { ...there, money: 318500 }); assert.deepEqual(has()[0], ['buy', 10, true], 'the loading is no cargo');
  play(6 * SEC, { ...there, money: 238500 }); assert.deepEqual(has(), [['buy', 20, true], ['sell', 20, false], 30]);
  play(6 * SEC, { ...there, money: 158500 }); assert.deepEqual(has(), [['buy', 30, true], ['sell', 30, false], null], 'now it is all they wanted'); assert.equal(s.api.shelf(run), false);
  play(6 * SEC, { ...there, money: 78500 }); assert.deepEqual(has()[0], ['buy', 30, true], 'and what comes after that is something else');
  s.api.stepDone({ undo: true }); assert.deepEqual(has()[0], ['buy', 20, true]); s.api.stepDone({ undo: true }); s.api.stepDone({ undo: true }); assert.deepEqual([has(), s.api.shelf(run)], [[['buy', 30, false], ['sell', 30, false], null], false], 'Not yet takes all of it back');
});
test('what is bought elsewhere is no part of the run, a dearer price than reported still is, and the player can put the amount right', async (t) => {
  const { s, play } = await setup(t, { settings: { shipId: CUTLASS, scu: 46 } }); const id = 'commodity|agricium'; const run = `${id}:75:12`; const there = flown(true, 'Stanton', 'Hurston'); const away = flown(true, 'Stanton', 'ArcCorp', 'Area18');
  const buy = () => { const [l] = s.api.followed().steps.flatMap((x) => x.lines); return [l.amount, l.done]; };
  play(6 * SEC, { ...away, money: 500000 }); s.api.follow({ kind: 'run', id: run, amounts: { [id]: 30 } }); play(6 * SEC, { ...away, money: 420000 }); assert.deepEqual(buy(), [30, false]);
  play(6 * SEC, { ...there, money: 420000 }); play(6 * SEC, { ...there, money: 120000 }); assert.deepEqual(buy(), [30, true], 'a quarter more than the report said');
  s.api.stepDone({ undo: true }); play(6 * SEC, { ...there, money: 40000 }); assert.deepEqual(buy(), [10, true]); s.api.follow({ kind: 'run', id: run, amounts: { [id]: 12 } }); assert.deepEqual([buy(), s.api.followed().plan], [[12, true], null]);
});
test('a shelf that was found empty ends the run and stays out of the others, until a newer report or two hours later', async (t) => {
  const { s, wait: tick, play } = await setup(t, { settings: { shipId: CUTLASS, scu: 46, budget: 400000 } }); const run = 'commodity|agricium:75:12'; const there = flown(true, 'Stanton', 'Hurston'); play(6 * SEC, { ...there, money: 400000 });
  const from = () => s.api.runs({ id: 'commodity|agricium', all: true }).rows.some((r) => r.key.startsWith('commodity|agricium:75:')); assert.ok(from()); s.api.shelf(run, true); assert.equal(from(), false); assert.equal(s.api.run(run).gone.why, 'found'); assert.equal(s.api.run(run, { amount: 10, bought: true }).gone, null, 'what lies in the hold is sold all the same');
  s.api.shelf(run, false); assert.ok(from()); s.api.shelf(run, true); tick(2 * 3600 * SEC + SEC); assert.ok(from());
});
test('a place of the same name in another star system is another one, and without a way nothing is ticked', async (t) => {
  const { s, play, lit, of } = await following(t, [{ place: 'Port Tressler, microTech', system: 'Pyro' }]);
  play(6 * SEC, flown(true, 'Stanton', 'microTech', 'Port Tressler'));
  assert.deepEqual(lit(), ['route', 1]);
  s.api.unfollow();
  play(6 * SEC, flown(true, 'Stanton', 'ArcCorp', 'Area18'));
  assert.deepEqual([s.api.followed(), of('followed').length], [null, 1]);
});

// --- "Guide me" ---
const GUIDE = { coach: { asked: true, level: 'new' } };
test('steps of the guide tick themselves off when the game has seen them done', async (t) => {
  const { s, of, play, events } = await setup(t, { book: GUIDE });
  const steps = () => Object.fromEntries(s.api.coachPath().flatMap((x) => x.steps).map((x) => [x.id, x.state]));
  const isDone = (ids) => ids.every((id) => steps()[id] === 'done');
  const ground = { vehicle: { ...CUTLASS_SEEN, landed: true }, ...PILOT };
  play(3 * SEC);
  assert.deepEqual(of('ticked'), []);
  events.length = 0;
  play(SEC, ground);
  assert.deepEqual(of('ticked').map((e) => e.what), [BOARDED.map((id) => ({ id, title: s.api.coachPath().flatMap((x) => x.steps).find((x) => x.id === id).title }))]);
  assert.equal(of('book').length, 1, 'with the ship in one');
  assert.ok(isDone(BOARDED));
  s.api.coachStep('board-ship', 'undo');
  s.api.coachStep('take-off', 'skip');
  play(6 * SEC, ground);
  play(6 * SEC, { vehicle: { ...CUTLASS_SEEN, landed: false }, ...PILOT });
  assert.deepEqual([steps()['board-ship'], steps()['take-off']], ['done', 'skipped'], 'they took off, so they have boarded. What they skipped stays skipped');
  play(6 * SEC, { vehicle: { ...CUTLASS_SEEN, landed: false, travel: { state: 'traveling', to: null, seconds: 60 } }, ...PILOT });
  assert.ok(isDone(['climb-away', 'first-jump']));
  assert.equal(steps().land, 'open');
  play(6 * SEC, ground);
  assert.deepEqual([steps().land, of('ticked').at(-1).what.map((x) => x.id)], ['done', ['land']]);
});
test('one "Not yet" takes back all that the game has ticked at one moment', async (t) => {
  const { s, play } = await setup(t, { book: GUIDE });
  s.api.coachStep(s.api.coach().step.id, 'done');
  const { step, done } = s.api.coach();
  play(3 * SEC, { vehicle: { ...CUTLASS_SEEN, landed: true }, ...PILOT });
  assert.equal(s.api.coach().done, done + BOARDED.length);
  s.api.stepDone({ undo: true });
  assert.deepEqual([s.api.coach().step.id, s.api.coach().done, s.api.followed().step.id], [step.id, done, step.id]);
});
test('a step the player takes back stays open, and nothing new is no event', async (t) => {
  const { s, of, play, line } = await setup(t, { book: GUIDE });
  const ground = { vehicle: { ...CUTLASS_SEEN, landed: true }, ...PILOT };
  play(3 * SEC, ground);
  s.api.coachStep('board-ship', 'undo');
  play(3 * SEC, ground);
  const states = () => BOARDED.map((id) => s.api.coachPath().flatMap((x) => x.steps).find((x) => x.id === id).state);
  assert.deepEqual([states(), of('ticked').length], [Array(4).fill('open'), 1], 'all of them came at one moment, so they go together, too');
  line.say('away');
  line.say('open');
  play(3 * SEC, ground);
  assert.deepEqual([states(), of('ticked').at(-1).what.map((x) => x.id)], [Array(4).fill('done'), BOARDED], 'the next time they play they have done it again');
  const done = await setup(t, { book: { coach: { asked: true, level: 'new', done: BOARDED, shipId: CUTLASS }, told: { shipId: CUTLASS } } });
  done.play(3 * SEC);
  done.events.length = 0;
  done.play(SEC, ground);
  assert.deepEqual([done.of('ticked'), done.of('book')], [[], []]);
});
test('without the guide nothing is ticked, and as soon as it is on it knows what the player has done', async (t) => {
  const { s, of, play } = await setup(t);
  const seated = { vehicle: CUTLASS_SEEN, ...PILOT };
  play(3 * SEC, seated);
  assert.deepEqual([of('ticked'), s.api.coach().done], [[], 0]);
  s.api.coachSet({ asked: true, level: 'new' });
  play(SEC, seated);
  assert.deepEqual(of('ticked').map((e) => e.what.map((x) => x.id)), [BOARDED]);
});

// --- A job that runs out ---
test('ten minutes before the tracked job runs out it says so, once', async (t) => {
  const { of, play, wait, frame, clock, line } = await setup(t);
  const notes = () => of('note').map((e) => e.what);
  const endsAt = clock.now + 30 * MIN;
  const tracks = { job: job('Small haul', endsAt) };
  play(3 * SEC, tracks);
  clock.now = endsAt - 10 * MIN - SEC;
  frame(tracks);
  assert.deepEqual(notes(), []);
  wait(SEC);
  frame(tracks);
  assert.deepEqual(notes(), ['10 minutes left for "Small haul"']);
  play(20 * SEC, tracks);
  line.say('away');
  wait(MIN);
  line.say('open');
  play(3 * SEC, { job: job('Small haul', endsAt + 700) }); // the clocks of two frames are never quite the same
  assert.equal(notes().length, 1, 'also after the line was cut');
  const other = clock.now + 5 * MIN;
  play(3 * SEC, { job: { ...job('Another one', other), revision: 8 } });
  play(3 * SEC, { job: { ...job('Small haul', endsAt), revision: 9 } });
  assert.deepEqual(notes().slice(1), ['5 minutes left for "Another one"']);
  play(3 * SEC, { job: { ...job('Another one', clock.now + 63 * SEC), revision: 10 } });
  assert.deepEqual(notes().slice(2), ['1 minute left for "Another one"'], 'the same job again');
  const twins = [6, 8].map((minutes, i) => job('Twin', clock.now + minutes * MIN, { id: `twin-${i}` }));
  [twins[0], twins[1], twins[0]].forEach((x, i) => play(3 * SEC, { job: { ...x, revision: 11 + i } }));
  assert.deepEqual(notes().slice(3), ['6 minutes left for "Twin"', '8 minutes left for "Twin"'], 'two jobs with one name, looked at in turn');
  play(3 * SEC, { job: { ...job('', clock.now + 4 * MIN, { id: HAUL }), revision: 20 } });
  assert.equal(notes().at(-1), '4 minutes left for "Small haul"', 'the game gave no title, but the helper knows the job');
});
test('nothing is said of a job without a time, one that is over, or when the player doesn\'t want it', async (t) => {
  const { s, of, play, wait, clock } = await setup(t, { settings: { gameNotes: false } });
  play(3 * SEC, { job: job('No hurry', null) });
  play(3 * SEC, { job: { ...job('Over', clock.now - SEC), revision: 8 } });
  const tracks = { job: { ...job('Small haul', clock.now + 9 * MIN), revision: 9 } };
  play(3 * SEC, tracks);
  assert.deepEqual(of('note'), []);
  wait(3 * MIN);
  s.api.setSettings({ gameNotes: true });
  play(SEC, tracks);
  assert.deepEqual(of('note').map((e) => e.what), ['6 minutes left for "Small haul"']);
});

test('a game that goes silent while the line stays open is not taken for one that goes on', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { s, of, play } = await setup(t);
  const tracked = job('Small haul', null);
  play(3 * SEC, { job: tracked });
  t.mock.timers.tick(2 * SEC);
  assert.deepEqual([s.api.game().state, s.api.game().now.job.title], ['playing', 'Small haul']);
  t.mock.timers.tick(20 * SEC);
  assert.equal(s.api.game().state, 'playing', 'a game may hang for a moment');
  t.mock.timers.tick(20 * SEC);
  assert.deepEqual([s.api.game().state, s.api.game().now], ['menu', null]);
  assert.equal(of('game').at(-1).what.state, 'menu', 'and the screens are told');
  play(3 * SEC, { job: { revision: tracked.revision } });
  assert.deepEqual([s.api.game().state, s.api.game().now.job.title], ['playing', 'Small haul'], 'what the job is about came only once, before the silence');
});

// --- Where the player is ---
test('the panel over the game says what the place they are in pays', async (t) => {
  const data = lists();
  sold(data, 209, { planet_name: 'microTech', space_station_name: 'Port Tressler' }, { status: 7 });
  sold(data, 301, { space_station_name: 'Twin Station' });
  sold(data, 301, { space_station_name: 'Twin Station' }, { what: 'Aluminum' });
  sold(data, 302, { space_station_name: 'Twin Station', star_system_name: 'Pyro' }, { what: 'Aluminum' });
  const { s, line, play, wait, clock } = await setup(t, { data });
  const idOf = (name) => s.api.search(name).find((e) => e.kind === 'commodity').id;
  const id = idOf('Agricium');
  const here = (what = id) => s.card(what).here;
  assert.equal(here(), null);
  play(3 * SEC);
  assert.deepEqual([here().place, here().system, here().price], ['Area 18, ArcCorp', 'Stanton', 9500]);
  assert.deepEqual([here(), s.api.entry(id).here], [s.api.entry(id).sell.find((o) => o.place === 'Area 18, ArcCorp'), here()]);
  play(3 * SEC, { place: at('Stanton', 'microTech', 'Port Tressler') });
  assert.deepEqual([here().place, here().shop], ['Port Tressler, microTech', 'Admin 208'], 'the other shop there pays more, but is full');
  assert.equal(s.card(s.api.search('Gladius')[0].id).here, null, 'nobody there buys it');
  play(3 * SEC, { place: at('Stanton', 'Crusader', 'Daymar') });
  assert.equal(here(), null, 'the shop is somewhere on that moon, but not where they are');
  play(3 * SEC, { place: at('Stanton', 'Twin Station') });
  assert.deepEqual([here(idOf('Aluminum')).shop, here(idOf('Aluminum')).system], ['Admin 301', 'Stanton'], 'not the one of that name in Pyro, which pays more');
  play(3 * SEC, { place: at('Pyro', 'Pyro VI', 'Ruin Station') });
  assert.equal(here().shop, s.api.entry(id).sell.find((o) => o.system === 'Pyro').shop, 'the only one there, although it is full');
  const last = () => s.api.entry(id).here;
  const lastAt = () => s.api.entry(id).hereAt;
  play(MIN, { ...PILOT, vehicle: GLADIUS_SEEN, place: at() });
  assert.deepEqual([here(), last().place, s.api.game().now.place], [null, 'Ruin Station, Pyro VI', null], 'when the game no longer knows where they are, they aren\'t "right here" any more');
  play(3 * SEC, { place: at('Pyro', 'Pyro VI', 'Ruin Station') });
  assert.equal(here().place, 'Ruin Station, Pyro VI');
  const gone = clock.now;
  line.say('away');
  assert.equal(here(), null, 'the panel says "right here", and that is only known while the line is up');
  wait(29 * MIN);
  assert.deepEqual([last().place, lastAt()], ['Ruin Station, Pyro VI', gone], 'a page can say that they were there then');
  wait(2 * MIN);
  assert.equal(last(), null, 'by now they can be anywhere');
});
test('a clock that is put back while the game is closed makes no hour still to come of when they were there', async (t) => {
  for (const back of [20 * MIN, 5 * 60 * MIN]) {
    const { s, line, play, wait } = await setup(t);
    const { id } = s.api.search('Agricium').find((e) => e.kind === 'commodity');
    play(3 * SEC);
    line.say('away');
    assert.equal(s.api.entry(id).here.place, 'Area 18, ArcCorp');
    wait(-back);
    assert.deepEqual([s.api.entry(id).here, s.api.entry(id).hereAt], [null, null], `${back / MIN} minutes`);
    wait(back);
    assert.equal(s.api.entry(id).here, null, 'nobody knows how old it is by now');
  }
});

// --- Trouble ---
test('a frame that makes no sense is skipped, said once, and nothing of it is said', async (t) => {
  const said = swallow(t);
  const { line, play, s, clock, wait } = await setup(t);
  play(3 * SEC, { money: 1000 });
  const good = clock.now;
  wait(MIN);
  const name = { get name() { throw new Error('The secret hangar'); } };
  for (let i = 0; i < 30; i++) for (const bad of [{ header: {}, game: { state: 'playing', mode: 'The secret hangar' }, actor: { named: true, place: { path: [name] } }, events: [] }, {}]) line.given.onFrame(bad);
  assert.equal(said.length, 1);
  assert.match(said[0], /gameapi\.test\.js/, 'where it happened');
  assert.ok(!said[0].includes('secret'), 'no content');
  line.say('away');
  assert.equal(s.api.you().told.money, good, 'the last frame that made sense');
  line.say('open');
  play(6 * SEC, { money: 2000 });
  assert.deepEqual([s.api.you().money, s.api.game().state], [2000, 'playing']);
});
test('whoever listens and stumbles stops neither the line nor what is written down', async (t) => {
  const said = swallow(t);
  const { s, play, of, clock } = await setup(t, { book: GUIDE });
  for (const name of ['game', 'book', 'settings', 'note', 'ticked']) s.on(name, () => { throw new Error('the window is gone'); });
  play(3 * SEC, { money: 1000, crime: 1, vehicle: CUTLASS_SEEN, ...PILOT, job: job('Small haul', clock.now + 5 * MIN) });
  assert.equal(of('note').length, 1);
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.you().ship.name, s.api.coach().done], [1000, 1, 'Cutlass Black', BOARDED.length]);
  assert.deepEqual(of('book').map((e) => e.at), [100, 2100], 'ship and steps in the first frame, money and CrimeStat as soon as they are sure');
  assert.ok(said.length > 0 && said.length < 10, String(said.length));
});
test('a full disk is tried again with the next news, not with every frame', async (t) => {
  swallow(t);
  const { s, play, of } = await setup(t);
  const full = Object.assign(new Error('no room'), { code: 'ENOSPC' });
  const tries = t.mock.method(fs, 'writeFileSync', () => { throw full; });
  play(20 * SEC, { money: 1000, crime: 1 });
  assert.deepEqual([s.api.you().money, s.api.you().crime, of('book').length], [1000, 1, 1], 'it counts all the same until the helper closes');
  assert.ok(tries.mock.callCount() <= 3, String(tries.mock.callCount()));
});

test('what could not be saved while the disk was full is saved when the helper closes', async (t) => {
  swallow(t);
  const { s, dir, play } = await setup(t);
  const full = t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('no room'), { code: 'ENOSPC' }); });
  play(3 * SEC, { money: 1000, crime: 1 });
  full.mock.restore();
  s.game.stop();
  s.keep();
  const [book, settings] = ['book', 'settings'].map((name) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8')));
  assert.deepEqual([book.coach.money, book.crime, settings.budget], [1000, 1, 1000]);
});

test('the passphrase stands in no file, no answer, no event and no message', async (t) => {
  const said = swallow(t);
  const { s, dir, events, line, play } = await setup(t);
  play(3 * SEC);
  const answers = [];
  for (const [name, fn] of Object.entries(s.api)) if (!/^(add|remove|restoreStash|refresh|set|tick|check|count|pin|hangar|gameKey|gameForget)/i.test(name)) answers.push(await Promise.resolve(fn()).catch((err) => err.stack));
  for (const name of ['wrong', 'unset', 'odd', 'away', 'open']) { line.say(name); answers.push(s.api.game()); }
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'latin1'));
  assert.ok(files.length > 5 && fs.existsSync(path.join(dir, 'game.key')));
  const all = [...said, ...files, JSON.stringify(answers), JSON.stringify(events)];
  for (const form of [KEY, encodeURIComponent(KEY), Buffer.from(KEY).toString('base64'), Buffer.from(KEY).toString('hex')]) assert.ok(!all.some((x) => x.includes(form)), 'no passphrase stands in there');
});

// --- With the real line, to a stand-in for the game ---
test('from the first call to the numbers on the screen, over a real line', async (t) => {
  const game = await standIn({ passphrase: KEY });
  t.after(() => game.close());
  const dir = temp();
  const cache = createStore(path.join(dir, 'cache'));
  for (const [name, value] of Object.entries(lists())) if (name !== 'cstonePages') cache.write(name, value);
  const s = createService({ dir, net: {}, lock: LOCK });
  t.after(() => s.game.stop());
  const until = async (state) => { for (const end = Date.now() + 15000; s.api.game().state !== state; await sleep(5)) assert.ok(Date.now() < end, `never ${state}, but ${s.api.game().state}`); };
  s.api.setSettings({ gamePort: game.port, game: true });
  await sleep(50);
  assert.equal(game.lines(), 0, 'nobody has started it yet');
  await s.game.start();
  await until('key');
  await s.api.gameKey('made up and wrong');
  await until('wrong');
  await s.api.gameKey(KEY);
  await until('menu');
  const frame = { game: { state: 'playing', mode: 'SC_Default' }, actor: { ...PILOT, money: 214500, crime: 1, place: AREA18 }, vehicle: CUTLASS_SEEN };
  for (const end = Date.now() + 15000; s.api.you().money === null; await sleep(50)) { assert.ok(Date.now() < end, 'the money never came'); game.send(frame); }
  const { now } = s.api.game();
  assert.deepEqual([now.place.at, now.money, now.crime, now.ship.name, s.api.you().crime, s.api.settings().shipId], ['Area 18, ArcCorp', 214500, 1, 'Cutlass Black', 1, CUTLASS]);
  game.cut();
  await until('away');
  assert.deepEqual([s.api.game().now, s.api.you().money, s.api.you().told.live], [null, 214500, false]);
  s.game.stop();
  assert.equal(s.api.game().state, 'off');
  for (const end = Date.now() + 5000; game.lines(); await sleep(5)) assert.ok(Date.now() < end, 'the line stays open');
  assert.ok(game.asked.every((a) => a.length === 0), 'it only ever asks to listen');
});

// --- The card of the job they track ---
const DRAWN = [{ draw: 'take', big: 'Take the job', small: 'F1, Contracts' }, { draw: 'crate', way: 'up', big: 'Load the boxes', small: null }, { draw: 'ships', big: 'Beat them in your ship', small: '3 ships' }, { draw: 'crate', way: 'down', big: 'Hand it over', small: 'where the contract says' }];
async function tracking(t) {
  const data = lists(); data.wikiMissions.find((m) => m.uuid === HAUL).type = 'Hauling'; data.uexCities = [{ id: 1, name: 'Area 18', planet_name: 'ArcCorp', star_system_name: 'Stanton', is_available_live: 1, is_visible: 1 }];
  const made = await setup(t, { data }); const { s, play } = made; const about = s.api.mission; s.api.mission = (id) => { const m = about(id); return m && { ...m, steps: DRAWN }; }; let revision = 100;
  const plays = (step, more = {}, frame = {}) => { revision++; const now = { revision, details: { id: HAUL, title: 'Small haul', from: 'Covalex', step, done: 0, total: 0, endsAt: null, ...more } }; play(3 * SEC, () => ({ job: now, ...frame })); return s.api.tracked()?.step; };
  return { ...made, plays };
}
test('the job they track is on the card without a press, with where to go, how to do it and what comes next', async (t) => {
  const { s, plays, play, of } = await tracking(t); assert.equal(s.api.tracked(), null);
  const there = plays('Deliver 1/3 SCU of Agricium to Area18', { done: 1, total: 3 });
  assert.deepEqual([there.title, there.job, there.then], ['Deliver 2 more SCU of Agricium to Area 18', 'Small haul, 1 of 3 done', null]); assert.match(there.way, /you are here$/);
  assert.match(there.how.join(' '), /map of the place.*Freight Manager screen/, 'they stand there: the way on foot, then what to do'); assert.ok(of('followed').length, 'the card hears of it');
  const far = plays('Deliver 1/3 SCU of Agricium to Area18', { done: 1, total: 3 }, { place: at('Stanton', 'Crusader', 'Daymar') });
  assert.match(far.how.join(' '), /Press F2, click Area ?18 and press R\..*NAV/, 'they are far away: the flight comes first'); assert.equal(far.then, 'When you are there, this card shows how it goes on.'); assert.notEqual(far.id, there.id, 'a new step moves in');
  const fight = plays('Eliminate all hostiles'); assert.match(fight.how.join(' '), /marker of the job.*SCM.*lock the ship/); assert.equal(fight.then, 'Hand it over, where the contract says');
  const load = plays('Pick up the boxes'); assert.match(load.how.join(' '), /Hold left mouse to grab the box/); assert.equal(load.then, 'Beat them in your ship, 3 ships');
  const none = plays(null); assert.equal(none.title, 'Load the boxes'); assert.equal(none.then, 'Beat them in your ship, 3 ships');
  play(6 * SEC); assert.equal(s.api.tracked(), null, 'no job is tracked');
});
test('whoever tracks nothing for a minute gets an idea, until they track a job or follow something', async (t) => {
  const { s, plays, play } = await tracking(t); t.mock.timers.enable({ apis: ['setTimeout'] }); let again = 0; const minute = () => { for (let i = 0; i <= QUIET_MS; i += SEC) { play(SEC); t.mock.timers.tick(SEC); } };
  const card = createNowCard({ on: () => s.api.boot().settings.nowCard, ideas: () => s.api.ideas(), fits: (x) => s.api.ideaFits(x), again: () => { again++; } }); s.on('game', (x) => card.game(x)); const shows = () => card.now(!!s.api.followed())?.key ?? null;
  play(3 * SEC); assert.equal(shows(), null); minute(); const key = shows(); assert.ok(key); assert.ok(again); play(3 * SEC, { money: 215100, food: 0.7 }); assert.equal(shows(), key, 'a few aUEC change nothing');
  plays('Pick up the boxes'); assert.equal(shows(), null); play(6 * SEC); assert.equal(shows(), null, 'the job has just gone'); minute(); assert.ok(shows());
  play(3 * SEC, { crime: 2 }); assert.equal(shows(), 'wanted:2'); s.api.way = legs; s.api.follow({ kind: 'way', stops: [TRESSLER] }); assert.equal(shows(), null); s.api.unfollow(); shows(); minute(); assert.ok(shows());
  s.api.setSettings({ jobCard: false }); plays('Pick up the boxes'); assert.equal(s.api.tracked(), null); assert.equal(shows(), null, 'a job is tracked, whether the card shows it or not'); play(6 * SEC); shows(); minute(); assert.ok(shows()); s.api.setSettings({ nowCard: false }); assert.equal(shows(), null);
});
test('a job that no list has is on the card too, and in a ship one fights another way than on foot', async (t) => {
  const { plays } = await tracking(t); const other = { id: 'x', title: 'Never heard of' };
  const foot = plays('Eliminate all hostiles', other); assert.deepEqual([foot.title, foot.job], ['Eliminate all hostiles', 'Never heard of']); assert.match(foot.how.join(' '), /cover/);
  assert.match(plays('Eliminate all hostiles', other, { vehicle: CUTLASS_SEEN, ...PILOT }).how.join(' '), /SCM/);
  assert.deepEqual(plays('Calibrate the array', other).how, ['Follow the marker of the job in the game.'], 'nothing is made up'); assert.deepEqual(plays(null, other).how, ['Press F1 and open Contracts. The job says there what to do.']);
});
test('a tracked job that the ship can not carry in one go says so first, once, and only as long as it is true', async (t) => {
  const { s, plays } = await tracking(t); const flying = { vehicle: CUTLASS_SEEN, ...PILOT }; const said = (step, frame = flying) => plays(step, {}, frame).how.filter((x) => /trips|hold/.test(x) && /Cutlass|Titan|Gladius/.test(x));
  const step = plays('Deliver 0/96 SCU of Agricium to Area18', {}, flying); assert.equal(step.how[0], 'At least 3 trips: your Cutlass Black holds 46 SCU, 96 are left. Or take a ship with more room.'); assert.ok(step.how.length <= 8 && step.how.length > 2, 'the steps stay');
  assert.deepEqual([said('Deliver 0/96 SCU of Agricium to Area18').length, said('Deliver 60/96 SCU of Agricium to Area18').length], [1, 0], 'the rest fits');
  assert.match(said('Deliver 60/96 SCU of Agricium to Area18', { vehicle: TITAN_SEEN, ...PILOT })[0], /^At least 5 trips: your Avenger Titan holds 8 SCU, 36 are left/, 'another ship');
  assert.deepEqual(said('Deliver 0/9 boxes of Agricium to Area18'), [], 'nobody knows how large a box is'); assert.deepEqual(said('Eliminate all hostiles'), []); assert.ok(s.api.tracked());
});
test('what they start to follow after it takes the card until the next job, and a run goes on under it', async (t) => {
  const { s, plays } = await tracking(t); s.api.way = legs; s.api.follow({ kind: 'way', stops: [TRESSLER] }); const was = s.api.followed().step.title;
  assert.equal(plays('Pick up the boxes').title, 'Pick up the boxes'); assert.equal(s.api.followed().step.title, was);
  s.api.follow({ kind: 'path' }); s.api.follow({ kind: 'way', stops: [{ place: 'Area 18, ArcCorp', system: 'Stanton' }] }); assert.equal(s.api.tracked(), null);
  assert.ok(plays('Go there', { id: 'x', title: 'Another' })); s.api.follow({ kind: 'job', id: HAUL }); assert.equal(s.api.tracked(), null); assert.ok(plays('Pick up the boxes'), 'the one they follow on purpose is there as well');
  s.api.setSettings({ jobCard: false }); assert.equal(s.api.tracked(), null);
});
