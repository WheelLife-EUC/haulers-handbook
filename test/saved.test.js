'use strict';
// What the helper keeps, deleting each part of it alone, and putting back what was deleted by mistake.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { world } = require('./world.cjs');
const { NOW, O3 } = require('./fixture.cjs');
const temp = require('./temp.cjs');

const DAY = 86400000;
const GLADIUS = 'b6b59889';
const MONEY = 214567;
const KEY = 'made-up comet lantern';
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };
const swallow = (t) => t.mock.method(console, 'error', () => {});

/** A notebook with something of everything, told, typed and read. */
const BOOK = () => ({
  goals: [{ id: 'g1', title: 'Buy a Vulture', from: null, steps: [{ id: 's1', text: 'Save up', need: null, have: 0, unit: '', done: false }] }], ticks: { worm: ['data'] }, owned: ['bp2'], pins: [O3], hangar: 5, notes: 'mine alone',
  timers: [{ id: 't1', text: 'Refinery', until: NOW + DAY, told: false, load: { id: 'commodity|gold', scu: 15.4, more: [{ id: 'commodity|tin', scu: 2 }] } }], stash: [{ id: 'k1', what: 'Spare pens', entryId: null, place: 'Lorville', amount: 8, at: NOW - DAY }],
  rep: { 'Headhunters|FactionReputation': 700 }, repAt: { 'Headhunters|FactionReputation': NOW - DAY }, repIn: { 'Headhunters|FactionReputation': { name: 'Neutral', min: 0 } }, repAll: false, did: { m1: NOW - DAY },
  split: { came: 5000, holder: 'Kai', cut: null, people: [{ name: 'Kai', paid: 0, share: 1 }] }, splits: [{ id: 'sp1', at: NOW - DAY, came: 900, holder: 'Kai', cut: null, people: [{ name: 'Kai', paid: 0, share: 1 }, { name: 'Rhea', paid: 0, share: 1 }] }],
  danger: [{ id: 'd1', at: NOW - DAY, place: 'Rustville, Pyro I', system: 'Pyro', placeId: null, how: 'attacked', words: 'by hand', keep: false }, { id: 'd2', at: NOW - DAY, place: 'Port Tressler, microTech', system: 'Stanton', placeId: null, how: 'killed', words: '', keep: true, fromGame: true }],
  crime: 2, told: { money: NOW - 5, crime: NOW - 5, law: 'Crusader', ship: NOW - 5, shipId: GLADIUS, scu: 77 },
  trades: [{ key: 'k', way: 'buy', id: 'commodity|agricium', scu: 12, sum: 33456, cost: null, place: 'Port Tressler, microTech', system: 'Stanton', from: null, at: NOW - DAY, by: 'money' }],
  reads: [{ at: NOW - 9, page: 'rep', lines: ['Headhunters: Neutral', '214,567 aUEC', 'CrimeStat 2'], was: { rep: { 'Headhunters|FactionReputation': 5 }, money: { money: 200123, budget: 200123 }, moneyAt: NOW - 9, crime: 1 } }],
  coach: { on: true, asked: true, level: 'some', home: null, shipId: GLADIUS, money: MONEY, minutes: 60, crew: null, likes: [], risk: null, done: ['tutorials'], skipped: [], at: null, log: [{ at: NOW - 9, money: 200123 }, { at: NOW - 5, money: MONEY, told: true, most: 288001, start: true }], reached: { 'money-100000': NOW - 9, rank: NOW - DAY } },
});
const SETTINGS = () => ({ hover: true, onTop: true, budget: MONEY, scu: 77, shipId: GLADIUS, at: { place: 'Port Tressler, microTech', name: 'Port Tressler', system: 'Stanton', by: 'game', seen: NOW - 5 } });
/** The way in hand and the one that waits, as follow() writes them down: with where the player was when they began. */
const WAYS = () => {
  const way = (place) => ({ kind: 'way', stops: [{ place, system: 'Stanton', fetch: false, from: { place: 'Port Tressler, microTech', system: 'Stanton', around: false, placeId: null, short: 'Port Tressler' } }], amounts: null, run: null, done: [`${place}:route:1`], since: NOW - 5 });
  return { follow: { kind: 'way', id: 'two', since: NOW - 5, before: { kind: 'way', id: 'one', since: NOW - 9, way: way('Lorville, Hurston') } }, way: way('Area 18, ArcCorp') };
};

/** The data folder of a helper that is full of everything it can keep, with a few things in it that are not its own. */
function folder({ book = BOOK(), settings = SETTINGS(), data = world() } = {}) {
  const dir = temp();
  const cache = createStore(path.join(dir, 'cache'), () => NOW - 3600000);
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  const put = (name, what) => { const file = path.join(dir, ...name.split('/')); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof what === 'string' ? what : JSON.stringify(what, null, 1)); };
  if (book) put('book.json', book);
  if (settings) put('settings.json', settings);
  put('game.key', LOCK && Buffer.from([...KEY].reverse().join('')).toString('base64'));
  put('uex.key', Buffer.from([...KEY].reverse().join('')).toString('base64'));
  put('seen.json', { visits: [{ id: 5, last: NOW - 9, where: { terminalId: 203, by: 'game' }, shop: null, reads: [], rows: [{ id: 'commodity|agricium', name: 'Agricium', side: 'sell', price: 2500, scu: 12, status: 3, at: NOW - 9 }] }] });
  put(`kiosk-5-${NOW - 9}.jpg`, 'a picture');
  put('details/item-one.json', { savedAt: NOW, data: { a: 1 } });
  put('details/guide-Two.json', { savedAt: NOW, data: { b: 2 } });
  put('history/cargo.json', { since: 1, shops: { '1|2': [[1, 1, 5, 0]] } });
  put('history/gear.json', { since: 1, shops: {} });
  put('book-damaged-1796000000000.json', { ...BOOK(), rep: { a: 'abc' } });
  put('electron/Preferences', '{"window":1}');
  put('background.jpg', 'a picture');
  put('cache/readme.txt', 'not from the helper');
  put('history/readme.txt', 'not from the helper');
  put('book-of-the-player.json', '{"money":1}');
  return { dir, put };
}
const start = (dir, { now = () => NOW, net = {} } = {}) => createService({ dir, now, lock: LOCK, net: { refresh: async () => [], ...net } });
/** Every file of the folder with what is in it. */
const tree = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => { const file = path.join(f.parentPath, f.name); return [path.relative(dir, file).replaceAll('\\', '/'), fs.readFileSync(file, 'latin1')]; }));
/** Which files are gone, new or other than before. */
const moved = (was, is) => [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((name) => was[name] !== is[name]).sort();
const row = (s, kind) => s.api.saved().find((r) => r.kind === kind);

// --- What there is ---
test('each part says how large it is, how much is in it and from when it is', () => {
  const { dir, put } = folder();
  const size = (name) => fs.statSync(path.join(dir, name)).size;
  const s = start(dir);
  assert.deepEqual(s.api.saved().map((r) => r.kind), ['notes', 'told', 'key', 'seen', 'share', 'settings', 'lists', 'pages', 'prices', 'damaged']);
  const notes = row(s, 'notes');
  assert.deepEqual([notes.bytes, notes.at, notes.restorable], [size('book.json'), Math.round(fs.statSync(path.join(dir, 'book.json')).mtimeMs), null]);
  assert.equal(notes.count, 18, 'the split in hand, a finished one, two marked places, a goal, a tick list, a blueprint, a pin, the hangar, a text, a timer, a thing somewhere, a rank, a job, a reading, and of the guide a level, the minutes and a step');
  const told = row(s, 'told');
  assert.deepEqual([told.count, told.what.slice(0, 3), told.bytes], [told.what.length, ['money', 'crime', 'ship'], null]);
  assert.equal(told.at, NOW - 5); assert.ok(told.what.includes('trades'));
  assert.deepEqual([row(s, 'key').count, row(s, 'pages').count, row(s, 'prices').count, row(s, 'damaged').count], [1, 2, 2, 1]);
  const lists = row(s, 'lists');
  const own = fs.readdirSync(path.join(dir, 'cache')).filter((f) => f.endsWith('.json'));
  assert.deepEqual([lists.count, lists.bytes], [own.length, own.reduce((n, f) => n + size(`cache/${f}`), 0)]);
  assert.ok(lists.of > lists.count, 'how many there can be is said too');
  put('cache/uexFuel.json.tmp', 'half a list');
  put('cache/ofAnOlderHelper.json', '{}');
  assert.deepEqual([row(s, 'lists').count, row(s, 'lists').bytes], [lists.count, lists.bytes + 13], 'what is left over has a size, but is no list');
  assert.equal(row(s, 'damaged').at, 1796000000000, 'a damaged copy is from the day it was put aside');
  assert.doesNotThrow(() => structuredClone(s.api.saved()));
});
test('a mark that belongs to a thing counts with it, and the way in hand is one thing', () => {
  const [was, more] = [BOOK(), { rented: [GLADIUS], have: ['a', 'b'], swaps: { a: 'b' }, fabricator: true, events: { 'Red Wind': NOW }, fitted: { [GLADIUS]: { s1: 'x', s2: 'y' } } }];
  const count = (book) => row(start(folder({ book }).dir), 'notes').count;
  assert.equal(count({ ...was, watched: { [O3]: { at: NOW, sold: true, made: false } }, started: { g1: NOW, worm: NOW }, touched: { g1: NOW, worm: NOW } }), 18);
  assert.equal(count({ ...was, started: { polaris: NOW } }), 19, 'a goal somebody began, and nothing in it is ticked yet');
  const way = { kind: 'run', stops: ['Lorville', 'Area 18'], amounts: null, run: { cargo: 'x' }, done: [0], since: NOW };
  assert.equal(count({ ...was, way, follow: { kind: 'way', id: null, since: NOW, before: null }, reading: { title: 'Mining', heading: null, piece: 2, at: NOW } }), 21);
  assert.equal(count({ ...was, ...more }), 25);
});
test('with nothing saved yet every part is there and empty', () => {
  const s = start(temp());
  assert.deepEqual(s.api.saved().map(({ kind, bytes, count, at, restorable }) => [kind, bytes, count, at, restorable]), [
    ['notes', 0, 0, null, null], ['told', null, 0, null, null], ['key', 0, 0, null, null], ['seen', 0, 0, null, null], ['share', 0, 0, null, null], ['settings', 0, 0, null, null], ['lists', 0, 0, null, null], ['pages', 0, 0, null, null], ['prices', 0, 0, null, null],
  ]);
  assert.deepEqual(row(s, 'told').what, []);
});

// --- Deleting ---
test('each part can be deleted alone, and every other file stays as it is, byte for byte', async () => {
  const cache = Object.keys(world()).filter((name) => name !== 'cstonePages').map((name) => `cache/${name}.json`);
  const expected = {
    notes: ['book.json', `deleted/book-${NOW}.json`], settings: ['settings.json', `deleted/settings-${NOW}.json`], key: ['game.key', 'seen.json', 'settings.json'], seen: [`kiosk-5-${NOW - 9}.jpg`, 'seen.json'], share: [`kiosk-5-${NOW - 9}.jpg`, 'uex.key'], lists: cache, pages: ['details/guide-Two.json', 'details/item-one.json'],
    prices: ['history/cargo.json', 'history/gear.json'], damaged: ['book-damaged-1796000000000.json'], told: ['book-damaged-1796000000000.json', 'book.json', 'seen.json', 'settings.json'],
  };
  const kept = { told: expected.told, key: ['seen.json', 'settings.json'] }; // written anew: with the line to the game goes the place it told last, and those where prices were seen
  for (const [kind, files] of Object.entries(expected)) {
    const { dir } = folder();
    const s = start(dir);
    const was = tree(dir);
    const said = await s.api.forget(kind);
    const is = tree(dir);
    assert.deepEqual(moved(was, is), files.toSorted(), kind);
    for (const name of files) if (!name.startsWith('deleted/')) assert.equal(name in is, !!kept[kind]?.includes(name), `${name} after ${kind}`);
    assert.deepEqual(said, s.api.saved(), 'the answer says how it stands now');
    assert.equal(said.find((r) => r.kind === kind)?.count ?? 0, 0, kind);
  }
});
test('what is no part of it is left alone, and so is everything when nobody says what to delete', async () => {
  const { dir } = folder();
  const s = start(dir);
  const was = tree(dir);
  for (const junk of [undefined, null, 'nope', 5, 'electron', '../book', 'constructor', {}]) { await s.api.forget(junk); s.api.restore(junk); }
  s.api.restore('told');
  s.api.restore('notes');
  assert.deepEqual(moved(was, tree(dir)), []);
});
test('after the notes are deleted the helper knows nothing about the player, and what is noted then is kept', async () => {
  const { dir } = folder();
  const s = start(dir);
  const seen = [];
  s.on('book', () => seen.push('book'));
  await s.api.forget('notes');
  assert.deepEqual(seen, ['book'], 'the pages are told');
  assert.deepEqual([s.api.goals().own, s.api.home().notes, s.api.timers().length, s.api.repTracks()[0].rep, s.api.you().crime, s.api.you().did], [[], '', 0, null, null, []]);
  s.api.addGoal({ title: 'A new one' });
  s.api.pin(O3, true);
  s.api.setCrime(1);
  const again = start(dir);
  assert.deepEqual([again.api.goals().own.map((g) => g.title), again.api.home().pins.length, again.api.you().crime, again.api.home().trouble], [['A new one'], 1, 1, null], 'also what was asked of a part that was there before');
});
test('settings go back to how they came, and the window hears of it', async () => {
  const { dir } = folder();
  const s = start(dir);
  let told = null;
  s.on('settings', (next) => { told = next; });
  await s.api.forget('settings');
  assert.deepEqual([told.onTop, told.budget, told.shipId, told.hover], [false, 50000, '', true]);
  assert.deepEqual(s.api.settings(), told);
  s.api.setSettings({ strip: true });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).strip, true);
});
test('deleted lists are fetched again, all of them, and until then the pages have nothing', async () => {
  const { dir } = folder();
  const asked = [];
  let come = null;
  const s = start(dir, { net: { refresh: async (store, o) => { asked.push(o.force); await new Promise((done) => { come = done; }); store.write('uexItemPrices', world().uexItemPrices); return [{ name: 'uexItemPrices', label: 'x', ok: true, fetched: true, error: null }]; } } });
  let news = 0;
  s.on('data', () => news++);
  assert.equal(s.api.boot().hasData, true);
  await s.api.forget('lists');
  assert.deepEqual([asked, news, s.api.boot().hasData, s.api.search('omnisky')], [[true], 1, false, []]);
  come();
  await new Promise(setImmediate);
  assert.deepEqual([news, s.api.boot().hasData, s.api.search('omnisky').length], [2, true, 2]);
});
test('lists that are deleted while they are being fetched are fetched once more', async () => {
  const { dir } = folder();
  const asked = [];
  const come = [];
  const s = start(dir, { net: { refresh: async (_, o) => { asked.push(o.force); await new Promise((done) => { come.push(done); }); return []; } } });
  const first = s.api.refresh();
  await s.api.forget('lists');
  assert.deepEqual(asked, [false]);
  come[0]();
  await first;
  await new Promise(setImmediate);
  assert.deepEqual(asked, [false, true]);
  come[1]();
});
test('lists that do not come back are no reason to stop', async (t) => {
  swallow(t);
  const { dir } = folder();
  const s = start(dir, { net: { refresh: async () => { throw new Error('the site is down'); } } });
  await s.api.forget('lists');
  await new Promise(setImmediate);
  assert.equal(s.api.boot().hasData, false);
});
test('a shop that only a deleted page knew of is gone from the lists as well', async () => {
  const { dir, put } = folder();
  put('details/cstone-cs-only.json', { savedAt: NOW, data: { rows: [{ location: 'Stanton - microTech - New Babbage - Shop', price: 1500, verifiedAt: NOW }] } });
  const s = start(dir, { net: { refresh: async () => [{ name: 'uexCommodities', label: 'x', ok: false, fetched: false, silent: true, error: 'could not connect' }] } });
  assert.equal(s.api.search('multi-tool')[0].buy.price, 1500);
  await s.api.refresh();
  let due = null;
  s.on('data', (d) => { due = d.offline; });
  await s.api.forget('pages');
  assert.equal(s.api.search('multi-tool')[0].buy, null);
  assert.equal(due, true, 'nobody answered at the last try, so the next one stays due');
});
test('the passphrase is gone from the helper and from the disk', async () => {
  const { dir } = folder();
  const s = start(dir);
  await s.game.start();
  assert.equal(s.api.game().key, true);
  await s.api.forget('key');
  assert.deepEqual([s.api.game().key, fs.existsSync(path.join(dir, 'game.key')), row(s, 'key').count], [false, false, 0]);
  s.game.stop();
});
test('a file that another program keeps shut: the player is told, and nothing is lost', async (t) => {
  swallow(t);
  const { dir } = folder();
  const s = start(dir);
  const shut = (file) => t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY', path: file }); });
  shut('book.json');
  await assert.rejects(s.api.forget('notes'), (err) => err.message === `This could not be deleted. Is a file in this folder write-protected, or open in another program? ${dir}`);
  await assert.rejects(s.api.forget('told'), /^Error: This could not be deleted\./);
  t.mock.restoreAll();
  assert.deepEqual([s.api.home().notes, s.api.you().crime, s.api.you().money], ['mine alone', 2, MONEY]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')).coach.money, MONEY);
});

test('notes and settings that cannot be saved say why, and are saved as soon as somebody asks again', (t) => {
  swallow(t);
  const { dir } = folder();
  const s = start(dir);
  const stuck = () => ['notes', 'settings'].map((kind) => row(s, kind).stuck);
  assert.deepEqual([stuck(), s.api.saved().filter((r) => 'stuck' in r).length], [[null, null], 2]);
  const heard = [];
  s.on('book', () => heard.push(s.api.home().notes));
  const full = t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('no room'), { code: 'ENOSPC' }); });
  assert.throws(() => s.api.setNotes('new'), /Is the disk full/);
  assert.deepEqual(stuck(), ['The disk is full.', null]);
  s.api.setSettings({ onTop: false });
  assert.deepEqual(stuck(), ['The disk is full.', 'The disk is full.']);
  full.mock.restore();
  assert.deepEqual(stuck(), [null, null]);
  const now = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  assert.deepEqual([now('book.json').notes, now('settings.json').onTop], ['new', false]);
});
test('notes and settings that another program kept shut at the start are back as soon as it lets go, with what was noted since', async (t) => {
  swallow(t);
  const { dir } = folder({ settings: { ...SETTINGS(), keys: { scan: 'F9' } } });
  const read = fs.readFileSync;
  const held = t.mock.method(fs, 'readFileSync', (name, ...a) => { if (/(?:book|settings)\.json$/.test(String(name)) && path.dirname(name) === dir) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' }); return read(name, ...a); });
  const s = start(dir);
  const stuck = () => ['notes', 'settings'].map((kind) => row(s, kind).stuck);
  assert.deepEqual(stuck(), ['book', 'settings'].map((name) => `The file ${name}.json is write-protected, or open in another program.`));
  assert.throws(() => s.api.addGoal({ title: 'Buy a Polaris' }), /another program/);
  s.api.setSettings({ letters: 1.25 });
  assert.deepEqual([s.api.goals().own.map((g) => g.title), s.api.settings().hover], [['Buy a Polaris'], false]);
  const heard = [];
  for (const event of ['book', 'settings']) s.on(event, () => heard.push(event));
  held.mock.restore();
  assert.deepEqual(stuck(), [null, null]);
  assert.deepEqual(new Set(heard), new Set(['book', 'settings']), 'the pages hear of it');
  assert.deepEqual([s.api.goals().own.map((g) => g.title), s.api.home().notes, s.api.home().trouble], [['Buy a Polaris', 'Buy a Vulture'], 'mine alone', null]);
  const { letters, hover, keys, budget } = s.api.settings();
  assert.deepEqual([letters, hover, keys.scan, budget], [1.25, true, 'F9', MONEY]);
  const next = start(dir);
  assert.deepEqual([next.api.goals().own.length, next.api.settings().letters, next.api.settings().hover], [2, 1.25, true]);
});

// --- Putting back ---
test('deleted notes come back whole within seven days', async () => {
  const { dir } = folder();
  const clock = { now: NOW };
  const s = start(dir, { now: () => clock.now });
  const before = structuredClone(s.api.goals().own);
  const file = JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8'));
  await s.api.forget('notes');
  assert.deepEqual([row(s, 'notes').count, row(s, 'notes').restorable], [0, NOW + 7 * DAY], 'until then');
  clock.now += 7 * DAY - 1;
  const later = start(dir, { now: () => clock.now });
  assert.deepEqual(later.api.goals().own, []);
  let told = 0;
  later.on('book', () => told++);
  const said = later.api.restore('notes');
  assert.equal(told, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')), file, 'nothing is missing');
  assert.deepEqual([said.find((r) => r.kind === 'notes').restorable, later.api.goals().own, later.api.home().notes, later.api.you().crime, later.api.coach().me.money], [null, before, 'mine alone', 2, MONEY]);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'deleted')), []);
});
test('after seven days they are gone', async () => {
  const { dir } = folder();
  const clock = { now: NOW };
  const s = start(dir, { now: () => clock.now });
  await s.api.forget('notes');
  await s.api.forget('settings');
  clock.now += 7 * DAY;
  assert.equal(row(s, 'notes').restorable, null, 'also while the helper stays open');
  assert.deepEqual(fs.readdirSync(path.join(dir, 'deleted')), []);
  s.api.restore('notes');
  assert.deepEqual(s.api.goals().own, []);

  const next = folder();
  await start(next.dir).api.forget('notes');
  start(next.dir, { now: () => NOW + 8 * DAY });
  assert.deepEqual(fs.readdirSync(path.join(next.dir, 'deleted')), [], 'and at the latest at the next start');
});
test('what was noted since the notes were deleted stays when they come back', async () => {
  const { dir } = folder();
  const s = start(dir);
  await s.api.forget('notes');
  s.api.addGoal({ title: 'A new one' });
  s.api.setNotes('and this');
  s.api.tick('worm', 'team', true);
  s.api.setOwned('bp1', true);
  s.api.setDid(['m2'], true);
  s.api.setCrime(4);
  s.api.coachMoney(300);
  s.api.setRep('Headhunters|FactionReputation', 20);
  s.api.restore('notes');
  assert.deepEqual(s.api.goals().own.map((g) => g.title), ['A new one', 'Buy a Vulture'], 'the newest first, as always');
  assert.equal(s.api.home().notes, 'mine alone\nand this');
  const book = JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8'));
  assert.deepEqual([book.ticks.worm.toSorted(), book.owned.toSorted(), Object.keys(book.did).toSorted(), book.pins, book.timers.length, book.stash.length], [['data', 'team'], ['bp1', 'bp2'], ['m1', 'm2'], [O3], 1, 1]);
  assert.deepEqual([book.crime, book.coach.money, book.rep['Headhunters|FactionReputation']], [4, 300, 20], 'what they said last counts');
  assert.deepEqual([book.told.crime, book.told.law, book.told.money, book.told.ship], [undefined, undefined, undefined, NOW - 5], 'and that is not from the game');
  assert.deepEqual(book.coach.log.map((x) => x.money), [200123, MONEY, 300], 'in the order of time');
  assert.deepEqual([book.coach.level, book.coach.done, book.coach.asked], ['some', ['tutorials'], true]);
});
test('of the ways the later one stays, and not one mixed out of both', async () => {
  const way = (stops, more) => ({ kind: 'sell', stops, amounts: null, run: null, done: [], since: NOW, ...more });
  const old = { way: way(['Lorville', 'Area 18'], { done: ['Lorville'], amounts: { a: 1 } }), reading: { title: 'Mining', heading: 'Lasers', piece: 3, at: NOW - 5 } };
  const { dir, put } = folder({ book: { ...BOOK(), ...old } });
  const s = start(dir);
  const file = () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8'));
  await s.api.forget('notes');
  const next = way(['Orison']);
  put('book.json', { way: next });
  start(dir).api.restore('notes');
  assert.deepEqual([file().way, file().reading], [next, old.reading]);
});
test('settings that were set back come back too, with what was set since', async () => {
  const { dir } = folder();
  const s = start(dir);
  await s.api.forget('settings');
  s.api.setSettings({ strip: true, keys: { step: 'Control+Alt+X' } });
  let told = null;
  s.on('settings', (next) => { told = next; });
  s.api.restore('settings');
  assert.deepEqual([told.onTop, told.budget, told.shipId, told.strip, told.keys.step, told.keys.window], [true, MONEY, GLADIUS, true, 'Control+Alt+X', 'Control+Alt+H']);
  assert.equal(row(s, 'settings').restorable, null);
});
test('whoever presses Delete twice in a row gets back what the first press took', async () => {
  const { dir } = folder({ settings: { ...SETTINGS(), newsSeen: '5.0.0' } });
  const s = start(dir);
  for (const kind of ['notes', 'settings']) await Promise.all([s.api.forget(kind), s.api.forget(kind)]);
  assert.equal(s.api.settings().newsSeen, '5.0.0');
  s.api.coachSet({ on: true, asked: true }); // turned on again before the page was drawn anew: nothing of what they wrote down
  await s.api.forget('notes');
  assert.equal(fs.readdirSync(path.join(dir, 'deleted')).length, 2, 'one of each, and no empty ones on top of them');
  for (const kind of ['notes', 'settings']) await s.api.restore(kind);
  assert.deepEqual([s.api.home().notes, s.api.goals().own.length, s.api.settings().budget, s.api.settings().onTop], ['mine alone', 1, MONEY, true]);
});
test('of notes that were deleted twice both can be put back, the last ones first', async () => {
  const { dir } = folder();
  const s = start(dir);
  await s.api.forget('notes');
  s.api.addGoal({ title: 'A new one' });
  await s.api.forget('notes');
  assert.equal(fs.readdirSync(path.join(dir, 'deleted')).length, 2);
  s.api.restore('notes');
  assert.deepEqual([s.api.goals().own.map((g) => g.title), row(s, 'notes').restorable], [['A new one'], NOW + 7 * DAY]);
  s.api.restore('notes');
  assert.deepEqual([s.api.goals().own.map((g) => g.title), row(s, 'notes').restorable], [['A new one', 'Buy a Vulture'], null]);
});

// --- What the game told ---
const TRACES = ['214567', '214,567', '200123', '288001', GLADIUS, 'Port Tressler', 'Crusader', '"scu": 77', 'CrimeStat 2', 'money-100000'];
/** The files that say something about the player. The lists have ships and places of their own. */
const personal = (dir) => Object.entries(tree(dir)).filter(([name]) => !/^(?:cache|details|history|electron)\//.test(name));
test('what the game told leaves no trace in any file, not in damaged copies nor in deleted ones', async () => {
  const [one] = BOOK().goals;
  const book = { ...BOOK(), goals: [{ ...one, from: { screen: 'coach', tab: 'money', id: 'bunkers' } }], ...WAYS() };
  const { dir, put } = folder({ book });
  const whole = JSON.stringify(book, null, 1);
  put('book-damaged-1796000000001.json', whole.slice(0, whole.indexOf('"most"') + 12)); // cut off in the middle of an amount
  put('book-damaged-1796000000002.json', whole.replace('"goals": [', '"goals": [oops'));
  put('book-damaged-1796000000003.json', whole.slice(0, whole.lastIndexOf('Port Tressler, microTech') + 13)); // and of a place
  put('book.json.tmp', whole);
  const s = start(dir);
  await s.api.forget('notes');
  await s.api.forget('settings');
  put('book.json', book);
  put('settings.json', SETTINGS());
  put(`deleted/settings-${NOW - 1}.json`, JSON.stringify(SETTINGS(), null, 1).replace('{', '{ oops')); // set back while its file was damaged
  const next = start(dir);
  await next.api.forget('told');
  for (const [name, text] of personal(dir)) for (const trace of TRACES) assert.ok(!text.includes(trace), `${trace} in ${name}`);
  const is = JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8'));
  assert.deepEqual([is.goals.length, is.notes, is.rep, is.did, is.coach.level, is.coach.done, Object.keys(is.coach.reached), is.reads[0].lines], [1, 'mine alone', BOOK().rep, BOOK().did, 'some', ['tutorials'], ['rank'], ['Headhunters: Neutral']], 'everything else stays');
  assert.deepEqual([is.danger.map((x) => x.id), is.split.came, is.splits.length], [['d1'], 5000, 1], 'a place marked by hand stays, one the game told goes');
  assert.deepEqual([is.way, is.follow.before.way].map(({ stops, done }) => [stops, done]), ['Area 18, ArcCorp', 'Lorville, Hurston'].map((place) => [[{ place, system: 'Stanton', fetch: false }], [`${place}:route:1`]]), 'and so does the way itself');
  const cut = fs.readFileSync(path.join(dir, 'book-damaged-1796000000001.json'), 'utf8');
  assert.ok(cut.includes('mine alone') && cut.includes('Buy a Vulture') && cut.includes('"id": "bunkers"'), 'also in a file that is only half there');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).onTop, true);
});
test('and the helper no longer knows it, now and after the next start', async () => {
  const { dir } = folder();
  const s = start(dir);
  const events = [];
  for (const name of ['book', 'settings']) s.on(name, () => events.push(name));
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.you().ship?.id], [MONEY, 2, GLADIUS]);
  await s.api.forget('told');
  assert.deepEqual(events.toSorted(), ['book', 'settings']);
  for (const x of [s, start(dir)]) {
    const { money, crime, ship, told, ranks } = x.api.you();
    assert.deepEqual([money, crime, ship, told.money, told.crime, told.law, told.ship, ranks.known], [null, null, null, null, null, null, null, 1]);
    const { budget, shipId, scu, onTop } = x.api.settings();
    assert.deepEqual([budget, shipId, scu, onTop, x.api.home().trouble], [50000, '', 46, true, null]);
    assert.deepEqual([row(x, 'told').count, row(x, 'told').what, row(x, 'damaged').count], [0, [], 1], 'no new damaged copy either');
  }
});
test('a reading that is taken back afterwards does not bring it back', async () => {
  const { dir } = folder();
  const s = start(dir);
  await s.api.forget('told');
  s.api.undoRead(NOW - 9);
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.repTracks()[0].rep], [null, null, 5]);
});
test('notes that come back after that come without it', async () => {
  const { dir } = folder({ book: { ...BOOK(), ...WAYS() } });
  const s = start(dir);
  await s.api.forget('notes');
  await s.api.forget('told');
  s.api.restore('notes');
  assert.deepEqual([s.api.home().notes, s.api.you().money, s.api.you().crime, s.api.you().ship], ['mine alone', null, null, null]);
  assert.deepEqual([s.api.followed().title, s.api.followed().n, s.api.followed().waits.title, row(s, 'told').what], ['Fly to Area 18', 2, 'Fly to Lorville', []]);
  assert.ok(!fs.readFileSync(path.join(dir, 'book.json'), 'utf8').includes('Port Tressler'));
});
test('where a way began was told by the game too, and neither "Go back to it" nor an Undo brings it back', async () => {
  const { dir } = folder({ settings: { ...SETTINGS(), budget: 50000, shipId: '' }, book: { goals: [] } });
  const s = start(dir);
  const known = () => fs.readFileSync(path.join(dir, 'book.json'), 'utf8').includes('Port Tressler');
  const go = (place) => s.api.follow({ kind: 'way', stops: [{ place, system: 'Stanton' }] });
  go('Lorville, Hurston');
  const { kind, id } = go('Area 18, ArcCorp');
  s.api.stepDone();
  assert.ok(known(), 'from there its steps are counted');
  s.api.setSettings({ at: null });
  assert.deepEqual([row(s, 'told').count, row(s, 'told').what], [1, ['place']]);
  await s.api.forget('told');
  assert.deepEqual([known(), row(s, 'told').count, s.api.followed().title, s.api.followed().n], [false, 0, 'Fly to Area 18', 2], 'the way itself goes on');
  assert.deepEqual([s.api.stepDone({ undo: true }).n, known()], [2, false]);

  s.api.setSettings({ at: SETTINGS().at });
  const third = go('New Babbage, microTech');
  s.api.unfollow();
  assert.ok(known(), 'the way in hand again begins where they were seen now');
  s.api.setSettings({ at: null });
  await s.api.forget('told');
  s.api.follow({ kind: 'way', id: third.id });
  assert.equal(known(), false);
  assert.equal(s.api.follow({ kind, id }).title, 'Fly to Area 18');
});
test('what was followed is gone with the notes, and nothing on the page brings it back', async () => {
  const { dir } = folder();
  const s = start(dir);
  const go = (place) => s.api.follow({ kind: 'way', stops: [{ place, system: 'Stanton' }] });
  const { kind, id } = go('Area 18, ArcCorp');
  s.api.stepDone();
  s.api.unfollow();
  go('Lorville, Hurston');
  s.api.stepDone();
  await s.api.forget('notes');
  assert.deepEqual([s.api.followed(), s.api.follow({ kind, id }), s.api.stepDone({ undo: true })], [null, null, null]);
  go('Area 18, ArcCorp');
  s.api.stepDone();
  s.api.restore('notes');
  assert.equal(s.api.followed().title, 'Fly to Area 18');
  assert.equal(s.api.stepDone({ undo: true }).n, 2, 'a tick from before the notes came back is not undone in them');
});

// --- What is promised ---
test('README says what the page Connect to the game says: what is kept, who hears of it, and how it is deleted', () => {
  const read = (...file) => fs.readFileSync(path.join(__dirname, '..', ...file), 'utf8');
  const [readme, page] = [read('README.md'), read('src', 'ui', 'pages', 'settings-game.mjs')];
  const promised = ['the ship you are in with its fuel, whether you fly it, sit, walk or float', 'CrimeStat with the law it counts under', 'the guide steps that ticked themselves off', 'what your last 30 sessions brought: how long you played, what you spent, and what your runs and each kind of job paid', 'the cargo in your ship, worked out from what you paid and sold, and your trade log', 'The place you were last and the shops where you saw prices stay, too. The rest is forgotten when the helper closes.', 'Guide steps stay ticked off', 'is the wiki asked about that one thing'];
  for (const [name, text] of Object.entries({ readme, page })) {
    for (const what of promised) assert.ok(text.includes(what), `${name} should say "${what}"`);
    assert.match(text, /Forget the passphrase.*Delete["*]* beside ["*]+What the game told["*]+/, `${name}: one press deletes it, wherever it stands`);
    assert.match(text, /Only when you open the page of a ship or a job yourself, or press (["*]+)Look it up\1, is the wiki asked/, `${name}: a job asks too, once it is opened`);
  }
  assert.match(readme, /the wiki is asked about a ship or a job when you open its page yourself, or press \*\*Look it up\*\*\./);
  assert.doesNotMatch(readme, /Everything else is forgotten|nothing of what the game tells it\./, 'the place is written down, and a look at the ship they fly asks the wiki about it');
  assert.match(readme, /close the helper and put the same number as `gamePort` into `data\/settings\.json`/, 'it writes that file itself while it is open');
  for (const what of ['where you are flying to', 'when you take off and land', 'the place you are in comes from the game', 'For the hover panel we know of no official word', 'game.key', 'The helper needs neither **Game Telemetry Actions** nor **Game Telemetry Debug Info**, so leave both as they are.', '**Listen to the game**', 'test server (PTU)', 'every program needs the new one, this helper too']) assert.ok(readme.includes(what), what);
});
test('trouble that was put away with "Not now" is forgotten together with what the game told', async () => {
  const { dir } = folder();
  const s = start(dir);
  s.api.setCrime(2);
  assert.notEqual(s.api.first({ away: 'wanted:2' }).kind, 'wanted');
  await s.api.forget('told');
  s.api.setCrime(2);
  assert.equal(s.api.first().kind, 'wanted');
});
test('the trade log goes with what the game told, out of every copy', async () => {
  const { dir } = folder(); const s = start(dir); assert.equal(s.api.tradeLog().rows.length, 1); await s.api.forget('told');
  assert.deepEqual([s.api.tradeLog().rows, row(s, 'told').what], [[], []]); for (const [name, text] of Object.entries(tree(dir))) if (/book/.test(name)) assert.doesNotMatch(text, /33456/, name);
});
