const test = require('node:test');
const assert = require('node:assert/strict');
const { buildCatalog } = require('../src/data/catalog');
const { search, searchNames, nearest, withoutOne, findKeys, findCrimes, question, wordsIn } = require('../src/data/search');
const { closeTo, norm } = require('../src/data/text');
const { raw, NOW } = require('./fixture.cjs');
const c = buildCatalog(raw(), NOW);
const names = (q, o) => search(c, q, o).map((e) => e.name);

test('a plain number finds the roman numeral', () => {
  assert.equal(names('omnisky 3')[0], 'Omnisky III Cannon');
  assert.equal(names('omnisky vi')[0], 'Omnisky VI Cannon');
});
test('exact beats prefix, and gear and cargo both show', () => {
  assert.deepEqual(names('aluminum'), ['Aluminum', 'Aluminum Multi-Tool']);
});
test('words in any order, partly typed', () => {
  assert.ok(names('cann omni').includes('Omnisky III Cannon'));
});
test('kind filter', () => {
  assert.deepEqual(names('aluminum', { kind: 'item' }), ['Aluminum Multi-Tool']);
});
test('category, size and maker are searchable', () => {
  assert.deepEqual(names('guns size 1'), ['Omnisky III Cannon']);
  assert.ok(names('amon').includes('Omnisky III Cannon'));
});
test('empty and odd input give nothing', () => {
  assert.deepEqual(names(''), []);
  assert.deepEqual(names('***'), []);
  assert.deepEqual(names('zzzzqq'), []);
});
test('a weapon comes before its ammunition, even when only the ammunition has a price', () => {
  const r = raw();
  r.cstoneIndex.push({ id: 'k2', name: 'Model-K2 Rifle', Sold: 0 }, { id: 'k2b', name: 'Model-K2 Rifle Battery (40 Cap)', Sold: 1 });
  const found = (q) => search(buildCatalog(r, NOW), q).map((e) => e.name);
  assert.deepEqual(found('model-k2'), ['Model-K2 Rifle', 'Model-K2 Rifle Battery (40 Cap)']);
  assert.equal(found('k2 battery')[0], 'Model-K2 Rifle Battery (40 Cap)');
});
test('a ship is found by its long name as well', () => {
  assert.deepEqual(names('aegis gladius'), ['Gladius']);
  assert.equal(search(c, 'gladius', { kind: 'ship' })[0].name, 'Gladius');
});
test('a missing or an extra space does not matter', () => {
  const r = raw();
  r.cstoneIndex.push({ id: 'p4', name: 'P4-AR Rifle', Sold: 1 }, { id: 'med', name: 'MedPen (Hemozal)', Sold: 1 }, { id: 'tool', name: 'Pyro RYT Multi-Tool', Sold: 1 });
  const found = (q) => search(buildCatalog(r, NOW), q).map((e) => e.name);
  assert.deepEqual(found('p4ar'), ['P4-AR Rifle']);
  assert.deepEqual(found('med pen'), ['MedPen (Hemozal)']);
  assert.deepEqual(found('ryt multitool'), ['Pyro RYT Multi-Tool']);
});
test('a typo finds the name that comes closest, and only when nothing fits as typed', () => {
  const near = (q, o) => nearest(c, q, o).map((e) => e.name);
  assert.equal(near('agricum')[0], 'Agricium');
  assert.equal(near('omnisky canon')[0], 'Omnisky III Cannon');
  assert.deepEqual([near('gladus'), near('galdius')], [['Gladius'], ['Gladius']]);
  assert.deepEqual(near('gladius lght'), [], 'only names count, not what a thing is');
  assert.deepEqual(near('zzzzqq'), []);
  assert.deepEqual(near('agricum', { kind: 'ship' }), []);
});
test('letters left out of a word are forgiven too', () => {
  const r = raw();
  r.uexVehicles.push({ id: 30, name: 'Cutlass Black', name_full: 'Drake Cutlass Black', uuid: null, scu: 46 }, { id: 31, name: 'Cutlass Blue', name_full: 'Drake Cutlass Blue', uuid: null, scu: 12 });
  assert.deepEqual(nearest(buildCatalog(r, NOW), 'cutlass blk').map((e) => e.name), ['Cutlass Black']);
});
test('parts of one series go by their size', () => {
  const r = raw();
  const gun = (name, size) => ({ uuid: name, name, type: 'WeaponGun', size, requiredTags: [], metrics: [] });
  r.wikiComponents.push(gun('Omnisky IX Cannon', 3), gun('Omnisky XII Cannon', 4));
  for (const x of r.uexItemPrices) if (/Omnisky/.test(x.item_name)) x.price_buy = 0, x.price_sell = 0;
  r.cstoneIndex = [];
  assert.deepEqual(search(buildCatalog(r, NOW), 'omnisky').map((e) => e.name), ['Omnisky III Cannon', 'Omnisky VI Cannon', 'Omnisky IX Cannon', 'Omnisky XII Cannon']);
});
test('what players call a thing finds it, next to what really has that name', () => {
  const r = raw();
  const ship = (id, name, scu) => ({ id, name, name_full: name, uuid: null, scu });
  r.uexVehicles.push(ship(30, 'Cutlass Black', 46), ship(31, 'Constellation Taurus', 174), ship(32, 'Mercury Star Runner', 114));
  r.cstoneIndex.push({ id: 'k', name: 'Kutty Jacket', Sold: 1 }, { id: 'a', name: 'Arden-SL ArmsR ayari', Sold: 1 }, { id: 'p', name: 'P4-AR Rifle', Sold: 1 }, { id: 'pm', name: 'P4-AR Magazine (40 Cap)', Sold: 1 }, { id: 'c', name: 'Captor QD', Sold: 1 }, { id: 'am', name: 'H4 Ammo Carrier', Sold: 1 });
  const found = (q) => search(buildCatalog(r, NOW), q).map((e) => e.name);
  assert.deepEqual([found('cutty')[0], found('cutty black')[0], found('connie')[0], found('msr')[0]], ['Cutlass Black', 'Cutlass Black', 'Constellation Taurus', 'Mercury Star Runner']);
  assert.deepEqual(found('p4 ammo'), ['P4-AR Magazine (40 Cap)']);
  assert.deepEqual([found('ammo'), found('qd')], [['H4 Ammo Carrier'], ['Captor QD']]);
});
test('a ship comes before its paint, its model and whatever else starts with its name', () => {
  const r = raw();
  r.uexVehicles.push({ id: 30, name: 'F7C Hornet Mk II', name_full: 'Anvil F7C Hornet Mk II', uuid: null, scu: 2 }, { id: 31, name: 'Avenger Titan', name_full: 'Aegis Avenger Titan', uuid: null, scu: 8 });
  for (const [i, name] of ['Hornet Icebound Livery', 'Hornet Model "Gold"', 'Hornet of the Starman Statue', 'Kopion Horn', 'Titanium', 'Sol Detox Smoothie', 'DetoxPen (Resurgera)'].entries()) r.cstoneIndex.push({ id: `x${i}`, name, Sold: 1 });
  const found = (q) => search(buildCatalog(r, NOW), q).map((e) => e.name);
  assert.equal(found('hornet')[0], 'F7C Hornet Mk II');
  assert.deepEqual(found('detox'), ['DetoxPen (Resurgera)', 'Sol Detox Smoothie'], 'but not before a name that starts with it');
  assert.deepEqual(found('titan'), ['Avenger Titan', 'Titanium']);
  assert.equal(found('hornet livery')[0], 'Hornet Icebound Livery');
});
test('a size that was typed is the size of the thing, not a number in its name', () => {
  assert.deepEqual(names('size 3 gun'), []);
  assert.deepEqual(names('size 1 gun'), ['Omnisky III Cannon']);
});
test('where the words fit nothing together, what fits without one of them', () => {
  assert.deepEqual(withoutOne(c, 'gladius laser').map((e) => e.name), ['Gladius']);
  assert.deepEqual([withoutOne(c, 'zzzzqq'), withoutOne(c, 'zzzz qqqq')], [[], []]);
});
test('leaving a word out finds the same in one look at the list as word after word', () => {
  const entry = (name, more = '') => ({ name, kind: 'item', key: norm(name), hay: norm(`${name} ${more}`), buy: [], sell: [] });
  const list = [entry('Cutlass Black', 'drake'), entry('Explorer Jump Module', 'size 2'), entry('Rush Quantum Drive'), entry('Agricium (Ore)'), entry('P4-AR Rifle', 'behring'), entry('Ammo Crate'), { ...entry('MedPen'), also: [{ key: 'hemozal pen' }] }];
  const slowly = (q) => { const words = norm(q).split(' '); return words.map((_, i) => search({ list }, words.filter((w, j) => j !== i).join(' '))).filter((x) => x.length).sort((a, b) => a.length - b.length)[0] ?? []; };
  const asked = ['cutty blue', 'jump big drive', 'jump drive blue', 'qt blue', 'raw agricium blue', 'refined agricium blue', 'p4ar blue', 'med pen blue', 'hemozal blue pen', 'rifles blue', 'rifles of behring blue', 'size 2 module blue', 'blue', 'nothing like it at all'];
  for (const q of asked) assert.deepEqual(withoutOne({ list }, q).map((e) => e.name), slowly(q).map((e) => e.name), q);
  assert.deepEqual(asked.slice(0, 5).map((q) => withoutOne({ list }, q)[0]?.name), ['Cutlass Black', 'Explorer Jump Module', 'Explorer Jump Module', 'Rush Quantum Drive', 'Agricium (Ore)']);
});
test('a pasted page is read as far as a question goes, and no name is held against all of its words', () => {
  assert.deepEqual([question('x'.repeat(5000)).length, question('  p4 ar '), question(42), question(null), question(undefined), question({}), question(['a'])], [200, 'p4 ar', '42', '', '', '', '']);
  assert.deepEqual([wordsIn(' Omnisky  III '), wordsIn(null)], [['omnisky', '3'], []]);
  let looks = 0;
  const list = Array.from({ length: 50 }, (_, i) => ({ name: `Thing ${i}`, kind: 'item', key: `thing ${i}`, buy: [], sell: [], get hay() { looks += 1; return `thing ${i} of somebody`; } }));
  const page = 'where do all of these words come from and why would anybody paste them '.repeat(300);
  assert.deepEqual([search({ list }, page), withoutOne({ list }, page), nearest({ list }, page)], [[], [], []]);
  assert.ok(looks < 50 * 20, `${looks} looks at 50 things`);
  assert.deepEqual([findKeys([{ action: 'Land', group: 'Flying', keys: ['N'], also: [] }], page).length, findCrimes([{ crime: 'Murder', kind: 'felony' }], page)], [0, []]);
  let tried = 0;
  const word = Object.assign(new String('gladius'), { startsWith: () => { tried += 1; return false; } });
  assert.deepEqual([closeTo('one word that is something else is enough')({ split: () => [word] }), tried], [null, 1]);
});
test('a word that JavaScript knows by itself is only a word', () => {
  const { norm } = require('../src/data/text');
  for (const word of ['constructor', 'valueof', 'tostring', 'hasownproperty']) {
    assert.equal(norm(word), word);
    assert.deepEqual([names(word), nearest(c, word, {}).length], [[], 0]);
  }
});
test('for a place to sell, ships stay out, and by name means by name', () => {
  assert.ok(names('gladius').includes('Gladius'));
  assert.ok(!names('gladius', { ships: false }).includes('Gladius'));
  assert.ok(nearest(c, 'galdius').some((e) => e.kind === 'ship') && !nearest(c, 'galdius', { ships: false }).some((e) => e.kind === 'ship'));
  const by = (q) => { const { named, about } = searchNames(c, q); return [named, about].map((list) => list.map((e) => e.name)); };
  assert.ok(names('amon').includes('Omnisky III Cannon'));
  assert.deepEqual(by('amon')[0], [], 'the maker is no part of the name');
  assert.ok(by('amon')[1].includes('Omnisky III Cannon'));
  assert.deepEqual(by('omnisky iii')[0], ['Omnisky III Cannon']);
  assert.deepEqual(by('mnisky'), [[], names('mnisky')], 'the middle of a word counts where nobody begins so');
});
test('many of a kind are found like one, and the raw side of a metal by "raw"', () => {
  const list = [{ key: 'agricium' }, { key: 'agricium ore' }, { key: 'quantainium raw' }, { key: 'karna rifle' }].map((x) => ({ ...x, name: x.key, hay: x.key, kind: 'item', buy: [], sell: [] }));
  const found = (q) => search({ list }, q).map((e) => e.name);
  assert.deepEqual([found('karna rifles'), found('raw agricium'), found('raw quantainium'), found('refined agricium')[0]], [['karna rifle'], ['agricium ore'], ['quantainium raw'], 'agricium']);
});

// --- Keys and crimes ---
const row = (action, keys, more = {}) => ({ group: 'Flying', action, keys, also: [], how: 'press', note: null, device: null, called: '', ...more });
const KEYS = [
  row('Ask for permission to land or take off', ['Left Alt', 'N'], { called: 'Request Landing' }), row('Landing gear down or up', ['N']), row('Land or take off automatically', ['N'], { how: 'hold', called: 'Autoland' }),
  row('Slide left', ['A'], { called: 'Strafe left' }), row('Headlights on or off', ['L']), row('Next camera view', ['F4']), row('Talk', ['Numpad +'], { how: 'hold' }), row('Pick an answer', ['1'], { also: [['2'], ['3']] }), row('Aim', ['Right Mouse']),
];
const keys = (q) => findKeys(KEYS, q).map((r) => r.action);
test('a key is found by what it does, by its name, and by both together', () => {
  assert.deepEqual(keys('landing gear'), ['Landing gear down or up']);
  assert.deepEqual(keys('strafe'), ['Slide left']);
  assert.deepEqual(keys('lights'), ['Headlights on or off']);
  assert.deepEqual(keys('n'), ['Landing gear down or up', 'Land or take off automatically', 'Ask for permission to land or take off']);
  for (const q of ['alt n', 'Alt+N', 'left alt + n']) assert.deepEqual(keys(q), ['Ask for permission to land or take off'], q);
  assert.deepEqual(keys('hold n'), ['Land or take off automatically']);
  assert.deepEqual([keys('F4'), keys('2'), keys('rmb'), keys('numpad +'), keys('a')], [['Next camera view'], ['Pick an answer'], ['Aim'], ['Talk'], ['Slide left']]);
  assert.deepEqual(keys('teleport'), []);
});
test('a crime is found by its name, by the everyday word for it, and by its kind', () => {
  const crime = (name, aka, note, kind = 'misdemeanor') => ({ crime: name, aka, note, kind });
  const all = [
    crime('Homicide', 'Murder', 'Killing someone on purpose.', 'felony'), crime('Possession of Class A Controlled Substance', null, 'Carrying SLAM or WiDoW.'),
    crime('Possession of Class B Controlled Substance', null, 'Carrying Maze (ArcCorp).'), crime('Parking Violation', 'Illegal Parking', 'Leaving your ship on a pad.', 'impound'),
  ];
  const found = (q) => findCrimes(all, q).map((x) => x.crime);
  assert.deepEqual([found('murder'), found('Felony'), found('class a'), found('park ship'), found('teleport')], [['Homicide'], ['Homicide'], ['Possession of Class A Controlled Substance'], ['Parking Violation'], []]);
});
test('a crime is found by the words players have for it, where the law has others', () => {
  const crime = (name, aka, note, kind = 'misdemeanor') => ({ crime: name, aka, note, kind });
  const all = [
    crime('Property Theft', 'Property Theft', 'Taking something that is not yours.'), crime('Trafficking of Stolen Property', 'Distribution Of Stolen Goods', 'Carrying more than 1 SCU of stolen goods.'),
    crime('Possession of Class A Controlled Substance', null, 'Carrying SLAM or WiDoW.'), crime('Possession of Prohibited Goods', null, 'Carrying goods that are banned.'), crime('Escaped from Custody', 'Escaped Convict', 'Leaving prison before your time is up.', 'felony'),
    crime('Aggravated Assault', null, 'Hurting someone with a weapon, on purpose or not.'), crime('Armistice Violation', null, 'Violence in an armistice zone.'), crime('Parking Violation', 'Illegal Parking', 'Leaving your ship on a pad.', 'impound'),
  ];
  const found = (q) => findCrimes(all, q).map((x) => all.indexOf(x));
  for (const q of ['steal', 'stealing', 'stole', 'Thief', 'thieves', 'robbery']) assert.deepEqual(found(q), [0, 1], q);
  for (const q of ['drug', 'drugs', 'drugs class a']) assert.deepEqual(found(q), [2], q);
  for (const q of ['smuggle', 'smuggling', 'smuggler']) assert.deepEqual(found(q), [1, 2, 3], q);
  assert.deepEqual([found('jail'), found('shooting'), found('safe zone'), found('impound'), found('impounded'), found('stealing drugs'), found('robot'), found('stealth')], [[4], [5], [6], [7], [7], [], [], []]);
});
