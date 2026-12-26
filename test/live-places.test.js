'use strict';
// What the first window promised about places, about what a thing brings, and about its lists, on the new pages: while a page is open the player flies on, the game is closed, or a thing goes from the data. What they said must change then, and nothing else.
// The player really moves here: the game of ui/stage.cjs says another place, for six seconds, and the service hears it as it hears the real one. The clock goes ahead with it, so nobody waits.
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const { pathToFileURL } = require('node:url');
const theatre = require('./ui/stage.cjs'); const { open, skip, words } = require('./page.cjs');
const PAGES = path.join(__dirname, '../src/ui/pages'); const ui = (name) => import(pathToFileURL(path.join(__dirname, '../src/ui', name)).href);
const HOUR = 36e5; const tick = () => new Promise(setImmediate);

// --- Moving the player ---
const clock = Date.now; let ahead = 0; Date.now = () => clock() + ahead;
const stages = []; const { stage } = theatre; theatre.stage = async (o) => { const st = await stage(o); stages.push(st); return st; };
const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const PLACES = { 'Area 18': at('Stanton', 'ArcCorp', 'Area18'), 'ARC-L4': at('Stanton', 'ArcCorp', 'ARC-L4 Faint Glen Station'), Orison: at('Stanton', 'Crusader', 'Orison'), 'a wreck': at('Stanton', 'Crusader', 'Daymar', 'Wreck of the Persephone'), nowhere: null };
let sequence = 1e6;
/** The clock is one for all, so what was made before is not used again. */
const later = async (page, ms) => { for (const st of stages) st.dirty = true; ahead += ms; (await ui('parts/say.mjs')).setNow(page.now()); };
/** The game says that the player is there now, long enough to be believed. */
async function fly(page, to, { money = 214500, wait = 0 } = {}) {
  const st = stages.at(-1); st.given ??= st.line.given; const { given } = st;
  const say = () => given.onFrame({ header: { sequence: ++sequence, time: Date.now() }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'seat', role: 'pilot', money, crime: 0, food: 0.8, water: 0.8, job: null, place: PLACES[to] }, vehicle: { name: 'Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: null, fuel: 0.9, jumpFuel: 0.9, travel: null }, events: [] });
  st.line.given = { ...given, onFrame: say }; // its own beat goes on with this place
  for (let i = 0; i < 60; i++) { await later(page, 100); say(); }
  if (wait) { await later(page, wait); for (let i = 0; i < 5; i++) { await later(page, 100); say(); } }
  await page.news('game', await page.api.game());
}
/** The game is closed, and nobody looks at the helper for so long. */
async function close(page, wait) { const st = stages.at(-1); const { onState } = st.line.given; st.line.given = { ...st.line.given, onFrame() {} }; st.line.state = 'away'; onState('away'); await later(page, wait); await page.news('game', await page.api.game()); }

const PLAY = { game: 'playing' }; const CITY = 'places?tab=place&id=id_city:1'; const AGRICIUM = 'sell?tab=worth&id=commodity|agricium';
const left = (page) => page.region('left'); const field = (page, key) => page.root.querySelector(`input[data-key="${key}"]`);

// --- Places ---
test('the page of the place one is at says so, stops saying it when one flies on, and says it again on the way back', { skip }, async () => {
  const page = await open(CITY, PLAY); assert.equal(page.big, 'Area 18 is where you are'); assert.equal(page.main, 'What you can do here');
  await fly(page, 'Orison'); assert.match(page.big, /^Area 18 is about \d+ min away$/); assert.equal(page.main, 'Show the way'); assert.match(page.text, /Orison you are here/); assert.doesNotMatch(page.text, /Area 18 you are here|\bSell here|buying here/);
  await fly(page, 'Area 18'); assert.equal(page.big, 'Area 18 is where you are'); assert.match(page.text, /Sell here/); assert.doesNotMatch(page.text, /Sell there/);
});
test('at the top of the list stands the place one is at, it leads to its page, and it changes with the game', { skip }, async () => {
  const page = await open('places?tab=list', PLAY); const here = () => page.presses.filter((x) => /you are here/.test(x)); assert.equal(here().length, 1); assert.match(here()[0], /^Area 18/); assert.equal(page.presses.find((x) => / (City|Station|Outpost|Spaceport) (on|at) /.test(x)), here()[0], 'before all others');
  await fly(page, 'Orison'); assert.equal(here().length, 1); assert.match(here()[0], /^Orison/); page.follows = true; await page.press(here()[0]); assert.equal(page.went.tab, 'place'); assert.equal(page.big, 'Orison is where you are');
});
test('where the helper has no page for the place, no other place is said to be here', { skip }, async () => {
  const page = await open('places?tab=list', PLAY); await fly(page, 'a wreck'); assert.doesNotMatch(page.region('right'), /you are here/); assert.match(page.region('right'), /same moon/, 'the nearest ones stand on top all the same');
  const place = await open(CITY, PLAY); await fly(place, 'a wreck'); assert.match(place.big, /^Area 18 is about/);
});
test('a list one has unfolded on the page of a place stays so when one flies on, and the keyboard stays where it was', { skip }, async () => {
  const page = await open(CITY, PLAY); await page.press('Show all 84'); await page.press('Show 50 more'); const n = page.table.length; assert.ok(n > 60); page.root.querySelectorAll('tbody a, tbody button')[6].focus(); const name = page.focus; assert.ok(name); const { big } = page;
  await fly(page, 'Area 18', { money: 1500 }); assert.equal(page.table.length, n); assert.equal(page.focus, name); assert.equal(page.big, big, 'money has nothing to say here');
  await fly(page, 'Orison'); assert.equal(page.view.me.place.short, 'Orison'); assert.equal(page.table.length, n); assert.equal(page.focus, name);
});
test('a place whose answer comes late does not push away the one that was pressed after it', { skip }, async () => {
  const late = Promise.withResolvers(); let real; const page = await open('places?tab=list&sort=name', { ...PLAY, answers: { place: async (id) => { if (id === 'id_city:2') await late.promise; return real.place(id); } } }); real = page.api; page.follows = true;
  for (const id of ['id_city:2', 'id_city:1']) { page.view.go(['places', { tab: 'place', id }]); await tick(); } for (let i = 0; i < 200 && !/^Area 18/.test(page.big); i++) await tick(); assert.equal(page.big, 'Area 18 is where you are');
  late.resolve(); await page.settled(); assert.equal(page.big, 'Area 18 is where you are'); await fly(page, 'Orison'); assert.match(page.big, /^Area 18 is about/);
});
test('"What do they buy here?" opens with that on top, and it stays there when the page is drawn again or one flies on', { skip }, async () => {
  const heads = (page) => page.root.querySelectorAll('h2').map((x) => words(x)).filter((x) => /^(Sell|Worth buying|The way)/.test(x)); const ASK = 'places?tab=place&id=id_outpost:5';
  assert.deepEqual(heads(await open(ASK, PLAY)), ['The way there', 'Sell there', 'Worth buying there']); const page = await open(`${ASK}&sell=1`, PLAY); const first = ['Sell there', 'The way there', 'Worth buying there']; assert.deepEqual(heads(page), first);
  await page.again(); assert.deepEqual(heads(page), first); await fly(page, 'Orison'); assert.deepEqual(heads(page), first); page.view.go(['places', { tab: 'place', id: 'id_outpost:5' }]); await page.settled(); assert.equal(heads(page)[0], 'The way there', 'from the list it is the page as ever');
});
test('who asks what a place buys that buys no cargo is told so', { skip }, async () => {
  for (const id of ['id_outpost:90', 'id_outpost:117']) assert.match((await open(`places?tab=place&id=${id}&sell=1`, PLAY)).text, /Nobody has reported that they buy cargo there/, id);
});
test('hours after the game was closed no page of a place claims that one is there: it says when that was', { skip }, async () => {
  const page = await open(CITY, PLAY); await close(page, 10 * HOUR); assert.doesNotMatch(page.big, /is where you are$/); assert.match(page.text, /were (here|there)|where you were/); assert.match(page.text, /10 h ago|at \d+:\d\d/);
});
test('hours after the game was closed the list and the map say "you were here", not "you are here"', { skip }, async () => {
  for (const address of ['places?tab=list', 'places?tab=map']) { const page = await open(address, PLAY); assert.match(page.text, /you are here/); await close(page, 10 * HOUR); assert.doesNotMatch(page.text, /you are here/, address); assert.match(page.text, /you were here|where you were/, address); }
});

// --- What a thing brings ---
test('the best place to sell says so when one is there, and its price is not said a second time', { skip }, async () => {
  const page = await open(AGRICIUM, PLAY); await fly(page, 'ARC-L4'); assert.match(page.big, /^12,000 aUEC for 1 SCU right here in ARC-L4, at Admin office$/); assert.equal(left(page).match(/12,000/g).length, 1); assert.doesNotMatch(left(page), /10,000/);
});
test('when one flies on, what the own place pays changes, and what is being typed stays', { skip }, async () => {
  const page = await open(AGRICIUM, PLAY); assert.match(left(page), /10,000 here in Area 18/); const box = field(page, 'have'); box.focus(); box.value = '7'; box.dispatch('input'); const still = () => { assert.equal(field(page, 'have').value, '7'); assert.equal(globalThis.document.activeElement, field(page, 'have')); };
  await fly(page, 'Area 18', { money: 5 }); still(); assert.match(left(page), /10,000 here in Area 18/);
  await fly(page, 'Orison'); still(); assert.match(left(page), /10,000 here in Orison/); assert.doesNotMatch(left(page), /in Area 18/);
  await fly(page, 'ARC-L4'); still(); assert.match(page.big, /right here in ARC-L4/); assert.doesNotMatch(left(page), /here in Orison/);
  await fly(page, 'a wreck'); still(); assert.match(page.big, /at ARC-L4, \d+ min away$/); assert.doesNotMatch(left(page), /\bhere\b/);
});
test('in all places for a thing the one that is picked stays picked when one flies on', { skip }, async () => {
  const page = await open(`${AGRICIUM}&places=sell`, PLAY); await page.press('ARC-L3'); assert.match(page.big, /^11,000 aUEC for 1 SCU at ARC-L3/); const { went } = page; await fly(page, 'Orison'); assert.match(page.big, /^11,000 aUEC for 1 SCU at ARC-L3/); assert.deepEqual(page.went, went); const here = page.rows().filter((x) => /you are here/.test(x)); assert.ok(here.length && here.every((x) => /^Orison/.test(x)), here.join(' | '));
});
test('a thing that goes from the data while its page is open: it says so, and nothing about a place one has left', { skip }, async () => {
  let real = null; let gone = false; const answers = Object.fromEntries(['entry', 'worth'].map((name) => [name, (...a) => (gone ? null : real[name](...a))])); const first = await open(AGRICIUM, PLAY); real = first.api; const page = await open(AGRICIUM, { ...PLAY, answers }); assert.match(left(page), /here in Area 18/);
  gone = true; await fly(page, 'Orison'); assert.equal(page.big, 'This one is no longer in the data'); assert.doesNotMatch(page.text, /Area 18|here in/);
});
test('hours after the game was closed the price says when one was there, also at the best place and in the bars beside it', { skip }, async () => {
  const page = await open(AGRICIUM, PLAY); await close(page, 10 * HOUR); assert.match(left(page), /10,000 in Area 18, where you were at \d+:\d\d/); assert.doesNotMatch(page.text, /(?<!were )\bhere\b/, 'the bars and the map say it too');
});
test('hours after the game was closed the best place to sell is not called "right here"', { skip }, async () => {
  const page = await open(AGRICIUM, PLAY); await fly(page, 'ARC-L4'); await close(page, 10 * HOUR); assert.doesNotMatch(page.big, /right here/); assert.match(left(page), /where you were|you were (here|there)/);
});
test('when the game runs on but has not named a place for hours, the price says when one was there', { skip }, async () => {
  const page = await open(AGRICIUM, PLAY); await fly(page, 'nowhere', { wait: 2 * HOUR }); assert.match(left(page), /10,000 in Area 18, where you were at \d+:\d\d/); assert.doesNotMatch(left(page), /10,000 here/);
});

// --- Mining and salvage ---
test('every price for mining and salvage has its age beside it, seen and heard', { skip }, async () => {
  for (const address of ['mine?tab=gear&for=small', 'mine?tab=gear&for=roc', 'mine?tab=gear&for=salvage']) {
    const page = await open(address, PLAY); assert.match(left(page), /[\d,]+ aUEC (\d+ (days?|hours?|months?),? old|just now)/, address); const priced = page.root.querySelectorAll('tbody tr').filter((tr) => /\d,\d{3}/.test(words(tr.children[0]))); assert.ok(priced.length, address);
    for (const tr of priced) { assert.ok(tr.querySelector('.age, .dot'), words(tr)); assert.match(words(tr, true), /\d (days?|hours?|months?),? old|just now/); }
  }
});
test('a shop that is full does not give an ore its price', { skip }, async () => {
  const page = await open('mine?tab=ores&how=ship&system=Stanton', PLAY); let seen = 0;
  for (const row of page.data.rows.filter((r) => r.price)) { const id = `commodity|${row.name.toLowerCase()}`; const w = page.api.worth(id, { system: 'Stanton' }); if (!w?.best) continue; seen++; assert.ok(row.price.price <= w.best.price || row.price.price == null, `${row.name}: ${row.price.price} against ${w.best.price}`); } assert.ok(seen > 5, `${seen} were held against the page of the thing`);
});

// --- Texts and lists ---
test('where the numbers are from is said in words: the patch, and what is still from the one before', { skip }, async () => {
  const told = async (versions) => { const page = await open('settings?tab=data', { answers: { boot: async () => ({ ...(await real.boot()), versions }) } }); await page.press('Which numbers are older than the patch?').catch(() => {}); return page.text; }; const { api: real } = await open('settings?tab=data'); const { versions } = await real.boot();
  assert.match(await told(versions), /from patch 5\.0\.0 \(hotfix of 23 December\)\. .* still from 4\.10\.3, until the wiki catches up\./);
  assert.match(await told({ ...versions, update: null, game: '5.0.0' }), /from patch 4\.10\.3, the newest the wiki has\. The game itself is on 5\.0\.0\./);
  for (const update of [null, { ...versions.update, newer: false }]) { const text = await told({ ...versions, update, game: '4.10.3' }); assert.match(text, /from patch 4\.10\.3, the newest the wiki has\./); assert.doesNotMatch(text, /The game itself is on/); }
});
test('the lines the game puts in front of its texts are not read out as text', { skip }, async () => {
  const shown = async (id, description) => { const page = await open(`gear?id=${id}`, { ...PLAY, answers: { entryMore: () => ({ buy: [], stats: [], found: [], errors: [], description }) } }); await page.settled(); await page.press('More about it'); return page.text; };
  const text = await shown('70fba024-7de1-4b3e-b169-256a77cc080f', 'Manufacturer: Kastak Arms\nItem Type: LMG\n\nBattery: 75\nEffective Range: 50m\n \nThe Verdict is a special gun.\n\nSecond part.'); assert.match(text, /The Verdict is a special gun\. Second part\./); assert.doesNotMatch(text, /Item Type|Manufacturer|Kastak|Battery/);
  assert.match(await shown('924ac206-9122-4584-8682-af7d61f56929', 'Built for one thing: speed. Nothing else.\n\nMore.'), /Built for one thing: speed\. Nothing else\. More\./, 'a sentence with a colon is no such line');
});
test('every guide a page names is in the list of guides, and every list a page waits for exists', async () => {
  const { GUIDES } = require('../src/data/guides'); const { SOURCES } = require('../src/data/sources'); const { LISTS } = await ui('frame/lists.mjs'); const files = fs.readdirSync(PAGES).map((name) => [name, fs.readFileSync(path.join(PAGES, name), 'utf8')]);
  const guides = files.flatMap(([name, text]) => [...text.matchAll(/tab: 'guide', id: '([^']+)'|\bguide\('[^']+', '([^']+)'\)|'(Guide:[^']+)'/g)].map((m) => [name, m[1] ?? m[2] ?? m[3]])); assert.ok(guides.length > 12, `${guides.length} were found`); assert.deepEqual(guides.filter(([, id]) => !GUIDES.some((g) => g.title === id)), []);
  assert.deepEqual(Object.values(LISTS).map(([source]) => source).filter((name) => !SOURCES.some((s) => s.name === name)), []);
  const waits = files.flatMap(([name, text]) => [...text.matchAll(/^export const lists = (.*)$/gm)].flatMap((m) => [...m[1].replace(/=== '\w+'/g, '').replace(/\/\/.*/, '').matchAll(/'(\w+)'/g)].map((x) => [name, x[1]])).concat([...text.matchAll(/\bmissing\('(\w+)'/g)].map((m) => [name, m[1]]))); assert.ok(waits.length > 40, `${waits.length} were found`); assert.deepEqual(waits.filter(([, list]) => !LISTS[list]), []);
});
test('a price without a date in a trade says that it has none', { skip }, async () => {
  const id = encodeURIComponent('commodity|elespo:510:507'); const { api } = await open('sell?tab=runs', PLAY); const run = async (...a) => { const got = await api.run(...a); return { ...got, run: { ...got.run, to: { ...got.run.to, updatedAt: null } } }; };
  const page = await open(`sell?tab=runs&run=${id}`, { ...PLAY, answers: { run } }); assert.match(page.text, /Buying price 1 day old, selling price no date/); assert.doesNotMatch(page.text, /undefined|NaN|null/);
});
test('a number that only starts to change at quality 500 stays as it is below that', { skip }, async () => {
  const id = 'c59ded24-31b3-4801-9a5e-ecd105088481'; let real = null; const late = (x) => (Array.isArray(x) ? x.map(late) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'points' ? [[500, 0], [1000, 20]] : late(v)])) : x);
  ({ api: real } = await open('blueprints', PLAY)); const page = await open(`blueprints?id=${id}`, { ...PLAY, answers: Object.fromEntries(['blueprint', 'blueprintMore', 'blueprintDetail'].filter((n) => real[n]).map((n) => [n, async (...a) => late(await real[n](...a))])) }); const says = async (n) => { await page.type('Quality of all materials', n); return page.region('right'); };
  assert.doesNotMatch(await says(0), /[+−]\d+%/); assert.doesNotMatch(await says(500), /[+−]\d+%/); assert.match(await says(750), /[+−]10%/); assert.match(await says(1000), /[+−]20%/);
});
