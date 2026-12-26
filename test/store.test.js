const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createStore } = require('../src/data/store');
const { refresh, rows, collect } = require('../src/data/sources');
const tmp = require('./temp.cjs');

test('missing and corrupt files read as null', () => {
  const dir = tmp();
  const store = createStore(dir);
  assert.equal(store.read('nothing'), null);
  fs.writeFileSync(path.join(dir, 'bad.json'), '{"savedAt": 1, "da');
  assert.equal(store.read('bad'), null);
});

test('write then read returns the data and a save time', () => {
  const store = createStore(tmp());
  store.write('a', [1, 2]);
  const got = store.read('a');
  assert.deepEqual(got.data, [1, 2]);
  assert.ok(Math.abs(Date.now() - got.savedAt) < 5000);
});

test('a failed refresh keeps the old copy and reports the failure', async () => {
  const store = createStore(tmp());
  store.write('prices', ['old']);
  const sources = [
    { name: 'prices', host: 'a', maxAgeHours: 0, load: async () => { throw new Error('site down'); } },
    { name: 'other', host: 'b', maxAgeHours: 0, load: async () => ['new'] },
  ];
  const results = await refresh(store, { sources, force: true });
  assert.deepEqual(store.read('prices').data, ['old']);
  assert.deepEqual(store.read('other').data, ['new']);
  const bad = results.find((r) => r.name === 'prices');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /site down/);
  assert.ok(bad.savedAt);
});

test('an empty answer does not replace saved data', async () => {
  const store = createStore(tmp());
  store.write('prices', ['old']);
  const sources = [{ name: 'prices', host: 'a', maxAgeHours: 0, load: async () => [] }];
  const [r] = await refresh(store, { sources, force: true });
  assert.equal(r.ok, false);
  assert.deepEqual(store.read('prices').data, ['old']);
});

test('fresh data is not fetched again', async () => {
  const store = createStore(tmp());
  store.write('prices', ['saved']);
  let calls = 0;
  const sources = [{ name: 'prices', host: 'a', maxAgeHours: 5, load: async () => { calls++; return ['x']; } }];
  await refresh(store, { sources });
  assert.equal(calls, 0);
});

test('game data is fetched again when the game version changes', async () => {
  const store = createStore(tmp());
  store.write('ver', '4.10.3');
  store.write('ores', ['old'], '4.10.2');
  let calls = 0;
  const sources = [{ name: 'ores', host: 'a', maxAgeHours: 999, tagFrom: 'ver', load: async () => { calls++; return ['new']; } }];
  await refresh(store, { sources });
  assert.deepEqual([calls, store.read('ores').data, store.read('ores').tag], [1, ['new'], '4.10.3']);
  await refresh(store, { sources });
  assert.equal(calls, 1, 'same version, still fresh');
});
test('many pages are fetched a few at a time, in order', async () => {
  const { pool } = require('../src/data/http');
  let now = 0; let peak = 0;
  const out = await pool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => { now++; peak = Math.max(peak, now); await new Promise((r) => setTimeout(r, 5)); now--; return n * 2; });
  assert.deepEqual(out, [2, 4, 6, 8, 10, 12, 14]);
  assert.equal(peak, 3);
  await assert.rejects(pool([1], 3, async () => { throw new Error('down'); }), /down/);
});

test('saved data in an older layout is fetched again', async () => {
  const store = createStore(tmp());
  store.write('ver', '4.10.3');
  store.write('jobs', ['old layout'], '4.10.3');
  const sources = [{ name: 'jobs', host: 'a', maxAgeHours: 999, tagFrom: 'ver', shape: 2, load: async () => ['new layout'] }];
  await refresh(store, { sources });
  assert.deepEqual(store.read('jobs').data, ['new layout']);
  const [again] = await refresh(store, { sources });
  assert.equal(again.fetched, false);
});
test('a source can build on another one that was saved before it', async () => {
  const store = createStore(tmp());
  const sources = [
    { name: 'list', host: 'a', maxAgeHours: 1, load: async () => ['x', 'y'] },
    { name: 'details', host: 'a', maxAgeHours: 1, load: async (s) => s.read('list').data.map((v) => `${v}!`) },
  ];
  await refresh(store, { sources });
  assert.deepEqual(store.read('details').data, ['x!', 'y!']);
});

test('a source from another site can wait in line behind the data it is made from', async () => {
  const store = createStore(tmp());
  const order = [];
  const slow = (name) => async () => { order.push(`${name} starts`); await new Promise((r) => setTimeout(r, 20)); order.push(`${name} ends`); return [name]; };
  await refresh(store, { force: true, sources: [
    { name: 'wiki', host: 'wiki', maxAgeHours: 0, load: slow('wiki') }, { name: 'update', host: 'github', queue: 'wiki', maxAgeHours: 0, load: slow('update') }, { name: 'other', host: 'uex', maxAgeHours: 0, load: slow('other') },
  ] });
  assert.ok(order.indexOf('update starts') > order.indexOf('wiki ends'));
  assert.ok(order.indexOf('other starts') < order.indexOf('wiki ends'));
});

test('a source made from a game build is fetched again when that build changes', async () => {
  const store = createStore(tmp());
  let calls = 0;
  const sources = [{ name: 'loot', host: 'a', maxAgeHours: 999, tagFrom: 'patch', shape: 1, load: async () => { calls++; return ['x']; } }];
  store.write('patch', { build: '5.0.1', big: ['much', 'more'] });
  await refresh(store, { sources });
  await refresh(store, { sources });
  assert.equal(calls, 1);
  store.write('patch', { build: '5.0.2', big: ['much', 'more'] });
  await refresh(store, { sources });
  assert.equal(calls, 2);
  assert.equal(store.read('loot').tag, '5.0.2 / layout 1');
});

// --- What a site may do to us ---
const said = (message, more) => Object.assign(new Error(message), more);
test('a site that does not answer is not waited for again and again', async () => {
  const store = createStore(tmp());
  let calls = 0;
  const dead = (name) => ({ name, host: 'dead', maxAgeHours: 0, load: async () => { calls++; throw said('dead: timed out', { silent: true }); } });
  const results = await refresh(store, { sources: [dead('a'), dead('b'), dead('c'), { name: 'd', host: 'alive', maxAgeHours: 0, load: async () => ['x'] }] });
  assert.equal(calls, 1, 'the other lists of that site would only keep everybody waiting');
  assert.deepEqual(results.filter((r) => !r.ok).map((r) => [r.name, r.error]), [['a', 'dead: timed out'], ['b', 'dead: timed out'], ['c', 'dead: timed out']]);
  assert.deepEqual(store.read('d').data, ['x']);
  assert.equal((await refresh(store, { sources: [dead('a')] })).length, 1);
  assert.equal(calls, 2, 'the next time round it is asked again');
});
test('whoever waits can count: before and after each list that is asked for it is said how many are through', async () => {
  const store = createStore(tmp());
  store.write('young', ['x']);
  const heard = [];
  await refresh(store, { sources: ['young', 'good', 'bad'].map((name) => ({ name, label: name.toUpperCase(), host: 'a', maxAgeHours: 5, load: async () => { if (name === 'bad') throw said('a answered 500'); return ['y']; } })), onProgress: (label, results) => heard.push([label, results.map((r) => r.name).join(' ')]) });
  assert.deepEqual(heard, [['GOOD', 'young'], ['GOOD', 'young good'], ['BAD', 'young good'], ['BAD', 'young good bad']]);
});
test('of every list that was not asked for any more it is known why, like of the one before it', async () => {
  const lists = (more) => ['a', 'b'].map((name) => ({ name, host: 'gone', maxAgeHours: 0, load: async () => { throw said('could not connect to gone', { silent: true, ...more }); } }));
  const why = async (more) => (await refresh(createStore(tmp()), { sources: lists(more) })).map((r) => [r.error, r.silent, r.cut]);
  assert.deepEqual(await why({ cut: true }), Array(2).fill(['could not connect to gone', true, true]));
  assert.deepEqual(await why({}), Array(2).fill(['could not connect to gone', true, false]));
});
test('a list that fails for another reason does not hold up the others of its site', async () => {
  const store = createStore(tmp());
  await refresh(store, { sources: [{ name: 'a', host: 'x', maxAgeHours: 0, load: async () => { throw said('x answered 500'); } }, { name: 'b', host: 'x', maxAgeHours: 0, load: async () => ['y'] }] });
  assert.deepEqual(store.read('b').data, ['y']);
});
test('data from the future counts as old, so a clock that was wrong heals', async () => {
  const dir = tmp();
  const store = createStore(dir);
  fs.writeFileSync(path.join(dir, 'prices.json'), JSON.stringify({ savedAt: Date.now() + 400 * 86400000, data: ['old'] }));
  await refresh(store, { sources: [{ name: 'prices', host: 'a', maxAgeHours: 5, load: async () => ['new'] }] });
  assert.deepEqual(store.read('prices').data, ['new']);
});
test('saved files in an odd shape count as not saved', () => {
  const dir = tmp();
  const store = createStore(dir);
  for (const [name, text] of Object.entries({ empty: '', half: '{"savedAt":1,"da', nothing: 'null', number: '5', list: '[1]', bare: '{"data":[1]}', undated: '{"savedAt":"yesterday","data":[1]}', zeros: '\0\0\0\0' })) {
    fs.writeFileSync(path.join(dir, `${name}.json`), text);
    assert.equal(store.read(name), null, name);
  }
  fs.mkdirSync(path.join(dir, 'folder.json'));
  assert.equal(store.read('folder'), null);
});
test('a file where the folder should be is put aside', () => {
  const dir = path.join(tmp(), 'cache');
  fs.writeFileSync(dir, 'x');
  const store = createStore(dir);
  store.write('a', [1]);
  assert.deepEqual(store.read('a').data, [1]);
});
test('one bad row costs only itself, and a list of another kind keeps the old copy', async () => {
  const store = createStore(tmp());
  const named = { name: 'shops', host: 'a', maxAgeHours: 0, keep: rows({ text: ['name'], number: ['price'] }) };
  const good = [{ name: 'A', price: 1 }, { name: 'B', price: 2 }, { name: 'C', price: 3 }];
  await refresh(store, { sources: [{ ...named, load: async () => [good[0], null, good[1], { price: 5 }, good[2]] }] });
  assert.deepEqual(store.read('shops').data, good);
  for (const odd of ['Service unavailable', { a: 1 }, 5, [null, null, null], good.map((r) => ({ title: r.name })), good.map((r) => ({ ...r, price: String(r.price) }))]) {
    const [r] = await refresh(store, { sources: [{ ...named, load: async () => odd }] });
    assert.deepEqual([r.ok, r.error, store.read('shops').data], [false, 'the site sent something the helper cannot read', good], JSON.stringify(odd));
  }
  await refresh(store, { sources: [{ ...named, load: async () => ({ 1: good[2], 2: good[1] }) }] });
  assert.deepEqual(store.read('shops').data, [good[2], good[1]], 'some sites number their lists');
});
test('a saved copy that is no good is fetched again at once, however new it is', async () => {
  const store = createStore(tmp());
  store.write('shops', 'Service unavailable');
  store.write('jobs', ['fine']);
  const calls = [];
  const s = (name, more) => ({ name, host: 'a', maxAgeHours: 99, load: async () => { calls.push(name); return [{ name: 'A' }]; }, ...more });
  await refresh(store, { sources: [s('shops', { keep: rows({ text: ['name'] }) }), s('jobs')] });
  assert.deepEqual(calls, ['shops']);
  await refresh(store, { sources: [s('shops', { keep: rows({ text: ['name'] }) }), s('jobs')], again: ['jobs'] });
  assert.deepEqual(calls, ['shops', 'jobs'], 'and so is one the helper could not use');
});
test('what went wrong is told in words, not in the words of the program', async () => {
  const store = createStore(tmp());
  const failing = (err) => ({ name: 'a', host: 'x', maxAgeHours: 0, load: async () => { throw err; } });
  const why = async (err) => (await refresh(store, { sources: [failing(err)] }))[0].error;
  assert.equal(await why(new TypeError("Cannot read properties of undefined (reading 'map')")), 'the site sent something the helper cannot read');
  assert.equal(await why(said('ENOSPC: no space left on device, write', { code: 'ENOSPC' })), 'it could not be saved on this PC');
  assert.equal(await why(said('UEX answered "requests_limit_reached"')), 'UEX answered "requests_limit_reached"');
});
test('whoever waits for the first data hears of it site by site', async () => {
  const store = createStore(tmp());
  const heard = [];
  const s = (name, host, ms) => ({ name, host, maxAgeHours: 0, load: async () => { await new Promise((r) => setTimeout(r, ms)); return [name]; } });
  await refresh(store, { sources: [s('slow', 'a', 300), s('quick', 'b', 1), s('quick2', 'b', 1)], onHost: (results) => heard.push(results.map((r) => r.name)) });
  assert.deepEqual(heard, [['quick', 'quick2']], 'not after the last one: then everything is there');
});
test('of many small pages a few may fail, but not more than one in twenty', async () => {
  const items = Array.from({ length: 40 }, (_, i) => i);
  const tries = new Map();
  const page = (bad, more) => async (i) => { tries.set(i, (tries.get(i) ?? 0) + 1); if (bad.includes(i)) throw said('answered 500', more); return `p${i}`; };
  const got = await collect(items, page([3, 30]));
  assert.deepEqual([got.length, got[3], got.includes('p3')], [38, 'p4', false]);
  assert.equal(tries.get(3), 2, 'one that failed gets another try at the end');
  await assert.rejects(collect(items, page([3, 4, 30])), /answered 500/);
  await assert.rejects(collect(items, page([3], { silent: true })), /answered 500/);
  let once = true;
  assert.equal((await collect(items, async (i) => { if (i === 7 && once) { once = false; throw said('answered 500'); } return i; }))[7], 7, 'and then it is in its place');
});
