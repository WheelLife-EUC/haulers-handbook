'use strict';
// The helper's own marks of old prices: what a new list adds to them, what goes, what happens to a file that can't be read, and what the page about prices over time gets.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { add, average, movedSince, stood, pricesOf, createHistory } = require('../src/data/history');
const temp = require('./temp.cjs');

const T = 1790000000; // seconds, as the price site writes them
const HOUR = 3600;
const DAY = 86400;
const row = (at, sell, buy = 0, more = {}) => ({ id_terminal: 7, id_commodity: 3, date_modified: at, price_sell: sell, price_buy: buy, ...more });
/** One list after the other laid over an empty store. */
const lay = (...lists) => lists.reduce((s, [at, ...rows]) => add(s?.store, 'cargo', rows, { now: at * 1000 }), null);
const marks = (got) => got.store.shops['7|3'];

// ---- what a list adds

test('the first report opens a mark, and the same list twice changes nothing', () => {
  const first = lay([T, row(T, 100)]);
  assert.deepEqual([first.changed, first.store], [true, { since: T, checked: T, same: 0, moved: 0, version: [], shops: { '7|3': [[T, T, 100, 0]] } }]);
  const again = add(first.store, 'cargo', [row(T, 100)], { now: (T + 60) * 1000 });
  assert.deepEqual([again.changed, again.store.shops, again.store.since], [false, first.store.shops, T]);
});

test('a report with the same price moves the last day on and adds no mark', () => {
  const got = lay([T, row(T, 100)], [T + HOUR, row(T + HOUR, 100)]);
  assert.deepEqual([marks(got), got.store.same, got.store.moved], [[[T, T + HOUR, 100, 0]], 1, 0]);
});

test('a new price adds a mark, with the date of the report, not of the download', () => {
  const got = lay([T, row(T, 100)], [T + HOUR, row(T + HOUR, 100)], [T + 9 * HOUR, row(T + 2 * HOUR, 90)]);
  assert.deepEqual([marks(got), got.store.same, got.store.moved], [[[T, T + HOUR, 100, 0], [T + 2 * HOUR, T + 2 * HOUR, 90, 0]], 1, 1]);
  assert.deepEqual(marks(lay([T, row(T, 100, 50)], [T + HOUR, row(T + HOUR, 100, 60)])).length, 2, 'what the shop asks counts too');
});

test('an older report changes nothing, and a shop that vanished keeps its marks', () => {
  const before = lay([T, row(T + 2 * HOUR, 90)]);
  const older = add(before.store, 'cargo', [row(T + 100, 80)], { now: (T + 9000) * 1000 });
  assert.deepEqual([older.changed, marks(older)], [false, [[T + 2 * HOUR, T + 2 * HOUR, 90, 0]]]);
  assert.deepEqual(marks(add(before.store, 'cargo', [row(T, 5, 0, { id_terminal: 8 })], { now: (T + DAY) * 1000 })), marks(before));
});

test('marks older than a year go, the last one of a shop stays', () => {
  const got = lay([T, row(T, 100)], [T + HOUR, row(T + HOUR, 100)], [T + 2 * HOUR, row(T + 2 * HOUR, 90)], [T + 366 * DAY + 2 * HOUR]);
  assert.deepEqual([got.changed, marks(got)], [true, [[T + 2 * HOUR, T + 2 * HOUR, 90, 0]]]);
});

test('a row without a date or without a price is no report, raw ore for 1 is a blank, and of gear only what a shop pays for is kept', () => {
  assert.deepEqual(lay([T, row(0, 100), row(T, 0, 0, { id_commodity: 4 })]).store.shops, {});
  const ore = add(null, 'ore', [row(T, 1), row(T, 3000, 5, { id_commodity: 4 })], { now: T * 1000 });
  assert.deepEqual(ore.store.shops, { '7|4': [[T, T, 3000, 0]] });
  const gear = add(null, 'gear', [{ id_terminal: 7, id_item: 1, date_modified: null, date_added: T, price_sell: 410, price_buy: 700 }, { id_terminal: 7, id_item: 2, date_modified: T, price_sell: 0, price_buy: 900 }], { now: T * 1000 });
  assert.deepEqual(gear.store.shops, { '7|1': [[T, T, 410, 700]] });
});

test('a new version of the game is a mark of its own', () => {
  const one = add(null, 'cargo', [row(T, 100)], { now: T * 1000, version: '5.0.0' });
  const same = add(one.store, 'cargo', [], { now: (T + HOUR) * 1000, version: '5.0.0' });
  const next = add(same.store, 'cargo', [], { now: (T + DAY) * 1000, version: '5.1.0' });
  assert.deepEqual([one.store.version, same.changed, next.changed, next.store.version], [[[T, '5.0.0']], false, true, [[T, '5.0.0'], [T + DAY, '5.1.0']]]);
  assert.deepEqual(add(next.store, 'cargo', [], { now: (T + 2 * DAY) * 1000, version: null }).store.version.length, 2, 'nobody said which it is');
});

// ---- what the marks say

test('what a shop paid on average needs three reports, and none from before the newest version of the game', () => {
  const m = (from, to, sell) => [from, to, sell, 0];
  assert.deepEqual(average([m(T, T, 100)]), { usual: null, reports: 1 });
  assert.deepEqual(average([m(T, T + HOUR, 100)]), { usual: null, reports: 2 }, 'the first and the last one with this price');
  assert.deepEqual(average([m(T, T + HOUR, 100), m(T + DAY, T + DAY, 130)]), { usual: 110, reports: 3 });
  assert.deepEqual(average([m(T, T + HOUR, 100), m(T + DAY, T + DAY, 130)], { from: T + DAY }), { usual: null, reports: 1 });
  assert.deepEqual(average([[T, T, 0, 50], [T + 1, T + 1, 0, 60], [T + 2, T + 2, 90, 70]], { side: 'buy' }), { usual: 60, reports: 3 }, 'what it asks');
});

test('a price stands until the next report, so the one from before the first day of the chart belongs to it', () => {
  const m = [[T, T, 100, 0], [T + 5 * DAY, T + 6 * DAY, 90, 0], [T + 20 * DAY, T + 20 * DAY, 80, 0]];
  assert.deepEqual(stood(m, T + 7 * DAY), m.slice(1));
  assert.deepEqual(stood(m, T + 40 * DAY), m.slice(2), 'and the last one always');
  assert.deepEqual(stood(m, null), m);
});

test('the line of one side has no step where only the other price changed', () => {
  const both = [[T, T, 100, 50], [T + 1, T + 5, 100, 60], [T + 6, T + 6, 90, 60], [T + 7, T + 7, 0, 60]];
  assert.deepEqual([pricesOf(both, 'sell'), pricesOf(both, 'buy')], [[[T, T + 5, 100], [T + 6, T + 6, 90]], [[T, T, 50], [T + 1, T + 7, 60]]]);
});

test('what moved holds each shop once, with the price before and after', () => {
  const shops = {
    '7|1': [[T, T, 100, 0], [T + DAY, T + DAY, 120, 0], [T + 2 * DAY, T + 2 * DAY, 90, 0]],
    '7|2': [[T, T, 100, 0], [T + DAY, T + DAY, 50, 0], [T + 2 * DAY, T + 2 * DAY, 100, 0]],
    '7|3': [[T, T + 2 * DAY, 100, 0]],
    '7|4': [[T, T, 0, 200], [T + 2 * DAY, T + 2 * DAY, 0, 300]],
    '7|5': [[T + DAY, T + DAY, 10, 0], [T + 2 * DAY, T + 2 * DAY, 20, 0]],
    '7|6': [[T, T, 0, 200], [T + 2 * DAY, T + 2 * DAY, 50, 0]],
  };
  const say = (since) => movedSince({ shops }, since).map((x) => [x.key, x.side, x.before, x.after, x.at]);
  assert.deepEqual(say(T + HOUR), [['7|1', 'sell', 100, 90, T + 2 * DAY], ['7|4', 'buy', 200, 300, T + 2 * DAY], ['7|5', 'sell', 10, 20, T + 2 * DAY]], 'one that is back where it was did not move, and one that began to buy has no price before');
  assert.deepEqual(say(T + DAY + HOUR).map(([key, , before]) => [key, before]), [['7|1', 120], ['7|2', 50], ['7|4', 200], ['7|5', 10]]);
  assert.deepEqual(say(T + 3 * DAY), []);
});

// ---- the files

const raw = (at, sell) => ({ uexCommodityPrices: [row(at, sell)], uexRawPrices: [], uexItemPrices: [{ id_terminal: 7, id_item: 1, date_modified: T, price_sell: 410, price_buy: 0 }] });
const quiet = (t) => t.mock.method(console, 'error', () => {});
const filesOf = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);

test('each list has a file of its own, written only when a report is new, and it is there after a restart', async (t) => {
  const dir = path.join(temp(), 'history');
  const h = createHistory({ dir, now: () => T * 1000 });
  const write = t.mock.method(fs.promises, 'writeFile');
  assert.deepEqual([h.take(raw(T, 100)), h.take(raw(T, 100)), h.take(raw(T + HOUR, 90)), h.take({})], [true, false, true, false], 'whether there was something new');
  assert.deepEqual(filesOf(dir), [], 'taking them in writes nothing');
  await h.save();
  assert.deepEqual(filesOf(dir), ['cargo.json', 'gear.json'], 'nothing is known of ore');
  h.take(raw(T + HOUR, 90));
  await h.save();
  assert.equal(write.mock.callCount(), 2);
  h.take(raw(T + 2 * HOUR, 90));
  await h.save();
  assert.equal(write.mock.callCount(), 3, 'only the list that has something new');
  const next = createHistory({ dir, now: () => T * 1000 });
  assert.deepEqual(next.get('cargo').shops, { '7|3': [[T, T, 100, 0], [T + HOUR, T + 2 * HOUR, 90, 0]] });
  assert.deepEqual([next.get('gear').shops, next.get('ore').shops, next.lost], [{ '7|1': [[T, T, 410, 0]] }, {}, false]);
});

test('two that save at once write one after the other, and the last one has everything', async () => {
  const dir = path.join(temp(), 'history');
  const h = createHistory({ dir, now: () => T * 1000 });
  h.take(raw(T, 100));
  const first = h.save();
  h.take(raw(T + HOUR, 90));
  await Promise.all([first, h.save()]);
  assert.equal(createHistory({ dir }).get('cargo').shops['7|3'].length, 2);
  assert.deepEqual(filesOf(dir), ['cargo.json', 'gear.json'], 'no half written file is left');
});

test('a broken file is put aside when the new one is written, and the store starts anew', async (t) => {
  quiet(t);
  for (const text of ['{"since":1,"shops":{"7|3":[[', '[]', '"prices"', '{"shops":5}']) {
    const dir = temp();
    fs.writeFileSync(path.join(dir, 'cargo.json'), text);
    const h = createHistory({ dir, now: () => T * 1000 });
    assert.deepEqual([h.get('cargo').shops, h.lost, filesOf(dir)], [{}, true, ['cargo.json']], text);
    assert.equal(h.take(raw(T, 100)), true);
    await h.save();
    const [kept] = fs.readdirSync(dir).filter((f) => /^cargo-damaged-\d+\.json$/.test(f));
    assert.equal(fs.readFileSync(path.join(dir, kept), 'utf8'), text, 'nothing is thrown away');
    assert.deepEqual([createHistory({ dir }).get('cargo').shops, h.lost], [{ '7|3': [[T, T, 100, 0]] }, true]);
  }
});

test('marks that somebody has edited into nonsense are left out, the others stay', () => {
  const dir = temp();
  fs.writeFileSync(path.join(dir, 'cargo.json'), JSON.stringify({ since: T, same: 'many', shops: { '7|3': [[T, T, 100, 0], [T, 'x', 90, 0], 5], '7|4': 'gone', '7|5': [] } }));
  const got = createHistory({ dir }).get('cargo');
  assert.deepEqual([got.shops, got.since, got.same, got.version], [{ '7|3': [[T, T, 100, 0]] }, T, 0, []]);
});

test('a file that another program keeps shut is not written over', async (t) => {
  quiet(t);
  const dir = temp();
  const file = path.join(dir, 'cargo.json');
  const begun = createHistory({ dir, now: () => T * 1000 });
  begun.take(raw(T, 100));
  await begun.save();
  const before = fs.readFileSync(file, 'utf8');
  const read = fs.readFileSync;
  const shut = t.mock.method(fs, 'readFileSync', (f, ...o) => { if (f === file) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return read(f, ...o); });
  const h = createHistory({ dir, now: () => T * 1000 });
  assert.equal(h.take(raw(T + HOUR, 90)), false);
  assert.deepEqual([h.get('cargo'), h.lost], [null, false], 'not known just now');
  await h.save();
  shut.mock.restore();
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(h.take(raw(T + HOUR, 90)), true, 'the next time it is open again');
  assert.equal(h.get('cargo').shops['7|3'].length, 2);
});

test('when the file is deleted, the marks are gone too', async () => {
  const dir = path.join(temp(), 'history');
  const h = createHistory({ dir, now: () => T * 1000 });
  h.take(raw(T, 100));
  h.take(raw(T + HOUR, 90));
  await h.save();
  fs.rmSync(dir, { recursive: true });
  assert.deepEqual(h.get('cargo').shops, {});
  h.take(raw(T + 2 * HOUR, 80));
  assert.deepEqual(h.get('cargo').shops, { '7|3': [[T + 2 * HOUR, T + 2 * HOUR, 80, 0]] });
});

test('a file that is deleted while the new one is being written does not come back', async (t) => {
  quiet(t);
  const dir = path.join(temp(), 'history');
  const { mkdir, writeFile, rename } = fs.promises;
  const steps = { mkdir, writeFile, rename };
  for (const step of Object.keys(steps)) for (const late of [false, true]) {
    const h = createHistory({ dir, now: () => T * 1000 });
    h.take(raw(T, 100));
    await h.save();
    assert.deepEqual(filesOf(dir), ['cargo.json', 'gear.json']);
    h.take(raw(T + HOUR, 90));
    const wipe = () => { for (const f of filesOf(dir)) fs.rmSync(path.join(dir, f)); };
    const at = t.mock.method(fs.promises, step, async (...o) => { if (!late) wipe(); const got = await steps[step](...o); if (late && step !== 'rename') wipe(); return got; });
    await h.save();
    at.mock.restore();
    if (step === 'rename' && late) wipe();
    assert.deepEqual([filesOf(dir), h.get('cargo').shops, h.get('gear').shops], [[], {}, {}], `${step}, ${late ? 'after' : 'before'}`);
  }
});

test('a folder that can not be written to costs only the file, and the next time it is tried again', async (t) => {
  const said = quiet(t);
  const dir = path.join(temp(), 'history');
  fs.writeFileSync(dir, 'a file of that name is in the way');
  const h = createHistory({ dir, now: () => T * 1000 });
  assert.equal(h.take(raw(T, 100)), true);
  await h.save();
  assert.match(String(said.mock.calls.at(-1).arguments[0]), /old prices could not be saved/);
  assert.deepEqual(h.get('cargo').shops, { '7|3': [[T, T, 100, 0]] });
  fs.rmSync(dir);
  assert.equal(h.take(raw(T, 100)), false);
  await h.save();
  assert.deepEqual([filesOf(dir), h.get('cargo').shops], [['cargo.json', 'gear.json'], { '7|3': [[T, T, 100, 0]] }]);
  const none = createHistory({ dir: null, now: () => T * 1000 });
  none.take(raw(T, 100));
  await none.save();
  assert.deepEqual(none.get('cargo').shops, { '7|3': [[T, T, 100, 0]] }, 'without a folder they last until the helper closes');
});

// ---- what the page about prices over time gets

const { market, price, gear, NOW } = require('./market.cjs');
const DAYS = DAY * 1000;
const ago = (days) => NOW - days * DAYS;
const agricium = 'commodity|agricium';
/** The service that got one price list after the other. `came`: so many days ago, else today. */
async function over(lists, more = {}) {
  let rows = null;
  let now = ago(lists[0].came ?? 0);
  const news = [];
  const refresh = async (cache) => { for (const [name, list] of Object.entries(rows)) cache.write(name, list); return Object.keys(rows).map((name) => ({ name, label: name, ok: true, fetched: true, error: null })); };
  const made = market({ now: () => now, ...more, ...lists[0], net: { refresh } });
  made.s.on('history', () => news.push('history'));
  made.api.priceDays();
  for (const { prices, things, version, came = 0 } of lists.slice(1)) {
    now = ago(came);
    rows = { ...(prices && { uexCommodityPrices: prices }), ...(things && { uexItemPrices: things }), ...(version && { uexVersion: { live: version } }) };
    await made.api.refresh();
  }
  now = NOW;
  return { ...made, news };
}
const TWO = [
  { prices: [price('Agricium', 'arc', { sell: 12000, days: 2, usual: 10600 }), price('Agricium', 'tdd', { sell: 10000, days: 3, usual: 10000 }), price('Agricium', 'cru', { sell: 10800, days: 3, usual: 11000 }), price('Agricium', 'hur', { buy: 9000, days: 3, usual: 9000 }), price('Tin', 'arc', { sell: 100, days: 3 }), price('Tin', 'tdd', { sell: 50, days: 3 })] },
  { prices: [price('Agricium', 'arc', { sell: 9400, days: 0.5, usual: 10500 }), price('Agricium', 'tdd', { sell: 10000, days: 0.6, usual: 10000 }), price('Agricium', 'cru', { sell: 11000, days: 0.7, usual: 11000 }), price('Agricium', 'hur', { buy: 9450, days: 0.4, usual: 9000 }), price('Tin', 'arc', { sell: 119, days: 0.2 }), price('Tin', 'tdd', { sell: 50, days: 3 })] },
];

test('the line of each shop: first the one that moved most, then the best, then the one right here', async () => {
  const { api, here } = await over(TWO);
  const got = api.priceDays(agricium, { from: here });
  assert.deepEqual(got.lines.map((l) => [l.short, l.placeId, l.price, l.usual, l.change?.before ?? null]), [['ARC-L1', 'id_space_station:1', 9400, 10500, 12000], ['Orison', 'id_city:2', 11000, 11000, 10800], ['Area 18', 'id_city:1', 10000, 10000, null]]);
  assert.deepEqual([got.lines[0].marks, got.lines[2].marks], [[{ at: ago(2), until: ago(2), price: 12000 }, { at: ago(0.5), until: ago(0.5), price: 9400 }], [{ at: ago(3), until: ago(0.6), price: 10000 }]]);
  assert.deepEqual([got.lines[0].change.at, Math.round(got.lines[0].change.share * 100), got.lines[0].updatedAt], [ago(0.5), -22, ago(0.5)]);
  assert.deepEqual([got.from, got.oldest, got.now, got.usual, got.across, got.best.short, got.reports], [ago(3), ago(3), 'ordinary', 11000, 10000, 'Orison', 6]);
  assert.deepEqual(structuredClone(got), got);
  const buying = api.priceDays(agricium, { side: 'buy', from: here });
  assert.deepEqual([buying.lines.map((l) => [l.short, l.price, l.change.before]), buying.now, buying.best.short], [[['HUR-L1', 9450, 9000]], 'high', 'HUR-L1'], 'what shops ask has its own lines');
});

test('the chart begins with the oldest report, at most thirty days back, or where it was asked to', async () => {
  const at = (days, sell) => ({ prices: [price('Agricium', 'arc', { sell, days }), price('Agricium', 'tdd', { sell: 50, days: 5 })] });
  const { api } = await over([at(90, 10), at(40, 20), at(20, 30), at(4, 40)]);
  const got = (days) => { const { from, lines } = api.priceDays(agricium, days === undefined ? {} : { days }); return [from, lines[0].marks.map((m) => m.price)]; };
  assert.deepEqual([got(), got(7), got(null), got('x')], [[ago(30), [20, 30, 40]], [ago(7), [30, 40]], [ago(90), [10, 20, 30, 40]], [ago(30), [20, 30, 40]]], 'a price stands until the next report');
  assert.equal(api.priceDays(agricium).oldest, ago(90));
});

test('a new version of the game stands in the chart, from the day the helper saw it', async () => {
  const at = (days, sell, version) => ({ prices: [price('Agricium', 'arc', { sell, days })], came: days, version });
  const { api } = await over([at(6, 100), at(2, 120, '5.1.0'), at(1, 130)]);
  assert.deepEqual([api.priceDays(agricium).versions, api.priceDays(agricium, { days: 1 }).versions], [[{ at: ago(2), name: '5.1.0' }], []], 'and not in a chart that begins later');
  assert.deepEqual((await over([at(6, 100), at(2, 120)])).api.priceDays(agricium).versions, [], 'with the one from the first day nothing changed');
});

test('high and low go by what the place usually pays, from three in a hundred on', () => {
  const got = (sell, usual) => { const { now, usual: there } = market({ prices: [price('Agricium', 'arc', { sell, usual })] }).api.priceDays(agricium); return [now, there]; };
  assert.deepEqual([got(12000, 10600), got(6500, 6800), got(10200, 10000), got(100, 0)], [['high', 10600], ['low', 6800], ['ordinary', 10000], [null, null]]);
});

test('gear has no average of the shop, so the own marks make one from three reports on', async () => {
  const at = (days, sell) => ({ things: [gear('Coda', 'arc', { sell, days })] });
  const two = (await over([at(10, 400), at(1, 430)])).api.priceDays('item|coda');
  const three = (await over([at(10, 400), at(5, 400), at(1, 430)])).api.priceDays('item|coda');
  assert.deepEqual([[two.now, two.usual, two.reports], [three.now, three.usual, three.reports]], [[null, null, 2], ['high', 410, 3]]);
});

test('of a high price it says how often one like it fell with the next report', async () => {
  const names = ['A', 'B', 'C', 'D', 'E'];
  const list = (days, sells) => ({ prices: [...names.map((n, i) => price(`Ore ${n}`, 'tdd', { sell: sells[i], days, usual: 100 })), price('Agricium', 'arc', { sell: 120, days: 1, usual: 100 })] });
  const { api } = await over([list(5, [120, 125, 130, 121, 122]), list(2, [100, 101, 99, 121, 110])]);
  assert.deepEqual([api.priceDays(agricium).now, api.priceDays(agricium).next], ['high', { of: 5, lower: 4, higher: 0 }]);
  assert.equal((await over([list(5, [120, 125, 130, 121, 101]), list(2, [100, 101, 99, 121, 110])])).api.priceDays(agricium).next, null, 'four cases say nothing');
});

test('what moved since yesterday: each shop once, what belongs to the player first, then the largest change', async () => {
  const { api, news } = await over(TWO);
  const got = () => api.moved().map((m) => [m.name, m.short, m.side, m.before, m.after, Math.round(m.share * 100), m.own]);
  assert.deepEqual(got(), [['Agricium', 'ARC-L1', 'sell', 12000, 9400, -22, false], ['Tin', 'ARC-L1', 'sell', 100, 119, 19, false], ['Agricium', 'HUR-L1', 'buy', 9000, 9450, 5, false], ['Agricium', 'Orison', 'sell', 10800, 11000, 2, false]]);
  api.pin('commodity|tin', true);
  assert.deepEqual(got()[0], ['Tin', 'ARC-L1', 'sell', 100, 119, 19, true]);
  const [first] = api.moved({ since: ago(0.45) });
  assert.deepEqual([first.id, first.placeId, first.at, api.moved({ since: ago(0.45) }).length, api.moved({ since: NOW }).length], ['commodity|tin', 'id_space_station:1', ago(0.2), 2, 0]);
  assert.deepEqual([news, api.moved({ since: 'x' }).length, api.moved({ since: { toString: null } }).length, structuredClone(got())], [['history'], 4, 4, got()], 'an open page hears that it can draw its lines again');
});

test('illegal goods are left out for somebody who wants none, unless they have some', async () => {
  const { api } = await over([{ prices: [price('Neon', 'arc', { sell: 100, days: 3 })], illegal: ['Neon'] }, { prices: [price('Neon', 'arc', { sell: 200, days: 0.5 })] }]);
  assert.deepEqual(api.moved(), []);
  api.setSettings({ legalOnly: false });
  assert.deepEqual(api.moved().map((m) => [m.name, m.illegal]), [['Neon', true]]);
  api.setSettings({ legalOnly: true, selling: 'commodity|neon:3' });
  assert.equal(api.moved().length, 1);
});

test('it says since when prices are kept and how many of the new reports named the same one', async () => {
  const { api } = await over(TWO);
  assert.deepEqual(api.priceDays().kept, { since: NOW, reports: 5, same: 1, moved: 4, ofTen: null, fresh: { reports: 5, moved: 4 }, lost: false });
  const prices = (days, sell) => ({ prices: Array.from({ length: 100 }, (_, i) => price(`Ore ${i}`, 'tdd', { sell: i < 20 ? sell : 7, days })) });
  assert.equal((await over([prices(3, 5), prices(1, 6)])).api.priceDays(null).kept.ofTen, 8, 'worth a sentence from a hundred reports on');
});

test('on the first day every shop has its one mark, and without prices there is nothing', () => {
  const { api } = market(TWO[0]);
  const first = api.priceDays(agricium);
  assert.deepEqual([first.lines.map((l) => l.marks.length), first.reports, first.from, api.moved(), first.kept.fresh], [[1, 1, 1], 3, ago(3), [], { reports: 0, moved: 0 }]);
  for (const id of [undefined, null, 'nothing', 5, {}]) assert.deepEqual({ ...api.priceDays(id, id), kept: null }, { id: null, name: null, side: 'sell', from: null, oldest: null, days: 30, lines: [], best: null, guided: null, usual: null, across: null, now: null, reports: 0, next: null, versions: [], kept: null });
  assert.deepEqual([api.priceDays('commodity|tin', { side: 'buy' }).lines, api.priceDays('commodity|tin', { side: 'x' }).side], [[], 'sell']);
});

/** The files are written while nobody waits for them, so a test has to. */
const until = async (is) => { for (let left = 300; left && !is(); left--) await new Promise((done) => setTimeout(done, 10)); return is(); };

test('a question about old prices writes nothing, and what a refresh brought is written down while nobody waits for the disk', async (t) => {
  const waits = [];
  for (const name of ['writeFileSync', 'renameSync', 'mkdirSync', 'openSync', 'fsyncSync', 'copyFileSync']) { const real = fs[name]; t.mock.method(fs, name, (f, ...o) => { if (/[\\/]history([\\/]|$)/.test(String(f))) waits.push(name); return real(f, ...o); }); }
  const { api, dir } = await over(TWO);
  const written = () => filesOf(path.join(dir, 'history'));
  assert.ok(await until(() => written().includes('cargo.json') && !written().some((f) => f.endsWith('.tmp'))));
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'history', 'cargo.json'), 'utf8')).moved, 4);
  assert.deepEqual(waits, []);
  const first = market({ ...TWO[0], net: { refresh: async () => [] } });
  first.api.priceDays(agricium);
  first.api.moved();
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual([filesOf(path.join(first.dir, 'history')), waits], [[], []], 'the first question of the day finds lists that nobody has laid over the old ones yet');
  await first.api.refresh();
  assert.ok(await until(() => filesOf(path.join(first.dir, 'history')).includes('cargo.json')), 'they are written with the next refresh, even when that brings nothing');
});

test('when the old prices are deleted the page starts anew with the next list', async () => {
  const { api, dir } = await over(TWO);
  const isThere = () => fs.existsSync(path.join(dir, 'history', 'cargo.json'));
  assert.ok(await until(isThere));
  api.forget('prices');
  assert.deepEqual([api.priceDays(agricium).lines[0].marks.length, api.priceDays(agricium).lines.length, api.moved(), api.priceDays().kept.since, isThere()], [1, 3, [], null, false]);
  await api.refresh();
  assert.deepEqual([api.priceDays().kept.since, await until(isThere)], [NOW, true]);
});
