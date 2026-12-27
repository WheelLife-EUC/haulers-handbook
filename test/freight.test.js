'use strict';
// What lies in a store, read off the Freight Manager: the screen itself, when it is looked at, and what is written down. The words of the screen are those of a picture of the real one; how a row of its list looks is made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');
const run = promisify(require('node:child_process').execFile);
const { createFreight } = require('../src/hover/freight');
const { createFreightReader } = require('../src/hover/freightreader');
const { toLines } = require('../src/hover/hover');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { world } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const temp = require('./temp.cjs');

// --- The screen ---
const GOODS = ['Elespo', 'Agricium', 'Agricium (Ore)', 'Medical Supplies', 'Gold', 'Tin', 'Recycled Material Composite'].map((name) => ({ id: name, name }));
const screen = createFreight({ goods: GOODS, others: ['Novikov Helmet'] });
/** What the text reader gives for these texts, [text, x, y, height], on a screen whose lines sink by `lean`. */
function seen(texts, lean = 0) {
  const words = texts.map(([text, x, y, h = 24]) => { let at = x; return text.split(' ').map((w) => { const box = [w, at, y + lean * (at + w.length * h * 0.3), w.length * h * 0.6, h]; at += (w.length + 0.6) * h * 0.6; return box; }); });
  return { words, lines: toLines(words) };
}
const head = (store = '50/10000 SCU', lift = '0/896 SCU') => [['FREIGHT MANAGER', 200, 60, 48], ['Search', 1500, 70], ['SELECTED: 0', 1700, 160], [lift, 260, 200], ['PERSONAL INVENTORY', 200, 250], ['LOCATION', 200, 290, 34], ['UNSELECT ALL SHOWN', 800, 160], [store, 1700, 200], ['RAISED', 220, 1100, 28]].filter(([text]) => text);
/** A list of rows, or of tiles, with [name, figure, words under the name, count]. */
const rows = (...all) => all.flatMap(([name, figure, , count], i) => [[name, 700, 400 + i * 80, 28], count && [count, 1300, 402 + i * 80], figure && [figure, 1600, 402 + i * 80]].filter(Boolean));
const tiles = (...all) => all.flatMap(([name, ...under], i) => [[name, 500 + i * 500, 600, 28], ...under.filter(Boolean).map((text, k) => [text, 500 + i * 500, 640 + k * 34])]);
const read = (texts, lean) => screen.read(seen(texts, lean)).store;
const LEANS = [0, 0.09, -0.07];
const G = (id, scu) => ({ id, scu });

test('goods and amounts are read, in rows and in tiles, level and at an angle', () => {
  for (const lean of LEANS) for (const draw of [rows, tiles]) {
    assert.deepEqual(read([...head(), ...draw(['Elespo', '34 SCU'], ['Gold', '16 SCU'])], lean), { sure: true, empty: false, goods: [G('Elespo', 34), G('Gold', 16)], left: [] }, `${draw.name} ${lean}`);
  }
  assert.deepEqual(read([...head('1,234/10,000 SCU'), ...rows(['EIespo', '1,200 SCU'], ['Gold', '34 SCU'])]).goods, [G('Elespo', 1200), G('Gold', 34)], 'a letter that was misread, and thousands');
  assert.deepEqual(read([...head(), ...rows(['Elespo', '34 SCU'], ['Elespo', '16 SCU'])]).goods, [G('Elespo', 50)], 'a row for each box');
  assert.deepEqual(read([...head('4/10000 SCU'), ...tiles(['Recycled Material', 'Composite', '4 SCU'])]).goods, [G('Recycled Material Composite', 4)], 'a name on two lines');
  assert.deepEqual(read([...head('6/10000 SCU'), ...tiles(['Agricium', '(Ore)', '6 SCU'])]).goods, [G('Agricium (Ore)', 6)]);
});
test('beside a count the total says whether the figure is that of one box', () => {
  assert.deepEqual(read([...head('32/10000 SCU'), ...rows(['Elespo', '8 SCU', null, 'x4'])]).goods, [G('Elespo', 32)]);
  assert.deepEqual(read([...head('8/10000 SCU'), ...rows(['Elespo', '8 SCU', null, 'x4'])]).goods, [G('Elespo', 8)]);
  assert.equal(read([...head('20/10000 SCU'), ...rows(['Elespo', '8 SCU', null, 'x4'])]).sure, false);
});
test('cargo of a job is not the player\'s, whatever the job is called', () => {
  for (const lean of LEANS) assert.deepEqual(read([...head('40/10000 SCU'), ...tiles(['Medical Supplies', 'Cargo Retrieval', '6 SCU'], ['Elespo', '34 SCU'])], lean), { sure: true, empty: false, goods: [G('Elespo', 34)], left: ['Medical Supplies'] });
  assert.deepEqual(read([...head('34/10000 SCU'), ...tiles(['Elespo', 'Commodity', '34 SCU'])]).goods, [G('Elespo', 34)], 'its kind is no job');
  const both = read([...head('40/10000 SCU'), ...tiles(['Elespo', 'Cargo Retrieval', '6 SCU'], ['Elespo', '34 SCU'])]);
  assert.deepEqual([both.goods, both.left], [[G('Elespo', 34)], ['Elespo']]);
});
test('a list that does not add up to the total is only so much at least', () => {
  assert.deepEqual(read([...head('90/10000 SCU'), ...rows(['Elespo', '34 SCU'], ['Gold', '16 SCU'])]), { sure: false, empty: false, goods: [G('Elespo', 34), G('Gold', 16)], left: [] }, 'scrolled or searched');
  assert.equal(read([...head('58/10000 SCU'), ...rows(['Elespo', '34 SCU'], ['Gold', '16 SCU'], ['Something new', '8 SCU'])]).sure, false, 'a thing nobody knows can be one that was misread');
  assert.equal(read([...head('58/10000 SCU'), ...rows(['Elespo', '34 SCU'], ['Gold', '16 SCU'], ['Novikov Helmet', '8 SCU'])]).sure, true, 'gear is known');
});
test('what does not fit gives nothing at all', () => {
  const list = rows(['Elespo', '34 SCU'], ['Gold', '16 SCU']);
  for (const [why, texts] of Object.entries({
    'more than the total': [...head('40/10000 SCU'), ...list], 'no total of the store': [...head(''), ...list], 'no total of the elevator': [...head('50/10000 SCU', ''), ...list],
    'a figure that is none': [...head('50/10000 SCU'), ...rows(['Elespo', 'E4 SCU'])], 'names without figures': [...head(), ...rows(['Elespo'], ['Gold'])],
    'something on the elevator that is not listed': [...head('50/10000 SCU', '8/896 SCU'), ...list],
  })) assert.equal(read(texts), null, why);
});
test('with goods on the elevator, the totals say which side is the store', () => {
  const left = tiles(['Elespo', '8 SCU'], ['Gold', '16 SCU'], ['Agricium', '34 SCU']);
  assert.deepEqual(read([...head('50/10000 SCU', '8/896 SCU'), ...left]).goods, [G('Agricium', 34), G('Gold', 16)]);
  assert.deepEqual(read([...head('24/10000 SCU', '34/896 SCU'), ...left]).goods, [G('Elespo', 8), G('Gold', 16)]);
  assert.equal(read([...head('8/10000 SCU', '8/896 SCU'), ...tiles(['Elespo', '8 SCU'], ['Gold', '8 SCU'])]), null, 'either could be the store');
  assert.deepEqual(read([...head('0/10000 SCU', '8/896 SCU'), ...tiles(['Elespo', '8 SCU'])]), { sure: true, empty: false, goods: [], left: [] });
});
test('an empty store is known as one', () => assert.deepEqual(read(head('0/10000 SCU')), { sure: true, empty: true, goods: [], left: [] }));
test('other screens are not taken for it', () => {
  const shop = [['COMMODITY', 60, 40], ['Elespo', 60, 90, 30], ['34 SCU', 560, 92], ['Gold', 60, 160, 30], ['16 SCU', 560, 162]];
  assert.deepEqual(screen.read(seen(shop)), { here: false, store: null, refused: null });
  assert.equal(screen.read(seen(head().slice(1))).here, false, 'without its title');
  assert.equal(screen.read(seen([['FREIGHT MANAGER', 200, 60, 48]])).here, false, 'the title alone can stand on a sign');
  assert.equal(screen.signs(seen(shop).lines), '');
  assert.equal(screen.signs(seen([['PERSONAL INVENTORY', 200, 60], ['LOCATION', 200, 100]]).lines), '', 'the inventory has these too');
  assert.equal(screen.signs(seen([['UNSELECT ALL SHOWN', 200, 60]]).lines), '', 'one button is no sign');
  assert.notEqual(screen.signs(seen([['FREIGHT MANAGFR', 200, 60, 48]]).lines), '');
  assert.notEqual(screen.signs(seen([['UNSELECT ALL SHOWN', 200, 60], ['50/10000 SCU', 900, 60]]).lines), '');
});
test('the box with the error hides the list and names the goods of the job', () => {
  const box = [['FREIGHT MANAGER', 200, 60, 48], ['Search', 1500, 70], ['FREIGHT ITEM VALIDATION FAILED. PLEASE RETRY.', 400, 300, 40], ['UNABLE TO STORE MISSION ITEM(S) AT THIS LOCATION', 560, 580, 28], ['Medical Supplies', 840, 640, 20], ['Cargo Retrieval', 850, 662, 16], ['Medical Supplies', 840, 690, 20], ['EXIT KIOSK', 830, 860]];
  assert.deepEqual(screen.read(seen(box)), { here: true, store: null, refused: ['Medical Supplies'] });
});
test('the real text reader and this one together, level and at the angle of the real screen', { skip: process.platform !== 'win32' }, async () => {
  const dir = temp();
  const ps = (file, ...args) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, file), ...args], { windowsHide: true, maxBuffer: 1 << 24 });
  await ps('freight.ps1', '-Folder', dir);
  for (const way of ['level', 'angle', 'other']) {
    const see = async (name) => { const { words } = JSON.parse((await ps('../src/hover/reader.ps1', '-Image', path.join(dir, `${name}-${way}.png`), '-ScreenHeight', '1440')).stdout); return screen.read({ words, lines: toLines(words) }); };
    assert.deepEqual((await see('rows')).store, { sure: true, empty: false, goods: [G('Agricium (Ore)', 12), G('Elespo', 34), G('Recycled Material Composite', 4)], left: [] }, way);
    assert.deepEqual((await see('tiles')).store, { sure: true, empty: false, goods: [G('Agricium', 16), G('Elespo', 34)], left: ['Medical Supplies'] }, way);
    assert.deepEqual((await see('refused')).refused, ['Medical Supplies'], way);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

// --- When it is looked at. The time is made up, as in ranks.test.js ---
const HAS = (...goods) => ({ here: true, refused: null, store: { sure: true, empty: !goods.length, goods, left: [] } });
const OTHER = { here: false, store: null, refused: null };
const wait = async (t, ms) => { for (let i = 0; i < ms; i++) { t.mock.timers.tick(1); await new Promise(setImmediate); } };
const mocked = new WeakSet();
function reader(t, pages, more = {}) {
  if (!mocked.has(t)) { mocked.add(t); t.mock.timers.enable({ apis: ['setTimeout'] }); }
  const s = { looks: 0, took: [], shown: [], may: true, clock: 0 };
  s.r = createFreightReader({
    signs: (lines) => lines.join('|'), read: async () => { const p = pages[Math.min(s.looks++, pages.length - 1)]; if (p instanceof Error) throw p; return p; },
    take: (found) => { s.took.push(found.store ? found.store.goods.map((g) => `${g.id} ${g.scu}`).join() : 'refused'); return more.said ?? { lines: ['x'] }; }, show: () => s.shown.push(s.took.at(-1)), may: () => s.may, now: () => s.clock, next: 8, sure: 2, ...more,
  });
  t.after(() => s.r.stop());
  return s;
}
test('a list is taken when two looks say the same, and again only when it changes', async (t) => {
  const s = reader(t, [HAS(G('Elespo', 3)), HAS(G('Elespo', 34)), HAS(G('Elespo', 34)), HAS(G('Elespo', 34)), HAS(G('Elespo', 10))]);
  s.r.saw(['FREIGHT']); await wait(t, 120);
  assert.deepEqual([s.took, s.shown], [['Elespo 34', 'Elespo 10'], ['Elespo 34', 'Elespo 10']]);
  assert.ok(s.looks > 6, 'it goes on looking while the screen is open');
});
test('an empty list has to stay empty for a while, since the game is slow to fill it', async (t) => {
  const s = reader(t, [HAS(), HAS(), HAS(), HAS(G('Elespo', 34))]);
  s.r.saw(['F']); await wait(t, 80);
  assert.deepEqual(s.took, ['Elespo 34']);
  const none = reader(t, [HAS()]);
  none.r.saw(['F']); await wait(t, 20); assert.deepEqual(none.took, []); await wait(t, 40); assert.deepEqual(none.took, ['']);
});
test('it ends with the screen, with the game in the back, without a reader, and after long without news', async (t) => {
  const s = reader(t, [HAS(G('A', 1)), OTHER, HAS(G('A', 1)), OTHER, OTHER]);
  s.r.saw(['F']); await wait(t, 80); assert.deepEqual([s.looks, s.r.open()], [5, false], 'one look that fails to see it is no end');
  const back = reader(t, [HAS(G('A', 1))]);
  back.r.saw(['F']); await wait(t, 1); back.may = false; await wait(t, 40); assert.deepEqual([back.looks, back.took, back.r.open()], [1, [], false]);
  back.r.saw(['F']); assert.equal(back.r.open(), false);
  const bad = reader(t, [new Error('no reader')]); bad.r.saw(['F']); await wait(t, 40); assert.deepEqual([bad.looks, bad.r.open()], [1, false]);
  const long = reader(t, [HAS(G('A', 1))], { enough: 4 }); long.r.saw(['F']); await wait(t, 150); assert.equal(long.r.open(), false);
});
test('another screen with the same words is looked at once, and what has nothing new is not shown', async (t) => {
  const s = reader(t, [OTHER]); s.r.saw(['F']); await wait(t, 20); s.r.saw(['F']); await wait(t, 20); assert.equal(s.looks, 1); s.clock += 3000; s.r.saw(['F']); await wait(t, 5); assert.equal(s.looks, 2);
  const none = reader(t, [HAS(G('A', 1))]); none.r.saw([]); await wait(t, 20); assert.equal(none.looks, 0, 'without a sign nothing is read');
  for (const said of [null, { lines: [] }]) { const q = reader(t, [HAS(G('A', 1))], { take: () => said }); q.r.saw(['F']); await wait(t, 30); assert.deepEqual(q.shown, []); }
});

// --- What is written down ---
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from(text), open: async (sealed) => ({ text: sealed.toString(), stale: false }) };
const spot = (id, name, planet_name) => ({ id, name, star_system_name: 'Stanton', planet_name, is_available_live: 1, is_visible: 1 });
function lists() {
  const r = world();
  r.uexCities = [spot(1, 'Area 18', 'ArcCorp'), spot(2, 'Lorville', 'Hurston')];
  for (const [id, city] of [[901, r.uexCities[0]], [902, r.uexCities[1]]]) {
    r.uexTerminals.push({ id, name: `Admin ${id}`, star_system_name: 'Stanton', planet_name: city.planet_name, city_name: city.name, id_city: city.id });
    r.uexCommodityPrices.push({ id_commodity: r.uexCommodities.find((c) => c.name === 'Agricium').id, id_terminal: id, price_buy: 0, price_sell: 9000, status_sell: 2, date_modified: Math.floor(NOW / 1000), commodity_name: 'Agricium' });
  }
  return r;
}
const at = (...names) => ({ path: names.map((name) => ({ id: name, name })), law: null });
const [AREA18, LORVILLE] = [at('Stanton', 'ArcCorp', 'Area18'), at('Stanton', 'Hurston', 'Lorville')];
/** A helper that somebody plays with. `hold` stands in for the part of the helper that knows what is aboard. */
async function play(t, { place = AREA18, dir = temp(), game = true } = {}) {
  const fresh = !fs.existsSync(path.join(dir, 'cache'));
  if (fresh) { const cache = createStore(path.join(dir, 'cache')); for (const [name, value] of Object.entries(lists())) if (name !== 'cstonePages') cache.write(name, value); }
  const clock = { now: NOW };
  const line = { state: 'off' };
  const say = (name) => { line.state = name; line.given.onState(name); };
  const dial = (given) => { line.given = given; return { start: () => say('calling'), retry() {}, hurry() {}, stop: () => { if (line.state !== 'off') say('off'); }, state: () => line.state }; };
  const s = createService({ dir, now: () => clock.now, net: { refresh: async () => [] }, lock: LOCK, dial });
  t.after(() => s.game.stop());
  let n = 0;
  const go = (where, job = null) => { for (let i = 0; i < 60; i++) { clock.now += 100; line.given.onFrame({ header: { sequence: ++n, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'foot', role: '', money: 1000, crime: 0, food: 0.8, water: 0.8, place: where, job: job && { revision: 7, details: { id: '', title: 'Cargo Retrieval', from: '', step: job, done: 0, total: 0, endsAt: null } } }, vehicle: null, events: [] }); } };
  if (game) { await s.api.gameKey('made up'); s.api.setSettings({ game: true }); await s.game.start(); say('open'); go(place); }
  const id = (name) => s.api.search(name, { limit: 1 })[0].id;
  const [AGRI, NEON] = [id('Agricium'), 'commodity|something'];
  const take = (goods, more = {}) => s.takeStore({ here: true, refused: null, store: { sure: true, empty: false, left: [], goods: Object.entries(goods).map(([x, scu]) => G(x, scu)), ...more } });
  return { s, dir, clock, go, take, AGRI, NEON, say, list: () => s.api.stash().map((x) => [x.what, x.amount, x.place]), book: () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')) };
}
test('what lies there is written down for the place the game names, and twice the same changes nothing', async (t) => {
  const { s, take, AGRI, clock, list } = await play(t);
  assert.equal(s.storeKnown(), true);
  assert.deepEqual(take({ [AGRI]: 34 }), { ok: true, title: 'In storage at Area 18', lines: ['34 SCU Agricium'], unsure: [] });
  const [row] = s.api.stash();
  assert.deepEqual([row.what, row.amount, row.place, row.placeId, row.readAt, row.least], ['Agricium', 34, 'Area 18', 'id_city:1', clock.now, false]);
  clock.now += 60000;
  assert.deepEqual(take({ [AGRI]: 34 }).lines, []);
  assert.deepEqual([list(), s.api.stash()[0].id, s.api.stash()[0].readAt], [[['Agricium', 34, 'Area 18']], row.id, clock.now], 'only seen again');
  assert.deepEqual(take({ [AGRI]: 10 }).lines, ['10 SCU Agricium, was 34', '24 SCU Agricium now counts as in your ship']);
  assert.deepEqual(take({}).lines, ['No more Agricium, was 10 SCU', '10 SCU Agricium now counts as in your ship']);
  assert.deepEqual([list(), s.api.cargoAboard().scu], [[], 34]);
  assert.deepEqual(take({ [AGRI]: 34 }).lines, ['34 SCU Agricium', '34 SCU Agricium no longer counts as in your ship']);
  assert.equal(s.api.cargoAboard().scu, 0, 'and back again');
});
test('a list that goes on takes nothing off and only says "at least"', async (t) => {
  const { s, take, AGRI, list } = await play(t);
  take({ [AGRI]: 34 });
  assert.deepEqual([take({ [AGRI]: 8 }, { sure: false }).lines, list()], [[], [['Agricium', 34, 'Area 18']]]);
  assert.deepEqual(take({ [AGRI]: 40 }, { sure: false }).lines, ['At least 40 SCU Agricium']);
  assert.equal(s.api.stash()[0].least, true);
  take({ [AGRI]: 44 });
  assert.deepEqual([s.api.stash()[0].least, s.api.stash()[0].amount], [false, 44]);
});
test('without the game nobody knows the place, so nothing is written down', async (t) => {
  const off = await play(t, { game: false });
  assert.deepEqual([off.s.storeKnown(), off.take({ [off.AGRI]: 34 }), off.list()], [false, null, []]);
  const lost = await play(t);
  lost.say('away');
  assert.deepEqual([lost.s.storeKnown(), lost.take({ [lost.AGRI]: 34 }), lost.list()], [false, null, []]);
  const open = await play(t, { place: at('Stanton', 'ArcCorp') });
  assert.equal(open.s.storeKnown(), false, 'somewhere on a planet is no place');
});
test('a note by hand is taken for the same goods, and stays when no reading has ever seen it', async (t) => {
  const { s, take, AGRI, list } = await play(t);
  s.api.addStash('agricium', 'area 18', 20);
  s.api.addStash('My good helmet', 'Area 18');
  const { id } = s.api.stash().find((x) => x.what === 'Agricium');
  take({});
  assert.equal(list().length, 2, 'it can lie in the hangar');
  assert.deepEqual(take({ [AGRI]: 34 }).lines, ['34 SCU Agricium, was 20']);
  assert.deepEqual([list().length, s.api.stash().find((x) => x.what === 'Agricium').id], [2, id], 'one line, the same one');
  take({});
  assert.deepEqual(list(), [['My good helmet', 1, 'Area 18']], 'a reading had seen it, and now it is gone');
});
test('another place keeps its own list', async (t) => {
  const { go, take, AGRI, list } = await play(t);
  take({ [AGRI]: 34 }); go(LORVILLE);
  assert.deepEqual(take({ [AGRI]: 5 }).lines, ['5 SCU Agricium']);
  take({});
  assert.deepEqual(list(), [['Agricium', 34, 'Area 18']]);
});
test('cargo of a job in the store changes nothing about the player\'s own', async (t) => {
  const { take, AGRI, list } = await play(t);
  take({ [AGRI]: 34 });
  assert.deepEqual([take({}, { left: [AGRI] }).lines, list()], [[], [['Agricium', 34, 'Area 18']]]);
});

/** The part under test alone, with a stand-in for the hold. */
function alone() {
  const calls = [];
  const book = { stash: [], stores: {} };
  const c = { calls, book, place: 'Port Tressler' };
  const byId = new Map([['commodity|elespo', { id: 'commodity|elespo', kind: 'commodity', name: 'Elespo' }]]);
  const places = [{ name: 'Port Tressler', system: 'Stanton' }, { name: 'Area 18', system: 'Stanton' }];
  const ctx = {
    m: { catalog: { byId, list: [...byId.values()] }, places, spell: (x) => x }, now: () => 5, emit() {}, api: { game: () => ({ now: { job: c.job ? { step: c.job } : null } }) },
    book: { get: () => book, once: (f) => f(), setStash(l) { book.stash = l; }, setStores(x) { book.stores = x; } },
    game: { here: () => ({ live: true, at: c.place, name: c.place, around: false, system: 'Stanton' }) },
    shop: { place: ({ place }) => places.find((p) => p.name === place) ?? null, short: (x) => x },
    hold: { mine: () => c.lying ?? [], put(o) { calls.push(['put', o]); return c.off ? 0 : o.scu; }, take(o) { calls.push(['take', o]); return Math.min(o.scu, c.aboard ?? 0); } },
  };
  const { hover } = require('../src/api/freight')(ctx);
  c.take = (scu, more) => hover.takeStore({ here: true, refused: null, store: { sure: true, empty: false, left: [], goods: scu ? [G('commodity|elespo', scu)] : [], ...more } });
  c.refuse = () => hover.takeStore({ here: true, store: null, refused: ['commodity|elespo'] });
  c.moves = () => calls.splice(0);
  return c;
}
const OUT = (scu) => ['put', { id: 'commodity|elespo', scu, by: 'freight', from: { place: 'Port Tressler', system: 'Stanton' } }];
const IN = (scu) => ['take', { id: 'commodity|elespo', scu, by: 'freight' }];
test('what left the store since the last sure reading went into the ship, and what came in is off it', () => {
  const c = alone();
  c.take(34);
  assert.deepEqual(c.moves(), [], 'the first reading of a place moves nothing');
  assert.deepEqual(c.take(10).lines, ['10 SCU Elespo, was 34', '24 SCU Elespo now counts as in your ship']);
  assert.deepEqual(c.moves(), [OUT(24)]);
  c.take(10); assert.deepEqual(c.moves(), []);
  c.aboard = 5;
  assert.deepEqual(c.take(30).lines, ['30 SCU Elespo, was 10', '5 SCU Elespo no longer counts as in your ship']);
  assert.deepEqual(c.moves(), [IN(20)]);
  c.take(0); assert.deepEqual(c.moves(), [OUT(30)]);
  c.take(9); c.off = true; assert.deepEqual(c.take(4).lines, ['4 SCU Elespo, was 9'], 'the part that counts what is aboard is switched off, so nothing is said about the ship');
});
test('goods bought at a place and found in its store at the first reading are there, and not in the ship as well', () => {
  const lying = (scu, place = 'Port Tressler') => [{ id: 'commodity|elespo', scu, from: { place, system: 'Stanton' } }];
  const c = alone();
  c.lying = lying(34); c.aboard = 34;
  assert.deepEqual(c.take(34).lines, ['34 SCU Elespo', '34 SCU Elespo no longer counts as in your ship']);
  assert.deepEqual(c.moves(), [IN(34)]);
  c.lying = []; c.take(0); assert.deepEqual(c.moves(), [OUT(34)], 'then they load it');
  const more = alone(); more.lying = lying(34); more.take(50); assert.deepEqual(more.moves(), [IN(34)], 'never more than they bought here');
  const less = alone(); less.lying = lying(34); less.take(10); assert.deepEqual(less.moves(), [IN(10)], 'the rest is loaded');
  const old = alone(); old.lying = lying(34); old.book.stash = [{ id: 1, what: 'Elespo', entryId: 'commodity|elespo', place: 'Port Tressler', amount: 20 }]; old.take(24); assert.deepEqual(old.moves(), [IN(4)], 'what they had written down lay there before');
  const far = alone(); far.lying = lying(34, 'Area 18'); far.take(34); assert.deepEqual(far.moves(), [], 'bought elsewhere');
  const part = alone(); part.lying = lying(34); part.take(34, { sure: false }); assert.deepEqual(part.moves(), []);
});
test('an unsure reading, another place and what the player took off the list themselves move nothing', () => {
  const c = alone();
  c.take(34); c.take(40, { sure: false }); assert.deepEqual(c.moves(), []);
  c.take(44); assert.deepEqual(c.moves(), [IN(10)], 'held against the last sure one');
  c.book.stash = []; c.take(0); assert.deepEqual(c.moves(), [], 'they pressed Taken, or a run sold it');
  c.take(10); c.moves(); c.place = 'Area 18'; c.take(3); assert.deepEqual(c.moves(), []);
  c.take(0, { left: ['commodity|elespo'] }); assert.deepEqual(c.moves(), [], 'a job has some of it now');
});
test('an elevator that refuses the goods of the tracked job says where they belong, if that is sure', () => {
  const c = alone();
  assert.equal(c.refuse(), null);
  c.job = 'Deliver 0/3 SCU of Elespo to Area 18';
  assert.deepEqual(c.refuse(), { ok: true, title: 'Not the drop-off for Elespo', lines: ['The job you track wants it at Area 18, not here in Port Tressler.'], unsure: [] });
  for (const job of ['Deliver 0/3 SCU of Gold to Area 18', 'Deliver 0/3 SCU of Elespo to Nobody Knows It', 'Deliver 0/3 SCU of Elespo to Port Tressler', 'Collect 0/3 SCU of Elespo from Area 18', 'Talk to somebody']) { c.job = job; assert.equal(c.refuse(), null, job); }
  assert.deepEqual([c.book.stash, c.calls], [[], []]);
});

// --- What is kept ---
test('the last reading outlasts a restart, and what the game told is deleted with it', async (t) => {
  const first = await play(t);
  first.take({ [first.AGRI]: 34 }); first.s.game.stop();
  const { s, take, AGRI, book, list } = await play(t, { dir: first.dir });
  assert.deepEqual(list(), [['Agricium', 34, 'Area 18']]); assert.ok(s.api.stash()[0].readAt);
  assert.deepEqual(Object.values(book().stores).map((x) => x.all), [{ [AGRI]: 34 }]);
  assert.deepEqual(take({ [AGRI]: 10 }).lines, ['10 SCU Agricium, was 34', '24 SCU Agricium now counts as in your ship']);
  s.api.addStash('Agricium', 'Lorville', 7); s.api.addStash('Helmet', 'Area 18');
  const saved = (kind) => s.api.saved().find((r) => r.kind === kind);
  assert.ok(saved('told').what.includes('stores')); assert.equal(saved('notes').count, 2, 'only what the player wrote');
  fs.writeFileSync(path.join(first.dir, 'book-damaged-1796000000000.json'), `${JSON.stringify(book()).slice(0, -3)}`);
  await s.api.forget('told');
  assert.deepEqual([list().sort(), book().stores, saved('told').what.includes('stores')], [[['Agricium', 7, 'Lorville'], ['Helmet', 1, 'Area 18']], {}, false]);
  const damaged = fs.readFileSync(path.join(first.dir, 'book-damaged-1796000000000.json'), 'utf8');
  assert.doesNotMatch(damaged, /"readAt"|Stanton\|Area 18/); assert.match(damaged, /Lorville/);
});
test('an amount put right by hand is the player\'s own, and stays when the rest is deleted', async (t) => {
  const { s, take, AGRI, list, book } = await play(t);
  take({ [AGRI]: 34 });
  assert.equal(s.api.setStash(s.api.stash()[0].id, 30)[0].readAt, null, 'the screen did not say that');
  await s.api.forget('told');
  assert.deepEqual(list(), [['Agricium', 30, 'Area 18']]);
  assert.equal('readAt' in book().stash[0], false);
});

// --- All of it together: the texts on the screen in, the list out ---
test('from the words on the screen to the list, while the player stores, scrolls, searches, leaves and comes back', async (t) => {
  const { s, list, go } = await play(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = []; const now = { texts: [], front: true };
  const reads = createFreightReader({ signs: s.storeSigns, read: async () => s.seeStore(seen(now.texts, 0.09)), take: s.takeStore, show: (got) => shown.push(got.lines), may: () => now.front && s.storeKnown(), now: () => 0, next: 8, sure: 2, later: 0 });
  t.after(() => reads.stop());
  const screenHas = async (texts, more = 40) => { now.texts = texts; reads.saw(seen(texts, 0.09).lines); await wait(t, more); };
  const news = () => shown.splice(0);
  await screenHas([...head('40/10000 SCU'), ...tiles(['Agricium', '34 SCU'], ['Agricium', 'Cargo Retrieval', '6 SCU'])]);
  assert.deepEqual([news(), list()], [[['34 SCU Agricium']], [['Agricium', 34, 'Area 18']]], 'without the box of the job');
  await screenHas([...head('34/10000 SCU'), ...tiles(['Agricium', '34 SCU'])]); assert.deepEqual(news(), []);
  await screenHas([...head('10/10000 SCU'), ...tiles(['Agricium', '10 SCU'])]); assert.deepEqual(news(), [['10 SCU Agricium, was 34', '24 SCU Agricium now counts as in your ship']]);
  await screenHas([...head('10/10000 SCU')]); assert.deepEqual([news(), list()], [[], [['Agricium', 10, 'Area 18']]], 'a search that finds nothing takes nothing off');
  now.front = false; await screenHas([...head('0/10000 SCU')]); assert.deepEqual([reads.open(), news(), list().length], [false, [], 1], 'the game is in the back');
  now.front = true; await screenHas([['SHOPS', 60, 40], ['Agricium', 60, 90, 30], ['99 SCU', 560, 92]]); assert.deepEqual([reads.open(), news()], [false, []], 'another screen');
  await screenHas([...head('0/10000 SCU')], 80); assert.deepEqual([news(), list()], [[['No more Agricium, was 10 SCU', '10 SCU Agricium now counts as in your ship']], []]);
  reads.stop(); go(LORVILLE); await screenHas([...head('5/10000 SCU'), ...rows(['Agricium', '5 SCU'])]); assert.deepEqual(list(), [['Agricium', 5, 'Lorville']]);
});
