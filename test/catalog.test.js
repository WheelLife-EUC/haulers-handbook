const test = require('node:test');
const assert = require('node:assert/strict');
const { buildCatalog } = require('../src/data/catalog');
const { buildPlaces } = require('../src/data/places');
const { raw, NOW, O3, O6 } = require('./fixture.cjs');

const cat = () => buildCatalog(raw(), NOW);
const named = (c, n) => c.list.filter((e) => e.name === n);

test('joins the three sources by uuid into one entry', () => {
  const c = cat();
  assert.equal(named(c, 'Omnisky III Cannon').length, 1);
  const e = c.byId.get(O3);
  assert.equal(e.buy[0].price, 15461);
  assert.equal(e.cstoneId, O3);
  assert.equal(e.size, 1);
  assert.equal(e.blueprintId, 'bp1');
  assert.equal(e.category, 'Guns');
});

test('joins by name when UEX has no uuid', () => {
  const list = named(cat(), 'LH86 Pistol');
  assert.equal(list.length, 1);
  assert.equal(list[0].cstoneId, 'cs-lh86');
});

test('a line break written out in a CStone name is no part of the name', () => {
  const r = raw();
  r.cstoneIndex.push({ id: 'cs-a', name: 'ForceFlex Undersuit First Legion\\n', Sold: 0 }, { id: 'cs-b', name: 'LH86 Pistol\\n', Sold: 0 }, { id: 'cs-c', name: 'Palatino Backpack\\nOverthrow', Sold: 0 });
  const c = buildCatalog(r, NOW);
  assert.deepEqual(c.list.filter((e) => /\\/.test(e.name)), []);
  assert.deepEqual(['ForceFlex Undersuit First Legion', 'Palatino Backpack Overthrow', 'LH86 Pistol'].map((n) => named(c, n).length), [1, 1, 1], 'and the last one is the pistol that is there already');
});

test('null and zero prices are not offers, and offers are sorted best first', () => {
  const [p] = named(cat(), 'LH86 Pistol');
  assert.deepEqual(p.buy.map((o) => o.price), [700]);
  assert.deepEqual(p.sell.map((o) => o.price), [410, 368]);
  assert.equal(cat().byId.get(O3).sell.length, 0);
});

test('null dates give an unknown age, not a crash', () => {
  assert.equal(cat().byId.get(O6).buy[0].updatedAt, null);
});

test('commodities are entries, and item rows for them merge in', () => {
  const list = named(cat(), 'Agricium');
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'commodity');
  assert.equal(list[0].sell.length, 2, 'one sell offer per terminal');
  assert.equal(list[0].sell[0].price, 9900);
  assert.equal(list[0].sell[1].demand, 30);
});

test('offers name the place and system', () => {
  const o = cat().byId.get(O3).buy[0];
  assert.equal(o.shop, 'CenterMass Area 18');
  assert.equal(o.place, 'Area 18, ArcCorp');
  assert.equal(o.system, 'Stanton');
});

test('saved CStone shops count as buy offers when UEX has none', () => {
  const r = raw();
  r.uexTerminals.push({ id: 300, name: 'Admin', star_system_name: 'Stanton', planet_name: 'microTech', city_name: 'New Babbage' });
  const [e] = named(buildCatalog(r, NOW), 'Aluminum Multi-Tool');
  assert.equal(e.buy[0].price, 1500);
  assert.equal(e.buy[0].system, 'Stanton');
  assert.equal(e.buy[0].place, 'New Babbage, microTech', 'the spot first, as with every other shop');
  assert.equal(e.buy[0].source, 'CStone');
});

test('a planet is written as the game and its map write it, in the shops of every list', () => {
  const r = raw();
  r.uexTerminals.push({ id: 300, name: 'Admin', star_system_name: 'Stanton', planet_name: 'MicroTech', city_name: 'New Babbage' }, { id: 301, name: 'Deltana', star_system_name: 'Stanton', planet_name: 'MicroTech', moon_name: 'CALLIOPE', outpost_name: 'Deltana' });
  r.uexCommodityPrices.push(...[300, 301].map((id_terminal) => ({ ...r.uexCommodityPrices[0], id_terminal, price_sell: 5 })));
  const said = (gameMap) => { const c = buildCatalog({ ...r, gameMap }, NOW); return [...named(c, r.uexCommodityPrices[0].commodity_name)[0].sell.filter((o) => o.price === 5), ...named(c, 'Aluminum Multi-Tool')[0].buy].map((o) => o.place).sort(); };
  assert.deepEqual(said({ places: [{ body: 'Planet', name: 'microTech', system: 'Stanton' }, { body: 'Moon', name: 'Calliope', system: 'Stanton' }] }), ['Deltana, Calliope', 'New Babbage, microTech', 'New Babbage, microTech']);
  assert.deepEqual(said(null), ['Deltana, CALLIOPE', 'New Babbage, MicroTech', 'New Babbage, MicroTech'], 'without the map as the list has it');
});

test('the way to a CStone shop is read as planet, place and rooms, and the place gets the name it has everywhere else', () => {
  const r = raw();
  const spot = (planet_name, more, star_system_name = 'Stanton') => r.uexTerminals.push({ id: 300 + r.uexTerminals.length, name: 'Admin', star_system_name, planet_name, ...more });
  spot('MicroTech', { city_name: 'New Babbage' });
  spot('Hurston', { moon_name: 'Aberdeen', outpost_name: 'HDMS-Norgaard' });
  spot('Hurston', { moon_name: 'Aberdeen', outpost_name: 'HDMS-Anderson' });
  spot('Crusader', { space_station_name: 'CRU-L5 Beautiful Glen Station' });
  spot('Crusader', { moon_name: 'Yela', space_station_name: 'Green Imperial Housing Exchange' });
  for (const system of ['Stanton', 'Nyx']) spot(null, { space_station_name: `Pyro Gateway (${system})` }, system);
  spot(null, { space_station_name: 'Levski' }, 'Nyx');
  r.uexOutposts = [{ id: 901, name: "Nam's Hub", star_system_name: 'Nyx', planet_name: 'Nyx I', moon_name: null }]; // on a new planet nobody has entered a shop yet
  r.uexStations = [{ id: 902, name: 'Far Station', star_system_name: 'Pyro', planet_name: 'Pyro V', moon_name: 'Vatra' }];
  const at = (location) => {
    r.cstonePages = { 'cs-only': { rows: [{ location, price: 1500, verifiedAt: NOW }] } };
    const [{ system, place, shop }] = named(buildCatalog(r, NOW), 'Aluminum Multi-Tool')[0].buy;
    return [system, place, shop];
  };
  // as CStone writes them
  assert.deepEqual(at("Stanton - CRU-L5 - Galleria - Samson & Son's"), ['Stanton', 'CRU-L5 Beautiful Glen Station, Crusader', "Galleria - Samson & Son's"]);
  assert.deepEqual(at('Stanton - ArcCorp - Area18 - Plaza - IO-North tower - Centermass'), ['Stanton', 'Area 18, ArcCorp', 'Plaza - IO-North tower - Centermass']);
  assert.deepEqual(at("Nyx - Levski - Sublevel 01 - Hangar transit - Teach's ship shop - Ship Shop"), ['Nyx', 'Levski', "Sublevel 01 - Hangar transit - Teach's ship shop - Ship Shop"]);
  // and as it may
  assert.deepEqual(at('Stanton - microTech - New Babbage - Shop'), ['Stanton', 'New Babbage, MicroTech', 'Shop']);
  assert.deepEqual(at('Stanton - Hurston - Aberdeen - HDMS-Norgaard - Shop'), ['Stanton', 'HDMS-Norgaard, Aberdeen', 'Shop']);
  assert.deepEqual(at('Stanton - Crusader - Yela - GrimHEX - Skutters'), ['Stanton', 'Grim HEX, Yela', 'Skutters']);
  assert.deepEqual(at('Nyx - Pyro Gateway - Shop'), ['Nyx', 'Pyro Gateway (Nyx)', 'Shop'], 'the one in that system');
  assert.deepEqual(at("Nyx - Nyx I - Nam's Hub - Shop"), ['Nyx', "Nam's Hub, Nyx I", 'Shop']);
  assert.deepEqual(at('Pyro - Pyro V - Vatra - Camp - Shop'), ['Pyro', 'Camp, Vatra', 'Shop']);
  // a place UEX doesn't know keeps its own name, and so does one that could be any of several
  assert.deepEqual(at('Stanton - Hurston - Aberdeen - New Outpost - Hall - Shop'), ['Stanton', 'New Outpost, Aberdeen', 'Hall - Shop']);
  assert.deepEqual(at('Stanton - Hurston - HDMS - Shop'), ['Stanton', 'HDMS, Hurston', 'Shop']);
  assert.deepEqual(at('Pyro - Levski - Shop'), ['Pyro', 'Levski', 'Shop']);
  // with no more than a planet, a system or a shop
  assert.deepEqual(at('Stanton - Hurston - Aberdeen - Shop'), ['Stanton', 'Aberdeen, Hurston', 'Shop']);
  assert.deepEqual(at('Stanton - Shop'), ['Stanton', '', 'Shop']);
  assert.deepEqual(at('Shop'), ['', '', 'Shop']);
});

test('ships carry prices and display copies are dropped', () => {
  const ships = named(cat(), 'Gladius');
  assert.equal(ships.length, 1);
  assert.equal(ships[0].kind, 'ship');
  assert.equal(ships[0].buy[0].price, 2381400);
  assert.equal(ships[0].rent[0].price, 50000);
});

test('amounts that the wiki adds up without rounding get into the catalog without the tail', () => {
  const c = buildCatalog({ wikiBlueprints: [{ uuid: 'b1', name: 'Parapet', type: 'Shield', ingredients: [{ name: 'Riccite', scu: 3.0999999999999996 }, { name: 'Laranite', scu: 0.11000000000000001 }, { name: 'Carinite', count: 4 }, { name: 'Tin', scu: 0.015 }] }] });
  assert.deepEqual(c.blueprints.get('b1').ingredients.map((i) => i.scu ?? i.count), [3.1, 0.11, 4, 0.015]);
});

test('something known only from a blueprint is still findable', () => {
  const [e] = named(cat(), 'Crafted Thing');
  assert.equal(e.blueprintId, 'bp2');
});

test('an empty set of sources builds an empty catalog', () => {
  assert.equal(buildCatalog({}, NOW).list.length, 0);
});

test('priceless copies of an item fold into the priced one', () => {
  const r = raw();
  r.wikiComponents.push({ uuid: 'copy', name: 'Omnisky III Cannon', type: 'WeaponGun', size: 1, requiredTags: ['NOPE'], metrics: [] });
  const c = buildCatalog(r, NOW);
  assert.equal(named(c, 'Omnisky III Cannon').length, 1);
  assert.equal(c.byId.get('copy').id, O3);
});

test('a craft ingredient with a cargo twin folds into the cargo entry', () => {
  const r = raw();
  r.wikiBlueprints.push({ uuid: 'bp3', outputUuid: 'alu-item', name: 'Aluminum', ingredients: [] });
  const list = named(buildCatalog(r, NOW), 'Aluminum');
  assert.deepEqual(list.map((e) => e.kind), ['commodity']);
});

const row = (price, days, terminal, extra = {}) => ({ id_item: 3, id_category: 18, id_terminal: terminal, price_buy: 0, price_sell: price, date_modified: Math.floor(NOW / 1000) - days * 86400, item_name: 'Fuse', item_uuid: '', ...extra });
test('reports older than 60 days rank after fresh ones and are marked', () => {
  const r = raw();
  r.uexItemPrices.push(row(900, 390, 107), row(100, 2, 12), row(80, 5, 75), row(0, 390, 90, { price_buy: 5 }), row(0, 1, 107, { price_buy: 50 }));
  const [e] = named(buildCatalog(r, NOW), 'Fuse');
  assert.deepEqual(e.sell.map((o) => [o.price, o.old]), [[100, false], [80, false], [900, true]]);
  assert.deepEqual(e.buy.map((o) => [o.price, o.old]), [[50, false], [5, true]]);
});
test('what most shops pay comes from three or more fresh reports', () => {
  const r = raw();
  r.uexItemPrices.push(row(131, 1, 107), row(4, 1, 12), row(4, 1, 75), row(900, 390, 90));
  const [e] = named(buildCatalog(r, NOW), 'Fuse');
  assert.equal(e.usualSell, 4);
  assert.equal(named(buildCatalog(r, NOW), 'LH86 Pistol')[0].usualSell, null, 'two reports are not enough to say "most"');
});
test('names that are only file codes are hidden, odd real names are not', () => {
  const r = raw();
  const names = ['mining_laser_gama_hyun_s1', 'item_NameMoth_Paint_Black_Black_Yellow', 'PH - eld_shirt_03_01_9tails01', 'Mug (01_a)', 'Badami Helmet Deadwood (01_02_01)'];
  r.cstoneIndex.push(...names.map((name, i) => ({ id: `code${i}`, name, Sold: 0 })));
  const c = buildCatalog(r, NOW);
  assert.deepEqual(names.map((n) => named(c, n).length), [0, 0, 0, 1, 1]);
});
test('a plus sign tells two parts apart', () => {
  const r = raw();
  r.wikiComponents.push({ uuid: 's1', name: 'Synergy', type: 'Shield', size: 1, requiredTags: [], metrics: [] }, { uuid: 's2', name: 'Synergy+', type: 'Shield', size: 1, requiredTags: [], metrics: [] });
  const c = buildCatalog(r, NOW);
  assert.equal(c.find('item', 'Synergy').id, 's1');
  assert.equal(c.find('item', 'Synergy+').id, 's2');
});
test('raw ore sells at its own refinery price, and a price of 1 is no price', () => {
  const r = raw();
  const t = Math.floor(NOW / 1000);
  r.uexCommodities.push({ id: 8, name: 'Quantainium (Raw)', kind: 'Mineral' });
  r.uexRawPrices = [{ commodity_name: 'Quantainium (Raw)', id_terminal: 90, price_sell: 55000, date_modified: t }, { commodity_name: 'Quantainium (Raw)', id_terminal: 12, price_sell: 1, date_modified: t }];
  const e = buildCatalog(r, NOW).find('commodity', 'Quantainium (Raw)');
  assert.deepEqual(e.sell.map((o) => [o.price, o.shop]), [[55000, 'Admin Ruin']]);
});
test('among old reports the newest comes first', () => {
  const r = raw();
  r.uexItemPrices.push(row(2672, 448, 107), row(1932, 65, 12));
  assert.deepEqual(named(buildCatalog(r, NOW), 'Fuse')[0].sell.map((o) => o.price), [1932, 2672]);
});

const things = { 'cs-only': { type: 'Hat', maker: 'Kastak Arms', isNew: true }, [O3]: { type: 'Ship gun', maker: 'Someone else' } };
test('what the game files know fills the blanks and never overrules the sites', () => {
  const c = buildCatalog({ ...raw(), applied: { things } }, NOW);
  const [tool] = named(c, 'Aluminum Multi-Tool');
  assert.deepEqual([tool.category, tool.maker, tool.isNew], ['Hat', 'Kastak Arms', true]);
  assert.match(tool.hay, /hat kastak arms/);
  assert.deepEqual([c.byId.get(O3).category, c.byId.get(O3).maker, c.byId.get(O3).isNew], ['Guns', 'Amon & Reese Co.', undefined]);
});
test('one ship under two spellings is one ship', () => {
  const r = raw();
  r.wikiVehicles.push(...[['s1', 'MISC Starlite'], ['s2', 'HM6 Ballista Snowblind'], ['s3', 'Argo ATLS GEO IKTI'], ['s4', 'HM6 Auxilia', { isNew: true, cargo: 2 }], ['s5', 'Nova'], ['s6', 'MISC Hull B']].map(([uuid, name, more]) => ({ uuid, name, slug: name.toLowerCase().replace(/ /g, '-'), maker: 'X', cargo: 0, ...more })));
  r.uexVehicles.push(...[[21, 'Starlite', 'MISC Starlite'], [22, 'Ballista Snowblind', 'Anvil Ballista Snowblind'], [23, 'ATLS IKTI GEO', 'Argo ATLS IKTI GEO'], [24, 'Auxilia', 'Anvil Auxilia'], [25, 'Nova Tank', 'Tumbril Nova Tank'], [26, 'Hull D', 'MISC Hull D']].map(([id, name, name_full]) => ({ id, name, name_full, uuid: null, scu: 0 })));
  r.uexVehicleBuy.push({ id_vehicle: 21, id_terminal: 107, price_buy: 5, date_modified: 1 });
  const c = buildCatalog(r, NOW);
  const ships = c.list.filter((e) => e.kind === 'ship').map((e) => e.name).sort();
  assert.deepEqual(ships, ['Argo ATLS GEO IKTI', 'Gladius', 'HM6 Auxilia', 'HM6 Ballista Snowblind', 'Hull D', 'MISC Hull B', 'MISC Starlite', 'Nova']);
  assert.equal(c.byId.get('s1').buy[0].price, 5);
  assert.equal(c.find('ship', 'Starlite').id, 's1', 'both names lead to it');
  assert.equal(c.byId.get('s4').cargo, 2, 'for a new ship the game files know more');
  assert.equal(c.byId.get('s4').isNew, true);
});
test('jobs that are switched off are kept apart, and the version of the newest patch comes along', () => {
  const r = { ...raw(), applied: { patch: '5.0.0', channel: 'HOTFIX', build: '5.0.205.51942', date: '2026-12-23', newer: true } };
  r.wikiMissions = [{ uuid: 'a', title: 'Open', released: true }, { uuid: 'b', title: 'Closed', released: false, off: true }, { uuid: 'c', title: 'Never was', released: false }];
  const c = buildCatalog(r, NOW);
  assert.deepEqual([c.missions.map((m) => m.uuid), c.off.map((m) => m.uuid)], [['a'], ['b']]);
  assert.deepEqual(c.versions.update, { patch: '5.0.0', channel: 'HOTFIX', build: '5.0.205.51942', date: '2026-12-23', newer: true });
  assert.equal(cat().versions.update, null);
});

const withShips = () => {
  const r = raw();
  r.cstoneIndex.push({ id: 'b6b59889', name: 'Aegis Gladius', Sold: 0 }, { id: 'zz', name: 'Aegis Gladius (BIS2950)', Sold: 0 }, { id: 'p1', name: 'Gladius Valiant Livery', Sold: 0 }, { id: 'p2', name: 'Aurora Paint Chips', Sold: 0 });
  return r;
};
test('a ship the shop list names with its maker is that ship, not one more item', () => {
  const c = buildCatalog(withShips(), NOW);
  assert.deepEqual(c.list.filter((e) => /gladius/i.test(e.name)).map((e) => [e.kind, e.name]).sort(), [['item', 'Gladius Valiant Livery'], ['ship', 'Gladius']]);
  assert.equal(c.find('ship', 'Aegis Gladius').id, 'b6b59889');
  const other = { ...raw(), cstoneIndex: [{ id: 'another-id', name: 'Aegis Gladius', Sold: 0 }] };
  assert.equal(buildCatalog(other, NOW).list.filter((e) => /gladius/i.test(e.name)).length, 1, 'the full name on UEX is enough');
  assert.deepEqual(c.byId.get('b6b59889').also.map((x) => x.name), ['Aegis Gladius', 'Aegis Gladius (BIS2950)']);
});
test('a livery is a ship paint even when no site says so', () => {
  const c = buildCatalog(withShips(), NOW);
  assert.deepEqual(['Gladius Valiant Livery', 'Aurora Paint Chips'].map((n) => named(c, n)[0].category), ['Ship paint', null]);
});
test('one maker has one name, and a ship the game files do not know gets its maker from the ship list', () => {
  const r = raw();
  r.wikiVehicles.push({ uuid: 'hull', name: 'Hull A', slug: 'hull-a', maker: 'Musashi Industrial and Starflight Concern' }, { uuid: 'odd', name: 'Oddity', slug: 'odd', maker: 'Unknown' });
  r.uexVehicles.push({ id: 20, name: 'Odyssey', name_full: 'MISC Odyssey', uuid: '', company_name: 'Musashi Industrial &amp; Starflight Concern' }, { id: 21, name: 'Oddity', name_full: 'Grey Oddity', uuid: 'odd', company_name: 'Grey&apos;s Market' });
  r.wikiComponents.push({ uuid: 'gun', name: 'Some Gun', type: 'WeaponGun', maker: 'Behring' }, { uuid: 'pen', name: 'Some Pen', type: 'Consumable', maker: 'Consumable' });
  const c = buildCatalog(r, NOW);
  const maker = (kind, name) => c.find(kind, name).maker;
  assert.deepEqual([maker('ship', 'Hull A'), maker('ship', 'Odyssey')], ['Musashi Industrial & Starflight Concern', 'Musashi Industrial & Starflight Concern']);
  assert.equal(maker('ship', 'Oddity'), "Grey's Market", 'a name beats "Unknown"');
  assert.deepEqual([maker('item', 'Some Gun'), maker('item', 'Some Pen')], ['Behring Applied Technology', null]);
});
test('a ship module is gear with a price, not one more ship', () => {
  const r = raw();
  r.uexVehicles.push({ id: 77, name: 'Retaliator Cargo Module - Bow', name_full: 'Aegis Retaliator Cargo Module - Bow', uuid: null, scu: 36, is_addon: 1 });
  r.uexVehicleBuy.push({ id_vehicle: 77, id_terminal: 107, price_buy: 900000, date_modified: NOW / 1000 - 3 * 86400, vehicle_name: 'Retaliator Cargo Module - Bow' });
  r.cstoneIndex.push({ id: 'mod', name: 'Retaliator Cargo Module - Bow', Sold: 0 });
  const c = buildCatalog(r, NOW);
  const [e, ...more] = named(c, 'Retaliator Cargo Module - Bow');
  assert.deepEqual([e.kind, e.category, e.buy[0].price, more.length], ['item', 'Ship module', 900000, 0]);
  assert.equal(c.find('ship', 'Retaliator Cargo Module - Bow'), null);
});
test('event jobs are kept apart too: nobody can tell from here whether the event is on', () => {
  const r = raw();
  r.wikiMissions = [{ uuid: 'a', title: 'Always there', released: true }, { uuid: 'b', title: 'Alliance Aid: Small Haul', released: true, event: true }, { uuid: 'c', title: 'Past event', released: false, off: true, event: true }];
  const c = buildCatalog(r, NOW);
  assert.deepEqual([c.missions, c.events, c.off].map((list) => list.map((m) => m.uuid)), [['a'], ['b'], ['c']]);
});
test('a switched-off copy of a job that is still offered is not listed', () => {
  const job = (uuid, title, faction, on) => ({ uuid, title, faction, released: on, off: !on });
  const r = { ...raw(), wikiMissions: [job('a', 'First Flight', 'Guide', true), job('b', 'First Flight', 'Guide', false), job('c', 'First Flight', 'Someone else', false), job('d', 'Gone', 'Guide', false)] };
  assert.deepEqual(buildCatalog(r, NOW).off.map((m) => m.uuid), ['c', 'd']);
});
test("jobs from the game's old list are kept apart, and left out where the newer list has the same job", () => {
  const job = (uuid, title, more) => ({ uuid, title, faction: 'Guide', released: true, ...more });
  const r = { ...raw(), wikiMissions: [job('a', 'Now'), job('b', 'Now', { older: true }), job('c', 'Then', { older: true }), job('d', 'Then', { older: true, event: true }), job('e', 'Ended', { released: false, off: true }), job('f', 'Ended', { older: true }), job('g', 'Then', { older: true, released: false, off: true })] };
  const c = buildCatalog(r, NOW);
  assert.deepEqual([c.missions, c.events, c.older, c.off].map((list) => list.map((m) => m.uuid)), [['a'], [], ['c', 'd'], ['e']], 'where the newer list has switched a job off, that is the better answer');
});
test('a job that the wiki lists twice, because its pages overlap while they are loaded, is one job', () => {
  const job = (uuid, title, more) => ({ uuid, title, faction: 'Guide', released: true, ...more });
  const c = buildCatalog({ ...raw(), wikiMissions: [job('a', 'Now'), job('a', 'Now'), job('b', 'Now'), job('c', 'Then', { older: true }), job('c', 'Then', { older: true }), job('d', 'Party', { event: true }), job('d', 'Party', { event: true })] }, NOW);
  assert.deepEqual([c.missions, c.events, c.older].map((list) => list.map((m) => m.uuid)), [['a', 'b'], ['d'], ['c']]);
});
test('a job with a blank for a giver has no giver', () => {
  const r = raw(); const job = (uuid, giver) => ({ uuid, title: `Job ${uuid}`, giver, faction: null, released: true, systems: [], hauling: [], reputation: [] });
  r.wikiMissions = ['<= UNINITIALIZED =>', '~mission(Contractor|BountyFrom)', 'N/A', 'Ruto'].map((g, i) => job(`g${i}`, g));
  assert.deepEqual(buildCatalog(r, NOW).missions.map((m) => m.giver), [null, null, null, 'Ruto']);
});
test('of two places with the same price the one reported last comes first', () => {
  const r = raw();
  r.uexItemPrices.push(row(100, 35, 107), row(100, 1, 12), row(100, 9, 75));
  assert.deepEqual(named(buildCatalog(r, NOW), 'Fuse')[0].sell.map((o) => o.shop), ['TDD Area 18', "Samson & Son's", 'CenterMass Area 18']);
});
test('cargo offers know their boxes, and a ship the largest one it takes', () => {
  const r = raw();
  r.uexCommodityPrices[0].container_sizes = '16,8,24';
  r.uexCommodityPrices[1].container_sizes = '1|2';
  r.uexVehicles[0].container_sizes = '1,2,4';
  r.uexVehicles.push({ id: 10, name: 'Cutter', name_full: 'Drake Cutter', uuid: null, scu: 4, container_sizes: null });
  const c = buildCatalog(r, NOW);
  const agri = c.find('commodity', 'Agricium');
  assert.deepEqual([agri.buy[0].boxes, agri.sell.find((o) => o.terminalId === 12).boxes, agri.sell.find((o) => o.terminalId === 90).boxes], [[8, 16, 24], [1, 2], []]);
  assert.deepEqual([c.find('ship', 'Gladius').box, c.find('ship', 'Cutter').box], [4, null]);
});
test('a ship part and a metal with the same name are two things, and so are two sizes that are crafted apart', () => {
  const r = raw();
  const part = (uuid, name, type, size) => ({ uuid, name, type, size, grade: 'C', requiredTags: [], metrics: [{ key: 'x', label: 'X', value: size }] });
  r.wikiComponents.push(part('cool', 'Aluminum', 'Cooler', 3), part('r2', 'BroadSpec', 'Radar', 2), part('r3', 'BroadSpec', 'Radar', 3), part('t1', 'Remote Turret', 'Turret', 1), part('t2', 'Remote Turret', 'Turret', 2));
  r.wikiBlueprints.push({ uuid: 'b2', outputUuid: 'r2', name: 'BroadSpec', ingredients: [] }, { uuid: 'b3', outputUuid: 'r3', name: 'BroadSpec', ingredients: [] });
  const c = buildCatalog(r, NOW);
  assert.deepEqual(named(c, 'Aluminum').map((e) => [e.kind, e.size, e.stats.length]), [['commodity', null, 0], ['item', 3, 1]]);
  assert.deepEqual(named(c, 'BroadSpec').map((e) => [e.size, e.blueprintId]).sort(), [[2, 'b2'], [3, 'b3']]);
  assert.equal(named(c, 'Remote Turret').length, 1, 'the versions that ships carry are no items of their own');
});
test('a tractor beam that goes in a scraper slot has no scraping numbers', () => {
  const r = raw();
  r.wikiComponents.push({ uuid: 'grip', name: 'ReadyGrip Tractor Module', type: 'SalvageModifier', subType: 'SalvageModifier_TractorBeam', size: 1, requiredTags: [], metrics: [{ key: 'speed', label: 'Scraping speed', value: 1 }] });
  assert.deepEqual(buildCatalog(r, NOW).byId.get('grip').stats, []);
});
test('what a cargo can do in the hold, and who takes it without asking', () => {
  const r = raw();
  Object.assign(r.uexCommodities[0], { is_explosive: 1, is_volatile_time: 1, is_volatile_qt: 0 });
  r.uexTerminals[1].is_nqa = 1;
  const c = buildCatalog(r, NOW);
  assert.deepEqual(c.find('commodity', 'Agricium').risks, ['It becomes unstable with time.', 'It can explode in your hold.']);
  assert.deepEqual(c.find('commodity', 'Aluminum').risks, []);
  assert.deepEqual(c.find('commodity', 'Agricium').sell.map((o) => !!o.stolen), [false, true]);
});
test('two stations go by the name on the map in the game', () => {
  const r = raw();
  Object.assign(r.uexTerminals[3], { space_station_name: 'Green Imperial Housing Exchange', planet_name: 'Crusader', moon_name: 'Yela' });
  assert.equal(buildCatalog(r, NOW).find('commodity', 'Agricium').sell[0].place, 'Grim HEX, Yela');
});
test('a price with the id of another thing goes to the thing it names', () => {
  const r = raw();
  const price = (id_terminal, price_buy, item_name, item_uuid) => ({ id_category: 32, id_terminal, price_buy, date_modified: NOW / 1000 - 86400, item_name, item_uuid });
  r.wikiComponents.push({ uuid: 'axiom', name: 'Axiom L-22 Repeater', type: 'WeaponGun', size: 4, metrics: [{ key: 'dps', label: 'DPS', value: 900, better: 'high' }] });
  r.cstoneIndex.push({ id: 'coda', name: 'Coda Pistol', Sold: 1 }, { id: 'coda-mod', name: 'Coda Pistol (Modified)', Sold: 0 }, { id: 'buzz', name: 'SW16BR1 “Buzzsaw” Repeater', Sold: 1 });
  r.uexItemPrices.push(price(12, 112130, 'Axiom L-22 Repeater', O3), price(12, 946, 'Coda Pistol', 'coda-mod'), price(12, 5, 'SW16BR1', 'buzz'));
  const c = buildCatalog(r, NOW);
  assert.deepEqual([c.byId.get(O3).name, c.byId.get(O3).buy.map((o) => o.price)], ['Omnisky III Cannon', [15461]], "the other gun's price is not listed under this one");
  const [axiom] = named(c, 'Axiom L-22 Repeater');
  assert.deepEqual([axiom.id, axiom.size, axiom.buy[0].price], ['axiom', 4, 112130]);
  assert.deepEqual(named(c, 'Coda Pistol').map((e) => [e.id, e.uuid, e.cstoneId, e.buy.length]), [['coda', 'coda', 'coda', 1]]);
  assert.equal(c.byId.get('buzz').name, 'SW16BR1', 'a name that nothing else has is only another spelling');
});
test('a ship with modules is there once for each of them, with the cargo space it has then, and other copies of its name are not', () => {
  const r = raw();
  const ship = (uuid, slug, cargo, medical = null) => ({ uuid, name: 'Galaxy', slug, maker: 'Roberts Space Industries', cargo, medical, status: 'flight-ready' });
  r.wikiVehicles.push(ship('g-med', 'rsi-galaxy-temp-medical', 68, 'T3'), ship('g', 'rsi-galaxy', 64), ship('g-cargo', 'rsi-galaxy-temp-cargo', 720), ship('g-show', 'rsi-galaxy-display', 64));
  r.uexVehicles.push({ id: 90, name: 'Galaxy', name_full: 'RSI Galaxy', uuid: '', scu: 468, pad_type: 'XL', container_sizes: '1,2,4,8,16,24,32' }, { id: 213, name: 'Galaxy Cargo Module', name_full: 'RSI Galaxy Cargo Module', uuid: null, scu: 0, is_addon: 1 });
  r.uexVehicleBuy.push({ id_vehicle: 90, id_terminal: 107, price_buy: 40000000, date_modified: 5 });
  const c = buildCatalog(r, NOW);
  assert.deepEqual(c.list.filter((e) => e.kind === 'ship' && /Galaxy/.test(e.name)).map((e) => [e.id, e.name, e.cargo, e.box, e.pad, e.moduleOf ?? null, e.buy.length]).sort(), [
    ['g', 'Galaxy', 64, 32, 'XL', null, 1], ['g-cargo', 'Galaxy with cargo module', 720, 32, 'XL', 'g', 0], ['g-med', 'Galaxy with medical module', 68, 32, 'XL', 'g', 0]]);
  assert.deepEqual(c.byId.get('g').modules, [{ id: 'g', name: 'No module', cargo: 64 }, { id: 'g-cargo', name: 'Cargo module', cargo: 720 }, { id: 'g-med', name: 'Medical module', cargo: 68 }]);
  assert.equal(c.find('ship', 'Galaxy').id, 'g');
});
test('two ships that UEX lists under one id stay two ships, each with its own prices', () => {
  const r = raw();
  const ship = (uuid, name, cargo) => ({ uuid, name, slug: name.toLowerCase().replace(/ /g, '-'), maker: 'Esperia', cargo });
  r.wikiVehicles.push(ship('p', 'Prowler', 0), ship('pu', 'Prowler Utility', 32));
  r.uexVehicles.push({ id: 149, name: 'Prowler', name_full: 'Esperia Prowler', uuid: 'p', scu: 0 }, { id: 262, name: 'Prowler Utility', name_full: 'Esperia Prowler Utility', uuid: 'p', scu: 32 });
  r.uexVehicleBuy.push({ id_vehicle: 149, id_terminal: 107, price_buy: 18711000, date_modified: 5 }, { id_vehicle: 262, id_terminal: 107, price_buy: 16839000, date_modified: 6 });
  r.uexVehicleRent.push({ id_vehicle: 262, id_terminal: 107, price_rent: 336780, date_modified: 6 });
  const c = buildCatalog(r, NOW);
  const facts = (id) => { const e = c.byId.get(id); return [e.fullName, e.cargo, e.buy.map((o) => o.price), e.rent.length]; };
  assert.deepEqual([facts('p'), facts('pu')], [['Esperia Prowler', 0, [18711000], 0], ['Esperia Prowler Utility', 32, [16839000], 1]]);
});
test("the game's own number for the hold counts before the one UEX has typed in", () => {
  const r = raw();
  r.wikiVehicles.push({ uuid: 'a2', name: 'A2 Hercules', slug: 'a2', cargo: 216 }, { uuid: 'golem', name: 'Golem', slug: 'golem', cargo: 0, ore: 32 }, { uuid: 'new', name: 'Newcomer', slug: 'new', cargo: null });
  r.uexVehicles.push({ id: 14, name: 'A2 Hercules', uuid: 'a2', scu: 234 }, { id: 251, name: 'Golem', uuid: 'golem', scu: 32 }, { id: 300, name: 'Newcomer', uuid: 'new', scu: 12 });
  const c = buildCatalog(r, NOW);
  assert.deepEqual(['a2', 'golem', 'new'].map((id) => c.byId.get(id).cargo), [216, 0, 12]);
});
test('every offer knows its place by the id that the list of places has for it', () => {
  const r = raw();
  const place = (id, name, planet_name, more) => ({ id, name, star_system_name: 'Stanton', planet_name, is_available_live: 1, is_decommissioned: 0, ...more });
  r.uexCities = [place(1, 'Area 18', 'ArcCorp'), place(2, 'New Babbage', 'microTech')];
  r.uexStations = [place(4, 'Ruin Station', 'Pyro VI', { star_system_name: 'Pyro', is_decommissioned: 1 })];
  r.uexOutposts = [place(7, "Samson & Son's", 'Hurston'), place(8, 'Rayari Deltana', 'microTech')];
  r.uexPoi = [place(7, 'Old Mine', 'Hurston'), place(9, "Samson & Son's", 'Hurston')];
  const [center, tdd, samson, ruin] = r.uexTerminals;
  Object.assign(center, { id_city: 1, id_space_station: 0, id_outpost: 0, id_poi: 0 });
  Object.assign(tdd, { id_city: 1 });
  Object.assign(samson, { id_city: 0, id_outpost: 0, id_poi: 9 });
  Object.assign(ruin, { id_space_station: 4 });
  const c = buildCatalog(r, NOW);
  const ids = (list) => list.map((o) => [o.shop, o.placeId]);
  assert.deepEqual(ids(c.byId.get(O3).buy), [['CenterMass Area 18', 'id_city:1']]);
  assert.deepEqual(ids(c.find('commodity', 'Agricium').buy), [["Samson & Son's", 'id_outpost:7']], 'a place in two of the lists goes by the id of the first');
  assert.deepEqual(ids(c.find('commodity', 'Agricium').sell).toSorted(), [['Admin Ruin', null], ['TDD Area 18', 'id_city:1']], 'one that is gone has no page');
  assert.deepEqual([ids(c.find('ship', 'Gladius').buy), ids(c.find('ship', 'Gladius').rent)], [[['CenterMass Area 18', 'id_city:1']], [['CenterMass Area 18', 'id_city:1']]]);
  assert.equal(c.find('item', 'Aluminum Multi-Tool').buy[0].placeId, 'id_city:2', 'shops of CStone too, by the name of the place');
  const known = new Set(buildPlaces(r).map((p) => p.id));
  for (const o of c.list.flatMap((e) => [...e.buy, ...e.sell, ...e.rent])) assert.ok(o.placeId === null || known.has(o.placeId), o.shop);
  assert.equal(cat().byId.get(O3).buy[0].placeId, null, 'without the lists of places nothing is made up');
});
test('cargo knows what a shop paid and asked on average before', () => {
  const r = raw();
  Object.assign(r.uexCommodityPrices[0], { price_buy_avg: 7940.6, price_sell_avg: 5 });
  Object.assign(r.uexCommodityPrices[1], { price_buy_avg: 0, price_sell_avg: 9120 });
  Object.assign(r.uexCommodityPrices[2], { price_sell_avg: 0 });
  Object.assign(r.uexItemPrices[0], { price_buy_avg: 9 });
  const c = buildCatalog(r, NOW);
  const { buy, sell } = c.find('commodity', 'Agricium');
  assert.deepEqual(buy.map((o) => [o.shop, o.usual]), [["Samson & Son's", 7941]]);
  assert.deepEqual(sell.map((o) => [o.shop, o.usual]), [['Admin Ruin', null], ['TDD Area 18', 9120]]);
  assert.equal(c.byId.get(O3).buy[0].usual, null, 'the price site keeps none for gear');
});
