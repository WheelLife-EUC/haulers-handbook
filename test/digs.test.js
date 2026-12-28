'use strict';
// Loops of mining and salvage: what a round brings and takes, how long filling the hold counts, how a followed one goes on by itself, and what the pages make of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/data/digs');
const { COMES_BACK } = require('../src/data/mining');
const { open, skip, DATA } = require('./page.cjs');
const { faults } = require('./faults.cjs');
const MIN = 60000;
/** Which step of a round that is, by its words. */
const keyOf = ({ title }) => Object.entries({ go: /^Fly to/, fill: /^(Fill|Scrape)/, refine: /^Have it/, collect: /^Pick up/, sell: /^Sell it/ }).find(([, is]) => is.test(title))?.[0];

const FIELD = { id: 'halo', system: 'Stanton', spots: [{ place: 'Far', system: 'Stanton' }, { place: 'Near', system: 'Stanton' }] };
const rocks = (chance = 30) => ({ chance, items: [{ name: 'Gold (Ore)', share: 30, inside: [{ name: 'Gold (Ore)', min: 40, max: 60 }] }, { name: 'Tin (Ore)', share: 10, inside: [{ name: 'Tin (Ore)', min: 20, max: 20 }] }, { name: 'Dust', share: 0, inside: [{ name: 'Dust (Ore)', min: 100, max: 100 }] }] });
const offer = (terminalId, price, demand = null, system = 'Stanton') => ({ terminalId, place: `Shop ${terminalId}`, system, price, demand, updatedAt: 1 });
const seconds = { Near: 60, Far: 600, 'Shop 1': 120, 'Shop 2': 1200, Works: 0 };
const flight = (a, b) => (a.place === b.place ? 0 : (seconds[a.place] ?? 0) + (seconds[b.place] ?? 0));
const round = (o = {}, ore = {}) => D.mineRound(FIELD, rocks(o.chance), { hold: 32, carry: 0, fill: 30, flight, ores: (key) => ({ gold: { name: 'Gold', refineries: [{ station: 'Works', system: 'Stanton', bonus: 10 }], sells: [offer(1, 6000)] }, ...ore })[key] ?? null, ...o });

test('what lies in a field is counted by how often its rocks turn up', () => {
  const mix = D.mixOf(rocks()); assert.ok(Math.abs(mix.get('gold') - 0.375) < 1e-9); assert.ok(Math.abs(mix.get('tin') - 0.05) < 1e-9); assert.equal(mix.has('dust'), false);
});
test('a round of mining: the nearest spot, what comes back from the refinery, one price, and every minute of it', () => {
  const r = round(); const back = 32 * 0.375 * COMES_BACK[3] * 1.1;
  assert.equal(r.at.place, 'Near'); assert.ok(Math.abs(r.back - back) < 1e-9); assert.ok(Math.abs(r.worth - back * 6000) < 1e-6); assert.deepEqual([r.every, r.cost, r.here], [4, null, false]);
  assert.equal(r.seconds, 2 * 60 + 30 * 60 + D.STOP * 60 + (2 * 120 + (D.STOP + 6) * 60) / 4); assert.ok(Math.abs(r.perHour - (r.profit * 3600) / r.seconds) < 1e-9);
});
test('the ship that carries the goods, what the shop takes and the fee all make it less', () => {
  assert.equal(round({ carry: 12 }).every, 2); const tiny = round({ carry: 3 }); assert.equal(tiny.every, 1); assert.ok(Math.abs(tiny.worth - 3 * 6000) < 1e-6);
  assert.ok(Math.abs(round({}, { gold: { name: 'Gold', refineries: [{ station: 'Works', system: 'Stanton', bonus: 10 }], sells: [offer(1, 6000, 4)] } }).worth - 6000) < 1e-6, 'four rounds sell to a shop that takes 4 SCU');
  const paid = round({ fee: () => 500 }); assert.ok(Math.abs(paid.cost - 500 * paid.back) < 1e-6); assert.ok(paid.profit < round().profit); assert.equal(round({ fee: () => 1e6 }), null);
});
test('a nearer shop beats a slightly better price, and another star system is left out', () => {
  const at = (...sells) => round({}, { gold: { name: 'Gold', refineries: [{ station: 'Works', system: 'Stanton', bonus: 0 }], sells } });
  assert.equal(at(offer(1, 6000), offer(2, 6100)).shop.terminalId, 1); assert.equal(at(offer(1, 6000), offer(2, 60000)).shop.terminalId, 2); assert.equal(round({ flight: () => null }), null);
  assert.equal(round({}, { gold: { name: 'Gold', refineries: [{ station: 'Works', system: 'Pyro', bonus: 0 }], sells: [offer(1, 6000)] } }), null);
});
test('where there is less to find it takes longer, but never without end', () => {
  assert.equal(D.minutesIn(30, 30), 30); assert.equal(D.minutesIn(30, 60), 30); assert.equal(D.minutesIn(30, 15), 45); assert.equal(D.minutesIn(30, 0.001), 75); assert.equal(D.minutesIn(30, null), 75);
});
test('a round of salvage fills the hold, and sells no more than the shop takes', () => {
  const r = D.scrapeRound(FIELD, { hold: 12, fill: 30, sells: [offer(1, 7600), offer(2, 7700)], flight, chance: 30 }); assert.deepEqual([r.shop.terminalId, r.back, r.worth, r.at.place], [1, 12, 91200, 'Near']); assert.equal(r.seconds, 2 * 180 + 1800 + 360);
  assert.equal(D.scrapeRound(FIELD, { hold: 12, fill: 30, sells: [offer(1, 7600, 5)], flight, chance: 30 }).back, 5); assert.equal(D.scrapeRound(FIELD, { hold: 12, fill: 30, sells: [], flight, chance: 30 }), null);
});
test('minutes to fill it: what they said, else the middle of their own rounds, else a guess', () => {
  assert.deepEqual(D.fillOf(null, 'mining', 32), { minutes: 30, by: 'guess' }); assert.deepEqual(D.fillOf({ set: null, seen: [90, 20, 25] }, 'mining', 32), { minutes: 25, by: 'flown', rounds: 3 }); assert.deepEqual(D.fillOf({ set: 45, seen: [20] }, 'mining', 32), { minutes: 45, by: 'said' });
  assert.ok(D.guess('salvage', 420) > D.guess('salvage', 224)); for (const n of [0, 4, 241, NaN, null]) assert.equal(D.fits(n), false); assert.equal(D.fits(5), true);
});

/** The real service on the saved lists, with a clock of its own and a game that says where the ship is and what money there is. */
async function played(t) {
  const { stage } = require('./ui/stage.cjs'); const dir = require('./ui/room.cjs')(); const first = await stage({ data: DATA, dir }); const clock = { now: first.now() }; first.close();
  const line = { state: 'off' }; const say = (name) => { line.state = name; line.given.onState(name); }; const dial = (given) => { line.given = given; return { start: () => say('calling'), retry() {}, hurry() {}, stop() {}, state: () => line.state }; };
  const lock = { ready: async () => true, seal: async (x) => Buffer.from(x), open: async (x) => ({ text: String(x), stale: false }) }; const down = async () => { throw new Error('down'); };
  const s = require('../src/service').createService({ dir, now: () => clock.now, lock, dial, net: { wikiDetail: down, fetchCstonePage: down, fetchGuide: down, fetchStatus: down, pricePast: down, refresh: async () => [] } }); t.after(() => s.game.stop());
  await s.api.gameKey('made-up comet lantern'); s.api.setSettings({ game: true, gameAsked: true }); await s.game.start(); say('open'); let sequence = 0;
  const at = (path) => ({ path: path.map((name) => ({ id: `Record_${name}`, name })), law: null });
  /** So many seconds, landed or not, at a place and with so much money. */
  const play = (secs, landed, path, money) => { for (let i = 0; i < secs; i++) { clock.now += 1000; line.given.onFrame({ header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'seat', role: 'pilot', money, crime: 0, food: 0.8, water: 0.8, place: at(path), job: null }, vehicle: { name: 'Vulture', model: 'DRAK_Vulture', type: 'ship', landed, fuel: 0.9, jumpFuel: 0.9, travel: null }, events: [] }); } };
  return { api: s.api, play, wait: (ms) => { clock.now += ms; } };
}

test('the list holds real rounds for each ship, the best hour first', { skip }, async (t) => {
  const { api } = await played(t);
  for (const what of ['mining', 'salvage']) {
    const g = api.digs({ what }); assert.ok(g.rows.length > 5, what); assert.ok(g.ships.length > 2); assert.ok(!g.ships.some((x) => /Hyun|Arrastra/.test(x.name)), 'none that nobody can buy');
    g.rows.forEach((r, i) => { assert.ok(!i || g.rows[i - 1].perHour >= r.perHour); assert.ok(r.profit > 0 && r.minutes >= r.work && r.goods.length); assert.equal(!!r.station, what === 'mining'); assert.equal(api.dig(r.id).row.id, r.id); assert.equal(r.shop.system, r.area.system); });
    assert.ok(new Set(g.rows.map((r) => r.area.id)).size === g.rows.length, 'one for each field');
  }
  for (const bad of [null, undefined, '', 'x', 'mining|x', 'mining|a|b|c|d', {}, 'digging|a|b|c|1']) { assert.equal(api.dig(bad).row, null, String(bad)); assert.notEqual(api.follow({ kind: 'dig', id: bad })?.kind, 'dig'); }
});
test('what they say about the time counts, and nonsense does not', { skip }, async (t) => {
  const { api } = await played(t); const { ship, rows: [was] } = api.digs({}); api.digMinutes(ship.id, 90); const g = api.digs({}); assert.deepEqual(g.fill, { minutes: 90, by: 'said' }); assert.ok(g.rows[0].perHour < was.perHour);
  api.digMinutes(ship.id, 9999); assert.equal(api.digs({}).fill.by, 'guess'); api.digMinutes('nothing', 30); api.digMinutes(ship.id, null); assert.equal(api.digs({}).fill.by, 'guess');
});
test('a round of mining goes on without end, and the ore is sold every few rounds', { skip }, async (t) => {
  const { api } = await played(t); const { rows: [r] } = api.digs({}); const f = api.follow({ kind: 'dig', id: r.id }); assert.deepEqual([f.kind, f.id, f.loop.lap, f.steps.map(keyOf)], ['dig', r.id, 1, ['go', 'fill', 'refine']]);
  const keys = []; for (let i = 0; i < 60 && api.followed().loop.lap <= r.every + 1; i++) { const x = api.followed(); keys.push(`${x.loop.lap}${keyOf(x.step)}`); api.stepDone({ n: x.n }); }
  assert.ok(keys.includes(`${r.every + 1}sell`)); assert.ok(keys.includes(`${r.every + 1}collect`)); assert.equal(keys.filter((k) => /sell/.test(k)).length, 1); assert.equal(api.followed().loop.lap, r.every + 2); assert.equal(keyOf(api.followed().step), 'go');
  api.stepDone({ undo: true }); assert.deepEqual([api.followed().loop.lap, keyOf(api.followed().step)], [r.every + 1, 'sell'], 'and one step back is the last one of the round before'); api.unfollow(); assert.equal(api.followed(), null);
});
test('a round of salvage sells every time, and each step has its card', { skip }, async (t) => {
  const { api } = await played(t); const { rows: [r] } = api.digs({ what: 'salvage' }); api.follow({ kind: 'dig', id: r.id }); const seen = [];
  for (let i = 0; i < 3; i++) { const x = api.followed(); const c = api.stepCard(); seen.push(keyOf(x.step)); assert.match(c.way, /^Round 1/); assert.ok(c.how.length, keyOf(x.step)); api.stepDone({ n: x.n }); } assert.deepEqual(seen, ['go', 'fill', 'sell']); assert.equal(api.followed().loop.lap, 2);
});

test('the game moves it on: at the wrecks, landed with a full hold, and paid. The minutes in between count from then on', { skip }, async (t) => {
  const { api, play, wait } = await played(t); const { ship, rows: [r] } = api.digs({ what: 'salvage' }); const step = () => { const f = api.followed(); return [f.loop.lap, keyOf(f.step)]; };
  const wrecks = [r.area.system, 'Somewhere', r.area.place]; const shop = [r.shop.system, 'Planet', r.shop.place]; play(8, false, [r.area.system], 1000); api.follow({ kind: 'dig', id: r.id }); assert.deepEqual(step(), [1, 'go']);
  play(8, false, wrecks, 1000); assert.deepEqual(step(), [1, 'fill']); play(8, true, shop, 1000); assert.deepEqual(step(), [1, 'fill'], 'nobody fills a hold in a few seconds');
  play(8, false, wrecks, 1000); wait(42 * MIN); play(8, false, shop, 1000); assert.deepEqual(step(), [1, 'fill'], 'flying by is no landing'); play(8, true, shop, 1000); assert.deepEqual(step(), [1, 'sell']);
  const { fill } = api.digs({ what: 'salvage', ship: ship.id }); assert.equal(fill.by, 'flown'); assert.ok(Math.abs(fill.minutes - 42) <= 1, String(fill.minutes)); play(8, true, shop, 1000 + r.goods[0].price * 6); assert.deepEqual(step(), [2, 'go']);
  api.stepDone({ undo: true }); assert.deepEqual(step(), [1, 'sell']); api.stepDone({ undo: true }); assert.deepEqual(step(), [1, 'fill']); assert.equal(api.digs({ what: 'salvage', ship: ship.id }).fill.by, 'guess', 'taken back, it was no round');
});
test('ore is sold one after the other: the round is over when they leave the shop', { skip }, async (t) => {
  const { api, play } = await played(t); const { rows } = api.digs({}); const r = rows.find((x) => x.goods.length > 1 && !x.here); const shop = [r.shop.system, 'Planet', r.shop.place]; play(8, false, [r.area.system], 1000); api.follow({ kind: 'dig', id: r.id });
  for (let i = 0; i < 40 && keyOf(api.followed().step) !== 'sell'; i++) api.stepDone({ n: api.followed().n }); const { lap } = api.followed().loop; play(8, true, shop, 1000); play(8, true, shop, 21000); play(8, true, shop, 51000); assert.equal(keyOf(api.followed().step), 'sell'); play(8, false, shop, 51000); assert.deepEqual([keyOf(api.followed().step), api.followed().loop.lap], ['go', lap + 1]);
});

test('the pages are clean in every form, with and without a round in hand', { skip }, async () => {
  for (const form of ['wide', 'tall', 'narrow']) for (const what of ['mining', 'salvage']) {
    const list = await open(['mine', { tab: 'loops', what }], { form }); assert.deepEqual(faults(list), [], `${form} ${what}`); assert.match(list.text, /an hour/); assert.match(list.text, /only a guess/);
  }
  let id; const before = async (api) => { ({ rows: [{ id }] } = api.digs({})); api.follow({ kind: 'dig', id }); }; await open(['mine', { tab: 'loops' }], { before });
  for (const form of ['wide', 'tall', 'narrow']) { const page = await open(['mine', { tab: 'loops', dig: id }], { form }); assert.deepEqual(faults(page), [], form); assert.match(page.text, /Start this loop/); const on = await open(['mine', { tab: 'loops', dig: id }], { form, before }); assert.deepEqual(faults(on), [], form); assert.match(on.text, /Round 1, step 1 of 3/); }
  const gone = await open(['mine', { tab: 'loops', dig: 'mining|x|y|z|1' }]); assert.match(gone.text, /no longer pays/);
});
test('Start on the page follows it, Done goes on, and Stop ends it', { skip }, async () => {
  let id; await open(['mine', { tab: 'loops' }], { before: async (api) => { ({ rows: [{ id }] } = api.digs({})); } }); const page = await open(['mine', { tab: 'loops', dig: id }], { before: async () => {} });
  await page.press('Start this loop'); assert.equal(page.api.followed().kind, 'dig'); await page.press('Done, what is next?'); assert.equal(keyOf(page.api.followed().step), 'fill'); await page.press('Stop the loop'); assert.equal(page.api.followed(), null);
});
test('an order started at the refinery is the step they are at, and says that the hold was full', { skip }, async (t) => {
  const { api } = await played(t); const { rows: [r] } = api.digs({}); api.follow({ kind: 'dig', id: r.id }); const where = () => [api.followed().loop.lap, keyOf(api.followed().step)];
  const order = () => { const old = new Set(api.timers().map((x) => x.id)); const { id } = api.addTimer(`Gold at ${r.station.short}`, 60).find((x) => !old.has(x.id)); api.noteOrder(id, { method: 'Cormack', cost: 100 }); };
  order(); assert.deepEqual(where(), [1, 'go'], 'on the way there it is another order'); api.stepDone({ n: 1 }); order(); assert.deepEqual(where(), [2, 'go']); api.stepDone({ undo: true }); assert.deepEqual(where(), [1, 'refine']);
});
