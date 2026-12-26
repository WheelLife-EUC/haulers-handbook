const test = require('node:test');
const assert = require('node:assert/strict');
const { createCheck, eventOf } = require('../src/data/eligible');

const RANKS = [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 350 }, { name: 'Contractor', min: 750 }, { name: 'Elite', min: 21150 }];
const track = (faction, scope = 'FactionReputation', label = 'Standing') => ({ id: `${faction}|${scope}`, faction, scope, label, ranks: RANKS });
const tracks = [track('Foxwell'), track('Mercenary Guild', 'Guild', 'Guild rank'), track('Covalex'), track('Covalex', 'Hauling', 'Hauling'), track('Head Hunters'), track('Adagio')];
const need = (faction, min, max = 21150, scope = 'FactionReputation') => ({ faction, scope, name: RANKS.find((r) => r.min === min)?.name ?? null, min, max });
const gives = (faction, amount = 100, scope = 'FactionReputation') => ({ faction, scope, amount });
const job = (uuid, more = {}) => ({ uuid, title: `Job ${uuid}`, faction: 'Foxwell', giver: null, type: 'Security', systems: ['Pyro'], reputation: [], hauling: [], released: true, before: [], hard: null, ...more });
const first = (...any) => ({ any, count: 1, points: false });
/** The check over a small world: the job in question, and others it may lead to. */
const world = (...jobs) => createCheck({ missions: new Map(jobs.map((m) => [m.uuid, m])), tracks });
const NOBODY = { rep: {}, all: false, crime: null, money: null, crew: null, ship: null, did: new Set() };
const me = (more = {}) => ({ ...NOBODY, ...more });
const look = (m, who = {}, ...others) => world(m, ...others).check(m, me(who));
const deciding = (r) => r.checks.filter((c) => !['note', 'mind'].includes(c.state));
const asides = (r) => r.checks.filter((c) => ['note', 'mind'].includes(c.state)).map((c) => `${c.kind} ${c.state}: ${c.text}${c.mine ? ` / ${c.mine}` : ''}`);
const lines = (r) => deciding(r).map((c) => `${c.kind} ${c.state}: ${c.text}${c.mine ? ` / ${c.mine}` : ''}`);

test('a job that asks for nothing is open to everyone', () => {
  const r = look(job('a'));
  assert.equal(r.can, 'yes');
  assert.deepEqual(lines(r), []);
  assert.equal(r.miss, null);
});

test('a rank you have, one you lack, and one nobody told the helper about', () => {
  const m = job('a', { needs: [need('Foxwell', 750)] });
  const rep = (n) => look(m, { rep: { 'Foxwell|FactionReputation': n } });
  assert.deepEqual([rep(750).can, lines(rep(750))], ['yes', ['rank ok: Contractor with Foxwell, 750 points / You have 750']]);
  assert.deepEqual([rep(320).can, lines(rep(320)), rep(320).miss], ['no', ['rank no: Contractor with Foxwell, 750 points / You have 320, so 430 more'], 'Contractor with Foxwell, 430 more points']); // which rank is missing stands before the points: for somebody new those are one number for everything
  const open = look(m);
  assert.deepEqual([open.can, lines(open), open.miss], ['ask', ["rank ask: Contractor with Foxwell, 750 points / Your standing there isn't known yet"], 'your rank not known yet']);
  assert.equal(look(job('b', { needs: [need('Adagio', 750)] })).miss, 'your rank with Adagio not known yet', 'another company than the one that gives the job is named');
  assert.deepEqual(open.checks[0].go, { screen: 'reputation', params: { id: 'Foxwell|FactionReputation' } });
});

test('the check of a rank carries its pieces, and the job the one that is missing first, so that no page has to take a sentence apart', () => {
  const m = job('a', { needs: [need('Foxwell', 750), need('Covalex', 350, 21150, 'Hauling')] });
  const [foxwell, covalex] = [{ id: 'Foxwell|FactionReputation', min: 750, name: 'Contractor', faction: 'Foxwell', label: null, most: null }, { id: 'Covalex|Hauling', min: 350, name: 'Jr. Contractor', faction: 'Covalex', label: 'hauling', most: null }];
  const some = look(m, { rep: { 'Foxwell|FactionReputation': 320, 'Covalex|Hauling': 400 } });
  assert.deepEqual([some.checks.map((c) => c.rank), some.missRank], [[{ ...foxwell, have: 320, more: 430 }, { ...covalex, have: 400, more: 0 }], { ...foxwell, have: 320, more: 430 }]);
  assert.deepEqual([look(m).checks.map((c) => c.rank), look(m, { rep: { 'Foxwell|FactionReputation': 800, 'Covalex|Hauling': 400 } }).missRank], [[foxwell, covalex].map((r) => ({ ...r, have: null, more: null })), null], 'not known is not zero');
  const past = look(job('d', { needs: [need('Foxwell', 0, 0)] }), { rep: { 'Foxwell|FactionReputation': 400 } });
  assert.deepEqual([past.checks[0].text, past.checks[0].state, past.checks[0].rank.most, past.missRank.more], ['No higher than Applicant with Foxwell', 'no', 'Applicant', 0], 'a rank one is past says so');
  assert.deepEqual([look(job('b', { needs: [need('Wildstar Racing', 750)] })).missRank, look(job('c', { off: true, needs: [need('Foxwell', 750)] })).missRank], [null, null], 'a ladder the helper does not have, and a job that something else shuts');
});
test('once you say you have no other standing, what is not written down counts as none', () => {
  const r = look(job('a', { needs: [need('Foxwell', 750)] }), { all: true });
  assert.deepEqual([r.can, r.miss], ['no', 'Contractor with Foxwell, 750 more points']);
});

test('company and guild both have to be right, and other ladders are named', () => {
  const m = job('a', { needs: [need('Foxwell', 350), need('Mercenary Guild', 750, 21150, 'Guild'), need('Covalex', 350, 21150, 'Hauling')] });
  const r = look(m, { rep: { 'Foxwell|FactionReputation': 400, 'Mercenary Guild|Guild': 0, 'Covalex|Hauling': 0 } });
  assert.deepEqual(deciding(r).map((c) => [c.state, c.text]), [['ok', 'Jr. Contractor with Foxwell, 350 points'], ['no', 'Contractor with Mercenary Guild, 750 points'], ['no', 'Jr. Contractor with Covalex in hauling, 350 points']]);
  assert.equal(r.miss, 'Contractor with Mercenary Guild, 750 more points and 1 more thing');
});

test('the lowest rank is what everyone starts with, unless they are hostile to you', () => {
  const m = job('a', { needs: [need('Foxwell', 0)] });
  assert.deepEqual([look(m).can, lines(look(m))], ['yes', []]);
  const enemy = look(m, { rep: { 'Foxwell|FactionReputation': -1 } });
  assert.deepEqual([enemy.can, lines(enemy), enemy.miss], ['no', ['rank no: Applicant with Foxwell / They are hostile to you'], 'Foxwell is hostile to you']);
});

test('a standing below zero that climbs back by itself says so', () => {
  const healing = { ...track('Rookies', 'Courier'), below: { name: 'Not Eligible', back: '4 hours' } };
  const m = job('a', { needs: [need('Rookies', 0, 21150, 'Courier')] });
  const r = createCheck({ missions: new Map([[m.uuid, m]]), tracks: [healing] }).check(m, me({ rep: { 'Rookies|Courier': -1000 } }));
  assert.deepEqual([r.can, lines(r), r.miss, r.near], ['no', ['rank no: Applicant with Rookies / You are below zero there. It climbs back by itself, from the very bottom in about 4 hours'], 'you are below zero with Rookies', false]);
});

test('jobs for beginners end at a rank', () => {
  const m = job('a', { needs: [need('Foxwell', 0, 350)] });
  assert.equal(look(m, { rep: { 'Foxwell|FactionReputation': 749 } }).can, 'yes', 'the rank counts, not the exact number');
  const past = look(m, { rep: { 'Foxwell|FactionReputation': 750 } });
  assert.deepEqual([past.can, lines(past), past.miss, past.near], ['no', ['rank no: No higher than Jr. Contractor with Foxwell / You have 750, which is past it'], 'your rank with Foxwell is too high', false]);
  assert.deepEqual([look(m).can, lines(look(m))], ['likely', ["rank likely: No higher than Jr. Contractor with Foxwell / Your standing there isn't known yet"]]);
});

test('a rank the wiki names without its company belongs to the one that gives the job', () => {
  const m = job('a', { standing: 'Contractor', minRep: 750, maxRep: null });
  assert.equal(look(m, { rep: { 'Foxwell|FactionReputation': 800 } }).can, 'yes');
  const odd = look(job('b', { standing: 'Marshal', minRep: null, maxRep: null }), { all: true });
  assert.deepEqual([odd.can, lines(odd)], ['ask', ["rank ask: Marshal with Foxwell / How many points that takes isn't known"]]);
});

test('a range that ends before it starts is said to be unclear', () => {
  const r = look(job('a', { needs: [need('Foxwell', 350, 0)] }), { rep: { 'Foxwell|FactionReputation': 400 } });
  assert.deepEqual([r.can, lines(r), r.miss, r.blind], ['ask', ["rank ask: Jr. Contractor with Foxwell, but no higher than Applicant / The game's data contradicts itself here"], "the game's data contradicts itself", true]);
  assert.equal(r.missRank.most, 'Applicant', 'nobody is asked whether they have that rank');
});

test('a rival you have worked for shuts you out', () => {
  const m = job('a', { rivals: [need('Head Hunters', 0)] });
  const with_ = (rep) => look(m, { rep: rep == null ? {} : { 'Head Hunters|FactionReputation': rep } });
  assert.deepEqual([with_(0).can, with_(40).can, with_(-1).can, with_(null).can], ['likely', 'no', 'yes', 'likely']);
  assert.deepEqual(lines(with_(0)), ['rival likely: No standing with Head Hunters / You have none, so it should be fine'], 'whether zero counts as standing is not proven');
  assert.deepEqual(lines(with_(40)), ['rival no: No standing with Head Hunters / You have 40, so they turn you away']);
  assert.deepEqual([with_(40).miss, with_(40).near], ['you have standing with Head Hunters', false]);
});

test('a rival who only minds from a rank on', () => {
  const m = job('a', { rivals: [need('Head Hunters', 350, 750)] });
  const with_ = (rep) => look(m, { rep: rep == null ? {} : { 'Head Hunters|FactionReputation': rep } });
  assert.deepEqual([with_(0).can, with_(349).can, with_(350).can, with_(900).can, with_(21150).can, with_(null).can], ['yes', 'yes', 'no', 'no', 'yes', 'likely']);
  assert.deepEqual(lines(with_(400)), ['rival no: Less than 350 points with Head Hunters / You have 400, so they turn you away']);
  assert.equal(with_(400).miss, 'too many points with Head Hunters');
});

test('a job that has to be done first can be ticked off', () => {
  const intro = job('intro', { title: 'First steps' });
  const m = job('a', { before: [first('intro')] });
  const open = look(m, {}, intro);
  assert.deepEqual([open.can, lines(open), open.miss, open.near], ['ask', ['first ask: Do "First steps" first'], 'after "First steps"', true]);
  assert.deepEqual(open.checks[0].jobs, [{ uuid: 'intro', title: 'First steps', from: 'Foxwell', done: false }]);
  assert.deepEqual(open.checks[0].go, { screen: 'missions', params: { id: 'intro' } });
  const done = look(m, { did: new Set(['intro']) }, intro);
  assert.deepEqual([done.can, lines(done)], ['yes', ['first ok: Do "First steps" first / Done']]);
});

test('one of several is enough, and copies of a job are said once', () => {
  const m = job('a', { before: [first('x', 'x2', 'y', 'z')] });
  const others = [job('x', { title: 'X' }), job('x2', { title: 'X' }), job('y', { title: 'Y' }), job('z', { title: 'Z' })];
  const r = look(m, {}, ...others);
  assert.deepEqual([lines(r), r.miss], [['first ask: Do one of these first: X, Y or Z / Tick the one you have done'], 'after one of 3 jobs']);
  assert.equal(look(m, { did: new Set(['x2']) }, ...others).can, 'yes');
  const many = look(job('b', { before: [first('x', 'y', 'z', 'q', 'r')] }), {}, ...others, job('q', { title: 'Q' }), job('r', { title: 'R' }));
  assert.equal(deciding(many)[0].text, 'Do one of these first: X, Y, Z or 2 others');
  assert.equal(deciding(many)[0].jobs.length, 5);
});

test('a version of the job itself is no answer to what comes first if it waits for the same, unless there is no other', () => {
  const twin = job('twin', { title: 'Job a' });
  assert.equal(deciding(look(job('a', { before: [first('twin', 'x')] }), {}, { ...twin, before: [first('twin', 'x')] }, job('x', { title: 'X' })))[0].text, 'Do "X" first');
  assert.equal(deciding(look(job('a', { before: [first('twin')] }), {}, twin))[0].text, 'Do another version of this job first');
});

test('of the jobs that count, those that wait for the same thing themselves are no way in', () => {
  const group = first('start', 'other', 'a', 'more');
  const again = job('a', { title: 'Courier', before: [group] });
  const others = [job('start', { title: 'Courier', onceOnly: true }), job('other', { title: 'Courier in Nyx', onceOnly: true }), job('more', { title: 'Long run', before: [group] })];
  const [line] = deciding(look(again, {}, ...others));
  assert.equal(line.text, 'Do one of these first: another version of this job or Courier in Nyx', 'the first version of the job itself is one');
  assert.deepEqual(line.jobs.map((j) => j.uuid), ['start', 'other']);
  assert.equal(deciding(look(again, { did: new Set(['more']) }, ...others))[0].state, 'ok', 'but having done one of them answers it');
  const [alone] = deciding(look(again, {}, others[0], others[2]));
  assert.deepEqual([alone.text, alone.jobs.map((j) => j.uuid)], ['Do another version of this job first', ['start']]);
});
test('counts and points say how many, and stay open', () => {
  const x = job('x', { title: 'Cull creatures' });
  const runs = look(job('a', { before: [{ any: ['x'], count: 5, points: false }] }), { did: new Set(['x']) }, x);
  assert.deepEqual([runs.can, lines(runs), runs.miss], ['ask', ['first ask: Do "Cull creatures" 5 times / The helper can\'t count your runs'], 'after 5 runs of "Cull creatures"']);
  const points = look(job('b', { before: [{ any: ['x', 'y'], count: 500, points: true }] }), {}, x, job('y', { title: 'Y' }));
  assert.deepEqual(lines(points), ['first ask: Collect 500 points from Cull creatures or Y / The helper can\'t count your points']);
  const unknown = look(job('c', { before: [{ any: [], count: 5, points: false }] }));
  assert.deepEqual([lines(unknown), unknown.miss], [["first ask: Do 5 other jobs first / The game's data doesn't say which ones"], 'after 5 other jobs']);
});

test('jobs that come first but are in no list', () => {
  const r = look(job('a', { before: [first('gone', 'lost')] }));
  assert.deepEqual([lines(r), r.miss, r.blind], [["first ask: Do another job first / The game's data doesn't say which one"], 'after another job', true]);
});
test('a job that waits for a switched-off one is only for those who did that one in time', () => {
  const old = job('old', { title: 'Job Op', off: true, released: false });
  const m = job('a', { before: [{ any: ['old'], count: 1, points: false, gone: 'Job Op' }] });
  const r = look(m, {}, old);
  assert.deepEqual([r.can, lines(r), r.miss, r.near, r.says], ['no', ['first no: Do "Job Op" first / That one is switched off in the game, so only those who did it before can take this job'], 'after "Job Op", which is switched off', false, "You can't take this job"]);
  assert.equal(look(m, { did: new Set(['old']) }, old).can, 'yes');
  assert.deepEqual([look(m).can, look(m).checks[0].jobs], ['no', []], 'nothing to tick when no list has it');
});

test('only the wiki knows that something comes first: the check says so', () => {
  const r = look(job('a', { before: undefined, hasPrerequisites: true }));
  assert.deepEqual([r.can, lines(r)], ['ask', ["first ask: Do other jobs first / The data doesn't say which ones"]]);
});

test('a standing of zero proves that a job which would have raised it was never done', () => {
  const intro = job('intro', { title: 'First steps', reputation: [gives('Foxwell')] });
  const m = job('a', { before: [first('intro')] });
  const r = look(m, { rep: { 'Foxwell|FactionReputation': 0 } }, intro);
  assert.deepEqual([r.can, lines(r), r.near], ['no', ['first no: Do "First steps" first / Not yet, since you have no standing with Foxwell'], true]);
  assert.equal(look(m, { all: true }, intro).can, 'no');
});

test('standing you can only get behind an entry job means you most likely did it', () => {
  const intro = job('intro', { title: 'First steps', reputation: [gives('Foxwell')] });
  const m = job('a', { before: [first('intro')], reputation: [gives('Foxwell')] });
  const has = { rep: { 'Foxwell|FactionReputation': 40 } };
  const r = look(m, has, intro);
  assert.deepEqual([r.can, lines(r)], ['likely', ['first likely: Do "First steps" first / You most likely did, since you have standing with Foxwell']]);
  const other = job('other', { reputation: [gives('Foxwell')] }); // another way to that standing
  assert.equal(look(m, has, intro, other).can, 'ask');
});

test('a job that comes only once is gone when you have done it', () => {
  const m = job('a', { onceOnly: true, reputation: [gives('Adagio')] });
  assert.deepEqual([look(m).can, lines(look(m)), look(m).miss], ['likely', ['once likely: It comes only once'], null], 'who opens the page of a job most likely looks for one to do');
  const did = look(m, { did: new Set(['a']) });
  assert.deepEqual([did.can, lines(did), did.miss, did.near], ['no', ['once no: It comes only once / You have done it'], 'already done', false]);
  assert.deepEqual([look(m, { all: true }).can, lines(look(m, { all: true }))], ['yes', ['once ok: It comes only once / You have not done it, since you have no standing with Adagio']]);
});
test('of a job whose others of the same name go on, only the first one comes only once', () => {
  const m = job('a', { onceOnly: true, repeats: true });
  assert.deepEqual([look(m).can, lines(look(m))], ['yes', ['once ok: The first one comes only once / After it the company has others of the same name for you, again and again']]);
  const did = look(m, { did: new Set(['a']) });
  assert.deepEqual([did.can, did.miss, lines(did)], ['no', 'already done', ['once no: The first one comes only once / You have done it']], 'this one is over');
});
test('a job that another one takes away', () => {
  const m = job('a', { ends: ['x', 'a'], onceOnly: true });
  const r = look(m, {}, job('x', { title: 'Salvage order' }));
  assert.deepEqual(lines(r), ['once likely: It comes only once', 'once likely: It is gone after "Salvage order"']);
  assert.deepEqual(lines(look(m, { did: new Set(['x']) }, job('x', { title: 'Salvage order' }))).at(-1), 'once no: It is gone after "Salvage order" / You have done that');
});

test('CrimeStat counts as none until you say otherwise', () => {
  const m = job('a', { crimeMin: 0, crimeMax: 2 });
  assert.deepEqual([look(m).can, lines(look(m))], ['yes', ['crime ok: CrimeStat of 2 or lower / Counted as 0 until you say otherwise']]);
  const crimes = (crimeMin, crimeMax) => look(job('x', { crimeMin, crimeMax })).checks[0].text;
  assert.deepEqual([crimes(3, 5), crimes(1, 2), crimes(2, 2), crimes(0, 0)], ['CrimeStat of 3 or more', 'CrimeStat of 1 to 2', 'CrimeStat of 2', 'No CrimeStat']);
  assert.deepEqual([look(m, { crime: 3 }).can, lines(look(m, { crime: 3 })), look(m, { crime: 3 }).miss], ['no', ['crime no: CrimeStat of 2 or lower / Yours is 3'], 'your CrimeStat is too high']);
  assert.deepEqual([3, 1].map((crime) => look(m, { crime }).checks[0].go), [{ screen: 'coach', params: { tab: 'help', id: 'wanted-by-law' } }, null], 'how to lose it stands under Something went wrong, where Home leads too');
  assert.deepEqual([look(job('b', { crimeMin: 3, crimeMax: 5 }), { crime: 1 }).miss, look(job('c', { crimeMin: 0, crimeMax: 5 })).checks.length], ['takes a CrimeStat of 3 or more', 0]);
});

test('money to take a job', () => {
  const m = job('a', { cost: 3000 });
  assert.deepEqual([look(m).can, look(m, { money: 3000 }).can, look(m, { money: 1200 }).can], ['ask', 'yes', 'no']);
  assert.deepEqual([lines(look(m, { money: 1200 })), look(m, { money: 1200 }).miss], [['cost no: 3,000 aUEC to take it / You have 1,200, so 1,800 more'], '1,800 aUEC more']);
  assert.deepEqual([lines(look(m)), look(m).miss], [["cost ask: 3,000 aUEC to take it / Your money isn't known yet"], 'takes 3,000 aUEC']);
});

test("a job from the game's old list is most likely gone, whatever the player has", () => {
  const w = look(job('a', { older: true, needs: [need('Foxwell', 750)] }), { rep: { 'Foxwell|FactionReputation': 900 } });
  assert.deepEqual([w.can, w.blind, w.miss, w.says], ['ask', true, 'probably no longer in the game', 'You will probably not find this job any more']);
  assert.match(lines(w)[0], /^older ask: The game still has to hand it out \/ It comes from the old job list/);
  assert.equal(look(job('a', { older: true, needs: [need('Foxwell', 750)] }), { rep: { 'Foxwell|FactionReputation': 10 } }).says, 'You will probably not find this job any more');
});
test('event jobs and jobs that are switched off', () => {
  assert.deepEqual([look(job('a', { event: true })).can, look(job('a', { event: true })).miss, look(job('a', { event: true })).near], ['ask', 'only during its event', false]);
  const off = look(job('a', { off: true, released: false, needs: [need('Foxwell', 750)] }));
  assert.deepEqual([off.can, off.miss, off.checks.length], ['no', 'switched off in the game', 1]);
});

test('an event that somebody said is running is no question any more', () => {
  const relief = job('a', { event: true, debug: 'ORS_Haul_1' });
  assert.deepEqual([look(relief).can, look(relief, { events: new Set(['XenoThreat']) }).can], ['ask', 'ask']);
  const now = look(relief, { events: new Set(['Orison Relief']) });
  assert.deepEqual([now.can, now.miss, now.blind, lines(now)], ['yes', null, false, ['event ok: Its event has to be running / You said it is']]);
  assert.deepEqual(['CleanAir_Intro', 'Iasi_Scan', 'ORS_Haul_1', 'RoX_Wave', 'Luminalia_Gift', 'cleanair_x', 'Something_Else', null].map((debug) => eventOf({ debug }).name),
    ['Alliance Aid', 'RSI Discovery Month', 'Orison Relief', 'XenoThreat', 'Luminalia', 'Alliance Aid', 'Another event', 'Another event']);
  assert.deepEqual([eventOf({ debug: 'RoX_Wave' }).prefix, eventOf({ debug: 'x' }).prefix], ['RoX', null]);
});

test('work for inmates is not for everybody', () => {
  const r = look(job('a', { prison: true }));
  assert.deepEqual([r.can, r.miss, r.near, r.blind, lines(r)], ['ask', 'only in prison', false, true, ['prison ask: You are serving time in prison / It is only offered inside Klescher']]);
});

test('one step away means exactly one thing is missing or open, and it can be had', () => {
  const m = job('a', { needs: [need('Foxwell', 750)], cost: 500 });
  const near = (who) => look(m, who).near;
  assert.deepEqual([near({ rep: { 'Foxwell|FactionReputation': 700 }, money: 900 }), near({ rep: { 'Foxwell|FactionReputation': 700 } }), near({ rep: { 'Foxwell|FactionReputation': 800 }, money: 900 })], [true, false, false]);
});

test('a rank is one step away only if it is the next one up', () => {
  const near = (min, have) => look(job('a', { needs: [need('Foxwell', min)] }), { rep: { 'Foxwell|FactionReputation': have } }).near;
  assert.deepEqual([near(350, 0), near(750, 400), near(750, 0), near(21150, 400), near(350, -5)], [true, true, false, false, false]);
});
test('a ladder the helper does not have is not known, whatever you say about the others', () => {
  const m = job('a', { needs: [need('Wildstar Racing', 750, 21150, 'RacingShip')] });
  const r = look(m, { all: true });
  assert.deepEqual([r.can, r.near, r.blind, lines(r)], ['ask', false, true, ["rank ask: Contractor with Wildstar Racing, 750 points / The helper doesn't have this ladder"]]);
  assert.equal(r.checks.find((c) => c.kind === 'rank').go, null, 'the page of ranks has nothing of that company');
  assert.equal(look(m, { rep: { 'Wildstar Racing|RacingShip': 800 } }).can, 'yes', 'a number written down still counts');
});
test('what nobody can answer here is told apart from what the player can say', () => {
  const blind = (more, ...others) => look(job('a', more), {}, ...others).blind;
  const intro = job('intro');
  assert.deepEqual([blind({ needs: [need('Foxwell', 750)] }), blind({ cost: 500 }), blind({ before: [first('intro')] }, intro)], [false, false, false]);
  assert.deepEqual([blind({ event: true }), blind({ before: undefined, hasPrerequisites: true }), blind({ before: [{ any: ['intro'], count: 5, points: false }] }, intro), blind({ needs: [{ faction: 'Foxwell', scope: null, name: 'Marshal', min: null, max: null }], cost: 5 })], [true, true, true, true]);
  assert.equal(blind({}), false);
});

test('waiting for another job is one step only if that one is open to you', () => {
  const a = job('a', { title: 'A' });
  const b = job('b', { title: 'B', before: [first('a')] });
  const c = job('c', { title: 'C', before: [first('b')] });
  const w = world(a, b, c);
  assert.deepEqual(['b', 'c'].map((id) => w.check({ a, b, c }[id], me()).near), [true, false]);
  assert.equal(w.check(c, me({ did: w.doneBy(['a']) })).near, true, 'B is open now');
  const locked = job('locked', { title: 'Locked', needs: [need('Foxwell', 750)] });
  const d = job('d', { before: [first('locked', 'a')] });
  assert.equal(look(d, {}, locked, a).near, true, 'one open way is enough');
  assert.equal(look(job('e', { before: [first('locked')] }), {}, locked).near, false);
});

test('whoever did a job also did what there was no way around', () => {
  const w = world(
    job('a', { title: 'A' }), job('a2', { title: 'A' }), job('b', { title: 'B', before: [first('a', 'a2')] }), job('c', { title: 'C', before: [first('b'), first('x', 'y')] }), job('x', { title: 'X' }), job('y', { title: 'Y' }),
    job('v1', { title: 'V', before: [first('x')] }), job('v2', { title: 'V', before: [first('y'), first('a')] }), job('v3', { title: 'V', before: [first('x'), first('a')] }),
    job('w1', { title: 'W', before: [first('w2', 'x')] }), job('w2', { title: 'W', before: [first('w1', 'x')] }), job('many', { before: [{ any: ['x'], count: 5, points: false }] }), job('points', { before: [{ any: ['x'], count: 5, points: true }] }),
  );
  const did = (...ids) => [...w.doneBy(ids)].sort().join(' ');
  assert.equal(did('c'), 'a a2 b c', 'either X or Y, nobody knows which');
  assert.equal(did('v1'), 'v1 v2 v3', 'each version asks for something else');
  assert.equal(did('w2'), 'w1 w2 x', 'the first time it was X');
  assert.deepEqual([did('many'), did('points'), did('nobody'), did()], ['many x', 'points', '', '']);
  assert.deepEqual([w.restingOn(['a2'], ['c', 'x', 'b']), w.restingOn(['x'], ['c', 'b'])], [['c', 'b'], []]);
});

test('jobs that share a name are two jobs when others wait for the one and not for the other', () => {
  const pyro = job('pyro', { title: 'Opportunity', onceOnly: true });
  const nyx = job('nyx', { title: 'Opportunity', onceOnly: true });
  const afterPyro = job('p', { title: 'P', before: [first('pyro')] });
  const afterNyx = job('n', { title: 'N', before: [first('nyx')] });
  const w = world(pyro, nyx, afterPyro, afterNyx);
  const who = me({ did: w.doneBy(['pyro']) });
  assert.deepEqual([w.check(afterPyro, who).can, w.check(afterNyx, who).can], ['yes', 'ask']);
  assert.deepEqual([w.check(pyro, who).can, w.check(nyx, who).can], ['no', 'likely'], 'the other one is still there');
  assert.equal(w.nameOf('pyro'), w.nameOf('nyx'), 'a list shows the name once');
  const both = world(pyro, nyx, job('any', { title: 'Any', before: [first('pyro', 'nyx')] }));
  assert.deepEqual([...both.doneBy(['pyro'])].sort(), ['nyx', 'pyro'], 'where either will do, they are copies of one job');
});
test('a job you did answers what comes before it, and what comes before others like it', () => {
  const way = first('x', 'y');
  const [a, b, x, y] = [job('a', { title: 'A', before: [way] }), job('b', { title: 'B', before: [way] }), job('x', { title: 'X' }), job('y', { title: 'Y' })];
  const w = world(a, b, x, y);
  const who = me({ did: w.doneBy(['a']) });
  assert.deepEqual([w.check(a, who).can, lines(w.check(a, who))], ['yes', ['first ok: What comes before it / Done, since you did this job already']]);
  assert.deepEqual([w.check(b, who).can, lines(w.check(b, who))], ['yes', ['first ok: Do one of these first: X or Y / Done, since another job you did asks for the same']]);
  const other = job('a2', { title: 'A', before: [first('y')] }); // another version, with another way in
  const mixed = world(a, other, b, x, y);
  assert.equal(mixed.check(a, me({ did: mixed.doneBy(['a']) })).can, 'ask', 'nobody knows which version it was');
});
test('an entry job is gone once you did a job that comes only after it', () => {
  const [intro, twin, next] = [job('intro', { title: 'Ambush', ends: ['intro', 'twin'], onceOnly: true }), job('twin', { title: 'Strike', ends: ['intro', 'twin'], onceOnly: true }), job('next', { title: 'Purge', before: [first('intro', 'twin')] })];
  const w = world(intro, twin, next);
  const r = w.check(intro, me({ did: w.doneBy(['next']) }));
  assert.deepEqual([r.can, lines(r), r.miss], ['no', ['once no: It comes only once / It is gone: a job you did comes only after it'], 'gone since another job']);
  assert.equal(w.check(intro, me()).can, 'likely');
});
test('two entry jobs to one company do not contradict each other', () => {
  const [a, b] = ['a', 'b'].map((id) => job(id, { title: `Entry ${id}`, ends: ['a', 'b'], onceOnly: true, reputation: [gives('Adagio')] }));
  const later = job('later', { title: 'Later', before: [first('a', 'b')], reputation: [gives('Adagio')] });
  const w = world(a, b, later);
  const who = me({ rep: { 'Adagio|FactionReputation': 5000 } });
  assert.deepEqual([w.check(later, who).can, w.check(a, who).can], ['likely', 'ask'], 'one of the two is most likely done, so neither is most likely open');
});

test('two jobs that wait for each other do no harm', () => {
  const w = world(job('p', { title: 'P', before: [first('q')] }), job('q', { title: 'Q', before: [first('p')] }));
  assert.deepEqual([...w.doneBy(['p'])].sort(), ['p', 'q']);
  assert.equal(w.check(job('p', { title: 'P', before: [first('q')] }), me()).near, false);
});

test('what is good to know never decides', () => {
  const m = job('a', { board: 'guild', type: 'Salvage', hard: { skill: 6, focus: 6, risk: 5, know: 4 } });
  const r = look(m, { crew: 'alone', ship: { name: 'Cutter', salvage: false, ore: false, cargo: 4 } });
  assert.equal(r.can, 'yes');
  assert.deepEqual(r.checks.map((c) => [c.kind, c.state, c.text]), [
    ['board', 'note', 'You take it from a career contract board in a Guild Hall, not in the mobiGlas'], ['group', 'mind', 'The game rates it as too much for one person'], ['ship', 'mind', 'A ship that can salvage'],
  ]);
  assert.equal(r.checks[1].mine, 'You said you play alone');
  assert.equal(r.checks[2].mine, "Your Cutter can't");
  const fits = look(m, { crew: 'friends', ship: { name: 'Vulture', salvage: true, ore: false, cargo: 12 } });
  assert.deepEqual(fits.checks.map((c) => [c.state, c.mine]), [['note', null], ['note', null], ['note', 'Your Vulture can']]);
});

test('where a job is on offer, and what to do if a board does not have it', () => {
  const says = (more, who) => asides(look(job('a', more), who));
  assert.deepEqual(says({ places: ['Hurston', 'Crusader'] }), ['place note: On offer only around Hurston and Crusader / Go there and open your contracts again']);
  assert.deepEqual(says({ places: ['Hurston', 'Nyx'] }), ['place note: On offer only around Hurston and in Nyx / Go there and open your contracts again']);
  assert.deepEqual(says({ places: ['Stanton'] }), [], 'the system stands on the page already');
  assert.deepEqual(says({ places: ['Nyx'], board: 'guild', reach: 'some' }), ["board note: You take it from a career contract board in a Guild Hall, not in the mobiGlas / Not every hub has it. If yours doesn't, try another one"]);
  assert.deepEqual(says({ board: 'guild', reach: 'all' }), ['board note: You take it from a career contract board in a Guild Hall, not in the mobiGlas / Every hub on Nyx I should have it']);
});
test('what a job takes besides rank: tools, a hold, and a second try there may not be', () => {
  const says = (more, who) => asides(look(job('a', more), who));
  assert.deepEqual(says({ debug: 'CB_URW_R_Shubin_RG_FPSMine_Nyx_Low' }), ['ship note: A multi-tool with a mining attachment']);
  assert.deepEqual(says({ debug: 'CB_URW_R_Shubin_RG_GVMine_Nyx_Low' }), ['ship note: A mining vehicle such as the ROC, and a ship that carries it']);
  assert.deepEqual([says({ debug: 'Refueling_Nyx_Both_4M_Rank4' }), says({ debug: 'RR_Pyro_MegumiRefueling_VE' })], [['ship note: A ship that can refuel others'], []]);
  assert.deepEqual(says({ description: 'You need\n - A handheld tractor beam' }), ['tool note: A handheld tractor beam / The briefing asks for it']);
  assert.deepEqual(says({ description: 'and bring a <EM4>heavy-duty tractor beam</EM4> too' }), ['tool note: A heavy-duty tractor beam / The briefing asks for it']);
  const load = { hauling: [{ name: 'Waste', min_amount: 6, max_amount: 12, unit: 'SCU' }, { name: 'Stims', min_amount: 4, max_amount: 8, unit: 'SCU' }] };
  assert.deepEqual(says(load), ['cargo note: Room for 10 to 20 SCU, or more than one trip']);
  assert.deepEqual(says(load, { ship: { name: 'Aurora', cargo: 3 } }), ['cargo mind: Room for 10 to 20 SCU, or more than one trip / Your Aurora holds 3']);
  assert.deepEqual(says(load, { ship: { name: 'Pisces', cargo: 0 } }), ['cargo mind: Room for 10 to 20 SCU, or more than one trip / Your Pisces has no cargo hold']);
  assert.deepEqual(says({ versions: { scuMin: 6, scuMax: 32 } }, { ship: { name: 'Titan', cargo: 8 } }), ['cargo note: Room for 6 to 32 SCU, or more than one trip / Your Titan holds 8']);
  assert.deepEqual(says({ hauling: [{ name: 'Relic', min_amount: 2, max_amount: 2 }] }), [], 'things are not cargo');
  const room = (ship) => { const c = look(job('a', load), { ship }).checks.find((x) => x.kind === 'cargo'); return [c.load, c.hold, c.ship, c.mine]; };
  assert.deepEqual([room({ name: 'Aurora', cargo: 3 }), room({ name: 'Pisces', cargo: 0 }), room({ name: 'Prototype X' }), room(null)], [[[10, 20], 3, 'Aurora', 'Your Aurora holds 3'], [[10, 20], 0, 'Pisces', 'Your Pisces has no cargo hold'], [[10, 20], null, 'Prototype X', null], [[10, 20], null, null, null]], 'as numbers too');
  assert.deepEqual(says({ onceOnly: true, oneTry: true }), ["try note: Finish it once you have taken it / The game's data names no second try"]);
});
test('a job for beginners that others wait for is best done in time', () => {
  const door = job('door', { title: 'Small order', needs: [need('Foxwell', 0, 0)] });
  const waiting = [job('a', { title: 'A', before: [first('door')] }), job('b', { title: 'B', before: [first('door')] })];
  assert.deepEqual(asides(look(door, {}, ...waiting)), ['door note: Do it before you reach 350 points with Foxwell / After that it should be gone, and 2 other jobs wait for it']);
  assert.deepEqual(asides(look(door, { did: new Set(['door']) }, ...waiting)), [], 'done is done');
  assert.deepEqual(asides(look(door, { rep: { 'Foxwell|FactionReputation': 400 } }, ...waiting)), [], 'too late for the advice');
  assert.deepEqual(asides(look(door, {}, job('a', { before: [first('door', 'other')] }), job('other'))), [], 'there is another way');
  assert.deepEqual(asides(look(door)), [], 'nothing waits for it');
});

test('what a job opens: each waiting job once, the best paid first', () => {
  const intro = job('intro');
  const w = world(intro, job('a', { title: 'A', before: [first('intro')], rewardMax: 1000 }), job('a2', { title: 'A', before: [first('intro')], rewardMax: 1000 }), job('b', { title: 'B', before: [first('intro', 'a')], payAbout: 9000 }), job('c', { before: [{ any: ['intro'], count: 3, points: false }] }), job('d', { before: [first('intro')], off: true }));
  const got = w.opens('intro');
  assert.equal(got.count, 3);
  assert.deepEqual(got.rows.map((r) => [r.uuid, r.title, r.pay]), [['b', 'B', 9000], ['a', 'A', 1000], ['c', 'Job c', null]]);
  assert.deepEqual(w.opens('nobody'), { count: 0, rows: [] });
});

test('how many ask for a job, and how many it opens at once, are two numbers', () => {
  const intro = job('intro');
  const waits = (uuid, more) => job(uuid, { before: [first('intro')], ...more });
  const w = world(intro, waits('a', { title: 'A', rewardMax: 1000 }), waits('a2', { title: 'A', rewardMax: 3000, cost: 500 }), waits('b', { needs: [need('Foxwell', 750)], payAbout: 9000 }), waits('c', { illegal: true }),
    waits('d', { before: [first('intro'), { any: ['gone'], count: 1, points: false, gone: 'Old one' }] }), job('gone', { off: true, title: 'Old one' }), waits('e', { off: true }), waits('f', { crimeMin: 1 }));
  const { jobs, ...asked } = w.askedBy('intro', me());
  assert.deepEqual(jobs().map((j) => [j.uuid, j.now]), [['a', true], ['c', true], ['b', false], ['f', false]], 'what opens right away first');
  assert.deepEqual(asked, { asks: 4, now: 2, best: 9000, paid: true, names: ['a|Foxwell', 'job b|Foxwell', 'job c|Foxwell', 'job f|Foxwell'] }, 'nobody gets to the one that waits for a switched off job as well');
  assert.deepEqual(w.askedBy('intro', me(), { legalOnly: true }).asks, 3);
  assert.equal(w.askedBy('intro', me({ rep: { 'Foxwell|FactionReputation': 800 } })).now, 3);
  assert.equal(w.askedBy('intro', me({ did: new Set(['intro']) })).now, 0, 'what is open already is not opened by it');
  assert.deepEqual([w.askedBy('a', me()), w.askedBy('nobody', me())].map(({ jobs: list, ...x }) => x), Array(2).fill({ asks: 0, now: 0, best: null, paid: false, names: [] }));
});

test('a job that is open today in another of its versions is not opened by the one before it', () => {
  const asked = (more, o) => { const { asks, now } = world(job('intro'), job('waits', { title: 'Haul', before: [first('intro')] }), job('free', { title: 'Haul', ...more })).askedBy('intro', me(), o); return [asks, now]; };
  assert.deepEqual(asked(), [1, 0]);
  assert.deepEqual([{ needs: [need('Foxwell', 750)] }, { off: true }, { older: true }].map((more) => asked(more)), Array(3).fill([1, 1]), 'a version nobody can take today changes nothing');
  assert.deepEqual([asked({ illegal: true }), asked({ illegal: true }, { legalOnly: true })], [[1, 0], [1, 1]], 'nor does one the player does not want to see');
});

test('the heading says what the checks come to', () => {
  const says = (m, who, ...others) => look(m, who, ...others).says;
  const m = job('a', { needs: [need('Foxwell', 750)] });
  assert.equal(says(job('b')), 'You can take this job');
  assert.equal(says(m, { all: true }), "You can't take this job yet");
  assert.equal(says(m), 'One thing to check first');
  assert.equal(says({ ...m, cost: 5 }), '2 things to check first');
  assert.equal(says(job('c', { rivals: [need('Head Hunters', 0)] })), 'You can most likely take this job');
  assert.equal(says(job('d', { onceOnly: true }), { did: new Set(['d']) }), 'You have done this job, and it comes only once');
  assert.equal(says(job('e', { off: true })), 'Nobody can take this job right now');
});

test('a job that the game hands out on the spot says where', () => {
  const siege = job('a', { debug: 'SOO2', places: ['Stanton'] });
  assert.deepEqual(asides(look(siege)), ['spot note: You get it on the spot, not in the mobiGlas: take the shuttle at Inspiration Station in Orison / It starts by itself when you reach the shuttle platform']);
  assert.deepEqual(asides(look(job('a', { debug: 'SOO2_Intro', places: ['Stanton'] }))), [], 'the one that only points there is an ordinary job');
});

test('what closes a job for good is named before what could still be earned', () => {
  const foe = look(job('a', { needs: [need('Foxwell', 750)], rivals: [{ faction: 'Head Hunters', scope: 'FactionReputation', min: 0, max: null }] }), { all: true, rep: { 'Head Hunters|FactionReputation': 400 } });
  assert.deepEqual([foe.says, foe.miss], ["You can't take this job", 'you have standing with Head Hunters and 1 more thing'], 'nobody should work for a rank that opens nothing');
  const once = job('b', { onceOnly: true, needs: [need('Foxwell', 750)] });
  assert.equal(look(once, { all: true, did: new Set(['b']) }).miss, 'already done and 1 more thing');
  assert.deepEqual(look(once, { all: true, did: new Set(['b']) }).checks.map((c) => c.kind), ['rank', 'once'], 'the checklist keeps its order');
});
test('a job that comes once in several versions does not name itself as what ends it', () => {
  const [one, two] = ['s1', 's2'].map((uuid) => job(uuid, { title: 'Setting a Trap', onceOnly: true, ends: ['s1', 's2'] }));
  const said = look(one, {}, two).checks.filter((c) => c.kind === 'once').map((c) => c.text);
  assert.ok(said.includes('It is gone after another version of this job') && !said.some((t) => /Setting a Trap/.test(t)), said.join(' / '));
});
