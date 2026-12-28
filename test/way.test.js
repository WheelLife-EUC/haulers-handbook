'use strict';
// The way there: which keys to press, where to land, which counter to go to, and what each thing brings.
const test = require('node:test');
const assert = require('node:assert/strict');
const { counterOf, several, thingWords } = require('../src/data/travel');
const { wayInside, waySpot } = require('../src/data/inside');
const howto = require('../src/data/coach/howto.json');
const { createService } = require('../src/service');
const { market, price, gear, AT, idOf, TERMINALS, NOW, DAY } = require('./market.cjs');
const { mission } = require('./world.cjs');

const [S, P] = ['Stanton', 'Pyro'];
const kinds = (w) => w.steps.map((s) => s.kind);
const texts = (w, kind) => w.lines.filter((l) => l.kind === kind).map((l) => l.text);
/** From the hangar to a counter, as the steps of a way begin with it. */
const walk = (place, counter) => [...wayInside({ place, counter }).how, 'Press F2, then 1, for the map of the place. It can guide you there.'];
/** To the freight elevator of a place, which loading and fetching begin with. */
const lift = (place) => waySpot(place, 'cargo').how;
const step = (w, kind, n = 0) => w.steps.filter((s) => s.kind === kind)[n];
/** Metal is cargo that four places buy, and Gun is gear that two shops buy. */
const trade = (more = {}) => market({
  prices: [price('Metal', 'arc', { sell: 100, room: 50 }), price('Metal', 'hur', { sell: 90, days: 3 }), price('Metal', 'samson', { sell: 80 }), price('Metal', 'ruin', { sell: 300, days: 2 }), ...(more.prices ?? [])],
  things: [gear('Gun', 'arc', { sell: 40 }), gear('Gun', 'tdd', { sell: 30 }), ...(more.things ?? [])], ...more.world,
});
const idIn = (w, name) => w.s.api.search(name).find((e) => e.name === name).id;

// ---- the steps

test('a way says one thing to do after the other, each with its keys and the help that explains it', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 12 } }], from: w.here });
  assert.deepEqual([kinds(got), got.n, got.of, got.seconds, got.jumps], [['route', 'fly', 'land', 'sell'], 1, 4, 60, 0]);
  assert.equal(got.title, 'Fly to ARC-L1 and sell for 1,200 aUEC');
  const [route, fly, land, sell] = got.steps;
  assert.deepEqual([route.title, route.how, route.help, route.keys, route.doneBy], ['Plan the route', ['Press F2, click ARC-L1 and press R.'], 'use-the-map', [{ action: 'Map', keys: 'F2' }, { action: 'Plan a route', keys: 'R' }], null]);
  assert.deepEqual([fly.title, fly.how, fly.help, fly.flight, fly.doneBy, fly.sign], ['Fly there', ['Hold B until NAV shows.', 'Point at the marker, hold left mouse.'], 'quantum-travel', { seconds: 60, minutes: 1, jumps: 0, here: false }, 'place', null]);
  assert.deepEqual([land.title, land.how, land.help, land.doneBy, land.sign], ['Land and store your ship', ['Press Left Alt + N near the station, follow the marker, hold N.', 'Then use a Fleet Manager terminal.'], 'land', 'landed', null]);
  assert.deepEqual([sell.title, sell.how, sell.help, sell.doneBy, sell.sign, sell.way], ['Sell in the station', [...walk(AT.arc, 'Admin office'), 'In the terminal, choose your ship as the source.'], 'sell-cargo', null, null, 'Admin office: 12 SCU Metal']);
});

test('the receipt names the counter, the amount, the price and the sum of each thing', () => {
  const w = trade();
  const [metal, gun] = ['Metal', 'Gun'].map((name) => idIn(w, name));
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [gun]: 3, [metal]: 12 } }], from: w.here });
  const rows = step(got, 'sell').lines;
  assert.deepEqual(rows.map((l) => [l.counter, l.amount, l.cargo, l.name, l.price, l.sum, l.updatedAt]), [['Admin office', 12, true, 'Metal', 100, 1200, NOW - DAY], ['Admin office', 3, false, 'Gun', 40, 120, NOW - DAY]]);
  assert.deepEqual([got.sum, got.oldest, got.stops[0].sum, got.title], [1320, NOW - DAY, 1320, 'Fly to ARC-L1 and sell for 1,320 aUEC']);
  assert.deepEqual(got.lines, [{ kind: 'age', stop: null, text: 'Check the price before you confirm.', updatedAt: NOW - DAY }]);
});

test('gear needs no stored ship, and it is sold from where it lies', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [idIn(w, 'Gun')]: 2 } }], from: w.here });
  assert.deepEqual([step(got, 'land').title, step(got, 'land').how, step(got, 'sell').how, step(got, 'sell').help], ['Land and store your ship', ['Press Left Alt + N near the station, follow the marker, hold N.'], [...walk(AT.arc, 'Admin office'), 'In the terminal, choose where the gear is.'], 'sell-found-gear']);
});

test('no more is sold than the place has room for, and what stays says why', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { id: metal, count: 60 } }], from: w.here });
  assert.deepEqual([step(got, 'sell').lines.map((l) => [l.amount, l.sum]), got.stops[0].left.map((l) => [l.name, l.amount, l.why])], [[[50, 5000]], [['Metal', 10, 'room']]]);
  const none = w.api.way({ stops: [{ place: AT.cru, system: S, sell: { [metal]: 5 } }], from: w.here });
  assert.deepEqual([kinds(none), none.title, none.sum, none.stops[0].left.map((l) => l.why)], [['route', 'fly', 'land', 'sell'], 'Nobody in Orison buys it', 0, ['no']], 'nobody is sent there to sell');
  assert.deepEqual(step(none, 'sell').how, ['Nobody has reported that they buy it there.']);
});

test('at the counter it says when they only take larger boxes, or have no room for any of it', () => {
  const { api, here } = market({ prices: [price('Elespo', 'arc', { sell: 100, boxes: '2,4' }), price('Elespo', 'hur', { sell: 90, boxes: '2,4', room: 1 })] });
  const how = (key) => { const got = api.way({ stops: [{ place: AT[key], system: S, sell: { 'commodity|elespo': key === 'arc' ? 1 : 9 } }], from: here }); return [step(got, 'sell').how, got.stops[0].left.map((l) => [l.amount, l.why, l.least])]; };
  assert.deepEqual([how('arc'), how('hur')], [[['They only take boxes of 2 SCU or larger.'], [[1, 'boxes', 2]]], [['It was reported to have no room for more.'], [[9, 'room', null]]]]);
});

test('a list, one thing with its amount, and the rows of "Sell what I have" all mean the same', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  const { single } = w.api.sellAll([{ id: metal, scu: 12 }], { from: w.here });
  const forms = [{ sell: { [metal]: 12 } }, { sell: { id: metal, count: 12 } }, { sell: [{ id: metal, amount: 12 }] }, { sell: [{ id: metal, scu: 12 }] }, { sold: single.sold }];
  for (const form of forms) assert.equal(w.api.way({ stops: [{ place: AT.arc, system: S, ...form }], from: w.here }).sum, 1200, JSON.stringify(form).slice(0, 60));
  for (const sell of [metal, true, undefined]) assert.equal(w.api.way({ stops: [{ place: AT.arc, system: S, sell }], from: w.here, amounts: { [metal]: 12 } }).sum, 1200, 'the amounts may stand beside the stops');
});

test('what is named beside the stops goes where it brings the most', () => {
  const w = trade();
  const [metal, gun] = ['Metal', 'Gun'].map((name) => idIn(w, name));
  const got = w.api.way({ stops: [{ place: AT.arc, system: S }, { place: AT.hur, system: S }], from: w.here, amounts: { [metal]: 55, [gun]: 1 } });
  assert.deepEqual(got.stops.map((x) => [x.short, x.sum, x.left]), [['ARC-L1', 5040, []], ['HUR-L1', 450, []]], '50 fit at 100, the other 5 go for 90');
});

test('the stops of "Sell what I have" can be handed over as they are', () => {
  const w = trade({ things: [gear('Gem', 'hur', { sell: 4000 })] });
  const [gun, gem] = ['Gun', 'Gem'].map((name) => idIn(w, name));
  const { pair } = w.api.sellAll([{ id: gun, scu: 100 }, { id: gem, scu: 1 }], { from: w.here });
  const got = w.api.way({ stops: pair.stops, from: w.here });
  assert.deepEqual([pair.pay, got.sum, got.stops.map((x) => x.short), got.seconds, got.lines.map((l) => l.kind)], [8000, 8000, pair.stops.map((x) => x.short), 60 + 180, ['age']]);
});

// ---- where the player is

test('whoever is there already gets no route and no flight, only the counter', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: AT.tdd, system: S, sell: { [idIn(w, 'Gun')]: 2 } }], from: w.here });
  assert.deepEqual([kinds(got), got.seconds, got.jumps, got.title], [['sell'], 0, 0, 'Go to TDD and sell for 60 aUEC']);
  assert.deepEqual([got.steps[0].title, got.steps[0].how], ['Sell in the city', [...walk(AT.tdd, 'TDD'), 'In the terminal, choose where the gear is.']]);
  assert.equal(got.stops[0].here, true);
  const at = (key, sell) => w.api.way({ stops: [{ place: AT[key], system: S, sell: { [idIn(w, sell)]: 2 } }], from: { place: AT[key], system: S } }).title;
  assert.deepEqual([at('arc', 'Metal'), at('samson', 'Metal'), at('samson', 'Gun')], ['Go to the Admin office and sell for 200 aUEC', 'Go to the trade kiosk and sell for 160 aUEC', 'Nobody here buys it'], 'an outpost has no name for its counter');
});

test('the counter and the building stand in the name of the shop', () => {
  const read = (shop, place) => { const { counter, inside } = counterOf({ shop, place }); return [counter, inside]; };
  assert.deepEqual(read('CenterMass - IO North Tower - Area 18', 'Area 18, ArcCorp'), ['CenterMass', 'IO North Tower']);
  assert.deepEqual(read('Admin - CRU-L1', 'CRU-L1 Ambitious Dream Station, Crusader'), ['Admin office', null]);
  assert.deepEqual(read('Live Fire Weapons- Nyx Gateway (Pyro)', 'Nyx Gateway (Pyro)'), ['Live Fire Weapons', null]);
  assert.deepEqual(read('Admin - L19 Residences - Metro Center - Lorville', 'Lorville, Hurston'), ['Admin office', 'Metro Center']);
  assert.deepEqual([read('TDD - Trade and Development Division - Area 18', 'Area 18, ArcCorp'), read('TDD - Trade and Development Division - Cloudview Center - Orison', 'Orison, Crusader')], [['TDD', null], ['TDD', 'Cloudview Center']], 'its long name is no building');
  assert.deepEqual([read('Kel-To - NBIS - New Babbage', 'New Babbage, MicroTech'), read('Juice Bar - CRU-L1 ', 'CRU-L1 Ambitious Dream Station, Crusader')], [['Kel-To', 'NBIS'], ['Juice Bar', null]], 'a hyphen inside a name parts nothing');
  assert.deepEqual([read("Chawla's Beach", "Chawla's Beach, Pyro IV"), read('Terra Mills Hydrofarm', 'Terra Mills HydroFarm, Cellin'), read(undefined, undefined)], [[null, null], [null, null], [null, null]], 'where the shop is the place no counter is named');
});

test('only what names the place falls off the end of a shop, and a building stays', () => {
  const read = (shop, place, more) => { const { counter, inside } = counterOf({ shop, place, ...more }); return [counter, inside]; };
  assert.deepEqual(read('Pharmacy - Orison General Hospital', 'Orison, Crusader'), ['Pharmacy', 'Orison General Hospital']);
  assert.deepEqual([read('Dumper\'s Depot - GrimHEX', 'Grim HEX, Yela'), read('Admin - Seraphim', 'Seraphim Station, Crusader'), read('Deakins Research Outpost', 'Deakins Research, Yela')], [["Dumper's Depot", null], ['Admin office', null], [null, null]]);
  assert.deepEqual(read('Crusader Discovery Center Refreshments', 'Orison, Crusader'), ['Crusader Discovery Center Refreshments', null], 'one name that is not the place is the counter');
});

test('CStone writes a shop from the outside in and without its place', () => {
  const read = (shop, source) => { const { counter, inside } = counterOf({ shop, place: 'Area 18, ArcCorp', source }); return [counter, inside]; };
  assert.deepEqual([read('Plaza - IO-North tower - Centermass', 'CStone'), read('Plaza - Casaba Outlet', 'CStone'), read('Casaba Outlet', 'CStone')], [['Centermass', 'IO-North tower'], ['Casaba Outlet', 'Plaza'], ['Casaba Outlet', null]]);
  assert.deepEqual(read('CenterMass - IO North Tower - Area 18', 'UEX'), ['CenterMass', 'IO North Tower']);
});

test('nobody told where the player is: the steps are the same, without a time', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [idIn(w, 'Metal')]: 12 } }] });
  assert.deepEqual([kinds(got), got.seconds, got.jumps, step(got, 'fly').flight, got.from], [['route', 'fly', 'land', 'sell'], null, null, null, null]);
});

test('the steps stay the same on the way as long as it is said where it began', () => {
  const w = trade();
  const stops = [{ place: AT.arc, system: S, sell: { [idIn(w, 'Metal')]: 12 } }];
  const before = w.api.way({ stops, from: w.here });
  w.api.setSettings({ at: { place: AT.arc, name: 'ARC-L1', system: S, by: 'you', seen: NOW } });
  assert.deepEqual(w.api.way({ stops, from: w.here }), before);
  assert.deepEqual(kinds(w.api.way({ stops })), ['sell'], 'without it the way begins where the player is now');
});

// ---- several stops, another star system

test('through a jump tunnel the way goes to the gate first, and plans a new route behind it', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: AT.ruin, system: P, sell: { [idIn(w, 'Metal')]: 2 } }], from: w.here });
  assert.deepEqual([kinds(got), got.seconds, got.jumps], [['route', 'fly', 'jump', 'route', 'fly', 'land', 'sell'], 240, 1]);
  const at = (n) => ['route', 'fly'].map((kind) => step(got, kind, n)).map((s) => [s.title, s.how[0], s.copy ?? null, s.flight?.seconds ?? null, s.doneBy]);
  assert.deepEqual(at(0), [['Plan the route to Pyro Gateway (Stanton)', 'Press F2, click Pyro Gateway and press R.', 'Pyro Gateway', null, null], ['Fly to Pyro Gateway (Stanton)', 'Hold B until NAV shows.', null, 120, 'place']], 'the map of the game calls it by its short name');
  assert.deepEqual(at(1), [['Plan the route to Ruin Station', 'Press F2, click Ruin Station and press R.', 'Ruin Station', null, null], ['Fly to Ruin Station', 'Hold B until NAV shows.', null, 120, 'place']]);
  assert.deepEqual([0, 1].map((n) => step(got, 'fly', n).to), [{ place: 'Pyro Gateway (Stanton)', system: S }, { place: AT.ruin, system: P }], 'where the game has to see them for that');
  const jump = step(got, 'jump');
  assert.deepEqual([jump.title, jump.help, jump.doneBy, jump.how.length, jump.flight], ['Fly through the jump tunnel to Pyro', 'fly-to-another-system', 'jump', 3, null], 'how long the tunnel takes nobody knows');
  assert.deepEqual(texts(got, 'module'), ['Most ships have the jump module this needs. The Aurora Mk I has none, except the LX.']);
});

test('the gate is known even when the place of the player is not', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: AT.ruin, system: P, sell: { [idIn(w, 'Metal')]: 2 } }] });
  assert.deepEqual([kinds(got), got.seconds, got.steps[0].title], [['route', 'fly', 'jump', 'route', 'fly', 'land', 'sell'], null, 'Plan the route to Pyro Gateway (Stanton)']);
  assert.deepEqual([0, 1].map((n) => step(got, 'fly', n).flight?.seconds ?? null), [null, 120], 'the second half is known');
});

test('out of a star system that is in no list the way says the tunnel, and names no gate that nobody knows', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [idIn(w, 'Metal')]: 2 } }], from: { place: 'Terra Prime', system: 'Terra' } });
  assert.deepEqual([kinds(got), got.seconds, got.jumps, step(got, 'jump').title, step(got, 'route').title], [['jump', 'route', 'fly', 'land', 'sell'], null, null, 'Fly through the jump tunnel to Stanton', 'Plan the route to ARC-L1']);
  assert.doesNotMatch(JSON.stringify(got), /Gateway/);
});

test('whoever stands at the gate already only has to fly through', () => {
  const w = trade();
  const gate = { place: 'Pyro Gateway (Stanton)', system: S };
  const got = w.api.way({ stops: [{ place: AT.ruin, system: P, sell: { [idIn(w, 'Metal')]: 2 } }], from: gate });
  assert.deepEqual([kinds(got), got.seconds], [['jump', 'route', 'fly', 'land', 'sell'], 120]);
});

test('the second stop begins where the first one ends', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 50 } }, { place: AT.hur, system: S, sell: { [metal]: 10 } }], from: w.here });
  assert.deepEqual([got.steps.map((s) => `${s.stop} ${s.kind}`), got.seconds], [['0 route', '0 fly', '0 land', '0 sell', '1 route', '1 fly', '1 land', '1 sell'], 60 + 180]);
  assert.deepEqual(got.stops.map((x) => [x.short, x.title, x.sum, x.flight.seconds, x.oldest]), [['ARC-L1', 'Fly to ARC-L1 and sell for 5,000 aUEC', 5000, 60, NOW - DAY], ['HUR-L1', 'Fly on to HUR-L1 and sell for 900 aUEC', 900, 180, NOW - 3 * DAY]]);
  assert.deepEqual([got.title, got.sum, got.oldest], ['Fly to ARC-L1 and sell for 5,000 aUEC', 5900, NOW - 3 * DAY]);
  assert.deepEqual(got.stops[1].later, { title: 'Fly on to HUR-L1', text: '3 min, 10 SCU Metal for 900' }, 'folded until the first one is done');
  const far = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 50 } }, { place: AT.ruin, system: P, sell: { [metal]: 2 } }], from: w.here });
  assert.deepEqual(far.stops[1].later, { title: 'Fly on to Ruin Station in Pyro', text: '5 min, one jump, 2 SCU Metal for 600' });
});

// ---- things that lie elsewhere

test('things that lie elsewhere are fetched first', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  w.api.addStash('Metal', 'HUR-L1 Green Glade Station', 12, metal);
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 12 } }], from: w.here });
  assert.deepEqual([kinds(got), got.stops.map((x) => x.short), got.seconds], [['load', 'route', 'fly', 'land', 'sell'], ['HUR-L1', 'ARC-L1'], 184 + 180]);
  const [fetch] = got.steps;
  assert.deepEqual([fetch.title, fetch.how, fetch.help, fetch.flight.seconds, fetch.way], ['Fetch it at HUR-L1', ['12 SCU Metal, 3 min from here.', ...lift('HUR-L1 Green Glade Station'), 'Bring the boxes up with the freight elevator and load them.'], 'use-freight-elevator', 184, null]);
  assert.deepEqual(fetch.lines.map((l) => [l.kind, l.name, l.amount, l.at, l.stash]), [['load', 'Metal', 12, NOW, w.api.stash()[0].id]]);
  assert.deepEqual([got.title, got.stops[1].title], ['Fetch 12 SCU Metal at HUR-L1', 'Fly to ARC-L1 and sell for 1,200 aUEC'], 'whoever follows the largest words has the goods with them');
  assert.deepEqual(kinds(w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 12 } }], from: w.here, fetch: false })), ['route', 'fly', 'land', 'sell'], 'the player has it already');
});

test('only as much is fetched as is sold, from the nearest place first', () => {
  const w = trade();
  const gun = idIn(w, 'Gun');
  w.api.addStash('Gun', 'HUR-L1 Green Glade Station', 5, gun);
  w.api.addStash('Gun', 'Orison', 5, gun);
  w.api.addStash('Gun', 'my Hauler', 2, gun);
  const plan = (n) => w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [gun]: n } }], from: w.here });
  const fetched = (n) => plan(n).steps.filter((s) => s.kind === 'load').map((s) => [s.title, s.lines[0].amount, s.stop]);
  assert.deepEqual([fetched(2), fetched(6), fetched(9)], [[], [['Fetch it at HUR-L1', 4, 0]], [['Fetch it at HUR-L1', 5, 0], ['Fetch it in Orison', 2, 0]]], 'two are in the ship');
  assert.deepEqual([plan(9).stops.map((x) => x.short), plan(9).steps[1].help], [['HUR-L1', 'ARC-L1'], 'store-and-move-things'], 'all of it is one stop, so that whoever follows it counts right');
  const metal = idIn(w, 'Metal');
  w.api.addStash('Metal', 'HUR-L1 Green Glade Station', 60, metal);
  const to = (key) => w.api.way({ stops: [{ place: AT[key], system: S, sell: { [metal]: 60 } }], from: w.here }).steps.filter((s) => s.kind === 'load').map((s) => s.lines[0].amount);
  assert.deepEqual([to('arc'), to('cru')], [[50], []], 'more than fits there stays, and nothing is fetched for a place that does not buy it');
});

test('without an amount it is what stands on the list, and one when something is bought', () => {
  const w = trade({ prices: [price('Food', 'arc', { buy: 10, sell: 8, stock: 40 })] });
  const food = idIn(w, 'Food');
  w.api.setSettings({ selling: `${food}:7` });
  const lines = (what) => { const got = w.api.way({ stops: [{ place: AT.arc, system: S, ...what }], from: w.here }); return got.steps.flatMap((s) => s.lines).map((l) => [l.kind, l.amount]); };
  assert.deepEqual([lines({ sell: food }), lines({ buy: food }), lines({ buy: { id: food } })], [[['sell', 7]], [['buy', 1]], [['buy', 1]]]);
});

test('what lies where it is sold needs no trip', () => {
  const w = trade();
  const gun = idIn(w, 'Gun');
  w.api.addStash('Gun', 'Area 18', 2, gun);
  assert.deepEqual(kinds(w.api.way({ stops: [{ place: AT.tdd, system: S, sell: { [gun]: 2 } }], from: w.here })), ['sell']);
  assert.deepEqual(w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [gun]: 2 } }], from: w.here }).steps[0].title, 'Fetch it in Area 18', 'it is here, but it has to come along');
});

test('a stop to fetch things that was handed on stays, without asking the notes again', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  w.api.addStash('Metal', 'HUR-L1 Green Glade Station', 12, metal);
  const first = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 12 } }], from: w.here });
  w.api.removeStash(w.api.stash()[0].id);
  const again = w.api.way({ stops: first.follow.stops, from: w.here });
  assert.deepEqual([kinds(again), again.steps[0].title, again.steps[0].lines[0].amount, again.seconds], [kinds(first), 'Fetch it at HUR-L1', 12, first.seconds]);
  const { follow } = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 12 } }], from: w.here });
  w.api.addStash('Metal', 'HUR-L1 Green Glade Station', 12, metal);
  assert.deepEqual(kinds(w.api.way({ stops: follow.stops, from: w.here })), ['route', 'fly', 'land', 'sell'], 'a way that is under way gets no new first step');
});

// ---- outposts, pads, the law

test('an outpost has free pads and a trade screen that looks for the ship on them', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  const got = w.api.way({ stops: [{ place: AT.samson, system: S, sell: { [metal]: 5 } }], from: w.here });
  assert.deepEqual([step(got, 'land').title, step(got, 'land').how, step(got, 'sell').title, step(got, 'sell').way], ['Land', ['Use any free pad.', 'Landing just anywhere, the trade screen does not find your ship.'], 'Sell at the outpost', '5 SCU Metal']);
});

test('pads that are reported too small are said before the first step', () => {
  const w = trade({ prices: [price('Metal', 'tiny', { sell: 500 })] });
  const got = w.api.way({ stops: [{ place: AT.tiny, system: S, sell: { [idIn(w, 'Metal')]: 5 } }], from: w.here });
  assert.deepEqual([texts(got, 'pads'), got.stops[0].tight], [['The pads there are reported too small for your Hauler. Look for a place to set down before you sell.'], true]);
  assert.deepEqual(texts(w.api.way({ stops: [{ place: AT.tiny, system: S }], from: w.here }), 'pads'), ['The pads there are reported too small for your Hauler. Look for a place to set down.']);
  assert.deepEqual(texts(w.api.way({ stops: [{ place: AT.tiny, system: S }], from: w.here, shipId: 'dart' }), 'pads'), []);
});

test('reported security is said while something illegal is on board, with what it can cost', () => {
  const w = trade({ prices: [price('Dust', 'arc', { sell: 100 }), price('Dust', 'samson', { sell: 90 })], world: { illegal: ['Dust'], more: { gameLaw: [{ crime: 'Trafficking', kind: 'misdemeanor', fine: 16000, prison: null, where: ['ArcCorp'], note: null, aka: '', over: 5, goods: [{ name: 'Dust', where: ['ArcCorp'] }] }] } } });
  const [metal, dust] = ['Metal', 'Dust'].map((name) => idIn(w, name));
  const at = (key, sell) => ({ place: AT[key], system: S, sell });
  const say = (stops) => w.api.way({ stops, from: w.here }).lines.filter((l) => l.kind === 'security').map((l) => [l.stop, l.name, l.amount]);
  assert.deepEqual(say([at('arc', { [dust]: 4 })]), [[0, 'Dust', 4]]);
  assert.deepEqual(say([at('arc', { [metal]: 4 }), at('samson', { [dust]: 4 })]), [[0, 'Dust', 4]], 'it is still on board at the first stop');
  assert.deepEqual(say([at('samson', { [dust]: 4 }), at('arc', { [metal]: 4 })]), [], 'it was sold before');
  assert.deepEqual([say([{ ...at('arc'), sell: undefined, buy: { id: dust, count: 3 } }]), say([{ ...at('arc'), sell: undefined, buy: { id: dust, count: 3 } }, at('samson', { [dust]: 3 })])], [[[0, 'Dust', 3]], [[0, 'Dust', 3]]], 'from the counter on it is on board');
  const text = (n) => texts(w.api.way({ stops: [at('arc', { [dust]: n })], from: w.here }), 'security');
  assert.deepEqual([text(8), text(4)], [['Security is reported there and checks ships. Dust can cost you ~16,000 aUEC.'], ['Security is reported there and checks ships. You have Dust aboard.']], 'so little costs no fine, but it is taken away');
});

// ---- buying, renting, runs

test('buying names the counter and what it costs, for gear, for a ship and for a day of rent', () => {
  const w = trade({ things: [gear('Helmet', 'arc', { buy: 250 })], world: { more: { uexVehicleBuy: [{ id_vehicle: 50, id_terminal: idOf.arc, price_buy: 900000, date_modified: Math.floor(NOW / 1000) }], uexVehicleRent: [{ id_vehicle: 51, id_terminal: idOf.arc, price_rent: 3000, date_modified: Math.floor(NOW / 1000) }] } } });
  const to = (buy) => w.api.way({ stops: [{ place: AT.arc, system: S, buy }], from: w.here });
  const helmet = to({ id: idIn(w, 'Helmet'), count: 2 });
  assert.deepEqual([kinds(helmet), helmet.title, step(helmet, 'buy').lines.map((l) => [l.kind, l.counter, l.amount, l.price, l.sum])], [['route', 'fly', 'land', 'buy'], 'Fly to ARC-L1 and buy 2 Helmets for 500 aUEC', [['buy', 'Admin office', 2, 250, 500]]]);
  assert.deepEqual([step(helmet, 'buy').title, step(helmet, 'buy').help, helmet.sum], ['Buy at the Admin office', 'buy-in-shop', 0], 'what is bought brings nothing');
  assert.deepEqual([to({ id: 'hauler' }).title, step(to({ id: 'hauler' }), 'buy').help], ['Fly to ARC-L1 and buy the Hauler for 900,000 aUEC', 'buy-ship']);
  const rented = to({ id: 'barge', rent: true });
  assert.deepEqual([kinds(rented).at(-1), rented.title, step(rented, 'rent').help, step(rented, 'rent').title], ['rent', 'Fly to ARC-L1 and rent the Barge for 3,000 aUEC a day', 'rent-ship', 'Rent at the Admin office']);
});

test('the large line says by its name what is bought, because on Home it is all there is to read about it', () => {
  const w = trade({ prices: [price('Gold', 'samson', { buy: 10, stock: 40 })], things: [gear('Helmet', 'arc', { buy: 250 }), gear('The Horror Helmet', 'arc', { buy: 400 })] });
  const [gold, helmet, horror] = ['Gold', 'Helmet', 'The Horror Helmet'].map((name) => idIn(w, name));
  const title = (key, buy) => w.api.way({ stops: [{ place: AT[key], system: S, buy }], from: w.here }).title;
  assert.deepEqual([title('samson', { [gold]: 8 }), title('arc', helmet), title('arc', horror), title('arc', { [helmet]: 1, [horror]: 1 })], [
    "Fly to Samson & Son's and buy 8 SCU of Gold for 80 aUEC", 'Fly to ARC-L1 and buy the Helmet for 250 aUEC', 'Fly to ARC-L1 and buy The Horror Helmet for 400 aUEC', 'Fly to ARC-L1 and buy 2 things for 650 aUEC',
  ]);
  assert.deepEqual([title('hur', helmet), title('tdd', { [gold]: 8 })], ['Fly to HUR-L1 and buy the Helmet', 'Go to the trade kiosk and buy 8 SCU of Gold'], 'also where nobody is known to sell it');
});

test('cargo is bought in whole boxes, and the receipt counts all that is in them', () => {
  const w = trade({ prices: [price('Gold', 'samson', { buy: 10, stock: 40, boxes: '4,8' })] });
  const gold = idIn(w, 'Gold');
  const got = w.api.way({ stops: [{ place: AT.samson, system: S, buy: { [gold]: 5 } }], from: w.here });
  assert.deepEqual([got.title, step(got, 'buy').lines.map((l) => [l.amount, l.sum]), step(got, 'load').title], ["Fly to Samson & Son's and buy 8 SCU of Gold for 80 aUEC", [[8, 80]], 'Load the box by hand']);
  assert.deepEqual([got.stops[0].cost, got.follow.stops[0].buy], [80, { id: gold, count: 5 }], 'what was asked for stays as it is');
});

test('a run: buy, load, fly on, sell', () => {
  const w = trade({ prices: [price('Food', 'arc', { buy: 10, stock: 40, boxes: '1,2,4,8' }), price('Food', 'hur', { sell: 30, room: 40, boxes: '1,2,4,8' }), price('Food', 'ash', { buy: 5, stock: 40, boxes: '1,2' })] });
  const food = idIn(w, 'Food');
  const run = [food, idOf.arc, idOf.hur].join(':');
  const got = w.api.way({ run, amounts: { [food]: 20 }, from: w.here });
  assert.deepEqual([kinds(got), got.seconds], [['route', 'fly', 'land', 'buy', 'load', 'route', 'fly', 'land', 'sell'], 60 + 180]);
  assert.deepEqual([got.stops.map((x) => x.title), got.sum], [['Fly to ARC-L1 and buy 20 SCU of Food for 200 aUEC', 'Fly on to HUR-L1 and sell for 600 aUEC'], 600]);
  const [buy, load] = [step(got, 'buy'), step(got, 'load')];
  assert.deepEqual([buy.how, buy.help, buy.way], [[...walk(AT.arc, 'Admin office'), 'Press F at the trade kiosk and open Buy.', 'Under Choose Destination, pick your ship.'], 'buy-and-load-cargo', 'Admin office: 20 SCU Food']);
  assert.deepEqual([load.title, load.how, load.help, load.loading], ['The station loads it', ['It takes ~2 min and costs ~630 aUEC.'], 'buy-and-load-cargo', { seconds: 141, fee: 630 }]);
  const same = w.api.way({ stops: [{ place: AT.arc, system: S, buy: { id: food, count: 20 } }, { place: AT.hur, system: S, sell: { id: food, count: 20 } }], from: w.here, amounts: { [food]: 20 }, run });
  assert.deepEqual(same.steps, got.steps, 'whoever hands the stops over gets the same');
  const byHand = w.api.way({ stops: [{ place: AT.ash, system: P, buy: { id: food, count: 7 } }], from: w.here });
  assert.deepEqual([step(byHand, 'load').title, step(byHand, 'load').how, step(byHand, 'load').help, step(byHand, 'load').loading], ['Load 4 boxes by hand', ['Load the boxes with your tractor beam: outposts do not do it for you.'], 'use-tractor-beam', null]);
});

test('a run that was begun stays the load it was begun with, whatever money they have by now', () => {
  const world = (stock) => trade({ prices: [price('Food', 'arc', { buy: 100, stock, boxes: '1,2,4,8' }), price('Food', 'hur', { sell: 300, room: 60, boxes: '1,2,4,8' })] });
  const w = world(60);
  const food = idIn(w, 'Food');
  const run = [food, idOf.arc, idOf.hur].join(':');
  const loads = (x) => x.steps.flatMap((s) => s.lines.map((l) => [l.kind, l.amount, l.sum]));
  const way = (o, at = w) => loads(at.api.way({ run, from: w.here, ...o }));
  const whole = [['buy', 30, 3000], ['sell', 30, 9000]];
  const amounts = { [food]: 30 };
  w.api.follow({ kind: 'run', id: run, amounts });
  for (const budget of [100000, 2000, 50, 0]) {
    w.api.setSettings({ budget });
    const f = w.api.followed();
    assert.deepEqual([way({ amounts }), loads(f), f.sold.of, f.money.after], [whole, whole, 9000, budget - 3000], `${budget} told`);
  }
  w.api.setSettings({ budget: 2000 });
  assert.deepEqual(way(), [['buy', 20, 2000], ['sell', 20, 6000]], 'without an amount it is as much as they can pay for');

  const less = world(12); // somebody else was at the shelf, or it was reported again after they took theirs
  assert.deepEqual([way({ amounts }, less), way({ amounts, bought: true }, less)], [[['buy', 12, 1200], ['sell', 12, 3600]], whole], 'before it is bought there are only 12, after that 30 lie in the hold');
  w.api.setSettings({ shipId: 'aurora-mk-i-mr', scu: 3 });
  assert.deepEqual([way({ amounts }), way({ amounts, bought: true })], [[['buy', 3, 300], ['sell', 3, 900]], whole], 'the same with a smaller ship');
  assert.deepEqual([way({ bought: true }), way({ amounts: { [food]: 'x' }, bought: true })], [way(), way()], 'bought, but nobody says how much');
});

// ---- only to be there, rocks, refineries, jobs

test('only to be there ends with the landing', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: AT.arc, system: S }], from: w.here });
  assert.deepEqual([kinds(got), got.title, got.lines, got.sum, got.oldest], [['route', 'fly', 'land'], 'Fly to ARC-L1', [], 0, null]);
  assert.deepEqual(got.steps.flatMap((s) => s.lines), []);
  const here = w.api.way({ stops: [w.here], from: w.here });
  assert.deepEqual([kinds(here), here.title, here.steps[0].title, here.steps[0].doneBy], [['be'], 'You are in Area 18', 'You are there', 'place']);
  assert.deepEqual(step(got, 'land').how, ['Press Left Alt + N near the station, follow the marker, hold N.'], 'nothing there asks for a stored ship');
});

/** A belt whose rocks lie at two points of the map, and a refinery beside one of them. */
const mine = () => market({
  prices: [price('Quantainium', 'cru', { sell: 170000 })], ores: [price('Quantainium (Raw)', 'arc', { sell: 55000 })],
  more: {
    wikiPlaces: ['Hurston', 'Crusader'].map((name) => ({ uuid: name, name, system: S, type: 'Belt', parent: null, groups: [{ kind: 'ship', chance: 100, lists: ['HPP_Halo'], items: [{ name: 'Quantainium (Raw)', share: 10, signature: 3000, tier: 'legendary', inside: [] }] }] })),
    wikiCommodities: [{ name: 'Quantainium (Raw)', refined: 'Quantainium', tier: 'legendary', methods: ['Ship'], instability: 1, resistance: 0 }],
    uexRefineryYields: [{ commodity_name: 'Quantainium (Raw)', id_terminal: idOf.arc, value: 3, space_station_name: 'ARC-L1 Wide Forest Station', star_system_name: S, date_modified: NOW / 1000 }],
    uexRefineryMethods: [['Dinyx Solventation', 3, 1, 1], ['Cormack', 1, 2, 3]].map(([name, rating_yield, rating_cost, rating_speed]) => ({ name, rating_yield, rating_cost, rating_speed })),
  },
});

test('at a mining area nobody lands: the rocks show their numbers', () => {
  const w = mine();
  const got = w.api.way({ stops: [{ place: 'Hurston', system: S }], from: w.here });
  assert.deepEqual([kinds(got), got.title, got.seconds], [['route', 'fly', 'be'], 'Fly to Hurston', 180]);
  const [rocks] = got.steps.slice(-1);
  assert.deepEqual([rocks.title, rocks.how, rocks.help, rocks.doneBy, rocks.lines], ['Find the rocks', ['Press M and hold Tab: the numbers of the rocks appear.'], 'mine-with-ship', null, []]);
  const [area] = w.api.areas();
  const whole = w.api.way({ stops: [{ place: area.name, system: S }], from: w.here });
  assert.deepEqual([area.name, whole.title, whole.steps[0].how, whole.seconds], ['Crusader and Hurston', 'Fly to Hurston', ['Press F2, click Hurston and press R.'], 180], 'of a whole area the nearest point');
});

test('the rocks around a station are not the station', () => {
  const groups = [{ kind: 'ship', chance: 100, lists: ['HPP_Lagrange'], items: [{ name: 'Gold (Ore)', share: 10, signature: 3000, tier: 'rare', inside: [] }] }];
  const w = trade({ world: { more: { wikiPlaces: ['ARC L1', 'HUR L1'].map((name) => ({ uuid: name, name, system: S, type: 'Lagrange', parent: null, groups })) } } });
  const to = (place) => { const got = w.api.way({ stops: [{ place, system: S }], from: w.here }); return [got.title, kinds(got).join(' '), got.steps.at(-1).title, got.follow.stops[0].place]; };
  const [area] = w.api.areas();
  assert.deepEqual(['ARC L1', area.name].map(to), ['ARC L1', 'ARC L1 and HUR L1'].map((name) => [`Fly to ${name}`, 'route fly be', 'Find the rocks', name]), 'nobody lands to mine there');
  assert.deepEqual([to('ARC-L1'), to(AT.arc)].map((x) => x.slice(0, 3)), Array(2).fill(['Fly to ARC-L1', 'route fly land', 'Land and store your ship']));
});

test('a belt with a name of its own keeps it, and the way leads to its nearest point', () => {
  const rocks = [{ kind: 'ship', chance: 100, lists: ['HPP_AaronHalo'], items: [{ name: 'Gold (Ore)', share: 10, signature: 3000, tier: 'rare', inside: [] }] }];
  const w = trade({ world: { more: { wikiPlaces: ['Hurston', 'Crusader', ...'123456789'].map((name) => ({ uuid: name, name, system: S, type: 'Belt', parent: null, groups: rocks })) } } });
  const [area] = w.api.areas();
  const to = (place) => { const got = w.api.way({ stops: [{ place, system: S }], from: w.here }); return [got.title, got.stops[0].short, got.steps[0].copy]; };
  assert.deepEqual([area.name, to(area.name), to('Crusader')], ['Aaron Halo', ['Fly to Aaron Halo', 'Aaron Halo', 'Hurston'], ['Fly to Aaron Halo', 'Aaron Halo', 'Crusader']]);
});

test('whoever mines on the ground lands first, and by hand the words are others', () => {
  const group = (kind) => ({ kind, chance: 50, lists: [kind === 'hand' ? 'Cave' : 'Ground'], items: [{ name: 'Hadanite', share: 10, signature: 3000, tier: 'rare', inside: [] }] });
  const w = trade({ world: { more: { wikiPlaces: [['Hurston', 'ship', 'vehicle'], ["Samson & Son's", 'hand']].map(([name, ...by]) => ({ uuid: name, name, system: S, type: 'Moon', parent: null, groups: by.map(group) })) } } });
  const to = (stop) => { const got = w.api.way({ stops: [{ system: S, ...stop }], from: w.here }); return [got.title, kinds(got).join(' '), got.steps.at(-1).help, step(got, 'land')?.how ?? null]; };
  const gear = ['Press N to put the landing gear down.', 'Hold N and let the ship land by itself.'];
  assert.deepEqual([to({ place: 'Hurston' }), to({ place: 'Hurston', how: 'roc' })], [['Fly to Hurston', 'route fly be', 'mine-with-ship', null], ['Fly to Hurston', 'route fly land be', 'mine-with-vehicle', gear]]);
  assert.deepEqual(to({ place: "Samson & Son's, caves" }), ["Fly to Samson & Son's", 'route fly land be', 'mine-by-hand', ['Use any free pad.']], 'its caves are reached from the outpost');
  assert.deepEqual(to({ place: "Samson & Son's" }).slice(0, 3), ["Fly to Samson & Son's", 'route fly land', 'land'], 'and who only wants to go to the outpost is not sent looking for rocks');
});

test('whoever salvages is sent looking for a wreck, and so is everybody where nothing else lies', () => {
  const group = (kind, name) => ({ kind, chance: 50, lists: ['Belt'], items: [{ name, share: 10, signature: 3000, tier: null, inside: [] }] });
  const debris = group('salvage', 'Debris (Caterpillar)');
  const w = trade({ world: { more: { wikiPlaces: [['Hurston', 'Belt', group('ship', 'Gold (Ore)'), debris], ['Crusader', 'Belt', debris], ['Aberdeen', 'Moon', group('hand', 'Hadanite'), debris]].map(([name, type, ...groups]) => ({ uuid: name, name, system: S, type, parent: null, groups })) } } });
  const to = (place, how) => { const got = w.api.way({ stops: [{ place, system: S, ...(how && { how }) }], from: w.here }); const last = got.steps.at(-1); return [kinds(got).join(' '), last.title, last.help]; };
  const [rocks, wreck] = [['route fly be', 'Find the rocks', 'mine-with-ship'], ['route fly be', 'Find a wreck', 'scrape-hull']];
  assert.deepEqual([to('Hurston'), to('Hurston', 'salvage'), to('Crusader'), to('Aberdeen', 'salvage')], [rocks, wreck, wreck, wreck], 'nobody lands for it');
  const [last] = w.api.way({ stops: [{ place: 'Crusader', system: S, how: 'salvage' }], from: w.here }).steps.slice(-1);
  assert.deepEqual([last.how, last.keys.map((k) => k.keys), last.doneBy], [['Press V and scan a wreck: owner Gamerules means it is free to take.', 'Press M for salvage mode, fly close and press left mouse to start the beam.'], ['V', 'M', 'Left mouse'], null]);
});

test('two caves of the same name are told apart by their moon', () => {
  const caves = (name, parent) => ({ uuid: name + parent, name, system: P, type: 'Cave', parent, groups: [{ kind: 'hand', chance: 50, lists: ['Cave'], items: [{ name: 'Hadanite', share: 10, signature: 3000, tier: 'rare', inside: [] }] }] });
  const w = trade({ world: { more: { wikiPlaces: [caves('Old Shaft', 'Pyro V'), { ...caves('Old Shaft', 'Bloom'), groups: [] }] } } });
  const got = w.api.way({ stops: [{ place: 'Old Shaft (Pyro V), caves', system: P }], from: w.here });
  assert.deepEqual([got.title, step(got, 'route', 1).how, got.jumps, got.steps.at(-1).help], ['Fly to Old Shaft (Pyro V)', ['Press F2, click Old Shaft and press R.'], 1, 'mine-by-hand']);
});

test('a refinery trip says the method, and where the ore is sold afterwards', () => {
  const w = mine();
  const to = (refine) => w.api.way({ stops: [{ place: AT.arc, system: S, refine }], from: w.here });
  const got = to({ key: 'quantainium', scu: 20 });
  assert.deepEqual([kinds(got), got.title], [['route', 'fly', 'land', 'refine'], 'Fly to ARC-L1 and hand in 20 SCU of raw ore']);
  const last = step(got, 'refine');
  assert.deepEqual([last.title, last.help], ['Hand in the ore', 'refine-ore']);
  const deck = waySpot('ARC-L1', 'refinery').how;
  assert.deepEqual(last.how, [...deck, 'At the refinery choose Dinyx Solventation. Fee and time stand on the screen.', 'Add a timer, so the helper tells you when it is done.', 'Then sell 9.27 SCU at Orison: ~1,576,000 aUEC.']);
  assert.deepEqual([last.refine.method, last.refine.back, last.refine.sum, last.refine.sell.place, step(got, 'land').how.length], ['Dinyx Solventation', 9.27, 1575900, AT.cru, 2], 'the ship is stored, or the refinery does not find the ore');
  assert.match(step(to({ id: idIn(w, 'Quantainium (Raw)'), amount: 20, method: 'Cormack' }), 'refine').how[deck.length], /^At the refinery choose Cormack\./, 'the method that was chosen goes along');
  assert.equal(w.api.way({ stops: [{ place: AT.arc, system: S, refine: { key: 'quantainium', scu: 20 } }], from: { place: AT.arc, system: S } }).title, 'Go to the refinery and hand in 20 SCU of raw ore');
});

test('a job begins where it is offered and goes on with its own steps', () => {
  const w = trade();
  w.api.mission = (id) => (id === 'j-1' ? { uuid: id, title: 'Small haul', steps: [{ draw: 'fly', big: 'Fly to Hurston', small: '3 min' }, { draw: 'take', big: 'Take the job there', small: 'F1, Contracts, Hauling' }, { draw: 'crate', way: 'up', big: 'Load the boxes', small: null }] } : null);
  const got = w.api.way({ stops: [{ place: 'Hurston', system: S, job: 'j-1' }], from: w.here });
  assert.deepEqual([kinds(got), got.title], [['route', 'fly', 'job', 'job'], 'Fly to Hurston']);
  assert.deepEqual(got.steps.slice(2).map((s) => [s.title, s.how, s.sign, s.keys]), [['Take the job there', ['F1, Contracts, Hauling', 'It is called "Small haul".'], 'take', []], ['Load the boxes', [], 'crate up', []]], 'the flight there is not said twice');
  assert.deepEqual(kinds(w.api.way({ stops: [{ place: 'Hurston', system: S, job: 'gone' }], from: w.here })), ['route', 'fly', 'be'], 'a job nobody knows any more: at least the way');
  const { api } = market({ more: { wikiMissions: [mission('j-2', 'Here', { systems: [S] })] } });
  const gone = (job) => texts(api.way({ stops: [{ place: 'Hurston', system: S, job }] }), 'gone job');
  assert.deepEqual([gone('j-2'), gone('gone'), texts(w.api.way({ stops: [{ place: 'Hurston', system: S, job: 'gone' }] }), 'gone job')], [[], ['This job is not in the list any more.'], []], 'without the list of jobs nobody can say so');
});

test('the largest words say what the first step asks for that is not done', () => {
  const w = trade({ prices: [price('Food', 'arc', { buy: 10, stock: 40 }), price('Food', 'hur', { sell: 30 })], things: [gear('Helmet', 'arc', { buy: 250 })] });
  const [metal, food, helmet, gun] = ['Metal', 'Food', 'Helmet', 'Gun'].map((name) => idIn(w, name));
  w.api.addStash('Metal', 'HUR-L1 Green Glade Station', 12, metal);
  const along = (stops) => { const seen = []; for (let f = w.api.follow({ kind: 'way', stops }); f?.kind === 'way'; f = w.api.stepDone()) seen.push([f.step.kind ?? f.step.title, f.headline]); return seen.map(([, big]) => big); };
  const fly = 'Fly to ARC-L1 and sell for 1,200 aUEC';
  assert.deepEqual(along([{ place: AT.arc, system: S, sell: { [metal]: 12 } }]), ['Fetch 12 SCU Metal at HUR-L1', fly, fly, fly, 'Sell in the station for 1,200 aUEC']);
  const buys = along([{ place: AT.arc, system: S, buy: [{ id: food, count: 20 }, { id: helmet, count: 2 }], fetch: false }]);
  assert.deepEqual(buys, [...Array(3).fill('Fly to ARC-L1 and buy 2 things for 700 aUEC'), 'Buy 2 things for 700 aUEC', 'The station loads it'], 'bought cargo has to get into the ship');
  assert.deepEqual(along([{ place: AT.arc, system: S, refine: { key: 'quantainium', scu: 20 } }]).at(-1), 'Hand in 20 SCU of raw ore');
  w.api.setSettings({ at: { place: AT.arc, name: 'ARC-L1', system: S, by: 'you', seen: NOW } }); // whoever stands there has nothing to fly
  w.api.follow({ kind: 'way', stops: [{ place: AT.arc, system: S, sell: { [metal]: 5, [gun]: 1 }, fetch: false }] });
  const all = w.api.followed().headline;
  assert.deepEqual([all, w.api.stepDone({ line: 0 }).headline], ['Go to the Admin office and sell for 540 aUEC', 'Sell in the station for 40 aUEC'], 'only what is not sold yet');
});
test('a shop that the page has named decides the counter, and is kept', () => {
  const cubby = { ...TERMINALS[0], key: 'cubby', id: 299, name: 'Cubby Blast', type: 'item' };
  const w = trade({ things: [gear('Pen', 'tdd', { buy: 20 }), { ...gear('Pen', 'tdd', { buy: 30 }), id_terminal: 299 }], world: { more: { uexTerminals: [...TERMINALS, cubby] } } });
  const pen = idIn(w, 'Pen');
  const at = (shop) => w.api.way({ stops: [{ place: AT.tdd, system: S, buy: [{ id: pen, count: 1, ...(shop && { shop }) }] }], from: { place: AT.arc, system: S } });
  const line = (got) => { const { counter, price: each } = step(got, 'buy').lines[0]; return [counter, each]; };
  assert.deepEqual([line(at()), line(at('Cubby Blast')), line(at('Nobody')), line(w.api.way(at('Cubby Blast').follow))], [['TDD', 20], ['Cubby Blast', 30], ['TDD', 20], ['Cubby Blast', 30]]);
});
test('what one counts gets its s, here as in the window', async () => {
  const say = await import('../src/ui/parts/say.mjs');
  for (const name of ['P4-AR Rifle', 'Pancea MedGel Canister', 'CR-60', 'Hunting Knife', 'Data Box', 'Backup Battery', 'Morozov-SH Helmet Thule', '']) assert.equal(name && several(name), say.several(name), name);
  assert.deepEqual([thingWords({ amount: 1, name: 'P4-AR Rifle' }), thingWords({ amount: 2, name: 'P4-AR Rifle' }), thingWords({ amount: 2, cargo: true, name: 'Medical Box' })], ['1 P4-AR Rifle', '2 P4-AR Rifles', '2 SCU Medical Box']);
});
test('a belt has no marker: the step says which one stands in for it', () => {
  const w = trade({ world: { more: { wikiPlaces: [{ uuid: 'halo', name: 'Aaron Halo', system: S, type: 'Asteroid', parent: null, groups: [{ kind: 'ship', chance: 50, lists: ['Hurston'], items: [] }] }] } } });
  const [route] = w.api.way({ stops: [{ place: 'Aaron Halo', system: S }], from: w.here }).steps;
  if (route?.copy !== 'Aaron Halo') assert.match(route.how[0], /^Press F2, click .+, it lies in the Aaron Halo, and press R\.$/);
});

// ---- on the way

test('a new report on the way says what is lost, and which place pays a tenth more now', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  const stop = (more) => ({ place: AT.arc, system: S, sell: { [metal]: 10 }, ...more });
  const say = (stops, kind) => texts(w.api.way({ stops, from: w.here }), kind);
  assert.deepEqual([say([stop()], 'news'), say([stop({ pay: 1000 })], 'news')], [[], []]);
  assert.deepEqual([say([stop({ pay: 1200 })], 'news'), say([stop({ pay: 900 })], 'news')], [['New report: ARC-L1 pays 100 now, 200 less.'], ['New report: ARC-L1 pays 100 now, 100 more.']]);
  const near = (more) => ({ place: AT.hur, system: S, sell: { [metal]: 10 }, ...more });
  assert.deepEqual([say([near()], 'other'), say([near({ pay: 900 })], 'other')], [[], []], 'before the way begins the player has seen the others');
  assert.deepEqual([say([near({ pay: 900, top: 3000 })], 'other'), say([near({ pay: 900, top: 2000 })], 'other'), say([near({ pay: 1200, top: 3000 })], 'other')], [[], ['Ruin Station pays 300.'], ['Ruin Station pays 300.']], 'on the way it is said what is new');
  const { follow } = w.api.way({ stops: [near()], from: w.here });
  assert.deepEqual([follow.stops[0].pay, follow.stops[0].top, w.api.way({ stops: follow.stops, from: w.here }).lines.map((l) => l.kind)], [900, 3000, ['age']], 'a way that just began has no news');
});

test('what a way hands on leads the player through all its steps', () => {
  const w = trade();
  const metal = idIn(w, 'Metal');
  w.api.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: S, by: 'you', seen: NOW } });
  const got = w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 50 } }, { place: AT.hur, system: S, sell: { [metal]: 10 } }] });
  assert.deepEqual([got.follow.amounts, w.api.way({ stops: [AT.arc] }).follow.amounts], [{ [metal]: 60 }, null]);
  let f = w.api.follow(got.follow);
  assert.deepEqual([f.kind, f.title, f.n, f.of, f.step.title], ['way', 'Fly to ARC-L1', 1, 8, 'Plan the route']);
  const seen = [];
  for (let i = 0; i < 7; i++) { f = w.api.stepDone(); seen.push([f.n, f.title, f.step.title]); }
  assert.deepEqual(seen, [[2, 'Fly to ARC-L1', 'Fly there'], [3, 'Fly to ARC-L1', 'Land and store your ship'], [4, 'Fly to ARC-L1', 'Sell in the station'], [5, 'Fly on to HUR-L1', 'Plan the route'], [6, 'Fly on to HUR-L1', 'Fly there'], [7, 'Fly on to HUR-L1', 'Land and store your ship'], [8, 'Fly on to HUR-L1', 'Sell in the station']]);
  assert.equal(w.api.stepDone(), null, 'and then it is over');
  assert.equal(w.api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 40 } }, { place: AT.hur, system: S, sell: { [metal]: 10 } }] }).follow.id, got.follow.id, 'with another amount it is the same way');
});

/** The same helper with a line to a made-up game that says where the player is, from the star system down, and whether the ship stands there. */
async function inGame(w) {
  const clock = { now: NOW };
  let line = null;
  let sequence = 0;
  const lock = { ready: async () => true, seal: async (text) => Buffer.from(text), open: async (sealed) => ({ text: String(sealed), stale: false }) };
  const dial = (given) => { line = given; return { start() {}, retry() {}, hurry() {}, stop() {}, state: () => 'open' }; };
  const s = createService({ dir: w.dir, now: () => clock.now, net: {}, lock, dial });
  await s.api.gameKey('made-up');
  s.api.setSettings({ game: true });
  await s.game.start();
  line.onState('open');
  const frame = (landed, names) => ({
    header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' }, vehicle: { name: 'Hauler', model: 'RSI_Hauler', type: 'ship', landed, fuel: 0.9, jumpFuel: 0.9, travel: null },
    actor: { named: true, motion: 'seat', role: 'pilot', money: 1000, crime: 0, food: 0.8, water: 0.8, job: null, place: { path: names.map((name) => ({ id: name, name })), law: null } }, events: [],
  });
  return { ...w, s, api: s.api, is(landed, ...names) { for (let i = 0; i < 60; i++) { clock.now += 100; line.onFrame(frame(landed, names)); } } };
}

test('the way names the next step only, and goes on when the game says you have arrived', async (t) => {
  const { s, api, is } = await inGame(trade());
  t.after(() => s.game.stop());
  is(false, S, 'ArcCorp', 'Area18');
  const metal = idIn({ s }, 'Metal');
  const { follow, from } = api.way({ stops: [{ place: AT.arc, system: S, sell: { [metal]: 50 } }, { place: AT.ruin, system: P, sell: { [metal]: 2 } }] });
  assert.deepEqual([from.system, api.way(follow).of], [S, 11]);
  const lit = () => { const { n, step: { title }, headline } = api.followed(); return [n, title, headline]; };
  const [first, second] = ['Fly to ARC-L1 and sell for 5,000 aUEC', 'Fly on to Ruin Station and sell for 600 aUEC'];
  api.follow(follow);
  assert.deepEqual(lit(), [1, 'Plan the route', first]);
  is(false, S, 'ArcCorp', 'ARC-L1 Wide Forest Station');
  assert.deepEqual(lit(), [3, 'Land and store your ship', first], 'whoever is near it has flown there');
  is(true, S, 'ArcCorp', 'ARC-L1 Wide Forest Station');
  assert.deepEqual(lit(), [4, 'Sell in the station', 'Sell in the station for 5,000 aUEC'], 'they have flown, so nobody says so again');
  is(false, S, 'ArcCorp', 'ARC-L1 Wide Forest Station');
  assert.deepEqual(lit(), [4, 'Sell in the station', 'Sell in the station for 5,000 aUEC'], 'the game does not say what was sold, the player does');
  api.stepDone();
  assert.deepEqual(lit(), [5, 'Plan the route to Pyro Gateway (Stanton)', second]);
  is(false, P, 'Stanton Gateway');
  assert.deepEqual(lit(), [8, 'Plan the route to Ruin Station', second], 'behind the tunnel');
  is(true, P, 'Pyro VI', 'Ruin Station');
  assert.deepEqual(lit(), [11, 'Sell in the station', 'Sell in the station for 600 aUEC']);
});

test('a run is followed with the steps of its way', () => {
  const w = trade({ prices: [price('Food', 'arc', { buy: 10, stock: 40 }), price('Food', 'hur', { sell: 30, room: 40 })] });
  const run = [idIn(w, 'Food'), idOf.arc, idOf.hur].join(':');
  const { follow } = w.api.way({ run, from: w.here });
  assert.deepEqual(follow.amounts, { [idIn(w, 'Food')]: 40 }, 'what is bought is what is sold');
  const f = w.api.follow(follow);
  assert.deepEqual([f?.kind, f?.id, f?.of], ['run', run, 9]);
});

// ---- what is missing

test('a place that is no longer in the data says so and has no steps', () => {
  const w = trade();
  const got = w.api.way({ stops: [{ place: 'Nowhere Station', system: S, sell: { [idIn(w, 'Metal')]: 5 } }], from: w.here });
  assert.deepEqual([got.steps, got.n, got.of, got.lines.map((l) => [l.kind, l.text])], [[], 0, 0, [['gone', 'This place is no longer in the data.']]]);
});

test('a place of nothing but spaces is no place, also when the helper knows where the player is', () => {
  const w = trade();
  w.api.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: S, by: 'you', seen: NOW } });
  const stops = [{ place: ' ', system: S }];
  assert.deepEqual([w.api.way({ stops }).steps, texts(w.api.way({ stops }), 'gone'), w.api.follow({ kind: 'way', stops })], [[], ['This place is no longer in the data.'], null]);
});

test('where nobody has reported that a thing is sold or rented out, the step says just that', () => {
  const w = trade();
  const how = (does, buy) => step(w.api.way({ stops: [{ place: AT.arc, system: S, buy }], from: w.here }), does).how.at(-1);
  assert.deepEqual([how('buy', { id: idIn(w, 'Gun') }), how('rent', { id: 'hauler', rent: true })], ['Nobody has reported that they sell it there.', 'Nobody has reported that they rent it out there.']);
});

test('from a belt that is on no map the shops of its star system come first', () => {
  const w = trade({ prices: [price('Food', 'arc', { buy: 10, stock: 40 }), price('Food', 'ash', { buy: 9, stock: 40 })] });
  w.api.setSettings({ at: { place: 'Aaron Halo', name: 'Aaron Halo', system: S, by: 'you', seen: NOW } });
  const [metal, food] = ['Metal', 'Food'].map((name) => idIn(w, name));
  assert.deepEqual([w.api.worth(metal).best.system, w.api.howToGet(food).offer.system], [P, S], 'three times the price is worth the tunnel, one aUEC is not');
  assert.deepEqual([w.api.worth(metal).without.system, w.api.sellAll([{ id: metal, scu: 5 }]).single.system], [S, P]);
});

test('nothing asked, nonsense and unknown things give an empty way or a shorter one, never an error', () => {
  const w = trade();
  const empty = { steps: [], n: 0, of: 0, seconds: null, jumps: null, lines: [], title: null, stops: [], sum: 0, oldest: null, from: null, follow: null };
  for (const o of [undefined, null, 5, 'x', [], {}, { stops: null }, { stops: 'ARC' }, { stops: [null, 5, {}, { place: 7 }, { place: '' }] }, { run: 'x' }, { run: 5 }]) assert.deepEqual(w.api.way(o), empty, JSON.stringify(o));
  assert.deepEqual(kinds(w.api.way({ stops: [AT.arc], from: 'Area 18' })), ['route', 'fly', 'land'], 'a place may be only its name');
  for (const more of [{ sell: { gone: 5 } }, { sell: [null, 7, {}] }, { buy: 'gone' }, { buy: 5 }, { refine: 'gone' }, { refine: true }, { job: 5 }, { sell: { gone: 'many' } }, { load: 'x' }, { sell: { id: idIn(w, 'Metal'), count: { toString: null } } }, { refine: { key: 'x', scu: { toString: null } } }]) assert.ok(w.api.way({ stops: [{ place: AT.arc, system: S, ...more }], from: w.here, amounts: 7 }).steps.length >= 3, JSON.stringify(more));
});

test('every step is plain data, and its keys and its help stand in the answers of the helper', () => {
  const w = trade({ prices: [price('Food', 'arc', { buy: 10, stock: 40 }), price('Food', 'ash', { buy: 5, stock: 40 })], things: [gear('Helmet', 'arc', { buy: 250 })] });
  const [metal, gun, food, helmet] = ['Metal', 'Gun', 'Food', 'Helmet'].map((name) => idIn(w, name));
  w.api.addStash('Gun', 'Orison', 2, gun);
  w.api.addStash('Metal', 'Orison', 2, metal);
  const stops = [{ sell: { [metal]: 2 } }, { sell: { [gun]: 2 } }, { buy: { id: food, count: 4 } }, { buy: { id: helmet } }, { buy: { id: 'hauler' } }, { buy: { id: 'hauler', rent: true } }, {}].flatMap((what) => ['arc', 'tdd', 'samson', 'ruin', 'ash'].map((key) => ({ place: AT[key], system: ['ruin', 'ash'].includes(key) ? P : S, ...what })));
  const all = [...stops, { place: 'Hurston', system: S }].map((stop) => w.api.way({ stops: [stop], from: w.here }));
  const answers = new Map(howto.answers.map((a) => [a.id, a]));
  const known = new Set(howto.answers.flatMap((a) => a.keys.map((k) => `${k.action}|${k.keys}`)));
  for (const got of all) {
    assert.deepEqual(structuredClone(got), got);
    assert.ok(got.steps.length, got.title);
    for (const s of got.steps) {
      assert.ok(s.help === null || answers.has(s.help), `no answer ${s.help}`);
      for (const k of s.keys) assert.ok(known.has(`${k.action}|${k.keys}`), `${s.title}: no key ${k.action} ${k.keys}`);
      assert.ok([null, 'jump', 'landed', 'place'].includes(s.doneBy) && s.how.every((t) => typeof t === 'string' && t) && s.title, s.title);
      assert.deepEqual(Object.keys(s).sort(), [...['doneBy', 'flight', 'help', 'how', 'keys', 'kind', 'lines', 'sign', 'stop', 'title', 'way'], ...['copy', 'loading', 'photo', 'plan', 'refine', 'to'].filter((k) => k in s)].sort(), s.title);
    }
  }
});

test('before the data is in there is a way, but nothing about it is known', () => {
  const { api } = require('../src/service').createService({ dir: require('./temp.cjs')(), now: () => NOW, net: {} });
  const got = api.way({ stops: [{ place: AT.arc, system: S, sell: { metal: 5 } }], from: { place: AT.tdd, system: S } });
  assert.deepEqual([kinds(got), got.seconds, got.title, got.lines], [['route', 'fly', 'land', 'sell'], null, 'Fly to ARC-L1 and sell', []]);
  const load = (id) => step(api.way({ stops: [{ place: AT.arc, system: S, load: [{ id, count: 5, place: 'Orison', system: S }] }], from: { place: AT.tdd, system: S } }), 'load');
  assert.deepEqual([load('commodity|metal').how, load('gun').how.length], [[...lift('Orison'), 'Bring the boxes up with the freight elevator and load them.'], 1], 'no name, so no line that would say "5 null"');
  assert.equal(api.way({ stops: [{ place: AT.arc, system: S, buy: { metal: 5 } }], from: { place: AT.tdd, system: S } }).title, 'Fly to ARC-L1 and buy it', 'its name comes with the data');
  assert.deepEqual([step(got, 'sell').title, step(got, 'sell').how, step(got, 'sell').lines, got.stops[0].left], ['Sell there', [], [], []], 'that nobody buys it would be a guess');
});
