const test = require('node:test');
const assert = require('node:assert/strict');
const { createRankReader } = require('../src/hover/ranks');

test.mock.timers.enable({ apis: ['setTimeout'] });
/** The time of these tests is made up, so a busy PC changes nothing. */
const wait = async (ms) => { for (let i = 0; i < ms; i++) { test.mock.timers.tick(1); await new Promise(setImmediate); } };
const rank = (id, min) => ({ id, min, rep: null });
const REP = (...ranks) => ({ page: 'reputation', ranks, jobs: ['x'], money: 5, crime: 1, unsure: [{ text: 'Your money', why: '' }] });
const OTHER = { page: 'contracts', ranks: [], jobs: [], money: null, crime: null, unsure: [] };
/** `pages` are what one look after the other finds, the last one from then on. */
function setup(pages, more = {}) {
  const s = { looks: 0, took: [], shown: [], may: true, clock: 0 };
  s.r = createRankReader({
    signs: (lines) => lines.join('|'), read: async () => { const p = pages[Math.min(s.looks++, pages.length - 1)]; if (p instanceof Error) throw p; return p; },
    take: (found) => { s.took.push(found); return { ok: true, title: `${found.ranks.length}`, lines: [] }; }, show: (got) => s.shown.push(got.title), may: () => s.may, now: () => s.clock, next: 8, sure: 2, ...more,
  });
  return s;
}
const ids = (s) => s.took.map((f) => f.ranks.map((r) => `${r.id} ${r.min}`).join(', '));

test('a rank is taken when two looks say the same, once, and nothing else on the page is', async () => {
  const s = setup([REP(rank('Covalex', 100)), REP(rank('Covalex', 200))]);
  s.r.saw(['COVALEX', 'ROOKIE']);
  await wait(80);
  assert.deepEqual(s.took, [{ auto: true, page: 'reputation', ranks: [rank('Covalex', 200)], jobs: [], money: null, crime: null, unsure: [] }]);
  assert.deepEqual(s.shown, ['1']);
  assert.ok(s.looks > 3, 'it goes on looking while the page is open');
  s.r.stop();
});
test('the next organization, and a ladder further down, come by themselves', async () => {
  const s = setup([REP(rank('A', 1)), REP(rank('A', 1)), REP(rank('B', 2)), REP(rank('B', 2)), REP(rank('B', 2), rank('B2', 3)), REP(rank('B', 2), rank('B2', 3)), REP(rank('A', 1))]);
  s.r.saw(['A']);
  await wait(200);
  assert.deepEqual(ids(s), ['A 1', 'B 2', 'B2 3']);
  s.r.stop();
});
test('it ends when the page is closed, but one look that fails to see it is no end', async () => {
  const s = setup([REP(rank('A', 1)), OTHER, REP(rank('A', 1)), REP(rank('A', 1)), OTHER, OTHER]);
  s.r.saw(['A']);
  await wait(150);
  assert.deepEqual([ids(s), s.looks, s.r.open()], [['A 1'], 6, false]);
});
test('it ends with the game in the back, with the panel off, and when the screen cannot be read', async () => {
  const s = setup([REP(rank('A', 1))]);
  s.r.saw(['A']); await wait(30); s.may = false; await wait(40);
  const { looks } = s; await wait(40);
  assert.deepEqual([s.looks, s.r.open()], [looks, false]);
  s.r.saw(['A']); s.r.began([]);
  assert.equal(s.r.open(), false);
  const bad = setup([new Error('no reader')]);
  bad.r.saw(['A']); await wait(40);
  assert.deepEqual([bad.looks, bad.r.open()], [1, false]);
});
test('what was read while the game went to the back is not written down', async () => {
  let done; const s = setup([], { read: () => new Promise((r) => { done = r; }) });
  s.r.saw(['A']); await wait(1); done(REP(rank('A', 1))); await wait(20); // the first look
  s.may = false; done(REP(rank('A', 1))); await wait(20);
  assert.deepEqual([s.took, s.r.open()], [[], false]);
});
test('the same names on another page make it look once, not each time the mouse rests', async () => {
  const s = setup([OTHER]);
  s.r.saw(['A']); await wait(40);
  assert.equal(s.looks, 1);
  const { looks } = s;
  s.r.saw(['A']); await wait(20);
  assert.equal(s.looks, looks);
  s.r.saw(['B']); await wait(40);
  assert.ok(s.looks > looks, 'other names are looked at');
  s.clock += 3000; const more = s.looks; s.r.saw(['B']); await wait(20);
  assert.ok(s.looks > more, 'and the same ones after a while');
});
test('without a sign of the page nothing is read', async () => {
  const s = setup([REP(rank('A', 1))]);
  s.r.saw([]); await wait(20);
  assert.equal(s.looks, 0);
});
test('after the key it goes on by itself, and does not say again what the key has read', async () => {
  const s = setup([REP(rank('A', 1)), REP(rank('A', 1)), REP(rank('B', 2))]);
  s.r.began([rank('A', 1)]);
  assert.equal(s.looks, 0);
  await wait(120);
  assert.deepEqual(ids(s), ['B 2']);
  s.r.stop();
});
test('a page left open for long is not read for ever', async () => {
  const s = setup([REP(rank('A', 1))], { enough: 4 });
  s.r.saw(['A']); await wait(150);
  assert.deepEqual([s.looks, s.r.open()], [6, false]);
});
