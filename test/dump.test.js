'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dump } = require('./dump.cjs');
const { readBuild } = require('../src/data/dump');
const STANDING = (n) => `SReputationStandingParams.ReputationStanding_FactionRep_Rank${n}`;

const [before, after] = [readBuild(dump()), readBuild(dump(true))];

test('ship parts give the numbers the upgrade tables compare', () => {
  assert.deepEqual(before.parts.get('u-alpha'), { hp: 1000, regen: 19, delay: 6.05 });
  assert.deepEqual(after.parts.get('u-zapper'), { dps: 535.9, sustained: 111.9, alpha: 17.5, range: 1605, velocity: 1500 });
  assert.deepEqual(after.parts.get('u-missile'), { damage: 1592.5, speed: 450, lock: 3, range: 25000 });
  assert.deepEqual(after.parts.get('u-jump'), { speed: 200000, spool: 8.5, cooldown: 21.6, fuel: 0.006 });
  assert.deepEqual(after.parts.get('u-rack'), { count: 2, msize: 1 });
  assert.deepEqual(after.parts.get('u-radar'), { ir: 0.8, em: 0.7 });
  assert.deepEqual([after.parts.get('u-cool'), after.parts.get('u-power')], [{ cooling: 46 }, { power: 20 }]);
});

test('ships are read with hull, armor and the two shields that can run at once', () => {
  const s = after.ships.get('u-m60');
  assert.equal(s.name, 'M60');
  assert.equal(s.maker, 'Origin Jumpworks');
  assert.deepEqual([s.health, s.armor, s.shield], [800, 883, 3000]);
  assert.deepEqual([s.scm, s.max, s.cargo, s.crewMin], [240, 1300, 2, 1]);
  assert.deepEqual([s.length, s.width, s.height], [11.5, 11, 3.5]);
  assert.equal(s.quantumSpeed, 200000);
  assert.equal(Math.round(s.quantumRange), 100);
});

test('a shouted ship name is calmed, short codes stay, and ships flown only by the computer are left out', () => {
  assert.equal(after.ships.get('u-pelican').name, 'Pelican');
  assert.equal(after.ships.has('u-npc'), false);
});

test('slots of a ship come from the parts it is sold with', () => {
  const slots = after.slots('u-m60');
  assert.deepEqual(slots.map((s) => [s.type, s.label, s.min, s.max, s.stockName]), [
    ['WeaponGun', 'Guns', 2, 2, 'Zapper'], ['WeaponGun', 'Guns', 2, 2, 'Zapper'], ['Shield', 'Shields', 1, 1, 'Alpha'], ['Shield', 'Shields', 1, 1, 'Alpha'], ['QuantumDrive', 'Quantum drive', 1, 1, 'Jumper'],
  ]);
  assert.equal(new Set(slots.map((s) => s.id)).size, 5);
  assert.equal(slots[2].stockUuid, 'u-alpha');
});

test('a blueprint lists its materials with amounts', () => {
  const b = after.blueprints.get('b-zapper');
  assert.deepEqual([b.name, b.outputUuid, b.seconds, b.time], ['Zapper', 'u-zapper', 540, '9 minutes']);
  assert.deepEqual(b.ingredients, [{ name: 'Agricium', uuid: null, scu: 0.4, count: null }, { name: 'Hadanite', uuid: 'u-hadanite', scu: null, count: 7 }]);
});

test('a new blueprint gets a type like the ones the wiki uses', () => {
  assert.equal(after.blueprints.get('b-rifle').type, 'FPS Weapon');
  assert.equal(after.blueprints.get('b-zapper').type, 'Weapon Gun');
});

test('blueprint parts keep what material quality changes', () => {
  const [barrel] = after.blueprintParts('b-rifle');
  assert.equal(barrel.name, 'Barrel');
  assert.deepEqual(barrel.options, [{ name: 'Agricium', uuid: null, scu: 0.1, count: null, minQuality: 300 }]);
  assert.deepEqual(barrel.effects[0], { label: 'Impact Force', better: 'high', points: [[0, -20], [500, 0], [501, 0], [1000, 20]] });
  assert.equal(barrel.effects[1].better, 'low');
});

test('jobs carry every rank they ask for, under the name of the faction', () => {
  const j = after.jobs.get('c-new');
  assert.equal(j.title, 'Used Power Plant Order');
  assert.deepEqual([j.minutes, j.cost, j.onceOnly, j.cooldown, j.maxPlayers, j.board], [20, 300, true, '2 days', 4, 'guild']);
  assert.deepEqual(j.systems, ['Pyro']);
  assert.equal(j.type, 'Hauling');
  assert.deepEqual(['c-new', 'c-hunt', 'c-trade', 'm-guard'].map((id) => after.jobs.get(id).group ?? null), ['Delivery', 'Bounty Hunter', 'Wikelo', null], 'the group it stands in on the contract list of the game, where Wikelo has his own');
  assert.deepEqual(j.needs, [
    { faction: 'Adagio Holdings', scope: 'FactionReputation', name: 'Jr. Contractor', min: 350, max: 750 },
    { faction: 'United Resource Workers', scope: 'Guild', name: 'Jr. Contractor', min: 650, max: 25127 },
  ]);
  assert.deepEqual([j.standing, j.minRep, j.maxRep], ['Jr. Contractor', 350, 750]);
  assert.deepEqual(j.reputation, [{ faction: 'United Resource Workers', amount: 150, scope: 'Guild' }, { faction: 'Adagio Holdings', amount: 175, scope: 'FactionReputation' }]);
  assert.deepEqual([j.released, after.jobs.get('c-hidden').released], [true, false]);
  assert.deepEqual([j.faction, j.hasBlueprints, j.crimeMax], ['Adagio Holdings', true, 2]);
});

test('the game rates its own jobs in four ways, from 1 to 7', () => {
  assert.deepEqual(after.jobs.get('c-hunt').hard, { skill: 4, focus: 7, risk: 5, know: 3 });
  assert.equal(after.jobs.get('c-old').hard, null);
});

test('rep a job takes away is not a gain', () => {
  assert.deepEqual(after.jobs.get('c-hunt').reputation.map((r) => r.amount), [90]);
});

test('a notice board job that is named only on the board says what kind of work it is', () => {
  const j = after.jobs.get('c-board');
  assert.deepEqual([j.title, j.giver, j.board, j.systems], ['Notice board job: bring something to a campsite', 'Notice board on Nyx I', 'local', ['Nyx']]);
});

test('jobs from the older list give their rank too, and the CrimeStat they allow', () => {
  const m = after.jobs.get('m-guard');
  assert.deepEqual(m.needs, [{ faction: 'Crusader Security', scope: 'Security', name: 'Trainee', min: 1, max: null }]);
  assert.deepEqual([m.crimeMin, m.crimeMax], [0, 2]);
});
/** A build where the older list and its conditions were changed. */
const olderWith = (missions, requiresSets, changes = []) => { const files = dump(true); Object.assign(files.missions, { missions, requiresSets }); for (const [id, more] of changes) Object.assign(files.contracts.contracts.find((c) => c.id === id), more); return readBuild(files).jobs; };
const asks = (comparison, n) => [{ faction: 'FactionReputation_Security', scope: 'Security', comparison, standing: `SReputationStandingParams.ReputationStanding_Security_Rank${n}` }];
test('the older list says "exactly", "more than" and "at most" in its own ways', () => {
  const jobs = olderWith(['EqualTo', 'GreaterThan', 'LessThanOrEqualTo'].map((c, i) => ({ id: c, recordName: `MissionBrokerEntry.${c}`, requiresSet: i })), [asks('EqualTo', 0), asks('GreaterThan', 0), asks('LessThanOrEqualTo', 1)]);
  const range = (id) => jobs.get(id).needs.map((n) => [n.name, n.min, n.max]);
  assert.deepEqual(range('EqualTo'), [['Applicant', 0, 0]]);
  assert.deepEqual(range('GreaterThan'), [['Trainee', 1, null]], 'more than one rank is the next one');
  assert.deepEqual(range('LessThanOrEqualTo'), [['Applicant', 0, 1]], 'no lower end means everybody up to there');
});
test('a contract that only points to the older list takes its rank, its CrimeStat and its load from there', () => {
  const old = { recordName: 'MissionBrokerEntry.Haul_Small', titleKey: 'haul_title', requiresSet: 0, wantedLevel: { min: 0, max: 2 }, locality: 'Stanton2' };
  const haul = (id, reward, minScu, maxScu, more) => ({ ...old, id, recordName: `MissionBrokerEntry.${id}`, reward, haulingItems: [{ resource: 'Agricium', minScu, maxScu }, { resource: 'Agricium', minScu, maxScu }], ...more });
  const plain = (name) => ({ missionBrokerEntry: name, standing: undefined, requires: undefined, buyIn: undefined, canBeShared: undefined, difficulty: undefined });
  const jobs = olderWith([haul('Haul_A_SmallGrade', 40000, 3, 8), haul('Haul_B_SmallGrade1', 62000, 6, 16, { locality: 'Stanton4' }), haul('Haul_C_BulkGrade', 300000, 400, 900), haul('Haul_D_SmallGrade', 1, 1, 1, { notForRelease: true })],
    [asks('GreaterThanOrEqualTo', 2)], [['c-old', plain('Haul_A_SmallGrade')], ['c-wolf', plain('MissionBrokerEntry.Haul_B_SmallGrade1')], ['c-trade', plain('Haul_C_BulkGrade')]]);
  const j = jobs.get('c-old');
  assert.deepEqual(j.needs, [{ faction: 'Crusader Security', scope: 'Security', name: 'Guard', min: 5000, max: null }]);
  assert.deepEqual([j.crimeMin, j.crimeMax, j.places, j.shareable], [0, 2, ['Crusader', 'microTech'], null], 'the places of all versions');
  assert.deepEqual(j.versions, { count: 2, pay: 62000, payMin: 40000, payMax: 62000, scuMin: 6, scuMax: 32 });
  assert.deepEqual(j.hauling, [], 'the goods of one version say nothing about the others');
  const single = jobs.get('c-trade');
  assert.deepEqual([single.versions, single.hauling, single.rewardMin], [undefined, [{ name: 'Agricium', min_amount: 800, max_amount: 1800, unit: 'SCU' }], 300000], 'one of a kind: the same goods for two stops are one load');
});
test('two conditions about one ladder are one: the higher start and the lower end', () => {
  const row = (scope, a, b) => ({ faction: 'FactionReputation_Lawful_AdagioHoldings', scope, minStanding: STANDING(a), maxStanding: STANDING(b) });
  const jobs = jobsWith(['c-hunt', { standing: row('FactionReputation', 0, 2), requires: { reputation: [row('FactionReputation', 1, 1)] } }]);
  assert.deepEqual(jobs.get('c-hunt').needs, [{ faction: 'Adagio Holdings', scope: 'FactionReputation', name: 'Jr. Contractor', min: 350, max: 350 }]);
});
test('a rank that every copy of a job asks for is needed too, by the lowest of them', () => {
  const row = (a) => ({ faction: 'FactionReputation_Lawful_AdagioHoldings', scope: 'FactionReputation', minStanding: STANDING(a), maxStanding: STANDING(2) });
  const copy = (id, a) => ({ id, requires: { localities: ['Stanton2'], ...(a != null && { reputation: [row(a)] }) } });
  const least = (...copies) => jobsWith(['c-hunt', { standing: row(0), subContracts: copies }]).get('c-hunt').needs[0].min;
  assert.deepEqual([least(copy('a', 2), copy('b', 1)), least(copy('a', 2), copy('b'))], [350, 0]);
});

test('a job says where it is on offer, in the names on the star map', () => {
  const at = (localities, locations, subs = []) => jobsWith(['c-hunt', { requires: { localities, locations: locations?.map((l) => `StarMapObject.${l}`) }, subContracts: subs.map((s, i) => ({ id: `s${i}`, requires: { localities: [s] } })) }]).get('c-hunt').places;
  assert.deepEqual(at(['Stanton1'], null, ['Stanton2']), ['Hurston', 'Crusader']);
  assert.deepEqual(at(['Stanton1', 'Stanton2'], null, ['Stanton3', 'Stanton4']), ['Stanton'], 'every planet is the whole system');
  assert.deepEqual(at(['RegionA', 'RegionC']), ['Pyro I', 'Monox', 'Pyro IV', 'Pyro V']);
  assert.deepEqual(at(['StantonAndNyx', 'Stanton1']), ['Stanton', 'Nyx']);
  assert.deepEqual(at(null, ['Stanton1a', 'RR_P3_LEO', 'Pyro3_Outpost_col_m_frm_indy_001', 'PyroSolarSystem_Odd']), ['Arial', 'Orbituary', 'Bloom'], 'what has no name of its own is named by its planet, what is not known is left out');
  assert.equal(at(undefined), undefined);
});
test('the star system of a job is known however the game writes down the place', () => {
  const systems = (requires, more) => jobsWith(['c-hunt', { requires, ...more }]).get('c-hunt').systems;
  assert.deepEqual(systems({ locations: ['StarMapObject.StantonSolarSystem'] }), ['Stanton']);
  assert.deepEqual(systems({ localities: ['RegionA'], locations: ['StarMapObject.Stanton2'] }), ['Pyro', 'Stanton']);
  assert.deepEqual(systems({ localities: ['StantonAndNyx'], locations: ['StarMapObject.RR_P3_LEO'] }), ['Nyx', 'Pyro', 'Stanton'], 'a station by its own name');
  const older = olderWith([{ id: 'a', recordName: 'MissionBrokerEntry.PU_Bounty', offeredAt: ['StarMapObject.Stanton4'] }, { id: 'b', recordName: 'MissionBrokerEntry.PU_Bounty_Pyro' }], []);
  assert.deepEqual([older.get('a').systems, older.get('b').systems], [['Stanton'], ['Pyro']]);
});
test('of a haul in many versions one stands for all, and an unfinished template is no job', () => {
  const haul = (id, more) => ({ id, recordName: `MissionBrokerEntry.${id}`, titleKey: 'haul_title', requiresSet: 0, reward: 1000, haulingItems: [{ resource: 'Agricium', minScu: 3, maxScu: 8 }], ...more });
  const points = (name) => ({ missionBrokerEntry: name });
  const jobs = olderWith([haul('H_A_SmallGrade'), haul('H_B_SmallGrade'), haul('H_A', { haulingItems: [{ resource: 'Agricium', minScu: 1, maxScu: 0 }] })], [asks('GreaterThanOrEqualTo', 1)],
    [['c-wolf', points('H_A_SmallGrade')], ['c-old', points('H_B_SmallGrade')]]);
  assert.deepEqual([jobs.get('c-old').copyOf, jobs.get('c-wolf').copyOf], [undefined, 'c-old']);
  assert.deepEqual(jobs.get('c-trade').before, [{ any: ['c-old'], count: 1, points: false }], 'whoever waits for one of them waits for the one that is listed');
  assert.deepEqual(['H_A', 'H_A_SmallGrade', 'm-guard'].map((id) => !!jobs.get(id)?.template), [true, false, false]);
});
test('boards stand only on Nyx I, so their jobs are in Nyx even where the files do not say so', () => {
  const systems = (hideInMobiGlas) => jobsWith(['c-hunt', { debugName: 'CB_URW_G_Adagio', generator: 'Adagio_CareerBoard', template: null, titleKey: null, availability: { hideInMobiGlas } }]).get('c-hunt').systems;
  assert.deepEqual([systems(true), systems(false)], [['Nyx'], []]);
});
test('a contract that was only made for testing is no job', () => {
  assert.equal(jobsWith(['c-hunt', { handler: 'FoxwellEnforcement_MWTEST' }]).get('c-hunt').template, true);
  assert.equal(jobsWith(['c-hunt', { handler: 'FoxwellEnforcement_Latest' }]).get('c-hunt').template, undefined);
});
test('the older list also holds event jobs, calls for help from players and things that were only tried out', () => {
  const names = ['PU_NTLockdown_FleetDestroy_L4', 'PU_HexPenetrator_Kareah', 'PU_Xenothreat_PAR', 'PU_ShipIncursion_Master', 'PU_Jumptown2_Child_Legal_S1', 'PU_BlockadeRunner_Stanton1', 'PU_ServiceBeacon_CombatAssistance', 'PU_ResourceRush_Prototype', 'PU_HaulCargo_A_TEMPLATE', 'PU_GMCapture', 'PU_SiegeOfOrison', 'PU_Delivery_Local_Stanton1'];
  const jobs = olderWith(names.map((n) => ({ id: n, recordName: `MissionBrokerEntry.${n}` })), []);
  assert.deepEqual(names.filter((n) => jobs.get(n).event), names.slice(0, 6));
  assert.deepEqual(names.filter((n) => jobs.get(n).template), names.slice(6, 11), 'nobody is offered those by a company');
});
test('a guild board says whether every hub has the job or only some', () => {
  const reach = (debugName, more) => jobsWith(['c-new', { debugName, ...more }]).get('c-new').reach;
  assert.deepEqual([reach('CB_URW_G_Adagio_Cooler'), reach('CB_URW_R_Adagio_Cooler'), reach('CB_URW_L_Adagio_Cooler'), reach('CB_MG_S_Hockrow'), reach('CB_URW_G_X', { generator: 'Adagio_Salvage' })], ['all', 'some', 'some', undefined, undefined]);
});
test('once only jobs the game gives no second try for say so', () => {
  const trial = (canReacceptAfterAbandoning, canReacceptAfterFailing, onceOnly = true) => jobsWith(['c-hunt', { availability: { onceOnly, canReacceptAfterAbandoning, canReacceptAfterFailing } }]).get('c-hunt').oneTry;
  assert.deepEqual([trial(false, false), trial(true, false), trial(true, true), trial(false, false, false)], [true, undefined, undefined, undefined]);
});

test('rank ladders are complete, not only the ranks that jobs mention', () => {
  assert.deepEqual(after.ladders.Security, [{ name: 'Applicant', min: 0 }, { name: 'Trainee', min: 1 }, { name: 'Guard', min: 5000 }]);
  assert.deepEqual(after.ladders.BountyHunter, [{ name: 'Not Eligible', min: -1000, back: '4 hours' }, { name: 'Applicant', min: 0 }, { name: 'Junior Guild Member', min: 1050 }]); // named by words, not numbers. What is below zero climbs back at the speed the file gives
  assert.deepEqual(after.ladders.Guild, [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 650 }]); // ranks without a name are not in use yet
});

test('jobs know what has to be done first, and a count that no known job adds to is still said', () => {
  assert.deepEqual(after.jobs.get('c-new').before, [{ any: ['c-old'], count: 1, points: false }, { any: [], count: 500, points: false }]);
  assert.deepEqual(after.jobs.get('c-trade').before, [{ any: ['c-wolf'], count: 1, points: false }]);
  assert.deepEqual(after.jobs.get('c-old').before, []);
});
/** The jobs of a build with some contracts changed. */
const jobsWith = (...changes) => { const files = dump(true); for (const [id, more] of changes) Object.assign(files.contracts.contracts.find((c) => c.id === id), more); return readBuild(files).jobs; };
const tags = (...completionTags) => ({ results: { completionTags } });
const needing = (...completedTags) => ({ requires: { completedTags } });
test('many runs of a job are a count, jobs that add different amounts are points', () => {
  const runs = jobsWith(['c-old', tags({ tag: 't', count: 1 })], ['c-hunt', needing({ required: ['t'], requiredCount: 5 })]);
  assert.deepEqual(runs.get('c-hunt').before, [{ any: ['c-old'], count: 5, points: false }]);
  const points = jobsWith(['c-old', tags({ tag: 't', count: 150 })], ['c-wolf', tags({ tag: 't', count: 225 })], ['c-hunt', needing({ required: ['t'], requiredCount: 500 })]);
  assert.deepEqual(points.get('c-hunt').before, [{ any: ['c-old', 'c-wolf'], count: 500, points: true }]);
});
test('the same condition is said once, and no job waits for itself', () => {
  const jobs = jobsWith(['c-old', tags({ tag: 't', count: 1 })], ['c-hunt', { ...needing({ required: ['t'], requiredCount: 1 }, { required: ['t'], requiredCount: 1 }, { required: ['own'], requiredCount: 1 }), ...tags({ tag: 'own', count: 1 }) }]);
  assert.deepEqual(jobs.get('c-hunt').before, [{ any: ['c-old'], count: 1, points: false }]);
});
test('a list of several jobs in one condition means all of them', () => {
  const jobs = jobsWith(['c-old', tags({ tag: 'a', count: 1 })], ['c-wolf', tags({ tag: 'b', count: 1 })], ['c-hunt', needing({ required: ['a', 'b'], requiredCount: 1 })]);
  assert.deepEqual(jobs.get('c-hunt').before.map((g) => g.any), [['c-old'], ['c-wolf']]);
});
test('a job that waits for one the game has switched off says which', () => {
  const jobs = jobsWith(['c-off', { ...tags({ tag: 't', count: 1 }), title: 'Job Op' }], ['c-hunt', needing({ required: ['t'], requiredCount: 1 })]);
  assert.deepEqual(jobs.get('c-hunt').before, [{ any: ['c-off'], count: 1, points: false, gone: 'Job Op' }]);
  const both = jobsWith(['c-off', tags({ tag: 't', count: 1 })], ['c-old', tags({ tag: 't', count: 1 })], ['c-hunt', needing({ required: ['t'], requiredCount: 1 })]);
  assert.deepEqual(both.get('c-hunt').before, [{ any: ['c-old'], count: 1, points: false }], 'an open job that does the same is enough');
});
test('what only some copies of a job ask for does not stop anyone, since another copy is open', () => {
  const part = (id, ...completedTags) => ({ id, requires: { localities: ['Stanton2'], ...(completedTags.length && { completedTags }) } });
  const [a, b, c] = ['a', 'b', 'c'].map((t) => ({ required: [t], requiredCount: 1 }));
  const jobs = jobsWith(['c-old', tags({ tag: 'a', count: 1 }, { tag: 'c', count: 1 })], ['c-wolf', tags({ tag: 'b', count: 1 }, { tag: 'c', count: 1 })], ['c-hunt', { ...needing(a, b), subContracts: [part('s1', a), part('s2')] }], ['c-trade', { ...needing(a), subContracts: [part('s3', c)] }], ['c-board', { ...needing(a), subContracts: [part('s4', { excluded: ['b'], excludedCount: 1 })] }]);
  assert.deepEqual(jobs.get('c-hunt').before.map((g) => g.any), [['c-old']]);
  assert.deepEqual(jobs.get('c-trade').before.map((g) => g.any), [['c-old', 'c-wolf']], 'a longer list for the same thing counts in full');
  assert.deepEqual(jobs.get('c-board').before.map((g) => g.any), [['c-old']], 'a copy that names no job of its own asks for the same');
});

test('what every job of one kind asks for goes for all copies, even where these only list something of their own', () => {
  const kind = { generator: 'Foxwell_Pyro', handler: 'Patrol', handlerType: 'H' };
  const [intro, level] = [['intro'], ['level']].map((required) => ({ required, requiredCount: 1 }));
  const copy = { id: 's1', requires: { localities: ['Pyro2'], completedTags: [level] } };
  const jobs = jobsWith(['c-old', tags({ tag: 'intro', count: 1 })], ['c-wolf', tags({ tag: 'level', count: 1 })], ['c-hunt', { ...kind, ...needing(intro), subContracts: [copy] }], ['c-trade', { ...kind, ...needing(intro) }]);
  assert.deepEqual(jobs.get('c-hunt').before.map((g) => g.any), [['c-old']], 'the way in stays a condition');
  const alone = jobsWith(['c-old', tags({ tag: 'intro', count: 1 })], ['c-wolf', tags({ tag: 'level', count: 1 })], ['c-hunt', { ...kind, ...needing(intro), subContracts: [copy] }]);
  assert.deepEqual(alone.get('c-hunt').before, [], 'a kind of its own proves nothing');
});
test('a mark that finishing a job does not hand out opens nothing', () => {
  const jobs = jobsWith(['c-old', tags({ tag: 't', count: 1, outcomes: [] })], ['c-trade', tags({ tag: 't', count: 1, outcomes: [1] })], ['c-wolf', tags({ tag: 't', count: 1 })], ['c-hunt', needing({ required: ['t'], requiredCount: 1 })]);
  assert.deepEqual(jobs.get('c-hunt').before, [{ any: ['c-wolf'], count: 1, points: false }]);
});
test('the older list names what comes first itself', () => {
  const chain = (...requires) => ({ chain: { requires: requires.map((r) => `MissionBrokerEntry.${r}`) } });
  const jobs = olderWith([{ id: 'm-first', recordName: 'MissionBrokerEntry.First' }, { id: 'm-off', recordName: 'MissionBrokerEntry.Off', title: 'Old permit', notForRelease: true }, { id: 'm-next', recordName: 'MissionBrokerEntry.Next', ...chain('First', 'Off', 'Next', 'Unheard') }, { id: 'm-free', recordName: 'MissionBrokerEntry.Free' }], []);
  assert.deepEqual(jobs.get('m-next').before, [{ any: ['m-first'], count: 1, points: false, older: true }, { any: ['m-off'], count: 1, points: false, older: true, gone: 'Old permit' }], 'neither itself nor a job nobody has heard of');
  assert.deepEqual(jobs.get('m-free').before, []);
});

test('a job that a finished job takes away says so, and one that takes itself away comes only once', () => {
  assert.deepEqual([after.jobs.get('c-new').ends, after.jobs.get('c-old').ends], [['c-new'], []]);
  const jobs = jobsWith(['c-old', tags({ tag: 't', count: 1 })], ['c-hunt', { ...needing({ excluded: ['t'], excludedCount: 1 }), ...tags({ tag: 'own', count: 1 }) }], ['c-wolf', { ...needing({ excluded: ['w'], excludedCount: 1 }), ...tags({ tag: 'w', count: 1 }) }]);
  assert.deepEqual([jobs.get('c-hunt').ends, jobs.get('c-hunt').onceOnly, jobs.get('c-wolf').ends, jobs.get('c-wolf').onceOnly], [['c-old'], false, ['c-wolf'], true]);
});

test('standing with a rival is no rank you need, but one you must not have', () => {
  const j = after.jobs.get('c-new');
  assert.deepEqual(j.needs.map((n) => n.faction), ['Adagio Holdings', 'United Resource Workers']);
  assert.deepEqual(j.rivals, [{ faction: 'Head Hunters', scope: 'FactionReputation', name: 'Applicant', min: 0, max: 750 }]);
  assert.deepEqual(after.jobs.get('c-old').rivals, []);
  const open = jobsWith(['c-hunt', { requires: { reputation: [{ faction: 'FactionReputation_Lawful_AdagioHoldings', scope: 'Security', exclude: true }] } }]);
  assert.deepEqual(open.get('c-hunt').rivals, [], 'one that names no ranks says nothing that could be checked');
});

test('trades say what to bring and what comes back', () => {
  assert.deepEqual(after.trades.get('c-trade'), {
    uuid: 'c-trade', wants: [{ name: 'Wikelo Favor', uuid: 'u-favor', count: 11, scu: null }, { name: 'Agricium', uuid: null, count: null, scu: 24 }], gives: [{ name: 'M60', uuid: 'u-m60', count: 1 }], wrecks: [], after: [],
  });
});

test('blueprint pools link jobs and blueprints both ways', () => {
  assert.deepEqual(after.pools, { POOL: { blueprints: ['b-zapper', 'b-rifle'], jobs: [['c-new', 50]] } });
});

test('a planet described only by its own file becomes a place, with the ground each rock sits on', () => {
  const p = after.places.find((x) => x.name === 'Nyx I');
  assert.deepEqual([p.system, p.type, p.groups.map((g) => g.kind)], ['Nyx', 'Planet', ['ship', 'plants']]);
  assert.deepEqual(p.groups[0].items.map((i) => [i.name, i.share, i.signature, i.tier, i.ground]), [['Copper (Ore)', null, 2120, 'common', ['arid']], ['Gold (Ore)', null, 1782, 'rare', ['granite']]]);
  assert.deepEqual(p.groups[0].items[1].inside, [{ name: 'Gold (Ore)', min: 5.7, max: 78.3 }, { name: 'Borase (Ore)', min: 2, max: 5 }]);
  assert.deepEqual(p.groups[1].items.map((i) => i.name), ['Gatala Fungi']);
});

test('the weight of armor is light, medium or heavy, and nothing else counts as one', () => {
  const weights = (weight) => { const files = dump(true); files.armor.armor[0].weight = weight; return readBuild(files).gear.get('u-legs').stats.find((s) => s.label === 'Weight')?.value; };
  assert.deepEqual(['Heavy', 'LightArmor', 'Personal', 'Helmet', undefined].map(weights), ['Heavy', 'Light', undefined, undefined, undefined]);
});
test('gear stats of a new gun or armor piece read like the wiki ones', () => {
  assert.deepEqual(after.gear.get('u-rifle').stats.map((s) => `${s.label}: ${s.value}`), ['Type: Energy', 'DPS: 154', 'Damage per shot: 16.5', 'Rate of fire: 560 rpm', 'Magazine: 55']);
  assert.deepEqual(after.gear.get('u-legs').stats.map((s) => `${s.label}: ${s.value}`), ['Weight: Light', 'Damage taken: 20% less', 'Temperature: -31 to 61 °C', 'Radiation: 26,000 REM']);
});
