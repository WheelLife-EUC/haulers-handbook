'use strict';
// Opens every page in hidden windows on a small made-up world, with no website to ask, and fails when one of them is broken or empty, cuts a text off, shows something like "undefined",
// or leaves the keyboard nowhere. Most lists are missing in that world and hardly anything has a price: what holds here holds on the first day too. Skipped where Electron can't start.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createStore } = require('../src/data/store');
const { raw, O3 } = require('./fixture.cjs');

const now = Math.floor(Date.now() / 1000);
const job = (uuid, title, extra = {}) => ({
  uuid, title, description: 'Fly there.\\nCome back alive.', debug: null, giver: null, faction: 'Headhunters', factionUuid: 'hh', type: 'Salvage', illegal: false, shareable: true, onceOnly: false,
  enemyMin: null, enemyMax: null, defend: false, rewardMin: null, rewardMax: null, currency: 'UEC', minutes: null, systems: ['Pyro'], hasBlueprints: false, hasPrerequisites: false,
  hauling: [], standing: null, minRep: null, maxRep: null, cost: 0, maxPlayers: null, cooldown: null, prison: false, failIfCriminal: false, released: true, reputation: [], url: `https://api.star-citizen.wiki/missions/${uuid}`, ...extra,
});
const rock = (name, extra = {}) => ({ name, share: 20, signature: 3885, tier: 'uncommon', qMin: 245, qMax: 1000, cMin: 3, cMax: 5, cChance: 100, instability: 350, resistance: 0.5, inside: [], ...extra });
const spot = (id, name, system, extra) => ({ id, name, star_system_name: system, is_available_live: 1, has_quantum_marker: 1, has_shops: 1, has_refuel: 1, ...extra });

/** The fixture's few items, plus a little of everything the pages show. */
function world() {
  const gains = (faction, amount, scope = 'FactionReputation') => ({ reputation: [{ faction, amount, scope }] });
  const ranks = [['Neutral', 0], ['Jr. Contractor', 800], ['Contractor', 2200], ['Sr. Contractor', 5800]].map(([name, min]) => ({ name, min }));
  return {
    ...raw(),
    uexCities: [spot(1, 'Area 18', 'Stanton', { planet_name: 'ArcCorp', wiki: 'https://starcitizen.tools/Area_18', is_armistice: 1 })],
    uexStations: [spot(2, 'Ruin Station', 'Pyro', { planet_name: 'Pyro VI', has_refinery: 1 })],
    uexOutposts: [spot(3, "Samson & Son's", 'Stanton', { planet_name: 'Hurston', has_quantum_marker: 0 })],
    uexPoi: [spot(4, 'A Place With No Neighbors At All And Quite A Long Name', 'Nyx', { subtype: 'Multiple' })],
    uexJumpPoints: [{ star_system_origin_name: 'Stanton', star_system_destination_name: 'Pyro', orbit_origin_name: 'Pyro Gateway', orbit_destination_name: 'Stanton Gateway' }],
    uexFuel: [{ id_terminal: 12, commodity_name: 'Hydrogen Fuel', price_buy: 773, date_modified: now }],
    uexRawPrices: [{ commodity_name: 'Agricium (Ore)', id_terminal: 12, price_sell: 3000, date_modified: now }],
    uexRefineryMethods: [{ name: 'Dinyx Solventation', rating_yield: 3, rating_cost: 1, rating_speed: 1 }, { name: 'Cormack', rating_yield: 1, rating_cost: 2, rating_speed: 3 }],
    uexRefineryYields: [{ commodity_name: 'Agricium (Ore)', id_terminal: 90, space_station_name: 'Ruin Station', star_system_name: 'Pyro', value: 8, date_modified: now }],
    uexRefineryCapacities: [{ id_terminal: 90, value: 3765, date_modified: now }],
    wikiCommodities: [{ name: 'Agricium (Ore)', refined: 'Agricium', tier: 'uncommon', methods: ['Ship'], instability: 350, resistance: 0.5 }],
    wikiPlaces: [
      { uuid: 'y', name: 'Yela', system: 'Stanton', type: 'Moon', parent: 'Crusader', groups: [{ kind: 'ship', chance: 6, lists: ['a'], items: [rock('Agricium (Ore)')] }, { kind: 'salvage', chance: 20, lists: ['b'], items: [{ name: 'Debris (Caterpillar)', share: 5, signature: 2000, inside: [] }] }] },
      { uuid: 'n', name: 'Nyx I', system: 'Nyx', type: 'Planet', parent: null, isNew: true, groups: [{ kind: 'ship', chance: null, lists: ['c'], items: [rock('Agricium (Ore)', { share: null, signature: 1942, qMin: null, qMax: null, cMin: null, cMax: null, cChance: null, ground: ['semi arid'] })] }] },
    ],
    wikiFactions: [{ uuid: 'hh', name: 'Headhunters', description: 'A gang.', hq: 'Checkmate', lawful: false, scope: 'FactionReputation', ranks }],
    wikiMissions: [
      job('m1', 'Out of Salvage', { rewardMax: 20000, ...gains('Headhunters', 400) }),
      job('m2', 'Deal with [TargetName]', { type: 'Assassination', hasBlueprints: true, illegal: true, standing: 'Jr. Contractor', minRep: 800, ...gains('Headhunters', 900) }),
      job('w1', 'Arrive to System', { faction: 'Wikelo Emporium', type: 'Other', ...gains('Wikelo Emporium', 20, 'Wikelo') }),
    ],
    wikiJobs: { m1: { uuid: 'm1', wants: [], gives: [], wrecks: ['Drake Cutter'], after: [] }, w1: { uuid: 'w1', wants: [{ name: 'Agricium', uuid: null, count: null, scu: 5 }], gives: [{ name: 'Omnisky III Cannon', uuid: O3, count: 1 }], wrecks: [], after: [] } },
  };
}

function save(dir) {
  const { cstonePages, ...data } = world();
  const cache = createStore(path.join(dir, 'cache'));
  const details = createStore(path.join(dir, 'details'));
  for (const [name, value] of Object.entries(data)) cache.write(name, value);
  for (const [id, page] of Object.entries(cstonePages)) details.write(`cstone-${id}`, page);
  details.write('guide-Guide_New_Player_Guide', { title: 'New Player Guide', url: 'https://starcitizen.tools/Guide:New_Player_Guide', edited: 1780000000000, credit: 'From the wiki.', sections: [{ level: 1, heading: null, text: 'Welcome.\nContent outline\nBasics' }, { level: 2, heading: 'Basics', text: 'Press the keys.' }] }, 'layout 2');
}

/** The program's file, or null where it was never downloaded. */
function electronFile() { try { const file = require('electron'); return fs.existsSync(file) ? file : null; } catch { return null; } }
function check(file, args) {
  return new Promise((resolve) => {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE; // some editors set it, and then Electron is only Node
    const child = spawn(file, [path.join(__dirname, 'electron', 'screens.cjs'), ...args], { env, windowsHide: true, timeout: 110000 });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', () => resolve(''));
    child.on('close', () => resolve(out));
  });
}
const faults = (r) => [
  r.ms == null && 'never finished loading', ...r.errors, ...r.wrong, r.strange.length > 0 && `shows ${[...new Set(r.strange)].join(', ')}`, r.letters < 40 && 'is empty', ...r.under,
  r.ms != null && r.focus == null && 'leaves the keyboard nowhere', r.far < 0 && 'Tab does not reach its main button', r.far > 3 && `lets Tab stop at ${r.before.join(', ')} before its main button`,
].filter(Boolean).map((what) => `${r.name}: ${what}`);

for (const [size, name, ...more] of [['1420x940', 'in a wide window'], ['900x620', 'in the smallest window'], ['1350x930', 'in the smallest window with the largest letters', '--letters=150']]) {
  test(`every page draws ${name}`, { timeout: 120000 }, async (t) => {
    const file = electronFile();
    if (!file) return t.skip('Electron is not installed');
    const dir = require('./temp.cjs')();
    t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }); } catch { /* Windows still holds a file; its own clean-up takes the rest */ } });
    save(dir);
    const out = await check(file, [`--data=${dir}`, `--size=${size}`, '--offline', ...more]).catch(() => ''); // a file that is no program throws right away
    if (!out.trim()) return t.skip('Electron could not start here');
    const [, results] = /^RESULTS (.*)$/m.exec(out) ?? [];
    assert.ok(results, out.trim());
    assert.deepEqual(JSON.parse(results).flatMap(faults), []);
  });
}
