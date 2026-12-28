'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createBook } = require('../src/data/book');
const temp = require('./temp.cjs');

const fresh = () => path.join(temp(), 'book.json');
/** A notebook that opens a file with this in it. */
const open = (saved, file = fresh(), more = {}) => { fs.writeFileSync(file, typeof saved === 'string' ? saved : JSON.stringify(saved)); return { file, book: createBook(file, more), beside: () => fs.readdirSync(path.dirname(file)).filter((f) => f !== 'book.json') }; };
const onDisk = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const quiet = (t) => t.mock.method(console, 'error', () => {});

// --- What a file may hold ---
test('a number that was saved as text is a number, and what fits is never thrown away', () => {
  const { book, beside } = open({ rep: { a: '400', b: 12.6 }, repAt: { a: '5' }, crime: '3', hangar: '77', did: { m1: 5 }, notes: 'hi' });
  const { rep, repAt, crime, hangar, did, notes } = book.get();
  assert.deepEqual([rep, repAt, crime, hangar, did, notes], [{ a: 400, b: 13 }, { a: 5 }, 3, 77, { m1: 5 }, 'hi']);
  assert.deepEqual([book.trouble, beside()], [null, []]);
});
test('a goal with a gap in it is mended, not dropped', () => {
  const { book } = open({ goals: [{ title: 'Buy a Vulture', steps: [{ text: 'Save up', need: '5', have: '2', tips: 'x' }, null, {}, { text: 'Pay' }] }, { id: 'g', title: 'G' }], ticks: { a: ['s1', 5], b: 'x' } });
  const [a, b] = book.get().goals;
  assert.ok(a.id && a.steps.every((s) => s.id));
  assert.deepEqual(a.steps.map(({ id, ...s }) => s), [{ text: 'Save up', need: 5, have: 2, unit: '', done: false }, { text: 'Pay', need: null, have: 0, unit: '', done: false }]);
  assert.deepEqual([b.title, b.steps, book.get().ticks], ['G', [], { a: ['s1'] }]);
  book.check(a.id, a.steps[1].id, true);
  assert.equal(book.get().goals[0].steps[1].done, true);
});
test('what a newer helper wrote is still there after an older one saved', () => {
  const { file, book } = open({ notes: 'hi', fleet: ['x'], coach: { level: 'new', pace: 3 } });
  book.setNotes('ho');
  const saved = onDisk(file);
  assert.deepEqual([saved.notes, saved.fleet, saved.coach.level, saved.coach.pace], ['ho', ['x'], 'new', 3]);
});
test('a file from Windows Notepad opens', () => assert.equal(open('\uFEFF{"notes":"hi"}').book.get().notes, 'hi'));
test('when something had to be left out, the file as it was is kept, once', () => {
  const { file, book, beside } = open({ notes: 'hi', rep: { a: 'abc', b: 5 } });
  assert.deepEqual(book.get().rep, { b: 5 });
  assert.equal(beside().length, 1);
  assert.deepEqual(onDisk(path.join(path.dirname(file), beside()[0])).rep, { a: 'abc', b: 5 });
  assert.match(book.trouble, /^Part of/);
  assert.ok(book.trouble.includes(beside()[0]), 'and the player is told where');
  assert.equal(createBook(file).trouble, null);
  assert.equal(beside().length, 1, 'not again at every start');
});

// --- A file that can't be used ---
test('a file that is no notebook is put aside, and the player is told', () => {
  for (const text of ['{"goals":[{"ti', '', '\0\0\0\0', 'null', '5', '"abc"', '[1,2,3]']) {
    const { file, book, beside } = open(text);
    assert.deepEqual([book.get().goals, beside().length], [[], 1], text);
    assert.equal(fs.readFileSync(path.join(path.dirname(file), beside()[0]), 'utf8'), text);
    assert.ok(book.trouble.includes(beside()[0]));
    book.setNotes('new');
    assert.deepEqual([onDisk(file).notes, beside().length], ['new', 1]);
  }
});
test('a file that another program keeps shut is left alone, and nobody is told that something was saved', (t) => {
  quiet(t);
  const file = fresh();
  fs.writeFileSync(file, '{"notes":"precious"}');
  const read = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (name, ...a) => { if (name === file) throw Object.assign(new Error('EBUSY: resource busy or locked, open'), { code: 'EBUSY' }); return read(name, ...a); });
  const book = createBook(file);
  assert.equal(book.get().notes, '');
  assert.match(book.trouble, /another program/);
  assert.equal(book.stuck(), 'The file book.json is write-protected, or open in another program.', 'that is known before anybody has written something');
  assert.throws(() => book.setNotes('x'), /^Error: This could not be saved, because another program/);
  t.mock.restoreAll();
  assert.deepEqual([book.shut, !!book.stuck()], [true, true]);
  assert.equal(onDisk(file).notes, 'precious');
});
test('a damaged file that can be neither read nor moved does not stop the start', (t) => {
  quiet(t);
  const file = fresh();
  fs.writeFileSync(file, '{oops');
  t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' }); });
  const book = createBook(file);
  assert.throws(() => book.setNotes('x'), /could not be saved/);
  t.mock.restoreAll();
  assert.equal(fs.readFileSync(file, 'utf8'), '{oops');
});

// --- Saving ---
test('a file that is write-protected is not called a full disk', (t) => {
  quiet(t);
  const { file, book } = open({ notes: 'hi' });
  fs.chmodSync(file, 0o444);
  assert.throws(() => book.setNotes('ho'), (err) => err.message === `This could not be saved. Is this file write-protected, or open in another program? ${file}`);
  fs.chmodSync(file, 0o666);
  assert.equal(onDisk(file).notes, 'hi');
  book.setOwned('b', true);
  assert.equal(onDisk(file).notes, 'ho', 'nothing typed is lost once it can be saved again');
});
test('a full disk is said in plain words, and what is only noted in passing is no trouble', (t) => {
  quiet(t);
  const { file, book } = open({ notes: 'hi' });
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); });
  assert.throws(() => book.setNotes('ho'), /^Error: This could not be saved\. Is the disk full\?$/);
  assert.doesNotThrow(() => book.coachReached(['money-1000'], 5), 'the guide notes this while it is only looked at');
  t.mock.restoreAll();
  assert.equal(onDisk(file).notes, 'hi');
  book.setOwned('b', true);
  assert.deepEqual([onDisk(file).notes, onDisk(file).owned], ['ho', ['b']], 'and with room again everything is saved');
});
test('what could not be saved gets one more try when the helper closes', (t) => {
  quiet(t);
  const { file, book } = open({ notes: 'hi' });
  const full = () => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); };
  t.mock.method(fs, 'writeFileSync', full);
  assert.throws(() => book.setNotes('ho'));
  assert.doesNotThrow(() => book.keep(), 'there may still be no room');
  t.mock.restoreAll();
  book.keep();
  assert.equal(onDisk(file).notes, 'ho');
  const saves = t.mock.method(fs, 'writeFileSync', full);
  book.keep();
  assert.equal(saves.mock.callCount(), 0, 'and what is saved already is left alone');
});
test('why nothing can be saved stands in one plain sentence, and each question tries it once more', (t) => {
  quiet(t);
  const file = fresh();
  const failed = t.mock.fn();
  const book = createBook(file, { onFail: failed });
  assert.equal(book.stuck(), null, 'nobody has written anything yet');
  const write = fs.writeFileSync;
  let code = null;
  t.mock.method(fs, 'writeFileSync', (...a) => { if (code) throw Object.assign(new Error(code), { code }); return write(...a); });
  for (const [why, says] of Object.entries({ ENOSPC: 'The disk is full.', EPERM: 'The file book.json is write-protected, or open in another program.', EROFS: "The folder of the helper can't be written to." })) {
    code = why;
    assert.throws(() => book.setNotes(why), /could not be saved/);
    assert.deepEqual([book.stuck(), book.stuck(), book.get().notes], [says, says, why]);
  }
  assert.equal(failed.mock.callCount(), 3, 'whoever shows the notes hears of each change that only counts for now');
  book.coachReached(['money-1000'], 5);
  assert.equal(failed.mock.callCount(), 3, 'but not of what is only noted in passing: a page that asks for it would be asked again and again');
  code = null;
  assert.equal(book.stuck(), null, 'there is room again, and with that it was saved');
  assert.deepEqual([onDisk(file).notes, onDisk(file).coach.reached], ['EROFS', { 'money-1000': 5 }]);
});
test('a virus scanner that holds the file for a moment is waited for', (t) => {
  const { file, book } = open({});
  const rename = fs.renameSync;
  let busy = 3;
  t.mock.method(fs, 'renameSync', (...a) => { if (busy-- > 0) throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); return rename(...a); });
  book.setNotes('hi');
  assert.equal(onDisk(file).notes, 'hi');
});
test('several changes are saved once, and none are saved not at all', (t) => {
  const { file, book } = open({});
  let saves = 0;
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (...a) => { saves++; return rename(...a); });
  assert.equal(book.once(() => { book.setNotes('a'); book.once(() => book.setCrime(2)); book.setRep('x', 5); return 'done'; }), 'done');
  assert.deepEqual([saves, onDisk(file).notes, onDisk(file).crime, onDisk(file).rep], [1, 'a', 2, { x: 5 }]);
  book.once(() => {});
  assert.equal(saves, 1);
  assert.throws(() => book.once(() => { book.setNotes('b'); throw new Error('stop'); }), /stop/);
  assert.equal(onDisk(file).notes, 'b', 'what was changed before that is saved all the same');
});
test('a standing is a whole number, with the time and the rank it was noted as', () => {
  const { book } = open({});
  book.setRep('a', 349.6, 7, { name: 'Neutral', min: 0 });
  assert.deepEqual([book.get().rep, book.get().repAt, book.get().repIn], [{ a: 350 }, { a: 7 }, { a: { name: 'Neutral', min: 0 } }]);
  book.setRep('a', 'abc');
  assert.equal(book.get().rep.a, 350);
  book.setRep('a', null);
  assert.deepEqual([book.get().rep, book.get().repAt, book.get().repIn], [{}, {}, {}]);
});

// --- What the game told ---
const MIN = 60000;
test('what the game told is kept with its time, a file from before opens as it was, and junk in it is dropped like other junk', (t) => {
  quiet(t);
  const older = open({ notes: 'hi', crime: 2, coach: { money: 900 } });
  assert.deepEqual([older.book.get().told, older.book.trouble, older.beside()], [{}, null, []]);
  const { file, book } = open({ told: { money: 5, crime: '7', law: 'ArcCorp', ship: 9, shipId: 'b6b5', scu: '46', later: { a: 1 } } });
  assert.deepEqual([book.get().told, book.trouble], [{ money: 5, crime: 7, law: 'ArcCorp', ship: 9, shipId: 'b6b5', scu: 46, later: { a: 1 } }, null]);
  book.setTold({ money: 6, law: null });
  assert.deepEqual(onDisk(file).told, { money: 6, crime: 7, ship: 9, shipId: 'b6b5', scu: 46, later: { a: 1 } }, 'null takes a mark away, the others stay');
  const bad = open({ notes: 'hi', told: { money: 'yesterday', crime: [], law: 5, ship: null, shipId: { a: 1 }, scu: 'much' } });
  assert.deepEqual([bad.book.get().told, bad.book.get().notes, bad.beside().length], [{}, 'hi', 1]);
  for (const told of [[1], 'x', 7]) assert.deepEqual(open({ told }).book.get().told, {});
});
test('a mark that says nothing new is no reason to write', (t) => {
  const { book } = open({ told: { money: 5 } });
  const save = t.mock.method(fs, 'renameSync');
  book.setTold({ money: 5, crime: null });
  assert.equal(save.mock.callCount(), 0);
  book.setTold({ money: null });
  assert.equal(save.mock.callCount(), 1);
});
test('of the amounts the game tells, the first one stays and then the newest of every five minutes', () => {
  const { file, book } = open({});
  book.coachMoney(500, 0);
  book.coachTold(1000, MIN, true);
  for (let s = 5; s <= 20 * 60; s += 5) book.coachTold(1000 + s, MIN + s * 1000, false);
  const { log, money } = onDisk(file).coach;
  assert.equal(money, 2200);
  assert.deepEqual(log.slice(0, 2).map((x) => [x.at, x.money, !!x.told]), [[0, 500, false], [MIN, 1000, true]], 'what was typed is not the game\'s, and the first after connecting is never written over');
  assert.deepEqual(log.slice(2).map((x) => [(x.at - MIN) / MIN, x.money, x.told]), [[5, 1300, true], [10, 1600, true], [15, 1900, true], [20, 2200, true]], 'one for every five minutes, and the newest is always there');
});
test('an amount that stood for a long time is not lost to the next one', () => {
  const { book } = open({});
  book.coachTold(1000, 0, true);
  book.coachTold(1100, MIN, false);
  book.coachTold(5000, 2 * MIN, false);
  book.coachTold(9000, 50 * MIN, false);
  assert.deepEqual(book.get().coach.log.map((x) => x.money), [1000, 5000, 9000]);
});
test('what the player typed stays in the log, and so does the first amount of every connection', () => {
  const { book } = open({});
  book.coachTold(1000, 0, true);
  book.coachTold(1100, 1000, false);
  book.coachMoney(700, 2000);
  book.coachTold(1200, 3000, false);
  book.coachTold(1300, 4000, false);
  book.coachTold(1300, 5000, true);
  book.coachTold(1400, 6000, false);
  assert.deepEqual(book.get().coach.log.map((x) => [x.money, !!x.told]), [[1000, true], [1100, true], [700, false], [1300, true], [1300, true], [1400, true]]);
});
test('a full log lets go of what the game told first, but not of where this session began', () => {
  const day = 24 * 60 * MIN;
  const filled = (fill) => { const { book } = open({}); book.once(() => fill(book)); const { log } = book.get().coach; return [log.length, ...[0, 1, -1].map((i) => log.at(i).money), log.findLast((x) => x.start)?.money]; };
  assert.deepEqual(filled((book) => {
    book.coachMoney(7, 0);
    for (let evening = 1; evening <= 30; evening++) for (let i = 0; i < 20; i++) book.coachTold(evening * 100 + i, evening * day + i * 10 * MIN, !i);
  }), [500, 7, 601, 3019, 3000], 'the oldest evenings');
  assert.deepEqual(filled((book) => {
    book.coachMoney(7, 0);
    for (let i = 0; i < 600; i++) book.coachTold(100 + i, day + i * 10 * MIN, !i);
  }), [500, 7, 100, 699, 100], 'one that never ends');
  assert.deepEqual(filled((book) => {
    for (let i = 0; i < 499; i++) book.coachMoney(i, i);
    for (let i = 0; i < 3; i++) book.coachTold(1000 + i, day + i * 10 * MIN, !i);
  }), [500, 1, 2, 1002, 1000], 'and the newest is always there');
});
test('the most the player had is remembered when a smaller amount takes its place', () => {
  const { book } = open({});
  book.coachTold(90000, 0, true);
  book.coachTold(1200000, 1000, false);
  book.coachTold(300000, 2000, false);
  book.coachTold(200000, 3000, false);
  const [, last] = book.get().coach.log;
  assert.deepEqual([last.money, last.most], [200000, 1200000]);
  book.coachTold(100000, 10 * MIN, false);
  assert.equal(book.get().coach.log.at(-1).most, undefined, 'that belongs to the time it was true');
});

// --- What the player follows, has and fits ---
const NEWER = {
  follow: { kind: 'way', id: 'w', since: 5, before: { kind: 'path', id: null } }, way: { kind: 'sell', stops: ['id_city:1', { place: 'ARC-L4' }], amounts: { gold: 12 }, run: null, done: [0], since: 5 },
  fitted: { cutlass: { nose: 'laser' } }, rented: ['aurora'], have: ['medpen'], swaps: { rifle: 'other-rifle' }, fabricator: true, watched: { gold: { at: 5, sold: true, made: false } },
  started: { g: 5 }, touched: { g: 6 }, reading: { title: 'New Player Guide', heading: 'Your first hour', piece: 3, at: 7 }, events: { XenoThreat: 8 },
};
const NONE = { follow: null, way: null, fitted: {}, rented: [], have: [], swaps: {}, fabricator: false, watched: {}, started: {}, touched: {}, reading: null, events: {} };
const newer = (book) => Object.fromEntries(Object.keys(NONE).map((k) => [k, book.get()[k]]));
test('a notebook from before the helper kept what is followed and fitted opens as it was', () => {
  const { file, book, beside } = open({ notes: 'hi', goals: [{ id: 'g', title: 'G', steps: [] }] });
  assert.deepEqual([newer(book), book.trouble, beside()], [NONE, null, []]);
  assert.deepEqual(Object.keys(onDisk(file)), ['notes', 'goals'], 'opening writes nothing');
  assert.deepEqual(newer(createBook(fresh())), NONE, 'and so does the first one');
});
test('what is followed, fitted, ticked, watched and read comes back whole', () => {
  const { book, beside } = open(NEWER);
  assert.deepEqual([newer(book), book.trouble, beside()], [NEWER, null, []]);
  const more = { ...NEWER, follow: { ...NEWER.follow, tone: 'x' }, way: { ...NEWER.way, note: 'x' }, watched: { gold: { ...NEWER.watched.gold, price: 5 } } };
  assert.deepEqual(newer(open(more).book), more, 'with what a newer helper added');
});
test('junk in one of these fields is left out, the rest stays, and the file as it was is kept', () => {
  const junk = {
    follow: [5, 'way', {}, { kind: 5, id: 'w' }, []], way: [5, 'x', {}, { kind: 'sell' }, { kind: 'sell', stops: 'x' }, { stops: ['a'] }], fitted: [5, [], 'x'], rented: [{}, 'x', 5], have: ['x', 5], swaps: ['x', []], fabricator: ['yes', 1],
    watched: [[], 5], started: [[], 'x'], touched: [[], 5], reading: [5, 'x', {}, { title: 5 }], events: [[], 'x'],
  };
  for (const [name, all] of Object.entries(junk)) {
    for (const bad of all) {
      const { book, beside } = open({ ...NEWER, [name]: bad });
      assert.deepEqual(newer(book), { ...NEWER, [name]: NONE[name], ...(name === 'way' && { follow: null }) }, `${name} ${JSON.stringify(bad)}`); // a way that is followed goes with its stops
      assert.match(book.trouble, /^Part of your goals, ranks and notes could not be read/);
      assert.equal(beside().length, 1);
    }
  }
  const { book } = open({
    ...NEWER, follow: { kind: 'path', since: '5', before: 'x' }, way: { kind: 'run', stops: ['a', null, 5, ''], amounts: 7, done: ['b', {}, 2] }, fitted: { a: { x: 'p', y: 5 }, b: 5 }, rented: ['a', 5], have: [null, 'b'], swaps: { a: 'b', c: 5 },
    watched: { a: {}, b: 5 }, started: { a: '5', b: 'x' }, touched: { a: 1 }, reading: { title: 'T', piece: 'x' }, events: { E: '9', F: {} },
  });
  assert.deepEqual(newer(book), {
    follow: { kind: 'path', id: null, since: 5, before: null }, way: { kind: 'run', stops: ['a'], amounts: null, run: null, done: ['b', 2], since: null }, fitted: { a: { x: 'p' } }, rented: ['a'], have: ['b'], swaps: { a: 'b' }, fabricator: true,
    watched: { a: { at: null, sold: false, made: false } }, started: { a: 5 }, touched: { a: 1 }, reading: { title: 'T', heading: null, piece: 0, at: null }, events: { E: 9 },
  }, 'of a field with only a part that makes no sense, the rest stays, and a time nobody can read is not the year 1970');
});
test('a way or a run without a place to go to cannot be followed, and what waited is followed in its place', () => {
  const way = (kind, more) => ({ kind, stops: [{ place: 'Lorville, Hurston', system: 'Stanton' }], amounts: null, run: null, done: [], since: 5, ...more });
  const waits = { kind: 'way', id: 'w', since: 3, way: way('way') };
  for (const kind of ['way', 'run']) {
    for (const bad of [undefined, null, {}, [], true, { kind }, way(5), way(kind, { stops: 5 }), way(kind, { stops: [] }), way(kind, { stops: [{ place: 5 }, { system: 'Stanton' }] })]) {
      const said = `${kind} ${JSON.stringify(bad)}`;
      const alone = open({ follow: { kind, id: 'r', since: 5, before: null }, way: bad });
      assert.deepEqual([alone.book.get().follow, alone.beside().length], [null, 1], said);
      assert.match(alone.book.trouble, /^Part of your goals, ranks and notes could not be read/);
      const { book } = open({ follow: { kind, id: 'r', since: 5, before: waits }, way: bad });
      assert.deepEqual([book.get().follow, book.get().way], [{ kind: 'way', id: 'w', since: 3, before: null }, waits.way], said);
      const under = open({ follow: { kind: 'earn', id: 'g', since: 5, before: { ...waits, kind, way: bad } } });
      assert.deepEqual([under.book.get().follow, under.beside().length], [{ kind: 'earn', id: 'g', since: 5, before: null }, 1], `${said}, while something else is followed`);
    }
  }
  const { book, beside } = open({ follow: { kind: 'job', id: 'm', since: 5, before: { kind: 'earn', id: 'g', since: 4, way: null } }, way: way('job', { stops: [] }) });
  assert.deepEqual([book.get().follow.kind, book.get().follow.before.kind, beside()], ['job', 'earn', []], 'a job and a way to earn need none');
});
test('what a stop says is text, what it counts is never below nothing, and what can not be read of it is left out', () => {
  const from = { place: 'Area 18, ArcCorp', system: 'Stanton', around: false, placeId: 'id_city:1', short: 'Area 18' };
  const stop = { place: 'Lorville, Hurston', system: 'Stanton', fetch: false, buy: { id: 'gold', count: 20 }, load: [{ id: 'gold', count: 5, place: 'Orison', system: 'Stanton', stash: 's1', at: 5 }], sell: [{ id: 'gold', count: 5 }], pay: 900, top: 950, refine: { key: 'gold', scu: 3, method: 'Cormack' }, job: 'm1', how: 'ship', from };
  const book = (stops, amounts = { gold: 20 }) => open({ follow: { kind: 'way', id: 'w', since: 5, before: null }, way: { kind: 'way', stops, amounts, run: null, done: ['x'], since: 5 } }).book;
  const same = book([stop]);
  assert.deepEqual([same.get().way.stops, same.get().way.amounts, same.trouble], [[stop], { gold: 20 }, null], 'as the helper writes it, it comes back whole');
  const bad = book([{ ...stop, system: [{}], placeId: 5, from: { ...from, system: [{}] }, buy: { id: 'gold', count: -5 }, load: [{ ...stop.load[0], at: 'x' }, 5], pay: -900, top: 'x', how: {} }, { place: ['x'] }], { gold: -20, iron: 5, tin: 'x' });
  const [one, ...rest] = bad.get().way.stops;
  assert.deepEqual([one.system, one.placeId, one.from, one.buy, one.load, one.pay, one.top, one.how, rest], [null, null, { ...from, system: null }, { id: 'gold', count: null }, [{ ...stop.load[0], at: null }], null, null, null, []]);
  assert.deepEqual([bad.get().way.amounts, !!bad.trouble], [{ iron: 5 }, true]);
  assert.equal(book([{ ...stop, from: { system: 'Stanton' } }]).get().way.stops[0].from, null, 'from nowhere');
});
test('a time that cannot be is not known, and an amount is never below nothing', () => {
  const now = () => 1798000000000;
  const at = now() - 5000;
  const hangar = (value) => { const { book } = open({ hangar: value }, fresh(), { now }); return [book.get().hangar, !!book.trouble]; };
  for (const fine of [at, now() + 3600000, 77]) assert.deepEqual(hangar(fine), [fine, false]);
  for (const wrong of [1e25, 1e300, -1e300, 0, -5, 1.5, now() + 2 * 86400000]) assert.deepEqual(hangar(wrong), [null, true], `${wrong}`);
  const { book } = open({
    timers: [{ text: 'gone', until: 1e300 }, { text: 'never', until: -5 }, { text: 'soon', until: at }], reads: [{ at: 1e300, lines: [], was: {} }, { at: `${at}`, lines: [], was: {} }], stash: [{ what: 'Pens', place: 'Lorville', amount: -3, at: 'x' }], repAt: { a: -1, b: at }, did: { m1: true, m2: 'x', m3: at, m4: false, m5: 0 }, watched: { a: { at: {}, sold: true } },
    goals: [{ title: 'G', addedAt: 'x', steps: [{ text: 'Save', need: -5, have: -2 }] }], reading: { title: 'T', piece: -4, at: 1e300 }, told: { scu: -46, money: at, ship: -1 }, follow: { kind: 'earn', id: 'g', since: {} }, started: { worm: 0, asd: -5 }, coach: { money: -900 },
  }, fresh(), { now });
  const { timers, reads, stash, repAt, did, watched, goals: [g], reading, told, follow, started, coach } = book.get();
  assert.deepEqual([reads.map((r) => r.at), g.addedAt], [[at], null]);
  assert.deepEqual([timers.map((t) => t.text), stash.map((s) => [s.amount, s.at]), repAt, did], [['soon'], [[1, null]], { b: at }, { m1: null, m2: null, m3: at, m5: null }], 'what was done stays done, whenever that was');
  assert.deepEqual([watched.a.at, g.steps[0].need, g.steps[0].have, reading.piece, reading.at, told, follow.since, started, coach.money], [null, null, 0, 0, null, { money: at }, null, { worm: 0 }, null], 'a goal at 0 was put back');
});
test('what is no id and what is no number changes nothing, so the next start finds nothing to leave out', () => {
  const { file, book, beside } = open({ ticks: { worm: ['data'] }, crime: 2, rep: { a: 300 }, goals: [{ id: 'g', title: 'G', steps: [{ id: 's', text: 'Save', need: 10, have: 4 }] }] });
  const was = structuredClone(book.get());
  for (const id of [undefined, null, 0, 5, '', {}, [], NaN, true, '__proto__', 'constructor']) {
    book.tick('worm', id, true); book.tick(id, 'data', true); book.setOwned(id, true); book.pin(id, true, { sold: true }); book.setRep(id, 5); book.seeRep(id, 5); book.setDid([id], true); book.setHave(id, true); book.setRented(id, true); book.setEvent(id, 5);
    book.setSwap(id, 'x'); book.setSwap('x', id ?? 5); book.setFitted(id, ['s'], 'p'); book.setFitted('ship', [id], 'p'); book.setFitted('ship', ['s'], id ?? 5); book.setStarted(id, 5); book.touch(id, 5); book.coachStep(id, 'done', null); book.coachReached([id], 5);
  }
  for (const n of ['', ' ', 'abc', NaN, Infinity, {}, [], true]) { book.setCrime(n); book.setRep('a', n); book.count('g', 's', n); }
  assert.deepEqual(book.get(), was);
  book.setCrime('3'); book.setRep('a', '450'); book.count('g', 's', '7'); book.setSwap('x', 'y'); book.setSwap('x', null);
  assert.deepEqual([book.get().crime, book.get().rep.a, book.get().goals[0].steps[0].have, book.get().swaps], [3, 450, 7, {}], 'a number may come as text, as fields give it');
  book.setCrime(null);
  assert.equal(book.get().crime, null, 'nothing at all is "not known"');
  book.setNotes({}); book.setNotes('hi'); book.setNotes(['x']);
  assert.equal(book.get().notes, 'hi');
  assert.deepEqual([createBook(file).trouble, beside()], [null, []]);
});
test('a goal takes what steps there are, whatever else stands in the list', () => {
  const { book } = open({});
  for (const steps of [null, undefined, 5, 'x', [], [null], [5], [{}], [{ text: {} }]]) assert.deepEqual(book.addGoal({ title: 'T', steps }).steps, [], JSON.stringify(steps));
  const [s] = book.addGoal({ title: 'T', from: 'x', steps: [null, { text: 'Save', need: '5', unit: {}, tips: [5, 'a tip'], rank: 7 }] }).steps;
  assert.deepEqual([s.text, s.need, s.unit, s.tips, s.rank, book.get().goals[0].from], ['Save', 5, '', ['a tip'], undefined, null]);
  for (const title of [undefined, null, '', ' ', {}, []]) assert.throws(() => book.addGoal({ title }), /Give the goal a name first/);
});
test('what is followed and what is in hand are noted and taken back', () => {
  const { file, book } = open({});
  book.setFollow({ kind: 'earn', id: 'g', since: 5 });
  book.setWay({ kind: 'sell', stops: ['a', 'b'], since: 5 });
  assert.deepEqual([onDisk(file).follow, onDisk(file).way], [{ kind: 'earn', id: 'g', since: 5, before: null }, { kind: 'sell', stops: ['a', 'b'], amounts: null, run: null, done: [], since: 5 }]);
  book.setFollow({ kind: 'job', id: 'm', since: 6, before: { kind: 'earn', id: 'g' } });
  book.setWay({ ...book.get().way, done: [0] });
  assert.deepEqual([onDisk(file).follow.before, onDisk(file).way.done], [{ kind: 'earn', id: 'g' }, [0]]);
  book.setFollow(null);
  assert.equal(book.setWay(null), book.get(), 'every one answers with the notebook');
  assert.deepEqual([onDisk(file).follow, onDisk(file).way], [null, null]);
});
test('parts in the slots of a ship are kept slot by slot, and a ship with none is not kept', () => {
  const { file, book } = open({});
  book.setFitted('cutlass', ['left', 'right'], 'laser');
  book.setFitted('cutlass', 'nose', 'cannon');
  assert.deepEqual(onDisk(file).fitted, { cutlass: { left: 'laser', right: 'laser', nose: 'cannon' } });
  book.setFitted('cutlass', ['left', 'nose'], null);
  book.setFitted('other', ['left'], null);
  assert.deepEqual(onDisk(file).fitted, { cutlass: { right: 'laser' } });
  book.setFitted('cutlass', ['right'], null);
  assert.deepEqual(onDisk(file).fitted, {});
});
test('ticks for rented ships, packed things, swaps, the fabricator and events go on and off', () => {
  const { file, book } = open({});
  for (const [name, on, off] of [['rented', () => book.setRented('a', true), () => book.setRented('a', false)], ['have', () => book.setHave('a', true), () => book.setHave('a', false)]]) {
    on(); on();
    assert.deepEqual(onDisk(file)[name], ['a'], 'once');
    off();
    assert.deepEqual(onDisk(file)[name], []);
  }
  book.setSwap('a', 'b'); book.setSwap('c', 'd'); book.setSwap('a', null);
  book.setFabricator(true);
  book.setEvent('XenoThreat', 5); book.setEvent('Luminalia', 6); book.setEvent('XenoThreat', null);
  assert.deepEqual([onDisk(file).swaps, onDisk(file).fabricator, onDisk(file).events], [{ c: 'd' }, true, { Luminalia: 6 }]);
  book.setReading({ title: 'T', heading: 'H', piece: 2, at: 5 });
  assert.deepEqual(onDisk(file).reading, { title: 'T', heading: 'H', piece: 2, at: 5 });
  book.setReading(null);
  assert.equal(onDisk(file).reading, null);
});
test('what was known about a watched thing goes with it', () => {
  const { file, book } = open({ pins: ['old'] });
  book.pin('a', true, { at: 5, sold: false, made: true });
  book.pin('b', true);
  assert.deepEqual([onDisk(file).pins, onDisk(file).watched], [['old', 'a', 'b'], { a: { at: 5, sold: false, made: true } }]);
  book.pin('a', false);
  assert.deepEqual([onDisk(file).pins, onDisk(file).watched], [['old', 'b'], {}]);
});
test('a goal knows when it was begun and when something last happened in it', () => {
  let now = 100;
  const file = fresh();
  const book = createBook(file, { now: () => now++ });
  const g = book.addGoal({ title: 'G', steps: [{ text: 'one' }, { text: 'two', need: 3 }] });
  assert.deepEqual([g.addedAt, book.get().touched[g.id]], [100, 100]);
  const moved = (what) => { const before = book.get().touched[g.id]; what(); return book.get().touched[g.id] > before; };
  const [one, two] = g.steps;
  assert.deepEqual([moved(() => book.check(g.id, one.id, true)), moved(() => book.count(g.id, two.id, 2)), moved(() => book.addStep(g.id, 'three')), moved(() => book.removeStep(g.id, two.id))], [true, true, true, true]);
  book.tick('built-in', 's1', true);
  assert.ok(book.get().touched['built-in'] > 100, 'the built-in ones too');
  book.setStarted(g.id, 500);
  assert.deepEqual([onDisk(file).started, onDisk(file).touched[g.id]], [{ [g.id]: 500 }, 500]);
  book.touch(g.id, 600);
  assert.equal(onDisk(file).touched[g.id], 600);
  book.setStarted(g.id, null);
  assert.deepEqual(onDisk(file).started, {});
  book.setStarted(g.id, 700);
  book.removeGoal(g.id);
  assert.deepEqual([onDisk(file).started, Object.keys(onDisk(file).touched)], [{}, ['built-in']], 'nothing is left of one that is gone');
});
test('nothing of the player goes by a name that every object has, and the last step of the guide has a time or none', () => {
  const at = 1798000000000;
  const { book } = open({
    goals: [{ id: 'constructor', title: 'G', steps: [{ id: '__proto__', text: 'Save' }] }], timers: [{ id: 'toString', text: 'soon', until: at + 5000 }], stash: [{ id: 'valueOf', what: 'Pens', place: 'Lorville' }],
    coach: { last: { id: 'shop', what: 'done', at: 1e300, others: [5, 'bed'], from: 7 } },
  }, fresh(), { now: () => at });
  const { goals: [g], timers: [t], stash: [s], coach } = book.get();
  for (const { id } of [g, g.steps[0], t, s]) assert.ok(id && !(id in {}), id);
  assert.deepEqual(coach.last, { id: 'shop', what: 'done', at: null, others: ['bed'], from: null });
  assert.equal(open({}).book.get().coach.last, null);
});
test('a split and the marked places are read back clean: what makes no sense goes, the rest stays', () => {
  const at = 1798000000000; const kai = { name: 'Kai', paid: 5, share: 1 };
  const { book } = open({
    split: { came: 900, holder: 'nobody', cut: 'x', people: [kai, 7, { name: 'kai' }, { name: '  ' }, { name: 'Rhea', paid: -3, share: 'a' }] },
    splits: [{ id: 's1', at, came: 900, holder: 'Kai', cut: null, people: [kai, { name: 'Rhea', paid: 0, share: 1 }] }, { id: 's2' }, null],
    danger: [{ id: 'd1', at, place: 'Rustville, Pyro I', system: 'Pyro', how: 'eaten', words: 5 }, { id: 'd2', at }, 'x'],
  }, fresh(), { now: () => at });
  const { split, splits, danger } = book.get();
  assert.deepEqual(split.people.map((p) => p.name), ['Kai', 'Rhea']); assert.equal(split.people[1].paid, 0); assert.equal(split.cut, null); assert.ok(split.people.some((p) => p.name === split.holder));
  assert.deepEqual(splits.map((x) => x.id), ['s1']); assert.deepEqual(danger.map((x) => [x.id, x.how, x.words, x.keep]), [['d1', 'attacked', '', false]]);
  assert.deepEqual([open({}).book.get().split, open({}).book.get().splits, open({ danger: 'x' }).book.get().danger], [null, [], []]);
});
