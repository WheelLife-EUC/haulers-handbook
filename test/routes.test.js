'use strict';
// The way through each activity, waypoint by waypoint: what is written down, how one goes on, back, and on from where the game sees them.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { createBook } = require('../src/data/book');
const { BUILT_IN } = require('../src/data/goals-builtin');
const { ACTIVITIES } = require('../src/data/activities');
const { routes, routeOf, pointsOf, reached, acceptedAt } = require('../src/data/routes');
const { world } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const temp = require('./temp.cjs');

const BY = ['walk', 'elevator', 'shuttle', 'stairs', 'climb', 'door', 'drive', 'eva', 'quantum', 'fly', 'jump', 'here'];
const IS = ['place', 'fight', 'use', 'take', 'wait', 'danger', 'goal', 'exit'];
const TURN = [undefined, 'left', 'right', 'up', 'down', 'ahead', 'back'];
const KEY = 'made-up comet lantern';
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };
const names = (...all) => ({ path: all.map((name) => ({ id: `Record_${name}`, name })), law: null });
const tracking = (step, revision) => ({ job: { revision, details: { id: '', title: 'Orison Platforms Under Attack', from: null, step, done: 0, total: 1, endsAt: null } } });
const SIEGE = { kind: 'earn', id: 'siege-orison' };
const roof = routeOf('siege-orison').steps.roof;

/** The helper with a notebook of its own, and with a stand-in for the game when `line` is asked for. */
async function start(t, { line = false, dir = temp() } = {}) {
  const cache = createStore(path.join(dir, 'cache')); const data = world();
  data.gameMap = { drives: [], places: [{ name: 'Crusader', system: 'Stanton', body: 'Planet', x: 1, y: 1, z: 0 }, { name: 'Checkmate', system: 'Pyro', x: 0, y: 0, z: 0 }] };
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  const clock = { now: NOW }; const given = {}; let state = 'off'; let sequence = 0; let last = { place: ['Stanton', 'ArcCorp', 'Area18'], landed: true, job: null };
  const dial = (g) => { Object.assign(given, g); const say = (x) => { state = x; g.onState(x); }; given.say = say; return { start() { g.port(); g.key(); say('calling'); }, retry() {}, hurry() {}, stop: () => say('off'), state: () => state }; };
  const s = createService({ dir, now: () => clock.now, net: {}, lock: LOCK, dial }); t.after(() => s.game.stop()); const a = s.api; const ticked = []; s.on('ticked', (x) => ticked.push(...x));
  function play(more = {}) {
    last = { ...last, ...more };
    for (let i = 0; i < 60; i++) {
      clock.now += 100;
      given.onFrame({ header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'seat', role: 'pilot', money: 1000, crime: 0, food: 0.8, water: 0.8, place: names(...last.place), job: last.job },
        vehicle: { name: 'Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: last.landed, fuel: 0.9, jumpFuel: 0.9, travel: null }, events: [] });
    }
  }
  if (line) { await a.gameKey(KEY); a.setSettings({ game: true }); await s.game.start(); given.say('open'); play(); }
  const spot = () => { const f = a.followed(); return f && [f.step.title, f.point?.n ?? null, f.point?.at ?? null]; };
  return { a, dir, play, spot, ticked };
}

test('the last waypoint of a step says what the step says, and not once more the whole walk that led there', async (t) => {
  const { a } = await start(t); a.beAt({ id: 'siege-orison', step: 'roof', n: roof.length - 1 }); const { how } = a.stepCard();
  assert.equal(how[0], roof.at(-1).do); assert.ok(!how.some((x) => /^Leave your ship at the spaceport/.test(x)), how.join(' | '));
});
test('every activity has its way, each step of it is a step of the activity, and each waypoint says where, how and what', () => {
  const steps = require('../src/data/coach/steps.json'); const { ways } = require('../src/data/coach/money.json');
  assert.deepEqual(ACTIVITIES.filter((x) => !routeOf(x.goal, x.way)).map((x) => x.id), []);
  assert.equal(new Set(routes.map((r) => r.id)).size, routes.length);
  for (const r of routes) {
    const goal = BUILT_IN.find((g) => g.id === r.id); const way = ways.find((w) => `way:${w.id}` === r.id); assert.ok(goal || way, r.id);
    const own = goal ? goal.steps.map((x) => x.id) : ((steps.ways ?? steps)[way.id]?.steps ?? (Array.isArray((steps.ways ?? steps)[way.id]) ? (steps.ways ?? steps)[way.id] : way.steps)).map((_, i) => String(i + 1));
    assert.ok(r.sources.length && r.sources.every((x) => /^https:\/\//.test(x.url) && x.title), r.id); assert.ok(Array.isArray(r.unknown), r.id);
    for (const [id, points] of Object.entries(r.steps)) {
      assert.ok(own.includes(id), `${r.id}/${id}`); assert.ok(points.length > 0 && points.length < 10, `${r.id}/${id}: ${points.length}`);
      for (const [i, p] of points.entries()) {
        const name = `${r.id}/${id}/${i}`;
        assert.deepEqual(Object.keys(p).filter((k) => !['area', 'at', 'by', 'do', 'is', 'turn', 'key', 'sure', 'job'].includes(k)), [], name);
        assert.ok([p.area, p.at].every((x) => x.length >= 3 && x.length <= 30), name); assert.match(p.do, /^[A-Z].{14,94}[.?]$/, name);
        assert.ok(BY.includes(p.by) && IS.includes(p.is) && TURN.includes(p.turn) && ['high', 'medium', 'low'].includes(p.sure), name);
      }
    }
  }
});
test('where a quest has to be accepted that is a waypoint of its own, and the way there comes before it', () => {
  assert.deepEqual(roof.slice(0, 3).map((p) => [p.by, p.job ?? null]), [['quantum', null], ['fly', null], ['here', 'Orison Platforms Under Attack']]);
  assert.deepEqual(acceptedAt('orison platforms under attack').map((x) => [x.route.id, x.step, x.n]), [['siege-orison', 'roof', 2]]);
  assert.deepEqual([acceptedAt(''), acceptedAt(null), acceptedAt('Something else')], [[], [], []]);
});
test('only what asks for nothing but to be there is behind somebody who stands there, and a thing to press never is', () => {
  const at = (path, landed = true, n = 0) => reached(roof, n, { path, landed });
  assert.equal(at('Stanton, ArcCorp, Area18'), 0);
  assert.equal(at('Stanton, Crusader, Orison'), 1);
  assert.equal(at('Stanton, Crusader, Orison, August Dunlow Spaceport'), 2);
  assert.equal(at('Stanton, Crusader, Orison, August Dunlow Spaceport', false), 1, 'not down yet');
  assert.equal(at('Stanton, Crusader, Orison, Cloudview Center', true, 2), 2, 'the contract is not accepted yet');
  assert.equal(at('Stanton, Crusader, Orison, Cloudview Center', true, 3), 6 - (roof[4].is === 'use' ? 3 : 0), 'nor is a shuttle left out');
  assert.equal(at(null), 0); assert.equal(reached(roof, 2, null), 2);
});
test('the notebook keeps the waypoint, forgets it with its step, and drops what makes no sense', () => {
  const file = path.join(temp(), 'notebook.json'); const b = createBook(file);
  b.setSpot('siege-orison', { step: 'roof', n: 3 }); assert.deepEqual(createBook(file).get().spots, { 'siege-orison': { step: 'roof', n: 3 } });
  b.setSpot('siege-orison', { step: 'roof', n: -1 }); assert.deepEqual(b.get().spots, {}); b.setSpot('siege-orison', { step: 'roof', n: 2 }); b.setSpot('siege-orison', null); assert.deepEqual(b.get().spots, {});
  b.setSpot('siege-orison', { step: 'roof', n: 3 }); b.tick('siege-orison', 'brief', true); assert.equal(b.get().spots['siege-orison'].n, 3); b.tick('siege-orison', 'roof', true); assert.deepEqual(b.get().spots, {});
});
test('Done goes from one waypoint to the next, and only the last one ticks the step', async (t) => {
  const { a, spot } = await start(t); a.follow(SIEGE); const first = a.followed().step.title;
  while (a.followed().point === undefined) a.stepDone({ n: a.followed().n });
  const { n } = a.followed(); assert.deepEqual(spot().slice(1), [1, 'Crusader']);
  for (let i = 2; i <= roof.length; i++) { a.stepDone(); assert.deepEqual([a.followed().n, ...spot().slice(1)], [n, i, roof[i - 1].at]); }
  a.stepDone(); assert.deepEqual([a.followed().n, a.followed().point.at], [n + 1, 'Lobby elevator']); assert.ok(first);
  a.stepDone({ undo: true }); assert.deepEqual([a.followed().n, a.followed().point.n], [n, roof.length], 'Undo stands where they were, not at the first one');
  a.stepDone({ n, point: 3 }); assert.equal(a.followed().point.n, roof.length, 'a button that was pressed twice counts once');
  a.stepDone({ n }); assert.equal(a.followed().n, n + 1, 'with its number the whole step is done');
});
test('one step back goes to the waypoint before, over the steps, down to the first one, and also after a restart', async (t) => {
  const { a, spot, dir } = await start(t); a.follow(SIEGE); while (!a.followed().point) a.stepDone({ n: a.followed().n });
  for (let i = 0; i <= roof.length; i++) a.stepDone(); assert.equal(spot()[2], 'STANDBY barrier');
  assert.deepEqual(a.backTo(), { title: 'Lobby elevator' }); assert.deepEqual(a.stepBack(), { title: 'Lobby elevator' }); assert.deepEqual(a.stepBack(), { title: roof.at(-1).at }); assert.equal(spot()[1], roof.length);
  const again = await start(t, { dir }); for (let i = roof.length - 1; i > 0; i--) assert.deepEqual(again.a.stepBack(), { title: roof[i - 1].at });
  assert.deepEqual(again.spot().slice(1), [1, 'Crusader']);
});
test('a step that was skipped by mistake at the very end brings the whole thing back', async (t) => {
  const { a } = await start(t); a.follow({ kind: 'earn', id: 'rescue-beacons' }); let i = 0; while (a.followed()?.kind === 'earn') { a.stepDone({ n: a.followed().n }); assert.ok(i++ < 20); }
  assert.ok(a.stepBack()); assert.deepEqual([a.followed().id, a.followed().n], ['rescue-beacons', 8]);
  assert.ok(a.stepBack()); assert.ok(a.followed().n === 7 || a.followed().point.n >= 1);
});
test('a way without waypoints, a run of the guide and a job of their own go back too, and at the start there is nothing before', async (t) => {
  const { a } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); assert.equal(a.stepBack(), null); a.stepDone(); const { n } = a.followed(); a.stepBack(); assert.equal(a.followed().n, n - 1); assert.equal(a.stepBack(), null);
  a.unfollow(); a.coachSet({ on: true, asked: true }); const one = a.followed().step; assert.equal(a.stepBack(), null); a.stepDone(); a.stepDone(); a.stepBack(); a.stepBack(); assert.equal(a.followed().step.title, one.title);
  assert.equal(a.stepBack({ goal: 'nobody' }), null); assert.equal(a.stepBack(null), null);
});
test('a press on the map says where they are, starts it, and Undo takes that back', async (t) => {
  const { a, spot } = await start(t); a.beAt({ id: 'siege-orison', step: 'nodes', n: 3 }); assert.deepEqual(spot().slice(1), [4, 'Medical beds']); assert.equal(a.followed().id, 'siege-orison');
  a.beAt({ id: 'siege-orison', step: 'roof', n: 1 }); assert.deepEqual(spot().slice(1), [2, 'Your hangar'], 'what comes after it is open again');
  a.stepDone({ undo: true }); assert.deepEqual(spot().slice(1), [4, 'Medical beds']);
  for (const no of [null, {}, { id: 'siege-orison', step: 'roof', n: 99 }, { id: 'siege-orison', step: 'nowhere', n: 0 }, { id: 'x', step: 'roof', n: 0 }, { id: 'siege-orison', step: 'roof', n: -1 }]) a.beAt(no); assert.equal(spot()[2], 'Medical beds');
  a.beAt({ id: 'hand-mined-gems', step: 3, n: 1 }); assert.deepEqual([a.followed().id, a.followed().n, a.followed().point.n], ['hand-mined-gems', 3, 2]);
});
test('it begins where the game sees them, goes on when they arrive, and stays where they went back to', async (t) => {
  const { a, play, spot, ticked } = await start(t, { line: true }); play({ place: ['Stanton', 'Crusader', 'Orison'], landed: false });
  a.follow(SIEGE); while (!a.followed().point) a.stepDone({ n: a.followed().n }); assert.deepEqual(spot().slice(1), [2, 'Your hangar'], 'they are at Crusader already');
  play({ place: ['Stanton', 'Crusader', 'Orison', 'August Dunlow Spaceport'], landed: true }); assert.deepEqual(spot().slice(1), [3, 'Contracts app']); assert.ok(ticked.some((x) => x.title === 'Your hangar'));
  a.stepBack(); play(); assert.deepEqual(spot().slice(1), [2, 'Your hangar'], 'nothing new, so it stays');
});
test('a contract that the game tracks brings up the way of its activity, behind the point where it is accepted', async (t) => {
  const { a, play, spot } = await start(t, { line: true }); play(tracking('Go to the staging platform', 1));
  assert.deepEqual([a.followed()?.id, ...(spot() ?? []).slice(1)], ['siege-orison', 4, 'Spaceport lobby']); assert.equal(a.tracked(), null, 'the waypoints have the card'); assert.equal(a.stepCard().job, 'Go to the staging platform');
  a.stepBack(); play(tracking('Something new', 2)); assert.equal(spot()[1], 3, 'a step back stays');
  a.unfollow(); play(tracking('And another', 3)); assert.notEqual(a.followed()?.id, 'siege-orison', 'put away is put away'); assert.ok(a.tracked());
});
test('what they are at stays on the card when the game tracks a contract of another activity', async (t) => {
  const { a, play } = await start(t, { line: true }); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); play(tracking('Go', 4));
  assert.equal(a.followed().id, 'ship-mining-rented'); assert.ok(a.tracked());
});
test('the card says the waypoint, what to do there, how far it is, and which ones come next', async (t) => {
  const { a } = await start(t); a.beAt({ id: 'siege-orison', step: 'roof', n: 0 }); const c = a.stepCard();
  assert.deepEqual([c.title, c.how[0], c.point, c.trail], ['Crusader', roof[0].do, { n: 1, of: 8 }, [{ at: 'Crusader', state: 'now' }, { at: 'Your hangar', state: 'next' }, { at: 'Contracts app', state: 'next' }]]);
  assert.ok(c.about && c.keys.some((k) => k.keys === 'F2')); const ids = new Set(); const left = [];
  for (const r of routes) for (const [step, points] of Object.entries(r.steps)) for (let n = 0; n < points.length; n++) {
    a.beAt({ id: r.id.replace(/^way:/, ''), step: r.id.startsWith('way:') ? Number(step) : step, n }); const f = a.followed(); if (f.point?.at !== points[n].at) { left.push(`${r.id}/${step}`); continue; }
    const x = a.stepCard(); const name = `${r.id}/${step}/${n}`; assert.equal(x.title, points[n].at, name); assert.ok(x.how.length <= 8 && x.how.includes(points[n].do), name); assert.ok(x.trail.length >= 1 && x.trail.length <= 4, name); assert.ok(!ids.has(`${x.id}${r.id}`), name); ids.add(`${x.id}${r.id}`);
  }
  assert.deepEqual([...new Set(left)], [], 'steps whose waypoints never came onto the card');
});
