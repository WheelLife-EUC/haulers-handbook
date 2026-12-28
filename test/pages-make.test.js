'use strict';
// The pages about making things and about holding things against each other in the new window: what is worth making, the list of blueprints, one blueprint, two or three things side by side. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip, words: say } = require('./page.cjs');
const words = (el) => [el].flat(Infinity).map((x) => say(x)).join(' ');
const n = (x) => Math.round(x).toLocaleString('en-US');
const BP = { huracan: '126749c2-1e22-4e39-9c79-e04b7761bb3e', agni: 'c8e37bc7-6bd5-4225-a823-8975e46765e2', colossus: '6ba5fce8-fac4-42f3-8606-0185b2823ee2', fullforce: '8fe934b5-ac5a-448e-bc3c-cb22bd9cb3ab', maxlift: 'c59ded24-31b3-4801-9a5e-ecd105088481', s38: '40cb632c-44ae-4ec7-acdb-7157da27cbfb', sparkfire: '45bfaeb3-9cd1-4bf6-aaa7-a07643958535', canuto: '6180c2b5-0f14-45d7-afbb-49dac80fb317', choice: 'b4b94507-305b-4884-81dd-e3813b24c5e7', least: 'c9c67e69-063a-4d28-a156-d5809776ee22', boremax: '1a970ab3-7455-4313-9005-8b9e8767db9f' };
const SHIP = { cutlass: 'b58f7735-9454-4a0a-b724-2bc8d61961d7', vulture: '34077e67-5e2c-4903-a17c-2d0e163751c7', prospector: 'f68ee841-88d1-46f3-a1e2-5dc71d9d5d97', aurora: 'ec956be2-8e3a-460d-b3a8-97df4cb12b78', titan: '0079c5d5-1678-4f8c-85ba-18ca8f642af6', golem: 'b616b3ad-123c-40f2-80bd-b8f4109633aa', hammerhead: '395f30ae-f930-4929-b881-d711fde7e70f', roc: '62e33393-5d68-4191-aba5-3b81ce4f3bf9', a2: '3bee9f2d-4494-4560-b9f8-463bc90695cb', polaris: 'a5a5b055-c5d7-4384-9951-f15d47b88789', red: '7780e93d-1cc3-43b4-9b32-9923af19775a' };
const GEAR = { cq7: 'adb5c353-7685-461c-9c3c-32ad182430b1', p4: '02d4cd2e-fa98-4086-aee1-6b2dfce8ea27', karna: '3825f6fa-bfcd-4ced-b207-47c2643a2258', animus: '3666c8ac-d552-4006-8c47-7e8f773b11a4', medpen: '7d50411f-088c-4c99-b85a-a6eaf95504c3', adrenapen: 'a6768bc4-5245-4df0-bd57-49fe5ec1994b', helmet: '4670540c-7d6a-47d4-bb92-c5709b67be05', helmet2: 'f7027963-d703-4fa6-8642-6abbba27605f', hemera: '3bd1502d-f593-456f-a3a9-14fec5b8c1a5', odyssey: '16ba45f1-bd70-4b58-96d6-0ef822f59803', huracan: '1ed8932d-3d51-4a5d-a323-d696bad07bef' };
const DAY = 86400000;
/** Without the wiki, which every look at another blueprint would ask first. */
const quick = { answers: { blueprintMore: () => ({ parts: [], back: null, missions: [], error: null }) } };
/** Another blueprint out of the page file that is open, without the frame, the wiki, the goals and the help: that takes a few milliseconds. */
async function sheet({ view: of, module, api }, id) {
  const view = { ...of, params: { id }, call: async (name, ...args) => ({ ...quick.answers, goals: () => ({ own: [] }), coachAnswer: () => null }[name] ?? api[name])(...args) }; const data = structuredClone(await module.load(view)); const { left, right, cards, foot } = module.draw(view, data);
  const [els, ...rest] = [left, right, cards, foot].map((region) => region.flatMap((f) => f()).filter(Boolean)); const { m } = data;
  return { m, left: words(els), all: [els, ...rest].map(words).join(' '), big: els.flatMap((el) => [el, ...el.querySelectorAll('h1')]).filter((el) => el.localName === 'h1').map((el) => words(el)).join(' '), main: els.flatMap((el) => [el, ...el.querySelectorAll('.main')]).filter((el) => el.matches('.main')).map((el) => words(el)) };
}
let looked = null;
/** Many blueprints with their pages, looked at once for all tests here: each one with a rare answer and every eighth of the others. HELPER_ALL=1 takes all 1,709. */
const many = () => (looked ??= (async () => {
  const page = await open(`blueprints?id=${BP.huracan}`); const { rows } = await page.api.blueprints({ limit: Infinity }); const each = process.env.HELPER_ALL ? 1 : 8; const list = [];
  for (const [answer, all] of Map.groupBy(rows, (r) => r.answer)) for (const r of all.filter((r, i) => all.length < 100 || i % each === 0 || (r.instead && i % 3 === 0))) list.push({ answer, row: r, ...await sheet(page, r.uuid) }); return { list, rows, page };
})());
const mains = (page) => page.root.querySelectorAll('.main').filter((b) => b.checkVisibility()).length;
const count = (text) => text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

// --- Side by side ---
/** Every phrase of the large line, and the number it speaks of. */
const SAYS = [[/^carries (?:more|the most)$/, 'cargo'], [/^hits hard/, 'guns', 'dps'], [/rent$/, 'rentPrice'], [/buy$/, 'price'], [/shield$/, 'shield'], [/hull$/, 'health'], [/^flies farth/, 'quantumRange'], [/in a fight$/, 'scm'], [/^turns quick/, 'turn'], [/armor$/, 'armor'], [/back soon/, 'claim'], [/ ore$/, 'ore'], [/^jumps fast/, 'quantumSpeed', 'speed'], [/top speed$/, 'max'], [/turrets$/, 'turrets'], [/ missiles$/, 'missiles'], [/^seats/, 'seats'], [/^stows/, 'storage'], [/^reaches farth/, 'full'], [/^shoots fast/, 'rate'], [/^costs l/, 'price'], [/shots$/, 'mag'], [/(?:better|best) far away$/, 'far'], [/damage a shot$/, 'shot'], [/^protects/, 'less'], [/cold$/, 'cold'], [/heat$/, 'hot'], [/^holds (?:more|the most)$/, 'store'], [/room$/, 'room'], [/magazines$/, 'ammo'], [/^holds off/, 'rads'], [/^clears/, 'scrub']];
const keyOf = (phrase, best) => SAYS.find(([re]) => re.test(phrase))?.slice(1).find((key) => key in best) ?? null;
/** "Your Cutlass Black carries the most and hits hardest" → which of them, and what is said of it. */
function claim(words, things) {
  const of = things.findIndex((t) => [`Your ${t.name} `, `The ${t.name} `, `${t.name.replace(/ \([^)]*\)$/, '')} `].some((x) => words.startsWith(x))); if (of < 0) return null;
  return { of, phrases: words.slice(words.indexOf(things[of].name.replace(/ \([^)]*\)$/, '')) + things[of].name.replace(/ \([^)]*\)$/, '').length + 1).split(' and ') };
}
test('the large line only says what the marks say', { skip }, async () => {
  const ids = Object.values(SHIP); let seen = 0;
  const sets = [...ids.flatMap((a, i) => ids.slice(i + 1).filter((_, j) => j % 3 === 0).map((b) => ['ships', [a, b]])), ...ids.slice(2).map((c, i) => ['ships', [ids[i], ids[i + 1], c]]), ['gear', [GEAR.cq7, GEAR.p4]], ['gear', [GEAR.cq7, GEAR.p4, GEAR.karna]], ['gear', [GEAR.karna, GEAR.animus]], ['gear', [GEAR.helmet, GEAR.helmet2]]];
  for (const [screen, keys] of sets) {
    const page = await open([screen, { compare: keys.join(',') }]); const { things, best } = page.data; const said = claim(page.big, things); if (!said) { assert.match(page.big, /^(No number tells them apart|Only their colors differ)$/); continue; } seen++;
    for (const phrase of said.phrases) { const key = keyOf(phrase, best); assert.ok(key, `nobody knows what "${phrase}" speaks of: ${page.big}`); assert.ok(best[key].includes(said.of), `${page.big}: ${key} ${JSON.stringify(best[key])}`); }
  }
  assert.ok(seen > 25, String(seen));
});
const ROWS = { 'Rent for a day': 'rentPrice', 'Cargo SCU': 'cargo', 'Ore hold SCU': 'ore', 'Guns over a minute damage a second': 'guns', Shield: 'shield', Hull: 'health', 'Combat speed m/s': 'scm', 'Jump range million km': 'quantumRange', 'New one if lost': 'claim', Buy: 'price', Armor: 'armor', 'Turrets over a minute damage a second': 'turrets', Missiles: 'missiles', 'Top speed m/s': 'max', Turns: 'turn', 'Jump speed km/s': 'quantumSpeed', 'Personal storage SCU': 'storage' };
test('side by side: up to three, with the best number of each row', { skip }, async () => {
  for (const ids of [['cutlass', 'vulture'], ['cutlass', 'vulture', 'prospector'], ['cutlass', 'vulture', 'prospector', 'golem']]) {
    const page = await open(['ships', { compare: ids.map((x) => SHIP[x]).join(',') }]); const { things, best } = page.data; assert.equal(things.length, Math.min(3, ids.length)); await page.press(page.presses.find((x) => / more rows$/.test(x)));
    for (const [name, ...cells] of page.table) { assert.equal(cells.length, things.length); if (ROWS[name]) assert.deepEqual(cells.flatMap((c, i) => (/ best\b/.test(c) ? [i] : [])), best[ROWS[name]], name); }
    for (const name of Object.keys(ROWS)) assert.ok(page.table.some(([x]) => x === name) || !best[ROWS[name]].length, `${ids}: ${name}`); // what none of them has at all is no row
  }
});
test('the filled button belongs to the ship in the large line', { skip }, async () => {
  const pair = `${SHIP.cutlass},${SHIP.vulture}`; const wins = await open(`ships?compare=${pair}`); assert.match(wins.big, /^Your Cutlass Black carries more and hits harder$/); assert.equal(wins.main, null); assert.ok(wins.presses.includes('Take the Vulture'));
  const loses = await open(`ships?compare=${pair}`, { settings: { shipId: SHIP.vulture } }); assert.match(loses.big, /^The Cutlass Black carries more and hits harder$/); assert.equal(loses.main, 'Take the Cutlass Black'); assert.equal(mains(loses), 1); await loses.press('Take the Cutlass Black'); assert.deepEqual(loses.went, { screen: 'ships', id: SHIP.cutlass });
  const nobody = await open(`ships?compare=${SHIP.aurora},${SHIP.titan},${SHIP.golem}`, { who: 'new' }); assert.match(nobody.big, /^The Golem /); assert.equal(nobody.main, 'Take the Golem');
});
test('for a price the shortest bar is best', { skip }, async () => {
  const page = await open(`ships?compare=${SHIP.cutlass},${SHIP.vulture},${SHIP.prospector}`); const rent = page.table.find(([name]) => name === 'Rent for a day'); const prices = page.data.things.map((t) => t.rentPrice);
  assert.deepEqual(rent.slice(1).map((c) => /best/.test(c)), prices.map((p) => p === Math.min(...prices))); assert.match(rent[1], /^50,274 best/); assert.doesNotMatch(rent[3], /best/); assert.ok(rent[3].startsWith('69,575'));
});
test('an old price never wins', { skip }, async () => {
  const address = `ships?compare=${SHIP.cutlass},${SHIP.vulture}`; const { api, now } = await open(address); const real = await api.shipCompare([SHIP.cutlass, SHIP.vulture], true);
  Object.assign(real.ships[1], { price: null, buy: { ...real.ships[1].buy, price: 1000, updatedAt: now() - 100 * DAY } }); const page = await open(address, { answers: { shipCompare: () => real } }); await page.press('15 more rows');
  const buy = page.table.find(([name]) => name === 'Buy'); assert.equal(buy[2], '1,000 3 months old'); assert.match(buy[1], /^2,010,960 best /); assert.doesNotMatch(page.region('left'), /Vulture is cheaper to buy/);
});
test('no row of today is missing', { skip }, async () => {
  const page = await open(`ships?compare=${SHIP.cutlass},${SHIP.vulture},${SHIP.prospector}`); await page.press('15 more rows'); const names = page.table.map(([x]) => x); const side = page.region('right');
  const TODAY = { 'Buy for': 'Buy', 'Rent a day': 'Rent for a day', Cargo: 'Cargo SCU', 'Largest box': 'Largest box SCU', 'Ore hold': 'Ore hold SCU', Crew: 'Crew', 'Landing pad': 'Landing pad', 'Length, width, height': 'Size', Shields: 'Shield', Armor: 'Armor', Hull: 'Hull', "Pilot's guns": 'Guns over a minute damage a second', Turrets: 'Turrets over a minute damage a second', Missiles: 'Missiles', 'Combat speed': 'Combat speed m/s', 'Top speed': 'Top speed m/s', Turns: 'Turns', 'Quantum speed': 'Jump speed km/s', 'Quantum range': 'Jump range million km', 'Bed on board': /have a bed on board/, 'Extra seats': /extra seats/, 'Personal storage': 'Personal storage SCU', 'Insurance claim': 'New one if lost', 'Price for real money': 'For real money' };
  assert.equal(Object.keys(TODAY).length, 24); for (const [old, now] of Object.entries(TODAY)) assert.ok(now instanceof RegExp ? now.test(side) : names.includes(now), `${old}: ${names.join(', ')}`);
  const guns = await open(`gear?compare=${GEAR.cq7},${GEAR.animus}`); await guns.press(guns.presses.find((x) => / more rows?$/.test(x))); const text = guns.region('right'); // the Animus shoots missiles, so nearly nothing is alike
  for (const row of ['Damage a second', 'A shot', 'Shots a minute', 'Magazine', 'Full damage to', 'Far away', 'New magazine', 'Price', 'Where', 'sell reports', 'Where to find it', 'Blueprint', 'Room it takes']) assert.ok(text.includes(row), `${row}: ${text}`);
  const suits = await open(`gear?compare=${GEAR.helmet},${GEAR.helmet2}`); const more = suits.presses.find((x) => / more rows?$/.test(x)); if (more) await suits.press(more); const worn = suits.region('right');
  for (const row of [/Takes off a hit|off every hit/, /Cold down to|down to −?\d+ °C/, /Heat up to|up to \d+ °C/, /[Rr]adiation/, /G-force/, /Price/, /Blueprint|blueprint/]) assert.match(worn, row);
});
test('a thing without a number is hatched', { skip }, async () => {
  const page = await open(`ships?compare=${SHIP.cutlass},ship|vulcan`); const [name, one, two] = page.table.find(([x]) => x === 'Hull'); assert.equal(name, 'Hull'); assert.match(one, /^29,760/); assert.equal(two, 'not known'); assert.ok(page.table.every(([, , cell]) => !/best/.test(cell))); assert.doesNotMatch(page.text, /NaN|undefined|null/);
});
test('two things of different kinds can stand side by side', { skip }, async () => {
  const page = await open(`gear?compare=${GEAR.cq7},${GEAR.medpen}`); assert.equal(page.big, 'They do different things'); assert.equal(page.main, null); assert.deepEqual(page.table.map(([x]) => x), ['What it is', 'Price']); assert.match(page.region('right'), /Both are sold at Pyro Gateway \(Stanton\)\./); assert.doesNotMatch(page.region('right'), /best/);
  const part = await open(`gear?compare=${GEAR.karna},${GEAR.hemera}`); assert.equal(part.big, 'They do different things'); assert.equal(part.data.things.length, 2);
  const pens = await open(`gear?compare=${GEAR.medpen},${GEAR.adrenapen}`); assert.equal(pens.big, 'They help against different things'); assert.equal(pens.main, null);
});
test('parts of a ship are held against each other by the numbers of their kind', { skip }, async () => {
  const page = await open(`gear?compare=${GEAR.hemera},${GEAR.odyssey},${GEAR.huracan}`); assert.equal(page.big, 'Hemera jumps fastest and starts soonest'); assert.equal(page.main, 'Take the Hemera'); const [speed] = page.table; assert.deepEqual(speed.slice(1), ['326,114 km/s best', '238,314 km/s', '303,537 km/s']);
  assert.match(page.region('left'), /Your Odyssey costs least\. Huracan needs the least fuel\./); await page.press('Pick others'); assert.equal(page.went.screen, 'parts'); assert.equal(page.went.kind, 'Quantum drive');
});
test('what is gone is said, and the rest stands', { skip }, async () => {
  const one = await open(`ships?compare=${SHIP.cutlass},nothing`); assert.equal(one.big, 'Pick one more to compare'); assert.equal(one.main, 'Open the list'); assert.match(one.region('left'), /One of them is no longer in the data\./); assert.equal(one.table[0].length, 2);
  const none = await open('gear?compare=nothing,nowhere'); assert.equal(none.big, 'These are no longer in the data'); await none.press('Back to the list'); assert.deepEqual(none.went, { screen: 'gear' });
});
test('every press of the table leads to its thing, and Back brings the open rows back', { skip }, async () => {
  const address = `ships?compare=${SHIP.cutlass},${SHIP.vulture}`; const page = await open(address); await page.press('15 more rows'); assert.ok(page.presses.includes('Fewer rows')); const rows = page.table.length;
  await page.press('Vulture'); assert.deepEqual(page.went, { screen: 'ships', id: SHIP.vulture }); await page.back(); assert.equal(page.went.compare, `${SHIP.cutlass},${SHIP.vulture}`); assert.equal(page.table.length, rows); await page.press('Open it'); assert.deepEqual(page.went, { screen: 'myship' }); await page.back();
  await page.press('Change a ship'); assert.deepEqual(page.went, { screen: 'ships', list: 'all' }); assert.deepEqual(page.find('vult').map((r) => [r.name, r.address]), [['Vulture', ['ships', { id: SHIP.vulture }]]]);
});
test('while the wiki is asked the rows stand and wait', { skip }, async () => {
  const real = await import('../src/ui/pages/compare.mjs'); const page = await open(`ships?compare=${SHIP.cutlass},${SHIP.vulture}`, { module: { ...real, load: async (view) => ({ ...await real.load(view), waits: true }) } }); await page.press(page.presses.find((x) => / more rows$/.test(x)));
  const bed = page.table.find(([x]) => x === 'Bed on board'); assert.ok(bed, page.region('right')); assert.doesNotMatch(bed.join(' '), /yes|none|not known/); assert.equal(page.table.find(([x]) => x === 'Hull')[1], '29,760');
});

// --- What is worth making ---
const agricium = (scu) => async (api) => { for (const s of api.stash()) if (s.what === 'Agricium') await api.removeStash(s.id); if (scu) await api.addStash('Agricium', 'Lorville', scu); };
const pays = { settings: { shipId: SHIP.vulture }, before: (api) => api.setFabricator(true) };
test('making counts whole boxes', { skip }, async () => {
  const page = await open('blueprints'); const { buy } = page.data.best; assert.match(page.region('left'), /Tungsten 0\.5 SCU, box of 4 \S.* 33,060/); assert.doesNotMatch(page.text, /4,133/); assert.match(page.text, /Materials, in whole boxes/);
  for (const i of buy) { assert.equal(i.load % i.box, 0, i.name); assert.ok(i.load >= i.scu && i.load - i.box < i.scu, i.name); assert.ok(page.region('left').includes(`${i.name} ${i.scu} SCU, ${i.load > i.box ? `${i.load / i.box} boxes` : 'box'} of ${i.box}`)); } assert.equal(page.data.best.make, buy.reduce((sum, i) => sum + i.cost, 0));
});
test('own material counts nothing, but only if there is enough of it', { skip }, async () => {
  const enough = await open('blueprints'); assert.match(enough.region('left'), /Agricium 1\.24 SCU from Lorville yours/); assert.match(enough.region('left'), /148,450 make a Huracan/);
  const little = await open(`blueprints?id=${BP.huracan}`, { before: agricium(1) }); const { buy, own, make } = little.data.m; assert.deepEqual(own, []); const more = buy.find((i) => i.name === 'Agricium'); assert.equal(more.load, 2); assert.equal(make, 48450 + more.cost); assert.doesNotMatch(little.region('right'), /yours/); assert.ok(little.region('right').includes(n(more.cost)));
});
test('a part is held against the cheapest one that is as good', { skip }, async () => {
  for (const [name, price] of [['agni', 336000], ['colossus', 84000]]) {
    const page = await open(`blueprints?id=${BP[name]}`); const { m } = page.data; const own = await page.api.howToGet(m.entryId); assert.equal(m.shop.price, price, name); assert.ok(page.text.includes(n(price)), name); if (own.how === 'buy') assert.ok(price <= own.offer.price, `${name}: ${own.offer.price}`); assert.match(page.region('left'), new RegExp(`\\b(?:buy|Buy) an? ${m.instead.name}`), name);
  }
});
test('the price in the large line is that of the part it names', { skip }, async () => {
  const { list, page: { api } } = await many(); let seen = 0;
  for (const { answer, big, left, m } of list) {
    if (!['buy', 'nojob', 'better', 'machine'].includes(answer) || m.answer === 'fitted') continue; const [, named] = / Buy (?:an? )?(.+?)(?: instead|, it .+?,)? for /.exec(big) ?? []; const part = named === 'it' ? { id: m.entryId, name: m.name } : [m.better, m.instead].find((x) => x?.name === named); assert.ok(part, `${m.name}: ${big}`); const { how, offer } = api.howToGet(part.id); assert.equal(how, 'buy', part.name); assert.ok(big.includes(` for ${n(offer.price)} aUEC`), `${big}, and a shop asks ${offer.price} for the ${part.name}`);
    if (m.better) { seen++; assert.equal(named, m.better.name, left); }
  }
  assert.ok(seen > 5, String(seen));
});
test('as good means worse in nothing', { skip }, async () => {
  const { api } = await open('blueprints'); const { rows } = await api.blueprints({ limit: Infinity }); const pairs = rows.filter((r) => r.instead).map((r) => api.makeOrBuy(r.uuid)); assert.ok(pairs.length > 20, String(pairs.length)); let seen = 0;
  for (const m of pairs) if (m.instead && m.than?.id === m.instead.id) { seen++; assert.deepEqual(m.than.numbers.filter((x) => x.gain < 0 && x.key !== 'fuel'), [], `${m.name}: ${m.instead.name}`); } assert.ok(seen > 20, String(seen));
});
test('the fabricator counts until it is ticked', { skip }, async () => {
  const page = await open('blueprints', { before: () => {} }); assert.match(page.region('left'), /148,450 make a Huracan \S* 168,000 buy a Hemera, Platinum Bay, CRU-L\d \S*\s*The Hemera costs 19,550 more It is better\. A fabricator, 100,000 once, is counted in\./); assert.match(page.region('cards'), /A fabricator 100,000 only once/); await page.press('I have one'); assert.deepEqual(page.calls('setFabricator'), [[true]]); await page.news('book');
  assert.match(page.region('left'), /48,450 make a Huracan .*168,000 buy a Hemera, .*The Hemera costs 119,550 more It is better\./); assert.doesNotMatch(page.region('left'), /148,450/); assert.match(page.region('cards'), /A fabricator Yours you have it/);
});
test('this page and My ship never contradict each other', { skip }, async () => {
  const { list, page: { api } } = await many(); const plan = await api.shipPlan(SHIP.cutlass, {}); const inside = new Set(plan.groups.map((g) => g.part?.name).filter(Boolean)); let named = 0; const twice = [];
  for (const { row, big, m } of list) { // whatever fits the own ship: what My ship names, or that nothing has to be bought, and never the part that is in it
    if (!m.fits || m.answer === 'now') continue; const [, buys] = / Buy (?:an? )(.+?)(?: instead|, it .+?,)? for /.exec(big) ?? [];
    if (buys) assert.notEqual(buys, m.fitted?.name, big); if (inside.has(buys)) twice.push(m.name); if (m.better) { named++; assert.ok(plan.groups.some((g) => g.best?.id === m.better.id), row.name); assert.equal(buys, m.better.name, big); assert.ok(big.includes(` for ${n(m.better.offer.price)} aUEC`), big); }
  }
  assert.ok(named >= 20, String(named)); assert.deepEqual(twice, []);
  const start = await open('blueprints'); const { best } = plan.groups.find((g) => g.type === 'QuantumDrive'); assert.match(start.big, new RegExp(`Buy a ${best.name} It jumps`)); assert.match(start.main, /^Show the way to /); assert.equal(start.data.best.better.id, best.id);
});
test('nobody buys what is in the ship already, or worse, also without the money for a better one', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.huracan}`, { game: 'rough' }); const { rows } = await page.api.blueprints({ limit: Infinity }); const plan = await page.api.shipPlan(SHIP.cutlass, { saved: true }); let kept = 0;
  for (const name of ['NightFall', 'HeatSink', 'IceBox', 'FullForce', 'IonSurge', 'Radiance', 'Cirrus']) {
    const { m, big } = await sheet(page, rows.find((r) => r.name === name).uuid); const own = plan.groups.find((g) => g.part?.id === m.fitted?.id)?.part; assert.ok(own, name); assert.equal(m.answer, 'fitted', `${name}: ${big}`); kept++; assert.ok(big.includes(`Buy nothing, the ${own.name} in your ship is as good`), big);
  }
  assert.equal(kept, 7);
});
test('the answer is something I can get', { skip }, async () => {
  for (const options of [{}, pays, { who: 'new' }, { game: 'rough' }, { answers: { worthMaking: null } }].filter((o) => !o.answers)) { const page = await open('blueprints', options); const { best } = page.data; assert.ok(best.start || best.owned || ['yes', 'likely'].includes(best.first.job.can), JSON.stringify([options.who, best.name, best.first])); }
});
test('the answer fits my ship', { skip }, async () => {
  const page = await open('blueprints', pays); const { best } = page.data; assert.equal(best.name, 'Colossus'); assert.equal(best.fits, true); assert.match(page.big, /^Cheaper to make than to buy Make a Colossus for 48,450 instead of 84,000 aUEC$/); assert.match(page.region('head'), /A quantum drive for your Vulture\./); assert.equal(page.main, 'See the job that gives it'); assert.equal(mains(page), 1);
  assert.match(page.region('cards'), /Get the blueprint .* gives 1 of 6: about six runs.*Buy .*whole boxes, 48,450, \d+ (?:day|hour)s? old.*Make it 13 minutes 30 seconds/); assert.doesNotMatch(page.region('cards'), /Buy a fabricator/); await page.press('See the job that gives it'); assert.equal(page.went.tab, 'job'); assert.equal(page.went.id, best.first.job.uuid);
});
test('one of six is said wherever a job gives one of six', { skip }, async () => {
  const start = await open('blueprints'); assert.match(start.region('cards'), /A job gives 1 of 6 about six runs/); const list = await open('blueprints?show=worth'); assert.match(list.rows('beaten')[0], /^Huracan .*job gives 1 of 6 .*a better one in the shop/);
  const one = await open(`blueprints?id=${BP.huracan}`); assert.match(one.region('cards'), /1 of 6 .*Another one came\? Take the job again, about six times on average/); await one.press(one.rows('jobs')[0]); assert.equal(one.went.tab, 'job'); await one.back(); await one.press('How to make it'); assert.match(one.region('right'), /It gives one of six\. Another one came\? Take the job again, about six times on average/);
});
test('no blueprint is called worth it with a price missing', { skip }, async () => {
  const page = await open('blueprints?show=worth'); assert.equal(page.data.rows.length, page.data.total); assert.ok(page.data.total > 40); for (const r of page.data.rows) { const m = await page.api.makeOrBuy(r.uuid); assert.deepEqual(m.missing, [], r.name); assert.ok(m.shop && m.saves >= 5000, r.name); }
});
test('the doors count what the list shows', { skip }, async () => {
  const page = await open('blueprints'); const doors = page.presses.filter((x) => /^[\d,]+ (?:cheaper|you|new|not|with)/.test(x)); assert.equal(doors.length, 6, page.presses.join(' | '));
  for (const door of doors) { const from = await open('blueprints'); await from.press(door); const { screen, ...params } = from.went; const list = await open([screen, params]); assert.equal(n(list.data.total), door.split(' ')[0], door); assert.equal(list.data.rows.length, list.data.total, door); }
  const last = await open('blueprints'); await last.press('Look through all'); assert.deepEqual(last.went, { screen: 'blueprints', show: 'all' });
});
test('for a new player buying is the honest answer', { skip }, async () => {
  const page = await open('blueprints', { who: 'new' }); assert.equal(page.big, 'Buying is better for you now'); assert.match(page.region('head'), /You start with 8 blueprints, plans for making things\./); assert.equal(page.main, 'See your 8 blueprints'); assert.match(page.region('left'), /make an? S-38 Pistol .*The shop asks [\d,]+ less/); await page.press('See your 8 blueprints'); assert.deepEqual(page.went, { screen: 'blueprints', show: 'owned' });
});
test('nothing that pays is no empty page', { skip }, async () => {
  const { api } = await open('blueprints'); const real = api.worthMaking(); const page = await open('blueprints', { answers: { worthMaking: () => ({ ...real, pays: false, best: null }) } });
  assert.equal(page.big, 'Nothing saves money now'); assert.equal(page.main, 'See what no shop sells'); assert.match(page.text, /What making takes/); assert.match(page.text, /Look through all 1,709 blueprints/); assert.doesNotMatch(page.text, /undefined|null|NaN/); await page.press('See what no shop sells'); assert.equal(page.went.show, 'nosale');
});

// --- The list ---
test('every view has the number that its pill says', { skip }, async () => {
  const page = await open('blueprints?show=all'); const { views } = page.data;
  for (const [id, words] of [['worth', 'Cheaper to make'], ['open', 'You can get'], ['owned', 'You have'], ['all', 'All']]) assert.ok(page.presses.includes(`${words} ${n(views[id].count)}`), `${words}: ${page.presses.slice(0, 20).join(' | ')}`);
  for (const id of ['worth', 'open', 'owned', 'default', 'new', 'nosale', 'jobs', 'missing', 'all']) { const list = await open(`blueprints?show=${id}`); assert.equal(list.data.rows.length, views[id].count, id); assert.ok(list.big.includes(n(views[id].count)) || list.region('right').includes(n(views[id].count)), `${id}: ${list.region('right').slice(0, 120)}`); }
  const again = await open('blueprints?show=all'); await again.press('You can get'); assert.equal(again.went.show, 'open'); assert.equal(again.data.total, views.open.count);
});
test('the groups together are the list', { skip }, async () => {
  for (const show of ['worth', 'open', 'new', 'nosale', 'all']) { const { data } = await open(`blueprints?show=${show}`); assert.equal(data.groups.reduce((sum, g) => sum + g.count, 0), data.total, show); for (const g of data.groups) assert.equal(data.rows.filter((r) => r.group === g.key).length, g.count, `${show}: ${g.label}`); }
  const page = await open('blueprints?show=worth'); for (const g of page.data.groups) assert.match(page.region('cards'), new RegExp(`${g.label} ${g.count}\\b`));
});
test('in each group the row that saves most is on top', { skip }, async () => {
  const page = await open('blueprints?show=worth'); const { rows, groups } = page.data; for (const g of groups) { const saved = rows.filter((r) => r.group === g.key).map((r) => r.worth); assert.deepEqual(saved, [...saved].sort((a, b) => b - a), g.label); }
  assert.deepEqual(page.rows('open').map((r) => r.split(' ')[0]), ['Agni', 'Colossus', 'FullForce', 'NewDawn']); assert.match(page.rows('open')[0], /272,160 saved 23 days old$/);
});
test('what is in my ship already is not offered to it', { skip }, async () => {
  const page = await open('blueprints?show=all'); const mine = page.data.rows.filter((r) => ['fits', 'beaten'].includes(r.group)); assert.ok(mine.length > 10); assert.ok(mine.filter((r) => r.group === 'fits').every((r) => r.fits && !r.inShip)); const inShip = page.data.rows.filter((r) => r.inShip); assert.ok(inShip.length > 0); assert.ok(inShip.every((r) => r.group !== 'fits'), inShip.map((r) => r.name).join());
});
test('a rank nobody knows is not called too low', { skip }, async () => {
  const page = await open('blueprints?show=all', { who: 'new' }); const { groups, rows } = page.data; assert.ok(groups.some((g) => g.label === 'Your rank is not known yet')); const no = rows.filter((r) => r.can === 'no').slice(0, 5); for (const r of no) { const { missions } = await page.api.blueprintMore(r.uuid); assert.ok(missions.every((m) => !/not known/.test(m.miss ?? '')), r.name); }
  const [ask] = rows.filter((r) => r.can === 'ask' && r.missionCount === 1); const one = await open(`blueprints?id=${ask.uuid}`, { who: 'new' }); assert.match(one.region('cards'), /not known yet/); assert.doesNotMatch(one.region('cards'), /too low|not open/); await one.press('Tell my ranks'); assert.deepEqual(one.went, { screen: 'progress', tab: 'you', read: true });
});
test('a row and its page say the same', { skip }, async () => {
  const { api } = await open('blueprints'); const { rows } = await api.blueprints({ limit: Infinity });
  for (const answer of new Set(rows.map((r) => r.answer))) for (const r of rows.filter((x) => x.answer === answer).slice(0, 2)) { const m = api.makeOrBuy(r.uuid); assert.equal(m.answer, answer, r.name); assert.equal(m.make, r.make, r.name); assert.equal(m.saves ?? null, r.worth ?? null, r.name); assert.equal(m.upTo ?? null, r.upTo ?? null, r.name); assert.deepEqual(m.instead ?? null, r.instead ?? null, r.name); }
  const list = await open(`blueprints?show=all&at=${BP.agni}`); const one = await open(`blueprints?id=${BP.agni}`); assert.equal(list.data.m.name, 'Agni'); assert.equal(one.big.replace(/^Agni Quantum drive 3 /, ''), 'You can get this one Make it for 63,840 aUEC plus 100,000 once for a fabricator, instead of 336,000');
});
test('the tick is the same on the list and on the page', { skip }, async () => {
  const list = await open(`blueprints?show=worth&at=${BP.huracan}`, { before: () => {} }); await list.press('I have it'); assert.deepEqual(list.calls('setOwned'), [[BP.huracan, true]]); assert.equal(list.said, 'The Huracan is on your list.'); assert.equal(list.api.blueprint(BP.huracan).owned, true); await list.news('book'); assert.ok(list.presses.includes('You have 9'), list.presses.slice(0, 14).join(' | ')); assert.match(list.rows().find((x) => x.startsWith('Huracan')), /you have it/);
  await list.press('Open the Huracan'); assert.deepEqual(list.went, { screen: 'blueprints', id: BP.huracan }); await list.note.undo(); assert.equal(list.api.blueprint(BP.huracan).owned, false);
  const free = await open('blueprints?show=owned'); assert.equal(free.data.total, 8); const [first] = free.data.rows; await free.press(`I have the ${first.name}`); assert.equal(free.said, `Everyone starts with the ${first.name}. It stays on your list.`); assert.deepEqual(free.calls('setOwned'), []);
  assert.match((await open('blueprints?show=owned', { before: (api) => api.setOwned(BP.huracan, true) })).rows('have')[0], /^Huracan /);
});
test('what is ticked stays where it stands until another list is chosen', { skip }, async () => {
  for (const show of ['open', 'all', 'worth', 'missing']) {
    const list = await open(`blueprints?show=${show}`, { before: () => {} }); const names = () => list.rows().map((x) => x.split(' ').slice(0, 2).join(' ')); const was = names(); const heads = list.region('cards').match(/Fits your Cutlass Black \d+|Others you can get \d+/g); const total = list.data.total;
    const first = list.data.marked?.uuid ?? BP.huracan; const it = list.data.marked?.name ?? 'Huracan'; await list.press(list.data.marked ? 'I have it' : 'I have the Huracan'); await list.news('book'); assert.deepEqual(names(), was, show); assert.deepEqual(list.region('cards').match(/Fits your Cutlass Black \d+|Others you can get \d+/g), heads, show); assert.equal(list.data.marked?.uuid ?? null, first, `${show}: the answer beside the list is that of the one just ticked`); assert.equal(list.data.marked.owned, true); assert.equal(list.data.total, ['open', 'missing'].includes(show) ? total - 1 : total);
    const second = list.rows().find((x) => !/you have it/.test(x)); const { name } = list.data.rows.filter((r) => second.startsWith(r.name)).sort((a, b) => b.name.length - a.name.length)[0]; await list.press(`I have the ${name}`); await list.news('book'); assert.deepEqual(names(), was, `${show}: two of them`); assert.equal(list.data.marked?.uuid ?? null, first); assert.equal(list.rows().filter((x) => /you have it/.test(x)).length, 2, `${show}: ${list.rows()}`);
    await list.note.undo(); await list.news('book'); assert.deepEqual(names(), was, `${show}: taken back`); assert.equal(list.rows().filter((x) => /you have it/.test(x)).length, 1);
    await list.press('You have 9'); assert.ok(list.rows()[0].startsWith(`${it} `), list.rows()[0]); await list.press(list.presses.find((x) => x.startsWith('You can get'))); assert.ok(!list.rows().some((x) => x.startsWith(`${it} `)), 'a list that is opened anew has it no more'); assert.ok(list.data.marked && list.data.marked.name !== it);
  }
  const mine = await open('blueprints?show=owned', { before: (api) => api.setOwned(BP.huracan, true) }); await mine.press('I have the Huracan'); await mine.news('book'); assert.match(mine.rows()[0], /^Huracan /); assert.equal(mine.data.total, 8); const lost = (await open('blueprints?show=all&at=nothing')).data; assert.equal(lost.marked.uuid, lost.rows.find((r) => r.group === 'fits').uuid);
});
test('with Guide me on the page says that only the own star system counts, and lets one look everywhere', { skip }, async () => {
  const helmet = 'ffdede8d-4029-45d4-ae6e-582190efd062'; const only = /Only Stanton, because Guide me is on/;
  for (const address of [`blueprints?id=${helmet}`, `blueprints?show=all&at=${helmet}`]) {
    const page = await open(address, { guided: true, game: 'playing' }); assert.equal(page.data.m.guided, 'Stanton'); assert.match(page.region('left'), only, address); const { make } = page.data.m;
    await page.press('Look everywhere'); assert.equal(page.went.everywhere, true); assert.doesNotMatch(page.region('left'), only); assert.ok(page.data.m.make < make, 'materials of another system cost less'); assert.match(page.big, /^Aril Helmet /);
  }
  const free = await open(`blueprints?id=${helmet}`, { game: 'playing' }); assert.equal(free.data.m.guided, null); assert.doesNotMatch(free.text, /Guide me/);
});
test('all filters of today are there', { skip }, async () => {
  const page = await open('blueprints?show=new&sort=name'); assert.equal(page.data.types.length, 27); assert.equal(page.data.materials.length, 44); for (const box of ['Which of all: New in 5.0', 'Which kind: Any kind', 'Which material: Any material', 'Order: By name']) assert.ok(page.presses.some((x) => x.startsWith(box)), `${box}: ${page.presses.slice(0, 14).join(' | ')}`);
  const menu = (about) => page.press(page.presses.find((x) => x.startsWith(about))); await menu('Which of all'); assert.match(page.small, /All of them 1,709 New in 5\.0 87 Not in shops 768 From a known job 762 Everyone has it 8 The ones I still need 1,701/); await page.press('Not in shops'); assert.equal(page.went.show, 'nosale'); assert.equal(page.data.total, 768);
  await menu('Which kind'); await page.press('Backpack'); assert.equal(page.went.type, 'Backpack'); assert.ok(page.data.rows.every((r) => r.type === 'Backpack')); await menu('Which material'); const [m] = page.data.materials.filter((x) => page.data.rows.some((r) => r.ingredients.some((i) => i.name === x.name))); await page.press(m.name); assert.equal(page.went.material, m.key); assert.ok(page.data.rows.length > 0 && page.data.rows.every((r) => r.ingredients.some((i) => i.name === m.name)));
  await menu('Order'); await page.press('Quickest to make first'); assert.equal(page.went.sort, 'time'); const seconds = page.data.rows.filter((r) => r.group === page.data.groups[0].key).map((r) => r.seconds); assert.deepEqual(seconds, [...seconds].sort((a, b) => a - b)); await menu('Order'); await page.press('Most jobs give it first'); assert.equal(page.went.sort, 'jobs');
});
test('a price that is missing is no saving', { skip }, async () => {
  const page = await open('blueprints?show=all'); const one = await open(`blueprints?id=${BP.huracan}`); const { rows } = page.data; for (const r of rows) if (r.worth > 0) assert.ok(r.make != null && r.shop && r.shop.price - r.make === r.worth, r.name); const dug = rows.filter((r) => r.worth == null && r.upTo > 0); assert.ok(dug.length > 20);
  for (const part of dug.filter((_, i) => i % 40 === 0)) { const list = await open(`blueprints?show=all&q=${encodeURIComponent(part.name)}`); const row = list.rows().find((x) => x.startsWith(part.name)); assert.match(row, /one material has no price|a better one in the shop|yours is as good|dig /); assert.doesNotMatch(row, /saved/); assert.doesNotMatch((await sheet(one, part.uuid)).all, /up to [\d,]+ (?:each|saved)|You save up to/); }
  for (const g of (await open('blueprints?show=all')).data.groups) { const inside = rows.filter((r) => r.group === g.key); const last = inside.findLastIndex((r) => r.worth > 0); const first = inside.findIndex((r) => r.worth == null && r.upTo > 0); assert.ok(first < 0 || last < first, g.label); const dug = inside.filter((r) => r.worth == null && r.upTo > 0).map((r) => r.name); assert.deepEqual(dug, dug.toSorted((x, y) => x.localeCompare(y))); }
  const none = rows.filter((r) => r.worth == null && r.upTo == null).slice(0, 30); assert.ok(none.length); const dark = await open(`blueprints?show=all&q=${encodeURIComponent(none[0].name)}`); assert.doesNotMatch(dark.rows().find((x) => x.startsWith(none[0].name)), /saved|NaN|null/);
});
test('a filter from another page does not stay for good', { skip }, async () => {
  const from = await open('blueprints?material=agricium'); assert.match(from.region('right'), /^197 use Agricium \d+ you can get/); assert.ok(from.presses.some((x) => x.startsWith('Which material: Agricium'))); const later = await open('blueprints?show=all'); assert.match(later.region('right'), /^All 1,709 blueprints/); assert.equal(later.data.total, 1709); assert.equal((await open('blueprints')).data.rows, undefined);
});
test('an address of before still opens its list', { skip }, async () => {
  const old = await open('blueprints?owned=default'); assert.match(old.region('right'), /^8 that everyone has/); assert.equal(old.data.rows.length, 8); await old.press('Cheaper to make 52'); assert.match(old.region('right'), /^52 cheaper to make/);
});
test('the list is quick', { skip }, async () => {
  const page = await open('blueprints?show=all'); assert.equal(page.data.rows.length, 1709); assert.ok(page.root.querySelectorAll('.row').length <= 150, String(page.root.querySelectorAll('.row').length)); let best = Infinity;
  for (let i = 0; i < 5; i++) { const start = performance.now(); page.api.blueprints({ show: 'all', q: 'hur', grouped: true, limit: Infinity }); best = Math.min(best, performance.now() - start); } assert.ok(best < 100, `${best} ms`);
});
test('a row is marked first and opens then, and Back brings the place back', { skip }, async () => {
  const page = await open('blueprints?show=worth'); assert.equal(page.big, 'Nothing here pays for your Cutlass Black'); assert.match(page.region('left'), /The Huracan fits, but a shop has a better one\./); assert.equal(page.main, 'See what no shop sells'); await page.press('Colossus'); assert.deepEqual(page.went, { screen: 'blueprints', show: 'worth', at: BP.colossus }); assert.match(page.big, /^Colossus /); assert.equal(page.focus?.startsWith('Colossus'), true, page.focus); assert.ok(page.presses.includes('Open the Colossus'));
  await page.key('Enter'); assert.deepEqual(page.went, { screen: 'blueprints', id: BP.colossus }); await page.back(); assert.deepEqual(page.went, { screen: 'blueprints', show: 'worth', at: BP.colossus }); assert.match(page.big, /^Colossus /);
  const { seat } = await import('../src/ui/frame/doors.mjs'); assert.deepEqual(seat('blueprints', page.went).up, { words: 'Blueprints', go: ['blueprints', {}] }, 'the frame leads back to what is worth making');
});
test('an empty list says why, and what helps', { skip }, async () => {
  const none = await open('blueprints?show=worth&q=nothing%20at%20all'); assert.equal(none.big, 'No blueprint fits'); assert.equal(none.main, 'Clear all filters'); await none.press('Clear all filters'); assert.equal(none.data.total, 1709); assert.equal(none.went.q, undefined);
  const empty = async (show) => open(`blueprints?show=${show}`, { answers: { blueprints: () => ({ ...none.api.blueprints({ show: 'all', limit: 0 }), rows: [], groups: [], total: 0 }) } }); assert.match((await empty('worth')).big, /shops ask less for everything/); const open1 = await empty('open'); assert.match(open1.big, /No job you can take/); await open1.press('Tell my ranks'); assert.equal(open1.went.tab, 'you');
  const found = await open('blueprints?show=all'); const [first] = found.find('huracan'); assert.deepEqual([first.name, first.address], ['Huracan', ['blueprints', { id: BP.huracan }]]);
});
test('until the file of the patch is there nobody is told what a job gives', { skip }, async () => {
  const page = await open('blueprints?show=all'); const view = Object.assign(Object.create(page.view), { missing: (list) => (list === 'patch' ? 'never' : '') }); const said = page.module.draw(view, page.data).cards.map((f) => words(f())).join(' '); assert.doesNotMatch(said, /You can get/); assert.match(said, /Cheaper to make 52 You have 8 All 1,709/);
});

// --- One blueprint ---
const NEEDS = (i) => (i.scu != null ? `${Number(i.scu.toFixed(3))} SCU ${i.name}` : `${i.count ?? ''} ${i.name}`.trim());
/** What the large line has to say for an answer of the service, word for word. The article is left to the page. */
const LINE = {
  buy: (m) => (m.instead ? ['Buy ', `${m.instead.name} instead for ${n(m.shop.price)} aUEC`] : [`Buy it for ${n(m.shop.price)} aUEC`]), nojob: (m) => LINE.buy(m), machine: (m) => LINE.buy(m), better: (m) => ['Buy ', m.better.name, ` for ${n(m.better.offer.price)} aUEC`], fitted: (m) => [m.fitted.id === m.entryId ? 'has one already' : `Buy nothing, the ${m.fitted.name} in your ship is as good`],
  make: (m) => [`Make it for ${n(m.make)} aUEC`, `instead of ${n(m.shop.price)}`], part: (m) => [m.make > 0 ? `Make it for ${n(m.make)} aUEC` : 'Make it from', ...m.missing.map(NEEDS)], only: (m) => (m.make == null ? ['Make it yourself'] : LINE.part(m)),
  get: ({ get }) => ({ old: [`Buy it for about ${n(get.offer?.price ?? 0)} aUEC`], listed: ['In shops, price not known'], trade: ['Trade it with Wikelo'], nobody: ['Nobody knows how to get this'] })[get.how] ?? [''],
};
test('the answer is true in every case', { skip }, async () => {
  const { list, rows } = await many(); assert.equal(rows.length, 1709); assert.deepEqual([...new Set(list.map((x) => x.answer))].sort(), ['better', 'buy', 'fitted', 'get', 'machine', 'make', 'nojob', 'only', 'part']);
  for (const { answer, m, big, left, all, main } of list) {
    if (m.answer !== answer) assert.ok(m.answer === 'fitted' ? m.fitted : m.better, m.name); for (const part of LINE[m.answer](m)) assert.ok(big.includes(part), `${answer}, ${m.name}: "${part}" is not in "${big}"`); assert.equal(main.length, 1, `${m.name}: ${main.join(' | ')}`);
    assert.doesNotMatch(all, /undefined|null|NaN|\[object/, m.name); assert.ok(left.startsWith(`${m.name.replace(/\s+/g, ' ')} `), left); if (m.answer === 'only') assert.match(left, /No shop sells it|only report from a shop|nobody has reported a price|sold out/, m.name);
  }
});
test('with everything at home the answer is to make it now', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.huracan}`, { before: async (api) => { await api.setOwned(BP.huracan, true); await api.setFabricator(true); for (const i of api.makeOrBuy(BP.huracan).buy) await api.addStash(i.name, 'Lorville', i.scu); } });
  assert.equal(page.data.m.answer, 'now'); assert.match(page.big, / Make it now$/); assert.match(page.region('left'), /It takes 19 minutes 30 seconds at your fabricator\./); assert.equal(page.main, 'See how to make it'); await page.press('See how to make it'); assert.equal(page.main, 'Start the clock');
  assert.match(page.region('right'), /How to make it You have the blueprint .*Take 1\.24 SCU of your Agricium along It lies in Lorville/); assert.doesNotMatch(page.region('right'), /Buy a box|Buy a fabricator/);
  await page.press('Start the clock', { inside: page.root }); assert.deepEqual(page.calls('addTimer')[0], ['Huracan is ready', 19.5, true]); assert.equal(page.said, 'The helper tells you when the Huracan is ready.'); assert.deepEqual(page.note.button.go, ['progress', { tab: 'timers' }]);
});
test('nobody is sent to make what a shop has for less', { skip }, async () => {
  const s38 = await open(`blueprints?id=${BP.s38}`); assert.match(s38.big, / Buy it for 784 aUEC at /); assert.match(s38.region('left'), /Making one costs 9,885 aUEC/); const { entryId } = s38.data.b; await s38.press(s38.main); assert.equal(s38.went.screen, 'way'); assert.deepEqual(s38.went.buy, { id: entryId, count: 1 });
  const force = await open(`blueprints?id=${BP.fullforce}`); assert.match(force.big, / Buy a Trommel, it gives \d+% more power, for [\d,]+ aUEC /); for (const { big, main, m, m: { answer } } of (await many()).list) if (['buy', 'nojob', 'better', 'machine'].includes(answer)) { assert.doesNotMatch(big, / Make /, m.name); assert.match(main[0], /^Show the (way|shop)/, m.name); }
});
test('the fabricator is part of the sum until it is ticked', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.maxlift}`, { before: () => {} }); const { m } = page.data; assert.match(page.big, new RegExp(`Buy it for ${n(m.shop.price)} aUEC at `)); assert.match(page.region('left'), /Making one costs 7,\d+ aUEC and 3 Dolivine, and you need a fabricator, 100,000 once\./);
  await page.press('I have a fabricator'); assert.deepEqual(page.calls('setFabricator'), [[true]]); await page.news('book'); assert.match(page.big, new RegExp(`Make it for ${n(m.make)} aUEC and 3 Dolivine$`)); assert.doesNotMatch(page.region('left'), /100,000/); assert.equal(page.main, 'See the job that gives it');
  const counts = (fab) => { const c = {}; for (const r of fab) c[r.answer] = (c[r.answer] ?? 0) + 1; return c; }; const { rows } = await page.api.blueprints({ limit: Infinity }); const own = counts(rows); assert.equal(Object.values(own).reduce((a, b) => a + b, 0), 1709); assert.equal(own.machine, undefined);
});
test('this page never contradicts My ship', { skip }, async () => {
  const huracan = await open(`blueprints?id=${BP.huracan}`); assert.match(huracan.big, / Buy a Hemera, it jumps 7% faster, for 168,000 aUEC at /); const { api } = huracan; const plan = await api.shipPlan(SHIP.cutlass, {}); const { rows } = await api.blueprints({ limit: Infinity }); let seen = 0;
  for (const { best } of plan.groups) { const own = best && rows.find((r) => r.entryId === best.id)?.uuid; if (!own) continue; seen++; const { big, left } = await sheet(huracan, own); assert.doesNotMatch(big, /Buy an? .+ (?:instead|, it )/, big); assert.doesNotMatch(left, /For your ship the/, best.name); }
  assert.ok(seen >= 2, String(seen));
});
test('the first missing thing is the main button', { skip }, async () => {
  const none = await open(`blueprints?id=${BP.agni}`); assert.equal(none.main, 'See the job that gives it'); await none.press(none.main); assert.deepEqual([none.went.screen, none.went.tab, none.went.id], ['jobs', 'job', none.data?.m?.first.job.uuid ?? none.went.id]);
  const plan = await open(`blueprints?id=${BP.agni}`, { before: (api) => api.setOwned(BP.agni, true) }); const { m } = plan.data; assert.equal(m.first.what, 'material'); assert.equal(plan.main, `Show the way to ${m.first.offer.short}`); await plan.press(plan.main); assert.deepEqual(plan.went, { screen: 'way', place: m.first.offer.place, system: m.first.offer.system, buy: { id: m.first.entryId, count: m.first.load } });
  const all = await open(`blueprints?id=${BP.agni}`, { before: async (api) => { await api.setOwned(BP.agni, true); for (const i of api.makeOrBuy(BP.agni).buy) await api.addStash(i.name, 'Lorville', i.scu); } }); assert.equal(all.data.m.first.what, 'fabricator'); assert.match(all.main, /^Buy a fabricator at /); await all.press(all.main); assert.equal(all.went.buy.id, m.fabricator.id);
});
test('quality 500 changes nothing, 1,000 the most', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.maxlift}`); assert.doesNotMatch(page.region('right'), /[+−]\d+%/); const at = async (quality) => { await page.type('Quality of all materials', quality); return page.region('right'); };
  assert.match(await at(1000), /Agricium .*beam force \+20% .*Volume and beam force 20% better/); assert.match(await at(0), /beam force −20% .*Volume and beam force 20% worse/); assert.match(await at(800), /beam force \+12% /); assert.doesNotMatch(await at(500), /[+−]\d+%|better,|worse/);
});
test('two parts on one number are not added up', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.maxlift}`); await page.type('Quality of all materials', 1000); const right = page.region('right'); assert.match(right, /Case reach \+10% .*Aperture Iris volume \+20% reach \+10%/); assert.match(right, /reach and reach at full force 10% better from each of two parts/); assert.doesNotMatch(right, /reach.{0,24} (?:20|21)%/);
  const [knife] = (await page.api.blueprints({ q: 'FSK-8 Combat Knife', limit: 1 })).rows; const two = await open(`blueprints?id=${knife.uuid}`); await two.type('Quality of all materials', 1000); assert.match(two.region('right'), /Damage 5% better from the frame and 15% better from the grip/);
});
test("a lowest quality can't be undercut", { skip }, async () => {
  const bare = await open(`blueprints?id=${BP.least}`); assert.match(bare.region('right'), /Stileron .*quality 700 or better .*Better than that changes nothing\./); assert.equal(bare.root.querySelector('input'), null);
  const real = await bare.api.blueprintMore(BP.maxlift); const page = await open(`blueprints?id=${BP.maxlift}`, { answers: { blueprintMore: () => ({ ...real, parts: real.parts.map((p, i) => ({ ...p, options: p.options.map((o) => ({ ...o, minQuality: i ? null : 700 })) })) }) } });
  const slider = page.root.querySelector('input'); assert.equal(slider.value, '700'); assert.match(page.region('right'), /quality 700 or better/); await page.type('Quality of all materials', 300); assert.equal(slider.value, '700'); assert.match(page.region('right'), /beam force \+8%/); assert.doesNotMatch(page.region('right'), /−\d+%/);
});
test('"always this one" only when the job gives nothing else', { skip }, async () => {
  const { api } = await open('blueprints'); const { rows } = await api.blueprints({ show: 'jobs', limit: Infinity }); let always = 0; let one = 0; let run = 0;
  for (const r of [...rows.filter((x) => x.always).slice(0, 4), ...rows.filter((x) => !x.always).filter((_, i) => i % 70 === 0)]) { const page = await open(`blueprints?id=${r.uuid}`); const [job] = page.data.jobs; const card = page.region('cards'); if (!job) continue; if (job.of === 1 && job.chance >= 100) { always++; assert.match(card, /always this one/, r.name); } else { assert.doesNotMatch(card, /always this one/, r.name); if (job.of > 1) { one++; assert.match(card, new RegExp(`1 of ${job.of}\\b`), r.name); } else run++; } }
  assert.ok(always >= 3 && one >= 5, JSON.stringify([always, one, run]));
});
test('the slider speaks', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.maxlift}`); const slider = page.root.querySelector('input'); await page.type('Quality of all materials', 800); assert.equal(slider.getAttribute('aria-valuetext'), '800, Volume and beam force 12% better, reach and reach at full force 6% better from each of two parts'); assert.equal(slider.getAttribute('aria-label'), 'Quality of all materials');
  await page.type('Quality of all materials', 500); assert.equal(slider.getAttribute('aria-valuetext'), '500'); await page.press('Focus Zone Plate'); assert.ok([...page.root.querySelectorAll('input')].some((x) => x.getAttribute('aria-label') === 'Quality of Agricium')); await page.type('Quality of Agricium', 1000); assert.match(page.region('right'), /beam force \+20%/); assert.doesNotMatch(page.region('right'), /volume \+/); await page.press('All the same again'); assert.doesNotMatch(page.region('right'), /[+−]\d+%/);
});
test('nothing of today is gone', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.maxlift}`); const { b, m, more } = page.data; for (const i of b.ingredients) assert.ok(page.region('right').includes(i.name), i.name); assert.match(page.region('right'), /0\.04 SCU, box of 1 7,144 at the shop "Rust", Dunboro .*3 pieces no shop, mine it by hand, Calliope/); assert.ok(page.text.includes(n(m.shop.price))); assert.match(page.region('cards'), /The blueprint comes from .*Covalex .*always this one/);
  if (!/Shops pay up to/.test(page.region('foot'))) await page.press('What it can do'); await page.press('Taking one apart'); const foot = page.region('foot'); assert.match(foot, new RegExp(`Shops pay up to ${n(b.item.sell.price)} aUEC for one`)); assert.ok(more.back.items.every((i) => foot.includes(`${i.scu} SCU ${i.name}`))); assert.match(foot, /You get back half/);
  for (const x of ['I have the blueprint', 'I have a fabricator', 'Add to goals', 'Prices and numbers', 'How to make it']) assert.ok(page.presses.includes(x), x); await page.press('Prices and numbers'); assert.deepEqual(page.went, { screen: 'gear', id: b.entryId });
  const drive = await open(`blueprints?id=${BP.huracan}`); await drive.press('What it can do'); assert.match(drive.region('foot'), /Huracan Hemera In the shop Odyssey In your ship .*Starts in 7\.2 s 6\.2 s best 6\.9 s Ready again in 16\.2 s .*Fuel \d+% less .*It is grade B\./); assert.doesNotMatch(drive.region('foot'), /Spool|Cooldown|0\.00/); assert.match(drive.region('cards'), /The blueprint comes from 3 jobs/); await drive.press(drive.presses.find((x) => /^Show \d more$/.test(x))); assert.equal(drive.rows('jobs').length, 3); assert.equal(drive.rows('jobs').filter((x) => /\d+ min pays ~?[\d,]+/.test(x)).length, 3); await drive.press(drive.rows('jobs')[2]); assert.equal(drive.went.id, drive.data?.jobs?.[2].uuid ?? drive.went.id);
  const dug = await open(`blueprints?id=${BP.maxlift}`); await dug.press('Dolivine'); assert.equal(dug.went.screen, 'mine'); assert.equal(dug.went.tab, 'ore');
});
test('the tick and the goal can be taken back', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.huracan}`, { before: () => {} }); await page.press('I have the blueprint'); await page.news('book'); assert.equal(page.said, 'The Huracan is on your list.'); assert.doesNotMatch(page.region('cards'), /comes from/); await page.note.undo(); await page.news('book'); assert.match(page.region('cards'), /comes from 3 jobs/); assert.equal(page.api.blueprint(BP.huracan).owned, false);
  await page.press('Add to goals'); assert.deepEqual(page.calls('addGoalFrom'), [['blueprint', BP.huracan]]); assert.equal(page.said, 'It is on your goals.'); await page.news('book'); assert.ok(page.presses.includes('On your goals')); await page.press('On your goals'); assert.deepEqual([page.went.screen, page.went.tab], ['progress', 'goal']); assert.equal(page.went.id, page.api.goals().own.at(-1).id);
});
test('the steps lead from the job to the clock', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.agni}`); await page.press('How to make it'); await page.press(page.presses.find((x) => / more steps$/.test(x))); const right = page.region('right'); const { m, jobs } = page.data; const at = (x) => { const i = right.indexOf(x); assert.ok(i >= 0, `${x}: ${right}`); return i; };
  const order = [at(`Take the job "${jobs[0].title}"`), at('Finish it and watch for the message "Received Blueprint"'), ...m.buy.slice(0, 1).map((i) => at(i.name)), at('Buy a fabricator for your hangar')]; assert.deepEqual(order, [...order].sort((a, b) => a - b)); assert.doesNotMatch(page.region('left'), /The shop asks|Making saves/); await page.press('How to make it'); assert.match(page.region('right'), /^Made from/);
  const guided = await open(`blueprints?id=${BP.agni}`, { guided: true }); assert.match(guided.region('right'), /^How to make it/); const shop = await open(`blueprints?id=${BP.s38}`, { guided: true }); assert.match(shop.region('right'), /^Made from/);
});
test('what is missing on this page is said', { skip }, async () => {
  const gone = await open('blueprints?id=nothing'); assert.equal(gone.big, 'That blueprint is no longer in the data'); await gone.press('Back to the list'); assert.deepEqual(gone.went, { screen: 'blueprints', show: 'all' });
  const down = await open(`blueprints?id=${BP.huracan}`, { answers: { blueprintMore: () => ({ parts: [], back: null, missions: [], error: 'the site is down' }) } }); assert.match(down.region('right'), /What the quality changes could not be looked up: Star Citizen Wiki\. Try again/); assert.match(down.region('right'), /Agricium/); const times = down.calls('blueprintMore').length; await down.press('Try again'); assert.equal(down.calls('blueprintMore').length, times + 1); assert.match(down.region('right'), /Try again/); assert.match(down.region('cards'), /3 jobs give it, but the list of them is not there yet/);
  const off = await open(`blueprints?id=${BP.huracan}`, { answers: { blueprintMore: () => ({ parts: [], back: null, missions: [], error: 'offline' }) } }); assert.match(off.region('right'), /No internet, so what the quality changes is missing\. Try again/); assert.doesNotMatch(off.region('right'), /Wiki/); assert.equal(off.scene, 'space');
  const waits = await open(`blueprints?id=${BP.colossus}`, { answers: { blueprintMore: () => null } }); assert.match(waits.region('right'), /Looking up the parts and the jobs\. That takes a few seconds\./); assert.match(waits.big, / Buy an Atlas instead for /); assert.doesNotMatch(waits.text, /comes from/);
  const search = await open(`blueprints?id=${BP.huracan}`); assert.deepEqual(search.find('tungsten').map((x) => x.name), ['Tungsten']); assert.ok(search.find('courier').length >= 1); assert.deepEqual(search.find('zzzz') ?? [], []);
});
test('until somebody has looked up the own ship the page says so', { skip }, async () => {
  const { api } = await open('blueprints'); const m = api.makeOrBuy(BP.huracan); const ship = { id: SHIP.golem, name: 'Golem' }; let there = false; const makeOrBuy = () => ({ ...m, unasked: there ? null : { ...ship, id: SHIP.titan } });
  const page = await open(`blueprints?id=${BP.huracan}`, { answers: { makeOrBuy: () => ({ ...m, unasked: ship }), shipPlan: () => null } }); assert.match(page.region('left'), /Looking up what fits your Golem\. That takes a few seconds\./); assert.deepEqual(page.calls('shipPlan')[0], [SHIP.golem]);
  const ready = await open(`blueprints?id=${BP.huracan}`, { answers: { makeOrBuy, shipPlan: () => { there = true; return { groups: [] }; } } }); assert.doesNotMatch(ready.region('left'), /Looking up/); assert.match(ready.big, / Buy a Hemera, it jumps 7% faster, for /);
});
test('two slow questions come to rest', { skip }, async () => {
  const { api } = await open('blueprints'); const m = api.makeOrBuy(BP.huracan); const slow = (x) => async () => { const until = performance.now() + 400; while (performance.now() < until) await new Promise((done) => { setImmediate(done); }); return x; }; let on = true; const answers = { makeOrBuy: () => ({ ...m, unasked: { id: 'ship|slow', name: 'Golem' } }), shipPlan: slow({ groups: [] }), blueprintMore: slow({ parts: [], back: null, missions: [], error: 'the site is down' }) };
  const page = await Promise.race([open(`blueprints?id=${BP.agni}`, { answers }), (async () => { const until = performance.now() + 20000; while (on && performance.now() < until) await new Promise((done) => { setImmediate(done); }); return null; })()]); on = false; assert.ok(page, 'the page asks and asks'); const looks = page.calls('shipPlan').filter(([, o]) => !o?.saved); assert.equal(looks.length, 1, 'what is only read out of the saved list does not count'); assert.equal(page.calls('blueprintMore').length, 1); assert.match(page.region('right'), /could not be looked up/);
});
test('the steps never send anybody to a job that is not open to them, and every illegal job says so', { skip }, async () => {
  const page = await open(`blueprints?id=${BP.huracan}`); const { rows } = await page.api.blueprints({ limit: Infinity }); let bad = 0; const found = new Map();
  for (const r of rows.filter((x) => x.missionCount).filter((x, i) => i % 9 === 0)) {
    const s = await sheet(page, r.uuid); const { job } = s.m.first ?? {}; if (!job) continue; if (!s.m.owned && ['ask', 'no'].includes(job.can)) found.set(job.can, [...(found.get(job.can) ?? []), r]);
    if (s.m.answer !== 'now' && job.uuid && (await page.api.mission(job.uuid)).illegal) { bad++; assert.match(s.all, /Illegal|is illegal/, r.name); }
  }
  assert.ok(bad > 0, `illegal ${bad}`); const shut = [...found.values()].flatMap((list) => list.slice(0, 5)); assert.ok(shut.length > 4, `shut ${shut.length}`);
  for (const r of shut) { const one = await open(`blueprints?id=${r.uuid}`); if (!one.presses.includes('How to make it')) continue; await one.press('How to make it'); assert.match(one.region('right'), /^How to make it 1 Now (?:Tell the helper your ranks|Check first if you can take the job|Get )/, r.name); }
});
test('an address with a list or an order nobody knows shows a list all the same', { skip }, async () => {
  for (const address of ['blueprints?show=nonsense', 'blueprints?show=worth&sort=nonsense']) { const page = await open(address); assert.ok(page.rows().length > 3, address); assert.doesNotMatch(page.text, /undefined|NaN|null|nonsense/, address); }
});
test('three things stand side by side, and the page says what it left out', { skip }, async () => {
  const four = await open(`ships?compare=${[SHIP.cutlass, SHIP.vulture, SHIP.prospector, SHIP.golem]}`); assert.match(four.region('left'), /Three fit side by side, so one more is left out\./); assert.ok(!four.presses.includes('One more'));
  const two = await open(`ships?compare=${[SHIP.cutlass, SHIP.vulture]}`); assert.doesNotMatch(two.region('left'), /left out/); assert.ok(two.presses.includes('One more'));
});
test('every price on the start and on a page has its age', { skip }, async () => {
  for (const address of ['blueprints', `blueprints?id=${BP.huracan}`, `blueprints?id=${BP.maxlift}`]) for (const options of [{}, { game: 'rough' }]) {
    const page = await open(address, options); const { m, best } = page.data; assert.ok(page.root.querySelectorAll('.age, i.dot').length >= (m ?? best).buy.length, `${address}: ${page.text}`);
  }
});
test('legal jobs only: what is hidden is counted, and one press shows it with its word', { skip }, async () => {
  const lawful = await open('blueprints?show=open', { before: () => {} }); const { hidden, total } = lawful.data; assert.ok(hidden > 0); assert.match(lawful.region('cards'), new RegExp(`${hidden} more from illegal jobs are hidden\\.`)); assert.ok(lawful.data.rows.every((r) => !r.illegal));
  await lawful.press('Show them'); assert.deepEqual(lawful.calls('setSettings'), [[{ legalOnly: false }]]); const free = await open('blueprints?show=open', { settings: { legalOnly: false } }); assert.equal(free.data.total, total + hidden); const [bad] = free.data.rows.filter((r) => r.illegal); assert.match((await open(`blueprints?show=open&q=${encodeURIComponent(bad.name)}`, { settings: { legalOnly: false } })).rows().join(), /Illegal/);
});
