'use strict';
// Goals, one goal, Wikelo, one trade and Timers, each opened as the frame opens it, on the sample player of 24 December 2026.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip, words } = require('./page.cjs');

const goal = (id, more = '') => `progress?tab=goal&id=${id}${more}`;
/** The large words alone, without what stands over and under them in the same heading. */
const large = (page) => words(page.root.querySelector('h1 .large') ?? page.root.querySelector('h1'));
const JUNK = /undefined|NaN|\[object|\bnull\b/;
/** How many of its steps the picture shows as done. */
const done = (page) => page.root.querySelectorAll('.stone.done').length;
const all = (api) => { const { own, builtIn } = api.goals(); return [...own, ...builtIn]; };
const find = (api, id) => all(api).find((g) => g.id === id);

// --- One goal ---
test('the present step is the first open one that isn\'t optional', { skip }, async () => {
  const page = await open(goal('worm'), { game: 'playing' });
  assert.equal(large(page), 'Get the code in Data Processing and print the card'); assert.match(page.text, /Kill the worm \(Apex Valakkar\).*You need a group\. ?Step 3 of 11/); assert.equal(page.main, 'Done, show the next step');
  assert.match(page.part('How to do it'), /On the second floor.*pillar 01.*Guards come in waves while it prints/); assert.match(page.part('After that'), /Land at a Lazarus Transport Hub and take the shuttle.*Show all 11/);
  await page.press('Step 2 is optional'); assert.match(large(page), /^If you have a Maintenance Access card/); assert.match(page.text, /You can leave it out\. ?Step 2 of 11/); await page.press('Back to step 3'); assert.equal(large(page), 'Get the code in Data Processing and print the card');
});

test('Done moves the goal on and leaves the keyboard where it was', { skip }, async () => {
  const page = await open(goal('worm'), { game: 'playing' }); page.reach('Done, show the next step');
  await page.press('Done, show the next step'); await page.news('book');
  assert.equal(large(page), 'Land at a Lazarus Transport Hub and take the shuttle'); assert.equal(page.said, 'Step ticked off.'); assert.equal(page.focus, 'Done'); assert.equal(page.main, 'Show me the places'); assert.match(page.text, /Step 4 of 11/); assert.equal(done(page), 2);
  await page.note.undo(); await page.news('book'); assert.equal(large(page), 'Get the code in Data Processing and print the card'); assert.equal(done(page), 1);
});

test('every goal can be opened at every step, with a headline of 90 letters or fewer', { skip }, async () => {
  const page = await open(goal('worm'), { game: 'playing' }); let n = 0;
  for (const g of page.api.goals().builtIn) for (const s of g.steps) {
    page.view.set({ id: g.id, step: s.id, show: null }); await page.settled(); n++;
    if (g.begun) assert.equal(large(page), s.head); else assert.equal(large(page), g.title);
    assert.ok(large(page).length <= 90, `${g.id} ${s.id}: ${large(page)}`); assert.doesNotMatch(page.ear, JUNK, `${g.id} ${s.id}`); assert.ok(page.main, `${g.id} ${s.id} has no main button`);
  }
  assert.ok(n > 180);
});

test('a goal nobody has begun says what it is, and is begun with one press', { skip }, async () => {
  const page = await open(goal('siege-orison'), { game: 'playing' }); const g = find(page.api, 'siege-orison');
  assert.equal(large(page), g.title); assert.match(page.text, /11 steps, for 2 to 4 players/); assert.equal(page.main, 'Start this goal'); assert.ok(page.part('What it is').includes(g.summary)); assert.ok(page.part('What it is').includes(g.where)); for (const r of g.rewards) assert.ok(page.part('What it is').includes(r));
  for (const w of g.warnings) assert.ok(page.part('Know this first').includes(w), w); await page.press('About this goal'); for (const s of g.sources) assert.ok(page.small.includes(s.label)); await page.key('Escape');
  await page.press('Show all 11'); assert.equal(page.rows('all steps').length, 11);
  await page.press('Start this goal'); await page.news('book'); assert.deepEqual(page.calls('startGoal'), [['siege-orison', true]]); assert.equal(large(page), g.steps[0].head); assert.match(page.text, /It takes 2 to 4 players\. ?Step 1 of 11/); assert.equal(page.went.show, undefined);
});

test('a goal that was only started is in hand and can be put back', { skip }, async () => {
  const page = await open(goal('siege-orison'), { game: 'playing' });
  await page.press('Start this goal'); await page.news('book'); assert.ok(find(page.api, 'siege-orison').begun);
  await page.press('Lay it aside'); await page.news('book'); assert.equal(page.said, 'Laid aside. Its ticks stay.'); assert.ok(!find(page.api, 'siege-orison').begun); assert.equal(page.main, 'Start this goal');
  await page.note.undo(); await page.news('book'); assert.ok(find(page.api, 'siege-orison').begun);
});

test('a goal and the list under Gear show one sum and one place', { skip }, async () => {
  const page = await open(goal('worm', '&show=pack'), { game: 'playing' }); const { top, things } = page.api.packing('worm'); const card = page.part('Pack for it');
  assert.equal(top.cost, 63365); assert.equal(top.n, 9); assert.match(card, /63,365 ?aUEC 9 things at Pyro Gateway \(Stanton\) 2 min away 56 days old/);
  assert.match(card, /Far more ammo than you think/); for (const t of things) assert.ok(card.includes(t.plain), t.plain);
  await page.press('Show the way'); assert.equal(page.went.screen, 'way'); assert.equal(page.went.place, top.place); assert.equal(page.went.buy.length, 9);
});

test('a thing nobody sells there says so and is left out of the sum', { skip }, async () => {
  const page = await open(goal('worm', '&show=pack'), { game: 'playing' }); const { top, things } = page.api.packing('worm');
  assert.match(page.part('Not sold there'), /FS-9 LMG Orbituary, 7 min, one jump.*7,029/); assert.ok(!top.got.some((x) => /LMG/.test(x.name)));
  assert.equal(top.cost, top.got.reduce((sum, x) => sum + x.price * x.count, 0)); const none = await open(goal('worm', '&show=pack'), { game: 'playing', answers: { packing: () => ({ ...page.api.packing('worm'), things: things.map((t) => (t.shop ? t : { ...t, offer: null, price: null })) }) } });
  assert.match(none.part('Not sold there'), /FS-9 LMG No shop known/); assert.match(none.part('Pack for it'), /63,365/);
});

test('what one has already is ticked and leaves the sum', { skip }, async () => {
  const page = await open(goal('worm', '&show=pack'), { game: 'playing' }); await page.press('I have it: Stirling Exploration Helmet'); await page.news('book');
  assert.match(page.part('Pack for it'), /37,924 ?aUEC 8 things/); assert.equal(page.api.packing('worm').top.cost, 63365 - 25441);
  await page.press('I have it: Stirling Exploration Helmet'); await page.news('book'); assert.match(page.part('Pack for it'), /63,365/);
});

test('everything ticked: you have it, and no shop is asked for it', { skip }, async () => {
  const page = await open(goal('worm', '&show=pack'), { game: 'playing' }); const { things } = page.api.packing('worm'); await page.press('I have it: Stirling Exploration Helmet'); await page.news('book'); assert.match(page.part('You have it'), /^You have it Stirling Exploration Helmet/); assert.doesNotMatch(page.part('Not sold there'), /Helmet/); assert.doesNotMatch(page.part('You have it'), /No shop/);
  for (const t of things) await page.api.setHave(t.entryId, true); await page.news('book'); await page.settled(); assert.match(page.part('Pack for it'), /^Pack for it You have all of it/); assert.doesNotMatch(page.text, /No shop|Not sold/); await page.press('Close the list'); await page.settled(); assert.match(page.part('Pack for it'), /You have all of it/); assert.doesNotMatch(page.text, /No shop|not sold/);
});

test('what the sum of the list leaves out is said beside it', { skip }, async () => {
  const page = await open(goal('worm'), { game: 'playing' }); assert.match(page.part('Pack for it'), /FS-9 LMG: 7,029 at Orbituary/); const bare = await open(goal('siege-orison', '&show=pack'), { game: 'playing' }); assert.doesNotMatch(bare.text, /went wrong|could not be shown/); assert.equal(bare.main, 'Start this goal');
  const none = find(page.api, 'first-steps') && all(page.api).find((g) => !page.api.packing(g.id)); if (none) { const there = await open(goal(none.id, '&show=pack'), { game: 'playing' }); assert.ok(large(there).length > 3); assert.doesNotMatch(there.ear, JUNK); }
});

test('no warning is folded away, and in hand the one that kills stays in view', { skip }, async () => {
  const { api } = await open(goals(), { game: 'playing' });
  for (const g of api.goals().builtIn) { const page = await open(goal(g.id), { who: 'new' }); if (find(page.api, g.id).begun) continue; for (const w of g.warnings) assert.ok(page.region('cards').includes(w), `${g.id}: ${w}`); }
  const slam = /The ground slam kills instantly up close\./; const worm = await open(goal('worm'), { game: 'playing' }); assert.doesNotMatch(worm.region('cards'), slam); worm.view.set({ step: 'fight' }); await worm.settled(); assert.match(worm.region('cards'), slam); // at the step it is about, and at no other const doors = await open(goal('exec-hangar'), { who: 'new' }); assert.match(doors.region('left'), /When does the hangar open\? Set the clock/); await doors.press('Set the clock'); assert.equal(doors.went.tab, 'timers');
});

test('how to do it never says the headline again', { skip }, async () => {
  const page = await open('progress?tab=goal', { game: 'playing' });
  for (const g of page.api.goals().builtIn) { page.view.set({ id: g.id, step: null }); await page.settled(); if (!g.begun) { await page.api.startGoal(g.id, true); await page.news('book'); await page.settled(); } for (const s of g.steps.filter((x) => !x.ladder && !x.done)) { page.view.set({ id: g.id, step: s.id }); await page.settled(); const said = page.part('How to do it') ?? ''; assert.ok(!said.startsWith(`How to do it ${s.head}`), `${g.id}/${s.id}: ${said.slice(0, 120)}`); assert.doesNotMatch(said, /^How to do it [a-z]/, `${g.id}/${s.id}`); } }
});

test('Undo of a removed step leaves the page alone that is open by then', { skip }, async () => {
  let id = null; const page = await open('progress?tab=goal', { game: 'playing', before: async (api) => { id = (await api.addGoal({ title: 'Raid a bunker', steps: [{ text: 'Buy ammo' }, { text: 'Meet Tom' }] })).id; } }); page.view.set({ id }); await page.settled();
  await page.press('Remove this step: Buy ammo'); await page.news('book'); const { undo } = page.note; page.view.go(['progress', { tab: 'trade', id: GOLEM }]); await page.settled(); await undo(); await page.news('book'); await page.settled();
  assert.deepEqual(page.went, { screen: 'progress', tab: 'trade', id: GOLEM }); assert.deepEqual(find(page.api, id).steps.map((s) => s.text).sort(), ['Buy ammo', 'Meet Tom']);
});

test('a goal made of a trade says where the thing comes from', { skip }, async () => {
  let id = null; const page = await open('progress?tab=goal', { game: 'playing', before: async (api) => { id = (await api.addGoalFrom('wikelo', GOLEM)).id; } }); page.view.set({ id }); await page.settled(); assert.match(page.part('How to get it'), /Four of his trades give one No shop sells it\./); assert.ok(page.presses.includes('See the trade'));
});

test('without prices the list stays and says why', { skip }, async () => {
  const coming = await open(goal('worm'), { who: 'new', lists: 'coming' }); assert.match(coming.part('Pack for it'), /Prices are on their way/); assert.doesNotMatch(coming.text, /No shop/);
  const lost = await open(goal('worm'), { who: 'new', lists: 'lost' }); assert.match(lost.part('Pack for it'), /The prices could not be loaded/); await lost.press('See the list'); assert.equal(lost.rows().length, 10); assert.doesNotMatch(lost.text, /No shop/);
});

test('a rank the player has ticks its step, and one that is told is noted for the whole helper', { skip }, async () => {
  const page = await open(goal('pelican'), { game: 'playing', before: (api) => api.startGoal('pelican', true) }); const g = find(page.api, 'pelican'); const at = g.steps.findIndex((s) => s.ladder && !s.done && s.have == null); assert.ok(at >= 0); const step = g.steps[at];
  page.view.set({ step: step.id }); await page.settled(); assert.equal(large(page), step.head); assert.equal(page.main, 'See this rank'); assert.match(page.part('How far you are'), /Not known yet This ticks itself off once the helper knows your rank\..*Press the rank you have/);
  await page.press('I have this rank'); await page.news('book'); assert.equal(page.said, `Noted under Ranks: ${step.rank.name} with ${step.rank.who}.`); assert.equal(page.api.repTracks().find((t) => t.id === step.ladder).rep, find(page.api, 'pelican').steps[at].need);
  await page.note.undo(); await page.news('book'); assert.equal(page.api.repTracks().find((t) => t.id === step.ladder).rep, null); assert.ok(!find(page.api, 'pelican').steps[at].done);
});

test('Start over opens all steps, and Undo brings the ticks back', { skip }, async () => {
  const page = await open(goal('worm'), { game: 'playing', before: async (api) => { await api.tick('worm', 'card', true); } }); assert.equal(done(page), 2);
  assert.ok(!page.presses.includes('Start over')); await page.press('Show all 11'); await page.press('Start over'); await page.news('book'); assert.equal(page.said, 'All steps are open again.'); assert.equal(find(page.api, 'worm').steps.filter((s) => s.done).length, 0);
  await page.note.undo(); await page.news('book'); assert.deepEqual(find(page.api, 'worm').steps.filter((s) => s.done).map((s) => s.id), ['data', 'card']);
});

test('a step that was left out stays open in the row of steps', { skip }, async () => {
  for (const address of [goal('worm'), goals()]) {
    const page = await open(address, { game: 'playing', before: (api) => api.tick('worm', 'card', true) }); const [first, left, card, now] = page.root.querySelectorAll('.stone').map((s) => s.getAttribute('class')); assert.equal(done(page), 2);
    assert.match(first, /done/); assert.match(left, /optional/); assert.doesNotMatch(left, /done|now/); assert.match(card, /done/); assert.match(now, /now/);
  }
});

test('all ticked off, the page says so and leads to the next goal', { skip }, async () => {
  const page = await open(goal('worm'), { game: 'playing', before: async (api) => { for (const s of find(api, 'worm').steps) await api.tick('worm', s.id, true); } });
  assert.equal(large(page), 'Done: Kill the worm (Apex Valakkar)'); assert.match(page.text, /11 of 11 done/); assert.equal(page.main, 'Pick the next goal'); await page.press('Pick the next goal'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goals' });
});

test('a goal that is gone says so and leads to all of them', { skip }, async () => {
  const page = await open(goal('own-nothing'), { game: 'playing' }); assert.equal(large(page), 'That goal is gone'); assert.equal(page.main, 'See all goals'); await page.press('See all goals'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goals' });
});

const GOLEM = '5712cdfc-84da-456f-97ed-697c9d04c026';
test('a goal of one\'s own counts up, and the last one ticks the step', { skip }, async () => {
  let id = null; const page = await open('progress?tab=goal', { game: 'playing', before: async (api) => { id = (await api.addGoalFrom('wikelo', GOLEM)).id; } }); page.view.set({ id }); await page.settled(); const have = (n) => find(page.api, id).steps[n].have;
  assert.equal(large(page), 'Get 2 Wikelo Favors'); assert.match(page.text, /Step 1 of 3\..*0 of 2/); assert.equal(page.main, 'I have one more'); assert.deepEqual(page.rows('your steps'), ['Wikelo Favor 0 of 2', 'ASD Secure Drive 0 of 15', 'Hand it all in at a Wikelo Emporium (Golem Rocks)']);
  await page.press('I have one more'); await page.news('book'); assert.equal(have(0), 1); assert.equal(page.main, 'I have the last one');
  await page.press('I have the last one'); await page.news('book'); assert.equal(page.said, 'Step ticked off.'); assert.equal(large(page), 'Get 15 ASD Secure Drives'); await page.note.undo(); await page.news('book'); assert.equal(have(0), 1); assert.equal(large(page), 'Get 2 Wikelo Favors');
  await page.type('I have', 2); await page.news('book'); await page.type('I have', 14); await page.news('book'); assert.equal(have(1), 14); assert.equal(page.main, 'I have the last one'); assert.match(page.text, /14 of 15/);
  await page.press('See the trade'); assert.equal(page.went.tab, 'trade'); assert.equal(page.went.id, GOLEM);
});

test('a sentence out of a briefing is no headline', { skip }, async () => {
  let g = null; const page = await open('progress?tab=goal', { game: 'playing', before: async (api) => {
    const m = api.missions({ limit: 5000, mine: 'all' }).rows.find((x) => x.title.startsWith('Salvager Needed (Med. Special Order')); const { id } = await api.addGoalFrom('mission', m.uuid); g = find(api, id); const long = g.steps.findIndex((s) => s.head.length > 200); assert.ok(long > 0); for (const s of g.steps.slice(0, long)) await api.check(id, s.id, true); } });
  page.view.set({ id: g.id }); await page.settled(); assert.equal(large(page), g.title); assert.match(page.big, /To help satisfy a recent special order.*tractor beam\.$/); assert.match(page.text, /Step 3 of 6/); assert.equal(page.main, 'Done, show the next step');
  await page.press('Done, show the next step'); await page.news('book'); assert.equal(large(page), 'Once acquired, deliver the materials to the freight elevator located at Levski'); await page.note.undo(); await page.news('book');
  const list = await open(goals(), { game: 'playing', before: async (api) => { const m = api.missions({ limit: 5000, mine: 'all' }).rows.find((x) => x.title === g.title); const { id } = await api.addGoalFrom('mission', m.uuid); for (const s of find(api, id).steps.slice(0, 2)) await api.check(id, s.id, true); } }); assert.match(list.text, /Next: step 3 of 6/);
});

test('steps of one\'s own are written, taken away and brought back', { skip }, async () => {
  let id = null; const page = await open('progress?tab=goal', { game: 'playing', before: async (api) => { id = (await api.addGoal({ title: 'Raid a bunker with Tom' })).id; } }); page.view.set({ id }); await page.settled();
  assert.equal(large(page), 'What has to happen first?'); assert.match(page.text, /Raid a bunker with Tom.*Write it down as the first step\./);
  await page.type('Add a step', 'Buy ammo'); await page.news('book'); assert.equal(large(page), 'Buy ammo'); assert.equal(page.main, 'Done, that was the last one');
  await page.type('Add a step', 'Meet Tom'); await page.news('book'); assert.deepEqual(page.rows('your steps'), ['Buy ammo', 'Meet Tom']);
  await page.press('Remove this step: Buy ammo'); await page.news('book'); assert.equal(page.said, 'The step was removed.'); assert.deepEqual(page.rows('your steps'), ['Meet Tom']);
  await page.note.undo(); await page.news('book'); assert.deepEqual(page.rows('your steps').sort(), ['Buy ammo', 'Meet Tom']); assert.deepEqual(all(page.api).filter((g) => g.title === 'Raid a bunker with Tom').map((g) => g.id), [id]); assert.equal(page.went.id, id); await page.view.set({ step: find(page.api, id).steps.find((s) => s.text === 'Buy ammo').id }); await page.settled();
  await page.press('Done, show the next step'); await page.news('book'); assert.equal(large(page), 'Meet Tom'); await page.press('Done, that was the last one'); await page.news('book'); assert.equal(large(page), 'Done: Raid a bunker with Tom');
  await page.press('Delete this goal'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goals' }); assert.equal(page.said, '"Raid a bunker with Tom" was deleted.'); assert.equal(all(page.api).filter((g) => g.title === 'Raid a bunker with Tom').length, 0);
  await page.note.undo(); assert.deepEqual(all(page.api).find((g) => g.title === 'Raid a bunker with Tom').steps.map((s) => [s.text, s.done]).sort(), [['Buy ammo', true], ['Meet Tom', true]]);
});

// --- Goals ---
const goals = (more = '') => `progress?tab=goals${more}`;
/** The tiles and the large card of the stage that is open, by their names. */
const shown = (page) => [page.root.querySelector('.r-cards .card h2, .r-cards .card h3'), ...page.root.querySelectorAll('.tiles .tile .text > b')].filter(Boolean).map((el) => words(el));
test('Goals answers with the one in hand, its next step and one press to go on', { skip }, async () => {
  const page = await open(goals(), { game: 'playing' }); assert.equal(large(page), 'Kill the worm (Apex Valakkar)'); assert.match(page.big, /Next: Get the code in Data Processing and print the card$/); assert.match(page.text, /1 of 11 done/); assert.equal(page.main, 'Carry on');
  assert.deepEqual(page.tabs, ['Next up', 'Ranks', 'Goals', 'Wikelo', 'Timers', 'About you']); assert.equal(page.tab, 'Goals');
  await page.press('Carry on'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goal', id: 'worm' });
});

test('every built-in goal stands in exactly one stage', { skip }, async () => {
  const page = await open(goals(), { game: 'playing' }); const seen = []; const counts = {};
  for (const stage of ['Starting out', 'Getting ahead', 'Endgame', 'Any time']) { const b = await page.press(stage); counts[stage] = Number(words(b).replace(/\D/g, '')); const now = shown(page); assert.equal(now.length, counts[stage], stage); seen.push(...now); }
  assert.deepEqual(counts, { 'Starting out': 7, 'Getting ahead': 8, Endgame: 5, 'Any time': 2 }); assert.equal(new Set(seen).size, 22);
  assert.deepEqual([...seen, 'Kill the worm (Apex Valakkar)'].sort(), page.api.goals().builtIn.map((g) => g.title).sort()); assert.ok(!page.presses.some((x) => /^Finished/.test(x)));
});

test('a goal is in hand once it was started or a step was ticked, a rank the player has anyway doesn\'t start it', { skip }, async () => {
  const page = await open(goals('&stage=Starting out'), { game: 'playing' }); const bounty = find(page.api, 'first-bounty'); assert.ok(bounty.steps.some((s) => s.done)); assert.ok(!bounty.begun); assert.match(page.text, /Become a bounty hunter 1 of 6 done/); assert.equal(page.part('Also in hand'), null);
  await page.api.tick('first-bounty', bounty.steps.find((s) => !s.done).id, true); await page.news('book'); assert.equal(large(page), 'Become a bounty hunter'); assert.match(page.part('Also in hand'), /Kill the worm/);
  await page.api.startGoal('siege-orison', true); await page.news('book'); assert.equal(large(page), 'Free Orison (Siege of Orison)'); assert.equal(page.rows('in hand').length, 2);
});

test('an empty goal, one without steps and one that is too long are told what is missing', { skip }, async () => {
  const page = await open(goals(), { game: 'playing' }); const n = page.api.goals().own.length; await page.type('What do you want to do?', 'x'.repeat(200)); assert.match(page.said, /^Keep it under 80 letters/); await page.type('What do you want to do?', ''); assert.equal(page.said, 'Write down what you want to do first.'); assert.equal(page.api.goals().own.length, n);
  const bare = await open(goals(), { who: 'new', before: (api) => api.addGoal({ title: 'Raid a bunker' }) }); assert.equal(bare.main, 'Write down the first step');
});

test('a brand-new player starts with the first goal and can choose another', { skip }, async () => {
  const page = await open(goals(), { who: 'new' }); assert.equal(large(page), 'Learn the ropes'); assert.match(page.text, /From waking up in your room.*7 steps, alone/); assert.equal(page.main, 'Start here'); assert.equal(shown(page)[0], 'Make your first trade run'); assert.equal(shown(page).length, 6);
  await page.press('Start here'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goal', id: 'first-steps' });
});

test('writing a goal opens it with the cursor in its first step', { skip }, async () => {
  const page = await open(goals(), { game: 'playing' }); page.follows = true; await page.type('What do you want to do?', 'Raid a bunker');
  assert.deepEqual(page.calls('addGoal'), [[{ title: 'Raid a bunker' }]]); assert.equal(page.went.tab, 'goal'); assert.equal(large(page), 'What has to happen first?');
  assert.equal(page.module.draw(page.view, page.data).cursor, 'add'); assert.ok(page.root.querySelector('input[data-key="add"]')); await page.back(); assert.equal(large(page), 'Raid a bunker'); assert.match(page.big, /No steps yet/);
});

test('what is half typed stays through news and through Back until it is added', { skip }, async () => {
  const page = await open(goals(), { game: 'playing' }); page.follows = true; const field = (key) => page.root.querySelector(`input[data-key="${key}"]`);
  await page.type('What do you want to do?', 'Hull slow', { enter: false }); page.root.querySelector('input[data-key="own goal"]').blur(); await page.news('book'); await page.again(); assert.equal(field('own goal').value, 'Hull slow');
  await page.press('Carry on'); await page.back(); assert.equal(field('own goal').value, 'Hull slow'); await page.press('Add'); assert.deepEqual(page.calls('addGoal'), [[{ title: 'Hull slow' }]]);
  await page.type('Add a step', 'Buy a h', { enter: false }); field('add').blur(); await page.again(); assert.equal(field('add').value, 'Buy a h'); await page.press('Add'); await page.news('book'); assert.equal(large(page), 'Buy a h'); assert.equal(field('add').value, '');
  await page.back(); assert.equal(field('own goal').value, '');
});

test('a goal nobody wrote yet is offered as one\'s own', { skip }, async () => {
  const page = await open(goals(), { game: 'playing' }); assert.deepEqual(page.find('worm')[0], { name: 'Kill the worm (Apex Valakkar)', sign: 'goal', line: 'Next: Get the code in Data Processing and print the card', address: ['progress', { tab: 'goal', id: 'worm' }] });
  assert.ok(page.find('mining').some((r) => r.name === 'Mine your first load')); const [add, ...none] = page.find('raid a zoo'); assert.equal(none.length, 0); assert.equal(add.name, 'Add "raid a zoo"'); assert.match(add.line, /No goal is called that\. You can write it down as your own\./);
  const there = await open(add.address, { game: 'playing' }); assert.equal(there.root.querySelector('input[data-key="own goal"]').value, 'raid a zoo'); await there.press('Add'); assert.deepEqual(there.calls('addGoal'), [[{ title: 'raid a zoo' }]]);
});

test('what is finished has its own place, and a stage with nothing left says so', { skip }, async () => {
  const before = async (api) => { for (const g of api.goals().builtIn.filter((x) => x.level === 'Any time')) for (const s of g.steps) await api.tick(g.id, s.id, true); };
  const page = await open(goals('&stage=Any time'), { game: 'playing', before }); assert.match(page.region('cards'), /Any time Everything here is done/); await page.press('Finished'); assert.equal(shown(page).length, 2); assert.match(page.region('cards'), /Done/);
});

// --- Timers and the Executive Hangar ---
const timers = (more = '') => `progress?tab=timers${more}`;
const later = require('node:timers/promises').setTimeout; const clockOf = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ');
const marks = (page) => page.root.querySelectorAll('.time .mark').map((m) => words(m));
test('Timers answers with the next one, what for and how long', { skip }, async () => {
  const page = await open(timers(), { game: 'playing' }); const [claim, order] = page.api.timers(); assert.match(large(page), /^Insurance claim: Vulture in 8 min \d+ s$/); assert.match(page.big, new RegExp(`Done at ${clockOf(claim.until)}\\.$`)); assert.equal(page.main, 'Start a timer');
  assert.deepEqual(marks(page), [`${large(page).split(' in ')[1]} ${clockOf(claim.until)} Insurance claim: Vulture Remove`, `35 min ${clockOf(page.api.game().now.job.endsAt)} Your job ends`, `2 h 14 min ${clockOf(order.until)} Refinery order at ARC-L1 Remove`]);
});

test('a timer that ran out is the answer until it is removed', { skip }, async () => {
  const page = await open(timers(), { game: 'playing', before: async (api) => { await api.addTimer('Refinery order at CRU-L1', 0.0001); await later(30); } }); assert.equal(large(page), 'Time is up: Refinery order at CRU-L1'); assert.match(page.big, /Since 12:02 AM\.$/); assert.equal(marks(page).length, 3);
  await page.again(); assert.match(large(page), /^Time is up/); await page.press('Remove it'); assert.equal(page.said, 'The timer was removed.'); const { undo } = page.note; await undo(); await page.settled(); assert.match(large(page), /^Time is up/); assert.deepEqual(page.api.timers().filter((t) => t.over).length, 1); await page.press('Remove it'); assert.match(large(page), /^Insurance claim: Vulture in/); assert.equal(page.main, 'Start a timer');
});

test('the end of the tracked job stands among the timers, opens the job and cannot be removed', { skip }, async () => {
  const page = await open(timers(), { game: 'playing' }); assert.ok(!page.presses.includes('Remove Your job ends')); await page.press('35 min'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', byGame: true });
  const alone = await open(timers(), { game: 'playing', before: (api) => { for (const t of api.timers()) api.removeTimer(t.id); } }); assert.equal(large(alone), 'No timer is running'); assert.equal(marks(alone).length, 1); assert.match(marks(alone)[0], /Your job ends$/);
});

test('the small window for a timer has the quick choices and says that it rings', { skip }, async () => {
  const page = await open(timers(), { who: 'new' }); await page.press('Start a timer'); assert.match(page.small, /^New timer What for\? Insurance claim ?Refinery order ?Hours.*Minutes.*with a sound, when the time is up\. ?Start$/);
  await page.press('Insurance claim'); await page.type('Minutes', '20'); assert.deepEqual(page.calls('addTimer'), [['Insurance claim', 20]]); assert.equal(page.small, null);
  const there = await open(timers('&add=true'), { who: 'new' }); await there.press('Insurance claim'); await there.type('Minutes', '20'); assert.deepEqual(there.calls('addTimer'), [['Insurance claim', 20]]);
});

test('the same timer stored twice is one pin', { skip }, async () => {
  const page = await open(timers(), { who: 'new', before: (api) => { api.addTimer('Insurance claim: Vulture', 20); api.addTimer('Insurance claim: Vulture', 20.5); api.addTimer('Insurance claim: Vulture', 40); } });
  assert.equal(page.api.timers().length, 3); assert.equal(marks(page).length, 2); await page.press('Remove Insurance claim: Vulture'); assert.deepEqual(page.api.timers().map((t) => Math.round(t.left / 60000)), [40]); assert.equal(marks(page).length, 1);
});

test('a time under 10 minutes counts the seconds, and nothing else on the page moves', { skip }, async () => {
  const page = await open(timers(), { game: 'playing' }); const say = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../src/ui/parts/say.mjs')).href);
  const at = say.now(); const before = large(page); const root = page.root; const left = (t) => t.split(' in ')[1]; const rest = page.text.replace(before, '').replace(left(before), ''); const [mark] = page.root.querySelectorAll('.time .mark');
  say.setNow(at + 5000); await later(1200); const after = large(page); const count = (t) => { const [, m, s] = t.match(/in (\d+) min (\d+) s$/); return m * 60 + Number(s); };
  assert.equal(count(before) - count(after), 5); assert.equal(page.root, root); assert.equal(page.text.replace(after, '').replace(left(after), ''), rest); assert.equal(page.root.querySelectorAll('.time .mark')[0], mark); say.setNow(at);
});

test('a new timer starts with Enter in each field, and without a name it is a refinery order', { skip }, async () => {
  const page = await open(timers(), { who: 'new' }); assert.equal(large(page), 'Nothing is running'); assert.match(page.big, /Start a timer, and the helper tells you over the game, with a sound\.$/); await page.press('Start a timer'); assert.match(page.small, /New timer What for\?.*Hours.*Minutes/);
  await page.type('What for?', 'Meet Tom', { enter: false }); await page.type('Hours', '1', { enter: false }); await page.type('Minutes', '30'); assert.deepEqual(page.calls('addTimer'), [['Meet Tom', 90]]); assert.equal(page.small, null); assert.equal(large(page), 'Meet Tom in 1 h 30 min'); assert.match(page.said, /^The helper tells you over the game at 1:32 AM\.$/);
  await page.press('Start a timer'); await page.type('Hours', '2'); assert.deepEqual(page.calls('addTimer').at(-1), ['Refinery order', 120]); assert.equal(marks(page).length, 2);
});

test('without a time nothing starts, and it says what is missing', { skip }, async () => {
  const page = await open(timers('&add=true'), { game: 'playing' }); const n = page.api.timers().length; assert.equal(page.main, null); assert.doesNotMatch(page.text, /How long does it take/); await page.press('Start', { inside: page.root.querySelector('.form') }); assert.match(page.part('New timer'), /How long does it take\? Put in hours or minutes first\./); assert.equal(page.api.timers().length, n);
  await page.type('Hours', '721'); assert.match(page.part('New timer'), /A timer can run for 30 days at most\./); assert.doesNotMatch(page.text, /How long does it take/); assert.equal(page.api.timers().length, n); await page.type('Hours', '0', { enter: false });
  await page.type('Minutes', '15'); assert.equal(page.api.timers().length, n + 1); assert.equal(page.went.add, undefined); assert.equal(page.main, 'Start a timer');
  const full = await open(timers(), { game: 'playing', before: (api) => { for (let i = api.timers().length; i < 30; i++) api.addTimer(`Order ${i}`, 60 + i); } }); await full.press('Start a timer'); await full.type('Minutes', '5'); assert.match(full.small, /There are 30 timers already\. Remove one first\./); assert.equal(full.api.timers().length, 30);
});

test('every timer shows its whole name and its own Remove', { skip }, async () => {
  const long = 'Meet Tom in Orison for the Siege, and bring the two medical guns he lent me'; const page = await open(timers(), { game: 'playing', before: (api) => api.addTimer(long, 14) });
  assert.ok(marks(page).some((m) => m.includes(`${long} Remove`))); assert.deepEqual(page.presses.filter((x) => /^Remove/.test(x)).sort(), ['Remove Insurance claim: Vulture', `Remove ${long}`, 'Remove Refinery order at ARC-L1']); assert.equal(page.small, null);
});

test('a refinery order that is removed takes its load along, and Undo brings back both', { skip }, async () => {
  const gold = { id: 'commodity|gold', scu: 12 }; const text = 'Refinery order of 12 SCU Gold at ARC-L1'; const page = await open(timers(), { settings: { stripped: { 'commodity|gold': 20 } }, before: (api) => { api.addTimer(text, 30, false, gold); api.addTimer(text, 30, false, gold); } });
  const load = async () => (await page.api.settings()).stripped['commodity|gold']; await page.press(`Remove ${text}`); await page.settled(); assert.equal(await load(), 8); assert.equal(page.api.timers().filter((t) => t.text === text).length, 0);
  await page.note.undo(); await page.settled(); assert.equal(await load(), 20); assert.deepEqual(page.api.timers().filter((t) => t.text === text).map((t) => t.load), [gold]);
});

test('a timer that is removed comes back with the time it had', { skip }, async () => {
  const page = await open(timers(), { game: 'playing' }); const was = page.api.timers(); await page.press('Remove Refinery order at ARC-L1'); assert.equal(page.said, 'The timer was removed.'); assert.deepEqual(page.api.timers().map((t) => t.text), ['Insurance claim: Vulture']); await page.note.undo(); await page.settled();
  const now = page.api.timers(); assert.deepEqual(now.map((t) => t.text), was.map((t) => t.text)); assert.ok(Math.abs(now[1].until - was[1].until) < 2000); assert.equal(marks(page).length, 3);
});

test('the five lights are named, not only colored', { skip }, async () => {
  const page = await open(timers('&part=hangar&set=true'), { game: 'playing' }); assert.match(page.big, /Stand by the five lights and wait for one to change\. Then press the picture that matches\./); const looks = page.root.querySelectorAll('.row'); assert.equal(looks.length, 11);
  for (const row of looks) { const drawn = row.querySelector('.lights'); const said = drawn.getAttribute('aria-label'); assert.equal(words(row).replace('all dark', '5 dark'), said); const by = Object.fromEntries(said.split(', ').map((x) => x.split(' ').reverse())); for (const c of ['green', 'red', 'dark']) assert.equal(drawn.querySelectorAll(`i.${c}`).length, Number(by[c] ?? 0)); }
  assert.deepEqual(['Shut', 'Open', 'Shut again'].map((t) => page.rows(t).length), [5, 5, 1]);
});

test('a picture that is pressed sets the clock, and the page counts from there', { skip }, async () => {
  const cases = [['5 red', ['allRed'], /opens in 2 h$/], ['3 green, 2 red', ['turnedGreen', 3], /opens in 48 min$/], ['5 green', ['turnedGreen', 5], /is open$/], ['2 green, 3 dark', ['wentOff', 2], /is open$/], ['all dark', ['wentOff', 0], /is shut$/]];
  for (const [label, told, says] of cases) { const page = await open(timers('&part=hangar&set=true'), { game: 'playing' }); await page.press(label); assert.deepEqual(page.calls('hangarSeen'), [told]); assert.match(large(page), says, label); assert.match(page.part('Its lights now'), new RegExp(label.replace('all dark', '5 dark'))); }
});

test('How to get in is there with and without a clock', { skip }, async () => {
  for (const seen of [null, ['turnedGreen', 3], ['wentOff', 2], ['wentOff', 0]]) for (const at of ['', '&part=hangar']) { const page = await open(timers(at), { game: 'playing', before: (api) => seen && api.hangarSeen(...seen) }); await page.press('How to get in'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goal', id: 'exec-hangar' }, `${seen} ${at}`); }
});

test('Tell me when it opens is one timer, however often it is pressed', { skip }, async () => {
  const page = await open(timers(), { game: 'playing', before: (api) => api.hangarSeen('turnedGreen', 3) }); const n = page.api.timers().length; await page.press('Tell me when it opens'); const opens = page.api.hangar().next[0].from; assert.equal(page.said, `The helper tells you over the game at ${clockOf(opens)}.`);
  const [mine] = page.api.timers().filter((t) => t.text === 'The Executive Hangar opens'); assert.ok(Math.abs(mine.until - opens) < 60000, `${mine.until - opens}`); assert.match(page.part('Executive Hangar'), /The helper tells you when it opens/); assert.ok(!page.presses.includes('Tell me when it opens')); await page.note.undo(); await page.settled(); assert.equal(page.api.timers().length, n); await page.press('Tell me when it opens'); assert.equal(page.api.timers().length, n + 1);
  const there = await open(timers('&part=hangar'), { game: 'playing', before: (api) => api.hangarSeen('wentOff', 3) }); assert.ok(!there.presses.includes('Tell me when it opens')); assert.match(there.big, /The Executive Hangar is open It shuts in 36 min, at 12:38 AM/);
});

test('a clock that was cleared comes back with Undo', { skip }, async () => {
  const page = await open(timers('&part=hangar&set=true'), { game: 'playing', before: (api) => api.hangarSeen('turnedGreen', 3) }); const { opensAt } = page.api.hangar().clock; assert.match(page.region('left'), /One changes every 24 minutes while the hangar is shut, every 12 while it is open\./);
  await page.press('Clear the clock'); assert.equal(page.api.hangar(), null); assert.equal(page.said, 'The clock was cleared.'); assert.equal(large(page), 'When does the Executive Hangar open?'); assert.equal(page.main, 'Set the clock');
  await page.note.undo(); await page.settled(); assert.equal(page.api.hangar().clock.opensAt, opensAt); assert.match(large(page), /^The Executive Hangar opens in 48 min$/);
});

// --- Wikelo ---
const wikelo = (more = '') => `progress?tab=wikelo${more}`; const trade = (id) => `progress?tab=trade&id=${id}`;
const GATE = '028d7a46-bd97-4e32-a5bf-0b1775f05e1c'; const POLARIS = 'e05b8ffb-7455-4f24-bbcf-43e9dffc0cca'; const HEATWAVE = '9d32ff6d-6b62-43d4-8b71-85d50e4154f5';
const counts = (page) => page.root.querySelectorAll('[data-key^="kind "] .count').map((x) => Number(words(x)));

test('the first trade is the answer until it is done, then the nearest one', { skip }, async () => {
  for (const set of [{ game: 'playing' }, {}, { who: 'new' }]) {
    const page = await open(wikelo(), set); assert.equal(large(page), 'First bring Wikelo 1 Vestal Water and 3 Tundra Kopion Horns'); assert.match(page.region('head'), /A trader who builds ships and gear out of things you find\. 75 more trades wait for this\.$/); assert.equal(page.main, 'See this trade');
    await page.press('I have done it'); await page.news('book'); await page.settled(); assert.deepEqual(page.calls('setDid'), [[GATE, true]]); assert.equal(page.said, 'Noted.');
    const near = page.api.wikelo().find((t) => t.order === 1); assert.equal(near.title, 'Very Hungry'); assert.equal(large(page), 'Bring Wikelo 1 Berry Blend Smoothie and 1 Ermer Family Farms Fat Free Ice Cream'); assert.match(page.region('head'), new RegExp(`He draws one of 16 prizes at random\\. ${near.sum} aUEC in the shops, by prices \\d+ (hours|days)`)); assert.ok(!page.presses.includes('I have done it'));
    await page.press('See this trade'); assert.deepEqual(page.went, { screen: 'progress', tab: 'trade', id: near.uuid }); await page.back();
    await page.note.undo(); await page.news('book'); await page.settled(); assert.match(large(page), /^First bring Wikelo/);
  }
});

test('the kinds of prize add up', { skip }, async () => {
  const page = await open(wikelo(), { game: 'playing' }); assert.deepEqual(counts(page), [47, 11, 11, 5, 2]); assert.equal(page.api.wikelo().length, 76); assert.match(page.part('Wikelo Favors'), /46 of 76 trades ask for them\. He gives you one for any of these: 12 Irradiated Valakkar Pearls \(Grade AA\) 50 Council Scrip 50 MG Scrip 50 Carinite/);
  for (const [name, n] of [['Armor and clothes', 11], ['Weapons', 11], ['Favors and parts', 5], ['Random prize', 2], ['Ships and vehicles', 47]]) { await page.press(`${name} ${n}`); await page.settled(); assert.equal(page.went.kind, name); const shown = page.root.querySelectorAll('[data-key="prizes"] .tile').length; if (n > 6) assert.ok(page.presses.includes(`Show all ${n}`)); else assert.ok(shown <= n && !page.presses.some((x) => /^Show all/.test(x))); }
  await page.press('Show all 47'); await page.settled(); assert.equal(page.rows('trades').length, 47); assert.ok(!page.presses.some((x) => /^Show all/.test(x))); assert.match(page.rows('trades')[0], /Clipper Wikelo War Special changed in 5\.0 1 Metamaterial Test #146 "Clipper Fight Now" 100/); assert.doesNotMatch(page.ear, JUNK); await page.press('Close the list'); await page.settled(); assert.equal(page.went.show, undefined); assert.equal(page.rows('trades').length, 0);
});

test('what one collects for stands first, with what is still missing', { skip }, async () => {
  const page = await open(wikelo(), { game: 'playing', before: async (api) => { await api.setDid(GATE, true); const g = await api.addGoalFrom('wikelo', GOLEM); await api.count(g.id, g.steps[0].id, 2); await api.count(g.id, g.steps[1].id, 12); } });
  assert.equal(large(page), 'Bring Wikelo 3 more ASD Secure Drives'); assert.match(page.region('cards'), /^Ships and vehicles in your goals Drake Golem Wikelo Work Special 3 more ASD Secure Drives /); assert.equal(page.root.querySelector('[data-key="prizes"] .meter').getAttribute('aria-label'), '14 of 17'); await page.press('See this trade'); assert.equal(page.went.id, GOLEM); await page.back();
  const { goal, wants } = page.api.wikelo().find((t) => t.uuid === GOLEM); assert.ok(goal); assert.deepEqual(wants.map((w) => w.have), [2, 12]); const [g] = page.api.goals().own; await page.api.count(g.id, g.steps[1].id, 15); await page.news('book'); await page.settled(); assert.equal(large(page), 'You have all that Wikelo wants'); assert.match(page.region('cards'), /Drake Golem Wikelo Work Special You have all of it/);
});

test('the same prize for different things is one tile that says all ways', { skip }, async () => {
  const page = await open(wikelo('&kind=Favors%20and%20parts'), { game: 'playing' }); assert.match(page.region('cards'), /Wikelo Favor, 4 ways 12 Irradiated Valakkar Pearls \(Grade AA\), 50 Council Scrip, 50 MG Scrip or 50 Carinite/); assert.match(page.region('cards'), /Polaris Bit 24 SCU of Quantainium/);
  await page.press('Wikelo Favor, 4 ways'); assert.match(page.small, /^Wikelo Favor for .*50 Carinite/); await page.press('50 Carinite', { inside: page.root.ownerDocument.querySelector('.pop') }); assert.equal(page.went.tab, 'trade'); assert.equal(page.api.wikelo().find((t) => t.uuid === page.went.id).title, 'Turn Things to Favor');
});

test('only what is open, only what is new: a group without any says so and leads out', { skip }, async () => {
  const page = await open(wikelo('&kind=Weapons'), { game: 'playing' }); await page.press('Open to me'); await page.settled(); assert.deepEqual(counts(page), [0, 0, 0, 0, 1]); assert.match(page.region('cards'), /Nothing in this group is open to you yet\. Show all 11/); await page.press('Show all 11'); await page.settled(); assert.equal(page.went.mine, undefined); assert.deepEqual(counts(page), [47, 11, 11, 5, 2]);
  await page.press('7 new or changed in 5.0'); await page.settled(); assert.equal(counts(page).reduce((a, b) => a + b), 7); assert.equal(page.api.wikelo().filter((t) => t.isNew || t.changed).length, 7);
  await page.api.setDid(GATE, true); await page.news('book'); await page.settled(); await page.press('7 new or changed in 5.0'); await page.press('Open to me'); await page.settled(); assert.equal(counts(page).reduce((a, b) => a + b), page.api.wikelo().filter((t) => ['yes', 'likely'].includes(t.can) && !t.did).length);
});

test('typing wikelo, pearl or pulse finds the page and the trades', { skip }, async () => {
  const page = await open(wikelo(), { game: 'playing' }); const pulse = await page.find('pulse'); assert.deepEqual(pulse.map((r) => r.name), ['Mirai Pulse Wikelo Special']); assert.equal(pulse[0].line, 'For 4 Wikelo Favors'); assert.equal(pulse[0].address[1].tab, 'trade');
  const pearl = await page.find('pearl'); assert.equal(pearl.length, 15); assert.equal(await page.find('blorbo'), null);
  const doors = page.api.search ? page.api.search('wikelo') : null; assert.ok(JSON.stringify(doors).match(/wikelo/i));
  for (const [q, says] of [['Pearl', '15 of his trades ask for "Pearl"'], ['pulse', 'Bring Wikelo 4 Wikelo Favors'], ['Carinite', '9 of his trades ask for Carinite'], ['carinite (pure)', '14 of his trades ask for Carinite (Pure)'], ['blorbo', 'No trade has that in it']]) { const there = await open(wikelo(`&q=${encodeURIComponent(q)}`), { game: 'playing' }); assert.equal(large(there), says); if (q === 'Pearl') assert.match(there.region('cards'), /^Trades with "Pearl"/); assert.equal(there.main, q === 'blorbo' ? 'See all trades' : q === 'pulse' ? 'See this trade' : 'See the nearest one'); }
});

test('trades that are not there yet say why', { skip }, async () => {
  const coming = await open(wikelo(), { who: 'new', lists: 'coming' }); assert.equal(large(coming), "Wikelo's trades are on their way"); assert.match(coming.region('head'), /A trader who builds ships and gear out of things you find\. His trades come in by themselves, this page fills in then\.$/);
  const lost = await open(wikelo(), { who: 'new', lists: 'lost' }); assert.equal(large(lost), "Wikelo's trades could not be loaded"); assert.equal(lost.main, 'Try again');
  const one = await open(trade(GOLEM), { who: 'new', lists: 'coming' }); assert.equal(large(one), "Wikelo's trades are on their way"); const gone = await open(trade('nothing-like-it'), { game: 'playing' }); assert.equal(large(gone), 'That trade is no longer in the data'); await gone.press('See all trades'); assert.deepEqual(gone.went, { screen: 'progress', tab: 'wikelo' });
});

// --- One trade ---
const find2 = (page, title) => page.api.wikelo().find((t) => t.title === title).uuid; const have = (page) => page.root.querySelectorAll('.r-cards input').map((x) => Number(x.value)); const mineOf = (page, id) => page.api.goals().own.filter((g) => g.from?.id === id);

test('a trade says what to bring, what it gives and where the rest comes from', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing' }); assert.equal(large(page), 'Bring 2 Wikelo Favors and 15 ASD Secure Drives'); assert.match(page.region('head'), /Then Wikelo gives you the Drake Golem Wikelo Work Special\. The job is called "Golem Rocks" and gives 30 points\.$/); assert.equal(page.main, 'Add to goals'); assert.deepEqual(have(page), [0, 0]);
  assert.match(page.region('cards'), /Four of his trades give one No shop sells it\..*Jobs from Hockrow Agency give it No shop sells it\./); assert.match(page.part('Before that'), /Do "Wikelo Arrive to System" first I have done it CrimeStat of 2 or lower ?Yours is 0/); assert.match(page.part('Hand it in'), /At Dasi Station, 2 min away Kinga or Selo Station will do, too\. Show the way About Wikelo$/);
  await page.press('Four of his trades give one'); assert.deepEqual(page.went, { screen: 'progress', tab: 'wikelo', kind: 'Favors and parts' }); await page.back(); await page.press('Show the way'); assert.equal(page.went.place, 'Wikelo Emporium Dasi Station'); await page.back(); await page.press('About Wikelo'); assert.deepEqual(page.went, { screen: 'help', tab: 'guide', id: 'Wikelo' }); await page.back(); await page.press('ASD Secure Drive'); assert.deepEqual(page.went, { screen: 'gear', id: 'item|asd secure drive' });
  assert.match((await open(trade(GOLEM), { who: 'new' })).part('Hand it in'), /At a Wikelo Emporium: Dasi, Kinga or Selo in Stanton Show the way/);
  const wide = await open(trade(GOLEM), { game: 'playing', form: 'wide' }); assert.equal(wide.part('Before that'), 'Before that Do "Wikelo Arrive to System" first I have done it'); // the CrimeStat is settled anyway
});

test('a prize without a picture is a whole card', { skip }, async () => {
  for (const [id, says, drawn] of [[GOLEM, 'Drake Golem Wikelo Work Special', 'figure.to-scale'], [HEATWAVE, 'Strata Core Heatwave', '.drawing'], [GATE, 'A random prize', 'img']]) {
    const page = await open(trade(id), { game: 'playing' }); const card = page.root.querySelector('[data-key="prize"]'); assert.ok(words(card).startsWith(`You get ${says}`), words(card)); assert.ok(card.querySelector(drawn), `${says} has nothing drawn`); assert.equal(card.querySelector('figcaption'), null); assert.doesNotMatch(page.ear, JUNK);
  }
  const ask = { entryMore: () => ({ id: 'x', image: 'https://media.starcitizen.tools/golem.webp', url: 'https://starcitizen.tools/Golem' }), missionMore: () => ({ pools: [{ items: [{ name: 'ASD Secure Drive', blueprintId: 'b1' }] }] }) };
  const page = await open(trade(find2(await open(wikelo(), { game: 'playing' }), 'Prospects Look Good')), { game: 'playing', answers: ask }); await page.settled(); assert.match(words(page.root.querySelector('[data-key="prize"]')), /MISC Prospector Wikelo Work Special.*Picture: Star Citizen Wiki/); assert.equal(page.root.querySelector('[data-key="prize"] img').getAttribute('src'), 'https://media.starcitizen.tools/golem.webp');
});

test('a warning that can kill stands at the steps it is about, and at all of them when it is about none', { skip }, async () => {
  const page = await open('progress?tab=goal', { game: 'playing' }); const deadly = /\bkills?\b|\bdies?\b|\bdestroyed\b|\bexplode\b|lose your ship/i;
  for (const g of page.api.goals().builtIn.filter((x) => x.warnings.some((w) => deadly.test(w)))) {
    if (!g.begun) { await page.api.startGoal(g.id, true); await page.news('book'); }
    for (const w of g.warnings.filter((x) => deadly.test(x))) { const own = g.steps.filter((s) => s.warnings?.includes(w)); for (const s of own.length ? own : g.steps.filter((x) => !x.ladder && !x.warnings)) { page.view.set({ id: g.id, step: s.id }); await page.settled(); assert.ok(page.region('cards').includes(w), `${g.id}/${s.id}: ${w}`); } }
  }
});

test('nothing brought makes no goal, and pieces are whole', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing' }); for (const x of ['', '0', '-5', '0.5']) { await page.type('How many ASD Secure Drive', x); await page.news('book'); await page.settled(); assert.equal(mineOf(page, GOLEM).length, 0, x); }
  await page.type('How many ASD Secure Drive', '1.5'); await page.settled(); assert.equal(mineOf(page, GOLEM).length, 0); // the field says that this is no number of drives
  await page.type('How many ASD Secure Drive', '1'); await page.news('book'); await page.settled(); assert.equal(mineOf(page, GOLEM)[0].steps[1].have, 1);
});

test('under Guide me his first trade is the first step while it is open, then the next one counts', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing', guided: true }); assert.match(page.part('How it goes'), /^How it goes 1 Now Do his first trade/); await page.press('Do his first trade'); assert.equal(page.went.id, GATE); await page.back();
  await page.api.setDid(GATE, true); await page.news('book'); await page.settled(); assert.doesNotMatch(page.part('How it goes'), /first trade/); assert.match(page.part('How it goes'), /^How it goes 1 Now Take the job/);
});

test('cargo has its price for 1 SCU, says how little there is, and what nobody knows is called so', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing' }); let scu = 0; let unknown = 0;
  for (const x of page.api.wikelo()) { page.view.set({ id: x.uuid }); await page.settled(); const text = page.region('cards'); scu += /aUEC for 1 SCU in/.test(text); unknown += /Nobody knows yet where it comes from\./.test(text); }
  assert.ok(scu > 0, `${scu}`); assert.ok(unknown > 0, `${unknown}`);
  const id = page.api.wikelo().find((x) => x.title === 'ATLS Orange Line').uuid; const trades = page.api.wikelo(); page.view.set({ id }); await page.settled(); assert.match(page.region('cards'), /Corundum 2,508 aUEC for 1 SCU in SAL-5/); // the shop that has as much as he wants, not the 1 SCU at Levski
  const short = trades.map((x) => (x.uuid === id ? { ...x, wants: x.wants.map((w) => ({ ...w, offer: null })) } : x)); const less = await open(trade(id), { game: 'playing', answers: { wikelo: () => short } }); assert.match(less.region('cards'), /Corundum 2,822 aUEC for 1 SCU in Levski 9 min, one jump, only 1 SCU in stock\./);
});

test('typing how many you have makes it a goal and keeps the number', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing' }); assert.equal(mineOf(page, GOLEM).length, 0); await page.type('How many ASD Secure Drive', '3'); await page.news('book'); await page.settled(); const [g] = mineOf(page, GOLEM); assert.deepEqual(g.steps.slice(0, 2).map((s) => s.have), [0, 3]);
  assert.equal(page.said, 'Added to your goals.'); assert.deepEqual(have(page), [0, 3]); assert.equal(large(page), 'Bring 2 Wikelo Favors and 12 more ASD Secure Drives'); assert.equal(page.main, 'I have all of it');
  const there = await open(trade(GOLEM), { game: 'playing', before: async (api) => { const made = await api.addGoalFrom('wikelo', GOLEM); await api.count(made.id, made.steps[1].id, 3); } }); assert.deepEqual(have(there), [0, 3]); await there.type('How many Wikelo Favor', '2'); await there.news('book'); await there.settled(); assert.equal(large(there), 'Bring 12 more ASD Secure Drives'); assert.equal(mineOf(there, GOLEM).length, 1);
});

test('a trade is one goal, however often it is added', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing' }); await page.press('Add to goals'); await page.news('book'); await page.settled(); assert.equal(page.said, 'Added to your goals.'); assert.equal(page.main, 'I have all of it'); assert.ok(!page.presses.includes('Add to goals')); assert.equal(mineOf(page, GOLEM).length, 1);
  await page.press('Open the goal'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goal', id: mineOf(page, GOLEM)[0].id }); await page.back(); await page.type('How many Wikelo Favor', '1'); await page.news('book'); await page.settled(); assert.equal(mineOf(page, GOLEM).length, 1);
});

test('nothing says you have it unless you wrote it down', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing' }); assert.deepEqual(have(page), [0, 0]); assert.doesNotMatch(page.text, /Written down|You have it/);
  const there = await open(trade(GOLEM), { game: 'playing', before: (api) => api.addStash('ASD Secure Drive', 'Area 18', 2, 'item|asd secure drive') }); assert.deepEqual(have(there), [0, 2]); assert.match(there.region('cards'), /Written down: 2 in Area 18/); assert.equal(large(there), 'Bring 2 Wikelo Favors and 13 more ASD Secure Drives');
  await there.press('Add to goals'); await there.news('book'); await there.settled(); assert.deepEqual(mineOf(there, GOLEM)[0].steps.slice(0, 2).map((s) => s.have), [0, 2]); assert.deepEqual(have(there), [0, 2]);
});

test('all of it there leads to him, then the trade is over and can start again', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing', before: (api) => api.setDid(GATE, true) }); await page.press('Add to goals'); await page.news('book'); await page.settled(); await page.press('I have all of it'); await page.news('book'); await page.settled(); assert.deepEqual(have(page), [2, 15]); assert.equal(large(page), 'You have it all. Hand it in at Dasi Station'); assert.equal(page.main, 'Show the way to Dasi Station');
  await page.note.undo(); await page.news('book'); await page.settled(); assert.deepEqual(have(page), [0, 0]); await page.press('I have all of it'); await page.news('book'); await page.settled(); await page.press('I have traded it'); await page.news('book'); await page.settled(); assert.equal(large(page), 'You have done this trade'); assert.match(page.region('cards'), /^You got Drake Golem/); assert.equal(page.main, 'See all trades');
  await page.press('Do it again'); await page.news('book'); await page.settled(); assert.deepEqual(have(page), [0, 0]); assert.equal(large(page), 'Bring 2 Wikelo Favors and 15 ASD Secure Drives'); await page.note.undo(); await page.news('book'); await page.settled(); assert.equal(large(page), 'You have done this trade');
});

test('what he wants done first is said, asked and one press away', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing' }); await page.press('Do "Wikelo Arrive to System" first'); assert.deepEqual(page.went, { screen: 'progress', tab: 'trade', id: GATE }); assert.equal(large(page), 'Bring 1 Vestal Water and 3 Tundra Kopion Horns'); assert.match(page.region('cards'), /This trade works only once\./); assert.doesNotMatch(page.part('Before that'), /only once/); await page.back();
  await page.press('Add to goals'); await page.press('I have all of it'); await page.news('book'); await page.settled(); assert.equal(large(page), 'You have it all, but he wants "Wikelo Arrive to System" done first'); assert.equal(page.main, 'See his first trade');
  await page.press('I have done it'); await page.news('book'); await page.settled(); assert.deepEqual(page.calls('setDid'), [[GATE, true]]); assert.equal(page.main, 'Show the way to Dasi Station'); assert.ok(!page.presses.includes('I have done it'));
});

test('a rank he asks for can be told, and one that is too low or a CrimeStat stands in the way', { skip }, async () => {
  const WOLF = '3c839c32-d313-4c13-ade0-eb45b5bdea4b'; const LADDER = 'Wikelo Emporium|Wikelo'; const rep = (page) => page.api.repTracks().find((t) => t.id === LADDER).rep;
  const page = await open(trade(WOLF), { game: 'playing', before: async (api) => { await api.setDid(GATE, true); const g = await api.addGoalFrom('wikelo', WOLF); await api.count(g.id, g.steps[0].id, 5); } }); assert.equal(large(page), 'You have it all. Hand it in at Dasi Station'); assert.match(page.part('Before that'), /Very Good Customer with Wikelo Emporium, 340 points ?Your standing there isn't known yet I have it/);
  await page.press('I have it'); await page.news('book'); await page.settled(); assert.equal(rep(page), 340); assert.ok(!page.presses.includes('I have it')); await page.note.undo(); await page.news('book'); await page.settled(); assert.equal(rep(page), null);
  await page.api.setRep(LADDER, 0); await page.news('book'); await page.settled(); assert.equal(large(page), 'You have it all, but you need the rank Very Good Customer first'); assert.equal(page.main, 'Show this ladder'); await page.press('Show this ladder'); assert.deepEqual(page.went, { screen: 'progress', tab: 'rank', id: LADDER }); await page.back();
  const wanted = await open(trade(GOLEM), { who: 'new', before: async (api) => { await api.setDid(GATE, true); await api.setCrime(3); const g = await api.addGoalFrom('wikelo', GOLEM); await api.count(g.id, g.steps[0].id, 2); await api.count(g.id, g.steps[1].id, 15); } }); assert.equal(large(wanted), 'You have it all, but get rid of your CrimeStat first'); assert.equal(wanted.main, 'How to lose it'); assert.match(wanted.part('Before that'), /CrimeStat of 2 or lower ?Yours is 3 How to lose it/);
});

test('without a known place to hand it in, the main button notes the trade as done', { skip }, async () => {
  const page = await open(trade(GOLEM), { game: 'playing', answers: { places: () => ({ rows: [] }) }, before: async (api) => { await api.setDid(GATE, true); const g = await api.addGoalFrom('wikelo', GOLEM); for (const [i, n] of [2, 15].entries()) await api.count(g.id, g.steps[i].id, n); } });
  assert.equal(large(page), 'You have it all. Hand it in at a Wikelo Emporium'); assert.equal(page.main, 'I have traded it'); assert.equal(page.presses.filter((x) => x === 'I have traded it').length, 1); await page.press('I have traded it'); assert.equal(large(page), 'You have done this trade');
});

test('a trade nobody has written down the things for says so', { skip }, async () => {
  const known = (await open(trade(GOLEM), { game: 'playing' })).api.wikelo(); const page = await open(trade(GOLEM), { game: 'playing', answers: { wikelo: () => known.map((t) => (t.uuid === GOLEM ? { ...t, wants: [], share: 0, sum: null } : t)) } });
  assert.equal(large(page), 'What he wants is not known'); assert.equal(page.main, 'See the job'); assert.match(page.region('cards'), /^You get Drake Golem Wikelo Work Special/); assert.equal(page.presses.filter((x) => x === 'See the job').length, 1); assert.doesNotMatch(page.ear, JUNK);
});

test('the longest trades stay short in the large line, and nothing he asks for is lost', { skip }, async () => {
  const page = await open(trade(POLARIS), { game: 'playing' }); const t = page.api.wikelo().find((x) => x.uuid === POLARIS); assert.equal(large(page), 'Bring 50 Wikelo Favors and 19 other things'); assert.equal(page.rows('want').length, 6); await page.press('Show 14 more'); assert.equal(page.rows('want').length, 20); for (const w of t.wants) assert.ok(page.region('cards').includes(w.name), w.name);
  const each = await open(trade(GOLEM), { game: 'playing' });
  for (const x of each.api.wikelo()) { each.view.set({ id: x.uuid }); await each.settled(); assert.ok(large(each).startsWith('Bring ') && large(each).length <= 90, large(each)); assert.doesNotMatch(each.ear, JUNK, x.title); assert.equal(each.main, 'Add to goals', x.title); assert.ok(have(each).length >= Math.min(x.wants.length, 6), x.title); assert.ok(each.count <= 185, `${x.title} has ${each.count} words`); }
});

// --- All of them ---
test('from the large line one Tab leads to the main button', { skip }, async () => {
  for (const address of [goals(), goal('worm'), goal('worm&step=maint'), goal('siege-orison'), wikelo(), wikelo('&q=carinite'), trade(GOLEM), trade(POLARIS), timers(), timers('&part=hangar')]) for (const form of ['tall', 'wide', 'narrow']) {
    const page = await open(address, { game: 'playing', form }); const every = page.root.querySelectorAll('*'); const behind = every.slice(every.indexOf(page.root.querySelector('h1')) + 1);
    const next = behind.find((e) => e.matches('button, a[href], input, textarea, [tabindex="0"]') && e.checkVisibility() && e.getAttribute('tabindex') !== '-1'); assert.ok(next.matches('.main'), `${address} ${form}: ${words(next)}`); assert.equal(page.root.querySelectorAll('h1').length, 1); assert.doesNotMatch(page.ear, JUNK);
  }
});

test('Back brings the group, the list and the search back', { skip }, async () => {
  const page = await open(wikelo('&kind=Weapons&show=all'), { game: 'playing' }); assert.equal(page.rows('trades').length, 11); const [first] = page.rows('trades'); await page.press(page.presses.find((x) => x.startsWith('Fresnel'))); assert.equal(page.went.tab, 'trade'); await page.back();
  assert.equal(page.went.kind, 'Weapons'); assert.equal(page.went.show, 'all'); assert.equal(page.rows('trades')[0], first); const there = await open(wikelo('&q=carinite'), { game: 'playing' }); await there.press('See the nearest one'); await there.back(); assert.equal(large(there), '9 of his trades ask for Carinite');
});
