const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createSettings, DEFAULTS } = require('../src/settings');
const temp = require('./temp.cjs');
const file = () => path.join(temp(), 'settings.json');

test('starts with the defaults and remembers changes', () => {
  const f = file();
  const s = createSettings(f);
  assert.deepEqual(s.get(), DEFAULTS);
  s.set({ hover: false, scu: 696, keys: { scan: 'F9' } });
  const again = createSettings(f).get();
  assert.equal(again.hover, false);
  assert.equal(again.scu, 696);
  assert.deepEqual(again.keys, { ...DEFAULTS.keys, scan: 'F9' });
});
test('the list of things to sell is kept, unless something wrote a book into it', () => {
  const f = file();
  const s = createSettings(f);
  s.set({ selling: 'commodity|gold:12.5' });
  assert.equal(createSettings(f).get().selling, 'commodity|gold:12.5');
  for (const bad of [null, 7, ['gold'], 'x'.repeat(20001)]) s.set({ selling: bad });
  assert.equal(s.get().selling, 'commodity|gold:12.5');
});
test('unknown names and wrong kinds of value are ignored', () => {
  const s = createSettings(file());
  s.set({ hover: 'yes', scu: NaN, budget: -5, nonsense: 1, keys: { scan: 7, extra: 'x' } });
  assert.deepEqual(s.get(), DEFAULTS);
});
test('a damaged file falls back to the defaults, but nothing looks at the screen before the player turns it on', () => {
  for (const text of ['{oops', '', '\0\0\0', 'null', '5', '"x"', '[1]', '{"hover":"yes"}']) {
    const f = file();
    fs.writeFileSync(f, text);
    const s = createSettings(f);
    assert.deepEqual(s.get(), { ...DEFAULTS, hover: false }, text);
    s.set({ hover: true });
    assert.equal(createSettings(f).get().hover, true);
  }
});
test('a file from an older or a newer helper is taken over as far as it goes', () => {
  const f = file();
  fs.writeFileSync(f, `\uFEFF${JSON.stringify({ hover: true, scu: 96, keys: { scan: 'F9', dance: 'F10' }, stripCorner: 'middle', later: { a: 1 } })}`);
  assert.deepEqual(createSettings(f).get(), { ...DEFAULTS, hover: true, scu: 96, keys: { ...DEFAULTS.keys, scan: 'F9' } });
});
test('a disk that is full does not keep a setting from working', (t) => {
  const f = file();
  const s = createSettings(f);
  s.set({ scu: 96 });
  const said = [];
  t.mock.method(console, 'error', (...x) => said.push(x.join(' ')));
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); });
  assert.equal(s.set({ hover: false }).hover, false, 'the key that turns the looking off has to work');
  assert.deepEqual([s.get().hover, said.length], [false, 1]);
  t.mock.restoreAll();
  assert.equal(createSettings(f).get().scu, 96, 'the file as it was is still there');
});
test('what could not be saved gets one more try when the helper closes', (t) => {
  const f = file();
  const s = createSettings(f);
  const full = () => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); };
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'writeFileSync', full);
  s.set({ scu: 96 });
  assert.doesNotThrow(() => s.keep(), 'there may still be no room');
  t.mock.restoreAll();
  s.keep();
  assert.equal(createSettings(f).get().scu, 96);
  const saves = t.mock.method(fs, 'writeFileSync', full);
  s.keep();
  assert.equal(saves.mock.callCount(), 0, 'and what is saved already is left alone');
});
test('why the settings cannot be saved stands in one plain sentence, and the question tries it once more', (t) => {
  t.mock.method(console, 'error', () => {});
  const f = file();
  const s = createSettings(f);
  assert.equal(s.stuck(), null);
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); });
  s.set({ scu: 96 });
  assert.equal(s.stuck(), 'The disk is full.');
  t.mock.restoreAll();
  assert.equal(s.stuck(), null);
  assert.equal(createSettings(f).get().scu, 96);
});
test('a file that another program holds is not written over with the defaults', (t) => {
  const f = file();
  createSettings(f).set({ scu: 96 });
  const read = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (name, ...a) => { if (name === f) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' }); return read(name, ...a); });
  t.mock.method(console, 'error', () => {});
  const s = createSettings(f);
  assert.deepEqual([s.get().scu, s.get().hover], [DEFAULTS.scu, false]);
  assert.deepEqual([s.shut, s.stuck()], [true, `The file ${path.basename(f)} is write-protected, or open in another program.`]);
  s.set({ budget: 5 });
  t.mock.restoreAll();
  s.keep();
  assert.ok(s.stuck());
  assert.equal(createSettings(f).get().scu, 96);
});
test('the panel over the game has three looks, and starts out with the slim one', () => {
  const f = file();
  const s = createSettings(f);
  assert.equal(s.get().look, 'slim');
  for (const good of ['price', 'drawing', 'slim', 'drawing']) assert.equal(s.set({ look: good }).look, good);
  for (const bad of ['', 'neon', 'Slim', 'toString', '../price', null, 1, true, ['slim'], {}]) assert.equal(s.set({ look: bad }).look, 'drawing', String(bad));
  assert.equal(createSettings(f).get().look, 'drawing');
});
test('the ore one refined last and the load one sold last are kept as they were put in, and nothing else is', () => {
  const f = file();
  const s = createSettings(f);
  const both = (x) => { const { refining, stripped } = x.get(); return [refining, stripped]; };
  assert.deepEqual(both(s), [null, null]);
  s.set({ refining: { key: 'gold', scu: 32, dance: 1 }, stripped: { 'commodity|recycled material composite': 16, 'commodity|scrap': 0 } });
  const kept = [{ key: 'gold', scu: 32 }, { 'commodity|recycled material composite': 16, 'commodity|scrap': 0 }];
  assert.deepEqual(both(createSettings(f)), kept);
  for (const bad of [5, 'gold', [], {}, { key: '', scu: 5 }, { key: 7, scu: 5 }, { scu: 5 }, { key: 'gold', scu: 0 }, { key: 'gold', scu: -1 }, { key: 'gold', scu: '32' }, { key: 'gold', scu: NaN }, undefined]) s.set({ refining: bad });
  for (const bad of [5, 'scrap', [16], { a: '16' }, { a: -1 }, { a: null }, { a: { b: 1 } }, Object.fromEntries(Array.from({ length: 101 }, (_, i) => [i, 1])), undefined]) s.set({ stripped: bad });
  assert.deepEqual(both(s), kept);
  assert.deepEqual(both({ get: () => s.set({ refining: { key: 'ice' }, stripped: {} }) }), [{ key: 'ice', scu: null }, {}], 'nobody typed an amount, and everything was taken out again');
  assert.deepEqual(both({ get: () => s.set({ refining: null, stripped: null }) }), [null, null]);
});
test('the filters of the page Jobs are there again after a restart, each only as what it should be', () => {
  const f = file();
  const s = createSettings(f);
  const set = (jobs) => s.set({ jobs }).jobs;
  const all = { type: 'Hauling', minutes: 30, system: 'Pyro', solo: true, blueprintsOnly: true, events: true, at: 'guild', show: 'new', by: 'rep', table: true };
  assert.deepEqual([s.get().jobs, set({ ...all, q: 'box', dance: 1 }), createSettings(f).get().jobs], [{}, all, all], 'a word one searched for is not kept');
  for (const bad of [null, undefined, 5, 'Hauling', true, ['Hauling']]) assert.deepEqual(set(bad), all, 'that is no list of filters');
  assert.deepEqual(set({ type: 5, minutes: '30', system: '', solo: 'yes', blueprintsOnly: false, events: 0, at: null, show: ['new'], by: 'x'.repeat(101), table: false }), {});
  assert.deepEqual([NaN, Infinity, -15, 0].map((minutes) => set({ minutes, by: 'pay' })), Array(4).fill({ by: 'pay' }));
  assert.deepEqual(set({}), {}, '"Clear all"');
});
test('two settings that had another name come along from the file of an older helper', () => {
  const from = (saved) => { const f = file(); fs.writeFileSync(f, JSON.stringify(saved)); const { legalOnly, hoverFollow, letters, at } = createSettings(f).get(); return [legalOnly, hoverFollow, letters, at]; };
  assert.deepEqual(from({ illegal: true, follow: true, letters: 1.1, at: 5 }), [false, true, 0, null]);
  assert.deepEqual(from({ illegal: false, follow: false }), [true, false, 0, null]);
  assert.deepEqual(from({ illegal: 'yes', follow: 1 }), [true, false, 0, null], 'junk is no answer');
  assert.deepEqual(from({ illegal: true, legalOnly: true, follow: true, hoverFollow: false }), [true, false, 0, null], 'what stands there under the new name counts');
  const f = file();
  fs.writeFileSync(f, '{"illegal":true}');
  createSettings(f).set({ legalOnly: true });
  assert.equal(createSettings(f).get().legalOnly, true, 'and only once: the old name is gone with the first change');
  assert.ok(!('illegal' in JSON.parse(fs.readFileSync(f, 'utf8'))));
});
test('the place where the player is, is kept whole or not at all', () => {
  const f = file();
  const s = createSettings(f);
  const at = { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: 5 };
  s.set({ at });
  assert.deepEqual(createSettings(f).get().at, at);
  for (const bad of ['Area 18', 5, [], {}, true, { ...at, place: '' }, { ...at, name: null }, { ...at, system: 3 }, { ...at, by: 'me' }, { ...at, seen: '5' }, { ...at, seen: NaN }]) assert.deepEqual(s.set({ at: bad }).at, at, JSON.stringify(bad));
  assert.deepEqual(s.set({ at: { ...at, by: 'game', more: { deep: 1 } } }).at, { ...at, by: 'game' }, 'and nothing beside it');
  assert.equal(s.set({ at: null }).at, null, 'it can be taken back');
});
test('what has only a few answers takes no other', () => {
  const s = createSettings(file());
  const takes = {
    letters: [[1, 1.25, 1.5, 0], [1.1, 2, -1, '1', null, true]], backgroundDark: [[75, 92, 85], [0, 80, '75', null]], runsFrom: [['here', 'any', ''], ['Here', 'there', null, 0]],
    panelLetters: [['small', 'large', 'normal'], ['', 'huge', null, 1]], panelCorner: [['top-left', 'top-right', 'bottom-left', 'bottom-right', ''], ['middle', null, 0]],
  };
  for (const [name, [good, bad]] of Object.entries(takes)) {
    for (const v of good) assert.equal(s.set({ [name]: v })[name], v, `${name} ${v}`);
    for (const v of bad) assert.equal(s.set({ [name]: v })[name], good.at(-1), `${name} ${v}`);
    assert.equal(DEFAULTS[name], good.at(-1));
  }
});
test('the picture behind the window is the name of a file, never the way to one', () => {
  const s = createSettings(file());
  assert.equal(s.set({ background: 'background-5.jpg' }).background, 'background-5.jpg');
  for (const bad of ['../key.jpg', 'C:/x.jpg', 'a\\b.jpg', '..', 'game.key/', 7, null]) assert.equal(s.set({ background: bad }).background, 'background-5.jpg', String(bad));
  assert.equal(s.set({ background: '' }).background, '');
});
test('the very first start is known as such, and only that one', () => {
  const f = file();
  const s = createSettings(f);
  assert.equal(s.fresh, true);
  s.set({ scu: 96 });
  assert.deepEqual([s.fresh, createSettings(f).fresh], [true, false]);
  const damaged = file();
  fs.writeFileSync(damaged, '{oops');
  assert.equal(createSettings(damaged).fresh, false, 'somebody has been here');
});
test('callers cannot change the settings by accident', () => {
  const s = createSettings(file());
  s.get().keys.scan = 'F1';
  assert.equal(s.get().keys.scan, DEFAULTS.keys.scan);
  const one = s.get();
  assert.equal(s.get(), one, 'one page asks thousands of times, and nothing is copied for it');
  const at = { place: 'Lorville, Hurston', name: 'Lorville', system: 'Stanton', by: 'you', seen: 5 };
  const two = s.set({ budget: 700, at });
  at.place = 'x';
  assert.deepEqual([one.budget, two.budget, two.at.place, s.get() === two], [DEFAULTS.budget, 700, 'Lorville, Hurston', true], 'what somebody holds stays as it was');
});

// --- The line to the game ---
test('the line to the game is off until the player switches it on, whatever the file says', () => {
  const { game, gameJob, gameNotes, gameAsked, gamePort } = DEFAULTS;
  assert.deepEqual({ game, gameJob, gameNotes, gameAsked, gamePort }, { game: false, gameJob: true, gameNotes: true, gameAsked: false, gamePort: 2942 });
  for (const text of ['{oops', '', 'null', '{"game":"yes"}', '{"game":1}', '{"hover":true}']) {
    const f = file();
    fs.writeFileSync(f, text);
    assert.equal(createSettings(f).get().game, false, text);
  }
  const f = file();
  createSettings(f).set({ game: true, gameJob: false, gameNotes: false, gameAsked: true });
  const again = createSettings(f).get();
  assert.deepEqual([again.game, again.gameJob, again.gameNotes, again.gameAsked], [true, false, false, true]);
});
test('the port is a whole number that a program may listen on', () => {
  const s = createSettings(file());
  for (const good of [1024, 65535, 2943]) assert.equal(s.set({ gamePort: good }).gamePort, good);
  for (const bad of [1023, 65536, 0, -1, 2942.5, NaN, Infinity, '2942', null, true]) assert.equal(s.set({ gamePort: bad }).gamePort, 2943, String(bad));
});
test('there is no room for a passphrase in the settings', () => {
  const f = file();
  const s = createSettings(f);
  for (const name of ['gameKey', 'key', 'passphrase']) s.set({ [name]: 'made-up' });
  assert.deepEqual(s.get(), DEFAULTS);
  assert.ok(!fs.readFileSync(f, 'utf8').includes('made-up'));
});
test('where the card was put by hand is kept, until a corner is picked again', () => {
  const f = file(); const s = createSettings(f); assert.equal(s.get().stripAt, null);
  s.set({ stripAt: { x: 0.25, y: 1, more: 'no' } }); assert.deepEqual(createSettings(f).get().stripAt, { x: 0.25, y: 1 });
  for (const wrong of [{ x: 2, y: 0 }, { x: 0.5 }, 'left', [0, 0], { x: NaN, y: 0 }]) assert.deepEqual(s.set({ stripAt: wrong }).stripAt, { x: 0.25, y: 1 });
  assert.equal(s.set({ speak: true }).stripAt.x, 0.25); assert.equal(s.set({ stripCorner: 'middle' }).stripAt.x, 0.25); assert.equal(s.set({ stripCorner: 'top-left' }).stripAt, null);
});
