'use strict';
// The six pages about gear in the new window: what to take along, weapons, armor, medicine and food, tools, one thing. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const n = (x) => Math.round(x).toLocaleString('en-US');
const IDS = { suit: 'TCS-4 Undersuit', helmet: 'Horizon Helmet' };
/** What the service calls an entry of a packing list: kitThing(page, 'kit-hauling', 'MedPen'). */
const kitThing = async (api, kit, name) => (await api.packing(kit)).things.find((x) => x.name.includes(name));
/** The main button leads to the list of just the things to buy, each with "I bought it", also when the shop is where one stands. */
const boughtOn = async (page, ...names) => { const { buy } = page.went; const way = await open([page.went.screen, page.went], { game: 'playing' }); for (const name of names) assert.ok(way.text.includes(name), `${name} in ${way.text}`); for (const x of [buy].flat()) assert.ok(typeof x === 'string' || (x.id && x.count >= 1), JSON.stringify(x)); assert.match(way.text, /I bought/); };
const untick = async (api) => { for (const name of Object.values(IDS)) await api.setHave((await kitThing(api, 'kit-hauling', name)).entryId, false); };

// --- Gear: what to take along ---
test('the running job decides what to pack', { skip }, async () => {
  const hauling = await open('gear', { game: 'playing' });
  assert.equal(hauling.big, 'For your hauling job Pack these 5 things for 2,287 aUEC all at Cubby Blast, here in Area 18'); assert.equal(hauling.main, 'Show the shop');
  const none = await open('gear', { who: 'new' }); assert.match(none.big, /^Your first hours on foot Pack these 5 things for 2,442 aUEC all at the Refinery Shop, Pyro Gateway \(Stanton\)$/); assert.match(none.region('left'), /Where are you\?/); assert.equal(none.main, 'Show the way');
});
test('the sum is the sum of the rows without a tick', { skip }, async () => {
  const sum = (page) => page.data.list.things.filter((x) => !x.ticked && x.is === 'here').reduce((s, x) => s + x.price * x.count, 0);
  const page = await open('gear', { game: 'playing' }); assert.equal(sum(page), 2287); assert.match(page.big, /2,287/);
  const pen = page.data.list.things.find((x) => x.name.startsWith('MedPen')); const more = await open('gear', { game: 'playing', before: (api) => api.setHave(pen.entryId, true) });
  assert.match(more.big, /these 4 things for 2,005 aUEC/); assert.equal(sum(more), 2005);
  const bare = await open('gear', { game: 'playing', before: untick }); assert.match(bare.big, /these 7 things for 4,807 aUEC/); assert.equal(sum(bare), 4807); assert.ok(bare.rows().some((r) => /TCS-4 Undersuit Outposts load outdoors 851/.test(r)));
});
test('what a new character has is not bought again', { skip }, async () => {
  const page = await open('gear?trips=open', { who: 'new', before: (api) => api.setHere?.('Area 18') });
  for (const l of page.data.all) for (const x of l.things) if (Object.values(IDS).includes(x.name)) assert.equal(x.ticked, true, `${x.name} in ${l.name}`);
  const first = await open('gear?trip=kit-first-hours', { game: 'playing' }); assert.match(first.big, /2,576/); assert.match(first.rows('mine').join(), /TCS-4 Undersuit Yours from the start, look in your room/);
  await first.press('I have it: TCS-4 Undersuit'); assert.deepEqual(first.calls('setHave').at(-1).slice(1), [false]); await first.news('book'); assert.match(first.big, /6 things for 3,427/); await first.again(); assert.match(first.big, /6 things for 3,427/);
});
test('all things of the answer are in the named place', { skip }, async () => {
  for (const id of ['kit-hauling', 'kit-bunkers', 'kit-worm']) {
    const page = await open(`gear?trip=${id}`, { game: 'playing' }); const { top, things } = page.data.list; const { rows } = await page.api.places({ q: top.short });
    const place = await page.api.place(rows.find((r) => r.id === top.placeId)?.id ?? top.placeId); assert.ok(place, top.placeId);
    for (const x of things.filter((t) => t.is === 'here')) { assert.ok(top.shops.some((s) => s.shop === x.shop), `${x.name} at ${x.shop}`); const more = await page.api.offers(x.id, { side: 'buy' }); assert.ok(more.rows.some((o) => o.placeId === top.placeId && o.shop === x.shop), `${x.name} is sold at ${x.shop}`); }
  }
});
test('the words behind the shop say the rule the service counts by', { skip }, async () => {
  const { R } = require('../src/data/worth.js'); const page = await open('gear', { game: 'playing' }); await page.press('About how this shop was picked');
  assert.ok(page.small.includes(`plus ${n(R.LEAVE)} aUEC if you have to leave, ${n(R.MINUTE)} for each minute of flight, ${n(R.TUNNEL)} for each jump to another star system and ${n(R.AGE)} for each day the report is old`), page.small);
});
test('what is missing is named, never left out', { skip }, async () => {
  const page = await open('gear?trip=kit-worm', { game: 'playing' }); assert.match(page.big, /9 things for 63,365 aUEC 6 at the shop "Armor" and 3 at Cargo Center Supplies, Pyro Gateway \(Stanton\), 2 min away/);
  assert.deepEqual(page.rows('not there'), ['FS-9 LMG Guns, Orbituary, 7 min and one jump away 7,029 20 h']); assert.match(page.region('cards'), /56 days old/);
});
test('another color counts as the same thing', { skip }, async () => {
  const page = await open('gear?trip=kit-bunkers', { game: 'playing' }); assert.match(page.big, /these 11 things for 18,787 aUEC 10 at Cubby Blast and 1 at CenterMass, both here in Area 18/); assert.equal(page.data.list.top.n, page.data.list.of);
  const other = page.data.list.things.filter((x) => x.color); assert.ok(other.length >= 4); for (const x of other) assert.ok(page.rows().some((r) => r.includes(`${x.plain}, in ${x.color}`)), x.name);
  assert.match(page.region('cards'), /At Cubby Blast .* At CenterMass/);
});
test('one dear extra does not blow up the sum', { skip }, async () => {
  const page = await open('gear?trip=kit-rescue', { game: 'playing' }); assert.match(page.big, /14 things for 20,542/); assert.match(page.rows('apart').join(), /Pancea MedGel Canister nice to have, Empire Hospital Pharmacy, here 100,000/);
  const bounty = await open('gear?trip=kit-bounties', { game: 'playing' }); const rifle = (p) => p.data.list.things.find((x) => /P4-AR Rifle/.test(x.name)); assert.equal(rifle(bounty).is, 'here'); assert.equal(rifle(bounty).price, 4757);
  const bare = await open('gear?trip=kit-bounties', { game: 'playing', before: untick }); assert.equal(rifle(bare).is, 'here');
});
test('another thing in the place of one', { skip }, async () => {
  const page = await open('gear', { game: 'playing' }); await page.press('Take something else instead of the TruHold Tractor Beam Attachment'); assert.match(page.small, /MaxLift Tractor Beam Dumper's Depot, here 19,175 5 days/);
  await page.press('MaxLift Tractor Beam'); await page.news('book'); assert.match(page.big, /5 things for 21,012 aUEC/); assert.ok(!page.rows('pack 0').some((r) => r.includes('TruHold'))); assert.equal(page.said, 'MaxLift Tractor Beam is on the list.');
  await page.note.undo(); await page.news('book'); assert.match(page.big, /2,287/);
});
test('each of the twelve lists has its short line', { skip }, async () => {
  const page = await open('gear?trips=open', { game: 'playing' }); assert.equal(page.data.all.length, 12);
  for (const l of page.data.all) { assert.ok(l.tip.split(/\s+/).length <= 13, l.tip); assert.ok(l.note.length > l.tip.length && l.sources.length, l.name); }
  const list = await open('gear', { game: 'playing' }); assert.match(list.region('cards'), /The Multi-Tool lifts nothing without the TruHold/); await list.press('About this list'); assert.match(list.small, /the MaxLift works alone and lifts bigger crates/); assert.match(list.small, /From Hauling \(SC Quick Guides\), /);
});
test('a tick is kept and counts in every list', { skip }, async () => {
  const page = await open('gear', { game: 'playing' }); await page.press('I have it: MedPen (Hemozal)'); await page.news('book'); assert.match(page.big, /4 things for 2,005/); assert.match(page.rows('mine').join(), /MedPen \(Hemozal\) You have it/);
  assert.equal((await kitThing(page.api, 'kit-bunkers', 'MedPen')).ticked, true);
  for (const x of page.data.list.things.filter((t) => !t.ticked)) await page.api.setHave(x.entryId, true); await page.again();
  assert.equal(page.big, 'For your hauling job You have everything for this trip'); assert.match(page.region('left'), /Ticks stay until you change them/); assert.equal(page.main, 'Open the job'); await page.press('Open the job'); assert.equal(page.went.screen, 'jobs');
});
test('after a tick the keyboard stands on the next thing without one: five things, five presses', { skip }, async () => {
  for (const form of ['tall', 'wide', 'narrow']) {
    const page = await open('gear', { game: 'playing', form }); const now = () => page.root.ownerDocument.activeElement; const tick = (id) => page.root.querySelectorAll('.row [role="checkbox"]').find((x) => x.dataset.key.endsWith(` tick ${id}`));
    const start = page.data.list.things.filter((x) => !x.ticked).length; assert.equal(start, 5); tick(page.root.querySelectorAll('.row [role="checkbox"]')[2].dataset.key.split(' tick ')[1]).focus(); const seen = new Set();
    for (let i = 0; i < start; i++) { const at = now(); assert.equal(at.getAttribute('aria-checked'), 'false', `${form}, press ${i + 1}: ${at.dataset.key}`); seen.add(at.dataset.key.split(' tick ')[1]); at.click(); await page.settled(); await page.news('book'); await page.settled(); }
    assert.equal(seen.size, start); assert.match(page.big, /You have everything/); const last = now(); assert.match(last.dataset.key, /^mine tick /); assert.equal(last.getAttribute('aria-checked'), 'true');
    const id = last.dataset.key.split(' tick ')[1]; last.click(); await page.settled(); await page.news('book'); await page.settled(); assert.equal(now(), tick(id)); assert.equal(now().getAttribute('aria-checked'), 'false', 'taken back, it is the same thing still');
  }
});
test('in the wide window the five doors have a column of their own, and no card stands empty', { skip }, async () => {
  const page = await open('gear', { game: 'playing', form: 'wide' }); assert.match(page.region('third'), /^Or look for one thing Weapons/); assert.match(page.region('right'), /^Hauling cargo .*Tick what you have/); assert.equal(page.region('cards'), '');
  assert.equal((await open('gear?trip=kit-worm', { game: 'playing', form: 'wide' })).root.whole.value, true, 'a long list folds no doors away');
});
test('all twelve lists can be reached in one press', { skip }, async () => {
  const page = await open('gear', { game: 'playing' }); await page.press('Another trip'); const kits = await page.api.coachKits(); assert.deepEqual(page.rows('trips').map((r, i) => r.startsWith(kits[i].name)), kits.map(() => true));
  assert.match(page.region('cards'), /What are you up to\?/); assert.ok(page.rows('trips').includes('Light kit for the giant worm Pyro Gateway (Stanton), 2 min, 2 shops, 1 thing missing 56 days old 63,365'));
  await page.press('Salvaging wrecks'); assert.match(page.big, /^Salvaging wrecks Pack these 6 things for 3,487/); assert.deepEqual(page.went, { screen: 'gear', trip: 'kit-salvage' });
});
test('every gear page is one press away', { skip }, async () => {
  for (const [door, to] of [['Weapons', { screen: 'gear', tab: 'weapons' }], ['Armor', { screen: 'gear', tab: 'armor' }], ['Medicine', { screen: 'gear', tab: 'meds' }], ['Tools', { screen: 'gear', tab: 'tools' }], ['Ship guns', { screen: 'parts', kind: 'Ship gun' }]]) { const page = await open('gear', { game: 'playing' }); await page.press(door); assert.deepEqual(page.went, to); }
  const shop = await open('gear', { game: 'playing' }); await shop.press('Show the shop'); assert.deepEqual([shop.went.screen, shop.went.placeId, shop.went.buy.length], ['way', 'id_city:1', 5]); await boughtOn(shop, 'MedPen');
  const other = await open('gear', { game: 'playing' }); await other.press('Other places'); assert.match(other.small, /Pyro Gateway \(Stanton\) 2 min 2,183 1 day/); await other.press('Baijini Point'); assert.equal(other.went.screen, 'way');
});

// --- Weapons ---
const weapons = 'gear?tab=weapons'; const carry = (page, band) => page.data.carry.at[band]; const named = (page, key) => page.data.rows.find((r) => r.key === key).name;
test('three distances, and each gun in exactly one', { skip }, async () => {
  const page = await open(weapons, { game: 'playing' }); const by = Object.groupBy(page.data.rows, (r) => r.band ?? 'none');
  assert.deepEqual([by.close, by.middle, by.far, by.none].map((l) => l.length), [14, 14, 20, 2]); assert.equal(page.data.rows.length, 50);
  assert.match(page.region('right'), /^How far away do you fight\? under 30 m Close LH86 Pistol, 857 30 to 120 m Middle CQ7 Rifle, 4,282 over 120 m Far Atzkav Sniper Rifle, 9,029 Prices up to .+ old$/);
  assert.equal(page.big, 'Hits hardest at middle distance Carry a CQ7 Rifle for 4,282 aUEC at the shop "Armor", Pyro Gateway (Stanton), 2 min away'); assert.equal(page.main, 'Show the way');
  await page.press('under 30 m'); assert.equal(page.big, 'Hits hardest up close Carry an LH86 Pistol for 857 aUEC at CenterMass, here in Area 18'); assert.equal(page.main, 'Show the shop');
  await page.press('over 120 m'); assert.equal(page.big, 'Hits hardest from far away Carry an Atzkav Sniper Rifle for 9,029 aUEC at the shop "Guns", Orbituary, 7 min and one jump away'); assert.equal(page.main, 'Show the way to Orbituary');
});
test('the answer is sold, fresh and within the money', { skip }, async () => {
  for (const money of [500, 5000, 214500]) {
    const page = await open(weapons, { game: 'playing', before: (api) => api.coachMoney(money) });
    for (const band of ['close', 'middle', 'far']) { const { gun } = carry(page, band); if (!gun) continue; assert.ok(gun.pick.price <= money, `${gun.name} for ${money}`); assert.ok(gun.pick.days <= 14 && !gun.pick.old, gun.name); assert.ok(page.data.rows.find((r) => r.key === gun.key).sold); }
    if (money === 500) { assert.equal(page.big, 'Your money buys no gun yet'); assert.match(page.region('left'), /The cheapest costs 840 aUEC\./); assert.equal(page.main, 'Quick ways to earn that'); assert.equal((page.region('right').match(/Too dear for now/g) ?? []).length, 3); await page.press(page.main); assert.deepEqual(page.went, { screen: 'jobs', tab: 'ways' }); }
  }
  const page = await open(weapons, { game: 'playing', before: (api) => api.coachMoney(900) }); assert.match(page.big, /^Hits hardest up close Take an LH86 Pistol for 857 aUEC/); assert.match(page.region('left'), /Guns for middle distance start at 946 aUEC\./);
});
test('a gun far away must be worth the way', { skip }, async () => {
  const close = await open(`${weapons}&band=close`, { game: 'playing' }); assert.equal(carry(close, 'close').gun.name, 'LH86 Pistol'); assert.equal(carry(close, 'close').gun.pick.here, true);
  assert.deepEqual(carry(close, 'close').stronger.map((k) => named(close, k)), ['Yubarev Pistol']); assert.match(close.region('cards'), /prices up to 5 days old Yubarev Pistol stronger, but far away, up to 20 m 239 840 Guns, Orbituary/);
  const far = carry(close, 'far'); assert.equal(far.gun.pick.jumps, 1); assert.equal(far.nearer.name, 'Gallant Rifle'); assert.ok(far.gun.value > far.nearer.value * 1.25);
  const guided = await open(`${weapons}&band=far`, { game: 'playing', guided: true }); assert.match(guided.big, /Carry a Gallant Rifle for 4,480 aUEC at Live Fire Weapons, Pyro Gateway \(Stanton\)/); assert.match(guided.region('left'), /Only Stanton, because Guide me is on/); await guided.press('Look everywhere'); assert.match(guided.big, /Atzkav/);
});
test('only the stronger gun says why it is not the answer, and the list is short where the page asks for the place', { skip }, async () => {
  const guns = (page) => page.root.querySelectorAll('.bars li').map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const poor = await open(weapons, { game: 'rough' }); const { gun } = carry(poor, 'middle'); const money = poor.view.me.money; const list = guns(poor); const dear = list.filter((t) => /too dear for now/.test(t)); const best = list.findIndex((t) => t.startsWith(gun.name));
  assert.ok(gun.pick.cost <= money && best > 0); assert.deepEqual(dear, list.slice(0, best)); assert.equal(list.length, 5); // the weaker ones cost more too, their price says so
  const asked = await open(weapons, { who: 'new' }); assert.match(asked.region('left'), /Where are you\?/); assert.equal(guns(asked).length, 4); assert.match(asked.region('cards'), /3 more/); await asked.press('3 more'); assert.equal(guns(asked).length, 7);
});
test('far away nobody is sent off with a submachine gun', { skip }, async () => {
  for (const money of [5000, 214500]) { const page = await open(`${weapons}&band=far`, { game: 'playing', before: (api) => api.coachMoney(money) }); assert.ok(['sniper', 'rifle'].includes(carry(page, 'far').gun.kind)); assert.match(page.region('cards'), /More damage a second, if you hit Custodian SMG 173 a second, up to 1,200 m/); }
});
test('the magazine has the name of the gun', { skip }, async () => {
  const page = await open(weapons, { game: 'playing' }); for (const x of Object.values(page.data.carry.at)) if (x.gun.ammo) assert.ok(x.gun.ammo.name.startsWith(x.gun.name.split(' ')[0]), `${x.gun.ammo.name} for ${x.gun.name}`);
  assert.deepEqual(page.rows('with'), ['LH86 Pistol for the belt, CenterMass, here 857 5 days', 'CQ7 Rifle Magazine (40 Cap) Cubby Blast, here 293 5 days']);
  await page.press('Coda Pistol'); assert.match(page.big, /^Pistol, size 1, ballistic Carry a Coda Pistol for 946 aUEC at the shop "Armor", CRU-L4/); assert.deepEqual(page.rows('with').map((r) => r.slice(0, 20)), ['Coda Pistol Magazine']);
  await page.press('Coda Pistol'); assert.equal(page.went.screen, 'gear'); assert.ok(page.went.id);
});
test('a gun without a number never wins and is not hidden', { skip }, async () => {
  const page = await open(weapons, { game: 'playing' }); assert.doesNotMatch(page.region('cards'), /Killshot/); await page.press('2 more'); assert.match(page.region('cards'), /FS-9 LMG .* Killshot Rifle up to 60 m not known 4,074 Conscientious Objects, Levski Fewer/);
  await page.press('7 not in shops'); assert.match(page.region('cards'), /^Not in shops .*F55 LMG up to 30 m 200 S71 Rifle/); await page.press('2 more'); assert.match(page.region('cards'), /Arlington Rifle up to 50 m, only as loot 113/); assert.match(page.region('cards'), /Salvo Frag Pistol up to 30 m not known Fewer What shops sell/);
  await page.press('F55 LMG'); assert.match(page.big, /^Machine gun, size 4, ballistic Carry an F55 LMG No shop sells it$/); assert.equal(page.main, 'How to get it');
  const old = await open(`${weapons}&band=far`, { game: 'playing' }); await old.press('5 more'); assert.match(old.region('cards'), /P6-LR Sniper Rifle up to 550 m 100 10,501 Sharp Shooters, Checkmate 3 months old/); assert.match(old.region('cards'), /All kinds prices up to (\d+ h|1 day|\d+ days) old Atzkav/);
});
test('where only another look is sold, the line says so and opens that one', { skip }, async () => {
  const page = await open(weapons, { game: 'playing' }); assert.match(page.region('cards'), /P4-AR Rifle up to 40 m, sold as Nightstalker 162 4,757 Cubby Blast, here/);
  await page.press('P4-AR Rifle'); assert.match(page.region('left'), /Sold there as P4-AR "Nightstalker" Rifle/); await page.press('Show the shop'); assert.equal(page.went.screen, 'way'); await boughtOn(page, 'P4-AR');
  const far = await open(`${weapons}&band=far&gun=8bc41f99-ad80-4050-99ff-958c0b54c973`, { game: 'playing' }); await far.press('Show the way'); const sold = await far.api.entry(far.went.buy); assert.equal(sold.name, 'Gallant "Boneyard" Rifle');
});
test('launchers are not measured by damage a second', { skip }, async () => {
  const page = await open(weapons, { game: 'playing' }); await page.press('Kind: All kinds'); await page.press('Launchers and railguns');
  assert.match(page.region('cards'), /Shots in the magazine/); assert.match(page.region('cards'), /GP-33 MOD Grenade Launcher up to 200 m 6 Scourge Railgun up to 200 m, only as loot 5 .*Animus Missile Launcher only as loot not known/); for (const band of ['close', 'middle', 'far']) assert.ok(!/launcher/.test(carry(page, band).gun.kind));
});
test('all filters and orders of today are there', { skip }, async () => {
  const page = await open(weapons, { game: 'playing' }); await page.press('Kind: All kinds'); for (const k of ['Pistols', 'Submachine guns', 'Rifles', 'Machine guns', 'Sniper rifles', 'Shotguns', 'Crossbow', 'Launchers and railguns']) assert.match(page.small, new RegExp(k)); await page.press('Rifles'); assert.match(page.region('cards'), /CQ7 Rifle .*195.*P4-AR Rifle .*162.*Karna Rifle|CQ7 Rifle .*195.*Karna Rifle .*175.*P4-AR Rifle/);
  await page.press('More filters'); await page.press('Size: Any size'); for (const s of [1, 2, 3, 4, 5]) assert.match(page.small, new RegExp(`Size ${s}`)); await page.press('Size 3'); assert.doesNotMatch(page.region('cards'), /CQ7/); assert.match(page.region('cards'), /Karna Rifle/);
  await page.press('Where from: From anywhere'); assert.match(page.small, /Only what shops sell Found as loot Can be crafted/); await page.press('Can be crafted'); await page.press('Sorted by: Damage a second'); assert.match(page.small, /Damage a second Damage with one shot Shots a minute Shots in the magazine Full damage up to Price/); await page.press('Price'); assert.match(page.region('cards'), /4,000/);
  const none = await open(`${weapons}&kind=crossbow&from=shops`, { game: 'playing' }); assert.match(none.region('cards'), /No gun fits all of this Take away a filter\. Clear all filters/); await none.press('Clear all filters'); assert.match(none.region('cards'), /CQ7 Rifle/);
  assert.deepEqual((await none.find('p4-ar')).map((r) => r.name), ['P4-AR Rifle']);
});

// --- One thing: how to get it, and is it any good ---
const thing = (id, params = {}) => ['gear', { id, ...params }];
/** One real thing for each answer: id, what the service says, the large line, the main button. */
const CASES = [
  ['item|cq7 rifle', 'buy', 'Buy it for 4,282 aUEC at the shop "Armor", Pyro Gateway (Stanton), 2 min away', 'Show the way'],
  ['item|deadrig shotgun', 'listed', 'In shops, price not known', 'Tell me when that changes'],
  ['01f2b88a-9752-4cd8-9f73-d151b4b2ca61', 'old', 'Buy it for about 10,501 aUEC at Sharp Shooters, Checkmate, 6 min and one jump away', 'Show the way to Checkmate'],
  ['item|ana helmet endro', 'trade', 'Trade it with Wikelo', 'See the trade'],
  ['b6560a92-d608-40d9-ba56-3207a71c0948', 'job', 'A job gives it', 'Open the job'],
  ['item|quartz energy smg', 'find', 'Find it on weapon racks', 'Where are Hathor sites?'],
  ['5fa67088-9677-40c4-b552-46c16bd7162e', 'make', 'Make it yourself', 'Open the blueprint'],
  ['item|a03 red alert sniper rifle', 'chance', 'Trade for a chance at it', 'See the trade'],
  ['39e7e5bf-27ba-4e45-914f-3fcc79a8886c', 'nobody', 'Nobody knows how to get this', 'Tell me when that changes'],
  ['item|irradiated valakkar pearl grade aaa', 'nobody', 'Kill the worm', 'Open the goal'], ['commodity|carinite', 'nobody', 'Fire the orbital laser', 'Open the goal'],
];
const P4 = '02d4cd2e-fa98-4086-aee1-6b2dfce8ea27'; const SECURE = 'c8b42a1b-2000-4d7e-8888-208480c739b6';
test('each thing has one large line that says how to get it', { skip }, async () => {
  let page = null; for (const [id, how, big, main] of CASES) { page = await open(thing(id), { game: 'playing' }); assert.equal(page.data.how.how, how, id); assert.equal(page.big, big, id); assert.equal(page.main, main, id); }
  const cq7 = await page.api.offers('item|cq7 rifle', { side: 'buy' }); const last = { ...cq7.rows[0], group: 'shut', stock: 0 };
  const out = await open(thing('item|cq7 rifle'), { game: 'playing', answers: { howToGet: () => ({ id: 'item|cq7 rifle', how: 'soldout' }), offers: () => ({ ...cq7, rows: [last] }), gearCompare: () => ({ things: [] }) } }); assert.equal(out.big, 'Sold out everywhere'); assert.equal(out.main, 'Tell me when a shop has it'); assert.match(out.text, /Pyro Gateway \(Stanton\) had it last, for 4,282 aUEC/);
  // Whatever stands in a list has exactly one of the ten answers, and none of them is a guess.
  const { api } = page; const ids = new Set(['weapons', 'armor', 'meds'].flatMap((tab) => api.gear({ tab }).rows.map((r) => r.id)).filter(Boolean)); for (const kind of ['Shield', 'Quantum drive', 'Cooler', 'Power plant', 'Ship gun', 'Radar', 'Weapon attachment']) for (const r of api.partsList({ kind }).rows) ids.add(r.id);
  assert.ok(ids.size > 900, `${ids.size} things`); const known = new Set([...CASES.map(([, how]) => how), 'soldout']); for (const id of ids) assert.ok(known.has(api.howToGet(id)?.how), `${id}: ${api.howToGet(id)?.how}`);
  const gone = await open(thing('nothing-of-that-name'), { game: 'playing' }); assert.equal(gone.big, 'This one is no longer in the data'); await gone.press('Look up something else'); assert.equal(gone.searched, '');
});
test('a part of a ship has the names and units of its own pages, and a share is never set against a share', { skip }, async () => {
  const laser = await open(thing('40bd6a85-5695-409c-9d6c-ae1babde416a'), { game: 'playing' }); assert.match(laser.region('right'), /^What it can do Power 0\.8 Rock resistance −40% Instability 30% All mining lasers of size 0/);
  await laser.press('All numbers'); assert.match(laser.region('cards'), /−40% Rock resistance 30% Instability 40% Green zone/); assert.doesNotMatch(laser.region('cards'), /(^| )0%/); // what changes nothing is not told
  const { NUMBERS } = await import('../src/ui/pages/shared-ships.mjs'); const { api } = laser; const first = {};
  for (const { kind } of api.partsList({}).kinds.map((k) => (k.kind ? k : { kind: k.name ?? k }))) for (const r of api.partsList({ kind }).rows) for (const m of r.metrics.slice(0, 3)) { assert.ok(NUMBERS[m.key]?.name, `${kind}: ${m.key}`); first[m.key] ??= r.id; }
  assert.ok(Object.keys(first).length > 20); const beam = await open(thing(api.partsList({ kind: 'Tractor beam' }).rows[0].id), { game: 'playing' }); assert.match(beam.region('right'), /Full strength to [\d,]+ m/); assert.doesNotMatch(beam.text, /Full damage/);
  // Against the own one: shares only as better or weaker, and what nobody measured is not called as good.
  const list = api.partsList({ kind: 'Mining laser', size: 0 }); const [me, other] = list.rows; const against = async (mine, yours, key = 'resistance') => { const row = (r, m, more) => ({ ...r, metrics: [{ ...r.metrics.find((x) => x.key === key), value: m }], ...more }); const rows = [row(me, mine, { fits: true, yours: false }), row(other, yours, { fits: true, yours: true })]; return (await open(thing(me.id), { game: 'playing', answers: { partsList: () => ({ ...list, rows }) } })).region('right'); };
  assert.match(await against(-40, -20), /^Against your .* Better than yours The mark is yours/); assert.match(await against(10, -20), / Weaker than yours /); assert.match(await against(-20, -20), / As good as yours /); assert.match(await against(-20, null), / Nobody has measured yours (?!The mark)/); assert.match(await against(0, 2, 'power'), / Weaker than yours /); assert.match(await against(3, 2, 'power'), / 50% more power than yours /);
});
test('a backpack says how big it is, on its page, in the list, in the search and beside another one', { skip }, async () => {
  const list = await open(['gear', { tab: 'armor', list: 'all', kind: 'backpack' }], { game: 'playing' }); const page = await open(thing(list.data.all.rows.find((r) => r.name === 'Aril Backpack').id), { game: 'playing' });
  assert.match(page.region('left'), /Aril Backpack Medium backpack, fits medium and heavy torso armor/); assert.match(page.region('right'), /^Medium backpack Holds as much as most backpacks Light ones hold up to 146 liters, heavy ones up to 352 liters The mark is a typical one Room 249 liters/);
  assert.match(list.region('right'), /Novikov Backpack heavy/); assert.equal((await list.find('novikov backpack'))[0].line.startsWith('Heavy backpack'), true);
  const light = await open(['gear', { tab: 'armor', list: 'all', kind: 'backpack', weight: 'light' }], { game: 'playing' }); assert.doesNotMatch(light.region('right'), /Backpack light/, 'the filter says it already');
});

test('fewer than five of a kind have no typical one, so nothing is called as good as most', { skip }, async () => {
  const bow = await open(thing('item|novian crossbow'), { game: 'playing' }); assert.match(bow.region('right'), /^What it can do Damage a second 93\.1 Full damage up to 1,850 m Shots 5/); assert.equal(bow.root.querySelectorAll('.r-right .meter').length, 0); // a bar without anything to measure it by says nothing
  const { api } = bow; const racks = api.partsList({ kind: 'Missile rack', size: 7 }).rows; const holds = (r) => r.metrics.find((m) => m.key === 'count').value; const [most, least] = racks.toSorted((x, y) => holds(y) - holds(x)); assert.equal(racks.length, 2); assert.ok(holds(most) > holds(least));
  assert.match((await open(thing(most.id), { game: 'playing' })).region('right'), /^What it can do The best of the 2 missile racks of size 7 Missiles 12/); assert.match((await open(thing(least.id), { game: 'playing' })).region('right'), /^What it can do Missiles 1 /);
  // Of six sniper rifles only three are measured: the other numbers have a typical one, the damage has none.
  const sniper = await open(thing(api.gear({ tab: 'weapons', kind: 'sniper' }).rows.find((r) => r.dps != null).id), { game: 'playing' }); assert.match(sniper.region('right'), /^Against a typical sniper rifle The mark is a typical one Damage a second/); assert.equal(sniper.root.querySelectorAll('.r-right .meter').length, 2);
});
test('without internet no site is blamed for what is missing', { skip }, async () => {
  const said = async (id, errors) => { const page = await open(thing(id), { game: 'playing', answers: { entryMore: () => ({ found: [], stats: [], errors }) } }); return page.region('foot'); }; // three guns no other test opens: the page keeps what the wiki said for a minute
  assert.match(await said('item|skarnov rifle', ['offline']), /^No internet, so some details are missing\. Try again$/); assert.match(await said('959520d7-d83d-45b7-9e7a-f6d057494736', ['site is down']), /^Some details could not be loaded: Star Citizen Wiki\. Try again$/); assert.doesNotMatch(await said('b15f7736-0010-4c85-b684-85118761d124', []), /details/);
});
test('nobody is sent to a blueprint that no known job gives', { skip }, async () => {
  const page = await open(thing(SECURE), { game: 'playing' }); assert.equal(page.big, 'Nobody knows how to get this'); assert.match(page.text, /It has a blueprint, but nobody knows which job gives it\./); assert.doesNotMatch(page.text, /Make it yourself/); assert.doesNotMatch(page.main, /blueprint/);
  const pack = await open(thing('f5fbd0ef-8f54-47a5-94ff-f7f9b4c323d3'), { game: 'playing' }); assert.equal(pack.data.how.blueprint?.jobs, 0); assert.doesNotMatch(pack.text, /Make it yourself/);
  const p4 = await open(thing(P4), { game: 'playing' }); assert.match(p4.region('cards'), /Make it yourself You have the blueprint from the start/); await p4.press('Make it yourself'); assert.equal(p4.went.screen, 'blueprints');
});
test('a chance is a chance for each place', { skip }, async () => {
  for (const id of ['item|quartz energy smg', 'item|cq7 rifle', '01f2b88a-9752-4cd8-9f73-d151b4b2ca61', '7d50411f-088c-4c99-b85a-a6eaf95504c3', 'daa0fe47-d6f7-44eb-a3d6-e3e13724a6ba']) {
    const page = await open(thing(id), { game: 'playing' }); const chances = page.text.match(/up to [\d.]+%[^%]*/gi) ?? []; assert.ok(chances.length, id); assert.match(chances[0], /^up to [\d.]+% per (rack|crate|spot)/i, id); for (const c of chances.slice(1)) assert.match(c, /^up to [\d.]+% (per (rack|crate|spot)|at )/i, id);
  }
  const smg = await open(thing('item|quartz energy smg'), { game: 'playing' }); assert.match(smg.text, /Up to 50% per rack at Hathor sites, up to 33% at Storm Breaker sites\. First Legion and outlaws carry it too\. No shop sells it\./); await smg.press('Where are Hathor sites?'); assert.deepEqual(smg.went, { screen: 'progress', tab: 'goal', id: 'align-mine' });
});
test('from the gear pages the side Get it opens, from everywhere else Sell it', { skip }, async () => {
  const guns = await open(weapons, { game: 'playing' }); await guns.press('CQ7 Rifle up to'); assert.deepEqual(guns.went, { screen: 'gear', id: 'item|cq7 rifle' }); const list = await open('gear', { game: 'playing' }); await list.press('MedPen'); assert.equal(list.went.screen, 'gear'); assert.ok(list.went.id);
  const page = await open(thing('item|cq7 rifle'), { game: 'playing' }); assert.match(page.region('left'), /Get it Sell it/); await page.press('Sell it'); assert.deepEqual(page.went, { screen: 'sell', tab: 'worth', id: 'item|cq7 rifle' });
});
test('the typical one of its kind has as many below as above', { skip }, async () => {
  const page = await open(thing('item|cq7 rifle'), { game: 'playing' }); const { api } = page; const { gauges } = { gauges: page.data.kind.numbers };
  assert.deepEqual(gauges.map((m) => [m.key, m.value, m.beside]), [['dps', 195, 175], ['full', 65, 60], ['mag', 40, 35]]); assert.match(page.region('right'), /Against a typical rifle Hits harder than most rifles The mark is a typical one Damage a second 195 Full damage up to 65 m Shots 40/);
  const half = (values, middle) => { for (const beyond of [(v) => v < middle, (v) => v > middle]) assert.ok(values.filter(beyond).length <= values.length / 2, `${middle} of ${values}`); };
  for (const kind of ['rifle', 'pistol']) { const rows = api.gear({ tab: 'weapons', kind }).rows; for (const m of api.middleOf(kind, null).numbers.filter((x) => ['dps', 'full', 'mag'].includes(x.key))) half(rows.map((r) => r[m.key]).filter((v) => v != null), m.value); }
  const shields = api.partsList({ kind: 'Shield', size: 2 }).rows; for (const m of api.middleOf('Shield', 2).numbers) half(shields.map((r) => r.metrics.find((x) => x.key === m.key)?.value).filter((v) => v != null), m.value);
  // A part that fits the own ship stands against the own one, and fewer than five of a kind have no typical one.
  const shield = await open(thing(SECURE), { game: 'playing' }); assert.match(shield.region('right'), /^Against your STOP 47% stronger than yours The mark is yours/); const bow = await open(thing('item|novian crossbow'), { game: 'playing' }); assert.ok(bow.data.kind.numbers.every((m) => m.beside == null));
});
test('Guide me keeps the shop in the own star system and says so', { skip }, async () => {
  const gun = 'ecac1df2-4f6f-49df-9cce-f188d118a789'; const pyro = { before: (api) => api.setSettings({ at: { place: 'Checkmate, Monox', name: 'Checkmate', system: 'Pyro', by: 'you', seen: Date.now() } }), guided: true };
  const page = await open(thing(gun), pyro); assert.equal(page.big, 'Buy it for 96,110 aUEC at the shop "Ship Weapons", Nyx Gateway (Pyro), 5 min away'); assert.match(page.region('left'), /Only Pyro, because Guide me is on/);
  await page.press('Look everywhere'); assert.match(page.big, /for 81,694 aUEC at [^,]+, New Babbage, 10 min and one jump away/); assert.doesNotMatch(page.region('left'), /Guide me is on/);
  // Where the guide changes nothing it says nothing.
  const same = await open(thing('item|cq7 rifle'), { game: 'playing', guided: true }); assert.match(same.big, /4,282/); assert.doesNotMatch(same.region('left'), /Guide me is on/);
});
test('own ones stand at the top and can be taken away again', { skip }, async () => {
  const page = await open(thing(P4), { game: 'playing' }); assert.match(page.region('left'), /You have 3: 1 in your Cutlass Black and 2 in Area 18/); await page.press('You have 3'); assert.match(page.small, /1 in your Cutlass Black .* Taken 2 in Area 18 .* Taken/); const before = page.small;
  await page.press('Taken', { nth: 1 }); await page.news('book'); assert.equal(page.said, 'P4-AR Rifle is off the list.'); assert.match(page.region('left'), /You have 1 in your Cutlass Black/); await page.note.undo(); await page.news('book'); assert.match(page.region('left'), /You have 3: .*2 in Area 18/); await page.press('You have 3'); assert.equal([...page.small.matchAll(/Written down (.+?) Taken/g)].map((m) => m[1]).sort().join(), [...before.matchAll(/Written down (.+?) Taken/g)].map((m) => m[1]).sort().join()); await page.key('Escape');
  await page.press('More'); await page.press('Write down where I leave it'); await page.press('Write it down'); await page.news('book'); assert.deepEqual(page.calls('addStash').at(-1), ['P4-AR Rifle', 'Area 18', 1, P4]); assert.match(page.region('left'), /You have 4: 3 in Area 18 and 1 in your Cutlass Black/); assert.equal(page.said, 'Area 18 is written down.');
});
test('nothing of today is gone', { skip }, async () => {
  const page = await open(thing(P4), { game: 'playing' }); await page.press('10 colors'); assert.match(page.region('cards'), /Plain 4,852 Live Fire Weapons, HUR-L2 34 days old Blacklist found as loot Boneyard 4,159 Live Fire Weapons/); await page.press('All numbers'); await page.press('More about it');
  for (const said of [/12 Damage a shot/, /810 Shots a minute/, /162 Damage a second/, /40 Magazine/, /40 m Full damage up to/, /10 Damage far away/, /25 liters Room it takes/, /as long as you hold the trigger/, /Behring Applied Technology Maker/, /collapsible stock/, /The blueprint Wiki page CStone page/]) assert.match(page.region('cards'), said);
  await page.press('Wiki page'); assert.match(page.opened.at(-1), /star-citizen\.wiki|starcitizen\.tools/); await page.press('Watch the price'); assert.deepEqual(page.calls('pin').at(-1), [P4, true]); await page.news('book'); assert.match(page.region('left'), /Watching/);
  await page.press('More'); await page.press('Add to goals'); assert.equal(page.said, 'Added to your goals.'); await page.news('book'); assert.match(page.region('left'), /You need it for your goal: Get P4-AR Rifle/);
  await page.press('All 7 shops, 9 old reports'); assert.equal(page.went.shops, 'best'); assert.match(page.region('right'), /^7 shops sell it Best for you Cheapest Nearest HUR-L2 .*Older than 60 days 9$/); await page.press('Cheapest'); assert.match(page.region('right'), /Nearest Orbituary Guns, 7 min, one jump 4,138/); await page.press('Older than 60 days'); assert.match(page.region('right'), /months/); await page.press('Close'); assert.equal(page.went.shops, undefined);
  const helmet = await open(thing('60561eb9-5fe6-48cf-b00b-faf04ca3b139'), { game: 'playing' }); await helmet.press('All numbers'); assert.match(helmet.region('cards'), /26,400 REM Radiation it holds off 146 REM a second Radiation it clears −6\.25% G-force tolerance/);
  await helmet.press('Compare it'); assert.match(helmet.small, /^Compare the ORC-mkX Helmet with Takes off a hit /); const pens = (await helmet.api.gear({ tab: 'meds', kind: 'medicine' })).rows; const pen = await open(thing(pens.find((r) => r.name.startsWith('MedPen')).id), { game: 'playing' }); await pen.press('Compare it'); await pen.press('OxyPen'); assert.deepEqual(pen.went.compare, ['MedPen', 'OxyPen'].map((n) => pens.find((r) => r.name.startsWith(n)).key));
  const weed = await open(thing('item|pouchweed'), { game: 'playing' }); assert.match(weed.region('right'), /What it is for 5 blueprints use Pouchweed/); const shotgun = await open(thing('4577e319-8762-4247-8050-882fabe0ea10'), { game: 'playing' }); assert.match(shotgun.region('left'), /Wikelo wants 1 for an R97 "Crimson Camo" Shotgun/); const big = await open(thing('daa0fe47-d6f7-44eb-a3d6-e3e13724a6ba'), { game: 'playing' }); assert.match(big.text, /He gives it for the trade "Big Style LMG"/);
});

test('the photo of the wiki has its source, is larger with one press, and where it does not come the drawing stands', { skip }, async () => {
  const page = await open(thing(P4), { game: 'playing' }); const figure = () => page.root.querySelector('figure.photo'); const img = figure().querySelector('img');
  assert.match(img.getAttribute('src'), /^https:\/\/media\.starcitizen\.tools\//); assert.equal(img.getAttribute('alt'), 'P4-AR Rifle'); assert.match(page.region('right'), /Picture: Star Citizen Wiki/); assert.ok(page.calls('entryMore').length <= 1); // the page keeps what the wiki said, so a test before this one may have asked
  await page.press('Larger'); assert.ok(page.root.ownerDocument.querySelector('.pop:popover-open img.whole')); page.root.ownerDocument.querySelector('.pop:popover-open').hidePopover(); await page.press('Star Citizen Wiki'); assert.match(page.opened.at(-1), /star-citizen\.wiki\/items\/p4-ar-rifle$/);
  img.dispatch('error'); assert.equal(figure().querySelector('img'), null); assert.ok(figure().querySelector('svg')); assert.doesNotMatch(page.region('right'), /Picture:|No picture/);
  for (const list of ['gear', 'gear?tab=weapons', 'gear?tab=armor']) assert.deepEqual((await open(list, { game: 'playing' })).calls('entryMore'), []); // nobody asks the wiki for a whole list
});

// --- Armor: what to wear ---
const armor = 'gear?tab=armor'; const CLASSES = ['light', 'medium', 'heavy'];
/** The two pieces every new character has, taken off the list of what one owns. */
const nothingOwned = async (api) => { for (const x of (await api.packing('kit-hauling')).things.filter((t) => t.start)) await api.setHave(x.entryId, false); };
const paid = (s) => s.parts.filter((p) => !p.own).reduce((sum, p) => sum + p.price, 0);
test('a whole suit comes from one counter', { skip }, async () => {
  const page = await open(armor, { game: 'playing' }); assert.equal(page.big, 'Whole suit from one counter Wear medium armor for 7,076 aUEC at Cubby Blast, here in Area 18'); assert.equal(page.main, 'Show the shop');
  for (const w of [...CLASSES, 'cold', 'hot']) { const s = page.data.of[w]; assert.deepEqual([s.shops.length, s.whole], [1, true], w); for (const p of s.parts.filter((x) => !x.have)) assert.deepEqual([p.shop, p.place], [s.shop, s.place], `${w}: ${p.name}`); }
  await page.press('Show the shop'); assert.deepEqual([page.went.screen, page.went.placeId, page.went.buy.length], ['way', 'id_city:1', page.data.suit.parts.filter((p) => !p.own).length]); await boughtOn(page, 'ORC-mkV');
  const cold = await open(armor, { game: 'playing' }); await cold.press('Novikov'); assert.equal(cold.big, 'Whole suit from one counter Wear a Novikov suit for 27,850 aUEC at Cargo Center Supplies, Baijini Point, under 1 min away'); assert.equal(cold.main, 'Show the way to Baijini Point'); assert.match(cold.region('left'), /Two pieces cover the whole body\. Your suit shows the temperature outside\. You have the helmet in New Babbage already\./);
  const poor = await open(armor, { before: (api) => api.coachMoney(3000) }); assert.match(poor.big, /Wear light armor for 1,767 aUEC at Providence Surplus, Orison$/); assert.match(poor.region('left'), /The helmet and the undersuit are yours from the start, look in your room\. Medium armor costs 7,076 aUEC, more than you have\./);
  const none = await open(armor, { before: (api) => api.coachMoney(500) }); assert.equal(none.big, 'Your money buys no whole suit yet Keep what you started with'); assert.match(none.region('left'), /Your undersuit and helmet are enough to go out into space\. Light armor costs 1,767 aUEC, 1,267 more than you have\./); assert.equal(none.main, 'Quick ways to earn that');
  const lost = await open(armor, { before: async (api) => { api.coachMoney(3000); await nothingOwned(api); } }); assert.match(lost.big, /^Whole suit from one counter Start with an undersuit and a helmet for 1,353 aUEC/); assert.match(lost.region('left'), /With both you can go out into space\. The undersuit alone takes 5% off a hit\./);
  const flight = await open([...['gear'], { tab: 'armor', wear: 'super' }], { game: 'playing' }); assert.equal(flight.big, 'No counter has a whole super heavy suit'); await flight.press('Show the pieces'); assert.match(flight.region('right'), /BUL-H4 Helmet/);
});
test('the sum is the sum of the five pieces', { skip }, async () => {
  const page = await open(armor, { game: 'playing' }); assert.equal(paid(page.data.suit), 7076); assert.match(page.big, /7,076/); assert.match(page.region('right'), /Helmet ORC-mkX Arctic 2,434/); assert.match(page.region('right'), /Torso ORC-mkV Purple 2,721/); assert.match(page.region('right'), /Undersuit TCS-4 yours/);
  await page.press('Undersuit'); await page.press('I lost it'); await page.news('book'); assert.equal(page.said, 'TCS-4 Undersuit is on the shopping list again.'); assert.match(page.big, /Wear medium armor for 7,927 aUEC/); assert.equal(page.data.suit.parts.length, 5); assert.equal(2434 + 2721 + 826 + 1095 + 851, 7927); assert.match(page.region('right'), /Undersuit TCS-4 851/);
  await page.note.undo(); await page.news('book'); assert.match(page.big, /7,076/);
  // What the player has is not counted, in this page as in the packing lists
  await page.press('Legs'); await page.press('I have it'); await page.news('book'); assert.equal(page.said, 'ORC-mkV Legs is off the shopping list.'); assert.match(page.big, /Wear medium armor for 5,981 aUEC/); assert.match(page.region('left'), /You have the legs already\./); assert.match(page.region('right'), /Legs ORC-mkV Desert yours/); assert.match(page.region('cards'), /ORC-mkV Legs yours/);
  for (const p of page.data.suit.parts) if (!p.have) await page.api.setHave(p.id, true); await page.news('book'); assert.equal(page.big, 'You have all of it Wear your medium armor'); assert.equal(page.main, 'What else to take along'); assert.match(page.region('left'), /Medium 30% yours/); await page.press('What else to take along'); assert.deepEqual(page.went, { screen: 'gear' });
});
test('the class says what it takes off', { skip }, async () => {
  const page = await open(armor, { game: 'playing' }); assert.match(page.region('left'), /What it takes off a hit Light 20% 2,200 Medium 30% 7,076 Heavy 40% 12,756/);
  for (const w of CLASSES) { const s = page.data.of[w]; const outer = s.parts.filter((p) => p.slot !== 'undersuit').map((p) => page.data.all.rows.find((r) => r.id === p.id || r.key === p.key || r.name === p.plain).less); assert.ok(outer.every((x) => x === s.less), `${w}: ${outer}`); }
  await page.press('Light'); assert.match(page.big, /Wear light armor for 2,200 aUEC/); assert.match(page.region('left'), /Its pockets hold 13 liters/); assert.match(page.region('cards'), /This suit −32 to 62/); await page.press('Heavy'); assert.match(page.big, /Wear heavy armor for 12,756 aUEC/); assert.match(page.region('left'), /Its pockets hold 33 liters/); assert.match(page.region('cards'), /This suit −70 to 100/); await page.press('Medium');
});
test('a changed piece changes the sum, the range and the room', { skip }, async () => {
  const page = await open(armor, { game: 'playing' }); assert.match(page.region('cards'), /This suit −55 to 85/); await page.press('Helmet'); assert.match(page.region('cards'), /^Medium helmets in shops Press one to put it into your suit\. The bars show the cold and heat it bears\. Prices up to \d+ days,? old/); await page.press('Aril Helmet');
  assert.equal(page.big, 'Your suit, from two counters Wear medium armor for 7,566 aUEC 3 at Cubby Blast, here and 1 at Cargo Center Supplies, Baijini Point, under 1 min away'); assert.match(page.region('right'), /Helmet Aril Hazard 2,924/); assert.equal(paid(page.data.suit), 7566);
  await page.press('Torso'); const other = page.data.all.rows.find((r) => r.kind === 'torso' && r.weight === 'medium' && r.sold && r.store !== 8500); await page.press(other.name); assert.notEqual(page.data.suit.liters, 23.4); assert.match(page.region('left'), new RegExp(`Its pockets hold ${n(page.data.suit.liters)} liters`));
  await page.press('Legs'); const weak = page.data.all.rows.filter((r) => r.kind === 'legs' && r.weight === 'medium' && r.sold).sort((x, y) => y.cold - x.cold)[0]; assert.ok(weak.cold > -55); await page.press('1 more').catch(() => {}); await page.press(weak.name); await page.press('Close'); assert.match(page.region('cards'), new RegExp(`This suit ${weak.cold.toString().replace('-', '−')} to ${weak.hot}`));
  const again = await open(armor, { game: 'playing' }); await again.press('Change the colors'); await again.press('Color of the torso: Purple'); assert.match(again.small, /Purple Plain 479 aUEC more Aqua 479 aUEC more/); await again.press('Aqua'); assert.match(again.big, /for 7,555 aUEC at Cubby Blast/); await again.press('Close'); assert.match(again.region('right'), /Torso ORC-mkV Aqua 3,200/);
});
test('all 411 pieces can be reached, by piece, class and shop', { skip }, async () => {
  const page = await open(armor, { game: 'playing' }); await page.press('All 411 pieces'); const sold = page.data.all.rows.filter((r) => r.inShops).length; assert.ok(sold > 100); assert.match(page.region('right'), new RegExp(`^In shops ${sold} `)); assert.match(page.region('right'), new RegExp(`${sold - 8} more ${411 - sold} not in shops$`));
  await page.press('Piece: All pieces'); assert.equal(page.small, 'Piece All pieces Helmets 135 Torso armor 68 Arm armor 67 Leg armor 68 Undersuits 44 Backpacks 29'); await page.press('Helmets'); await page.press('Class: Any class'); assert.equal(page.small, 'Class Any class Light 109 Medium 91 Heavy 135 Super heavy 2 Flight suits 16 Without a class 58'); await page.press('Medium');
  assert.match(page.region('right'), /^In shops 10 /); assert.match(page.region('right'), /18 not in shops$/); await page.press('18 not in shops'); assert.match(page.region('right'), /^Not in shops 18 .*10 more What shops sell$/); await page.press('10 more'); await page.press('What shops sell');
  await page.press('Where from: From anywhere'); assert.match(page.small, /Everything Only what shops sell Found as loot Can be crafted/); await page.press('Can be crafted'); const crafted = page.data.all.rows.filter((r) => r.kind === 'helmet' && r.weight === 'medium' && r.blueprintId).length; assert.match(page.region('right'), new RegExp(`^In shops ${crafted} `));
  await page.press('Sorted by: Price'); assert.match(page.small, /Price Takes off a hit Room Cold down to Heat up to/); await page.press('Cold down to'); assert.match(page.region('right'), /Cold down to prices/); await page.press('Close the list'); assert.match(page.region('cards'), /Very cold or hot worlds/);
  await page.press('All 29 backpacks'); assert.match(page.region('right'), /^In shops 12 Backpacks .* 352 liters/); assert.deepEqual((await page.find('novikov')).map((r) => r.name).sort(), ['Novikov Backpack', 'Novikov Exploration Suit', 'Novikov Helmet']);
  const none = await open(['gear', { tab: 'armor', list: 'all', kind: 'backpack', weight: 'super' }], { game: 'playing' }); assert.match(none.region('right'), /No piece fits all of this Take away a filter\. Clear all filters/); await none.press('Clear all filters'); assert.match(none.region('right'), new RegExp(`^In shops ${sold} `));
  const fresh = page.data.all.rows.find((r) => r.isNew && r.kind === 'helmet' && r.weight === 'heavy'); const heavy = await open(['gear', { tab: 'armor', list: 'all', kind: 'helmet', weight: 'heavy', from: 'all' }], { game: 'playing' }); await heavy.press(/\d+ more/.exec(heavy.region('right'))[0]); assert.match(heavy.region('right'), new RegExp(`${fresh.name} new `));
});
test('radiation and g-force are not lost', { skip }, async () => {
  const page = await open(['gear', { tab: 'armor', list: 'all', kind: 'helmet', weight: 'medium' }], { game: 'playing' }); await page.press('ORC-mkX Helmet'); assert.equal(page.went.screen, 'gear'); const one = await open(['gear', { id: page.went.id }], { game: 'playing' }); await one.press('All numbers'); assert.match(one.region('cards'), /REM Radiation it holds off .* REM a second Radiation it clears .*G-force tolerance/);
});
test('no row without an id can break the page', { skip }, async () => {
  const page = await open(['gear', { tab: 'armor', list: 'all', kind: 'helmet', weight: 'none', out: true }], { game: 'playing' }); assert.deepEqual(page.data.all.rows.filter((r) => !r.id).map((r) => r.name).sort(), ['Exo-8 Helmet', 'Venture Core Olive', 'Venture Helmet Olive']); await page.press(`${page.data.all.rows.filter((r) => r.kind === 'helmet' && !r.weight && !r.inShops).length - 8} more`); await page.press('Exo-8 Helmet'); assert.equal(page.small, 'Exo-8 Helmet The shop and wiki lists know nothing about this one yet.'); assert.equal(page.went.id, undefined);
});

// --- Medicine and food: what helps now ---
const meds = 'gear?tab=meds'; const TROUBLES = { 'Hurt, bleeding': 'MedPen', 'No air': 'OxyPen', 'Cannot walk': 'OpioPen', 'Shaky aim': 'AdrenaPen', 'Breathing trouble': 'CorticoPen', Radiation: 'DeconPen' }; const HEALS = /heals the injury itself/;
test('each trouble has one pen that a shop sells', { skip }, async () => {
  const page = await open(meds, { game: 'playing' }); assert.equal(page.big, 'Hurt or bleeding? Use a MedPen for 265 aUEC at Empire Hospital Pharmacy, here in Area 18'); assert.equal(page.main, 'Show the shop'); const all = (await page.api.gear({ tab: 'meds' })).rows;
  for (const [trouble, pen] of Object.entries(TROUBLES)) {
    await page.press(trouble); const r = all.find((x) => x.name.startsWith(pen) && x.sold); assert.match(page.big, new RegExp(`Use an? ${pen} for ${n(r.pick.price)} aUEC at .+, here in Area 18$`)); assert.match(page.region('right'), new RegExp(`${trouble} ${pen} ${n(r.pick.price)}`)); assert.equal(page.data.now.id, r.id);
    await page.press('Show the shop'); assert.deepEqual([page.went.screen, page.went.buy], ['way', r.pick.id ?? r.id], pen); await page.back();
  }
  await page.press('Too much? DetoxPen'); assert.match(page.big, /^Took too much\? Use a DetoxPen for 240 aUEC/); await page.press('Medical beds are here in Area 18'); assert.deepEqual([page.went.screen, page.went.id], ['places', 'id_city:1']);
  const fresh = await open(meds, { who: 'new' }); assert.match(fresh.big, /Use a MedPen for 252 aUEC at the Pharmacy, Pyro Gateway \(Stanton\)$/); assert.match(fresh.region('left'), /Where is a medical bed\?.*Where are you\? Then you see how far each shop is\. Pick a place/); assert.equal(fresh.main, 'Show the way');
  const cures = await page.api.cures({}); const none = { ...cures, rows: cures.rows.map((r) => (r.cure === 'Adrenaline' ? { ...r, offer: null, sold: false, get: { how: 'find', find: { how: 'Loot crates', where: 'Hathor sites', chance: 38 } } } : r)) };
  const gone = await open('gear?tab=meds&trouble=Adrenaline', { game: 'playing', answers: { cures: () => none } }); assert.equal(gone.big, 'Aim shaky, moving slowly? No shop sells an AdrenaPen right now'); assert.match(gone.region('left'), /It turns up in loot\. Up to 38% per crate at Hathor sites\./); assert.equal(gone.main, 'Where are Hathor sites?'); assert.match(gone.region('right'), /Shaky aim AdrenaPen not sold/);
});
test('the pens that no shop sells are named in the list', { skip }, async () => {
  const page = await open(meds, { game: 'playing' }); await page.press('All medicine, food and drinks'); await page.press('Medicine'); const cards = () => page.region('cards'); assert.match(cards(), /Food 90 Drinks 43 Medicine 14/); assert.match(cards(), /MedPen \(Hemozal\) .* 30 265 Empire Hospital Pharmacy, here/); assert.doesNotMatch(cards(), /BoostPen \(/);
  await page.press('7 not in shops'); await page.press('2 more'); const out = (await page.api.gear({ tab: 'meds', kind: 'medicine' })).rows.filter((r) => !r.inShops); assert.equal(out.length, 7); for (const r of out) assert.match(cards(), new RegExp(`${r.name.replace(/[()]/g, '\\$&')} .{0,170}${r.loot ? 'only as loot' : 'nobody knows where'} ${r.drug ?? ''}`), r.name); assert.doesNotMatch(cards(), /not sold/);
  await page.press('What shops sell'); assert.match(cards(), /7 not in shops$/); await page.press('Close the list'); assert.match(cards(), /^Hungry or thirsty\?/);
});
test('the drug level shows its limit', { skip }, async () => {
  const page = await open(meds, { game: 'playing' }); assert.match(page.region('left'), /Drug level in your blood stay under 50 MedPen 30 .*Opio.* 15/); assert.doesNotMatch(page.text, /Each other pen/); assert.match((await page.api.coachAnswer('heal-myself')).note, new RegExp(`under ${page.data.limit} percent`));
  const drug = (name) => page.data.rows.find((r) => r.name.startsWith(name)).drug; assert.deepEqual(['MedPen', 'OpioPen', 'AdrenaPen', 'CorticoPen', 'DeconPen'].map(drug), [30, 15, 15, 15, 15]);
});
test('the three meals are here, fresh and cheap', { skip }, async () => {
  const page = await open(meds, { game: 'playing' }); assert.match(page.region('cards'), /Take your helmet off to eat or drink\. .* Hunger prices 5 days old ReadyMeal 60 14 Cubby Blast, here CRUZ Flow 30 5 Dumper's Depot, here Thirst prices 5 days old Vestal Water 44 4 Cubby Blast, here CRUZ Flow 34 5 Dumper's Depot, here/);
  assert.equal(page.data.meals.length, 3); for (const m of page.data.meals) assert.ok(m.offer.here && m.offer.price < 20 && m.offer.days < 60, m.name); await page.press('ReadyMeal'); assert.equal(page.went.id, page.data.meals.find((m) => m.most === 'food').id);
});
test('all 147 things can be found', { skip }, async () => {
  const page = await open(meds, { game: 'playing' }); await page.press('All medicine, food and drinks'); const cards = () => page.region('cards'); const all = (await page.api.gear({ tab: 'meds' })).rows; assert.equal(all.length, 147); assert.equal(90 + 43 + 14, 147);
  assert.match(cards(), /Hunger prices up to 5 days old Nomo Grub Packet .* 80 18 Station Convenience, Orbituary/); const sold = all.filter((r) => r.kind === 'food' && r.inShops); assert.match(cards(), new RegExp(`${sold.length - 6} more ${90 - sold.length} not in shops$`)); await page.press(`${sold.length - 6} more`); const [bare] = sold.filter((r) => !r.pick); assert.match(cards(), new RegExp(`${bare.name} .*price not known`)); const old = sold.find((r) => r.pick && !r.sold); assert.match(cards(), new RegExp(`${old.name} .{0,60} ${n(old.pick.price)} [^\\d]+, here \\d months old`)); await page.press('Fewer');
  await page.press('Sorted by: Fills most'); assert.match(page.small, /Fills most Cheapest Nearest/); await page.press('Cheapest'); assert.match(cards(), /Buster's Chocolate Bar .* 10 2 [^\d]+, here/); await page.press('Where from: From anywhere'); await page.press('Can be crafted'); assert.match(cards(), /Nothing fits all of this Take away a filter or check the spelling\. Clear the filter/); await page.press('Clear the filter'); assert.match(cards(), new RegExp(`${90 - sold.length} not in shops$`));
  await page.press('Drinks'); assert.match(cards(), /Thirst prices .* Vestal Water Thirsty later 44 4 Cubby Blast, here/); await page.press('Vestal Water'); assert.equal(page.went.screen, 'gear');
  const names = async (text) => (await page.find(text)).map((r) => r.name); assert.deepEqual(await names('readymeal'), ['ReadyMeal', 'ReadyMeal (Chicken Dinner)']); assert.ok((await names('stronger muscles')).includes('Nomo Grub Packet')); assert.deepEqual((await names('shaky aim')).sort(), ['AdrenaPen (Demexatrine)', 'AdrenaPen Xtra'].filter((x) => all.some((r) => r.name === x)).slice(0, 1)); assert.equal((await names('e')).length > 100, true);
});
test('the page says that a pen does not heal an injury', { skip }, async () => {
  const page = await open(meds, { game: 'playing' }); assert.match(page.region('left'), HEALS); for (const trouble of [...Object.keys(TROUBLES), 'Too much?']) { await page.press(trouble); assert[trouble === 'No air' ? 'doesNotMatch' : 'match'](page.region('left'), HEALS, trouble); }
  await page.press('How do I heal an injury?'); assert.match(page.region('left'), HEALS); assert.match(page.region('cards'), /^How do I heal an injury\? Too many pens make you ill, so keep your blood drug level under 50 percent\. 1 Hold 4 and pick the MedPen on the wheel\. .*7 Open the Treatment tab to heal your injuries\. Read it in Help Close$/); await page.press('Read it in Help'); assert.deepEqual([page.went.screen, page.went.id], ['help', 'heal-myself']); await page.back(); await page.press('Close'); assert.match(page.region('cards'), /^Hungry or thirsty\?/);
  for (const o of [{ who: 'new' }, { who: 'new', guided: true }, { game: 'rough' }, { game: 'playing', lists: 'down' }]) assert.match((await open(meds, o)).region('left'), HEALS);
  const slim = await open(meds, { game: 'playing', form: 'narrow' }); await slim.press('How do I heal an injury?'); assert.match(slim.region('right'), /^How do I heal an injury\?/); await slim.press('Back to what helps'); assert.match(slim.region('left'), /What is wrong\?/);
});

// --- The first day: the prices are there before the lists of the things are ---
test('what is not in yet is never called sold out or too dear', { skip }, async () => {
  const { api } = await open('gear', { game: 'playing' }); const say = async (address, answers) => open(address, { game: 'playing', answers });
  const guns = await say('gear?tab=weapons', { gear: () => ({ loaded: false, total: 0, shops: 0, rows: [], carry: { at: { close: {}, middle: {}, far: {} }, cheapest: null }, kinds: [], weights: [], sizes: [], guided: null }) }); assert.equal(guns.big, 'The list of guns is not in yet'); assert.doesNotMatch(guns.text, /money|too dear/i);
  const pens = await say(meds, { cures: () => ({ rows: [], one: null, limit: 50, all: 0, meals: [], guided: null }) }); assert.equal(pens.big, 'The list of medicine is not in yet'); assert.equal(pens.main, 'Medical beds are here in Area 18'); assert.match(pens.region('left'), /When you are hurt, a medical bed heals you\./); await pens.press(pens.main); assert.equal(pens.went.screen, 'places');
  const tools = await api.tools({}); const bare = (p) => ({ ...p, id: null, ticked: false, price: null, shop: null, updatedAt: null, offer: null, get: null }); const none = { ...tools, multi: { ...tools.multi, id: null, ticked: false, offer: null }, rows: tools.rows.map((r) => ({ ...r, top: null, cost: null, sold: false, owned: false, pieces: r.pieces.map(bare) })) };
  const tool = await say('gear?tab=tools', { tools: () => none }); assert.equal(tool.big, 'To move crates Take a Multi-Tool with a tractor beam'); assert.match(tool.region('left'), /No shop is known that sells them\./); assert.equal(tool.main, 'How do I use it?'); assert.doesNotMatch(tool.text, /not sold|could not be drawn/); assert.match(tool.region('right'), /TruHold no shop known/); assert.match(tool.region('cards'), /Put out a fire APX Fire Extinguisher, no shop known/); await tool.press('Cut'); assert.match(tool.big, /Take a Multi-Tool with a cutter$/);
  const list = await api.packing(null); const pack = await say('gear', { packing: () => ({ ...list, top: null, others: [], things: list.things.map((x) => (x.ticked ? x : { ...x, id: null, is: 'rest', price: null, offer: null, shop: null, updatedAt: null, get: null })) }) }); assert.equal(pack.big, 'The shops are not in yet'); assert.equal(pack.main, 'Another trip'); assert.doesNotMatch(pack.text, /not sold|Not there/);
});

// --- Tools: which one for this task ---
const tools = 'gear?tab=tools'; const HEADS = { 'Move crates': 'TruHold', 'Mine by hand': 'OreBit', 'Strip and repair hulls': 'Cambio-Lite', 'Heal others': 'LifeGuard', Cut: 'OxyTorch' };
const own = async (page, on) => { await page.press('I have a Multi-Tool'); await page.news('book'); assert.equal((await page.api.tools({})).multi.ticked, on); };
test('every head has a task, a price or the words not sold', { skip }, async () => {
  const page = await open(tools, { game: 'playing' }); assert.equal(page.big, 'To move crates Take a Multi-Tool with a tractor beam for 863 aUEC both at Cubby Blast, here in Area 18'); assert.equal(page.main, 'Show the shop');
  const { rows } = await page.api.tools({}); const heads = rows.filter((r) => r.head); assert.equal(heads.length, 5); assert.match(page.region('right'), /^One tool, five heads .* Pyro RYT Multi-Tool 413 Prices 5 days old$/);
  for (const r of heads) { const p = r.pieces.find((x) => x.role === 'head'); assert.match(page.region('right'), new RegExp(`${r.task} ${HEADS[r.task]} ${p.price == null ? 'not sold' : n(p.price)}`)); }
  await page.press('Show the shop'); assert.deepEqual([page.went.screen, page.went.buy.length], ['way', 2]); await page.back();
  await page.press('Cut'); assert.equal(page.big, 'To cut No shop sells the OxyTorch'); assert.match(page.region('left'), /Nobody has written down where it comes from\./); assert.equal(page.main, 'More about it'); assert.doesNotMatch(page.region('left'), /How do I use it/); await page.press('More about it'); assert.equal(page.went.id, heads.find((r) => r.task === 'Cut').pieces[1].id);
  const lost = { ...await page.api.tools({}) }; const [first, mine, ...others] = lost.rows; const gone = { ...mine, sold: false, cost: null, missing: [mine.head], pieces: [mine.pieces[0], { ...mine.pieces[1], price: null, shop: null, offer: null, get: { how: 'find', find: { how: 'Loot crates', where: 'Caves', chance: 12 } } }] };
  const without = await open(`${tools}&task=Mine by hand`, { game: 'playing', answers: { tools: () => ({ ...lost, rows: [first, gone, ...others] }) } }); assert.equal(without.big, 'To mine by hand No shop has the mining head right now'); assert.match(without.region('left'), /It turns up in loot\. Up to 12% per crate at caves\./); assert.equal(without.main, 'Where it turns up');
});
test('the sum is tool plus head plus what it needs to run', { skip }, async () => {
  const page = await open(tools, { game: 'playing' }); const SUMS = { 'Mine by hand': 732, 'Strip and repair hulls': 1063, 'Heal others': 888, 'Move crates': 863 }; const { rows } = await page.api.tools({});
  for (const [task, sum] of Object.entries(SUMS)) { await page.press(task, { inside: page.root.querySelector('.r-right') }); assert.match(page.big, new RegExp(`${n(sum)} aUEC`), task); assert.equal(rows.find((r) => r.task === task && r.head).pieces.reduce((all, p) => all + p.price, 0), sum); }
  await page.press('Mine by hand'); assert.match(page.region('left'), /You need a backpack too: the gems need room\./); await page.press('Find a backpack'); assert.deepEqual([page.went.tab, page.went.kind], ['armor', 'backpack']); await page.back();
  await page.press('Strip and repair hulls'); assert.match(page.region('left'), /at (Dumper's Depot and Cubby Blast|Cubby Blast and Dumper's Depot), here in Area 18 5 days old Multi-Tool at Cubby Blast, scraper and canister at Dumper's Depot\./); assert.equal(page.main, 'Show both shops'); await page.press('Heal others', { inside: page.root.querySelector('.r-right') }); assert.match(page.region('left'), /Multi-Tool at Cubby Blast, medical head and refill at Empire Hospital Pharmacy\./); assert.doesNotMatch(page.region('left'), /How do I use it/);
  const fresh = await open(tools, { who: 'new' }); assert.equal(fresh.big, 'To move crates Take a Multi-Tool with a tractor beam for 889 aUEC both at the Refinery Shop, Pyro Gateway (Stanton)'); assert.match(fresh.region('left'), /1 day old .* Where are you\? Then you see how far each shop is\. Pick a place/); await fresh.press('Strip and repair hulls'); assert.match(fresh.big, /all three at the Refinery Shop/); assert.match(fresh.region('left'), /Multi-Tool, scraper and canister\./);
  assert.match((await open(tools, { game: 'rough' })).big, /for 935 aUEC both at Covalex Shipping, Orison, under 1 min away$/); assert.equal((await open(tools, { game: 'playing', lists: 'down' })).big, 'To move crates Take a Multi-Tool with a tractor beam for 863 aUEC both at Cubby Blast, here in Area 18');
});
test('who has the Multi-Tool pays only for the head', { skip }, async () => {
  const page = await open(tools, { game: 'playing', before: () => {} }); await own(page, true); assert.equal(page.big, 'To move crates Take the tractor beam head for 450 aUEC at Cubby Blast, here in Area 18'); assert.match(page.region('right'), /Pyro RYT Multi-Tool yours/);
  for (const [task, sum] of Object.entries({ 'Mine by hand': 'mining head for 319', 'Strip and repair hulls': 'scraper for 650', 'Heal others': 'medical head for 475' })) { await page.press(task, { inside: page.root.querySelector('.r-right') }); assert.match(page.big, new RegExp(`Take the ${sum} aUEC`)); }
  await page.press('Move crates'); const id = (await page.api.tools({})).rows[0].pieces[1].id; await page.api.setHave(id, true); await page.news('book'); assert.equal(page.big, 'To move crates You have a Multi-Tool with a tractor beam'); assert.equal(page.main, 'How do I use it?'); await page.press('How do I use it?'); assert.match(page.region('cards'), /^How do I move boxes with a tractor beam\? A MaxLift is made for bigger .*7 Let go of left mouse\. Read it in Help Close$/i); await page.press('Close');
  await page.api.setHave(id, false); await own(page, false); assert.match(page.big, /863 aUEC/);
});
test('knives, grenades, parts of guns and gadgets each have a list', { skip }, async () => {
  const page = await open(tools, { game: 'playing' }); const cards = () => page.region('cards'); assert.match(cards(), /^Made for one thing .* Big, heavy crates MaxLift Tractor Beam 19,175 Put out a fire APX Fire Extinguisher 1,150 Heal others ParaMed Medical Device 1,500 Measure distances XDL Monocular Rangefinder 2,600 .* Knives, grenades, flares 35 kinds Sights, barrels, lights, magazines 154 kinds Gadgets for mining 6 kinds$/);
  const LISTS = { 'Knives, grenades, flares': { Knives: 25, Grenades: 2, Flares: 8 }, 'Sights, barrels, lights, magazines': { Magazines: 54, Sights: 52, Barrels: 38, 'Lights and lasers': 10 }, 'Gadgets for mining': { Gadgets: 6 } };
  for (const [door, kinds] of Object.entries(LISTS)) {
    await page.press(door); assert.ok(cards().startsWith(door), door);
    for (const [kind, count] of Object.entries(kinds)) {
      if (Object.keys(kinds).length > 1) await page.press(`${kind} ${count}`); const all = async () => { const more = /(\d+) more/.exec(cards()); if (more) await page.press(more[0]); const seen = page.rows('all').length; if (more) await page.press('Fewer'); return seen; };
      const others = /(\d+) not in shops$/.exec(cards()); let seen = await all(); if (others) { await page.press(others[0]); assert.equal(await all(), Number(others[1]), kind); seen += Number(others[1]); await page.press('What shops sell'); } assert.equal(seen, count, `${door}: ${kind}`);
    }
    await page.press('Close the list'); assert.match(cards(), /^Made for one thing/);
  }
  await page.press('Gadgets for mining'); assert.match(cards(), /Sabir 13,815 Dumper's Depot, here Waveshift 19,125 Dumper's Depot, here .* Okunis 22,088 Refinery Shop, Pyro Gateway \(Stanton\)/); await page.press('Sabir'); assert.equal(page.went.screen, 'gear'); await page.back(); assert.match(cards(), /^Gadgets for mining/);
  const names = async (text) => (await page.find(text)).map((r) => r.name); assert.equal((await names('knives')).length, 25); assert.deepEqual((await names('maxlift')).slice(0, 1), ['MaxLift Tractor Beam']); assert.ok((await names('coda magazine')).includes('Coda Pistol Magazine (6 Cap)')); assert.ok((await names('truhold')).length);
  const slim = await open(`${tools}&list=guns`, { game: 'playing', form: 'narrow' }); assert.match(slim.region('right'), /^Sights, barrels, lights, magazines/); await slim.press('Back to the tools'); assert.match(slim.region('right'), /^One tool, five heads/);
});
test('no tool shows a number nobody has measured', { skip }, async () => {
  const page = await open(tools, { game: 'playing' }); const none = (what) => assert.equal(page.root.querySelectorAll('.bars, .gauge, .ranges, meter').length, 0, what); none('the page');
  for (const door of ['Knives, grenades, flares', 'Sights, barrels, lights, magazines', 'Gadgets for mining']) { await page.press(door); none(door); assert.doesNotMatch(page.region('cards'), /damage|\d m\b|%/i); await page.press('Close the list'); }
});

// --- What the second look at the pages found ---
test('from any class back to medium', { skip }, async () => {
  for (const other of ['Heavy', 'Light']) { const page = await open('gear?tab=armor', { game: 'playing' }); await page.press(other); await page.press('Novikov'); await page.press('Medium armor'); assert.match(page.big, /Wear medium armor for 7,076/, other); }
  assert.match((await open('gear?tab=armor', { game: 'playing' })).big, /medium/);
});
test('a word of the address that nobody knows counts as not given', { skip }, async () => {
  const same = async (tab, extra) => { const [good, odd] = [await open(['gear', { ...tab }], { game: 'playing' }), await open(['gear', { ...tab, ...extra }], { game: 'playing' })]; assert.equal(odd.text, good.text, JSON.stringify(extra)); };
  await same({}, { trip: 'xyz' }); for (const word of ['xyz', 'constructor', 'toString']) await same({ tab: 'weapons' }, { band: word, from: word, by: word, kind: word, size: word });
  await same({ tab: 'armor' }, { wear: 'xyz' }); await same({ tab: 'armor', list: 'all' }, { from: 'xyz', by: 'xyz', kind: 'xyz', weight: 'xyz' }); await same({ tab: 'meds', list: 'food' }, { from: 'xyz', by: 'xyz' }); await same({ tab: 'meds' }, { trouble: 'xyz' }); await same({ tab: 'tools' }, { task: 'xyz', list: 'xyz' });
});
test('each page has its picture, and one thing another than the list one comes from', { skip }, async () => {
  const scene = async (address, form = 'tall') => (await open(address, { game: 'playing', form })).scene; const CQ7 = 'gear?id=item|cq7 rifle';
  for (const form of ['tall', 'wide']) {
    assert.equal(await scene('gear', form), 'freight', form); assert.equal(await scene('gear?trips=open', form), 'freight', 'the trips open in the same picture'); assert.equal(await scene('gear?trip=kit-worm', form), 'worm', form);
    assert.notEqual(await scene(CQ7, form), await scene('gear?tab=weapons', form), form);
  }
  // the troubles, the drawing of the tool and a long list lie on it: only the sky is calm enough there
  for (const a of ['gear?tab=meds', 'gear?tab=tools', 'gear?tab=armor&list=all', 'gear?tab=meds&list=food', `${CQ7}&shops=best`]) assert.equal(await scene(a, 'wide'), 'space', a);
  for (const task of ['Move crates', 'Strip and repair hulls', 'Mine by hand']) assert.equal(await scene(['gear', { tab: 'tools', task }]), 'space', task);
  assert.notEqual(await scene('gear?tab=meds'), 'lights'); assert.equal(await scene('gear?id=commodity|agricium'), 'crates');
});
test('the prices of the trips stand in one line: an old one says so under its name', { skip }, async () => {
  const page = await open('gear?trips=open', { game: 'playing' }); assert.match(page.text, /Light kit for the giant worm.*56 days old.*63,365/);
});
test('in one column the question comes right after the answer', { skip }, async () => {
  const med = (await open('gear?tab=meds', { game: 'playing', form: 'narrow' })).text; assert.ok(med.indexOf('What is wrong?') > med.indexOf('Show the shop') && med.indexOf('What is wrong?') < med.indexOf('Drug level in your blood'), med);
  const gun = (await open('gear?tab=weapons', { game: 'playing', form: 'narrow' })).text; assert.ok(gun.indexOf('How far away do you fight?') < gun.indexOf('Take with it'), gun);
});
test('what nobody knows of a pen is said, and air is no injury', { skip }, async () => {
  const page = await open('gear?tab=meds', { game: 'playing' }); assert.doesNotMatch(page.region('left'), /Not known for/); await page.press('No air'); assert.match(page.region('left'), /Not known for the OxyPen\./); assert.doesNotMatch(page.region('left'), /heals the injury/);
});
test('two shops in one place are told apart', { skip }, async () => {
  const find = await open('gear?tab=tools&list=guns', { game: 'playing' }); const mag = find.data.open.kinds.flatMap((k) => k.rows).find((r) => r.name.startsWith('CQ7 Rifle Magazine')); const page = await open(['gear', { id: mag.id }], { game: 'playing' });
  for (const name of ['CenterMass', 'Cubby Blast']) assert.ok(page.text.includes(name), `${name} in ${page.text}`);
});
test('how many: nothing wrong is written down as 1', { skip }, async () => {
  for (const [typed, saved] of [['0', false], ['-5', false], ['abc', false], ['3', 3]]) {
    const page = await open('gear?id=item|cq7 rifle', { game: 'playing', before: () => {} }); await page.press('More'); await page.press('Write down where I leave it'); await page.type('How many', typed); await page.press('Write it down').catch(() => {});
    const lies = page.api.stash().filter((s) => s.entryId === 'item|cq7 rifle'); assert.deepEqual(lies.map((s) => s.amount), saved ? [saved] : [], typed);
  }
});
