'use strict';
// A small world for tests of the whole service: a few jobs, a place, a trade, and the newest patch laid over them.
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { makeUpdate } = require('../src/data/update');
const { raw, NOW, O3 } = require('./fixture.cjs');
const { dump, labels } = require('./dump.cjs');
const temp = require('./temp.cjs');

const mission = (uuid, title, extra = {}) => ({
  uuid, title, description: 'Do it.', debug: null, giver: null, faction: 'Headhunters', factionUuid: 'hh', type: 'Salvage', illegal: false, shareable: true, onceOnly: false,
  enemyMin: null, enemyMax: null, defend: false, rewardMin: null, rewardMax: null, currency: 'UEC', minutes: null, systems: ['Pyro'], hasBlueprints: false, hasPrerequisites: false,
  hauling: [], standing: null, minRep: null, maxRep: null, cost: 0, maxPlayers: null, cooldown: null, prison: false, failIfCriminal: false, released: true, reputation: [], url: `https://api.star-citizen.wiki/missions/${uuid}`, ...extra,
});
const world = () => {
  const r = raw();
  r.wikiMissions = [
    mission('m1', 'Out of Salvage', { rewardMax: 20000, reputation: [{ faction: 'Headhunters', amount: 400, scope: 'FactionReputation' }] }),
    mission('m2', 'Deal with [TargetName]', { type: 'Assassination', hasBlueprints: true }),
    mission('w1', 'Arrive to System', { faction: 'Wikelo Emporium', type: 'Other', reputation: [{ faction: 'Wikelo Emporium', amount: 20, scope: 'Wikelo' }] }),
  ];
  r.wikiFactions = [{ uuid: 'hh', name: 'Headhunters', scope: 'FactionReputation', ranks: [{ name: 'Neutral', min: 0 }, { name: 'Jr. Contractor', min: 800 }] }];
  r.wikiJobs = { w1: { uuid: 'w1', wants: [{ name: 'Agricium', uuid: null, count: null, scu: 5 }], gives: [{ name: 'Omnisky III Cannon', uuid: O3, count: 1 }], wrecks: [], after: [] } };
  r.wikiPlaces = [{ uuid: 'y', name: 'Yela', system: 'Stanton', type: 'Moon', parent: 'Crusader', groups: [
    { kind: 'ship', chance: 6, lists: ['a'], items: [{ name: 'Agricium (Ore)', share: 20, signature: 3885, tier: 'uncommon', qMin: 0, qMax: 700, cMin: 3, cMax: 5, cChance: 100, inside: [] }] },
    { kind: 'salvage', chance: 20, lists: ['b'], items: [{ name: 'Debris (Caterpillar)', share: 5, signature: 2000, inside: [] }] }] }];
  r.uexRefineryMethods = [{ name: 'Dinyx Solventation', rating_yield: 3, rating_cost: 1, rating_speed: 1 }, { name: 'Cormack', rating_yield: 1, rating_cost: 2, rating_speed: 3 }];
  r.uexRawPrices = [{ commodity_name: 'Agricium (Ore)', id_terminal: 12, price_sell: 3000, date_modified: Math.floor(NOW / 1000) }];
  r.wikiCommodities = [{ name: 'Agricium (Ore)', refined: 'Agricium', tier: 'uncommon', methods: ['Ship'], instability: 1, resistance: 0 }];
  return r;
};
const offline = () => ({ ok: false, code: 'offline', reached: false }); // UEX, which no test may ever reach
function make({ data = world(), net = {}, now = () => NOW, ...more } = {}) {
  const dir = temp();
  const cache = createStore(path.join(dir, 'cache'));
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  const calls = [];
  const log = (name, fn) => async (...args) => { calls.push([name, ...args]); return fn(...args); };
  const none = async () => { throw new Error('site is down'); };
  const web = Object.fromEntries(['wikiDetail', 'fetchCstonePage', 'fetchGuide', 'fetchStatus', 'pricePast', 'refresh'].map((k) => [k, log(k, net[k] ?? none)]));
  return { dir, calls, s: createService({ dir, now, net: { ...web, share: net.share ?? { user: log('user', offline), submit: log('submit', offline) } }, ...more }) };
}

/** The newest patch laid over the wiki. */
const LIVE = { fits: '4.10.3-LIVE.13165946', build: '5.0.205.51942', patch: '5.0.0', channel: 'HOTFIX', date: '2026-12-23', base: '4.10.201.48085', newer: true };
const old = (uuid, title, extra = {}) => mission(uuid, title, { faction: 'Adagio Holdings', standing: 'Jr. Contractor', minRep: 800, maxRep: 2200, reputation: [{ faction: 'Adagio Holdings', amount: 100, scope: 'FactionReputation' }], ...extra });
function patched({ net, info = LIVE, more = [], now, pools } = {}) {
  const r = world();
  r.wikiMissions.push(...more);
  r.wikiMissions.push(old('c-old', 'Old hull'), old('c-gone', 'Gone hull'), old('c-wolf', 'Wolf', { faction: 'Wikelo Emporium', standing: null, minRep: null, maxRep: null, reputation: [{ faction: 'Wikelo Emporium', amount: 100, scope: 'Wikelo' }] }));
  r.wikiJobs['c-wolf'] = { uuid: 'c-wolf', wants: [{ name: 'Wikelo Favor', uuid: 'u-favor', count: 5, scu: null }], gives: [{ name: '300i', uuid: 'u-old', count: 1 }], wrecks: [], after: [] };
  r.wikiVehicles.push({ uuid: 'u-old', name: '300i', slug: 'orig-300i', maker: 'Origin', cargo: 8, shield: 2000, health: 800, status: 'flight-ready' });
  r.wikiBlueprints.push({ uuid: 'b-zapper', outputUuid: 'u-zapper', name: 'Zapper', seconds: 540, time: '9 minutes', isDefault: false, missionCount: 0, type: 'Weapon Gun', ingredients: [{ name: 'Agricium', uuid: null, scu: 0.36, count: null }] });
  r.cstoneIndex.push({ id: 'u-rifle', name: 'Model-K2 Rifle', Sold: 0 });
  r.wikiPlaces.push({ uuid: 'p1', name: 'Aberdeen', system: 'Stanton', groups: [] });
  r.gameUpdate = makeUpdate({ before: dump(), after: dump(true), raw: r, labels, info });
  if (pools) r.gameUpdate.pools = pools;
  r.gameLoot = { 'u-rifle': [{ where: 'Onyx Facilities', how: 'Loot crates', chance: 4 }] };
  return make({ data: r, net, now });
}

module.exports = { mission, world, make, old, patched, LIVE };
