'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readLaw, fineFor, landOf, source, part } = require('../src/data/law');
const { findCrimes } = require('../src/data/search');

// Records as they stand in the dump of build 5.0.205.51942, only fewer of them.
const WEEK = { earlyPaymentPeriod: 168, lifetime: 168 };
const felony = (name, displayName, felonyMerits, more = {}) => ({ name, recordName: `InfractionDefinition.${name}`, displayName, category: 'felonies', triggers: [], parameters: { isFelony: true, lifetime: 168, felonyMerits, ...more } });
const minor = (name, displayName, times, more = {}) => ({ name, recordName: `InfractionDefinition.${name}`, displayName, category: 'misdemeanours', triggers: [], parameters: { isFelony: false, escalatedPaymentFineMultiplier: times, ...WEEK, ...more } });
const drugs = (...classes) => [0, 1, 2].map((i) => ({ commodities: classes[i] ?? [], resources: [], maxPossessionScu: 0.125 }));
const place = (name, displayName, crimes = [], more = {}) => ({
  name, recordName: `Jurisdiction.${name}`, displayName, respectsParentLaws: false, isPrison: false, baseFine: 125, maxStolenGoodsPossessionScu: 1,
  crimes: crimes.map((c) => (typeof c === 'string' ? { crime: c } : c)), prohibitedGoods: [], prohibitedResources: [], controlledSubstanceClasses: drugs(), impounding: [], ...more,
});
const under = { parent: 'uee', respectsParentLaws: true };
const read = (crimes, jurisdictions, label) => readLaw({ _schema: 'game-law@1', crimes, jurisdictions }, label);
const GOODS = { items_commodities_slam: 'SLAM', items_commodities_Maze: 'Maze', 'items_commodities_etam,P': 'E\'tam', items_commodities_neon: 'Neon', items_commodities_osoianhides: 'Osoian Hides', items_commodities_CK13GIDSeeds: 'CK13-GID Seed Blend' };

test('a felony shows its time in prison, a misdemeanor what it costs once the fine is late', () => {
  const rows = read([minor('Manslaughter', 'Negligent Homicide', 640), felony('Murder', 'Homicide', 5000)], [place('UEE', 'UEE', ['Murder', 'Manslaughter'])]);
  assert.deepEqual(rows.map((r) => [r.crime, r.kind, r.fine, r.prison]), [['Homicide', 'felony', null, 5000], ['Negligent Homicide', 'misdemeanor', 80000, null]]);
  assert.match(rows[0].aka, /murder/i); // found under the everyday word too
  assert.ok(rows.every((r) => r.note && !('crimeStat' in r))); // the file has no CrimeStat, so there is none here
});
test('a misdemeanor with leftover prison merits stays a fine', () => {
  const [row] = read([minor('AssaultingAnOfficerOfTheLaw', 'Assaulting Security Personnel', 512, { felonyMerits: 2500 })], [place('UEE', 'UEE', ['AssaultingAnOfficerOfTheLaw'])]);
  assert.deepEqual([row.kind, row.fine, row.prison], ['misdemeanor', 64000, null]);
});
test('a crime counts where it is listed and wherever that law is followed', () => {
  const rows = read([felony('Murder', 'Homicide', 5000), minor('PossessionOfControlledSubstances_ClassB', 'Possession of Class B Controlled Substance', 32)], [
    place('ArcCorp', 'ArcCorp', ['PossessionOfControlledSubstances_ClassB'], under), place('Green', 'Green', [], { ...under, baseFine: 126 }), place('UEE', 'UEE', ['Murder']), place('XenoThreat', 'XenoThreat', [], { baseFine: 0 }),
  ]);
  assert.deepEqual(rows.map((r) => [r.crime, r.where, r.fine]), [['Homicide', ['UEE', 'ArcCorp', 'Green'], null], ['Possession of Class B Controlled Substance', ['ArcCorp'], 4000]]);
});
test('the prison asks more for a fight', () => {
  const rows = read([minor('BatteryFirstDegree', 'Battery (First Degree)', 320)], [place('KlescherPrison', 'Klescher Rehabilitation', [{ crime: 'BatteryFirstDegree', overrides: { escalatedPaymentFineMultiplier: 1280 } }], { ...under, isPrison: true }), place('UEE', 'UEE', ['BatteryFirstDegree'])]);
  assert.deepEqual(rows.map((r) => [r.fine, r.where]), [[160000, ['Klescher Rehabilitation']], [40000, ['UEE']]]);
});
test('records of one crime that cost the same are one row, the others keep their own', () => {
  const crimes = [
    minor('FelonyTrespassing', 'Trespassing (First Degree)', 320, { graceAllowance: 2, gracePeriod: 30 }), minor('FelonyTrespassingDirect', 'Trespassing (First Degree)', 160),
    minor('MisdemeanorTrespassing', 'Trespassing (Second Degree)', 32, { graceAllowance: 2, gracePeriod: 30 }), minor('RestrictedAreaTrespass', 'Trespassing (Second Degree)', 32),
  ];
  const rows = read(crimes, [place('UEE', 'UEE', crimes.map((c) => c.name))]);
  assert.deepEqual(rows.map((r) => [r.crime, r.fine]), [['Trespassing (First Degree)', 40000], ['Trespassing (First Degree)', 20000], ['Trespassing (Second Degree)', 4000]]);
  assert.match(rows[0].note, /30 seconds/);
  assert.doesNotMatch(rows[2].note, /30 seconds/); // not every way of trespassing gives you time
});
test('party members are named where they do not count', () => {
  const [row] = read([minor('VehicleDestruction', 'Destruction of Vehicle', 640, { ignoreIfAgainstPartyMember: true })], [place('UEE', 'UEE', ['VehicleDestruction'])]);
  assert.match(row.note, /party/);
});
test('crimes no place lists are left out, and so is being in prison', () => {
  const status = { ...felony('InPrison', 'Actively Incarcerated'), category: 'special' };
  assert.deepEqual(read([felony('AttemptedHomicide', 'Attempted Homicide', 3000), status], [place('UEE', 'UEE', ['InPrison', 'NotInTheFile'])]), []);
});
test('drug crimes name the drugs, and the place where that depends on it', () => {
  const crimes = [minor('DistributionOfControlledSubstances_ClassA', 'Trafficking of Class A Controlled Substance', 640), minor('DistributionOfControlledSubstances_ClassB', 'Trafficking of Class B Controlled Substance', 512), minor('DistributionOfControlledSubstances_ClassC', 'Trafficking of Class C Controlled Substance', 128)];
  const local = ['DistributionOfControlledSubstances_ClassB', 'DistributionOfControlledSubstances_ClassC'];
  const rows = read(crimes, [
    place('ArcCorp', 'ArcCorp', local, { ...under, controlledSubstanceClasses: drugs(['slam', 'slam_1'], ['maze', 'neon'], ['etam']) }),
    place('Microtech', 'microTech', local, { ...under, controlledSubstanceClasses: drugs(['slam', 'slam_1'], [], ['maze', 'neon']) }),
    place('UEE', 'UEE', ['DistributionOfControlledSubstances_ClassA'], { controlledSubstanceClasses: drugs(['slam', 'slam_1']) }),
  ], GOODS);
  assert.equal(rows[0].note, 'Carrying more than 0.125 SCU of SLAM.');
  assert.equal(rows[1].note, 'Carrying more than 0.125 SCU of Maze (ArcCorp) or Neon (ArcCorp).');
  assert.match(rows[2].note, /^Carrying more than 0\.125 SCU of E'tam \(ArcCorp\), Maze \(microTech\) or Neon \(microTech\)\./);
});
test('banned goods are named, with a readable name even when the texts miss one', () => {
  const [row] = read([minor('PossessionOfProhibitedGoods', 'Possession of Prohibited Goods', 320)], [
    place('Microtech', 'microTech', [], { ...under, prohibitedGoods: ['osoianhides', 'ck13-gidseedblend', 'fakewine'], prohibitedResources: ['OsoianHides', 'CK13SeedBlend', 'FakeWine'] }),
    place('UEE', 'UEE', ['PossessionOfProhibitedGoods'], { prohibitedGoods: ['osoianhides'], prohibitedResources: ['OsoianHides'] }),
  ], GOODS);
  assert.equal(row.note, 'Carrying goods that are banned: Osoian Hides, CK13-GID Seed Blend (microTech) or Fake Wine (microTech).');
});
test('drugs and banned goods have their names without the game texts too', () => {
  const rows = read([minor('DistributionOfControlledSubstances_ClassA', 'Trafficking of Class A Controlled Substance', 640), minor('PossessionOfProhibitedGoods', 'Possession of Prohibited Goods', 320)], [
    place('UEE', 'UEE', ['DistributionOfControlledSubstances_ClassA', 'PossessionOfProhibitedGoods'], { controlledSubstanceClasses: drugs(['slam', 'slam_1', 'etam', 'glowdust']), prohibitedGoods: ['mobyglasspersonalcomputers', 'fakewine'], prohibitedResources: ['mobyGlassPersonalComputers', 'FakeWine'] }),
  ]);
  assert.deepEqual(rows.map((r) => r.note), ['Carrying more than 0.125 SCU of SLAM, E\'tam or Glowdust.', 'Carrying goods that are banned: mobyGlass Personal Computers or Fake Wine.']);
});
test('impounding has its own price, and the time the ship is gone', () => {
  const impounding = [{ name: 'Parking Violation', trigger: 'IllegalParking', seconds: 900, fine: 5000, ignoreIfAgainstPartyMember: false }];
  const rows = read([], [place('RoughAndReady', 'Rough & Ready', [], { baseFine: 0, impounding }), place('UEE', 'UEE', [], { impounding }), place('ArcCorp', 'ArcCorp', [], under)]);
  assert.deepEqual(rows.map((r) => [r.crime, r.kind, r.fine, r.where]), [['Parking Violation', 'impound', 5000, ['UEE', 'ArcCorp', 'Rough & Ready']]]);
  assert.match(rows[0].note, /15 minutes/);
});
test('a crime new to us is explained by the game itself', () => {
  const words = { Infractions_Name_099: 'Littering', 'Infractions_Desc_099,P': 'Leaving waste behind.' };
  const [row] = read([minor('Littering', 'Littering', 16)], [place('UEE', 'UEE', ['Littering'])], words);
  assert.deepEqual([row.fine, row.note], [2000, 'Leaving waste behind.']);
});
test('an empty or unknown file gives an empty list', () => {
  assert.deepEqual(readLaw({}, null), []);
});
test('hooks up like the other sources', () => {
  assert.deepEqual(source, { name: 'gameLaw', label: 'Crimes and fines', host: 'github', maxAgeHours: 168, shape: 3, file: 'law' });
  assert.deepEqual(part({ m: { raw: {} } }).api.law(), []);
});

// The four lands around Stanton's planets and the common law, with the drugs and goods they ban in 5.0.
const crimes = [
  minor('DistributionOfControlledSubstances_ClassA', 'Trafficking of Class A Controlled Substance', 640), minor('PossessionOfControlledSubstances_ClassA', 'Possession of Class A Controlled Substance', 64),
  minor('DistributionOfControlledSubstances_ClassB', 'Trafficking of Class B Controlled Substance', 512), minor('PossessionOfControlledSubstances_ClassB', 'Possession of Class B Controlled Substance', 32),
  minor('DistributionOfControlledSubstances_ClassC', 'Trafficking of Class C Controlled Substance', 128),
  minor('PossessionOfProhibitedGoods', 'Possession of Prohibited Goods', 320), minor('DistributionOfStolenGoods', 'Trafficking of Stolen Goods', 320),
];
const local = ['DistributionOfControlledSubstances_ClassB', 'PossessionOfControlledSubstances_ClassB', 'DistributionOfControlledSubstances_ClassC'];
const seeds = { prohibitedGoods: ['ck13-gidseedblend'], prohibitedResources: ['CK13SeedBlend'] };
const lands = [
  place('ArcCorp', 'ArcCorp', local, { ...under, controlledSubstanceClasses: drugs(['widow'], ['maze', 'neon'], ['altruciatoxin']) }),
  place('Crusader', 'Crusader Industries', local, { ...under, controlledSubstanceClasses: drugs(['widow'], ['maze'], ['neon']), ...seeds }),
  place('Microtech', 'microTech', local, { ...under, controlledSubstanceClasses: drugs(['widow'], [], ['maze', 'neon']), ...seeds }),
  place('UEE', 'UEE', ['DistributionOfControlledSubstances_ClassA', 'PossessionOfControlledSubstances_ClassA', 'PossessionOfProhibitedGoods', 'DistributionOfStolenGoods'], { controlledSubstanceClasses: drugs(['widow']) }),
];
const NAMES = { items_commodities_neon: 'Neon', items_commodities_Maze: 'Maze' };

test('a row names its goods one by one, and from how much on it counts', () => {
  const rows = read(crimes, lands, NAMES);
  const row = (crime) => rows.find((r) => r.crime === crime);
  assert.deepEqual([row('Trafficking of Class B Controlled Substance').over, row('Trafficking of Class B Controlled Substance').goods], [0.125, [{ name: 'Maze', where: ['ArcCorp', 'Crusader Industries'] }, { name: 'Neon', where: ['ArcCorp'] }]]);
  assert.deepEqual([row('Possession of Class B Controlled Substance').over, row('Possession of Class B Controlled Substance').goods.length], [null, 2]);
  assert.deepEqual(row('Trafficking of Class A Controlled Substance').goods, [{ name: 'WiDoW', where: ['UEE', 'ArcCorp', 'Crusader Industries', 'microTech'] }], 'what the common law bans is banned wherever it is followed');
  assert.deepEqual([row('Possession of Prohibited Goods').over, row('Possession of Prohibited Goods').goods], [null, [{ name: 'CK13-GID Seed Blend', where: ['Crusader Industries', 'microTech'] }]]);
  assert.deepEqual([row('Trafficking of Stolen Goods').over, row('Trafficking of Stolen Goods').goods], [1, []]);
  assert.deepEqual(read([felony('Murder', 'Homicide', 5000)], [place('UEE', 'UEE', ['Murder'])]).map((r) => [r.over, r.goods]), [[null, []]]);
});
test('the fine for a load is the dearest one that counts there', () => {
  const rows = read(crimes, lands, NAMES);
  const fine = (name, scu, land) => fineFor(rows, name, scu, land)?.fine ?? null;
  assert.deepEqual([fine('Neon', 4, 'Crusader'), fine('Neon', 4, 'ArcCorp')], [16000, 64000]);
  assert.deepEqual([fine('Neon', 0.1, 'ArcCorp'), fine('Neon', 0.1, 'Crusader')], [4000, null], 'a little of it is a crime at ArcCorp only');
  assert.deepEqual([fine('Maze', 4, 'microTech'), fine('Maze', 4, 'ArcCorp')], [16000, 64000]);
  assert.equal(fine('WiDoW', 2, 'microTech'), 80000);
  assert.deepEqual([fine('CK13-GID Seed Blend', 40, 'Crusader'), fine('CK13-GID Seed Blend', 40, 'ArcCorp')], [40000, null]);
  assert.deepEqual(['Dopple', 'Freeze', 'Glow', 'Mala', 'Thrust', 'Zip', '', null].map((name) => fineFor(rows, name, 100, 'ArcCorp')), Array(8).fill(null), 'no fine known');
  assert.deepEqual(fineFor(rows, 'Neon', 4, 'ArcCorp'), { crime: 'Trafficking of Class B Controlled Substance', fine: 64000, over: 0.125 });
  assert.equal(fine('Neon', 0.125, 'Crusader'), null, 'exactly the limit is not over it');
  assert.equal(fine('Neon', 4, null), null, 'where no law is known');
  assert.deepEqual([fineFor([], 'Neon', 4, 'ArcCorp'), fineFor(undefined, 'Neon', 4, 'ArcCorp'), fine('Neon', null, 'ArcCorp')], [null, null, 4000], 'without an amount only what counts from the first bit on');
});
test('a list saved before names its goods too, out of its sentences', () => {
  const rows = read(crimes, lands, NAMES);
  const before = rows.map(({ over, goods, ...r }) => r);
  assert.deepEqual(part({ m: { raw: { gameLaw: before } } }).api.law(), rows);
});
test('asked with words, the service gives the crimes that the search at the top finds', () => {
  const rows = read(crimes, lands, NAMES);
  const { law } = part({ m: { raw: { gameLaw: rows } } }).api;
  assert.deepEqual(law({ q: 'widow' }).map((r) => r.crime).sort(), ['Possession of Class A Controlled Substance', 'Trafficking of Class A Controlled Substance']);
  for (const q of ['widow', 'class b', 'Misdemeanor', 'trafficking stolen', 'teleport', ' ']) assert.deepEqual(law({ q }), findCrimes(rows, q), q);
  for (const none of [undefined, null, {}, { q: '' }, { q: null }, { q: 7 }, 'widow', 7]) assert.deepEqual(law(none), rows, 'without words all of them');
  assert.deepEqual(part({ m: { raw: {} } }).api.law({ q: 'widow' }), []);
});
test('the land of a place is that of its planet, and the rest of Stanton has the common law', () => {
  const land = (place, system, around) => landOf({ place, system, around });
  assert.deepEqual([land('Area 18, ArcCorp', 'Stanton'), land('HDMS-Norgaard, Aberdeen', 'Stanton'), land('Rayari Anvik Research Outpost', 'Stanton', 'Calliope, MicroTech'), land('Seraphim Station, Crusader', 'Stanton'), land('Pyro Gateway (Stanton)', 'Stanton', 'Pyro Gateway (Stanton system)')], ['ArcCorp', 'Hurston Dynamics', 'microTech', 'Crusader Industries', 'UEE']);
  assert.deepEqual([land('Ruin Station, Terminus', 'Pyro'), land('Levski', 'Nyx', 'Delamar'), landOf(null), landOf('Crusader'), landOf('UEE')], [null, null, null, 'Crusader Industries', 'UEE']);
  assert.equal(landOf({ name: 'ARC-L1 Wide Forest Station', system: 'Stanton', around: 'ArcCorp' }), 'ArcCorp', 'as the list of places has it');
});
test('the other parts ask for a fine without the list in their hands', () => {
  const ctx = { m: { raw: { gameLaw: read(crimes, lands, NAMES) } } };
  part(ctx);
  assert.equal(ctx.law.fineFor('Neon', 4, 'Crusader').fine, 16000);
  assert.equal(ctx.law.fineFor('Neon', 4, { place: 'Area 18, ArcCorp', system: 'Stanton' }).fine, 64000, 'a place will do as well');
  ctx.m = { raw: {} };
  assert.equal(ctx.law.fineFor('Neon', 4, 'Crusader'), null, 'nothing loaded yet');
});

test('a crime is found by its name, by the everyday word for it and by the goods', async () => {
  const crime = (name, aka, note, kind = 'misdemeanor') => ({ crime: name, aka, note, kind });
  const all = [
    crime('Homicide', 'Murder', 'Killing someone on purpose.', 'felony'), crime('Possession of Class A Controlled Substance', 'Possession Of Controlled Substances Class A', 'Carrying SLAM or WiDoW.'),
    crime('Possession of Class B Controlled Substance', 'Possession Of Controlled Substances Class B', 'Carrying Maze (ArcCorp) or Altruciatoxin (Hurston Dynamics).'), crime('Parking Violation', 'Illegal Parking', 'Leaving your ship on a pad.', 'impound'),
  ];
  const found = (q) => findCrimes(all, q).map((c) => c.crime);
  assert.deepEqual(found('murder'), ['Homicide']);
  assert.deepEqual(found('Felony'), ['Homicide']);
  assert.deepEqual(found('class a'), ['Possession of Class A Controlled Substance']);
  assert.deepEqual(found('maze'), ['Possession of Class B Controlled Substance']);
  assert.deepEqual(found('park ship'), ['Parking Violation']);
  assert.deepEqual(found(' '), all.map((c) => c.crime));
  assert.deepEqual(found('teleport'), []);
});
