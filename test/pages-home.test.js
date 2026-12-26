'use strict';
// Home, the first minute (hello) and "New in 5.0" (news) in the new window. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { taskOf } = require('../src/data/first');
const n = (x) => Math.round(x).toLocaleString('en-US');
const FRAME = 32; const MIN = 60000; const NOW = 1798099373644; // so many words the frame shows around a page, and the time of the sample data
const ELESPO = 'commodity|elespo:510:507'; const GLADIUS = 'b6b59889-7226-458e-a6b0-1c9392128a3c'; const FOXFIRE = 'dadc9318-d0f2-48c2-aad4-f2dd0c5f7fd3';
const WAY = { kind: 'way', stops: [{ place: 'CRU-L1 Ambitious Dream Station, Crusader', system: 'Stanton' }] };
/** A page with other answers laid over the real ones: over(api) gives those. */
const laid = async (address, over, { before = null, ...more } = {}) => {
  if (!before && !more.game) return open(address, { ...more, answers: over((await open(address, more)).api) }); // without the game one service does for all of them
  let own = {}; return open(address, { ...more, before: async (api) => { await before?.(api); own = over(api); }, answers: new Proxy({}, { get: (_, call) => own[call] }) });
};
/** What comes first, made up: the first line, and what is true too. */
const says = (first, ...more) => async () => ({ ...first, rest: more.map((x) => x.kind), more });
const mains = (page) => page.root.querySelectorAll('.main').filter((b) => b.checkVisibility()).length;
const times = (text, words) => text.split(words).length - 1;
const down = { kind: 'down', at: NOW - 2 * MIN, path: 'Daymar, Crusader, Stanton', help: 'unconscious', key: `down:${NOW - 2 * MIN}` }; const wanted = { kind: 'wanted', crime: 2, help: 'wanted-by-law', key: 'wanted:2' };
const timer = { id: 'x1', text: 'Refinery order at ARC-L1', until: NOW - 74 * MIN, left: 0, over: true };

// --- What comes first ---
test('what you started with a press goes before what the guide or the game says', { skip }, async () => {
  const page = await open('home', { game: 'playing', guided: true, before: (api) => api.follow(WAY) });
  assert.equal(page.big, 'Fly to CRU-L1 4 min of quantum travel, plus take-off and landing'); assert.equal(page.main, 'Go on'); assert.equal(times(page.text, 'Tracked: Small cargo haul to Area 18, 35 min left'), 1); assert.doesNotMatch(page.text, /Start up and leave the hangar|Deliver 2 more/);
});
test('Home answers what comes first', { skip }, async () => {
  const rows = [
    ['You were knocked out 2 min ago', 'Get back up', /knocked out/, () => ({ first: says(down) }), {}], ['You are wanted: CrimeStat 2', 'Clear my name', /CrimeStat 2/, () => ({ first: says(wanted) }), {}],
    ['You died 4 min ago near Daymar', 'Get my things back', /You died/, () => ({}), { game: 'rough' }], ['Quantum fuel is down to 10%', 'What to do', /Quantum fuel/, () => ({}), { game: 'rough', before: (api) => api.first({ away: 'dead:1798099133644' }) }],
    ['Deliver 2 more SCU of Agricium to Area 18 you are there', 'Open the job', /Deliver 2 more/, (api) => ({ first: async () => { const j = (await api.game()).now.job; return says({ kind: 'hurry', job: { ...j, endsAt: NOW + 9 * MIN, left: 9 * MIN, todo: taskOf(j.step) } })(); } }), { game: 'playing' }],
    ['Fly to Chawla\'s Beach and buy 34 SCU of Elespo for 204,000 aUEC', 'Go on', /Fly to Chawla/, () => ({}), { before: (api) => api.follow({ kind: 'run', id: ELESPO }) }], ['Start up and leave the hangar The hangar doors only open after you ask for permission.', 'Show me how', /Start up and leave/, () => ({}), { guided: true }],
    ['Deliver 2 more SCU of Agricium to Area 18 you are there', 'Open the job', /Agricium/, () => ({}), { game: 'playing' }], ['Refinery order at ARC-L1: time is up Since 10:48 PM yesterday.', 'Done, remove it', /Refinery order at ARC-L1/, () => ({ first: says({ kind: 'timer', timer }), timers: async () => [timer] }), {}],
    ['306,000 profit with one run 34 SCU of Elespo, 17 boxes to move by hand', 'Show me this run', /306,000/, () => ({}), {}], ['~106,250 for 19 min of work Orange Level Contract: Destroy Outlaw Threat, in Stanton', 'Show me this job', /106,250/, () => ({}), { before: (api) => api.setSettings({ shipId: GLADIUS }) }],
    ['Pick wild plants for Rayari ~86,250 to 103,500 aUEC in about 30 min', 'Show me how', /wild plants/, (api) => ({ first: async () => { const w = await api.coachWays(); return says({ kind: 'earn', way: w.rows.find((x) => x.id === w.answer) })(); } }), {}],
    ['Which ship do you fly? With your ship and your money this page shows what pays best for you.', 'Pick your ship', /Which ship/, () => ({}), { who: 'new' }], ['How much money do you have? With your money this page shows what pays best for you.', 'Tell me', /How much money/, () => ({ first: says({ kind: 'ask', ask: 'money' }) }), { who: 'new' }],
    ['Nothing is waiting for you Pick what you feel like doing.', 'Ways to earn', /Nothing is waiting/, () => ({ first: async () => null }), {}],
  ];
  for (const [big, main, once, over, options] of rows) { const page = await laid('home', over, options); assert.equal(page.big, big); assert.equal(page.main, main); assert.equal(mains(page), 1); assert.equal(times(page.text, once), 1, `${once} stands there once: ${page.text}`); }
});
test('trouble folds everything else away until it is dealt with', { skip }, async () => {
  const page = await open('home', { game: 'rough' }); assert.equal(page.big, 'You died 4 min ago near Daymar'); assert.match(page.region('head'), /1 Press I\. What you wore should still be on you\. 2 Follow the marker of your old body/);
  assert.match(page.region('cards'), /^Quantum fuel is down to 10% .+ What to do.* Water is down to 15% .+ What to do/); assert.equal(times(page.region('cards'), 'What to do'), 2); assert.doesNotMatch(page.text, /Coming up|Best trade run|Best job|New in 5\.0|Prices/);
  assert.match(page.region('left'), /On the way to Port Tressler, there in 2 min Tracked: A job nobody has written down Show the rest of Home$/);
  await page.press('Show the rest of Home'); assert.match(page.text, /Coming up/); assert.match(page.text, /Best job for you/); await page.press('Fold it again'); assert.doesNotMatch(page.text, /Coming up/);
  await page.press('Not now'); assert.deepEqual(page.calls('first').at(-2), [{ away: 'dead:1798099133644' }]); assert.equal(page.big, 'Quantum fuel is down to 10%'); await page.press('Not now'); assert.equal(page.big, 'Water is down to 15%'); await page.press('Not now');
  assert.equal(page.big, 'A job nobody has written down'); assert.match(page.text, /Coming up/); await page.again(); assert.equal(page.big, 'A job nobody has written down', 'it stays put away');
  const later = await laid('home', () => ({ first: says(down, wanted), game: null }), {}); assert.match(later.region('head'), /Hold M to call other players/);
});
test('an accident while one is wanted says what not to do', { skip }, async () => {
  const over = (crime) => (api) => ({ first: says(down), game: async () => { const g = await api.game(); return { ...g, now: { ...g.now, crime } }; } });
  assert.match((await laid('home', over(2), { game: 'playing' })).region('head'), /Don't give up while you are wanted by the law: you can wake up in prison\.$/); assert.doesNotMatch((await laid('home', over(0), { game: 'playing' })).region('head'), /prison/);
});

// --- The job ---
test('a job is taken apart into what is still to do', { skip }, async () => {
  const at = (step, more = {}) => laid('home', (api) => ({ first: async () => { const j = (await api.game()).now.job; return says({ kind: 'job', job: { ...j, step, left: 35 * MIN, todo: taskOf(step), ...more } })(); } }), { game: 'playing' });
  const page = await at('Deliver 3/5 SCU of Agricium to Area 18'); assert.equal(page.big, 'Deliver 2 more SCU of Agricium to Area 18 you are there'); assert.match(page.region('head'), /3 of 5 delivered 35 min left Small cargo haul to Area 18, for Covalex$/); assert.deepEqual([page.root.querySelectorAll('img.crate').length, page.root.querySelectorAll('.crate.gone').length].map((x, i) => (i ? x : x - page.root.querySelectorAll('.rise img').length)), [3, 2]);
  const none = await at('Deliver 0/5 SCU of Agricium to Area 18'); assert.equal(none.big, 'Deliver 5 SCU of Agricium to Area 18 you are there'); assert.match(none.region('head'), /0 of 5 delivered/);
  const all = await at('Deliver 5/5 SCU of Agricium to Area 18'); assert.match(all.big, /^All 5 SCU delivered of Agricium to Area 18/); const many = await at('Collect 40/64 SCU of Gold from Baijini Point'); assert.match(many.big, /^Collect 24 more SCU of Gold from Baijini Point/); assert.match(many.region('head'), /40 of 64 collected/); assert.equal(many.root.querySelectorAll('.r-head .crate').length, 0, 'over twelve it is a bar');
  const plain = await at('Find the missing courier'); assert.equal(plain.big, 'Find the missing courier'); assert.match(plain.region('head'), /2 of 5 steps done 35 min left Small cargo haul to Area 18, for Covalex$/); const bare = await at(null, { endsAt: null, total: 0 }); assert.equal(bare.big, 'Small cargo haul to Area 18'); assert.match(bare.region('head'), /^Small cargo haul to Area 18 for Covalex$/);
});
test('a job that is in no list still opens a page', { skip }, async () => {
  const page = await open('home', { game: 'rough', before: (api) => { api.first({ away: 'dead:1798099133644' }); api.first({ away: 'low:jump fuel:10' }); api.first({ away: 'low:water:15' }); } });
  assert.equal(page.big, 'A job nobody has written down'); assert.equal(page.region('head'), 'A job nobody has written down'); await page.press('Open the job'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', byGame: true });
});

// --- The run and the job that pay best ---
test('the best run begins where you are', { skip }, async () => {
  const page = await open('home', { game: 'playing' }); const card = page.part('Best trade run'); assert.match(card, /306,000 profit 34 SCU of Elespo 1 day old 9 min and one jump away Costs 204,000 of your 214,500 In Pyro nobody protects you All runs/); assert.match(card, /Chawla's Beach buy at 6,000 Ashland sell at 15,000/);
  const off = await open('home'); assert.match(off.region('right'), /^Starts at Chawla's Beach, Pyro IV\. Say where you are/); await off.press('Say where you are'); assert.deepEqual(off.asks, ['place']); assert.match(off.region('head'), /Costs 204,000 of your 214,500 In Pyro nobody protects you$/);
  const later = await open('home', { game: 'later' }); assert.match(later.region('right'), /^Counted from Area 18, where you were 10 h ago\. Somewhere else\?/); assert.match(later.region('cards'), /^Area 18 9 min, one jump Chawla's Beach, Pyro IV buy at 6,000, 1 day old, 89 SCU in stock under 1 min Ashland, Ignis sell at 15,000, 1 day old, room for 761 SCU/);
  const none = await open('home', { before: (api) => api.setSettings({ shipId: GLADIUS }) }); assert.match(none.big, /^~106,250 for 19 min of work/); assert.match(none.part('Best trade run'), /Your Gladius has no room for cargo, so no run fits\. Count with another ship/); await none.press('Count with another ship'); assert.deepEqual(none.asks, ['ship']);
  const poor = await open('home', { before: (api) => api.coachMoney(0) }); assert.match(poor.part('Best trade run'), /Your money buys no cargo yet\. This needs none: Pick wild plants for Rayari\. Show me how/); await poor.press('Show me how'); assert.deepEqual(poor.went, { screen: 'jobs', tab: 'ways', way: 'plants-for-rayari' });
});
test('a learner is not sent to another star system', { skip }, async () => {
  for (const home of ['Area 18', null]) {
    const page = await open('home', { who: 'sample', guided: true, before: (api) => { api.coachSet({ on: true, asked: true, ...(home && { home }) }); api.coachJump('first-delivery') ?? api.coachJump('open-contracts'); } }); assert.equal(page.data.learning, 0); assert.match(page.region('cards'), /Your first money/); assert.doesNotMatch(page.region('cards'), /Best trade run/, 'one card under the step'); await page.press('Show the rest of Home'); assert.doesNotMatch(page.region('cards'), /Pyro|Nyx/, page.region('cards'));
    assert.equal(page.data.run.from.system, 'Stanton'); assert.equal(page.data.run.to.system, 'Stanton'); assert.match(page.region('cards'), /Only Stanton and 80% of your money, because Guide me is on/); await page.press('Fold it again');
  }
  const beyond = (api) => ({ bestJobs: async () => ({ ...await api.bestJobs(), guided: 'Stanton', beyond: {} }), runs: async () => ({ ...await api.runs(), unguided: null }) }); const job = await laid('home', beyond, { guided: true, before: (api) => api.coachJump('carry-medpens') }); assert.match(job.region('cards'), /Best trade run/); await job.press('Show the rest of Home');
  assert.match(job.region('cards'), /with Ling Hauling Only Stanton, because Guide me is on/); assert.doesNotMatch(job.region('cards'), /80% of your money/, 'only where the answer is another one'); await job.press('Fold it again');
  const early = await open('home', { guided: true }); assert.doesNotMatch(early.text, /Best trade run|Best job for you/); assert.match(early.region('cards'), /Your first money .+ Show me how Something went wrong\? 46 fixes, each in a few steps Find the fix$/);
});
test('a job behind a jump tunnel has to bring a tenth more, with the flight counted', { skip }, async () => {
  const page = await open('home', { game: 'playing' }); assert.match(page.part('Best job for you'), /~479,500 for 65 min Cargo Hauling Opportunity with Ling Hauling Rough pay, can be half or double/, 'with a notice the place goes, never the warning'); assert.match((await open('home', { game: 'playing', settings: SEEN })).part('Best job for you'), /In Stanton Rough pay, can be half or double/); const gladius = await open('home', { before: (api) => api.setSettings({ shipId: GLADIUS }) }); assert.match(gladius.big, /Orange Level Contract: Destroy Outlaw Threat, in Stanton/);
  const there = await open('home', { before: (api) => api.setSettings({ at: { place: 'Checkmate, Monox', name: 'Checkmate', system: 'Pyro', by: 'you', seen: NOW } }) }); assert.match(there.part('Best job for you'), /Red Wind/); const seen = await open('home', { settings: { ...SEEN, gameAsked: true, at: { place: 'Checkmate, Monox', name: 'Checkmate', system: 'Pyro', by: 'you', seen: NOW } } }); assert.match(seen.part('Best job for you'), /In Pyro/);
});
test('an unknown player is asked, not guessed at', { skip }, async () => {
  const page = await open('home', { who: 'new' }); assert.doesNotMatch(page.text, /46 SCU|50,000/); assert.equal(page.main, 'Pick your ship'); await page.press('Pick your ship'); assert.deepEqual(page.asks, ['ship']);
  assert.match(page.region('cards'), /^New to the game\? Guide me shows you every step, from your bed to your first money\. Guide me Your first money Finish the tutorial jobs: 40,000 to 45,000 aUEC in about 40 min\. Very safe, no ship needed\. Show me how Something went wrong\?/); assert.equal(page.region('left'), 'Pick your ship');
  await page.press('Guide me'); assert.deepEqual(page.went, { screen: 'hello', as: 'new' });
});
test('Home and the pages behind it say the same number', { skip }, async () => {
  const page = await open('home', { game: 'playing' }); const [runs, jobs, you, list, rank] = [await page.api.runs(), await page.api.bestJobs(), await page.api.you(), await page.api.missions({ mine: 'can', limit: 1 }), (await page.api.nextRanks({ limit: 1 }))[0]]; const { rows: [j] } = jobs;
  assert.match(page.part('Best trade run'), new RegExp(`^Best trade run ${n(runs.best.profit)} profit ${n(runs.best.scu)} SCU of ${runs.best.name}`)); assert.match(page.part('Best job for you'), new RegExp(`^Best job for you ~${n(j.net)} for ${Math.round(j.minutes)} min ${j.title}`));
  assert.equal(you.open.can, list.total); assert.match(page.part('Best job for you'), new RegExp(`All ${list.total} jobs open to you`)); assert.equal(rank.runs, 1); const read = await open('home', { game: 'playing', settings: { newsSeen: '5.0.0' } }); assert.match(read.region('left'), new RegExp(`One more job makes you ${rank.next.name} with ${rank.faction}`)); assert.match(read.region('left'), /Kill the worm: 1 of 11 steps$/);
  const go = async (words) => { const p = await open('home', { game: 'playing', settings: { newsSeen: '5.0.0' } }); await p.press(words); return p.went; };
  for (const [words, to] of [['Best trade run', { screen: 'sell', tab: 'runs', run: ELESPO }], ['All runs', { screen: 'sell', tab: 'runs', side: 'any' }], ['Best job for you', { screen: 'jobs', tab: 'job', id: j.uuid }], ['All 175 jobs open to you', { screen: 'jobs', tab: 'can' }], ['One more job makes you Member', { screen: 'progress' }], ['Kill the worm', { screen: 'progress', tab: 'goal', id: 'worm' }], ['Prices 13 h', { screen: 'settings', tab: 'data' }], ['Open the job', { screen: 'jobs', tab: 'job', byGame: true, id: '0466b429-89a3-4d4b-a298-d1870092d0e1' }]]) assert.deepEqual(await go(words), to, words);
  for (const o of [{ game: 'playing' }, { game: 'playing', guided: true, before: (api) => api.coachJump('carry-medpens') }]) { const [, first] = (await open('home', o)).part('Best trade run').match(/^Best trade run ([\d,]+)/); const behind = await open(['sell', { tab: 'runs', side: 'any' }], o); assert.ok(behind.big.startsWith(first), `"All runs" begins with ${behind.big}, Home says ${first}`); }
  const all = await open('jobs?tab=can', { game: 'playing' }); assert.ok(all.big.startsWith(`${list.total} jobs`), all.big); assert.ok(all.text.includes(`~${n(j.net)}`), 'and the best job is named with the same pay');
});
test('empty parts are not there', { skip }, async () => {
  const page = await open('home', { who: 'new' }); assert.doesNotMatch(page.text, /Notes|Watched prices|Executive Hangar|Read in the game|Goals in hand|Coming up/); assert.ok(!page.presses.includes('Add to Home'));
  const known = await open('home'); assert.doesNotMatch(known.text, /Notes|Watched prices|Executive Hangar|Read in the game|Goals in hand/); assert.ok(known.presses.includes('Add to Home'));
});

// --- Time, news, added parts ---
const SEEN = { newsSeen: '5.0.0' }; const ALL = '+notes +prices +hangar +read +goals';
/** The clock of the page, not that of the service. */
const later = async (page, ms) => { (await import('../src/ui/parts/say.mjs')).setNow(page.now() + ms); page.view.redraw(); await page.settled(); };
test('minutes run on without anything jumping', { skip }, async () => {
  const page = await open('home', { game: 'playing', settings: { ...SEEN, home: '+notes' } }); const places = () => page.root.querySelectorAll('[data-key]').map((x) => x.getAttribute('data-key')); const at = places(); const { big } = page;
  assert.match(page.text, /3 of 5 delivered 35 min left/); assert.match(page.region('left'), /9 min 12:11 AM Insurance claim: Vulture 35 min 12:37 AM Your job ends/); const field = page.root.querySelector('textarea'); field.focus(); field.value = 'Buy a mul'; field.dispatch('input');
  await later(page, 5 * MIN); assert.match(page.text, /3 of 5 delivered 30 min left/); assert.match(page.region('left'), /4 min 12:11 AM Insurance claim: Vulture 30 min 12:37 AM Your job ends/); assert.deepEqual(places(), at); assert.equal(page.big, big); assert.equal(page.focus, 'Notes'); assert.equal(page.root.querySelector('textarea').value, 'Buy a mul');
});
test('Home closes no hole with a fold: rank and goal stand under the time line in the tall window', { skip }, async () => {
  const page = await open('home', { game: 'playing' }); assert.match(page.text, /New in 5\.0/); assert.match(page.region('left'), /One more job makes you .*Kill the worm: 1 of 11 steps$/); assert.doesNotMatch(page.text, /Show the rest/); await page.turn('wide'); assert.match(page.text, /Show the rest of Home/); assert.match(page.part('Best trade run'), /protects you Costs 204,000 of your 214,500 \+180,000 on the way back/);
});
test('"Done" pressed twice ticks one step', { skip }, async () => {
  const page = await open('home', { game: 'playing', before: (api) => api.follow({ kind: 'run', id: ELESPO }) }); assert.match(page.text, /Step 1 of 12/); await page.press('Done'); assert.deepEqual(page.calls('stepDone'), [[{ n: 1 }]]); await page.api.stepDone({ n: 1 }); await page.again(); assert.match(page.text, /Step 2 of 12/); await page.note.undo(); await page.again(); assert.match(page.text, /Step 1 of 12/);
});
test('while the first lists come in the bar has a name and a number', { skip }, async () => {
  const page = await open('home', { lists: 'coming' }); assert.match(page.region('left'), /^\w[\w ]+ \d+ of \d+ These work already/);
});
test('Home stays under the limit of words', { skip }, async () => {
  // 250 are the limit in two columns; the fullest state has 205 in the tall window, because rank and goal stay in sight under a notice, and 202 in the wide one
  for (const o of [{ game: 'playing' }, {}, { game: 'rough' }, { game: 'menu' }, { game: 'later' }, { who: 'new' }, { who: 'new', guided: true }, { game: 'playing', guided: true }, { game: 'playing', guided: true, before: (api) => api.coachJump('carry-medpens') }, { game: 'playing', lists: 'down' }, { lists: 'lost' }]) { // what one has added by hand is not counted: one put it there
    const page = await open('home', o); for (const form of ['tall', 'wide', 'narrow']) { await page.turn(form); assert.ok(page.count + FRAME + (o.lists === 'down' ? 13 : 0) < (form === 'narrow' ? 200 : 215), `${JSON.stringify(o)} ${form}: ${page.count} words and those of the frame`); }
    if (o.lists === 'down') assert.doesNotMatch(page.text, /New in 5\.0/, 'the window has a line of its own then, and one is enough');
  }
  // Without a notice two of the added parts stand open under the two cards, out of view in every window (s-partsoff-tall.png: 174 words in view). The other three wait behind one press.
  for (const more of [{}, { game: 'playing' }, { before: async (api) => { await api.addTimer('Refinery order at ARC-L1', 0.0001); } }]) for (const form of ['tall', 'wide', 'narrow']) {
    const page = await open('home', { settings: { gameAsked: true, home: ALL }, form, ...more }); assert.match(page.region('cards'), /Notes .*Watched prices .*Executive Hangar .*Read in the game .*Goals in hand/, `${form} ${JSON.stringify(more)}`); assert.equal(page.root.querySelectorAll('textarea').filter((t) => t.checkVisibility()).length, 1);
  }
});
test('what is new is said once per patch', { skip }, async () => {
  const page = await open('home', { game: 'playing' }); assert.match(page.region('right'), /New in 5\.0: 181 jobs, 83 open to you Show me Got it/); await page.press('Got it'); assert.deepEqual(page.calls('setSettings').at(-1), [{ newsSeen: '5.0.0' }]); await page.again(); assert.doesNotMatch(page.text, /New in 5\.0/);
  const again = await open('home', { game: 'playing', settings: SEEN }); assert.doesNotMatch(again.text, /New in 5\.0/); const next = await open('home', { game: 'playing', settings: { newsSeen: '4.10.0' } }); assert.match(next.text, /New in 5\.0/);
  await next.press('Show me'); assert.deepEqual(next.went, { screen: 'news' }); assert.deepEqual(next.calls('setSettings').at(-1), [{ newsSeen: '5.0.0' }]);
});
const moved = (from) => (api) => ({ you: async () => { const you = await api.you(); const all = (await api.repTracks()).filter((x) => x.ranks.length > 3).slice(from, from + 3); return { ...you, ranks: { ...you.ranks, moved: all.map((x, i) => ({ id: x.id, name: x.faction, was: i === 1 ? 'Old Hand' : x.ranks[2].name })) } }; } });
test('a rank from before the update is asked for until it is answered', { skip }, async () => {
  for (const [address, from] of [['home', 2], ['news', 5]]) { // others each time: "Not now" holds on every page until the helper starts again
    const page = await laid(address, moved(from)); const [a, b, c] = page.data.moved; const at = (m, n) => new RegExp(`5\\.0 changed the ranks of (the )?${m.name}\\. Are you still ${m.was}\\? ${n} of 3 Yes Choose Not now`);
    assert.match(page.text, at(a, 1)); assert.doesNotMatch(page.text, /New in 5\.0/, 'the question goes before the news'); await page.press('Not now'); assert.match(page.text, new RegExp(`5\\.0 changed the ranks of (the )?${b.name}\\. 2 of 3 Choose Not now`), 'an old name that is gone cannot be kept'); await page.again(); assert.match(page.text, /2 of 3/, 'what was put away stays away');
    await page.press('Not now'); assert.match(page.text, at(c, 3)); await page.press('Yes'); assert.deepEqual(page.calls('setRep').at(-1), [c.id, c.min]); assert.match(page.said, new RegExp(`^Noted: ${c.was} with (the )?${c.name}\\.$`)); await page.press('Choose'); assert.deepEqual(page.went, { screen: 'progress', tab: 'rank', id: c.id });
  }
});
test('"Yes" to a rank can be taken back: the number, its date and the rank of then', { skip }, async () => {
  const page = await open('home', {}); const { movedNote } = await import('../src/ui/pages/shared-home.mjs'); const { id } = (await page.api.repTracks()).filter((t) => t.ranks.length > 3)[10]; await page.api.setRep(id, 500); /* one no other test has put off with "Not now" */ const was = (await page.api.repTracks()).find((t) => t.id === id).rep; const toasts = [];
  const el = movedNote({ call: async (name, ...args) => page.api[name](...args), toast: (words, o) => toasts.push([words, o]), again() {}, redraw() {} }, { moved: [{ id, name: 'Covalex', was: 'Member', min: 900 }], patch: '5.0.0' }); [...el.querySelectorAll('button')].find((b) => /Yes/.test(b.textContent)).click(); await new Promise((r) => setTimeout(r, 50));
  assert.equal((await page.api.repTracks()).find((t) => t.id === id).rep, 900); assert.equal(toasts[0][0], 'Noted: Member with Covalex.'); await toasts[0][1].undo(); assert.equal((await page.api.repTracks()).find((t) => t.id === id).rep, was);
});
test('food and water that are both low are one trouble, and "Not now" puts both away', { skip }, async () => {
  const both = (api) => { const one = api.first(); const low = (what, share) => ({ kind: 'low', what, share, help: 'hungry-or-thirsty', key: `low ${what}`, more: [] }); return { first: (o) => (o ? api.first(o) : { ...one, ...low('food', 0.1), more: [low('water', 0.153)] }) }; };
  const page = await laid('home', both, { game: 'playing' }); assert.match(page.big, /^Food is down to 10% and water to 15%/); assert.equal(page.presses.filter((p) => /^What to do/.test(p)).length, 1); await page.press('Not now'); assert.deepEqual(page.calls('first').filter(([o]) => o?.away).map(([o]) => o.away), ['low food', 'low water']);
});
test('the game can fill Home in: said once there is nothing newer to say, and never again after "No thanks"', { skip }, async () => {
  const first = await open('home', { settings: { gameAsked: false } }); assert.match(first.text, /New in 5\.0/); assert.doesNotMatch(first.text, /Let the game fill this in/, 'one line at a time');
  const page = await open('home', { settings: { ...SEEN, gameAsked: false } }); assert.match(page.region('right'), /Let the game fill this in Your money, your place and your job come by themselves\. Connect to the game No thanks$/); await page.press('Connect to the game'); assert.deepEqual(page.went, { screen: 'settings', tab: 'game' }); await page.back();
  await page.press('No thanks'); assert.deepEqual(page.calls('setSettings').at(-1), [{ gameAsked: true }]); await page.again(); assert.doesNotMatch(page.text, /Let the game fill this in/);
  for (const o of [{ game: 'playing', settings: { ...SEEN, gameAsked: false } }, { who: 'new', settings: { ...SEEN, gameAsked: false } }]) assert.doesNotMatch((await open('home', o)).text, /Let the game fill this in/);
});
test('the whole path is walked: Home gives the advice of Guide me and no word for beginners', { skip }, async () => {
  const walk = (api) => { api.coachSet({ on: true, asked: true, level: 'new', home: 'Area 18' }); for (const part of api.coachPath()) for (const { id } of part.steps) api.coachStep(id, 'done'); };
  for (const o of [{ who: 'new' }, {}]) {
    const { big } = await open('guide', { ...o, before: walk }); const page = await open('home', { ...o, before: walk }); assert.equal(page.big, big); assert.match(page.text, /Your next goal Your first [\d,]+ aUEC/); assert.doesNotMatch(page.text, /New to the game|Your first money/); await page.press('Show me how'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'ways', way: 'plants-for-rayari' });
  }
  const off = await open('home', { who: 'new', before: (api) => { walk(api); api.coachSet({ on: false }); } }); assert.match(off.big, /^Which ship do you fly\?/); assert.doesNotMatch(off.text, /New to the game/, 'who has done steps is not new');
});
test('a way to earn whose pay nobody knows breaks nothing', { skip }, async () => {
  const unpaid = async (o) => { const { api } = await open('home', o); const first = await api.first(); const way = { ...(await api.coachWay('plants-for-rayari')), id: 'plants-for-rayari', pays: null }; return { first, way }; };
  const { way } = await unpaid({ who: 'new' }); const page = await open('home', { who: 'new', answers: { first: () => ({ kind: 'earn', key: 'e', rest: [], more: [], way }) } }); assert.match(page.big, /About 30 min, pay not known$/); assert.doesNotMatch(page.text, /null|undefined|NaN/);
});
test('a followed step is said once', { skip }, async () => {
  const made = (title, ...how) => ({ kind: 'follow', key: 'f', rest: [], more: [], follow: { kind: 'earn', id: 'x', headline: 'Mine gems with a ROC', go: { screen: 'mine', params: {} }, step: { n: 1, of: 6, title, how, keys: [] } } });
  for (const [title, how, says] of [['Rent a ROC', ['Rent a ROC.'], 'Rent a ROC.'], ['Rent a ROC', ['Rent a ROC.', 'Pay with aUEC.'], 'Rent a ROC. Pay with aUEC.'], ['Rent a Fortune', ['Rent a MISC Fortune or a Salvation.'], 'Rent a MISC Fortune or a Salvation.'], ['Sell it', ['Go to the counter.'], 'Sell it. Go to the counter.'], ['Sell it', [], 'Sell it']]) {
    const page = await open('home', { answers: { first: () => made(title, ...how) } }); assert.ok(page.region('head').endsWith(`Step 1 of 6 ${says}`), page.region('head'));
  }
});
test('a timer is added in a small window, taken away and brought back', { skip }, async () => {
  const page = await open('home', { game: 'playing', settings: SEEN }); const before = (await page.api.timers()).length; await page.press('Add a timer'); assert.ok(page.small, 'the window is there'); await page.press('Start'); assert.match(page.small, /How long does it take\? Put in hours or minutes first\./); assert.equal((await page.api.timers()).length, before); await page.type('Hours', 9999, { enter: false }); await page.press('Start'); assert.match(page.small, /A timer can run for \d+ days at most\./, 'why not is said where one looks'); await page.type('Hours', '0', { enter: false });
  await page.press('Insurance claim'); await page.type('Minutes', 25); assert.equal(page.small, null, 'Enter in a field starts it'); assert.deepEqual(page.calls('addTimer').at(-1), ['Insurance claim', 25]); assert.match(page.said, /^The helper tells you over the game at 12:2[78] AM\.$/); assert.match(page.region('left'), /25 min 12:2[78] AM Insurance claim/);
  const was = (await page.api.timers()).find((t) => /Vulture/.test(t.text)); await page.press(page.presses.find((x) => /Vulture/.test(x))); assert.match(page.small, /Ready at 12:11 AM, in 9 min/); await page.press('Remove'); assert.equal(page.said, 'The timer was removed.'); assert.doesNotMatch(page.region('left'), /Vulture/); await page.note.undo(); await page.settled(); assert.match(page.region('left'), /Insurance claim: Vulture/); assert.deepEqual((await page.api.timers()).find((t) => /Vulture/.test(t.text)).until, was.until, 'to the second it ran to before');
});
test('a refinery order taken off Home takes its load along, and Undo brings back both', { skip }, async () => {
  const page = await open('home', { settings: { ...SEEN, stripped: { 'commodity|gold': 20 } }, before: (api) => api.addTimer('Refinery order of 12 SCU Gold at ARC-L1', 30, false, { id: 'commodity|gold', scu: 12 }) }); const load = async () => (await page.api.settings()).stripped['commodity|gold'];
  await page.press(page.presses.find((x) => /12 SCU Gold/.test(x))); await page.press('Remove'); await page.settled(); assert.equal(await load(), 8); await page.note.undo(); await page.settled(); assert.equal(await load(), 20); assert.deepEqual((await page.api.timers()).find((x) => /Gold/.test(x.text)).load, { id: 'commodity|gold', scu: 12 });
});
test('what one adds to Home stands there until it is taken off, and one press brings it back', { skip }, async () => {
  const page = await open('home', { game: 'playing', settings: SEEN }); await page.press('Add to Home'); await page.press('Executive Hangar clock'); assert.match(page.calls('setSettings').at(-1)[0].home, /\+hangar/); await page.again(); assert.match(page.region('cards'), /Executive Hangar Match its five lights once/); await page.press('Set the clock'); assert.deepEqual(page.went, { screen: 'progress', tab: 'timers', part: 'hangar' }); await page.back();
  await page.press('Take off Home'); assert.equal(page.said, 'Executive Hangar clock is off Home.'); await page.again(); assert.doesNotMatch(page.region('cards'), /Executive Hangar/); await page.note.undo(); await page.again(); assert.match(page.region('cards'), /Executive Hangar/);
});
test('the servers are named when they are in trouble or when somebody asks for them', { skip }, async () => {
  const said = { ok: { ok: true, systems: [] }, down: { ok: false, systems: [{ name: 'Platform', status: 'operational', issues: [] }, { name: 'Persistent Universe', status: 'partial', issues: ['Login trouble in Europe.'] }] }, lost: { error: 'offline' } }; const at = (address, s) => laid(address, () => ({ serverStatus: async () => s }), { game: 'playing', settings: SEEN });
  const bad = await at('home', said.down); await bad.settled(); assert.match(bad.region('right'), /Persistent Universe has trouble: Login trouble in Europe Status page/); await bad.press('Status page'); assert.deepEqual(bad.calls('openLink').at(-1), ['https://status.robertsspaceindustries.com/']);
  const good = await at('home', said.ok); await good.settled(); assert.doesNotMatch(good.region('right'), /server/i); assert.match(good.region('foot'), /Game servers up/); const asked = await at('home?part=servers', said.ok); await asked.settled(); assert.match(asked.region('right'), /Game servers up Status page/); const lost = await at('home', said.lost); await lost.settled(); assert.match(lost.region('foot'), /Server status not known/);
});
test('a job stands in the star system one can take it in, and in none when nobody knows it', { skip }, async () => {
  const { jobAt, jobIn } = await import('../src/ui/pages/shared-home.mjs'); assert.equal(jobAt({ own: true, systems: ['Pyro', 'Stanton'] }, 'Stanton'), 'Stanton'); assert.equal(jobAt({ own: false, systems: ['Pyro'], also: ['Stanton'] }, 'Stanton'), 'Pyro'); assert.equal(jobAt({ own: true, systems: [] }, 'Stanton'), null); assert.equal(jobAt({ own: true, systems: ['Pyro'] }), 'Pyro');
  assert.deepEqual(jobIn({ own: true, systems: ['Pyro', 'Stanton'], way: null }, 'Stanton'), [{ sign: 'pin', words: 'In Stanton' }]); assert.deepEqual(jobIn({ own: true, systems: [], way: null }, 'Stanton'), []);
  const page = await laid('home', (api) => ({ first: async () => { const j = (await api.bestJobs()).rows.find((x) => !x.systems.length); return says({ kind: 'work', work: j })(); } }), {}); assert.doesNotMatch(page.big, /undefined|null|, in/);
});

// --- The first minute ---
const STEPS = { 'Not in the game yet': ['graphics', 'Set your graphics before you play'], 'In a bed or a room': ['get-up', 'Get up and open your mobiGlas'], 'At a ship terminal': ['call-ship', 'Call your ship at a terminal'], 'In my ship': ['take-off', 'Start up and leave the hangar'], Lost: ['walk-to-hangars', 'Walk from your bed to the spaceport'] };
test('the first start asks one question while the data loads', { skip }, async () => {
  const page = await open('hello', { who: 'new', lists: 'coming' }); assert.equal(page.waits, false); assert.equal(page.big, 'Do you know the game?'); assert.equal(page.cursor, "I'm new", 'there the page begins'); assert.equal(page.main, null, 'the doors are the choice');
  await page.turn('wide'); assert.match(page.region('head'), /I'm new Show me every step, from my bed to my first money\. I know it Show me what pays best with my ship and my money\. Look around first The helper only listens and looks\. It never presses anything for you\.$/); await page.turn('tall'); assert.match(page.region('right'), /^I'm new .* I know it .* my money\.$/);
  page.reach("I'm new"); await page.key('ArrowRight'); assert.equal(page.focus, 'I know it'); await page.key('ArrowLeft'); assert.equal(page.focus, "I'm new"); await page.key('Enter'); assert.deepEqual(page.went, { screen: 'hello', as: 'new' }); await page.back(); await page.press('I know it'); assert.deepEqual(page.went, { screen: 'hello', as: 'knows' });
  assert.equal(page.calls('coachSet').length, 0, 'a door alone writes nothing'); await page.back(); await page.press('Look around first'); assert.deepEqual(page.calls('coachSet'), [[{ on: false, asked: true }]]); assert.deepEqual(page.went, { screen: 'home' });
  const live = await open('hello', { game: 'playing' }); await live.press('I know it'); assert.deepEqual(live.went, { screen: 'home' }, 'the game has told it all'); assert.deepEqual(live.calls('coachSet'), [[{ on: false, asked: true }]]);
});
test('somebody new lands on the step that fits where they are', { skip }, async () => {
  for (const [where, [id, step]] of Object.entries(STEPS)) for (const city of ['Lorville', null]) {
    const page = await open('hello?as=new', { who: 'new' }); assert.match(page.big, /^Where are you now\? Then the helper starts at the step that fits\.$/); await page.press('Show me my next step'); assert.equal(page.calls('coachSet').length, 0, 'not before the first question is answered');
    await page.press(where); assert.equal(page.region('left'), `Show me my next step ${where === 'Lost' ? "I'm lost in the city" : step}`); if (city) await page.press(city); assert.equal(page.region('left'), `Show me my next step ${where === 'Lost' && !city ? "I'm lost in the city" : step}`, 'the line names what opens'); await page.press('Show me my next step');
    assert.deepEqual(page.calls('coachSet'), [[{ on: true, asked: true, level: 'new', ...(city && { home: city }) }]]); assert.deepEqual(page.calls('coachJump'), where === 'Not in the game yet' ? [] : [[id, { start: true }]]); assert.deepEqual(page.went, where === 'Lost' && !city ? { screen: 'help', tab: 'answer', id: 'lost-in-city' } : { screen: 'guide' });
    const { step: now } = await page.api.coach(); assert.equal(now.id, id); assert.deepEqual(page.calls('setSettings').map(([s]) => s.at && [s.at.place, s.at.system, s.at.by]), city && where !== 'Not in the game yet' ? [['Lorville, Hurston', 'Stanton', 'you']] : []);
  }
});
test('an answer can be taken back, and the other places are one press away', { skip }, async () => {
  const page = await open('hello?as=new', { who: 'new' }); await page.press('Lost'); await page.press('Lost'); assert.equal(page.region('left'), 'Show me my next step Choose where you are.'); assert.doesNotMatch(page.text, /Which city/, 'one question at a time'); await page.press('In my ship'); await page.press('Area 18'); await page.press("I don't know"); await page.press('Show me my next step'); assert.deepEqual(page.calls('coachSet').at(-1), [{ on: true, asked: true, level: 'new' }]);
  const other = await open('hello?as=new', { who: 'new' }); await other.press('Lost'); assert.doesNotMatch(other.text, /Levski/); await other.press('Another place'); const { homes } = await other.api.coach(); for (const home of homes) assert.ok(other.text.includes(home), home); await other.press('Checkmate'); await other.press('In a bed or a room'); await other.press('Show me my next step');
  assert.equal(other.calls('coachSet').at(-1)[0].home, 'Checkmate'); assert.equal(other.calls('setSettings').at(-1)[0].at.place, 'Checkmate, Monox'); assert.equal(other.calls('setSettings').at(-1)[0].at.system, 'Pyro');
});
test('a door that was never opened is there again', { skip }, async () => { // the window opens with the doors for as long as nobody was asked: strange() in frame/app.mjs
  const half = await open('hello?as=new', { who: 'new' }); await half.press('In my ship'); await half.press('Orison'); assert.equal((await half.api.coach()).asked, false, 'half an answer is none');
  const page = await open('hello', { who: 'new' }); assert.equal((await page.api.coach()).asked, false); await page.press('Look around first'); assert.equal((await page.api.coach()).asked, true); assert.equal((await page.api.coach()).on, false);
});
test("nobody who isn't in the game yet gets a place", { skip }, async () => {
  const page = await open('hello?as=new', { who: 'new' }); await page.press('Not in the game yet'); assert.match(page.region('right'), /Which city do you want to start in\? Area 18 Lorville New Babbage Orison Area 18 is the easiest start: one elevator, a short walk and one train ride bring you to your ship\./); await page.press('Area 18'); await page.press('Show me my next step');
  assert.equal((await page.api.coach()).me.home, 'Area 18'); assert.equal((await page.api.settings()).at ?? null, null); assert.equal(page.calls('setSettings').length, 0);
});
test('the game has told the place: it is not asked, and nobody is out of the game', { skip }, async () => {
  const page = await open('hello?as=new', { who: 'new', game: 'playing' }); assert.doesNotMatch(page.text, /Not in the game yet/); await page.press('In my ship'); assert.doesNotMatch(page.text, /Which city/); await page.press('Show me my next step'); assert.deepEqual(page.calls('coachSet'), [[{ on: true, asked: true, level: 'new', home: 'Area 18' }]]);
});
test('whoever knows the game sees the best run grow out of the fields', { skip }, async () => {
  const page = await open('hello?as=knows', { who: 'new' }); const card = () => page.part('Your best trade run'); assert.match(card(), /as soon as you tell your ship and your money\./); await page.type('Ship', 'cutlass bl', { enter: false }); await page.press('Cutlass Black'); assert.match(card(), /as soon as you tell your money\./);
  await page.type('Money', '214.5k'); assert.match(card(), /306,000 profit 34 SCU of Elespo.* Costs 204,000 of your 214,500/); await page.type('Place', 'area', { enter: false }); await page.press('Area 18'); assert.match(card(), /9 min and one jump away/); assert.equal(page.calls('coachSet').length + page.calls('setSettings').length, 0, 'it only looks');
});
test('somebody who knows the game gets a run from where they are', { skip }, async () => {
  const page = await open('hello?as=knows', { who: 'new' }); page.follows = true; assert.equal(page.cursor, 'ship'); await page.type('Ship', 'cutlass bl', { enter: false }); await page.press('Cutlass Black'); await page.type('Money', '214.5k'); await page.type('Place', 'area', { enter: false }); await page.press('Area 18'); await page.press('Show what pays best');
  assert.equal(page.went.screen, 'home'); assert.equal(page.big, '306,000 profit with one run 34 SCU of Elespo, 17 boxes to move by hand'); assert.match(page.region('right'), /Counted from Area 18/); const { me, asked, on } = await page.api.coach(); assert.deepEqual([me.shipName, me.money, asked, on], ['Cutlass Black', 214500, true, false]); assert.equal((await page.api.settings()).at.place, 'Area 18, ArcCorp');
});
test('in a low window the three fields stand in one row and do the same', { skip }, async () => { // so the main button stays in view at 900 x 620
  const page = await open('hello?as=knows', { who: 'new', form: 'narrow' }); assert.equal(page.cursor, 'ship'); assert.match(page.region('left'), /^Ship Money aUEC Place Show what pays best Skip this$/); await page.type('Ship', 'cutlass bl', { enter: false }); await page.press('Cutlass Black'); await page.type('Money', '150k'); await page.type('Place', 'lorv', { enter: false }); await page.press('Lorville');
  await page.turn('tall'); assert.match(page.region('left'), /^Ship Money aUEC Place Show what pays best Skip this$/); await page.press('Show what pays best'); const { me } = await page.api.coach(); assert.deepEqual([me.shipName, me.money], ['Cutlass Black', 150000]); assert.equal((await page.api.settings()).at.place, 'Lorville, Hurston');
});
test('what is left open sets nothing, and what fits nothing says so', { skip }, async () => {
  const page = await open('hello?as=knows', { who: 'new' }); await page.type('Ship', 'spaceduck', { enter: false }); assert.match(page.ear, /No ship is called "spaceduck"\. Try one word of it\./); await page.type('Place', 'atlantis', { enter: false }); assert.match(page.ear, /No place is called "atlantis"\. Try one word of it\./); await page.type('Money', 'much'); assert.match(page.text, /That is no amount\. Type it like 12,500 or 65k\./);
  await page.type('Money', ''); await page.press('Show what pays best'); assert.equal(page.calls('coachSet').length, 0, 'what was said only now nobody has read yet'); await new Promise((r) => setTimeout(r, 1050)); await page.press('Show what pays best'); assert.deepEqual(page.calls('coachSet'), [[{ on: false, asked: true }]]); assert.equal(page.calls('setSettings').length, 0); assert.deepEqual(page.went, { screen: 'home' });
  const skip = await open('hello?as=knows', { who: 'new' }); await skip.press('Skip this'); assert.deepEqual(skip.calls('coachSet'), [[{ on: false, asked: true }]]); assert.deepEqual(skip.went, { screen: 'home' }); const plug = await open('hello?as=knows', { who: 'new' }); await plug.press('Connect to the game'); assert.deepEqual(plug.went, { screen: 'settings', tab: 'game' }); assert.equal((await plug.api.coach()).asked, true);
});
test('a ship and a place count as soon as they are typed, and an emptied field takes them out', { skip }, async () => {
  const page = await open('hello?as=knows', { who: 'new' }); await page.type('Ship', 'cutlass black', { enter: false }); await page.type('Place', 'area 18', { enter: false }); await page.press('Show what pays best'); assert.equal(page.calls('coachSet')[0][0].shipId, (await page.api.ships({ q: 'cutlass black' })).rows[0].id); assert.equal((await page.api.settings()).at.place, 'Area 18, ArcCorp');
  const again = await open('hello?as=knows', { settings: { at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } } }); await again.type('Ship', '', { enter: false }); await again.type('Place', '', { enter: false }); await again.press('Show what pays best'); assert.equal(again.calls('coachSet')[0][0].shipId, null); assert.equal((await again.api.settings()).at, null);
});
test('a word typed before its list is here is kept until it finds its ship', { skip }, async () => {
  let here = false; const late = (api) => ({ ships: async (o) => (here ? api.ships(o) : { rows: [] }), starts: async (o) => (here ? api.starts(o) : []) });
  const page = await laid('hello?as=knows', late, { who: 'new' }); page.follows = true; await page.type('Ship', 'cutlass black', { enter: false }); assert.match(page.ear, /The list of ships is on its way\. Your word is kept\./); await page.type('Place', 'nowhere', { enter: false }); await page.press('Show what pays best'); assert.deepEqual(page.calls('coachSet'), [[{ on: false, asked: true }]]); assert.deepEqual(page.went, { screen: 'home' });
  here = true; await page.again(); assert.equal(page.calls('coachSet').length, 2); assert.equal((await page.api.settings()).shipId, page.calls('coachSet')[1][0].shipId); assert.match(page.said, /No place is called "nowhere"\./); await page.again(); assert.equal(page.calls('coachSet').length, 2, 'once');
});
test('once the game is connected it fills the fields in, and only what was typed is written down', { skip }, async () => {
  const off = (await open('hello?as=knows', { who: 'new' })).states; let now = off.off; const page = await open('hello?as=knows', { who: 'new', answers: { game: async () => now } }); const fields = () => [...document.querySelectorAll('main input')].map((i) => i.value); assert.deepEqual(fields(), ['', '', '']); assert.match(page.region('cards'), /Or let the game fill this in/);
  await page.type('Money', '1.5m'); now = off.playing; await page.news('game', now); assert.deepEqual(fields(), ['Cutlass Black', '1,500,000', 'Area 18']); assert.doesNotMatch(page.region('cards'), /Connect to the game/, 'nothing is left to connect');
  await page.press('Show what pays best'); assert.deepEqual(page.calls('coachSet'), [[{ on: false, asked: true, money: 1500000 }]]); assert.equal(page.calls('setSettings').length, 0); assert.deepEqual(page.went, { screen: 'home' });
});
test('with nothing typed the field for the place begins with the four cities', { skip }, async () => {
  const page = await open('hello?as=knows', { who: 'new' }); await page.type('Place', '', { enter: false }); const names = [...document.querySelectorAll('.option')].map((o) => o.textContent.trim());
  assert.deepEqual(names.slice(0, 4), ['Area 18, ArcCorp', 'Lorville, Hurston', 'New Babbage, microTech', 'Orison, Crusader']); assert.equal(new Set(names).size, names.length, 'no place stands there twice'); const all = (await page.api.starts({ any: true })).filter((s) => !s.around); assert.equal(names.length, all.length);
  await page.type('Place', 'sta', { enter: false }); const fits = [...document.querySelectorAll('.option')].map((o) => o.textContent.trim()); assert.equal(fits.length, 12); assert.match(fits[0], /^Sta/); assert.match(fits.find((x) => !x.startsWith('Sta')), / Sta/, 'then a word in it that begins so');
});
test('the doors work without internet', { skip }, async () => {
  const page = await open('hello', { who: 'new', lists: 'lost' }); page.follows = true; await page.press("I'm new"); assert.equal(page.big, 'Where are you now? Then the helper starts at the step that fits.'); await page.press('In my ship'); await page.press('Area 18'); await page.press('Show me my next step'); assert.equal(page.went.screen, 'guide');
  const { step } = await page.api.coach(); assert.equal(step.id, 'take-off'); assert.equal((await page.api.settings()).at.place, 'Area 18, ArcCorp'); const knows = await open('hello?as=knows', { who: 'new', lists: 'lost' }); assert.match(knows.region('left'), /Runs and jobs need the data\. They come as soon as this PC is online\./); await knows.type('Ship', 'cutlass', { enter: false }); assert.match(knows.ear, /The list of ships could not be loaded\. Your word is kept\./);
});

// --- New in 5.0 ---
test('New in 5.0 says what the patch brought, with the numbers of the lists behind it', { skip }, async () => {
  const page = await open('news'); const { api } = page; const { news } = await api.home(); const mine = await api.missions({ show: 'new', mine: 'can', by: 'payHour', limit: 40 }); mine.rows = mine.rows.filter((j) => !j.why).slice(0, 3); const off = await api.missions({ show: 'off', limit: 1 });
  assert.equal(page.big, `${news.jobs} new jobs, ${mine.total} of them open to you Patch 5.0, 23 December 2026`); assert.equal(page.main, `Show the ${mine.total} jobs`); assert.deepEqual(page.rows('best').length, 3); for (const [i, j] of mine.rows.entries()) assert.equal(page.rows('best')[i], `${j.title} ~${n(j.net)} in ${j.minutes} min, ${j.systems[0]} ~${n(Math.round(j.perHour / 1000) * 1000)} an hour`);
  assert.ok(off.total < news.off, 'Legal only hides some'); assert.match(page.region('left'), new RegExp(`${news.ranks.less} ranks need fewer points, ${news.ranks.more} need more ${off.total} legal jobs are switched off Not updated yet: texts, enemy counts and some pay are from 4\\.10\\.3$`));
  assert.equal(page.region('cards'), '5 new ships MFC, M60, Raptor, HM6 Auxilia, Pelican and 6 Wikelo versions All new ships Nyx I, a new planet to mine on What to mine there 87 new blueprints All new blueprints 5 new trades with Wikelo All new trades');
  for (const [words, to] of [[page.main, { screen: 'jobs', tab: 'can', show: 'new' }], [mine.rows[0].title, { screen: 'jobs', tab: 'job', id: mine.rows[0].uuid }], ['All new ships', { screen: 'ships', list: 'all', isNew: true }], ['What to mine there', { screen: 'mine', tab: 'places', id: 'dump:Nyx1' }], ['All new blueprints', { screen: 'blueprints', show: 'new' }], ['All new trades', { screen: 'progress', tab: 'wikelo', show: 'new' }], [`${off.total} legal jobs are switched off`, { screen: 'jobs', tab: 'all', show: 'off' }]]) { await page.press(words); assert.deepEqual(page.went, to, words); await page.back(); }
  const all = await open('news', { settings: { legalOnly: false } }); assert.match(all.region('left'), new RegExp(`${news.off} jobs are switched off`));
});
test('who has told no ranks is asked for them before a number is promised', { skip }, async () => {
  const page = await open('news', { who: 'new' }); assert.equal(page.big, '181 new jobs, 5 new ships and a new planet Tell the helper your ranks and it shows which of the jobs are open to you.'); assert.doesNotMatch(page.text, /of them open to you/); assert.equal(page.main, 'Type in my ranks'); await page.press(page.main); assert.deepEqual(page.went, { screen: 'progress', tab: 'you' });
});
test('only what is not nothing is named, and once the lists have caught up nothing is left to compare', { skip }, async () => {
  const less = (news) => (api) => ({ home: async () => { const home = await api.home(); return { ...home, news: news && { ...home.news, ...news } }; } }); const none = { jobs: 0, blueprints: 0, trades: 0, areas: [], ships: [], ranks: { less: 0, more: 0 }, off: 0 };
  const caught = await laid('news', less(null)); assert.equal(caught.big, 'The lists have caught up with 5.0'); assert.match(caught.text, /So nothing is left to compare\. Open jobs$/); await caught.press('Open jobs'); assert.deepEqual(caught.went, { screen: 'jobs', tab: 'can' });
  const nothing = await laid('news', less(none)); assert.equal(nothing.big, 'Patch 5.0 brought nothing new that the data knows of'); assert.doesNotMatch(nothing.text, /(^| )0 /); const some = await laid('news', less({ ...none, blueprints: 1, ranks: { less: 0, more: 1 } })); assert.match(some.big, /^1 new blueprint /); assert.match(some.text, /1 rank needs more points/); assert.equal(some.root.querySelectorAll('.card').length, 1);
  const coming = await open('news', { lists: 'coming' }); assert.equal(coming.big, 'The list of what is new is on its way'); const lost = await open('news', { lists: 'lost' }); assert.match(lost.text, /^What the patch changed isn't loaded yet$/, 'the line of the frame says the rest'); assert.equal(lost.main, null);
});
test('Tab stops at every door of a question, in every form', { skip }, async () => { // a walk() around them would leave one stop for all
  for (const [address, count] of [['hello', 2], ['guide', 4]]) for (const form of ['tall', 'wide', 'narrow']) {
    const page = await open(address, { who: 'new', form }); const doors = [...page.el.querySelectorAll('.as-door .title, .tiles .tile')]; assert.equal(doors.length, count, `${address} ${form}`); assert.ok(doors.every((d) => d.getAttribute('tabindex') !== '-1'), `${address} ${form}`);
  }
});
test('two buttons "Done" say what is done', { skip }, async () => {
  const page = await open('home', { game: 'playing', before: (api) => api.follow({ kind: 'run', id: ELESPO }) }); const ears = page.root.querySelectorAll('button').filter((b) => b.textContent.trim() === 'Done').map((b) => b.getAttribute('aria-label')); assert.ok(ears.length); for (const x of ears) assert.match(x ?? '', /^Done, .{3,}/); assert.equal(new Set(ears).size, ears.length);
});
test('where one is: the chosen card says "Chosen", not "You are here"', { skip }, async () => {
  const page = await open('hello?as=new', { who: 'new' }); const before = page.text; assert.match(before, /Find my way again/); await page.press('Lost'); assert.match(page.text, /Lost Chosen/); assert.match(page.region('left'), /I'm lost in the city/); assert.doesNotMatch(page.text, /You are here/);
});
