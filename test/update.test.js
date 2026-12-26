'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dump, labels } = require('./dump.cjs');
const { LAYOUT, pickBuilds, makeUpdate, applyUpdate, loadUpdate } = require('../src/data/update');

const release = (name, tag, more = {}) => ({ name: `${name} (${tag})`, tag_name: tag, published_at: '2026-12-23T05:00:00Z', draft: false, prerelease: false, ...more });
const RELEASES = [
  release('5.1.0 PTU', '5.1.1.1', { prerelease: true }), release('5.0.0 HOTFIX', '5.0.205.51942'), release('5.0.0 LIVE', '5.0.205.33738'),
  release('4.10.0 LIVE', '4.10.201.48085'), release('4.10.0 LIVE', '4.10.200.58746'),
];
const WIKI = '4.10.3-LIVE.13165946';

test('the newest live build is laid over the wiki, set against the live build the wiki was made from', () => {
  const got = pickBuilds(RELEASES, WIKI);
  assert.deepEqual([got.after.build, got.after.patch, got.after.channel, got.before.build], ['5.0.205.51942', '5.0.0', 'HOTFIX', '4.10.201.48085']);
});

test('once the wiki has the patch itself one build is both sides: no changes, only the facts the wiki lacks', () => {
  const got = pickBuilds(RELEASES, '5.0.0-LIVE.13459838');
  assert.deepEqual([got.after.build, got.before.build], ['5.0.205.51942', '5.0.205.51942']);
});

test('nothing is laid over a wiki that is ahead, or when there is no build to compare with', () => {
  assert.equal(pickBuilds(RELEASES, '5.1.0-LIVE.1'), null);
  assert.equal(pickBuilds([], WIKI), null);
  assert.equal(pickBuilds([release('5.0.0 LIVE', '5.0.205.33738')], WIKI), null); // no build to compare with
});

const metric = (key, value) => ({ key, label: key, value, better: 'high', unit: '' });
const job = (uuid, more) => ({
  uuid, title: 'Old hull', description: 'Text from the wiki.', debug: null, giver: null, faction: 'Adagio Holdings', type: 'Salvage', systems: ['Stanton'], standing: 'Jr. Contractor', minRep: 800, maxRep: 2200, minutes: null,
  released: true, reputation: [{ faction: 'Adagio Holdings', amount: 100, scope: 'FactionReputation' }], hauling: [], ...more,
});
const wiki = () => ({
  wikiVersion: WIKI,
  wikiComponents: [
    { uuid: 'u-alpha', name: 'Alpha', type: 'Shield', metrics: [metric('hp', 1000), metric('regen', 19), metric('delay', 6.05)] },
    { uuid: 'u-zapper', name: 'Zapper', type: 'WeaponGun', metrics: [metric('dps', 218.7), metric('range', 99)] },
    { uuid: 'u-missile', name: 'Boomer', type: 'Missile', metrics: [metric('damage', 650)] }, { uuid: 'u-other', name: 'Other', type: 'EMP', metrics: [] },
  ],
  wikiVehicles: [{ uuid: 'u-old', name: '300i', slug: 'orig-300i', cargo: 8, shield: 2000, scm: 240, health: 800 }],
  wikiBlueprints: [{ uuid: 'b-zapper', outputUuid: 'u-zapper', name: 'Zapper', seconds: 540, time: '9 minutes', isDefault: false, missionCount: 0, type: 'Weapon Gun', ingredients: [{ name: 'Agricium', uuid: null, scu: 0.36, count: null }, { name: 'Hadanite', uuid: 'u-hadanite', scu: null, count: 7 }] }],
  wikiMissions: [
    job('c-old'), job('c-gone'), job('c-wolf', { title: 'Wolf', faction: 'Wikelo Emporium', standing: null, minRep: null, maxRep: null, reputation: [{ faction: 'Wikelo Emporium', amount: 100, scope: 'Wikelo' }] }),
    job('m-guard', { title: 'Guard duty', faction: 'Crusader Security', standing: 'Trainee', minRep: 1, maxRep: null, reputation: [{ faction: 'Crusader Security', amount: 10, scope: 'Security' }] }),
  ],
  wikiFactions: [{ uuid: 'f0', name: 'Crusader Security', scope: 'Security', ranks: [] }, { uuid: 'f1', name: 'Adagio Holdings', scope: 'FactionReputation', ranks: [{ name: 'Neutral', min: 0 }, { name: 'Jr. Contractor', min: 800 }, { name: 'Contractor', min: 2200 }] }],
  wikiJobs: { 'c-wolf': { uuid: 'c-wolf', wants: [{ name: 'Wikelo Favor', uuid: 'u-favor', count: 5, scu: null }], gives: [{ name: 'Origin 300i', uuid: 'u-old', count: 1 }], wrecks: [], after: ['First trade'] } },
  wikiPlaces: [{ uuid: 'p1', name: 'Aberdeen', system: 'Stanton', groups: [] }],
});
const info = { fits: WIKI, build: '5.0.205.51942', patch: '5.0.0', channel: 'HOTFIX', date: '2026-12-23', base: '4.10.201.48085', newer: true };
const make = (raw = wiki(), text = labels) => makeUpdate({ before: dump(), after: dump(true), raw, labels: text, info });
const applied = (raw = wiki()) => applyUpdate(raw, make(raw));
const by = (list, uuid) => list.find((x) => x.uuid === uuid);

test('ship part numbers move to the new patch, and what did not change stays', () => {
  const raw = applied();
  assert.deepEqual(by(raw.wikiComponents, 'u-alpha').metrics.map((m) => m.value), [1500, 19, 6.05]);
  assert.equal(by(raw.wikiComponents, 'u-missile').metrics[0].value, 1592.5);
  assert.equal(by(raw.wikiComponents, 'u-other').metrics.length, 0);
});

test('a number the dump measures in another way than the wiki is left alone and named', () => {
  const update = make();
  const zapper = by(applyUpdate(wiki(), update).wikiComponents, 'u-zapper');
  assert.deepEqual(zapper.metrics.map((m) => m.value), [535.9, 99]);
  assert.deepEqual(update.skipped, ['WeaponGun.range']);
});

test('ships get the new shield strength and armor; other numbers of the wiki stay', () => {
  const s = by(applied().wikiVehicles, 'u-old');
  assert.deepEqual([s.shield, s.armor, s.cargo, s.scm, s.isNew], [3000, 950, 8, 240, undefined]);
});

test('new ships are added once, marked as new', () => {
  const raw = applied();
  assert.deepEqual(raw.wikiVehicles.filter((v) => v.isNew).map((v) => v.name).sort(), ['M60', 'Pelican']);
});

test('ranks need the new amounts, for factions and for jobs', () => {
  const raw = applied();
  assert.deepEqual(raw.wikiFactions[1].ranks, [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 350 }, { name: 'Contractor', min: 750 }]);
  const j = by(raw.wikiMissions, 'c-old');
  assert.deepEqual([j.standing, j.minRep, j.maxRep, j.description], ['Jr. Contractor', 350, 750, 'Text from the wiki.']);
  assert.deepEqual(j.needs[0], { faction: 'Adagio Holdings', scope: 'FactionReputation', name: 'Jr. Contractor', min: 350, max: 750 });
  assert.equal(by(raw.wikiMissions, 'm-guard').needs[0].min, 1);
  assert.deepEqual(raw.ladders.Guild.map((r) => r.min), [0, 650]);
});

test('jobs taken out of the game are no longer offered, nor those the game has switched off in groups', () => {
  const raw = applied({ ...wiki(), wikiMissions: [...wiki().wikiMissions, job('c-off')] });
  assert.deepEqual([by(raw.wikiMissions, 'c-gone').released, by(raw.wikiMissions, 'c-gone').off], [false, true]);
  assert.equal(by(raw.wikiMissions, 'c-off').off, true);
  assert.equal(by(raw.wikiMissions, 'c-old').released, true);
});

test('new jobs arrive with their briefing; places the game fills in keep their marks', () => {
  const j = by(applied().wikiMissions, 'c-new');
  assert.equal(j.isNew, true);
  assert.equal(j.description, 'Collect a <EM4>[Item1]</EM4> from <EM4>[Location|Address]</EM4>.');
  assert.equal(by(applied().wikiMissions, 'c-hidden'), undefined);
});

test('every job says what has to be done before it, new or not', () => {
  const first = { any: ['c-old'], count: 1, points: false };
  assert.deepEqual(by(applied().wikiMissions, 'c-new').before[0], first);
  const files = dump(true);
  files.contracts.contracts.find((c) => c.id === 'c-hunt').requires = { completedTags: [{ required: ['t-intro'], requiredCount: 1 }, { excluded: ['t-new'], excludedCount: 1 }], crimeStat: { min: 0, max: 2 }, reputation: [{ faction: 'FactionReputation_Unlawful_HeadHunters', scope: 'FactionReputation', exclude: true, minStanding: 'SReputationStandingParams.ReputationStanding_FactionRep_Rank0' }] };
  const raw = { ...wiki(), wikiMissions: [job('c-hunt', { hasPrerequisites: false }), job('c-old', { hasPrerequisites: true })] };
  const jobs = applyUpdate(raw, makeUpdate({ before: dump(), after: files, raw, labels, info })).wikiMissions;
  const hunt = by(jobs, 'c-hunt');
  assert.deepEqual([hunt.before, hunt.ends, hunt.crimeMax, hunt.hasPrerequisites], [[first], ['c-new'], 2, true]);
  assert.deepEqual(hunt.rivals.map((r) => [r.faction, r.min]), [['Head Hunters', 0]]);
  assert.deepEqual([by(jobs, 'c-old').before, by(jobs, 'c-old').hasPrerequisites], [[], false], 'the game itself knows better than the wiki that nothing comes first');
});
test('a job that takes itself away comes only once, whatever the wiki says', () => {
  const files = dump(true);
  Object.assign(files.contracts.contracts.find((c) => c.id === 'c-old'), { requires: { completedTags: [{ excluded: ['t-intro'], excludedCount: 1 }] } });
  const same = structuredClone(files);
  const raw = { ...wiki(), wikiMissions: [job('c-old', { onceOnly: false })] };
  assert.equal(by(applyUpdate(raw, makeUpdate({ before: same, after: files, raw, labels, info })).wikiMissions, 'c-old').onceOnly, true);
});
test('a job from the older list keeps what the wiki says, since the files do not tell what comes first', () => {
  const raw = applied({ ...wiki(), wikiMissions: [job('m-guard', { hasPrerequisites: true })] });
  assert.deepEqual([by(raw.wikiMissions, 'm-guard').before, by(raw.wikiMissions, 'm-guard').hasPrerequisites], [undefined, true]);
});
test('a job from the older list learns what comes first when its own list names it', () => {
  const files = dump(true);
  files.missions.missions.push({ id: 'm-next', recordName: 'MissionBrokerEntry.Next', chain: { requires: [files.missions.missions.find((m) => m.id === 'm-guard').recordName] } });
  const raw = { ...wiki(), wikiMissions: [job('m-guard'), job('m-next', { hasPrerequisites: true })] };
  const jobs = applyUpdate(raw, makeUpdate({ before: files, after: files, raw, labels, info })).wikiMissions;
  assert.deepEqual([by(jobs, 'm-next').before.map((g) => g.any), by(jobs, 'm-next').hasPrerequisites, by(jobs, 'm-guard').before], [[['m-guard']], true, undefined]);
});
test('a job from the older list says so, and whether it belongs to an event', () => {
  const files = dump(true);
  files.missions.missions.push({ id: 'm-event', recordName: 'MissionBrokerEntry.PU_NTLockdown_A' }, { id: 'm-beacon', recordName: 'MissionBrokerEntry.PU_ServiceBeacon_A' });
  const raw = { ...wiki(), wikiMissions: ['m-guard', 'm-event', 'm-beacon', 'c-old'].map((id) => job(id)) };
  const jobs = applyUpdate(raw, makeUpdate({ before: files, after: files, raw, labels, info })).wikiMissions;
  assert.deepEqual(['m-guard', 'm-event', 'c-old'].map((id) => [by(jobs, id).older, by(jobs, id).event]), [[true, undefined], [true, true], [undefined, undefined]]);
  assert.equal(by(jobs, 'm-beacon'), undefined);
});
test('the game files say where a job is on offer, how long it stays away, whom it lets in and whether it can be shared', () => {
  const files = dump(true);
  Object.assign(files.contracts.contracts.find((c) => c.id === 'c-hunt'), { availability: { hasPersonalCooldown: true, personalCooldownTime: 45, onceOnly: true, canReacceptAfterAbandoning: false, canReacceptAfterFailing: false }, requires: { localities: ['Stanton1'], crimeStat: { min: 0, max: 2 } } });
  Object.assign(files.contracts.contracts.find((c) => c.id === 'c-old'), { canBeShared: undefined });
  const raw = { ...wiki(), wikiMissions: [job('c-hunt', { shareable: false, cooldown: '45 seconds' }), job('c-old', { shareable: false, cooldown: '1 seconds' }), job('m-guard')] };
  const jobs = applyUpdate(raw, makeUpdate({ before: files, after: files, raw, labels, info })).wikiMissions;
  const hunt = by(jobs, 'c-hunt');
  assert.deepEqual([hunt.cooldown, hunt.places, hunt.crimeMax, hunt.shareable, hunt.oneTry], ['45 minutes', ['Hurston'], 2, true, true]);
  assert.deepEqual([by(jobs, 'c-old').cooldown, by(jobs, 'c-old').shareable], [null, null], 'what the files leave open stays open, whatever the wiki makes of it');
  assert.equal(by(jobs, 'm-guard').crimeMax, 2);
});
test('an old haul learns its rank, its load and how many versions of it there are', () => {
  const files = dump(true);
  const haul = (n, reward) => ({ id: `h-${n}`, recordName: `MissionBrokerEntry.Haul_${n}_SmallGrade`, titleKey: 'haul', requiresSet: 0, reward, wantedLevel: { min: 0, max: 2 }, haulingItems: [{ resource: 'Agricium', minScu: 3, maxScu: 8 }] });
  files.missions.missions.push(haul(1, 40000), haul(2, 60000));
  for (const [id, n] of [['c-old', 1], ['c-wolf', 2]]) Object.assign(files.contracts.contracts.find((c) => c.id === id), { missionBrokerEntry: `Haul_${n}_SmallGrade`, standing: undefined });
  const raw = { ...wiki(), wikiMissions: [job('c-old', { rewardMin: 40000, hauling: [{ name: 'Agricium', min_amount: null, max_amount: null }] })] };
  const j = by(applyUpdate(raw, makeUpdate({ before: files, after: files, raw, labels, info })).wikiMissions, 'c-old');
  assert.deepEqual([j.needs, j.standing, j.crimeMax], [[{ faction: 'Crusader Security', scope: 'Security', name: 'Trainee', min: 1, max: null }], 'Trainee', 2]);
  assert.deepEqual(j.hauling, [], 'the wiki shows the goods of one version only');
  assert.deepEqual(j.versions, { count: 2, pay: 60000, payMin: 40000, payMax: 60000, scuMin: 3, scuMax: 8 });
});
test('a haul with many versions is listed once, and templates not at all', () => {
  const files = dump(true);
  const haul = (n, more) => ({ id: `h-${n}`, recordName: `MissionBrokerEntry.Haul_${n}_SmallGrade`, titleKey: 'haul', reward: 40000, haulingItems: [{ resource: 'Agricium', minScu: 3, maxScu: 8 }], ...more });
  files.missions.missions.push(haul(1), haul(2), haul(3, { haulingItems: [{ resource: 'Agricium', minScu: 1, maxScu: 0 }] }));
  for (const [id, n] of [['c-old', 1], ['c-hunt', 2]]) Object.assign(files.contracts.contracts.find((c) => c.id === id), { missionBrokerEntry: `Haul_${n}_SmallGrade` });
  const raw = { ...wiki(), wikiMissions: ['c-old', 'c-hunt', 'h-3', 'm-guard'].map((id) => job(id)) };
  const jobs = applyUpdate(raw, makeUpdate({ before: files, after: files, raw, labels, info })).wikiMissions;
  assert.deepEqual(['c-old', 'c-hunt', 'h-3', 'm-guard'].filter((id) => by(jobs, id)), ['c-hunt', 'm-guard']);
});
test('a job the wiki leaves out is added, but only what the patch brought counts as new', () => {
  const files = dump(true);
  const raw = { ...wiki(), wikiMissions: [job('c-old')] };
  files.contracts.contracts.find((c) => c.id === 'c-wolf').title = 'Arrive, you will';
  files.contracts.contracts.find((c) => c.id === 'c-hunt').title = undefined;
  const jobs = applyUpdate(raw, makeUpdate({ before: dump(), after: files, raw, labels, info })).wikiMissions;
  assert.deepEqual(['c-wolf', 'c-new'].map((id) => [by(jobs, id).title, by(jobs, id).isNew]), [['Arrive, you will', undefined], ['Used Power Plant Order', true]]);
  assert.equal(by(jobs, 'c-hunt'), undefined, 'without a title there is nothing to call it by');
});
test('a job whose star system the wiki leaves open learns it from the files', () => {
  const files = dump(true);
  files.contracts.contracts.find((c) => c.id === 'c-old').requires = { locations: ['StarMapObject.StantonSolarSystem'] };
  const systems = (list) => { const raw = { ...wiki(), wikiMissions: [job('c-old', { systems: list })] }; return by(applyUpdate(raw, makeUpdate({ before: files, after: files, raw, labels, info })).wikiMissions, 'c-old').systems; };
  assert.deepEqual([systems([]), systems(['Nyx'])], [['Stanton'], ['Nyx']]);
});
test('where a job is taken is known for old jobs too', () => {
  const files = dump(true);
  Object.assign(files.contracts.contracts.find((c) => c.id === 'c-old'), { generator: 'Adagio_CareerBoard', availability: { hideInMobiGlas: true } });
  const raw = wiki();
  assert.equal(by(applyUpdate(raw, makeUpdate({ before: dump(), after: files, raw, labels, info })).wikiMissions, 'c-old').board, 'guild');
});

test('factions the wiki has no page for are described by the game itself', () => {
  const raw = applied({ ...wiki(), wikiFactions: [] });
  const adagio = raw.wikiFactions.find((f) => f.name === 'Adagio Holdings');
  assert.deepEqual([adagio.hq, adagio.focus, adagio.lawful], ['Keene', 'Salvaging', true]);
  assert.equal(raw.wikiFactions.find((f) => f.name === 'United Resource Workers').area, null); // "TBD" says nothing
});

test('jobs learn how hard the game rates them', () => {
  assert.deepEqual(by(applied({ ...wiki(), wikiMissions: [job('c-hunt', { faction: 'Bounty Hunters Guild' })] }).wikiMissions, 'c-hunt').hard, { skill: 4, focus: 7, risk: 5, know: 3 });
});

test('jobs whose pay the game works out by itself learn what that comes to, listed pay stays', () => {
  const raw = applied({ ...wiki(), wikiMissions: [job('c-hunt', { faction: 'Bounty Hunters Guild' }), job('c-old')] });
  assert.equal(by(raw.wikiMissions, 'c-hunt').payAbout, 86750); // general, 4 7 5 3, 15 minutes
  assert.equal(by(raw.wikiMissions, 'c-old').payAbout, undefined, 'without a rating there is nothing to work it out from');
  assert.equal(by(raw.wikiMissions, 'c-new').payAbout, 57250); // logistics, 2 2 1 3, 20 minutes: a new job has it too
  assert.deepEqual(['c-hunt', 'c-new'].map((id) => !!by(raw.wikiMissions, id).payRough), [false, true], 'few payments are known for the kind that hauling belongs to');
});

test('a special edition gets what is not listed for it from the ship it is made of', () => {
  const files = dump(true);
  const m60 = files.ships.vehicles.find((v) => v.id === 'u-m60');
  files.ships.vehicles.push({ ...m60, id: 'u-special', recordName: 'EntityClassDefinition.ORIG_300i_Collector', displayName: 'Origin 300i Wikelo War Special', totals: { quantumFuel: 1 } });
  const raw = wiki();
  raw.wikiVehicles[0].claim = { minutes: 5, fastMinutes: 1, fastCost: 100 };
  const s = by(makeUpdate({ before: dump(), after: files, raw, labels, info }).newShips, 'u-special');
  assert.deepEqual([s.cargo, s.claim.minutes], [8, 5]);
});

test('a special edition finds its plain ship even when the wiki writes the maker in front', () => {
  const files = dump(true);
  files.ships.vehicles.push({ ...files.ships.vehicles.find((v) => v.id === 'u-m60'), id: 'u-star', recordName: 'EntityClassDefinition.MISC_Starlite_Collector', displayName: 'MISC Starlite Wikelo Work Special', manufacturerCode: 'MISC', totals: {} });
  const raw = wiki();
  raw.wikiVehicles.push({ uuid: 'u-lite', name: 'MISC Starlite', slug: 'misc-starlite', cargo: 24, crew: 3 });
  assert.deepEqual([by(makeUpdate({ before: dump(), after: files, raw, labels, info }).newShips, 'u-star')].map((s) => [s.name, s.cargo, s.crew]), [['Starlite Wikelo Work Special', 24, 3]]);
});

test('a hold the game files give no size for is unknown, not empty, unless the patch notes say it', () => {
  const files = dump(true);
  for (const v of files.ships.vehicles) if (/m60|PELICAN/.test(v.displayName) || v.id === 'u-m60') v.totals = { quantumFuel: 1 };
  const { newShips } = makeUpdate({ before: dump(), after: files, raw: wiki(), labels, info });
  assert.deepEqual([by(newShips, 'u-m60').cargo, by(newShips, 'u-pelican').cargo], [null, 2]);
});

test('things the shop list only knows by name learn what they are, who makes them and whether they are new', () => {
  const raw = { ...wiki(), cstoneIndex: [{ id: 'u-rifle', name: 'Model-K2 Rifle', Sold: 0 }, { id: 'u-zapper', name: 'Zapper', Sold: 1 }, { id: 'u-unknown', name: 'Mystery', Sold: 0 }], uexItemPrices: [{ item_uuid: 'u-legs' }] };
  const { things } = make(raw);
  assert.deepEqual(things['u-rifle'], { type: 'Personal weapon', maker: 'ASD', isNew: true });
  assert.deepEqual(things['u-legs'], { type: 'Leg armor', isNew: true });
  assert.deepEqual(things['u-zapper'], { type: 'Ship gun' });
  assert.equal(things['u-unknown'], undefined);
  assert.equal(things['u-favor'], undefined, 'nothing nobody lists');
  assert.deepEqual(make({ ...wiki(), cstoneIndex: [{ id: 'u-m60', name: 'Origin M60', Sold: 0 }] }).things['u-m60'], { type: 'Ship', maker: 'Origin Jumpworks', isNew: true });
});

test('without the text source new jobs still arrive, only without a briefing', () => {
  const raw = applyUpdate(wiki(), make(wiki(), null));
  assert.deepEqual([by(raw.wikiMissions, 'c-new').title, by(raw.wikiMissions, 'c-new').description], ['Used Power Plant Order', null]);
});

test('Wikelo trades: changed ones ask for the new amount, new ones are added', () => {
  const raw = applied();
  assert.equal(raw.wikiJobs['c-wolf'].wants[0].count, 9);
  assert.deepEqual(raw.wikiJobs['c-wolf'].after, ['First trade']);
  assert.equal(raw.wikiJobs['c-trade'].gives[0].name, 'M60');
  assert.deepEqual([raw.wikiJobs['c-wolf'].changed, raw.wikiJobs['c-trade'].changed], [true, undefined]);
  assert.equal(by(raw.wikiMissions, 'c-trade').faction, 'Wikelo Emporium');
});

test('blueprints: changed recipes, new ones, and which jobs hand them out', () => {
  const update = make();
  const raw = applyUpdate(wiki(), update);
  assert.equal(by(raw.wikiBlueprints, 'b-zapper').ingredients[0].scu, 0.4);
  assert.equal(by(raw.wikiBlueprints, 'b-zapper').missionCount, 1);
  assert.equal(by(raw.wikiBlueprints, 'b-rifle').isNew, true);
  assert.equal(update.details.blueprints['b-rifle'].parts[0].name, 'Barrel');
  assert.ok(update.details.blueprints['b-zapper'], 'a changed recipe is described by the dump, not by the older page');
  assert.deepEqual(update.pools.POOL.jobs, [['c-new', 50]]);
});

test('new places, ship slots and gear stats come along', () => {
  const update = make();
  assert.ok(applyUpdate(wiki(), update).wikiPlaces.some((p) => p.name === 'Nyx I' && p.isNew));
  assert.equal(update.details.ships['u-m60'].slots.length, 5);
  assert.equal(update.details.ships['u-m60'].description, 'A light fighter.');
  assert.equal(update.details.gear['u-rifle'].description, 'Manufacturer: ASD\n\nA fast rifle.');
  assert.equal(update.details.gear['u-rifle'].stats[1].value, '154');
});

test('an update made for another version of the wiki is not used', () => {
  const update = make();
  const raw = { ...wiki(), wikiVersion: '5.0.0-LIVE.1' };
  assert.equal(applyUpdate(raw, update), raw);
  assert.equal(applyUpdate(raw, null), raw);
  assert.equal(applyUpdate(raw, { build: null, fits: '5.0.0-LIVE.1' }), raw);
});

test('loading asks for both builds once, then keeps what it has until a newer build comes out', async () => {
  const saved = new Map(Object.entries(wiki()).map(([k, v]) => [k, { data: v }]));
  const store = { read: (name) => saved.get(name) ?? null };
  const asked = [];
  const getJson = async (url) => {
    asked.push(url);
    if (url.includes('/releases')) return RELEASES;
    if (url.includes('labels')) return labels;
    const file = /game-([\w-]+)\.json$/.exec(url)[1];
    return dump(url.includes('5.0.205.51942'))[file];
  };
  const first = await loadUpdate(store, getJson);
  assert.equal(first.patch, '5.0.0');
  assert.deepEqual([first.newJobs.length, first.newJobs.filter((j) => j.isNew).length], [4, 3], 'one of them only the wiki left out');
  assert.equal(asked.length, 1 + 12 * 2 + 1);
  saved.set('gameUpdate', { data: first });
  asked.length = 0;
  assert.equal(await loadUpdate(store, getJson), first);
  assert.equal(asked.length, 1);
});

test('when both sides are one build it is fetched once', async () => {
  const store = { read: (name) => ({ data: name === 'wikiVersion' ? '5.0.0-LIVE.1' : wiki()[name] }) };
  const asked = [];
  const getJson = async (url) => { asked.push(url); return url.includes('/releases') ? RELEASES : url.includes('labels') ? labels : dump(true)[/game-([\w-]+)\.json$/.exec(url)[1]]; };
  const got = await loadUpdate(store, getJson);
  assert.equal(asked.length, 1 + 12 + 1);
  assert.deepEqual([got.newer, got.newJobs.length, got.newJobs.some((j) => j.isNew), got.newBlueprints.some((b) => b.isNew)], [false, 4, false, false], 'jobs the wiki leaves out are added, but they are not new');
});

test('no text source is no reason to fail, no build list is', async () => {
  const store = { read: (name) => ({ data: wiki()[name] }) };
  const answer = (no) => async (url) => { if (url.includes(no)) throw new Error('down'); return url.includes('/releases') ? RELEASES : url.includes('labels') ? labels : dump(url.includes('5.0.205'))[/game-([\w-]+)\.json$/.exec(url)[1]]; };
  assert.equal((await loadUpdate(store, answer('labels'))).patch, '5.0.0');
  await assert.rejects(loadUpdate(store, answer('/releases')), /down/);
});

test('after a time with nothing newer, the next patch is still picked up', async () => {
  const answer = async (url) => (url.includes('/releases') ? RELEASES : url.includes('labels') ? labels : dump(url.includes('5.0.205'))[/game-([\w-]+)\.json$/.exec(url)[1]]);
  const nothing = await loadUpdate({ read: (name) => ({ data: wiki()[name] }) }, async () => []);
  assert.deepEqual(nothing, { layout: LAYOUT, build: null, fits: wiki().wikiVersion });
  const store = { read: (name) => ({ data: name === 'gameUpdate' ? nothing : wiki()[name] }) };
  assert.equal((await loadUpdate(store, answer)).patch, '5.0.0');
});

test('an update made before the shop list was in is made again once it is', async () => {
  const answer = async (url) => (url.includes('/releases') ? RELEASES : url.includes('labels') ? labels : dump(url.includes('5.0.205'))[/game-([\w-]+)\.json$/.exec(url)[1]]);
  const world = { ...wiki() };
  delete world.cstoneIndex;
  const store = { read: (name) => (name in world ? { data: world[name] } : null) };
  world.gameUpdate = await loadUpdate(store, answer);
  assert.equal(world.gameUpdate.things['u-rifle'].type, 'Personal weapon', 'blueprints alone already name some things');
  assert.equal(await loadUpdate(store, answer), world.gameUpdate, 'without the shop list there is nothing to add');
  world.cstoneIndex = [{ id: 'u-legs', name: 'Legs', Sold: 0 }];
  world.gameUpdate = await loadUpdate(store, answer);
  assert.equal(world.gameUpdate.things['u-legs'].type, 'Leg armor');
  assert.equal(await loadUpdate(store, answer), world.gameUpdate);
});

test('jobs that belong to an event are told apart from those that are always there', () => {
  const after = dump(true);
  after.contracts.contracts.find((c) => c.id === 'c-old').results.scenarioProgress = [{ scenario: 'cleanair_scenario', points: 225 }];
  after.contracts.contracts.find((c) => c.id === 'c-new').generator = 'Event_Luminalia';
  const raw = wiki();
  const jobs = applyUpdate(raw, makeUpdate({ before: dump(), after, raw, labels, info })).wikiMissions;
  assert.deepEqual(['c-old', 'c-new', 'm-guard'].map((id) => !!by(jobs, id).event), [true, true, false]);
});

test('a job that is missing from the new build counts as switched off only if it was open before', () => {
  const after = dump(true);
  after.contracts.contracts = after.contracts.contracts.filter((c) => c.id !== 'c-gone');
  const off = (released) => {
    const raw = { ...wiki(), wikiMissions: [job('c-gone', { released })] };
    return by(applyUpdate(raw, makeUpdate({ before: dump(), after, raw, labels, info })).wikiMissions, 'c-gone').off;
  };
  assert.deepEqual([off(true), off(false)], [true, undefined]);
});
test('where the wiki has a drive or a speed that the ship does not have, the game files decide', () => {
  const { shipChanges } = require('../src/data/update');
  const build = (o) => ({ ships: new Map([['u', { uuid: 'u', name: 'Razor EX', scm: 230, max: 1385, quantumSpeed: 167389.1, quantumRange: 36.01, ...o }]]) });
  const wiki = (o) => [{ uuid: 'u', name: 'Razor EX', scm: 230, max: 1385, quantumSpeed: 167389, quantumRange: 36, ...o }];
  assert.deepEqual(shipChanges(wiki(), build(), build()).ships, {}, 'the same number, rounded in another way');
  assert.deepEqual(shipChanges(wiki({ quantumSpeed: 239127.3, quantumRange: 122.4, scm: 222 }), build(), build()).ships, { u: { scm: 230, quantumSpeed: 167389.1, quantumRange: 36.01 } });
  assert.deepEqual(shipChanges(wiki({ quantumSpeed: null }), build(), build({ quantumRange: 40 })).ships, { u: { quantumSpeed: 167389.1, quantumRange: 40 } });
});
test('how much one piece holds comes from the game files, for small goods only', () => {
  const files = dump(true);
  files.commodities.items = [{ displayName: 'Hadanite', capacityScu: 0.001 }, { displayName: 'Golden Medmon', capacityScu: 0.00086 }, { displayName: 'Gold', capacityScu: 0.01 }, { displayName: null, capacityScu: 0.001 }, { displayName: 'Oza' }];
  const raw = wiki();
  assert.deepEqual(applyUpdate(raw, makeUpdate({ before: dump(), after: files, raw, labels, info })).pieces, { hadanite: 0.001, 'golden medmon': 0.00086 }, 'metals only have a standard value there');
  assert.deepEqual(applied().pieces, {});
});
