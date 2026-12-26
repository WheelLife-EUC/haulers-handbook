'use strict';
// A tiny copy of the public game data dump, in its own layout: one of each thing the helper reads.
const rank = (name, displayName, minReputation) => ({ name, recordName: `SReputationStandingParams.${name}`, id: name, displayName, minReputation });
const part = (id, name, stats, more = {}) => ({ id, name, recordName: `EntityClassDefinition.${name.toUpperCase().replace(/\W+/g, '_')}_SCItem`, size: 1, grade: 3, manufacturer: 'BEHR', stats, ...more });
const segments = (atStart, atEnd) => ({ kind: 'factor', ranges: [{ startQuality: 0, endQuality: 500, atStart, atEnd: 1 }, { startQuality: 501, endQuality: 1000, atStart: 1, atEnd }] });
const slot = (label, option, modifiers) => ({ kind: 'choice', count: 1, label, modifiers, options: [option] });
const recipe = (id, name, produces, options, more = {}) => ({
  id, name, displayName: name, recordName: `CraftingBlueprintRecord.BP_${produces}`, category: 'FPSWeapons', produces,
  tiers: [{ craftTimeSeconds: 540, costs: [{ kind: 'choice', count: options.length, label: 'ASPECTS', options }] }], ...more,
});
const ship = (id, record, displayName, more = {}) => ({
  id, recordName: `EntityClassDefinition.${record}`, displayName, manufacturerName: 'Origin Jumpworks', manufacturerCode: 'ORIG', career: 'Combat', role: 'Interceptor', crewSize: 1,
  boundingBox: { x: 11, y: 11.5, z: 3.5 }, hull: { health: 400, definition: 'ORIG_m60' }, totals: { cargoScu: 2, quantumFuel: 0.6, shieldHealth: 3000 }, flight: { scmSpeed: 240, maxSpeed: 1300 }, armor: { health: 883 },
  loadout: {
    shields: [{ item: 'ALPHA_SCItem', name: 'Alpha', size: 1, count: 3, ports: [{ name: 'hardpoint_shield_left', flags: ['$editable'] }, { name: 'hardpoint_shield_right', flags: ['$editable'] }, { name: 'hidden', flags: ['invisible', 'uneditable'] }] }],
    quantumDrives: [{ item: 'JUMPER_SCItem', name: 'Jumper', size: 1, ports: [{ name: 'hardpoint_quantum_drive', flags: ['editable'] }] }],
    weapons: [{ item: 'ZAPPER_SCItem', name: 'Zapper', size: 2, type: 'WeaponGun', count: 2, ports: [{ name: 'gun', flags: ['editable'] }, { name: 'gun', flags: ['editable'] }] }],
  }, ...more,
});
const STANDING = (n) => `SReputationStandingParams.ReputationStanding_FactionRep_Rank${n}`;
const GUILD = (n) => `SReputationStandingParams.ReputationStanding_Guild_0${n}`;
const contract = (id, debugName, more = {}) => ({
  id, debugName, generator: 'Adagio_Salvage', missionType: 'salvage', title: 'Old hull', titleKey: 'old_title', descriptionKey: 'old_desc', illegal: false, canBeShared: true,
  availability: { onceOnly: false, hasPersonalCooldown: false, maxPlayersPerInstance: 1, hideInMobiGlas: false, availableInPrison: false }, results: { reputation: [{ faction: 'FactionReputation_Lawful_AdagioHoldings', scope: 'FactionReputation', amount: 100 }] },
  standing: { faction: 'FactionReputation_Lawful_AdagioHoldings', scope: 'FactionReputation', minStanding: STANDING(1), maxStanding: STANDING(2) }, ...more,
});

/** `later` gives the patch after: other numbers, and the things it added. */
function dump(later = false) {
  const files = {
    'item-tags': { items: [
      { className: 'zapper_SCItem', id: 'u-zapper', name: 'Zapper', type: 'WeaponGun' }, 
      { className: 'harvestable_mineral_1h_hadanite', id: 'u-hadanite', name: 'Hadanite', type: 'Misc' }, { className: 'favor', id: 'u-favor', name: 'Wikelo Favor', type: 'Misc' }, { className: 'plain', id: 'u-plain', name: 'Plain Thing', type: 'Misc', manufacturerName: 'PH Someone' },
      ...(later ? [
        { className: 'rifle_new', id: 'u-rifle', name: 'Model-K2 Rifle', type: 'WeaponPersonal', descriptionKey: 'rifle_desc', manufacturerName: 'ASD' },
        { className: 'legs_new', id: 'u-legs', name: 'Venture Legs "Rust"', type: 'Char_Armor_Legs' },
      ] : []),
    ] },
    'ship-components': {
      shields: [part('u-alpha', 'Alpha', { MaxShieldHealth: later ? 1500 : 1000, MaxShieldRegen: 19, DamagedRegenDelay: 6.05 })],
      coolers: [part('u-cool', 'Cooly', { coolantOutput: 46 })], powerPlants: [part('u-power', 'Powery', { powerOutput: 20 })],
      quantumDrives: [part('u-jump', 'Jumper', { driveSpeed: 200000000, spoolUpTime: 8.5, cooldownTime: 21.6, quantumFuelRequirement: 0.006 })],
      missileRacks: [part('u-rack', 'Rack', { missileCount: 2, missileSize: 1 })], radars: [part('u-radar', 'Radary', {}, { detail: { signatureDetectionByType: { ir: { sensitivity: 0.8 }, em: { sensitivity: 0.7 } } } })],
    },
    weapons: {
      shipWeapons: [{ id: 'u-zapper', name: 'Zapper', type: 'WeaponGun', dps: later ? 535.94 : 218.75, sustainedDps: 111.93, alpha: 17.5, range: 1605, speed: 1500 }],
      missiles: [{ id: 'u-missile', name: 'Boomer', damageTotal: later ? 1592.5 : 650, speed: 450, lockTime: 3, lockRangeMax: 25000 }],
      fpsWeapons: later ? [{ id: 'u-rifle', name: 'Model-K2 Rifle', type: 'WeaponPersonal', damageType: 'energy', dps: 154, alpha: 16.5, fireRate: 560, range: 1100, ammoCapacity: 55, modes: [{ pellets: 1 }] }] : [],
    },
    armor: { armor: later ? [{ id: 'u-legs', name: 'Venture Legs "Rust"', slot: 'Legs', weight: 'Light', temperatureMin: -31, temperatureMax: 61, radiationCapacity: 26000, resistances: { physical: { multiplier: 0.8 } } }] : [] },
    ships: {
      hullDefinitions: { ORIG_m60: [{ name: 'body', health: 400 }, { name: 'nose', health: 300 }, { name: 'wing', health: 100 }] },
      vehicles: [ship('u-old', 'ORIG_300i', 'Origin 300i', later ? { armor: { health: 950 }, totals: { cargoScu: 2, quantumFuel: 0.6, shieldHealth: 4500 } } : {}),
        ...(later ? [ship('u-m60', 'ORIG_m60', 'Origin M60'), ship('u-pelican', 'MISC_Raptor_Cargo', 'MISC PELICAN', { manufacturerName: 'Musashi Industrial and Starflight Concern', manufacturerCode: 'MISC' }), ship('u-npc', 'ORIG_300i_PU_AI_CIV', 'Origin 300i')] : [])],
    },
    commodities: { resources: [{ name: 'Agricium', displayName: 'Agricium' }, { name: 'Agricium_Ore', displayName: 'Agricium (Ore)' }] },
    reputation: { standings: [
      rank('ReputationStanding_FactionRep_Rank0', later ? 'Applicant' : 'Neutral', 0), rank('ReputationStanding_FactionRep_Rank1', 'Jr. Contractor', later ? 350 : 800), rank('ReputationStanding_FactionRep_Rank2', 'Contractor', later ? 750 : 2200),
      rank('ReputationStanding_Guild_00', later ? 'Applicant' : undefined, 0), rank('ReputationStanding_Guild_01', later ? 'Jr. Contractor' : undefined, 650), rank('ReputationStanding_Guild_07', undefined, 25127),
      rank('ReputationStanding_Bounty_Applicant_BountyHuntersGuild', 'Applicant', 0), rank('ReputationStanding_Bounty_Junior_BountyHuntersGuild', 'Junior Guild Member', later ? 1050 : 3000), { ...rank('ReputationStanding_Bounty_NotEligible_BountyHuntersGuild', 'Not Eligible', -1000), driftReputation: 250, driftTimeHours: 1 },
      rank('ReputationStanding_Bounty_Junior', 'Associate Tracker', 5000), rank('ReputationStanding_Security_Rank0', 'Applicant', 0), rank('ReputationStanding_Security_Rank1', 'Trainee', 1), rank('ReputationStanding_Security_Rank2', 'Guard', 5000),
    ] },
    missions: {
      factions: { FactionReputation_Security: { name: 'Crusader Security' } }, requiresSets: { 0: [{ faction: 'FactionReputation_Security', scope: 'Security', comparison: 'GreaterThanOrEqualTo', standing: 'SReputationStandingParams.ReputationStanding_Security_Rank1' }] },
      missions: [{ id: 'm-guard', recordName: 'MissionBrokerEntry.PU_Guard', requiresSet: 0, wantedLevel: { min: 0, max: 2 } }],
      places: { 'StarMapObject.Stanton1a': { name: 'Arial', system: 'Stanton' }, 'StarMapObject.RR_P3_LEO': { name: 'Orbituary', system: 'Pyro' } },
    },
    contracts: { contracts: [
      contract('c-old', 'Adagio_Old', { results: { completionTags: [{ tag: 't-intro', count: 1 }] } }), contract('c-gone', 'Adagio_Gone', later ? { notForRelease: true } : {}),
      contract('c-wolf', 'Wikelo_Wolf', { contractor: 'Wikelo', standing: undefined, results: { completionTags: [{ tag: 't-wolf', count: 1 }], reputation: [{ faction: 'FactionReputation_Wikelo', scope: 'Wikelo', amount: 100 }] } }),
      contract('c-off', 'Fleet_Week', { notForRelease: true }),
      contract('c-hunt', 'BHG_Hunt', { missionType: 'bountyhunter', timeToComplete: 15, standing: { faction: 'FactionReputation_Lawful_BountyHuntersGuild', scope: 'BountyHunter', minStanding: 'SReputationStandingParams.ReputationStanding_Bounty_Junior_BountyHuntersGuild' }, difficulty: { profile: 'general', mechanicalSkill: 'Normal_PvE_only_action_4', mentalLoad: 'Insane_complexity_NOT_soloable_7', riskOfLoss: 'Player_might_die_Ship_could_explode_5', gameKnowledge: 'Flight_mechanics_fly_dock_quantum_3' }, results: { calculatedReward: true, reputation: [{ faction: 'FactionReputation_Lawful_BountyHuntersGuild', scope: 'BountyHunter', amount: 90 }, { faction: 'FactionReputation_Lawful_BountyHuntersGuild', scope: 'BountyHunter', amount: -45 }] } }),
      ...(later ? [
        contract('c-board', 'NB_R_Local_CampsiteDeliver_Beer', { generator: 'NoticeBoard_Nyx1', title: undefined, titleKey: 'Local_title', descriptionKey: 'Local_description', missionType: 'missiontype.delivery', template: 'Courier_ItemPort_1H', standing: undefined, results: {}, availability: { hideInMobiGlas: true } }),
        contract('c-new', 'CB_Adagio_PowerPlant', {
          generator: 'Adagio_CareerBoard', title: 'Used Power Plant Order', titleKey: 'new_title', descriptionKey: 'new_desc,P', missionType: 'missiontype.delivery', timeToComplete: 20, buyIn: 300,
          difficulty: { profile: 'logistics', mechanicalSkill: 'No_combat_2', mentalLoad: 'Requires_minimal_thought_2', riskOfLoss: 'Safe_1', gameKnowledge: 'Flight_mechanics_fly_dock_quantum_3' },
          availability: { onceOnly: true, hasPersonalCooldown: true, personalCooldownTime: 2880, maxPlayersPerInstance: 4, hideInMobiGlas: true }, requires: { crimeStat: { min: 0, max: 2 }, completedTags: [{ required: ['t-intro'], requiredCount: 1 }, { required: ['t-many'], requiredCount: 500 }, { excluded: ['t-new'], excludedCount: 1 }], reputation: [{ faction: 'FactionReputation_Guild_Industrial', scope: 'Guild', minStanding: GUILD(1), maxStanding: GUILD(7) }, { faction: 'FactionReputation_Unlawful_HeadHunters', scope: 'FactionReputation', exclude: true, minStanding: STANDING(0), maxStanding: STANDING(2) }] },
          results: { calculatedReward: true, completionTags: [{ tag: 't-new', count: 1 }], blueprintPools: [{ pool: 'POOL', chance: 0.5 }], reputation: [{ faction: 'FactionReputation_Guild_Industrial', scope: 'Guild', amount: 150 }, { faction: 'FactionReputation_Lawful_AdagioHoldings', scope: 'FactionReputation', amount: 175 }] }, subContracts: [{ id: 's1', requires: { localities: ['RegionA'] } }],
        }),
        contract('c-hidden', 'Never_Released', { notForRelease: true, results: { completionTags: [{ tag: 't-shut', count: 1 }] } }),
        contract('c-trade', 'TheCollector_Tiburon', { generator: 'TheCollector', missionType: 'collection', contractor: 'Wikelo', title: '"Tiburon? You want?"', standing: undefined, requires: { completedTags: [{ required: ['t-wolf'], requiredCount: 1 }] }, results: { reputation: [{ faction: 'FactionReputation_Wikelo', scope: 'Wikelo', amount: 50 }] } }),
      ] : []),
    ] },
    'wikelo-trades': { trades: [
      { contracts: ['Wikelo_Wolf'], handIns: [{ item: 'favor', amount: later ? 9 : 5 }], rewards: [{ item: 'ORIG_300i', amount: 1 }] },
      ...(later ? [{ contracts: ['TheCollector_Tiburon'], handIns: [{ item: 'favor', amount: 11 }, { resource: 'Agricium', amount: 24 }], rewards: [{ item: 'orig_m60', amount: 1 }] }] : []),
    ] },
    blueprints: {
      properties: [{ property: 'gpp_weapon_damage', name: 'Impact Force' }, { property: 'gpp_weapon_spread', name: 'Spread' }],
      rewardPools: [{ name: 'POOL', blueprints: [{ blueprint: 'BP_zapper_SCItem', weight: 1 }, ...(later ? [{ blueprint: 'BP_rifle_new', weight: 1 }] : [])] }],
      blueprints: [
        recipe('b-zapper', 'Zapper', 'zapper_SCItem', [slot('Frame', { kind: 'resource', resource: 'Agricium', scu: later ? 0.4 : 0.36, minQuality: 1 }), slot('Emitter', { kind: 'item', item: 'harvestable_mineral_1h_hadanite', quantity: 7, minQuality: 1 })]),
        ...(later ? [recipe('b-rifle', 'Model-K2 Rifle', 'rifle_new', [slot('Barrel', { kind: 'resource', resource: 'Agricium', scu: 0.1, minQuality: 300 }, [{ property: 'gpp_weapon_damage', ...segments(0.8, 1.2) }, { property: 'gpp_weapon_spread', ...segments(1.1, 0.9) }])])] : []),
      ],
    },
    'mining-spawns': { locations: [
      { key: 'Stanton1b', recordName: 'HarvestableProviderPreset.HPP_Stanton1b', system: 'Stanton', place: 'Aberdeen', entries: [] },
      ...(later ? [{
        key: 'Nyx1', recordName: 'Data/nyx1.socpak', system: 'Nyx', body: 'Nyx I', place: 'Nyx I', source: 'planetFile', entries: [
          { kind: 'ship', tier: 'Rare', deposit: 'Gold (Ore)', harvestable: 'gold', signature: 1782, density: 0.0351, ground: 'granite_01', ores: [{ element: 'gold_ore', minPercent: 5.7, maxPercent: 11.7 }, { element: 'gold_ore', minPercent: 28.3, maxPercent: 78.3 }, { element: 'borase_ore', minPercent: 2, maxPercent: 5 }] },
          { kind: 'ship', tier: 'Rare', deposit: 'Gold (Ore)', harvestable: 'gold', signature: 1782, density: 0.0351, ground: 'granite_02', ores: [] }, { kind: 'ship', tier: 'Common', deposit: 'Copper (Ore)', harvestable: 'copper', signature: 2120, density: 0.145, ground: 'arid_01', ores: [] },
          { harvestable: 'gatalafungus', density: 10, ground: 'Fauna Sustaining, Deciduous Tree' },
        ],
      }] : []),
    ] },
  };
  return files;
}

const labels = { Local_title: '~mission(Title)', Local_description: '~mission(Description)', IndustrialGuild_RepUI_Name: 'United Resource Workers', 'IndustrialGuild_RepUI_Area,P': 'TBD', Adagio_RepUI_DisplayName: 'Adagio Holdings', Adagio_RepUI_HQ: 'Keene', 'Adagio_RepUI_Focus': 'Salvaging', new_title: 'Used Power Plant Order', 'new_desc,P': 'Collect a <EM4>~mission(Item1)</EM4> from <EM4>~mission(Location|Address)</EM4>.', rifle_desc: 'Manufacturer: ASD\n\nA fast rifle.', vehicle_descorig_m60: 'A light fighter.' };

module.exports = { dump, labels };
