'use strict';
// Up to three ships side by side: the numbers of each, and which one is best at what.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bestOf } = require('../src/api/shape');
const { make, world, LIVE } = require('./world.cjs');
const { dump, labels } = require('./dump.cjs');
const { yard, NOW, PYRO } = require('./yard.cjs');
const { makeUpdate } = require('../src/data/update');

const DAY = 86400;
/** The Gladius of the small world, and three more. */
function hangar(net) {
  const data = world();
  const [{ date_modified: when }] = data.uexVehicleBuy;
  const add = (id, name, scu, price, date, facts) => {
    data.uexVehicles.push({ id, name, name_full: `Drake ${name}`, uuid: `ship-${id}`, scu, crew: '1', container_sizes: '1,2,8', pad_type: 'S' });
    if (price) data.uexVehicleBuy.push({ id_vehicle: id, id_terminal: 107, price_buy: price, date_modified: date, vehicle_name: name });
    data.wikiVehicles.push({ uuid: `ship-${id}`, name, slug: `drake-${id}`, maker: 'Drake Interplanetary', cargo: scu, role: 'Freight', loaners: [], ...facts });
  };
  add(21, 'Cutlass', 46, 1700000, when, { shield: 9000, scm: 210, claim: { minutes: 6 } });
  add(22, 'Vulture', 12, 900000, when - 200 * DAY, { shield: 5000, scm: 200, claim: { minutes: 9 } });
  add(23, 'Caterpillar', 576, null, when, { shield: 9000, scm: 120, claim: { minutes: 20 } });
  return make({ data, net }).s;
}
const idOf = (s, name) => s.api.ships({ q: name }).rows[0].id;

test('the best number of a row is marked, unless there is nothing to compare', () => {
  const things = [{ cargo: 12, price: 500, crew: 1 }, { cargo: 46, price: null, crew: 1 }, { cargo: 46, price: 900, crew: 1 }];
  assert.deepEqual(bestOf(things, { high: ['cargo', 'crew', 'beds'], low: ['price'] }), { cargo: [1, 2], crew: [], beds: [], price: [0] });
  assert.deepEqual(bestOf([{ cargo: 5 }], { high: ['cargo'] }), { cargo: [] }, 'one alone is not better than anybody');
  assert.deepEqual(bestOf([], { high: ['cargo'] }), {});
});
test('three ships side by side: what each can do, what it costs, and which is best at what', async () => {
  const s = hangar();
  const { ships, best } = await s.api.shipCompare(['Cutlass', 'Vulture', 'Caterpillar', 'Gladius'].map((name) => idOf(s, name)));
  assert.deepEqual(ships.map((x) => [x.name, x.cargo, x.shield, x.box, x.claim]), [['Cutlass', 46, 9000, 8, 6], ['Vulture', 12, 5000, 8, 9], ['Caterpillar', 576, 9000, 8, 20]], 'no more than three');
  assert.deepEqual([best.cargo, best.shield, best.scm, best.claim], [[2], [0, 2], [0], [0]]);
  assert.deepEqual(ships.map((x) => x.buy?.price ?? null), [1700000, 900000, null]);
  assert.deepEqual(best.price, [], 'the report about the Vulture is too old to win, and the third is not sold');
});
test('each price is that of the shop to go to, as on the page of the ship, and the kinds of work stand beside it', async () => {
  const { s } = yard({ more(add, data) {
    add('Near', { rent: 2600, buy: 90000, uex: { is_salvage: 1 } });
    add('Else', { rent: 2550 });
    const near = data.uexVehicles.find((v) => v.name === 'Near');
    data.uexVehicleRent.push({ id_vehicle: near.id, id_terminal: PYRO, price_rent: 500, date_modified: NOW / 1000 - DAY, vehicle_name: 'Near' });
  } });
  s.api.setSettings({ at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } });
  const { ships: [near, other], best } = await s.api.shipCompare(['s-Near', 's-Else']);
  const { rentPick, buyPick } = s.api.ship('s-Near');
  assert.deepEqual([near.rentPick, near.buyPick, near.rentPrice, near.price, near.rent.price], [rentPick, buyPick, 2600, 90000, 2600], 'not the 500 behind the jump tunnel');
  assert.deepEqual([best.rentPrice, best.price, other.price, near.roles, other.roles], [[1], [], null, ['salvage'], []]);
});
test('a loaner is found by its name where the wiki knows it under another number', () => {
  const { s } = yard({ more(add) {
    add('Red', { scu: 12 });
    add('Triage', { loaners: [{ uuid: 's-Cutlass', name: 'Cutlass' }, { uuid: 'an-older-record', name: 'Red' }, { uuid: 'nobody', name: 'Never Heard Of' }] });
  } });
  assert.deepEqual(s.api.ship('s-Triage').loaners, [{ name: 'Cutlass', id: 's-Cutlass' }, { name: 'Red', id: 's-Red' }, { name: 'Never Heard Of', id: null }]);
});
test('a ship that is not made for mining has no ore hold, so the one that has one wins', async () => {
  const { s } = yard({ more(add) { add('Digger', { ore: 32, uex: { is_mining: 1 } }); add('Drill', { uex: { is_mining: 1 } }); add('Truck', { scu: 9 }); } });
  const ore = async (...names) => { const { ships, best } = await s.api.shipCompare(names.map((n) => `s-${n}`)); return [ships.map((x) => x.ore), best.ore]; };
  assert.deepEqual([await ore('Truck', 'Digger'), await ore('Drill', 'Digger'), await ore('Truck', 'Cutlass')], [[[null, 32], [1]], [[null, 32], []], [[null, null], []]], 'of the Drill nobody knows it');
});
test('what only the wiki knows about a ship comes in when it is asked for', async () => {
  const asked = [];
  const s = hangar({ wikiDetail: async (_, uuid) => { asked.push(uuid); return { weaponry: { pilot_sustained_dps: uuid === 'ship-21' ? 900 : 300 }, vehicle_inventory: 2e6 }; } });
  const ids = ['Cutlass', 'Vulture'].map((name) => idOf(s, name));
  const first = await s.api.shipCompare(ids);
  assert.deepEqual([asked.length, first.ships[0].guns], [0, null], 'the first answer comes at once');
  const { ships, best } = await s.api.shipCompare(ids, true);
  assert.deepEqual([ships.map((x) => x.guns), best.guns, best.storage], [[900, 300], [0], []]);
});
test('a ship twice, one that is gone, and junk', async () => {
  const s = hangar();
  const one = idOf(s, 'Cutlass');
  assert.equal((await s.api.shipCompare([one, one, 'nobody'])).ships.length, 1);
  for (const junk of [undefined, null, 7, 'nobody', {}, [null, {}, []]]) assert.deepEqual(await s.api.shipCompare(junk), { ships: [], best: {}, guided: null });
});

/** The 300i with guns for the pilot, a turret and one the ship fires by itself, in the newest patch. The wiki still has older numbers for it. */
function armed({ sustained = 301.57, wiki = {} } = {}) {
  const files = dump(true);
  Object.assign(files.weapons.shipWeapons[0], { recordName: 'EntityClassDefinition.ZAP_S1', sustainedDps: sustained });
  files['ship-components'].weapons = [{ id: 'u-zapper', name: 'Zapper', recordName: 'EntityClassDefinition.ZAP_S1', size: 1 }]; // every gun stands there too, without its damage
  const gun = (...controls) => ({ item: 'ZAP_S1', name: 'Zapper', size: 1, type: 'WeaponGun', count: controls.length, stations: controls.map((control) => ({ port: 'p', control })), ports: [] });
  for (const v of files.ships.vehicles) {
    Object.assign(v, { flight: { ...v.flight, pitch: 60 }, totals: { ...v.totals, missiles: 8 }, insurance: { baseWaitTimeMinutes: 6.5, mandatoryWaitTimeMinutes: 2, baseExpeditingFee: 3040 } });
    v.loadout.weapons = [gun('pilot', 'pilot'), gun('manned', 'remote', 'ai'), { item: 'MINER_S1', name: 'Miner', size: 1, type: 'WeaponMining', stations: [{ port: 'm', control: 'pilot' }], ports: [] }];
  }
  const data = world();
  data.wikiVehicles.push({ uuid: 'u-old', name: '300i', slug: 'orig-300i', maker: 'Origin', cargo: 8, shield: 2000, health: 800, status: 'flight-ready', claim: { minutes: 9, fastMinutes: 3, fastCost: 5000 } });
  data.gameUpdate = makeUpdate({ before: dump(), after: files, raw: data, labels, info: LIVE });
  return make({ data, net: { wikiDetail: async () => ({ weaponry: { pilot_sustained_dps: 224, turret_sustained_dps: 50 }, agility: { pitch: 40 }, seating: { beds: 3 }, ...wiki }) } }).s;
}
test('what the guns do, how it turns and its missiles come from the newest patch, not from the older numbers of the wiki', async () => {
  const s = armed();
  const { extras } = await s.api.shipMore(idOf(s, '300i'));
  assert.deepEqual([extras.guns, extras.turrets, extras.turn, extras.missiles], [603.1, 603.1, 60, 8], 'two guns for the pilot, two for the crew. What fires by itself and a mining laser count for nobody');
  assert.equal(extras.bed, true, 'how many beds there are nobody counts right');
  const { ships: [one] } = await s.api.shipCompare([idOf(s, '300i')]);
  assert.deepEqual([one.guns, one.turrets, one.turn, one.missiles], [603.1, 603.1, 60, 8], 'known at once, without asking the wiki');
});
test('a ship that is new in the patch has them too', async () => {
  const s = armed();
  const { extras } = await s.api.shipMore(idOf(s, 'M60'));
  assert.deepEqual([extras.guns, extras.turn, extras.bed ?? null], [603.1, 60, null]);
  for (const name of ['M60', '300i']) assert.deepEqual(s.api.ship(idOf(s, name)).facts.claim, { minutes: 6.5, fastMinutes: 2, fastCost: 3040 }, `how long the insurance takes for ${name}`);
});
test('a gun nobody knows the damage of: then the wiki is all there is', async () => {
  const s = armed({ sustained: null });
  const { extras } = await s.api.shipMore(idOf(s, '300i'));
  assert.deepEqual([extras.guns, extras.turrets, extras.turn], [224, 50, 60]);
});
