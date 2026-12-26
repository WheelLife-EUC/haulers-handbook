const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { createBook } = require('../src/data/book');
const { NOW } = require('./fixture.cjs');
const { mission, world, make, patched } = require('./world.cjs');
const temp = require('./temp.cjs');

const ADAGIO = 'Adagio Holdings|FactionReputation';
const HEADHUNTERS = 'Headhunters|FactionReputation';
const DAY = 86400000;
const found = (more) => ({ page: 'reputation', ranks: [], jobs: [], money: null, crime: null, unsure: [], ...more });
const repOf = (s, id = ADAGIO) => s.api.repTracks().find((t) => t.id === id).rep;
/** The small world with a clock that moves on by a minute at every look, so no two readings share a time. */
const ticking = (more = {}) => { let clock = NOW; const w = patched({ now: () => (clock += 60000), ...more }); return { ...w, read: (x) => { w.s.takePage(found(x)); return w.s.api.you().reads[0].at; } }; };
/** Starts the helper on a notebook with this in it. */
const startOn = (saved) => { const { dir } = patched(); fs.writeFileSync(path.join(dir, 'book.json'), typeof saved === 'string' ? saved : JSON.stringify(saved)); return createService({ dir, now: () => NOW, net: {} }); };
const load = (saved) => { const file = path.join(temp(), 'book.json'); fs.writeFileSync(file, typeof saved === 'string' ? saved : JSON.stringify(saved)); return createBook(file).get(); };

// --- Taking a reading back ---
test('what was typed after a reading stays when that reading is taken back', () => {
  const { s, read } = ticking();
  s.api.setRep(ADAGIO, 10);
  const at = read({ ranks: [{ id: ADAGIO, min: 350, rep: null }], crime: 3 });
  s.api.setRep(ADAGIO, 500);
  s.api.setCrime(1);
  s.api.undoRead(at);
  assert.deepEqual([repOf(s), s.api.you().crime], [500, 1], 'both were typed by the player, not read');
});

test('ranks: two readings can be taken back in any order', () => {
  const { s, read } = ticking();
  s.api.setRep(ADAGIO, 10);
  const first = read({ ranks: [{ id: ADAGIO, min: 350, rep: null }] });
  const second = read({ ranks: [{ id: ADAGIO, min: 750, rep: null }] });
  s.api.undoRead(first);
  assert.equal(repOf(s), 750, 'the newer reading still stands');
  s.api.undoRead(second);
  assert.equal(repOf(s), 10, 'both are taken back, so what was typed is back');
});

test('CrimeStat: two readings can be taken back in any order', () => {
  const { s, read } = ticking();
  const [first, second] = [read({ crime: 2 }), read({ crime: 4 })];
  assert.equal(s.api.undoRead(first).crime, 4);
  assert.equal(s.api.undoRead(second).crime, null);
});

test('money: two readings can be taken back in any order', () => {
  const { s, read } = ticking();
  s.api.coachMoney(900);
  const budget = s.api.settings().budget;
  const [first, second] = [read({ money: 12500 }), read({ money: 20000 })];
  assert.equal(s.api.undoRead(first).money, 20000);
  assert.equal(s.api.undoRead(second).money, 900);
  assert.equal(s.api.settings().budget, budget);
});

test('a budget typed after a reading of the money stays when that is taken back', () => {
  const { s, read } = ticking();
  const at = read({ money: 12500 });
  s.api.setSettings({ budget: 4000 });
  s.api.undoRead(at);
  assert.equal(s.api.settings().budget, 4000);
});

test('taking a reading back also brings back how old the rank is', () => {
  let clock = Date.now();
  const { s } = patched({ now: () => (clock += 1000) });
  s.api.setRep(ADAGIO, 10);
  clock += 40 * DAY; // what is typed is noted with the clock of the helper, as everything else
  const before = s.api.you().ranks;
  assert.equal(before.old, true);
  s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }] }));
  s.api.undoRead(s.api.you().reads[0].at);
  assert.deepEqual(s.api.you().ranks, before, 'the rank from 40 days ago is as old as before');
});

test('a faction that shows up twice on a page is one rank', () => {
  const { s } = ticking();
  s.api.setRep(ADAGIO, 10);
  const r = s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }, { id: ADAGIO, min: 750, rep: null }] }));
  assert.equal(r.title, '1 rank read');
  s.api.undoRead(s.api.you().reads[0].at);
  assert.equal(repOf(s), 10);
});

test('two copies of a job on a page are one finished job', () => {
  const twin = (uuid) => mission(uuid, 'Intro', { faction: 'Adagio Holdings', reputation: [{ faction: 'Adagio Holdings', amount: 10, scope: 'FactionReputation' }] });
  const { s } = ticking({ more: [twin('i1'), twin('i2')] });
  const r = s.takePage(found({ page: 'history', jobs: ['i1', 'i2'] }));
  assert.deepEqual([r.title, r.lines, s.api.you().did.length], ['1 finished job read', ['Done: Intro'], 1]);
});

test('a job ticked by hand after a reading stays ticked', () => {
  const { s, read } = ticking();
  const at = read({ page: 'history', jobs: ['c-old'] });
  s.api.setDid('c-old', false);
  s.api.setDid('c-old', true);
  assert.equal(s.api.undoRead(at).did.length, 1);
});

test('a sum that was misread was never reached', () => {
  const { s, read } = ticking();
  s.api.coachMoney(900);
  const reached = () => s.api.coach().reached.map((m) => m.id);
  const before = reached();
  const at = read({ money: 152300 });
  assert.notDeepEqual(reached(), before, 'the sum counts as reached at first');
  s.api.undoRead(at);
  assert.deepEqual(reached(), before);
});

test('a page only counts as read where it holds something that can be true', () => {
  const { s } = ticking();
  s.api.setRep(ADAGIO, 10);
  s.api.coachMoney(900);
  const r = s.takePage(found({ ranks: [{ id: ADAGIO, min: null, rep: null }], money: NaN, crime: 9 }));
  assert.deepEqual([r.ok, repOf(s), s.api.you().money, s.api.you().crime], [false, 10, 900, null], 'nothing is lost, and nothing is said to be saved');
});

test('a timer is called out once, also when nothing can be saved', (t) => {
  t.mock.method(console, 'error', () => {});
  let clock = NOW;
  const { s } = patched({ now: () => clock });
  s.api.addTimer('Refinery order', 5);
  clock += 6 * 60000;
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); });
  assert.deepEqual(s.ring().map((x) => x.text), ['Refinery order']);
  assert.deepEqual(s.ring(), []);
});

// --- A patch comes in ---
test('a rank from before a patch is not taken for a higher one', async () => {
  const data = world();
  data.wikiFactions[0].ranks = [{ name: 'Neutral', min: 0 }, { name: 'Jr. Contractor', min: 800 }, { name: 'Contractor', min: 2200 }];
  data.wikiMissions.push(mission('big', 'Big job', { needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: 'Contractor', min: 2200, max: null }] }));
  const { s } = make({ data, net: { refresh: async (cache) => {
    const next = structuredClone(data);
    next.wikiFactions[0].ranks = [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 350 }, { name: 'Contractor', min: 750 }];
    next.wikiMissions.at(-1).needs[0].min = 750;
    for (const name of ['wikiFactions', 'wikiMissions']) cache.write(name, next[name]);
    return [{ name: 'wikiFactions', ok: true, fetched: true }, { name: 'wikiMissions', ok: true, fetched: true }];
  } } });
  s.api.setRep(HEADHUNTERS, 800); // what a press on "Jr. Contractor" saves
  const look = () => [s.api.repTracks().find((t) => t.id === HEADHUNTERS).rank?.name ?? null, s.api.mission('big').check.can];
  assert.deepEqual(look(), ['Jr. Contractor', 'no']);
  await s.api.refresh();
  const [rank, can] = look();
  assert.notEqual(rank, 'Contractor', 'the player never said that');
  assert.notEqual(can, 'yes', 'so the job for a Contractor is not open to them');
});

test('jobs to do first that are not in the data are not called undefined', () => {
  const { s } = patched({ more: [mission('one', 'One', { before: [{ any: ['nowhere'], count: 1, points: false }] }), mission('few', 'Few', { before: [{ any: ['nowhere', 'either'], count: 3, points: false }] })] });
  for (const id of ['one', 'few']) {
    const { check } = s.api.mission(id);
    assert.equal(check.can, 'ask');
    assert.doesNotMatch(JSON.stringify(check), /undefined|\b0 jobs/);
  }
});

test('nobody is told that 0 more reputation is missing', () => {
  const { s } = patched();
  s.api.setRep(ADAGIO, 349.6);
  assert.doesNotMatch(JSON.stringify(s.api.mission('c-old').check), /\b0 more/);
});

// --- A damaged notebook ---
test('standing and CrimeStat that are no numbers are not known', () => {
  const book = load('{"rep":{"a":"abc","b":{},"c":1e999,"d":null,"e":5},"repAt":{"e":"2026-12-01"},"did":{"m1":"x"},"crime":{"level":3}}');
  assert.deepEqual([book.rep, book.repAt, book.crime, Object.keys(book.did)], [{ e: 5 }, {}, null, ['m1']]);
  assert.deepEqual([load({ crime: 99 }).crime, load({ crime: -4 }).crime, load({ crime: 2.5 }).crime], [5, 0, 3]);
  const s = startOn({ rep: { [ADAGIO]: 'abc' }, repAt: { [ADAGIO]: '2026-12-01' }, crime: { level: 3 } });
  assert.doesNotMatch(JSON.stringify([s.api.mission('c-new').check, s.api.mission('c-old').check]), /NaN|\[object/);
});

test('readings that are broken do not keep the page about you shut', () => {
  for (const reads of [[null], [{ at: 5 }], [{ at: 5, page: 'reputation', lines: ['x'], was: null }], [{ at: 5, was: {} }]]) {
    const s = startOn({ rep: { [ADAGIO]: 10 }, reads });
    for (const r of s.api.you().reads) assert.ok(Array.isArray(r.lines), 'the page goes through the lines');
    s.api.undoRead(5);
    assert.equal(repOf(s), 10);
  }
});

test('a broken part for the guide does not stop ranks from being saved', () => {
  for (const coach of ['x', [1]]) {
    const s = startOn({ coach });
    assert.doesNotThrow(() => structuredClone(s.api.setRep(ADAGIO, 5)), 'every answer has to get through to the window');
  }
});

test('a broken goal does not keep the first page shut', () => {
  for (const goals of [[null], [{}], [{ id: 'g', title: 'G' }]]) { const s = startOn({ goals }); s.api.home(); s.api.coach(); }
});

test('a time for the hangar that is no number does not freeze the helper', () => {
  for (const hangar of ['"x"', '1e999', '{"at":5}']) assert.equal(load(`{"hangar":${hangar}}`).hangar, null, 'the list of the next openings would be worked out for ever');
});
