const test = require('node:test');
const assert = require('node:assert/strict');
const { slimFaction, buildTracks, repPlan } = require('../src/data/rep');
const { gainsOf } = require('../src/data/missions');
const STANDING = [{ display_name: 'Hostile', min_reputation: -1 }, { display_name: 'Neutral', min_reputation: 0 }, { display_name: 'Jr. Contractor', min_reputation: 800 }, { display_name: 'Contractor', min_reputation: 2200 }];
const factions = [
  { uuid: 'f', name: 'Foxwell', lawful: true, reputation_ladder: { scope_name: 'FactionReputation', standings: STANDING } },
  { uuid: 'c', name: 'Crusader', lawful: true, reputation_ladder: { scope_name: 'FactionReputation', standings: STANDING } },
  { uuid: 'p', name: '<= PLACEHOLDER =>', reputation_ladder: null },
].map(slimFaction);
let n = 0;
const job = (title, reps, extra = {}) => ({ uuid: `m${n++}`, title, systems: ['Stanton'], released: true, illegal: false, faction: 'Foxwell', standing: null, minRep: null, maxRep: null, minutes: null, cost: null, reputation: reps, ...extra });
const std = (amount, faction = 'Foxwell') => ({ faction, scope: 'FactionReputation', amount });
const sec = (amount) => ({ faction: 'Crusader', scope: 'Security', amount });
const jobs = [
  job('Patrol', [std(100), std(0)], { standing: 'Neutral', minRep: 0, minutes: 10 }),
  job('Patrol', [std(100)], { standing: 'Neutral', minRep: 0, minutes: 10 }),
  job('Big strike', [std(400)], { standing: 'Neutral', minRep: 0, minutes: 60 }),
  job('Elite strike', [std(1000)], { standing: 'Jr. Contractor', minRep: 800 }),
  job('Smuggle', [std(300)], { illegal: true }),
  job('Beginner only', [std(50)], { minRep: 0, standing: 'Neutral', maxRep: 0 }),
  job('Guard A', [sec(500), { faction: 'Crusader', scope: 'Affinity', amount: 9 }], { faction: 'Crusader', standing: 'Applicant', minRep: 0 }),
  job('Guard B', [sec(500)], { faction: 'Crusader', standing: 'Security Trainee', minRep: 1 }),
  job('Guard C', [sec(500)], { faction: 'Crusader', standing: 'Security Trainee', minRep: 1 }),
  job('Odd one', [sec(500)], { faction: 'Crusader', standing: 'Jr. Runner', minRep: 1 }),
  job('Guard D', [sec(900)], { faction: 'Crusader', standing: 'Jr. Security Contractor', minRep: 5000 }),
  job('Guard E', [sec(900)], { faction: 'Crusader', standing: 'Contractor', minRep: 2200 }), // a rank of the general ladder
];
const track = (f, s) => buildTracks(factions, jobs).find((t) => t.faction === f && t.scope === s);

test('points with nobody, or for nothing that has a name, make no company', () => {
  const odd = [{ faction: null, scope: 'NPC_Reliability', amount: 1000 }, { faction: 'Crusader', scope: null, amount: 1000 }].map((r) => job('Cargo Recovery', [r]));
  assert.deepEqual(buildTracks(factions, [...jobs, ...odd]), buildTracks(factions, jobs));
  assert.deepEqual(odd.map(gainsOf), [[], []], 'the page of the job says nothing of them either');
});
test('a published ladder is used as is, without the negative ranks', () => {
  const t = track('Foxwell', 'FactionReputation');
  assert.equal(t.published, true);
  assert.deepEqual(t.ranks, [{ name: 'Neutral', min: 0 }, { name: 'Jr. Contractor', min: 800 }, { name: 'Contractor', min: 2200 }]);
});
test('a track with no published ladder is read from job requirements', () => {
  const t = track('Crusader', 'Security');
  assert.equal(t.published, false);
  assert.deepEqual(t.ranks.map((r) => r.name), ['Applicant', 'Security Trainee', 'Jr. Security Contractor']);
});
test('no track for hidden affinity or placeholder factions', () => {
  const all = buildTracks(factions, jobs);
  assert.ok(!all.some((t) => t.scope === 'Affinity' || /PLACEHOLDER/.test(t.faction)));
});
test('the plan: next rank, how much is missing, runs per job, repeats folded', () => {
  const plan = repPlan(track('Foxwell', 'FactionReputation'), jobs, { rep: 0 });
  assert.equal(plan.rank.name, 'Neutral');
  assert.deepEqual([plan.next.name, plan.need], ['Jr. Contractor', 800]);
  const patrol = plan.jobs.filter((j) => j.title === 'Patrol');
  assert.equal(patrol.length, 1);
  assert.deepEqual([patrol[0].gain, patrol[0].runs, patrol[0].perHour], [100, 8, 600]);
  assert.equal(plan.jobs.find((j) => j.title === 'Smuggle').perHour, null);
  assert.equal(plan.jobs[0].title, 'Big strike');
});
test('jobs you cannot take yet are listed apart with the rank they need', () => {
  const plan = repPlan(track('Foxwell', 'FactionReputation'), jobs, { rep: 0 });
  assert.ok(!plan.jobs.some((j) => j.title === 'Elite strike'));
  assert.deepEqual(plan.locked.map((j) => [j.title, j.needs]), [['Elite strike', 'Jr. Contractor']]);
});
test('jobs you have outgrown and illegal jobs drop out', () => {
  const plan = repPlan(track('Foxwell', 'FactionReputation'), jobs, { rep: 900, legalOnly: true });
  assert.ok(!plan.jobs.some((j) => ['Beginner only', 'Smuggle'].includes(j.title)));
  assert.ok(plan.jobs.some((j) => j.title === 'Elite strike'));
});
test('fastest by the clock when asked', () => {
  assert.equal(repPlan(track('Foxwell', 'FactionReputation'), jobs, { rep: 0, by: 'hour' }).jobs[0].title, 'Patrol');
});
test('at the top rank there is no next rank', () => {
  const plan = repPlan(track('Foxwell', 'FactionReputation'), jobs, { rep: 99999 });
  assert.deepEqual([plan.rank.name, plan.next, plan.need], ['Contractor', null, 0]);
  assert.ok(plan.jobs.every((j) => j.runs === null));
});
test('below zero the way up starts where you are, and the lowest rank comes first', () => {
  const t = track('Foxwell', 'FactionReputation');
  const p = repPlan(t, jobs, { rep: -300 });
  assert.deepEqual([p.rep, p.rank, p.next.name, p.need], [-300, null, 'Neutral', 300]);
  assert.deepEqual([...new Set(p.locked.map((j) => j.needs))].slice(0, 2), ['Neutral', 'Jr. Contractor'], 'they give no work until then');
  assert.deepEqual(t.below, { name: 'Hostile', back: null });
  const healing = buildTracks(factions, jobs, { FactionReputation: [{ name: 'Not Eligible', min: -1000, back: '4 hours' }, { name: 'Applicant', min: 0 }] }).find((x) => x.id === t.id);
  assert.deepEqual([healing.below, healing.ranks.length], [{ name: 'Not Eligible', back: '4 hours' }, 1]);
});
test('junk rep input counts as zero', () => {
  assert.equal(repPlan(track('Foxwell', 'FactionReputation'), jobs, { rep: 'abc' }).rank.name, 'Neutral');
});

// --- 5.0: a job can ask for ranks on two ladders at once, and the game files give every ladder in full ---
const need = (faction, scope, name, min, max = null) => ({ faction, scope, name, min, max });
const LADDERS = {
  FactionReputation: [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 350 }, { name: 'Contractor', min: 750 }],
  Guild: [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 650 }, { name: 'Contractor', min: 1550 }],
};
const guildRep = (amount) => ({ faction: 'United Resource Workers', scope: 'Guild', amount });
const board = [
  job('Power plant order', [std(175), guildRep(150)], { board: 'guild', isNew: true, hard: { skill: 1, focus: 2, risk: 2, know: 3 }, standing: 'Jr. Contractor', minRep: 350, needs: [need('Foxwell', 'FactionReputation', 'Jr. Contractor', 350, 750), need('United Resource Workers', 'Guild', 'Applicant', 0)] }),
  job('Big order', [std(500), guildRep(400)], { standing: 'Applicant', minRep: 0, needs: [need('Foxwell', 'FactionReputation', 'Applicant', 0), need('United Resource Workers', 'Guild', 'Contractor', 1550)] }),
  job('Open to all', [std(10)], { needs: [] }),
];
const plan50 = (id, o) => repPlan(buildTracks(factions, board, LADDERS).find((t) => t.id === id), board, o);

test('the full ladders of the game files win over shorter lists', () => {
  const [t] = buildTracks(factions, board, LADDERS).filter((x) => x.id === 'Foxwell|FactionReputation');
  assert.deepEqual([t.published, t.ranks.map((r) => r.min)], [true, [0, 350, 750]]);
});
test('a guild track says whose contracts raise it', () => {
  const t = buildTracks(factions, board, LADDERS).find((x) => x.scope === 'Guild');
  assert.deepEqual([t.faction, t.label, t.members, t.jobs], ['United Resource Workers', 'Guild rank', ['Foxwell'], 2]);
  assert.equal(buildTracks(factions, board, LADDERS).find((x) => x.scope === 'FactionReputation').members, null);
});
test('each ladder locks only with its own rank and names the other one', () => {
  const faction = plan50('Foxwell|FactionReputation', { rep: 0 });
  assert.deepEqual(faction.locked.map((j) => [j.title, j.needs, j.opensAt]), [['Power plant order', 'Jr. Contractor', 350]]);
  assert.deepEqual(faction.jobs.map((j) => [j.title, j.alsoNeeds]), [['Big order', 'Contractor with United Resource Workers'], ['Open to all', null]]);
  const guild = plan50('United Resource Workers|Guild', { rep: 700 });
  assert.deepEqual(guild.locked.map((j) => [j.title, j.needs]), [['Big order', 'Contractor']]);
  assert.deepEqual(guild.jobs.map((j) => [j.title, j.alsoNeeds]), [['Power plant order', 'Jr. Contractor with Foxwell']]);
});
test('a job stops being offered above its highest rank', () => {
  assert.ok(plan50('Foxwell|FactionReputation', { rep: 750 }).jobs.some((j) => j.title === 'Power plant order'));
  const top = { ...LADDERS, FactionReputation: [...LADDERS.FactionReputation, { name: 'Sr. Contractor', min: 1650 }] };
  assert.ok(!repPlan(buildTracks(factions, board, top)[0], board, { rep: 1650 }).jobs.some((j) => j.title === 'Power plant order'));
});
test('rows say what is new, where the job is taken and how hard it is', () => {
  const j = plan50('Foxwell|FactionReputation', { rep: 400 }).jobs.find((x) => x.title === 'Power plant order');
  assert.deepEqual([j.isNew, j.board, j.hard.know, j.off], [true, 'guild', 3, false]);
});
test('a headquarters is a place, not a blank and not a life story', () => {
  const hq = (headquarters) => buildTracks([slimFaction({ uuid: 'h', name: 'Foxwell', headquarters, reputation_ladder: { scope_name: 'FactionReputation', standings: STANDING } })], jobs).find((t) => t.faction === 'Foxwell').hq;
  assert.equal(hq('Lo, Corel System'), 'Lo, Corel System');
  assert.equal(hq('N/A'), null);
  assert.equal(hq('Investigated by authorities in connection to dozens of assassinations, the identity of this man is unknown.'), null);
});
test('a job that only shows up after others says so in the plan', () => {
  const list = [job('Open one', [std(100)]), job('Later one', [std(100)], { hasPrerequisites: true }), job('Newer one', [std(100)], { before: [['Open one']] })];
  const [track] = buildTracks(factions, list);
  assert.deepEqual(Object.fromEntries(repPlan(track, list).jobs.map((j) => [j.title, j.afterOthers])), { 'Open one': false, 'Later one': true, 'Newer one': true });
});
test('the plan starts with what can be done again and again now', () => {
  const list = [
    job('Shut', [std(500)], { before: [{ any: ['x'], count: 1, points: false }] }), job('Once', [std(400)], { onceOnly: true }), job('Rival', [std(300)], { rivals: [{ faction: 'Y', scope: 'S' }] }),
    job('Unlocked', [std(200)], { before: [{ any: ['x'], count: 1, points: false }] }), job('Plain', [std(100)]), job('Once and enough', [std(900)], { onceOnly: true }),
  ];
  const can = { Shut: 'ask', Once: 'yes', Rival: 'no', Unlocked: 'likely', Plain: 'yes', 'Once and enough': 'yes' };
  const [t] = buildTracks(factions, list);
  const plan = (o) => repPlan(t, list, { rep: 0, look: (m) => ({ can: can[m.title], miss: null }), ...o }).jobs;
  assert.deepEqual(plan().map((j) => [j.title, j.runs]), [['Once and enough', 1], ['Unlocked', 4], ['Plain', 8], ['Once', null], ['Shut', 2], ['Rival', 3]], 'a job that comes once and is not enough has no number of runs');
  assert.deepEqual(plan({ by: 'hour' }).slice(-3).map((j) => j.title), ['Once', 'Shut', 'Rival'], 'in the other order too');
  assert.deepEqual(plan({ rep: 99999 }).map((j) => j.title), ['Once and enough', 'Once', 'Unlocked', 'Plain', 'Shut', 'Rival'], 'at the top there is nothing left to count');
});
test('what a job pays stands beside what it gives', () => {
  const track = { faction: 'F', scope: 'FactionReputation', ranks: [{ name: 'New', min: 0 }, { name: 'Known', min: 1000 }] };
  const job = (uuid, more) => ({ uuid, title: uuid, systems: [], released: true, reputation: [{ faction: 'F', scope: 'FactionReputation', amount: 100 }], ...more });
  const { jobs } = repPlan(track, [job('a', { payAbout: 30000, payRough: true, minutes: 10, cost: 5000 }), job('b', { rewardMin: 8000, minutes: 20 }), job('c', { minutes: 30 }), job('d', { rewardMin: 700, currency: 'MER', minutes: 40 })]);
  assert.deepEqual(jobs.map((j) => [j.uuid, j.pay, j.rough]), [['a', 25000, true], ['b', 8000, false], ['c', null, false], ['d', null, false]]);
});

test('jobs that come only once and do not add up to the next rank: the plan says it falls short', () => {
  const track = { id: 'X|Hauling', faction: 'X', scope: 'Hauling', ranks: [{ name: 'Trainee', min: 0 }, { name: 'Rookie', min: 200 }] };
  const job = (title, amount, more = {}) => ({ uuid: title, title, onceOnly: true, systems: [], reputation: [{ faction: 'X', scope: 'Hauling', amount }], needs: [], ...more });
  const later = job('Later', 100, { onceOnly: false, needs: [{ faction: 'X', scope: 'Hauling', name: 'Rookie', min: 200, max: null }] });
  const done = (title) => (m) => (m.title === title ? { can: 'no', miss: 'already done', checks: [{ kind: 'once', state: 'no' }] } : { can: 'yes', miss: null, checks: [] });
  const short = (jobs, o) => repPlan(track, jobs, o).short;
  assert.equal(short([job('Trial', 100), job('Small trial', 50), later]), true, 'the job that needs the next rank is no way to it');
  assert.equal(short([job('Trial', 150), job('Small trial', 50)]), false);
  assert.equal(short([job('Trial', 150), job('Small trial', 50)], { rep: 150, look: done('Trial') }), false);
  assert.equal(short([job('Trial', 100), job('Small trial', 50)], { rep: 100, look: done('Trial') }), true, 'what is done brings nothing more');
  assert.equal(short([job('Trial', 100), job('Again', 1, { onceOnly: false })]), false, 'one that comes again is always enough');
  assert.deepEqual([short([later]), short([job('Trial', 100)], { rep: 200 })], [false, false], 'without an open job the page says so already, and at the top there is no way to go');
});
test('two amounts a job hands out for the same rank are one gain', () => {
  const list = [job('Double', [std(200), std(50), { faction: 'Headhunters', scope: 'Affinity', amount: 900 }]), job('Single', [std(220)])];
  const [track] = buildTracks(factions, list);
  assert.deepEqual(repPlan(track, list).jobs.map((j) => [j.title, j.gain]), [['Double', 250], ['Single', 220]]);
});

// --- The next rank ---

const { waysUp } = require('../src/data/rep');
const { make, mission, world } = require('./world.cjs');
const RANKS = [{ name: 'Neutral', min: 0 }, { name: 'Member', min: 800 }, { name: 'Elite', min: 2000 }];
const ladder = (name, more) => ({ uuid: name, name, scope: 'FactionReputation', ranks: RANKS, lawful: true, ...more });
const lifts = (faction, amount) => ({ faction, reputation: [{ faction, scope: 'FactionReputation', amount }] });
const from = (faction, min) => ({ needs: [{ faction, scope: 'FactionReputation', name: RANKS.find((r) => r.min === min).name, min, max: 2000 }] });
const work = (uuid, more) => mission(uuid, `Job ${uuid}`, { type: 'Delivery', systems: ['Stanton'], rewardMax: 1000, minutes: 10, ...more });
const idOf = (faction) => `${faction}|FactionReputation`;
function player(jobs, reps, factions = ['Covalex', 'Red Wind', 'Adagio', 'Foxwell'].map((name) => ladder(name))) {
  const { api } = make({ data: { ...world(), wikiFactions: factions, wikiMissions: jobs } }).s;
  for (const [faction, rep] of Object.entries(reps)) api.setRep(idOf(faction), rep);
  return api;
}

test('the way up is the job that takes the fewest runs, and one that is open for sure before one that may be', () => {
  const up = (title, more) => ({ title, can: 'yes', runs: 2, gain: 100, cost: null, onceOnly: false, off: false, older: false, systems: ['Stanton'], minutes: 10, pay: 1000, ...more });
  const jobs = [up('Shut', { can: 'no', runs: 1 }), up('Costs', { cost: 500, runs: 1 }), up('Off', { off: true, runs: 1 }), up('Old', { older: true, runs: 1 }), up('Once, not enough', { onceOnly: true, runs: null, gain: 100 }), up('Three', { runs: 3 }), up('Maybe', { can: 'likely' }), up('Away', { systems: ['Pyro'] }), up('Slow', { minutes: 20 }), up('Poor', { pay: 10 }), up('Good'), up('Once', { onceOnly: true, runs: null, gain: 900 })];
  assert.deepEqual(waysUp({ jobs, need: 150 }, 'Stanton').map((j) => [j.title, j.runs]), [['Once', 1], ['Good', 2], ['Poor', 2], ['Slow', 2], ['Away', 2], ['Maybe', 2], ['Three', 3]]);
  assert.equal(waysUp({ jobs, need: 150 }, 'Pyro')[1].title, 'Away');
});

test('the closest rank is the one that takes the fewest jobs open to you', () => {
  const api = player([work('a', lifts('Covalex', 100)), work('b', lifts('Red Wind', 200)), work('c', { ...lifts('Foxwell', 900), cost: 50 }), work('d', { ...lifts('Adagio', 300), systems: ['Pyro'] })], { Covalex: 650, 'Red Wind': 700, Foxwell: 790 });
  const got = api.nextRanks();
  assert.deepEqual(got.map((r) => [r.faction, r.rep, r.rank.name, r.next.name, r.next.min, r.need, r.runs, r.job?.title ?? null]), [['Red Wind', 700, 'Neutral', 'Member', 800, 100, 1, 'Job b'], ['Covalex', 650, 'Neutral', 'Member', 800, 150, 2, 'Job a'], ['Foxwell', 790, 'Neutral', 'Member', 800, 10, null, null]], 'one without a job for it stands last, however little is missing');
  assert.deepEqual([got[0].id, got[0].label, got[0].ranks.length, got[0].job.uuid, got[0].job.gain], [idOf('Red Wind'), 'Standing', 3, 'b', 200]);
  assert.deepEqual([api.nextRanks({ limit: 1 }).length, api.nextRanks({ limit: 'x' }).length], [1, 3]);
  assert.deepEqual(structuredClone(got), got);
});

test('a ladder nobody knows, one at its top and one of outlaws are no next rank', () => {
  const factions = [ladder('Covalex'), ladder('Red Wind'), ladder('Adagio', { lawful: false }), ladder('Foxwell')];
  const api = player(['Covalex', 'Red Wind', 'Adagio', 'Foxwell'].map((who) => work(who, lifts(who, 100))), { Covalex: 2000, 'Red Wind': -5, Adagio: 100 }, factions);
  assert.deepEqual(api.nextRanks(), []);
  assert.deepEqual(api.nextRanks({ legalOnly: false }).map((r) => r.faction), ['Adagio']);
  api.setRepAll(true);
  assert.deepEqual(api.nextRanks().map((r) => [r.faction, r.rep]), [['Foxwell', 0]], 'once there are no others, they start at nothing');
});

test('a job in three sizes counts once at its ladder', () => {
  const api = player([work('a', lifts('Covalex', 100)), work('a2', { ...lifts('Covalex', 200), title: 'Job a' }), work('b', lifts('Covalex', 100))], { Covalex: 700 });
  assert.equal(api.repTracks().find((x) => x.id === idOf('Covalex')).jobs, 2);
});
test('what a rank opens is counted by checking every job twice', () => {
  const jobs = [
    work('a', lifts('Covalex', 100)), work('b', { ...from('Covalex', 800), rewardMax: 5000 }), work('b2', { ...from('Covalex', 800), title: 'Job b', rewardMax: 9000, cost: 1000 }), work('c', from('Covalex', 2000)), work('d', { ...from('Covalex', 800), illegal: true }),
    work('e', { needs: [...from('Covalex', 800).needs, ...from('Red Wind', 800).needs] }), work('f', { ...from('Covalex', 800), rewardMax: null }), work('g', lifts('Red Wind', 10)),
  ];
  const api = player(jobs, { Covalex: 700 });
  api.setSettings({ budget: 90000 });
  const { count, pay, names } = api.opens(idOf('Covalex'));
  assert.deepEqual([count, pay, names], [2, 9000, ['Job b', 'Job f']], 'the pay of its best version, before what it costs');
  assert.deepEqual(api.nextRanks()[0].opens, { count: 2, pay: 9000, perHour: api.opens(idOf('Covalex')).perHour });
  assert.equal(api.opens(idOf('Covalex'), { legalOnly: false }).count, 3);
  assert.deepEqual(api.opens(idOf('Red Wind')), { count: 0, pay: null, perHour: null, names: [] }, 'nobody told the rank there');
  const before = api.you().open.can;
  api.setRep(idOf('Covalex'), 800);
  assert.equal(api.you().open.can, before + 2, 'and so many are open once the rank is there');
});

test('Home and Progress name the same closest rank', () => {
  const api = player([work('a', lifts('Covalex', 100)), work('b', lifts('Red Wind', 200))], { Covalex: 650, 'Red Wind': 610 });
  const [first] = api.nextRanks();
  const { advice } = api.coach();
  const line = advice.find((x) => x.go.screen === 'reputation');
  assert.deepEqual([first.faction, line.go.params.id, line.text], ['Red Wind', first.id, 'One more job makes you Member with Red Wind']);
});
