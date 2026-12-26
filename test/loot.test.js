'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readLoot, source } = require('../src/data/loot');

// Cut from the dump of build 5.0.205.51942: a row is [spawns, kind, odds, odds per roll].
const crate = (area, more = {}) => ({ area, config: 'Weapons Medium Common', entity: 'lootable_container_weapons_medium', entityName: 'Standard Container', table: 'loottable_container_weapons_medium_common', slotShare: 1, chance: 1, maxResults: 10, ...more });
const spawns = [
  crate('lootgeneration_slotpreset_asddelving'), crate('lootgeneration_slotpreset_generic'), crate('lootgeneration_slotpreset_kaboos'),
  crate('lootgeneration_slotpreset_orbageddon'), crate('lootgeneration_slotpreset_stormbreaker'), // 4
  crate('lootgeneration_multislotpreset_derelict', { config: 'Reward' }), crate('lootgeneration_multislotpreset_stations', { config: 'Reward' }), // 6
  ...['v3slotpreset_asddelving', 'v3slotpreset_asddelving_sciencewing', 'v3slotpreset_battaglia', 'v3slotpreset_contestedzones'].map((area) => crate(area, { config: 'Weapons Rack Popular Weapons Uncommon', entity: 'weapon_rack_1_asad_rifle_common_001', table: undefined })), // 10
  { area: 'v3slotpreset_rockcracker', entity: 'fps_consumable_keycard_rockcrack_securestorage', entityName: 'QV Secure Storage Keycard', slotShare: 1 }, // 11
  { area: 'contestedzones/ghostarena_01', entity: 'shld_godi_s01_forcewall_scitem', entityName: 'ForceWall', slotShare: 0.3333 },
  crate('distributioncentre_multiconfig_lobby_high'), crate('distributioncentre_multiconfig_lobby_low'), crate('jumptown'), // 15
  { area: 'contestedzones/contestedzone_1a', entity: 'harvestable_ventslug', entityName: 'Vent Slug', slotShare: 0.4 },
];
const actors = [
  'V2_Combatant_Criminal_Medium_Rifle_FirstLegion', 'V2_Combatant_Criminal_Medium_Rifle_FirstLegion_HighSec', 'PU_Human-NineTails-Grunt-Light_01', 'PU_Human_Enemy_GroundCombat_NPC_Contestedzones_sniper',
  'PU_Human-Crusader-Guard-Light_01', 'PU_Human-Crusader-Admin-Orison_01', 'NPC_Archetypes-Male-Human-Civilians-Lorville-Civilian_Lorville_01', 'PU_Human-Populace-Guard-DefenceCon_TEMPLATE',
  'PU_Human-Microtech-Guard_01', // 8
];
const award = (generator, title, contract = 'Some_Contract') => ({ generator, contract, title, amount: 1 });

/** What one item gets, with a real name and id unless the test says otherwise. */
const lootOf = (item, tag = {}) => {
  const thing = { name: 'Thing', className: 'thing_01', id: 'u-1', type: 'WeaponPersonal', ...tag };
  return readLoot({ 'item-obtain': { spawns, actors, tables: [], items: { [thing.className]: item } }, 'item-tags': { items: [thing] } })['u-1'];
};

test('the best places come first, places with the same odds share a line, and gangs come last', () => {
  const rifle = { loot: [[[0, 1, 2, 3, 4], 'loot', 0.03574, 0.003633], [[5], 'loot', 0.02362, 0.007937], [[6], 'loot', 0.02299, 0.007722], [[7, 8, 9, 10], 'fixed', 0.01639]], areasTotal: 100, wornBy: [[[0, 1], 1]] };
  assert.deepEqual(lootOf(rifle), [
    { where: 'Onyx Facilities, Hathor sites, Storm Breaker sites and more', how: 'Loot crates', chance: 4 },
    { where: 'Derelicts, stations', how: 'Loot crates', chance: 2 },
    { where: 'Contested zones, Onyx Facilities, Recco Battaglia\'s job sites and more', how: 'Weapon racks', chance: 2 }, // the dump stops here, at 12 of 100 areas
    { where: 'First Legion', how: 'Carried by enemies', chance: null },
  ]);
});

test('small odds keep one digit that counts', () => {
  assert.deepEqual([0.0027, 0.00068, 0.0149].map((odds) => lootOf({ loot: [[[0], 'loot', odds, odds]], areasTotal: 1 })[0].chance), [0.3, 0.07, 1]);
});

test('a place counts once, with its best crate', () => {
  assert.deepEqual(lootOf({ loot: [[[13], 'loot', 0.125, 0.1], [[14], 'loot', 0.1, 0.08]], areasTotal: 2 }), [{ where: 'Distribution centers', how: 'Loot crates', chance: 13 }]);
});

test('a place far worse than the best one is left out, but each way of finding it keeps its best place', () => {
  const lines = lootOf({ loot: [[[12], 'loose', 0.3333], [[0], 'loot', 0.05, 0.05], [[5], 'loot', 0.01, 0.01]], areasTotal: 3 });
  assert.deepEqual(lines.map((l) => [l.where, l.how, l.chance]), [['Contested zones', 'Lying around', 33], ['Onyx Facilities', 'Loot crates', 5]]);
});

test('a spot made for one thing says where it lies, not how likely it is', () => {
  assert.deepEqual(lootOf({ loot: [[[11], 'loose', 1]], areasTotal: 1 }), [{ where: 'QV Breaker Stations', how: 'Lying around', chance: null }]);
});

test('what grows there is harvested', () => {
  assert.deepEqual(lootOf({ loot: [[[16], 'loose', 0.4]], areasTotal: 1 }), [{ where: 'Contested zones', how: 'Harvested', chance: 40 }]);
});

test('a set-up that belongs to no known place is left out', () => {
  assert.equal(lootOf({ loot: [[[1], 'loot', 0.03, 0.003]], areasTotal: 1 }), undefined);
});

test('guards are named only when no gang has it, and bystanders never', () => {
  assert.deepEqual(lootOf({ wornBy: [[[4], 1], [[3], 0.5], [[2, 6], 0.25]] }), [{ where: 'Nine Tails, fighters in contested zones', how: 'Carried by enemies', chance: null }]);
  assert.deepEqual(lootOf({ wornBy: [[[4, 5], 1]] }), [{ where: 'Crusader Security', how: 'Carried by guards', chance: null }]);
  assert.equal(lootOf({ wornBy: [[[8], 1]] })[0].where, 'microTech Protection Services');
  assert.equal(lootOf({ wornBy: [[[5, 6, 7], 1]] }), undefined);
});

test('a job reward names who pays it, and the job if there is just one', () => {
  const [one] = lootOf({ contractAwards: [award('TheCollector_Small_Items', 'Too Much Gun')] });
  assert.deepEqual(one, { where: 'Wikelo, "Too Much Gun"', how: 'Reward from jobs', chance: null });
  const [many] = lootOf({ contractAwards: [award('CFP_Patrol_Nyx', 'Patrol Risky Travel Lanes'), award('Foxwell_DefendDestructibleEntities_Nyx', 'Protect ~mission(Objects)')] });
  assert.equal(many.where, 'Citizens for Prosperity, Foxwell Enforcement');
  assert.equal(lootOf({ contractAwards: [award('Foxwell_DefendDestructibleEntities_Nyx', 'Protect ~mission(Objects)')] })[0].where, 'Foxwell Enforcement');
});

test('crates themselves and things without a real name are left out', () => {
  const item = { loot: [[[0], 'loot', 0.05, 0.05]], areasTotal: 1 };
  assert.equal(lootOf(item, { name: 'Standard Container', className: 'Lootable_Container_Weapons_Medium' }), undefined);
  assert.equal(lootOf(item, { nameStatus: 'placeholder' }), undefined);
});

test('the source names the dump files it reads', () => {
  assert.deepEqual(source, { name: 'gameLoot', label: 'Where loot is found', host: 'github', maxAgeHours: 168, shape: 1, files: ['item-obtain', 'item-tags'] });
});
