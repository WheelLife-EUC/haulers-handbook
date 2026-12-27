'use strict';
// A small market for the tests of selling, trade runs and the way there: nine places in two star systems, a map on which the flights take round times, and four ships.
// Each test says itself what is bought and sold where.
const { make } = require('./world.cjs');
const { raw, NOW } = require('./fixture.cjs');

const DAY = 86400000;
const S = { star_system_name: 'Stanton', is_available_live: 1 };
const P = { star_system_name: 'Pyro', is_available_live: 1 };
const spot = (id, name, planet_name, more) => ({ id, name, planet_name, ...more });
/** Terminal -> the place it stands in, as the offers write it. */
const AT = { tdd: 'Area 18, ArcCorp', arc: 'ARC-L1 Wide Forest Station, ArcCorp', hur: 'HUR-L1 Green Glade Station, Hurston', samson: "Samson & Son's, Hurston", tiny: 'Tiny Camp, Hurston', ruin: 'Ruin Station, Pyro VI', ash: 'Ashland, Pyro V', cru: 'Orison, Crusader', oven: 'Oven, Aberdeen' };
const TERMINALS = [
  ['tdd', 'TDD', { ...S, planet_name: 'ArcCorp', city_name: 'Area 18', id_city: 1 }],
  ['arc', 'Admin - ARC-L1', { ...S, planet_name: 'ArcCorp', space_station_name: 'ARC-L1 Wide Forest Station', id_space_station: 1, is_auto_load: 1 }],
  ['hur', 'Admin - HUR-L1', { ...S, planet_name: 'Hurston', space_station_name: 'HUR-L1 Green Glade Station', id_space_station: 2, is_auto_load: 1 }],
  ['samson', "Samson & Son's", { ...S, planet_name: 'Hurston', outpost_name: "Samson & Son's", id_outpost: 1 }],
  ['tiny', 'Tiny Camp', { ...S, planet_name: 'Hurston', outpost_name: 'Tiny Camp', id_outpost: 2 }],
  ['ruin', 'Admin - Ruin Station', { ...P, planet_name: 'Pyro VI', space_station_name: 'Ruin Station', id_space_station: 3, is_auto_load: 1 }],
  ['ash', 'Ashland', { ...P, planet_name: 'Pyro V', outpost_name: 'Ashland', id_outpost: 3 }],
  ['cru', 'Orison Admin', { ...S, planet_name: 'Crusader', city_name: 'Orison', id_city: 2 }],
  ['oven', 'Oven', { ...S, planet_name: 'Hurston', moon_name: 'Aberdeen', outpost_name: 'Oven', id_outpost: 4 }],
].map(([key, name, more], i) => ({ key, id: 201 + i, name, ...more }));
const idOf = Object.fromEntries(TERMINALS.map((t) => [t.key, t.id]));

/** In million km. A flight of 4 takes 45 seconds, and each million more another five: 60 to ARC-L1, 180 to Hurston, 240 and a jump to Ruin Station. */
const on = (name, system, x, y, more = {}) => ({ name, system, x, y, z: 0, ...more });
const MAP = {
  places: [
    on('ArcCorp', 'Stanton', 0, 0, { body: 'Planet', size: 0.001 }), on('Area18', 'Stanton', 0, 0, { on: 'ArcCorp' }), on('ARC-L1 Wide Forest Station', 'Stanton', 0, 7),
    on('Hurston', 'Stanton', 31, 0, { body: 'Planet', size: 0.001 }), on('HUR-L1 Green Glade Station', 'Stanton', 31, 7), on('Aberdeen', 'Stanton', 31, 0.1, { body: 'Moon' }),
    on('Crusader', 'Stanton', 0, 51, { body: 'Planet', size: 0.001 }), on('Pyro Gateway', 'Stanton', 0, -19),
    on('Stanton Gateway', 'Pyro', 0, 0), on('Pyro VI', 'Pyro', 19, 1, { body: 'Planet', size: 0.001 }), on('Ruin Station', 'Pyro', 19, 0), on('Pyro V', 'Pyro', 19, 4, { body: 'Planet', size: 0.001 }),
  ],
  drives: [{ name: 'Plain Drive', speed: 200e6, first: 10e6, second: 10e6, engage: 1500, spool: 5, ships: ['hauler', 'barge', 'dart', 'aurora-mk-i-mr'] }],
};
const SHIPS = [['hauler', 'Hauler', 40, 'M', '1,2,4,8'], ['barge', 'Barge', 100, 'L', null], ['dart', 'Dart', 0, 'S', null], ['aurora-mk-i-mr', 'Aurora Mk I MR', 3, 'S', '1']];

const ids = new Map();
const numberOf = (name) => { if (!ids.has(name)) ids.set(name, ids.size + 1); return ids.get(name); };
/** What players reported of one cargo at one terminal: the price, how much is there, or room for how much, and what a shop asked or paid on average. `code` is the word for that, from 1 (empty) to 7 (full). */
const price = (name, key, { buy = 0, sell = 0, stock = 0, room = 0, days = 1, boxes = null, code = 3, usual = 0 }) => ({
  id_commodity: numberOf(name), commodity_name: name, id_terminal: idOf[key], price_buy: buy, price_sell: sell, price_buy_avg: buy && usual, price_sell_avg: sell && usual, scu_buy: stock, scu_sell: room,
  status_buy: buy ? code : 0, status_sell: sell ? code : 0, container_sizes: boxes, date_modified: Math.floor(NOW / 1000 - days * 86400),
});
/** The same for gear. */
const gear = (name, key, { buy = 0, sell = 0, days = 1, id = '' }) => ({ id_item: 1000 + numberOf(name), id_category: 18, item_name: name, item_uuid: id, id_terminal: idOf[key], price_buy: buy, price_sell: sell, date_modified: Math.floor(NOW / 1000 - days * 86400) });

/** What the service starts with. `prices` are rows of price(), `things` rows of gear(). */
function data({ prices = [], things = [], ores = [], illegal = [], more = {} } = {}) {
  const r = { ...raw(), gameMap: MAP };
  const names = [...new Set([...prices, ...ores].map((p) => p.commodity_name))];
  return {
    ...r, uexTerminals: TERMINALS, uexCommodities: names.map((name) => ({ id: numberOf(name), name, code: name.slice(0, 4), kind: 'Metal', is_illegal: Number(illegal.includes(name)) })),
    uexCities: [spot(1, 'Area 18', 'ArcCorp', { ...S, is_armistice: 1, is_monitored: 1 }), spot(2, 'Orison', 'Crusader', { ...S, is_armistice: 1, is_monitored: 1 })],
    uexStations: [spot(1, 'ARC-L1 Wide Forest Station', 'ArcCorp', { ...S, is_armistice: 1, is_monitored: 1, has_refinery: 1 }), spot(2, 'HUR-L1 Green Glade Station', 'Hurston', { ...S, is_armistice: 1 }), spot(3, 'Ruin Station', 'Pyro VI', { ...P, is_armistice: 1 })],
    uexOutposts: [spot(1, "Samson & Son's", 'Hurston', S), spot(2, 'Tiny Camp', 'Hurston', { ...S, pad_types: 'XS,S' }), spot(3, 'Ashland', 'Pyro V', { ...P, pad_types: 'S,M,L' }), spot(4, 'Oven', 'Hurston', { ...S, moon_name: 'Aberdeen' })],
    uexCommodityPrices: prices, uexItemPrices: things, uexRawPrices: ores,
    uexVehicles: SHIPS.map(([uuid, name, scu, pad_type, container_sizes], i) => ({ id: 50 + i, name, name_full: `RSI ${name}`, uuid, scu, pad_type, container_sizes })),
    wikiVehicles: SHIPS.map(([uuid, name, cargo]) => ({ uuid, name, slug: uuid, maker: 'RSI', cargo, role: 'Freight', status: 'flight-ready' })),
    uexVehicleBuy: [], uexVehicleRent: [], ...more,
  };
}
/** The service with it, for a player with a ship and some money who stands in Area 18, or knows nothing yet: `ship: null, money: null`. */
function market({ ship = 'hauler', scu, money = 100000, now, net, dial, lock, ...world } = {}) {
  const made = make({ data: data(world), now, net, ...(dial && { dial }), ...(lock && { lock }) });
  const own = SHIPS.find(([id]) => id === ship);
  made.s.api.setSettings({ ...(own && { shipId: ship, scu: scu ?? own[2] }), ...(money != null && { budget: money }) });
  return { ...made, api: made.s.api, here: { place: AT.tdd, system: 'Stanton' } };
}

module.exports = { market, price, gear, numberOf, AT, idOf, TERMINALS, NOW, DAY };
