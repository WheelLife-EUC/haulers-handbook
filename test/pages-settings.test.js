'use strict';
// The nine pages of Settings: does everything work, hover panel, connection to the game, step over the game, keys, this window, where the data comes from, share prices, what is saved. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { open: begin, skip, hurry } = require('./page.cjs');

// A service of its own for every page would take minutes while others build. So one player goes through all tests that need no other one and finds each page as if for the first time, with the settings and the answers of the test.
const folders = () => fs.readdirSync(os.tmpdir()).filter((d) => d.startsWith('ui-shot-')); let on = null;
async function open(address, { who = 'sample', game = 'off', lists = 'here', guided = false, settings = {}, answers = {}, form = 'tall' } = {}) {
  const player = [who, game, lists].join(' ');
  if (on?.player !== player) { const before = new Set(folders()); const given = {}; const page = await begin('settings', { who, game, lists, answers: given }); on = { player, page, given, form: 'tall', came: (await page.api.boot()).settings, dirs: folders().filter((d) => !before.has(d)).map((d) => path.join(os.tmpdir(), d)) }; }
  const { page, given, came } = on; const { api } = page; for (const name of Object.keys(given)) delete given[name];
  if (game === 'off' && (await api.game()).key) await api.gameForget(); if (who === 'sample' && (await api.coach()).on !== guided) await api.coachSet({ on: guided, asked: true }); await api.setSettings({ ...came, ...settings });
  Object.assign(given, answers); const [screen, query] = address.split('?'); page.view.go(['help', {}]); await page.settled(); // it is not drawn, but what was open on the page before is forgotten
  if (form !== on.form) { await page.turn(form); on.form = form; } page.follows = true; page.view.go([screen, Object.fromEntries(new URLSearchParams(query))]); await page.settled(); page.follows = false;
  const [first, last] = [page.asked.length, page.note]; const asked = () => page.asked.slice(first); // only what comes from now on
  return Object.create(page, { asked: { get: asked }, calls: { value: (name) => asked().filter(([n]) => n === name).map(([, ...args]) => args) }, note: { get: () => (page.note === last ? null : page.note) }, said: { get: () => (page.note === last ? null : page.said) }, dirs: { value: on.dirs } });
}

const PAGES = ['settings', ...['panel', 'step', 'game', 'keys', 'window', 'data', 'share', 'saved'].map((tab) => `settings?tab=${tab}`)];
const SECRET = 'made-up violet harbor'; // no real one, and it goes nowhere
const KEYS = { scan: true, hover: true, window: true, page: true, step: true, back: true, strip: true, move: true, swap: true };
/** hoverStatus() with something else in it than all is well. */
const panel = (more = {}) => ({ hoverStatus: () => ({ state: 'watching', message: '', on: true, last: null, seen: [], ...more, keys: { ...KEYS, ...more.keys } }) });
/** The lists of the service with something else on some of them. */
const lists = async (change) => { const page = await open('settings?tab=data'); const all = page.data.sources; return { sources: () => all.map((s) => ({ ...s, ...change(s) })) }; };
const DOWN = { error: 'The site does not answer.' }; const CUT = { ...DOWN, offline: true }; // a site that is away, and a PC that has no internet
const STATES = require('./gamestates.cjs')(1798099373644); const says = (name) => ({ game: () => STATES[name] }); // the line as it is in this state, without a game that writes into the notes
/** Presses a switch on the first page: the list at its left has a row of the same name. */
const flip = async (page, words) => { const b = page.root.querySelector('.r-cards').querySelectorAll('[role="switch"]').find((x) => x.textContent.includes(words)); assert.ok(b, words); b.click(); await page.settled(); hurry(); await page.settled(); };
/** Opens a fold that is closed. Whoever comes back to the same page finds it as they left it, here as in the window. */
const unfold = async (page, words) => { const head = page.root.querySelectorAll('.fold .head').find((x) => x.textContent.startsWith(words)); if (head.getAttribute('aria-expanded') !== 'true') { head.click(); await page.settled(); } return head; };
const attributes = (el) => [el, ...el.querySelectorAll('*')].map((x) => `${[...(x.attributes ?? [])].map((a) => a.value ?? a).join(' ')} ${JSON.stringify(x.dataset ?? {})}`).join(' ');
const input = (page) => page.root.querySelector('input');

// --- The first page ---
test('the first page says the one thing that is wrong, and has the button that repairs it', { skip }, async () => {
  const goes = async (options, big, main, does) => { const page = await open('settings', { ...options, answers: { refresh: () => [], ...options.answers } }); assert.ok(page.big.startsWith(big), `${page.big}, not ${big}`); assert.equal(page.main, main); if (main) await page.press(main); await does?.(page); return page; };
  const to = (tab) => (page) => assert.deepEqual(page.went, { screen: 'settings', tab }); const calls = (name) => (page) => assert.equal(page.calls(name).length, 1, name);
  await goes({ who: 'new', lists: 'coming' }, 'The helper is getting its data The panel, the game and all switches work already.', null);
  await goes({ answers: await lists(() => CUT) }, 'No internet You see what was saved 13 h ago.', 'Try now', calls('refresh'));
  await goes({ answers: await lists((s) => (s.host === 'uex' ? DOWN : {})) }, "The price site isn't answering You see its prices from 13 h ago.", 'Try now', calls('refresh'));
  await goes({ answers: await lists((s) => (s.name === 'uexFuel' ? DOWN : {})) }, '1 list could not be refreshed', 'Try now', calls('refresh'));
  await goes({ answers: { ...panel({ state: 'stopped', message: 'It could not be started. You can start it again in Settings.' }), restartHover: () => null } }, 'The hover panel stopped It could not be started.', 'Start it again', calls('restartHover'));
  for (const [name, line] of [['key', "The helper needs the passphrase from the game's options."], ['wrong', 'The game turned this passphrase down.'], ['unset', 'The game has no passphrase yet.']]) { const page = await goes({ answers: says(name) }, `The game needs its passphrase ${line}`, 'Paste the passphrase'); assert.doesNotMatch(page.big, /here/); assert.deepEqual(page.went, { screen: 'settings', tab: 'game' }); } // the field is one press away, so nothing is pasted "here"
  await goes({ answers: panel({ keys: { page: false } }) }, "Ctrl + Alt + R doesn't work", 'Pick another key', to('keys'));
  // Of two things that are wrong only the first is said.
  const both = await open('settings', { answers: { ...panel({ state: 'stopped', keys: { scan: false } }), ...says('wrong') } }); assert.match(both.big, /^The hover panel stopped/); assert.doesNotMatch(both.big, /passphrase|internet|doesn't work/);
  await goes({ settings: { gameAsked: false } }, 'One thing is left: connect the game', 'Connect to the game', to('game'));
  await goes({ answers: says('playing') }, 'Everything works The panel is ready, the game is connected, and your prices are 13 hours old.', 'Get new prices');
  const away = await goes({ answers: says('away') }, "Everything is ready The game isn't answering.", 'Get new prices', calls('refresh')); await away.press('Try again'); assert.equal(away.calls('gameRetry').length, 1);
});
test('who does not want to connect the game is not asked again', { skip }, async () => {
  const page = await open('settings', { settings: { gameAsked: false } }); await page.press('No thanks'); await page.news('settings');
  assert.match(page.big, /^Everything works The panel is ready, the game is not connected/); assert.ok(!page.presses.includes('No thanks'));
});
test('a switch in the lamp and the same switch here are one', { skip }, async () => {
  const page = await open('settings', { answers: says('playing') }); const is = (name) => page.root.querySelectorAll('[role="switch"]').find((x) => x.textContent.includes(name)).getAttribute('aria-checked');
  // The small window of the lamp itself, its own switch pressed.
  const lamp = await import(pathToFileURL(path.join(__dirname, '../src/ui/frame/lamp.mjs')).href); const { settings } = await page.api.boot(); lamp.hears(() => ({ game: STATES.playing, hover: { state: 'watching', message: '', on: settings.hover, keys: KEYS }, settings }));
  lamp.touches(page.root.querySelector('button')); const own = document.querySelector('.touching [data-key="turn hover"]'); assert.equal(own.getAttribute('aria-checked'), 'true'); own.click(); await page.settled(); assert.equal((await page.api.boot()).settings.hover, false); await page.news('settings'); assert.equal(is('Hover panel'), 'false'); document.querySelector('.touching').closest('.pop')?.remove(); page.api.setSettings({ hover: true }); await page.news('settings');
  assert.equal(is('Hover panel'), 'true'); page.api.setSettings({ hover: false, legalOnly: false }); await page.news('settings'); assert.equal(is('Hover panel'), 'false'); assert.equal(is('Legal only'), 'false'); // as the lamp does it
  await flip(page, 'Hover panel'); assert.equal((await page.api.boot()).settings.hover, true); await page.news('settings'); assert.equal(is('Hover panel'), 'true');
});
test('no switch needs a second press to count', { skip }, async () => {
  const now = async (page) => { const { hover, strip, legalOnly, game } = (await page.api.boot()).settings; return { hover, strip, legalOnly, game }; }; const page = await open('settings', { answers: says('playing'), settings: { game: true } });
  for (const [words, name] of [['Hover panel', 'hover'], ['Listen to the game', 'game'], ['Step over the game', 'strip'], ['Legal only', 'legalOnly']]) { const before = await now(page); await flip(page, words); assert.deepEqual(await now(page), { ...before, [name]: !before[name] }, words); assert.equal(page.small, null, `${words} asks something first`); await page.news('settings'); }
  // Without a passphrase nobody can listen: the switch leads to the four steps instead of pretending.
  const fresh = await open('settings', { answers: says('off') }); await flip(fresh, 'Listen to the game'); assert.deepEqual(fresh.went, { screen: 'settings', tab: 'game' }); assert.equal((await now(fresh)).game, false);
});
test("the first page says so when a key doesn't work", { skip }, async () => {
  const one = await open('settings', { answers: panel({ keys: { step: false } }) }); assert.match(one.big, /^Ctrl \+ Alt \+ N doesn't work Another program already uses these keys/); await one.press('Pick another key'); assert.deepEqual(one.went, { screen: 'settings', tab: 'keys' });
  assert.ok(one.rows('settings').some((r) => r === "Keys of the helper Ctrl + Alt + N doesn't work"));
  const two = await open('settings', { answers: panel({ keys: { step: false, page: false } }) }); assert.ok(two.rows('settings').includes("Keys of the helper two don't work"));
  const fine = await open('settings'); assert.ok(fine.rows('settings').includes('Keys of the helper all eight work'));
});

// --- Hover panel ---
test('what it read last is not saved anywhere', { skip }, async () => {
  const none = await open('settings?tab=panel', { answers: panel() }); await unfold(none, 'What it read last'); assert.match(none.text, /Nothing yet\. This list stays on your computer and is gone when you close the helper\./);
  const words = ['Zylophane crate 7731', ...Array.from({ length: 60 }, (_, i) => `made-up line ${i}`)]; const page = await open('settings?tab=panel', { answers: panel({ last: { at: none.now() - 3.5 * 60000, name: 'BR-2 Shotgun', lines: words } }) }); await unfold(page, 'What it read last');
  assert.match(page.text, /Read 3 min ago\. Recognized: BR-2 Shotgun/); assert.match(page.text, /Zylophane crate 7731/); assert.match(page.text, /made-up line 38/); assert.doesNotMatch(page.text, /made-up line 39/); // 40 lines at most
  await page.press('Show the panel by itself'); assert.ok(!JSON.stringify(page.asked).includes('Zylophane')); // no call carries it
  const files = page.dirs.flatMap((dir) => ['book.json', 'settings.json'].map((f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return ''; } })); assert.ok(files.some((text) => /"hover":\s*false/.test(text)), 'the settings of this player'); for (const text of files) assert.ok(!text.includes('Zylophane'));
});
test('each look of the panel can be chosen, and it is drawn as it is set', { skip }, async () => {
  const page = await open('settings?tab=panel', { answers: { ...panel(), showPanel: () => null } }); assert.equal(page.big, 'Point at a thing, and the panel says what it is worth');
  for (const [words, look] of [['Price card', 'price'], ['Card with a drawing', 'drawing'], ['Slim strip', 'slim']]) { await page.press(words); await page.news('settings'); assert.equal((await page.api.boot()).settings.look, look); assert.ok(page.root.querySelector(`[data-key^="the panel ${look} "]`), look); assert.equal(page.calls('showPanel').length, 0); } // drawn here, not over the screen
  await page.press('Large'); await page.press('Everything'); await page.press('In a corner'); await page.news('settings'); const { settings } = await page.api.boot(); assert.deepEqual([settings.panelLetters, settings.panelMore, settings.panelCorner], ['large', true, 'top-right']); assert.match(page.text, /Bottom left/); // the four corners stand there now
  await page.press('Show it once'); assert.deepEqual(page.calls('showPanel'), [[{ id: (await page.api.search('BR-2 Shotgun', { limit: 1 }))[0].id }]]); // over the screen, as in the game, and the same thing as here
});
test('a panel that is off says which key still brings it', { skip }, async () => {
  const off = await open('settings?tab=panel', { settings: { hover: false } }); assert.equal(off.big, 'The panel comes only when you press Ctrl + Alt + K'); assert.equal(off.main, 'Turn it on'); assert.match(off.text, /Works even while the panel is off\./); await off.press('Turn it on'); assert.equal((await off.api.boot()).settings.hover, true);
  const both = await open('settings?tab=panel', { settings: { hover: false }, answers: panel({ keys: { scan: false } }) }); assert.equal(both.big, 'The hover panel is switched off'); // that key brings nothing
  const starts = await open('settings?tab=panel', { answers: panel({ state: 'restarting' }) }); assert.match(starts.text, /It stopped and is starting again\./);
});

// --- Step over the game ---
test('the step is moved by hand from here, and where it was put is said until a corner is picked', { skip }, async () => {
  const page = await open('settings?tab=step', { guided: true, settings: { strip: true, stripAt: { x: 0.5, y: 0.1 } }, answers: { moveStrip: () => null } });
  assert.equal(page.big, 'The step stands where you put it'); assert.doesNotMatch(page.text, /undefined|null/); await page.press('Move it by hand'); assert.equal(page.calls('moveStrip').length, 1);
  page.reach('Top left'); await page.key('Enter'); assert.equal((await page.api.boot()).settings.stripAt, null);
  assert.match((await open('settings', { settings: { stripAt: { x: 0, y: 0 } } })).text, /Step over the game ?where you put it/);
});
test('each reason why no step comes has a button that ends it', { skip }, async () => {
  const start = await (await open('settings')).api.coach(); const none = await open('settings?tab=step', { settings: { strip: true }, answers: { coach: () => ({ ...start, on: true, asked: false, step: null }) } }); assert.equal(none.big, 'There is no step yet'); assert.match(none.text, /Answer the questions under Guide me, and the first one comes\./); await none.press('Open Guide me'); assert.equal(none.went.screen, 'guide');
  const off = await open('settings?tab=step', { settings: { strip: true } }); assert.equal(off.big, 'The guide is off, so there is no step'); await off.press('Turn on Guide me'); await off.news('book'); assert.equal(off.big, 'The step stands at the bottom left of the game'); assert.match(off.text, /It says now: Set your graphics before you play/); assert.equal(off.main, 'Show it once');
  const done = await open('settings?tab=step', { guided: true, answers: { coach: () => ({ ...start, on: true, asked: true, step: null }) } }); assert.equal(done.big, 'You have done every step, so there is none left to show'); await done.press('Look at the steps again'); assert.deepEqual(done.went, { screen: 'guide', tab: 'path' });
  const still = await open('settings?tab=step'); assert.equal(still.big, 'The step over the game is off'); assert.match(still.text, /It would say now: Set your graphics before you play Guide me is off too\. This turns on both\./); await still.press('Turn it on'); await still.news('book'); assert.equal((await still.api.boot()).settings.strip, true); assert.equal((await still.api.coach()).on, true); assert.equal(still.big, 'The step stands at the bottom left of the game'); // what was promised came with one press
  const only = await open('settings?tab=step', { guided: true }); assert.doesNotMatch(only.text, /turns on both/);
  // The switch on the first page says the same reason.
  const first = await open('settings', { settings: { strip: true } }); assert.match(first.region('cards'), /Step over the game ?The guide is off, so there is no step\. On/);
});
test('the step can be looked at once, and it is the one the card over the game has', { skip }, async () => {
  const has = (more) => ({ showPanel: () => null, ...more }); const page = await open('settings?tab=step', { guided: true, settings: { strip: true, stripCorner: 'top-left' }, answers: has() }); assert.equal(page.big, 'The step stands at the top left of the game'); await page.press('Show it once'); assert.deepEqual(page.calls('showPanel'), [[{ step: true }]]);
  // A way, a run or a job that is followed needs no Guide me.
  const way = { kind: 'way', title: 'Fly to Area 18', step: { title: 'Plan the route' } }; const follows = (value) => has({ followed: () => value });
  const flies = await open('settings?tab=step', { settings: { strip: true }, answers: follows(way) }); assert.equal(flies.big, 'The step stands at the bottom left of the game'); assert.match(flies.text, /It says now: Plan the route/); assert.equal(flies.main, 'Show it once'); assert.doesNotMatch(flies.text, /The guide is off/);
  const waits = await open('settings?tab=step', { answers: follows(way) }); assert.equal(waits.big, 'The step over the game is off'); assert.match(waits.text, /It would say now: Plan the route/);
  const first = await open('settings', { settings: { strip: true }, answers: follows(way) }); assert.match(first.region('cards'), /Shows your next step in a corner of the game\. On/);
  // An answer of Help borrows the card, whether its switch is on or not.
  for (const strip of [true, false]) { const lent = await open('settings?tab=step', { settings: { strip }, answers: has({ lent: () => ({ kind: 'answer', id: 'dead', title: 'You died', step: { title: 'You died' }, back: null }) }) }); assert.equal(lent.big, 'The step stands at the bottom left of the game'); assert.match(lent.text, /It shows an answer of Help now: You died/); assert.equal(lent.main, 'Show it once'); }
});
test('the four corners can be chosen with the arrow keys and say what the game shows there', { skip }, async () => {
  const page = await open('settings?tab=step'); for (const [corner, shows] of [['Top left', 'map'], ['Top right', 'contract'], ['Bottom left', 'food and health'], ['Bottom right', 'ammunition']]) assert.match(page.text, new RegExp(`${corner} ?${shows}`));
  const to = async (key) => { await page.key(key); const at = page.focus; await page.news('settings'); assert.equal(page.focus, at); return (await page.api.boot()).settings.stripCorner; }; page.reach('Bottom left'); // they lie as on the screen, and the arrow chooses at once
  assert.equal(await to('ArrowRight'), 'bottom-right'); assert.equal(await to('ArrowUp'), 'top-right'); assert.equal(await to('ArrowLeft'), 'top-left'); assert.match(page.focus, /^Top left/); assert.equal(await to('ArrowLeft'), 'top-left'); assert.equal(await to('ArrowDown'), 'bottom-left');
  assert.equal(page.root.querySelectorAll('.corner').filter((x) => x.tabIndex === 0).length, 1); // Tab goes past them
  const taken = await open('settings?tab=step', { settings: { panelCorner: 'top-right' } }); assert.match(taken.text, /Top right ?The hover panel stands there/); taken.reach('Bottom right'); await taken.key('ArrowUp'); await taken.key('Enter'); assert.ok(!JSON.stringify(taken.calls('setSettings')).includes('top-right'));
});

// --- Connect to the game ---
test('every state of the line has one large line', { skip }, async () => {
  const want = {
    off: ['Connect the game in four steps', 'Connect'], key: ['The game needs its passphrase', 'Connect'], calling: ['Looking for the game', null], away: ["The game isn't answering", 'Try again'], asleep: ["The game isn't answering", 'Try again'],
    wrong: ['The game turned this passphrase down', 'Connect'], unset: ['The game has no passphrase yet', 'Connect'], odd: ["The helper doesn't understand the game's answer", 'Try again'],
    menu: ['Connected to the game', null], loading: ['Connected to the game', null], other: ['Connected to the game', null], soon: ['Connected to the game', null], playing: ['Connected to the game', null], rough: ['Connected to the game', null],
  };
  assert.deepEqual(Object.keys(want).sort(), Object.keys(STATES).sort());
  for (const [name, state] of Object.entries(STATES)) {
    const page = await open('settings?tab=game', { answers: { game: () => state } }); assert.deepEqual([page.big, page.main], want[name], name); assert.equal(page.root.querySelectorAll('h1').filter((x) => x.checkVisibility()).length, 1, name);
    assert.ok(page.root.querySelectorAll('.main').filter((x) => x.checkVisibility()).length <= 1, name); assert.equal(page.text.split(page.big).length - 1, 1, `${name}: it is said twice`);
  }
  const still = await open('settings?tab=game', { answers: { game: () => ({ ...STATES.away, on: false, state: 'off' }) } }); assert.deepEqual([still.big, still.main], ['Listening is switched off', 'Listen to the game']);
});
test('no filled button ever switches off something that works', { skip }, async () => {
  const all = { hover: true, hoverMissions: true, strip: true, speak: true, showHelp: true, legalOnly: true, game: true, gameJob: true, gameNotes: true, onTop: true, gameAsked: true }; const has = async (page) => { const { settings } = await page.api.boot(); return Object.fromEntries(Object.keys(all).map((k) => [k, settings[k]])); };
  for (const [guided, line] of [[true, 'playing'], [false, 'playing'], [false, 'away']]) {
    const seen = [];
    for (const address of PAGES) {
      const page = await open(address, { guided, settings: all, answers: { ...panel(), ...says(line), openFolder: () => true, showPanel: () => null, refresh: () => [] } }); const { main } = page; if (!main) continue; seen.push(main); assert.doesNotMatch(main, /\b(off|forget|delete|reset|remove|stop)\b/i, address);
      const before = await has(page); assert.deepEqual(before, all); await page.press(main); await page.settled(); assert.deepEqual(await has(page), before, `${address}: ${main}`); for (const call of ['forget', 'gameForget']) assert.equal(page.calls(call).length, 0, `${address}: ${call}`);
      await page.key('Escape'); // "Change a key" waits for one until then: that its page is gone reaches no part in test/dom.cjs
    }
    assert.ok(seen.length >= 6, seen.join(' | '));
  }
});
test('the passphrase never stands on the page, not even after an error', { skip }, async () => {
  const no = () => { throw new Error("This can't be the passphrase."); };
  for (const [given, error] of [[{}, false], [{ answers: { gameKey: no } }, true], [{ form: 'narrow' }, false], [{ form: 'narrow', answers: { gameKey: no } }, true]]) { // in a small window "Connect" stands beside the field
    const page = await open('settings?tab=game', given); const nowhere = (when) => { assert.ok(!page.ear.includes(SECRET), when); assert.ok(!attributes(page.root).includes(SECRET), when); assert.ok(!JSON.stringify([page.said, page.data, page.view.settings, page.went]).includes(SECRET), when); assert.notEqual(input(page)?.value, SECRET, when); };
    await page.type('Passphrase', SECRET, { enter: false }); assert.equal(input(page).getAttribute('type') ?? input(page).type, 'password'); await page.press('Connect'); assert.deepEqual(page.calls('gameKey'), [[SECRET]]); nowhere('after Connect');
    if (error) { assert.match(page.text, /This can't be the passphrase\./); assert.equal(input(page).value, ''); assert.equal(page.calls('setSettings').length, 0); }
    await page.again(); nowhere('drawn again'); await page.news('settings'); nowhere('after a change');
  }
  const short = await open('settings?tab=game'); await short.type('Passphrase', 'the chat of last night — copied by mistake'); assert.match(short.text, /This can't be the passphrase: click "Game Telemetry Passphrase" in the game's options to copy it, then paste it here\./); assert.equal(input(short).value, ''); // the words of the service itself
  const there = await open('settings?tab=game', { answers: says('playing') }); assert.ok(!there.ear.includes('comet lantern')); await unfold(there, 'What happens with it'); assert.ok(!there.ear.includes('comet lantern'));
});
test("news from the game doesn't empty the field", { skip }, async () => {
  let state = STATES.wrong; const page = await open('settings?tab=game', { answers: { game: () => state } }); await page.type('Passphrase', 'half of', { enter: false });
  for (const name of ['calling', 'wrong', 'unset', 'wrong']) { state = STATES[name]; await page.news('game', state); } assert.equal(input(page).value, 'half of');
  await page.press('Show the first two steps'); assert.equal(input(page).value, 'half of'); // nor does a press beside it
  const before = page.root; await page.news('game', STATES.wrong); assert.equal(page.root, before); // what changes nothing draws nothing
});
test('a switch for a test server stands where the money is written down', { skip }, async () => {
  const page = await open('settings?tab=game', { answers: says('playing') }); assert.match(page.part('The game says now'), /214,500 aUEC No CrimeStat Area 18 Cutlass Black/); assert.match(page.text, /Small cargo haul to Area 18 the job you track/);
  assert.match(page.part('What it may do'), /Switch it off while you play on a test server \(PTU\), or its money is written down as yours\./); await page.press('Listen to the game'); assert.equal((await page.api.boot()).settings.game, false);
});
test('the page names what is read, and nothing is read that it does not name', { skip }, async () => {
  const { createFacts } = require('../src/game/facts.js'); const read = Object.keys(createFacts({ now: () => 0, isSystem: () => false }).get());
  const page = await open('settings?tab=game', { answers: says('playing') }); await unfold(page, 'What happens with it'); const text = page.text.match(/What it reads\.(.*?)What it keeps\./)[1];
  const words = { where: 'sit, walk or float', money: 'Your money', crime: 'your CrimeStat', law: 'the law you are under', place: 'the place you are in', ship: 'the ship you are in with its fuel', trip: 'on your way to', job: 'the job you track', food: 'hunger', water: 'thirst', signs: 'when you take off, land', happened: 'are knocked out or die' };
  assert.deepEqual(read.sort(), Object.keys(words).sort()); for (const name of read) assert.ok(text.includes(words[name]), name); assert.match(text, /It leaves out your name and everything about other players\./);
});

// --- Keys of the helper ---
test('a key can be changed with the keyboard alone, and Tab still leaves the field', { skip }, async () => {
  const page = await open('settings?tab=keys'); assert.equal(page.big, 'All seven keys work'); const row = () => page.root.querySelector('[data-key="key hover"]').closest('.key-field').textContent;
  page.reach('Change the keys: Turn the panel on or off'); await page.key('Enter'); assert.match(row(), /Press the keys…/); assert.deepEqual(page.calls('pickKeys'), [[true]]); // the helper lets go of its own
  await page.key('p', { code: 'KeyP' }); assert.match(row(), /Hold Ctrl or Alt too/); assert.equal(page.calls('setSettings').length, 0);
  await page.key('p', { code: 'KeyP', ctrlKey: true, altKey: true }); assert.deepEqual(page.calls('setSettings'), [[{ keys: { hover: 'Control+Alt+P' } }]]); assert.deepEqual(page.calls('pickKeys'), [[true], [false]]); assert.match(row(), /Ctrl.*Alt.*P/); assert.match(page.focus, /Turn the panel on or off/);
  await page.key('Enter'); await page.key('F9', { code: 'F9' }); assert.deepEqual(page.calls('setSettings').at(-1), [{ keys: { hover: 'F9' } }]); // F1 to F12 go alone
  await page.key('Enter'); await page.key('Escape'); assert.doesNotMatch(row(), /Press the keys/); assert.equal(page.calls('setSettings').length, 2);
  await page.key('Enter'); const tab = page.root.ownerDocument?.activeElement ?? globalThis.document.activeElement; assert.equal(tab.dispatch('keydown', { key: 'Tab', code: 'Tab' }).defaultPrevented, false); tab.blur(); hurry(); await page.settled(); assert.doesNotMatch(row(), /Press the keys/); assert.deepEqual(page.calls('pickKeys').at(-1), [false]); assert.equal(page.calls('setSettings').length, 2);
});
test('a key goes on waiting when the page is drawn anew meanwhile', { skip }, async () => {
  const page = await open('settings?tab=keys'); const row = () => page.root.querySelector('[data-key="key strip"]').closest('.key-field').textContent;
  page.reach('Change the keys: Show that step over the game, or hide it'); await page.key('Enter'); await page.api.setSettings({ legalOnly: false }); await page.news('settings'); hurry(); await page.settled(); // the switch in the lamp, or money the game has just told
  assert.match(row(), /Press the keys…/); assert.deepEqual(page.calls('pickKeys'), [[true]]); assert.match(page.focus, /Show that step over the game/);
  await page.key('p', { code: 'KeyP', ctrlKey: true, altKey: true }); assert.deepEqual(page.calls('setSettings'), [[{ keys: { strip: 'Control+Alt+P' } }]]); assert.deepEqual(page.calls('pickKeys'), [[true], [false]]); assert.match(row(), /Ctrl.*Alt.*P/);
});
test('lists that come in meanwhile disturb nobody who sets something', { skip }, async () => {
  const some = await lists(() => ({ loading: true, done: false })); const more = await lists((s) => ({ loading: s.host !== 'uex', done: s.host === 'uex' }));
  for (const [tab, counts] of [['', true], ['data', true], ...['panel', 'step', 'game', 'keys', 'window', 'saved'].map((name) => [name, false])]) {
    const page = await open(tab ? `settings?tab=${tab}` : 'settings', { answers: some }); const before = JSON.stringify(await page.module.load(page.view)); Object.assign(on.given, more); assert.equal(JSON.stringify(await page.module.load(page.view)) !== before, counts, tab); // the same answer, and the frame draws nothing
  }
});
test('arrows and the signs of the number pad are saved as Electron calls them', { skip }, async () => {
  const page = await open('settings?tab=keys'); const press = async (code) => { page.reach('Change the keys: Turn the panel on or off'); await page.key('Enter'); await page.key(code, { code, ctrlKey: true, altKey: true }); return (await page.api.boot()).settings.keys.hover; };
  for (const [code, name] of [['ArrowUp', 'Up'], ['NumpadAdd', 'numadd'], ['Numpad5', 'num5'], ['PageDown', 'PageDown']]) assert.equal(await press(code), `Control+Alt+${name}`); // under the names of the window it takes none of them (tried with isRegistered)
});
test('two rows never have the same keys', { skip }, async () => {
  const page = await open('settings?tab=keys'); const keys = async () => Object.values((await page.api.boot()).settings.keys);
  page.reach('Change the keys: Show the panel now, for what you point at or look at'); await page.key('Enter'); await page.key('j', { code: 'KeyJ', ctrlKey: true, altKey: true }); const { settings } = await page.api.boot(); assert.equal(settings.keys.scan, 'Control+Alt+J'); assert.equal(settings.keys.hover, 'Control+Alt+K'); assert.equal(new Set(await keys()).size, 9);
  assert.equal(page.said, '"Turn the panel on or off" had these keys. It has Ctrl + Alt + K now.');
  await page.press('Back to the keys it came with'); assert.equal(page.said, 'All the keys are as they came.'); assert.equal((await page.api.boot()).settings.keys.scan, 'Control+Alt+K'); assert.ok(!page.presses.includes('Back to the keys it came with')); await page.note.undo(); await page.settled(); assert.equal((await page.api.boot()).settings.keys.scan, 'Control+Alt+J');
});
test('the key that does not work is the one that waits', { skip }, async () => {
  const page = await open('settings?tab=keys', { answers: panel({ keys: { window: false } }) }); assert.equal(page.big, "Ctrl + Alt + H doesn't work"); assert.match(page.text, /Bring this window to the front, or put it away again taken/); await page.press('Pick another key'); assert.match(page.focus, /Bring this window to the front/); assert.match(page.root.querySelector('[data-key="key window"]').closest('.key-field').textContent, /Press the keys…/);
  const fine = await open('settings?tab=keys', { settings: { hover: false } }); await fine.press('Change a key'); assert.match(fine.focus, /Show the panel now/); assert.match(fine.text, /Works even while the panel is off\./); assert.ok(!fine.presses.includes('Back to the keys it came with'));
});

// --- This window ---
test('the colors of the words keep 4.5:1 on the ground that lies over a white picture, at every darkness', { skip }, async () => {
  const css = fs.readFileSync(path.join(__dirname, '../src/ui/theme.css'), 'utf8'); const color = (name) => { const [, hex] = css.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6}|[0-9a-f]{3})\\b`)); return (hex.length === 3 ? [...hex].map((c) => c + c) : hex.match(/../g)).map((x) => parseInt(x, 16)); };
  const light = (rgb) => { const [r, g, b] = rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const page = await open('settings?tab=window', { settings: { background: 'own.jpg' }, answers: { background: () => ({ name: 'white.png', bytes: new Uint8Array(4) }) } }); const offered = []; for (const words of ['Dark', 'Almost black', 'Darker']) { await page.press(words); offered.push(page.calls('setSettings').at(-1)[0].backgroundDark); await page.news('settings'); }
  assert.deepEqual(offered, [75, 92, 85]);
  for (const dark of offered) { const back = color('ground').map((c) => 255 * (1 - dark / 100) + c * dark / 100); for (const name of ['quiet', 'soft', 'link', 'ink']) { const ratio = (light(color(name)) + 0.05) / (light(back) + 0.05); assert.ok(ratio >= 4.495, `--${name} at ${dark} %: ${ratio.toFixed(2)}`); } }
});
test('a note takes the place of the last one about the same thing and leaves every other one', { skip }, async () => {
  await open('settings?tab=window'); const { tell } = await import(pathToFileURL(path.join(__dirname, '..', 'src/ui/pages/shared-settings.mjs')).href); const shelf = []; const view = { toast: (words) => { const note = { words, remove: () => shelf.splice(shelf.indexOf(note), 1) }; shelf.push(note); return note; } };
  tell(view, 'a', 'Letters 125%'); tell(view, 'b', 'Your notes were deleted.'); tell(view, 'a', 'Letters 150%'); assert.deepEqual(shelf.map((n) => n.words), ['Your notes were deleted.', 'Letters 150%']); // nothing with an Undo goes because of something else
  tell(view, 'a'); assert.deepEqual(shelf.map((n) => n.words), ['Your notes were deleted.']);
});
test('the letters go up to the largest and back, and what a small screen cannot hold is not offered', { skip }, async () => {
  const page = await open('settings?tab=window'); assert.equal(page.big, 'Is this easy to read?'); await page.press('Make it larger'); assert.deepEqual(page.calls('setSettings').at(-1), [{ letters: 1.25 }]); assert.equal(page.said, 'Letters 125%'); assert.equal(page.note.button.words, 'Back to 100%');
  await page.news('settings'); await page.press('Make it larger'); await page.news('settings'); assert.equal(page.big, 'This is the largest'); assert.equal(page.main, 'Make it smaller'); await page.press('100%'); assert.deepEqual(page.calls('setSettings').at(-1), [{ letters: 1 }]); await page.news('settings'); const asked = page.calls('setSettings').length; await page.press('100%'); assert.equal(page.calls('setSettings').length, asked); // it is that size already
  const small = await open('settings?tab=window', { answers: { setSettings: () => { throw new Error('Too large for this screen.'); } } }); await small.press('150%'); assert.match(small.region('right'), /150% .*Too large for this screen\./); assert.equal(small.said, null); assert.equal(small.main, 'Make it larger'); await small.press('Make it larger'); assert.equal(small.big, 'This is the largest that fits here'); assert.equal(small.main, null); // after the first refusal nothing leads there again
  // As soon as the helper can say it beforehand, the reason stands there at once.
  const fits = [{ size: 1, off: null }, { size: 1.25, off: null }, { size: 1.5, off: 'Needs a window 1290 wide' }]; const known = await open('settings?tab=window', { settings: { letters: 1.25 }, answers: { sizes: () => fits } }); assert.equal(known.big, 'This is the largest that fits here'); assert.equal(known.main, 'Make it smaller'); assert.match(known.region('right'), /Needs a window 1290 wide/);
});
test('a picture of one\'s own can be chosen, taken away and brought back', { skip }, async () => {
  let there = null; const asked = []; const background = (what) => { asked.push(what); if (what.pick) there = { name: 'hangar.png', bytes: new Uint8Array(8) }; if (what.remove) there = null; if (what.undo) there = { name: 'hangar.png', bytes: new Uint8Array(8) }; return there; };
  const page = await open('settings?tab=window', { answers: { background } }); assert.match(page.text, /It stays on this PC\. The helper keeps a small, dark copy\./); await page.press('Choose a picture'); await page.settled(); assert.match(page.part('Your own picture'), /hangar\.png Change it Remove it/); assert.match(page.text, /How dark Dark Darker Almost black/);
  await page.press('Remove it'); assert.equal(page.said, 'The picture was removed.'); assert.ok(page.presses.includes('Choose a picture')); await page.note.undo(); await page.settled(); assert.match(page.part('Your own picture'), /hangar\.png/); assert.ok(asked.some((x) => x.undo));
  const bad = await open('settings?tab=window', { answers: { background: ({ pick }) => { if (pick) throw new Error("This file can't be read as a picture."); return null; } } }); await bad.press('Choose a picture'); assert.match(bad.part('Your own picture'), /This file is no picture the helper can show\. Take a JPG or PNG\./);
  const gone = await open('settings?tab=window', { settings: { background: 'own.jpg' }, answers: { background: () => null } }); assert.match(gone.part('Your own picture'), /The picture is gone\. Choose it again, or go on without one\./); assert.ok(gone.presses.includes('Go on without one'));
  const cannot = await open('settings?tab=window', { answers: { background: () => { throw new Error('There is no function called background'); } } }); assert.equal(cannot.part('Your own picture'), null); // a helper that cannot do it does not offer it
});
test('at 150 % nothing but the large line and its lines stands over the main button of a page', { skip }, async () => {
  // 150 % of the window of 1,292 x 1,398 is one column. In it nothing but the large line and its lines stand over the button; that this fits is seen in the pictures.
  const down = await lists(() => CUT);
  for (const [name, more] of [['playing', {}], ['away', {}], ['off', {}], ['playing', down]]) for (const address of PAGES) {
    const page = await open(address, { form: 'narrow', settings: { letters: 1.5, gameAsked: name !== 'off' }, answers: { ...panel(), ...says(name), ...more } }); if (!page.main) continue;
    const at = ['head', 'left', 'right'].find((r) => page.region(r).includes(page.main)); assert.ok(at, `${address}: the button does not belong to the large line`);
    const before = [...new Set(['head', at])].map((r) => page.region(r)).join(' ').trim().split(page.main)[0].trim(); const words = before.split(' ').length; assert.ok(before.startsWith(page.big), `${address}: ${before}`); assert.ok(words <= 50, `${address}: ${words} words stand over "${page.main}": ${before}`);
  }
});

// --- Where the data comes from ---
test('every list is behind exactly one row', { skip }, async () => {
  const { SOURCES } = require('../src/data/sources'); const page = await open('settings?tab=data'); const heads = page.root.querySelectorAll('.r-cards .card .fold .head').map((x) => x.textContent); assert.equal(heads.length, 13);
  for (const head of heads) await unfold(page, head); const lines = page.root.querySelectorAll('.r-cards .card .fold li').map((x) => x.textContent); const labels = page.data.sources.map((s) => s.label); assert.equal(labels.length, SOURCES.length); assert.equal(lines.length, SOURCES.length);
  for (const label of new Set(labels)) assert.equal(lines.filter((x) => x.startsWith(`${label}, `)).length, labels.filter((l) => l === label).length, label);
  const more = await open('settings?tab=data', { answers: { sources: () => [...page.data.sources, { name: 'madeUp', label: 'A new list', host: 'wiki', savedAt: page.now(), error: null, loading: false }] } }); assert.match(more.text, /A new list/); // one nobody has given a row gets one of its own
});
test('a row is as old as its oldest part', { skip }, async () => {
  const HOUR = 36e5; const given = await lists((s) => (s.name === 'uexItemPrices' ? { savedAt: 1798099373644 - 2 * HOUR } : s.name === 'uexCategories' ? { savedAt: 1798099373644 - 5 * 24 * HOUR } : {})); const page = await open('settings?tab=data', { answers: given }); const row = (words) => page.root.querySelectorAll('.fold .head').find((x) => x.textContent.startsWith(words)).textContent;
  assert.match(row('Item prices'), /5 d/); assert.match(row('Cargo prices'), /13 h/); await unfold(page, 'Item prices'); assert.match(page.part('Item prices'), /UEX item prices, 2 hours old/); assert.match(page.part('Item prices'), /, 5 days old/);
  const lost = await open('settings?tab=data', { answers: await lists((s) => (s.name === 'uexCategories' ? { savedAt: null } : {})) }); assert.match(lost.root.querySelectorAll('.fold .head').find((x) => x.textContent.startsWith('Item prices')).textContent, /not yet/); // a part that is missing makes the whole row missing
});
test('one site down marks its rows and no others', { skip }, async () => {
  const UEX = ['Raw ore prices', 'Fuel prices', 'Shops and places', 'Cargo prices', 'Item prices', 'Ship prices'];
  for (const [host, big, rows] of [['uex', "The price site isn't answering", UEX], ['cstone', "The shop site isn't answering", ['Which shop sells']], ['wiki', "The wiki isn't answering", ['Ships and ship parts', 'Blueprints', 'Jobs, ranks', 'Ores and where']], ['github', "The game file site isn't answering", ['Keys, crimes', 'What the newest patch']]]) {
    const page = await open('settings?tab=data', { answers: await lists((s) => (s.host === host ? DOWN : {})) }); assert.equal(page.big, big); assert.equal(page.main, 'Try now');
    const bad = page.root.querySelectorAll('.r-cards .card .fold .head').map((x) => x.textContent).filter((x) => x.includes('the last try failed')); assert.equal(bad.length, rows.length, `${host}: ${bad.join(' | ')}`); for (const row of rows) assert.ok(bad.some((x) => x.startsWith(row)), `${host}: ${row}`);
  }
});
test('without internet the page says so once and marks no site', { skip }, async () => {
  const page = await open('settings?tab=data', { answers: await lists(() => CUT) }); assert.equal(page.big, 'No internet'); assert.equal(page.text.split('No internet').length - 1, 1); assert.doesNotMatch(page.text, /last try failed|isn't answering/); assert.match(page.text, /You see what was saved 13 h ago\. The helper tries again every half hour\./); assert.equal(page.main, 'Try now');
  const alone = await open('settings?tab=data', { answers: await lists((s) => (s.host === 'uex' ? CUT : {})) }); assert.equal(alone.big, 'No internet'); assert.doesNotMatch(alone.text, /last try failed/); // only the price site was asked, and not even its name could be looked up
  const all = await open('settings?tab=data', { answers: await lists(() => DOWN) }); assert.equal(all.big, 'No site is answering'); assert.doesNotMatch(all.text, /last try failed|No internet/); // the internet is there, the sites are not
});
test("the button counts the lists and can't be pressed twice", { skip }, async () => {
  const start = await open('settings?tab=data', { answers: await lists(() => ({ loading: true, done: false })) }); assert.equal(start.main, 'Getting it…'); // nothing to count yet
  let n = 0; const all = (await open('settings?tab=data')).data.sources; const sources = () => all.map((s, i) => ({ ...s, done: i < 12, loading: i >= 12 })); const page = await open('settings?tab=data', { answers: { sources, refresh: () => { n++; return []; } } });
  assert.match(page.main, /^Getting it…/); assert.match(page.main, /12 of 35/); page.root.querySelector('.main').click(); await page.settled(); assert.equal(n, 0);
  let ready; const slow = await open('settings?tab=data', { answers: { refresh: () => { n++; return new Promise((done) => { ready = done; }); } } }); assert.equal(slow.main, 'Get everything again'); const press = slow.root.querySelector('.main'); press.click(); press.click(); await new Promise(setImmediate); assert.equal(n, 1); ready([{ error: null }]); await slow.settled(); assert.equal(slow.said, 'Everything is up to date.');
});

// --- What is saved ---
test("notes that can't be saved are said first, and Try again saves them", { skip }, async () => {
  const rows = (await open('settings?tab=saved')).data.saved;
  for (const [address, then] of [['settings', 'The hover panel stopped'], ['settings?tab=saved', 'Everything is in one folder on this PC']]) for (const [kind, what] of [['notes', 'notes'], ['settings', 'settings']]) {
    let why = 'The disk is full.'; const page = await open(address, { answers: { ...panel({ state: 'stopped' }), ...says('playing'), saved: () => rows.map((r) => (r.kind === kind ? { ...r, stuck: why } : r)) } });
    assert.ok(page.big.startsWith(`Your ${what} can't be saved`), page.big); assert.match(page.text, /The disk is full\. What you change now is lost when the helper closes\./); assert.equal(page.main, 'Try again');
    await page.press('Try again'); assert.ok(page.calls('saved').length > 0); assert.ok(page.big.startsWith(`Your ${what} can't be saved`)); why = null; await page.press('Try again'); assert.ok(page.big.startsWith(then), page.big); // asking is what saves them, and only then the panel counts
  }
});
const ROWS = [['pages', 'Delete: Guides and pages you opened', 'Keep them', 'Delete them'], ['told', 'Delete: What the game told', 'Keep it', 'Delete it'], ['key', 'Forget: The passphrase', 'Keep it', 'Forget it'], ['settings', 'Reset: Your settings', 'Keep them', 'Reset'], ['lists', 'Delete: Lists from the sites', 'Keep them', 'Delete the lists'], ['notes', 'Delete: Your notes', 'Keep them', 'Delete my notes']];
test('the button to keep has the focus', { skip }, async () => {
  const page = await open('settings?tab=saved', { game: 'playing' }); for (const [kind, press, no] of ROWS) { await page.press(press); assert.equal(page.focus, no, kind); await page.press(no); }
  const game = await open('settings?tab=game', { answers: says('playing') }); await game.press('Forget the passphrase'); assert.equal(game.focus, 'Keep it'); assert.equal(game.calls('gameForget').length, 0);
  await game.press('Keep it'); assert.equal(game.focus, 'Forget the passphrase'); await game.press('Paste a new passphrase'); assert.equal(globalThis.document.activeElement, input(game)); await game.press('Never mind'); assert.equal(game.focus, 'Paste a new passphrase'); // whoever changes their mind stands where they were
});

test('who deletes the lists while a site is away is told what is missing then', { skip }, async () => {
  for (const [change, words] of [[(s) => (s.host === 'uex' ? DOWN : {}), "The price site isn't answering. Delete the lists now, and you have no prices until it does."], [() => CUT, 'No internet. Delete the lists now, and you have none until it is back.'], [() => DOWN, 'No site is answering. Delete the lists now, and you have none until one does.'],
    [(s) => (s.host === 'uex' || s.host === 'wiki' ? DOWN : {}), "The price site and the wiki aren't answering. Delete the lists now, and you have none of theirs until they do."], [() => ({}), 'Delete the lists? The helper gets them again, which takes about half a minute.']]) {
    const page = await open('settings?tab=saved', { answers: await lists(change) }); await page.press('Delete: Lists from the sites'); assert.ok(page.text.includes(words), `${words} is not in: ${page.text}`); await page.press('Keep them');
  }
});

// --- All eight ---
test('every part of Settings is found by its name and by what a player calls it', { skip }, async () => {
  const page = await open('settings'); for (const [text, tab] of [['hotkey', 'keys'], ['font size', 'window'], ['wallpaper', 'window'], ['telemetry', 'game'], ['uninstall', 'saved'], ['voice', 'step'], ['overlay', 'panel'], ['sources', 'data']]) assert.ok(page.find(text).some((r) => r.address[1].tab === tab), text); assert.deepEqual(page.find('zzz'), { rows: [], none: 'No setting is called that.' });
  const data = await open('settings?tab=data'); assert.equal(data.find('fuel')[0].name, 'Fuel prices'); assert.equal(data.find('zzz').none, 'No kind of data is called that.');
});
test('the names say what each part stands at, and lead there', { skip }, async () => {
  const page = await open('settings', { game: 'playing' }); assert.deepEqual(page.rows('settings'), ['Hover panel Ctrl + Alt + K shows it', 'Connect to the game connected', 'Step over the game bottom left, switched off', 'Keys of the helper all eight work', 'This window letters 100%', 'What updates by itself lists and what the game tells', 'Where the data comes from game data from 5.0', 'Share prices with UEX not set up', 'What is saved 25 MB in one folder']);
  for (const [words, tab] of [['Hover panel', 'panel'], ['Connect to the game', 'game'], ['Step over the game', 'step'], ['Keys of the helper', 'keys'], ['This window', 'window'], ['What updates by itself', 'auto'], ['Where the data comes from', 'data'], ['Share prices with UEX', 'share'], ['What is saved', 'saved']]) {
    page.root.querySelectorAll('[data-key="settings"] .row').find((r) => r.textContent.startsWith(words)).querySelector('.go').click(); await page.settled(); assert.deepEqual(page.went, { screen: 'settings', tab }, words); assert.ok(page.big, words); await page.back(); assert.deepEqual(page.went, { screen: 'settings' });
  }
});

test('nothing is deleted by one press', { skip }, async () => { // last, because of this player nothing is left afterwards
  const page = await open('settings?tab=saved', { game: 'playing' }); const gone = () => page.calls('forget').length + page.calls('gameForget').length; let before = 0;
  for (const [kind, press, no, yes] of ROWS) {
    await page.press(press); assert.equal(gone(), before, kind); assert.ok(page.presses.includes(yes), `${kind}: ${page.presses.join(' | ')}`); await page.press(no); assert.equal(gone(), before, kind); assert.equal(page.focus, press, kind); // its own button is back
    await page.press(press); await page.press(yes); assert.equal(gone(), ++before, kind); if (kind !== 'key') assert.deepEqual(page.calls('forget').at(-1), [kind]);
  }
  assert.deepEqual(ROWS.at(-1)[0], 'notes'); assert.equal(page.said, 'Your notes were deleted.'); assert.match(page.rows('saved').join(' | '), /Your notes .*deleted 24 December Undo/); await page.note.undo(); await page.settled(); assert.equal(page.said, 'Your notes are back.'); assert.ok((await page.api.saved()).find((r) => r.kind === 'notes').count > 0);
});

// --- What fresh eyes found ---
test('the panel in the page names the shops the real panel names', { skip }, async () => {
  const page = await open('settings?tab=panel', { answers: panel() }); const [hit] = await page.api.search('BR-2 Shotgun', { limit: 1, sell: true }); const { example } = page.data; const { total, ...buy } = hit.buy;
  assert.deepEqual(example.buy, buy); assert.deepEqual(example.sell[0].terminalId, hit.sell.terminalId); assert.ok(example.notes.some((n) => /blueprint/.test(n)));
});
test('the link to the keys inside this window opens them, not those of the game', { skip }, async () => {
  const page = await open('settings?tab=keys'); await page.press('The keys inside this window'); assert.deepEqual(page.went, { screen: 'help', tab: 'keys', now: 'helper' });
});
test('a switch that is off says in its own place what is lost by it', { skip }, async () => {
  const line = async (words, more) => { const page = await open('settings', more); return page.root.querySelector('.r-cards').querySelectorAll('[role="switch"]').find((x) => x.textContent.includes(words)).textContent; };
  assert.match(await line('Hover panel', { settings: { hover: false }, answers: panel() }), /The panel comes only when you press Ctrl \+ Alt \+ K\./); assert.match(await line('Hover panel', { settings: { hover: false }, answers: panel({ keys: { scan: false } }) }), /The panel no longer comes by itself\./);
  assert.match(await line('Listen to the game', { answers: { game: () => ({ ...STATES.off, on: false, key: true }) } }), /Money, place and job stay as they were last\./); assert.match(await line('Step over the game', { guided: true }), /Your next step is shown only in this window\./);
  assert.match(await line('Legal only', { settings: { legalOnly: false } }), /Outlaw jobs, banned goods and buyers of stolen cargo are shown and marked\./);
});
test('the card of the game and the line above every page say the same of CrimeStat', { skip }, async () => {
  const page = await open('settings?tab=game', { answers: says('playing') }); const { crime } = page.view.me; assert.doesNotMatch(page.region('cards'), /CrimeStat not known/); if (crime === 0) assert.match(page.region('cards'), /No CrimeStat/);
});
test('Never mind and Esc forget what was typed and what was wrong', { skip }, async () => {
  const page = await open('settings?tab=game', { answers: { ...says('playing'), gameKey: () => { throw new Error("This can't be the passphrase."); } } });
  for (const leave of [() => page.press('Never mind'), async () => { input(page).focus(); await page.key('Escape'); }]) {
    await page.press('Paste a new passphrase'); await page.type('Passphrase', SECRET, { enter: false }); await page.press('Connect'); assert.match(page.text, /This can't be the passphrase/); await page.type('Passphrase', SECRET, { enter: false }); await leave(); assert.equal(input(page), null);
    await page.press('Paste a new passphrase'); assert.doesNotMatch(page.text, /This can't be the passphrase/); assert.equal(input(page).value, ''); await page.press('Never mind');
  }
});
test('what stands behind the settings is about them: no part has the workshop, and the picture shown as the one behind the pages is the one that is there', { skip }, async () => {
  const seen = {}; for (const tab of [null, 'panel', 'game', 'step', 'keys', 'window', 'data', 'saved']) { const page = await begin(['settings', tab ? { tab } : {}], { game: 'playing' }); seen[tab ?? 'first'] = page.module.draw(page.view, page.data).scene; if (tab === 'window') assert.ok(page.el.querySelectorAll('img').some((x) => String(x.getAttribute('src') ?? x.src).includes(seen.window))); }
  assert.deepEqual(seen, { first: 'space', panel: 'cockpit', game: 'relay', step: 'cockpit', keys: 'cockpit', window: 'platforms', data: 'relay', saved: 'space' });
});
