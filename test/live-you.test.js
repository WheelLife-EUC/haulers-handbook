'use strict';
// What the game and the player say about the player, on the pages of the new window: the promises that the tests of the old window kept (game.mjs, "About you", "Guide me", "The whole way") and no other test of the new one says.
// The frames go through the real service, as from the running game: play() sends ten a second. Nothing is connected to anything.
const test = require('node:test'); const assert = require('node:assert/strict'); const path = require('node:path'); const { pathToFileURL } = require('node:url');
const stages = require('./ui/stage.cjs'); const states = require('./gamestates.cjs');
const ui = (name) => import(pathToFileURL(path.join(__dirname, '../src/ui', name)).href);
const HOUR = 3600000; const HAUL = '0466b429-89a3-4d4b-a298-d1870092d0e1'; const CLEAN = 'e98d5f67-ab7b-4665-9551-7ca17c17394a'; // a job that wants a CrimeStat of 2 or lower

// The clock of the service can be put forward, and the line of the newest stage is held here
let ahead = 0; const clock = Date.now; Date.now = () => clock() + ahead; const real = stages.stage; let last = null; stages.stage = async (o) => (last = await real(o));
const { open, skip } = require('./page.cjs'); const { document } = require('./dom.cjs');
const named = (name) => ({ id: name, name });
const job = (more = {}) => ({ revision: 3, details: { id: HAUL, title: 'Small cargo haul to Area18', from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium to Area18', done: 2, total: 5, endsAt: null, ...more } });
/** A page with a game of its own that is on and does not run yet. */
async function connected(address, options = {}) {
  const page = await open(address, { game: 'away', ...options, before: async (api) => options.before?.(api) }); const own = last; const { line } = own; const { setNow } = await ui('parts/say.mjs'); let sequence = 0;
  const heard = async () => { setNow(own.now()); await page.news('game', page.api.game()); if (page.module?.live) await page.news('book'); }; // a page without live() has just been loaded anew
  return Object.assign(page, {
    /** The line stands otherwise: 'open' (connected), 'away', 'asleep', 'off'. */
    async line(state) { line.state = state; line.given.onState(state); await heard(); },
    async wait(ms) { ahead += ms; await heard(); },
    /** Some seconds in which nothing changes. */
    async play({ at = ['Stanton', 'ArcCorp', 'Area18'], law = 'ArcCorp', ship = null, seconds = 6, money = 214500, crime = 0, travel = null, events = [], ...actor } = {}) {
      if (line.state !== 'open') { line.state = 'open'; line.given.onState('open'); }
      for (let i = 0; i < seconds * 10; i++) {
        ahead += 100; line.given.onFrame({ header: { sequence: ++sequence, time: own.now() }, game: { state: 'playing', mode: 'SC_Default' }, events: i ? [] : events,
          actor: { named: true, motion: ship ? 'seat' : 'foot', role: ship ? 'pilot' : '', money, crime, food: 0.8, water: 0.8, place: { path: at.map(named), law: law && named(law) }, job: null, ...actor },
          vehicle: ship && { name: ship, model: `MAKE_${ship.replace(/ /g, '_')}`, type: 'ship', landed: null, fuel: 0.9, jumpFuel: 0.9, travel } });
      }
      await heard();
    },
  });
}
const facts = (page) => page.region('cards').split(' You play ')[0];

// --- About you ---
test('what the game says of the player stands on About you as said by it, with its age once the game is gone', { skip }, async () => {
  const page = await connected('progress?tab=you'); assert.match(facts(page), /^CrimeStat None you said so Money 214,500 aUEC you typed it Ship Cutlass Black, 46 SCU you picked it$/);
  await page.play({ crime: 2, ship: 'Cutlass Black', money: 220000 }); assert.equal(facts(page), 'CrimeStat 2 from the game, under the law of ArcCorp Money 220,000 aUEC from the game Ship Cutlass Black, 46 SCU from the game');
  await page.line('away'); await page.wait(3 * HOUR); assert.equal(facts(page), 'CrimeStat 2 from the game, 3 h ago, under the law of ArcCorp Money 220,000 aUEC from the game, 3 h ago Ship Cutlass Black, 46 SCU from the game, 3 h ago');
});
test('what one says oneself is no longer from the game, and the rest still is', { skip }, async () => {
  const page = await connected('progress?tab=you'); await page.play({ crime: 2, ship: 'Cutlass Black' }); await page.line('away'); await page.wait(3 * HOUR);
  page.api.coachMoney(12000); await page.news('book'); assert.match(facts(page), /^CrimeStat 2 from the game, 3 h ago, .* Money 12,000 aUEC (you typed it|typed [^S]*) Ship Cutlass Black, 46 SCU from the game, 3 h ago$/);
  page.api.coachSet({ shipId: null }); await page.news('book'); assert.match(facts(page), /Ship Not said Pick your ship$/);
});
test('only what the game told is said to be from it', { skip }, async () => {
  const page = await connected('progress?tab=you'); await page.play({ crime: 1 }); assert.match(facts(page), /CrimeStat 1 from the game.* Ship Cutlass Black, 46 SCU you picked it$/);
});
test('a CrimeStat of none that somebody said is not one that only counts as none', { skip }, async () => {
  const page = await connected('progress?tab=you', { before: (api) => api.setCrime(null) }); assert.match(facts(page), /^CrimeStat Not said counts as none/);
  await page.play({ crime: 0 }); assert.match(facts(page), /^CrimeStat None from the game/); await page.line('away'); await page.wait(HOUR); assert.match(facts(page), /^CrimeStat None from the game, 1 h ago/); assert.doesNotMatch(facts(page), /counts as none/);
});
test('what is written down while About you is open shows by itself, and what stands in the search stays', { skip }, async () => {
  const page = await connected('progress?tab=you'); page.api.setCrime(3); await page.news('book'); assert.match(facts(page), /^CrimeStat 3 you said so/);
  await page.type('Which job?', 'haul', { enter: false }); await page.play({ crime: 3, money: 300000 }); await page.line('away'); assert.match(facts(page), /Money 300,000 aUEC from the game/); assert.match(page.region('cards'), /Which job\?.*|haul/i); assert.equal(document.querySelectorAll('input').find((x) => x.value === 'haul')?.value, 'haul');
});
test('somebody who is only a passenger does not get that ship as theirs', { skip }, async () => {
  const page = await connected('progress?tab=you'); await page.play({ ship: 'Gladius', role: 'passenger' }); assert.match(facts(page), /Ship Cutlass Black, 46 SCU you picked it$/); assert.equal(page.view.me.ship.name, 'Cutlass Black'); assert.equal(page.api.you().ship.name, 'Cutlass Black');
  await page.play({ ship: 'Freelancer' }); assert.match(facts(page), /Freelancer, 66 SCU from the game$/);
});
test('a ship that is in no list is named, and the former one is there again to plan with', { skip }, async () => {
  const page = await connected('progress?tab=you'); await page.play({ ship: 'Cutlass Black' }); await page.play({ ship: 'Nobody Knows It' });
  assert.match(facts(page), /Ship Nobody Knows It from the game$/); assert.equal(page.view.me.ship.scu, null, 'nobody knows its hold'); assert.equal(page.api.you().ship.id, null, 'the ship the game names counts'); assert.equal(page.api.ship(page.api.settings().shipId).name, 'Cutlass Black');
  await page.play(); assert.match(facts(page), /Ship Cutlass Black, 46 SCU/);
});

// --- Connecting is offered once ---
const OFFERS = [['progress?tab=you'], ['guide?tab=answers', 'How much money do you have?'], ['hello?as=knows']]; const OFFER = /[Ll]et the game fill this in|Connect to the game|Connect it|Connect the game/;
for (const [address, before] of OFFERS) test(`who has the connection on is not offered it once more: ${address}`, { skip }, async () => {
  const page = await connected(address, { guided: true }); if (before) await page.press(before); for (const line of ['open', 'away', 'asleep']) { await page.line(line); assert.doesNotMatch(page.text, OFFER, page.api.game().state); }
});
test('while it is off the connection is offered where the game could say it', { skip }, async () => {
  for (const [address, before] of OFFERS) { const page = await open(address, { game: 'off', guided: true }); if (before) await page.press(before); assert.match(page.text, OFFER, address); }
});

// --- Money ---
const earned = (page) => page.part('What you earned');
test('nobody is asked to type in what the game tells as soon as they play', { skip }, async () => {
  const page = await connected('jobs?tab=ways'); await page.press('What you earned');
  for (const state of ['open', 'away']) { await page.line(state); assert.match(earned(page), /After your next job you see here what it earned you\./, page.api.game().state); assert.doesNotMatch(earned(page), /Type in/); }
});
test('who has no connection, or one that does not answer, is told to type in the money', { skip }, async () => {
  const page = await connected('jobs?tab=ways'); await page.press('What you earned'); for (const state of ['off', 'asleep']) { await page.line(state); assert.match(earned(page), /Type in your money after a job/, state); }
});
test('a new amount shows what it earned by itself, and an unfolded list stays unfolded', { skip }, async () => {
  const page = await connected('jobs?tab=ways'); await page.play({ money: 214500 }); await page.press('What you earned'); assert.match(earned(page), /After your next job/); assert.doesNotMatch(page.text, /Type in your money/);
  await page.play({ money: 220000 }); assert.match(page.text, /5,500 aUEC more since/); await page.press('All amounts so far'); const before = page.part('All amounts so far') ?? page.text; assert.match(before, /220,000/);
  await page.play({ money: 231000 }); assert.match(page.text, /16,500 aUEC more since/); assert.match(page.text, /231,000/, 'the list is still open');
  await page.line('away'); assert.match(page.text, /16,500 aUEC more since/);
});
test('what is open to somebody follows the money of the game', { skip }, async () => {
  const page = await connected('jobs?tab=ways', { before: (api) => api.coachMoney(300) }); await page.play({ money: 300 }); const poor = page.text.match(/(\d+) need something first/)?.[1]; await page.play({ money: 9000000 }); const rich = page.text.match(/(\d+) need something first/)?.[1] ?? 0; assert.ok(Number(rich) < Number(poor), `${rich} instead of ${poor}`);
});
test('the ships one can buy follow the money of the game, and what is unfolded stays open', { skip }, async () => {
  const page = await connected('ships'); await page.play({ money: 900 }); assert.doesNotMatch(page.text, /ships to buy/); assert.doesNotMatch(page.text, /How much money do you have/); await page.play({ money: 4000000 }); assert.match(page.text, /105 ships to buy/);
});

// --- Guide me ---
test('the answers of the guide: what the game tells is no question, and is one again when it is gone', { skip }, async () => {
  const page = await connected('guide?tab=answers', { guided: true }); await page.press('Alone or with friends?'); await page.play({ ship: 'Cutlass Black', money: 31000 });
  assert.match(page.part('The game tells it'), /Which ship do you fly\? Cutlass Black How much money do you have\? 31,000 aUEC/); assert.ok(page.presses.includes('Alone'), 'the open question stays open');
  await page.line('away'); assert.equal(page.part('The game tells it'), null); await page.press('How much money do you have?'); const box = await page.type('How much money do you have?', '32000', { enter: false }); assert.equal(box.value.replace(/\D/g, ''), '32000'); assert.equal(page.api.you().money, 32000);
});
test('the ship can be picked and emptied, whether the guide is on or off', { skip }, async () => {
  for (const guided of [true, false]) {
    const page = await connected('guide?tab=answers', { guided, game: 'off' }); await page.press('Which ship do you fly?'); await page.type('Which ship do you fly?', '', { enter: false }); await page.press('Not picked'); await page.news('book');
    assert.equal(page.api.you().ship, null); assert.equal(page.api.settings().shipId, ''); assert.match(page.text, /Which ship do you fly\? (?:Not told|The one you use most)/);
    await page.type('Which ship do you fly?', 'freelancer', { enter: false }); await page.press('MISC Freelancer'); await page.news('book'); assert.match(page.api.you().ship.name, /Freelancer/); assert.match(page.text, /Which ship do you fly\? MISC Freelancer/);
  }
});
test('the step one reads stays when the money changes', { skip }, async () => {
  const page = await connected('guide', { guided: true }); await page.play({ money: 700 }); const before = page.text; assert.match(page.big, /\w/); await page.play({ money: 60000 }); assert.equal(page.text, before);
});
test('when all steps are done the best advice follows the money', { skip }, async () => {
  let money = 700; let own = null; const page = await open('guide', { guided: true, before: (api) => { own = api; }, answers: { coach: () => { const d = own.coach(); return { ...d, step: null, then: [], advice: [{ text: `Best with ${money}`, why: 'Because of the money', go: { screen: 'jobs', params: {} } }, ...d.advice] }; } } });
  assert.match(page.text, /Best with 700/); money = 60000; await page.news('book'); assert.match(page.text, /Best with 60000/); assert.doesNotMatch(page.text, /Best with 700/);
});
test('every help that trouble leads to is there with its steps, also when the guide is off', { skip }, async () => {
  for (const id of ['unconscious', 'lost-things-after-dying', 'hungry-or-thirsty', 'out-of-fuel', 'wanted-by-law']) { const page = await open(`help?tab=answer&id=${id}`, { guided: false }); assert.ok(page.big); assert.match(page.text, / (?:1|Then 2) [A-Z]\w+/, `${id}: the first step is the answer itself, or the first of the list`); assert.doesNotMatch(page.text, /Guide me is off/, id); }
});

// --- What goes on ---
const NOBODY = /knocked out|You died|You are there|there in|Open the job/;
test('without a game that says it, Home says nothing of a job, a way or an accident', { skip }, async () => {
  const page = await connected('home'); for (const line of ['open', 'asleep', 'off', 'away']) { await page.line(line); assert.doesNotMatch(page.text, NOBODY, line); }
  await page.play({ job: job() }); assert.match(page.big, /^Deliver 2 more SCU of Agricium to Area 18/); await page.line('away'); assert.doesNotMatch(page.text, /Deliver 2 more/);
});
test('a job whose time is over says so', { skip }, async () => {
  const page = await connected('home'); await page.play({ job: job({ endsAt: page.now() + 3000 }) }); assert.match(page.text, /3 of 5 delivered No time left/);
});
const to = (name) => ({ ship: 'Cutlass Black', travel: { state: 'traveling', to: name && named(name), seconds: 120 } });
test('on the way it says where to and when, and what that place buys', { skip }, async () => {
  const page = await connected('home'); await page.play(to('Port Tressler')); assert.match(page.text, /Port Tressler, there in 2 min/);
  await page.press('What can I sell there?'); assert.match(JSON.stringify(page.went), /Tressler|id_space_station:23/, 'it leads to that place, not only to the list of what one has');
});
test('a way to a place without a name says that they are on the way, and no odd word', { skip }, async () => {
  const { line } = await ui('frame/known.mjs'); const lost = { to: null, at: null, arrives: null }; const place = line({ game: { ...states().playing, now: { ...states().playing.now, trip: lost } }, you: {}, settings: {} }).place; assert.ok(!('to' in place) || place.to, 'the line at the top says "To" and then nothing');
});
test('Home says of a way without a name that they are on the way', { skip }, async () => {
  const page = await connected('home'); await page.play(to(null)); assert.doesNotMatch(page.text, /null|undefined/); assert.match(page.text, /[Oo]n the way/);
});
test('food and water that are both low offer the same help once', { skip }, async () => {
  const page = await connected('home'); await page.play({ ship: 'Cutlass Black', food: 0.1, water: 0.153 }); assert.match(page.text, /Food is down to 10%/); assert.match(page.text, /[Ww]ater .*15%/); assert.equal(page.presses.filter((p) => p.startsWith('What to do')).length, 1);
});
test('a fall without a place says none', { skip }, async () => {
  const page = await connected('home'); await page.play({ at: [], motion: '', events: ['down'] }); assert.match(page.big, /^You were knocked out/); assert.doesNotMatch(page.text, /near [.,]|null/);
});

test('what the game leaves out is left out, and the wreck it names is not a place to buy at', { skip }, async () => {
  const odd = /null|undefined|NaN| of 0\b/; for (const address of ['home', 'progress?tab=you', 'sell?tab=runs']) assert.doesNotMatch((await open(address, { game: 'rough' })).text, odd, address);
});

// --- The small windows of the line at the top ---
/** One of them alone, with what the frame would know. */
async function telling(fact, now, more = {}) {
  const page = await open('settings'); const ask = await ui('frame/ask.mjs'); let state = { game: { ...states(page.now()).playing, now: { ...states(page.now()).playing.now, trip: null, ...now } }, you: page.api.you(), settings: page.api.settings(), ...more };
  ask.hears(() => state); const seat = document.createElement('button'); seat.setAttribute('data-key', `me ${fact}`); document.body.append(seat); ask.ask(fact, seat); await page.settled(); return { page, words: () => page.small, async set(now2) { state = { ...state, game: { ...state.game, now: { ...state.game.now, ...now2 } } }; ask.news(); await page.settled(); } };
}
test('what was earned counts from the start of the session to this moment, also what came since it was written down', { skip }, async () => {
  const log = { money: 210000, gained: 8000, since: Date.now() - 20 * 60000, perHour: null, list: [] }; const at = await telling('money', { money: 214500 }, { coach: { log } }); assert.match(at.words(), /12,500 more since/); await at.set({ money: 150000 }); assert.match(at.words(), /52,000 less since/); await at.set({ money: 202000 }); assert.doesNotMatch(at.words(), /more since|less since/);
});
test('the window of the ship asks which module is in a Galaxy, and counts with the answer at once', { skip }, async () => {
  const page = await open('settings'); const all = page.api.ships({ q: 'galaxy' }).rows; const [plain, cargo] = ['Galaxy', 'Galaxy with cargo module'].map((name) => all.find((s) => s.name === name)); assert.deepEqual([plain.cargo, cargo.cargo, cargo.foldInto], [64, 720, plain.id]);
  const seen = (s) => ({ ship: { id: s.id, name: s.name, cargo: s.cargo, pilot: true } }); page.api.coachSet({ shipId: plain.id });
  const at = await telling('ship', seen(plain), { you: page.api.you(), settings: page.api.settings() }); assert.match(at.words(), /Which module is in it\?.*No module, 64 SCU.*Cargo module, 720 SCU.*Medical module, 68 SCU/);
  at.page.api.coachSet({ shipId: plain.id }); await at.page.press('Cargo module'); assert.deepEqual([at.page.api.settings().shipId, at.page.api.settings().scu, at.page.api.you().ship.module], [cargo.id, 720, cargo.id]);
  assert.match((await telling('ship', seen(cargo), { you: at.page.api.you(), settings: at.page.api.settings() })).words(), /^Galaxy with cargo module.*Room for 720 SCU/);
});
test('the small window of the place says of a way without a name that they are on the way', { skip }, async () => {
  const at = await telling('place', { trip: { to: null, at: null, arrives: null } }); assert.doesNotMatch(at.words(), /^To (You|The)|null/); assert.match(at.words(), /[Oo]n the way/);
});

// --- News ---
test('a job that was only gone for a moment is no news, and after a gap the line comes up anew', async () => {
  const { watch } = await ui('frame/news.mjs'); const { setNow } = await ui('parts/say.mjs'); const START = 1766512345678; const is = (id) => ({ job: id && { id, title: `Job ${id}` } });
  const hear = (...list) => { setNow(START); const w = watch(START); return list.map(([seconds, now]) => { setNow(START + seconds * 1000); return w({ now: now && { job: null, happened: null, ...now } }).job?.id ?? null; }); };
  assert.deepEqual(hear([0, is('a')], [60, is(null)], [62, is('a')]), [null, null, null]); assert.deepEqual(hear([0, is('a')], [60, null], [90, is('b')], [120, is('c')]), [null, null, null, 'c']); assert.deepEqual(hear([0, {}], [60, is('a')], [61, is('a')]), [null, 'a', null]);
});

// --- What is promised ---
test('the page that connects says what a new passphrase does to other programs, and what in the options stays as it is', () => { // the rest of the promise: saved.test.js and pages-settings.test.js
  const page = require('node:fs').readFileSync(path.join(__dirname, '../src/ui/pages/settings-game.mjs'), 'utf8'); for (const what of ['other programs that listen to your game need the new one too', 'Leave "Game Telemetry Actions" and "Game Telemetry Debug Info" as they are.', 'then click "Game Telemetry Passphrase" to copy the new one']) assert.ok(page.includes(what), what);
});

// --- CrimeStat in the conditions of a job ---
test('a condition offers to say the CrimeStat only to somebody who has not said it, never while the game tells it', { skip }, async () => {
  const offers = async (page) => { page.small ? await page.key('Escape') : 0; await page.press(page.presses.find((p) => /\bconditions?\b/.test(p))); assert.match(page.small, /CrimeStat of 2 or lower/); return / Change it /.test(page.small); };
  const page = await connected(`jobs?tab=job&id=${CLEAN}`, { form: 'wide', before: (api) => api.setCrime(null) }); assert.equal(await offers(page), true, 'nobody said one yet'); await page.press('Change it'); assert.deepEqual(page.asks, ['crime']);
  await page.play({ crime: 0 }); assert.equal(await offers(page), false, 'the game tells it'); await page.play({ at: ['Pyro', 'Pyro VI', 'Ruin Station'], law: null }); assert.equal(await offers(page), false, 'no law around'); await page.line('away'); assert.equal(await offers(page), false, 'it told it before');
});

// --- The whole way ---
test('what the game says stands on every page it matters to', { skip }, async () => {
  for (const [address, says] of [['home', /Deliver 2 more SCU of Agricium to Area 18 you are there/], [`jobs?tab=job&id=${HAUL}`, /Small cargo haul to Area ?18/], ['places?tab=place&id=id_city:1', /Area 18 is where you are/], ['sell?tab=worth&id=commodity|agricium', /here in Area 18/], ['sell?tab=runs', /From here/]]) {
    const page = await connected(address); await page.play({ ship: 'Cutlass Black', job: job() }); assert.match(page.text, says, address);
  }
});
test('a page that was closed asks nothing any more, whatever the game says', { skip }, async () => {
  for (const address of ['home', 'jobs?tab=ways', 'progress?tab=you']) {
    const page = await connected(address, { guided: true }); page.follows = true; const { go } = await ui('frame/nav.mjs'); go(['help', { tab: 'answer', id: 'unconscious' }]); await page.settled(); page.asked.length = 0;
    await page.play({ money: 700000, crime: 3, job: job() }); const names = new Set(page.asked.map(([n]) => n)); for (const n of ['coachWays', 'coach', 'you', 'runs', 'routes', 'missions', 'first', 'coachShips']) assert.ok(!names.has(n), `${address} still asks ${n}`);
  }
});
