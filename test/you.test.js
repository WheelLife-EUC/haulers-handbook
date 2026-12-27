const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { NOW } = require('./fixture.cjs');
const { mission, world, make, patched } = require('./world.cjs');

const ADAGIO = 'Adagio Holdings|FactionReputation';
const GUILD = 'United Resource Workers|Guild';
const rep = (faction, amount) => ({ reputation: [{ faction, amount, scope: 'FactionReputation' }] });
const kinds = (m, state) => m.check.checks.filter((c) => c.state === state).map((c) => c.kind);
const line = (rows, uuid) => rows.find((r) => r.uuid === uuid);

test('at first nothing is known about the player, and the helper says so', () => {
  const you = make().s.api.you();
  assert.deepEqual([you.ranks, you.crime, you.money, you.ship, you.crew, you.did, you.reads], [{ known: 0, of: 2, at: null, all: false, old: false }, null, null, null, null, [], []]);
  assert.deepEqual(you.open, { can: 3, near: 0, ask: 0, blind: 0, of: 3 });
});

test('a job page lists every condition and what is known about it', () => {
  const { s } = patched();
  const before = s.api.mission('c-new');
  assert.deepEqual([before.check.can, before.check.says], ['ask', '5 things to check first']);
  assert.deepEqual(kinds(before, 'ask'), ['rank', 'rank', 'first', 'first', 'cost']);
  assert.deepEqual(kinds(before, 'likely'), ['rival', 'once']);
  assert.deepEqual(kinds(before, 'ok'), ['crime']);
  assert.deepEqual(kinds(before, 'note'), ['board']);
  s.api.setRep(ADAGIO, 100);
  s.api.setRep(GUILD, 700);
  const after = s.api.mission('c-new');
  assert.deepEqual([after.check.can, after.check.checks[0].mine, after.check.checks[1].mine], ['no', 'You have 100, so 250 more', 'You have 700']);
});

test('jobs the player could tell more about are counted apart from those nobody can judge', () => {
  const rank = { needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: 'Jr. Contractor', min: 350, max: null }] };
  const dark = { before: [{ any: ['nowhere'], count: 1, points: false }] };
  const { s } = make({ data: (() => { const r = world(); r.wikiMissions.push(mission('a', 'Asks', rank), mission('b', 'Dark', dark), mission('c', 'Both', dark), mission('d', 'Both', rank)); return r; })() });
  assert.deepEqual(s.api.you().open, { can: 3, near: 0, ask: 2, blind: 1, of: 6 }, 'a job with one version the player could settle is worth asking about');
  assert.deepEqual(s.api.setRepAll(true).open, { can: 3, near: 2, ask: 0, blind: 1, of: 6 }, 'a rank that is missing is no longer a question');
});

test('what is known about the player is looked up once for a count, however many jobs there are', () => {
  const lookups = (n, ask) => {
    const { s } = patched({ more: [mission('key', 'Key'), ...Array.from({ length: n }, (_, i) => mission(`j${i}`, `Job ${i}`, { before: [{ any: ['key'], count: 1, points: false }] }))] });
    ask(s.api);
    const { stringify } = JSON;
    let all = 0;
    JSON.stringify = (...args) => { all++; return stringify(...args); };
    try { ask(s.api); } finally { JSON.stringify = stringify; }
    return all;
  };
  for (const ask of [(api) => api.you(), (api) => api.mission('key')]) assert.equal(lookups(40, ask), lookups(2, ask));
});

test('illegal jobs are counted only if the player wants to see them', async () => {
  const { s } = make({ data: (() => { const r = world(); r.wikiMissions.push(mission('x', 'Steal a ship', { illegal: true })); return r; })() });
  assert.deepEqual([s.api.you().open.can, s.api.you().open.of], [3, 3]);
  s.api.setSettings({ legalOnly: false });
  assert.deepEqual([s.api.you().open.can, s.api.you().open.of], [4, 4]);
});

test('ranks can be taken back to not known, and hostile ones are kept', () => {
  const { s } = patched();
  s.api.setRep(ADAGIO, 100);
  s.api.setRep(ADAGIO, null);
  assert.equal(s.api.mission('c-old').check.checks[0].state, 'ask');
  s.api.setRep(ADAGIO, -1);
  assert.equal(s.api.mission('c-old').check.miss, 'Adagio Holdings is hostile to you');
  assert.deepEqual([s.api.repPlan(ADAGIO).rep, s.api.repTracks().find((t) => t.id === ADAGIO).rep], [-1, -1]);
});

test('saying there is no other standing settles every rank that is not written down', () => {
  const { s } = patched();
  assert.equal(s.api.setRepAll(true).ranks.all, true);
  assert.deepEqual([s.api.mission('c-old').check.can, s.api.mission('c-old').check.miss], ['no', 'Jr. Contractor with Adagio Holdings, 350 more points']);
  assert.equal(s.api.setRepAll(false).ranks.all, false);
});

test('a finished job is remembered once and counts for every copy of it', () => {
  const twin = (uuid) => mission(uuid, 'Intro', { faction: 'Adagio Holdings', ...rep('Adagio Holdings', 10) });
  const { s, dir } = patched({ more: [twin('i1'), twin('i2'), mission('next', 'Next', { faction: 'Adagio Holdings', before: [{ any: ['i2'], count: 1, points: false }] })] });
  assert.equal(s.api.mission('next').check.can, 'ask');
  const you = s.api.setDid('i1', true);
  assert.deepEqual(you.did, [{ uuid: 'i1', title: 'Intro', from: 'Adagio Holdings', at: NOW }]);
  assert.equal(s.api.mission('next').check.can, 'yes');
  const again = createService({ dir, now: () => NOW, net: {} });
  assert.equal(again.api.mission('next').check.can, 'yes', 'it is still known after a restart');
  assert.deepEqual(again.api.setDid(['i2'], false).did, [], 'any copy takes it back');
  assert.deepEqual(again.api.setDid(['nobody', 7, null], true).did, []);
});

test('ticking a later job ticks the ones before it, and taking an earlier one back takes the later ones along', () => {
  const step = (uuid, title, ...before) => mission(uuid, title, { faction: 'Adagio Holdings', ...rep('Adagio Holdings', 10), before: before.map((id) => ({ any: [id], count: 1, points: false })) });
  const { s } = patched({ more: [step('one', 'One'), step('two', 'Two', 'one'), step('three', 'Three', 'two'), step('four', 'Four', 'one', 'three')] });
  s.api.setDid('three', true);
  assert.deepEqual(s.api.you().did.map((d) => d.uuid), ['three'], 'only what was said is written down');
  assert.deepEqual([s.api.mission('four').check.can, s.api.mission('one').did, s.api.mission('two').did], ['yes', true, true]);
  s.api.setDid('one', false);
  assert.deepEqual([s.api.you().did, s.api.mission('two').did, s.api.mission('four').check.can], [[], false, 'ask']);
});
test('the jobs that count as done along with those that were ticked have a list of their own, so that a page can tick them too', () => {
  const step = (uuid, title, ...before) => mission(uuid, title, { faction: 'Adagio Holdings', before: before.map((any) => ({ any, count: 1, points: false })) });
  const { s } = patched({ more: [step('one', 'One'), step('one b', 'One'), step('two', 'Two', ['one', 'one b']), step('either', 'Either'), step('three', 'Three', ['two'], ['one', 'one b'], ['either', 'one'])] });
  assert.deepEqual(s.api.you().alsoDid, []);
  const { did, alsoDid } = s.api.setDid('three', true);
  assert.deepEqual([did.map((d) => d.uuid), alsoDid], [['three'], [{ uuid: 'one', title: 'One', from: 'Adagio Holdings', copies: ['one', 'one b'] }, { uuid: 'two', title: 'Two', from: 'Adagio Holdings', copies: ['two'] }]], 'not the one of which another would have done as well');
  assert.deepEqual([s.api.setDid('one b', true).alsoDid.map((d) => d.uuid), s.api.you().did.map((d) => d.uuid).sort()], [['two'], ['one b', 'three']], 'whoever says so themselves has it in the other list');
  assert.deepEqual(s.api.setDid('three', false).alsoDid, []);
});

test('CrimeStat is between 0 and 5 or not known', () => {
  const { s } = patched();
  assert.deepEqual([3, 9, -1, 'x', 2.4, null].map((n) => s.api.setCrime(n).crime), [3, 5, 0, 0, 2, null]);
});

test('the job list can be cut to what the player can take, and counts what is left out', () => {
  const need = (min) => ({ faction: 'Headhunters', standing: 'Jr. Contractor', minRep: min, needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: 'Jr. Contractor', min, max: null }], rewardMax: 5000 });
  const { s } = make();
  const some = patched({ more: [mission('hard', 'Hard one', need(350)), mission('rich', 'Rich one', { rewardMax: 9000, cost: 50 })] }).s;
  assert.deepEqual([line(s.api.missions({ by: 'name' }).rows, 'm1').can, line(s.api.missions({ by: 'name' }).rows, 'm1').miss], ['yes', null]);
  const hard = () => line(some.api.missions({ by: 'name' }).rows, 'hard');
  assert.deepEqual([hard().can, hard().miss], ['ask', 'your rank not known yet']);
  const mine = some.api.missions({ by: 'pay', mine: 'can' });
  assert.ok(!line(mine.rows, 'hard') && !line(mine.rows, 'rich') && line(mine.rows, 'm1'));
  assert.ok(mine.unread > 0);
  some.api.setRep('Headhunters|FactionReputation', 250);
  assert.deepEqual([hard().can, hard().miss], ['no', 'Jr. Contractor with Headhunters, 100 more points']);
  assert.ok(line(some.api.missions({ by: 'pay', mine: 'near' }).rows, 'hard'));
  assert.ok(!line(some.api.missions({ by: 'pay', mine: 'can' }).rows, 'hard'));
});

test('of several versions of a job the one the player can take stands for them all', () => {
  const version = (uuid, min) => mission(uuid, 'Same job', { faction: 'Headhunters', rewardMax: 700, needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: 'Rank', min, max: null }] });
  const { s } = patched({ more: [version('v1', 800), version('v2', 0)] });
  s.api.setRepAll(true);
  const [row] = s.api.missions({ by: 'name', q: 'same job' }).rows;
  assert.deepEqual([row.uuid, row.can, row.variants], ['v2', 'yes', 2]);
});

test('key jobs: how many others wait for each', () => {
  const { s } = patched({ more: [mission('a', 'A', { before: [{ any: ['m1'], count: 1, points: false }], rewardMax: 10 }), mission('b', 'B', { before: [{ any: ['m1'], count: 1, points: false }], rewardMax: 90 })] });
  const { rows, counted } = s.api.missions({ by: 'opens' });
  assert.deepEqual([rows[0].uuid, rows[0].opens, rows[0].value], ['m1', 2, 2]);
  assert.ok(rows.every((r) => r.opens > 0) && counted === rows.length);
  assert.deepEqual([s.api.mission('m1').opens.count, s.api.mission('m1').opens.rows.map((r) => r.title)], [2, ['B', 'A']]);
  s.api.setDid('m1', true);
  assert.equal(s.api.missions({ by: 'opens' }).rows[0].did, true);
});

test('a job that gives two amounts for the same rank: the page, the list and the plan name their sum', () => {
  const more = [mission('twice', 'Twice', { faction: 'Adagio Holdings', reputation: [200, 50].map((amount) => ({ faction: 'Adagio Holdings', amount, scope: 'FactionReputation' })) })];
  const { s } = patched({ more });
  assert.deepEqual(s.api.mission('twice').rep.map((r) => [r.faction, r.amount]), [['Adagio Holdings', 250]]);
  assert.deepEqual([line(s.api.missions({ by: 'rep' }).rows, 'twice').gain, line(s.api.repPlan(ADAGIO).jobs, 'twice').gain], [250, 250]);
});

test('what is typed into the goal of a trade counts like the stash, the larger one of the two, until the goal is done', () => {
  const data = world();
  const want = (name, count) => ({ name, uuid: null, count, scu: null });
  data.wikiMissions.push(mission('fangs', 'Fangs', { faction: 'Wikelo Emporium' }));
  data.wikiJobs = { fangs: { uuid: 'fangs', wants: [want('Fang', 15), want('Horn', 2)], gives: [want('Prize', 1)], wrecks: [], after: [] } };
  const { s } = make({ data });
  const row = () => { const t = line(s.api.wikelo(), 'fangs'); return [t.goal, t.share, ...t.wants.map((w) => w.have)]; };
  s.api.addStash('Fang', 'Orison', 3);
  assert.deepEqual(row(), [null, 0, 3, 0]);
  const { id, steps: [fang, horn, last] } = s.api.addGoalFrom('wikelo', 'fangs');
  assert.deepEqual(row(), [id, 0, 3, 0], 'a goal with nothing in it takes nothing away');
  s.api.count(id, fang.id, 12);
  s.api.count(id, horn.id, 1);
  assert.deepEqual(row(), [id, 0.5, 12, 1]);
  s.api.check(id, fang.id, true);
  s.api.check(id, horn.id, true);
  assert.deepEqual(row(), [id, 1, 15, 2]);
  s.api.check(id, last.id, true);
  assert.deepEqual(row(), [null, 0, 3, 0], 'what was handed in is gone');
});

test('salvage, reputation, trades and blueprints say it too', async () => {
  const { s } = patched();
  s.api.setRepAll(true);
  assert.deepEqual([line(s.api.salvage().jobs.rows, 'm1').can, line(s.api.salvage({ by: 'name' }).jobs.rows, 'c-old').miss], ['yes', 'Jr. Contractor with Adagio Holdings, 350 more points']);
  const plan = s.api.repPlan(ADAGIO);
  assert.deepEqual(plan.locked.map((j) => [j.uuid, j.can]), [['c-new', 'no'], ['c-old', 'no']]);
  const trade = line(s.api.wikelo(), 'c-trade');
  assert.deepEqual([trade.can, trade.miss, line(s.api.wikelo(), 'c-wolf').opens], ['no', 'after "Wolf"', 1]);
  const { missions } = await s.api.blueprintMore('b-rifle');
  assert.equal(missions[0].can, 'no');
});

test('blueprints that a job open to the player hands out', async () => {
  const { s } = patched({ pools: { easy: { blueprints: ['b-rifle'], jobs: [['c-new', 5], ['c-old', 2]] }, off: { blueprints: ['b-zapper'], jobs: [['c-gone', 5]] } } });
  const open = () => s.api.blueprints({ show: 'open' }).rows.map((b) => b.uuid);
  assert.deepEqual(open(), [], 'both jobs ask for ranks nobody has told the helper');
  s.api.setRep(ADAGIO, 800);
  assert.deepEqual(open(), ['b-rifle'], 'one open job is enough, and a job that is switched off hands out nothing');
  assert.deepEqual((await s.api.blueprintMore('b-rifle')).missions.map((m) => [m.uuid, m.can, m.chance]), [['c-old', 'yes', 2], ['c-new', 'ask', 5]], 'what the player can take comes first');
  s.api.setOwned('b-rifle', true);
  assert.deepEqual(open(), [], 'what you have is not a target any more');
});

test('hovering a job says whether you qualify', () => {
  const { s } = patched();
  s.api.setRepAll(true);
  const { can, says, miss } = s.card('mission:c-old');
  assert.deepEqual([can, says, miss], ['no', "You can't take this job yet", 'Jr. Contractor with Adagio Holdings, 350 more points']);
});

test('hovering a title that several jobs share speaks for the one the player can take, as the lists do', () => {
  const version = (uuid, min, rewardMax) => mission(uuid, 'Same job', { faction: 'Headhunters', rewardMax, needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: 'Rank', min, max: null }] });
  const { s } = patched({ more: [version('v1', 800, 9000), version('v2', 0, 700), version('v3', 0, 500), mission('gone', 'Same job', { older: true, rewardMax: 5 })] });
  s.api.setRepAll(true);
  const card = s.card('mission:v1'); // the reader knows only the title, and this is the first job that has it
  assert.deepEqual([card.id, card.uuid, card.can, card.miss, card.pay], ['mission:v2', 'v2', 'yes', null, '500 to 700 aUEC']);
  assert.equal(line(s.api.missions({ by: 'name', q: 'same job' }).rows, card.uuid).can, card.can);
  s.api.setRep('Headhunters|FactionReputation', 800);
  assert.deepEqual([s.card('mission:v1').pay, s.card(card.id).pay], ['500 to 9,000 aUEC', '500 to 9,000 aUEC'], 'it could be any of the three now');
});

test('a goal made from a job starts with what is missing', () => {
  const { s } = patched();
  s.api.setRepAll(true);
  const goal = s.api.addGoalFrom('mission', 'c-new');
  assert.deepEqual(goal.steps.slice(0, 4).map((x) => x.text), ['Jr. Contractor with Adagio Holdings, 350 points', 'Jr. Contractor with United Resource Workers, 650 points', 'Do "Old hull" first', 'Do 500 other jobs first']);
});

// --- What was read off the screen ---
const found = (more) => ({ page: 'reputation', ranks: [], jobs: [], money: null, crime: null, unsure: [], ...more });
test('a page that was read is written down, says what it changed, and can be taken back', () => {
  const { s } = patched();
  s.api.setRep(ADAGIO, 10);
  const got = s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }, { id: GUILD, min: 650, rep: 700 }] }));
  assert.deepEqual([got.ok, got.title, got.lines], [true, '2 ranks read', ['Adagio Holdings: Jr. Contractor, was Applicant', 'United Resource Workers: Jr. Contractor']]);
  const you = s.api.you();
  assert.deepEqual([you.ranks.known, you.reads.length, you.reads[0].lines], [2, 1, got.lines]);
  assert.deepEqual(s.api.repTracks().filter((t) => t.rep).map((t) => [t.id, t.rep]), [[ADAGIO, 350], [GUILD, 700]]);
  assert.equal(s.api.undoRead(you.reads[0].at).reads[0].undone, true);
  assert.deepEqual([s.api.repTracks().find((t) => t.id === ADAGIO).rep, s.api.you().ranks.known], [10, 1]);
});
test('a reading keeps the title it had, also for the page that comes later, and one from before that has none', () => {
  const { s, dir } = patched();
  const got = s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }], money: 1200 }));
  assert.deepEqual([got.title, s.api.you().reads[0].title], ['1 rank and your money read', '1 rank and your money read']);
  const file = path.join(dir, 'book.json');
  const book = JSON.parse(fs.readFileSync(file, 'utf8'));
  const [{ title, ...old }] = book.reads;
  fs.writeFileSync(file, JSON.stringify({ ...book, reads: [{ ...old, title }, { ...old, at: old.at - 1 }, { ...old, at: old.at - 2, title: { odd: true } }] }));
  assert.deepEqual(createService({ dir, now: () => NOW, net: {} }).api.you().reads.map((r) => [r.title, r.lines]), [[title, old.lines], [null, old.lines], [null, old.lines]]);
});
test('a rank without its number never makes an exact number worse', () => {
  const { s } = patched();
  s.api.setRep(ADAGIO, 500);
  const got = s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }] }));
  assert.deepEqual([got.ok, got.title, got.lines, s.api.repTracks().find((t) => t.id === ADAGIO).rep, s.api.you().reads.length], [true, 'Nothing new here', ['1 rank read, all as the helper had it'], 500, 0]);
  assert.deepEqual(s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: 620 }] })).lines, ['Adagio Holdings: 620 points, was 500'], 'the same rank, some points on');
});
test('ranks that were read without a press are named, also when nothing is new', () => {
  const { s } = patched();
  const read = () => s.takePage({ ...found({ ranks: [{ id: ADAGIO, min: 350, rep: null }] }), auto: true });
  assert.equal(read().title, '1 rank read');
  const again = read(); assert.equal(again.title, 'Nothing new here'); assert.match(again.lines[0], /^Adagio Holdings: \S/); assert.equal(s.api.you().reads.length, 1);
});
test('finished jobs, money and CrimeStat come in the same way', () => {
  const { s } = patched();
  const got = s.takePage(found({ page: 'history', jobs: ['c-old', 'm1'], money: 12500, crime: 1 }));
  assert.deepEqual([got.title, got.lines], ['2 finished jobs, your money and your CrimeStat read', ['Done: Old hull', 'Done: Out of Salvage', '12,500 aUEC', 'CrimeStat 1']]);
  const you = s.api.you();
  assert.deepEqual([you.money, you.crime, you.did.map((d) => d.title).sort()], [12500, 1, ['Old hull', 'Out of Salvage']]);
  const back = s.api.undoRead(you.reads[0].at);
  assert.deepEqual([back.money, back.crime, back.did], [null, null, []]);
});
test('a first higher rank that was misread was never reached', () => {
  const { s } = patched();
  const reached = () => s.api.coach().reached.map((x) => x.id);
  s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }] }));
  assert.deepEqual(reached(), ['rank']);
  s.api.undoRead(s.api.you().reads[0].at);
  assert.deepEqual(reached(), []);
  s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }] }));
  s.api.setRep(GUILD, 650);
  assert.deepEqual(reached(), ['rank']);
  s.api.undoRead(s.api.you().reads[0].at);
  assert.deepEqual(reached(), ['rank'], 'another one that is still there keeps it');
});
test('taking a reading back works while the clock goes on', () => {
  let clock = NOW;
  const { s } = patched({ now: () => (clock += 3) });
  s.api.coachMoney(900);
  s.takePage(found({ money: 12500 }));
  assert.deepEqual([s.api.you().money, s.api.settings().budget], [12500, 12500]);
  assert.deepEqual([s.api.undoRead(s.api.you().reads[0].at).money, s.api.settings().budget], [900, 900]);
  s.takePage(found({ money: 12500 }));
  const { at } = s.api.you().reads[0];
  s.api.coachMoney(700);
  assert.equal(s.api.undoRead(at).money, 700, 'what was typed in since then stays');
  s.api.coachSet({ money: null });
  assert.equal(s.api.you().money, null, 'money can be not known again');
});
test('a page with nothing on it says what to do', () => {
  const { s } = patched();
  const got = s.takePage(found({ page: null }));
  assert.deepEqual([got.ok, got.title], [false, 'Nothing to read here']);
  assert.match(got.lines[0], /^Press F1 in the game, open Rep at the bottom and pick an organization on the left.* press Ctrl \+ Alt \+ R\./);
  assert.match(got.lines[0], /History/);
  s.api.setSettings({ keys: { page: 'Alt+F9' } });
  assert.match(s.takePage(found({ page: null })).lines[0], /press Alt \+ F9\./, 'the key is the one in the settings');
  s.api.setSettings({ keys: { page: '' } });
  assert.doesNotMatch(s.takePage(found({ page: null })).lines[0], /press [^F]|undefined/);
  const doubt = s.takePage(found({ unsure: [{ text: 'Adagio Holdings', why: 'two ranks' }] }));
  assert.deepEqual([doubt.ok, doubt.title, doubt.lines, doubt.unsure, s.api.you().reads], [false, 'Nothing on this page could be read for sure', ['two ranks'], ['Adagio Holdings'], []], 'it says why, so the player knows what to do');
  assert.match(s.takePage(found()).lines[0], /History page of your contracts\. Do that before you quit the game/);
  assert.equal(s.takePage(found({ crime: 0 })).title, 'Your CrimeStat read');
});
test('a company with several ladders: the reading says which one', () => {
  const { s } = patched({ more: [mission('haul', 'Haul it', { faction: 'Adagio Holdings', reputation: [{ faction: 'Adagio Holdings', amount: 5, scope: 'BountyHunter' }] })] });
  const got = s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }, { id: 'Adagio Holdings|BountyHunter', min: 1050, rep: null }, { id: GUILD, min: 650, rep: null }] }));
  assert.deepEqual(got.lines, ['Adagio Holdings, standing: Jr. Contractor', 'Adagio Holdings, bounty hunting: Junior Guild Member', 'United Resource Workers: Jr. Contractor']);
});
test('one reading is one save, and when it cannot be saved nobody says it was', (t) => {
  const { s, dir } = patched();
  let saves = 0;
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => { if (path.basename(to) === 'book.json') saves++; return rename(from, to); });
  s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }, { id: GUILD, min: 650, rep: 700 }], jobs: ['c-old'], money: 12500, crime: 1 }));
  assert.equal(saves, 1);
  s.api.undoRead(s.api.you().reads[0].at);
  assert.equal(saves, 2);
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); });
  assert.throws(() => s.takePage(found({ crime: 2 })), /could not be saved/);
  t.mock.restoreAll();
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')).crime, null);
});

// --- A patch gives the ranks other numbers ---
const HEADHUNTERS = 'Headhunters|FactionReputation';
const ladder = (...ranks) => ranks.map(([name, min]) => ({ name, min }));
/** A helper that learns of other ranks when it refreshes. */
function patching(before, after) {
  const data = world();
  data.wikiFactions[0].ranks = before;
  return make({ data, net: { refresh: async (cache) => { cache.write('wikiFactions', [{ ...data.wikiFactions[0], ranks: after }]); return [{ name: 'wikiFactions', ok: true, fetched: true }]; } } });
}
const OLD = ladder(['Neutral', 0], ['Jr. Contractor', 800], ['Contractor', 2200]);
const NEW = ladder(['Applicant', 0], ['Jr. Contractor', 350], ['Contractor', 750]);
test('ranks that a patch moved are not known any more, and the player hears which', async () => {
  const { s } = patching(OLD, NEW);
  s.api.setRep(HEADHUNTERS, 800);
  assert.equal(s.api.you().ranks.moved, undefined);
  await s.api.refresh();
  const { ranks } = s.api.you();
  assert.deepEqual([ranks.known, ranks.moved], [0, [{ id: HEADHUNTERS, name: 'Headhunters', was: 'Jr. Contractor', jobs: s.api.unknowns().ladders.find((x) => x.id === HEADHUNTERS)?.jobs ?? 0 }]], 'which rank that was, and how many jobs wait for the answer');
  const got = s.takePage(found({ ranks: [{ id: HEADHUNTERS, min: 750, rep: null }] }));
  assert.deepEqual([got.lines, s.api.you().ranks.known, s.api.you().ranks.moved], [['Headhunters: Contractor'], 1, undefined], 'read again, it counts again');
  assert.deepEqual(s.api.undoRead(s.api.you().reads[0].at).ranks.moved, [{ id: HEADHUNTERS, name: 'Headhunters', was: 'Jr. Contractor', jobs: 0 }], 'and taken back, it is as unsure as before');
  s.api.setRep(HEADHUNTERS, 350);
  assert.equal(s.api.you().ranks.moved, undefined, 'chosen by hand it counts as well');
});
test('a rank that only got another name has not moved', async () => {
  const { s } = patching(OLD, ladder(['Applicant', 0], ['Junior', 800], ['Contractor', 2200]));
  s.api.setRep(HEADHUNTERS, 900);
  await s.api.refresh();
  assert.deepEqual([s.api.you().ranks.known, s.api.you().ranks.moved], [1, undefined]);
});
test('a rank that moved to where another one was has moved', async () => {
  const { s } = patching(ladder(['A', 0], ['B', 500], ['C', 1000]), ladder(['A', 0], ['B', 250], ['C', 500]));
  s.api.setRep(HEADHUNTERS, 500);
  await s.api.refresh();
  assert.deepEqual([s.api.you().ranks.known, s.api.you().ranks.moved.length], [0, 1]);
});
test('ranks from before the helper kept their names are safe from the next patch too', async () => {
  const { dir } = patching(OLD, NEW);
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify({ rep: { [HEADHUNTERS]: 800 }, repAt: { [HEADHUNTERS]: 5 } }));
  const s = createService({ dir, now: () => NOW, net: { refresh: async (cache) => { cache.write('wikiFactions', [{ uuid: 'hh', name: 'Headhunters', scope: 'FactionReputation', ranks: NEW }]); return [{ name: 'wikiFactions', ok: true, fetched: true }]; } } });
  assert.deepEqual([s.api.you().ranks.known, s.api.you().ranks.at], [1, 5]);
  await s.api.refresh();
  assert.equal(s.api.you().ranks.moved.length, 1);
});

// --- What came from the game ---
const NONE = { money: null, crime: null, law: null, ship: null, live: false };
const FROM_GAME = { money: 500, crime: 501, law: 'ArcCorp', ship: 502, live: false };
const GLADIUS = 'b6b59889';
/** The helper of somebody who has played with the line to the game on: everything it knows came from there. */
function heard() {
  const { dir } = patched();
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify({ crime: 2, told: { money: 500, crime: 501, law: 'ArcCorp', ship: 502, shipId: 'u-old' }, coach: { money: 5000, shipId: 'u-old', log: [{ at: 500, money: 5000, told: true, start: true }] } }));
  const s = createService({ dir, now: () => NOW, net: {} });
  return { s, told: () => s.api.you().told, saved: () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')).told };
}
test('the helper says which values came from the game and when', () => {
  assert.deepEqual(make().s.api.you().told, NONE);
  const { s, told } = heard();
  assert.deepEqual([s.api.you().money, s.api.you().crime, s.api.you().ship.name], [5000, 2, '300i']);
  assert.deepEqual(told(), FROM_GAME);
});
test('what the player types or picks is no longer from the game, and the rest still is', () => {
  const { s, told } = heard();
  s.api.setCrime(2);
  assert.deepEqual(told(), { ...FROM_GAME, crime: null, law: null });
  s.api.coachMoney(700);
  assert.deepEqual(told(), { ...NONE, ship: 502 });
  s.api.coachSet({ shipId: GLADIUS });
  assert.deepEqual(told(), NONE);
  const other = heard();
  other.s.api.coachSet({ money: null });
  assert.deepEqual(other.told(), { ...FROM_GAME, money: null });
});
test('Undo after a CrimeStat that was typed brings back when the game said the one before it, and under which law', () => {
  const { s, told, saved } = heard();
  const { crime, told: was } = s.api.you();
  s.api.setCrime(4);
  assert.deepEqual([s.api.you().crime, told().crime, told().law], [4, null, null]);
  s.api.setCrime(crime, { at: was.crime, law: was.law });
  assert.deepEqual([s.api.you().crime, told()], [2, FROM_GAME]);
  assert.deepEqual([saved().crime, saved().law], [501, 'ArcCorp']);
  for (const typed of [undefined, null, {}, { at: null, law: null }, { at: 'yesterday' }, { at: NaN }, { at: NOW + 1, law: 'ArcCorp' }]) {
    s.api.setCrime(crime, typed);
    assert.deepEqual([s.api.you().crime, told().crime, told().law], [2, null, null], `${JSON.stringify(typed)} is no moment at which the game said it`);
  }
  s.api.setCrime(1, { at: 501, law: {} });
  assert.deepEqual([told().crime, told().law], [501, null]);
  s.api.setCrime(null, { at: 501, law: 'ArcCorp' });
  assert.deepEqual([s.api.you().crime, told().crime, told().law], [null, null, null], 'nobody said that nothing is known');
});
test('a ship picked under Trade is no longer from the game, but the helper remembers which one the game named', () => {
  const none = heard();
  none.s.api.setSettings({ budget: 5, scu: 10, shipId: '' });
  assert.deepEqual([none.told(), none.s.api.you().ship], [{ ...FROM_GAME, ship: null }, null], 'no ship there is none anywhere: that is how what was picked is taken back');
  const { s, told, saved } = heard();
  s.api.setSettings({ budget: 5, scu: 10 });
  assert.deepEqual(told(), FROM_GAME, 'what to spend and how much room there is are plans');
  s.api.setSettings({ shipId: GLADIUS });
  assert.deepEqual([told(), s.api.you().ship.name], [{ ...FROM_GAME, ship: null }, 'Gladius']);
  assert.equal(saved().shipId, 'u-old');
});
test('a job is held against the ship one sits in, also one that nobody knows, and the lists say the same as the page of the job', () => {
  const { dir } = make({ data: (() => {
    const r = world();
    r.wikiVehicles.push({ ...r.wikiVehicles.at(-1), uuid: 'u-cutlass', name: 'Cutlass Black', slug: 'drak-cutlass-black', cargo: 46 }, { ...r.wikiVehicles.at(-1), uuid: 'u-tiny', name: 'Tiny', slug: 'some-tiny', cargo: 4 });
    r.wikiMissions.push(mission('haul', 'Haul', { type: 'Hauling', description: 'Move 16 SCU cargo containers.', hauling: [{ name: 'Waste', min_amount: 28, max_amount: 32, unit: 'SCU' }] }));
    return r;
  })() });
  const clock = { now: NOW };
  let line = null;
  const s = createService({ dir, now: () => clock.now, net: {}, dial: (given) => { line = given; return { start() {}, stop() {}, retry() {}, hurry() {}, state: () => 'open' }; } });
  const fly = (vehicle, role = 'pilot') => { for (let i = 0; i < 30; i++) { clock.now += 100; line.onFrame({ header: { sequence: i, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: vehicle ? 'seat' : 'foot', role: vehicle ? role : '', money: 5000, crime: 0, food: 0.8, water: 0.8, place: null, job: null }, vehicle: vehicle && { type: 'ship', landed: null, fuel: 0.9, jumpFuel: 0.9, travel: null, ...vehicle }, events: [] }); } };
  const room = () => { const c = s.api.mission('haul').check.checks.find((x) => x.kind === 'cargo'); return [c.load, c.hold, c.ship, c.mine]; };
  const why = () => s.api.missions({ rest: true }).rows.find((r) => r.uuid === 'haul').why;
  s.api.setSettings({ shipId: 'u-cutlass' });
  assert.deepEqual([room(), why()], [[[28, 32], 46, 'Cutlass Black', 'Your Cutlass Black holds 46'], null]);
  fly({ name: 'Prototype X', model: 'XXXX_Prototype' });
  assert.deepEqual([room(), why()], [[[28, 32], null, 'Prototype X', null], null]);
  s.api.setSettings({ shipId: 'u-tiny' });
  const said = () => { const { why: w, unknownBox } = s.api.mission('haul'); return [w, unknownBox]; };
  assert.deepEqual([why(), said(), s.api.bestJobs().rows[0]?.uuid === 'haul'], [null, [null, true], false], 'nobody knows what the ship takes that the game names, whichever is picked');
  fly({ name: 'Prototype X', model: 'XXXX_Prototype' }, 'gunner');
  assert.deepEqual(room(), [[28, 32], 4, 'Tiny', 'Your Tiny holds 4'], 'a guest has a ship of their own');
  assert.equal(why(), 'needs a ship for 16 SCU boxes');
  fly(null);
  assert.deepEqual(room(), [[28, 32], 4, 'Tiny', 'Your Tiny holds 4']);
  line.onState('away'); // stops the clock that waits for the next frame
});
test('what was read off the screen is no longer from the game, also if it is the same', () => {
  const { s, told } = heard();
  s.takePage(found({ ranks: [{ id: ADAGIO, min: 350, rep: null }] }));
  assert.deepEqual(told(), FROM_GAME, 'nothing of it was on that page');
  s.takePage(found({ money: 5000 }));
  assert.deepEqual(told(), { ...FROM_GAME, money: null });
  s.takePage(found({ money: 6000, crime: 2 }));
  assert.deepEqual(told(), { ...NONE, ship: 502 });
});
test('a reading that is taken back leaves the amounts of the game in the log, even one of the same moment', () => {
  const { dir } = patched();
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify({ coach: { money: 5000, log: [{ at: NOW, money: 5000, told: true, start: true }] } }));
  const s = createService({ dir, now: () => NOW, net: {} });
  s.takePage(found({ money: 900 }));
  assert.equal(s.api.coach().log.list.length, 2);
  s.api.undoRead(NOW);
  assert.deepEqual([s.api.you().money, s.api.coach().log.list.map((x) => x.money)], [5000, [5000]]);
});
