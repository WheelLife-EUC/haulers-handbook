'use strict';
// The pages about selling the load, the way, trade runs, prices over time and what one left lying, in the new window. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip, words } = require('./page.cjs');
const PANCEA = '21789f4a-ffaa-4d9c-ab24-3de6fd2880b3'; const COOLER = 'dec0f5dc-68c1-4058-b60d-a7a9911a8e73'; const RIFLE = '02d4cd2e-fa98-4086-aee1-6b2dfce8ea27'; const HELMET = '924ac206-9122-4584-8682-af7d61f56929';
const n = (x) => Math.round(x).toLocaleString('en-US');
const count = (text) => text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
/** Rows, bars and marks with a price in them that show no age: there may be none. The own money has none. */
const bare = (page) => [...page.root.querySelectorAll('.row, .bars li, .bars .go, tbody tr')].filter((r) => r.checkVisibility() && !r.closest('[data-key="money"]') && [...r.querySelectorAll('em, strong, b, td span')].some((x) => /^\d{1,3}(,\d{3})+$/.test(x.textContent.trim())) && !r.querySelector('.age, .dot') && !/\d (min|h|days?|months?)\b/.test(r.textContent)).map((r) => r.textContent);
const FORMS = ['tall', 'wide', 'narrow']; const PLAYERS = [{ game: 'playing' }, {}, { who: 'new' }, { game: 'rough' }, { game: 'playing', guided: true }, { game: 'playing', lists: 'down' }];

// --- Sell what I have ---
test('sell-have: two stops when they bring a tenth more, counted against the best single one', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); assert.equal(page.big, '377,184 aUEC in two stops'); assert.equal(page.main, 'Show the way to Lorville', 'the first stop, where the cargo lies'); assert.match(page.region('left'), /Fetch the Agricium in Lorville, then CRU-L1, then Starlight Service in Pyro 1 day old 129,600 more than one stop/);
  const { pair, single } = page.data.all; assert.equal(pair.pay - single.pay, 129600); await page.press('Show the way'); assert.equal(page.went.screen, 'way'); assert.deepEqual(page.went.stops.map((s) => [s.place, s.sell.length]), [['CRU-L1 Ambitious Dream Station', 2], ['Starlight Service Station', 1]].map(([p, k], i) => [page.went.stops[i].place.startsWith(p.split(' ')[0]) ? page.went.stops[i].place : p, k]));
  const neon = await open(`sell?tab=have&have=${encodeURIComponent('commodity|neon:4')}`, { game: 'playing' }); assert.match(neon.big, /^453,184/); assert.match(neon.region('left'), /122,784 more than one stop/); assert.match(neon.region('left'), /Security reported at CRU-L1: Neon can cost ~16,000 aUEC/); assert.match(neon.region('left'), /Safer: sell the Neon first, 76,000 at Samson & Son's, under 1 min away/);
  await neon.press('Do it that way'); assert.equal(neon.went.stops.length, 3);
});
test('every thing of the list is either sold somewhere or named with its reason', { skip }, async () => {
  const page = await open(`sell?tab=have&have=${HELMET}:1`, { game: 'playing', settings: { system: 'Nyx' } }); const { plan, all, held } = page.data; const sold = new Set(plan.stops.flatMap((s) => s.sold.map((x) => x.id))); const none = new Set(all.nowhere.map((x) => x.id));
  for (const x of held) { assert.ok(sold.has(x.id) || none.has(x.id) || plan.left?.some((l) => l.id === x.id), x.id); if (none.has(x.id)) { const { name, elsewhere } = all.nowhere.find((y) => y.id === x.id); if (elsewhere) assert.match(row(page, name), /nobody in Nyx buys it .+ in (Stanton|Pyro) pays [\d,]+/); else assert.match(page.region('left'), new RegExp(name)); } }
  const lost = await open('sell?tab=have', { game: 'playing', settings: { selling: '9e3c1a55-0000-0000-0000-000000000000:2' } }); assert.doesNotMatch(lost.text, /undefined|null|NaN|could not be drawn/); assert.equal(lost.big, 'What do you want to sell?'); assert.match(lost.text, /1 thing on your list is no longer in the game/); await lost.press('Take it off'); assert.equal((await lost.api.boot()).settings.selling, '');
});
test('a full buyer is never the answer', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing', settings: { selling: 'commodity|agricium:600' } }); for (const s of page.data.plan.stops) for (const x of s.sold) for (const { offer, amount } of x.at) { assert.ok(!offer.full); if (offer.demand != null) assert.ok(amount <= offer.demand, `${s.short} ${amount} of ${offer.demand}`); }
  assert.match(page.big, /^7,034,000 aUEC in 14 trips/); assert.match(page.part('My load'), /600 ?of 46 SCU, 14 trips/); assert.match(page.rows('load')[0], /434 at ARC-L4, 166 at ARC-L3 .*7,034,000/);
});
test('taking a thing off can be undone, with the keyboard too', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); const was = page.view.settings.selling; await page.press('Take CR-60 off the list'); assert.equal(page.rows('load').length, 2); assert.equal(page.said, 'CR-60 is off the list.');
  await page.note.undo(); await page.settled(); assert.equal(page.rows('load').length, 3); assert.equal((await page.api.boot()).settings.selling, was);
  page.reach('Take Agricium off the list'); await page.key('Delete'); assert.equal(page.said, 'Agricium is off the list.'); assert.equal(page.rows('load').length, 2);
  await page.press('Empty the list'); assert.equal(page.big, 'What do you want to sell?'); assert.equal(page.said, 'The list is empty.'); await page.note.undo(); await page.settled(); assert.equal(page.rows('load').length, 2);
});
test('have= in the address adds once, also after going back', { skip }, async () => {
  const page = await open('trade?tab=sell&have=commodity%7Cneon%3A4,commodity%7Cagricium%3A5', { game: 'playing' }); assert.equal(page.went.screen, 'sell'); assert.equal(page.went.have, undefined); assert.deepEqual(page.data.held.map((x) => x.scu), [12, 3, 3, 4], 'the larger amount stays');
  await page.press('Take Neon off the list'); page.follows = false; await page.press('Show the way'); await page.back(); assert.ok(!page.data.held.some((x) => x.id === 'commodity|neon'));
});
test('an amount typed in counts at once, and 0 asks how many', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); const field = page.root.querySelector(`[data-key="have commodity|agricium"]`); field.focus(); field.value = '30'; field.dispatch('input'); field.dispatch('keydown', { key: 'Enter' }); await page.settled(); await new Promise((r) => setTimeout(r, 20)); await page.settled();
  assert.match((await page.api.boot()).settings.selling, /agricium:30/); await page.again(); assert.match(page.part('My load'), /30 ?of 46 SCU/); assert.match(page.big, /^557,184/);
  await page.api.setSettings({ selling: 'commodity|agricium:0' }); await page.again(); assert.equal(page.big, 'How much do you have?'); assert.match(page.rows('load')[0], /How many\?/); assert.equal(page.main, null);
});
test('the keyboard goes from a new thing into its amount and back to the field', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); await page.press('Add something'); await page.type('Type a name', 'neon', { enter: false }); await page.key('Enter'); assert.ok(page.data.held.some((x) => x.id === 'commodity|neon' && x.scu === 1)); assert.equal(document.activeElement.dataset.key, 'have commodity|neon');
  document.activeElement.value = '4'; document.activeElement.dispatch('input'); await page.key('Enter'); assert.equal(document.activeElement.dataset.key, 'add'); assert.match((await page.api.boot()).settings.selling, /neon:4/);
});
test('things written down as lying somewhere come on the list with one press', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); assert.match(page.region('cards'), /somewhere: 7,431 aUEC more/); await page.press('Take them all'); assert.deepEqual(page.data.held.map((x) => [x.id, x.scu]), [['commodity|agricium', 12], [PANCEA, 3], [COOLER, 3], [RIFLE, 3], [HELMET, 1]]); assert.doesNotMatch(page.region('cards'), /somewhere/);
});
test('one place opens with what it takes and what stays with you', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); await page.press('Starlight Service'); const card = page.part('Sell at Starlight Service'); assert.match(card, /254,400 ?aUEC 7 min and one jump away/); assert.match(card, /12 SCU Agricium Admin office, 9,200 for 1 SCU has room 110,400 1 day/); assert.match(card, /Stays with you 3 CR-60 Nobody there buys it/); assert.equal(page.big, '377,184 aUEC in two stops', 'the answer stays');
  await page.press('Close'); assert.equal(page.went.stop, undefined); assert.equal(page.part('Sell at'), null);
  await page.press('All 29 places'); assert.equal(page.table.length, 20); await page.press('Show 9 more'); assert.equal(page.table.length, 29); await page.press('Nyx 3'); assert.equal(page.table.length, 3); await page.press('PSS Alpha'); assert.match(page.part('Sell at PSS Alpha'), /117,600/);
  const small = await open(`sell?tab=have&all=true&stop=${encodeURIComponent(page.went.stop)}`, { game: 'playing', form: 'narrow' }); assert.match(small.root.textContent, /All 29 places/); await small.press('All 29 places'); assert.equal(small.went.stop, undefined);
});
test('sell-have: the switch keeps the page in one star system, and Guide me does it by itself where that changes the answer', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); await page.press('Stay in Stanton'); assert.deepEqual(page.calls('setSettings').at(-1), [{ system: 'Stanton' }]); await page.again(); assert.equal(page.big, '247,584 aUEC at CRU-L1, 5 min away', 'with the fetching'); assert.match(page.region('left'), /Fetch the Agricium in Lorville first/); assert.match(page.region('left'), /A second stop would bring 24,000 more/); await page.press('Show it'); assert.match(page.big, /^271,584 aUEC in two stops/);
  await page.press('Other star systems'); assert.match(page.small, /All star systems Stanton Pyro Nyx/); await page.press('Nyx'); await page.again(); assert.match(page.text, /Only Nyx/); assert.match(page.big, /^144,600/);
  const guided = await open('sell?tab=have', { game: 'playing', guided: true }); assert.match(guided.big, /^247,584/); assert.match(guided.region('left'), /Only Stanton, because Guide me is on/); await guided.press('Look everywhere'); assert.match(guided.big, /^377,184/); assert.doesNotMatch(guided.text, /because Guide me/);
});
test('sell-have: gear alone is counted in things, not as 0 SCU', { skip }, async () => {
  for (const form of ['tall', 'wide']) { const page = await open('sell?tab=have', { game: 'playing', form, settings: { selling: `${PANCEA}:3,${COOLER}:1` } }); assert.match(page.part('My load'), /^My load ?2 ?things/); assert.doesNotMatch(page.text, /\b0 (of|SCU)/); }
});
test('sell-have: nobody buys it, and only old reports', { skip }, async () => {
  const AGNI = '069689b2-0abf-47e6-a584-e20819764711'; const none = await open('sell?tab=have', { game: 'playing', settings: { selling: `${AGNI}:1` } }); assert.equal(none.big, 'No shop is known to buy this'); assert.match(row(none, 'Agni'), /No sell reports/); assert.equal(none.main, 'What else is it good for?'); await none.press('What else is it good for?'); assert.equal(none.went.id, AGNI);
  const old = await open('sell?tab=have', { game: 'playing', settings: { selling: 'item|redimake item fabricator:1' } }); assert.match(old.text, /only (there are )?(old reports|reports older than 60 days)|there are only reports older than 60 days/);
  const little = await open('sell?tab=have', { game: 'playing', settings: { selling: 'commodity|elespo:1' } }); assert.equal(little.big, 'No shop takes this now', 'one SCU is less than a box of the only place'); assert.match(little.region('left'), /Ashland buys Elespo, but only in boxes of 2 SCU or larger\./); assert.match(row(little, 'Elespo'), /only in boxes of 2 SCU or larger/); assert.doesNotMatch(little.text, /Nobody has reported|undefined|null/);
  const full = await open('sell?tab=have', { game: 'playing', settings: { selling: 'commodity|elespo:1' }, answers: { sellAll: () => ({ ...little.data.all, nowhere: [{ ...little.data.all.nowhere[0], why: 'room', least: null }] }) } }); assert.match(full.region('left'), /No place that buys Elespo has room for one box\./); assert.match(row(full, 'Elespo'), /no room for one box/);
});
test('sell-have: what no stop buys says who does, and nobody in the own star system is not nobody', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); await page.press('Take them all'); assert.match(page.big, /^377,184/); assert.match(row(page, 'P4-AR Rifle'), /stays with you 6,378 at Everus Harbor 57 days old$/); assert.match(row(page, 'Novikov Helmet'), /stays with you 1,053 at Baijini Point lies in New Babbage 5 days$/); assert.doesNotMatch(page.region('cards'), /\b0 |No sell reports/);
  const away = await open('sell?tab=have', { game: 'playing', settings: { selling: `${COOLER}:1`, system: 'Pyro' } }); assert.equal(away.big, 'Nobody in Pyro buys this'); assert.match(away.region('left'), /CRU-L1 in Stanton pays 37,728 1 day old/); assert.match(row(away, 'CR-60'), /nobody in Pyro buys it CRU-L1 in Stanton pays 37,728/); assert.equal(away.main, 'Look everywhere'); await away.press('Look everywhere'); assert.equal((await away.api.boot()).settings.system, ''); await away.again(); assert.match(away.big, /^37,728 aUEC at CRU-L1/);
  const guided = await open('sell?tab=have', { game: 'playing', guided: true, settings: { selling: '37ae6971-46d1-4021-bb9f-353813df8e9f:2' } }); assert.match(guided.big, /^17,818 aUEC at Ruin Station/, 'nobody at home buys it, so Guide me leaves the star system too'); assert.doesNotMatch(guided.text, /Only Stanton/);
});

// --- The way ---
const AGRI = 'commodity|agricium'; const ARC = { place: 'ARC-L4 Faint Glen Station', system: 'Stanton', placeId: 'id_space_station:4' }; const CRU = { place: 'CRU-L1 Ambitious Dream Station', system: 'Stanton' };
const pair = async (more = {}) => { const page = await open('sell?tab=have', { game: 'playing', ...more }); page.follows = true; await page.press(page.main); return page; };
const lit = (page) => { const li = page.root.querySelector('.steps li[aria-current], .steps li.now'); return li.textContent.replace(/\s+/g, ' '); };
test('things that lie elsewhere are fetched first', { skip }, async () => {
  const page = await pair(); assert.equal(page.big, 'Fetch 12 SCU Agricium in Lorville', 'the large line is the lit step'); assert.equal(page.main, 'Show it over the game'); assert.match(lit(page), /Now ?Fetch it in Lorville ?12 SCU Agricium, 2 min from here\. You wrote it down 7 h ago\./);
  await page.press('I have it'); assert.match(lit(page), /Now ?Plan the route ?Press ?F2, click CRU-L1 and press ?R/); assert.equal(page.big, 'Fly to CRU-L1 and sell for 233,184 aUEC'); assert.ok((await page.api.followed()).steps[0].done, 'the first tick begins the way');
});
test('the way names the next step only, and goes on when the game says you have arrived', { skip }, async () => {
  const page = await open(['way', { ...ARC, sell: { id: AGRI, count: 5 } }], { game: 'playing' }); const { steps } = page.data; const open1 = page.root.querySelectorAll('.steps li.now, .steps li[aria-current]'); assert.equal(open1.length, 1, 'one step is lit'); assert.doesNotMatch(page.text, /Check the price/);
  await page.press('Show it over the game'); await page.api.stepDone({ n: steps.findIndex((s) => s.kind === 'land') + 1 }); await page.news('followed'); assert.match(lit(page), /Sell in the station/); assert.match(page.big, /^Sell in the station for [\d,]+ aUEC$/); assert.match(page.text, /\d done/); assert.match(page.region('left'), /Check the price before you confirm\./, 'at the counter');
});
test('the way: only the lit step says how where there are many, the others as soon as one opens them', { skip }, async () => {
  const page = await pair(); const how = /Plan the route ?Press ?F2, click CRU-L1 and press ?R/; assert.match(page.text, how, 'the tall window has room for all of them'); await page.turn('wide'); assert.doesNotMatch(page.text, /Press ?F2/); await page.press('Fly on to Starlight Service'); assert.match(page.text, /Sell in the station.+How do I fly to another star system\?/, 'the second stop opens, too'); await page.press('Fly on to Starlight Service'); await page.press('Plan the route'); assert.match(page.text, how); await page.press('Plan the route'); assert.doesNotMatch(page.text, /Press ?F2/);
  await page.press('I have it'); assert.match(lit(page), how); assert.match(page.text, /Fly there ?Hold ?B until NAV shows/, 'five are not too many'); const off = await pair({ game: undefined }); await off.turn('tall'); assert.match(off.text, how); assert.match(lit(off), /Fetch it in Lorville ?12 SCU Agricium\. You wrote it down 7 h ago\./);
});
test('Sold takes the thing off both lists, and Undo brings both back', { skip }, async () => {
  const page = await pair(); const [selling, left] = [(await page.api.boot()).settings.selling, (await page.api.stash()).length]; const sell = page.data.steps.findIndex((s) => s.kind === 'sell') + 1;
  await page.press('Sold: 12 SCU Agricium'); assert.equal(page.said, '12 SCU Agricium sold for 120,000.'); assert.doesNotMatch((await page.api.boot()).settings.selling, /agricium/); assert.equal((await page.api.stash()).length, left - 1); assert.match(page.region('left'), /Sold so far 120,000 of 377,184/); assert.match(lit(page), /Sell in the station/);
  await page.note.undo(); await page.settled(); assert.deepEqual((await page.api.boot()).settings.selling.split(',').sort(), selling.split(',').sort()); assert.equal((await page.api.stash()).length, left); assert.doesNotMatch(page.text, /Sold so far/);
  await page.press('Sold: 12 SCU Agricium'); await page.press('Sold: 3 CR-60'); assert.equal(page.big, 'Fly on to Starlight Service and sell for 144,000 aUEC'); assert.match(page.region('left'), /233,184 of 377,184/); assert.match(lit(page), /Pyro Gateway \(Stanton\)/); assert.ok(page.data.steps[sell - 1].done);
  await page.press('Sold: 3 Pancea MedGel Canister').catch(() => null); if (!page.data.over) { await page.api.stepDone({ n: page.data.steps.length - 1 }); await page.again(); await page.press('Sold'); }
  assert.equal(page.big, 'All sold for 377,184 aUEC'); assert.equal(page.main, 'Find the next run'); assert.equal((await page.api.boot()).settings.selling, ''); await page.note.undo(); await page.settled(); assert.equal(page.big, 'Sell in the station for 144,000 aUEC'); await page.press('Sold'); page.follows = false; await page.press('Find the next run'); assert.deepEqual(page.went, { screen: 'sell', tab: 'runs' });
});
test('Stop this way is in view as long as the way is followed', { skip }, async () => {
  const page = await open(['way', { ...ARC, sell: { id: AGRI, count: 12 } }], { game: 'playing', settings: { strip: false } }); assert.ok(!page.presses.includes('Stop this way')); await page.press('Show it over the game');
  assert.equal(page.main, 'Shown over the game'); await page.press('Shown over the game'); assert.equal((await page.api.followed()).kind, 'way', 'a second press of the same hand stops nothing'); assert.equal(page.main, 'Shown over the game'); assert.ok(page.presses.includes('Stop this way')); assert.equal((await page.api.boot()).settings.strip, true); await page.press('Stop this way'); assert.equal(page.said, 'This way is off your Home page.'); assert.equal(page.main, 'Show it over the game'); assert.notEqual((await page.api.followed())?.kind, 'way');
  await page.note.undo(); await page.settled(); assert.equal(page.main, 'Shown over the game'); const hidden = await open(['way', { ...ARC, sell: { id: AGRI, count: 12 } }], { game: 'playing' }); assert.equal(hidden.main, 'Show it over the game');
});
test('the card over the game shows the same step as the page', { skip }, async () => {
  const page = await pair(); await page.press('Show it over the game'); await page.press('I have it'); const hand = await page.api.followed(); assert.equal(hand.step.n, page.data.lit); assert.equal(hand.headline, page.data.title); assert.match(lit(page), new RegExp(hand.step.title)); assert.equal(hand.n, page.data.steps.find((s) => !s.done).n);
});
test('every Show the way opens this page with the place it named, and every case of it says what to do there', { skip }, async () => {
  const cases = [ // what is bought stands there by its name: the same line stands on Home, where nothing before it says what "it" is
    [{ ...ARC, sell: { id: AGRI, count: 12 } }, 'Fetch 12 SCU Agricium in Lorville', [/12 SCU Agricium Admin office, price 21 hours old x 12,000 144,000 Sold/]],
    [{ place: 'Area 18', system: 'Stanton', buy: '26838ca7-418a-47d2-8429-7339ebbb8993' }, 'Go to CenterMass and buy the Omnisky III Cannon for 15,461 aUEC', [/You are in Area 18/, /It is in IO North Tower/, /1 Omnisky III Cannon CenterMass, price 5 days old 15,461 I bought it/]],
    [{ ...CRU, buy: '3bd1502d-f593-456f-a3a9-14fec5b8c1a5' }, 'Fly to CRU-L1 and buy the Hemera for 168,000 aUEC', [/1 Hemera Platinum Bay, price 1 day old 168,000 I bought it/]],
    [{ place: 'Levski', system: 'Nyx', buy: { id: '34077e67-5e2c-4903-a17c-2d0e163751c7', rent: true } }, 'Fly to Levski and rent the Vulture for 69,457 aUEC a day', [/9 min of quantum travel and one jump/, /1 Vulture Teach's Rentals, for a day, price 4 days old 69,457/, /I rented it/]],
    [{ place: 'ARC-L1 Wide Forest Station', system: 'Stanton', refine: { key: 'quantainium', scu: 20, method: 'Dinyx Solventation' } }, 'Fly to ARC-L1 and hand in 20 SCU of raw ore', [/At the refinery choose Dinyx Solventation/, /Then sell 9\.27 SCU at Orison: ~1,576,000 aUEC/, /Add a timer/]],
    [{ place: 'Orison', job: '24ac3c24-ed16-43f5-bb1c-626f0261fcb5' }, 'Fly to Orison', [/Tactical Strike Group Needed Show it over/, /Take the job F1, Contracts, Mercenary/]],
    [ARC, 'Fly to ARC-L4', [/What you can do there Cargo trading Shops Clinic Refuel Repair Habs Food/, /it can lead through the star/]],
    [{ place: 'Aaron Halo', system: 'Stanton', how: 'ship' }, 'Fly to Aaron Halo', [/Press M and hold Tab ?: the numbers of the rocks appear/]],
    [{ run: 'commodity|elespo:510:507' }, "Fly to Chawla's Beach and buy 34 SCU of Elespo for 204,000 aUEC", [/9 min of quantum travel and one jump/, /34 SCU Elespo Chawla's Beach, price 1 day old x 6,000 204,000 I bought it/, /Fly on to Ashland/]],
    [{ ...CRU, sell: [{ id: AGRI, count: 600 }, { id: 'commodity|gold', count: 40 }] }, 'Fetch 12 SCU Agricium in Lorville', [/x 10,000 6,000,000 Sold What stays with you 40 SCU Gold: Nobody there buys it/]],
  ];
  for (const [go, words, says] of cases) { const page = await open(['way', go], { game: 'playing' }); for (const form of FORMS) { await page.turn(form); assert.equal(page.big, words); assert.equal(page.main, 'Show it over the game'); if (form !== 'narrow') for (const s of says) assert.match(page.text, s); assert.ok(page.count < 200, `${words}: ${page.count}`); assert.doesNotMatch(page.text, /undefined|null|NaN/); } }
});
test('the way: a timer for the refinery, told when it is ready', { skip }, async () => {
  const page = await open(['way', { place: 'ARC-L1 Wide Forest Station', system: 'Stanton', refine: { key: 'quantainium', scu: 20, method: 'Dinyx Solventation' } }], { game: 'playing' }); await page.press('Add a timer'); assert.match(page.small, /The terminal says how long:/); await page.type('Hours', 2, { enter: false }); await page.type('Minutes', 30, { enter: false }); await page.press('Tell me when it is ready');
  const t = (await page.api.timers()).find((x) => x.text === 'Refinery order at ARC-L1'); assert.ok(t); assert.match(page.said, /^The helper tells you over the game at \d+:\d\d [AP]M\.$/); assert.equal(page.small, null);
});
test('the way: what is in the way stands before the first step', { skip }, async () => {
  const neon = await open(['way', { stops: [{ ...CRU, sell: { id: AGRI, count: 12 } }, { place: 'Starlight Service Station', system: 'Pyro', sell: { id: 'commodity|neon', count: 4 } }] }], { game: 'playing' }); assert.match(neon.region('left'), /Security is reported there and checks ships\. Neon can cost you ~[\d,]+ aUEC/); assert.equal(neon.text.match(/Security is reported/g).length, 1);
  const gone = await open(['way', { place: 'Nowhere Point', system: 'Stanton', sell: AGRI }], { game: 'playing' }); assert.equal(gone.big, 'This place is no longer in the data'); await gone.press('Look for another one'); assert.deepEqual(gone.went, { screen: 'sell', tab: 'worth', id: AGRI });
  const none = await open('way', { game: 'playing' }); assert.equal(none.big, 'Where do you want to go?'); await none.press('Look for a place'); assert.deepEqual(none.went, { screen: 'places', tab: 'list' });
});
test('the way: another way that waits, and the question after a day', { skip }, async () => {
  const one = await open(['way', { ...ARC, sell: { id: AGRI, count: 12 } }], { game: 'playing' }); await one.press('Show it over the game'); const hand = structuredClone(await one.api.followed());
  const page = await open(['way', { ...ARC, sell: { id: AGRI, count: 12 } }], { game: 'playing', answers: { followed: () => ({ ...hand, ask: true, waits: { kind: 'goal', id: 'x', title: 'Pick wild plants for Rayari' } }) } }); assert.match(page.region('left'), /Still on your way to ARC-L4\? Yes Forget it/); assert.match(page.region('left'), /"Pick wild plants for Rayari" waits\. Go back to it/);
  await page.press('Yes'); assert.equal(page.calls('follow').length, 1); await page.press('Forget it'); assert.equal(page.calls('unfollow').length, 1);
});
test('the way: a new report and a better place while one is on it', { skip }, async () => {
  const page = await open(['way', { ...ARC, sell: { id: AGRI, count: 12 } }], { game: 'playing' }); const way = structuredClone(page.data.way); way.lines = [{ kind: 'news', text: 'New report: ARC-L4 pays 9,400 now, 31,200 less.', stop: page.data.at }, { kind: 'other', text: 'ARC-L3 pays 11,000.', stop: page.data.at, place: 'ARC-L3 Modern Express Station', system: 'Stanton' }];
  const news = await open(['way', { ...ARC, sell: { id: AGRI, count: 12 } }], { game: 'playing', answers: { way: () => way } }); assert.match(news.region('left'), /New report: ARC-L4 pays 9,400 now, 31,200 less\. ARC-L3 pays 11,000\. Change the way/); await news.press('Change the way'); assert.deepEqual(news.went.stops, [{ place: 'ARC-L3 Modern Express Station', system: 'Stanton', sell: [{ id: AGRI, count: 12 }] }]);
});
test('the way: each note takes back its own step, and nothing else that was stopped meanwhile', { skip }, async () => {
  const page = await pair(); const done = async () => (await page.api.followed()).steps.filter((s) => s.done).length; await page.press('I have it'); const first = page.note; await page.press('Done'); const second = page.note; assert.equal(await done(), 2); await second.undo(); await page.settled(); assert.equal(await done(), 1); await page.press('Done'); await first.undo(); await page.settled(); assert.equal(await done(), 0, 'what came after it opens with it'); await second.undo(); await page.settled(); assert.equal(await done(), 0, 'an old note ticks nothing');
  await page.press('I have it'); const old = page.note; await page.press('Stop this way'); await old.undo(); await page.settled(); assert.notEqual((await page.api.followed())?.kind, 'way');
});
test('the way: a job has its name, one that is gone says so, and where nobody buys it another place is one press away', { skip }, async () => {
  const gone = await open(['way', { ...ARC, job: 'nothing' }], { game: 'playing' }); assert.match(gone.region('left'), /This job is not in the list any more\./); const job = await open(['way', { place: 'Orison', job: '24ac3c24-ed16-43f5-bb1c-626f0261fcb5' }], { game: 'playing' }); await job.press('Tactical Strike Group Needed'); assert.deepEqual(job.went, { screen: 'jobs', tab: 'job', id: '24ac3c24-ed16-43f5-bb1c-626f0261fcb5' });
  const page = await open(['way', { place: 'Area 18', system: 'Stanton', sell: PANCEA }], { game: 'playing' }); assert.equal(page.big, 'Nobody here buys it'); await page.press('Look for another place'); assert.equal(page.went.id, PANCEA); assert.equal(page.went.screen, 'sell');
  const belt = await open(['way', { place: 'Aaron Halo', system: 'Stanton', how: 'ship' }], { game: 'playing' }); assert.match(belt.region('left'), /plus take-off/); assert.doesNotMatch(belt.region('left'), /landing/);
});
test('sell-have: the list stays while its prices are missing, and a ship without cargo space says so', { skip }, async () => {
  for (const [lists, words] of [['coming', /cargo prices are on their way/], ['lost', /cargo prices could not be loaded/]]) { const page = await open('sell?tab=have', { game: 'playing', lists }); assert.match(page.big, words); assert.match(page.part('My load'), /Agricium 12 SCU/); assert.doesNotMatch(page.part('My load'), /aUEC|null|undefined/); }
  const pulse = await open('sell?tab=have', { game: 'playing', before: async (api) => { const [ship] = await api.search('Pulse', { limit: 1 }); await api.setSettings({ shipId: ship.id }); } }); assert.match(pulse.region('left'), /Your Pulse has no room for cargo\./); assert.doesNotMatch(pulse.part('My load'), /SCU 0/);
});
test('sell-have: five single places and the one where one is, whole pieces of gear, a way back from all places', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); assert.deepEqual([...page.root.querySelectorAll('[data-key="places"] li .name b')].map((b) => b.textContent), ['CRU-L1', 'Starlight Service', 'ARC-L4', 'ARC-L3', 'Area 18']); assert.match(page.region('cards'), /You left .+ somewhere: 7,431 aUEC more\. Not on your list yet, prices up to 57 days old Take them all/); assert.match(page.region('right'), /Lorville/, 'the first stop is on the map');
  await page.press('Take them all'); assert.equal(page.said, 'What you wrote down is on your list.'); await page.note.undo(); await page.settled(); assert.equal(page.data.held.length, 3);
  const field = page.root.querySelector(`[data-key="have ${COOLER}"]`); field.focus(); field.value = '2.5'; field.dispatch('input'); field.dispatch('keydown', { key: 'Enter' }); await page.settled(); await new Promise((r) => setTimeout(r, 20)); await page.settled(); assert.equal(page.data.held.find((x) => x.id === COOLER).scu, 3);
  await page.press('All 29 places'); await page.press('Back to my load'); assert.equal(page.went.all, undefined); assert.ok(page.part('My load'));
});

// --- Trade runs ---
const ELESPO = 'commodity|elespo:510:507'; const AURORA = 'a6e1bb18-8a11-4bbc-865e-45fd84e7b469'; const GLADIUS = 'b6b59889-7226-458e-a6b0-1c9392128a3c'; const G = { game: 'playing' };
const told = (settings) => ({ before: (api) => api.setSettings(settings) });
test('Home and Best anywhere show the same run', { skip }, async () => {
  const page = await open('sell?tab=runs&side=any', G); const { best } = await page.api.runs({}); assert.equal(page.big, `${n(best.profit)} aUEC profit 34 SCU of Elespo, from Chawla's Beach to Ashland, both in Pyro`);
  await page.press('Show the run'); assert.deepEqual(page.went, { screen: 'sell', tab: 'runs', run: best.key }); const home = await open('home', G); assert.match(home.text, new RegExp(`${n(best.profit)}.*${best.name}`));
});
test('From here only holds what is bought at the place in the line Me, and is left away where nothing there sells for more', { skip }, async () => {
  const page = await open('sell?tab=runs', G); const { near, all } = page.data; assert.equal(page.big, '13,708 aUEC profit 46 SCU of Processed Food, from Area 18 to ARC-L1'); for (const r of near.rows) assert.match(r.from.place, /^Area 18/); assert.deepEqual(near.rows.map((r) => r.profit), [13708, 9660, 3164]);
  assert.match(page.region('left'), /^13,708 From here 306,000 Best anywhere/); assert.match(page.part('More, if you fly there first'), /96,186 ?profit 46 SCU of Medical Supplies .*Hickes Research to HUR-L1 4 min away/); assert.match(page.part('More, if'), /Other cargo you can buy here Waste to Everus Harbor, 2 min 9,660 5 days/);
  const alone = await open('sell?tab=runs', { ...G, answers: { runs: () => ({ ...structuredClone(all), here: null }) } }); assert.doesNotMatch(alone.text, /From here/); assert.match(alone.big, /^306,000/);
  const off = await open('sell?tab=runs'); assert.doesNotMatch(off.text, /From here/); assert.match(off.big, /^306,000/); assert.match(off.region('left'), /Where are you\? Then you see how far it is\. Pick a place/); await off.press('Pick a place'); assert.deepEqual(off.asks, ['place']);
});
test('the last choice is still there after a restart', { skip }, async () => {
  const page = await open('sell?tab=runs', G); await page.press('306,000 Best anywhere'); assert.deepEqual(page.calls('setSettings'), [[{ runsFrom: 'any' }]]); assert.match(page.big, /^306,000/); const { runsFrom } = (await page.api.boot()).settings;
  const again = await open('sell?tab=runs', { ...G, settings: { runsFrom } }); assert.match(again.big, /^306,000/); await again.press('13,708 From here'); assert.match(again.big, /^13,708/); assert.equal((await again.api.boot()).settings.runsFrom, 'here');
});
test('no run is shown before ship and money are known', { skip }, async () => {
  const IDEA = /Buy cargo where it is cheap, sell it where it costs more\. That is a trade run\./;
  const page = await open('sell?tab=runs', { who: 'new' }); assert.equal(page.big, 'Which ship do you fly? Then you see the run that brings you the most.'); assert.equal(page.main, 'Pick your ship'); assert.match(page.text, IDEA); assert.doesNotMatch(page.text, /profit|SCU of/); await page.press('Pick your ship'); assert.deepEqual(page.asks, ['ship']);
  const money = await open('sell?tab=runs', { who: 'new', ...told({ shipId: AURORA }) }); assert.match(money.big, /^How much money do you have\? New players start with 20,000 aUEC\./); assert.match(money.text, IDEA); await money.press(money.main); assert.deepEqual(money.asks, ['money']);
  const run = await open(`sell?tab=runs&run=${encodeURIComponent(ELESPO)}`, { who: 'new' }); assert.match(run.big, /^Which ship do you fly\? Then you see what Elespo from Chawla's Beach to Ashland brings you\./); assert.match(run.region('right'), /Chawla's Beach price 1 day old .*Ashland price 1 day old .*buy at 6,000 .*sell at 15,000/); assert.doesNotMatch(run.text, /profit/);
});
test('one row for each cargo, and it is its best way', { skip }, async () => {
  const page = await open('sell?tab=runs&side=any&all=true', G); const { rows } = page.data.all; assert.equal(new Set(rows.map((r) => r.id)).size, rows.length); assert.ok(rows.every((r, i) => !i || r.profit <= rows[i - 1].profit)); assert.match(page.region('cards'), new RegExp(`^All ${rows.filter((r) => !r.tight.length).length} kinds`));
  for (const r of rows.slice(0, 4)) { const ways = await page.api.runs({ id: r.id, all: true }); assert.equal(Math.max(...ways.rows.map((x) => x.profit)), r.profit, r.name); }
  assert.equal(page.table.length, 10); assert.match(page.table[0].join(' '), /Elespo 34 SCU 306,000 204,000 Chawla's Beach .*Ashland 10 min, one jump .*1 day/); await page.press('You pay'); const pay = page.table.map((r) => Number(r[2].replaceAll(',', ''))); assert.deepEqual(pay, [...pay].sort((a, b) => a - b));
  await page.press('Show the best run again'); assert.equal(page.went.all, undefined); assert.match(page.region('cards'), /All 66 kinds/); const found = await page.find('agric'); assert.equal(found[0].name, 'Agricium'); assert.match(found[0].line, /profit, .+ to .+/); assert.match(found[0].address[1].run, /^commodity\|agricium:/);
});
test('a run to a place with too small pads is never the answer', { skip }, async () => {
  const page = await open('sell?tab=runs&side=any', G); const all = structuredClone(page.data.all); const big = { ...structuredClone(all.rows[1]), profit: 999999, tight: ['to'] }; all.rows.splice(1, 0, big);
  const tight = await open('sell?tab=runs&side=any', { ...G, answers: { runs: (o) => (o.start ? { ...structuredClone(page.data.near) } : structuredClone(all)) } }); assert.match(tight.big, /^306,000/); assert.doesNotMatch(tight.text, /999,999/); assert.ok(!page.data.run.tight.length && !page.data.near.best.tight.length);
  await tight.press('Any cargo, most profit'); await tight.press('Places with small pads too'); assert.equal(tight.went.pads, true); assert.match(tight.text, /999,999/);
});
test('no more than three stand there, in the order of the table', { skip }, async () => {
  const page = await open('sell?tab=runs&side=any', G); const all = structuredClone(page.data.all); const near = structuredClone(page.data.near); const ends = ['from', 'to'];
  all.best.warnings = [{ kind: 'banned', lands: ['Crusader', 'microTech'], fine: 16000 }, { kind: 'pads', ends: ['to'] }, { kind: 'money' }, { kind: 'unsafe', ends }, { kind: 'high', usual: 8400, profit: 113700 }, { kind: 'stock', scu: 31, stock: 35 }, { kind: 'age', days: 4, red: false }, { kind: 'byHand', boxes: 17 }, { kind: 'room', scu: 40, room: 56 }, { kind: 'jump' }, { kind: 'unknown', ends }];
  const answers = { runs: (o) => (o.start ? near : all) }; const many = await open('sell?tab=runs&side=any', { ...G, answers }); const think = many.part('Think twice'); assert.match(think, /^Think twice Illegal around Crusader and microTech The pads at Ashland are reported too small for your Cutlass Black Nearly all your money, and cargo is not insured 8 more$/);
  await many.press('8 more'); assert.match(many.part('Think twice'), /not insured No safe zone reported at either place Ashland usually pays ~8,400, that makes ~113,700 31 of 35 in stock: somebody may be quicker A report is 4 days old 17 boxes to move by hand Room for 56 in Ashland, you bring 40: somebody may be quicker Your Cutlass Black has no jump module, and this way needs one Nobody has reported how much is in stock and how much room there is/);
  await many.press('Illegal around'); assert.match(many.small, /^Illegal around Crusader and microTech When security scans your ship there, it can cost you ~16,000 aUEC and the cargo\./); await many.key('Escape'); await many.press('17 boxes to move by hand'); assert.deepEqual(many.went, { screen: 'help', tab: 'answer', id: 'use-tractor-beam' });
  all.best.warnings = [{ kind: 'money' }, { kind: 'age', days: 9, red: true }]; const old = await open('sell?tab=runs&side=any', { ...G, answers }); assert.match(old.part('Think twice'), /^Think twice A report is 9 days old Nearly all your money/, 'an old report goes before all others');
});
test('with Guide me on no run goes through a tunnel or takes more than 80% of the money, and the page says so where that changed the answer', { skip }, async () => {
  const page = await open('sell?tab=runs&side=any', { ...G, guided: true }); const { all } = page.data; for (const r of all.rows) { assert.ok(!r.tunnel, r.name); assert.ok(r.cost <= 214500 * 0.8, r.name); assert.equal(r.from.system, 'Stanton'); assert.equal(r.to.system, 'Stanton'); }
  assert.equal(page.big, '96,186 aUEC profit 46 SCU of Medical Supplies, from Hickes Research to HUR-L1'); assert.match(page.region('left'), /Only Stanton and 80% of your money, because Guide me is on Look everywhere/); assert.doesNotMatch(page.text, /Without a jump|Stay in Stanton/);
  await page.press('Look everywhere'); assert.match(page.big, /^306,000/); assert.doesNotMatch(page.text, /because Guide me/); const here = await open('sell?tab=runs', { ...G, guided: true }); assert.match(here.big, /^13,708/); assert.doesNotMatch(here.text, /because Guide me/, 'nothing changed there');
});
test('typing in the pill is not disturbed by news from the game', { skip }, async () => {
  const page = await open('sell?tab=runs&side=any', G); await page.press('Any cargo, most profit'); assert.match(page.small, /^What counts .*Use .*SCU .*Use .*aUEC .*Start .*Cargo .*Most profit Most profit per hour .*Illegal cargo too Places with small pads too/); const field = document.querySelector('.pop [data-key="count money"]'); field.focus(); field.value = '100'; field.dispatch('input');
  await page.news('game', page.states?.playing ?? {}); const now = document.querySelector('.pop [data-key="count money"]'); assert.equal(now, field, 'the small window stays'); assert.equal(document.activeElement, field); assert.equal(field.value, '100');
  field.value = '100000'; field.dispatch('input'); field.dispatch('keydown', { key: 'Enter' }); await page.settled(); await new Promise((r) => setTimeout(r, 20)); await page.settled(); assert.equal(page.went.money, 100000); assert.ok(page.data.all.rows.every((r) => r.cost <= 100000)); assert.match(page.text, /With 100,000 aUEC/);
});
test('the pill says whatever is not as usual, and its cross takes it all back', { skip }, async () => {
  const field = (name) => document.querySelector(`.pop [data-key="count ${name}"]`).value;
  const page = await open(['sell', { tab: 'runs', side: 'any', id: AGRI, scu: 20, money: 100000, pads: true }], { ...G, settings: { legalOnly: false } }); assert.match(page.text, /Only Agricium, with 20 SCU, with 100,000 aUEC, small pads too, illegal cargo too/); assert.ok(page.data.all.rows.every((r) => r.id === AGRI && r.scu <= 20)); assert.match(page.region('cards'), /Other ways .* to /);
  await page.press('Take it all back'); assert.deepEqual(page.went, { screen: 'sell', tab: 'runs' }); assert.match(page.text, /Any cargo, most profit, illegal cargo too/);
  await page.press('Any cargo, most profit'); await page.type('Cargo', 'agri', { enter: false }); await page.press('Agricium'); assert.equal(page.went.id, AGRI); assert.equal(field('cargo'), 'Agricium'); await page.type('Start', 'levski', { enter: false }); await page.press('Levski'); assert.equal(page.went.start, 'Levski'); assert.equal(field('start'), 'Levski'); await page.press('Illegal cargo too'); assert.deepEqual(page.calls('setSettings').at(-1), [{ legalOnly: true }]);
  const old = await open('trade?tab=routes&start=Levski&by=hour', G); assert.equal(old.went.screen, 'sell'); assert.equal(old.went.start, 'Levski'); assert.match(old.text, /From Levski/);
});
test('per hour: the fastest money first, always "up to", and no such number where one loads by hand', { skip }, async () => {
  const page = await open('sell?tab=runs&side=any', G); await page.press('Any cargo, most profit'); await page.press('Most profit per hour'); assert.equal(page.went.by, 'hour'); const all = await page.api.runs({ by: 'hour' }); assert.equal(page.data.run.key, all.best.key);
  assert.ok(page.big.startsWith(`${n(all.best.profit)} aUEC profit ${all.best.scu} SCU of ${all.best.name}`), page.big); assert.match(page.region('left'), new RegExp(`up to ~${n(Math.round(all.best.perHour / 1000) * 1000)} an hour`)); assert.match(page.text, /Any cargo, most profit per hour/);
  const known = all.rows.filter((r) => r.perHour); assert.deepEqual(all.rows.slice(0, known.length), known, 'those without a time stand last'); assert.ok(known.every((r, i) => !i || known[i - 1].perHour >= r.perHour)); assert.ok(known.every((r) => !r.byHand.length && !r.flight.jumps));
  await page.press(`All ${all.rows.length} kinds`); assert.match(page.text, new RegExp(`Cargo Profit An hour .*?${all.rows[0].name} .*?${all.rows[1].name} `)); const hand = await open(['sell', { tab: 'runs', side: 'any', id: 'commodity|elespo', by: 'hour' }], G); assert.match(hand.region('left'), /time not known, because you load by hand/); assert.doesNotMatch(hand.region('left'), /up to/);
});
test('No run fits says what stands in the way and the step that helps', { skip }, async () => {
  const none = await open('sell?tab=runs', { ...told({ shipId: GLADIUS }) }); assert.equal(none.big, 'Your Gladius has no room for cargo Choose another ship, or rent one that carries cargo.'); assert.equal(none.main, 'Ships that carry cargo'); await none.press('Plan with a cargo space of my own'); assert.match(none.small, /What counts/); await none.key('Escape'); await none.press(none.main); assert.deepEqual(none.went, { screen: 'ships', work: 'hauling' });
  const poor = await open('sell?tab=runs', { settings: { budget: 0 } }); assert.match(poor.big, /^You need some money to trade A job pays before you spend anything\./); await poor.press('Jobs for you'); assert.deepEqual(poor.went, { screen: 'jobs', tab: 'can' });
  const page = await open('sell?tab=runs', G); const empty = (o) => ({ ...structuredClone(page.data.all), rows: [], best: null, near: null, here: null, with: { ...structuredClone(page.data.all.with), system: o.system ?? null } });
  const tunnel = await open('sell?tab=runs', { ...G, settings: { system: 'Stanton' }, answers: { runs: () => empty({ system: 'Stanton' }) } }); assert.match(tunnel.big, /^No run fits Nothing fits in Stanton\./); await tunnel.press('Look everywhere'); assert.deepEqual(tunnel.calls('setSettings'), [[{ system: '' }]]);
  const one = await open(['sell', { tab: 'runs', id: AGRI }], { ...G, answers: { runs: () => empty({}) } }); assert.match(one.big, /^No run fits Nobody sells Agricium for less than others pay\./); assert.equal(one.main, 'Any cargo'); const start = await open('sell?tab=runs&start=Levski', { ...G, answers: { runs: (o) => (o.start ? empty({}) : structuredClone(page.data.all)) } }); assert.match(start.big, /^No run fits Nothing that you can buy at Levski now sells for more elsewhere\./); await start.press(start.main); assert.match(start.big, /^306,000/);
});
test('a first ship gets a small run, and a word about jobs', { skip }, async () => {
  const page = await open('sell?tab=runs', { who: 'new', guided: true, ...told({ shipId: AURORA, scu: 3, budget: 10000 }) }); assert.match(page.big, /^4,383 aUEC profit 3 SCU of Nitrogen, from .+ to ARC-L4$/); assert.match(page.region('left'), /You pay 7,317 of 10,000/); assert.match(page.region('left'), /Small, but safe to learn with\. A job may pay more\. Jobs for you/);
});

// --- One run ---
const RUN = `sell?tab=runs&run=${encodeURIComponent(ELESPO)}`; const purse = (page) => page.part('Your money');
test('a changed amount changes cost, profit, boxes and the money after selling, and stops at the smallest limit', { skip }, async () => {
  const page = await open(RUN, G); assert.equal(page.big, '306,000 aUEC profit'); assert.match(purse(page), /214,500 now 10,500 after buying 520,500 after selling Both prices are 1 day old/); assert.match(page.region('cards'), /2 Buy 34 SCU for 204,000 34 of 89 in stock 3 Load 17 boxes by hand 2 SCU each, time not known 4 Fly to Ashland under 1 min 5 Unload and sell for 510,000 room for 761 Way back: 40 SCU of CK13-GID Seed Blend \+180,000/);
  const field = () => page.root.querySelector('[data-key="amount"]'); const put = async (v) => { field().focus(); field().value = v; field().dispatch('input'); field().dispatch('keydown', { key: 'Enter' }); await page.settled(); await new Promise((r) => setTimeout(r, 20)); await page.settled(); };
  await put('20'); assert.equal(page.big, '180,000 aUEC profit'); assert.match(purse(page), /94,500 after buying 394,500 after selling/); assert.match(page.region('cards'), /Buy 20 SCU for 120,000 20 of 89 in stock 3 Load 10 boxes by hand/); assert.doesNotMatch(page.region('left'), /is the limit/);
  await put('3'); assert.match(page.region('left'), /Boxes of 2 SCU, so 2 count/); assert.equal(page.big, '18,000 aUEC profit'); await put('20'); assert.doesNotMatch(page.region('left'), /Boxes of/); await put('900'); assert.equal(field().value, '34'); assert.equal(page.big, '306,000 aUEC profit'); assert.match(page.region('left'), /Your money is the limit/);
});
test('the limit is named', { skip }, async () => {
  const page = await open(RUN, G); const { most, step } = page.data.got; assert.deepEqual([most.limit, most.scu, step], ['money', 34, 2]); assert.match(page.region('left'), /Your money is the limit/); assert.ok(Math.floor(214500 / 6000) === 35, '35 SCU could be paid, boxes of 2 make 34');
  await page.press('How is this worked out?'); assert.match(page.text, /34 SCU x \(15,000 − 6,000\) = 306,000 aUEC, 150% on top of what you pay\. Your money is the limit: 34 SCU of the 46 that your ship can carry\. Quantum travel with the Odyssey drive that the Cutlass Black comes with: 108 million km to Chawla's Beach and 0\.4 million km to Ashland\. Take-off, landing, jumps and loading come on top of the minutes\./);
  const small = await open(`${RUN}&scu=12`, G); assert.equal(small.data.got.most.limit, 'space'); assert.match(small.region('left'), /Your cargo space is the limit/); assert.equal(small.big, '108,000 aUEC profit');
});
test('the smaller load stays under 80% of the money in whole boxes', { skip }, async () => {
  const page = await open(RUN, G); const { safe } = page.data.got; assert.deepEqual([safe.scu, safe.cost, safe.profit, safe.keeps], [28, 168000, 252000, 46500]); assert.ok(safe.cost <= 214500 * 0.8); assert.ok((safe.scu + 2) * 6000 > 214500 * 0.8); assert.match(page.part('How it goes'), /28 SCU would keep 46,500 safe, for 252,000 profit\. Take 28 SCU/);
  await page.press('Take 28 SCU'); assert.equal(page.big, '252,000 aUEC profit'); assert.equal(page.went.amount, 28); assert.doesNotMatch(page.text, /Take 28 SCU/); assert.match(page.part('How it goes'), /Cargo is not insured: lose the ship, and 168,000 is gone\./);
});
test('a run in hand stays the same when the game tells new money', { skip }, async () => {
  const first = await open(RUN, { ...G, settings: { strip: false } }); await first.press('Show it over the game'); assert.equal(first.main, 'Shown over the game'); assert.equal((await first.api.boot()).settings.strip, true); const hand = await first.api.followed(); assert.deepEqual([hand.kind, hand.id], ['run', ELESPO]);
  const page = await open(RUN); await page.press('Show it over the game'); assert.match(purse(page), /214,500 now 10,500 after buying 520,500 after selling/); await page.api.coachMoney(90000); await page.again();
  assert.equal(page.big, '306,000 aUEC profit'); assert.match(page.region('cards'), /Buy 34 SCU for 204,000/); assert.match(purse(page), /90,000 now 204,000 to buy it 114,000 more than you have/); assert.doesNotMatch(purse(page), /after selling|NaN|−/); assert.doesNotMatch(page.region('left'), /is the limit/);
  await page.press('Take 14 SCU'); assert.equal(page.big, '126,000 aUEC profit'); assert.match(purse(page), /90,000 now 6,000 after buying 216,000 after selling/); assert.deepEqual((await page.api.followed()).go.params.amount, 14); await page.api.coachMoney(500000); await page.again(); assert.equal(page.big, '126,000 aUEC profit'); assert.match(purse(page), /500,000 now 416,000 after buying/);
});
test('a run that no longer pays says so and shows no profit', { skip }, async () => {
  const page = await open(RUN, G); const got = structuredClone(page.data.got); const gone = (why, end, less = null) => ({ ...got, run: null, most: null, safe: null, gone: { why, offer: got[end], less } }); const at = (g, more = {}) => open(RUN, { ...G, answers: { run: () => g, ...more } });
  got.to.price = 5800; const low = await at(gone('price', 'to', 200)); assert.equal(low.big, 'This run no longer pays Ashland pays 5,800 now, 200 less than you pay.'); assert.equal(low.main, 'Show the best run now'); assert.doesNotMatch(low.text, /profit|306,000/); await low.press(low.main); assert.deepEqual(low.went, { screen: 'sell', tab: 'runs', side: 'any' });
  const out = await at(gone('empty', 'from')); assert.match(out.big, /^This run is not there any more Chawla's Beach was reported sold out .+ ago\./); assert.doesNotMatch(out.text, /profit|undefined|null/); assert.match((await at(gone('full', 'to'))).big, /Ashland was reported full .+ ago\./); assert.match((await at(gone('old', 'to'))).big, /The last report from Ashland is .+ old\./); assert.match((await at({ ...got, run: null, gone: { why: 'none', offer: null, less: null }, name: null, from: null, to: null })).big, /One of its two places is no longer in the data\./);
  for (const [why, end, says] of [['stock', 'from', "Chawla's Beach has less than one box left."], ['room', 'to', 'Ashland has no room for one box.'], ['boxes', 'to', 'Ashland only takes larger boxes.']]) assert.equal((await at(gone(why, end))).big, `This run is not there any more ${says}`, why);
  const odd = await open('sell?tab=runs&run=nonsense', G); assert.match(odd.big, /^This run is not there any more/); assert.doesNotMatch(odd.text, /undefined|null|NaN/);
  const stranger = await open('sell?tab=runs&run=nonsense', { who: 'new' }); assert.match(stranger.big, /^This run is not there any more/, 'nobody is asked for a ship and money for a run that is gone'); assert.doesNotMatch(stranger.text, /undefined|null|NaN/);
});
test('a run is ticked by hand to its end, the money goes with it, and Undo brings the last step back', { skip }, async () => {
  const page = await open(RUN); await page.press('Show it over the game'); assert.match(lit(page), /Fly to Chawla's Beach/); const five = () => page.root.querySelectorAll('.steps [role="checkbox"], .steps input[type="checkbox"], .steps .ring[aria-pressed], .steps [aria-checked]').length; assert.ok(five() >= 5, 'each number is its tick');
  const buy = page.data.steps.find((s) => s.kind === 'buy').n; await page.api.stepDone({ n: buy - 1 }); await page.again(); assert.match(lit(page), /Now ?Buy 34 SCU for 204,000/); await page.press('I bought it'); assert.equal(page.said, '34 SCU Elespo bought for 204,000.'); assert.match(purse(page), /10,500 now 520,500 after selling/, 'what was paid is gone, whatever the game says');
  await page.note.undo(); await page.settled(); assert.match(lit(page), /Buy 34 SCU/); assert.match(purse(page), /214,500 now/); await page.press('I bought it'); const sell = page.data.steps.find((s) => s.kind === 'sell').n; await page.api.stepDone({ n: sell - 1 }); await page.again(); await page.press('Sold'); assert.equal(page.said, '34 SCU Elespo sold for 510,000.');
  assert.equal(page.big, 'All sold for 510,000 aUEC, that is 306,000 profit'); assert.equal(page.main, 'Show the way back'); await page.note.undo(); await page.settled(); assert.match(lit(page), /Unload and sell for 510,000/); assert.notEqual((await page.api.followed())?.step, undefined); await page.press('Sold'); page.follows = false; await page.press('Show the way back'); assert.match(page.went.run, /:507:510$/);
});
test('Stop this way is in view as long as the way is followed, here and on page 9', { skip }, async () => {
  for (const form of FORMS) { const page = await open(RUN, { ...G, form }); assert.ok(!page.presses.includes('Stop this way')); await page.press('Show it over the game'); assert.equal(page.main, 'Shown over the game'); await page.press('Shown over the game'); assert.equal((await page.api.followed()).kind, 'run'); assert.ok(page.presses.includes('Stop this way'), form); await page.press('Stop this way'); assert.equal(page.said, 'This run is off your Home page.'); assert.equal(page.main, 'Show it over the game'); await page.note.undo(); await page.settled(); assert.equal(page.main, 'Shown over the game'); }
});
test('bought already, and the price fell: the best place for what lies in the hold', { skip }, async () => {
  const page = await open(RUN, G); await page.press('Show it over the game'); const buy = page.data.steps.find((s) => s.kind === 'buy').n; await page.api.stepDone({ n: buy }); const hand = await page.api.followed(); const got = structuredClone(page.data.got); got.to.price = 5000;
  const fell = await open(RUN, { ...G, answers: { followed: () => hand, run: () => ({ ...got, run: null, most: null, safe: null, gone: { why: 'price', offer: got.to, less: 1000 } }) } }); assert.match(fell.big, /^You have 34 SCU of Elespo Best place now: .+, for [\d,]+ aUEC$/); assert.match(fell.main, /^Show the way to /); assert.ok(fell.presses.includes('Stop this way')); await fell.press(fell.main); assert.equal(fell.went.screen, 'way'); assert.deepEqual(fell.went.stops[0].sell, [{ id: 'commodity|elespo', count: 34 }]);
  const less = structuredClone(page.data.got); less.run.scu = 20; less.to.demand = 20; const tight = await open(RUN, { ...G, answers: { followed: () => hand, run: () => less } }); assert.match(tight.big, /^You have 34 SCU of Elespo Best place now: /, 'never less than what was bought'); assert.match(tight.region('left'), /Ashland has room for 20 SCU now\./); less.to.demand = null; await tight.again(); assert.match(tight.big, /^You have 34 SCU/); assert.doesNotMatch(tight.text, /room for|no longer in the data/);
});

// --- Prices over time ---
const THERMAL = 'commodity|thermalfoam'; const MED = 'commodity|medical supplies';
test('sell-time: high, low or an ordinary day, always beside what the place usually pays', { skip }, async () => {
  const page = await open('sell?tab=time', G); assert.equal(page.big, 'High now 12,000 for 1 SCU at ARC-L4', 'without a thing it opens with the dearest cargo of the load'); assert.match(page.region('left'), /It usually pays ~10,600 there, so it may not last\. 21 hours old Show the way to ARC-L4/); await page.press('Show the way'); assert.equal(page.went.screen, 'way'); assert.equal(page.went.sell, AGRI); assert.match(page.went.place, /^ARC-L4/);
  const low = await open(['sell', { tab: 'time', id: THERMAL }], G); assert.equal(low.big, 'Low now 6,500 for 1 SCU at MIC-L4'); assert.match(low.region('left'), /It usually pays ~6,800 there, and no other place pays more now\./);
  const day = await open(['sell', { tab: 'time', id: MED }], G); assert.match(day.big, /^An ordinary day for Medical Supplies 5,500 for 1 SCU at HUR-L1(, close to| is the best price, and( close to)?) what it usually pays$/);
  const buy = await open(['sell', { tab: 'time', id: AGRI, side: 'buy' }], G); assert.match(buy.big, /8,978 for 1 SCU at HUR-L1/); assert.doesNotMatch(buy.big, /is the best price/, 'another place asks less, one jump away'); await buy.press('Show the way'); assert.equal(buy.went.buy, AGRI);
});
test('sell-time: a mark for each shop on the first day, and the line of one shop at a time said in words', { skip }, async () => {
  const page = await open('sell?tab=time', G); assert.match(page.region('left'), /Prices are kept from now on\. Come back tomorrow, then you see here what moved\./); assert.equal(page.data.it.lines.length, 27); assert.match(page.region('cards'), /ARC-L4 pays 12,000, reported 21 h ago\./); assert.match(page.region('cards'), /No new reports for 13 hours/);
  await page.press('Area 18'); assert.equal(page.went.shop, 'Area 18'); assert.match(page.region('cards'), /Area 18 pays 10,000, reported .+ ago\. It usually pays ~[\d,]+\./); await page.press('All 27 places'); assert.match(page.region('cards'), /27 places pay 7,200 to 12,000\. Usual is ~[\d,]+\./); await page.press('ARC-L4', { inside: page.root.querySelector('.r-cards') }); assert.equal(page.went.shop, undefined);
  await page.press('Buying'); assert.equal(page.went.side, 'buy'); assert.match(page.region('cards'), /asks/);
});
test('sell-time: what moved since yesterday, and what a shop did, up and down never by the color alone', { skip }, async () => {
  const first = await open('sell?tab=time', G); const it = structuredClone(first.data.it); const l = it.lines.find((x) => x.short === 'ARC-L4'); const at = first.now() - 20.5 * 3600000; l.change = { before: 14000, after: 12000, share: -1 / 7, at }; l.marks.unshift({ at: at - 5 * 86400000, until: at - 86400000, price: 14000 }); it.lines = [l, ...it.lines.filter((x) => x !== l)]; it.next = { of: 5, lower: 4, higher: 1 }; it.oldest = at - 9 * 86400000; it.kept = { since: at - 9 * 86400000, reports: 1900, same: 1600, moved: 300, ofTen: 8, fresh: { reports: 187, moved: 30 }, lost: false };
  const moved = [{ id: AGRI, name: 'Agricium', side: 'sell', placeId: l.placeId, place: l.place, short: 'ARC-L4', system: 'Stanton', before: 14000, after: 12000, share: -1 / 7, at, own: true, illegal: false }, { id: 'commodity|stims', name: 'Stims', side: 'buy', placeId: null, place: 'Baijini Point', short: 'Baijini Point', system: 'Stanton', before: 5100, after: 5700, share: 0.1176, at, own: false, illegal: false }];
  const answers = { moved: () => moved, priceDays: (id, o) => (o.side === 'sell' ? it : { ...it, lines: [] }) }; const page = await open('sell?tab=time', { ...G, answers }); assert.match(page.region('left'), /What moved since yesterday Agricium ARC-L4, 14,000 to 12,000 −14% 20 h Stims to buy at Baijini Point, 5,100 to 5,700 \+12% 20 h/);
  assert.match(page.region('cards'), /ARC-L4 fell from 14,000 to 12,000 yesterday\./); assert.match(page.region('left'), /Of 5 prices as high as this, 4 fell with the next report\./); assert.match(page.region('cards'), /7 days All/, 'no span longer than the ten days there are'); const marks = () => page.root.querySelectorAll('[data-key="days"] .mark, [data-key="days"] circle').length + page.root.querySelector('[data-key="days"]').textContent; const whole = marks(); await page.press('7 days'); assert.equal(page.went.days, '7'); assert.notEqual(marks(), whole, 'the press changes the chart'); await page.press('All'); assert.equal(marks(), whole); await page.press('7 days'); assert.match(page.region('cards'), /Look for a better place, not for a better day 8 of 10 new reports name the same price as before\./);
  await page.press('Stims'); assert.deepEqual(page.went, { screen: 'sell', tab: 'time', id: 'commodity|stims', side: 'buy', shop: 'Baijini Point' }); const calm = await open('sell?tab=time', { ...G, answers: { ...answers, moved: () => [], priceDays: (id, o) => ({ ...it, lines: o.side === 'sell' ? it.lines : [], kept: { ...it.kept, fresh: { reports: 41, moved: 0 } } }) } }); assert.match(calm.region('left'), /Nothing moved since yesterday\. All 41 new reports name the same price as before\./);
});
test('sell-time: one single report, nobody who buys it, and nothing to show', { skip }, async () => {
  const one = await open(['sell', { tab: 'time', id: HELMET }], G); assert.match(one.big, /^The best price for Novikov Helmet 1,053 each at Baijini Point/); assert.match(one.text, /Too few reports to say whether that is a good price\./); assert.match(one.region('cards'), /No price of Novikov Helmet is saved from another day yet\./); assert.equal(one.root.querySelector('.plot'), null);
  const none = await open(['sell', { tab: 'time', id: 'commodity|nothing of the kind' }], G); assert.equal(none.big, 'That is not in the list of prices Look up a cargo, then you see whether its price is high today.'); await none.press('Look up a cargo'); assert.equal(none.searched, '');
  const fresh = await open('sell?tab=time', { who: 'new' }); assert.match(fresh.big, /^Whose prices do you want to see\?/); const found = await fresh.find('agric'); assert.deepEqual(found[0].address, ['sell', { tab: 'time', id: AGRI }]);
  const lost = await open('sell?tab=time', { ...G, answers: { priceDays: async (id, o) => { const a = structuredClone(one.data.it); return { ...a, id, name: 'Agricium', lines: o.side === 'sell' ? a.lines : [], kept: { ...a.kept, lost: true } }; } } }); assert.match(lost.text, /The old prices could not be read, so this page starts anew today\./);
});

// --- Where I left things ---
const option = (page) => ({ inside: [...page.root.querySelectorAll('.found')].find((x) => x.matches(':popover-open')) });
const row = (page, words) => page.rows().find((r) => r.includes(words));
test('a card for each place, the one where you are stands first and is lit, then your ship, then the nearest', { skip }, async () => {
  const page = await open('sell?tab=left', G); assert.equal(page.big, '2 P4-AR Rifles lie here in Area 18'); assert.equal(page.main, 'I took them'); assert.match(page.region('left'), /You wrote them down 7 h ago/); assert.match(page.region('cards'), /^Area 18 You are here .*My Cutlass Black Goes where you go .*Lorville 2 min away .*New Babbage 5 min away /); assert.equal(page.region('cards').match(/You are here/g).length, 1);
  await page.press('Lorville'); assert.deepEqual(page.went, { screen: 'places', tab: 'place', id: 'id_city:3' }); const ship = await open('sell?tab=left', G); await ship.press('My Cutlass Black'); assert.equal(ship.went.screen, 'myship');
  const off = await open('sell?tab=left'); assert.equal(off.big, '5 things lie in 4 places'); assert.equal(off.main, 'Write something down'); assert.doesNotMatch(off.text, /You are here| min /);
  const at = await open('sell?tab=left&at=New%20Babbage', G); assert.match(at.region('cards'), /^New Babbage/); const found = await at.find('helmet'); assert.deepEqual(found.map((r) => [r.name, r.line, r.address[1].at]), [['Novikov Helmet', 'in New Babbage', 'New Babbage']]); assert.equal((await at.find('area 18')).length, 1); assert.equal((await at.find('nothing')).length, 0);
});
test('Taken and 0 both take the row off, and Undo brings both back', { skip }, async () => {
  const page = await open('sell?tab=left', G); const names = async () => (await page.api.stash()).map((s) => `${s.what} ${s.amount} ${s.place} ${s.entryId} ${s.id} ${s.at}`).sort(); const all = await names(); await page.press('I took them'); assert.equal(page.said, '2 P4-AR Rifles are off the list.'); assert.equal(page.big, '4 things lie in 3 places'); assert.doesNotMatch(page.region('cards'), /Area 18/); await page.note.undo(); await page.settled(); assert.deepEqual(await names(), all); assert.match(page.region('cards'), /^Area 18 You are here/);
  const agri = page.data.left.find((s) => s.entryId === AGRI); const put = async (v) => { const field = page.root.querySelector(`[data-key="left ${agri.id}"]`); field.focus(); field.value = v; field.dispatch('input'); field.dispatch('keydown', { key: 'Enter' }); await page.settled(); await new Promise((r) => setTimeout(r, 20)); await page.settled(); };
  await put('5'); assert.equal((await page.api.stash()).find((s) => s.id === agri.id).amount, 5); await put('0'); assert.equal(page.said, '5 SCU Agricium is off the list.'); assert.equal(row(page, 'Agricium'), undefined); assert.doesNotMatch(page.region('cards'), /Lorville/); await page.note.undo(); await page.settled(); assert.match(row(page, 'Agricium'), /60,000 at ARC-L4/);
  await page.press('Taken', { nth: 2 }); assert.match(page.said, /^8 Spare med pens are off the list\.$/); await page.note.undo(); await page.settled(); assert.ok(row(page, 'Spare med pens'));
});
test('every price on this page has its age', { skip }, async () => {
  for (const o of [G, {}, { ...G, lists: 'down' }]) { const page = await open('sell?tab=left', o); const priced = [...page.root.querySelectorAll('.row')].filter((r) => /[\d,]+ at /.test(r.textContent)); assert.equal(priced.length, 4); for (const r of priced) assert.ok(r.querySelector('.age'), r.textContent); }
  const page = await open('sell?tab=left', { ...G, lists: 'lost' }); assert.ok(!page.waits, 'the list stands there without the prices too'); assert.equal(page.big, '2 P4-AR Rifles lie here in Area 18'); assert.doesNotMatch(page.region('cards'), / at |Sell it/);
});
test('own words stay possible', { skip }, async () => {
  const page = await open('sell?tab=left', G); await page.press('Write down where I leave something'); assert.equal(document.activeElement.dataset.key, 'left what'); assert.equal(page.root.querySelector('[data-key="left where"]').value, 'Area 18', 'filled with where one is'); await page.press('Write it down'); assert.match(page.region('left'), /What is it\? Put in a name first\./); assert.equal(document.activeElement.dataset.key, 'left what');
  await page.type('What', 'Blue box behind the bed', { enter: false }); await page.press('Blue box behind the bed'); assert.equal(document.activeElement.dataset.key, 'left many'); await page.type('How many', 2, { enter: false }); await page.press('Write it down'); assert.equal(page.said, '2 Blue box behind the bed in Area 18. Written down.'); assert.equal(document.activeElement.dataset.key, 'write'); assert.equal(page.big, '2 things lie here in Area 18'); const own = (await page.api.stash())[0]; assert.deepEqual([own.what, own.place, own.amount, own.entryId], ['Blue box behind the bed', 'Area 18', 2, null]); assert.ok(row(page, 'Blue box behind the bed')); await page.note.undo(); await page.settled(); assert.equal(row(page, 'Blue box'), undefined);
  await page.press('Write down where I leave something'); await page.type('What', 'agric', { enter: false }); await page.press('Agricium', option(page)); assert.match(page.region('left'), /How much/); await page.type('Where', 'levski', { enter: false }); await page.press('Levski', option(page)); await page.type('How much', 7, { enter: false }); await page.press('Write it down'); assert.equal(page.said, '7 SCU Agricium in Levski. Written down.'); assert.deepEqual((({ entryId, amount, placeId }) => [entryId, amount, placeId])((await page.api.stash())[0]), [AGRI, 7, 'id_city:2']); assert.match(page.region('cards'), /Levski 9 min and one jump away/);
  await page.press('Write down where I leave something'); await page.type('What', 'Old boots', { enter: false }); await page.press('Write it down'); assert.equal(page.said, '1 Old boots in Area 18. Written down.', 'typed, and not picked from the list'); await page.note.undo(); await page.settled();
  await page.press('Write down where I leave something'); await page.press('Never mind'); assert.equal(document.activeElement.dataset.key, 'write'); assert.ok(!page.presses.includes('Write it down'));
});
test('Sell it puts the amount on the list once', { skip }, async () => {
  const page = await open('sell?tab=left', G); await page.press('Sell it', { inside: [...page.root.querySelectorAll('.row')].find((r) => r.textContent.includes('Agricium')) }); assert.deepEqual(page.went, { screen: 'sell', tab: 'have' }); const { selling } = (await page.api.boot()).settings; assert.equal(selling.match(/agricium/g).length, 1); assert.match(selling, /agricium:12\b/, 'they lay on the list already');
  const two = await open('sell?tab=left', G); await two.press('Sell it'); assert.match((await two.api.boot()).settings.selling, new RegExp(`${RIFLE}:2`));
});
test('sell-left: the empty list has one button, and it opens the form', { skip }, async () => {
  const page = await open('sell?tab=left', { who: 'new' }); assert.equal(page.big, 'Nothing is written down yet'); assert.equal(page.main, 'Write something down'); assert.match(page.region('left'), /Every city, station and ship has its own store\. Write down what you put away, and you find it again\./); await page.press('Write something down'); assert.equal(page.main, null); await page.type('What', 'Helmet', { enter: false }); await page.press('Helmet', option(page)); await page.type('Where', 'New Bab', { enter: false }); await page.press('New Babbage', option(page)); await page.press('Write it down'); assert.match(page.big, /^1 thing lies in New Babbage$/);
});

// --- All six ---
const SIX = ['sell?tab=have', ['way', { ...ARC, sell: { id: AGRI, count: 12 } }], 'sell?tab=runs', 'sell?tab=runs&side=any', RUN, 'sell?tab=time', 'sell?tab=left'];
/** The notes know the place of some hours ago, the game is off. */
const were = async (hours) => ({ settings: { at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'game', seen: (await open('sell?tab=left')).now() - hours * 3600000 - 60000 } } });
test('sell-run: with the game off every page says from where its minutes count, and nobody is "here"', { skip }, async () => {
  const off = await were(10); const LINE = /Counted from Area 18, where you were 10 h ago\. Somewhere else\?/;
  for (const go of ['sell?tab=have', 'sell?tab=runs', RUN, 'way?place=ARC-L4%20Faint%20Glen%20Station&system=Stanton', 'way?place=Area%2018&system=Stanton', 'sell?tab=left']) {
    const page = await open(go, off); assert.match(page.text, LINE, go); assert.doesNotMatch(page.text, /\bhere in\b|you are here|You are (?:here|in|at) |From here/i, go); await page.press('Somewhere else?'); assert.deepEqual(page.asks, ['place'], go);
    assert.doesNotMatch((await open(go, G)).text, /Counted from/, `${go}, connected`);
  }
  const have = await open('sell?tab=have', off); assert.match(have.text, /Area 18 where you were, Agricium only/); const runs = await open('sell?tab=runs', off); assert.match(runs.region('left'), /^13,708 From Area 18/); assert.match(runs.text, /Other cargo from Area 18/); assert.match((await open('sell?tab=left', off)).big, /^2 P4-AR Rifles lie in Area 18/);
});
test('sell-run: what was looked at lately is one press away on the empty list, and the prices over time begin with it', { skip }, async () => {
  const { looked } = await import('../src/ui/frame/nav.mjs'); looked({ id: 'commodity|gold', kind: 'commodity', name: 'Gold', go: ['sell', { tab: 'worth', id: 'commodity|gold' }] }); looked({ id: 'x', kind: 'ship', name: 'Vulture', go: ['ships', {}] }); looked({ id: RIFLE, kind: 'item', name: 'P4-AR Rifle', go: ['sell', { tab: 'worth', id: RIFLE }] });
  const page = await open('sell?tab=have', { ...G, settings: { selling: '' } }); assert.match(page.part('You looked at lately'), /P4-AR Rifle Gold$/, 'no ship: nobody buys one'); await page.press('Add P4-AR Rifle'); assert.equal(page.rows('load').length, 1); assert.match(page.big, /aUEC at /); assert.match((await page.api.boot()).settings.selling, new RegExp(RIFLE));
  assert.equal((await open('sell?tab=time', { ...G, settings: { selling: '' } })).data.it.name, 'Gold'); assert.equal((await open('sell?tab=time', G)).data.it.name, 'Agricium', 'the load goes before it');
});
test('sell-run: the way back says the name of the page one came from, and the names can be copied', { skip }, async () => {
  const page = await open('sell?tab=have', G); page.follows = true; await page.press('Show the way to Lorville'); assert.ok(page.presses.includes('Sell what I have'), page.presses.join()); await page.press('Sell what I have'); assert.match(page.big, /^377,184/);
  const way = await open('way?place=ARC-L4%20Faint%20Glen%20Station&system=Stanton', { ...G, answers: { copy: () => true } }); await way.press('Copy the name'); assert.equal(way.said, 'Copied: ARC-L4 Faint Glen Station');
  const run = await open(RUN, { ...G, answers: { copy: () => true } }); await run.press('More'); await run.press('Copy the names'); assert.equal(run.said, "Copied: Elespo, Chawla's Beach, Ashland");
});
test('sell-run: a start outside the star system one stays in counts no more, and the minutes say which drive they count with', { skip }, async () => {
  const page = await open('sell?tab=runs&start=Levski', G); assert.match(page.big, /from Levski in Nyx to ARC-L4$/); assert.match(page.region('left'), /From Levski/); await page.press('About trade runs'); assert.match(page.small, /The minutes are quantum travel with the Odyssey drive that the Cutlass Black comes with\./);
  const stays = await open('sell?tab=runs&start=Levski', { ...G, settings: { system: 'Stanton' } }); assert.match(stays.big, /^13,708 aUEC profit 46 SCU of Processed Food, from Area 18/); assert.doesNotMatch(stays.text, /Levski/);
  const have = await open('sell?tab=have', G); await have.press('About how this is worked out'); assert.match(have.small, /Flights are quantum travel with the Odyssey drive that the Cutlass Black comes with\./);
});
test('sell-run: buying and selling unfold with the counter where the reports name one', { skip }, async () => {
  const page = await open('sell?tab=runs&run=commodity%7Cprocessed%20food%3A12%3A1', G); const steps = () => page.root.querySelector('.steps').textContent; await page.press('Buy 46 SCU for 55,292'); assert.match(steps(), /At the counter TDD\.\s*Walk out through customs to the tram/); await page.press('Unload and sell for 69,000'); assert.match(steps(), /At the counter Admin office\.\s*Take the elevator out of the hangar/); assert.match(page.text, /The station loads it ~3 min, for ~1,215 aUEC/); const outpost = await open(RUN, G); await outpost.press('Buy 34 SCU for 204,000'); assert.match(outpost.root.querySelector('.steps').textContent, /Press F at the trade kiosk/); assert.doesNotMatch(outpost.root.querySelector('.steps').textContent, /At the counter/);
});
test('sell-run: whole boxes, each note its own step, and the sums say which prices they count with', { skip }, async () => {
  const page = await open(RUN, G); await page.press('Show it over the game'); await page.press('Done'); const first = page.note; await page.press('Done'); const done = async () => (await page.api.followed()).steps.filter((s) => s.done).length; assert.equal(await done(), 2); await first.undo(); await page.settled(); assert.equal(await done(), 0);
  while (!(await page.api.followed()).steps.some((s) => s.done && s.kind === 'buy')) await page.press((await page.api.followed()).steps.find((s) => !s.done).kind === 'buy' ? 'I bought it' : 'Done'); assert.match(page.text, /The sums count with the reported prices, whatever you really paid\./); assert.doesNotMatch((await page.api.followed()).title ?? '', /undefined/);
});
test('sell-run: from here one gets to all kinds, the doubts are one sentence, and money that cannot be is refused', { skip }, async () => {
  const page = await open('sell?tab=runs', G); assert.match(page.region('right') + page.region('cards'), /\+36,000 back/); await page.press('All 66 kinds'); assert.equal(page.went.all, true); assert.equal(page.went.side, 'any');
  const narrow = await open('sell?tab=runs&side=any', { ...G, form: 'narrow' }); assert.match(narrow.text, /\d things? to think about/); const odd = await open('sell?tab=runs&money=99999999999999&scu=-4', G); assert.equal(odd.big, (await open('sell?tab=runs', G)).big);
});
test('sell-time: another star system is named where one buys, and the search is one press away', { skip }, async () => {
  const page = await open(['sell', { tab: 'time', id: AGRI, side: 'buy' }], G); assert.match(page.region('cards'), /HUR-L1 Endgame in Pyro Levski in Nyx/); await page.press('Agricium'); assert.match(page.small, /Another thing$/);
});
test('sell-run: under 250 words with the frame, every price with its age, and never 0 or null for what is not known', { skip }, async () => {
  const wrong = []; for (const player of [...PLAYERS, await were(10)]) for (const go of SIX) { const page = await open(go, player); if (page.waits) continue; for (const form of FORMS) { await page.turn(form); const at = `${JSON.stringify(go).slice(0, 60)} ${form} ${JSON.stringify(player)}`; if (page.count >= 215 /* 200, and the best job that goes the same way */ || page.count + 33 >= 250) wrong.push(`${at}: ${page.count} words`); for (const r of bare(page)) wrong.push(`${at}: no age: ${r}`); const [odd] = /\b(undefined|null|NaN|Infinity)\b|could not be drawn|There is nothing/.exec(page.text) ?? []; if (odd) wrong.push(`${at}: ${odd}`); if (page.root.querySelectorAll('h1').length !== 1) wrong.push(`${at}: not one large line`); } }
  assert.deepEqual(wrong, []);
});
test('no page of Sell and trade has a search field of its own', { skip }, async () => {
  for (const go of SIX) { const page = await open(go, G); assert.deepEqual([...page.root.querySelectorAll('input')].filter((i) => i.type === 'search' || /search/i.test(`${i.placeholder} ${i.getAttribute('aria-label')}`)).map((i) => i.placeholder), []); if (go !== SIX[0]) assert.equal(page.root.querySelectorAll('[role="combobox"]').length, 0, `${go}`); }
});
test('sell-run: every page works with the keyboard alone', { skip }, async () => {
  for (const go of SIX) { const page = await open(go, G); const all = [...page.root.querySelectorAll('a[href], button, input, summary, [tabindex="0"]')].filter((e) => e.checkVisibility()); for (const e of all) assert.ok((e.getAttribute('aria-label') ?? '').trim() || e.textContent.trim() || e.labels?.length || e.getAttribute('placeholder'), `${go}: something without a name: ${e.localName}.${e.className}`); page.reach(page.main); const was = JSON.stringify(page.went); const calls = page.asked.length; await page.key('Enter'); assert.ok(JSON.stringify(page.went) !== was || page.asked.length > calls, `${go}: Enter on the main button does something`); }
});

// --- What the last round changed ---
test('sell-time: raw ore that brings more refined says so, and leads to the sum', { skip }, async () => {
  const raw = await open(['sell', { tab: 'time', id: 'commodity|quantainium raw' }], G); assert.match(raw.region('left'), /Refine it first, that brings more/); await raw.press('Refine it first, that brings more'); assert.deepEqual({ tab: raw.went.tab, id: raw.went.id }, { tab: 'worth', id: 'commodity|quantainium raw' });
  const other = await open(['sell', { tab: 'time', id: AGRI }], G); assert.doesNotMatch(other.text, /Refine it first/);
});
test('sell-have: the list counts the minutes without the place where the cargo is fetched, and says that', { skip }, async () => {
  const page = await open('sell?tab=have', G); assert.match(page.text, /Minutes straight there, without Lorville/);
  const none = await open('sell?tab=have', { ...G, answers: { stash: () => [] } }); assert.doesNotMatch(none.text, /Minutes straight there/);
  const off = await open('sell?tab=have'); assert.doesNotMatch(off.text, /Minutes straight there/, 'without a place there are no minutes to speak of');
});
test('the way: a job that is gone is said once, and the large line stays the first step', { skip }, async () => {
  const page = await open(['way', { stops: [{ ...CRU, sell: { id: AGRI, count: 12 }, job: 'nothing' }] }], G); assert.equal(page.text.match(/This job is not in the list any more\./g)?.length, 1); assert.equal(page.big, 'Fetch 12 SCU Agricium in Lorville');
});
test('a page counts from the last place the lists know when the game names another', { skip }, async () => {
  const { grounded } = await import('../src/ui/pages/shared-sell-run.mjs'); const view = { me: { live: true, money: 5, place: { short: 'Hidden Den' } }, form: 'tall' }; const seen = grounded(view, { short: 'Area 18' });
  assert.equal(seen.me.live, false); assert.equal(seen.me.place.short, 'Area 18'); assert.equal(seen.me.money, 5); assert.equal(seen.form, 'tall'); assert.equal(view.me.live, true, 'the page itself stays'); assert.equal(grounded(view, null), view);
});

// --- What the last look of 25 December found ---
test('a run from another place says how long the run itself takes, not the way from the player', { skip }, async () => {
  const page = await open('sell?tab=runs&start=Levski', G); const rows = page.data.near.rows.filter((r) => r.flight.jumps && r.to.flight); assert.ok(rows.length); const r = rows.find((x) => page.text.includes(`${x.name} to ${x.to.short}`)) ?? rows[0];
  assert.match(page.text, /to HUR-L1, \d+ min, one jump/); assert.doesNotMatch(page.text, /to HUR-L1, \d+ min (?!, one jump)[^,]/, r.name);
});
test('the money after selling has the loading taken off, and the answer names load and way', { skip }, async () => {
  const page = await open('sell?tab=runs&run=commodity|processed food:12:1', G); const { run } = page.data.got; assert.ok(run.loading.fee > 0); assert.match(purse(page), /~227,000 after selling/); assert.match(page.region('left'), /46 SCU of Processed Food, from Area 18 to ARC-L1/); assert.match(page.region('left'), /I buy .*SCU/);
  assert.match(page.part('How it goes'), /^How it goes Cargo is not insured: lose the ship, and 55,292 is gone\./); const order = page.text; assert.ok(order.indexOf('Show it over the game') < order.indexOf('I buy'));
});
test('sell-time: the chart stands in a card, says the same usual price as the sentence, and the best places stand beside each other', { skip }, async () => {
  const page = await open('sell?tab=time', G); assert.match(page.part('Agricium, the last'), /usual 10,600/); assert.match(page.region('left'), /~10,600/); const rows = [...page.root.querySelectorAll('[data-key="now"] tbody tr')]; assert.equal(rows.length, 5); assert.match(rows[0].textContent, /^ARC-L4.*12,000/); assert.match(page.part('What the best places pay now'), /All 27 places$/);
});
test('Add something puts the cursor into the field, and Escape gives the keyboard back to it', { skip }, async () => {
  const wait = () => new Promise((r) => setTimeout(r, 20)); const page = await open('sell?tab=have', { game: 'playing' }); await page.press('Add something'); await wait(); assert.equal(document.activeElement.localName, 'input'); assert.equal(document.activeElement.closest('[data-key="add"]') != null || document.activeElement.dataset.key === 'add', true);
  await page.key('Escape'); await wait(); await page.settled(); assert.ok(page.presses.includes('Add something')); assert.match(document.activeElement.textContent, /Add something/);
});
test('nobody has more than 100,000 of a thing: the fields say so, and an address with more is cut', { skip }, async () => {
  const page = await open('sell?tab=have', { game: 'playing' }); const field = page.root.querySelector(`[data-key="have ${AGRI}"]`); field.focus(); field.value = '999999999999'; field.dispatch('input'); field.dispatch('keydown', { key: 'Enter' }); await new Promise((r) => setTimeout(r, 20)); await page.settled(); assert.match(page.text, /At most 100,000/); assert.equal(page.data.held.find((x) => x.id === AGRI).scu, 100000);
  const far = await open(`sell?tab=have&have=${encodeURIComponent(`${AGRI}:999999999999`)}`, { game: 'playing' }); assert.equal(far.data.held.find((x) => x.id === AGRI).scu, 100000);
});
test('a load that needs many trips says so, and a ship with room for all of it stands beside it', { skip }, async () => {
  const [ship] = await (await open('sell?tab=have', G)).api.search('Aurora Mk II', { limit: 1 }); const page = await open('sell?tab=have', { settings: { selling: 'commodity|gold:20,commodity|stims:6', shipId: ship.id } }); assert.match(page.big, / aUEC in 13 trips/); assert.doesNotMatch(page.big, /stops/); assert.match(page.region('left'), /has room for all 26 SCU at once\. Show it/); await page.press('Show it'); assert.equal(page.went.screen, 'ships'); assert.equal(page.went.id, page.data.larger.id);
});
test('each button and field of what lies somewhere says for the ear which thing and where', { skip }, async () => {
  const page = await open('sell?tab=left', G); const ears = [...page.root.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')); assert.ok(ears.includes('Taken, Agricium in Lorville'), ears.join(' | ')); assert.equal(new Set(ears.filter((x) => /^Taken/.test(x))).size, ears.filter((x) => /^Taken/.test(x)).length); assert.ok(ears.some((x) => /Agricium in Lorville$/.test(x) && !/^Taken/.test(x))); assert.match(page.ear, /Sell it , Agricium in Lorville|Sell it, Agricium in Lorville/);
});
test('the minutes of a way with several flights say that they are the sum', { skip }, async () => {
  const from = await open('sell?tab=have', { game: 'playing' }); await from.press('Show the way'); const { screen, ...go } = from.went; const page = await open([screen, go], { game: 'playing' }); assert.match(page.region('left'), /^13 min of quantum travel in all and one jump/);
  const { stops } = page.data.way; assert.deepEqual(stops.map((s) => [Math.round(s.flight.seconds / 60), s.flight.jumps]), [[2, 0], [3, 0], [8, 1]], 'the last flight counts, too'); assert.match(page.region('cards'), /Fly on to Starlight Service.* 8 min, one jump/);
  const { module, view, data } = page; const lay = (await import('../src/ui/frame/page.mjs')).lay; const said = (flight) => words(lay(module.draw(view, { ...data, way: { ...data.way, stops: stops.map((s, i) => (i < 2 ? s : { ...s, flight })) } })).querySelector('.r-left'));
  assert.match(said({ seconds: null, minutes: null, jumps: 1 }), /^5 min of quantum travel to \S+/, 'nobody knows the last one: then no sum'); assert.doesNotMatch(said(null), /in all|NaN/);
});
test('the mark on the map where something is fetched says for the ear what to do there', { skip }, async () => {
  const page = await open('sell?tab=have', G); const ears = [...page.root.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')); assert.ok(page.data.fetch, 'something lies on the way'); const { wayMap } = await import('../src/ui/pages/shared-sell-run.mjs');
  const { map, all, fetch, plan } = page.data; assert.equal(fetch.at.fetches, 'Agricium'); assert.ok(map.points.some((p) => p.id === fetch.at.placeId)); assert.ok(wayMap(map, { from: all.from, via: fetch.at, to: plan.stops[0], about: 'x' })); assert.ok(!ears.includes('Lorville'), ears.join(' | '));
});
test('the card beside the answer is named after what stands in it, the place of the answer among them', { skip }, async () => {
  const page = await open('sell?tab=time', G); assert.match(page.text, /What the best places pay now/); assert.doesNotMatch(page.text, /What the others/); assert.equal(page.data.now[0].placeId, page.data.it.best?.placeId ?? page.data.it.lines[0].placeId);
});
test('a run whose shop had less: the page says so, the amount can be put right, and an empty shop is left out', { skip }, async () => {
  const id = 'commodity|processed food'; const run = `${id}:12:1`; const page = await open(['sell', { tab: 'runs', run }], G); const { plan: none, got } = page.data; assert.equal(none, null); const all = got.run.scu; await page.press('Show it over the game');
  while (!(await page.api.followed()).steps.some((s) => s.done && s.kind === 'buy')) await page.press((await page.api.followed()).steps.find((s) => !s.done).kind === 'buy' ? 'I bought it' : 'Done');
  const hand = structuredClone(await page.api.followed()); const step = got.step; const less = { ...hand, plan: all, go: { ...hand.go, params: { ...hand.go.params, amount: step } }, steps: hand.steps.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l, amount: step, sum: step * l.price })) })) };
  const some = await open(['sell', { tab: 'runs', run }], { ...G, answers: { followed: () => less } }); assert.match(some.region('left'), new RegExp(`You bought about ${step} of ${all} SCU, going by what you paid\\.`)); await some.type('How much Processed Food', step * 2); assert.deepEqual(some.calls('follow').at(-1).at(-1).amounts, { [id]: step * 2 });
  const shop = await open(['sell', { tab: 'runs', run }], G); await shop.press('Show it over the game'); while ((await shop.api.followed()).step.kind !== 'buy') await shop.press('Done');
  await shop.press('They have none'); assert.match(shop.said, /is left out of your runs for two hours\.$/); assert.match(shop.text, /You found nothing left at/); assert.doesNotMatch(shop.text, /undefined|null|NaN/); assert.equal(shop.main, 'Show the best run now'); await shop.note.undo(); await shop.settled(); assert.doesNotMatch(shop.text, /You found nothing left/);
});
