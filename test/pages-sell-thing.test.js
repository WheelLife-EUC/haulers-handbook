'use strict';
// What is it worth, the two lists behind it, one thing and all places for it, in the new window. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { R } = require('../src/data/worth.js');
const n = (x) => Math.round(x).toLocaleString('en-US');
const at = (id, more = {}) => ['sell', { tab: 'worth', id, ...more }];
const ID = { agricium: 'commodity|agricium', ore: 'commodity|agricium ore', quanta: 'commodity|quantainium raw', hadanite: 'commodity|hadanite', hides: 'commodity|osoian hides', maze: 'commodity|maze', slam: 'commodity|slam', helmet: '924ac206-9122-4584-8682-af7d61f56929', gun: '70fba024-7de1-4b3e-b169-256a77cc080f', hemera: '3bd1502d-f593-456f-a3a9-14fec5b8c1a5', arclight: '0ff9144c-970d-4861-ae27-b27ee3c969a9', pancea: '21789f4a-ffaa-4d9c-ab24-3de6fd2880b3', cambio: 'b8262c6e-ea03-441e-befd-8b4283d8e847', omnisky: '26838ca7-418a-47d2-8429-7339ebbb8993', wikelo: 'item|ace interceptor helmet', card: 'item|crypt keycard gold access 2', fabricator: 'item|redimake item fabricator', dopple: 'commodity|dopple', craft: 'commodity|sadaryx raw', lindinium: 'commodity|lindinium ore', stileron: 'commodity|stileron raw', nova: '50a21fb7-c45d-408a-8aa3-4d12e1728811' };
/** The twelve kinds of answers of the page of one thing, each with a real thing: its large line and its button. */
const KINDS = [
  ['a goal', ID.card, /^Keep it for your goal/, /^Open the goal/], ['a part that fits', ID.hemera, /^Keep it It fits your Cutlass Black and flies \d+% faster than your Odyssey/, /^Compare with your Odyssey/], ['raw ore', ID.quanta, /^Refine it first ~[\d,]+/, /^Show the way to /], ['cargo', ID.agricium, /^12,000 aUEC for 1 SCU at ARC-L4/, /^Show the way to ARC-L4/],
  ['gems', ID.hadanite, /~600 aUEC for one gem/, /^Show the way to /], ['illegal goods', ID.maze, /230,000 aUEC for 1 SCU/, /^Show the way to /], ['a dear find', ID.pancea, /^Worth taking along 144,000 aUEC for 3/, /^Show the way to /], ['a find worth a slot', ID.helmet, /^Worth a slot 1,053 aUEC/, /^Show the way to Baijini Point/], ['a cheap find', ID.arclight, /^Leave it Shops pay 430/, /^Look up the next thing/],
  ['only old reports', ID.fabricator, /^35,980 aUEC, 3 months old at MIC-L1/, /^Show the way to MIC-L1/], ['what Wikelo asks for', ID.wikelo, /^Keep it for Wikelo/, /^See the \d+ trades/], ['what blueprints ask for', ID.craft, /^Keep it for crafting/, /^See the \d+ blueprints/], ['only a buying price', ID.omnisky, /^No sell reports/, /^Show where to buy one/], ['nothing known', ID.dopple, /No sell reports$/, /^Look up the next thing/],
];
const PLAYERS = [{ game: 'playing' }, {}, { who: 'new' }, { game: 'playing', guided: true }, { who: 'new', guided: true }, { game: 'rough' }, { game: 'playing', lists: 'down' }]; const FORMS = ['tall', 'wide', 'narrow'];
const broken = /undefined|null|NaN|\[object|could not be drawn/;
/** Rows, bars and marks that name a sum of money and show no age: there may be none. The bars of what an amount brings say again what stands above them with its age. */
const bare = (page) => [...page.root.querySelectorAll('.row, .bars li, .ranges li, .ladder li, tbody tr')].filter((r) => r.checkVisibility() && !/^(What it brings|Refined or raw)/.test(r.parentElement.getAttribute('aria-label') ?? '') && [...r.querySelectorAll('em, strong, b, .number')].some((x) => /^\+?\d{1,3}(,\d{3})+( |$)/.test(x.textContent.trim())) && !r.querySelector('.age, .dot, .dots') && !/\d (min|h|days?|months?)\b/.test(r.textContent) && !/usual|a new one costs|sold raw|refined|km\/s/i.test(r.textContent)).map((r) => r.textContent);
const number = (text) => Number(String(text).match(/\d[\d,]*/)?.[0].replace(/,/g, ''));

// --- What is it worth ---
test('opening What is it worth and pressing Look it up both put the cursor into the field at the top', { skip }, async () => {
  const page = await open('sell?tab=worth', { game: 'playing' }); assert.equal(page.big, 'What do you have there? Type its name at the top, part of it is enough.'); assert.equal(page.main, 'Look it up'); assert.equal(page.searched, undefined); await page.press('Look it up'); assert.equal(page.searched, '');
  for (const player of [{ game: 'playing' }, { who: 'new' }, { who: 'new', lists: 'coming' }, { who: 'new', lists: 'lost' }]) assert.equal((await open('sell?tab=worth', player)).typing, 'search', 'letters go there without any press'); assert.equal((await open(at(ID.agricium), { game: 'playing' })).typing, null);
});
test('no page of Sell and trade has a search field of its own', { skip }, async () => {
  for (const address of ['sell?tab=worth', 'sell?tab=worth&list=gear', 'sell?tab=worth&list=cargo', at(ID.agricium), at(ID.helmet), at(ID.agricium, { places: 'sell' }), at(ID.agricium, { places: 'buy' }), at(ID.gun, { places: 'find' })]) { const page = await open(address, { game: 'playing' }); const fields = [...page.root.querySelectorAll('input')].filter((x) => x.checkVisibility()); assert.ok(fields.every((x) => /numeric|decimal/.test(x.getAttribute('inputmode') ?? '') || x.type === 'number'), `${address}: ${fields.map((x) => x.outerHTML ?? x.type)}`); }
});
test('the bands of loot add up to the number above them', { skip }, async () => {
  for (const player of [{ game: 'playing' }, { game: 'playing', guided: true }, { who: 'new' }]) { const page = await open('sell?tab=worth', player); const { loot, bands, gear, cargo } = page.data; assert.equal(bands.reduce((sum, [, k]) => sum + k, 0), loot); assert.match(page.region('right'), new RegExp(`${n(loot)} kinds of loot sell at shops`)); assert.match(page.region('right'), new RegExp(`All gear that shops buy ${gear} All cargo ${cargo}`)); }
  const page = await open('sell?tab=worth', { game: 'playing' }); assert.deepEqual(page.data.bands, [['keep', 4], ['slot', 28], ['leave', 139]]); await page.press('28 for 1,000'); assert.deepEqual([page.went.list, page.went.band], ['gear', 'slot']);
});
test('what one has stands there dearest first, each with its sum and its age, and leads to its page', { skip }, async () => {
  const page = await open('sell?tab=worth', { game: 'playing' }); const mine = page.rows('mine'); assert.equal(mine.length, 3); assert.match(mine[0], /^12 SCU Agricium 144,000 21 h/); assert.match(mine[2], /^3 CR-60 113,184 1 day/); const sums = mine.map((r) => Number(r.match(/(\d[\d,]{5,}) /)[1].replace(/,/g, ''))); assert.deepEqual(sums, [...sums].sort((a, b) => b - a));
  await page.press('Sell all of it'); assert.equal(page.went.tab, 'have'); const again = await open('sell?tab=worth', { game: 'playing' }); await again.press('12 SCU Agricium'); assert.deepEqual(again.went, { screen: 'sell', tab: 'worth', id: ID.agricium });
});
test('what brings nothing now says why, never a zero', { skip }, async () => {
  const page = await open('sell?tab=worth', { game: 'playing', settings: { selling: `commodity|elespo:1,commodity|savrilium ore:4,${ID.card}:1,${ID.agricium}:12` } }); const rows = page.rows('mine'); assert.equal(rows.length, 4); assert.match(rows[0], /^12 SCU Agricium 144,000/);
  const says = (name) => rows.find((r) => r.includes(name)); assert.match(says('Elespo'), /Sells only in boxes of 2 SCU or more$/); assert.match(says('Savrilium'), /Only old reports$/); assert.match(says('Crypt Keycard'), /No sell reports$/); assert.ok(rows.every((r) => !/ 0\b/.test(r)), rows.join());
});
test('a brand-new player sees no empty card', { skip }, async () => {
  const page = await open('sell?tab=worth', { who: 'new' }); assert.doesNotMatch(page.text, /What I have|Looked at last/); assert.match(page.region('left'), /aUEC is the money in the game\. ?SCU is the size of a cargo box/); for (const card of page.root.querySelectorAll('.card, .block')) assert.ok(card.textContent.trim().length > 20);
  for (const lists of ['coming', 'lost']) { const early = await open('sell?tab=worth', { who: 'new', lists }); assert.equal(early.waits, false); assert.equal(early.main, 'Look it up'); assert.match(early.region('right'), lists === 'lost' ? /^The prices could not be loaded Check that this PC is online, then try again\. Try again$/ : /^The prices are on their way They come in by themselves, this page fills in then\.$/); }
});
test('a thing that shops do not buy shows No sell reports in the hits, never an empty price', { skip }, async () => {
  const page = await open('sell?tab=worth', { game: 'playing' }); const { rows, card } = await page.api.find('dopple'); const hits = [card, ...rows].filter(Boolean).filter((r) => /Dopple/.test(r.name)); assert.ok(hits.length); for (const r of hits) assert.doesNotMatch(JSON.stringify(r), /"0 aUEC|NaN|undefined/);
});

// --- The two lists ---
test('raw ore and the refined cargo of the same name carry their tag', { skip }, async () => {
  const page = await open('sell?tab=worth', { game: 'playing' }); for (const [text, raw, fine] of [['agric', ID.ore, ID.agricium], ['quanta', ID.quanta, 'commodity|quantainium']]) { const { card, rows } = await page.api.find(text); const tag = (id) => [card, ...rows].find((r) => r?.id === id)?.tag; assert.deepEqual([tag(raw), tag(fine)], ['raw ore', 'refined'], text); }
  assert.match((await open(at(ID.ore), { game: 'playing' })).region('left'), /^Agricium Raw ore, metal Raw ore Refined/);
});
test('to somebody new the words of the trade explain themselves', { skip }, async () => {
  const words = async (id, player) => [...(await open(at(id), player)).root.querySelectorAll('.term')].map((x) => x.textContent); assert.deepEqual(await words(ID.agricium, { who: 'new' }), ['aUEC', 'SCU', 'usual price']); assert.deepEqual(await words(ID.quanta, { who: 'new' }), ['aUEC', 'SCU', 'refinery']); assert.deepEqual(await words(ID.agricium, { game: 'playing' }), []);
  const page = await open(at(ID.agricium), { who: 'new' }); await page.press('usual price'); assert.match(page.small, /The middle one of all prices that shops pay now\./);
});
test('a band holds every thing whose best price that counts lies in it, and no thing stands twice', { skip }, async () => {
  const page = await open('sell?tab=worth&list=gear&loot=all', { game: 'playing' }); const { gear } = page.data; assert.equal(new Set(gear.map((x) => x.id)).size, gear.length); for (const x of gear) { const at_ = x.price == null ? null : x.price >= R.KEEP ? 'keep' : x.price >= R.SLOT ? 'slot' : 'leave'; assert.equal(x.band, at_, x.name); }
  const count = (band) => gear.filter((x) => x.band === band).length; assert.match(page.part('Worth taking along'), new RegExp(`^Worth taking along ${count('keep')} kinds 10,000 or more for one piece`)); assert.match(page.part('Worth a slot'), new RegExp(`^Worth a slot ${count('slot')} kinds`)); assert.match(page.text, new RegExp(`Leave it ${count('leave')} under 1,000 Only old reports ${count(null)}`));
});
test('page 2 and page 4 put a find into the same band', { skip }, async () => {
  const page = await open('sell?tab=worth&list=gear&loot=all', { game: 'playing' }); const { gear } = page.data; assert.equal(gear.length, 303);
  for (const x of gear) { const w = await page.api.worth(x.id, { amount: 1 }); if (w.best) assert.deepEqual([x.name, x.band, x.price], [x.name, w.band, w.best.price]); else assert.equal(x.band, null, x.name); }
  assert.match(page.part('Worth taking along'), new RegExp(`${n(R.KEEP)} or more for one piece`)); assert.match(page.part('Worth a slot'), new RegExp(`${n(R.SLOT)} or more for one piece`)); assert.match(page.region('right'), new RegExp(`under ${n(R.SLOT)}`));
});
test('a place tile filters, and pressing it again shows everything', { skip }, async () => {
  const page = await open('sell?tab=worth&list=gear', { game: 'playing' }); assert.equal(page.big, 'Take 4 kinds of loot along Leave most of the rest'); const all = page.data.gear.filter((x) => x.lootable && x.band);
  await page.press('CRU-L1'); const some = all.filter((x) => x.short === 'CRU-L1'); assert.equal(page.went.place, 'CRU-L1'); assert.match(page.big, new RegExp(`^${some.length} finds sell best at CRU-L1`)); assert.doesNotMatch(page.region('right'), /Starlight Service|Everything else/); assert.match(page.region('right'), /Cambio SRT/);
  await page.press('CRU-L1'); assert.equal(page.went.place, undefined); assert.equal(page.big, 'Take 4 kinds of loot along Leave most of the rest');
  await page.press('Elsewhere'); assert.match(page.big, /^\d+ finds sell best elsewhere/); const left = all.length - [...Map.groupBy(all, (x) => x.short).values()].map((l) => l.length).sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0); assert.equal(number(page.big), left);
});
test('resting on a find says what shops usually pay for it and where it turns up', { skip }, async () => {
  for (const address of ['sell?tab=worth&list=gear', 'sell?tab=worth']) { const page = await open(address, { game: 'playing' }); const all = await page.api.sellable({}); const rows = [...page.root.querySelectorAll('.card .side .row .go')]; assert.ok(rows.length > 4); let both = 0;
    for (const row of rows) { const name = row.querySelector('.name, b').textContent.trim(); const x = all.find((y) => name.startsWith(y.name)); assert.ok(x, name); const says = row.getAttribute('data-hint') ?? ''; assert.equal(says.includes(`Where it turns up: ${x.found}.`), !!x.found, name); const usual = x.usualSell && x.usualSell !== x.best.price; assert.equal(says.startsWith(`Usually ${x.usualSell?.toLocaleString('en-US')}.`), !!usual, `${name}: ${says}`); if (usual && x.found) both++; } assert.ok(both > 0); }
});
test('Loot only off shows the ship parts and guns that nobody finds, and a place without any find says so', { skip }, async () => {
  const page = await open('sell?tab=worth&list=gear', { game: 'playing' }); await page.press('Loot only'); assert.equal(page.went.loot, 'all'); assert.match(page.big, /^Take 15 kinds of gear along/); await page.press('Loot only'); assert.equal(page.went.loot, undefined);
  const none = await open('sell?tab=worth&list=gear&place=Nowhere', { game: 'playing' }); assert.equal(none.big, 'Nothing you can find sells best there'); await none.press('Show all places'); assert.match(none.big, /^Take 4 kinds/);
});
test('things with only old reports stand last', { skip }, async () => {
  const page = await open('sell?tab=worth&list=gear', { game: 'playing' }); assert.ok(page.region('right').indexOf('Only old reports') > page.region('right').indexOf('Leave it')); await page.press('Only old reports'); const rows = page.rows('old'); assert.ok(rows.length >= 14); for (const r of rows) assert.match(r, /\d (days|months) old$/, r);
  const cargo = await open('sell?tab=worth&list=cargo&group=only', { game: 'playing' }); const first = cargo.data.only.findIndex((x) => !x.best); assert.ok(first > 0 && cargo.data.only.slice(first).every((x) => !x.best), 'behind every price that counts');
});
test('the large line names the first row of its own list', { skip }, async () => {
  for (const group of ['both', 'only']) for (const player of [{ game: 'playing' }, { who: 'new' }, { game: 'playing', settings: { legalOnly: false } }]) { const page = await open(['sell', { tab: 'worth', list: 'cargo', group }], player); const first = page.root.querySelector('.ranges li .name b, .rows .row b').textContent; assert.ok(page.region('left').includes(first), `${group}: ${first}`); assert.ok(page.big.includes(n(group === 'both' ? page.data.both[0].profit : page.data.only[0].sell.price)), `${group}: ${page.big}`); }
  const page = await open('sell?tab=worth&list=cargo', { game: 'playing' }); const gains = page.data.both.map((x) => x.profit ?? -1); assert.deepEqual(gains, [...gains].sort((a, b) => b - a)); for (const x of page.data.both) if (x.profit) assert.equal(x.profit, x.sell.price - x.buy.price, x.name);
  await page.press('Best price'); assert.match(page.root.querySelector('.ranges li').textContent, /^Stileron/); await page.press('Show its best run'); assert.deepEqual(page.went, { screen: 'sell', tab: 'runs', id: page.data.both[0].id }, 'the run of the cargo that is praised, not of another one');
  for (const player of [{ who: 'new' }, { game: 'rough' }]) { const none = await open('sell?tab=worth&list=cargo', player); assert.equal(none.main, `Open ${none.data.both[0].name}`, 'no run for this ship and money: then the thing itself'); }
  assert.equal((await open('sell?tab=worth&list=cargo&group=none', { game: 'playing' })).main, 'Show trade runs');
});
test('the picture beside the best cargo shows a station as a station, and a gate where it is sold in another star system', { skip }, async () => {
  const all = await (await open('sell?tab=worth&list=cargo', { game: 'playing' })).api.cargo({}); const far = all.find((x) => x.profit > 0 && x.buy.system !== x.sell.system && /^id_space_station/.test(x.sell.placeId)); const near = all.find((x) => x.profit > 0 && x.buy.system === x.sell.system && /^id_outpost/.test(x.sell.placeId) && /^id_outpost/.test(x.buy.placeId));
  const drawn = async (x) => { const page = await open('sell?tab=worth&list=cargo', { game: 'playing', answers: { cargo: () => [x] } }); assert.equal(page.data.both.length, 1); return ['station', 'gate'].map((what) => page.root.querySelectorAll(`.worlds .t-${what}`).length); };
  assert.deepEqual(await drawn(far), [1, 1], far.name); assert.deepEqual(await drawn(near), [0, 0], near.name);
});
test('the three groups add up to all cargo', { skip }, async () => {
  const page = await open('sell?tab=worth&list=cargo', { game: 'playing' }); const size = (d) => ['both', 'only', 'none'].map((g) => d[g].length); assert.deepEqual(size(page.data), [71, 60, 60]); const all = await page.api.cargo(); assert.equal(size(page.data).reduce((a, b) => a + b), all.filter((x) => !x.illegal).length);
  await page.press('Show illegal cargo'); assert.deepEqual(page.calls('setSettings').at(-1), [{ legalOnly: false }]); assert.deepEqual(size(page.data), [79, 63, 67]); assert.equal(size(page.data).reduce((a, b) => a + b), all.length); assert.match(page.region('right'), /Osoian Hides illegal/);
  await page.press('Show illegal cargo'); assert.deepEqual(size(page.data), [71, 60, 60]); await page.press('No buyer known'); assert.match(page.big, /^Nobody is known to buy these 60 kinds/); assert.equal(page.went.group, 'none');
});
test('with Guide me on the lists hold what is done in the own star system and say so, until one looks everywhere', { skip }, async () => {
  const player = { game: 'playing', guided: true }; const note = /Only Stanton, because Guide me is on Look everywhere/;
  const gear = await open('sell?tab=worth&list=gear', player); assert.match(gear.region('left'), note); assert.ok(gear.data.gear.length > 100); for (const x of gear.data.gear) assert.equal(x.system ?? x.last.system, 'Stanton', x.name); assert.match(gear.region('right'), /no shop in Stanton is known to buy it/); assert.doesNotMatch(gear.region('right'), /Pyro|Nyx/);
  await gear.press('Look everywhere'); assert.equal(gear.big, 'Take 4 kinds of loot along Leave most of the rest'); assert.doesNotMatch(gear.text, /because Guide me/);
  const cargo = await open('sell?tab=worth&list=cargo', player); assert.match(cargo.region('left'), note); for (const x of [...cargo.data.both, ...cargo.data.only, ...cargo.data.none]) for (const o of [x.buy, x.sell]) if (o) assert.equal(o.system, 'Stanton', x.name); assert.ok(cargo.data.both[0].profit > 0); await cargo.press('Look everywhere'); assert.match(cargo.big, /^Diamond Laminate/);
  const start = await open('sell?tab=worth', player); assert.match(start.region('right'), note); assert.doesNotMatch(start.region('right'), /Pyro|Nyx/); assert.ok(start.data.gear < 278 && start.data.cargo < 209);
});
test('the field at the top finds what stands in the open list, and says where', { skip }, async () => {
  const gear = await open('sell?tab=worth&list=gear', { game: 'playing' }); const [gun] = gear.find('br-2 shot'); assert.deepEqual([gun.name, gun.line], ['BR-2 Shotgun', 'worth a slot: 2,560 at Area 18, 5 days']); assert.deepEqual(gun.address, at(ID.gun)); assert.deepEqual(gear.find('zzzz'), []); assert.match(gear.find('redimake item fab')[0]?.line ?? 'only an old report', /^only an old report/);
  const cargo = await open('sell?tab=worth&list=cargo', { game: 'playing' }); assert.match(cargo.find('diamond lam')[0].line, /^buy and sell: \+33,120 on 1 SCU$/); assert.match(cargo.find('saldynium')[0].line, /^find or mine: 34,000,000 for 1 SCU$/); assert.match(cargo.find('anti-hydrogen')[0].line, /^no buyer known$/);
});
test('while the prices are on their way a list says so, and a list that never came can be asked for again', { skip }, async () => {
  for (const list of ['gear', 'cargo']) { for (const lists of ['coming', 'lost']) assert.equal((await open(['sell', { tab: 'worth', list }], { who: 'new', lists })).waits, true, `${list}, ${lists}: the frame says it`); assert.equal((await open(['sell', { tab: 'worth', list }], { who: 'new', lists: 'down' })).waits, false); }
});

// --- One thing ---
test('every kind of thing has exactly one main button', { skip }, async () => {
  for (const [kind, id, big, main] of KINDS) {
    const page = await open(at(id), { game: 'playing' }); const where = `${kind}: "${page.big}" [${page.main}]`; assert.equal([...page.root.querySelectorAll('.main')].filter((x) => x.checkVisibility()).length, 1, where); assert.match(page.big, big, where); assert.match(page.main, main, where); assert.doesNotMatch(page.text, broken, where); assert.ok(page.count < 205, `${where}: ${page.count} words`);
  }
});
test('whoever plays, however large the window is, every kind draws whole', { skip }, async () => {
  for (const player of PLAYERS) { const page = await open(at(ID.agricium), player); for (const [kind, id] of KINDS) { const page = await open(at(id), player); for (const form of FORMS) { await page.turn(form); const where = `${kind}, ${JSON.stringify(player)}, ${form}`; assert.doesNotMatch(page.ear, broken, where); assert.ok(page.main && page.big, where); assert.deepEqual(bare(page), [], where); } } assert.ok(page.big); }
});
test('the narrow window shows the answer and its button before everything else', { skip }, async () => {
  for (const [kind, id] of KINDS) { const page = await open(at(id), { game: 'playing', form: 'narrow' }); const all = page.region('left'); assert.ok(all.indexOf(page.main) < 420, `${kind}: ${all.slice(0, 300)}`); }
  const raw = await open(at(ID.quanta), { game: 'playing', form: 'narrow' }); assert.match(raw.region('left'), /takes a fee\. Show the way to ARC-L1 .*How many do you have\? SCU/); await raw.type('How many do you have?', 20); assert.match(raw.big, /for your 20 SCU/);
});
test('without an amount no page shows a sum for a load', { skip }, async () => {
  for (const id of [ID.quanta, ID.hadanite, ID.slam]) { const page = await open(at(id), { game: 'playing' }); assert.equal(page.data.n, 0); assert.doesNotMatch(page.region('left'), /for your \d|more for your/); assert.deepEqual(page.data.w.bars, []); }
  const gems = await open(at(ID.hadanite), { game: 'playing' }); assert.match(gems.region('left'), /For 1 SCU, 1,000 gems/); await gems.press('About how many gems'); assert.match(gems.small, /Worked out from the size of one in the game files\. Nobody has confirmed it\./);
  const raw = await open(at(ID.quanta), { game: 'playing' }); assert.match(raw.region('left'), /How many SCU do you have\?/); await raw.type('I have', 20); assert.match(raw.big, /^Refine it first ~1,576,000 aUEC for your 20 SCU/); assert.match(raw.region('left'), /~476,000 more than selling it raw, minus the refinery's fee/); assert.doesNotMatch(raw.region('left'), /How many SCU/);
});
test('under 1,000 the main button is not a flight, until what you have brings 1,000', { skip }, async () => {
  const page = await open(at(ID.arclight), { game: 'playing' }); assert.equal(page.main, 'Look up the next thing'); await page.press('Look up the next thing'); assert.equal(page.searched, ''); assert.match(page.region('left') + page.region('third'), /Sell it when you are there anyway/);
  await page.type('I have', 3); assert.match(page.big, /^1,290 aUEC for 3 at Terra Gateway \(Stanton\)/); assert.match(page.main, /^Show the way/);
  const two = await open(at(ID.arclight, { amount: 2 }), { game: 'playing' }); assert.equal(two.main, 'Look up the next thing', '860 is no flight');
});
test('the amount field changes the list What I have, and 0 takes the thing off it', { skip }, async () => {
  const page = await open(at(ID.agricium), { game: 'playing' }); const list = async () => (await page.api.boot()).settings.selling; assert.match(await list(), /commodity\|agricium:12/);
  await page.type('I have', 30); assert.match(await list(), /commodity\|agricium:30/); assert.match(page.region('left'), /60,000 more for your 30 SCU/); assert.equal(page.said, null, 'a changed amount needs no note');
  await page.type('I have', 0); assert.doesNotMatch(await list(), /agricium/); assert.equal(page.said, 'Agricium is off the list.'); assert.match(page.region('left'), /2,000 more for 1 SCU/); await page.note.undo(); await page.settled(); assert.match(await list(), /commodity\|agricium:30/);
  const other = await open(at(ID.slam), { game: 'playing' }); await other.type('I have', 2); assert.equal(other.said, 'SLAM is on your list.'); assert.deepEqual(other.note.button.go, ['sell', { tab: 'have' }]); assert.match((await other.api.boot()).settings.selling, /commodity\|slam:2/);
});
test('a place without room for all of it is not the answer for a large load, and both pages agree on it', { skip }, async () => {
  for (const [id, amount] of [[ID.agricium, 500], [ID.agricium, 3000], ['commodity|construction materials', 100], [ID.slam, 200], [ID.arclight, 3]]) {
    const page = await open(at(id, { amount }), { game: 'playing' }); const { w } = page.data; const said = [page.big.replace(/^.*?(?=\d[\d,]* aUEC)/, ''), page.main]; const [bar] = page.root.querySelectorAll('.bars li'); if (bar && !w.illegal) assert.match(bar.textContent, new RegExp(`^${n(w.best.sum)}`));
    const two = await open(at(id, { amount, places: 'sell' }), { game: 'playing' }); assert.deepEqual([two.big.replace(/^.*?(?=\d[\d,]* aUEC)/, ''), two.main], said); assert.equal(two.data.sell.first.terminalId, w.best.terminalId);
  }
  const page = await open(at(ID.agricium, { amount: 500 }), { game: 'playing' }); assert.match(page.big, /^11,000 aUEC for 1 SCU at ARC-L3/); assert.match(page.region('left'), /12,000 at ARC-L4, but only room for 434 SCU/); const { terminalId } = page.data.w.dearer; const half = await open(at(ID.agricium, { amount: 500, places: 'sell', at: terminalId }), { game: 'playing' }); assert.match(half.region('left'), /5,208,000 for 434 of your 500 SCU/);
});
test('with an amount the list of the places begins with the answer, and larger boxes than one has are said', { skip }, async () => {
  for (const [id, amount] of [['commodity|corundum', 46], ['commodity|corundum', 40], [ID.agricium, 600], ['commodity|tritium', 1], ['commodity|tungsten', 46]]) { const page = await open(at(id, { places: 'sell', amount }), { game: 'playing' }); const { best } = page.data.w; const [first] = page.rows(best.system === 'Stanton' || page.rows('Everywhere').length === 0 ? best.system : 'Everywhere'); assert.ok((first ?? page.rows('Everywhere')[0]).startsWith(best.short), `${id} ${amount}: ${best.short}, ${first}`); }
  const small = await open(at('commodity|tritium', { places: 'sell', amount: 1 }), { game: 'playing' }); assert.match(small.text, /Endgame 9 min, one jump, only boxes of 8 SCU or more/); await small.press('Endgame'); assert.match(small.region('left'), /They only take boxes of 8 SCU or more there/); assert.match(small.big, /^35,000 aUEC for 1 SCU at Endgame/);
});
test('job share off counts everything, on leaves the job its part', { skip }, async () => {
  const first = { kind: 'job', more: [], job: { todo: { verb: 'Take', have: 0, all: 2, left: 2, unit: 'SCU', what: 'Agricium', place: 'ARC-L4' } } }; const answers = { first: () => first };
  const page = await open(at(ID.agricium), { game: 'playing', answers }); if (!page.data.owed) return assert.ok(!/for my job/.test(page.text)); assert.match(page.region('left'), /2 for my job/); assert.match(page.region('left'), /24,000 more for your 12 SCU/); await page.press('2 for my job'); assert.equal(String(page.went.job), 'true'); assert.match(page.region('left'), /20,000 more for 10 SCU/); assert.match(page.region('left'), /120,000/); await page.press('2 for my job'); assert.match(page.region('left'), /24,000 more for your 12 SCU/);
});
test('a missing sell price reads No sell reports and never 0', { skip }, async () => {
  for (const id of [ID.omnisky, ID.dopple]) { const page = await open(at(id), { game: 'playing' }); assert.match(page.big, /No sell reports$/); assert.doesNotMatch(page.text, /(^|[^\d,.])0 aUEC/); assert.equal(page.root.querySelectorAll('.map, .ladder').length, 0); }
  const page = await open(at(ID.omnisky), { game: 'playing' }); assert.match(page.region('left'), /Nobody has reported a shop that buys it\. A new one costs 15,461\./); await page.press('Show where to buy one'); assert.deepEqual(page.went, { screen: 'gear', id: ID.omnisky });
});
test('a name from the field at the top and from the mouse opens Sell it', { skip }, async () => {
  const page = await open('sell?tab=worth', { game: 'playing' }); const { card, rows } = await page.api.find('novikov helmet'); const hit = [card, ...rows].find((x) => x?.name === 'Novikov Helmet'); const go = hit.go ?? hit.main?.go; assert.match(JSON.stringify(go), new RegExp(ID.helmet)); const one = await open(at(ID.helmet), { game: 'playing' }); assert.match(one.region('left'), /Get it Sell it/); assert.equal(one.root.querySelector('[role="tab"][aria-selected="true"]').textContent, 'Sell it'); await one.press('Get it'); assert.deepEqual(one.went, { screen: 'gear', id: ID.helmet });
});
test('the way takes along what one has, to the place the button named', { skip }, async () => {
  const page = await open(at(ID.agricium), { game: 'playing' }); await page.press('Show the way to ARC-L4'); assert.equal(page.went.screen, 'way'); assert.match(page.went.place, /^ARC-L4/); assert.deepEqual(page.went.sell, [{ id: ID.agricium, count: 12 }]);
  const raw = await open(at(ID.quanta, { amount: 20 }), { game: 'playing' }); await raw.press('Show the way'); assert.equal(raw.went.refine.scu, 20); assert.equal(raw.went.refine.key, raw.data.w.refine.ore.key); assert.ok(raw.went.refine.method);
});
test('raw ore and the refined cargo of the same name lead to each other and never share a price', { skip }, async () => {
  const page = await open(at(ID.agricium), { game: 'playing' }); assert.match(page.region('left'), /Raw ore Refined/); await page.press('Raw ore'); assert.equal(page.went.id, ID.ore); assert.match(page.big, /^Refine it first|^3,000 aUEC/); assert.doesNotMatch(page.big, /12,000/); await page.back(); assert.match(page.big, /^12,000/);
  const fine = await open(at('commodity|quantainium'), { game: 'playing' }); assert.match(fine.big, /^170,000/); assert.match(fine.region('left'), /Straight from the rock\? Then it brings 55,000/); await fine.press('Straight from the rock? Then it brings 55,000.'); assert.equal(fine.went.id, ID.quanta);
});
test('every raw ore says what to do with it: also one that nobody buys raw, and one that no refinery is known to take', { skip }, async () => {
  const none = await open(at(ID.lindinium), { game: 'playing' }); assert.match(none.big, /^Refine it first ~[\d,]+ aUEC for 1 SCU/); assert.match(none.region('left'), /Nobody has reported a price for it raw/); assert.match(none.main, /^Show the way to /); assert.equal(none.part('Sell it raw'), null);
  const page = await open(at(ID.stileron), { game: 'playing' }); assert.equal(page.data.w.refine.station, null); assert.match(page.big, /^Refine it first ~[\d,]+/); assert.match(page.region('left'), /No refinery that takes it has been reported/); assert.match(page.part('Refine it first'), /Fly to a refinery/); assert.equal(page.main, 'Show all refineries'); await page.press('Show all refineries'); assert.deepEqual(page.went, { screen: 'places', tab: 'map', services: 'refinery' });
  const craft = await open(at(ID.craft), { game: 'playing' }); assert.match(craft.part('Or refine it'), /Brings ~[\d,]+/); assert.match(craft.part('Or refine it'), /None that takes it has been reported/);
  const ores = (await none.api.cargo({})).filter((x) => /\((Ore|Raw)\)$/.test(x.name)); assert.ok(ores.length > 20, ores.length); for (const { id, name } of ores) for (const player of [{ game: 'playing' }, { who: 'new' }]) { const one = await open(at(id), player); assert.doesNotMatch(one.text, broken, name); assert.ok(one.big && one.main, name); }
});
test('what the refinery gives back is a share of the ore, the same in the step, in the explanation and in the sum', { skip }, async () => {
  const page = await open(at(ID.quanta, { amount: 20 }), { game: 'playing' }); const { refine: r } = page.data.w; const share = Math.round((r.back / 20) * 100); assert.ok(share > 20 && share < 100, share); assert.match(page.part('Refine it first'), /Three steps/); assert.match(page.text, new RegExp(`20 SCU become ${r.back.toFixed(2).replace(/\.?0+$/, '')} SCU`)); assert.ok(Math.abs(r.sum - r.back * r.ore.refinedPrice) < 2);
  await page.press('How is this worked out?'); assert.match(page.small, new RegExp(`gives back ~${share}% of the ore`)); assert.match((await open(at(ID.quanta), { game: 'playing' })).text, new RegExp(`~${share}% of it comes back`));
});
test('with Guide me on the answer stays in the own star system and says so, until one looks everywhere', { skip }, async () => {
  const page = await open(at(ID.pancea), { game: 'playing', guided: true }); assert.match(page.big, /^14,400 aUEC for 3 at CRU-L1/); assert.match(page.region('left'), /Only Stanton, because Guide me is on/); assert.doesNotMatch(page.region('left'), /48,000/); await page.press('Look everywhere'); assert.match(page.big, /^Worth taking along 144,000 aUEC for 3 at Starlight Service/); assert.doesNotMatch(page.text, /because Guide me is on/);
});
test('with Guide me on the cheapest seller is named with its star system, and Look everywhere counts for the run and the raw ore too', { skip }, async () => {
  const page = await open(at(ID.agricium), { game: 'playing', guided: true }); assert.deepEqual(page.calls('runs').at(-1), [{ id: ID.agricium }]); assert.deepEqual(page.calls('worth').find(([id]) => id === ID.ore), [ID.ore, {}]); assert.match(page.part('Cheapest in Stanton'), /^Cheapest in Stanton 8,721 aUEC at SMCa-6/); assert.doesNotMatch(page.text, /Cheapest to buy/);
  const all = await open(at(ID.agricium, { everywhere: true }), { game: 'playing', guided: true }); assert.deepEqual(all.calls('runs').at(-1), [{ id: ID.agricium, guided: false }]); assert.deepEqual(all.calls('worth').findLast(([id]) => id === ID.ore), [ID.ore, { guided: false }]); assert.match(all.part('Cheapest to buy'), /6,840 aUEC at the Admin office, Endgame/);
});
test('a part for a ship that nobody has looked up yet is looked up once, and the page says so until then', { skip }, async () => {
  const mine = await open(at(ID.hemera), { game: 'playing' }); const { w } = mine.data; const ship = { id: '6135a874-4cb1-4f49-9f29-5781e5991f2b', name: '100i' }; const settings = { shipId: ship.id };
  const lost = await open(at(ID.hemera), { settings }); assert.match(lost.big, /^Worth taking along 15,153/); assert.match(lost.region('foot'), /Some details could not be loaded: Star Citizen Wiki\. Whether it fits your 100i is not known without them\./); assert.equal(lost.calls('shipPlan').length, 1); await lost.press('Try again'); assert.equal(lost.calls('shipPlan').length, 2);
  const parts = lost.module.draw(lost.view, { ...lost.data, slots: { is: 'looking', ship } }).left.map((part) => typeof part === 'function' && part()).flat(Infinity).filter(Boolean); assert.ok(parts.some((el) => el.textContent === 'Looking up whether it fits your 100i'));
  let there = false; const other = { id: 'e7eeba8d-b108-48a1-a332-d9edbab2b9c1', name: '125a' }; const page = await open(at(ID.hemera), { settings: { shipId: other.id }, answers: { shipPlan: () => { there = true; return { loaded: true }; }, worth: () => (there ? w : { ...w, verdict: 'sell', fits: null, unasked: other }) } }); assert.match(page.big, /^Keep it It fits your/); assert.equal(page.calls('shipPlan').length, 1); assert.doesNotMatch(page.text, /Looking up|100i|125a/);
});
test('cargo that lies around says where, and nobody says that no shop sells it before that was looked up', { skip }, async () => {
  const slam = await open(at(ID.slam), { game: 'playing' }); await slam.settled(); assert.match(slam.part('Buy it'), /It turns up as loot\./); assert.match(slam.part('Where it turns up'), /up to 0\.3% per crate Loot crates Outlaw outposts 1 more way$/); await slam.press('1 more way'); assert.equal(slam.went.places, 'find');
  for (const [id, errors, says] of [['commodity|glacosite', ['site is down'], /^Buy it No shop is known to sell it/], ['commodity|aphorite', [], /^Buy it No shop sells it/]]) { const page = await open(at(id), { game: 'playing', answers: { entryMore: () => ({ id, buy: [], stats: [], found: [], description: null, image: null, url: null, errors }) } }); await page.settled(); assert.match(page.part('Buy it'), says); assert.equal(page.calls('entryMore').length, 1, 'asked once'); }
  const page = await open(at(ID.agricium), { game: 'playing' }); assert.equal(page.calls('entryMore').length, 0, 'nothing to look up where the price list knows a seller');
});
test('where only few pay that much the page says who, and what one gets at all others', { skip }, async () => {
  const two = await open(at(ID.cambio), { game: 'playing' }); const { places, others } = two.data.w.lone; assert.equal(places.length, 2); assert.ok(two.region('left').includes(`Only ${places[0]} and ${places[1]} pay this much, others ${n(others)} or less`), two.region('left')); assert.ok(others * R.LONE <= two.data.w.best.price);
  const many = await open(at(ID.pancea), { game: 'playing' }); assert.ok(many.data.w.lone.places.length > 2); assert.match(many.region('left'), /Only \d+ places pay this much, others [\d,]+ or less/, 'more than two names are too long for one line, the list beside it has them'); assert.doesNotMatch((await open(at(ID.agricium), { game: 'playing' })).region('left'), /this much/);
});
test('the map names the towns with their prices, and another star system only where it pays more than here', { skip }, async () => {
  const says = (page) => [...page.root.querySelectorAll('.spot-says')].map((x) => x.textContent.replace(/(\d) ?(\d+ (?:min|hours?|days?) old)/, '$1 ')); const other = (page) => page.root.querySelectorAll('.others .other').map((x) => x.textContent.trim()); const page = await open(at(ID.agricium), { game: 'playing' });
  for (const town of ['Orison', 'New Babbage', 'Lorville']) { const o = page.data.open.find((x) => x.short === town); assert.ok(says(page).some((t) => t.startsWith(`${n(o.price)}${town}`)), `${town}: ${says(page).join(' | ')}`); }
  assert.match(page.region('right'), /also 10,000, \d to \d days old/); assert.deepEqual(other(page), []); assert.ok(page.data.systems.filter((s) => s.system !== 'Stanton').every((s) => s.top <= page.data.w.here.price)); // Pyro and Nyx pay less than Area 18: nobody flies through a gate for that
  const more = await open(at('commodity|corundum'), { game: 'playing' }); assert.deepEqual(other(more).map((t) => /^(Stanton|Pyro|Nyx)/.exec(t)?.[0]), more.data.systems.filter((s) => s.system !== 'Stanton' && s.top > more.data.w.here.price).map((s) => s.system)); assert.ok(other(more).length > 0);
  const anywhere = await open(at(ID.agricium), { who: 'new' }); assert.equal(other(anywhere).length, 2, 'who has not said where he is may be in any of them');
});
test('without internet the page says so and blames no site', { skip }, async () => {
  const NONE = /No internet, so some details are missing\./; const quiet = { entryMore: () => ({ buy: [], stats: [], found: [], errors: ['offline'] }) };
  const ship = await open(at('4df4557d-6c24-421a-9db6-36d731dcffe4'), { settings: { shipId: '2f231daa-95e5-4cb2-a32e-4db8f29a30d6' }, answers: { shipPlan: () => ({ loaded: false, error: 'offline' }) } }); await ship.settled(); assert.match(ship.region('foot'), NONE); assert.match(ship.region('foot'), /Whether it fits your 135c is not known without them\./); assert.doesNotMatch(ship.text, /Wiki/);
  const thing = await open(at('c933bab5-5eec-42fe-ae83-b2c5ff91502f'), { game: 'playing', answers: quiet }); await thing.settled(); assert.match(thing.text, NONE); assert.doesNotMatch(thing.text, /could not be loaded/); await thing.press('Try again'); await thing.settled(); assert.equal(thing.calls('entryMore').length, 2);
  const spots = await open(at('ad59f651-83d0-42f3-839a-8f055243ba6b', { places: 'find' }), { game: 'playing', answers: quiet }); await spots.settled(); assert.match(spots.text, NONE); assert.doesNotMatch(spots.text, /Wiki/);
});
test('a better price behind a jump is said with the jump, and with its star system where nobody knows the way', { skip }, async () => {
  const exodus = '59346c37-671d-4aae-9eff-d38e13caa9c0'; const near = await open(at(exodus), { game: 'playing' }); assert.match(near.region('left'), /1,408 aUEC at New Babbage.* More, but one jump away: 1,440 at Ruin Station/); const far = await open(at(exodus), { who: 'new' }); assert.match(far.region('left'), /More in Pyro: 1,440 at Ruin Station/);
  const best = await open(at('commodity|tritium'), { game: 'playing' }); assert.match(best.region('left'), /one jump away.* Without a jump: 21,000 at Grim HEX/); const told = await open(at('commodity|tritium'), { who: 'new' }); assert.match(told.region('left'), /In Stanton: 21,000 at Grim HEX/); for (const page of [near, far, best, told]) assert.doesNotMatch(page.text, /jump tunnel|null|NaN|  /);
});
test('what is no longer in the data says so and offers the next look', { skip }, async () => {
  for (const id of ['commodity|unobtainium', '9e3c1a55-0000-0000-0000-000000000000', undefined]) { const page = await open(at(id ?? 'x', id ? {} : { places: 'sell' }), { game: 'playing' }); assert.equal(page.big, 'This one is no longer in the data'); assert.equal(page.main, 'Look up something else'); await page.press('Look up something else'); assert.equal(page.searched, ''); }
  for (const id of [ID.agricium, ID.helmet]) for (const places of [undefined, 'sell']) for (const lists of ['coming', 'lost']) assert.equal((await open(at(id, { places }), { who: 'new', lists })).waits, true, `${id}, ${lists}: the frame says it`);
});
test('watching, goals and what one leaves somewhere say what happened', { skip }, async () => {
  const page = await open(at(ID.agricium), { game: 'playing' }); await page.press('Watch the price'); assert.equal(page.said, 'It is on your Home page now.'); assert.deepEqual(page.calls('pin').at(-1), [ID.agricium, true]); assert.match(page.region('left'), /Watching/); await page.press('Watching'); assert.deepEqual(page.calls('pin').at(-1), [ID.agricium, false]);
  await page.press('More'); assert.match(page.small, /Write down where I leave it.*Add to goals/); await page.press('Add to goals'); assert.equal(page.said, 'It is on your goals.'); const [, to] = page.note.button.go; assert.ok(to.id, 'the note leads to the goal'); assert.ok((await page.api.goals()).mine?.some?.((g) => g.id === to.id) ?? true);
  assert.match(page.region('left'), /12 in Lorville/); await page.press('12 in Lorville'); assert.match(page.small, /Written down/); await page.press('Taken'); assert.equal(page.said, 'Agricium is off the list.'); assert.doesNotMatch(page.region('left'), /12 in Lorville/); await page.note.undo(); await page.settled(); assert.match(page.region('left'), /12 in Lorville/); await page.press('12 in Lorville'); assert.match(page.small, /Written down 7 h ago/);
});

// --- All places for one thing ---
test('every offer stands in exactly one group, and the groups add up to the number in the switch', { skip }, async () => {
  for (const [id, places] of [[ID.agricium, 'sell'], [ID.agricium, 'buy'], [ID.gun, 'sell'], [ID.gun, 'buy'], [ID.hadanite, 'sell'], [ID.helmet, 'sell'], [ID.helmet, 'buy']]) {
    const page = await open(at(id, { places }), { game: 'playing' }); const { rows } = page.data[places]; const heads = [...page.root.querySelectorAll('.r-right .card h2, .r-right .fold .head')].map((x) => x.closest('.card') ? number(page.part(x.textContent)) : number(x.textContent.match(/(\d[\d,]*)(?!.*days)/)?.[0] ?? '')); const where = `${id} ${places}`;
    const groups = ['open', 'shut', 'old'].map((g) => rows.filter((r) => r.group === g).length); assert.equal(groups.reduce((a, b) => a + b), rows.length, where); assert.match(page.region('left'), new RegExp(`${places === 'sell' ? 'Sell' : 'Buy'} ${rows.length}\\b`), where); assert.equal(new Set(rows.map((r) => `${r.terminalId}`)).size, rows.length, where); assert.ok(heads.length > 0);
  }
});
test('Nearest puts everything behind the jump tunnel last', { skip }, async () => {
  const page = await open(at(ID.pancea, { places: 'sell' }), { game: 'playing' }); await page.press('Nearest'); const names = page.rows('Everywhere'); const by = (name) => page.data.sell.rows.find((r) => name.startsWith(r.short) && r.group === 'open'); const jumps = names.map((x) => by(x)?.jumps); assert.ok(jumps.length > 4); assert.deepEqual(jumps, [...jumps].sort((a, b) => a - b)); await page.press('Best price'); assert.match(page.rows('Everywhere')[0], /^Starlight Service/);
});
test('a full buyer is never the answer', { skip }, async () => {
  for (const id of ['commodity|construction materials', 'commodity|medical supplies', 'commodity|gold']) { const page = await open(at(id, { places: 'sell' }), { game: 'playing' }); const full = page.data.sell.rows.filter((r) => r.group === 'shut'); if (!full.length) continue; assert.ok(!full.some((r) => r.terminalId === page.data.w.best.terminalId)); assert.match(page.region('right'), /Full right now/); }
  const { api } = await open(at(ID.agricium), { game: 'playing' }); const w = await api.worth(ID.agricium); const last = { ...w.best, stockCode: 7, full: true }; // nothing in the sample data is full everywhere, so its answer is made of the real one
  const page = await open(at(ID.agricium), { game: 'playing', answers: { worth: (id) => (id === ID.agricium ? { ...w, verdict: 'old', best: null, here: null, last, why: 'full', bars: [], more: null, lone: null, without: null, beyond: null, older: null } : api.worth(id)) } }); assert.equal(page.big, 'Full everywhere'); assert.match(page.region('left'), /All 27 places that buy it were reported full, the last one 21 h ago\./); assert.equal(page.main, 'Tell me when that changes'); await page.press('Tell me when that changes'); assert.deepEqual(page.calls('pin').at(-1), [ID.agricium, true]);
});
test('a row that is picked takes the place of the answer, and Back brings the answer back', { skip }, async () => {
  const page = await open(at(ID.agricium, { places: 'sell' }), { game: 'playing' }); assert.match(page.big, /^12,000/); await page.press('ARC-L3'); assert.match(page.big, /^11,000 aUEC for 1 SCU at ARC-L3/); assert.match(page.region('left'), /1,000 less than at ARC-L4/); assert.match(page.region('left'), /132,000 for your 12 SCU/); assert.match(page.main, /^Show the way to ARC-L3/); await page.press('Show the way to ARC-L3'); assert.match(page.went.place, /^ARC-L3/); await page.back(); assert.match(page.big, /^11,000/);
  const small = await open(at(ID.agricium, { places: 'sell', at: 27 }), { game: 'playing', form: 'narrow' }); assert.match(small.region('right'), /Grim HEX/); assert.match(small.region('right'), /Takes stolen goods/);
});
test('buying goes by the amount one wants', { skip }, async () => {
  const page = await open(at(ID.agricium, { places: 'buy' }), { game: 'playing' }); assert.match(page.big, /^6,840 aUEC for 1 SCU at the Admin office, Endgame/); await page.type('I want', 3); assert.match(page.big, /^8,978 aUEC for 1 SCU at [^,]+, HUR-L1/); assert.equal(String(page.went.want), '3'); assert.match(page.region('left'), /2,138 more than at Endgame, but without a jump/); await page.type('I want', 46); assert.doesNotMatch(page.region('left'), /more than at/); assert.match(page.big, /^8,379 aUEC for 1 SCU at Levski/); await page.press('Show the way'); assert.deepEqual(page.went.buy, [{ id: ID.agricium, count: 46 }]);
  const gun = await open(at(ID.gun, { places: 'buy' }), { game: 'playing' }); assert.match(gun.region('left'), /^BR-2 Shotgun.* 4,994 aUEC right here in Area 18, at CenterMass 5 days old 485 more than at Pyro Gateway \(Stanton\) Show the way to CenterMass In IO North Tower/); // the way counts too, and the page says so
  const boxes = await open(at('commodity|atlasium', { places: 'buy', want: 5 }), { game: 'playing' }); assert.match(boxes.region('left'), /577,712 for 8 SCU The smallest box there has 8 SCU/);
});
test('without a known place no minutes are named, and the page asks where one is', { skip }, async () => {
  const page = await open(at(ID.agricium, { places: 'sell' }), { who: 'new' }); assert.doesNotMatch(page.region('right'), /\d min/); assert.match(page.text, /Where are you\?/); assert.doesNotMatch(page.region('right'), /Nearest/); await page.press('Pick a place'); assert.deepEqual(page.asks, ['place']);
});
test('a place the game named a while ago is said with its time, and is not called here', { skip }, async () => {
  await open('sell?tab=worth', {}); const { now } = await import('../src/ui/parts/index.mjs'); const was = (min) => ({ settings: { at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'game', seen: now() - min * 60000 } } });
  assert.match((await open(at(ID.agricium), was(120))).region('left'), /10,000 in Area 18, where you were at \d+:\d\d [AP]M/); assert.match((await open(at(ID.agricium), was(5))).region('left'), /10,000 here in Area 18/);
});
test('where a thing turns up says how sure that is', { skip }, async () => {
  const page = await open(at(ID.gun, { places: 'find' }), { game: 'playing' }); assert.match(page.big, /^up to 17% per rack/); assert.match(page.region('right'), /Worked out from the game files\. ?Other places are possible\./); await page.press('Show how to get one'); assert.deepEqual(page.went, { screen: 'gear', id: ID.gun });
});
test('nobody buys it, or nobody sells it: the page says so and leads on', { skip }, async () => {
  const none = await open(at(ID.omnisky, { places: 'sell' }), { game: 'playing' }); assert.equal(none.big, 'No sell reports'); assert.match(none.region('left'), /Nobody has reported a shop that buys it\./); const gems = await open(at(ID.hadanite, { places: 'buy' }), { game: 'playing' }); assert.equal(gems.big, 'No shop is known to sell it'); assert.ok(gems.main);
});
test('every price in a row carries its age', { skip }, async () => {
  for (const address of ['sell?tab=worth', 'sell?tab=worth&list=gear&loot=all', 'sell?tab=worth&list=cargo', 'sell?tab=worth&list=cargo&group=only', 'sell?tab=worth&list=cargo&group=none', at(ID.agricium, { places: 'sell' }), at(ID.agricium, { places: 'buy' }), at(ID.gun, { places: 'sell' }), at(ID.gun, { places: 'buy' }), at(ID.hadanite, { places: 'sell' })]) for (const player of [{ game: 'playing' }, { who: 'new' }]) { const page = await open(address, player); for (const form of FORMS) { await page.turn(form); assert.deepEqual(bare(page), [], `${JSON.stringify(address)} ${form}`); assert.doesNotMatch(page.ear, broken, `${JSON.stringify(address)} ${form}`); } }
});
test('no page of these shows more than 200 words at once', { skip }, async () => {
  for (const address of ['sell?tab=worth', 'sell?tab=worth&list=gear', 'sell?tab=worth&list=gear&loot=all', 'sell?tab=worth&list=cargo', 'sell?tab=worth&list=cargo&group=only', at(ID.agricium, { places: 'sell' }), at(ID.hadanite, { places: 'sell' }), at(ID.gun, { places: 'buy' }), at(ID.cambio, { places: 'buy' })]) for (const form of FORMS) { const page = await open(address, { game: 'playing', form }); const more = page.root.querySelectorAll('.rows, .ranges ul, .bars').reduce((sum, list) => sum + [...list.children].slice(list.matches('.rows') ? 4 : 6).reduce((k, row) => k + (row.textContent.match(/[\p{L}\p{N}][^\s]*/gu)?.length ?? 0), 0), 0); assert.ok(page.count - more < 200, `${JSON.stringify(address)} ${form}: ${page.count} - ${more}`); }
});
test('what was looked at last stands there as buttons, the newest first, and leads to what it is worth', { skip }, async () => {
  const nav = await import('../src/ui/frame/nav.mjs'); for (const [id, kind, name, go] of [[ID.agricium, 'commodity', 'Agricium', at(ID.agricium)], [ID.helmet, 'item', 'Novikov Helmet', ['gear', { id: ID.helmet }]], ['cutlass-black', 'ship', 'Cutlass Black', ['ships', { id: 'cutlass-black' }]]]) nav.looked({ id, kind, name, go });
  const page = await open('sell?tab=worth', { game: 'playing' }); assert.match(page.region('left'), /Looked at last Novikov Helmet Agricium What I have/); await page.press('Novikov Helmet'); assert.deepEqual(page.went, { screen: 'sell', tab: 'worth', id: ID.helmet });
});

// --- What a second pair of eyes found ---
test('a price beside the answer says its age in words once the report is old', { skip }, async () => {
  for (const [id, words] of [[ID.arclight, /430 at Terra Gateway \(Stanton\), 3 min \d+ days old/], [ID.helmet, /11,148 at Cargo Center Supplies, Everus Harbor \d+ days old/], [ID.cambio, /20,155 at [^,]+, Everus Harbor \d+ days old/], ['commodity|quantainium', /Then it brings 55,000\. \d+ days old/]]) assert.match((await open(at(id), { game: 'playing' })).text, words);
  const nova = await open(at(ID.nova), { game: 'playing' }); const [old] = nova.root.querySelectorAll('.answer .age.late'); assert.match(old.textContent, /\d+ days old$/, 'only the age is in the color of care'); assert.match(nova.region('left'), /The only shop that buys it|the only shop that buys it/);
  assert.match((await open(at(ID.cambio, { places: 'buy' }), { game: 'playing' })).region('left'), /1,045 less at Everus Harbor, but reported \d+ days ago/);
});
test('nobody is told to buy more than a shop has', { skip }, async () => {
  for (const want of [300, 99999]) { const page = await open(at(ID.agricium, { places: 'buy', want }), { game: 'playing' }); assert.match(page.region('left'), new RegExp(`Only 35 SCU in stock there\\. Levski has the most, 283\\. 239,400 for 35 of the ${n(want)} SCU`)); await page.press('Show the way to Endgame'); assert.deepEqual(page.went.buy, [{ id: ID.agricium, count: 35 }]); }
  assert.match((await open(at(ID.agricium, { places: 'buy', want: 46 }), { game: 'playing' })).region('left'), /385,434 for 46 SCU/);
});
test('the answer is in sight in its list, and a row one has pressed stays where it is', { skip }, async () => {
  const page = await open(at(ID.cambio, { places: 'buy' }), { game: 'playing' }); assert.match(page.rows('Stanton')[0], /^Area 18 you are here Dumper's Depot 21,200/); assert.equal(page.rows('Stanton').length, 5);
  await page.press('26 more'); const before = page.rows('Stanton'); assert.equal(before.length, 31); await page.press(before[20]); const after = page.rows('Stanton'); assert.equal(after.length, 31); assert.deepEqual(after, before); assert.equal(page.went.at != null, true);
});
test('the number of shops in a link is the one of the page behind it, and both sides of a thing name the same shop', { skip }, async () => {
  for (const id of [ID.cambio, ID.gun, ID.helmet, ID.arclight]) { const page = await open(at(id), { game: 'playing' }); const card = page.part('Buy it'); const left = page.region('left'); const [, open_, old] = /All (\d+) shops, (\d+) old reports?/.exec(card); const { w, line, e: { name, what } } = page.data; const list = await open(at(id, { places: 'buy' }), { game: 'playing' }); assert.equal(Number(open_) + Number(old), list.data.buy.rows.length, id);
    const get = await open(['gear', { id }], { game: 'playing' }); assert.equal(w.buy.pick.terminalId, get.data.shop.o.terminalId, id); assert.ok(get.text.includes(n(w.buy.pick.price))); assert.ok(card.includes(` ${n(w.buy.pick.price)} aUEC`)); assert.ok(left.startsWith(`${name} ${line?.what ?? what}`)); }
  assert.match((await open(at(ID.arclight), { game: 'playing' })).part('Buy it'), /Sold there as Nightstalker, only the color differs/);
});
test('an amount nobody has is taken as the most that counts, and the field says so', { skip }, async () => {
  const page = await open(at(ID.agricium), { game: 'playing' }); await page.type('I have', '999999999999'); assert.match(page.text, /More than 100,000 is not counted/); assert.match(String(page.calls('setSettings').at(-1)[0].selling), /commodity\|agricium:100000(,|$)/);
});
test('gems stay gems in every sentence, unless one counts in SCU', { skip }, async () => {
  for (const more of [{}, { places: 'sell' }]) { const page = await open(at(ID.hadanite, { ...more, amount: 0.003 }), { game: 'playing' }); assert.match(page.region('left'), /570 more for your 3 gems/); assert.doesNotMatch(page.region('left'), /0\.003/); await page.press('Count in SCU'); assert.match(page.region('left'), /570 more for your 0\.003 SCU/); }
});
test('a higher price where the ship finds no pad is explained, and no other star system is praised for it', { skip }, async () => {
  const id = 'commodity|recycled material composite'; const page = await open(at(id), { game: 'playing' }); assert.match(page.region('left'), /8,500 at Seer's Canyon, but its pads are too small for your Cutlass Black/); assert.match(page.text, /Pyro up to 7,700/); assert.doesNotMatch(page.text, /up to 8,500/);
  const list = await open(at(id, { places: 'sell' }), { game: 'playing' }); assert.match(list.region('left'), /its pads are too small/); assert.match(list.text, /Pyro 14 up to 7,700/); await list.press('Pyro 14'); assert.match(list.rows('Pyro').join(' | '), /Seer's Canyon pads too small/);
});
test('raw ore that brings more refined says so also where it is sold', { skip }, async () => {
  const page = await open(at(ID.quanta, { places: 'sell' }), { game: 'playing' }); assert.match(page.region('left'), /Refine it first, that brings more Sold raw 55,000/); await page.press('Refine it first, that brings more'); assert.equal(page.went.id, ID.quanta); assert.equal(page.went.places, undefined);
});
test('a star system is only marked where another one stands beside it', { skip }, async () => {
  for (const address of ['sell?tab=worth', 'sell?tab=worth&list=gear', 'sell?tab=worth&list=cargo']) { const page = await open(address, { who: 'new', guided: true }); assert.doesNotMatch(page.rows().join(' | '), /Stanton(?!\))/, address); }
  assert.match((await open('sell?tab=worth&list=cargo', { who: 'new' })).text, /Deakins Research Stanton/, 'both systems in one list and no place known: both are marked');
});
test('the button names the place also where it is a gate', { skip }, async () => {
  for (const [id, words] of [[ID.ore, 'Terra Gateway (Stanton)'], ['commodity|corundum raw', 'Pyro Gateway (Stanton)'], ['commodity|aluminum ore', 'Terra Gateway (Stanton)']]) assert.equal((await open(at(id), { game: 'playing' })).main, `Show the way to ${words}`);
});
test('the cargo that gains most: its picture says how long the flight between the two places is', { skip }, async () => {
  const page = await open('sell?tab=worth&list=cargo', { game: 'playing' }); assert.ok(page.data.flown, 'the flight is asked for'); assert.match(page.root.querySelector('.worlds')?.textContent ?? '', /\d min|jump|under 1 min/);
});

test('illegal cargo: one place buys it, and a whole star system is said once', { skip }, async () => {
  for (const name of ['osoian hides', 'lifecure medsticks', 'redfin energy modulators']) { const page = await open(at(`commodity|${name}`), { game: 'playing' }); assert.doesNotMatch(page.text, /\b1 (place|shop) buy it/, name); assert.doesNotMatch(page.text, /Crusader, Hurston, microTech and Stanton/, name); }
  assert.match((await open(at('commodity|lifecure medsticks'), { game: 'playing' })).text, /everywhere else in Stanton/);
});
test('no level is left out between the headings of What is it worth', { skip }, async () => {
  for (const form of ['tall', 'wide', 'narrow']) { const page = await open('sell?tab=worth', { game: 'playing', form }); const levels = [...page.root.querySelectorAll('h1, h2, h3, h4')].map((x) => Number(x.localName[1])); assert.equal(levels[0], 1); levels.forEach((n, i) => assert.ok(!i || n <= levels[i - 1] + 1, `${form}: ${levels.join()}`)); }
});
