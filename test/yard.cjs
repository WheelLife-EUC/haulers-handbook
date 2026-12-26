'use strict';
// A small yard for the tests of ships, parts and blueprints: a Cutlass with seven slots, parts for them, and the shops that have some of those.
const assert = require('node:assert/strict');
const { make, world, mission, LIVE } = require('./world.cjs');
const { LAYOUT } = require('../src/data/update');
const { NOW } = require('./fixture.cjs');

const DAY = 86400;
const AREA18 = 107, HURSTON = 75, PYRO = 90; // terminals of the small world
const plain = (x) => assert.deepEqual(structuredClone(x), x, 'an answer is plain data');

const metric = (key, value, better = 'high') => ({ key, label: key, value, better, unit: '' });
const shield = (hp, delay = 8) => ['Shield', [metric('hp', hp), metric('delay', delay, 'low')]];
const cooler = (cooling) => ['Cooler', [metric('cooling', cooling)]];
const gun = (sustained) => ['WeaponGun', [metric('dps', sustained * 2), metric('sustained', sustained)]];
/** The parts of the shipyard, and what the shops have: [type and numbers, price, terminal]. Without a price nobody sells it. */
const PARTS = {
  Stop: [shield(100), 500], Chimalli: [shield(150), 3000], Lorica: [shield(150), 12000], Obscura: [shield(110), 9000], Shroud: [shield(140, 9), 100], Weak: [shield(60), 50], Rare: [shield(900)],
  ColdSnap: [cooler(100), 700], RapidCool: [cooler(130), 5000], Panther: [gun(100), 900], Badger: [gun(90), 100],
  Focus: [['MiningModifier', [metric('power', -15), metric('window', 30)]], 3800], Vaux: [['MiningModifier', [metric('power', 0), metric('window', 5)]], 2000],
};
const SHELVES = { Shield: 201, Cooler: 202, WeaponGun: 203, MiningModifier: 204, QuantumDrive: 205 };
const EFFECTS = { Focus: [['power', -15, 'high'], ['window', 30, 'high']], Vaux: [['window', 5, 'high'], ['rate', -20, 'high']] };

const port = (name, type, eq, ports = null, extra = {}) => ({ name, type, editable: true, sizes: { min: 2, max: 2 }, compatible_types: [{ type, sub_types: [] }], equipped_item: eq && { uuid: `p-${eq}`, name: eq }, ports, ...extra });
const mount = (name, sub, eq) => port(name, 'Turret', 'VariPuck', [port('hardpoint_class_2', 'WeaponGun', eq)], { sub_type: sub });
const CUTLASS = {
  weaponry: { pilot_sustained_dps: 200, turret_sustained_dps: 100 },
  ports: [
    mount('hardpoint_gun_left', 'GunTurret', 'Panther'), mount('hardpoint_gun_right', 'GunTurret', 'Panther'), mount('hardpoint_turret', 'MannedTurret', 'Panther'),
    port('hardpoint_shield_generator_left', 'Shield', 'Stop'), port('hardpoint_cooler_left', 'Cooler', 'ColdSnap'), port('hardpoint_cooler_right', 'Cooler', 'ColdSnap'),
    { name: 'module', type: null, editable: true, sizes: { min: 2, max: 2 }, compatible_types: [{ type: 'MiningModifier', sub_types: [] }], equipped_item: null },
  ],
};

/** A small world with some ships, their parts and the shops for them. `parts` are more of those, `ports` more slots of the Cutlass. */
function yard({ net, money = 20000, ship = 'Cutlass', parts = {}, ports = [], more = () => {}, ...o } = {}) {
  const data = world();
  const when = NOW / 1000 - DAY;
  data.uexCategories.push(...Object.entries(SHELVES).map(([name, id]) => ({ id, name })));
  for (const [name, [[type, metrics], price, terminal = AREA18]] of Object.entries({ ...PARTS, ...parts })) {
    data.wikiComponents.push({ uuid: `p-${name}`, name, type, subType: 'UNDEFINED', size: 2, grade: 'A', requiredTags: [], metrics, ...(EFFECTS[name] && { mining: { uuid: `p-${name}`, name, size: 2, kind: 'module', effects: EFFECTS[name].map(([key, n, better]) => ({ key, label: key, value: String(n), n, better, good: n > 0 })) } }) });
    if (price) data.uexItemPrices.push({ id_item: 100, id_category: SHELVES[type], id_terminal: terminal, price_buy: price, date_modified: when, item_name: name, item_uuid: `p-${name}` });
  }
  let id = 20;
  const add = (name, { scu = 0, buy, rent, uex, at = AREA18, ...facts } = {}) => {
    id++;
    data.uexVehicles.push({ id, name, name_full: `Drake ${name}`, uuid: `s-${name}`, scu, crew: '1', pad_type: 'M', container_sizes: '1,2', ...uex });
    if (buy) data.uexVehicleBuy.push({ id_vehicle: id, id_terminal: at, price_buy: buy, date_modified: when, vehicle_name: name });
    if (rent) data.uexVehicleRent.push({ id_vehicle: id, id_terminal: at, price_rent: rent, date_modified: when, vehicle_name: name });
    data.wikiVehicles.push({ uuid: `s-${name}`, name, slug: `drak-${name}`, maker: 'Drake', cargo: scu, role: 'Freight', loaners: [], ...facts });
  };
  add('Cutlass', { scu: 46, buy: 1700000, rent: 40000, shield: 100, missiles: 4, claim: { minutes: 9.99, fastMinutes: 3.33, fastCost: 6251 } });
  more(add, data);
  const made = make({ data, net: { wikiDetail: async (_, uuid) => { if (uuid === 's-Cutlass') return { ...CUTLASS, ports: [...CUTLASS.ports, ...ports] }; throw new Error('site is down'); }, ...net }, ...o });
  if (money != null) made.s.api.coachSet({ money });
  if (ship) made.s.api.setSettings({ shipId: `s-${ship}` });
  return made;
}

/** The newest patch with nothing in it but which jobs give which blueprints, { pool: { blueprints, jobs: [[id, chance]] } }, and what the parts of some of them take. */
function patch(data, pools, details = {}) {
  const givers = Object.groupBy(Object.values(pools).flatMap((p) => p.blueprints.flatMap((b) => p.jobs.map(([id]) => ({ b, id })))), (x) => x.b);
  data.gameUpdate = {
    layout: LAYOUT, ...LIVE, gone: [], copies: [], ranks: {}, parts: {}, ships: {}, newShips: [], blueprints: Object.fromEntries(Object.entries(givers).map(([b, jobs]) => [b, { missionCount: new Set(jobs.map((x) => x.id)).size }])), newBlueprints: [], jobs: {}, newJobs: [], trades: {}, newFactions: [], newPlaces: [], ladders: [], pieces: {}, things: {},
    pools, details: { ships: {}, gear: {}, blueprints: details },
  };
}

// --- The same with blueprints: Agricium costs 8,000 a SCU at Hurston, Tungsten 500 in boxes of four in Area 18, and nobody sells Hadanite. ---

const TDD = 12; // the terminal for cargo in Area 18
const jump = (speed, spool, fuel) => ['QuantumDrive', [metric('speed', speed), metric('spool', spool, 'low'), { ...metric('fuel', fuel, 'low'), label: 'Fuel' }]];
const DRIVES = { Rush: [jump(240, 7.5, 4), 9000], Huracan: [jump(300, 7.2, 1), 226800], Hemera: [jump(330, 6.2, 3), 168000], Bolt: [jump(300, 8, 1), 1000], Mirage: [shield(150), 30000, HURSTON], Bulwark: [shield(400)] };
const [AGRI, TUNG, HAD] = [{ name: 'Agricium', uuid: null, scu: 0.36, count: null }, { name: 'Tungsten', uuid: null, scu: 0.5, count: null }, { name: 'Hadanite', uuid: null, scu: null, count: 7 }];
const POOLS = { drives: { blueprints: ['bp-Huracan', 'bp-Lorica'], jobs: [['first-run', 100], ['easy', 100], ['easy-2', 100]] }, one: { blueprints: ['bp-Bulwark'], jobs: [['now-and-then', 25]] }, ranked: { blueprints: ['bp-Mirage', 'bp-Bulwark', 'bp-Rush'], jobs: [['hard', 100]] }, always: { blueprints: ['bp-Rush'], jobs: [['easy', 100]] } };
function shipyard({ money = 1000000, more = () => {}, pools = POOLS, ...o } = {}) {
  return yard({
    money, parts: DRIVES, ports: [port('hardpoint_quantum_drive', 'QuantumDrive', 'Rush')], ...o,
    more(add, data) {
      const when = NOW / 1000 - 86400;
      const cargo = (name, id, price, boxes) => { data.uexCommodities.push({ id, name, code: name.slice(0, 4), kind: 'Metal', is_illegal: 0, uuid: null }); if (price) data.uexCommodityPrices.push({ id_commodity: id, commodity_name: name, id_terminal: TDD, price_buy: price, price_sell: 0, scu_buy: 100, status_buy: 5, status_sell: 0, container_sizes: boxes, date_modified: when }); };
      cargo('Tungsten', 11, 500, '4,8');
      cargo('Hadanite', 12);
      data.uexItemPrices.push({ id_item: 900, id_category: 18, id_terminal: AREA18, price_buy: 100000, date_modified: when, item_name: 'RediMake Item Fabricator', item_uuid: 'fab' });
      const made = (name, ingredients, seconds = 1170) => data.wikiBlueprints.push({ uuid: `bp-${name}`, outputUuid: `p-${name}`, name, seconds, time: `${seconds / 60} minutes`, isDefault: false, missionCount: 0, type: 'Quantum Drive', ingredients });
      made('Huracan', [AGRI, TUNG]); made('Lorica', [AGRI]); made('Mirage', [TUNG]); made('Bulwark', [TUNG, HAD]); made('Rush', [TUNG]); made('Vaux', [AGRI]); made('Rare', [AGRI]);
      const job = (id, title, x) => data.wikiMissions.push(mission(id, title, { faction: 'FTL Courier', type: 'Delivery', systems: ['Stanton'], hasBlueprints: true, ...x }));
      job('first-run', 'Entry level courier needed', { onceOnly: true }); job('easy', 'Entry level courier needed'); job('easy-2', 'Courier in Pyro', { systems: ['Pyro'] }); job('now-and-then', 'Need Resource for Research', { onceOnly: true }); job('hard', 'Senior courier', { standing: 'Jr. Contractor', minRep: 800, faction: 'Headhunters' });
      patch(data, pools);
      more(add, data);
    },
  });
}
/** The same, after somebody looked at the ship, so that its slots are known. */
async function looked(o) { const made = shipyard(o); await made.s.api.shipPlan('s-Cutlass'); return { ...made, api: made.s.api }; }

module.exports = { yard, patch, shipyard, looked, TUNG, HAD, port, metric, shield, gun, plain, DAY, AREA18, HURSTON, PYRO, NOW };
