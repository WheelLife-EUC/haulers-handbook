const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const temp = require('./temp.cjs');
const path = require('node:path');
const { BUILT_IN, goalGiving } = require('../src/data/goals-builtin');
const { goalFrom, headOf, standOf, hangarClock, nextHangarWindows, hangarSync } = require('../src/data/goals');
const { createBook } = require('../src/data/book');
const { patched, mission } = require('./world.cjs');
const file = () => path.join(temp(), 'notebook.json');
const MIN = 60000;

test('every built-in goal has steps, a source with a link, and unique step ids', () => {
  assert.ok(BUILT_IN.length >= 8);
  assert.ok(BUILT_IN.some((g) => /worm/i.test(`${g.title} ${g.summary}`)));
  for (const g of BUILT_IN) {
    assert.ok(g.steps.length >= 3, g.id);
    assert.equal(new Set(g.steps.map((s) => s.id)).size, g.steps.length, g.id);
    assert.ok(g.sources.length && g.sources.every((s) => /^https:\/\//.test(s.url) && s.label), g.id);
    assert.ok(g.steps.every((s) => s.text.trim()), g.id);
  }
  assert.equal(new Set(BUILT_IN.map((g) => g.id)).size, BUILT_IN.length);
});
test('every goal shows up on the Goals screen, says when its sources are from, and opens only screens that exist', () => {
  const screens = ['progress', 'search', 'missions', 'trade', 'ships', 'blueprints', 'mining', 'salvage', 'reputation', 'places', 'guides'];
  for (const g of BUILT_IN) {
    assert.ok(['Starting out', 'Getting ahead', 'Endgame', 'Any time'].includes(g.level), g.id);
    assert.ok(g.steps.every((s) => !s.go || screens.includes(s.go.screen)), g.id);
    for (const s of g.sources) assert.ok(/20\d\d|patch \d|no date/.test(s.note) || /game data|UEX/.test(s.label), `${g.id}: ${s.label} has no date`);
  }
});
test('the goals know what patch 5.0 changed', () => {
  const goal = (id) => BUILT_IN.find((g) => g.id === id);
  const words = (g) => JSON.stringify(g);
  assert.match(goal('exec-hangar').rewards[0], /^One of nine ships.*M80/);
  assert.doesNotMatch(words(goal('exec-hangar')), /\d%/, 'nobody official gives the odds');
  assert.match(words(goal('worm').steps.find((s) => s.id === 'carry')), /hour/);
  assert.match(words(goal('first-bounty')), /5\.0/);
  const nyx = goal('nyx-contracts');
  assert.equal(nyx.level, 'Starting out');
  for (const guild of ['Interstellar Transport Guild', 'Mercenary Guild', 'United Resource Workers']) assert.match(words(nyx), new RegExp(guild));
  assert.deepEqual(goal('pelican').steps.filter((s) => s.unit === 'points').map((s) => s.need), [4800, 5050, 5050]);
});
test('a thing that no shop, no job and no crate has names the goal that gives it', () => {
  const by = (names) => names.map((name) => goalGiving(name)?.id ?? null);
  assert.deepEqual(goalGiving('Carinite'), { id: 'align-mine', title: 'Fire the orbital laser (Align & Mine)' });
  assert.deepEqual(by(['Carinite (Pure)', 'Saldynium (Ore)', 'Jaclium (Ore)', 'Irradiated Valakkar Fang (Apex)', 'Irradiated Valakkar Pearl (Grade AAA)', 'Vanduul Plating', 'Vanduul Metal', 'Boomtube Rocket Launcher', 'Yormandi Eye', 'Yormandi Tongue', 'DCHS-05 Orbital Positioning Comp-Board']),
    ['align-mine', 'align-mine', 'align-mine', 'worm', 'worm', 'tech-smugglers', 'tech-smugglers', 'tech-smugglers', 'project-hyperion', 'project-hyperion', 'exec-hangar']);
  assert.deepEqual(by(['Irradiated Valakkar Fang (Juvenile)', 'Hadanite', 'Jaclium', 'Boomtube Rocket', 'ASD Secure Drive', '', null, undefined]), Array(8).fill(null), 'smaller Valakkar, dug by hand elsewhere, refined, in shops, from a job');
  for (const g of BUILT_IN) for (const name of g.gives ?? []) assert.equal(BUILT_IN.filter((x) => x.gives?.includes(name)).length, 1, `${name}: one goal for one thing`);
});
test('ticks are kept between runs', () => {
  const f = file();
  createBook(f).tick('worm', 's1', true);
  assert.deepEqual(createBook(f).get().ticks.worm, ['s1']);
  createBook(f).tick('worm', 's1', false);
  assert.deepEqual(createBook(f).get().ticks.worm, []);
});
test('a damaged notebook is set aside, never overwritten', () => {
  const f = file();
  fs.writeFileSync(f, '{"goals": [{"title": "My go');
  const book = createBook(f);
  assert.deepEqual(book.get().goals, []);
  book.addGoal({ title: 'New' });
  const kept = fs.readdirSync(path.dirname(f)).find((n) => /damaged/.test(n));
  assert.match(fs.readFileSync(path.join(path.dirname(f), kept), 'utf8'), /My go/);
});
test('own goals: add, count up, finish, delete', () => {
  const book = createBook(file());
  const g = book.addGoal({ title: 'Buy a Prospector', steps: [{ text: 'Save up', need: 3 }, { text: 'Buy it' }] });
  book.count(g.id, g.steps[0].id, 2);
  assert.equal(book.get().goals[0].steps[0].have, 2);
  assert.equal(book.get().goals[0].steps[0].done, false);
  book.count(g.id, g.steps[0].id, 9);
  assert.equal(book.get().goals[0].steps[0].have, 3, 'never past what is needed');
  assert.equal(book.get().goals[0].steps[0].done, true);
  book.addStep(g.id, 'Name it');
  assert.equal(book.get().goals[0].steps.length, 3);
  book.removeStep(g.id, g.steps[1].id);
  assert.equal(book.get().goals[0].steps.length, 2);
  book.removeGoal(g.id);
  assert.deepEqual(book.get().goals, []);
});
test('an empty goal title is refused', () => {
  assert.throws(() => createBook(file()).addGoal({ title: '   ' }), /name/i);
});
test('a goal from a blueprint lists the materials and how to unlock it', () => {
  const g = goalFrom('blueprint', { uuid: 'b', name: 'Omnisky III Cannon', time: '9 minutes', isDefault: false, missionCount: 2, ingredients: [{ name: 'Agricium', scu: 0.36 }, { name: 'Hadanite', count: 7 }] });
  assert.equal(g.title, 'Craft Omnisky III Cannon');
  assert.equal(g.steps[0].text, 'Unlock the blueprint: 2 jobs can give it');
  assert.deepEqual(g.steps.slice(1, 3).map((s) => [s.text, s.need, s.unit]), [['Agricium', 0.36, 'SCU'], ['Hadanite', 7, '']]);
});
test('a goal from a Wikelo trade counts what he wants', () => {
  const g = goalFrom('wikelo', { uuid: 'w', title: 'Make ATLS shoot', wants: [{ name: 'Wikelo Favor', count: 2 }, { name: 'Quantainium', scu: 36 }], gives: [{ name: 'Argo ATLS IKTI', count: 1 }] });
  assert.match(g.title, /Argo ATLS IKTI/);
  assert.deepEqual(g.steps.slice(0, 2).map((s) => [s.need, s.unit]), [[2, ''], [36, 'SCU']]);
});
test('a goal from a trade with a random prize promises no certain thing', () => {
  const g = goalFrom('wikelo', { uuid: 'w', title: 'Wikelo Arrive to System', wants: [], gives: [{ name: 'Hat' }, { name: 'Shirt' }], sets: [{ rare: false, items: [] }] });
  assert.equal(g.title, 'Get a random prize from Wikelo');
});
test('a goal from something with a price says how much and where', () => {
  const g = goalFrom('entry', { id: 's', kind: 'ship', name: 'Gladius', buy: [{ price: 2381400, shop: 'New Deal', place: 'Lorville', system: 'Stanton' }] });
  assert.deepEqual(g.steps.map((s) => s.text), ['Save up 2,381,400 aUEC', 'Buy it for 2,381,400 aUEC in Lorville, Stanton (New Deal)']);
  const at = (o) => goalFrom('entry', { id: 'i', kind: 'item', name: 'Gun', buy: [{ price: 9, ...o }] }).steps[1].text;
  assert.equal(at({ shop: 'Guns - Orbituary', place: 'Orbituary, Bloom', system: 'Pyro' }), 'Buy it for 9 aUEC in Orbituary, Bloom, Pyro (Guns)', 'the place is not said twice');
  assert.equal(at({ shop: 'Fallow Field', place: 'Fallow Field, Pyro IV', system: 'Pyro' }), 'Buy it for 9 aUEC in Fallow Field, Pyro IV');
  assert.equal(at({ shop: 'Some Shop', place: null, system: null }), 'Buy it for 9 aUEC in Some Shop');
  // The place and the counter are called as everywhere else in the helper.
  const said = (o) => at({ system: 'Stanton', ...o }).replace('Buy it for 9 aUEC in ', '');
  assert.deepEqual([said({ shop: 'Admin - HUR-L1', place: 'HUR-L1 Green Glade Station, Hurston' }), said({ shop: 'TDD - Trade and Development Division - Area 18', place: 'Area 18, ArcCorp' }), said({ shop: 'CenterMass - IO North Tower - Area 18', place: 'Area 18, ArcCorp' })],
    ['HUR-L1, Hurston, Stanton (Admin office)', 'Area 18, ArcCorp, Stanton (TDD)', 'Area 18, ArcCorp, Stanton (CenterMass, IO North Tower)']);
  assert.equal(said({ source: 'CStone', shop: 'Plaza - IO-North tower - Centermass', place: 'Area 18, ArcCorp' }), 'Area 18, ArcCorp, Stanton (Centermass, IO-North tower)', 'this list writes from the outside in');
});
test('a goal from something names the shop that its own page names, if that is handed in', () => {
  const x = { id: 'i', kind: 'item', name: 'Gun', buy: [{ price: 7, shop: 'Guns - Checkmate', place: 'Checkmate, Monox', system: 'Pyro' }, { price: 9, shop: 'CenterMass - Area 18', place: 'Area 18, ArcCorp', system: 'Stanton' }] };
  const steps = (offer) => goalFrom('entry', { ...x, offer }).steps.map((s) => s.text);
  assert.deepEqual(steps(x.buy[1]), ['Save up 9 aUEC', 'Buy it for 9 aUEC in Area 18, ArcCorp, Stanton (CenterMass)'], 'not the lowest price of the list');
  assert.deepEqual(steps({ ...x.buy[1], old: true }), ['Save up about 9 aUEC', 'Buy it for about 9 aUEC in Area 18, ArcCorp, Stanton (CenterMass)'], 'nobody has looked for two months');
  assert.deepEqual(steps(null), ['Find out where to get it. No shop is listed.']);
});
test('a goal from something no shop sells says how else to get it', () => {
  const steps = (x) => goalFrom('entry', { id: 'i', kind: 'item', name: 'Thing', buy: [], ...x }).steps.map((s) => [s.text, ...(s.tips ?? [])]);
  assert.deepEqual(steps({}), [['Find out where to get it. No shop is listed.']]);
  assert.deepEqual(steps({ ore: 'quantainium' }), [['Mine it. Where it is found stands under Mining and salvage, Ores.']]);
  assert.deepEqual(steps({ blueprint: { isDefault: false }, prizeFor: [{ title: 'Make ATLS shoot' }], lootable: true }),
    [['Craft it. You need the blueprint first, and its page lists the parts.', 'Or get it from Wikelo for "Make ATLS shoot".', 'Or find it as loot.']]);
  assert.deepEqual(steps({ prizeFor: [{ title: 'A' }, { title: 'B' }] }), [['Get it from Wikelo for "A" or "B".']]);
  assert.deepEqual(steps({ lootable: true }), [['Find it as loot. No shop is listed.']]);
  assert.deepEqual(steps({ blueprint: { isDefault: true }, buy: [{ price: 5, shop: 'S', place: 'P', system: 'Nyx' }] })[1], ['Buy it for 5 aUEC in P, Nyx (S)', 'Or craft it. You have the blueprint from the start, and its page lists the parts.']);
});
test('hangar clock: charging, open, dark, and round again', () => {
  const at = (m) => hangarClock(0, m * MIN);
  assert.deepEqual([at(0).phase, at(0).green, at(0).red], ['charging', 0, 5]);
  assert.deepEqual([at(50).green, at(50).red], [2, 3]);
  assert.equal(at(50).changesIn, 70 * MIN);
  assert.deepEqual([at(120).phase, at(120).green], ['open', 5]);
  assert.deepEqual([at(133).green, at(133).changesIn], [4, 47 * MIN]);
  assert.equal(at(182).phase, 'dark');
  assert.equal(at(185).phase, 'charging');
  assert.equal(at(185 * 3 + 121).phase, 'open');
  assert.equal(hangarClock(null, 5), null);
});
test('next openings are listed ahead of time', () => {
  const w = nextHangarWindows(0, 130 * MIN, 3);
  assert.deepEqual(w.map((x) => [x.from / MIN, x.to / MIN]), [[120, 180], [305, 365], [490, 550]]);
  const first = (now) => nextHangarWindows(0, now * MIN, 1)[0].from / MIN;
  assert.deepEqual([first(179), first(180), first(-10), nextHangarWindows(500 * MIN, 130 * MIN, 1)[0].from / MIN], [120, 305, -65, 250], 'it counts until it shuts, and a start may lie ahead');
});
test('a moment that no clock shows has no openings, and asking for it does not hang', () => {
  for (const start of [1e25, 1e300, -1e300, 8.65e15, NaN, Infinity, null, undefined, '5']) assert.deepEqual([nextHangarWindows(start, Date.UTC(2026, 11, 24), 3), hangarClock(start, 0)], [[], null], String(start));
});

test('syncing the clock from what the lights just did', () => {
  const now = 1000 * MIN;
  const phaseAt = (start, plus = 0) => { const c = hangarClock(start, now + plus * MIN); return [c.phase, c.green]; };
  assert.deepEqual(phaseAt(hangarSync('allRed', 0, now)), ['charging', 0]);
  assert.deepEqual(phaseAt(hangarSync('turnedGreen', 2, now)), ['charging', 2]);
  assert.deepEqual(phaseAt(hangarSync('turnedGreen', 5, now)), ['open', 5]);
  assert.deepEqual(phaseAt(hangarSync('wentOff', 3, now)), ['open', 3]);
  assert.deepEqual(phaseAt(hangarSync('wentOff', 0, now)), ['dark', 0]);
  assert.equal(hangarClock(hangarSync('turnedGreen', 2, now), now).changesIn, 72 * MIN);
  assert.equal(hangarSync('nonsense', 2, now), null);
});
test('the notebook also keeps blueprints owned, rep, pinned things and the hangar clock', () => {
  const f = file();
  const book = createBook(f);
  book.setOwned('bp1', true); book.setOwned('bp2', true); book.setOwned('bp1', false);
  book.setRep('Foxwell|FactionReputation', 900);
  book.setRep('X|Y', 'abc');
  book.pin('entry1', true);
  book.setHangar(5);
  book.setNotes('sell fangs');
  const got = createBook(f).get();
  assert.deepEqual([got.owned, got.rep, got.pins, got.hangar, got.notes], [['bp2'], { 'Foxwell|FactionReputation': 900 }, ['entry1'], 5, 'sell fangs']);
});
test('a goal from a mission keeps its tips as steps', () => {
  const g = goalFrom('mission', { uuid: 'm', title: 'Clear the base', faction: 'Foxwell', tips: ['Bring ballistic weapons', 'Costs 500 aUEC'] });
  assert.deepEqual(g.steps.map((s) => s.text), ['Accept it from Foxwell', 'Bring ballistic weapons', 'Costs 500 aUEC', 'Finish the job']);
});
test('a goal from a rank says how many points and the best jobs', () => { // critic 31: one word for one thing, "points"
  const g = goalFrom('rank', { faction: 'Foxwell', label: 'Standing', next: { name: 'Contractor', min: 2200 }, need: 1300, rep: 900, jobs: [{ title: 'Big strike', gain: 400, runs: 4 }] });
  assert.equal(g.title, 'Reach Contractor with Foxwell');
  assert.deepEqual([g.steps[0].text, g.steps[0].need, g.steps[0].have, g.steps[0].unit], ['Standing points', 2200, 900, 'points']);
  assert.deepEqual([g.steps.length, g.steps[0].tips], [1, ['Big strike: 400 points, about 4 jobs if you only do this']], 'the jobs are ways to get there, not things to tick off');
});
test('the jobs named in a goal for a rank are those open to the player, if there are any', () => {
  const job = (title, more) => ({ title, gain: 100, runs: 13, can: 'yes', ...more });
  const tips = (...jobs) => goalFrom('rank', { faction: 'F', label: 'Standing', next: { name: 'R', min: 1300 }, need: 1300, rep: 0, jobs }).steps[0].tips;
  assert.deepEqual(tips(job('A', { can: 'no' }), job('B'), job('C', { runs: null }), job('D', { can: 'ask' }), job('E', { runs: 1 })), ['B: 100 points, about 13 jobs if you only do this', 'C: 100 points, but it comes only once', 'E: 100 points, about 1 job']);
  assert.deepEqual(tips(job('A', { can: 'no' }), job('D', { can: 'ask' })), ['D: 100 points, about 13 jobs if you only do this'], 'nothing is sure, so what may be open');
  assert.deepEqual(tips(job('A', { can: 'no' })), []);
  assert.deepEqual(tips(job('A', { pay: 1 }), job('A', { pay: 2 }), ...['B', 'C', 'D', 'E'].map((x) => job(x))).map((t) => t[0]), ['A', 'B', 'C', 'D'], 'two that differ only in what they pay read the same');
});
test('a goal keeps the tips of its steps', () => {
  const f = file();
  createBook(f).addGoal({ title: 'T', steps: [{ text: 'a', tips: ['one', 7, '', 'x'.repeat(900)] }, { text: 'b' }, { text: 'c', tips: 'no list' }] });
  const [a, b, c] = createBook(f).get().goals[0].steps;
  assert.deepEqual([a.tips[0], a.tips.length, a.tips[1].length <= 300, b.tips, c.tips], ['one', 2, true, undefined, undefined]);
});

// --- Steps that ask for a rank ---
const climb = (steps, more = {}) => ({ id: 'g', title: 'Climb', steps, ...more });
const VET = { who: 'Hockrow Agency', name: 'Veteran Contractor' };
const on = (have, need = 4800) => () => ({ id: 'Hockrow Agency|FactionReputation', need, have });
const only = (goal) => goal.steps.map((s) => [s.have, s.need, s.done, !!s.follows]);

test('a step without a rank stands as the player ticked it', () => {
  const steps = [{ id: 'a', text: 'Go' }, { id: 'b', text: 'Count', need: 3, have: 1, unit: '', done: false }];
  assert.deepEqual(standOf(climb(steps), { ticks: ['a'], ladder: on(9000) }).steps.map((s) => s.done), [true, false]);
  assert.deepEqual(standOf(climb([{ ...steps[0], done: true }, steps[1]])).steps, [{ ...steps[0], done: true, head: 'Go' }, { ...steps[1], head: 'Count' }], 'one of their own keeps what stands in the notebook');
});
test('a headline is the text of a step up to its first full stop or colon after at least four words', () => {
  assert.equal(headOf('Pyro IV: go to one of the ten Farro Data Centers. Take a friend.'), 'Pyro IV: go to one of the ten Farro Data Centers');
  assert.equal(headOf('Rent a Nomad there: it carries a ROC.'), 'Rent a Nomad there');
  assert.equal(headOf('Take it. Then go.'), 'Take it. Then go');
  assert.equal(headOf('Sell 1.2 SCU of gems at HDMS-Ryder.'), 'Sell 1.2 SCU of gems at HDMS-Ryder', 'a point inside a number ends nothing');
  assert.equal(headOf('Do "New Defense Contract: (target) Elimination" first. It opens this one.'), 'Do "New Defense Contract: (target) Elimination" first', 'a colon inside a name ends nothing');
  assert.equal(headOf('Take the job “Nine Tails: get out of here now. Please”: it pays best.'), 'Take the job “Nine Tails: get out of here now. Please”');
  assert.equal(headOf('Fit a barrel of 5" or more: it reaches farther.'), 'Fit a barrel of 5" or more', 'a mark that never closes is none');
  assert.equal(headOf('Where is it all?'), 'Where is it all?');
  assert.equal(headOf(''), '');
});
test('every built-in step has a headline of 90 letters or fewer, and where one was written by hand the text would be too long', () => {
  const all = BUILT_IN.flatMap((g) => standOf(g, { ticks: [] }).steps.map((s) => ({ s, own: g.steps.find((x) => x.id === s.id).head, id: `${g.id}/${s.id}` })));
  for (const { s, own, id } of all) assert.ok(s.head && s.head.length <= 90 && !/\.$/.test(s.head) && (!own || headOf(s.text).length > 90), `${id}: ${s.head}`);
  assert.equal(all.filter((x) => x.own).length, 13);
});
test('the present step of a goal is the first open one that is not optional', () => {
  const next = (goal, ticks) => standOf(goal, { ticks }).next?.id ?? null;
  const worm = BUILT_IN.find((g) => g.id === 'worm');
  assert.deepEqual([worm.steps[1].id, worm.steps[1].optional], ['maint', true]);
  assert.equal(next(worm, [worm.steps[0].id]), 'card');
  const g = climb([{ id: 'a', text: 'Go' }, { id: 'b', text: 'Or so', optional: true }, { id: 'c', text: 'And back' }]);
  assert.deepEqual([[], ['a'], ['a', 'c'], ['c'], ['a', 'b', 'c']].map((ticks) => next(g, ticks)), ['a', 'c', 'b', 'a', null]);
});
test('a step that asks for a rank follows the standing of the player', () => {
  const g = climb([{ id: 'r', text: 'Get to Veteran Contractor.', need: 5800, unit: 'points', rank: VET }]);
  assert.deepEqual(only(standOf(g, { ticks: [], ladder: on(1200) })), [[1200, 4800, false, true]], 'the number is that of today, not the one that was written down');
  assert.deepEqual(only(standOf(g, { ticks: [], ladder: on(4800) })), [[4800, 4800, true, true]]);
  assert.deepEqual(only(standOf(g, { ticks: ['r'], ladder: on(9000) })), [[4800, 4800, true, true]]);
  assert.deepEqual(only(standOf(g, { ticks: ['r'], ladder: on(100) })), [[100, 4800, false, true]], 'the rank they have now counts, not an old tick');
  assert.deepEqual(only(standOf(g, { ticks: [], ladder: on(-1) })), [[0, 4800, false, true]], 'hostile is not less than nothing here');
});
test('nobody knows the standing: the tick counts, and the number needed is still that of today', () => {
  const g = climb([{ id: 'r', text: 'Get to Veteran Contractor.', need: 5800, unit: 'points', rank: VET }]);
  assert.deepEqual(only(standOf(g, { ticks: [], ladder: on(null) })), [[undefined, 4800, false, false]]);
  assert.deepEqual(only(standOf(g, { ticks: ['r'], ladder: on(null) })), [[undefined, 4800, true, false]]);
  assert.deepEqual(only(standOf(g, { ticks: ['r'], ladder: () => null })), [[undefined, 5800, true, false]], 'the ranks of that company are not in the data');
});
test('a step that asks for more than the rank is ticked by the player', () => {
  const g = climb([{ id: 'r', text: 'Get there and take the job.', need: 4800, unit: 'points', rank: VET, more: true }]);
  assert.deepEqual(only(standOf(g, { ticks: [], ladder: on(9000) })), [[4800, 4800, false, true]]);
  assert.deepEqual(only(standOf(g, { ticks: ['r'], ladder: on(9000) })), [[4800, 4800, true, true]]);
});
test('a goal counts as begun only if the player began it', () => {
  const g = climb([{ id: 'r', text: 'Rank', need: 5, unit: 'points', rank: VET }, { id: 'b', text: 'More' }]);
  assert.equal(standOf(g, { ticks: [], ladder: on(9000) }).begun, false, 'a rank they have anyway is no start');
  assert.equal(standOf(g, { ticks: ['b'], ladder: on(9000) }).begun, true);
  assert.equal(standOf(g, { ticks: ['gone'] }).begun, false, 'a tick for a step that no longer exists');
  assert.equal(standOf(g).begun, true, 'their own goals are always in hand');
  assert.deepEqual([standOf(g, { ticks: [], started: 5 }).begun, standOf(g, { ticks: ['b'], started: 0, touched: 0 }).begun, standOf(g, { ticks: ['b'], started: 0, touched: 9 }).begun], [true, false, true], 'or put it back, until they tick the next step');
});
test('every built-in step with points names its rank, and says whether there is more to it', () => {
  const steps = BUILT_IN.flatMap((g) => g.steps.map((s) => ({ g, s }))).filter(({ s }) => s.unit === 'points' || s.rank);
  assert.ok(steps.length > 10);
  for (const { g, s } of steps) {
    assert.ok(s.rank?.who && s.rank.name && s.need > 0 && s.unit === 'points', `${g.id} ${s.id}`);
    assert.ok(s.text.includes(s.rank.name), `${g.id} ${s.id}: the text doesn't name the rank`);
    const rest = s.text.slice(s.text.indexOf(s.rank.name) + s.rank.name.length);
    assert.equal(!!s.more, !/^( with (the )?[A-Z][\w ]+)?\.$/.test(rest), `${g.id} ${s.id}: "${rest}"`);
  }
});
test('no goal says "rep", and none names a page of the old window', () => {
  const words = (x, at) => (typeof x === 'string' ? [`${at}: ${x}`] : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (['go', 'sources'].includes(k) ? [] : words(v, `${at}.${k}`))) : []);
  assert.deepEqual(BUILT_IN.flatMap((g) => words(g, g.id)).filter((x) => /\brep\b(?! app)|reputation|\b(?:Ships|Missions|Mining|Trade|Goals|Places) (?:page|screen)\b|Items and cargo/i.test(x)), [], 'only the Rep app of the game is called so');
  assert.deepEqual(BUILT_IN.find((g) => g.id === 'first-trade').steps.flatMap((s) => [s.text, ...(s.tips ?? [])]).filter((x) => /\broutes?\b/.test(x)), [], 'the pages call it a run');
});
test('a ready-made goal spells a place like the rest of the window: "Area 18", not as the game writes it', () => {
  assert.deepEqual(BUILT_IN.flatMap((g) => [g.title, g.summary, g.where, ...g.steps.flatMap((s) => [s.text, s.head, ...(s.tips ?? [])])]).filter((x) => /\p{Ll}\d/u.test(x)), []);
});
test('a goal for a rank that was kept while the helper still said "rep" reads like a new one', () => {
  const tips = ['Big strike: 400 rep, about 4 runs if you only do this', 'Small one: 50 rep, about 1 run if you only do this', 'First one: 10 rep, but it comes only once'];
  const [s] = standOf(climb([{ id: 's0', text: 'Hauling rep', need: 950, have: 620, unit: 'rep', tips, done: false }])).steps;
  assert.deepEqual([s.text, s.head, s.unit, s.have, s.tips], ['Hauling points', 'Hauling points', 'points', 620, ['Big strike: 400 points, about 4 jobs if you only do this', 'Small one: 50 points, about 1 job', 'First one: 10 points, but it comes only once']]);
  const own = { id: 's1', text: 'Do 3 sets of 10 rep', need: 3, have: 1, unit: '', done: false };
  assert.equal(standOf(climb([own])).steps[0].text, own.text, 'what the player typed stays');
});
test('a goal made from a rank remembers which rank it is, also in the notebook', () => {
  const made = goalFrom('rank', { id: 'F|FactionReputation', faction: 'F', label: 'Standing', next: { name: 'Contractor', min: 750 }, need: 750, rep: 0, jobs: [] });
  assert.deepEqual(made.steps[0].rank, { id: 'F|FactionReputation', name: 'Contractor' });
  const f = file();
  createBook(f).addGoal({ ...made, steps: [...made.steps, { text: 'x', rank: 'junk' }, { text: 'y', rank: { id: 7 } }] });
  assert.deepEqual(createBook(f).get().goals[0].steps.map((s) => s.rank), [{ id: 'F|FactionReputation', name: 'Contractor' }, undefined, undefined]);
});

// --- The same, asked of the whole helper ---
const HUNT = 'Bounty Hunters Guild|BountyHunter';
const hunting = () => patched({ more: [mission('hunt', 'Easy target', { faction: 'Bounty Hunters Guild', reputation: [{ faction: 'Bounty Hunters Guild', amount: 500, scope: 'BountyHunter' }] })] }).s.api;
const step = (g, id) => g.steps.find((s) => s.id === id);
const bounty = (api) => api.goals().builtIn.find((g) => g.id === 'first-bounty');
/** A clock that goes on by so much with every look at it. */
function timed(goes = 0) { const clock = { now: Date.UTC(2026, 11, 24) }; return { clock, a: patched({ now: () => (clock.now += goes) }).s.api }; }

test('a built-in goal shows the rank the player has written down', () => {
  const api = hunting();
  assert.deepEqual([step(bounty(api), 'junior').follows, step(bounty(api), 'junior').done, bounty(api).begun], [undefined, false, false]);
  api.setRep(HUNT, 700);
  assert.deepEqual([step(bounty(api), 'junior').have, step(bounty(api), 'junior').done], [700, false]);
  api.setRep(HUNT, 1050);
  assert.deepEqual([step(bounty(api), 'junior').done, bounty(api).begun, api.home().goals], [true, false, []], 'having a rank is not the same as having begun the goal');
  api.tick('first-bounty', 'permit', true);
  assert.deepEqual(api.home().goals.map((g) => [g.id, g.done, g.next.id]), [['first-bounty', 2, 'beginner']]);
});
test('a goal is in hand once it was started, and putting it back keeps its ticks', () => {
  const { a, clock } = timed();
  const [goal, hand] = [() => a.goals().builtIn.find((g) => g.id === 'worm'), () => a.home().goals.map((g) => g.id)];
  assert.deepEqual([goal().begun, goal().started, goal().touched, hand()], [false, null, null, []]);
  a.startGoal('worm', true);
  assert.deepEqual([goal().begun, goal().started, goal().touched, hand()], [true, clock.now, clock.now, ['worm']]);
  a.startGoal('worm', false);
  assert.deepEqual([goal().begun, goal().started, hand()], [false, null, []]);
  a.tick('worm', goal().steps[0].id, true);
  a.startGoal('worm', false);
  assert.deepEqual([goal().begun, goal().steps[0].done, hand()], [false, true, []]);
  a.startGoal('worm', true);
  assert.deepEqual([goal().begun, goal().steps[0].done, goal().next.id], [true, true, 'card']);
  for (const odd of [undefined, null, 'nobody', 7]) assert.equal(a.startGoal(odd, true).builtIn.filter((g) => g.begun).length, 1);
});
test('the goal that something happened in last stands first', () => {
  const { a } = timed(1);
  const mine = a.addGoal({ title: 'My own', steps: [{ text: 'Do it' }] });
  const first = () => a.home().goals.map((g) => g.id);
  a.startGoal('worm', true);
  assert.deepEqual(first(), ['worm', mine.id]);
  a.startGoal(mine.id, true);
  assert.deepEqual(first(), [mine.id, 'worm'], 'one of their own is always in hand, and can be taken up again');
  a.tick('first-trade', 'route', true);
  assert.deepEqual(first(), ['first-trade', mine.id, 'worm']);
  a.addStep(mine.id, 'And another');
  assert.deepEqual(first(), [mine.id, 'first-trade', 'worm']);
  assert.deepEqual(a.home().goals[0].next.text, 'Do it');
});
test('ticking a rank off tells the whole helper that the player has it', () => {
  const api = hunting();
  api.tick('first-bounty', 'junior', true);
  assert.equal(api.repTracks().find((t) => t.id === HUNT).rep, 1050);
  api.setRep(HUNT, 3000);
  api.tick('first-bounty', 'junior', true);
  assert.equal(api.repTracks().find((t) => t.id === HUNT).rep, 3000, 'they have more than that already');
  api.setRep(HUNT, null);
  api.tick('first-bounty', 'junior', false);
  assert.equal(api.you().ranks.known, 0, 'taking a tick back says nothing about the rank');
  api.tick('first-bounty', 'climb', true);
  assert.equal(api.you().ranks.known, 0, 'nor does a step without one');
});
test('a goal of their own for a rank follows the standing, and what is typed into it is noted for the whole helper', () => {
  const api = hunting();
  const g = api.addGoalFrom('rank', HUNT);
  const mine = () => api.goals().own[0].steps[0];
  assert.deepEqual([g.steps[0].rank, mine().have, mine().follows], [{ id: HUNT, name: 'Junior Guild Member' }, 0, undefined]);
  api.count(g.id, g.steps[0].id, 400);
  assert.deepEqual([api.repTracks().find((t) => t.id === HUNT).rep, mine().have, mine().follows, mine().done], [400, 400, true, false]);
  api.setRep(HUNT, 2000);
  assert.deepEqual([mine().have, mine().done, api.home().goals], [1050, true, []]);
  api.setRep(HUNT, null);
  api.check(g.id, g.steps[0].id, true);
  assert.equal(api.repTracks().find((t) => t.id === HUNT).rep, 1050);
});
test('Guide me counts a rank that is reached, too', () => {
  const api = hunting();
  api.setRep(HUNT, 1050);
  api.tick('first-bounty', 'permit', true);
  const said = JSON.stringify(api.coach().advice);
  assert.match(said, /Become a bounty hunter/);
  assert.match(said, /Tracker Beginner's Permit/, 'the step after the rank, not the rank itself');
});
test('what to buy for a goal comes with today\'s cheapest shop', () => {
  const { make, world } = require('./world.cjs');
  const r = world();
  r.uexItemPrices.push({ ...r.uexItemPrices[0], id_item: 991, item_name: 'OreBit Mining Attachment', item_uuid: '', price_buy: 319, price_sell: 0 });
  const { builtIn } = make({ data: r }).s.api.goals();
  const worm = builtIn.find((g) => g.id === 'worm').kit;
  const bit = worm.find((t) => t.name === 'OreBit Mining Attachment');
  assert.deepEqual([bit.offer.price, !!bit.entryId, worm.find((t) => t.name === 'Stirling Exploration Suit').offer], [319, true, null]);
  assert.deepEqual(builtIn.find((g) => g.id === 'first-steps').kit, []);
});
test('a thing they watch says what is new about it, until they have seen it', async () => {
  const { make, world } = require('./world.cjs');
  const lists = world();
  let next = () => {};
  const { s } = make({ data: lists, net: { refresh: async (cache) => { const [name, value] = next(); cache.write(name, value); return [{ name, ok: true, fetched: true }]; } } });
  const load = (name, change) => { next = () => { change(lists[name]); return [name, lists[name]]; }; return s.api.refresh(); };
  const a = s.api;
  const id = (name) => a.search(name).find((x) => x.name === name).id;
  const [metal, thing, gun] = ['Aluminum', 'Crafted Thing', 'Omnisky III Cannon'].map(id);
  for (const x of [metal, thing, gun]) a.pin(x, true);
  const since = () => Object.fromEntries(a.home().pins.map((p) => [p.name, p.since]));
  assert.deepEqual(since(), { Aluminum: null, 'Crafted Thing': null, 'Omnisky III Cannon': null });
  const [price] = lists.uexCommodityPrices;
  await load('uexCommodityPrices', (list) => list.push({ ...price, id_commodity: 2, commodity_name: 'Aluminum', price_buy: 0, price_sell: 300, status_buy: 0, status_sell: 2 }));
  assert.deepEqual(since(), { Aluminum: 'buyer', 'Crafted Thing': null, 'Omnisky III Cannon': null }, 'nobody took it before');
  await load('wikiBlueprints', (list) => { list.find((b) => b.uuid === 'bp2').missionCount = 2; });
  await load('uexCommodityPrices', (list) => list.push({ ...price, id_commodity: 2, commodity_name: 'Aluminum' }));
  assert.deepEqual(since(), { Aluminum: 'shop', 'Crafted Thing': 'job', 'Omnisky III Cannon': null }, 'a shop had the cannon all the time');
  a.pin(metal, true);
  assert.deepEqual([since().Aluminum, since()['Crafted Thing'], a.home().pins.length], [null, 'job', 3], 'opened, it is no news any more');
  a.pin(metal, false);
  a.pin('nothing of the kind', true);
  assert.deepEqual(Object.keys(since()), ['Crafted Thing', 'Omnisky III Cannon']);
});
test('things from an older notebook are watched without a word about what was known then', () => {
  const { make } = require('./world.cjs');
  const { s, dir } = make();
  const [{ id }] = s.api.search('Agricium');
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify({ pins: [id] }));
  const [pin] = require('../src/service').createService({ dir, net: {} }).api.home().pins;
  assert.deepEqual([pin.id, pin.since], [id, null]);
});
test('a goal with a packing list of its own shows that list', () => {
  const { a } = timed();
  const { builtIn } = a.goals();
  const list = a.coachKits().find((k) => k.id === 'kit-worm').items;
  assert.deepEqual(builtIn.filter((g) => g.pack).map((g) => [g.id, g.pack]), [['worm', 'kit-worm']]);
  assert.deepEqual(builtIn.find((g) => g.id === 'worm').kit.map((x) => [x.name, x.count, x.must]), list.map((x) => [x.name, x.count, x.must]));
  assert.equal(builtIn.find((g) => g.id === 'onyx').pack, null, 'for the others it is the least they need');
});

test('a step that was removed by mistake goes back to where it stood, with its count and the same id', () => {
  const { make, world } = require('./world.cjs');
  const { s } = make({ data: world() });
  const a = s.api;
  const g = a.addGoal({ title: 'Iron', steps: [{ text: 'one' }, { text: 'two', need: 5, have: 3, unit: 'SCU' }, { text: 'three', done: true }] });
  const [, two] = g.steps;
  const steps = () => a.goals().own.find((x) => x.id === g.id).steps.map((x) => [x.id, x.text, x.have ?? 0, x.done]);
  const before = steps();
  a.removeStep(g.id, two.id);
  assert.equal(steps().length, 2);
  a.addStep(g.id, two.text, { ...two, at: 1 });
  assert.deepEqual(steps(), before);
  a.addStep(g.id, two.text, { ...two, at: 1 });
  assert.equal(new Set(steps().map(([id]) => id)).size, 4, 'an id that is there already is not given twice');
  a.addStep(g.id, 'last');
  assert.equal(steps().at(-1)[1], 'last');
});
