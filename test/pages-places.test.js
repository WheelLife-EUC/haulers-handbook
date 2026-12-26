'use strict';
// The pages of Places in the new window: what one can do here, one place and the way there, the map, the list. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const n = (x) => Math.round(x).toLocaleString('en-US'); const flat = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const NOW = 1798099374000; const MIN = 60000; const ARCL4 = 'places?tab=place&id=id_space_station:4'; const RUIN = 'places?tab=place&id=id_space_station:45'; const LEVSKI = 'places?tab=place&id=id_city:2';
const picked = (ago = 20, name = 'Area 18, ArcCorp') => ({ at: { place: name, name: name.split(',')[0], system: 'Stanton', by: 'you', seen: NOW - ago * MIN } });
const P = { game: 'playing' }; // the game itself says where the player is and which job is tracked
const AT = { settings: picked() }; // the same player without the game: a place that was picked. What does not need the game stands on this one, a service without news is used again
const FREE = { settings: { ...picked(), legalOnly: false } };
/** An age in the words of a row. */
const old = async (at) => (await import('../src/ui/parts/index.mjs')).howOld(at, 'row');
const spots = (page) => [...page.root.querySelectorAll('.spot')]; const key = (s) => s.dataset.key.slice(4);

// --- Here ---
test('what sells here starts with your own things, then with what beats the usual price most', { skip }, async () => {
  const page = await open('places', P); assert.equal(page.big, 'Deliver 2 more SCU of Agricium here'); assert.equal(page.main, 'Open the job'); assert.match(page.text, /For "Small cargo haul to Area 18"\. 3\d min left\./);
  assert.deepEqual(page.data.sell.cargo.map((r) => r.name), ['Agricium', 'Gold', 'Lindinium']); const p = await page.api.place('id_city:1'); const over = (r) => r.offer.price / r.usualSell;
  const good = p.cargoSell.filter((r) => !r.illegal && r.usualSell && !r.offer.old && r.what !== 'Cargo, temporary' && r.name !== 'Agricium').sort((a, b) => over(b) - over(a)); assert.deepEqual(good.slice(0, 2).map((r) => r.name), ['Gold', 'Lindinium']);
  const card = page.part('Sell here'); assert.match(card, /120,000 aUEC for your 12 SCU of Agricium 18 hours old noted in Lorville Show all 84/); assert.match(card, /for 1 SCU usual Agricium 10,000 \+6%/); assert.doesNotMatch(card, /Lindinium/, 'two rows are enough'); assert.match(card, /Gold 31,000 \+19%/); assert.match(page.ear, /usual/);
  await page.press('Open the job'); assert.deepEqual([page.went.screen, page.went.tab, page.went.id], ['jobs', 'job', p.step.id]);
});
test('a load that is written down somewhere else says where', { skip }, async () => {
  const page = await open('places', AT); assert.equal(page.big, 'Your 12 SCU of Agricium would bring 120,000 aUEC here'); assert.match(page.rows('sells').join(' ') || page.part('Sell here'), /yours, noted in Lorville/);
  const there = await open(ARCL4, AT); assert.match(there.part('Your 12 SCU of Agricium'), /144,000 aUEC 24,000 more than here 21 hours old noted in Lorville/);
  const none = await open(ARCL4, { ...AT, before: async (api) => { for (const s of await api.stash()) if (s.entryId === 'commodity|agricium') await api.removeStash(s.id); } }); assert.match(none.part('Your 12 SCU of Agricium'), /144,000 aUEC/); assert.doesNotMatch(none.text, /noted in/);
});
test('two prices in one row have one age, the older one', { skip }, async () => {
  const page = await open('places', AT); const rows = page.rows('buys'); const p = await page.api.place('id_city:1'); const [top, ...next] = page.data.buy.cargo; const best = p.cargoBuy.find((x) => x.id === top.id); assert.equal(rows.length, 2); const { howOld } = await import('../src/ui/parts/index.mjs');
  assert.ok(page.part('Worth buying here').includes(`+${n(best.profit)} for 1 SCU ${top.name} to ${best.best.short}, ${top.name === 'Processed Food' ? '1 min away ' : ''}${n(best.offer.price)} here, ${n(best.best.price)} there ${howOld(Math.min(best.offer.updatedAt, best.best.updatedAt))} Show all 14`), page.part('Worth buying here')); assert.ok(!rows.join().includes(top.name), 'the best one stands there once');
  for (const [i, r] of next.entries()) { const both = p.cargoBuy.find((x) => x.id === r.id); const at = Math.min(both.offer.updatedAt, both.best.updatedAt); assert.ok(rows[i].endsWith(`+${n(both.profit)} ${await old(at)}`), rows[i]); assert.equal((rows[i].match(/\d+ (min|h|days?|months?)\b/g) ?? []).length, 1, rows[i]); }
});
test('gear and cargo have the same two lists', { skip }, async () => {
  const page = await open('places', AT); const sell = () => page.part('Sell here'); const buy = () => page.part('Worth buying here'); assert.match(sell(), /Cargo 84 Gear 7/); assert.match(buy(), /Cargo 14 Gear 943/);
  assert.match(sell(), /over the usual price|120,000 aUEC/); await page.press('Gear 7'); assert.match(sell(), /10,776 aUEC for Colossus Bomb/); await page.press('Gear 943'); assert.match(buy(), /943 things in 10 shops/); assert.match(buy(), /Cubby Blast .*315 things/);
  await page.press('Show all 10 shops'); assert.equal(page.went.all, 'buy'); assert.equal(page.big, 'Area 18 has 10 shops'); assert.equal(page.rows('shops').length, 10);
  await page.press('Cubby Blast'); assert.equal(page.went.shop, 'Cubby Blast'); assert.equal(page.big, 'Cubby Blast sells 315 things'); await page.press('Back to Area 18'); assert.equal(page.went.all, undefined); assert.match(page.big, /^Your 12 SCU/);
  const there = await open(ARCL4, AT); assert.match(there.part('Sell there'), /Cargo 28 Gear 0/); assert.match(there.part('Worth buying there'), /427 things/, 'what was looked at last counts for the next place too'); await there.press('Cargo 28'); await there.press('Cargo 2'); assert.match(there.part('Worth buying there'), /Scrap to Endgame/);
});
test('the shops of a place have all its gear', { skip }, async () => {
  const page = await open('places', AT); const p = await page.api.place('id_city:1'); assert.equal(page.data.buy.shops.reduce((sum, s) => sum + s.sells, 0), p.gearBuy.length); assert.equal(p.gearBuy.length, 943);
  for (const s of page.data.buy.shops) assert.equal(p.gearBuy.filter((r) => r.shop === s.shop).length, s.sells, s.shop);
  const { api } = page; const first = p.gearBuy.find((r) => r.shop === 'Hot Dogs'); const shop = await open('places?shop=Hot Dogs', { ...AT, answers: { place: async (...x) => { const it = await api.place(...x); return { ...it, gearBuy: it.gearBuy.map((r) => ({ ...r, isNew: r.id === first.id })) }; } } });
  assert.equal(shop.big, 'Hot Dogs sells 9 things'); assert.equal(shop.table.filter((r) => /\bnew\b/.test(Object.values(r).join(' '))).length, 1, 'what the update brought is marked'); assert.ok(shop.text.includes(`${first.name} new`));
});
test('what is worth buying here is sold where my ship can land', { skip }, async () => {
  const page = await open('places', AT); const p = await page.api.place('id_city:1'); assert.ok(page.data.buy.cargo.length); for (const r of page.data.buy.cargo) assert.equal(p.cargoBuy.find((x) => x.id === r.id).best.tight, false);
  const tight = await open('places', { ...AT, answers: { place: () => ({ ...p, cargoBuy: p.cargoBuy.map((r) => (r.name === 'Processed Food' ? { ...r, best: { ...r.best, tight: true } } : r)) }) } }); assert.doesNotMatch(tight.part('Worth buying here'), /Processed Food/); assert.match(tight.part('Worth buying here'), /Waste/);
});
test('a safe zone nobody reported is not called unsafe', { skip }, async () => {
  assert.match((await open('places', AT)).region('left'), /Safe zone/); const page = await open(RUIN, AT); assert.match(page.region('left'), /No safe zone reported/); assert.doesNotMatch(page.ear, /not safe|unsafe|dangerous/i);
  await page.press('No safe zone reported'); const said = await page.api.coachAnswer('armistice-zone'); assert.ok(page.small.includes(said.title)); assert.ok(page.small.includes(said.short));
});
test('a hollow sign names the nearest place by flight time, the same planet first', { skip }, async () => {
  const page = await open('places', AT); const signs = page.region('cards'); assert.match(signs, /Refinery ARC-L1, 1 min/); assert.match(signs, /Freight elevator Riker Memorial Spaceport, same planet/); assert.match(signs, /Loading dock Pyro Gateway \(Stanton\), 2 min/);
  for (const [id, o] of Object.entries(page.data.by)) { const { rows: [first] } = await page.api.nearestWith(id); assert.equal(o.id, first.id, id); assert.ok(!page.data.place.services.includes(id)); }
  await page.press('Refinery'); assert.deepEqual([page.went.tab, page.went.id], ['place', 'id_space_station:1']);
});
test('a sign that is there says what it is good for and leads on', { skip }, async () => {
  const page = await open('places', AT); const p = await page.api.place('id_city:1'); const said = async (id) => { const w = await page.api.coachAnswer(id); assert.ok(page.small.includes(w.title) && page.small.includes(w.short), id); };
  await page.press('Refuel'); await said('repair-refuel-restock'); assert.ok(page.small.includes(`Hydrogen ${n(p.fuel.hydrogen.price)} aUEC`)); await page.press('Clinic'); await said('heal-myself'); await page.press('Show all steps'); assert.deepEqual(page.went, { screen: 'help', tab: 'answer', id: 'heal-myself' });
  const there = await open(ARCL4, AT); await there.press('Cargo trading'); await there.press('See what sells there'); assert.equal(there.went.all, 'sell'); const shop = await open('places', AT); await shop.press('Shops'); assert.equal(shop.big, 'Area 18 has 10 shops');
});
test('from a belt no way is known, and no place is called the nearest', { skip }, async () => {
  const belt = { settings: picked(20, 'Aaron Halo') }; const page = await open('places', belt); assert.equal(page.big, 'Nothing is reported at Aaron Halo'); assert.match(page.part('What is here'), /These places have them\. How long the flight takes isn\u2019t known\./); assert.doesNotMatch(page.part('What is here'), /\d min|not known|nearest/); for (const o of Object.values(page.data.by)) assert.equal(o.known, false);
  for (const tab of ['map', 'list']) { const to = await open(`places?tab=${tab}&services=refinery`, belt); assert.match(to.big, tab === 'map' ? /^There are 10 refineries in Stanton$/ : /^There are 22 refineries$/); assert.match(to.region('left'), /The way there isn\u2019t known\./); assert.equal(to.main, null); assert.doesNotMatch(to.ear, /nearest|\d min/); }
});
test('a new place from the game changes the page, unless the player looks at another place', { skip }, async () => {
  const { now, ...rest } = await (await open('places', P)).api.game(); const game = async () => ({ ...rest, now: { ...now, place: { ...now.place, name: 'Lorville', at: 'Lorville, Hurston', id: 'id_city:3' }, job: null } });
  let on = false; const answers = { game: async (...a) => (on ? game() : { ...rest, now: { ...now, job: null } }) };
  const moved = await open('places', { ...AT, answers }); assert.match(moved.text, /City on ArcCorp, Stanton/); on = true; await moved.news('game', await game()); assert.match(moved.text, /City on Hurston, Stanton/); assert.doesNotMatch(moved.text, /ArcCorp, Stanton/);
  on = false; const looks = await open(ARCL4, { ...AT, answers }); assert.match(looks.text, /Area 18 you are here/); on = true; await looks.news('game', await game()); assert.match(looks.big, /^ARC-L4 is about \d+ min away$/); assert.match(looks.text, /Lorville you are here/);
});
test('without a place the page asks where you are, and one press answers', { skip }, async () => {
  const page = await open('places', { who: 'new' }); assert.equal(page.big, 'Where are you?'); assert.equal(page.main, 'Pick a place'); await page.press('Pick a place'); assert.deepEqual(page.asks, ['place']); for (const city of ['Area 18', 'Lorville', 'New Babbage', 'Orison', 'Levski']) assert.ok(page.text.includes(city), city);
  await page.press('Area 18'); await page.again(); assert.match(page.region('left'), /City on ArcCorp, Stanton/); assert.equal((await page.api.settings()).at.by, 'you'); assert.equal((await page.api.settings()).at.place, 'Area 18, ArcCorp'); await page.press('Change the place'); assert.deepEqual(page.asks, ['place', 'place']);
});
test('a place that was picked long ago says how long, and never rounds it up', { skip }, async () => {
  const fresh = await open('places', AT); assert.equal(fresh.main, 'Sell my load'); assert.doesNotMatch(fresh.text, /You picked it/); await fresh.press('Sell my load'); assert.deepEqual([fresh.went.screen, fresh.went.stop], ['sell', 'id_city:1']);
  assert.match((await open('places', { settings: picked(119) })).region('left'), /You picked it 1 h ago/);
});
test('what was left here is taken with one press, and Undo brings it back', { skip }, async () => {
  const page = await open('places', AT); assert.match(page.text, /You left 2 P4-AR Rifles here/); const before = await page.api.stash(); await page.press('Taken'); await page.news('book'); assert.equal(page.said, '2 P4-AR Rifles are off the list.'); assert.equal((await page.api.stash()).length, before.length - 1); assert.doesNotMatch(page.text, /You left/);
  await page.note.undo(); await page.news('book'); assert.match(page.text, /You left 2 P4-AR Rifles here/); const order = (list) => [...list].sort((x, y) => (x.id < y.id ? -1 : 1)); assert.deepEqual(order(await page.api.stash()), order(before), 'with the day it was left');
  await page.press('Add more'); assert.match(page.small, /What do you leave here\?/); await page.type('What', 'Novikov Helmet', { enter: false }); await page.press('Novikov Helmet'); await page.press('Write it down'); await page.news('book'); assert.equal(page.said, '1 Novikov Helmet in Area 18. Written down.'); assert.equal((await page.api.stash()).find((s) => s.what === 'Novikov Helmet').entryId, '924ac206-9122-4584-8682-af7d61f56929', 'the thing that was found, not only its name'); assert.match(page.text, /You left 2 things here/);
});
test('a place the lists do not have says so and names what is near', { skip }, async () => {
  const page = await open('places', { game: 'rough' }); assert.equal(page.big, 'The helper has no place called Wreck of the Persephone'); assert.equal(page.main, 'Look at the map'); assert.match(page.text, /You are near Daymar/); assert.match(page.part('Nearest to you'), /Refinery/); await page.press('Look at the map'); assert.equal(page.went.tab, 'map');
});
test('an illegal thing is only shown when Legal only is off, and the page says how many are left out', { skip }, async () => {
  const HEX = 'places?tab=place&id=id_space_station:11&all=sell'; const shut = await open(HEX, AT); const p = await shut.api.place('id_space_station:11'); const illegal = [...p.cargoSell, ...p.cargoBuy].filter((r) => r.illegal).length; assert.ok(illegal > 0); assert.match(shut.region('left'), new RegExp(`${illegal} illegal ones? left out, because Legal only is on`));
  const free = await open(HEX, FREE); assert.equal(free.data.count.cargoSell, p.cargoSell.length); assert.doesNotMatch(free.region('left'), /left out/); assert.match(free.table.flat().join(' '), /illegal/);
});

// --- One place ---
test('one place says how far it is and leads there', { skip }, async () => {
  const page = await open(ARCL4, AT); assert.equal(page.big, 'ARC-L4 is about 3 min away'); assert.equal(page.main, 'Show the way'); await page.press('Show the way'); assert.deepEqual(page.went, { screen: 'way', place: 'ARC-L4 Faint Glen Station, ArcCorp', system: 'Stanton' });
});
test('the way names what is not counted', { skip }, async () => {
  for (const address of [ARCL4, RUIN, LEVSKI]) { const page = await open(address, AT); const { missing, own } = page.data.fly; assert.ok(missing.length > 2 && own); const line = page.text.match(/Flight only, with your Cutlass Black\. (.+?) come on top\./)?.[1]; assert.ok(line, address); for (const what of missing) assert.ok(line.toLowerCase().includes(what), what); }
  assert.match((await open(ARCL4, { game: 'rough' })).text, /Flight only, with a common quantum drive\./);
});
test('a place in another system shows the gate between the two flights', { skip }, async () => {
  const page = await open(RUIN, AT); assert.equal(page.big, 'Ruin Station is about 8 min and one jump away'); assert.match(page.text, /Area 18 you are here 2 min Pyro Gateway \(Stanton\) jump to Pyro 6 min Ruin Station/);
  const parts = [...page.text.matchAll(/(\d+) min (?=Pyro Gateway|Ruin Station)/g)].map((m) => Number(m[1])); assert.equal(parts.reduce((a, b) => a + b, 0), Math.round(page.data.fly.seconds / 60), 'the parts add up');
});
test('more than here is only said when both prices are known, and with the age of the older one', { skip }, async () => {
  const page = await open(ARCL4, AT); const all = await page.api.sellAll([{ id: 'commodity|agricium', scu: 12 }], { limit: 500 }); const [there, here] = [all.rows.find((r) => r.placeId === 'id_space_station:4'), all.rows.find((r) => r.here)];
  assert.match(page.part('Your 12 SCU of Agricium'), new RegExp(`${n(there.pay)} aUEC ${n(there.pay - here.pay)} more than here`)); assert.equal(page.data.than.at, Math.min(there.oldest, here.oldest));
  assert.doesNotMatch((await open(RUIN, AT)).text, /than here/, 'other things are sold there, so the sums cannot be compared'); assert.doesNotMatch((await open(ARCL4, { game: 'rough' })).text, /than here/, 'nobody buys it where the player is');
});
test('without a place of the player one place says what it is and asks', { skip }, async () => {
  const page = await open(ARCL4, { who: 'new' }); assert.equal(page.big, 'ARC-L4 Faint Glen Station is a station at ArcCorp in Stanton'); assert.equal(page.main, 'Pick a place'); assert.match(page.text, /Tell the helper where you are, and it works out the way\./); assert.doesNotMatch(page.text, /you are here|Flight only/);
});
test('a place that is only on the star map says so and has no empty lists', { skip }, async () => {
  const page = await open(['places', { tab: 'place', id: 'map:Nyx||QV Breaker Station' }], AT); assert.equal(page.big, 'QV Breaker Station stands 31 times on the star map of Nyx'); assert.match(page.text, /Nobody has reported shops or landing pads there\./); assert.match(page.text, /hidden on the star map, so a job, a friend or a guide may have to lead you there/);
  for (const list of ['Sell there', 'Worth buying there', 'Cargo', 'Gear 0']) assert.ok(!page.text.includes(list), list); assert.match((await open('places?tab=place&id=id_poi:159', AT)).text, /Nobody has reported shops or prices there\./);
});
test('a place that is gone says so and leads to the map', { skip }, async () => {
  const page = await open('places?tab=place&id=id_space_station:9999', AT); assert.equal(page.big, 'That place is no longer in the data'); assert.equal(page.main, 'Look at the map'); await page.press('Look at the map'); assert.equal(page.went.tab, 'map');
});
test('a place is found by the name an offer gives it', { skip }, async () => {
  for (const [name, big] of [['ARC-L4 Faint Glen Station, ArcCorp', /^ARC-L4/], ['Pyro Gateway (Stanton)', /^Pyro Gateway \(Stanton\)/], ['Area 18', /^Area 18 is where you are$/]]) assert.match((await open(['places', { tab: 'place', id: name }], AT)).big, big);
});
test('from a price the page starts at that part', { skip }, async () => {
  const cards = async (address) => (await open(address, AT)).region('cards'); const sell = await cards(`${ARCL4}&sell=1`); assert.ok(sell.indexOf('Sell there') < sell.indexOf('Your 12 SCU')); const buy = await cards(`${ARCL4}&buy=1`); assert.ok(buy.indexOf('Worth buying there') < buy.indexOf('Your 12 SCU')); const plain = await cards(ARCL4); assert.ok(plain.indexOf('Your 12 SCU') < plain.indexOf('Sell there'));
});
test('fuel prices, pads and the goals that lead there stand behind the fold', { skip }, async () => {
  const page = await open('places', AT); assert.doesNotMatch(page.text, /hydrogen/i); await page.press('More about Area 18'); const { fuel, wiki, pads } = await page.api.place('id_city:1'); assert.match(page.text, new RegExp(`Hydrogen ${n(fuel.hydrogen.price)} aUEC, quantum ${n(fuel.quantum.price)} aUEC`)); assert.match(page.text, /Nobody says how much fuel you get for that price, so use it only to compare stations\./); if (!pads) assert.match(page.text, /Pads not reported/);
  assert.ok(wiki); await page.press('Wiki page'); assert.deepEqual(page.opened, [wiki]); await page.press('On the map'); assert.deepEqual([page.went.tab, page.went.title], ['map', 'Area 18']);
});

// --- Map ---
test('the map names the nearest place that has what one needs', { skip }, async () => {
  const page = await open('places?tab=map&services=refinery', AT); assert.equal(page.big, 'ARC-L1 is the nearest refinery, about 1 min away'); assert.equal(page.main, 'Show the way'); assert.match(page.region('left'), /Wide Forest Station at ArcCorp\. Safe zone\. 9 more refineries in Stanton\./); assert.match(page.region('right'), /Stanton 10 Pyro 5 Nyx 7/);
  const { rows } = await page.api.nearestWith('refinery'); assert.equal(page.data.best.id, rows[0].id); await page.press('Show the way'); assert.deepEqual(page.went, { screen: 'way', place: 'ARC-L1 Wide Forest Station, ArcCorp', system: 'Stanton' });
});
test('every place with a service has a point on the map', { skip }, async () => {
  const { api } = await open('places?tab=map', AT); const on = new Set(); for (const s of ['Stanton', 'Pyro', 'Nyx']) for (const p of (await api.starMap(s)).points) on.add(p.id); const { rows } = await api.places({ limit: 5000 }); const with_ = rows.filter((p) => p.services.length); assert.equal(with_.length, 170); assert.deepEqual(with_.filter((p) => !on.has(p.id)).map((p) => p.name), []);
});
test('the numbers on the planets and on the stations between them add up to the number of the system', { skip }, async () => {
  for (const service of ['refinery', 'clinic', 'freight', 'trade']) for (const system of ['Stanton', 'Pyro', 'Nyx']) {
    const page = await open(`places?tab=map&services=${service}&system=${system}`, AT); const total = page.data.systems.find((s) => s.name === system).count; const { rows } = await page.api.places({ services: [service], system, limit: 5000 }); assert.equal(total, rows.length, `${service} in ${system}`);
    const worlds = page.data.planets.reduce((sum, p) => sum + page.data.points.filter((x) => x.planet === p.name).length, 0); const between = page.data.points.filter((p) => !p.planet).length; assert.equal(worlds + between, total, `${service} in ${system}`);
    for (const p of page.data.planets) { const spot = spots(page).find((s) => key(s) === p.name); if (spot) assert.match(spot.getAttribute('aria-label'), new RegExp(`\\b${page.data.points.filter((x) => x.planet === p.name).length || 'no|0'}\\b`), `${p.name}: ${spot.getAttribute('aria-label')}`); }
    const gate = (p) => `gate ${p.short.replace(/ Gateway.*/, '')}`; for (const p of page.data.points.filter((x) => !x.planet)) assert.ok(spots(page).some((s) => [p.id, gate(p)].includes(key(s))), `${p.name} has its own point, ${service} in ${system}`);
  }
  const nyx = await open('places?tab=map&services=clinic&system=Nyx&planet=Nyx I', AT); assert.match(nyx.region('cards'), /Around it PSS Delta|Around it People.s Service Station Delta/); assert.equal(nyx.big, `Nyx I has ${nyx.data.points.filter((p) => p.planet === 'Nyx I').length} clinics`);
});
test('the map can be used with the arrow keys alone and every point has its name', { skip }, async () => {
  const page = await open('places?tab=map&services=refinery', AT); const all = spots(page); assert.ok(all.length > 8); for (const s of all) assert.match(s.getAttribute('aria-label') ?? '', /\p{L}{3}/u); assert.equal(all.filter((s) => s.tabIndex === 0).length, 1, 'one stop for the key Tab');
  all.find((s) => s.tabIndex === 0).focus(); assert.match(page.focus, /^ARC-L1, the nearest, about 1 min away/, 'it starts at the nearest one'); await page.key('Home'); const seen = new Set([page.focus]); for (let i = 1; i < all.length; i++) { await page.key('ArrowRight'); seen.add(page.focus); } assert.equal(seen.size, all.length); all.find((s) => /ARC-L1/.test(s.getAttribute('aria-label'))).focus(); await page.key('Enter'); assert.deepEqual([page.went.tab, page.went.id], ['place', 'id_space_station:1']);
});
test('places on one moon are a list, never a pile of points', { skip }, async () => {
  const page = await open('places?tab=map&services=trade', AT); const moons = page.data.points.filter((p) => p.moon); assert.ok(moons.length > 5); const keys = new Set(spots(page).map(key)); for (const p of moons) assert.ok(!keys.has(p.id), p.name);
  await page.press('Hurston, 26 places that trade cargo'); assert.equal(page.went.planet, 'Hurston'); assert.match(page.big, /^Hurston has 26 places that trade cargo$/); const arial = moons.filter((p) => p.moon === 'Arial').length; assert.ok(arial); assert.match(page.region('cards'), new RegExp(`On its moons .*Arial ${arial}`)); const first = page.data.points.filter((p) => p.planet === 'Hurston' && p.where === 'orbit').sort((a, b) => a.minutes - b.minutes)[0]; assert.ok(page.region('cards').includes(`Around it ${first.name} `), 'the nearest stands on top');
  await page.press('Arial'); assert.deepEqual([page.went.tab, page.went.moon, page.went.services], ['list', 'Arial', 'trade']);
});
test('a pressed planet has its own answer and a way back', { skip }, async () => {
  const page = await open('places?tab=map&services=refinery&planet=ArcCorp', AT); assert.equal(page.big, 'ArcCorp has 2 refineries'); assert.equal(page.main, 'Show the way to ARC-L1'); assert.match(page.region('cards'), /Around it ARC-L1 Wide Forest Station 1 min ARC-L2 Lively Pathway Station 1 min/); await page.press('Back to Stanton'); assert.equal(page.went.planet, undefined); assert.match(page.big, /nearest refinery/);
});
test('a system without it says so and shows the one that has it', { skip }, async () => {
  const page = await open('places?tab=map&services=stolen&system=Nyx', FREE); assert.equal(page.big, 'Nobody has reported a place that buys stolen cargo in Nyx'); const { rows } = await page.api.places({ services: ['stolen'], limit: 5000 }); const most = ['Stanton', 'Pyro'].map((s) => [s, rows.filter((r) => r.system === s).length]).sort((a, b) => b[1] - a[1])[0]; assert.ok(page.text.includes(`${most[0]} has ${most[1]}.`)); await page.press(most[1] === 1 ? 'Show it' : 'Show them'); assert.equal(page.went.system, most[0]);
});
test('map and list keep the same signs', { skip }, async () => {
  const page = await open('places?tab=map&services=', AT); assert.equal(page.big, 'What do you need?'); assert.equal(page.main, null); await page.press('Clinic'); assert.equal(page.went.services, 'clinic'); await page.press('Refinery'); const { big } = page; assert.match(big, /with a clinic and a refinery|with a refinery and a clinic/);
  const list = await open('places?tab=list', AT); assert.equal(list.big, big); assert.deepEqual([...list.data.chosen].sort(), ['clinic', 'refinery']); await list.press('Clinic'); assert.deepEqual((await open('places?tab=map', AT)).data.chosen, ['refinery']);
});
test('own place has it: the page says so and names the next one', { skip }, async () => {
  const page = await open('places?tab=map&services=clinic', AT); assert.equal(page.big, 'Area 18 has a clinic'); assert.match(page.region('left'), /You are there\. The next one is Baijini Point, under 1 min away\./); assert.equal(page.main, 'What you can do here'); await page.press('Show the way to Baijini Point'); assert.equal(page.went.screen, 'way');
  const other = await open('places?tab=map&services=clinic&system=Nyx', AT); const near = (await other.api.nearestWith(['clinic'], { limit: 5000 })).rows.find((r) => r.system === 'Nyx'); assert.equal(other.big, `${near.short.replace(' (Nyx)', '')} is the nearest clinic in Nyx, about ${n(near.flight.seconds / 60)} min and one jump away`); assert.doesNotMatch(other.region('left'), /You are there/); assert.equal(other.main, 'Show the way');
});
test('another page can mark its places on the map', { skip }, async () => {
  const one = await open(['places', { tab: 'map', marks: ['Riker Memorial Spaceport'], title: 'Riker Memorial Spaceport' }], AT); assert.equal(one.big, 'Riker Memorial Spaceport'); assert.match(one.text, /On the same planet\. It is marked on the map of Stanton\./); assert.equal(one.main, 'Show the way'); await one.press('Open Riker Memorial Spaceport'); assert.equal(one.went.id, 'id_poi:91');
  const many = await open(['places', { tab: 'map', marks: ['Lyria', 'Daymar', 'Aaron Halo'], title: 'Agricium' }], AT); assert.equal(many.big, 'Agricium'); assert.match(many.text, /2 places are marked on the map of Stanton\. Not on the map: Aaron Halo\./); assert.equal(many.main, null);
});
test('the map says where the player is, also on a moon', { skip }, async () => {
  assert.match((await open('places?tab=map&services=', AT)).ear, /ArcCorp, you are here/); assert.match((await open('places?tab=map&services=refinery', { settings: picked(20, 'Daymar, Crusader') })).ear, /1 Crusader, you are at Daymar/); assert.match((await open('places?tab=map&services=', { settings: picked(20, 'ARC-L1 Wide Forest Station, ArcCorp') })).ear, /ARC-L1, you are here/);
});
test('a gate leads to the other star system', { skip }, async () => {
  const page = await open('places?tab=map&services=', AT); await page.press('Pyro Gateway'); assert.equal(page.went.system, 'Pyro'); assert.match(page.ear, /Stanton Gateway, you come out here/); await page.back(); assert.notEqual(page.went.system, 'Pyro');
});

// --- List ---
test('the list goes by flight time, a place on the same planet comes before one in another system', { skip }, async () => {
  const page = await open('places?tab=list&services=freight&all=1', AT); const { rows } = await page.api.nearestWith('freight', { legalOnly: false }); assert.deepEqual(page.data.rows.filter((r) => !r.here && (r.minutes != null || r.near)).map((r) => r.id).sort(), rows.map((r) => r.id).sort()); const at = (f) => page.data.rows.findIndex(f); assert.ok(at((r) => r.name === 'Riker Memorial Spaceport') < at((r) => r.jumps > 0));
  let last = [0, -1]; for (const r of page.data.rows.filter((x) => x.minutes != null)) { assert.ok(r.jumps > last[0] || (r.jumps === last[0] && r.minutes >= last[1]), r.name); last = [r.jumps, r.minutes]; }
  const [tight] = page.data.rows.filter((r) => r.tight); assert.ok(tight); assert.ok((await open(['places', { tab: 'list', q: tight.name }], AT)).rows('places')[0].startsWith(`${tight.name} pads too small`));
});
test('the list has the answer of the map, its counts and a way to all of them', { skip }, async () => {
  const page = await open('places?tab=list&services=refinery', AT); assert.equal(page.big, 'ARC-L1 is the nearest refinery, about 1 min away'); assert.match(page.region('right'), /All 22 Stanton 10 Pyro 5 Nyx 7 Every kind City Station Outpost Point of interest/); assert.match(page.rows('places')[0], /ARC-L1 Wide Forest Station Station at ArcCorp 1 min/); await page.press('Show all 22'); assert.equal(page.went.all, 1); assert.ok(page.table.length >= 20);
  await page.press('Pyro 5'); assert.equal(page.went.system, 'Pyro'); assert.equal(page.data.rows.length, 5); assert.ok(page.data.rows.every((r) => r.system === 'Pyro'));
});
test('a choice that leaves nothing says so and names where there is one', { skip }, async () => {
  const page = await open('places?tab=list&services=&kind=City&system=Pyro', AT); assert.equal(page.big, 'There is no city in Pyro'); assert.match(page.text, /Stanton has 4 and Nyx has 1\./); await page.press('Every kind'); assert.equal(page.went.kind, undefined);
});
test('a name typed exactly opens the place, a wrong one shows the closest', { skip }, async () => {
  const page = await open('places?tab=list', AT); const [exact] = await page.find('orison'); assert.deepEqual(exact.address, ['places', { tab: 'place', id: 'id_city:5' }]); const [near] = await page.find('Lorvile'); assert.equal(near.name, 'Lorville'); assert.deepEqual(await page.find('xyzzy'), []);
  const it = await open('places?tab=list&q=Riker Memorial Spaceport', AT); assert.equal(it.big, 'Riker Memorial Spaceport'); await it.press('Open Riker Memorial Spaceport'); assert.equal(it.went.id, 'id_poi:91');
  const close = await open('places?tab=list&q=Lorvile', AT); assert.equal(close.big, 'No place has exactly that name'); assert.match(close.text, /These come closest\./); assert.match(close.rows('places')[0], /^Lorville/); const none = await open('places?tab=list&q=xyzzy', AT); assert.equal(none.big, 'No place fits "xyzzy"'); assert.match(none.text, /Check the spelling, or type only a part of the name\./); assert.doesNotMatch(none.text, /Untick/); assert.match((await open('places?tab=list&q=Lorville&services=refinery', AT)).text, /Untick a sign or check the spelling\./);
});
test('nothing is hidden without its number', { skip }, async () => {
  const page = await open('places?tab=list&services=refinery', AT); const all = await page.api.places({ limit: 5000 }); const bare = all.rows.filter((p) => !p.services.length).length; assert.match(page.text, new RegExp(`${bare} places without reported services`)); assert.match(page.text, new RegExp(`${all.more} more only on the star map`));
  await page.press(`${bare} places`); assert.equal(page.went.show, 'bare'); assert.equal(page.data.rows.length, bare); const map = await open('places?tab=list&show=map', AT); assert.equal(map.data.rows.length, all.more); assert.match((await open('places?tab=list&q=QV Breaker Station', AT)).text, /31 of them, out in space/);
});
test('the jump points lead to their gate and name both ends', { skip }, async () => {
  const page = await open('places?tab=list&services=', AT); await page.press('Stanton to Pyro'); assert.deepEqual([page.went.tab, page.went.system, page.went.gate], ['map', 'Stanton', 'Pyro']); const map = await open('places?tab=map&system=Stanton&gate=Pyro', AT); assert.equal(map.big, 'Stanton to Pyro'); assert.match(map.text, /Fly into Pyro Gateway in Stanton, and you come out at Stanton Gateway in Pyro\./); assert.equal(map.main, 'Show the way there');
});
test('without a place the list counts what there is and asks where you are', { skip }, async () => {
  const page = await open('places?tab=list&services=', { who: 'new' }); assert.equal(page.big, '169 places have a shop, a clinic or another service'); assert.equal(page.main, 'Pick a place'); assert.doesNotMatch(page.rows('places').join(' '), /\d min/);
});

// --- All four ---
const PAGES = ['places', ARCL4, RUIN, LEVSKI, 'places?tab=place&id=id_city:1', 'places?tab=place&id=id_poi:91', 'places?tab=place&id=id_outpost:62', 'places?tab=map&services=refinery', 'places?tab=map&services=', 'places?tab=map&services=refinery&planet=ArcCorp', 'places?tab=list&services=refinery', 'places?tab=list&services=', 'places?tab=list&services=refinery&all=1', `${ARCL4}&all=sell`, `${ARCL4}&all=buy`];
test('every page stands in every state and form, with one large line, at most one main button and nothing half said', { skip }, async () => {
  const fits = (page, at) => { assert.ok(page.root, at); assert.ok(page.big, at); assert.equal(page.root.querySelectorAll('h1').length, 1, at); assert.ok([...page.root.querySelectorAll('.main')].filter((b) => b.checkVisibility()).length <= 1, at); assert.doesNotMatch(page.ear, /undefined|null|NaN|\[object|&\w+;| ,| \.|Area18/, at); };
  for (const address of PAGES) for (const [name, who] of Object.entries({ AT, new: { who: 'new' }, guided: { ...AT, guided: true }, down: { ...AT, lists: 'down' }, FREE })) { const page = await open(address, who); for (const form of name === 'AT' ? ['tall', 'wide', 'narrow'] : ['tall']) { if (form !== 'tall') await page.turn(form); fits(page, `${address} ${name} ${form}`); } }
  for (const game of ['playing', 'rough', 'menu']) for (const address of ['places', ARCL4, 'places?tab=map&services=refinery', 'places?tab=list&services=refinery']) fits(await open(address, { game }), `${address} ${game}`);
});
test('the keyboard alone is enough: the main button first, arrows in a list, Enter opens, Back brings everything back', { skip }, async () => {
  for (const [address, main] of [['places', 'Sell my load'], [ARCL4, 'Show the way'], ['places?tab=map&services=refinery', 'Show the way'], ['places?tab=list&services=refinery', 'Show the way']]) { const page = await open(address, AT); const stops = [...page.root.querySelectorAll('h1, a[href], button, input, [tabindex="0"]')].filter((e) => e.localName === 'h1' || (e.tabIndex >= 0 && e.checkVisibility())); const next = stops[stops.findIndex((e) => e.localName === 'h1') + 1]; assert.equal(next.textContent.trim(), main, address); }
  const list = await open('places?tab=list&services=refinery&all=1&system=Pyro', AT); const was = { ...list.went }; list.reach('Checkmate'); await list.key('Enter'); assert.deepEqual([list.went.tab, list.went.id], ['place', list.data?.place?.id ?? list.went.id]); await list.back(); assert.deepEqual(list.went, was); assert.equal(list.data.rows.length, 5);
  const few = await open('places?tab=list&services=refinery', AT); few.reach('ARC-L1'); await few.key('ArrowDown'); assert.match(few.focus, /^ARC-L2/); await few.key('ArrowUp'); assert.match(few.focus, /^ARC-L1/); await few.key('Enter'); assert.equal(few.went.id, 'id_space_station:1');
});
test('while the lists have not come the page waits and says nothing wrong', { skip }, async () => { for (const lists of ['coming', 'lost']) for (const address of ['places', 'places?tab=map', 'places?tab=list', ARCL4]) { const page = await open(address, { who: 'new', lists }); assert.equal(page.waits, true, `${address} ${lists}`); } });
test('a list that is still on its way is never called "nobody has reported it"', { skip }, async () => {
  const without = (source, how, empty = {}) => ({ before: (api) => { const { sources, place, nearestWith, flight, starMap } = api; api.sources = async () => (await sources()).map((s) => (s.name === source ? { ...s, savedAt: null, loading: how === 'coming' } : s)); if (empty.gear) api.place = async (...x) => ({ ...await place(...x), gearSell: [], gearBuy: [], gearShops: [] }); if (empty.map) { api.nearestWith = async (ids, more) => { const got = await nearestWith(ids, more); const cut = (r) => r && { ...r, flight: null, near: false }; return { ...got, rows: got.rows.map(cut), nearest: got.nearest && Object.fromEntries(Object.entries(got.nearest).map(([id, r]) => [id, cut(r)])) }; }; api.flight = async () => null; api.starMap = async (s) => ({ ...await starMap(s), planets: [], points: [] }); } } });
  const walk = async (page, address) => { page.follows = true; page.view.go(address); await page.settled(); return page; };
  for (const [how, said] of [['coming', 'The gear prices are on their way.'], ['never', 'The gear prices could not be loaded.']]) {
    const page = await open('places', { ...AT, ...without('uexItemPrices', how, { gear: true }) }); assert.match(page.part('Sell here'), /Cargo 84 Gear/); assert.doesNotMatch(page.text, /Gear 0/); await page.press('Gear'); assert.ok(page.part('Sell here').includes(said), how); assert.doesNotMatch(page.part('Sell here'), /Nobody has reported/); await page.press('Gear', { nth: 1 }); assert.ok(page.part('Worth buying here').includes(said), how); assert.doesNotMatch(page.text, /0 things/);
    await walk(page, ['places', { all: 'sell' }]); assert.equal(page.big, said); await page.press('Cargo'); assert.match(page.big, /^Area 18 buys 84 kinds of cargo$/); await walk(page, ['places', { all: 'buy' }]); assert.equal(page.big, said); await page.press('Cargo'); assert.match(page.big, /^Area 18 sells 14 kinds of cargo$/);
  }
  for (const [how, said] of [['coming', 'The star map is still on its way.'], ['never', 'The star map could not be loaded.']]) {
    const page = await open('places', { ...AT, ...without('gameMap', how, { map: true }) }); assert.ok(page.region('cards').includes(`These places have them. ${said}`), page.region('cards')); await walk(page, ['places', { tab: 'list', services: 'refinery' }]); assert.ok(page.region('left').includes(`There are 22 refineries ${said}`), page.region('left'));
    await walk(page, ['places', { tab: 'place', id: 'id_space_station:4' }]); assert.ok(page.region('head').includes(said), page.region('head')); await walk(page, ['places', { tab: 'map' }]); assert.equal(page.waits, true);
  }
  assert.equal((await open('places?tab=list', without('uexCommodityPrices', 'never'))).waits, false, 'the list of places needs no prices');
});
test('Guide me keeps to the own star system where that changes an answer, and says so', { skip }, async () => {
  const page = await open(ARCL4, { ...AT, guided: true }); for (const r of page.data.buy.cargo) assert.equal(r.best.system, 'Stanton'); await page.press(`Cargo ${page.data.count.cargoBuy}`); assert.match(page.part('Worth buying there'), /Only Stanton, because Guide me is on/); await page.press('Look everywhere'); assert.match(page.part('Worth buying there'), /Scrap to Endgame/); assert.doesNotMatch(page.text, /because Guide me is on/);
  const here = await open('places', { ...AT, guided: true }); const free = await open('places', AT); const rows = (x) => x.data.buy.cargo.map((r) => [r.name, r.best.short]); assert.deepEqual(rows(here), rows(free)); assert.doesNotMatch(here.text, /because Guide me is on/, 'nothing that stands there would be another');
  const all = await open(`${ARCL4}&all=buy`, { ...AT, guided: true }); assert.match(all.region('left'), /Only Stanton, because Guide me is on/); assert.match(all.table.flat().join(' '), /Dunboro/); await all.press('Look everywhere'); assert.match(all.table.flat().join(' '), /Endgame/); assert.doesNotMatch(all.text, /because Guide me is on/);
});

// --- What somebody with fresh eyes found ---
const stepped = async (step, first = null) => { const real = (await open('places', P)); const p = await real.api.place('id_city:1'); return open('places', { ...P, answers: { place: async () => ({ ...p, step: { id: 'x', title: 'A job', from: null, endsAt: null, ...step } }), ...(first && { first: async () => first }) } }); };
test('a step says its own verb, and one that is done says so', { skip }, async () => {
  assert.equal((await stepped({ text: 'Collect 3 more SCU of Waste here', left: 3, unit: 'SCU', what: 'Waste' })).big, 'Collect 3 more SCU of Waste here'); assert.equal((await stepped({ text: 'Go to Area 18', left: null, unit: null, what: null })).big, 'Go to Area 18');
  const done = await stepped({ text: 'Deliver 5/5 SCU of Agricium to Area 18', left: 0, unit: 'SCU', what: 'Agricium' }, { kind: 'run', more: [{ kind: 'job', job: { todo: { verb: 'Deliver', have: 5, all: 5, left: 0, unit: 'SCU', what: 'Agricium', how: 'to', place: 'Area 18' } } }] }); assert.equal(done.big, 'All 5 SCU delivered of Agricium here');
  const over = await stepped({ text: 'Go to Area 18', left: null, unit: null, what: null, endsAt: 1 }); assert.match(over.region('head'), /No time left\./); assert.doesNotMatch(over.text, /under 1 min left/);
});
test('how many: nothing and nonsense are not one', { skip }, async () => {
  const page = await open('places', AT); const before = (await page.api.stash()).length; await page.press('Add more'); await page.type('What', 'Spare med pens', { enter: false }); await page.press('Spare med pens');
  for (const bad of ['0', 'abc', '']) { await page.type('How many', bad, { enter: false }); await page.press('Write it down'); await page.settled(); assert.equal((await page.api.stash()).length, before, bad); assert.doesNotMatch(page.said ?? '', /Written down/, bad); }
  await page.type('How many', '3', { enter: false }); await page.press('Write it down'); await page.settled(); assert.equal((await page.api.stash()).find((s) => s.what === 'Spare med pens')?.amount, 3); assert.match(page.said, /^3 Spare med pens in Area 18\. Written down\.$/);
});
test('Gear that was looked at elsewhere never makes a place look empty', { skip }, async () => {
  const page = await open('places', AT); await page.press('Gear 7'); assert.match(page.part('Sell here'), /Colossus Bomb/); const other = await open(ARCL4, AT); assert.equal(other.data.count.gearSell, 0); assert.match(other.part('Sell there'), /for 1 SCU of /); await other.press('Gear 0'); assert.match(other.part('Sell there'), /Nobody has reported that they buy gear there\./); await other.press('Cargo 28');
});
test('an unknown word in the address opens the page itself', { skip }, async () => {
  for (const more of ['all=xyz', 'all=gear', 'shop=Nothing']) assert.match((await open(`places?${more}`, AT)).big, /^Your 12 SCU/, more);
  const list = await open('places?tab=list&kind=Xyz&system=Xyz&show=xyz&services=refinery', AT); assert.match(list.big, /^ARC-L1 is the nearest refinery/);
});
test('all twelve signs stand on the page of a place, and each lit one answers', { skip }, async () => {
  const page = await open(ARCL4, AT); for (const w of ['Refinery', 'Docking port', 'Freight elevator']) assert.ok(page.region('cards').includes(w), w);
  const here = await open('places', AT); await here.press('Food'); assert.ok(here.small.length > 20); const shops = here.data.buy.shops.filter((s) => s.kinds.some((k) => /^(Food|Drink)$/.test(k.name))); assert.ok(shops.length); for (const s of shops) assert.ok(here.small.includes(s.shop), s.shop);
});
test('a goal behind the fold opens that goal', { skip }, async () => {
  const page = await open(LEVSKI, AT); await page.press('More about Levski'); page.follows = true; const [goal] = page.data.place.goals; assert.ok(goal); await page.press(goal.title); assert.deepEqual([page.went.screen, page.went.tab, page.went.id], ['progress', 'goal', goal.id]); assert.ok(page.text.includes(goal.title));
});
test('a kind of place stands in the large line', { skip }, async () => {
  assert.equal((await open('places?tab=list&services=refinery&kind=City', AT)).big, 'Levski is the nearest city with a refinery, about 9 min and one jump away'); assert.match((await open('places?tab=list&services=trade&kind=Outpost', AT)).big, / is the nearest outpost with cargo trading, /);
  const none = await open('places?tab=list&services=refinery&kind=Outpost', AT); assert.equal(none.big, 'Nobody has reported an outpost with a refinery'); assert.equal((await open('places?tab=list&services=&kind=City&system=Pyro', AT)).big, 'There is no city in Pyro'); assert.equal((await open('places?tab=list&services=&kind=Point of interest&system=Pyro', AT)).big, 'Nobody has reported a point of interest with a service in Pyro');
  assert.match((await open('places?tab=map&services=refinery,trade,shops,clinic', AT)).big, /place with all four things/);
});
test('a list says its order only as it is, and no column is empty', { skip }, async () => {
  const by = await open('places?tab=list&q=farro', AT); assert.match(by.region('left'), /In the order of the alphabet\./); assert.doesNotMatch(by.region('left'), /nearest/); const names = await open('places?tab=list&show=map&all=1', AT); assert.match(names.region('left'), /or how far away they are\./); assert.doesNotMatch(names.region('right'), /nothing reported|not known|Flight/);
});
test('every number under the map opens a list of as many places', { skip }, async () => {
  const P0 = await import('../src/ui/pages/shared-places.mjs'); const first = await open('places?tab=map&services=', AT); const { api } = first; const maps = await Promise.all(P0.SYSTEMS.map((s) => api.starMap(s)));
  for (const m of maps) for (const { name } of m.planets) { const map = await open(`places?tab=map&services=trade&system=${m.system}&planet=${name}`, AT); for (const [count, more] of [[map.data.at.others, `planet=${name}&without=1`], ...map.data.at.moons.map((o) => [o.count, `moon=${o.name}`])]) assert.equal((await open(`places?tab=list&services=trade&${more}`, AT)).data.rows.length, count, more); }
  const page = await open('places?tab=map&services=refinery', AT); page.follows = true; await page.press('18 places without a refinery'); assert.equal(page.big, '18 places at ArcCorp without a refinery'); assert.equal(page.data.rows.length, 18); await page.press('All places'); assert.match(page.big, /nearest refinery/);
  const wala = await open('places?tab=map&services=', AT); wala.follows = true; const { count } = wala.data.at.moons.find((m) => m.name === 'Wala'); await wala.press('Wala'); assert.equal(wala.big, `${count} places on Wala`); assert.equal(wala.data.rows.length, count);
  assert.match((await open('places?tab=list&planet=ArcCorp&without=1&services=refinery,clinic', AT)).text, /18 other places at ArcCorp Each lacks a refinery or a clinic\./);
});
test('the numbers on the map together are the one in the tab, also for who stands at a gate', { skip }, async () => {
  for (const [name, system] of [['Area 18, ArcCorp', 'Stanton'], ['Pyro Gateway (Stanton)', 'Stanton'], ['Stanton Gateway (Pyro)', 'Pyro'], ['ARC-L1 Wide Forest Station, ArcCorp', 'Stanton']]) {
    const at = picked(20, name); at.at.system = system; const page = await open(`places?tab=map&services=refinery&system=${system}`, { settings: at }); const { points, best } = page.data; const said = [...page.root.querySelectorAll('.spot')].map((s) => /^\d+(?= )/.exec(s.textContent.trim())?.[0]).filter(Boolean);
    const sum = spots(page).filter((s) => key(s) !== best?.id).map((s) => Number(s.querySelector('b')?.textContent)).filter(Number.isFinite).reduce((a, b) => a + b, 0); const lit = best && !points.find((p) => p.id === best.id)?.planet ? 1 : 0; assert.equal(sum + lit, points.length, `${name}: ${said}`); assert.doesNotMatch(page.region('right'), /and 1 more/);
    if (/Gateway/.test(name)) assert.match(page.region('right'), /Gateway, you are here/);
  }
  assert.match((await open('places?tab=map&services=refinery', AT)).region('right'), /The numbers count refineries\./); assert.match((await open('places?tab=map&services=', AT)).region('right'), /Distances are true to scale/);
});
test('the own place is marked as such, and a place without a point leads to its star system', { skip }, async () => {
  const own = await open('places?tab=map&marks=Area 18&title=Area 18&system=Stanton', AT); assert.match(own.region('left'), /You are there\. It is marked on the map of Stanton\./); assert.equal(own.main, 'What you can do here'); assert.doesNotMatch(own.ear, /Show the way/);
  const ring = (await open('places?tab=list', AT)).api; const { rows } = await ring.places({ q: 'Glaciem Ring' }); const page = await open(`places?tab=place&id=${rows[0].id}`, AT); page.follows = true; await page.press('Look at the map'); assert.equal(page.big, 'Glaciem Ring'); assert.match(page.text, /Where in Nyx it lies isn\u2019t known\./); assert.match(page.text, /Stanton Pyro Nyx/); assert.doesNotMatch(page.text, /Nyx 0/, 'not said to be nowhere'); await page.press('Show the way to Nyx'); assert.equal(page.big, 'Stanton to Nyx');
});
test('a gate that is the nearest place itself is one mark, drawn as a gate, and opens the page of the place', { skip }, async () => {
  const page = await open('places?tab=map&system=Stanton&services=refinery', { settings: picked(20, 'Pyro Gateway (Stanton)') }); const { gates, best } = page.data; const other = await open('places?tab=map&system=Pyro&services=refinery', AT); const it = [page, other].find((p) => p.data.gates.some((g) => g.id === p.data.best?.id)); assert.ok(it, `${best?.name} of ${gates.map((g) => g.name)}`);
  const { id } = it.data.best; const own = spots(it).filter((s) => s.dataset.key.includes(id)); assert.equal(own.length, 1); it.follows = true; own[0].click(); await it.settled(); assert.deepEqual([it.went.tab, it.went.id], ['place', id]);
});
test('at a gate one flies in on this side and comes out on the other', { skip }, async () => {
  const there = { settings: picked(20, 'Levski') }; there.settings.at.system = 'Nyx'; const way = (await open('places?tab=map&system=Nyx&gate=Stanton&services=', there)).region('right'); assert.match(way, /Stanton Gateway, fly in here/); assert.doesNotMatch(way, /come out here/); assert.match((await open('places?tab=map&system=Nyx&services=', AT)).region('right'), /Stanton Gateway, you come out here/);
});
test('the gates stand in the order of the flight time too', { skip }, async () => {
  const page = await open('places?tab=map&services=refinery', AT); for (const g of page.data.gates) assert.ok(g.minutes > 0, g.name); const all = spots(page); all.find((s) => s.tabIndex === 0).focus(); await page.key('Home'); const seen = [page.focus]; for (let i = 1; i < all.length; i++) { await page.key('ArrowRight'); seen.push(page.focus); } const place = (w) => seen.findIndex((s) => s.includes(w)); assert.ok(place('Pyro Gateway') < place('MIC-L2'), seen.join(' | ')); assert.ok(seen.includes('Pyro Gateway, 1 refinery, about 2 min away'), seen.join(' | ')); assert.doesNotMatch(seen.join(' | '), /, 1,/);
});
test('the card of the own planet has the own place, gray without the sign', { skip }, async () => {
  assert.match((await open('places?tab=map&services=refinery', AT)).region('cards'), /On the ground Area 18 you are here On its moons/);
});
test('the same moon is called so', { skip }, async () => {
  const { sameAs, away } = await import('../src/ui/pages/shared-places.mjs'); const own = { flight: { here: true }, moon: 'Lyria' }; const near = sameAs({ rows: [own], from: { place: 'The Orphanage' } }); assert.equal(near({ near: true, moon: 'Lyria' }), 'moon'); assert.equal(near({ near: true, moon: 'Wala' }), 'planet'); assert.equal(near({ near: false }), null); assert.equal(sameAs({ rows: [{}], from: { place: 'Daymar, Crusader' } })({ near: true, moon: 'Daymar' }), 'moon'); assert.equal(away({ minutes: null, near: 'moon' }), 'on the same moon');
  const page = await open('places?tab=list&services=trade', { game: 'rough' }); assert.match(page.big, /on the same moon/); assert.match(page.rows('places')[0], /same moon/);
});
test('what is left of a name never says it wrong, and nearly everything is called so', { skip }, async () => {
  const { nearest, forWhat, much } = await import('../src/ui/pages/shared-places.mjs'); const view = { params: {}, me: { place: { system: 'Stanton' } }, settings: {} }; const best = { name: 'Shubin Mining Facility SCD-1', short: 'SCD-1', kind: 'Outpost', type: 'Outpost', system: 'Stanton', planet: 'Crusader', moon: 'Daymar', safe: true, minutes: 3, jumps: 0 }; assert.equal(nearest(view, { chosen: ['clinic'], all: 1, here: 1, best, systems: [{ name: 'Stanton', count: 1 }] }).say.lines[0], 'Outpost on Daymar, a moon of Crusader. Safe zone.');
  assert.equal(forWhat(['refinery', 'trade', 'shops', 'clinic', 'refuel', 'repair', 'habs', 'food']), 'Almost everything you need'); assert.equal(much({ amount: 3, name: 'CR-60' }), '3 CR-60'); assert.equal(much({ amount: 2, name: 'Combat Knife' }), '2 Combat Knives');
});
test('where things are: a few spots to pick from, the rest on a press, and the way to the picked one below', { skip }, async () => {
  const page = await open('places?tab=place&id=id_city:1', { game: 'playing' }); const card = () => page.part('Where things are'); const chips = () => [...page.root.querySelectorAll('.spots .chip')].map((c) => c.textContent.trim());
  assert.equal(chips().length, 4); assert.ok(chips().includes('Cargo area')); await page.press('Cargo area'); assert.match(card(), /The freight elevator is inside the hangar you land in/);
  const more = Number(/Show (\d+) more/.exec(card())[1]); await page.press(`Show ${more} more`); assert.equal(chips().length, 4 + more); assert.doesNotMatch(card(), /Show \d+ more/);
  await page.press('Hospital'); assert.match(card(), /Empire Health Services/); assert.doesNotMatch(card(), /freight elevator/); await page.again(); assert.match(card(), /Empire Health Services/, 'it stays on the way back');
});
