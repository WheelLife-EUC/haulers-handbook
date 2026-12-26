const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { NOW, O3, O6 } = require('./fixture.cjs');
const { mission, world, make, patched, LIVE } = require('./world.cjs');
const temp = require('./temp.cjs');

test('works with nothing saved yet', async () => {
  const { s } = make({ data: {} });
  assert.deepEqual(s.api.search('gun'), []);
  assert.equal(s.api.home().routes.length, 0);
  assert.equal(s.api.boot().versions.game, null);
  assert.equal(s.api.entry('nope'), null);
  assert.equal(await s.api.entryMore('nope'), null);
});
test('search answers with short rows the screen can show as they are', () => {
  const [row] = make().s.api.search('omnisky iii');
  assert.equal(row.id, O3);
  assert.equal(row.what, 'Ship gun');
  assert.equal(row.buy.price, 15461);
  assert.equal(row.sell, null);
  assert.equal(row.hay, undefined);
});
test('an entry says where to trade it, what it is for and who wants it', () => {
  const { s } = make();
  const e = s.api.entry(s.api.search('agricium', { kind: 'commodity' })[0].id);
  assert.equal(e.sell[0].price, 9900);
  assert.deepEqual(e.usedIn.list.map((u) => [u.name, u.scu]), [['Omnisky III Cannon', 0.36]]);
  assert.deepEqual(e.wanted.map((w) => [w.title, w.scu, w.prize]), [['Arrive to System', 5, 'Omnisky III Cannon']]);
  assert.equal(e.ore, 'agricium');
  assert.equal(e.profit, 1500, 'best fresh sell price that still has demand, minus best fresh buy');
  assert.equal(e.profitAt, Math.min(...[e.sell, e.buy].map((list) => list.find((o) => !o.old).updatedAt)), 'as old as the older of the two');
  assert.equal(s.api.entry(O3).blueprint.uuid, 'bp1');
  assert.equal(s.api.entry(O3).prizeFor[0].title, 'Arrive to System');
});
test('a thing Wikelo only gives by chance says so, and one more trade is one trade', () => {
  const r = world();
  const lucky = (uuid) => ({ uuid, wants: [{ name: 'Agricium', uuid: null, count: null, scu: 2 }], gives: [{ name: 'Omnisky III Cannon', uuid: O3, count: 1 }], wrecks: [], after: [], sets: [{ rare: false, items: [{ name: 'Omnisky VI Cannon', uuid: O6, count: 1 }] }, { rare: true, items: [{ name: 'Omnisky III Cannon', uuid: O3, count: 9 }] }] });
  r.wikiMissions.push(mission('w-luck', 'Very Hungry', { faction: 'Wikelo Emporium' }));
  r.wikiJobs['w-luck'] = lucky('w-luck');
  const { s } = make({ data: r });
  const prizes = Object.fromEntries(s.api.entry(O3).prizeFor.map((t) => [t.title, t.luck]));
  assert.deepEqual(prizes, { 'Arrive to System': null, 'Very Hungry': { of: 1, rare: true } });
  const id = s.api.search('agricium', { kind: 'commodity' })[0].id;
  assert.deepEqual(s.api.entry(id).wanted.map((w) => w.prize), ['Omnisky III Cannon', 'a random prize']);
  assert.ok(s.card(id).notes.some((n) => /and in 1 more trade$/.test(n)), s.card(id).notes.join(' | '));
});
test('a ship the game files hold is in the game, one that is only announced is not', () => {
  const r = world();
  r.wikiVehicles.push({ uuid: 'exec', name: 'Corsair PYAM Exec', slug: 'exec', maker: 'Drake', status: null }, { uuid: 'plan', name: 'Someday', slug: 'plan', maker: 'Drake', status: 'in-concept' });
  r.uexVehicles.push({ id: 30, name: 'Kraken', name_full: 'Drake Kraken', uuid: '', is_concept: 1, scu: 0 });
  const { s } = make({ data: r });
  assert.deepEqual(Object.fromEntries(s.api.ships().rows.map((x) => [x.name, x.flying])), { 'Corsair PYAM Exec': true, Gladius: true, Kraken: false, Someday: false });
});
test('CStone is only asked when UEX has no shop, and only once', async () => {
  const { s, calls } = make({ net: { fetchCstonePage: async () => [{ location: 'Stanton - microTech - New Babbage - Shop', price: 1500, verifiedAt: NOW }], wikiDetail: async () => ({ description: { en_EN: 'A tool.' }, web_url: 'https://x/y' }) } });
  const id = s.api.search('multi-tool')[0].id;
  assert.equal((await s.api.entryMore(id)).buy[0].price, 1500);
  await s.api.entryMore(id);
  assert.equal(calls.filter((c) => c[0] === 'fetchCstonePage').length, 1);
  assert.equal(s.api.search('multi-tool')[0].buy.price, 1500, 'the list knows it too');
  await s.api.entryMore(O3);
  assert.equal(calls.filter((c) => c[0] === 'fetchCstonePage').length, 1);
});
test('what CStone says is sold in some room of a place stands on the page of that place, as soon as it is known', async () => {
  const r = world();
  r.uexStations = [{ id: 7, name: 'Ruin Station', planet_name: 'Pyro VI', star_system_name: 'Pyro', is_available_live: 1, is_visible: 1 }];
  const { s } = make({ data: r, net: { fetchCstonePage: async () => [{ location: 'Pyro - Pyro VI - Ruin Station - Galleria - Shop', price: 1500, verifiedAt: NOW }] } });
  const { id } = s.api.places({ q: 'Ruin Station' }).rows[0];
  const sold = () => s.api.place(id).gearBuy.map((x) => [x.name, x.offer.shop, x.offer.price]).filter(([name]) => name === 'Aluminum Multi-Tool');
  assert.deepEqual(sold(), []);
  await s.api.entryMore(s.api.search('multi-tool')[0].id);
  assert.deepEqual(sold(), [['Aluminum Multi-Tool', 'Galleria - Shop', 1500]]);
});
test('a site that is down gives a message, not a crash', async () => {
  const { s } = make();
  const got = await s.api.entryMore(O3);
  assert.equal(got.buy[0].price, 15461);
  assert.match(got.errors[0], /site is down/);
});
test('ship parts come with upgrades that fit, set against the stock part', async () => {
  const ports = [{ name: 'gun', type: 'WeaponGun', editable: true, sizes: { min: 1, max: 2 }, compatible_types: [], equipped_item: { uuid: O3, name: 'Omnisky III Cannon' } }];
  const { s, calls } = make({ net: { wikiDetail: async () => ({ ports, images: [{ thumbnail_url: 'https://media.starcitizen.tools/a.png' }] }) } });
  const ship = s.api.ship('b6b59889');
  assert.equal(ship.buy[0].price, 2381400);
  const more = await s.api.shipMore('b6b59889');
  assert.equal(more.slots[0].stock.name, 'Omnisky III Cannon');
  assert.equal(more.image, 'https://media.starcitizen.tools/a.png');
  const ups = await s.api.upgrades('b6b59889', more.slots[0].id);
  assert.deepEqual(ups.map((u) => [u.name, u.isStock, u.metrics[0].verdict]), [['Omnisky VI Cannon', false, 'better'], ['Omnisky III Cannon', true, 'same']]);
  await s.api.shipMore('b6b59889');
  assert.equal(calls.length, 1);
});
test('blueprints show what you own, what they cost and what quality does', async () => {
  const { s } = make({ net: { wikiDetail: async () => ({ requirement_groups: [], unlocking_missions: [{ title: 'Deal with [TargetName]', chance: 1, web_url: 'https://x/missions/a-copy' }] }) } });
  s.api.setOwned('bp2', true);
  assert.deepEqual(s.api.blueprints({ show: 'owned' }).rows.map((b) => b.name), ['Crafted Thing']);
  assert.deepEqual(s.api.blueprints({ material: 'agricium' }).rows.map((b) => b.uuid), ['bp1']);
  const b = s.api.blueprint('bp1');
  assert.deepEqual(b.cost, { total: 8000, unknown: ['Hadanite'], updatedAt: NOW - 86400000 }, 'nobody sells a third of a box');
  assert.equal(b.shopPrice.price, 15461);
  const more = await s.api.blueprintMore('bp1');
  assert.equal(more.missions[0].uuid, 'm2', 'a copy of a job leads to the one in the list');
});
test('ore page: where it is, what it pays raw and refined', () => {
  const { s } = make();
  const o = s.api.ore('agricium');
  assert.equal(o.found[0].area, 'Yela');
  assert.equal(o.rawPrice, 3000);
  const r = s.api.refine('agricium', 32);
  assert.equal(r.methods[0].name, 'Dinyx Solventation');
  assert.equal(r.methods[0].better, 'refine');
  assert.equal(s.api.signature('7,770')[0].count, 2);
});
test('salvage screen: wreck areas and jobs ranked', () => {
  const v = make().s.api.salvage({ by: 'rep' });
  assert.equal(v.areas[0].derelicts[0].name, 'Caterpillar');
  assert.deepEqual(v.jobs.rows.map((r) => [r.title, r.gain]), [['Out of Salvage', 400]]);
});
test('missions: opening one gives tips now and details when they arrive', async () => {
  const { s } = make({ net: { wikiDetail: async () => ({ uuid: 'm2', blueprints: [{ drop_chance_percent: 25, items: [{ name: 'Omnisky III Cannon', uuid: O3 }] }], prerequisite_groups: [], starmap_locations: [{ name: 'Checkmate' }] }) } });
  const now = s.api.mission('m2');
  assert.equal(now.title, 'Deal with (target)');
  assert.equal(now.pay, 'Pay not listed');
  const more = await s.api.missionMore('m2');
  assert.deepEqual(more.pools[0], { chance: 25, items: [{ name: 'Omnisky III Cannon', entryId: O3, blueprintId: 'bp1', owned: false }] });
  assert.ok(more.tips.some((t) => /25% chance/.test(t.text)));
});
test('missions: with only what is saved here nobody on the web is asked', async () => {
  let at = NOW;
  const { s, calls } = make({ now: () => at, net: { wikiDetail: async () => ({ uuid: 'm2', blueprints: [], prerequisite_groups: [], starmap_locations: [{ name: 'Checkmate' }] }) } });
  const web = () => calls.filter(([name]) => name === 'wikiDetail').length;
  const before = await s.api.missionMore('m2', true);
  assert.deepEqual([before.unasked, before.error, before.places, web()], [true, null, [], 0]);
  await s.api.missionMore('m2');
  const after = await s.api.missionMore('m2', true);
  assert.deepEqual([after.unasked, after.places, web()], [false, ['Checkmate'], 1]);
  at += 100 * 86400000;
  const old = await s.api.missionMore('m2', true);
  assert.deepEqual([old.unasked, old.places, web()], [true, [], 1], 'too old to be shown without a word');
});
test('reputation: your number is remembered and the plan follows it', () => {
  const { s } = make();
  const [t] = s.api.repTracks();
  assert.deepEqual([t.rep, t.rank, t.next.name], [null, null, 'Jr. Contractor'], 'not told yet is not the same as none');
  s.api.setRep(t.id, 700);
  assert.equal(s.api.repPlan(t.id).need, 100);
  assert.equal(s.api.repTracks()[0].rep, 700);
});
test('anything on screen can become a goal, and ticks survive a restart', () => {
  const { s, dir } = make();
  const g = s.api.addGoalFrom('blueprint', 'bp1');
  s.api.addGoalFrom('wikelo', 'w1');
  s.api.addGoalFrom('rank', s.api.repTracks()[0].id);
  s.api.addGoalFrom('mission', 'm1');
  s.api.addGoalFrom('entry', O3);
  s.api.count(g.id, g.steps[1].id, 0.36);
  s.api.tick('worm', 'data', true);
  const again = createService({ dir, now: () => NOW, net: {} }).api.goals();
  assert.equal(again.own.length, 5);
  assert.equal(again.own.find((x) => x.id === g.id).steps[1].done, true);
  const worm = again.builtIn.find((x) => x.id === 'worm');
  assert.deepEqual([worm.begun, worm.steps.filter((x) => x.done).map((x) => x.id)], [true, ['data']]);
});
test('hover: names off the screen lead to a card, for gear, cargo and jobs alike', () => {
  const { s } = make();
  const at = (text) => s.identify([{ text, x: 10, y: 10, w: 100, h: 20 }], { x: 20, y: 20 });
  const gun = s.card(at('Omnisky III Cannon').id);
  assert.equal(gun.buy.price, 15461);
  assert.deepEqual(gun.sell, []);
  const box = (title) => s.identifyBox([title, 'Volume: 756000 uSCU', 'Item Type: Laser Cannon', 'Manufacturer: Kroneg', 'Size: 3'].map((text, i) => ({ text, x: 10, y: 10 + i * 28, w: text.length * 10, h: 20 })));
  assert.equal(box('Omnisky III Cannon').id, gun.id);
  assert.deepEqual([box('Aegis Gladius').id, box('Aegis Gladius').title], [null, 'Aegis Gladius'], 'no ship lies in an inventory: this is one of its liveries, and the rest of the name was missed');
  const ore = s.card(at('Agricium 12 SCU').id);
  assert.equal(ore.sell[0].price, 9500, 'Area 18, as its page says: the 9,900 at Ruin Station are for a shop that is full');
  assert.ok(ore.notes.some((n) => /Wikelo/.test(n)));
  assert.equal(s.card(at('Out of Salvage').id).kind, 'mission');
  assert.equal(at('Random words here'), null);
});
test('hover: to try the looks of the panel there is Agricium, or else any cargo that somebody buys', () => {
  const sample = (stays = () => true) => {
    const data = world();
    for (const name of ['uexCommodityPrices', 'uexItemPrices', 'uexRawPrices']) data[name] = data[name].filter((p) => stays(p.commodity_name ?? p.item_name));
    return make({ data }).s.sample();
  };
  const [agricium, other] = [sample(), sample((name) => name !== 'Agricium')];
  assert.deepEqual([agricium.id, agricium.sell[0].price], ['commodity|agricium', 9500], 'the one that pays 9,900 is full');
  assert.deepEqual([other.kind, other.id === agricium.id, other.sell.length > 0], ['commodity', false, true]);
  assert.equal(sample(() => false), null);
  assert.equal(make({ data: {} }).s.sample(), null);
});
test('the cargo price list holds every cargo once, dearest first, with the profit per unit', () => {
  const list = make().s.api.cargo();
  assert.ok(list.length > 0 && list.every((r) => r.kind === 'commodity'));
  assert.equal(new Set(list.map((r) => r.id)).size, list.length);
  const prices = list.map((r) => r.sell?.price ?? -1);
  assert.deepEqual(prices, [...prices].sort((a, b) => b - a));
  assert.ok(list.every((c) => (c.profit == null) === (c.profitAt == null)), 'a profit says how old its prices are');
});
test('a place says what it buys from you and what is worth buying there', () => {
  const r = world();
  const [t] = r.uexTerminals;
  r.uexCities = [{ id: 7, name: 'Area 18', star_system_name: 'Stanton', planet_name: 'ArcCorp', is_available_live: 1 }];
  r.uexTerminals = r.uexTerminals.map((x) => ({ ...x, city_name: x === t ? 'Area 18' : 'Lorville', space_station_name: null, outpost_name: null, moon_name: null, planet_name: 'ArcCorp', star_system_name: 'Stanton' }));
  const { s } = make({ data: r });
  const p = s.api.place('id_city:7');
  assert.equal(p.name, 'Area 18');
  const all = [...p.cargoSell, ...p.cargoBuy, ...p.gearBuy, ...p.gearSell];
  assert.ok(all.length > 0);
  assert.ok(all.every((x) => x.offer.place.startsWith('Area 18')), 'only offers from this place');
  for (const x of p.cargoBuy) if (x.best) assert.ok(!x.best.place.startsWith('Area 18'), 'the best place to sell on is somewhere else');
  assert.equal(s.api.place('nope'), null);
});
test('refreshing rebuilds everything and tells the screens once', async () => {
  const seen = [];
  const { s } = make({ net: { refresh: async (store) => { const r = world(); r.uexItemPrices[0].price_buy = 9; store.write('uexItemPrices', r.uexItemPrices); return [{ name: 'uexItemPrices', label: 'x', ok: true, fetched: true, error: null }, { name: 'uexVersion', label: 'v', ok: false, fetched: false, error: 'site is down' }]; } } });
  s.on('data', (d) => seen.push(d));
  await Promise.all([s.api.refresh(), s.api.refresh()]);
  assert.equal(seen.length, 1);
  assert.equal(s.api.entry(O3).buy[0].price, 9);
  assert.equal(s.api.sources().find((x) => x.name === 'uexVersion').error, 'site is down');
});
test('somebody who fails at the news stops neither the others nor whoever made the change', (t) => {
  const { s } = make();
  const said = t.mock.method(console, 'error', () => {});
  const heard = [];
  s.on('book', () => { heard.push('one'); throw new Error('its window is gone'); });
  s.on('book', () => heard.push('two'));
  s.api.setNotes('hi');
  assert.deepEqual([s.api.home().notes, heard, said.mock.callCount()], ['hi', ['one', 'two'], 1]);
});
test('trade uses the saved ship and budget unless told otherwise', () => {
  const { s } = make();
  s.api.setSettings({ scu: 2, budget: 1000000 });
  assert.equal(s.api.routes().rows[0].scu, 2);
  assert.equal(s.api.routes({ scu: 10 }).rows[0].scu, 10);
});
test('junk from outside is answered with nothing, never an exception', async () => {
  const { s } = make();
  for (const [name, fn] of Object.entries(s.api)) {
    if (/^(add|remove|restoreStash|refresh|set|tick|check|count|pin|hangar)/i.test(name)) continue; // those that write something down say what is missing
    for (const junk of [undefined, null, 'nope', 5]) await fn(junk);
  }
});

// --- The newest patch laid over the wiki ---
test('the helper says which patch its numbers are from, and what came with it', () => {
  const { s } = patched();
  assert.deepEqual(s.api.boot().versions, { game: '5.0.0', wiki: '4.10.3-LIVE.13165946', update: { patch: '5.0.0', channel: 'HOTFIX', build: '5.0.205.51942', date: '2026-12-23', newer: true } });
  const { news } = s.api.home();
  assert.deepEqual([news.patch, news.jobs, news.blueprints, news.trades, news.off], ['5.0.0', 3, 1, 1, 1]);
  assert.deepEqual(news.ships.map((x) => x.name).sort(), ['M60', 'Pelican']);
  assert.deepEqual(news.areas, [{ id: 'dump:Nyx1', name: 'Nyx I' }]);
  assert.deepEqual(Object.keys(news.ranks), ['less', 'more']);
  assert.ok(news.ranks.less > 0, 'ranks that got easier and those that got harder are told apart');
  assert.ok(s.api.sources().some((x) => x.name === 'gameUpdate' && /patch/i.test(x.label)));
});
test('to whoever is new everything is new, so the note about the last patch is only for those who were there before it', async () => {
  const start = (dir, net) => createService({ dir, now: () => NOW, net: { refresh: async () => [], ...net } });
  const says = (s) => [s.api.home().news?.patch ?? null, s.api.settings().newsSeen];
  const { dir, s: first } = patched();
  assert.deepEqual(says(first), ['5.0.0', '5.0.0'], 'as if they had read it');
  assert.equal(first.api.saved().find((r) => r.kind === 'settings').count, 0, 'and that is nothing they have set');
  await first.api.forget('settings');
  assert.deepEqual(says(first), ['5.0.0', '5.0.0'], 'what was read stays read');

  fs.writeFileSync(path.join(dir, 'settings.json'), '{ "onTop": true }');
  const older = start(dir);
  assert.deepEqual(says(older), ['5.0.0', '']);
  await older.api.forget('settings');
  assert.deepEqual(says(older), ['5.0.0', ''], 'whoever sets everything back is not new');
});
test('of a first start without the internet, and of lists that come one site after the other, the same is true', async () => {
  const from = createStore(path.join(patched().dir, 'cache'));
  const all = from.names();
  const bring = (store, names) => names.map((name) => { store.write(name, from.read(name).data); return { name, label: name, ok: true, fetched: true, error: null }; });
  const dir = temp();
  const heard = [];
  let turn = 0;
  const refresh = async (store, { onHost }) => {
    if (!turn++) return [{ name: 'gameUpdate', label: 'x', ok: false, fetched: false, silent: true, error: 'offline' }];
    if (turn > 2) { store.write('gameUpdate', { ...from.read('gameUpdate').data, patch: '5.1.0' }); return [{ name: 'gameUpdate', label: 'x', ok: true, fetched: true, error: null }]; }
    const early = bring(store, all.filter((name) => name !== 'gameUpdate'));
    onHost(early);
    return [...early, ...bring(store, ['gameUpdate'])];
  };
  const start = () => { const s = createService({ dir, now: () => NOW, net: { refresh } }); s.on('data', () => heard.push([s.api.home().news?.patch ?? null, s.api.boot().settings.newsSeen])); return s; };
  const offline = start();
  await offline.api.refresh();
  offline.api.setSettings({ onTop: true });
  const s = start();
  await s.api.refresh();
  await s.api.refresh();
  assert.deepEqual(heard, [[null, ''], [null, ''], ['5.0.0', '5.0.0'], ['5.1.0', '5.0.0']], 'the next patch is news to them too');
});
test('the list of new jobs holds as many as Home says, also those without the number it goes by', () => {
  const { s } = patched();
  const { rows, total } = s.api.missions({ show: 'new', by: 'pay' });
  assert.ok(rows.length > 0 && rows.every((r) => r.isNew));
  assert.equal(total, s.api.home().news.jobs);
  assert.equal(new Set(rows.map((r) => r.title)).size, total);
});
test('jobs can be cut to those that fit the time there is', () => {
  const { s } = patched({ more: [mission('quick', 'Quick one', { minutes: 10, rewardMax: 5 }), mission('slow', 'Slow one', { minutes: 200, rewardMax: 9 })] });
  const { rows } = s.api.missions({ by: 'pay', minutes: '15' });
  assert.ok(rows.some((r) => r.uuid === 'quick') && rows.every((r) => r.minutes <= 15));
  assert.ok(s.api.missions({ by: 'pay', minutes: 'soon' }).rows.length > 1, 'what is no number is no limit');
});
test('without an update nothing is called new', () => {
  const { s } = make();
  assert.equal(s.api.boot().versions.update, null);
  assert.equal(s.api.home().news, null);
  const same = patched({ info: { ...LIVE, newer: false } });
  assert.equal(same.s.api.home().news, null, 'the wiki has caught up');
});
test('an update made for another version of the wiki is left alone', () => {
  const { s } = patched({ info: { ...LIVE, fits: '4.9.0' } });
  assert.equal(s.api.boot().versions.update, null);
  assert.equal(s.api.mission('c-new'), null);
});
test('a new job is complete without asking the wiki', async () => {
  const { s, calls } = patched();
  const m = s.api.mission('c-new');
  assert.deepEqual([m.title, m.isNew, m.off, m.board], ['Used Power Plant Order', true, false, 'guild']);
  assert.deepEqual(m.check.checks.filter((c) => c.kind === 'rank').map((c) => [c.state, c.text]), [['ask', 'Jr. Contractor with Adagio Holdings, 350 points'], ['ask', 'Jr. Contractor with United Resource Workers, 650 points']], 'one word for it on every page');
  const more = await s.api.missionMore('c-new');
  assert.deepEqual(more.pools.map((p) => [p.chance, p.items.map((i) => i.name)]), [[50, ['Zapper', 'Model-K2 Rifle']]]);
  assert.equal(more.pools[0].items[1].blueprintId, 'b-rifle');
  assert.ok(more.tips.some((t) => /50% chance/.test(t.text)));
  assert.deepEqual([more.error, calls.length], [null, 0]);
});
test('an older job keeps what the wiki knows and takes the new blueprints', async () => {
  const { s } = patched({ net: { wikiDetail: async () => ({ uuid: 'c-old', blueprints: [], prerequisite_groups: [{ missions: [{ title: 'First job' }] }], starmap_locations: [{ name: 'Checkmate' }] }) } });
  const more = await s.api.missionMore('c-old');
  assert.deepEqual([more.places, more.pools], [['Checkmate'], []]);
  assert.ok(!more.tips.some((t) => /First job/.test(t.text)), 'the game files know best what comes first');
});
test('a switched-off job is left out of every list and still found by its name', () => {
  const { s } = patched();
  assert.ok(!s.api.missions({ by: 'name' }).rows.some((r) => r.uuid === 'c-gone'));
  const [hit] = s.api.missions({ by: 'name', q: 'gone hull' }).rows;
  assert.deepEqual([hit.uuid, hit.off], ['c-gone', true]);
  assert.equal(s.api.mission('c-gone').off, true);
  assert.ok(!s.api.repPlan('Adagio Holdings|FactionReputation').jobs.some((j) => j.uuid === 'c-gone'));
});
test("a job from the game's old list is in no list and no plan, and still found by its name", () => {
  const { s } = patched({ more: [mission('old', 'Guard duty', { older: true, rewardMax: 900000, minutes: 10, reputation: [{ faction: 'Adagio Holdings', amount: 5000, scope: 'FactionReputation' }] }), mission('oldev', 'Old event duty', { older: true, event: true, rewardMax: 5 })] });
  const ids = (o) => s.api.missions(o).rows.map((r) => r.uuid);
  assert.ok(!ids({ by: 'pay', events: true }).some((id) => id.startsWith('old')));
  assert.deepEqual([ids({ by: 'pay', q: 'guard duty' }), ids({ q: 'old event duty' })], [['old'], ['oldev']]);
  assert.deepEqual([s.api.mission('old').older, s.api.mission('old').check.miss], [true, 'probably no longer in the game']);
  assert.ok(!s.api.repPlan('Adagio Holdings|FactionReputation').jobs.some((j) => j.uuid === 'old'));
});
test('reputation a job gives leads to its ladder, if any job people can still find raises that one', () => {
  const gives = [{ faction: 'Headhunters', amount: 400, scope: 'FactionReputation' }, { faction: 'Hurston Dynamics', amount: 2000, scope: 'BountyHunter' }];
  const { s } = make({ data: { ...world(), wikiMissions: [...world().wikiMissions, mission('m-both', 'Evict Everybody', { reputation: gives, older: true })] } });
  assert.deepEqual(s.api.mission('m-both').rep.map((r) => [r.faction, r.label, r.amount, r.track]), [['Headhunters', 'Standing', 400, 'Headhunters|FactionReputation'], ['Hurston Dynamics', 'Bounty hunting', 2000, null]]);
  assert.ok(s.api.repTracks().some((t) => t.id === 'Headhunters|FactionReputation'));
});

test('an event job stays out of the rankings unless asked for, and says what it is', () => {
  const { s } = patched({ more: [mission('ev', 'Alliance Aid: Small Haul', { event: true, payAbout: 90000, minutes: 10, reputation: [{ faction: 'Adagio Holdings', amount: 5000, scope: 'FactionReputation' }] })] });
  const ids = (o) => s.api.missions(o).rows.map((r) => r.uuid);
  assert.ok(!ids({ by: 'pay' }).includes('ev'));
  assert.equal(ids({ by: 'pay', events: true })[0], 'ev');
  const [hit] = s.api.missions({ by: 'name', q: 'alliance aid' }).rows;
  assert.deepEqual([hit.uuid, hit.event, hit.off], ['ev', true, false]);
  assert.ok(s.api.mission('ev').check.checks.some((c) => c.kind === 'event' && c.state === 'ask'));
  assert.ok(!s.api.repPlan('Adagio Holdings|FactionReputation').jobs.some((j) => j.uuid === 'ev'));
  assert.equal(s.card('mission:ev').pay, 'About 90,000 aUEC', 'seen in the game, it is there right now');
});
test('jobs to do alone, and the ratings behind it', () => {
  const r = patched().s.api.missions({ by: 'name', solo: true });
  assert.ok(r.rows.every((x) => x.hard && x.hard.focus < 6));
});
test('reputation follows the new ladders', () => {
  const { s } = patched();
  const t = s.api.repTracks().find((x) => x.id === 'United Resource Workers|Guild');
  assert.deepEqual([t.label, t.members, t.ranks.map((r) => r.min)], ['Guild rank', ['Adagio Holdings'], [0, 650]]);
});
test('a new blueprint is complete without asking the wiki, and names the jobs that give it', async () => {
  const { s, calls } = patched();
  assert.deepEqual(s.api.blueprints({ show: 'new' }).rows.map((b) => [b.name, b.isNew]), [['Model-K2 Rifle', true]]);
  assert.equal(s.api.blueprint('b-rifle').isNew, true);
  const more = await s.api.blueprintMore('b-rifle');
  assert.equal(more.parts[0].name, 'Barrel');
  assert.deepEqual(more.missions, [{ title: 'Used Power Plant Order', from: 'Adagio Holdings', chance: 50, copies: 1, again: 0, of: 2, once: true, uuid: 'c-new', can: 'ask', miss: 'your rank not known yet and 4 more things', illegal: false }]); // `of`, `once` and `again`: how many are in that pool, whether the job comes only once, and how many of its versions come again
  assert.deepEqual(more.back, { seconds: '15 seconds', share: 0.5, items: [{ name: 'Agricium', scu: 0.05 }] });
  assert.deepEqual([more.error, calls.length], [null, 0]);
});
test('which jobs give an older blueprint comes from the new patch, the rest from the wiki', async () => {
  const { s } = patched({ net: { wikiDetail: async () => ({ requirement_groups: [{ name: 'Old part', children: [] }], unlocking_missions: [{ title: 'Long gone', chance: 1, web_url: 'https://x/missions/zz' }] }) } });
  const more = await s.api.blueprintMore('bp1');
  assert.deepEqual([more.parts[0].name, more.missions], ['Old part', []]);
});
test('a new ship shows its parts and text without asking the wiki', async () => {
  const { s, calls } = patched();
  const m60 = s.api.ships({ q: 'm60' }).rows[0];
  assert.deepEqual([m60.isNew, m60.flying], [true, true]);
  assert.equal(s.api.ship(m60.id).facts.armor, 883);
  const more = await s.api.shipMore(m60.id);
  assert.deepEqual([more.slots.length, more.description, more.error, calls.length], [5, 'A light fighter.', null, 0]);
  assert.equal(s.api.ship('u-old').facts.armor, 950);
});
test('new gear shows its numbers without asking the wiki', async () => {
  const { s, calls } = patched();
  const [rifle] = s.api.search('model-k2');
  assert.deepEqual([rifle.what, rifle.maker, rifle.isNew], ['Personal weapon', 'ASD', true]);
  const more = await s.api.entryMore(rifle.id);
  assert.equal(more.stats.find((x) => x.label === 'DPS').value, '154');
  assert.match(more.description, /A fast rifle/);
  assert.ok(calls.every((c) => c[0] !== 'wikiDetail'));
});
test('trades and mining places say what is new', () => {
  const { s } = patched();
  const flags = Object.fromEntries(s.api.wikelo().map((t) => [t.uuid, [t.isNew, t.changed]]));
  assert.deepEqual([flags['c-trade'], flags['c-wolf'], flags.w1], [[true, false], [false, true], [false, false]]);
  const nyx = s.api.areas({ q: 'nyx' }).find((a) => a.name === 'Nyx I');
  assert.deepEqual([nyx.isNew, nyx.groups[0].items[0].ground], [true, ['arid']]);
  assert.equal(s.api.ore('gold').found[0].ground[0], 'granite');
});
test('gear says where it turns up as loot, and what nobody lists says nothing', async () => {
  const { s } = patched();
  const [rifle] = s.api.search('model-k2');
  assert.equal(rifle.lootable, true, 'the game files know it better than the wiki');
  assert.deepEqual((await s.api.entryMore(rifle.id)).found, [{ where: 'Onyx Facilities', how: 'Loot crates', chance: 4 }]);
  assert.deepEqual((await s.api.entryMore(O3)).found, []);
  assert.deepEqual((await make().s.api.entryMore(O3)).found, [], 'before the loot list was ever loaded');
});
test('the hover card names the best place to find a thing that no shop deals in', () => {
  const { s } = patched();
  const [rifle] = s.api.search('model-k2');
  assert.ok(s.card(rifle.id).notes.includes('Found as loot: Onyx Facilities'));
});
test('hovering a ship by the name the game writes gives the ship, with what matters about it', () => {
  const data = world();
  Object.assign(data.wikiVehicles[0], { cargo: 0, crewMin: 1, crew: 1, shield: 2500, health: 3000, armor: 1200 });
  data.cstoneIndex.push({ id: 'b6b59889', name: 'Aegis Gladius', Sold: 0 });
  const { s } = make({ data });
  const { id } = s.identify([{ text: 'Aegis Gladius', x: 10, y: 10, w: 100, h: 20 }], { x: 20, y: 20 });
  assert.equal(id, 'b6b59889');
  const card = s.card(id);
  assert.deepEqual([card.kind, card.name, card.buy.price], ['ship', 'Gladius', 2381400]);
  assert.deepEqual(card.stats, [{ label: 'Cargo', value: 0, unit: ' SCU' }, { label: 'Shield', value: 2500 }, { label: 'Armor', value: 1200 }, { label: 'Hull', value: 3000 }]);
  assert.deepEqual([card.rent.price, card.rent.shop, card.notes], [50000, 'CenterMass Area 18', []], 'the panel says the rest, with the age of the price');
});

// --- Prices a player can act on ---
/** Agricium at a cheaper place that has nothing left. */
const soldOut = () => { const r = world(); r.uexCommodityPrices.push({ ...r.uexCommodityPrices[0], id_terminal: 90, price_buy: 5000, status_buy: 1 }); return r; };
test('the price to buy for is one from a shop that has some left', () => {
  const { s } = make({ data: soldOut() });
  const [r] = s.api.search('agricium', { kind: 'commodity' });
  assert.equal(r.buy.price, 8000);
  assert.equal(s.card(r.id).buy.price, 8000);
  assert.equal(s.api.entry(r.id).buy[0].price, 5000, 'its own page lists every shop');
});
test('the panel names each place to sell only once, with the best that is paid there', () => {
  const data = world();
  const [there] = data.uexCommodityPrices.filter((p) => p.id_commodity === 1 && p.id_terminal === 12);
  data.uexCommodityPrices.push({ ...there, id_terminal: 107, price_sell: there.price_sell }, { ...there, id_terminal: 75, price_sell: 9000 });
  const { s } = make({ data });
  const [{ id }] = s.api.search('agricium', { kind: 'commodity' });
  const { sell, sells } = s.card(id);
  assert.deepEqual(sell.map((o) => [o.price, o.place]), [[9500, 'Area 18, ArcCorp'], [9000, "Samson & Son's, Hurston"], [9900, 'Ruin Station, Pyro VI']], 'the first is the shop its page names, and Ruin Station is full');
  assert.equal(sells, 4, 'all reports still count');
  assert.equal(s.api.entry(id).sell.length, 4, 'and its own page lists every counter');
});
test('when no name fits, the closest ones come instead and say so', () => {
  const { s } = make();
  assert.deepEqual(s.api.search('agricium').map((r) => !!r.near), [false, false]);
  const near = s.api.search('agricum');
  assert.deepEqual([near[0].name, near.every((r) => r.near)], ['Agricium', true]);
  assert.deepEqual(s.api.search('agricum', { kind: 'ship' }), []);
});
test('gear that a shop buys, the best fresh price first', () => {
  const rows = make().s.api.sellable();
  assert.deepEqual(rows.map((r) => [r.name, r.sell.price, r.sell.old]), [['LH86 Pistol', 410, false], ['Omnisky VI Cannon', 9000, true]]);
});
test('the hover card warns of cargo that can blow up, and says what kind of job it is in plain words', () => {
  const r = world();
  Object.assign(r.uexCommodities[0], { is_explosive: 1 });
  r.wikiMissions.push(mission('b1', 'Catch the thief', { type: 'Bounty Hunter' }));
  const { s } = make({ data: r });
  const id = s.api.search('agricium', { kind: 'commodity' })[0].id;
  assert.deepEqual(s.api.entry(id).risks, ['It can explode in your hold.']);
  assert.deepEqual(s.card(id).risks, ['It can explode in your hold.']);
  assert.deepEqual(s.api.entry(O3).risks, []);
  assert.deepEqual(['b1', 'w1', 'm1'].map((x) => s.card(`mission:${x}`).line), ['Headhunters, bounty hunting', 'Wikelo Emporium', 'Headhunters, salvage']);
});
test('a trip fits the largest box of the chosen ship and starts where the player says', () => {
  const r = world();
  r.uexVehicles.push({ id: 30, name: 'Titan', name_full: 'Avenger Titan', uuid: 'titan', scu: 8, container_sizes: '1,2,4' });
  r.uexCommodityPrices[0].container_sizes = '8,16';
  const { s } = make({ data: r });
  const agri = (o) => s.api.routes({ scu: 30, budget: 1e9, ...o }).rows.filter((x) => x.commodity === 'Agricium').length;
  assert.equal(agri(), 1);
  s.api.setSettings({ shipId: s.api.cargoShips()[0].id, scu: 8 });
  assert.equal(agri(), 0, 'the seller has nothing smaller than 8 SCU');
  assert.deepEqual(s.api.starts(), [{ name: 'Hurston', system: 'Stanton', around: true }, { name: "Samson & Son's, Hurston", system: 'Stanton', around: false }]);
  s.api.setSettings({ shipId: '', scu: 30 });
  assert.deepEqual([agri({ start: 'Hurston' }), agri({ start: 'ArcCorp' })], [1, 0]);
});
test('a ship says what its own guns do and what is inside', async () => {
  const { s } = make({ net: { wikiDetail: async () => ({ ports: [], weaponry: { pilot_sustained_dps: 812.4 }, agility: { pitch: 65 }, seating: { beds: 1 }, weapon_storage: { slots_rifle: 4 }, vehicle_inventory: 2500000, msrp: 90 }) } });
  const { extras } = await s.api.shipMore('b6b59889');
  assert.deepEqual(extras, { guns: 812.4, turrets: null, turn: 65, bed: true, seats: null, rifles: 4, storage: 2.5, dollars: 90 });
});
test('a list of blueprints counts the jobs its page shows', async () => {
  const { s } = patched();
  for (const b of s.api.blueprints().rows.filter((x) => x.name !== 'Omnisky III Cannon')) assert.equal((await s.api.blueprintMore(b.uuid)).missions.length, b.missionCount, b.name);
  assert.deepEqual(s.api.blueprints({ show: 'jobs' }).rows.map((b) => [b.name, b.missionCount]), [['Model-K2 Rifle', 1], ['Zapper', 1]]);
});
test('what crafting saves needs a shop and a price for every material', () => {
  const r = world();
  r.wikiBlueprints[0].ingredients = [{ name: 'Agricium', uuid: null, scu: 0.36, count: null }];
  const saves = (data) => Object.fromEntries(make({ data }).s.api.blueprints().rows.map((b) => [b.name, [b.saves, b.old]]));
  assert.deepEqual(saves(r), { 'Crafted Thing': [null, null], 'Omnisky III Cannon': [15461 - 8000, NOW - 4 * 86400000] }, 'the number of makeOrBuy(), for whole boxes, with the date of the oldest price in it');
  assert.equal(saves(world())['Omnisky III Cannon'][0], null, 'Hadanite has no price');
});
test('blueprints go by name, by what they save, by time or by how many jobs give them', () => {
  const r = world();
  r.wikiBlueprints[0].ingredients = [{ name: 'Agricium', uuid: null, scu: 0.36, count: null }];
  const { s } = make({ data: r });
  const names = (sort) => s.api.blueprints({ sort, limit: 1 }).rows.map((b) => b.name);
  assert.deepEqual([names(), names('saves'), names('time'), names('jobs')], [['Crafted Thing'], ['Omnisky III Cannon'], ['Crafted Thing'], ['Omnisky III Cannon']]);
});
test('a blueprint that is there twice and the same in every way is one row, two sizes stay two', () => {
  const r = world();
  const twin = (uuid, extra = {}) => ({ uuid, outputUuid: `out-${uuid}`, name: 'Serac', seconds: 60, time: '1 minute', isDefault: false, missionCount: 0, type: 'Radar', ingredients: [], ...extra });
  r.wikiComponents.push(...[['s2', 2], ['s3', 3]].map(([id, size]) => ({ uuid: `out-${id}`, name: 'BroadSpec', type: 'Radar', size, requiredTags: [], metrics: [] })));
  r.wikiBlueprints.push(twin('t1'), twin('t2'), twin('s2', { name: 'BroadSpec' }), twin('s3', { name: 'BroadSpec' }));
  const { s } = make({ data: r });
  const rows = (q) => s.api.blueprints({ q }).rows.map((b) => [b.uuid, b.size]);
  assert.deepEqual([rows('serac'), rows('broadspec')], [[['t1', null]], [['s2', 2], ['s3', 3]]]);
  s.api.setOwned('t2', true);
  assert.deepEqual(s.api.blueprints({ q: 'serac', show: 'owned' }).rows.map((b) => b.uuid), ['t2'], 'owning either one counts');
});
test('the hover card always says that a job is illegal, however much else there is to say', () => {
  const r = world();
  const description = 'You will need a ship that can hold cargo. Bring a tractor beam. Bring a friend. Bring armor. Bring a gun.';
  r.wikiMissions.push(mission('x1', 'Rob the bank', { illegal: true, description }), mission('x2', 'Guard the bank', { description }));
  const { s } = make({ data: r });
  assert.deepEqual(['x1', 'x2'].map((x) => s.card(`mission:${x}`).illegal), [true, false]);
  assert.ok(!s.card('mission:x1').tips.some((t) => /illegal/.test(t)), 'and only once');
});
test('a job with brackets in its real name can be hovered, one with a blank in it cannot', () => {
  const r = world();
  r.wikiMissions.push(mission('n1', 'Salvager Needed (RMC)'), mission('n2', 'Bring down [TargetName] for good'));
  const { s } = make({ data: r });
  const seen = (text) => s.identify([{ text, x: 100, y: 100, w: 300, h: 20 }], { x: 110, y: 110 })?.id ?? null;
  assert.deepEqual([seen('Salvager Needed (RMC)'), seen('Bring down (target) for good')], ['mission:n1', null]);
});
test('a goal made from a job starts with everything that keeps the player from taking it', () => {
  const r = world();
  r.wikiMissions.push(mission('c1', 'Clean hands only', { crimeMax: 0 }));
  const { s } = make({ data: r });
  s.api.setCrime(3);
  assert.match(s.api.addGoalFrom('mission', 'c1').steps[0].text, /CrimeStat/);
});
test('places that only the star map has are found by searching and stay out of the plain list', () => {
  const at = (name, on, more = {}) => ({ name, system: 'Pyro', x: 1, y: 2, z: 0, on, ...more });
  const { s } = make({ data: { ...world(), gameMap: { drives: [{ name: 'Atlas', speed: 2e8, first: 1e6, second: 1e7, engage: 1e4, spool: 5, ships: [] }], places: [at('Farro Data Center II', 'Pyro IV'), at('Onyx Facility S1A1', 'Arial', { system: 'Stanton', hidden: true })] } } });
  const names = (o) => s.api.places(o).rows.map((p) => p.name);
  assert.ok(!names({}).some((n) => /Farro|Onyx/.test(n)));
  assert.deepEqual([s.api.places({}).more, names({ q: 'farro' }), names({ q: 'faro data centre' }), names({ q: 'onyx', system: 'Pyro' })], [2, ['Farro Data Center II'], ['Farro Data Center II'], []]);
  assert.deepEqual(names({ kind: 'Only on the star map' }), ['Farro Data Center II', 'Onyx Facility S1A1']);
  const p = s.api.place(s.api.places({ q: 'farro' }).rows[0].id);
  assert.deepEqual([p.name, p.around, p.hidden, p.cargoSell, p.goals.map((g) => g.id)], ['Farro Data Center II', 'Pyro IV', false, [], ['worm']]);
  assert.ok(s.api.place(s.api.places({ q: 'onyx' }).rows[0].id).goals.some((g) => g.id === 'onyx'));
});
test('small goods say what one piece should bring, because the price is for a whole SCU', () => {
  const { dump, labels } = require('./dump.cjs');
  const { makeUpdate } = require('../src/data/update');
  const r = world();
  const [cargo] = r.uexCommodityPrices.filter((x) => x.price_sell > 0);
  const files = dump(true);
  files.commodities.items = [{ displayName: cargo.commodity_name, capacityScu: 0.001 }];
  const { s } = make({ data: { ...r, gameUpdate: makeUpdate({ before: dump(), after: files, raw: r, labels, info: LIVE }) } });
  const id = s.api.search(cargo.commodity_name).find((x) => x.kind === 'commodity').id;
  const best = s.card(id).sell[0].price;
  assert.deepEqual(s.card(id).piece, { scu: 0.001, worth: best * 0.001 });
  assert.deepEqual(s.api.entry(id).piece, { scu: 0.001, worth: best * 0.001 });
  const other = make({ data: r }).s;
  assert.equal(other.card(id).piece, null);
});

// --- Without the game ---
test('as long as the player hasn\'t switched it on, starting the line to the game calls nobody', async () => {
  const { s } = make();
  await s.game.start();
  s.game.front(true);
  s.api.gameRetry();
  assert.deepEqual([s.api.game().state, s.api.game().on, s.api.game().now], ['off', false, null]);
  assert.ok(!process.getActiveResourcesInfo().some((x) => /TCP/.test(x)));
  s.game.stop();
});
test('where the player is only the game knows, so without it nothing says what this place pays', () => {
  const { s } = make();
  const { id } = s.api.search('agricium', { kind: 'commodity' })[0];
  assert.deepEqual([s.api.entry(id).here, s.card(id).here], [null, null]);
  assert.equal(s.card('mission:m1').here, undefined, 'a job is not for sale');
});
test('a page that comes behind its last copy is told to the window, and the try that is due because nobody answered stays due', async (t) => {
  const text = (words) => ({ title: 'Wikelo', url: 'https://starcitizen.tools/Wikelo', edited: null, sections: [{ level: 1, heading: null, text: words }] });
  const away = { name: 'uexCommodities', label: 'x', ok: false, fetched: false, silent: true, error: 'could not connect' };
  let send;
  const { s, dir } = make({ net: { fetchGuide: () => new Promise((yes) => { send = yes; }), refresh: async () => [away] } });
  const details = createStore(path.join(dir, 'details'), () => NOW - 8 * 86400000);
  details.write('guide-Wikelo', text('Old words.'), 'layout 3');
  await s.api.refresh();
  const heard = [];
  s.on('data', (d) => heard.push([d.offline, d.sources.length > 5]));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const got = s.api.guide('Wikelo');
  t.mock.timers.tick(3000);
  assert.deepEqual([(await got).sections[0].text, (await got).error, heard], ['Old words.', 'no answer yet', []]);
  send(text('New words.'));
  await new Promise(setImmediate);
  assert.deepEqual(heard, [[true, true]]);
  assert.equal((await s.api.guide('Wikelo')).sections[0].text, 'New words.');
});
test('without internet every page of the web says "offline" at once', async () => {
  const gone = async () => { throw Object.assign(new Error('could not connect to a.example'), { silent: true, cut: true }); };
  const { s } = make({ net: { wikiDetail: gone, fetchCstonePage: gone, fetchGuide: gone } });
  const cstone = s.api.search('multi-tool')[0].id;
  assert.deepEqual([(await s.api.guide('Wikelo')).error, (await s.api.missionMore('m2')).error, (await s.api.shipMore('b6b59889')).error, (await s.api.blueprintMore('bp1')).error, ...(await s.api.entryMore(cstone)).errors.slice(0, 1)], Array(5).fill('offline'));
});
test('a refresh is through before the old prices are on the disk, however busy that is, and the window hears that there are new ones', async (t) => {
  const row = (at, sell) => ({ id_terminal: 1, id_commodity: 1, commodity_name: 'Agricium', price_sell: sell, price_buy: 0, date_modified: at });
  let cache;
  const { s, dir } = make({ net: { refresh: async () => { cache.write('uexCommodityPrices', [row(NOW / 1000 - 60, 9000)]); return [{ name: 'uexCommodityPrices', label: 'x', ok: true, fetched: true }]; } } });
  cache = createStore(path.join(dir, 'cache'));
  let free;
  const { writeFile } = fs.promises;
  t.mock.method(fs.promises, 'writeFile', async (...o) => { await new Promise((yes) => { free = yes; }); return writeFile(...o); });
  const heard = [];
  for (const event of ['data', 'history']) s.on(event, () => heard.push(event));
  await s.api.refresh();
  const old = () => fs.existsSync(path.join(dir, 'history', 'cargo.json'));
  assert.deepEqual([heard.toSorted(), old()], [['data', 'history'], false]);
  for (let i = 0; i < 2000 && !free; i++) await new Promise((yes) => { setTimeout(yes, 5); });
  free();
  for (let i = 0; i < 2000 && !old(); i++) await new Promise((yes) => { setTimeout(yes, 5); });
  assert.equal(old(), true);
});
test('a site that failed behind a saved page is asked again after the next refresh', async () => {
  const { s, dir, calls } = make({ net: { refresh: async () => [] } });
  createStore(path.join(dir, 'details'), () => NOW - 86400000).write('ship-b6b59889', { slots: [], extras: null, image: null, description: 'as it was', url: null }, 'long ago');
  const looks = async () => { const got = await s.api.shipMore('b6b59889'); await new Promise(setImmediate); return [got.description, got.error, calls.filter(([name]) => name === 'wikiDetail').length]; };
  assert.deepEqual([await looks(), await looks()], [['as it was', null, 1], ['as it was', null, 1]]);
  await s.api.refresh();
  assert.deepEqual(await looks(), ['as it was', null, 2]);
});
