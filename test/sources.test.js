const test = require('node:test');
const assert = require('node:assert/strict');
const { SOURCES, fit, slimMission, slimVehicle, slimComponent } = require('../src/data/sources');

test('every source has its own name, a label, a site and a loader', () => {
  assert.equal(new Set(SOURCES.map((s) => s.name)).size, SOURCES.length);
  for (const s of SOURCES) {
    assert.ok(s.label && s.host && s.maxAgeHours > 0 && typeof s.load === 'function', s.name);
    if (s.tagFrom) assert.ok(SOURCES.findIndex((x) => x.name === s.tagFrom) < SOURCES.indexOf(s), `${s.name} needs ${s.tagFrom} first`);
  }
});
test('the mission record keeps rank limits, the rep track and the internal name', () => {
  const m = slimMission({
    uuid: 'm', title: '[Title]', debug_name: 'PU_Ruto_Invite', faction: { name: 'Vaughn', uuid: 'v' }, min_standing: { name: 'Jr. Contractor', min_reputation: 800 },
    max_standing: { name: 'Elite Contractor', min_reputation: 95250 }, reputation_gained: [{ faction: 'Vaughn', faction_uuid: 'v', amount: 60, scope: 'FactionReputation' }], min_crime_stat: 1, max_crime_stat: null,
  });
  assert.deepEqual([m.debug, m.factionUuid, m.standing, m.minRep, m.maxRep], ['PU_Ruto_Invite', 'v', 'Jr. Contractor', 800, 95250]);
  assert.deepEqual(m.reputation, [{ faction: 'Vaughn', amount: 60, scope: 'FactionReputation' }]);
  assert.deepEqual([m.crimeMin, m.crimeMax], [1, null]);
});
test('the wiki counts waiting times in the wrong unit and calls "not said" a no, so neither is taken over', () => {
  const m = (more) => slimMission({ uuid: 'm', title: 'X', cooldown: { label: '45 seconds' }, ...more });
  assert.deepEqual([m().cooldown, m({ shareable: true }).shareable, m({ shareable: false }).shareable], [null, true, null]);
});
test('every version of a job is asked for, page by page and side by side, and the order is kept', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    asked.push(String(url));
    const page = Number(/number%5D=(\d+)/.exec(url)[1]);
    await new Promise((r) => setTimeout(r, page === 2 ? 20 : 1));
    return { ok: true, json: async () => ({ data: [{ uuid: `p${page}`, title: 'X' }], meta: { last_page: 4 } }) };
  });
  const got = await SOURCES.find((s) => s.name === 'wikiMissions').load();
  assert.deepEqual(got.map((m) => m.uuid), ['p1', 'p2', 'p3', 'p4']);
  assert.ok(asked.length === 4 && asked.every((u) => u.includes('filter%5Bgrouped%5D=false')), asked.join('\n'));
});
test('a bare mission record does not break', () => {
  const m = slimMission({ uuid: 'm', title: 'X' });
  assert.deepEqual([m.minRep, m.maxRep, m.debug, m.factionUuid, m.reputation, m.systems], [null, null, null, null, [], []]);
});
test('the ship record keeps claim times, size, range and loaners', () => {
  const v = slimVehicle({
    uuid: 'x', name: 'Vulture', slug: 'v', insurance: { claim_time: 9.99, expedite_time: 3.33, expedite_cost: 6251 }, dimension: { length: 37.5, width: 26.5, height: 11.5 },
    quantum: { quantum_speed: 238314300, quantum_range: 422018348624 }, loaner: [{ uuid: 'b', name: 'Buccaneer' }], production_status: { en_EN: 'flight-ready' }, crew: { min: 1, max: 2 }, career: 'Industrial', ore_capacity: 32, max_medical_tier: 3,
  });
  assert.deepEqual(v.claim, { minutes: 9.99, fastMinutes: 3.33, fastCost: 6251 });
  assert.deepEqual([v.length, v.width, v.height, v.crewMin, v.crew, v.career, v.ore, v.medical, v.status], [37.5, 26.5, 11.5, 1, 2, 'Industrial', 32, 3, 'flight-ready']);
  assert.deepEqual(v.loaners, [{ uuid: 'b', name: 'Buccaneer' }]);
  assert.deepEqual([Math.round(v.quantumSpeed), Math.round(v.quantumRange)], [238314, 422]);
  assert.equal(slimVehicle({ uuid: 'y', name: 'Y', slug: 'y' }).claim, null);
});
test('mining and salvage parts get comparable numbers; a missing effect counts as none', () => {
  const laser = slimComponent({ uuid: 'l', name: 'Arbor', type: 'WeaponMining', mining_laser: { laser_power: { min: 1, max: 2340 }, modifiers: [{ name: 'resistance', display_name: 'Resistance', value: 25 }], module_slots: 1, optimal_range: 60, extraction_throughput: 1850 } });
  const by = Object.fromEntries(laser.metrics.map((m) => [m.key, m]));
  assert.deepEqual([by.power.value, by.resistance.value, by.resistance.better, by.instability.value], [2340, 25, 'low', 0]);
  assert.equal(laser.mining.kind, 'laser');
  const bare = slimComponent({ uuid: 'b', name: 'B', type: 'WeaponMining', mining_laser: { laser_power: { max: 1850 }, modifiers: [] } });
  assert.equal(bare.metrics.find((m) => m.key === 'resistance').value, 0);
  const scraper = slimComponent({ uuid: 's', name: 'Abrade', type: 'SalvageModifier', weapon_modifier: { salvage: { salvage_speed_multiplier: 0.15, radius_multiplier: 3.5, extraction_efficiency: 0.9 } } });
  assert.deepEqual(scraper.metrics.map((m) => [m.key, m.value]), [['speed', 0.15], ['radius', 3.5], ['efficiency', 90]]);
  const gun = slimComponent({ uuid: 'g', name: 'G', type: 'WeaponGun' });
  assert.deepEqual([gun.metrics, gun.mining], [[], undefined]);
});
test('an odd line in the lists from the game files costs only itself, and never a page', () => {
  const keep = (name, data) => fit(SOURCES.find((s) => s.name === name), data);
  const names = (list) => list.map((x) => x.name).join('');
  const line = (name, more) => ({ name, kind: 'food', looks: [['id', name]], ...more });
  const mix = (...odd) => [...'12345'].map((n) => line(n)).concat(odd);
  const kit = keep('gameKit', {
    guns: mix(line('a', { looks: ['id'] }), line('b', { looks: [[7]] }), line('c', { rate: { slow: 1 } }), line('d', { type: ['x'] })),
    suits: mix(line('e', { cold: 'icy' }), line('f', { weight: 3 })), meds: mix(line('g', { effects: [null] }), line('h', { effects: 4 }), line('6', { effects: [['Hydrating', 40]], food: 9 })),
  });
  assert.deepEqual([names(kit.guns), names(kit.suits), names(kit.meds)], ['12345', '12345', '123456']);
  const at = (name, more) => ({ name, system: 'Stanton', x: 1, y: 2, z: 3, ...more });
  const drives = [{ name: 'Atlas', speed: 1, ships: [] }];
  assert.equal(names(keep('gameMap', { places: [at('1'), at('2', { on: 'Wala' }), at('3', { size: 1 }), at('a', { on: 7 }), at('b', { size: 'big' })], drives }).places), '123');
  assert.deepEqual(keep('gameLoot', { 1: [{ where: 'Caves' }], 2: [{ where: 'Wrecks' }, { where: 'Racks' }], 3: [], a: [{}] }), { 1: [{ where: 'Caves' }], 2: [{ where: 'Wrecks' }, { where: 'Racks' }], 3: [] });
});
test('keys, crimes and loot are read from the newest build', async (t) => {
  const asked = [];
  const answers = {
    'game-keybinds': { actionmaps: [{ name: 'player', actions: [{ name: 'jump', label: 'Jump', defaults: { keyboard: ['space'] }, flags: { onPress: true } }] }] },
    'game-law': { jurisdictions: [], crimes: [] }, 'game-item-obtain': {}, 'game-item-tags': {},
  };
  t.mock.method(globalThis, 'fetch', async (url) => { asked.push(url); const name = Object.keys(answers).find((k) => url.includes(k)); return { ok: true, json: async () => answers[name] }; });
  const store = { read: (name) => (name === 'gameUpdate' ? { data: { build: '5.0.205.51942' } } : null) };
  const load = (name) => SOURCES.find((s) => s.name === name).load(store);
  const [keys] = await Promise.all([load('gameKeys'), load('gameLaw')]);
  assert.deepEqual([keys[0].action, keys[0].keys, keys[0].called], ['Jump', ['Space'], 'Jump']);
  await load('gameLoot').catch(() => {});
  assert.ok(asked.length >= 3 && asked.every((u) => u.includes('/5.0.205.51942/data/game-')), asked.join('\n'));
  for (const name of ['gameKeys', 'gameLaw', 'gameLoot']) await assert.rejects(SOURCES.find((s) => s.name === name).load({ read: () => null }), /newest patch has to load first/);
});
test('a rocket does not lock on, so it has no time and no range for that', () => {
  const { metricsFor } = require('../src/data/metrics');
  const keys = (missile) => metricsFor({ type: 'Missile', missile }).map((m) => m.key);
  assert.deepEqual(keys({ damage_total: 900, speed: 1200, lock_time: 0, lock_range_max: -1 }), ['damage', 'speed']);
  assert.deepEqual(keys({ damage_total: 900, speed: 1200, lock_time: 2, lock_range_max: 4000 }), ['damage', 'speed', 'lock', 'range']);
});
