// The words of the window without a window: numbers, ages, times, places, money, keys. The first six tests are the tables of chapter 6 of parts.md, row by row; what a page shows must read exactly so.
const { test } = require('node:test'); const assert = require('node:assert/strict');
const MIN = 60000; const HOUR = 60 * MIN; const DAY = 24 * HOUR; const load = () => import('../src/ui/parts/say.mjs');
const NOON = new Date(2026, 11, 23, 12).getTime(); const ago = (ms) => NOON - ms; // 23 December 2026 at noon, wherever this runs
const arcl4 = { place: 'ARC-L4 Faint Glen Station, ArcCorp', system: 'Stanton', minutes: 3, jumps: 0 }; const area18 = { place: 'Area 18, ArcCorp', system: 'Stanton', here: true, minutes: 0 }; const levski = { place: 'Levski, Delamar', system: 'Nyx', minutes: 9, jumps: 1 };
/** Rows of [what it gives, what it has to give]; all are looked at before one of them fails. */
const table = (name, rows) => test(name, async () => { const say = await load(); say.setNow(NOON); try { const all = rows(say); assert.deepEqual(all.map(([got]) => got), all.map(([, want]) => want)); } finally { say.setNow(null); } });

table('6.1 numbers', ({ num, rough, signed, percent, effect, liters, plural, few, ordinal, odds, bytes, range, difference }) => [
  [num(14845), '14,845'], [num(0.35), '0.35'], [num(-3), '−3'], [num(99.999), '100'], [num(12.345), '12.35'], [num(123.45), '123'], [num(0.0432), '0.043'], [num('1250'), '1,250'], [num(-0), '0'], [num(0), '0'],
  [rough(518240), '~518,000'], [rough(1215), '~1,200'], [rough(302250, 1), '~302,250'], [rough(10580, 100), '~10,600'], [rough(0.4), '~0.4'], [rough(40, 100), '~40'], [rough(-120400), '~−120,000'],
  [signed(24000), '+24,000'], [signed(-1200), '−1,200'], [signed(0), '0'],
  [percent(0.45), '45%'], [percent(0.0004), 'under 0.1%'], [percent(0.997), '99%'], [percent(0.004), '0.4%'], [percent(0), '0%'], [percent(1), '100%'], [percent(1.004), '101%'], [percent(2.54), '254%'], [percent(-0.125), '−13%'],
  [effect(-0.45, 'resistance'), '45% less resistance'], [effect(0.35, 'instability'), '35% more instability'], [effect(0, 'instability'), ''],
  [plural(3, 'place'), '3 places'], [plural(1, 'place'), '1 place'], [plural(2, 'match', 'matches'), '2 matches'], [plural(0, 'place'), '0 places'], [plural(1250, 'box', 'boxes'), '1,250 boxes'], [liters(6656), '13 liters'], [liters(1e6), '1,953 liters'], [liters(512), '1 liter'], [liters(0), '0 liters'], [liters(null), ''],
  [few(2, true), 'Two'], [few(1), 'one'], [few(14), '14'], [few(0), 'no'], [few(0, true), 'No'],
  [ordinal(1), '1st'], [ordinal(2), '2nd'], [ordinal(3), '3rd'], [ordinal(9), '9th'], [ordinal(11), '11th'], [ordinal(22), '22nd'],
  [odds(0.166), '1 in 6'], [odds(0.15), '3 in 20'], [odds(0.4), '2 in 5'], [odds(0.5), '1 in 2'], [odds(0.75), '3 in 4'], [odds(0.023), '1 in 45'], [odds(0.0011), '1 in 910'], [odds(0.96), 'nearly always'], [odds(1), 'always'], [odds(0), 'never'], [odds(null), 'not known how often'],
  [odds(0.97, { of: 'all' }), 'nearly all'], [odds(1, { of: 'all' }), 'all'], [odds(0, { of: 'all' }), 'none'],
  [bytes(29000000), '29 MB'], [bytes(1240000000), '1.2 GB'], [bytes(548000), '548 KB'], [bytes(12), '1 KB'],
  [range(86250, 103500), '86,250 to 103,500'], [range(86250, 86250), '86,250'], [range(null, 103500), '103,500'], [range(86250, 103500, { about: true }), '~86,250 to 103,500'], [range(null, null), ''],
  [difference(24000), '24,000 more'], [difference(-31200), '31,200 less'], [difference(24000, 'for your 12 SCU'), '24,000 more for your 12 SCU'], [difference(475600, '', { about: true }), '~476,000 more'], [difference(0), ''],
]);
table('6.2 ages: never rounded up, called old after 14 days', ({ howOld, fresh, late, oldest, ages, FRESH, LATE }) => [
  [howOld(ago(21 * HOUR)), '21 hours old'], [howOld(ago(47 * HOUR)), '1 day old'], [howOld(ago(24 * DAY)), '24 days old'], [howOld(ago(59 * DAY)), '59 days old'], [howOld(ago(60 * DAY)), '2 months old'], [howOld(ago(70 * DAY)), '2 months old'], [howOld(ago(1000 * DAY)), '2 years old'],
  [howOld(ago(21 * HOUR), 'row'), '21 h'], [howOld(ago(3 * DAY), 'row'), '3 days'], [howOld(ago(24 * DAY), 'row'), '24 days old'], [howOld(ago(MIN / 2), 'row'), '1 min'], [howOld(ago(HOUR), 'row'), '1 h'],
  [howOld(ago(10 * HOUR), 'ago'), '10 h ago'], [howOld(ago(10 * HOUR), 'ago', NOON + 40 * HOUR), '2 days ago'], [howOld(ago(2 * DAY), 'ago'), '2 days ago'], [howOld(ago(24 * DAY), 'ago'), '24 days ago'], [howOld(ago(MIN), 'ago'), 'just now'], [howOld(ago(5 * MIN), 'ago'), '5 min ago'],
  [howOld(ago(MIN)), 'just now'], [howOld(ago(59.9 * MIN)), '59 min old'], [howOld(null), 'no date'], [howOld('soon'), 'no date'], [howOld(NOON + HOUR), 'just now'], [howOld(NOON + 3 * DAY), 'date not known'],
  [howOld(ago(14 * DAY)), '14 days old'], [howOld(ago(14 * DAY + 1)), '14 days old'], [FRESH, 2 * DAY], [LATE, 14 * DAY], [fresh(ago(47 * HOUR)), true], [fresh(ago(49 * HOUR)), false], [fresh(null), false], [late(ago(15 * DAY)), true], [late(ago(13 * DAY)), false], [late(null), false],
  [oldest([5, 3, 4]), 3], [oldest([{ updatedAt: 9 }, { updatedAt: 7 }]), 7], [oldest([[{ updatedAt: 9 }], [{ updatedAt: null }, 8]]), 8], [oldest([]), null], [oldest(null), null],
  [ages([ago(5 * DAY), ago(5 * DAY + HOUR)]), 'prices 5 days old'], [ages([{ updatedAt: ago(11 * DAY) }, { updatedAt: ago(DAY) }]), 'prices up to 11 days old'], [ages([ago(0)]), 'prices just reported'], [ages([]), ''], [ages([{ updatedAt: null }]), ''],
]);
table('6.3 times', ({ span, left, minutes, clock, day, when, since }) => [
  [span(134 * MIN), '2 h 14 min'], [span(9 * MIN), '9 min'], [span(20000), 'under 1 min'], [span(120 * MIN), '2 h'], [span(59.7 * MIN), '1 h'], [span(47.9 * HOUR), '47 h 54 min'], [span(48 * HOUR), '2 days'], [span(73.6 * HOUR), '3 days 2 h'], [span(1500 * HOUR), '62 days 12 h'], [span(30000 * HOUR), '1,250 days'], [left(73 * HOUR), '3 days 1 h'],
  [left(500000), '8 min 20 s'], [left(35 * MIN), '35 min'], [left(20000), '20 s'], [left(0), '0 s'], [left(-5000), '0 s'], [left(599001), '10 min'], [left(300000), '5 min'], [left(299000), '4 min 59 s'],
  [minutes(65), '65 min'], [minutes(150), '2 h 30 min'], [minutes(180), '3 h'], [minutes(0.3), 'under 1 min'], [minutes(119.6), '2 h'], [minutes(1), '1 min'],
  [clock(NOON), '12:00 PM'], [clock(NOON - 11 * HOUR - 55 * MIN), '12:05 AM'], [day(NOON), '23 December'], [day('2025-12-23'), '23 December 2025'], [day('2026-12-23'), '23 December'], [day(NOON, true), '23 December 2026'], [day('2025-12-23', false), '23 December'],
  [when(NOON), '12:00 PM'], [when(NOON - DAY), '12:00 PM yesterday'], [when(NOON + DAY), '12:00 PM tomorrow'], [when(NOON + 2 * DAY), '12:00 PM on Friday'], [when(NOON - 20 * DAY), '12:00 PM on 3 December'],
  [since(NOON - 2 * HOUR), 'since 10:00 AM'], [since(NOON - 14 * HOUR), 'since 10:00 PM yesterday'], [since(NOON - 6 * DAY), 'since 17 December'], [since(null), ''],
]);
table('6.4 places and ways', ({ short, where, way, flight, wayTo, shop, counter, placeGroup, countedFrom, onlyIn }) => [
  [short(arcl4), 'ARC-L4'], [short('Pyro Gateway (Stanton)'), 'Pyro Gateway (Stanton)'], [short({ short: 'Seraphim' }), 'Seraphim'], [short('Shubin Mining Facility SMCa-8, Calliope'), 'SMCa-8'], [short("Reclamation & Disposal Orinoco Salvage Center"), 'Reclamation & Disposal Orinoco'], [short({ name: 'HUR-L3 Thundering Express Station, Hurston' }), 'HUR-L3'], [short(null), ''],
  [where(arcl4), 'ARC-L4, 3 min away'], [where(area18), 'here in Area 18'], [where(levski), 'Levski, 9 min and one jump away'], [where({ short: 'Levski', system: 'Nyx' }, { home: 'Stanton' }), 'Levski in Nyx'], [where({ short: 'Orison', system: 'Stanton' }, { home: 'Stanton' }), 'Orison'],
  [way(levski), '9 min and one jump away'], [way(levski, 'row'), '9 min, one jump'], [way(area18), 'here'], [way({ minutes: 4, jumps: 2 }), '4 min and two jumps away'], [way({ minutes: null, jumps: 1 }), 'one jump away'], [way({}), ''], [way(null), ''], [flight(52 / 60), '1 min'], [flight(0.4), 'under 1 min'], [flight(null), ''],
  [wayTo(arcl4), 'Show the way to ARC-L4'], [wayTo({ short: 'Pyro Gateway (Stanton)' }), 'Show the way'], [wayTo(area18, 'Show the shop'), 'Show the shop'], [wayTo(null), 'Show the way'],
  [shop({ shop: "Dumper's Depot - Area 18", place: 'Area 18, ArcCorp' }), "Dumper's Depot"], [shop({ shop: 'Admin - ARC-L1', place: 'ARC-L1 Wide Forest Station' }), 'Admin office'], [counter({ shop: 'CenterMass - IO North Tower - Area 18', place: 'Area 18, ArcCorp' }), 'CenterMass'], [shop({}), ''], [counter(null), ''], [shop({ counter: "Dumper's Depot", inside: 'in the main hall', shop: 'Dumpers' }), "Dumper's Depot, in the main hall"], [counter({ counter: 'CenterMass', inside: 'in the tower', shop: 'x - y' }), 'CenterMass'], [counter({ counter: null, shop: 'x' }), ''], [shop({ counter: null, inside: null, shop: 'x' }), ''],
  [placeGroup(['CRU-L1', 'CRU-L2', 'HUR-L3']), 'CRU-L1, L2 and HUR-L3'], [placeGroup(['CRU L1', 'CRU L2', 'HUR L3']), 'CRU L1, L2 and HUR L3'], [placeGroup(['A', 'B', 'C', 'D', 'E']), 'A, B and 3 more'], [placeGroup([arcl4]), 'ARC-L4'], [placeGroup(null), ''],
  [countedFrom({ place: { name: 'Area 18', at: ago(10 * HOUR) } }), 'Counted from Area 18, where you were 10 h ago.'], [countedFrom({ place: { name: 'Area 18' } }), 'Counted from Area 18.'], [countedFrom({ place: { name: 'Area 18' }, live: true }), ''], [countedFrom({}), ''],
  [onlyIn('Stanton'), 'Only Stanton, because Guide me is on'], [onlyIn('Stanton', '80% of your money'), 'Only Stanton and 80% of your money, because Guide me is on'],
]);
table('6.5 shops, money, lists of names', ({ room, stock, usually, readMoney, readNumber, and, a, start, several, amount, shortTitle }) => [
  [room({ demand: 434 }), 'room for 434 SCU'], [room({ demand: 434 }, 600), 'room for 434 of 600 SCU'], [room({ stockCode: 7 }), 'full, buys nothing now'], [room({}), 'room not reported'], [room({ demand: 434 }, 200), 'room for 434 SCU'], [room({ stockCode: 6 }), 'nearly full'], [room({ stockCode: 3 }), 'has room'],
  [stock({ stock: 35 }), '35 SCU in stock'], [stock({ stock: 35 }, 46), 'only 35 SCU'], [stock({ stockCode: 1 }), 'sold out'], [stock({ stockCode: 3 }), 'has some'], [stock({ stockCode: 6 }), 'plenty in stock'], [stock({}), 'stock not reported'],
  [usually({ price: 12000, usual: 10600, short: 'ARC-L4' }), 'High for ARC-L4, usually ~10,600'], [usually({ price: 6500, usual: 6810, short: 'MIC-L4' }), 'Low for MIC-L4, usually ~6,800'], [usually({ price: 100, usual: 101, short: 'ARC-L4' }), ''], [usually(null), ''],
  [readMoney('65k'), 65000], [readMoney('1.2m'), 1200000], [readMoney('12,500 aUEC'), 12500], [readMoney('1 250 000'), 1250000], [readMoney('1,5 million'), 1500000], [readMoney('12.500'), 12500], [readMoney('0'), 0], [readMoney('much'), null], [readMoney(''), null], [readMoney('-5'), null], [readMoney('99,999,999,999'), 99999999999], [readMoney('999999999999999'), null], [readMoney('99999999999999999999'), null], [readMoney('9000000000m'), null], [readNumber('12,5'), 12.5], [readNumber('1,250'), 1250], [readNumber('1,2505'), 12505], [readNumber('12,3456.5'), 123456.5], [readNumber('0,1234'), 0.1234], [readNumber('−3'), -3], [readNumber('x'), null], [readNumber('999,999,999,999,999'), 999999999999999], [readNumber('99999999999999999999'), null], [readNumber('-99999999999999999999'), null], [readNumber('1000000000000000'), null], [readNumber('...'), null],
  [and(['ice', 'granite', 'basalt']), 'ice, granite and basalt'], [and(['A', 'B', 'C', 'D'], { most: 2 }), 'A, B and 2 more'], [and(['A', 'B'], { word: 'or' }), 'A or B'], [and(['A', null, '', 'B']), 'A and B'], [and([]), ''], [and(null), ''],
  [a('LH86 Pistol'), 'an LH86 Pistol'], [a('ROC'), 'a ROC'], [a('Aurora'), 'an Aurora'], [a('Cutlass Black'), 'a Cutlass Black'], [a('MISC Fortune'), 'a MISC Fortune'], [a('890 Jump'), 'an 890 Jump'], [a('100i'), 'a 100i'], [a('hour'), 'an hour'], [a('uranium box'), 'a uranium box'], [a('RSI Zeus'), 'an RSI Zeus'], [a('S-38 Pistol'), 'an S-38 Pistol'], [a('UFO'), 'a UFO'], [a(''), ''],
  [start('no job fits'), 'No job fits'], [start(''), ''], [start(null), ''],
  [several('P4-AR Rifle'), 'P4-AR Rifles'], [several('Karna Magazine'), 'Karna Magazines'], [several('knife'), 'knives'], [several('Ore Box'), 'Ore Boxes'], [several('battery'), 'batteries'], [several('CR-60'), 'CR-60'], [several('Wikelo Favor'), 'Wikelo Favors'], [several('Tundra Kopion Horn'), 'Tundra Kopion Horns'], [several('Irradiated Valakkar Pearl (Grade AA)'), 'Irradiated Valakkar Pearls (Grade AA)'], [several('Morozov-SH Helmet Thule'), 'Morozov-SH Helmet Thule'],
  [amount({ amount: 12, kind: 'commodity', name: 'Agricium' }), '12 SCU of Agricium'], [amount({ scu: 12, name: 'Agricium' }, 'row'), '12 SCU Agricium'], [amount({ count: 2, name: 'P4-AR Rifle' }), '2 P4-AR Rifles'], [amount({ count: 1, name: 'P4-AR Rifle' }), '1 P4-AR Rifle'], [amount({ scu: 12 }), '12 SCU'], [amount({ name: 'Agricium' }), 'Agricium'], [amount(null), ''],
  [shortTitle('Notice board job: download data'), 'Download data'], [shortTitle('Red Level Contract: Clear PAFs'), 'Clear PAFs'], [shortTitle('Small Purchase Order: RMC', ['Lrg. Purchase Order: RMC']), 'Small Purchase Order: RMC'], [shortTitle(null), ''],
]);
table('6.8 the own keys of the helper, as Electron writes them and as one reads them', ({ ownKeys }) => [
  [ownKeys('Control+Alt+K'), ['Ctrl', 'Alt', 'K']], [ownKeys('Control+Alt+numadd'), ['Ctrl', 'Alt', 'Numpad +']], [ownKeys('Control+Shift+num5'), ['Ctrl', 'Shift', 'Numpad 5']], [ownKeys('Control+PageDown'), ['Ctrl', 'Page Down']], [ownKeys('F9'), ['F9']], [ownKeys('Control+='), ['Ctrl', '=']], [ownKeys('Control++'), ['Ctrl', '+']], [ownKeys(null), []], [ownKeys('Ctrl + Alt + K'), ['Ctrl', 'Alt', 'K']],
  [ownKeys('Control+Alt+K', { caps: true }), '[Ctrl] + [Alt] + [K]'], [ownKeys('Alt+[', { caps: true }), '[Alt] + [[]'], [ownKeys('', { caps: true }), ''],
]);
test('6.6 what stands for something nobody knows, and the four questions', async () => {
  const { UNKNOWN, ASK, WRONG } = await load(); for (const [key, text] of [...Object.entries(UNKNOWN), ...Object.entries(WRONG)]) assert.ok(typeof text === 'string' && text.length > 3 && !/\?|undefined/.test(text), key);
  assert.deepEqual(Object.keys(ASK), ['ship', 'money', 'place', 'crime']); for (const { words, button } of Object.values(ASK)) { assert.match(words, /\?$/); assert.doesNotMatch(button, /[?.]$/); }
});
test('keys of the game: what a combination is made of', async () => {
  const { keyParts } = await load(); const said = (combo) => keyParts(combo).map((p) => (p.key ? `[${p.key}]` : p.word)).join(' ');
  for (const [combo, want] of [['Hold Left Alt + N', 'Hold [Left Alt] + [N]'], ['A / D', '[A] or [D]'], ['W A S D', '[W] [A] [S] [D]'], ['W, A, S, D', '[W] [A] [S] [D]'], ['Tab', '[Tab]'], ['Double tap Space', 'Double tap [Space]'], ['Numpad +', '[Numpad +]'], ['Ctrl + ,', '[Ctrl] + [,]'], ['1 to 5', '[1] to [5]'],
    [['Left Alt', '1'], '[Left Alt] + [1]'], [{ keys: ['Left Alt', '1'], also: [['Left Alt', '2'], ['Left Alt', '3']], how: 'press' }, 'press [Left Alt] + [1] to [3]'], [{ keys: ['Tab'], how: 'hold, then let go' }, 'hold [Tab] then let go'], [{ keys: ['W'], also: [['A'], ['S'], ['D']], how: 'hold' }, 'hold [W] [A] [S] [D]'], ['', ''], [null, ''], [[], '']]) assert.equal(said(combo), want, JSON.stringify(combo));
});
test('keys in sentences are found without brackets, and a word that is no key stays a word', async () => {
  const { capped } = await load();
  for (const [text, want, names] of [
    ['Press Left Alt + N or Y to rise.', 'Press [Left Alt] + [N] or [Y] to rise.'], ['Hold F and look at the button.', 'Hold [F] and look at the button.'], ['Press I to open it, I tell you.', 'Press [I] to open it, I tell you.'], ['A friend can hold 8 SCU.', 'A friend can hold 8 SCU.'], ['Press 1 to 5 for the weapon.', 'Press [1] to [5] for the weapon.'],
    ['Look with Left Alt while you walk.', 'Look with [Left Alt] while you walk.'], ['Press F1, F2 and Backspace.', 'Press [F1], [F2] and [Backspace].'], ['Already [Esc] in brackets.', 'Already [Esc] in brackets.'], ['Fly in space, land on a pad.', 'Fly in space, land on a pad.', [{ keys: 'Space' }]], ['The M key opens the map.', 'The [M] key opens the map.'], ['5, Left Alt and mouse wheel, F', '[5], [Left Alt] and [mouse wheel], [F]', [{ keys: '5' }, { keys: 'F' }]], ['F', '[F]', ['F']], ['A friend, a ship, 5 SCU', 'A friend, a ship, 5 SCU', ['A', '5']], ['', ''], [null, ''],
  ]) assert.equal(capped(text, { names }), want, String(text));
});
test('what is a key and what only stands in brackets, and how the mouse is written on a cap', async () => {
  const { isKey, keyName } = await load(); for (const k of ['F1', 'F12', 'N', '+', 'ü', '1', 'Left Alt', 'right ctrl', 'Ctrl', 'Numpad +', 'Numpad 1', 'Page Up', 'Space', 'Esc', 'left mouse', 'Mouse Wheel', 'Print Screen', 'Left Alt + N']) assert.ok(isKey(k), k);
  for (const k of ['options', 'edit', 'F does nothing', '', 'F1 page', 'citation needed', 'Star Map']) assert.ok(!isKey(k), k); assert.ok(isKey('Boost', [{ keys: 'Boost' }])); assert.ok(isKey('Boost', ['Hold Boost']));
  assert.deepEqual(['left mouse', 'Middle mouse', 'mouse wheel', 'Left Alt', 'n'].map(keyName), ['Left Mouse', 'Middle Mouse', 'Mouse Wheel', 'Left Alt', 'n']);
});
test('the keys that no sentence of a step names', async () => {
  const { otherKeys } = await load(); const keys = [{ keys: 'F' }, { keys: 'Left Alt + N' }, { keys: 'A / D' }];
  assert.deepEqual(otherKeys(['Hold F at the door.', 'Turn with A and D.'], keys), [{ keys: 'Left Alt + N' }]); assert.deepEqual(otherKeys([], keys), keys); assert.deepEqual(otherKeys(['Press Left Alt + N.'], keys), [{ keys: 'F' }, { keys: 'A / D' }]); assert.deepEqual(otherKeys(null, null), []);
});
test('no word function throws or says "undefined" for what a service may leave out', async () => {
  const say = await load(); say.setNow(NOON); const long = 'Salvager Needed (Lrg. Special Order of RMC / UCM / Components) '.repeat(40).trim(); const OFFER = new Set(['room', 'stock', 'usually', 'shop', 'counter', 'short', 'where', 'way', 'flight', 'wayTo', 'countedFrom', 'amount', 'keyParts']); const LIST = new Set(['and', 'ages', 'oldest', 'placeGroup', 'otherKeys']);
  const bad = /undefined|NaN|\bnull\b|Infinity|\[object|Invalid|^ | $| {2}/; const names = ['a', 'start', 'several', 'shortTitle', 'capped', 'onlyIn'];
  try {
    for (const [name, f] of Object.entries(say)) { if (typeof f !== 'function' || name === 'setNow' || name === 'now') continue;
      const odd = [undefined, null, '', ...(names.includes(name) ? [long, 'x'] : [NaN, 'x', new Date(NaN), 0, -1, 1e21, '‮ abc']), ...(OFFER.has(name) ? [{}, { short: '' }, { place: null, minutes: null, jumps: null, demand: NaN, stock: null, price: 0, usual: 0, shop: null, keys: null, also: null }, { minutes: NaN }, { name: null, amount: NaN }] : []), ...(LIST.has(name) ? [[], [null], [undefined, ''], [{ updatedAt: null }], [{ updatedAt: 'soon' }]] : [])];
      for (const value of odd) { let out; try { out = name === 'plural' ? f(value, 'place') : f(value); } catch (err) { assert.fail(`${name}(${JSON.stringify(value)}) throws ${err.message}`); } if (typeof out === 'string') assert.doesNotMatch(out, bad, `${name}(${String(JSON.stringify(value)).slice(0, 40)})`); } }
  } finally { say.setNow(null); }
});
