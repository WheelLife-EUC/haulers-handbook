'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createStore } = require('../src/data/store');
const { createOnDemand } = require('../src/data/ondemand');
const temp = require('./temp.cjs');

const DAY = 86400000;
const NOW = 1000 * DAY;
const soon = () => new Promise((done) => { setImmediate(done); });
/** A page that is asked for: `answer(data)` or `fail(err)` is what its site says to the question that is out. */
function desk({ old = null, tag = 'then', age = DAY, whole, offline = false, patience = 40 } = {}) {
  const clock = { t: NOW - age };
  const store = createStore(path.join(temp(), 'details'), () => clock.t);
  if (old) store.write('page-one', old, tag);
  clock.t = NOW;
  const told = [];
  const out = [];
  const pages = createOnDemand({ store, now: () => clock.t, whole, patience, isOffline: () => offline, tell: (name) => told.push(name) });
  const load = () => new Promise((yes, no) => { out.push({ yes, no }); });
  const get = (how) => pages.get('page-one', { maxAge: 90 * DAY, tag: 'today', ...how }, load);
  return { store, clock, told, out, pages, get, answer: async (data) => { out.at(-1).yes(data); await soon(); }, fail: async (err) => { out.at(-1).no(err); await soon(); } };
}
const oops = (text, marks) => Object.assign(new Error(text), marks);
const A = { text: 'as it was' };
const B = { text: 'as it is' };

test('where an old copy will do it is the answer at once, and the window hears of it when something else comes', async () => {
  const d = desk({ old: A });
  assert.deepEqual([await d.get({ old: true }), await d.get({ old: true })], Array(2).fill({ data: A, savedAt: NOW - DAY, error: null }));
  assert.deepEqual([d.out.length, d.told], [1, []], 'one question for both, and nothing to tell yet');
  await d.answer(B);
  assert.deepEqual(d.told, ['page-one'], 'once');
  assert.deepEqual(await d.get({ old: true }), { data: B, savedAt: NOW, error: null });
  assert.equal(d.out.length, 1, 'it is kept');
});
test('the same page as before is no news, and is not asked for again', async () => {
  const d = desk({ old: A });
  await d.get({ old: true });
  await d.answer({ ...A });
  assert.deepEqual([d.told, (await d.get()).savedAt, d.out.length], [[], NOW, 1]);
});
test('a site that fails behind an old copy is left alone until the next refresh', async () => {
  const d = desk({ old: A });
  await d.get({ old: true });
  await d.fail(oops('the site is down'));
  assert.deepEqual([(await d.get({ old: true })).error, d.out.length, d.told], [null, 1, []], 'a page is drawn anew many times a minute');
  d.pages.again();
  await d.get({ old: true });
  assert.equal(d.out.length, 2);
  await d.answer(B);
  assert.deepEqual(d.told, ['page-one']);
});
test('without a copy the site is waited for, and an error says "offline" when it is the internet that is away', async () => {
  const why = async (err, more) => { const d = desk(more); const got = d.get({ old: true }); await d.fail(err); return got; };
  assert.deepEqual(await why(oops('could not connect to a.example', { silent: true, cut: true })), { data: null, savedAt: null, error: 'offline' });
  assert.equal((await why(oops('could not connect to a.example', { silent: true, cut: false }), { offline: true })).error, 'offline', 'the last refresh found no internet either');
  assert.equal((await why(oops('could not connect to a.example', { silent: true, cut: false }))).error, 'could not connect to a.example', 'this one may just be down');
  assert.equal((await why(oops('a.example answered 500'), { offline: true })).error, 'a.example answered 500', 'it answered, so there is internet');
  const d = desk({ patience: 5 });
  const got = d.get({ old: true });
  await new Promise((done) => { setTimeout(done, 30); });
  await d.answer(B);
  assert.deepEqual([await got, d.told], [{ data: B, savedAt: NOW, error: null }, []], 'however long that takes, there is nothing else to show');
});
test('with only what is saved nobody is asked: a fresh copy, or any where an old one will do', async () => {
  const d = desk({ old: A });
  assert.deepEqual([await d.get({ saved: true }), await d.get({ saved: true, old: true })], [{ data: null, savedAt: null, error: null }, { data: A, savedAt: NOW - DAY, error: null }]);
  assert.equal(d.out.length, 0);
  assert.deepEqual(await desk({ old: A, tag: 'today' }).get({ saved: true }), { data: A, savedAt: NOW - DAY, error: null });
});
test('a site that takes long is waited for only for a moment when there is a copy, and its answer is news when it comes', async () => {
  const d = desk({ old: A });
  assert.deepEqual(await d.get(), { data: A, savedAt: NOW - DAY, error: 'no answer yet' });
  assert.equal(d.out.length, 1);
  await d.answer(B);
  assert.deepEqual([d.told, (await d.get()).data], [['page-one'], B]);
  const quick = desk({ old: A });
  const got = quick.get();
  await quick.answer(B);
  assert.deepEqual([await got, quick.told], [{ data: B, savedAt: NOW, error: null }, []]);
  const down = desk({ old: A });
  const lost = down.get();
  await down.fail(oops('a.example answered 500'));
  assert.deepEqual(await lost, { data: A, savedAt: NOW - DAY, error: 'a.example answered 500' });
});
test('a copy from after now, from too long ago or with something else in it is no fresh one', async () => {
  for (const age of [-DAY, 90 * DAY]) { const d = desk({ old: A, tag: 'today', age }); await d.get({ old: true }); assert.equal(d.out.length, 1, `${age / DAY} days`); }
  const d = desk({ old: { rows: 1 }, whole: { page: (x) => typeof x?.text === 'string' } });
  assert.deepEqual(await d.get({ saved: true, old: true }), { data: null, savedAt: null, error: null });
});
test('on a full disk a page is kept as long as the helper runs, and is not news over and over', async (t) => {
  const d = desk({ old: A });
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); });
  await d.get({ old: true });
  await d.answer(B);
  assert.deepEqual([(await d.get({ old: true })).data, d.out.length, d.told], [B, 1, ['page-one']]);
  t.mock.restoreAll();
  assert.deepEqual(d.store.read('page-one').data, A, 'the file is as it was');
});
