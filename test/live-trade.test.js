'use strict';
// What the pages about trade runs, the load, the jobs and Home do while the player plays: they follow what the game says, and leave alone what he typed, opened or picked. The game speaks here as it really does, one message after the other, through the real service.
const test = require('node:test');
const assert = require('node:assert/strict');
const stage = require('./ui/stage.cjs');
const raise = stage.stage; let up = null;
stage.stage = async (o) => { up = await raise(o); const { given } = up.line; const { onFrame } = given; given.onFrame = () => {}; up.hear = onFrame; return up; }; // the stage says the same every second: here only the test speaks
const { open, skip } = require('./page.cjs');
const clock = Date.now; let ahead = 0; Date.now = () => clock() + ahead; let sequence = 1e6; let revision = 100;

const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const AREA18 = at('Stanton', 'ArcCorp', 'Area18'); const LORVILLE = at('Stanton', 'Hurston', 'Lorville'); const SAMSON = at('Stanton', 'Hurston', "Samson & Son's"); const RUIN = at('Pyro', 'Terminus', 'Ruin Station'); const YARD = at('Stanton', 'Crusader', 'Daymar', "Brio's Breaker Yard"); const DEN = at('Stanton', 'Hidden Den');
const CUTLASS = { name: 'Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: null, fuel: 0.9, jumpFuel: 0.9, travel: null }; const FREELANCER = { ...CUTLASS, name: 'Freelancer', model: 'MISC_Freelancer' }; const GLADIUS = { ...CUTLASS, name: 'Gladius', model: 'AEGS_Gladius' };
const HAUL = { id: '0466b429-89a3-4d4b-a298-d1870092d0e1', title: 'Small cargo haul to Area18', from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium to Area18', done: 2, total: 5 }; const STRANGE = { id: '', title: 'A job nobody has written down', from: 'Somebody', step: 'Find the crate', done: 0, total: 0 };
const ELESPO = 'commodity|elespo:510:507'; const RUNS = 'sell?tab=runs'; const HOME = { settings: { newsSeen: '5.0.0' } };

/** A page with the game running. plays({ place, money, vehicle, job }) lets the game say so for seven seconds: only what stays that long counts. */
async function live(address, o = {}) {
  const page = await open(address, { game: 'playing', ...o, before: async (api) => { await o.before?.(api); } }); const { service, hear, line } = up; let now = { place: AREA18, money: 214500, crime: 0, vehicle: CUTLASS, job: HAUL }; let heard = [];
  for (const what of ['book', 'settings', 'followed']) service.on(what, (data) => heard.push([what, data]));
  page.plays = async (more = {}) => {
    if ('job' in more) revision += 1; now = { ...now, ...more }; heard = []; const { place, vehicle, job, ...actor } = now;
    for (let t = 0; t < 7000; t += 1000) { ahead += 1000; hear({ header: { sequence: ++sequence, time: Date.now() }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'seat', role: 'pilot', food: 0.8, water: 0.8, ...actor, place, job: job && { revision, details: { endsAt: null, ...job } } }, vehicle, events: [] }); }
    for (const [what, data] of heard) await page.news(what, data); await page.news('game', page.api.game());
  };
  page.follows = true; page.closes = async () => { line.state = 'away'; line.given.onState('away'); await page.news('game', page.api.game()); };
  page.field = (key) => page.root.querySelector(`[data-key="${key}"]`) ?? document.querySelector(`.pop [data-key="${key}"]`);
  return page;
}

// --- Trade runs ---
test('trade runs: the list follows the player, on the open page and after he flew on while another one was open', { skip }, async () => {
  const page = await live(RUNS); assert.match(page.big, /from Area 18 to ARC-L1$/); assert.ok(page.presses.includes('13,708 From here'));
  await page.plays({ place: LORVILLE }); assert.match(page.big, /^11,546 aUEC profit .+ from Lorville to Everus Harbor$/); assert.ok(page.presses.includes('11,546 From here'));
  await page.press('What is it worth'); assert.equal(page.went.tab, 'worth'); await page.plays({ place: RUIN }); await page.back(); assert.equal(page.went.tab, 'runs'); assert.match(page.big, /^51,216 aUEC profit .+ from Ruin Station/); assert.ok(page.presses.includes('51,216 From here'));
});
test('trade runs: a start the player chose stays wherever he flies and whatever he opens, until he takes it back', { skip }, async () => {
  const page = await live(RUNS); await page.press('Any cargo, most profit'); await page.type('Start', 'Levski'); await page.press('Levski'); await page.key('Escape'); assert.match(page.big, /^90,525 .+ from Levski in Nyx/); assert.ok(page.presses.includes('90,525 From Levski')); assert.ok(page.presses.includes('From Levski'));
  await page.plays({ place: LORVILLE }); assert.match(page.big, /^90,525 .+ from Levski/); await page.press('What is it worth'); await page.plays({ place: RUIN }); await page.back(); assert.match(page.big, /^90,525 .+ from Levski/); assert.equal(page.presses.some((x) => /From here/.test(x)), false);
  await page.press('Take it all back'); assert.match(page.big, /from Ruin Station/); assert.ok(page.presses.includes('51,216 From here'));
});
test('trade runs: who picked the best run anywhere keeps that side when he flies on', { skip }, async () => {
  const page = await live(RUNS); await page.press('306,000 Best anywhere'); await page.plays({ place: LORVILLE }); assert.match(page.big, /^306,000 .+ from Chawla's Beach/); await page.press('What is it worth'); await page.plays({ place: RUIN }); await page.back(); assert.match(page.big, /^306,000/); assert.ok(page.presses.includes('51,216 From here'), 'the other side is about the new place');
});
test('trade runs: a link to the best run anywhere is no choice of the player', { skip }, async () => {
  const page = await live(`${RUNS}&side=any`); assert.match(page.big, /^306,000/); await page.plays({ place: LORVILLE }); assert.match(page.big, /^306,000/); assert.deepEqual(page.calls('setSettings'), []);
  page.view.go('sell', { tab: 'runs' }); await page.settled(); assert.match(page.big, /from Lorville/);
});
test('trade runs: a place outside the chosen star system, or one where nobody buys cargo, begins no run', { skip }, async () => {
  const page = await live(RUNS, { settings: { system: 'Pyro' } }); assert.match(page.big, /^306,000/); assert.doesNotMatch(page.region('left'), /From here/); await page.plays({ place: RUIN }); assert.match(page.region('left'), /From here/); assert.match(page.big, /from Ruin Station/);
  await page.view.call('setSettings', { system: '' }); await page.plays({ place: SAMSON }); assert.match(page.big, /^306,000/); assert.doesNotMatch(page.region('left'), /From here/); await page.plays({ place: YARD }); assert.doesNotMatch(page.region('left'), /From here/); await page.plays({ place: SAMSON }); await page.closes(); assert.doesNotMatch(page.region('left'), /From here/); assert.match(page.region('left'), /Counted from Hurston, where you were just now/);
});
test('trade runs: at a place that no list knows nothing is "from here"', { skip }, async () => {
  const page = await live(RUNS); await page.plays({ place: DEN }); assert.equal(page.view.me.place.short, 'Hidden Den'); assert.doesNotMatch(page.region('left'), /From here/, 'the run begins in Area 18, and the player is somewhere else'); assert.match(page.big, /^306,000/);
});
test('trade runs: new money and another ship from the game show at once', { skip }, async () => {
  const page = await live(RUNS); assert.match(page.region('left'), /You pay 55,292 of 214,500/); await page.plays({ money: 99000, vehicle: FREELANCER }); assert.match(page.big, /^19,668 aUEC profit 66 SCU/); assert.match(page.region('left'), /You pay 79,332 of 99,000/); assert.ok(page.presses.includes('144,000 Best anywhere'));
});
test('trade runs: the list of all of them follows money and ship, and keeps the star system the player picked', { skip }, async () => {
  const page = await live('sell?tab=routes'); assert.match(page.big, /In your Cutlass Black: 46 SCU and 214,500 aUEC/); await page.press('Pyro'); await page.plays({ money: 99000, vehicle: FREELANCER }); assert.match(page.big, /66 SCU and 99,000 aUEC/); assert.match(page.text, /Inside Pyro: \d+/);
});
test('trade runs: a smaller amount of the own money stays, and one press takes all the game says', { skip }, async () => {
  const page = await live(RUNS); await page.press('Any cargo, most profit'); await page.type('Use how much money', '1000'); await page.key('Escape'); assert.match(page.big, /^840 /);
  await page.plays({ money: 99000 }); assert.match(page.big, /^840 /, 'new money is no reason to use more'); await page.press('With 1,000 aUEC'); await page.press('Use all I have'); assert.equal(page.went.money, undefined); assert.match(page.big, /^13,708/); assert.match(page.region('left'), /of 99,000/); assert.doesNotMatch(page.small, /Use all I have/);
});
test('trade runs: news that change nothing here take neither the list nor the place on the keyboard away', { skip }, async () => {
  const page = await live(RUNS); const press = page.reach('Show the run'); press.focus(); const { text } = page; await page.plays({ job: { ...HAUL, done: 3 } }); assert.equal(page.text, text); assert.equal(document.activeElement.textContent, press.textContent); assert.ok(document.activeElement.isConnected);
});

// --- One run ---
test('a run: who flies it keeps it, though his money is in the cargo and he is at the other end', { skip }, async () => {
  const page = await live(`${RUNS}&run=${encodeURIComponent(ELESPO)}`); await page.press('Show it over the game'); for (const place of [at('Pyro', 'Pyro IV', "Chawla's Beach"), at('Pyro', 'Ignis', 'Ashland')]) { await page.plays({ place, money: 10500 }); assert.equal(page.big, '306,000 aUEC profit'); assert.match(page.text, /sell for 510,000/); }
});
test('a run: one that is only open on the page stays there too when the player buys the cargo', { skip }, async () => {
  const page = await live(`${RUNS}&run=${encodeURIComponent(ELESPO)}`); await page.plays({ place: at('Pyro', 'Pyro IV', "Chawla's Beach"), money: 10500 }); assert.doesNotMatch(page.big, /not there any more/, 'he has just bought it'); assert.match(page.text, /Fly to Ashland/); assert.match(page.text, /sell for 510,000/);
});
test('a run: without the game it goes by the money the player gives the helper meanwhile', { skip }, async () => {
  const page = await live(`${RUNS}&run=${encodeURIComponent(ELESPO)}`); await page.closes(); await page.view.go('sell', { tab: 'worth' }); await page.settled(); await page.api.coachMoney(60000); await page.back(); assert.equal(page.big, '90,000 aUEC profit'); assert.match(page.text, /60,000 now 0 after buying/);
});
test('a run between two places whose way nobody knows says no minutes', { skip }, async () => {
  const page = await live(`${RUNS}&run=${encodeURIComponent('commodity|audio visual equipment:605:510')}`); assert.equal(page.data.got.run.flight.seconds, 0, 'Fallow Field and Chawla\'s Beach are both at Pyro IV, and more is not known'); assert.doesNotMatch(page.text, /Chawla's Beach under 1 min/); assert.doesNotMatch(page.text, /under 1 min Chawla's Beach|sell at 35,000 under 1 min/);
});
test('a run: where nobody reported automatic loading at one end, that end is by hand, and only the other is done by the station', { skip }, async () => {
  const from = await live(`${RUNS}&run=${encodeURIComponent('commodity|audio visual equipment:605:778')}`); assert.deepEqual(from.data.got.run.byHand, ['from']); assert.match(from.text, /Load \d+ boxes by hand/, 'Fallow Field is an outpost'); assert.doesNotMatch(from.text, /The station loads it/);
  const to = await live(`${RUNS}&run=${encodeURIComponent('commodity|diamond:523:276')}`); assert.deepEqual(to.data.got.run.byHand, ['to']); assert.match(to.text, /The station loads it/); assert.match(to.text, /[Uu]nload .*by hand/, "Picker's Field is one");
});

// --- Home ---
test('Home: a ship without room for cargo says so in place of a run, and the run is back when he flies one with room', { skip }, async () => {
  const page = await live('home', HOME); assert.match(page.part('Best trade run'), /306,000 profit 34 SCU of Elespo/); await page.plays({ vehicle: GLADIUS }); assert.match(page.part('Best trade run'), /Your Gladius has no room for cargo, so no run fits/); assert.doesNotMatch(page.part('Best trade run'), /306,000/); await page.plays({ vehicle: CUTLASS }); assert.match(page.part('Best trade run'), /306,000 profit 34 SCU of Elespo/);
});

// --- Sell what I have ---
const LOAD = `sell?tab=have&have=${encodeURIComponent('commodity|agricium:20')}`;
test('the load: the ways count from where the player is, also where cargo can only be sold or lies beyond a gate', { skip }, async () => {
  const page = await live(LOAD, { settings: { selling: '' } }); const row = (name) => page.part('Other places').match(new RegExp(`${name} ([^,]+),`))?.[1]; assert.equal(page.big, '240,000 aUEC at ARC-L4, 4 min away'); assert.equal(row('Area 18'), 'here'); assert.equal(row('Lorville'), '2 min');
  await page.plays({ place: LORVILLE }); assert.equal(page.big, '240,000 aUEC at ARC-L4, 2 min away'); assert.equal(row('Lorville'), 'here'); assert.equal(row('Area 18'), '2 min'); await page.plays({ place: RUIN }); assert.equal(page.big, '240,000 aUEC at ARC-L4, 11 min and one jump away'); assert.equal(row('Ruin Station'), 'here'); await page.plays({ place: YARD }); assert.ok(!(await page.api.starts()).some((x) => /Brio/.test(x.name)), 'nothing to buy there'); assert.equal(page.big, '240,000 aUEC at ARC-L4, 5 min away'); assert.match(page.text, /Brio's, you are here/); await page.plays({ place: RUIN });
  await page.closes(); assert.match(page.text, /Counted from Ruin Station, where you were just now/); assert.doesNotMatch(page.text, /you are here/);
});
test('the load: at a place that no list knows no other one is "here"', { skip }, async () => {
  const page = await live(LOAD, { settings: { selling: '' } }); await page.plays({ place: DEN }); assert.doesNotMatch(page.text, /Area 18, you are here/); assert.doesNotMatch(page.text, /Area 18 here/);
});
test('the load: the opened place, the amount in the making and the cursor stay when the player flies on', { skip }, async () => {
  const page = await live('sell?tab=have'); await page.press('Starlight Service'); assert.match(page.part('Sell at Starlight Service'), /7 min and one jump away/); const key = 'have commodity|agricium'; const field = page.field(key); field.focus(); field.value = '2';
  await page.plays({ place: LORVILLE }); assert.match(page.part('Sell at Starlight Service'), /8 min and one jump away/); assert.equal(page.field(key).value, '2'); assert.ok(document.activeElement === page.field(key));
});
test('the load: news that change nothing here leave the page and the cursor alone', { skip }, async () => {
  const page = await live('sell?tab=have'); const key = 'have commodity|agricium'; page.field(key).focus(); const { text } = page; await page.plays({ job: null, money: 214000 }); assert.equal(page.text, text); assert.ok(document.activeElement === page.field(key));
});
test('the load: an address with nonsense in it adds nothing, and one thing without an amount is one', { skip }, async () => {
  const page = await open(`sell?tab=have&have=${encodeURIComponent(',:5,commodity|gold:-3,commodity|tin:x,commodity|agricium')}`, { game: 'playing', settings: { selling: '' } }); assert.deepEqual(page.data.held.map((x) => [x.id, x.scu]), [['commodity|agricium', 1]]);
});

// --- Jobs ---
const yours = (page) => page.presses.find((x) => x.startsWith('Your job:')) ?? null;
test('jobs: the line about the own job follows the game: its next step, another job, none, and a closed game', { skip }, async () => {
  const page = await live('jobs?tab=can'); assert.equal(yours(page), 'Your job: Small cargo haul to Area 18, 3 of 5 delivered'); const rest = page.rows('jobs').length; await page.plays({ job: { ...HAUL, step: 'Deliver 4/5 SCU of Agricium to Area18', done: 3 } }); assert.equal(yours(page), 'Your job: Small cargo haul to Area 18, 4 of 5 delivered'); assert.equal(page.rows('jobs').length, rest);
  await page.plays({ job: STRANGE }); assert.equal(yours(page), 'Your job: A job nobody has written down'); await page.press(yours(page)); assert.match(page.region('right'), /A job nobody has written down .*Somebody.*You are on this job/); assert.match(page.region('right'), /Find the crate/); assert.match(page.region('right'), /in no list/); await page.back();
  await page.plays({ job: null }); assert.equal(yours(page), null); await page.plays({ job: HAUL }); assert.ok(yours(page)); await page.closes(); assert.equal(yours(page), null);
});
test('jobs: news that change nothing about the job leave the cursor on the line that leads to it', { skip }, async () => {
  const list = await live('jobs?tab=can'); const press = list.reach('Your job'); press.focus(); await list.plays({ food: 0.7 }); assert.match(document.activeElement.textContent, /Your job/); assert.ok(document.activeElement.isConnected);
});
test('a job: its page says that the player is on it, and stops saying so when the game names another one', { skip }, async () => {
  const page = await live(`jobs?tab=job&id=${HAUL.id}`); assert.match(page.region('right'), /You are on this job Deliver 2 more SCU/); await page.plays({ job: { ...HAUL, step: 'Deliver 4/5 SCU of Agricium to Area18', done: 3 } }); assert.match(page.region('right'), /Deliver 1 more SCU.* 4 of 5 delivered/); await page.plays({ job: STRANGE }); assert.doesNotMatch(page.region('right'), /You are on this job/); assert.match(page.region('right'), /You can take this job/);
  await page.plays({ job: HAUL }); await page.view.go('salvage', { tab: 'jobs', id: HAUL.id }); await page.settled(); assert.equal(page.went.tab, 'job'); assert.match(page.region('right'), /You are on this job/);
});
test('a job: its page says so too when the game names another version of the same job', { skip }, async () => {
  const [shown, taken] = ['e98d5f67-ab7b-4665-9551-7ca17c17394a', '0500a96b-ddc9-440b-86ef-68301f4b454f']; const page = await live(`jobs?tab=job&id=${shown}`); const { title, from } = await page.api.mission(shown); const other = await page.api.mission(taken); assert.deepEqual([other.title, other.from], [title, from], 'the list shows the two as one');
  await page.plays({ job: { ...HAUL, id: taken, title, from } }); assert.equal(page.api.game().now.job.id, taken); assert.match(page.region('right'), /You are on this job/);
});
