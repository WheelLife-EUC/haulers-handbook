'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readKit, glance, stats, source } = require('../src/data/kit');
const { make, world } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const { market, gear: price, AT } = require('./market.cjs');

// Short copies of real records from the files of build 5.0.205.51942.
const gun = (record, name, extra = {}) => ({ name, recordName: `EntityClassDefinition.${record}`, id: `g-${record}`, type: 'WeaponPersonal', subType: 'Medium', size: 2, manufacturer: 'BEHR', damageType: 'physical', volume: 13000, ...extra });
const p4 = { alpha: 12, fireRate: 810, dps: 162, ammoCapacity: 40, ammo: { range: 1100, damage: { physical: 12 }, damagePerShot: 12, falloff: { physical: { minDistance: 40, perMeter: 0.05, floor: 10 } } }, modes: [{ name: 'Rapid', kind: 'rapid', fireRate: 810, pellets: 1, alpha: 12, dps: 162 }, { name: 'Single', kind: 'single', fireRate: 810, pellets: 1, alpha: 12, dps: 162 }] };
const GUNS = [
  gun('behr_rifle_ballistic_01_tint01', 'P4-AR "Nightstalker" Rifle', p4), gun('behr_rifle_ballistic_01', 'P4-AR Rifle', p4), gun('behr_rifle_ballistic_01_contestedzonereward', 'P4-AR Rifle', p4),
  gun('behr_shotgun_ballistic_01', 'BR-2 Shotgun', { size: 3, ammoCapacity: 12, ammo: { range: 600, damage: { physical: 11 }, falloff: { physical: { minDistance: 14, perMeter: 0.1, floor: 5 } } }, modes: [{ kind: 'single', fireRate: 90, pellets: 8, alpha: 88, dps: 132 }] }),
  gun('klwe_rifle_energy_01', 'Gallant Rifle', { damageType: 'energy', manufacturer: 'KLWE', ammoCapacity: 45, ammo: { range: 1600, damage: { energy: 21 } }, modes: [{ kind: 'burst', fireRate: 900, sustainedFireRate: 400, shotCount: 3, pellets: 1, alpha: 21, dps: 140 }, { kind: 'burst', fireRate: 825, sustainedFireRate: 420.38, shotCount: 5, pellets: 1, alpha: 21, dps: 147.13 }] }),
  gun('ksar_smg_energy_01', 'Custodian SMG', { damageType: 'energy', alpha: 13, dps: 195, fireRate: 900, ammoCapacity: 60, ammo: { range: 900, damage: { energy: 13 } }, modes: [{ kind: 'rapid', fireRate: 800, pellets: 1, alpha: 13, dps: 173.33 }, { kind: 'charged', fireRate: 900, pellets: 1, chargeTime: 3, chargedDamageMultiplier: 1.2, alpha: 13, dps: 195 }] }),
  gun('klwe_sniper_energy_01', 'Arrowhead Sniper Rifle', { damageType: 'energy', size: 3, ammoCapacity: 16, ammo: { range: 4000, damage: { energy: 50 } }, modes: [{ kind: 'charged', fireRate: 70, pellets: 1, chargeTime: 0.5, chargedDamageMultiplier: 1.5, alpha: 50, dps: 58.33 }] }),
  gun('apar_special_ballistic_01', 'Scourge Railgun', { size: 5, ammoCapacity: 5, ammo: { range: 200, damage: { physical: 60 } }, modes: [{ kind: 'charged', fireRate: 70, pellets: 1, chargeTime: 2, chargedDamageMultiplier: 300, alpha: 60, dps: 70 }] }),
  gun('asad_rifle_energy_01', 'Model-K2 Rifle', { ammoCapacity: 55, ammo: { range: 1100, damage: { physical: 16.5 } }, modes: [{ kind: 'rapid', fireRate: 560, pellets: 1, alpha: 16.5, dps: 154 }] }),
  gun('none_rifle_multi_01', 'Killshot Rifle', { ammoCapacity: 45, ammo: { range: 1100, damage: { physical: 22 } }, modes: [{ kind: 'sequence', fireRate: 535, pellets: 1, alpha: 22, dps: 196.17 }] }),
  gun('hdgw_rifle_ballistic_01', 'Arlington Rifle', { alpha: 640, dps: 906.67, ammoCapacity: 20, ammo: { range: 1100, damage: { physical: 80 }, falloff: { physical: { minDistance: 50, perMeter: 0.1, floor: 35 } } }, modes: [{ name: 'Slug', kind: 'single', fireRate: 85, pellets: 1, alpha: 80, dps: 113.33 }, { name: 'Single', kind: 'single', fireRate: 85, pellets: 8, alpha: 640, dps: 906.67 }] }),
  gun('volt_smg_energy_01', 'Quartz Energy SMG', { damageType: 'energy', ammoCapacity: 45, ammo: { range: 1200, damage: { energy: 5 } }, modes: [{ kind: 'beam', fullDamageRange: 10, zeroDamageRange: 25, dps: 275 }] }),
  gun('volt_rifle_energy_01', 'Parallax Energy Assault Rifle', { damageType: 'energy', ammoCapacity: 80, ammo: { range: 1200, damage: { energy: 13, distortion: 5, stun: 3 }, damagePerShot: 21, falloff: { energy: { minDistance: 200 }, distortion: { minDistance: 200 } } }, modes: [{ name: 'RapidBeam', kind: 'other' }] }),
  gun('volt_shotgun_energy_01', 'Prism Laser Shotgun', { damageType: 'energy', ammoCapacity: 20, ammo: { range: 600, damage: { energy: 5.75 }, damagePerShot: 5.75 }, modes: [{ name: 'RapidBeam', kind: 'other' }] }),
  gun('none_special_ballistic_01', 'Boomtube Rocket Launcher', { size: 5, ammoCapacity: 1, ammo: { range: 2160, damage: { physical: 20000, energy: 21000 } }, modes: [{ kind: 'single', fireRate: 500, pellets: 1, alpha: 41000, dps: 341666.67 }] }),
  // None of these is a weapon a player carries.
  gun('GATS_BallisticGatling_Mounted_S1', 'YellowJacket GT-210 Gatling', { ...p4, type: 'WeaponGun' }), gun('grin_multitool_01', 'Pyro RYT Multi-Tool', { subType: 'Gadget', modes: [{ kind: 'other', name: 'Heal' }] }), gun('sasu_pistol_toy_01', 'WowBlast Desperado Toy Pistol Red', p4),
  gun('vlk_spewgun_ballistic_reference', 'BR-2 Shotgun', { ...p4, ammoCapacity: 99999 }), gun('behr_rifle_ballistic_01_template', 'P4-AR Template', { ...p4, isTemplate: true }), gun('behr_rifle_ballistic_09', '<= PLACEHOLDER =>', p4), gun('crlf_medgun_01', 'ParaMed Medical Device', { modes: [{ kind: 'other', name: 'Heal' }] }),
];
const less = (multiplier) => Object.fromEntries(['physical', 'energy', 'distortion', 'thermal', 'biochemical'].map((k) => [k, { multiplier }]));
const suit = (record, name, slot, profile, extra = {}) => ({ name, recordName: `EntityClassDefinition.${record}`, id: `a-${record}`, slot, weight: 'Heavy', resistanceProfile: profile, temperatureMin: -90, temperatureMax: 115, radiationCapacity: 26800, radiationDissipationRate: 145.8, gForceResistance: -0.5, ...extra });
const heavy = { resistances: less(0.6), storageMicroScu: 12000 };
const SUITS = [
  suit('rrs_specialist_heavy_core_01_01_01', 'Morozov-SH Core', 'Core', 'HeavyArmor', heavy), suit('rrs_specialist_heavy_core_01_01_02', 'Morozov-SH Core Redshift', 'Core', 'HeavyArmor', heavy), suit('rrs_specialist_heavy_core_01_05_01', 'Morozov-SH First Legion', 'Core', 'HeavyArmorUtility', heavy),
  suit('rrs_specialist_heavy_core_01_09_01', 'Morozov-SH Core Snowdrift', 'Core', 'HeavyArmor', { ...heavy, temperatureMin: -97, temperatureMax: 121 }),
  suit('rrs_specialist_heavy_core_01_12_01', 'Morozov-SH Core', 'Core', 'HeavyArmor', { ...heavy, temperatureMin: -83 }), suit('rrs_specialist_heavy_core_01_12_02', 'Morozov-SH Core Olive', 'Core', 'HeavyArmor', { ...heavy, temperatureMin: -83 }),
  suit('clda_utility_heavy_helmet_01_01_01', 'Pembroke Helmet', 'Helmet', 'HeavyArmorUtility', { weight: 'Helmet', resistances: less(0.6), temperatureMin: -75, temperatureMax: 225 }), suit('cds_armor_heavy_helmet_02_04_xenothreat', 'ADP-mk4 Core Justified', 'Helmet', 'HeavyArmor', { resistances: less(0.6) }), suit('cds_armor_heavy_helmet_02_01_01', 'ADP-mk4 Helmet', 'Helmet', 'HeavyArmor', { resistances: less(0.6) }), suit('cds_armor_heavy_helmet_02_08_01', 'ADP-mk4 Core Arid', 'Helmet', 'HeavyArmor', { resistances: less(0.6), temperatureMin: -60 }), suit('cds_armor_heavy_helmet_02_08_02', 'ADP-mk4 Helmet Desert Sand', 'Helmet', 'HeavyArmor', { resistances: less(0.6), temperatureMin: -60 }),
  suit('rsi_odyssey_undersuit_01', 'Odyssey II Undersuit', 'Undersuit', 'UndersuitArmor', { weight: undefined, resistances: less(0.95), temperatureMin: -30, temperatureMax: 60, gForceResistance: 0.9 }),
  suit('clda_env_heavy_backpack_01_01', 'Novikov Backpack', 'Backpack', undefined, { weight: 'Personal', temperatureMin: -225, temperatureMax: 75, radiationCapacity: 50, radiationDissipationRate: 5, storageMicroScu: 180000 }), suit('hdtc_utility_light_backpack_01_02', 'Cataby Backpack Desolate', 'Backpack', undefined, { storageMicroScu: 75000 }), suit('uba_prison_backpack_01_01_01', 'Inmate Workpack', 'Backpack', undefined, { storageMicroScu: 75000 }), suit('cds_combat_superheavy_backpack_01_01', 'H4-PBF Ammo Carrier', 'Backpack', undefined, {}),
  suit('citadel_core_base', 'Citadel Core Base', 'Core', 'HeavyArmor_ai_exclusive', { resistances: less(0.25) }), suit('mannequin_displayCore', 'TEST STRING NAME', 'Core', 'HeavyArmor', heavy), suit('x_helmet_01', 'PH', 'Helmet', 'LightArmor', { resistances: less(0.8) }),
];
const bite = (name, itemType, extra = {}) => ({ name, recordName: `EntityClassDefinition.${name}`, id: `c-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, itemType, contents: [{ subtype: 'Thing', type: itemType, ratio: 1 }], ...extra });
const masks = (...names) => names.map((buff) => ({ buff }));
const pen = (name, subtype, extra = {}) => bite(name, 'FPS_Consumable', { subType: 'Medical', contents: [{ subtype, type: 'Medical', ratio: 1 }], stats: { BloodDrugLevel: 15 }, ...extra });
const BITES = [
  pen('MedPen (Hemozal)', 'Coagulant', { stats: { BloodDrugLevel: 30 }, health: 112.5 }), pen('AdrenaPen Xtra', 'AdrenalineT2', { buffs: masks('StunRecoveryMask', 'MoveSpeedMask', 'CognitiveBoost') }), pen('BoostPen (Modamphetamine)', 'GoPill', { buffs: [...masks('MoveSpeedMask'), { buff: 'Atrophic', duration: 900 }] }),
  pen('DetoxPen (Resurgera)', 'OverdoseRevival', { stats: undefined, buffs: masks('OverdoseRevival') }), pen('VitalityPen', 'TPN', { stats: { Hunger: 300, Thirst: 300 } }), pen('NewPen', 'SomethingNew'),
  pen('SLAM', 'SQ42_Slam', { contents: [{ subtype: 'SQ42_Slam', type: 'SQ42_Medical', ratio: 1 }] }), { ...pen('DeconPen (Canoiodide)', 'RadiationBlocker', { stats: { BloodDrugLevel: 50, BodyRadiation: 0 } }), id: 'c-blocker' }, pen('DeconPen (Canoiodide)', 'RadiationTreatment'),
  bite('Get Up Coffee (Black)', 'Drink', { stats: { Thirst: 13.497 }, buffs: [{ buff: 'CognitiveBoost', duration: 3600 }] }), bite('Get Up Coffee (Mocha)', 'Drink', { stats: { Thirst: 13.497 }, buffs: [{ buff: 'CognitiveBoost', duration: 3600 }] }),
  bite('Hoffdor (Bottle)', 'Drink', { stats: { Thirst: 22.5, BloodDrugLevel: 5 }, buffs: masks('CognitiveImpair', 'Dehydrating') }), bite('Aloprat Skewer', 'Misc', { stats: { Hunger: 18, Thirst: 6 } }),
  bite('Mug', 'Drink', { contents: [] }), bite('[PH] Noodles v2', 'Food', { stats: { Hunger: 36 } }),
];
const files = { weapons: { fpsWeapons: GUNS }, armor: { armor: SUITS }, consumables: { consumables: BITES } };
const kit = readKit(files);
const one = (list, name) => list.find((x) => x.name === name);

test('the source reads the files of the newest build', () => {
  assert.equal(source.name, 'gameKit');
  assert.deepEqual(source.files, ['weapons', 'armor', 'consumables']);
});

test('one line per weapon: looks with the same numbers fold together, and what no player carries stays out', () => {
  assert.deepEqual(kit.guns.map((g) => g.name).sort(), ['Arlington Rifle', 'Arrowhead Sniper Rifle', 'BR-2 Shotgun', 'Boomtube Rocket Launcher', 'Custodian SMG', 'Gallant Rifle', 'Killshot Rifle', 'Model-K2 Rifle', 'P4-AR Rifle', 'Parallax Energy Assault Rifle', 'Prism Laser Shotgun', 'Quartz Energy SMG', 'Scourge Railgun']);
  const p = one(kit.guns, 'P4-AR Rifle');
  assert.deepEqual(p.looks.map(([, name]) => name), ['P4-AR Rifle', 'P4-AR Rifle', 'P4-AR "Nightstalker" Rifle'], 'the plain one leads');
  assert.deepEqual({ ...p, looks: null }, { name: 'P4-AR Rifle', kind: 'rifle', size: 2, type: 'ballistic', shot: 12, rate: 810, dps: 162, fire: 'rapid', mag: 40, full: 40, far: 10, room: 13000, looks: null });
});

test('weapon numbers that the wiki confirms are shown, the others are left out', () => {
  const g = (name) => one(kit.guns, name);
  assert.deepEqual([g('BR-2 Shotgun').shot, g('BR-2 Shotgun').pellets, g('BR-2 Shotgun').dps, g('BR-2 Shotgun').far], [88, 8, 132, 40]);
  assert.deepEqual([g('Gallant Rifle').rate, g('Gallant Rifle').dps, g('Gallant Rifle').fire], [400, 140, 'burst'], 'the pause between bursts counts');
  assert.deepEqual([g('Custodian SMG').rate, g('Custodian SMG').dps, g('Custodian SMG').plus], [800, 173.33, { shot: 15.6, charge: 3 }], 'not the 195 of its charged shot');
  assert.deepEqual([g('Arrowhead Sniper Rifle').shot, g('Arrowhead Sniper Rifle').charge, g('Arrowhead Sniper Rifle').rate, g('Arrowhead Sniper Rifle').dps], [75, 0.5, undefined, undefined], 'fully charged');
  assert.deepEqual([g('Scourge Railgun').shot, g('Scourge Railgun').dps, g('Scourge Railgun').mag], [undefined, undefined, 5], 'the sources disagree on it');
  assert.deepEqual([g('Killshot Rifle').shot, g('Killshot Rifle').rate, g('Killshot Rifle').dps], [22, undefined, undefined], 'nobody agrees on its rate of fire');
  assert.deepEqual([g('Arlington Rifle').shot, g('Arlington Rifle').dps], [80, 113.33], 'not the 640 of the wrong mode');
  assert.deepEqual([g('Quartz Energy SMG').shot, g('Quartz Energy SMG').dps, g('Quartz Energy SMG').full, g('Quartz Energy SMG').fire], [undefined, 275, 10, 'beam']);
  assert.deepEqual([g('Quartz Energy SMG').far, g('Quartz Energy SMG').gone], [undefined, 25], 'a beam ends');
  assert.deepEqual([g('Parallax Energy Assault Rifle').shot, g('Parallax Energy Assault Rifle').rate, g('Parallax Energy Assault Rifle').full], [21, undefined, 200]);
  assert.equal(g('Prism Laser Shotgun').shot, undefined, 'one pellet is not a shot');
  assert.deepEqual([g('Boomtube Rocket Launcher').shot, g('Boomtube Rocket Launcher').rate, g('Boomtube Rocket Launcher').dps, g('Boomtube Rocket Launcher').kind], [41000, undefined, undefined, 'launcher'], 'it holds one rocket');
  assert.deepEqual([g('Arrowhead Sniper Rifle').full, g('Arrowhead Sniper Rifle').far], [4000, 75], 'its damage never drops, as far as the shot flies');
});

test('armor: what it takes away, its limits, and copies with the same numbers in one line', () => {
  const m = one(kit.suits, 'Morozov-SH Core');
  assert.deepEqual({ ...m, looks: null }, { name: 'Morozov-SH Core', kind: 'torso', weight: 'heavy', less: 40, cold: -90, hot: 115, rads: 26800, scrub: 145.8, store: 12000, g: -50, looks: null });
  assert.deepEqual(m.looks.map(([, n]) => n), ['Morozov-SH Core', 'Morozov-SH Core Redshift', 'Morozov-SH First Legion'], 'a name without the word core belongs to its family');
  assert.ok(one(kit.suits, 'Morozov-SH Core Snowdrift'), 'other numbers, another line');
  assert.equal(kit.suits.filter((s) => s.name === 'Morozov-SH Core').length, 1, 'one line carries the name');
  assert.equal(one(kit.suits, 'Morozov-SH Core Olive').cold, -83, 'the other goes by a look of its own');
  assert.equal(one(kit.suits, 'Pembroke Helmet').weight, 'heavy');
  assert.deepEqual(one(kit.suits, 'ADP-mk4 Helmet').looks.map(([, n]) => n), ['ADP-mk4 Helmet', 'ADP-mk4 Core Justified'], 'the game calls this helmet a core');
  assert.equal(one(kit.suits, 'ADP-mk4 Helmet Desert Sand').cold, -60, 'a wrong name never names a line');
  const u = one(kit.suits, 'Odyssey II Undersuit');
  assert.deepEqual([u.weight, u.less, u.g], [undefined, 5, 90]);
  assert.equal(kit.suits.some((s) => /Base|TEST|^PH/.test(s.name)), false);
});

test('a backpack says how much it stores and which torso armor carries it', () => {
  const b = one(kit.suits, 'Novikov Backpack');
  assert.deepEqual({ ...b, looks: null }, { name: 'Novikov Backpack', kind: 'backpack', weight: 'heavy', store: 180000, looks: null }, 'nobody says what a temperature on a backpack means');
  assert.equal(one(kit.suits, 'Cataby Backpack Desolate').weight, 'light');
  assert.equal(one(kit.suits, 'Inmate Workpack').weight, 'light');
  assert.equal(one(kit.suits, 'H4-PBF Ammo Carrier').weight, 'medium');
});

test('med pens, food and drink say what they do', () => {
  const m = (name) => one(kit.meds, name);
  assert.deepEqual([m('MedPen (Hemozal)').kind, m('MedPen (Hemozal)').cure, m('MedPen (Hemozal)').drug], ['medicine', 'Coagulant', 30]);
  assert.deepEqual(m('BoostPen (Modamphetamine)').effects, [['Atrophic', 15]]);
  assert.deepEqual(m('AdrenaPen Xtra').effects, [['CognitiveBoost']]);
  assert.deepEqual([m('VitalityPen').food, m('VitalityPen').water], [300, 300]);
  assert.deepEqual(m('Get Up Coffee').looks.map(([, n]) => n), ['Get Up Coffee (Black)', 'Get Up Coffee (Mocha)']);
  assert.deepEqual([m('Get Up Coffee').water, m('Get Up Coffee').effects], [13.5, [['CognitiveBoost', 60]]]);
  assert.deepEqual([m('Hoffdor (Bottle)').kind, m('Aloprat Skewer').kind, m('Aloprat Skewer').food], ['drink', 'food', 18]);
  assert.equal(m('DeconPen (Canoiodide)').looks.length, 1, 'the other one is nowhere to be had');
  assert.equal(m('NewPen').cure, undefined);
  assert.equal(kit.meds.some((x) => /SLAM|Mug|\[PH\]/.test(x.name)), false, 'single-player drugs, empty cups and stand-ins stay out');
});

test('two short lines for the item page and the hover card', () => {
  assert.deepEqual(glance(kit, 'g-behr_rifle_ballistic_01_tint01'), ['Damage 12 a shot, 810 a minute', '162 damage a second, 40 in the magazine']);
  assert.deepEqual(glance(kit, 'g-behr_shotgun_ballistic_01'), ['Damage 88 a shot with all 8 pellets, 90 a minute', '132 damage a second, 12 in the magazine']);
  assert.deepEqual(glance(kit, 'g-klwe_sniper_energy_01'), ['Damage 75 a shot when fully charged', '16 in the magazine']);
  assert.deepEqual(glance(kit, 'g-volt_smg_energy_01'), ['275 damage a second, 45 in the magazine']);
  assert.deepEqual(glance(kit, 'a-rrs_specialist_heavy_core_01_01_02'), ['Takes away 40% of the damage, −90 to 115 °C', 'Stores 12,000 µSCU']);
  assert.deepEqual(glance(kit, 'a-clda_env_heavy_backpack_01_01'), ['Stores 180,000 µSCU', 'Fits heavy torso armor only']);
  assert.deepEqual(glance(kit, 'c-medpen-hemozal-'), ['Restores health and stops bleeding. Gets a downed player back up.', 'Raises the blood drug level by 30']);
  assert.deepEqual(glance(kit, 'c-hoffdor-bottle-'), ['Fills thirst by 22.5', 'Worse focus and thirsty sooner, raises the blood drug level by 5']);
  assert.deepEqual(glance(kit, 'nobody'), []);
  assert.deepEqual(glance(undefined, 'nobody'), [], 'before the first download');
  for (const list of [kit.guns, kit.suits, kit.meds]) for (const x of list) assert.ok(glance(kit, x.looks[0][0]).length <= 2);
});

test('all known numbers as rows, in words, for the item page', () => {
  const of = (id) => stats(kit, id).map((r) => `${r.label}: ${r.value}`);
  assert.deepEqual(of('g-behr_shotgun_ballistic_01'), ['Damage a shot: 88 (all 8 pellets)', 'Shots a minute: 90', 'Damage a second: 132', 'Magazine: 12', 'Full damage to: 14 m', 'Damage far away: 40', 'Room it takes: 13,000 µSCU']);
  assert.deepEqual(of('g-ksar_smg_energy_01').slice(0, 4), ['Damage a shot: 13', 'Shots a minute: 800', 'Damage a second: 173', 'Damage when charged: 15.6 (after 3 seconds)']);
  assert.deepEqual(of('g-klwe_sniper_energy_01').slice(0, 2), ['Damage a shot: 75 (fully charged)', 'Damage when charged: 75 (after 0.5 seconds)']);
  assert.deepEqual(of('g-volt_smg_energy_01').slice(0, 6), ['Damage a shot: no single shots', 'Shots a minute: a steady beam', 'Damage a second: 275', 'Magazine: 45', 'Full damage to: 10 m', 'Damage far away: none from 25 m on']);
  assert.deepEqual(of('g-klwe_rifle_energy_01')[1], 'Shots a minute: 400 (in bursts)');
  assert.deepEqual(of('a-rrs_specialist_heavy_core_01_01_01'), ['Weight class: heavy', 'Damage taken away: 40%', 'Cold down to: −90 °C', 'Heat up to: 115 °C', 'Radiation it holds off: 26,800 REM', 'Radiation it clears: 146 REM a second', 'G-force tolerance: −50%', 'Holds: 12,000 µSCU']);
  assert.deepEqual(of('a-clda_env_heavy_backpack_01_01'), ['Weight class: heavy', 'Fits torso armor: heavy only', 'Holds: 180,000 µSCU']);
  assert.deepEqual(of('c-hoffdor-bottle-'), ['Fills thirst: 22.5', 'Blood drug level: +5']);
  assert.equal(stats(kit, 'nobody'), null);
  assert.equal(stats(undefined, 'nobody'), null);
});

// --- With prices, loot and blueprints from the other sources ---
const at = Math.floor(NOW / 1000);
function shop() {
  const r = world();
  const sold = (item_name, item_uuid, price_buy, price_sell = 0, ago = 0) => ({ item_name, item_uuid, id_category: 1, price_buy, price_sell, id_terminal: 12, terminal_name: 'Guns', date_modified: at - ago });
  r.uexItemPrices.push(sold('P4-AR Rifle', 'g-behr_rifle_ballistic_01', 4138, 2126), sold('P4-AR "Nightstalker" Rifle', 'g-behr_rifle_ballistic_01_tint01', 3900), sold('Morozov-SH Core Redshift', 'a-rrs_specialist_heavy_core_01_01_02', 9000, 1500, 90 * 86400), sold('P4-AR Magazine (40 cap)', 'mag-p4', 21), sold('P4-AR Magazine (60 cap)', 'mag-other', 30), sold('Model-K2 Rifle Battery (40 cap)', 'mag-k2', 120));
  r.cstoneIndex.push({ id: 'a-rrs_specialist_heavy_core_01_01_01', name: 'Morozov-SH Core', Sold: 0 }, { id: 'g-klwe_rifle_energy_01', name: 'Gallant Rifle', Sold: 0 }, { id: 'c-medpen-hemozal-', name: 'MedPen (Hemozal)', Sold: 1 });
  r.wikiBlueprints.push({ uuid: 'bp-p4', outputUuid: 'g-behr_rifle_ballistic_01', name: 'P4-AR Rifle', seconds: 60, time: '1 minute', isDefault: false, missionCount: 1, type: 'WeaponPersonal', ingredients: [] });
  r.gameLoot = { 'g-klwe_rifle_energy_01': [{ where: 'Bunkers', how: 'Weapon racks', chance: 9 }], 'a-rrs_specialist_heavy_core_01_01_02': [{ where: 'Stations', how: 'Loot crates', chance: 2 }] };
  r.gameKit = kit;
  return r;
}
const api = make({ data: shop() }).s.api;

test('the list: price with its age, loot and blueprint, and the page that opens', () => {
  const { rows, kinds } = api.gear({ tab: 'weapons' });
  const p = one(rows, 'P4-AR Rifle');
  assert.deepEqual([p.id, p.buy.price, p.buy.updatedAt, p.soldAs, p.blueprintId, p.loot, p.looks], ['g-behr_rifle_ballistic_01', 4138, at * 1000, null, 'bp-p4', false, 2], 'the plain one is sold, so its own price counts');
  const g = one(rows, 'Gallant Rifle');
  assert.deepEqual([g.id, g.buy, g.loot, g.looks], [api.search('gallant rifle')[0].id, null, true, 1]);
  assert.equal(one(rows, 'Killshot Rifle').id, null, 'nothing else is known about it, so no page opens');
  assert.ok(kinds.some((k) => k.key === 'rifle' && k.label === 'Rifle'));
  assert.ok(rows.every((r) => r.key && r.name && r.what));
});

test('where only another look is sold, the line says so and opens that one', () => {
  const m = one(api.gear({ tab: 'armor' }).rows, 'Morozov-SH Core');
  assert.deepEqual([m.id, m.buy.price, m.buy.old, m.soldAs], ['a-rrs_specialist_heavy_core_01_01_02', 9000, true, 'Morozov-SH Core Redshift']);
});

test('filters: words also find a look by its name', () => {
  const names = (o) => api.gear(o).rows.map((r) => r.name);
  assert.deepEqual(names({ tab: 'weapons', q: 'nightstalker' }), ['P4-AR Rifle']);
  assert.deepEqual(names({ tab: 'weapons', kind: 'sniper' }), ['Arrowhead Sniper Rifle']);
  assert.deepEqual(names({ tab: 'weapons', size: '3' }).sort(), ['Arrowhead Sniper Rifle', 'BR-2 Shotgun']);
  assert.deepEqual(names({ tab: 'weapons', from: 'shop' }), ['P4-AR Rifle']);
  assert.deepEqual([api.gear({ tab: 'weapons' }).shops, api.gear({ tab: 'weapons', kind: 'sniper' }).shops], [1, 0], 'of so many a shop is known');
  assert.deepEqual(names({ tab: 'weapons', from: 'loot' }), ['Gallant Rifle']);
  assert.deepEqual(names({ tab: 'weapons', from: 'blueprint' }), ['P4-AR Rifle']);
  assert.deepEqual(names({ tab: 'armor', kind: 'backpack', weight: 'light' }).sort(), ['Cataby Backpack Desolate', 'Inmate Workpack']);
  assert.deepEqual(names({ tab: 'armor', weight: 'none' }), ['Odyssey II Undersuit']);
  assert.deepEqual(names({ tab: 'meds', kind: 'drink' }).sort(), ['Get Up Coffee', 'Hoffdor (Bottle)']);
  assert.deepEqual(names({ tab: 'meds', q: 'health' }), ['MedPen (Hemozal)'], 'also by what it does');
  assert.deepEqual(names({ tab: 'nonsense' }), names({ tab: 'weapons' }));
  for (const word of ['constructor', '__proto__', 'toString']) assert.deepEqual([names({ tab: word }), names({ from: word })], [names(), names()], `${word} is no tab and no filter`);
});

test('a row opens the page of its own line, also where another line has a look of the same name', () => {
  // The files have a second Morozov-SH Core, for less cold. The one the lists know is the first, so nobody knows a shop or a page for the second.
  const { rows } = api.gear({ tab: 'armor' });
  assert.deepEqual([-90, -83].map((cold) => rows.find((r) => r.name.startsWith('Morozov-SH Core') && r.cold === cold)).map((r) => [r.id, r.buy?.price ?? null, r.inShops]), [['a-rrs_specialist_heavy_core_01_01_02', 9000, true], [null, null, false]]);
  for (const r of ['weapons', 'armor', 'meds'].flatMap((tab) => api.gear({ tab }).rows).filter((r) => r.id)) assert.equal(api.gearCompare([r.id]).things[0].key, r.key, r.name);
  for (const r of rows) for (const l of api.gearLooks(r.key).filter((l) => l.id)) assert.equal(api.gearCompare([l.id]).things[0].key, r.key, `${r.name}, ${l.name}`);
});

test('a line opens to its looks, each name once, each with its own price', () => {
  const looks = api.gearLooks('g-behr_rifle_ballistic_01');
  assert.deepEqual(looks.map((l) => [l.name, l.buy?.price ?? null, l.id]), [['P4-AR Rifle', 4138, 'g-behr_rifle_ballistic_01'], ['P4-AR "Nightstalker" Rifle', 3900, 'g-behr_rifle_ballistic_01_tint01']]);
  assert.deepEqual(api.gearLooks('nobody'), []);
});

test('side by side: up to three, with the best number of each row', () => {
  const got = api.gearCompare(['g-behr_rifle_ballistic_01', 'g-klwe_rifle_energy_01', 'g-ksar_smg_energy_01', 'g-behr_shotgun_ballistic_01']);
  assert.deepEqual(got.things.map((x) => x.name), ['P4-AR Rifle', 'Gallant Rifle', 'Custodian SMG']);
  const best = (key) => got.best[key];
  assert.deepEqual([best('shot'), best('rate'), best('dps'), best('mag')], [[1], [0], [2], [2]]);
  assert.deepEqual(best('price'), [], 'one price has nothing to compare with');
  assert.deepEqual([got.things[0].sell.price, got.things[0].ammo.name, got.things[0].ammo.buy.price], [2126, 'P4-AR Magazine (40 cap)', 21], 'the magazine of its own size');
  assert.equal(got.things[1].found[0].where, 'Bunkers');
  const [k2] = api.gearCompare(['g-asad_rifle_energy_01']).things;
  assert.deepEqual([k2.mag, k2.ammo.name], [undefined, 'Model-K2 Rifle Battery (40 cap)'], 'the files put 55 rounds into a magazine called 40 cap, so the number stays out');
  const [pack] = api.gearCompare(['a-clda_env_heavy_backpack_01_01']).things;
  assert.deepEqual([pack.what, pack.does], ['Heavy backpack, fits heavy torso armor only', []]);
  assert.deepEqual([got.things[0].sellAs, got.things[1].foundAs], [null, null], 'it is the plain look itself');
  const armor = api.gearCompare(['a-rrs_specialist_heavy_core_01_01_01', 'a-clda_utility_heavy_helmet_01_01_01']);
  const [core] = armor.things;
  assert.deepEqual([core.sell.price, core.sellAs, core.found[0].where, core.foundAs], [1500, 'Morozov-SH Core Redshift', 'Stations', 'Morozov-SH Core Redshift'], 'a price or a place of another look names that look');
  assert.deepEqual([armor.best.less, armor.best.cold, armor.best.hot], [[], [0], [1]], 'the same number wins nothing, and colder is better on the cold side');
  assert.deepEqual(api.gearCompare(['nobody']), { things: [], best: {}, guided: null });
});

test('without the files the list is empty and says so', () => {
  const bare = make().s.api;
  assert.deepEqual(bare.gear({}).rows, []);
  assert.equal(bare.gear({}).loaded, false);
  assert.equal(api.gear({}).loaded, true);
  assert.deepEqual(bare.gearCompare(['x']), { things: [], best: {}, guided: null });
});

test('the item page and the hover card say what a thing does, and the page lists all its numbers', () => {
  const { s } = make({ data: shop() });
  const rifle = s.api.entry('g-behr_rifle_ballistic_01');
  assert.deepEqual(rifle.glance, ['Damage 12 a shot, 810 a minute', '162 damage a second, 40 in the magazine']);
  assert.deepEqual(rifle.stats, stats(kit, 'g-behr_rifle_ballistic_01'));
  const more = shop(); more.cstoneIndex.push({ id: 'a-clda_env_heavy_backpack_01_01', name: 'Novikov Backpack', Sold: 1 });
  const big = make({ data: more }).s; assert.equal(big.card(big.api.gear({ tab: 'armor', kind: 'backpack' }).rows.find((r) => r.name === 'Novikov Backpack').id).line, 'Heavy backpack', 'the panel over the game says how big a backpack is');
  const card = s.card('g-behr_rifle_ballistic_01');
  assert.deepEqual([card.glance, card.stats], [rifle.glance, []], 'the two lines stand in place of the first few numbers');
  for (const { s: any } of [make({ data: shop() }), make()]) {
    const gun = any.api.search('omnisky iii')[0].id;
    assert.deepEqual([any.api.entry(gun).glance, any.api.entry(gun).stats.map((x) => x.key), any.card(gun).glance, any.card(gun).stats.length], [[], ['dps'], [], 1], 'a ship gun keeps the numbers it had');
  }
});

// --- Which gun to carry. Area 18 is where the player stands, ARC-L1 lies a minute away, Hurston three, and Ruin Station four and a jump. ---

const arm = (name, kind, full, numbers = {}, ...others) => ({ name, kind, ...(full && { full }), ...numbers, looks: [name, ...others].map((n) => [`u-${n}`, n]) });
const ARMS = [
  arm('Yubarev Pistol', 'pistol', 20, { dps: 239, shot: 12, mag: 25 }), arm('LH86 Pistol', 'pistol', 20, { dps: 206, shot: 12, mag: 25 }), arm('Weak Shotgun', 'shotgun', 14, { dps: 132, shot: 88 }), arm('Rare SMG', 'smg', 29, { dps: 300 }),
  arm('CQ7 Rifle', 'rifle', 65, { dps: 195, shot: 13, mag: 40 }), arm('Coda Pistol', 'pistol', 55, { dps: 180, shot: 30 }), arm('P4-AR Rifle', 'rifle', 30, { dps: 162, shot: 12 }, 'P4-AR "Nightstalker" Rifle'), arm('Killshot Rifle', 'rifle', 60, { shot: 22 }),
  arm('Atzkav Sniper Rifle', 'sniper', 350, { shot: 165, mag: 8 }), arm('Gallant Rifle', 'rifle', 4800, { dps: 140, shot: 21 }), arm('Custodian SMG', 'smg', 120, { dps: 173, shot: 13 }), arm('Grenade Launcher', 'launcher', 200, { dps: 750, shot: 750 }), arm('Vendetta HMG', 'lmg', null),
];
const RACK = { 'Yubarev Pistol': [840, 'ruin'], 'LH86 Pistol': [857, 'tdd'], 'Weak Shotgun': [900, 'tdd'], 'CQ7 Rifle': [4282, 'hur'], 'Coda Pistol': [946, 'arc'], 'P4-AR Rifle': [4852, 'tdd'], 'P4-AR "Nightstalker" Rifle': [4757, 'tdd'], 'Killshot Rifle': [4074, 'arc'],
  'Atzkav Sniper Rifle': [9029, 'ruin'], 'Gallant Rifle': [4480, 'arc'], 'Custodian SMG': [2468, 'tdd'], 'Grenade Launcher': [100, 'tdd'], 'CQ7 Rifle Magazine (40 cap)': [293, 'tdd'] };
function armory({ rack = RACK, here = true, guns = ARMS, others = [], ...o } = {}) {
  const gameKit = { guns, suits: [{ name: 'X Helmet', kind: 'helmet', looks: [['h', 'X Helmet']] }], meds: [{ name: 'Water', kind: 'drink', looks: [['w', 'Water']] }] };
  const made = market({ money: 214500, things: [...Object.entries(rack).map(([name, [buy, key, days = 1]]) => price(name, key, { buy, days, id: `u-${name}` })), ...others], more: { gameKit }, ...o });
  if (here) made.api.setSettings({ at: { ...made.here, name: 'Area 18', by: 'you', seen: NOW } });
  return made.api;
}
const carried = (api, o) => Object.fromEntries(Object.entries(api.gear({ tab: 'weapons', ...o }).carry.at).map(([band, x]) => [band, x.gun?.name ?? null]));

test('three distances, and each gun in exactly one', () => {
  const { rows, carry } = armory().gear({ tab: 'weapons' });
  const by = Object.groupBy(rows, (r) => r.band ?? 'none');
  assert.deepEqual(Object.fromEntries(Object.entries(by).map(([k, list]) => [k, list.length])), { close: 4, middle: 4, far: 4, none: 1 });
  assert.deepEqual(['P4-AR Rifle', 'Rare SMG', 'Custodian SMG'].map((n) => one(rows, n).band), ['middle', 'close', 'far'], 'the border belongs to the longer distance');
  assert.deepEqual([one(rows, 'P4-AR Rifle').pick.price, one(rows, 'P4-AR Rifle').pickAs, one(rows, 'P4-AR Rifle').sold], [4757, 'P4-AR "Nightstalker" Rifle', true], 'the look that costs less');
  assert.equal(one(rows, 'CQ7 Rifle').pickAs, null, 'the plain one');
  assert.deepEqual([one(rows, 'Rare SMG').pick, one(rows, 'Rare SMG').sold], [null, false]);
  assert.deepEqual(Object.entries(carry.at).map(([k, x]) => [k, x.by, x.count, x.sold]), [['close', 'dps', 4, 3], ['middle', 'dps', 4, 4], ['far', 'shot', 4, 4]]);
  assert.deepEqual(structuredClone(carry), carry);
});
test('the gun to carry is sold, and one far away must be worth the way', () => {
  const { close, middle, far } = armory().gear({ tab: 'weapons' }).carry.at;
  assert.deepEqual([close.gun.name, close.gun.value, close.gun.pick.cost, close.stronger, close.belt], ['LH86 Pistol', 206, 857, ['u-Yubarev Pistol'], null], 'the Yubarev hits 16 percent harder and lies behind a jump');
  assert.deepEqual([middle.gun.name, middle.gun.full, middle.gun.mag, middle.belt.name, middle.nearer], ['CQ7 Rifle', 65, 40, 'LH86 Pistol', null]);
  assert.deepEqual([middle.gun.ammo.name, middle.gun.ammo.pick.cost], ['CQ7 Rifle Magazine (40 cap)', 293], 'the magazine has the name of the gun');
  assert.deepEqual([far.gun.name, far.gun.value, far.gun.pick.jumps, far.nearer.name, far.nearer.value, far.rapid.name], ['Atzkav Sniper Rifle', 165, 1, 'Gallant Rifle', 21, 'Custodian SMG'], 'one shot counts, and nobody is sent off with a submachine gun');
});
test('what the money does not pay is no answer, and then the next best is', () => {
  assert.deepEqual(carried(armory({ money: 5000 })), { close: 'LH86 Pistol', middle: 'CQ7 Rifle', far: 'Gallant Rifle' });
  const poor = armory({ money: 900 }).gear({ tab: 'weapons' }).carry;
  assert.deepEqual([poor.at.middle.gun, poor.at.middle.from, poor.at.middle.instead.name, poor.at.middle.instead.band], [null, 946, 'LH86 Pistol', 'close']);
  const none = armory({ money: 500 }).gear({ tab: 'weapons' }).carry;
  assert.deepEqual([carried(armory({ money: 500 })), none.at.close.instead, none.cheapest.name, none.cheapest.pick.cost], [{ close: null, middle: null, far: null }, null, 'Yubarev Pistol', 840]);
  assert.deepEqual(carried(armory({ money: null })), { close: 'LH86 Pistol', middle: 'CQ7 Rifle', far: 'Atzkav Sniper Rifle' }, 'nobody told the money, so nothing is too dear');
});
test('the filters of the list leave the answer alone', () => {
  const { rows, carry } = armory().gear({ tab: 'weapons', kind: 'sniper' });
  assert.deepEqual([rows.length, carry.at.close.gun.name], [1, 'LH86 Pistol']);
  assert.equal(armory().gear({ tab: 'armor' }).carry, null);
});
test('while the guide is on the gun comes from the own star system', () => {
  const api = armory();
  api.coachSet({ on: true, asked: true });
  assert.deepEqual([carried(api), api.gear({ tab: 'weapons' }).carry.at.far.guided, api.gear({ tab: 'weapons' }).carry.at.close.guided], [{ close: 'LH86 Pistol', middle: 'CQ7 Rifle', far: 'Gallant Rifle' }, 'Stanton', null]);
  assert.deepEqual(carried(api, { guided: false }).far, 'Atzkav Sniper Rifle');
});
test('side by side each price is that of the shop to go to, in whichever look, and the cheapest magazine is marked too', () => {
  const api = armory({ rack: { ...RACK, 'P4-AR Rifle Magazine (40 cap)': [198, 'tdd'], 'Coda Pistol': [946, 'arc', 90] } });
  const { things: [cq7, p4, coda], best } = api.gearCompare(['u-CQ7 Rifle', 'u-P4-AR Rifle', 'u-Coda Pistol']);
  assert.deepEqual([p4.price, p4.pick.price, p4.pickAs, p4.sold, p4.buy.price, p4.soldAs], [4757, 4757, 'P4-AR "Nightstalker" Rifle', true, 4757, 'P4-AR "Nightstalker" Rifle']);
  assert.deepEqual([cq7.price, cq7.pick.short, cq7.pickAs, cq7.ammo.pick.price, p4.ammo.pick.price], [4282, 'HUR-L1', null, 293, 198]);
  assert.deepEqual([coda.price, coda.sold, coda.pick.price], [null, false, 946], 'an old price never wins');
  assert.deepEqual([best.price, best.ammo, best.dps], [[0], [1], [0]]);
  assert.deepEqual(structuredClone({ cq7, p4, coda, best }), { cq7, p4, coda, best });
});
test('side by side what a shop pays is what the page of the thing says, not the highest report', () => {
  const sells = (name, key, sell, days) => price(name, key, { sell, days, id: `u-${name}` });
  const night = 'P4-AR "Nightstalker" Rifle';
  const api = armory({ others: [sells('CQ7 Rifle', 'ruin', 2000), sells('CQ7 Rifle', 'tdd', 1990), sells('LH86 Pistol', 'arc', 400, 90), sells('LH86 Pistol', 'tdd', 380, 70), sells(night, 'ruin', 2300), sells(night, 'tdd', 2250)] });
  const { things: [cq7, lh86, p4] } = api.gearCompare(['u-CQ7 Rifle', 'u-LH86 Pistol', 'u-P4-AR Rifle']);
  assert.deepEqual([cq7.sell.price, cq7.sell.place, cq7.sell.place, cq7.sellAs], [1990, AT.tdd, api.worth('u-CQ7 Rifle').best.place, null], 'ten more are not worth a jump');
  assert.deepEqual([lh86.sell.price, lh86.sell.old, lh86.sell.price], [380, true, api.worth('u-LH86 Pistol').last.price], 'where all reports are old, the last one');
  assert.deepEqual([p4.sell.price, p4.sellAs], [2250, night], 'nobody pays for the plain look, so another one is named');
});
test('side by side the own star system is named where Guide me changed a shop', () => {
  const api = armory({ others: [price('Atzkav Sniper Rifle', 'tdd', { buy: 60000, id: 'u-Atzkav Sniper Rifle' })] });
  const say = (o) => { const { things: [gun], guided } = api.gearCompare(['u-Atzkav Sniper Rifle'], o); return [gun.pick.price, guided]; };
  assert.deepEqual(say(), [9029, null]);
  api.coachSet({ on: true, asked: true });
  assert.deepEqual([say(), say({ guided: false }), api.gearCompare(['u-CQ7 Rifle']).guided], [[60000, 'Stanton'], [9029, null], null]);
});
test('side by side each thing also has it by itself, for the shop that sells it alone', () => {
  const sells = (key, sell) => price('LH86 Pistol', key, { sell, id: 'u-LH86 Pistol' });
  const api = armory({ others: [price('Atzkav Sniper Rifle', 'tdd', { buy: 60000, id: 'u-Atzkav Sniper Rifle' }), sells('tdd', 380), sells('ruin', 9000)] });
  api.coachSet({ on: true, asked: true });
  const say = (keys, o) => { const { things, guided } = api.gearCompare(keys, o); return [guided, things.map((x) => [x.pick.system, x.sell?.system ?? null, x.guided])]; };
  assert.deepEqual(say(['u-LH86 Pistol']), ['Stanton', [['Stanton', 'Stanton', null]]], 'only the shop that buys it is another one');
  assert.deepEqual(say(['u-LH86 Pistol', 'u-Atzkav Sniper Rifle']), ['Stanton', [['Stanton', 'Stanton', null], ['Stanton', null, 'Stanton']]]);
  assert.deepEqual(say(['u-LH86 Pistol', 'u-Atzkav Sniper Rifle'], { guided: false }), [null, [['Stanton', 'Pyro', null], ['Pyro', null, null]]]);
});
test('a thing is found by the key of its line and by the id of each of its looks, and stands there once', () => {
  const desert = 'P4-AR "Desert" Rifle';
  const api = armory({ others: [price(desert, 'arc', { buy: 4000 })], guns: ARMS.map((l) => (l.name === 'P4-AR Rifle' ? { ...l, looks: [...l.looks, ['not-in-the-shops', desert]] } : l)) });
  const looks = api.gearLooks('u-P4-AR Rifle');
  assert.deepEqual(looks.map((l) => [l.color, l.pick?.cost ?? null, l.pick?.here ?? null, l.sold]), [[null, 4852, true, true], ['Nightstalker', 4757, true, true], ['Desert', 4000, false, true]]);
  const { id } = looks[2];
  assert.notEqual(id, 'not-in-the-shops', 'the shops know it by another number');
  assert.deepEqual([api.gearLooks(id), api.gearCompare([id, 'u-CQ7 Rifle', 'u-P4-AR Rifle', 'u-Coda Pistol']).things.map((x) => x.name)], [looks, ['P4-AR Rifle', 'CQ7 Rifle', 'Coda Pistol']]);
});
test('nobody told a place: the strongest one that is sold, without a way', () => {
  const { close, far } = armory({ here: false }).gear({ tab: 'weapons' }).carry.at;
  assert.deepEqual([close.gun.name, close.gun.pick.minutes, far.gun.name, far.nearer], ['LH86 Pistol', null, 'Atzkav Sniper Rifle', null], 'one in the home system before one behind the tunnel');
});
test('an old report or an empty shelf is no answer', () => {
  const old = armory({ rack: { ...RACK, 'LH86 Pistol': [857, 'tdd', 90], 'Yubarev Pistol': [840, 'ruin', 90] } }).gear({ tab: 'weapons' });
  assert.equal(old.carry.at.close.gun.name, 'Weak Shotgun');
  assert.deepEqual([one(old.rows, 'LH86 Pistol').sold, one(old.rows, 'LH86 Pistol').pick.price], [false, 857], 'its row still names the price');
  assert.deepEqual([old.carry.at.close.count, old.carry.at.close.sold, old.carry.at.close.old, old.carry.at.far.old], [4, 1, 2, 0], 'what nobody has seen in a shop for months is counted apart');
  const bare = make().s.api.gear({ tab: 'weapons' });
  assert.deepEqual([bare.carry.at.close.gun, bare.carry.cheapest], [null, null], 'before the first download');
});
test('What is it worth names the same shop as the comparison, also where only another color is sold there', () => {
  const api = armory();
  const { id, pick, pickAs } = one(api.gear({ tab: 'weapons' }).rows, 'P4-AR Rifle');
  const { buy } = api.worth(id);
  assert.deepEqual([buy.pick.price, buy.pick.place, buy.as], [pick.price, pick.place, pickAs]);
  assert.equal(api.worth(one(api.gear({ tab: 'weapons' }).rows, 'CQ7 Rifle').id).buy.as, null, 'the plain one');
});
