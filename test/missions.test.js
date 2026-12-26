const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText, missionTips, searchMissions, payOf, payText, payAcross, briefingOf } = require('../src/data/missions');
const base = { uuid: 'm', title: 'Tactical Strike', systems: ['Nyx'], hauling: [], reputation: [], released: true, description: '' };
const texts = (m, d) => missionTips({ ...base, ...m }, d).map((t) => t.text).join('\n');

test('briefing codes become readable', () => {
  assert.equal(cleanText('Take it from  [Pickup1|Address] to [DropOff1|Address]. <EM4>Bring friends</EM4>'), 'Take it from (pickup) to (drop-off). Bring friends');
  assert.equal(cleanText('Kill [TargetName|Last]'), 'Kill (target)');
  assert.equal(cleanText(null), '');
});
const brief = (description) => missionTips({ ...base, description }).filter((t) => t.from === 'briefing').map((t) => t.text);
test('a highlighted hint in the briefing becomes a tip as a whole sentence', () => {
  assert.deepEqual(brief('Welcome aboard.\nYou will <EM4>need ballistic weapons</EM4> and <EM4>boots on the ground</EM4>. Good luck!'), ['You will need ballistic weapons and boots on the ground.']);
  assert.deepEqual(brief('They often fly by an <EM4>emission cloud</EM4> near <EM4>[Location|Address]</EM4>, a good spot for an ambush.'), ['They often fly by an emission cloud near (location), a good spot for an ambush.']);
});
test('a highlight that runs over two sentences keeps both', () => {
  assert.deepEqual(brief('Listen. They <EM4>cannot be destroyed by energy weapons. You will need ballistic ones</EM4> for that.'), ['They cannot be destroyed by energy weapons.', 'You will need ballistic ones for that.']);
});
test('highlights that only name a place, a parcel or a heading are not tips', () => {
  assert.deepEqual(brief('Head to <EM4>[Location|Address]</EM4> as soon as you can.\n · Package <EM4>#[Item1|SerialNumber]</EM4> from the <EM4>[Pickup1|Address]</EM4>\nLOCATION: <EM4>Stanton System</EM4>\n<EM4>TERMS*:</EM4>'), []);
});
test('a wait of a minute is not worth a line, a long one is', () => {
  assert.doesNotMatch(texts({ cooldown: '45 seconds' }), /comes up again/);
  assert.doesNotMatch(texts({ cooldown: '1 minute' }), /comes up again/);
  assert.match(texts({ cooldown: '45 minutes' }), /After you finish it, about 45 minutes go by before it comes up again\./);
  assert.match(texts({ cooldown: '2 days' }), /about 2 days go by/);
});
test('whether a job can be shared, where the game says so', () => {
  assert.match(texts({ shareable: true, maxPlayers: 1 }), /You can share it with your party\. Friends can usually join even without the rank, and pay and points are split\./);
  assert.match(texts({ shareable: false }), /You can't share it with a party\./);
  assert.doesNotMatch(texts({ shareable: null }), /share/);
});
test('a load says how much of what', () => {
  assert.match(texts({ hauling: [{ name: 'Waste', min_amount: 6, max_amount: 12, unit: 'SCU' }] }), /You move 6 to 12 SCU of Waste\./);
  assert.match(texts({ hauling: [{ name: 'Quartz', min_amount: 6, max_amount: 6, unit: 'SCU' }] }), /You move 6 SCU of Quartz\./);
  assert.match(texts({ hauling: [{ name: 'Relic', min_amount: 2, max_amount: 5 }] }), /Bring or move 2 to 5 × Relic\./);
});
test('a haul the game has in many versions says so and shows the span of its pay', () => {
  const m = { rewardMin: 69250, rewardMax: 0, versions: { count: 21, pay: 56250, payMin: 49500, payMax: 69250, scuMin: 6, scuMax: 32 } };
  assert.match(texts(m), /The game has 21 hauls like this one, with other goods and places\. They pay 49,500 to 69,250 aUEC for 6 to 32 SCU\./);
  assert.equal(payText(m), '49,500 to 69,250 aUEC');
  assert.deepEqual(payOf(m), { pay: 56250, about: true, rough: false });
  const same = { versions: { count: 4, pay: 50250, payMin: 50250, payMax: 50250, scuMin: 6, scuMax: 6 } };
  assert.deepEqual([payText(same), payOf(same).about], ['50,250 aUEC', false]);
  assert.match(texts(same), /The game has 4 hauls like this one, with other goods and places\. Each pays 50,250 aUEC for 6 SCU\./);
});
test('facts become tips', () => {
  assert.match(texts({ enemyMin: 14, enemyMax: 25 }), /14 to 25/);
  assert.match(texts({ illegal: true }), /illegal/i);
  assert.match(texts({ hasBlueprints: true }), /blueprint/i);
  assert.match(texts({ hasBlueprints: true }, { blueprints: [{ drop_chance_percent: 50, items: [{ name: 'Omnisky III Cannon' }] }] }), /50%.*Omnisky III Cannon/);
});
test('placeholders never show', () => {
  assert.doesNotMatch(texts({ standing: '<= PLACEHOLDER =>' }), /PLACEHOLDER/);
});
test('pay: a zero top end is one amount, no data says so', () => {
  assert.equal(payText({ rewardMin: 20000, rewardMax: 0 }), '20,000 aUEC');
  assert.equal(payText({ rewardMin: 1000, rewardMax: 5000 }), '1,000 to 5,000 aUEC');
  assert.equal(payText({ rewardMin: null, rewardMax: null }), 'Pay not listed');
});
test('pay that was worked out says "about", and never replaces what the game lists', () => {
  assert.equal(payText({ rewardMin: null, rewardMax: null, payAbout: 103000 }), 'About 103,000 aUEC');
  assert.equal(payText({ rewardMin: 20000, rewardMax: 0, payAbout: 103000 }), '20,000 aUEC');
});
test('search and filters', () => {
  const list = [{ ...base }, { ...base, uuid: 'b', title: 'Cargo Haul', systems: ['Stanton'], illegal: true, hasBlueprints: true }];
  assert.deepEqual(searchMissions(list, 'haul cargo').map((m) => m.uuid), ['b']);
  assert.deepEqual(searchMissions(list, '', { system: 'Nyx' }).map((m) => m.uuid), ['m']);
  assert.deepEqual(searchMissions(list, '', { legalOnly: true }).map((m) => m.uuid), ['m']);
  assert.deepEqual(searchMissions(list, '', { blueprintsOnly: true }).map((m) => m.uuid), ['b']);
});

const { titleFor, rankJobs } = require('../src/data/missions');
test('titles that are only a code become readable', () => {
  assert.equal(titleFor({ title: '[Contractor|BaseSweepTitle]' }), 'Base sweep job');
  assert.equal(titleFor({ title: '[Contractor]', debug: 'PU_CommArrayHack_Stanton3' }), 'Comm array hack (Stanton 3)');
  assert.equal(titleFor({ title: 'Wanted: [TargetName]' }), 'Wanted: (target)');
  assert.equal(titleFor({ title: '[Title]' }), 'Untitled job');
  assert.equal(titleFor({ title: '[Contractor|BountyTitleVeryHard]' }), 'Bounty job (very hard)');
  assert.equal(titleFor({ title: '[Contractor|DataHeistTitle_VE]' }), 'Data heist job (very easy)');
  assert.equal(titleFor({ title: '[DistractionKillDescription|Title]' }), 'Distraction kill job');
  assert.equal(titleFor({ title: '[title]', debug: 'Ruto_InitialInvite', giver: 'Ruto' }), 'Invitation from Ruto');
  assert.equal(titleFor({ title: '[Contractor|SomethingNew]' }), 'Something new job');
});
const J = (uuid, title, extra) => ({ ...base, uuid, title, faction: 'F', reputation: [], ...extra });
test('best jobs: only ranks jobs that list the number, and says how many that is', () => {
  const list = [J('1', 'A', { rewardMax: 5000 }), J('2', 'B', { rewardMin: 90000, cost: 80000 }), J('3', 'C', {}), J('4', 'D', { rewardMax: 20000, illegal: true }), J('5', 'M', { rewardMax: 999999, currency: 'MER' })];
  const r = rankJobs(list, { by: 'pay' });
  assert.deepEqual(r.rows.map((x) => x.uuid), ['4', '2', '1'], 'the fee comes off the pay, prison merits are not aUEC');
  assert.deepEqual([r.counted, r.total], [3, 5]);
  assert.deepEqual(rankJobs(list, { by: 'pay', legalOnly: true }).rows.map((x) => x.uuid), ['2', '1']);
});
test('best jobs by rep and by rep per hour, repeats folded', () => {
  const rep = (amount) => [{ faction: 'F', scope: 'FactionReputation', amount }, { faction: 'F', scope: 'Affinity', amount: 9999 }];
  const list = [J('1', 'Same', { reputation: rep(100), minutes: 5 }), J('2', 'Same', { reputation: rep(100), minutes: 5 }), J('3', 'Slow', { reputation: rep(400), minutes: 60 }), J('4', 'None', {})];
  assert.deepEqual(rankJobs(list, { by: 'rep' }).rows.map((x) => [x.title, x.gain]), [['Slow', 400], ['Same', 100]]);
  assert.deepEqual(rankJobs(list, { by: 'repHour' }).rows.map((x) => [x.title, x.value]), [['Same', 1200], ['Slow', 400]]);
});

test('pay in prison merits is not shown as aUEC', () => {
  assert.equal(payText({ rewardMin: 2000, rewardMax: 7500, currency: 'MER' }), '2,000 to 7,500 prison merits');
});
test('bounty risk letters are explained', () => {
  assert.match(texts({ title: 'Wanted: [TargetName] (VHRT)' }), /very high-risk target/i);
  assert.match(texts({ title: 'Wanted: [TargetName] (ERT)' }), /extreme-risk.*highest/i);
  assert.doesNotMatch(texts({ title: 'EXPERT help' }), /risk target/i);
});
test('worked-out pay counts in a ranking and is told apart from listed pay', () => {
  const list = [J('1', 'Listed', { rewardMax: 5000, payAbout: 90000, minutes: 10 }), J('2', 'Worked out', { payAbout: 60000, cost: 10000, minutes: 30 }), J('3', 'Neither', {})];
  const r = rankJobs(list, { by: 'pay' });
  assert.deepEqual(r.rows.map((x) => [x.title, x.pay, x.net, x.about]), [['Worked out', 60000, 50000, true], ['Listed', 5000, 5000, false]]);
  assert.deepEqual([r.counted, r.total], [2, 3]);
  assert.deepEqual(rankJobs(list, { by: 'payHour' }).rows.map((x) => [x.title, x.perHour]), [['Worked out', 100000], ['Listed', 30000]]);
  assert.deepEqual(rankJobs(list, { by: 'name' }).rows.map((x) => x.about), [false, false, true]);
});
test('a figure that is only a rough guide says so, unless the game lists the pay', () => {
  const list = [J('1', 'Listed haul', { rewardMax: 5000, payAbout: 90000, payRough: true }), J('2', 'Rough haul', { payAbout: 60000, payRough: true }), J('3', 'Hunt', { payAbout: 50000 })];
  assert.deepEqual(rankJobs(list, { by: 'pay' }).rows.map((x) => [x.title, x.rough]), [['Rough haul', true], ['Hunt', false], ['Listed haul', false]]);
});
test('best jobs per hour of estimated time', () => {
  const list = [J('1', 'Quick', { rewardMax: 10000, minutes: 10 }), J('2', 'Long', { rewardMax: 30000, minutes: 60 }), J('3', 'NoTime', { rewardMax: 90000 })];
  const r = rankJobs(list, { by: 'payHour' });
  assert.deepEqual(r.rows.map((x) => [x.title, x.perHour]), [['Quick', 60000], ['Long', 30000]]);
  assert.deepEqual([r.counted, r.total], [2, 3]);
});
test('best jobs: filters by type, system and words', () => {
  const list = [J('1', 'Haul A', { rewardMax: 1, type: 'Hauling', systems: ['Pyro'] }), J('2', 'Haul B', { rewardMax: 2, type: 'Hauling', systems: ['Stanton'] }), J('3', 'Kill', { rewardMax: 3, type: 'Bounty', systems: ['Pyro'] })];
  assert.deepEqual(rankJobs(list, { by: 'pay', type: 'Hauling' }).rows.map((x) => x.uuid), ['2', '1']);
  assert.deepEqual(rankJobs(list, { by: 'pay', system: 'Pyro' }).rows.map((x) => x.uuid), ['3', '1']);
  assert.deepEqual(rankJobs(list, { by: 'pay', query: 'haul' }).rows.map((x) => x.uuid), ['2', '1']);
});
test('a job whose title is only a code still counts as a real job', () => {
  const { isPlaceholder } = require('../src/data/text');
  assert.equal(isPlaceholder('[Contractor|DataHeistTitle_VH]'), false);
});
test('jobs by name keep the ones that list no pay', () => {
  const { rankJobs } = require('../src/data/missions');
  const base = { released: true, systems: [], hauling: [], reputation: [], description: '' };
  const { rows, counted } = rankJobs([{ ...base, uuid: '1', title: 'Zulu' }, { ...base, uuid: '2', title: 'Alpha', rewardMax: 5 }], { by: 'name' });
  assert.deepEqual(rows.map((r) => [r.title, r.pay]), [['Alpha', 5], ['Zulu', null]]);
  assert.equal(counted, 2);
});
test('searching by name also finds jobs that list no pay, after the ones that do', () => {
  const jobs = [J('a', 'Strategic Salvage Reserve', { reputation: [{ faction: 'F', scope: 'FactionReputation', amount: 2400 }] }), J('b', 'Salvage run', { rewardMax: 9000 }), J('c', 'Another Salvage', {}), J('d', 'Hauling', { rewardMax: 50000 })];
  const r = rankJobs(jobs, { by: 'pay', query: 'salvage' });
  assert.deepEqual(r.rows.map((x) => x.uuid), ['b', 'c', 'a']);
  assert.deepEqual([r.counted, r.total], [1, 3]);
  assert.deepEqual(rankJobs(jobs, { by: 'pay' }).rows.map((x) => x.uuid), ['d', 'b'], 'without a search only jobs with pay are ranked');
  assert.deepEqual(rankJobs(jobs, { by: 'name' }).rows.map((x) => x.title), ['Another Salvage', 'Hauling', 'Salvage run', 'Strategic Salvage Reserve']);
});

// --- 5.0 ---
const { hardText, isSolo, needsOf } = require('../src/data/missions');
const rate = (skill, focus, risk, know = 3) => ({ skill, focus, risk, know });
test('what a job asks for is not a tip, the check on its page says it', () => {
  const needs = [{ faction: 'Adagio Holdings', scope: 'FactionReputation', name: 'Jr. Contractor', min: 350, max: null }];
  assert.equal(texts({ needs, standing: 'Jr. Contractor', minRep: 350, board: 'guild', cost: 500, onceOnly: true, event: true, hasPrerequisites: true, before: [{ any: ['a'], count: 1, points: false }] }), '');
});
test('the old single rank still counts when the game files say nothing about a job', () => {
  assert.deepEqual(needsOf({ standing: 'Guard', minRep: 5000, maxRep: null }), [{ faction: null, scope: null, name: 'Guard', min: 5000, max: null }]);
  assert.deepEqual(needsOf({ standing: '<= PLACEHOLDER =>', minRep: 1 }), []);
  assert.deepEqual(needsOf({ standing: 'x', needs: [] }), []);
});
test("the game's four ratings read as plain sentences", () => {
  const list = hardText(rate(6, 7, 5, 1));
  assert.deepEqual(list.map((l) => [l.name, l.level]), [['Fighting', 6], ['Focus', 7], ['Danger', 5], ['Know-how', 1]]);
  assert.ok(list.every((l) => /^[A-Z].{8,}/.test(l.text)));
  assert.equal(hardText(null), null);
  assert.equal(hardText({ skill: 3, focus: null, risk: null, know: null }).length, 1);
});
test('jobs you can do alone, going by the game itself; a job without a rating is not guessed', () => {
  assert.deepEqual([rate(5, 5, 6), rate(6, 1, 1), rate(1, 6, 1), rate(1, 1, 7)].map((hard) => isSolo({ hard })), [true, false, false, false]);
  assert.equal(isSolo({ hard: null }), false);
  const list = [J('1', 'Alone', { rewardMax: 5, hard: rate(3, 3, 3) }), J('2', 'Group', { rewardMax: 9, hard: rate(7, 7, 7) }), J('3', 'Unrated', { rewardMax: 7 })];
  const r = rankJobs(list, { by: 'pay', solo: true });
  assert.deepEqual([r.rows.map((x) => x.uuid), r.total], [['1'], 1]);
});
test('a switched-off job is listed last and says so', () => {
  const list = [J('1', 'Strategic Salvage', { rewardMax: 90000, released: false, off: true }), J('2', 'Salvage run', { rewardMax: 5, isNew: true, board: 'guild', hard: rate(1, 2, 3) })];
  const { rows, counted } = rankJobs(list, { by: 'pay', query: 'salvage' });
  assert.deepEqual(rows.map((x) => [x.uuid, x.off, x.isNew, x.board]), [['2', false, true, 'guild'], ['1', true, false, null]]);
  assert.equal(rows[0].hard.risk, 3);
  assert.equal(counted, 1, 'the ranking counts only what can be taken');
});
test('when no job in the list has the number asked for, they are listed anyway, most reputation first', () => {
  const rep = (amount) => ({ reputation: [{ faction: 'A', amount, scope: 'FactionReputation' }] });
  const list = [J('1', 'Small', { ...rep(50), hard: rate(1, 1, 1) }), J('2', 'Big', { ...rep(400), hard: rate(1, 1, 1) }), J('3', 'Paid but for a group', { rewardMax: 9, hard: rate(7, 7, 7) })];
  const r = rankJobs(list, { by: 'pay', solo: true });
  assert.deepEqual([r.rows.map((x) => x.uuid), r.counted, r.total], [['2', '1'], 0, 2]);
  assert.deepEqual(rankJobs(list, { by: 'pay' }).rows.map((x) => x.uuid), ['3'], 'one number is enough for a ranking');
});
test('the wiki names the jobs that open one only where the game files say nothing', () => {
  const detail = { prerequisite_groups: [{ missions: [{ title: 'First steps' }, { title: 'First steps' }] }] };
  assert.equal(texts({ hasPrerequisites: true }, detail), 'Unlocks after: First steps.');
  assert.equal(texts({ hasPrerequisites: true, before: [] }, detail), '');
});
test('a list says for each job whether you can take it, and can be cut to those', () => {
  const list = [['a', 'yes'], ['b', 'likely'], ['c', 'ask'], ['d', 'no']].map(([uuid]) => ({ ...base, uuid, title: `Job ${uuid}`, rewardMax: 1000 }));
  const can = { a: 'yes', b: 'likely', c: 'ask', d: 'no' };
  const o = { by: 'pay', look: (m) => ({ can: can[m.uuid], miss: can[m.uuid] === 'no' ? '5 more' : null, near: m.uuid === 'd' }), opens: (id) => (id === 'b' ? 3 : 0), isDone: (id) => id === 'a' };
  const ids = (more) => rankJobs(list, { ...o, ...more }).rows.map((r) => r.uuid);
  assert.deepEqual(rankJobs(list, o).rows.map((r) => [r.can, r.miss, r.did]), [['yes', null, true], ['likely', null, false], ['ask', null, false], ['no', '5 more', false]]);
  assert.deepEqual([ids({ mine: 'can' }), ids({ mine: 'near' }), ids({ by: 'opens' })], [['a', 'b'], ['d'], ['b']]);
  const { unread, total } = rankJobs(list, { ...o, mine: 'can' });
  assert.deepEqual([total, unread], [2, 1]);
});
test('a job in several versions counts once, by the best of them', () => {
  const list = [J('a1', 'Haul', { rewardMax: 10 }), J('a2', 'Haul', { rewardMax: 20 }), J('b', 'Hunt', { rewardMax: 5 }), J('c1', 'Dig'), J('c2', 'Dig', { rewardMax: 3 }), J('d', 'Event', { rewardMax: 1 })];
  const can = { a1: 'no', a2: 'yes', b: 'ask', c1: 'no', c2: 'no', d: 'ask' };
  const look = (m) => ({ can: can[m.uuid], miss: null, near: m.uuid === 'a1' || m.uuid === 'c1', blind: m.uuid === 'd' });
  const got = (mine) => { const { counted, total, unread, blind } = rankJobs(list, { look, mine }); return { counted, total, unread, blind }; };
  assert.deepEqual(got(''), { counted: 4, total: 4, unread: 1, blind: 1 });
  assert.deepEqual(got('can'), { counted: 1, total: 1, unread: 1, blind: 1 });
  assert.deepEqual([got('near').total, rankJobs(list, { look, mine: 'near', by: 'name' }).rows.map((r) => r.title)], [1, ['Dig']], 'a job with an open version is not one step away');
});
test('what the helper does not know yet is counted for the jobs a list shows', () => {
  const list = [J('a', 'Haul', { rewardMax: 10 }), J('b', 'Hunt'), J('c', 'Dig'), J('d', 'Race', { rewardMax: 3 })];
  const can = { a: 'ask', b: 'ask', c: 'ask', d: 'ask' };
  const look = (m) => ({ can: can[m.uuid], miss: null, near: false, blind: m.uuid === 'c' || m.uuid === 'd' });
  const said = (o) => { const { unread, blind } = rankJobs(list, { look, ...o }); return [unread, blind]; };
  assert.deepEqual([said({ by: 'pay' }), said({ by: 'name' }), said({ by: 'pay', query: 'h' })], [[1, 1], [2, 2], [2, 0]]);
  assert.deepEqual(said({ by: 'pay', mine: 'can' }), [2, 2], 'in a list cut to what you can take, any of them could still join');
  assert.deepEqual(said({ by: 'opens' }), [2, 2], 'no job has the number, so all are listed');
});
test('a list can keep the jobs that lack its number, after the others', () => {
  const list = [J('a', 'Haul', { rewardMax: 10 }), J('b', 'Hunt'), J('c', 'Dig', { rewardMax: 30 })];
  assert.deepEqual([rankJobs(list, { whole: true }).rows.map((r) => r.uuid), rankJobs(list).rows.length], [['c', 'a', 'b'], 2]);
});
test('a row says what has to be brought, but not what a hauler is given', () => {
  const goods = [{ name: 'Hadanite', min_amount: 5, max_amount: 5, unit: 'SCU' }, { name: 'Copper', min_amount: 2, max_amount: null, unit: null }, { name: '<= PLACEHOLDER =>', max_amount: 3 }, { name: 'Gold', min_amount: 0, max_amount: 0, unit: 'SCU' }];
  const [row] = rankJobs([J('a', 'Order', { rewardMax: 1, hauling: goods })]).rows;
  assert.deepEqual(row.bring, ['5 SCU Hadanite', '2 × Copper']);
  assert.deepEqual(rankJobs([J('b', 'Haul', { rewardMax: 1, type: 'Hauling', hauling: goods })]).rows[0].bring, []);
});
test('jobs that take too long, or no known time, can be left out', () => {
  const list = [J('a', 'Quick', { rewardMax: 1, minutes: 15 }), J('b', 'Long', { rewardMax: 2, minutes: 90 }), J('c', 'Unknown', { rewardMax: 3 })];
  const ids = (minutes) => rankJobs(list, { minutes }).rows.map((r) => r.uuid);
  assert.deepEqual([ids(15), ids(90), ids(null)], [['a'], ['b', 'a'], ['c', 'b', 'a']]);
});
test('a job whose name the game fills in says so, since nobody will find it by the name shown here', () => {
  const tip = (m) => missionTips({ ...base, hauling: [], ...m }).some((t) => /fills in the name/.test(t.text));
  assert.deepEqual([tip({ title: '~mission(Title)', debug: 'PU_Assassination_A' }), tip({ title: '[Contractor|BountyTitle]' }), tip({ title: 'Wanted: [TargetName]' }), tip({ title: 'Deliver Food' })], [true, true, false, false]);
});
test('someone looking for a name sees what the game hands out first, then the old list, then what is switched off', () => {
  const list = [J('a', 'Bounty A', { rewardMax: 9, released: false, off: true }), J('b', 'Bounty B', { rewardMax: 8, older: true }), J('c', 'Bounty C', { rewardMax: 1 })];
  assert.deepEqual(rankJobs(list, { query: 'bounty' }).rows.map((r) => r.uuid), ['c', 'b', 'a']);
});
test('a job from the older list is marked', () => {
  assert.deepEqual(rankJobs([J('a', 'New', { rewardMax: 2 }), J('b', 'Old', { rewardMax: 1, older: true })]).rows.map((r) => r.older), [false, true]);
});
test('of the versions of a job the one that is open to you is shown', () => {
  const list = [{ ...base, uuid: 'x', rewardMax: 5 }, { ...base, uuid: 'y', rewardMax: 5 }];
  const { rows } = rankJobs(list, { look: (m) => ({ can: m.uuid === 'y' ? 'likely' : 'no', miss: m.uuid === 'y' ? null : 'rank', near: false }) });
  assert.deepEqual(rows.map((r) => [r.uuid, r.can, r.miss, r.variants]), [['y', 'likely', null, 2]]);
});
test('a title made only of blanks the game fills in is replaced by what the job is', () => {
  assert.equal(titleFor({ title: '~mission(Title) (~mission(Extra))', debug: 'PU_Station_WasteDisposal_Lawful_Stanton2' }), 'Station waste disposal lawful (Stanton 2)');
  assert.equal(titleFor({ title: '~mission(Title)', debug: null }), 'Untitled job');
  assert.equal(titleFor({ title: 'Wanted: [TargetName]', debug: 'x' }), 'Wanted: (target)');
});
test('the danger of a bounty comes from its internal name, and a blank that could be anything is left out', () => {
  const bounty = (debug) => titleFor({ title: 'Verified Bounty: [TargetName] | [Danger]', debug });
  assert.equal(bounty('CB_MG_R_BountyHuntersGuild_Bounty_VeryEasy_Planet'), 'Verified Bounty: (target) | Very Low-Risk Target');
  assert.equal(bounty('MG_S_BountyHuntersGuild_Bounty_Super_Space'), 'Verified Bounty: (target) | Extreme-Risk Target');
  assert.equal(bounty('Something_Else'), 'Verified Bounty: (target)');
  assert.equal(titleFor({ title: '[RaceType] Time Trial: Caplan Circuit' }), 'Time Trial: Caplan Circuit');
  assert.equal(titleFor({ title: 'Supply Re-Up - [Reward]' }), 'Supply Re-Up');
  assert.equal(titleFor({ title: 'Claim #[ClaimNumber]: [Ship] Salvage Rights' }), 'Claim: (ship) Salvage Rights');
});
test('a briefing that says nothing is no briefing', () => {
  const says = (description, title = 'Clean-up') => briefingOf({ title, description });
  for (const text of [null, '', '<= UNINITIALIZED =>', '<= PLACEHOLDER =>', 'N/A', '~mission(Description)', 'Mission description (WIP)', 'Miles Eckhart']) assert.equal(says(text), null, String(text));
  assert.equal(says('Blackbox Request: Senior Investigator Level', 'Blackbox Request: Senior Investigator Level'), null);
  assert.equal(says('Go to [Location|Address] and clean up.'), 'Go to (location) and clean up.');
});

test('a fight on foot is told from one between ships', () => {
  const says = (debug, enemyMin = null, enemyMax = enemyMin) => missionTips({ ...base, debug, enemyMin, enemyMax }).filter((t) => t.from === 'data').map((t) => t.text).join();
  for (const name of ['FoxwellEnforcement_Mercenary_Stanton', 'CFP_Pyro_RegionB_E_ChainElimAll_1Cluster', 'EckhartSecurity_DC_Dupree_Lobby_EliminateSpecific', 'BHG_FPS_Stanton', 'SOO2', 'EckhartSecurity_Defend_H']) assert.equal(says(name, 4), 'You fight on foot here.', name);
  assert.equal(says('FoxwellEnforcement_PAF_EliminateAll'), 'You fight on foot here.', 'the name is enough where nobody counted');
  assert.equal(says('CB_MG_L_NorthRock_Sabotage_Infrastructures_Single_E'), '', 'but a doubtful name is not');
  assert.equal(says('IDS_RecoverEncryptedData_Intro', 47, 49), 'You fight in a ship and on foot here.');
  assert.equal(says('Foxwell_DefendDestructibleEntities_Nyx', 4, 11), 'Expect 4 to 11 ships to appear, counting any you protect.');
  assert.equal(says('Vaughn_Assassination_Nyx', 1), 'Expect one ship to appear.');
  assert.equal(says('Adagio_Salvage_Stanton_Intro', 1), '', 'the one ship is the wreck');
  assert.equal(says('Covalex_Stanton_RecoverCargo', 1), '', 'the one ship is the wreck');
  const { rows } = rankJobs([{ ...base, uuid: 'a', title: 'A', debug: 'SOO2', enemyMin: 31, enemyMax: 31 }, { ...base, uuid: 'b', title: 'B', debug: 'X_ShipAmbush', enemyMin: 3, enemyMax: 5 }], { by: 'name' });
  assert.deepEqual(rows.map((r) => r.fight), ['foot', 'ships']);
});

test('a job goes by the group it has in the game, but mining, salvage and bounties keep their own name', () => {
  const { kindOf } = require('../src/data/missions');
  const { jobKind } = require('../src/data/labels');
  const kind = (type, group) => kindOf({ type, group });
  assert.deepEqual([jobKind('Mercenary'), jobKind('Wikelo'), jobKind('Other')], ['mercenary', null, null], 'Wikelo Emporium, wikelo says nothing');
  assert.deepEqual([kind('Assassination', 'Mercenary'), kind('Hauling', 'Delivery'), kind('Hauling', 'Hauling - Stellar'), kind('Mining', 'Collection'), kind('Salvage', 'Collection'), kind('Bounty Hunter', 'Mercenary'), kind('Investigation', 'Maintenance'), kind('Hauling', undefined), kind(null, null)],
    ['Mercenary', 'Delivery', 'Hauling', 'Mining', 'Salvage', 'Bounty Hunter', 'Maintenance', 'Hauling', null]);
  const jobs = [{ ...base, uuid: 'a', title: 'A', type: 'Assassination', group: 'Mercenary' }, { ...base, uuid: 'b', title: 'B', type: 'Hauling', group: 'Delivery' }];
  assert.deepEqual(rankJobs(jobs, { by: 'name', type: 'Mercenary' }).rows.map((r) => [r.title, r.type]), [['A', 'Mercenary']]);
  assert.deepEqual(['mercenary', 'assassination'].map((query) => rankJobs(jobs, { by: 'name', query }).rows.length), [1, 1], 'both words find it');
});

test('jobs of an event come last, unless somebody asked for them', () => {
  const jobs = [{ ...base, uuid: 'a', title: 'Haul A', rewardMax: 5 }, { ...base, uuid: 'b', title: 'Haul B', rewardMax: 900, event: true }, { ...base, uuid: 'c', title: 'Haul C', rewardMax: 9, older: true }];
  const order = (more) => rankJobs(jobs, { by: 'pay', query: 'haul', ...more }).rows.map((r) => r.uuid).join('');
  assert.deepEqual([order(), order({ eventsLast: true })], ['bac', 'abc']);
});

test('jobs that share a title: the least and the most they pay', () => {
  const fixed = (rewardMax, extra) => ({ rewardMin: null, rewardMax, currency: 'UEC', ...extra });
  const about = (payAbout) => fixed(null, { payAbout });
  assert.equal(payAcross([fixed(700), fixed(700)]), '700 aUEC');
  assert.equal(payAcross([fixed(700), fixed(9000), fixed(null)]), '700 to 9,000 aUEC', 'one without a listed pay says nothing about the others');
  assert.equal(payAcross([about(44000), about(925500), about(69000)]), 'About 44,000 to 925,500 aUEC');
  assert.equal(payAcross([fixed(5000, { rewardMin: 1000 }), fixed(2000)]), '1,000 to 5,000 aUEC');
  assert.equal(payAcross([{ versions: { pay: 200, payMin: 100, payMax: 300 } }, { versions: { pay: 500, payMin: 400, payMax: 600 } }]), '100 to 600 aUEC');
  assert.equal(payAcross([fixed(null), fixed(null)]), 'Pay not listed');
  assert.equal(payAcross([fixed(30, { currency: 'MER' }), fixed(9000)]), '30 prison merits', 'merits and money are not one scale');
});

// --- One row for each name ---
const { claimOf, claimBoard } = require('../src/data/missions');
test('one row for each name of a company, by the version that is best in the order that was chosen', () => {
  const list = [J('quick', 'Order', { rewardMax: 10000, minutes: 10, systems: ['Stanton'] }), J('rich', 'Order', { rewardMax: 20000, minutes: 60, systems: ['Pyro', 'Stanton'] }), J('else', 'Order', { rewardMax: 100, minutes: 1, faction: 'G' })];
  const rows = (by) => rankJobs(list, { by, byName: true }).rows.map((r) => [r.uuid, r.value, r.variants, r.systems, r.also]);
  assert.deepEqual(rows('payHour'), [['quick', 60000, 2, ['Stanton'], ['Pyro']], ['else', 6000, 1, ['Nyx'], []]]);
  assert.deepEqual(rows('pay')[0], ['rich', 20000, 2, ['Pyro', 'Stanton'], []]);
  assert.equal(rankJobs(list, { by: 'pay' }).rows.length, 3, 'without it each pay has a row of its own');
});
test('a name is only left out for want of the number when none of its versions has it', () => {
  const points = (amount) => ({ minutes: 60, reputation: [{ faction: 'F', amount, scope: 'S' }] });
  const list = [J('open', 'Order', { minutes: 60 }), J('shut', 'Order', points(75)), J('less', 'Order', points(50)), J('none', 'Other', { minutes: 60 })];
  const look = (m) => ({ can: m.uuid === 'shut' || m.uuid === 'less' ? 'no' : 'yes', miss: null, near: false, blind: false });
  const got = (o) => { const { rows, counted } = rankJobs(list, { byName: true, look, ...o }); return [counted, rows.map((r) => [r.uuid, r.value, r.variants])]; };
  for (const by of ['rep', 'repHour']) assert.deepEqual(got({ by }), [1, [['shut', 75, 3]]], by);
  assert.deepEqual(got({ by: 'rep', mine: 'can' }), [0, [['open', null, 1], ['none', null, 1]]], 'of those the player can take none gives any, and an empty list helps nobody');
  assert.deepEqual([{ query: 'order' }, { whole: true }].map((o) => got({ by: 'rep', ...o })[1][0]), Array(2).fill(['open', null, 3]), 'where nothing is left out the open one speaks for all');
});
test('of the versions of a name one that is on offer stands first, then one that is open, then the better number, then the surer one', () => {
  const list = [
    J('off', 'Order', { rewardMax: 90, off: true, released: false }), J('old', 'Order', { rewardMax: 80, older: true }), J('shut', 'Order', { rewardMax: 70 }), J('ask', 'Order', { rewardMax: 65 }), J('near', 'Order', { rewardMax: 60 }),
    J('blank', 'Order'), J('likely', 'Order', { rewardMax: 50 }), J('sure', 'Order', { rewardMax: 50 }), J('best', 'Order', { rewardMax: 55 }),
  ];
  const can = { shut: 'no', near: 'no', ask: 'ask', likely: 'likely', best: 'likely' };
  const look = (m) => ({ can: can[m.uuid] ?? 'yes', miss: null, near: m.uuid === 'near', blind: false });
  const order = [];
  for (let left = list; left.length;) { const { rows } = rankJobs(left, { by: 'pay', byName: true, whole: true, look }); assert.equal(rows.length, 1); order.push(rows[0].uuid); left = left.filter((m) => m.uuid !== rows[0].uuid); }
  assert.deepEqual(order, ['best', 'sure', 'likely', 'blank', 'near', 'ask', 'shut', 'old', 'off']);
});
test('versions that are taken in different places can stay apart', () => {
  const list = [J('a', 'Claim', { board: 'guild' }), J('b', 'Claim', { board: 'guild' }), J('c', 'Claim')];
  assert.deepEqual([rankJobs(list, { by: 'name', byName: true }).rows.length, rankJobs(list, { by: 'name', byName: true, apart: (m) => m.board }).rows.map((r) => [r.board, r.variants])], [1, [['guild', 2], [null, 1]]]);
});
test('an hour is money in every order. Whoever knows the way there can count it in, and another star system has to bring clearly more', () => {
  const rep = (amount) => [{ faction: 'F', scope: 'FactionReputation', amount }];
  const list = [J('a', 'Here', { rewardMax: 10000, minutes: 10, reputation: rep(100) }), J('b', 'Far', { rewardMax: 11000, minutes: 10, reputation: rep(300) })];
  assert.deepEqual(['pay', 'payHour', 'rep', 'repHour', 'name'].map((by) => rankJobs(list, { by }).rows.find((r) => r.uuid === 'a').perHour), Array(5).fill(60000));
  const way = { to: 'Pyro VI', system: 'Pyro', minutes: 1, jumps: 1 };
  const hour = (m) => (m.uuid === 'a' ? { perHour: 58000, start: 'unknown', own: true, way: null, rank: 58000 } : { perHour: 60000, start: 'place', own: false, way, rank: 54545 });
  const { rows } = rankJobs(list, { by: 'payHour', hour });
  assert.deepEqual(rows.map((r) => [r.uuid, r.value, r.perHour, r.start, r.own, r.way]), [['a', 58000, 58000, 'unknown', true, null], ['b', 60000, 60000, 'place', false, way]]);
  assert.ok(rows.every((r) => !('rank' in r)), 'what it is ordered by is nobody else\'s business');
});
test('the kinds of a list, each with as many names as stand there once it is picked, and what legal only hides', () => {
  const list = [J('a', 'A', { type: 'Mining' }), J('b', 'B', { type: 'Mining' }), J('b2', 'B', { type: 'Mining', rewardMax: 5 }), J('c', 'C', { type: 'Hauling' }), J('c2', 'C', { type: 'Mining' }), J('d', 'D', { type: 'Salvage', illegal: true }), J('b3', 'B', { type: 'Mining', illegal: true }), J('e', 'E', { type: null })];
  const got = (more) => rankJobs(list, { by: 'name', byName: true, legalOnly: true, ...more });
  assert.deepEqual([got().kinds, got().hidden, got().total], [[{ name: 'Mining', count: 3 }, { name: 'Hauling', count: 1 }], 1, 4], 'B is legal in another version');
  for (const { name, count } of got().kinds) assert.equal(got({ type: name }).total, count);
  assert.deepEqual([got({ type: 'Hauling' }).kinds, got({ type: 'Hauling' }).hidden, got({ type: 'Salvage' }).hidden, got({ legalOnly: false }).hidden], [got().kinds, 0, 1, 0]);
  assert.deepEqual(got({ legalOnly: false }).kinds.map((k) => k.name), ['Mining', 'Hauling', 'Salvage']);
});
test('a list of nothing but switched-off jobs is counted like any other', () => {
  const list = [J('a', 'A', { rewardMax: 5, off: true, released: false }), J('b', 'B', { off: true, released: false })];
  const { rows, counted, total } = rankJobs(list, { by: 'pay', whole: true });
  assert.deepEqual([rows.map((r) => r.uuid), counted, total], [['a', 'b'], 1, 2]);
});
test('a claim tells how hard it is and where, unless its name is another one', () => {
  const says = ['Stanton1 Lawful Salvage - Intro', 'Pyro Region A Lawful Salvage - Very Easy', 'Nyx Lawful Salvage - Easy', 'Nyx Lawful Salvage - Medium', 'Stanton1 Lawful Salvage - Hard', 'Wrecked Ships for Sale', 'Salvage Rights Available: (ship)', 'Terra Lawful Salvage - Easy', 'Nyx Lawful Salvage - Impossible', '', null];
  assert.deepEqual(says.map((title) => Object.values(claimOf(title))), [['Intro', 'Stanton'], ['Very easy', 'Pyro'], ['Easy', 'Nyx'], ['Medium', 'Nyx'], ['Hard', 'Stanton'], ...Array(6).fill([null, null])]);
  assert.deepEqual(Object.keys(claimOf('')), ['level', 'where']);
});
test('claims stand as a board, by how hard they are and where, and the others after them by price. The next one to buy is marked', () => {
  const row = (title, cost, can, systems) => ({ title, cost, can, systems });
  const board = (home, more = []) => claimBoard([row('Nyx Lawful Salvage - Intro', 250, 'likely', ['Nyx']), row('Wrecks', 1000, 'yes', ['Pyro']), row('Rights', 150, 'ask', []), row('Stanton1 Lawful Salvage - Hard', 20000, 'no', ['Stanton']), row('Stanton1 Lawful Salvage - Intro', 500, 'likely', ['Stanton']), ...more], home);
  const names = (list) => list.map((r) => `${r.where ?? r.title} ${r.level ?? ''}`.trim());
  assert.deepEqual(names(board('Stanton')), ['Stanton Intro', 'Nyx Intro', 'Stanton Hard', 'Rights', 'Wrecks']);
  const next = (...args) => names(board(...args).filter((r) => r.next));
  assert.deepEqual([next('Stanton'), next('Pyro'), next('Nyx'), next('Terra')], [['Stanton Intro'], ['Wrecks'], ['Nyx Intro'], ['Nyx Intro']], 'the cheapest that is open where the player is, else anywhere');
  assert.deepEqual(next('Stanton', [row('Stanton1 Lawful Salvage - Very Easy', 300, 'yes', ['Stanton'])]), ['Stanton Very easy']);
  assert.deepEqual([claimBoard([], 'Stanton'), claimBoard([row('Rights', 150, 'ask', [])], 'Stanton')[0].next], [[], false]);
});

// --- The list and the page of a job, from the service ---
const { market, AT, NOW } = require('./market.cjs');
const { mission } = require('./world.cjs');
const { stepsOf } = require('../src/data/steps');
const AREA18 = { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW };
/** One job of a delivery company: so many aUEC in so many minutes. */
const work = (uuid, title, rewardMax, minutes, more) => mission(uuid, title, { faction: 'Covalex', type: 'Delivery', systems: ['Stanton'], rewardMax, minutes, ...more });
function helper(jobs, at = AREA18, more) { const { api } = market({ more: { wikiMissions: jobs, ...more } }); if (at) api.setSettings({ at }); return api; }
const uuids = (list) => list.map((r) => r.uuid);

test('the list of jobs has one row for each name, and the hour that Home shows', () => {
  const api = helper([work('a', 'Order', 45000, 9), work('b', 'Order', 60000, 9, { systems: ['Pyro'], places: ['Pyro VI'] }), work('c', 'Haul', 90000, 30), work('d', 'Order', 1000, 9, { faction: 'Red Wind' })]);
  const { rows, total, counted } = api.missions({ by: 'payHour', mine: 'can' });
  assert.deepEqual(rows.map((r) => [r.uuid, r.perHour, r.variants, r.systems, r.also, r.way]), [['a', 300000, 2, ['Stanton'], ['Pyro'], null], ['c', 180000, 1, ['Stanton'], [], null], ['d', 6667, 1, ['Stanton'], [], null]], 'the one in Pyro: 60,000 in 13 minutes, and a jump away');
  assert.deepEqual(rows.map((r) => [r.uuid, r.perHour]), api.bestJobs().rows.map((r) => [r.uuid, r.perHour]));
  assert.deepEqual([total, counted], [3, 3]);
  const rich = api.missions({ by: 'pay' }).rows.find((r) => r.title === 'Order' && r.from === 'Covalex');
  assert.deepEqual([rich.uuid, rich.value, rich.perHour, rich.start, rich.own, rich.way], ['b', 60000, 276923, 'place', false, { to: 'Pyro VI', system: 'Pyro', minutes: 4, jumps: 1 }], 'who asks for the most pay gets the other version');
  assert.deepEqual(structuredClone(rows), rows);
});
test('a job for another ship says what it needs, and of two versions the one that the ship can do stands there, as on Home', () => {
  const boxes = (scu) => ({ type: 'Hauling', description: `The goods are in ${scu} SCU cargo containers.` });
  const jobs = [work('large', 'Haul', 90000, 10, boxes(32)), work('small', 'Haul', 60000, 10, boxes(8)), work('heavy', 'Heavy haul', 80000, 10, boxes(32)), work('fight', 'Fight', 10000, 10)];
  const api = helper(jobs);
  const list = (a) => a.missions({ by: 'payHour', mine: 'can' }).rows.map((r) => [r.uuid, r.value, r.variants, r.box, r.why, r.unknownBox]);
  assert.deepEqual(list(api), [['heavy', 480000, 1, 32, 'needs a ship for 32 SCU boxes', false], ['small', 360000, 2, 8, null, false], ['fight', 60000, 1, null, null, false]]);
  const { rows, other } = api.bestJobs();
  assert.deepEqual([uuids(rows), uuids(other), other[0].why], [['small', 'fight'], ['heavy'], 'needs a ship for 32 SCU boxes']);
  assert.deepEqual(['heavy', 'small', 'fight'].map((id) => [api.mission(id).box, api.mission(id).why]), [[32, 'needs a ship for 32 SCU boxes'], [8, null], [null, null]]);
  const { api: barge } = market({ ship: 'barge', more: { wikiMissions: jobs } });
  assert.deepEqual(list(barge).map(([id, , , , why, unknown]) => [id, why, unknown]), [['large', null, true], ['heavy', null, true], ['fight', null, false]], 'nobody wrote down how large a box it takes');
  const { api: none } = market({ ship: null, more: { wikiMissions: jobs } });
  assert.deepEqual(list(none).map(([id, , , , why]) => [id, why]), [['large', 'needs a ship for 32 SCU boxes'], ['heavy', 'needs a ship for 32 SCU boxes'], ['fight', null]], 'as long as nobody told a ship');
});
test('a row has the pieces of the rank that is missing first, for a label as short as "430 more points"', () => {
  const ladder = { uuid: 'hh', name: 'Headhunters', scope: 'FactionReputation', ranks: [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 350 }] };
  const api = helper([work('open', 'Open', 1000, 10, { reputation: [{ faction: 'Headhunters', scope: 'FactionReputation', amount: 50 }] }), work('rank', 'Rank', 1000, 10, { faction: 'Headhunters', needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: 'Jr. Contractor', min: 350, max: null }] })], AREA18, { wikiFactions: [ladder] });
  const rank = () => ['open', 'rank'].map((id) => { const { missRank: x } = api.missions({ rest: true }).rows.find((r) => r.uuid === id); return x && [x.name, x.have, x.more]; });
  assert.deepEqual(rank(), [null, ['Jr. Contractor', null, null]]);
  api.setRep('Headhunters|FactionReputation', 100);
  assert.deepEqual(rank(), [null, ['Jr. Contractor', 100, 250]]);
});
test('jobs without the number stand last when the whole list is asked for', () => {
  const api = helper([work('a', 'Paid', 45000, 9), work('b', 'No time', 90000, null), work('c', 'Nothing', null, null)]);
  assert.deepEqual([uuids(api.missions({ by: 'payHour' }).rows), uuids(api.missions({ by: 'payHour', rest: true }).rows)], [['a'], ['a', 'b', 'c']]);
  const { counted, total } = api.missions({ by: 'payHour', rest: true });
  assert.deepEqual([counted, total], [1, 3]);
});
test('jobs by where they are taken', () => {
  const api = helper([work('phone', 'A', 5, 5), work('hall', 'B', 5, 5, { board: 'guild', systems: ['Nyx'] }), work('note', 'C', 5, 5, { board: 'local', systems: ['Nyx'] }), work('there', 'D', 5, 5, { debug: 'SOO2' })]);
  const at = (where) => api.missions({ by: 'name', at: where }).rows.map((r) => [r.uuid, r.at]);
  assert.deepEqual(['mobi', 'guild', 'local', 'spot', 'nowhere'].map(at), [[['phone', 'mobi']], [['hall', 'guild']], [['note', 'local']], [['there', 'spot']], []]);
  assert.deepEqual([at(''), at(7)].map((x) => x.length), [4, 4]);
  assert.deepEqual(['phone', 'hall', 'there'].map((id) => api.mission(id).at), ['mobi', 'guild', 'spot']);
});
test('what is switched off right now has a list of its own', () => {
  const off = { released: false, off: true };
  const api = helper([work('a', 'On', 5, 5), work('b', 'Off', 5, 5, off), work('c', 'Off, no pay', null, null, off), work('d', 'Off, illegal', 9, 5, { ...off, illegal: true })]);
  assert.deepEqual(uuids(api.missions({ by: 'pay' }).rows), ['a']);
  const { rows, total, counted, hidden } = api.missions({ by: 'pay', show: 'off', legalOnly: true });
  assert.deepEqual([uuids(rows), total, counted, hidden], [['b', 'c'], 2, 1, 1]);
  assert.ok(rows.every((r) => r.off));
});
test('the page of a job counts a version once, also one that the list of the wiki holds twice', () => {
  const twice = work('b', 'Order', 60000, 9, { systems: ['Pyro'] });
  const api = helper([work('a', 'Order', 45000, 9), twice, structuredClone(twice)]);
  assert.deepEqual(['a', 'b'].map((id) => [api.mission(id).variants, api.mission(id).also]), [[2, ['Pyro']], [2, ['Stanton']]]);
});
test('of a page that was pasted into the search only the beginning is read', () => {
  const api = helper([work('a', 'Haul to Orison', 5, 5), work('b', 'Bounty', 6, 5)]);
  const found = (q) => uuids(api.missions({ by: 'pay', q }).rows);
  assert.deepEqual([found('haul'), found(`haul${' '.repeat(200)}and all the rest of the page`), found(['haul']), found(null)], [['a'], ['a'], ['b', 'a'], ['b', 'a']]);
});
test('a row and the page of a job say whether its wreck comes with it', () => {
  const wreck = (description) => ({ type: 'Salvage', description });
  const api = helper([work('a', 'Marked', 5, 5, wreck('A derelict ship lies out near [Location].')), work('b', 'Order', 6, 5, wreck('We recommend searching for wreckage at Lagrange points.')), work('c', 'Unsaid', 7, 5, wreck('')), work('d', 'Parcel', 8, 5)]);
  const said = Object.fromEntries(api.missions({ by: 'pay' }).rows.map((r) => [r.uuid, r.wreck]));
  assert.deepEqual(said, { a: true, b: false, c: null, d: null });
  assert.deepEqual(Object.keys(said).map((id) => api.mission(id).wreck), Object.keys(said).map((id) => said[id]));
});
test('a word that is no filter and no number changes nothing, whatever it is called', () => {
  const list = [J('a', 'A', { rewardMax: 9 }), J('b', 'B', { rewardMax: 8 })];
  for (const word of ['constructor', '__proto__', 'nonsense']) {
    assert.deepEqual(rankJobs(list, { mine: word }), rankJobs(list), word);
    const { rows, counted } = rankJobs(list, { by: word });
    assert.deepEqual([rows.map((r) => r.value), counted], [[null, null], 0], word);
  }
});
test('the jobs of an event that runs are in the list, the others only when asked for', () => {
  const api = helper([work('a', 'Usual', 5, 5), work('b', 'Relief', 9, 5, { event: true, debug: 'ORS_1' }), work('c', 'Aid', 7, 5, { event: true, debug: 'CleanAir_1' })]);
  const list = (o) => uuids(api.missions({ by: 'pay', ...o }).rows);
  assert.deepEqual([list(), list({ events: true })], [['a'], ['b', 'c', 'a']]);
  api.setEvent('Orison Relief', true);
  assert.deepEqual([list(), list({ mine: 'can' })], [['b', 'a'], ['b', 'a']]);
  assert.equal(api.you().open.can, api.missions({ mine: 'can' }).total, 'every number of open jobs counts them');
  assert.deepEqual(['a', 'b', 'c'].map((id) => api.mission(id).event), [null, 'Orison Relief', 'Alliance Aid']);
});
test('each row says whether it is one step away, what asks for it, and how much flight is in its hour', () => {
  const needs = (min) => ({ needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: null, min, max: null }], reputation: [{ faction: 'Headhunters', amount: 5, scope: 'FactionReputation' }] });
  const jobs = [work('first', 'Entry', 5000, 5), work('then', 'Then this', 9000, 5, { before: [{ any: ['first'], count: 1, points: false }] }), work('rank', 'Ranked', 9000, 5, needs(800)), work('far', 'Far', 10000, 5, { systems: ['Pyro'] })];
  const { api } = market({ more: { wikiMissions: jobs } });
  const rows = Object.fromEntries(api.missions({ limit: 50 }).rows.map((r) => [r.uuid, r]));
  assert.deepEqual([rows.first.asks, rows.first.now, rows.then.asks, rows.then.now], [1, 1, null, null]);
  assert.deepEqual(Object.values(rows).filter((r) => r.near).map((r) => r.uuid), uuids(api.missions({ mine: 'near' }).rows));
  const ask = api.missions({ mine: 'ask' });
  assert.deepEqual([uuids(ask.rows), ask.total], [['rank'], api.you().open.ask], 'what the player could tell');
  assert.deepEqual([[rows.far.counted, rows.far.guessed], [rows.first.counted, rows.first.guessed]], [[15, true], [0, false]], 'nobody told a place, so the flight to Pyro is a rough one');
});
test('a sentence of the briefing does not end behind a short word', () => {
  assert.deepEqual(brief('Go in. Find the lab where <EM4>Dr. Jorrit</EM4> was the St. Mark lead once. Come back.'), ['Find the lab where Dr. Jorrit was the St. Mark lead once.']);
  assert.deepEqual(brief('They call it <EM4>the old casino. You will find</EM4> it by the light.'), ['They call it the old casino.', 'You will find it by the light.'], 'only as a word of its own');
});
test('odd wishes for the list are no wishes', () => {
  const api = helper([work('a', 'A', 5, 5)]);
  for (const o of [undefined, null, 'x', 7, [], { limit: null }, { q: null, type: null, system: null, at: null, minutes: null, show: null, by: null }, { by: 'nothing' }]) { const got = api.missions(o); assert.ok(Array.isArray(got.rows) && got.total === 1, JSON.stringify(o)); }
});
test('one setting for all lists: legal jobs only, unless somebody asks for the others', () => {
  const gives = { reputation: [{ faction: 'Headhunters', amount: 5, scope: 'FactionReputation' }] };
  const api = helper([work('a', 'Order', 5, 5, gives), work('b', 'Smuggle', 9, 5, { illegal: true, ...gives }), work('c', 'Strip it', 7, 5, { type: 'Salvage', illegal: true })]);
  const lists = (o) => [api.missions({ by: 'pay', ...o }).rows, api.salvage(o).jobs.rows, api.repPlan('Headhunters|FactionReputation', o).jobs].map((list) => uuids(list).sort());
  const [legal, all] = [[['a'], [], ['a']], [['a', 'b', 'c'], ['c'], ['a', 'b']]];
  assert.deepEqual([lists(), lists({ legalOnly: false }), lists({ legalOnly: 'no' })], [legal, all, legal]);
  api.setSettings({ legalOnly: false });
  assert.deepEqual([lists(), lists({ legalOnly: true })], [all, legal]);
});
test('the page of a job: its steps, its hour, what it pays, and how many wait for it', () => {
  const wait = (uuid, title, more) => work(uuid, title, 5000, 5, { before: [{ any: ['far'], count: 1, points: false }], ...more });
  const api = helper([
    work('far', 'Haul to the ruin', 65000, 9, { type: 'Hauling', group: 'Hauling', systems: ['Pyro'], places: ['Pyro VI'], cost: 5000, description: 'Load up with a handheld tractor beam, in 8 SCU cargo containers.' }),
    work('far2', 'Haul to the ruin', 70000, 9, { type: 'Hauling', systems: ['Pyro'] }), wait('next', 'Then this'), wait('rank', 'Then that', { needs: [{ faction: 'Headhunters', scope: 'FactionReputation', name: 'Jr. Contractor', min: 800, max: null }], reputation: [{ faction: 'Headhunters', amount: 5, scope: 'FactionReputation' }] }),
  ]);
  const m = api.mission('far');
  assert.deepEqual([m.net, m.about, m.rough, m.pay, m.cost], [60000, false, false, '65,000 aUEC', 5000]);
  assert.deepEqual([m.perHour, m.start, m.own, m.way, m.box, m.at, m.variants], [276923, 'place', false, { to: 'Pyro VI', system: 'Pyro', minutes: 4, jumps: 1 }, 8, 'mobi', 2]);
  assert.deepEqual(m.steps.map((s) => [s.draw, s.big, s.small]), [['fly', 'Fly to Pyro VI', '4 min, one jump'], ['take', 'Take the job there', 'F1, Contracts, Hauling'], ['crate', 'Load boxes of 8 SCU', 'with a handheld tractor beam'], ['crate', 'Hand it over', 'where the contract says']]);
  assert.deepEqual([m.opens.count, m.opens.asks, m.opens.now, uuids(m.opens.rows).sort()], [2, 2, 1, ['next', 'rank']], 'both ask for it, and one of them for a rank as well');
  assert.deepEqual(structuredClone(m), m);
});
test('all star systems of a job can be named, in the list and on its page: those of the version that stands there, and those of the others', () => {
  const guard = (uuid, systems, more) => work(uuid, 'Guard', 5000, 5, { systems, ...more });
  const api = helper([guard('best', ['Stanton'], { rewardMax: 9000 }), guard('two', ['Pyro', 'Stanton']), guard('dark', ['Nyx'], { illegal: true }), guard('gone', ['Terra'], { off: true, released: false }), guard('other', ['Nyx'], { faction: 'Red Wind' })]);
  const row = (o) => { const r = api.missions({ by: 'pay', ...o }).rows.find((x) => x.uuid === 'best'); return [r.systems, r.also]; };
  const page = (id = 'best') => { const { systems, also } = api.mission(id); return [systems, also]; };
  assert.deepEqual([row(), page(), page('two')], [[['Stanton'], ['Pyro']], [['Stanton'], ['Pyro']], [['Pyro', 'Stanton'], []]], 'what is hidden or switched off names none');
  api.setSettings({ legalOnly: false });
  assert.deepEqual([row(), page()], Array(2).fill([['Stanton'], ['Pyro', 'Nyx']]));
});
test('the page of a job as long as nobody told a place: no minutes, and no jump', () => {
  const api = helper([work('far', 'Haul', 65000, 9, { systems: ['Pyro'], places: ['Pyro VI'] }), work('there', 'Fight', 65000, 9, { type: 'Mercenary', systems: ['Pyro'] })], null);
  const [far, there] = ['far', 'there'].map((id) => api.mission(id));
  assert.deepEqual([far.steps[0], there.steps[1]], [{ draw: 'fly', big: 'Fly to Pyro VI', small: null }, { draw: 'fly', big: 'Fly to Pyro', small: null }]);
  assert.deepEqual([far.way, there.way], [{ to: 'Pyro VI', system: 'Pyro', minutes: null, jumps: null }, null]);
  const here = helper([work('there', 'Fight', 65000, 9, { type: 'Mercenary', systems: ['Pyro'] })]).mission('there');
  assert.equal(here.steps[1].small, 'one jump away');
  assert.ok(stepsOf({}).steps.length > 1);
  assert.deepEqual(['nobody', null, undefined, {}, 7].map((id) => api.mission(id)), Array(5).fill(null));
});
test('claims to buy: how hard and where they are, each board for itself', () => {
  const claim = (uuid, title, cost, more) => mission(uuid, title, { faction: 'Adagio Holdings', type: 'Salvage', systems: ['Stanton'], cost, ...more });
  const api = helper([claim('a', 'Stanton1 Lawful Salvage - Intro', 500), claim('b', 'Salvage Rights Available: [Ship]', 5000, { board: 'guild', systems: ['Nyx'] }), claim('c', 'Salvage Rights Available: [Ship]', 150, { board: 'guild', systems: ['Nyx'] }), claim('d', 'Salvage Rights Available: [Ship]', 150, { systems: [] }), claim('e', 'Stanton1 Lawful Salvage - Hard', 20000), mission('f', 'No claim', { rewardMax: 5 })]);
  const { claims } = api.salvage();
  assert.deepEqual(claims.map((c) => [c.uuid, c.level, c.where, c.cost, c.variants, c.next]), [['a', 'Intro', 'Stanton', 500, 1, true], ['e', 'Hard', 'Stanton', 20000, 1, false], ['c', null, null, 150, 2, false], ['d', null, null, 150, 1, false]], 'of two that are alike the cheaper one stands there');
});
test('a job that comes only once does not say so when others of the same name go on after it', () => {
  const { withRepeats, comesOnce } = require('../src/data/missions');
  const m = (uuid, more) => work(uuid, 'Courier needed', 5000, 5, { systems: ['Stanton'], ...more });
  const intro = m('intro', { onceOnly: true });
  const after = (more) => m('next', { before: [{ any: ['intro', 'x'], count: 1, points: false }], hasPrerequisites: true, ...more });
  const says = (...jobs) => comesOnce(withRepeats(jobs)[0]);
  assert.deepEqual([says(intro), says(intro, after())], [true, false]);
  assert.deepEqual([after({ onceOnly: true }), after({ systems: ['Pyro'] }), after({ illegal: true }), after({ board: 'guild' }), after({ faction: 'Other' }), after({ before: [{ any: ['intro', 'x'], count: 2, points: false }] }), after({ before: [{ any: ['x'], count: 1, points: false }] })].map((x) => says(intro, x)), Array(7).fill(true), 'once too, elsewhere, against the law, on another board, from somebody else, after more of them, after something else');
  const api = helper([intro, after()]);
  assert.deepEqual([api.missions({ by: 'pay' }).rows.map((r) => r.onceOnly), api.mission('intro').check.checks.filter((c) => c.kind === 'once').map((c) => [c.state, c.text])], [[false], [['ok', 'The first one comes only once']]]);
});
