'use strict';
// The card over the game for mining, salvage and trade runs: what each step says to somebody who never did it, and what ticks it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { DOING, TRADE, GROUND, NOTE, readOut } = require('../src/data/doing');
const { answers } = require('../src/data/coach/howto.json');
const steps = require('../src/data/coach/steps.json');
const { world } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const temp = require('./temp.cjs');

const SEC = 1000; const DAY = 86400000; const KEY = 'made-up comet lantern'; const MOST = 8;
const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const CUTLASS = 'u-cutlass'; const RUN = 'commodity|agricium:75:12';
const [AREA18, DAYMAR, TRESSLER] = [['Stanton', 'ArcCorp', 'Area18'], ['Stanton', 'Crusader', 'Daymar'], ['Stanton', 'microTech', 'Port Tressler']];
const DAYMAR_ROCKS = { area: 'Daymar', areaId: 'a-daymar', share: 40, place: 'Daymar', system: 'Stanton', flight: null, hot: false };
const SELLER = { price: 30000, shop: 'Admin', place: 'Port Tressler, microTech', system: 'Stanton', placeId: null, updatedAt: NOW - 2 * DAY };
const RENTS = { Golem: 15000, ROC: 2500, 'MISC Fortune': 28000, MOLE: 200000, MOTH: 200000 };
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };

/** The small world with a stand-in for the game. What is in the rocks and who refines it is made up, so that a test says what is best. `line: false` is without the game, `placed: false` with nobody knowing where they are. */
async function start(t, { line = true, placed = true, best = { key: 'agricium', name: 'Agricium' } } = {}) {
  const dir = temp(); const cache = createStore(path.join(dir, 'cache')); const data = world();
  data.uexTerminals.push({ id: 208, name: 'Admin 208', star_system_name: 'Stanton', planet_name: 'microTech', space_station_name: 'Port Tressler' });
  data.gameMap = { drives: [{ name: 'Atlas', speed: 2e8, first: 1e6, second: 2e6, engage: 2e7, spool: 5, ships: [] }], places: [{ name: 'Daymar', system: 'Stanton', body: 'Moon', x: 1, y: 1, z: 0 }] };
  data.wikiVehicles.push({ uuid: CUTLASS, name: 'Cutlass Black', slug: 'drak-cutlass-black', maker: 'Drake', cargo: 46, role: 'Medium Freight', status: 'flight-ready' });
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  const clock = { now: NOW }; const given = {}; let state = 'off';
  const dial = (g) => { Object.assign(given, g); const say = (x) => { state = x; g.onState(x); }; given.say = say; return { start() { g.port(); g.key(); say('calling'); }, retry() {}, hurry() {}, stop: () => say('off'), state: () => state }; };
  const s = createService({ dir, now: () => clock.now, net: {}, lock: LOCK, dial }); t.after(() => s.game.stop());
  const a = s.api; const { coachWay } = a; const ticked = []; const followed = []; s.on('ticked', (x) => ticked.push(x)); s.on('followed', (x) => followed.push(x));
  const asked = []; a.rockWorth = (how, system) => { asked.push([how, system]); return [{ key: 'boom', name: 'Boomite', go: DAYMAR_ROCKS, best: SELLER, share: 50, volatility: 3 }, { ...best, go: DAYMAR_ROCKS, best: SELLER, share: 40, volatility: null }]; };
  a.refine = () => ({ station: { station: 'Port Tressler', system: 'Stanton' }, methods: [{ name: 'Dinyx Solventation' }], sell: { ...SELLER, shop: 'TDD - Trade and Development Division - Area 18', place: 'Area 18, ArcCorp' } });
  a.ore = (key) => ({ key, name: best.name, refinedName: best.name, signature: 3885 });
  a.coachWay = (id) => { const w = coachWay(id); const ship = id !== 'hand-mined-gems' && (w.need.things.find((x) => x.how === 'rent')?.name ?? w.ships[0]?.name); return { ...w, need: { ...w.need, things: ship ? [{ id: ship, name: ship, how: 'rent', price: RENTS[ship] ?? 20000, shop: 'Traveler Rentals - Area 18', place: 'Area 18, ArcCorp', system: 'Stanton', updatedAt: NOW - DAY }] : [{ id: 'tool', name: 'Pyro RYT Multi-Tool', how: 'buy', price: 400, place: 'Area 18, ArcCorp', system: 'Stanton', updatedAt: NOW }] } }; };
  let sequence = 0; let last = { place: AREA18, money: 400000, landed: true };
  /** Six seconds of the game with them at this place, with this money. */
  function play(more = {}) {
    last = { ...last, ...more };
    for (let i = 0; i < 60; i++) {
      clock.now += 100;
      given.onFrame({ header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'seat', role: 'pilot', money: last.money, crime: 0, food: 0.8, water: 0.8, place: last.place && at(...last.place), job: last.job ?? null },
        vehicle: { name: 'Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: last.landed, fuel: 0.9, jumpFuel: 0.9, travel: null }, events: [] });
    }
  }
  if (placed && !line) a.setSettings({ at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } });
  if (line) { await a.gameKey(KEY); a.setSettings({ game: true }); await s.game.start(); given.say('open'); play(); }
  /** Ticks by hand until the step with this title is on the card. */
  const to = (title) => { for (let i = 0; a.stepCard() && a.stepCard().title !== title; i++) { assert.ok(i < 30, `no step "${title}"`); a.stepDone(); } return a.stepCard(); };
  return { a, s, play, to, ticked, followed, asked, has: (text) => a.stepCard().how.some((x) => x.includes(text)) };
}
const NAMES = Object.keys(DOING);
const shortOf = (id) => { const all = steps.ways ?? steps; const w = Array.isArray(all) ? all.find((x) => x.id === id) : all[id]; return w.steps ?? w; };

// --- The table ---
test('each short step of every way to mine or to salvage has its row, and every sentence of Help that it names is there', () => {
  for (const id of NAMES) assert.equal(DOING[id].steps.length, shortOf(id).length, id);
  const lists = [...Object.values(DOING).flatMap((d) => d.steps.flatMap((r) => [r.how, r.first?.how])).filter(Boolean).flat(), ...Object.values(TRADE), ...Object.entries(GROUND)].filter(Array.isArray);
  for (const [id, places] of lists) { const a = answers.find((x) => x.id === id); assert.ok(a, id); for (const i of places) assert.ok(i === NOTE ? a.note : a.steps[i], `${id} ${i}`); }
});
test('of the keys of an answer only those stand there that a sentence names, and a letter in a word is no key', () => {
  const answer = () => ({ note: null, steps: ['Press F at the terminal, however you like.', 'Press Left Alt + N.', 'Hold and let go.'], keys: [{ action: 'Use', keys: 'F' }, { action: 'Ask', keys: 'Left Alt + N' }, { action: 'Gear', keys: 'N' }, { action: 'Turn', keys: 'Hold R' }] });
  assert.deepEqual([[0], [1], [2]].map((places) => readOut([['x', places]], { answer }).keys.map((k) => k.keys)), [['F'], ['Left Alt + N'], []]);
  assert.deepEqual(readOut([1, ['x', [2]], 'Own words.', 0], { answer, own: ['A.', 'B.'] }).how, ['B.', 'Hold and let go.', 'Own words.', 'A.']);
});

// --- What each step says ---
test('on every way each step says what, how and what comes next, in at most eight sentences, with the game and without it', async (t) => {
  for (const how of [{}, { line: false }, { line: false, placed: false }]) for (const id of NAMES) {
    const { a } = await start(t, how); a.follow({ kind: 'earn', id }); let n = a.followed().steps.filter((s) => s.done).length; // what their own ship spares them
    while (a.stepCard()) {
      const c = a.stepCard(); const name = `${id} ${c.n} ${c.title} ${JSON.stringify(how)}`; n++; assert.ok(n < 14, name);
      assert.ok(c.title && c.how.length > 0 && c.how.length <= MOST, name); assert.equal(new Set(c.how).size, c.how.length, name);
      for (const x of c.how) assert.ok(typeof x === 'string' && x && !/undefined|null|NaN|\[object/.test(x), `${name}: ${x}`);
      const last = c.n === c.of && (c.point?.n ?? 1) === (c.point?.of ?? 1) && !c.id.includes(':first'); assert.ok(last ? !c.then || c.id.includes('away') : c.then, `${name}: what comes next`);
      if (id === 'hand-mined-gems' && c.point.n < c.point.of) n--; // waypoints of one step
      a.stepDone();
    }
    assert.equal(n, DOING[id].steps.length + DOING[id].steps.filter((r) => r.first).length, id);
  }
});
test('mining by ship: rent, fly to the best ore, scan, crack, refine, pick up, sell', async (t) => {
  const { a, to, has, asked, play } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' });
  assert.deepEqual(asked[0], ['ship', 'Stanton'], 'for a ship, in the star system they are in');
  let c = a.stepCard(); assert.deepEqual([c.title, c.way, c.then], ['Rent a Golem', 'Area 18: you are here', 'Fly to Daymar']); assert.ok(has('Golem: 15,000 aUEC a day, reported 1 day ago.') && has('Shop: Traveler Rentals, Area 18.') && has('Confirm and pay'));
  c = to('Fly to Daymar'); assert.deepEqual([c.doneBy, c.then], ['place', 'Find the rocks']); assert.ok(has('About 40 of 100 rocks there have Agricium.') && has('click Daymar and press R')); assert.ok(!has('Boomite'), 'what explodes in the hold is nothing to begin with');
  play({ place: DAYMAR, landed: false }); c = a.stepCard(); assert.deepEqual([c.title, c.way], ['Find the rocks', 'Daymar: you are here']); assert.ok(has('shows 3,885 on your scanner') && has('Hold Tab'));
  c = to('Crack, then collect'); assert.ok(has('keep the power in the green') && has('ease off') && has('purple pieces')); assert.ok(c.keys.some((k) => k.keys === 'M'));
  c = to('Have it refined'); assert.equal(c.then, 'When you are there, this card shows how it goes on.'); assert.ok(has('click Port Tressler') && !has('Work Order'), 'first the flight');
  play({ place: TRESSLER, landed: true }); c = a.stepCard(); assert.equal(c.then, 'Sell it'); assert.ok(has('Setup Work Order') && has('Pick the method Dinyx Solventation') && !has('press R'));
  a.stepDone(); c = a.stepCard(); assert.deepEqual([c.title, c.then, a.followed().step.title], ['Pick up what was refined', 'Sell it', 'Sell it']); assert.ok(has('Press Collect'));
  a.stepDone(); c = a.stepCard(); assert.deepEqual([c.title, c.then], ['Sell it', 'When you are there, this card shows how it goes on.']); assert.ok(has('Agricium') || has('Area 18'));
  play({ place: AREA18 }); assert.ok(has('Agricium brings 30,000 aUEC per SCU there, reported 2 days ago.') && has('open Sell') && has('Press F2, then 1'));
});
test('mining with a ROC and by hand, and with a crew', async (t) => {
  const { a, to, has, asked, play } = await start(t); a.follow({ kind: 'earn', id: 'roc-mining' }); assert.deepEqual(asked[0], ['roc', 'Stanton']);
  let c = to('Fly to Daymar'); assert.equal(c.doneBy, 'landed'); assert.ok(has('Press N to put the landing gear down.')); play({ place: DAYMAR, landed: false }); assert.equal(a.stepCard().title, 'Fly to Daymar', 'still in the air'); assert.ok(has('landing gear') && !has('press R'));
  play({ landed: true }); assert.equal(a.stepCard().title, 'Find the rocks'); to('Heat, then collect'); assert.ok(has('drive out') && has('Point at the gems'));
  c = to('Sell the gems'); assert.match(c.way, /^Port Tressler/);
  a.unfollow(); play({ place: AREA18 }); a.beAt({ id: 'hand-mined-gems', step: 1, n: 5 }); assert.ok(has('Pyro RYT Multi-Tool: 400 aUEC, reported today.')); to('Loose crystals'); assert.ok(has('press F on each crystal')); to('Screen by the elevator'); assert.ok(has('Lower Elevator'));
  a.unfollow(); a.follow({ kind: 'earn', id: 'crew-mining' }); to('Give friends a seat'); assert.ok(has('Make a party')); play({ place: AREA18 }); c = to('Find the rocks'); assert.match(c.way, /^Daymar/); assert.ok(has('click Daymar') && has('Hold Tab'), 'this way has no step for the flight, so both stand there');
});
test('salvage: the job, the wreck, the hull, the boxes, the breaking, and who buys it', async (t) => {
  const { a, to, has } = await start(t); a.follow({ kind: 'earn', id: 'rented-salvage-ship' });
  to('Take the job'); assert.ok(has('Press Accept Offer.') && has('track the job')); to('Fly to the wreck'); assert.ok(has('Follow the marker on your visor.')); let c = to('Scrape the hull'); assert.ok(has('Move the beam slowly over the hull.') && has('tractor beam')); assert.equal(c.then, 'Hand in the RMC'); to('Hand in the RMC'); assert.ok(has('Lower Elevator'));
  a.unfollow(); a.follow({ kind: 'earn', id: 'salvage-claims' }); to('Buy a claim'); assert.ok(has('Claim')); c = to('Take cargo and parts'); assert.ok(has('Take your tractor beam in your hand') && has('Hold left mouse to grab')); to('Sell the RMC'); assert.ok(has('open Sell'));
  a.unfollow(); a.follow({ kind: 'earn', id: 'crew-salvage' }); c = to('Scrape, then break it'); assert.ok(has('Right Alt + W') && has('Right Alt + S')); assert.equal(c.then, 'Have the boxes refined');
});
test('where nobody knows the place, the way keeps what it says to everybody', async (t) => {
  const { a, to, has, asked } = await start(t, { line: false, placed: false }); a.follow({ kind: 'earn', id: 'ship-mining-rented' });
  assert.equal(asked.length, 0); to('Fly to Cellin'); assert.ok(has('click Cellin')); const c = to('Have it refined'); assert.equal(c.way, null); assert.ok(has('CRU-L1 or another station') && has('Pick a method') && !has('Dinyx'));
});
test('the places stay as they were when they began, the pages name the same one, and the helper keeps them when it starts again', async (t) => {
  const { a, to } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); a.rockWorth = () => [];
  assert.equal(to('Fly to Daymar').title, 'Fly to Daymar'); const { step } = a.followed(); assert.deepEqual([step.title, step.how, step.go], ['Fly to Daymar', ['About 40 of 100 rocks there have Agricium.'], { screen: 'way', params: { place: 'Daymar', system: 'Stanton' } }]);
  a.unfollow(); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); assert.equal(a.stepCard().title, 'Fly to Daymar', 'going back to it does not look for another place');
});

// --- What ticks a step ---
test('arriving ticks the flight, and only there', async (t) => {
  const { a, to, play, ticked } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); to('Fly to Daymar'); ticked.length = 0;
  play({ place: TRESSLER }); assert.equal(a.stepCard().title, 'Fly to Daymar'); play({ place: DAYMAR, landed: false }); assert.deepEqual([a.stepCard().title, ticked], ['Find the rocks', [[{ id: null, title: 'Fly to Daymar' }]]]);
  a.stepDone({ undo: true }); assert.equal(a.stepCard().title, 'Fly to Daymar'); play(); assert.equal(a.stepCard().title, 'Fly to Daymar', 'taken back it stays open');
});
test('paying the rent where the ship is for rent ticks that, and nothing else does', async (t) => {
  const { a, play } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' });
  play({ money: 399000 }); assert.equal(a.stepCard().title, 'Rent a Golem', 'that was a drink'); play({ place: TRESSLER }); play({ money: 384000 }); assert.equal(a.stepCard().title, 'Rent a Golem', 'as much, but elsewhere');
  play({ place: AREA18 }); play({ money: 368800 }); assert.equal(a.stepCard().title, 'Fly to Daymar');
});
test('money that comes in at the buyer ticks the sale, not while a job could have paid it', async (t) => {
  const { a, to, play } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); to('Sell it');
  play({ place: TRESSLER }); play({ money: 500000 }); assert.equal(a.stepCard()?.title, 'Sell it', 'not where it is sold'); play({ place: AREA18 }); play({ money: 500500 }); assert.equal(a.stepCard()?.title, 'Sell it', 'too little');
  const job = { revision: 1, details: { id: '', title: 'A job', from: '', step: null, done: 0, total: 0, endsAt: null } }; play({ job }); play({ money: 560500 }); assert.equal(a.stepCard()?.title, 'Sell it', 'the job may have paid that');
  play({ job: null }); play({ money: 620500 }); assert.equal(a.followed(), null, 'sold, and that was the last step');
});
test('picking up what was refined has a tick of its own for the key, Not yet takes it back, and the page ticks the whole step', async (t) => {
  const { a, to } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); to('Pick up what was refined');
  assert.equal(a.stepDone().step.title, 'Sell it'); assert.equal(a.stepCard().title, 'Sell it'); a.stepDone({ undo: true }); assert.equal(a.stepCard().title, 'Pick up what was refined');
  a.stepDone({ n: 6 }); assert.equal(a.followed(), null);
});
test('the card changes with the place, and whoever shows it hears of that', async (t) => {
  const { a, to, play, followed } = await start(t); a.follow({ kind: 'earn', id: 'ship-mining-rented' }); to('Have it refined'); const { id } = a.stepCard(); followed.length = 0;
  play(); assert.equal(followed.length, 0, 'nothing is new'); play({ place: TRESSLER }); assert.equal(followed.length, 1); assert.notEqual(a.stepCard().id, id);
});

// --- Trade runs ---
test('a run: each step has what, how and what comes next, with the price, its age and the kiosk', async (t) => {
  const { a, s } = await start(t, { line: false }); s.api.setSettings({ shipId: CUTLASS, scu: 46 }); a.follow({ kind: 'run', id: RUN, amounts: { 'commodity|agricium': 30 } }); const seen = [];
  while (a.stepCard()) { const c = a.stepCard(); seen.push(c); assert.ok(c.how.length > 0 && c.how.length <= MOST, c.title); assert.equal(c.then === null, c.n === c.of, c.title); assert.ok(!c.how.some((x) => /marker of the job/.test(x)), 'one\'s own goods have no marker'); a.stepDone(); }
  const by = (kind) => seen.filter((c) => c.kind === kind); const [buy] = by('buy'); const [sell] = by('sell');
  assert.ok(buy.how.includes('Choose the goods and the amount, then confirm.') && /^Buy 30 SCU of Agricium at 8,000 aUEC per SCU, 240,000 in all, reported/.test(buy.how[0])); assert.match(sell.how[0], /^Sell 30 SCU of Agricium at /); for (const c of [buy, sell]) { assert.doesNotMatch(c.way, /SCU/); assert.ok(c.way, 'where that is'); }; assert.ok(sell.how.includes('Press F at the trade kiosk and open Sell.') && sell.how.includes('Choose the goods and the amount, then confirm.'));
  assert.ok(by('fly')[0].how.some((x) => /switch the ship on/.test(x)), 'from the ground up'); assert.equal(by('route')[0].then, by('fly')[0].title); assert.ok(by('fly').every((c) => c.way), 'where it goes');
});
test('whoever flies already is not told how to take off', async (t) => {
  const { a, play } = await start(t); play({ landed: false }); a.follow({ kind: 'way', stops: [{ place: 'Port Tressler, microTech', system: 'Stanton' }] }); a.stepDone(); assert.equal(a.stepCard().kind, 'fly'); assert.ok(!a.stepCard().how.some((x) => /switch the ship on/.test(x)));
  play({ landed: true }); assert.ok(a.stepCard().how.some((x) => /switch the ship on/.test(x)));
});
const selling = async (t) => { const made = await start(t); const { a, play } = made; a.setSettings({ shipId: CUTLASS, scu: 46 }); play({ place: ['Stanton', 'Hurston'] }); a.follow({ kind: 'run', id: RUN, amounts: { 'commodity|agricium': 30 } }); while (a.followed().step.kind !== 'sell') a.stepDone(); const f = a.followed(); return { ...made, sum: f.step.lines[0].sum }; };
test('a run is sold when about its sum comes in at the counter, at once or in parts', async (t) => {
  const one = await selling(t); one.play({ place: AREA18 }); one.play({ money: 400000 + 500 }); assert.equal(one.a.followed()?.step.kind, 'sell'); one.play({ money: 400500 + one.sum * 0.95 }); assert.equal(one.a.followed(), null); assert.equal(one.ticked.length > 0, true);
  one.a.stepDone({ undo: true }); assert.equal(one.a.followed().step.kind, 'sell');
  const two = await selling(t); two.play({ place: AREA18 }); two.play({ money: 400000 + two.sum * 0.4 }); assert.equal(two.a.followed()?.step.kind, 'sell', 'the counter took a part'); two.play({ money: 400000 + two.sum }); assert.equal(two.a.followed(), null);
  const off = await selling(t); off.play({ place: TRESSLER }); off.play({ money: 400000 + off.sum }); assert.equal(off.a.followed()?.step.kind, 'sell', 'paid somewhere else');
});
test('the guide has a card of its own, and with nothing followed there is none', async (t) => {
  const { a } = await start(t, { line: false }); assert.equal(a.stepCard(), null); a.follow({ kind: 'path' }); assert.equal(a.stepCard(), null);
});
