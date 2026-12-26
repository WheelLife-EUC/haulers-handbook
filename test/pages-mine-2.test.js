'use strict';
// Mining and salvage: Refine, Wrecks, Claims, Sell, Gear. The names are those of the plan (work.md, sections 9 to 14).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { open, skip, words, DATA } = require('./page.cjs');
const playing = { game: 'playing' };
const say = (n) => n.toLocaleString('en-US');
/** What the page says for a sum that is a guess: to the thousand from 100,000 on. */
const about = (n) => `~${say(n >= 100000 ? Math.round(n / 1000) * 1000 : Math.round(n))}`;
/** What must never stand on a page, and how many words may. The frame shows 33 more. */
const sane = (page) => { assert.doesNotMatch(page.text, /\b(undefined|null|NaN|Infinity|object)\b/); assert.ok(page.count + 33 < 200, `${page.count + 33} words in view`); };

/** The rows of a part with bars. */
const bars = (page, key) => page.root.querySelectorAll(`[data-key="${key}"] li`).map((li) => words(li));

// --- Refine ---
const refine = (q = 'key=gold&scu=32', more) => open(`mine?tab=refine${q && `&${q}`}`, { ...playing, ...more });
test('refine: the sum is right', { skip }, async () => {
  const page = await refine(); const r = page.data.all; const [best] = r.methods;
  assert.equal(r.station.bonus, 7); assert.ok(Math.abs(best.back - 32 * 0.45 * 1.07) < 1e-9); assert.ok(Math.abs(best.refined - best.back * r.sell.price) < 1); assert.equal(best.raw, 32 * r.ore.rawPrice);
  assert.equal(page.big, 'Refine it ~478,000 aUEC instead of 61,824 aUEC'); assert.equal(about(best.refined), '~478,000'); assert.equal(say(best.raw), '61,824');
  assert.match(page.region('left'), /At ARC-L2, 1 min away, with Dinyx Solventation/); assert.match(page.region('left'), /~478,000 15\.4 SCU refined 18 h/); assert.match(page.region('left'), /61,824 raw 24 days old/);
  assert.match(page.region('left'), /before the fee\./); assert.match(page.region('left'), /2 h 14 min at ARC-L1/); assert.equal(page.root.querySelector('.ticks').parentElement.getAttribute('data-hint'), 'ready at 2:16 AM'); sane(page);
  await page.press('one more'); assert.equal(Number(page.went.scu), 33); assert.match(page.big, new RegExp(about(page.data.all.sum))); await page.type('I have', '10'); assert.match(page.big, /instead of 19,320 aUEC/);
});
test('refine: the nearest good refinery wins', { skip }, async () => {
  for (const [key, short, bonus] of [['gold', 'ARC-L2', 7], ['agricium', 'Terra Gateway (Stanton)', 8], ['bexalite', 'MIC-L5', 12]]) {
    const page = await refine(`key=${key}`); const s = page.data.all.station; assert.equal(s.short, short); assert.equal(s.bonus, bonus); assert.match(page.main, /^Show the way/); assert.equal(page.data.all.best, true);
    const [first] = bars(page, 'refineries'); assert.match(first, new RegExp(`^${short.replace(/[()]/g, '\\$&')}`)); assert.match(first, new RegExp(`${bonus}% more`));
  }
  const page = await refine(); assert.ok(page.data.all.stations.some((s) => s.short === 'MIC-L2' && s.bonus === 9)); assert.match(page.region('cards'), /The nearest good one is chosen\./); // nine percent are five minutes away, seven percent one
  await page.press('Show the way to ARC-L2'); assert.deepEqual(page.went, { screen: 'way', place: page.data.all.station.station, system: 'Stanton', refine: { key: 'gold', scu: 32, method: 'Dinyx Solventation' } });
});
test('refine: another refinery and another method change the answer', { skip }, async () => {
  const page = await refine(); await page.press('MIC-L2'); assert.equal(page.main, 'Show the way to MIC-L2'); assert.match(page.big, /~487,000/); assert.match(page.region('left'), /At MIC-L2, 5 min away/);
  await page.press('Kazen'); assert.match(page.region('left'), /with Kazen Winnowing/); const m = page.data.all.methods.find((x) => x.name === 'Kazen Winnowing'); assert.match(page.big, new RegExp(about(m.refined))); await page.press('Show the way'); assert.equal(page.went.refine.method, 'Kazen Winnowing');
  await page.back(); assert.equal(page.main, 'Show the way to MIC-L2'); assert.match(page.region('left'), /with Kazen Winnowing/);
});
test('refine: all refineries, also those of other star systems', { skip }, async () => {
  const page = await refine(); const all = page.data.all.stations; const here = all.filter((s) => s.system === 'Stanton'); assert.equal(bars(page, 'refineries').length, 4);
  await page.press(`All ${here.length}`); assert.equal(bars(page, 'refineries').length, here.length); for (const s of here) assert.ok(bars(page, 'refineries').some((r) => r.startsWith(s.short)), s.short);
  await page.press('All'); assert.equal(bars(page, 'refineries').length, all.length); await page.press('Nyx'); assert.equal(bars(page, 'refineries').length, all.filter((s) => s.system === 'Nyx').length); await page.press('Show fewer'); assert.equal(bars(page, 'refineries').length, 4);
  for (const s of page.data.all.stations.slice(0, 1)) assert.ok(s.usedAt, 'how full it is comes with a day'); assert.match(bars(page, 'refineries')[0], /133% 34 days old/);
  // The fullest one has the longest bar, and what waits beyond 100% is hatched.
  const busy = await refine('key=gold&scu=32', { game: 'rough' }); const lines = [...busy.root.querySelectorAll('.bars.as-rows li')].map((li) => [Number(/\d+(?=%)/.exec(li.querySelector('.number').textContent)?.[0] ?? 0), parseFloat(li.querySelector('.bar').style.width), !!li.querySelector('.over')]); const top = Math.max(...lines.map(([used]) => used)); assert.equal(top, 200); assert.match(bars(busy, 'refineries').join(' '), /over 200%/); // some report thousands: the number says no more than that
  for (const [used, long, over] of lines) { assert.ok(Math.abs(long - (100 * used) / top) < 0.2, `${used}% is ${long} long`); assert.equal(over, used > 100); }
  // Behind a jump tunnel the map begins at the gate one comes out of, whether it is a refinery itself or not.
  for (const [q, gates] of [['key=gold&scu=32&at=Levski', 0], ['key=tin', 1]]) {
    const far = await refine(q, { form: 'wide' }); assert.equal(far.data.all.station.system, 'Nyx'); assert.match(far.region('right'), /from Stanton/); assert.match(far.region('left'), /At Levski, \d+ min and one jump away/);
    assert.equal(far.root.querySelectorAll('.gate').length, gates); assert.equal(far.root.querySelectorAll('.fly').length, 1);
  }
});
test('refine: the board is complete', { skip }, async () => {
  const page = await refine(); const { methods } = page.data.all; assert.equal(methods.length, 9); assert.equal(new Set(methods.map((m) => `${m.yield} ${m.cost}`)).size, 9);
  const card = page.part('Which method'); for (const m of methods) assert.equal(card.split(m.name.split(' ')[0]).length - 1, 1, m.name);
  const r = await page.api.refine('gold', 32); const twice = { ...r, methods: r.methods.map((m, i) => (i === 1 ? { ...m, cost: r.methods[0].cost } : m)) }; const list = await refine('key=gold', { answers: { refine: async () => twice } });
  assert.deepEqual(list.table.map((row) => row[0]).sort(), methods.map((m) => m.name).sort()); // two of the same kind have no field of their own, so it is a list again
});
test('refine: what is not known is said', { skip }, async () => {
  const real = (await (await refine()).api.refine('gold', 32)); const as = (change) => refine('key=gold', { answers: { refine: async () => ({ ...real, ...change({ ...real }) }) } }); const methods = (change) => ({ methods: real.methods.map((m) => ({ ...m, ...change(m) })) });
  const onlyRaw = await as(() => ({ ...methods(() => ({ refined: null, better: null })), sum: null, sell: null })); assert.equal(onlyRaw.big, 'Raw it brings 61,824 aUEC'); assert.match(onlyRaw.region('left'), /Nobody has reported what refined Gold brings\./); assert.equal(onlyRaw.main, 'Show who buys it raw');
  const none = await as(() => ({ ...methods(() => ({ refined: null, raw: null, better: null })), sum: null, sell: null })); assert.equal(none.big, 'No sell reports'); assert.doesNotMatch(none.text, /\b0 aUEC/); sane(none);
  const raw = await as(() => methods((m) => ({ refined: 50000, better: 'raw' }))); assert.equal(raw.big, 'Sell it raw 61,824 aUEC instead of ~50,000 aUEC'); await raw.press('Show who buys it raw'); assert.deepEqual(raw.went, { screen: 'sell', tab: 'worth', id: real.ore.rawId, places: 'sell' });
  const only = await refine('key=lindinium'); assert.match(only.big, /^Refined it brings ~786,000 aUEC No raw price is known\.$/); sane(only);
  const still = await refine('key=stileron'); assert.match(still.region('left'), /No refinery that takes Stileron has been reported\./); assert.equal(still.part('Refineries'), null); await still.press('Show all refineries'); assert.deepEqual(still.went, { screen: 'places', tab: 'map', services: 'refinery' });
});
test('refine: what is no ore for a refinery, and what is no longer there', { skip }, async () => {
  const gem = await refine('key=hadanite'); assert.equal(gem.big, 'Hadanite is sold as it is It needs no refinery.'); assert.equal(gem.part('Which method'), null); await gem.press('Show who buys it'); assert.equal(gem.went.screen, 'sell'); assert.equal(gem.went.places, 'sell');
  const gone = await refine('key=unobtainium'); assert.equal(gone.big, 'This ore is no longer in the game'); assert.equal(gone.main, 'Choose an ore');
  const start = await refine(''); assert.equal(start.big, 'Refining nearly always brings more than selling raw'); assert.doesNotMatch(start.text, /% more/); // no number of an ore that nobody chose
  await start.press('Choose an ore'); assert.match(start.small, /What do you have\?/); await start.type('choose an ore', 'goold', { enter: false }); assert.match(start.small, /No ore has "goold" in its name Gold/); await start.press('Gold'); assert.equal(start.went.key, 'gold'); assert.match(start.big, /^Refine it/);
});
test('refine: Quantainium says that it explodes, a busy refinery that its fee is higher', { skip }, async () => {
  const quant = await refine('key=quantainium'); assert.match(quant.region('left'), /^It explodes in your hold after a while\. Go straight to ARC-L1\./); sane(quant);
  const busy = await refine('key=bexalite'); assert.match(busy.region('left'), /Reported far more than full 2 days ago\. A busy refinery adds to its fee\./); assert.doesNotMatch((await refine()).text, /Reported 133% full/); // 34 days old: nobody knows how full it is now
  const far = await refine('key=tin'); assert.match(far.region('left'), /At Levski, 9 min and one jump away/); assert.match(far.region('cards'), /Refineries in Nyx/);
});
test('refine: the next visit begins with the last ore and amount', { skip }, async () => {
  const first = await refine(); await first.type('I have', '12'); assert.deepEqual((await first.api.settings()).refining, { key: 'gold', scu: 12 }); await first.type('I have', ''); assert.equal((await first.api.settings()).refining.scu, null); assert.match(first.big, /instead of 61,824 aUEC$/); // an empty field is a full hold again
  const last = { settings: { refining: { key: 'gold', scu: 12 } } }; assert.match((await refine('', last)).big, /^Refine it .* instead of 23,184 aUEC$/); const other = await refine('key=bexalite', last); assert.equal(other.data.scu, 12); assert.equal(other.data.ore.name, 'Bexalite'); // from the tab Ores: its ore, the last load
  const gone = await refine('', { settings: { refining: { key: 'unobtainium', scu: 5 } } }); assert.equal(gone.main, 'Choose an ore'); assert.equal(gone.big, 'Refining nearly always brings more than selling raw');
});
test('refine: the clock survives a restart', { skip }, async () => {
  const page = await refine(); await page.press('Another order'); assert.match(page.region('left'), /The terminal says how long:/); await page.type('Hours', '2', { enter: false }); await page.type('Minutes', '30'); // Enter starts it
  assert.deepEqual((await page.api.settings()).stripped, { 'commodity|gold': 15.4 }); // what comes back is in the load of the tab Sell
  assert.deepEqual(page.calls('addTimer'), [['Refinery order of 15.4 SCU Gold at ARC-L2', 150, false, { id: 'commodity|gold', scu: 15.4 }]]); assert.equal(page.said, 'The helper tells you over the game at 2:32 AM.'); assert.deepEqual(page.rows('orders').map((r) => r.replace(/ Remove$/, '')), ['at ARC-L1 2 h 14 min', '15.4 SCU Gold at ARC-L2 2 h 30 min']);
  await page.press('Remove', { nth: 1 }); assert.equal((await page.api.timers()).filter((t) => /Refinery/.test(t.text)).length, 1); assert.match(page.region('left'), /2 h 14 min at ARC-L1/);
  await page.press('Another order'); await page.press('Tell me when it is ready'); assert.doesNotMatch(page.region('left'), /How long does it take\?/); /* the second half of a double press */ await new Promise((go) => setTimeout(go, 450)); await page.press('Tell me when it is ready'); assert.match(page.region('left'), /How long does it take\?/); assert.equal((await page.api.timers()).filter((t) => /Refinery/.test(t.text)).length, 1); // without a time nothing starts, and it is said beside the fields
  assert.equal(page.focus, 'Hours'); await page.key('Escape'); assert.doesNotMatch(page.region('left'), /The terminal says how long:/); assert.ok(page.presses.includes('Another order')); // Escape folds it up again
  const { stage } = require('./ui/stage.cjs'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shot-')); const quiet = console.error; console.error = () => {};
  try { const first = await stage({ data: DATA, dir, who: 'new' }); first.api.addTimer('Refinery order at ARC-L2', 150); first.close(); const second = await stage({ data: DATA, dir, who: 'new' }); const [t] = second.api.timers(); second.close(); assert.equal(t.text, 'Refinery order at ARC-L2'); assert.ok(Math.abs(t.left - 150 * 60000) < 5000); } finally { console.error = quiet; fs.rmSync(dir, { recursive: true, force: true }); }
});
test('refine: an order that is taken away can be brought back, with its load', { skip }, async () => {
  const page = await refine('key=gold&scu=32', { settings: { stripped: { 'commodity|gold': 4, [RMC]: 2 } } }); const load = async () => (await page.api.settings()).stripped; const begin = async () => { if (!page.root.querySelector('.form')) await page.press('Another order'); await page.type('Hours', '30', { enter: false }); await page.press('Tell me when it is ready'); };
  await begin(); assert.deepEqual(await load(), { 'commodity|gold': 19.4, [RMC]: 2 }); assert.match(page.said, /over the game at \d+:\d\d [AP]M tomorrow\.$/); // added to what is there; 30 hours are not today
  const at = page.rows('orders').findIndex((r) => /Gold/.test(r)); await page.press('Remove', { nth: at }); assert.equal(page.said, 'The timer was removed.'); assert.deepEqual(await load(), { 'commodity|gold': 4, [RMC]: 2 }); assert.ok(!(await page.api.timers()).some((t) => /Gold/.test(t.text)));
  await page.note.undo(); const back = (await page.api.timers()).find((t) => /Gold/.test(t.text)); assert.equal(back.text, 'Refinery order of 15.4 SCU Gold at ARC-L2'); assert.deepEqual(back.load, { id: 'commodity|gold', scu: 15.4 }); assert.ok(Math.abs(back.left - 30 * 36e5) < 60000); assert.deepEqual(await load(), { 'commodity|gold': 19.4, [RMC]: 2 });
  const over = await refine('key=gold', { settings: { stripped: { 'commodity|gold': 15.4 } }, answers: { timers: async () => [{ id: 't1', text: 'Refinery order of 15.4 SCU Gold at ARC-L2', until: Date.now() - 6e10, left: 0, over: true }] } }); assert.match(over.region('left'), /^Your refinery order of 15\.4 SCU Gold at ARC-L2 is ready/); await over.press('Remove'); assert.deepEqual((await over.api.settings()).stripped, { 'commodity|gold': 15.4 }); // fetched, so it is there to be sold
});
test('refine: an amount no field takes, and a link that is remembered', { skip }, async () => {
  const huge = await refine('key=gold&scu=1e12'); assert.equal(huge.data.all.scu ?? huge.data.scu, 100000); const less = await refine('key=gold&scu=-5', { settings: { refining: { key: 'gold', scu: 12 } } }); assert.equal(less.data.all.scu ?? less.data.scu, 12);
  const page = await refine('key=gold&scu=32'); assert.deepEqual((await page.api.settings()).refining, { key: 'gold', scu: 32 });
});
test('refine: an order that is ready stands there first', { skip }, async () => {
  const soon = await refine('key=gold', { answers: { timers: async () => [{ id: 't1', text: 'Refinery order at ARC-L1', until: 1798099373644 + 4.6 * 60000, left: 4.6 * 60000, over: false }] } }); assert.match(soon.region('left'), /4 min \d+ s at ARC-L1/); // the last minutes count by the second
  const page = await refine('key=gold', { answers: { timers: async () => [{ id: 't1', text: 'Refinery order at ARC-L1', until: 1798099373644 - 60000, left: 0, over: true }] } });
  assert.match(page.region('left'), /^Your refinery order at ARC-L1 is ready/); await page.press('Show the way to ARC-L1'); assert.equal(page.went.screen, 'way'); assert.match(page.went.place, /^ARC-L1 /); await page.back(); await page.press('Remove'); assert.deepEqual(page.calls('removeTimer'), [['t1']]);
});
test('refine: a new player, no connection, prices that are missing', { skip }, async () => {
  const fresh = await refine('key=gold', { who: 'new', game: 'off' }); assert.match(fresh.region('left'), /At MIC-L2, with Dinyx Solventation/); assert.doesNotMatch(fresh.region('cards'), / min/); await fresh.press('Pick a place'); assert.deepEqual(fresh.asks, ['place']); assert.match(fresh.region('left'), /The terminal says how long it takes\./); sane(fresh); // no way without a place, so the best one
  const later = await refine('key=gold', { game: 'later' }); assert.match(later.region('left'), /Counted from Area 18, where you were 10 h ago\./); await later.press('Somewhere else?'); assert.deepEqual(later.asks, ['place']); assert.doesNotMatch((await refine()).text, /Counted from/);
  for (const [lists, says] of [['coming', /^Prices are on their way/], ['lost', /^The prices could not be loaded/]]) { const page = await refine('key=gold', { who: 'new', game: 'off', lists }); assert.match(page.big, says); assert.match(page.region('left'), /The clock for your order works already\./); await page.press('Tell me when it is ready'); await page.type('Minutes', '20', { enter: false }); await page.press('Tell me when it is ready'); assert.deepEqual(page.calls('addTimer'), [['Refinery order', 20, false, null]]); }
});
test('refine: the search finds the ores', { skip }, async () => {
  const page = await refine(); assert.deepEqual((await page.find('agri')).map((r) => [r.name, r.address]), [['Agricium', ['mine', { tab: 'refine', key: 'agricium' }]]]);
});

// --- Sell ---
const RMC = 'commodity|recycled material composite'; const UCM = 'commodity|construction materials'; const SCRAP = 'commodity|scrap'; const VULTURE = '34077e67-5e2c-4903-a17c-2d0e163751c7';
const sell = (load, more) => open(['mine', { tab: 'sell', ...(load && { load }), ...more?.params }], { ...playing, ...more });
const ladder = (page) => page.root.querySelectorAll('[data-key="others"] li').map((li) => words(li));
test('sell: one place for all', { skip }, async () => {
  const page = await sell(); assert.equal(page.big, '121,600 aUEC at Terra Mills HydroFarm'); assert.equal(page.main, 'Show the way'); assert.match(page.region('left'), /On Cellin, 4 min away 4 days old/); assert.equal(page.root.querySelector(`[data-key="have ${RMC}"]`).value, '16'); assert.match(page.region('left'), /Example: a MISC Fortune, full/); sane(page);
  assert.deepEqual(ladder(page), ['115,200 Grim HEX, 4 min', '113,600 Orison, 4 min', '102,400 Samson & Son\'s, under 1 min', '99,200 Orinth, 2 min']);
  await page.press('Show the way'); assert.equal(page.went.screen, 'way'); assert.deepEqual(page.went.stops, [{ place: 'Terra Mills HydroFarm, Cellin', system: 'Stanton', sell: [{ id: RMC, count: 16 }] }]);
  const two = await sell({ [RMC]: 10, [UCM]: 6 }); assert.equal(two.big, '143,000 aUEC at Orison'); assert.doesNotMatch(two.text, /An example/);
  const text = await open(`mine?tab=sell&load=${RMC}:10,${UCM}:6`, playing); assert.equal(text.big, two.big); // a link carries the load as text
  const typed = await sell(); await typed.type('RMC', '10'); assert.equal(typed.big.split(' ')[0], '76,000'); await typed.type('Construction Materials', '6'); assert.equal(typed.big, two.big);
  await typed.press(ladder(typed)[0].split(' ')[0]); const other = typed.big; assert.match(other, /^138,000 aUEC at Grim HEX/); await typed.press('Show the way'); assert.equal(typed.went.stops[0].place, 'Grim HEX, Yela'); await typed.back(); assert.equal(typed.big, other); // a place of the list makes itself the answer, and Back brings it back
  const low = await sell(null, { form: 'narrow' }); assert.equal(ladder(low).length, 3); assert.doesNotMatch(low.region('cards'), /RMC comes from/); await low.press('About the sum'); assert.match(low.small, /RMC comes from scraping a hull, construction materials from breaking it up\./); // a small window says less, and the rest behind the i
});
test('sell: the next visit begins with the last load', { skip }, async () => {
  const first = await sell(); await first.type('RMC', '10'); await first.type('Construction Materials', '6'); const { stripped } = await first.api.settings(); assert.deepEqual([stripped[RMC], stripped[UCM]], [10, 6]);
  const next = await sell(null, { settings: { stripped } }); assert.equal(next.big, '143,000 aUEC at Orison'); assert.doesNotMatch(next.text, /An example/); assert.match((await sell({ [RMC]: 16 }, { settings: { stripped } })).big, /^121,600/); // what an address brings goes before it
  const none = await sell(null, { settings: { stripped: {} } }); assert.equal(none.big, 'Put in what you have, and one place for all of it appears'); assert.doesNotMatch(none.text, /An example/);
  const gone = await sell(null, { settings: { stripped: { [RMC]: 10, 'commodity|unobtainium': 4 } } }); assert.match(gone.big, /^76,000/); assert.doesNotMatch(gone.text, /nobtainium/);
});
test('sell: another star system wins only with more than a tenth more', { skip }, async () => {
  const cutlass = await sell(); const { rows } = cutlass.data.all; const pyro = rows.find((r) => r.system === 'Pyro' && !r.tight); assert.equal(pyro.pay, 123200); assert.ok(pyro.pay < 121600 * 1.1); assert.match(cutlass.big, /Terra Mills/);
  const small = await sell({ [RMC]: 16 }, { before: (api) => api.setSettings({ shipId: VULTURE }) }); assert.equal(small.big, '136,000 aUEC at Seer\'s Canyon'); assert.match(small.region('left'), /In Stanton: 121,600 at Terra Mills HydroFarm\./); assert.match(small.region('left'), /in Pyro, 9 min and one jump away/); sane(small);
});
test('sell: a place with small pads is never the answer', { skip }, async () => {
  const page = await sell(); const seer = page.data.all.rows[0]; assert.equal(seer.short, 'Seer\'s Canyon'); assert.equal(seer.tight, true); assert.doesNotMatch(page.big, /Seer/); assert.doesNotMatch(ladder(page).join(), /Seer/); assert.doesNotMatch(page.region('right'), /Seer/);
  assert.match(page.region('left'), /Seer's Canyon pays 136,000, but has only small pads\./); assert.match(page.region('right'), /Pyro 123,200 at \w/);
});
test('sell: a missing price is not a zero', { skip }, async () => {
  const real = (await sell()).data.all; const none = { id: SCRAP, name: 'Scrap', why: 'no' };
  const page = await sell({ [RMC]: 16, [SCRAP]: 4 }, { answers: { sellAll: async () => ({ ...real, nowhere: [none] }) } }); assert.match(page.big, /^121,600/); assert.match(page.region('left'), /No sell reports for Scrap, so it is not in the sum\./);
  const nothing = await sell({ [SCRAP]: 4 }, { answers: { sellAll: async () => ({ ...real, rows: [], single: null, pair: null, nowhere: [none] }) } }); assert.equal(nothing.big, 'No sell reports'); assert.equal(nothing.main, null); assert.doesNotMatch(nothing.region('left'), /\b0 aUEC/);
  // Where somebody would buy it, the page says what stands in the way.
  const box = await sell({ 'commodity|elespo': 1 }); assert.equal(box.big, 'No shop takes it right now'); assert.match(box.region('left'), /Ashland takes Elespo only in boxes of 2 SCU or larger\./); const beside = await sell({ [RMC]: 16, 'commodity|elespo': 1 }); assert.match(beside.big, /^121,600/); assert.match(beside.region('left'), /Ashland takes Elespo only in boxes of 2 SCU/);
  for (const [why, says] of [['full', 'Every place that buys Scrap was reported full.'], ['room', 'No place that buys Scrap has room for it.'], ['old', 'For Scrap there are only old reports: 3,400 at Orison, ']]) {
    const x = { ...none, why, offer: { price: 3400, short: 'Orison', place: 'Orison, Crusader', system: 'Stanton', updatedAt: Date.now() - 70 * 864e5 } }; const page = await sell({ [RMC]: 16, [SCRAP]: 4 }, { answers: { sellAll: async () => ({ ...real, nowhere: [x] }) } }); assert.ok(page.region('left').includes(says), page.region('left'));
  }
  const empty = await sell({ [RMC]: 0 }); assert.equal(empty.big, 'Put in what you have, and one place for all of it appears'); assert.match(empty.part('For 1 SCU'), /RMC .*7,600/); sane(empty);
});
test('sell: two stops, a place where one stands, an ore that comes from Refine', { skip }, async () => {
  const pair = await sell({ [RMC]: 16, 'commodity|hadanite': 0.5 }); assert.equal(pair.big, '421,600 aUEC in two stops'); assert.match(pair.region('left'), /SAL-2 first, then Terra Mills HydroFarm/); await pair.press('Show the way'); assert.deepEqual(pair.went.stops.map((s) => s.place.split(',')[0]), ['Shubin Mining Facility SAL-2', 'Terra Mills HydroFarm']); assert.equal(pair.went.stops.flatMap((s) => s.sell).length, 2);
  const gold = await sell({ 'commodity|gold': 32 }); assert.equal(gold.big, '992,000 aUEC here in Area 18'); assert.equal(gold.main, 'Show the shop'); assert.doesNotMatch(gold.region('left'), /RMC|Scrap/); assert.doesNotMatch(gold.region('cards'), /RMC/); await gold.press('Something else'); assert.match(gold.small, /What else do you have\?/); sane(gold);
  await gold.press('All of it with what else I have'); assert.deepEqual(gold.went, { screen: 'sell', tab: 'have', have: 'commodity|gold:32' });
});
test('sell: a new player, not connected, Guide me, no prices', { skip }, async () => {
  // Nobody who has told neither place nor ship is sent through a jump: what lies behind it is a line. The same with Guide me.
  const free = await sell(null, { who: 'new', game: 'off' }); assert.equal(free.big, '121,600 aUEC at Terra Mills HydroFarm'); assert.match(free.region('left'), /In Pyro, one jump away: 136,000 at Seer's Canyon\./); assert.equal(free.main, 'Show it on the map'); sane(free);
  const fresh = await sell(null, { who: 'new', game: 'off', guided: true }); assert.match(fresh.big, /^121,600/); assert.match(fresh.region('left'), /On Cellin, a moon of Crusader/); assert.equal(fresh.main, 'Show it on the map'); assert.match(fresh.region('left'), /Only Stanton, because Guide me is on/); assert.match(fresh.region('left'), /Where are you\? ?Then you see how far each place is\./); sane(fresh); await fresh.press('Show it on the map'); assert.deepEqual([fresh.went.screen, fresh.went.tab, fresh.went.marks], ['places', 'map', ['Terra Mills HydroFarm, Cellin']]);
  const later = await sell(null, { game: 'later' }); assert.match(later.region('left'), /Counted from Area 18, where you were 10 h ago\./);
  const guided = await sell(null, { guided: true }); assert.match(guided.big, /^121,600/); assert.doesNotMatch(guided.region('right'), /Pyro/);
  for (const lists of ['coming', 'lost']) assert.equal((await sell(null, { who: 'new', game: 'off', lists })).waits, true); // the frame says so in place of the page
});
test('sell: only cargo is offered, what is still at the refinery is said', { skip }, async () => {
  const page = await sell(); await page.press('Something else'); const asked = page.calls('search').length; assert.ok((await page.api.search('rifle', { limit: 8, sell: true })).length > 0); assert.equal((await page.api.search('rifle', { limit: 8, sell: true, kind: 'commodity' })).length, 0); assert.equal(asked, 0); await page.type('Ore, gem or any cargo', 'rifle').catch(() => {}); for (const [, given] of page.calls('search')) assert.equal(given.kind, 'commodity');
  await page.press('Show the way'); assert.equal(page.went.screen, 'way'); const here = await sell({ 'commodity|gold': 32 }); await here.press('Show the shop'); assert.equal(here.went.screen, 'way'); assert.match((await open(['way', here.went], playing)).big, /sell/i);
  const waits = await sell({ 'commodity|gold': 15.4 }, { before: (api) => { api.addTimer('Refinery order of 15.4 SCU Gold at ARC-L2', 90, false, { id: 'commodity|gold', scu: 15.4 }); } }); assert.match(waits.region('left'), /15\.4 SCU Gold are still in the refinery at ARC-L2\./); assert.doesNotMatch((await sell(null, { before: (api) => { api.addTimer('Refinery order of 15.4 SCU Gold at ARC-L2', 90, false, { id: 'commodity|gold', scu: 15.4 }); } })).text, /still in the refinery/);
  const huge = await sell({ 'commodity|gold': 1e12, [RMC]: -4 }); assert.equal(huge.data.load['commodity|gold'], 100000); assert.equal(huge.data.load[RMC], 0);
});
test('sell: the same sum as Sell and trade', { skip }, async () => {
  for (const load of [{ [RMC]: 16 }, { [RMC]: 10, [UCM]: 6 }, { [RMC]: 600 }, { [SCRAP]: 30 }]) {
    const page = await sell(load); const there = await open(['sell', { tab: 'have', have: Object.entries(load).map(([id, scu]) => `${id}:${scu}`).join() }], { ...playing, before: (api) => api.setSettings({ selling: '' }) });
    assert.equal(page.big.match(/[\d,]+/)[0], there.big.match(/[\d,]+/)[0], JSON.stringify(load)); if (!page.data.all.pair) assert.equal(page.data.all.single.short, there.data.all.single.short);
  }
});

// --- Wrecks ---
const wrecks = (q = '', more) => open(`mine?tab=wrecks${q && `&${q}`}`, { ...playing, ...more }); const FORTUNE = '3d371fd4-50e2-4b5e-859f-1086e905c946';
test('wrecks: the job marks a wreck', { skip }, async () => {
  const page = await wrecks(); const { rows } = await page.api.missions({ type: 'Salvage', mine: 'can', by: 'payHour' }); const marked = rows.find((r) => !r.cost && r.wreck);
  assert.equal(page.big, `One job marks a wreck for you ${say(marked.net)} aUEC ${marked.title}`); assert.match(page.region('left'), /15 min, only once/); assert.equal(page.main, 'Open the job'); sane(page);
  await page.press('Open the job'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: marked.uuid }); await page.back(); await page.press('8 salvage jobs open to you'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'can', type: 'Salvage' }); assert.match((await open([page.went.screen, page.went], playing)).text, /\b8\b/); // the number there is the number here
  const next = await wrecks('', { before: (api) => api.setDid([marked.uuid], true) }); const job = next.data.job; assert.notEqual(job.id, marked.uuid); assert.equal(job.marks, false); assert.match(next.big, /^Bring RMC and ship parts and get 122,250 aUEC/); assert.match(next.region('left'), /It marks no wreck: buy a claim first\./); assert.match(next.region('left'), /Show the claims/); sane(next);
  assert.match(next.part('How it goes'), /Buy a claim.*Hand in the RMC/); assert.doesNotMatch(next.text, /over the game/); // the way of the first job helps nobody with this one
  const order = rows.find((r) => r.title === 'Salvage Order (RMC)'); assert.equal(order.wreck, null); const silent = await wrecks('', { answers: { missions: async () => ({ rows: [order], count: 1 }) } }); assert.match(silent.big, /^Bring RMC and get 45,000 aUEC/); assert.match(silent.region('left'), /Nyx.*15 min Its briefing names no wreck\./);
});
test('wrecks: the ship comes from the shop of the one rule', { skip }, async () => {
  const page = await wrecks(); const card = page.part('You need a salvage ship'); const pick = (await page.api.ship(FORTUNE)).rentPick; assert.equal(pick.short, 'Area 18'); assert.match(card, /28,350 aUEC a day for a MISC Fortune 5 days old Rent it here in Area 18\./); assert.match(card, /1 Rent a Fortune 2 Take the job F1, Contracts, Salvage 3 Fly to the wreck it is marked 4 Scrape the hull M, left button 5 Hand in the RMC building material from the hull$/);
  await page.press('Show the shop'); assert.equal(page.went.screen, 'way'); assert.equal(page.went.placeId, pick.placeId); assert.match((await open([page.went.screen, page.went], playing)).big, /rent the MISC Fortune/); const ship = await open(['ships', { id: FORTUNE }], playing); assert.match(ship.text, /28,350/); assert.ok(ship.text.includes(pick.shop.split(' - ')[0]));
  const fresh = await open('mine?tab=wrecks', { who: 'new' }); assert.match(fresh.part('You need a salvage ship'), /1 day old Rent it at Pyro Gateway \(Stanton\)\. Show the way How much money do you have\?/); await fresh.press('Show the way'); assert.equal(fresh.went.place, 'Pyro Gateway (Stanton)'); assert.deepEqual(fresh.went.buy, { id: FORTUNE, rent: true });
  const poor = await wrecks('', { game: 'rough' }); assert.match(poor.part('You need a salvage ship'), /You have 950 aUEC, so save a little first\./); await poor.press('Show what earns it'); assert.deepEqual(poor.went, { screen: 'jobs', tab: 'ways' });
});
test('wrecks: no profit is promised for a search', { skip }, async () => {
  const page = await wrecks(); assert.doesNotMatch(page.part('Or search in Stanton'), /aUEC/); assert.match(page.part('Or search in Stanton'), /Nobody knows what they bring\./);
  const { areas } = await page.api.salvage(); const best = areas.filter((a) => a.system === 'Stanton').sort((x, y) => y.chance - x.chance)[0]; assert.equal(best.chance, 25); assert.match(bars(page, 'near')[0], /^CRU L1, L2 and HUR L3 3 min 1 in 4$/); assert.equal(bars(page, 'near').length, 2);
  await page.press('All 16 places'); assert.equal(areas.length, 16); const rows = ['Stanton', 'Pyro', 'Nyx'].flatMap((s) => bars(page, `in ${s}`)); assert.equal(rows.length, 16); assert.doesNotMatch(page.region('cards'), /aUEC/);
  await page.press('CRU L1, L2 and HUR L3'); assert.equal(page.went?.id ?? page.view.params.id, best.areaId); const card = page.region('cards'); assert.match(card, /Up to 1 in 4 of the spots there hold wreckage 3 min away/); assert.match(card, /Loose hull pieces groups of 3 to 15, each shows 2,000 nearly all C2 a whole wreck, shows 2,400 1 in 200/); assert.doesNotMatch(card, /aUEC/);
  await page.press('hold wreckage'); assert.match(page.small, /up to 25 of 100 spots there hold something for a salvage ship/); await page.press('Show the way to HUR L3'); assert.deepEqual(page.went, { screen: 'way', place: 'HUR L3', system: 'Stanton', how: 'salvage' });
  const odd = await wrecks('', { answers: { salvage: async () => { const all = await page.api.salvage(); return { ...all, areas: all.areas.map((a) => (a.areaId === best.areaId ? { ...a, chance: null } : a)) }; } } }); await odd.press('All 16 places'); assert.ok(bars(odd, 'in Stanton').at(-1).endsWith('not known how often')); await odd.press('CRU L1, L2 and HUR L3'); assert.match(odd.region('cards'), /Not known how often/);
});
test('wrecks: your own salvage ship ends the renting', { skip }, async () => {
  const page = await wrecks('', { before: (api) => api.setSettings({ shipId: VULTURE }) }); assert.doesNotMatch(page.text, /You need a salvage ship|Rent|28,350/); assert.match(page.region('cards'), /^Your Vulture can do it The wrecks do not fight back, but other players may pass by\. How it goes 1 Take the job/); sane(page);
});
test('wrecks: each number is once a wreck and once a plate', { skip }, async () => {
  const page = await wrecks(); await page.press('Whole wrecks'); const list = page.rows('whole'); assert.deepEqual(list.map((r) => /([\d,]+)$/.exec(r)[1]), ['1,700', '1,850', '2,000', '2,400', '3,000']); const card = page.region('cards');
  assert.match(card, /Redeemer 1 find in 400 at ARC L5, CRU L4 and MIC L3 2,000/); assert.match(card, /A loose hull piece shows 2,000 too\./); assert.match(card, /C2 1 find in 200 at CRU L1, L2 and HUR L3 2,400/); assert.match(card, /890 1 find in 450 at Aaron Halo 3,000/);
  await page.press('Redeemer'); assert.match(page.region('cards'), /^ARC L5, CRU L4 and MIC L3 Up to 1 in 10/); await page.press('How it goes'); assert.match(page.region('cards'), /^You need a salvage ship/);
});
test('wrecks: over the game, without a job, without the lists, a place that is gone', { skip }, async () => {
  const page = await wrecks(); await page.press('Show it over the game'); assert.deepEqual(page.calls('follow').at(-1), [{ kind: 'earn', id: 'rented-salvage-ship' }]); await page.again(); assert.match(page.text, /Shown over the game Stop this way/); await page.press('Stop this way'); await page.again(); assert.doesNotMatch(page.text, /Stop this way/);
  const none = await wrecks('', { answers: { missions: async () => ({ rows: [], count: 0 }) } }); assert.equal(none.big, 'No salvage job is open to you right now'); assert.match(none.text, /Buy a wreck instead: the first costs 500 aUEC\./); assert.match(none.region('cards'), /Buy a wreck and empty it/); await none.press('Show the claims'); assert.deepEqual(none.went, { screen: 'mine', tab: 'claims' });
  const gone = await wrecks('id=nobody'); assert.equal(gone.main, 'Open the job'); sane(gone); const down = await open('mine?tab=wrecks', { lists: 'down' }); assert.equal(down.main, 'Open the job');
  const coming = await open('mine?tab=wrecks', { who: 'new', lists: 'coming' }); assert.equal(coming.big, 'Jobs and wreck places are on their way'); assert.match(coming.region('cards'), /5 Hand in the RMC/); const lost = await open('mine?tab=wrecks', { who: 'new', lists: 'lost' }); assert.equal(lost.big, 'The jobs could not be loaded'); await lost.press('Try again'); assert.equal(lost.calls('refresh').length, 1);
});

// --- Claims ---
const claims = (more) => open('mine?tab=claims', { ...playing, ...more });
/** The fields of the board: one list for each level, its name with what opens it in front. */
const levels = (page) => page.root.querySelectorAll('.board tbody tr').map((tr) => tr.children.map((c) => [words(c), c.querySelector('svg')?.getAttribute('aria-label')].filter(Boolean).join(' ')));
const lit = (page) => page.root.querySelectorAll('.board .cell').filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => words(c));
test('claims: the answer is the cheapest I can take here', { skip }, async () => {
  const page = await claims(); const { claims: all } = await page.api.salvage(); const here = all.filter((c) => c.level && c.where === 'Stanton' && ['yes', 'likely'].includes(c.can)); assert.equal(Math.min(...here.map((c) => c.cost)), 500);
  assert.equal(page.big, 'The first claim costs 500 aUEC in Stanton'); assert.equal(page.main, 'Show me how to take it'); assert.deepEqual(lit(page), ['500']); sane(page);
  await page.press('Show me how to take it'); assert.match(page.part('How to take it'), /1 Open your contracts F1, Contracts, Salvage 2 Look for Adagio Holdings 3 Take the one for 500 aUEC/); assert.match(page.region('cards'), /^Adagio Holdings, level by level/); await page.press('Show me how to take it'); assert.equal(page.part('How to take it'), null);
  await page.press('I have done it'); assert.deepEqual(page.calls('setDid').at(-1), [[here[0].uuid], true]); assert.equal(page.said, 'Noted.'); assert.equal(page.big, 'The next claim costs 300 aUEC in Stanton'); assert.deepEqual(lit(page), ['300']); assert.match(levels(page)[0][1], /500 done/); assert.match(levels(page)[1][0], /open to you/); assert.match(levels(page)[2][1], /one step away/);
  await page.press('I have done it'); assert.equal(page.big, 'A claim costs 300 aUEC in Stanton'); assert.match(page.region('left'), /Easy is open to you too, for 10,000 aUEC\./); assert.doesNotMatch(page.text, /I have done it/); // it can be bought again, and stays the cheapest
  await page.note.undo(); await page.again(); assert.equal(page.big, 'The next claim costs 300 aUEC in Stanton');
  const poor = await claims({ game: 'off', before: (api) => api.coachMoney(200) }); assert.equal(poor.main, 'Show what earns it'); assert.match(poor.region('left'), /500 aUEC in Stanton You have 200 aUEC, so save a little first\./); assert.match(poor.region('left'), /You need a salvage ship/); await poor.press('Show what earns it'); assert.deepEqual(poor.went, { screen: 'jobs', tab: 'ways' });
});
test('claims: the board holds every claim once', { skip }, async () => {
  const page = await claims(); const { claims: all } = await page.api.salvage(); assert.equal(all.length, 23); const board = levels(page); assert.deepEqual(board.map((r) => r[0]), ['Intro open to you, once', 'Very easy after an Intro', 'Easy after Very easy', 'Medium after Easy', 'Hard after Medium']); assert.equal(board.flatMap((r) => r.slice(1)).length, 15);
  for (const [y, level] of ['Intro', 'Very easy', 'Easy', 'Medium', 'Hard'].entries()) for (const [x, star] of ['Stanton', 'Pyro', 'Nyx'].entries()) assert.ok(board[y][x + 1].startsWith(`${say(all.find((c) => c.level === level && c.where === star).cost)} `), `${level} in ${star}`);
  assert.equal(page.rows('others').length, 2); assert.match(page.rows('others')[0], /Wrecked Ships for Sale near [\w ]+, Pyro 1,000 aUEC/); await page.press('3 in a Guild Hall, 3 without a known place'); assert.equal(page.rows('guild').length, 6); assert.match(page.text, /3 without a known place 150 to 10,000/); assert.match(page.rows('guild').join(), /near Nyx I, Nyx.*Nobody has listed where/);
  await page.press('Wrecked Ships for Sale'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: all.find((c) => c.title === 'Wrecked Ships for Sale').uuid });
  const wide = await claims({ form: 'wide' }); assert.equal(levels(wide).length, 5); assert.equal(wide.rows('others').length, 2); assert.equal(wide.root.querySelectorAll('.r-cards > .card').length, 2);
});
test('claims: a new level name does not break the board', { skip }, async () => {
  const one = await claims(); const real = await one.api.salvage(); const odd = real.claims.map((c) => (c.level === 'Hard' && c.where === 'Pyro' ? { ...c, level: null, title: 'Nightmare Wreck', way: null } : c)); const page = await claims({ answers: { salvage: async () => ({ ...real, claims: odd }) } });
  assert.equal(page.big, 'The first claim costs 500 aUEC in Stanton'); assert.equal(levels(page).length, 5); assert.equal(levels(page)[4][2], ''); assert.ok(page.rows('others').some((r) => /^Nightmare Wreck in Pyro 10,000 aUEC$/.test(r)));
  const more = await claims({ answers: { salvage: async () => ({ ...real, claims: [...real.claims, { ...real.claims.find((c) => c.level === 'Hard'), uuid: 'x', level: 'Brutal', cost: 90000 }] }) } }); assert.equal(levels(more)[5][0], 'Brutal after Hard'); // a level more is a row more
  const bare = await claims({ answers: { salvage: async () => ({ ...real, claims: real.claims.filter((c) => !c.level) }) } }); assert.match(bare.big, /costs/); assert.equal(bare.root.querySelector('.board'), null); assert.equal(bare.rows('others').length, 2); sane(bare);
  const none = await claims({ answers: { salvage: async () => ({ ...real, claims: [] }) } }); assert.equal(none.big, 'No company sells a wreck right now'); await none.press('Show the salvage jobs'); assert.deepEqual(none.went, { screen: 'jobs', tab: 'all', type: 'Salvage' });
});
test('claims: not known is not a no', { skip }, async () => {
  const page = await claims(); const { claims: all } = await page.api.salvage(); const easy = all.find((c) => c.level === 'Easy' && c.where === 'Stanton'); assert.equal(easy.can, 'ask'); const board = levels(page);
  assert.deepEqual(board[1].slice(1), ['300 one step away', '150 one step away', '150 one step away']); assert.deepEqual(board[2].slice(1), ['10,000 not open', '5,000 not open', '5,000 not open']); // with the words that open it beside
  await page.press('10,000'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: easy.uuid });
  const fresh = await open('mine?tab=claims', { who: 'new' }); assert.equal(fresh.big, 'The first claim costs 500 aUEC in Stanton'); assert.match(levels(fresh)[0][0], /open to all, once/); assert.match(fresh.region('left'), /Rent one at Pyro Gateway \(Stanton\)/); sane(fresh);
});
test('claims: what it brings, and what flies there', { skip }, async () => {
  const page = await claims(); const way = await page.api.coachWay('salvage-claims'); assert.match(page.part('What it can bring'), new RegExp(`${say(way.pays.low)} to ${say(way.pays.high)} aUEC 500 the claim 16 SCU of RMC, prices of 23 December`));
  await page.press('Rent one here in Area 18'); assert.deepEqual(page.went, { screen: 'ships', id: FORTUNE }); const own = await claims({ before: (api) => api.setSettings({ shipId: VULTURE }) }); assert.doesNotMatch(own.text, /You need a salvage ship/);
  const rough = await claims({ game: 'rough' }); assert.match(rough.part('You need a salvage ship'), /28,350 aUEC a day, you have 950 \d days? old Show what earns it/); for (const lists of ['coming', 'lost']) assert.equal((await open('mine?tab=claims', { who: 'new', lists })).waits, true);
});

// --- Gear ---
const gear = (q = 'for=small', more) => open(`mine?tab=gear&${/problem=/.test(q) ? q : `${q}&problem=heat`}`, { ...playing, ...more });
const SIZES = { roc: 0, small: 1, mole: 2 }; const TROUBLE = { heat: 'resistance', jumpy: 'instability', zone: 'window', weak: 'powerMax', waste: 'inert' }; const PROSPECTOR = 'f68ee841-88d1-46f3-a1e2-5dc71d9d5d97';
const plain = (name) => name.replace(/ (Mining Laser|Scraper Module|Tractor Module|Tractor Beam|Salvage Head|Module)$/, '');
/** How much a thing helps against a problem, nothing when it does not. */
const helps = (g, problem) => (problem === 'weak' && g.kind === 'laser' ? g.powerMax : Math.abs(g.effects.find((e) => e.key === (problem === 'weak' ? 'power' : TROUBLE[problem]) && e.good)?.n ?? 0));
test('gear: the answer helps with the problem', { skip }, async () => {
  const first = await open('mine?tab=gear', playing); assert.match(first.big, /^Lawson laser 40% less resistance$/); assert.match((await open('mine?tab=gear', { game: 'off', before: (api) => api.setSettings({ shipId: PROSPECTOR }) })).big, /^Klein-S1 laser/); // the ship one flies, else the ROC, and the most common problem
  const all = await first.api.miningGear();
  for (const [ship, size] of Object.entries(SIZES)) for (const problem of Object.keys(TROUBLE)) {
    const page = await gear(`for=${ship}&problem=${problem}`); sane(page); const fits = all.filter((g) => g.size === size && g.kind === 'laser' && g.offer?.system === 'Stanton'); const most = Math.max(...fits.map((g) => helps(g, problem)));
    if (!most) { assert.equal(page.big, 'Nothing that is sold helps with this', `${ship} ${problem}`); assert.ok(!all.some((g) => g.size === size && g.kind === 'laser' && helps(g, problem))); continue; }
    const g = all.find((x) => plain(x.name) === /^(.+) laser /.exec(page.big)[1]); assert.equal(helps(g, problem), most, `${ship} ${problem}`); assert.ok(page.big.includes(problem === 'weak' ? `${say(most)} full power` : `${most}% `), page.big);
  }
  const page = await gear('for=mole&problem=zone'); await page.press('MOLE'); await page.press('Prospector or Golem'); assert.equal(page.big, 'Hofstede-S1 laser 60% larger green zone'); await page.press('Too much waste'); assert.equal(page.big, 'Klein-S1 laser 30% less waste'); assert.equal((await open('mine?tab=gear', playing)).big, page.big); // both are kept
  // In a small window each of the two hangs on a button, and says the same.
  const { big: jumpy } = await gear('for=small&problem=jumpy'); const low = await gear('for=small', { form: 'narrow' }); assert.equal(low.region('head'), 'For Prospector or Golem Problem Too hard to heat'); assert.match(low.big, /^Klein-S1 laser/); await low.press('Too hard to heat'); assert.match(low.small, /^What goes wrong at the rock\? Too hard to heat Too jumpy /); await low.press('Too jumpy'); assert.equal(low.small, null); assert.equal(low.big, jumpy); assert.match(low.region('head'), /Too jumpy$/);
  await low.press('Prospector or Golem'); await low.press('Salvage ship'); assert.equal(low.region('head'), 'For Salvage ship'); assert.match(low.big, /^Cinch module/); sane(low);
});
test('gear: the drawback is said', { skip }, async () => {
  const page = await gear(); assert.match(page.region('left'), /But instability goes up by 35%/); assert.match((await gear('for=small&problem=weak')).region('left'), /But the green zone shrinks by 40%/); assert.match((await gear('for=small&problem=jumpy')).region('left'), /But resistance goes up by 25%/);
  assert.doesNotMatch((await gear('for=roc&problem=jumpy')).region('left'), /But /); // that one changes nothing else
  const rows = (await gear()).table; assert.deepEqual(rows[0], ['Hofstede-S1 12,750, here', '-30%', 'instability 10% green zone 60%']); assert.deepEqual(rows[1], ['Helix I 58,000, here', '-30%', 'green zone 40%']); // less waste is no news, the answer has as much of it
});
test('gear: no drawback is kept back', { skip }, async () => {
  const WORD = { resistance: 'resistance', instability: 'instability', window: 'green zone', rate: 'green zone speed', power: 'power', inert: 'waste', extraction: 'extraction', overcharge: 'overcharge speed', shatter: 'damage when it breaks' }; let seen = 0;
  for (const form of ['tall', 'wide']) for (const ship of Object.keys(SIZES)) for (const problem of Object.keys(TROUBLE)) {
    const page = await gear(`for=${ship}&problem=${problem}`, { form }); const all = await page.api.miningGear(); const rows = page.root.querySelectorAll('.r-cards tbody tr').map((r) => words(r));
    for (const row of rows) { const g = all.filter((x) => row.startsWith(`${plain(x.name)} `)).sort((x, y) => y.name.length - x.name.length)[0]; for (const e of g.effects.filter((x) => !x.good)) { seen++; assert.ok(row.includes(`${WORD[e.key]} ${say(Math.abs(e.n))}%`), `${ship} ${problem}: ${e.key} ${e.n} in "${row}"`); } }
    const one = all.find((x) => plain(x.name) === /^(.+) (laser|module) /.exec(page.big)?.[1]); for (const e of one?.effects.filter((x) => !x.good) ?? []) assert.ok(page.region('left').includes(`${Math.abs(e.n)}%`), `${one.name}: ${e.key}`);
  }
  assert.ok(seen > 30, String(seen));
});
test('gear: the shop of the one rule', { skip }, async () => {
  const page = await gear(); const klein = page.data.lasers[0]; assert.equal(klein.offer.short, 'New Babbage'); assert.match(page.region('left'), /10,150 aUEC 5 days old New Babbage, 5 min away/); assert.doesNotMatch(page.region('left'), /Levski/);
  await page.press('Show the way to New Babbage'); assert.equal(page.went.screen, 'way'); assert.equal(page.went.place, klein.offer.place); assert.equal(page.went.buy, klein.entryId); await page.back(); assert.match(page.big, /^Klein-S1/);
  await page.press('Open the laser'); assert.deepEqual(page.went, { screen: 'gear', id: klein.entryId }); assert.match((await open(['gear', { id: klein.entryId }], playing)).text, /New Babbage/);
  const here = await gear('for=small&problem=zone'); assert.match(here.region('left'), /12,750 aUEC 5 days old here in Area 18/); assert.equal(here.main, 'Show the shop'); await here.press('Show the shop'); assert.equal(here.went.screen, 'way'); assert.match((await open([here.went.screen, here.went], playing)).big, /Dumper's Depot and buy the Hofstede-S1/);
});
test('gear: nothing that does not fit', { skip }, async () => {
  const all = new Map((await (await gear()).api.miningGear()).map((g) => [g.entryId, g]));
  for (const [ship, size] of Object.entries(SIZES)) for (const problem of Object.keys(TROUBLE)) { const { lasers, modules } = (await gear(`for=${ship}&problem=${problem}`)).data; for (const g of lasers) assert.equal(all.get(g.entryId).size, size, `${g.name} for ${ship}`); if (ship === 'roc') assert.equal(modules.length, 0); else for (const g of modules) assert.equal(all.get(g.entryId).kind, 'module'); }
});
test('gear: all 47 are reachable', { skip }, async () => {
  const page = await gear(); const all = await page.api.miningGear(); const WORD = { resistance: 'resistance', instability: 'instability', window: 'green zone', rate: 'green zone speed', power: 'power', inert: 'waste', extraction: 'extraction', overcharge: 'overcharge speed', shatter: 'damage when it breaks' };
  await page.press('All 47 with every number'); assert.equal(page.big, 'Every laser and module'); const price = (g) => (g.offer ? say(g.offer.price) : 'No shop sells it');
  const check = (g, row, numbers) => { for (const n of [...numbers, ...g.effects.map((e) => `${WORD[e.key]} ${say(Math.abs(e.n))}%`), price(g)]) assert.ok(row.includes(n), `${g.name}: ${n} in "${row}"`); };
  const lasers = all.filter((g) => g.kind === 'laser'); assert.equal(page.table.length, 17); for (const g of lasers) check(g, page.table.find((r) => r[0].startsWith(plain(g.name) + ' size')).join(' '), [`size ${g.size}`, g.slots ? `${g.slots} module slot` : 'no module slot', `${say(g.powerMin >= 1000 ? Math.round(g.powerMin) : g.powerMin)} to ${say(g.powerMax)}`, `${g.range} m`, `at most ${g.maxRange} m`, say(g.extraction)]);
  await page.press('Modules'); const modules = all.filter((g) => g.kind === 'module'); assert.equal(page.table.length, 30); for (const g of modules) check(g, page.table.find((r) => new RegExp(`^${plain(g.name)} (always|\\d)`).test(r[0])).join(' '), [g.active ? `${g.charges} uses of ${g.seconds} s` : 'always on']);
  assert.match(page.table.find((r) => r[0].startsWith('ROC '))[1], /the game lists no effects/); assert.equal(lasers.length + modules.length, all.length);
  await page.press('price'); assert.match(page.table[0][0], /^Lifeline/); await page.press('Lifeline'); assert.equal(page.went.screen, 'gear'); await page.back(); await page.press('Back to the answer'); assert.match(page.big, /^Klein-S1 laser/); assert.deepEqual(page.find('klein').map((r) => r.name), ['Klein-S1 Mining Laser', 'Klein-S2 Mining Laser']);
  await page.press('6 gadgets'); assert.deepEqual(page.went, { screen: 'gear', tab: 'tools', list: 'mining' });
});
test('gear: where nothing is sold, and for whom it is too early', { skip }, async () => {
  const none = await gear('for=roc&problem=waste'); assert.equal(none.big, 'Nothing that is sold helps with this'); assert.match(none.region('left'), /Nothing that fits a ROC changes it at all\./); await none.press('Show every laser'); assert.equal(none.table.length, 17); await none.back(); assert.equal(none.big, 'Nothing that is sold helps with this');
  const real = await none.api.gearFor('small', 'heat', 'laser'); const lost = await gear('for=small', { answers: { gearFor: async () => real.map((g) => ({ ...g, offer: null })) } }); assert.equal(lost.big, 'Nothing that is sold helps with this'); assert.match(lost.region('cards'), /Lasers that would help .*Klein-S1 No shop sells it -45%/); sane(lost);
  const fresh = await open('mine?tab=gear&for=roc&problem=heat', { who: 'new' }); assert.match(fresh.region('left'), /You do not need it for your first gems: a rented ROC comes with a laser\./); assert.equal(fresh.main, 'Show it on the map'); sane(fresh);
  const poor = await gear('for=small', { game: 'rough' }); assert.match(poor.region('left'), /You have 950 aUEC, so save a little first\./); await poor.press('Show what earns it'); assert.deepEqual(poor.went, { screen: 'jobs', tab: 'ways' });
  const later = await gear('for=small', { game: 'later' }); assert.match(later.region('left'), /Counted from Area 18, where you were 10 h ago\./); sane(later); const roc = await gear('for=roc&problem=weak'); const rest = roc.rows('rest'); assert.match(rest[0], /^Too hard to heat Lawson, 4,950, .*40% less resistance$/); assert.equal(rest.length, 3); await roc.press('Too jumpy Arbor'); assert.match(roc.big, /^Arbor MHV laser 40% less instability/); /* no module fits a ROC: what its lasers do for the rest */ assert.match((await gear('for=roc&problem=weak')).region('left'), /S0 Helix laser 1 full power The next best has 0\.8\./);
});

// --- Gear for salvage ---
test('salvage gear: the answer keeps the most of those sold', { skip }, async () => {
  const page = await gear('for=salvage'); const all = await page.api.gearFor('salvage'); const sold = all.filter((g) => g.offer); assert.equal(page.big, 'Cinch module nothing of the hull is lost'); assert.equal(Math.max(...sold.map((g) => g.strong)), sold.find((g) => g.name.startsWith('Cinch')).strong);
  const hart = all.find((g) => g.name.startsWith('Hart')); assert.equal(hart.strong, 100); assert.equal(hart.offer, null); assert.match(page.region('left'), /11,150 aUEC 1 day old Pyro Gateway \(Stanton\), 2 min away/); await page.press('Show the way'); assert.equal(page.went.buy, sold[0].entryId); sane(page);
  const none = await gear('for=salvage', { answers: { gearFor: async () => all.map((g) => ({ ...g, offer: null })) } }); assert.equal(none.big, 'No shop sells a scraper module right now'); assert.equal(none.table.filter((r) => /No shop sells it/.test(r[0])).length, 5);
});
test('salvage gear: the five numbers of each are those of the service', { skip }, async () => {
  const page = await gear('for=salvage'); const { parts } = await page.api.salvage(); const scrapers = parts.filter((p) => p.stats.some((s) => s.key === 'efficiency')); assert.equal(page.table.length, scrapers.length);
  for (const p of scrapers) { const at = (key) => p.stats.find((s) => s.key === key).value; const row = page.table.find((r) => r[0].startsWith(plain(p.name))); assert.deepEqual(row.slice(1), [`${at('speed')}×`, `${at('radius')}×`, `${at('efficiency')}%`]); assert.ok(row[0].endsWith(p.offer ? `${say(p.offer.price)}, ${p.offer.here ? 'here' : `${Math.round(p.offer.minutes)} min`}` : 'No shop sells it'), row[0]); }
  const ages = page.root.querySelectorAll('[data-key="scrapers"] .dot').map((d) => words(d, true)); assert.deepEqual(ages, scrapers.filter((p) => p.offer).sort((p, q) => q.stats.find((s) => s.key === 'efficiency').value - p.stats.find((s) => s.key === 'efficiency').value).map((p) => (p.offer.days === 1 ? '1 day old' : `${p.offer.days} days old`))); // the age is on the dot beside the price
});
test('salvage gear: nothing says which earns more', { skip }, async () => {
  const page = await gear('for=salvage'); assert.match(page.text, /Nobody has published which one brings the most in an hour\./); assert.doesNotMatch(page.text.replace(/Nobody has published which one brings the most in an hour\./, ''), /earn|profit|an hour|pays|brings/i);
});
test('salvage gear: all of today\'s three tables are here', { skip }, async () => {
  const page = await gear('for=salvage'); const { parts } = await page.api.salvage(); assert.equal(parts.length, 12); assert.equal(page.rows('beams').length, 2); await page.press('3 more beams'); const beams = page.rows('beams'); assert.equal(beams.length, 5); assert.match(beams[1], /SureGrip HV-S3 a beam, pulls 2,250 kN, reaches 150 m 23,180 2 min/);
  await page.press('Salvage heads'); const seen = [...page.table.map((r) => r[0]), ...beams, page.small].join(' '); for (const p of parts) assert.ok(seen.includes(plain(p.name)), p.name); assert.match(page.small, /Baler size 2, Greycat Industrial, no shop sells it/); await page.press('Baler'); assert.equal(page.went.screen, 'gear');
  const wide = await gear('for=salvage', { form: 'wide' }); assert.equal(wide.table.length, 5); assert.equal(wide.rows('beams').length, 2); await wide.press('What fits my ship?'); assert.equal(wide.went.screen, 'myship');
});
test('the five pages: under 200 words in every state and form', { skip }, async () => {
  for (const q of ['tab=refine&key=gold&scu=32', 'tab=wrecks', 'tab=claims', 'tab=sell', 'tab=gear&for=small&problem=heat', 'tab=gear&for=salvage']) for (const form of ['tall', 'wide', 'narrow'])
    for (const state of [{ game: 'playing' }, { game: 'rough' }, { game: 'later' }, { game: 'playing', lists: 'down' }, { game: 'off', who: 'new' }, { game: 'off', who: 'new', guided: true }]) { const page = await open(`mine?${q}`, { ...state, form }); try { sane(page); } catch (err) { throw new Error(`${q} ${form} ${JSON.stringify(state)}: ${err.message}`); } }
});
test('claims: a link of the board says by itself which claim it is', { skip }, async () => {
  const page = await claims(); const ears = page.root.querySelectorAll('[data-key="all"] a, [data-key="all"] button').map((x) => x.getAttribute('aria-label')).filter((x) => /claim/.test(x ?? '')); assert.ok(ears.length > 5, `${ears}`); assert.equal(new Set(ears).size, ears.length); for (const x of ears) assert.match(x, /^[A-Z][a-z ]+ claim in \w+, [\d,]+ aUEC, (done|open to you|most likely open|one step away|not open)$/);
});
test('sell: the large line is the first heading', { skip }, async () => {
  for (const form of ['tall', 'wide', 'narrow']) { const page = await open('mine?tab=sell', { ...playing, form }); assert.equal(page.root.querySelectorAll('h1, h2, h3')[0].localName, 'h1', form); }
});
test('gear: a laser for weak rocks is told by how much stronger it is', { skip }, async () => {
  const page = await open('mine?tab=gear&for=roc&problem=jumpy', playing); assert.match(page.text, /25% more power than the others/); assert.doesNotMatch(page.text, /1 full power/);
});
