'use strict';
// The window around the pages: the menu, the line about the player with its small windows, the lamp, the one line of news, short notes, keys, and how a page stays where it is while the game speaks every second.
// First what is only words and rules. The last test starts this file once more in Electron: there the real index.html runs in a hidden window, over a small made-up world and with a game that says what a scene wants. Nothing is ever connected to.
if (process.versions.electron) return inWindow(process.argv.slice(2).find((a) => a.startsWith('--only='))?.slice(7));
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const { pathToFileURL } = require('node:url');
const { open, skip } = require('./page.cjs'); const { PLACES } = require('./addresses.cjs'); const states = require('./gamestates.cjs');
const UI = path.join(__dirname, '../src/ui'); const ui = (name) => import(pathToFileURL(path.join(UI, name)).href);
const MIN = 60000; const HOUR = 60 * MIN; const DAY = 24 * HOUR;

// --- The way back ---
test('the way back leads to the page as one left it, or to where one came from with its name', async () => {
  const fresh = async (n, at) => { const nav = await import(`${pathToFileURL(path.join(UI, 'frame/nav.mjs')).href}?${n}`); const it = { nav, up: () => { const { words, go } = it.at.seat.up; return [words, typeof go === 'function' ? 'as left' : go]; }, press() { const { go } = it.at.seat.up; if (typeof go === 'function') go(); else if (go) nav.go(go); else nav.back(); return it.where(); }, where: () => [it.at.screen, it.at.params] }; nav.start((stop) => { it.at = stop; stop.name = stop.seat.lit ?? stop.screen; }, () => 0, at); return it; };
  const w = await fresh('ways', ['home', {}]); const { nav, up } = w; const [SHIPS, PLACES_] = [['ships', { work: 'hauling' }], ['places', { tab: 'map', services: 'clinic', system: 'Pyro' }]];
  nav.go(['ships', { id: 'vulture' }]); assert.deepEqual(up(), ['Ships', ['ships', {}]], 'nobody came from the list'); assert.deepEqual(w.press(), ['ships', {}]);
  nav.stay({ work: 'hauling' }); w.at.memory.set('open', 3); nav.go(['ships', { id: 'caterpillar' }]); nav.go(['ships', { id: 'c2' }]); assert.deepEqual(up(), ['Ships', 'as left']); assert.deepEqual(w.press(), SHIPS); assert.equal(w.at.memory.get('open'), 3);
  nav.forward(); nav.forward(); assert.ok(!nav.canForward()); assert.deepEqual(w.where(), ['ships', { id: 'c2' }]); assert.deepEqual(up(), ['Ships', 'as left']); nav.stay({ part: 'guns' }); assert.deepEqual(w.press(), SHIPS, 'also when something was opened there');
  nav.go(['sell', { tab: 'worth', id: 'a' }]); nav.go(['sell', { tab: 'worth', id: 'b', places: 1 }]); assert.deepEqual(up(), ['The answer', ['sell', { tab: 'worth', id: 'b' }]], 'the answer about another thing is not the one it hangs from');
  nav.go(['blueprints', {}]); nav.go(['blueprints', { show: 'open' }]); nav.go(['blueprints', { show: 'default' }]); assert.deepEqual([up(), w.press()], [['Blueprints', 'as left'], ['blueprints', {}]], 'a list leads to the page before all lists');
  nav.go(PLACES_); nav.go(['places', { tab: 'place', id: 'x' }]); assert.deepEqual(up(), ['Map', null]); assert.deepEqual(w.press(), PLACES_);
  assert.deepEqual((await fresh('place', ['places', { tab: 'place', id: 'x' }])).up(), ['Places', ['places', {}]], 'and without one before it to the first page there'); assert.deepEqual((await fresh('way', ['way', { place: 'x' }])).up(), ['Back', null]);
  const h = await fresh('home', ['home', {}]); h.at.name = 'What do I do now?'; h.nav.go(['way', { place: 'x' }]); assert.deepEqual([h.up(), h.at.seat.area], [['Home', null], 'home']); h.nav.go(['jobs', {}]); h.nav.go(['way', { place: 'x' }]); assert.equal(h.at.seat.area, 'jobs', 'the entry it was opened from stays lit'); h.nav.go(['news', {}]); h.nav.go(['way', { place: 'x' }]); assert.equal(h.at.seat.area, 'sell');
});

// --- The lamp ---
const PANEL = { running: { on: true, state: 'watching', message: '', keys: {} }, stopped: { on: true, state: 'stopped', message: 'The reader closed.', keys: {} }, off: { on: false, state: 'off', message: '', keys: {} } };
test('the lamp says one thing, the most important', async () => {
  require('./dom.cjs').install({ form: 'tall' }); const { lampOf, wayOn } = await ui('frame/lamp.mjs'); const said = {}; const ways = {};
  for (const [name, game] of Object.entries(states())) for (const [how, hover] of Object.entries(PANEL)) { const is = lampOf({ game, hover }); (said[name] ??= []).push(is.words); (ways[name] ??= []).push(wayOn({ game, hover })?.words ?? null); assert.match(is.short, /^(Not c|C)onnected$/); assert.ok(is.words.length < 34, is.words); assert.equal(is.tone === 'care', !!is.sign, 'what the player has to do has a sign, not only a color'); }
  const [lit, quiet, stopped, noPanel] = [' to the game', 'Not connected to the game', 'Hover panel stopped', 'Not connected, hover panel off'];
  assert.deepEqual(said, {
    off: [quiet, stopped, noPanel], key: Array(3).fill('Game needs you'), calling: ['Looking for the game', stopped, noPanel], away: ['Game not answering', stopped, 'Game not answering'], asleep: ['Game not answering', stopped, 'Game not answering'], wrong: Array(3).fill('Game needs you'), unset: Array(3).fill('Game needs you'), odd: ['Answer not understood', stopped, 'Answer not understood'],
    menu: ['Connected, main menu', stopped, 'Connected, hover panel off'], loading: ['Connected, loading', stopped, 'Connected, hover panel off'], other: ['Connected, not in the universe', stopped, 'Connected, hover panel off'], soon: ['Connected, almost there', stopped, 'Connected, hover panel off'], playing: [`Connected${lit}`, stopped, 'Connected, hover panel off'], rough: [`Connected${lit}`, stopped, 'Connected, hover panel off'],
  });
  assert.deepEqual(ways, { off: ['Connect to the game', 'Start it again', 'Connect to the game'], key: Array(3).fill('Paste the passphrase'), calling: [null, 'Start it again', null], away: ['Try again', 'Start it again', 'Try again'], asleep: ['Try again', 'Start it again', 'Try again'], wrong: Array(3).fill('Paste the passphrase'), unset: Array(3).fill('Paste the passphrase'), odd: ['Try again', 'Start it again', 'Try again'], ...Object.fromEntries(['menu', 'loading', 'other', 'soon', 'playing', 'rough'].map((k) => [k, [null, 'Start it again', null]])) });
  assert.equal(lampOf({}).words, quiet); assert.equal(wayOn({}).does, 'connect');
});

// --- The one line of news ---
const NOW = 1798099373644; const list = (name, host, more = {}) => ({ name, host, label: name, savedAt: NOW - 3 * DAY, error: null, loading: false, offline: false, ...more });
const HERE = [['uexCommodityPrices', 'uex'], ['uexItemPrices', 'uex'], ['uexTerminals', 'uex'], ['wikiMissions', 'wiki'], ['wikiBlueprints', 'wiki'], ['wikiFactions', 'wiki'], ['wikiPlaces', 'wiki'], ['cstoneIndex', 'cstone'], ['gameMap', 'github']];
const all = (more = {}) => HERE.map(([name, host]) => list(name, host, more[host] ?? more[name]));
test('only one line of news at a time, and none when all is well', async () => {
  const { noteOf } = await ui('frame/lists.mjs'); (await ui('parts/say.mjs')).setNow(NOW); const at = { area: 'sell', page: 'sell-item' }; const down = { error: 'It does not answer.' }; const never = { savedAt: null };
  const says = (what) => { const n = noteOf({ sources: all(), at, ...what }); return n && [n.words, n.button ?? null]; };
  assert.equal(says({}), null); const stuck = { kind: 'notes', stuck: 'The disk is full.' };
  const rows = [
    [{ stuck }, ["Your notes can't be saved. The disk is full. What you change now is lost when the helper closes.", 'save']],
    [{ trouble: 'Your notes were damaged. The copy of yesterday is open.' }, ['Your notes were damaged. The copy of yesterday is open.', 'read']],
    [{ hasData: false, sources: all().map((s) => ({ ...s, ...never, loading: true })), getting: { label: 'UEX cargo prices', done: 3, of: 34 } }, ['Getting cargo prices. The first time takes about half a minute.', null]],
    [{ offline: true, sources: all({ uex: down, wiki: down, cstone: down, github: down }) }, ['No internet. You see what was saved 3 days ago.', 'try']],
    [{ sources: all({ uex: down }) }, ['Price site down, prices from 3 days ago', 'try']],
    [{ sources: all({ wikiMissions: never }) }, ['Not loaded: jobs. The helper tries again every half hour.', 'try']],
  ];
  for (const [what, want] of rows) assert.deepEqual(says(what), want);
  for (let i = rows.length; i--;) assert.deepEqual(says(Object.assign({}, ...rows.slice(i).reverse().map(([what]) => what))), rows[i][1], `the ${i + 1}. of them goes before all that follow`);
  for (const [what] of rows) assert.equal(noteOf({ sources: all(), ...what, at: { area: 'settings', page: 'settings-data' } }), null, 'Settings says it with its large line');
  // without internet no single site is to blame, and a site is named only where its part is missed
  assert.doesNotMatch(says({ offline: true, sources: all({ uex: down }) })[0], /site/); assert.equal(says({ sources: all({ github: down }) }), null); assert.match(noteOf({ sources: all({ uex: down }), at }).line, /^The price site isn't answering\. You see its prices from 3 days ago; the helper tries again every half hour\.$/);
  assert.equal(says({ sources: all({ uex: down, cstone: down }) })[0], 'Price site and shop site down, data from 3 days ago'); assert.equal(noteOf({ sources: all({ uex: down }), at: { area: 'help', page: 'help' } }), null);
  assert.equal(noteOf({ hasData: false, sources: all().map((s) => ({ ...s, ...never })), at: { area: 'home', page: 'home' } }), null, 'Home says it large'); assert.equal(noteOf({}), null);
});

// --- What the frame knows of the player ---
test('what the game tells goes before what was typed, and what nobody knows stays unknown', async () => {
  const { known, line, source } = await ui('frame/known.mjs'); (await ui('parts/say.mjs')).setNow(NOW); const all_ = states(NOW); const settings = { shipId: 'gladius', scu: 46, budget: 50000, at: { place: 'Lorville, Hurston', name: 'Lorville', system: 'Stanton', by: 'you', seen: NOW } }; const you = { money: 100, crime: 1, ship: { id: 'gladius', name: 'Gladius' }, told: {} };
  assert.deepEqual(known({ settings: { scu: 46, budget: 50000, shipId: '', at: null } }), { ship: null, money: null, place: null, crime: null, live: false }); // the settings of somebody who told nothing say 46 SCU and 50,000 aUEC too
  assert.deepEqual(known({ you, settings, hold: 0 }), { ship: { id: 'gladius', name: 'Gladius', scu: 0, hold: 0 }, money: 100, place: { place: 'Lorville, Hurston', short: 'Lorville', system: 'Stanton' }, crime: 1, live: false });
  const playing = known({ game: all_.playing, you, settings, hold: 0 }); assert.deepEqual([playing.ship.name, playing.ship.hold, playing.money, playing.place.short, playing.crime, playing.live], ['Cutlass Black', 46, 214500, 'Area 18', 0, true]);
  const rough = line({ game: all_.rough, you: {}, settings: {} }); assert.deepEqual([rough.place.to, rough.place.arrives, rough.money.sum, rough.ship.name, rough.ship.scu, rough.crime], ['Port Tressler', NOW + 2 * MIN, 950, 'Prototype X', null, null]);
  const gone = { game: all_.away, you: { money: 214500, crime: 0, ship: { id: 'c', name: 'Cutlass Black' }, told: { money: NOW - 10 * HOUR, crime: NOW - 10 * HOUR, ship: NOW - 10 * HOUR } }, settings: { shipId: 'c', scu: 30, at: { place: 'Area18, ArcCorp', system: 'Stanton', by: 'game', seen: NOW - 10 * HOUR } }, hold: 46 };
  assert.deepEqual([line(gone).ship.free, line(gone).place.at, source('money', gone).words, source('ship', { you, settings }).words], [30, NOW - 10 * HOUR, 'The game said so 10 h ago.', 'You said so.']); assert.equal(known(gone).place.short, 'Area 18');
  assert.deepEqual(line({ you: {}, settings: {} }, { none: true }).ship, { none: true }); assert.deepEqual([line({ you: {}, settings: { shipId: 'c' } }).ship, known({ you: {}, settings: { shipId: 'c' } }).ship], [{ waits: true }, null], 'who has picked a ship is not asked for it while its name is on the way'); assert.equal(known({ settings: { at: { place: 'Daymar', system: 'Stanton', by: 'you' } }, bodies: new Set(['Daymar']) }).place.near, true);
});

// --- What the game brings while the window is open ---
test('a ship that takes modules asks for its module until somebody says it', async () => {
  const { known, line } = await ui('frame/known.mjs'); const modules = [{ id: 'g', name: 'No module', cargo: 64 }, { id: 'g-cargo', name: 'Cargo module', cargo: 720 }];
  const at = (id, module, now = null) => ({ game: now && { on: true, now }, you: { ship: { id, name: 'Galaxy', modules, module } }, settings: { shipId: id, scu: 64 }, hold: 64 });
  const flown = { ship: { id: 'g', name: 'Galaxy', cargo: 64, pilot: true } };
  for (const now of [null, flown]) {
    assert.deepEqual([known(at('g', null, now)).ship.modules, known(at('g', null, now)).ship.module, line(at('g', null, now)).ship.asks], [modules, null, true]);
    assert.equal(line(at('g', 'g', now)).ship.asks, undefined, 'none is an answer');
  }
  assert.equal(line({ ...at('t', null), you: { ship: { id: 't', name: 'Avenger Titan', modules: null, module: null } } }).ship.asks, undefined);
});
test('a job is news once, and what happened before the helper came up is none', async () => {
  const { watch, accident, ticked, pointed } = await ui('frame/news.mjs'); const { setNow } = await ui('parts/say.mjs'); const playing = states(NOW).playing.now; const say = (more) => ({ now: { ...playing, ...more } }); const job = (id, title = 'Carry it') => ({ job: { ...playing.job, id, title } });
  setNow(NOW); const w = watch(NOW); assert.equal(w(say(job('a'))).job, null, 'it was tracked before'); setNow(NOW + 11000); assert.equal(w(say(job('a'))).job, null); assert.equal(w(say(job('b'))).job.id, 'b'); assert.equal(w(say(job('b'))).job, null, 'its next step is no news'); assert.equal(w(say(job(null, 'Not in the lists'))).job, null, 'it has no page');
  const died = (at) => ({ happened: { what: 'dead', at, path: 'Daymar, Crusader, Stanton', help: 'x' } }); assert.equal(w(say(died(NOW - MIN))).happened, null); assert.equal(w(say(died(NOW + 5))).happened.help, 'x'); assert.equal(w(say(died(NOW + 5))).happened, null); assert.deepEqual(w(null), {}); assert.equal(w(say(job('c'))).job, null, 'the game came back this moment');
  const here = { path: 'Area18, ArcCorp, Stanton', at: 'Area 18, ArcCorp' }; const fell = { what: 'dead', at: NOW, path: here.path }; assert.match(accident(fell, here), /, near Area 18\.$/, 'as it is spelled everywhere'); assert.match(accident(fell, { ...here, path: 'Lorville, Hurston, Stanton', at: 'Lorville, Hurston' }), /, near Area18\.$/); assert.match(accident({ ...fell, near: 'Area 18, ArcCorp' }), /, near Area 18\.$/);
  assert.match(accident({ what: 'dead', at: NOW, path: 'Daymar, Crusader, Stanton' }), /^You died at \d+:\d\d (AM|PM), near Daymar\.$/); assert.match(accident({ what: 'down', at: NOW, path: null }), /^You were knocked out at \d+:\d\d (AM|PM)\.$/);
  const steps = ['Get up', 'Find the train', 'Start up'].map((title, id) => ({ id, title })); assert.deepEqual([1, 2, 3].map((n) => ticked(steps.slice(0, n))), ['"Get up" is done.', '"Find the train" is done, and the step before it.', '"Start up" is done, and the 2 steps before it.']);
  const read = (at, kind, id) => ({ last: { name: 'It' }, seen: [{ at, kind, id, name: 'It' }] }); assert.deepEqual([pointed(null, read(1, 'commodity', 'commodity|it')), pointed(null, read(1, 'mission', 'mission:it')), pointed(null, read(1, 'ship', 'it'))], [['search', { id: 'commodity|it' }], ['jobs', { tab: 'job', id: 'it' }], ['ships', { id: 'it' }]]); assert.equal(pointed(read(1, 'ship', 'it'), read(1, 'ship', 'it')), null); assert.equal(pointed(null, { ...read(1, 'ship', 'it'), last: { name: 'Something it could not read' } }), null);
});

// --- Keys ---
test('each key of the window does what the page Keys says of it, and no letter that is typed does anything', async () => {
  const { meant, writes } = await ui('frame/keys.mjs'); const { AREAS } = await ui('frame/doors.mjs'); const key = (text, typing = false) => { const names = text.split(' '); const k = names.pop(); return meant({ key: k, ctrlKey: names.includes('Ctrl'), altKey: names.includes('Alt'), shiftKey: names.includes('Shift') }, typing); };
  AREAS.forEach((a, i) => assert.deepEqual(key(`Ctrl ${i + 1}`), { does: 'area', with: a.id })); assert.equal(AREAS.length, 9);
  const same = { 'Ctrl f': 'search', 'Ctrl F': 'search', '/': 'search', 'Ctrl ,': 'settings', 'Alt ArrowLeft': 'back', 'Alt ArrowRight': 'forward', F1: 'help', Escape: 'shut' }; for (const [text, does] of Object.entries(same)) assert.equal(key(text).does, does, text);
  for (const [text, by] of [['Ctrl +', 1], ['Ctrl =', 1], ['Ctrl Shift +', 1], ['Ctrl -', -1], ['Ctrl 0', 0]]) assert.deepEqual(key(text), { does: 'letters', with: by }, text);
  for (const text of ['/', 'a', '1', 'Shift F', 'Enter', 'Alt 1', 'Ctrl Alt ArrowLeft', 'Ctrl c', 'Ctrl v', 'Ctrl a', 'Ctrl z']) assert.equal(key(text, true), null, text); assert.equal(key('Escape', true).does, 'shut'); assert.equal(key('Ctrl f', true).does, 'search');
  for (const text of ['a', 'Z', '\u00e9', '7']) assert.equal(key(text).does, 'write', text); for (const text of ['Enter', 'Tab', 'ArrowDown', '.', 'Alt a', 'Ctrl a', 'Ctrl Alt q']) assert.equal(key(text), null, text); // where a letter goes that is typed outside of any field is a matter of the page
  const el = (tagName, type) => ({ tagName, type }); assert.deepEqual([el('INPUT', 'text'), el('TEXTAREA'), el('SELECT'), el('INPUT', 'checkbox'), el('BUTTON'), null].map(writes), [true, true, true, false, false, false]);
});

// --- Addresses ---
test('every address that is written anywhere in the window leads to a page that is there', async () => {
  const { AREAS, VIEWS, renew, seat } = await ui('frame/doors.mjs'); const seen = new Set(); const wrong = [];
  for (const dir of ['pages', 'parts', 'frame']) for (const file of fs.readdirSync(path.join(UI, dir)).filter((f) => f.endsWith('.mjs') && f !== 'doors.mjs')) {
    const text = fs.readFileSync(path.join(UI, dir, file), 'utf8').replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '');
    for (const [whole, screen, inside] of text.matchAll(/\[\s*'([a-z]+)',\s*\{([^{}[\]]*)/g)) { const params = Object.fromEntries([...inside.matchAll(/(\w+)(?::\s*(?:'([^']*)'|[^,}]+))?/g)].map(([, k, v]) => [k, v ?? 'x'])); const [to, rest] = renew(screen, params); seen.add(to); if (!VIEWS.some((v) => v.screen === to)) { wrong.push(`${dir}/${file}: ${whole}}`); continue; }
      const { page } = seat(to, rest); if (to !== 'home' && page === 'home' && rest.tab !== 'x') wrong.push(`${dir}/${file}: ${whole}} opens Home`); const tabs = [...VIEWS.filter((v) => v.screen === to).flatMap((v) => v.tab ?? []), ...AREAS.flatMap((a) => a.tabs).filter(([, [s]]) => s === to).map(([, [, p]]) => p.tab)].filter(Boolean); if (rest.tab && rest.tab !== 'x' && tabs.length && !tabs.includes(rest.tab)) wrong.push(`${dir}/${file}: there is no tab ${rest.tab} in ${whole}}`); }
  }
  assert.deepEqual(wrong, []); assert.ok(seen.size > 12, [...seen].join());
  for (const { address, page } of PLACES) assert.equal(seat(...renew(...address)).page, page, JSON.stringify(address)); assert.deepEqual([...new Set(VIEWS.map((v) => v.page))].filter((p) => !PLACES.some((x) => x.page === p)), [], 'a page that no check of all pages looks at');
});
test('one spelling per place: "Area18" stands on no page while the game says it', { skip }, async () => {
  for (const { address, name } of PLACES) { const page = await open(address, { game: 'playing' }); assert.doesNotMatch(page.ear, /Area18/, name); }
});

// --- The real window ---
function electronFile() { try { const file = require('electron'); return fs.existsSync(file) ? file : null; } catch { return null; } }
test('in the window', { timeout: 200000 }, async (t) => {
  const file = electronFile(); if (!file) return t.skip('Electron is not installed'); const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; // some editors set it, and then Electron is only Node
  const out = await new Promise((done) => { const child = require('node:child_process').spawn(file, [__filename, ...(process.env.SCENE ? [`--only=${process.env.SCENE}`] : [])], { env, windowsHide: true, timeout: 190000 }); let text = ''; child.stdout.on('data', (d) => { text += d; }); child.on('error', () => done('')); child.on('close', () => done(text)); });
  if (!out.trim()) return t.skip('Electron could not start here');
  for (const { name, wrong, ms } of [...out.matchAll(/^SCENE (.*)$/gm)].map((m) => JSON.parse(m[1]))) { if (process.env.SCENE) console.log(`${ms} ms ${name}`); await t.test(name, () => assert.equal(wrong, null, wrong)); }
  assert.match(out, /^THROUGH$/m, out);
});

/** What this file is in Electron: the scenes, and the program that runs them and says how each went. */
async function inWindow(only) {
  const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const { app, BrowserWindow, ipcMain } = require('electron'); const { make } = require('./world.cjs'); const { connect, lock, UI } = require('../src/bridge'); const all = require('./gamestates.cjs')(); const say = (text) => fs.writeSync(1, `${text}\n`);
  for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, (err) => { say(`THE CHECK ITSELF FAILED: ${err?.stack ?? err}`); app.exit(1); }); // else Electron shows a box on the screen and waits for a click
  const MIN = 60000; const JOB = all.playing.now.job; const HERE = path.join(UI, 'index.html'); const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  app.setPath('userData', path.join(require('./temp.cjs')(), 'electron')); app.disableHardwareAcceleration(); app.on('window-all-closed', () => {});
  // What the scenes ask of the window.
  const PAGE = 'document.querySelector(".under > main")'; const DRAWN = `!!${PAGE}?.querySelector('h1') && !/^One moment/.test(${PAGE}.querySelector('h1').textContent)`; const BIG = `${PAGE}.querySelector('h1').innerText.replace(/\\s+/g, ' ').trim()`; const WHERE = '[nav.here().screen, ...Object.values(nav.here().params)].join(" ")';
  const LAMP = 'document.querySelector(".lamp").getAttribute("aria-label")'; const TOASTS = '[...document.querySelectorAll(".toasts .toast > span")].map((x) => x.innerText)'; const LINE = 'document.querySelector(".me").innerText.replace(/\\s+/g, " ").replaceAll(" ,", ",").trim()'; const NOTE = 'document.querySelector(".notice")?.innerText.replace(/\\s+/g, " ").trim() ?? null';
  const SMALL = 'document.querySelector(".pop:popover-open")'; const IN = `${SMALL}?.innerText.replace(/\\s+/g, ' ').trim() ?? null`; const FOCUS = '(document.activeElement.dataset.key ?? document.activeElement.localName)'; const LIT = '[...document.querySelectorAll("[aria-current=page]")].filter((x) => x.closest(".topbar")).map((x) => x.dataset.key)';
  const field = (words) => `[...document.querySelectorAll('input')].find((x) => x.checkVisibility() && (x.getAttribute('aria-label') ?? x.closest('label')?.innerText ?? '').startsWith(${JSON.stringify(words)}))`;
  const AREAS = ['home', 'activities', 'sell', 'jobs', 'mine', 'ships', 'progress', 'places', 'help'];

  /** Every scene starts with a world of its own and a freshly loaded window. `at` is that window and the game it listens to. */
  const scenes = {
    async 'every entry of the menu opens a page, and the open one is marked for screen readers too'(at) {
      await at.open(); const heads = []; assert.equal(await at.ask('document.querySelectorAll("nav .entry").length'), 9);
      for (const id of [...AREAS, 'settings']) { await at.leads(() => at.press(`area ${id}`), `nav.here().seat.area === '${id}'`); assert.deepEqual(await at.ask(LIT), [`area ${id}`]); heads.push(await at.ask(BIG)); assert.match(win.getTitle(), /^Hauler\'s Handbook: ./); assert.ok(await at.ask(`document.activeElement === ${PAGE}.querySelector('h1') || ${PAGE}.contains(document.activeElement)`), `${id}: the keyboard goes on in the page`); }
      assert.equal(new Set(heads).size, 10, heads.join(' | ')); for (const [i, id] of [...AREAS.entries()].reverse()) { await at.leads(() => at.key(String(i + 1), 'control'), `nav.here().seat.area === '${id}'`); assert.equal(await at.ask(BIG), heads[i], `Ctrl ${i + 1}`); } await at.leads(() => at.key(',', 'control'), `nav.here().seat.area === 'settings'`); assert.deepEqual(await at.ask(LIT), ['area settings']);
      await at.go(['news', {}]); assert.deepEqual(await at.ask(LIT), [], 'a page of no entry marks none');
    },
    async 'an entry opens where it was left, pressed once more its first page; back and forward know how far one had scrolled'(at) {
      win.setContentSize(1000, 620); await at.open(); await at.go(['mine', { tab: 'gear' }]); await at.leads(() => at.press('area home'), `nav.here().seat.area === 'home'`); await at.leads(() => at.press('area mine'), `(${WHERE}) === 'mine gear'`); await at.leads(() => at.press('area mine'), `nav.here().seat.page === 'mine-start'`);
      await at.go(['help', { tab: 'keys' }]); await at.ask('document.querySelector(".under").scrollTop = 180; null'); const far = await at.ask('document.querySelector(".under").scrollTop'); assert.ok(far > 40, 'the window is too large for this scene'); await at.go(['help', {}]); assert.equal(await at.ask('document.querySelector(".under").scrollTop'), 0);
      await at.leads(() => at.key('Left', 'alt'), `(${WHERE}) === 'help keys'`); assert.equal(await at.ask('document.querySelector(".under").scrollTop'), far); await at.leads(() => at.key('Right', 'alt'), `(${WHERE}) === 'help'`);
      for (const [button, to] of [[3, 'help keys'], [4, 'help']]) await at.leads(() => at.ask(`document.body.dispatchEvent(new MouseEvent('mouseup', { button: ${button}, bubbles: true, cancelable: true })); null`), `(${WHERE}) === '${to}'`); assert.equal(await at.ask(`document.querySelector('[data-key="turn forward"]').getAttribute('aria-disabled')`), 'true');
    },
    async 'on the way back the keyboard stands on what one had opened, and arrows go through a row of pages without leaving it'(at) {
      await at.open({ go: ['places', {}] }); await at.front(); const row = `[...${PAGE}.querySelectorAll('a[href]')].filter((x) => x.checkVisibility() && !x.closest('.tabs')).at(-1)`; const key = await at.ask(`(() => { const x = ${row}; x.focus(); return x.dataset.key ?? x.textContent; })()`); const same = `(document.activeElement.dataset.key ?? document.activeElement.textContent) === ${JSON.stringify(key)}`; const from = await at.ask(WHERE);
      at.key('Return'); await at.until(`(${WHERE}) !== ${JSON.stringify(from)} && ${DRAWN}`); await at.until(`document.activeElement.matches('h1')`); await at.leads(() => at.key('Left', 'alt'), `(${WHERE}) === ${JSON.stringify(from)}`); await at.until(same);
      await at.go(['sell', { tab: 'worth' }]); await at.ask(`document.querySelector('.page > .tabs [aria-selected=true]').focus(); null`); const been = [];
      for (let i = 0; i < 3; i++) { const was = await at.ask(WHERE); await at.leads(() => at.key('Right'), `(${WHERE}) !== ${JSON.stringify(was)}`); await at.until(`document.activeElement.matches('.page > .tabs [aria-selected=true]')`); been.push(await at.ask(WHERE)); } assert.equal(new Set(been).size, 3, been.join(' | '));
      const was = await at.ask(WHERE); await at.leads(() => at.ask(`document.querySelector('.page > .tabs [aria-selected=false]').click(); null`), `(${WHERE}) !== ${JSON.stringify(was)}`); assert.ok(await at.ask(`document.activeElement.matches('h1')`), 'a press on a tab goes to the page itself');
    },
    async 'what was typed a moment before the window is shut is handed over first'(at) {
      await at.open(); await at.front(); await at.go(['help', {}]); await at.press('me money'); await at.type('4321'); const told = await at.ask('document.activeElement.value'); assert.equal(told, '4321', 'the field was ready');
      at.answers.closing = () => { at.shut = at.api.you().money; }; at.tell('closing', null); for (let i = 0; i < 100 && at.shut === undefined; i++) await wait(10); assert.equal(at.shut, 4321);
    },
    async 'a page whose large line stands at the right is read from there'(at) {
      await at.open(); assert.deepEqual(await at.ask(`(async () => { const { drawn, change } = await import('./frame/page.mjs'); const { h } = await import('./parts/base.mjs'); const { el } = drawn({ title: 'Right', draw: () => ({ first: 'right', left: [() => h('h2', 'Left')], cards: [() => h('h1', 'Large')] }) }, {}, null, { memory: new Map(), again() {} }); change(document.querySelector('.under'), el, { fresh: true }); const [a, b] = ['h1', 'h2'].map((x) => el.querySelector(x).getBoundingClientRect()); return [[...el.querySelectorAll('h1, h2')].map((x) => x.localName), b.left < a.left, Math.abs(a.top - b.top) < 100]; })()`), [['h1', 'h2'], true, true]);
    },
    async 'the numbers behind the tabs stand still from tab to tab, also on a page that has none of its own'(at) {
      const row = `document.querySelector('.page > .tabs [role="tablist"]').textContent`; await at.open({ go: ['jobs', { tab: 'can' }] }); const was = await at.ask(row); assert.match(was, /^Open to you\s*\d+One step away\s*\d+/); await at.go(['jobs', { tab: 'ways' }]); assert.equal(await at.ask(row), was);
    },
    async 'the window works without a mouse'(at) {
      await at.open({ game: 'playing', go: ['sell', { tab: 'have' }] }); await at.front(); await at.ask('document.activeElement.blur(); getSelection().removeAllRanges(); document.body.tabIndex = -1; document.body.focus(); null'); const way = [];
      for (let i = 0; i < 40 && way.at(-1) !== 'page'; i++) { at.key('Tab'); await wait(25); const now = await at.ask(`(() => { const x = document.activeElement; const seat = ['.topbar', '.turns', '.search', '.me', '.guide', '.notice'].find((css) => x.closest(css)); return seat ? (x.closest('.topbar') || x.closest('.guide') ? x.dataset.key : seat) : x.closest('.under > main') ? 'page' : 'nowhere'; })()`); if (now !== way.at(-1)) way.push(now); }
      assert.deepEqual(way, ['area sell', 'lamp', 'area settings', 'turn minimize', 'turn full screen', 'turn close', '.turns', '.search', '.me', 'guide', 'guide switch', 'page']); // as it stands on the screen: the bar, then the row under it. The three buttons are ours only where Windows does not draw its own
      for (const [key, words] of [['lamp', 'What touches the game'], ['me place', 'Area 18'], ['me money', '214,500 aUEC'], ['me ship', 'Cutlass Black'], ['me crime', 'No CrimeStat']]) { await at.ask(`document.querySelector('[data-key="${key}"]').focus(); null`); at.key('Return'); await at.until(`(${IN})?.startsWith(${JSON.stringify(words)})`); assert.ok(await at.ask(`${SMALL}.contains(document.activeElement)`), `${key}: the keyboard goes into the small window`); at.key('Escape'); await at.until(`!${SMALL}`); assert.equal(await at.ask(FOCUS), key, 'and comes back to where it was'); }
    },

    async 'the line about the player shows what the game says, and what it said last once the game is gone'(at) {
      await at.open(); assert.equal(await at.ask(LINE), 'Where are you? Your money? Pick your ship CrimeStat not known');
      await at.game('playing'); assert.equal(await at.ask(LINE), 'Area 18 214,500 aUEC Cutlass Black, 46 SCU No CrimeStat');
      await at.game('playing', { crime: 2, ship: { id: null, name: 'Gladius', cargo: 0, pilot: true } }); assert.equal(await at.ask(LINE), 'Area 18 214,500 aUEC Gladius, no cargo space CrimeStat 2');
      await at.game('rough', { trip: { ...all.rough.now.trip, arrives: Date.now() + 2 * MIN + 30000 } }); assert.equal(await at.ask(LINE), 'To Port Tressler, 2 min 950 aUEC Prototype X, cargo space not known CrimeStat not known');
      const seen = Date.now() - 600 * MIN - 5000; at.you = { money: 214500, crime: 0, told: { money: seen, crime: seen } }; at.over.at = { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'game', seen }; at.tell('settings', at.settings()); at.tell('book', null); await at.game('away'); await at.until(`(${LINE}).startsWith('Area 18')`);
      assert.equal(await at.ask(LINE), 'Area 18 214,500 aUEC Pick your ship No CrimeStat from 10 h ago'); at.you.told.money = Date.now() - 65 * MIN; at.tell('book', null); await at.until(`(${LINE}).includes('1 h ago')`); assert.equal(await at.ask(LINE), 'Area 18, 10 h ago 214,500 aUEC, 1 h ago Pick your ship No CrimeStat, 10 h ago');
      at.you = { money: 950, crime: 1, told: {} }; at.over.at.by = 'you'; at.tell('settings', at.settings()); at.tell('book', null); await at.game('off'); await at.until(`(${LINE}).includes('950')`); assert.equal(await at.ask(LINE), 'Area 18 950 aUEC Pick your ship CrimeStat 1', 'what was typed has no age');
      at.over.shipId = 'its name is not here yet'; at.tell('settings', at.settings()); await at.until(`(${LINE}) === 'Area 18 950 aUEC CrimeStat 1'`);
    },
    async 'a fact is told in its small window, and every page counts with it at once'(at) {
      await at.open({ go: ['sell', { tab: 'runs' }] }); const asks = await at.ask(BIG); await at.press('me ship'); assert.match(await at.ask(IN), /None yet/); await at.type('glad'); await at.until(`document.querySelector('[role=option]')`); at.key('Return'); await at.until(`(${LINE}).includes('Gladius') && !${SMALL}`); assert.deepEqual(at.said, [['coachSet', { shipId: 'b6b59889' }]]); assert.equal(await at.ask(FOCUS), 'me ship');
      await at.until(`(${BIG}) !== ${JSON.stringify(asks)}`); await at.press('me money'); await at.type('214500'); await wait(460); /* two Enters closer than a hand are taken for one, and no key was pressed in between here */ at.key('Return'); await at.until(`(${LINE}).includes('214,500') && !${SMALL}`); assert.equal(at.api.you().money, 214500);
      await at.press('me crime'); await at.ask(`[...${SMALL}.querySelectorAll('[role=radio]')].find((x) => x.innerText.trim() === '2').click(); null`); await at.until(`(${LINE}).includes('CrimeStat 2')`); assert.equal(at.api.you().crime, 2);
      await at.until(`!${SMALL}`); await at.press('me crime'); await at.until(`(${IN})?.startsWith('You are wanted: CrimeStat 2')`); at.key('Escape'); await at.until(`!${SMALL}`); await at.press('me place'); await at.type('area'); await at.until(`document.querySelector('[role=option]')`); at.key('Return'); await at.until(`(${LINE}).startsWith('Area 18') && !${SMALL}`); assert.equal(at.api.settings().at.by, 'you');
      await at.go(['progress', { tab: 'you' }]); assert.match(await at.ask(`${PAGE}.innerText`), /Gladius/); await at.press('me money'); await at.ask(`${field('You have now')}.select(); null`); await at.type('5'); await at.type('00'); at.key('Escape'); await at.until(`!${SMALL}`); await at.until(`(${LINE}).includes('500 aUEC') && !(${LINE}).includes('214,500')`); assert.deepEqual(at.said.filter(([name]) => name === 'coachMoney').map(([, n]) => n), [214500, 500], 'and no half number in between');
    },
    async 'the list of ships begins with those one can start with, and never with one that needs another ship'(at) {
      const row = (id, what) => ({ id, name: id, what, cargo: 1 }); await at.open(); await at.front(); at.answers.ships = () => ({ rows: [row('Aurora', 'Starter'), row('Gladius', 'Light fighter'), row('ROC', 'Light mining'), row('Titan', 'Light freight')] }); at.answers.coachShips = () => ({ first: 'Titan', rows: ['ROC', 'Aurora', 'Titan', 'Gladius'].map((id) => ({ id })) });
      await at.press('me ship'); at.key('Down'); await at.until(`!!document.querySelector('.found:popover-open [role=option]')`); assert.deepEqual(await at.ask(`[...document.querySelectorAll('.found:popover-open [role=group]')].map((g) => [g.getAttribute('aria-label'), ...[...g.querySelectorAll('[role=option] > span')].map((x) => x.firstChild.data)])`), [['Often a first ship', 'Titan', 'Aurora'], ['All ships', 'Aurora', 'Gladius', 'ROC', 'Titan']]);
    },
    async 'nobody can type over what the game tells, but they can stop listening'(at) {
      await at.open({ game: 'playing' });
      for (const [key, words] of [['me money', 'You have now'], ['me crime', null]]) { await at.press(key); const has = words ? `!!${field(words)}` : `!!${SMALL}.querySelector('[role=radio]')`; assert.equal(await at.ask(has), false, key); assert.match(await at.ask(IN), /The game says so, now\. This is wrong/); await at.click('This is wrong', SMALL); await at.until(`(${IN}).includes('Stop listening')`); assert.ok(await at.ask(`${SMALL}.contains(document.activeElement)`)); at.key('Escape'); await at.until(`!${SMALL}`); }
      await at.press('me money'); await at.click('This is wrong', SMALL); await at.until(`(${IN}).includes('Stop listening')`); at.you = { money: 214500, told: { money: Date.now() } }; await at.click('Stop listening', SMALL); await at.until(`!!${field('You have now')}`); assert.deepEqual(at.said, [['setSettings', { game: false }]]); assert.equal(await at.ask(LAMP), 'Not connected to the game');
    },
    async 'the lamp opens what touches the game, and its three switches work at once'(at) {
      await at.open(); assert.equal(await at.ask(LAMP), 'Not connected to the game'); for (const [name, words] of [['playing', 'Connected to the game'], ['menu', 'Connected, main menu'], ['wrong', 'Game needs you'], ['away', 'Game not answering']]) { await at.game(name); assert.equal(await at.ask(LAMP), words); }
      await at.press('lamp'); assert.match(await at.ask(IN), /^What touches the game Listen to the game .* Try again Hover panel .* Step over the game .* It only listens and looks\. It never presses anything for you\. All of it in Settings$/); assert.equal(await at.ask(`${SMALL}.querySelectorAll('[role=switch]').length`), 3); assert.deepEqual(await at.ask(`[...${SMALL}.querySelectorAll('[role=switch]')].map((x) => x.getAttribute('aria-checked'))`), ['true', 'true', 'false']);
      await at.click('Try again', SMALL); await at.until(`(${LAMP}) === 'Looking for the game'`); await at.press('turn strip'); await at.until(`document.querySelector('[data-key="turn strip"]').getAttribute('aria-checked') === 'true'`); assert.equal(await at.ask(FOCUS), 'turn strip', 'the switch keeps the keyboard'); await at.press('turn game'); await at.until(`(${LAMP}) === 'Not connected to the game'`); assert.deepEqual(at.said, [['gameRetry'], ['setSettings', { strip: true }], ['setSettings', { game: false }]]);
      const says = (words) => at.until(`(${IN}).includes(${JSON.stringify(words)})`); await says('Step over the game Shows your next step in a corner of the game. On'); await at.press('turn strip'); await says('Step over the game Your next step is shown only in this window. Off'); await says('Listen to the game The game can tell the helper your money, place and job. Off'); at.turn({ ...all.off, key: true }); await says('Listen to the game Money, place and job stay as they were last. Off'); at.turn(all.off); // what is off says what is lost by it
      at.hover({ on: true, state: 'stopped', message: 'The reader closed.' }); await at.until(`(${LAMP}) === 'Hover panel stopped' && (${IN}).includes('The reader closed.')`); await at.click('Start it again', SMALL); assert.deepEqual(at.said.at(-1), ['restartHover']); at.hover({ on: false, state: 'off', message: '' }); await at.until(`(${LAMP}) === 'Not connected, hover panel off'`);
      await says('Hover panel The panel comes only when you press Ctrl + Alt + K. Off'); at.hover({ keys: { ...at.panel.keys, scan: false } }); await says('Hover panel The panel no longer comes by itself. Pick a key for it in Settings. Off');
      await at.click('All of it in Settings', SMALL); await at.until(`nav.here().screen === 'settings' && !${SMALL}`); await at.game('wrong'); await at.press('lamp'); await at.leads(() => at.click('Paste the passphrase', SMALL), `(${WHERE}) === 'settings game'`);
    },
    async 'the line of news says one thing, helps with one press, and is gone when all is well'(at) {
      await at.open({ go: ['sell', { tab: 'worth', id: 'commodity|agricium' }] }); const good = at.sources().map((s) => ({ ...s, savedAt: s.savedAt ?? Date.now() })); at.rows = good; at.tell('data', { sources: good, offline: false }); await at.until(`(${NOTE}) === null`);
      const old = Date.now() - 3 * 24 * 60 * MIN - 1000; at.rows = good.map((s) => ({ ...s, savedAt: old, error: 'It does not answer.', offline: true })); at.tell('data', { sources: at.rows, offline: true }); await at.until(`(${NOTE})?.startsWith('No internet.')`); assert.equal(await at.ask(NOTE), 'No internet. You see what was saved 3 days ago. Try now'); assert.equal(await at.ask('document.querySelectorAll(".notice").length'), 1); await at.click('Try now', 'document.querySelector(".notice")'); await at.until('true'); assert.deepEqual(at.said, [['refresh']]);
      await at.go(['settings', { tab: 'data' }]); assert.equal(await at.ask(NOTE), null, 'there the large line says it'); await at.go(['home']); at.rows = good; at.tell('data', { sources: good, offline: false }); await at.until(`(${NOTE}) === null`);
      at.stuck = 'The disk is full.'; at.tell('book', null); await at.until(`(${NOTE})?.startsWith("Your notes can't be saved. The disk is full.")`); at.stuck = null; await at.click('Try again', 'document.querySelector(".notice")'); await at.until(`(${NOTE}) === null`);
    },

    async 'the game speaks every second, and no press gets lost'(at) {
      const { trip, low } = all.rough.now; const arrives = Date.now() + 2 * MIN + 30000; await at.open(); await at.game('rough', { trip: { ...trip, arrives } }); await at.ask(`window.were = [${PAGE}, document.querySelector('.lamp'), document.querySelector('.me'), document.querySelector('.guide'), document.querySelector('.search input')]; null`);
      for (const by of [7, 14, 21]) await at.game('rough', { trip: { ...trip, arrives }, low: low.map((x) => ({ ...x, share: x.share - by / 100000 })) }); assert.deepEqual(await at.ask('were.map((x) => x.isConnected)'), [true, true, true, true, true], 'a click at this moment would have been lost');
      await at.game('rough', { trip: { ...trip, arrives: arrives - MIN }, money: 1234 }); await at.until(`(${LINE}).includes('1,234')`); assert.deepEqual(await at.ask('[were[1], were[4]].map((x) => x.isConnected)'), [true, true], 'only what differs is drawn anew');
    },
    async 'between the pressing down of a button and the letting go nothing is drawn anew'(at) {
      await at.open({ go: ['progress', { tab: 'timers' }] }); const hits = (events) => at.ask(`{ const b = ${PAGE}.querySelector('a, button'); for (const type of ${JSON.stringify(events)}) b.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0 })); } null`);
      await at.ask(`window.was = ${PAGE}; null`); await hits(['pointerdown']); await at.api.coachMoney(777); await at.calm(); assert.equal(await at.ask('was.isConnected'), true); await hits(['pointerup']); await at.until(`!was.isConnected && (${LINE}).includes('777')`);
      await at.ask(`window.was = ${PAGE}; null`); await hits(['pointerdown']); await at.api.coachMoney(778); await at.until(`!was.isConnected && (${LINE}).includes('778')`); // who only drags the scroll bar never says so
    },
    async 'a quiet update never moves the page nor takes the cursor'(at) {
      win.setContentSize(1000, 620); await at.open({ go: ['progress', { tab: 'timers' }] }); await at.front(); assert.equal(await at.ask(`document.activeElement === ${PAGE}.querySelector('h1')`), true, 'after a page was opened the keyboard stands on its large line');
      await at.ask(`window.was = ${PAGE}; null`); at.api.coachMoney(777); await at.until(`!was.isConnected && (${LINE}).includes('777')`); assert.equal(await at.ask(`document.activeElement === ${PAGE}.querySelector('h1')`), true, 'and still does when the page was drawn anew');
      await at.go(['sell', { tab: 'have' }]); await at.ask(`window.box = ${PAGE}.querySelector('input'); box.focus(); document.querySelector('.under').scrollTop = 60; null`); await at.type('agr'); const before = await at.ask('[document.querySelector(".under").scrollTop, box.value]');
      at.api.setCrime(3); at.tell('data', { sources: at.sources(), offline: false }); await at.until(`(${LINE}).includes('CrimeStat 3')`); await wait(150); assert.deepEqual(await at.ask('[document.querySelector(".under").scrollTop, box.value]'), before); assert.equal(await at.ask('box.isConnected && document.activeElement === box'), true, 'half a word is still being typed');
      await at.leads(() => at.ask('box.blur(); null'), 'true'); // what waited comes now
      await at.go(['progress', { tab: 'timers' }]); at.key('f', 'control'); await at.until('document.activeElement.matches(".search input")'); await at.ask('window.box = document.activeElement; null');
      for (const [text, sum] of [['', 901], ['agr', 902]]) { if (text) await at.type(text); at.api.coachMoney(sum); await at.until(`(${LINE}).includes('${sum}')`); await at.calm(); assert.deepEqual(await at.ask('[box.isConnected && document.activeElement === box, box.value]'), [true, text], 'the search at the top belongs to whoever is in it'); }
    },
    async 'on the page that asks for a name a letter goes into the search by itself, on any other nowhere'(at) {
      await at.open({ go: ['places', { tab: 'here' }] }); await at.front(); at.key('a'); await wait(80); const field_ = 'document.querySelector(".search input")'; assert.deepEqual(await at.ask(`[${field_}.value, document.activeElement === ${field_}]`), ['', false]);
      await at.go(['sell', { tab: 'worth' }]); for (const letter of 'agr') at.key(letter); await at.until(`${field_}.value === 'agr' && document.activeElement === ${field_}`);
    },
    async 'news that come close together all arrive on the page'(at) {
      const shows = async (sum) => { await at.until(`(${LINE}).includes('${sum} aUEC')`); await at.calm(); assert.match(await at.ask(`${PAGE}.innerText`), new RegExp(`The game says now\\s*${sum}`)); }; await at.open({ go: ['settings', { tab: 'game' }] }); at.over.game = true; at.tell('settings', at.settings()); at.turn(all.playing); at.api.coachMoney(5); await shows('214,500');
      at.turn(all.rough); at.api.setCrime(1); at.turn(all.playing); at.turn({ ...all.playing, now: { ...all.playing.now, money: 4321 } }); await shows('4,321');
    },
    async 'news that come before the page is ready do no harm'(at) {
      let ready; at.boot = new Promise((r) => { ready = r; }); const opening = at.open({ game: 'playing' }); await new Promise((r) => win.webContents.once('did-finish-load', r)); for (const [name, what] of [['settings', at.settings()], ['book', null], ['game', all.playing], ['data', { sources: at.sources(), offline: false }], ['hover', at.panel], ['progress', { label: 'Jobs', done: 1, of: 2 }], ['ticked', [{ id: 'x', title: 'X' }]], ['letters', 1]]) at.tell(name, what); ready(); await opening; await at.until(`(${LINE}).includes('214,500')`); assert.deepEqual(await at.ask(TOASTS), ['"X" is done.'], 'what was ticked off is said once');
    },
    async 'a page that breaks leaves the window standing, and Try again draws it'(at) {
      await at.open(); at.answers.coachWays = () => { throw new Error('Something is odd'); }; at.quiet = /Something is odd/; await at.go(['jobs', { tab: 'ways' }]); assert.equal(await at.ask(BIG), 'This page could not be drawn'); assert.match(await at.ask(`${PAGE}.innerText`), /What went wrong:\s*Something is odd/); assert.deepEqual(await at.ask(LIT), ['area jobs']); delete at.answers.coachWays; await at.click('Try again', PAGE); await at.until(`(${BIG}) !== 'This page could not be drawn' && ${DRAWN}`);
    },
    async 'a page with too many words folds its last parts away, but not one that somebody has unfolded'(at) {
      await at.open(); const folded = (whole) => at.ask(`(async () => { const { drawn, change } = await import('./frame/page.mjs'); const { h } = await import('./parts/base.mjs'); const part = (n) => () => h('p', Array(n).fill('word').join(' ')); const { el } = drawn({ title: 'Words', draw: () => ({ left: [() => h('h1', 'Words')], cards: [part(150), part(150)], foot: [part(20)], whole: ${whole} }) }, {}, null, { memory: new Map(), again() {} }); change(document.querySelector('.under'), el); return [el.querySelectorAll('p[hidden]').length, /Show the rest/.test(el.innerText)]; })()`);
      assert.deepEqual(await folded(true), [0, false]); assert.deepEqual(await folded(false), [2, true]); await at.click('Show the rest', PAGE); assert.equal(await at.ask(`${PAGE}.querySelectorAll('p[hidden]').length`), 0);
    },
    async 'what was picked low on a page brings its new large line into sight, and news never move it'(at) {
      await at.open(); assert.deepEqual(await at.ask(`(async () => { const { drawn, change } = await import('./frame/page.mjs'); const { h } = await import('./parts/base.mjs'); const box = document.querySelector('.under'); const put = (words, picked) => { const { el } = drawn({ title: words, draw: () => ({ left: [() => h('h1', words)], cards: [() => h('div.tall', { style: { height: '3000px' } })] }) }, {}, null, { memory: new Map(), again() {} }); change(box, el, { picked }); }; const seen = () => { const top = box.querySelector('h1').getBoundingClientRect().top; return top >= 0; }; put('One', false); box.scrollTop = 1200; put('Two', false); const news = [box.scrollTop, seen()]; put('Two', true); const same = box.scrollTop; put('Three', true); return [news, same, seen()]; })()`), [[1200, false], 1200, true]);
    },
    async 'while nothing changes the clock of a page draws nothing, and the keyboard stays where it stands'(at) {
      await at.open(); await at.front(); assert.deepEqual(await at.ask(`(async () => { const { alike, change, drawn } = await import('./frame/page.mjs'); const { h, sized } = await import('./parts/base.mjs'); const box = document.querySelector('.under'); let left = '3 min'; const make = () => drawn({ title: 'Clock', every: 30, draw: () => ({ left: [() => h('h1', 'One line')], right: [() => h('p', { id: 'word-' + Math.random().toString().slice(2) }, 'Drawn'), () => sized(h('div', { style: { height: '40px' } }), () => h('b', left))] }) }, {}, null, { memory: new Map(), again() {} }).el; const now = make(); change(box, now, { fresh: true }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const same = alike(now, make()); left = '2 min'; const other = make(); const news = []; box.addEventListener('focusin', () => news.push('in')); box.addEventListener('focusout', () => news.push('out')); const line = document.activeElement; const differs = !alike(now, other); change(box, other); return [same, differs, news, document.activeElement === line, line.localName, other.contains(line), other.querySelectorAll('h1').length]; })()`), [true, true, [], true, 'h1', true, 1]);
    },
    async 'a page that is a few pixels too high for the window gives up air at its foot and gets no bar to scroll'(at) {
      await at.open(); assert.deepEqual(await at.ask(`(async () => { const { drawn, change } = await import('./frame/page.mjs'); const { h } = await import('./parts/base.mjs'); const box = document.querySelector('.under'); const put = async (by) => { const make = (high) => drawn({ title: 'High', draw: () => ({ left: [() => h('h1', 'High')], cards: [() => h('div', { style: { height: high + 'px' } })] }) }, {}, null, { memory: new Map(), again() {} }).el; const el = make(2000); change(box, el, { fresh: true }); const rest = box.scrollHeight - 2000; change(box, make(box.clientHeight - rest + by), { fresh: true }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return box.scrollHeight - box.clientHeight; }; return [await put(0), await put(13), await put(40)]; })()`), [0, 0, 40]);
    },
    async 'another page shuts the small windows of the one before, and the line about the player keeps the keyboard'(at) {
      await at.open({ go: ['jobs', {}] }); await at.front(); const none = '!document.querySelector(":is(.pop, .menu):popover-open")'; await at.press('me money'); await at.until(SMALL); await at.leads(() => at.key('5', 'control'), "nav.here().seat.area === 'mine'"); await at.until(none); await at.press('lamp'); await at.until(SMALL); await at.leads(() => at.ask('nav.back(); null'), "nav.here().seat.area === 'jobs'"); await at.until(none);
      await at.go(['home', {}]); await at.press('me place'); await at.type('area18'); await at.until("document.querySelector('[role=option]')"); at.key('Return'); await at.until(`(${LINE}).startsWith('Area 18') && !${SMALL}`); await wait(300); assert.equal(await at.ask(FOCUS), 'me place', 'also after the first place, which draws Home anew');
      const top = `Math.round(${SMALL}?.getBoundingClientRect().top - document.querySelector('[data-key="me crime"]').getBoundingClientRect().bottom)`; win.setContentSize(900, 620); await wait(200); for (let i = 0; i < 3; i++) { await at.ask('document.querySelector(\'[data-key="me crime"]\').click(); null'); await wait(150); assert.equal(await at.ask(top), 8, 'pressed once more it hangs at the same place'); }
    },
    async 'the keyboard on its way up is never hidden behind the search row, and on that row it does not move the page'(at) {
      win.setContentSize(900, 620); await at.open({ go: ['jobs', {}] }); await at.front(); await at.ask(`(() => { const u = document.querySelector('.under'); const air = document.createElement('p'); air.style.height = '900px'; ${PAGE}.append(air); u.scrollTop = 300; [...${PAGE}.querySelectorAll('button, a')].filter((x) => x.checkVisibility()).at(-1).focus(); return null; })()`); const hid = [];
      for (let i = 0; i < 40; i++) { at.key('Tab', 'shift'); await wait(20); const r = await at.ask(`(() => { const x = document.activeElement; if (!x.closest('.under > main')) return null; const lid = document.querySelector('.reach > div').getBoundingClientRect().bottom - 12; const b = x.getClientRects()[0]; return document.querySelector('.under').scrollTop > 20 && b.top < lid - 1 ? x.innerText.slice(0, 30) + ' ' + Math.round(b.top) + ' under ' + Math.round(lid) : null; })()`); if (r) hid.push(r); } assert.deepEqual(hid, []);
      assert.deepEqual(await at.ask(`(() => { const u = document.querySelector('.under'); u.scrollTop = 200; const was = u.scrollTop; for (const x of document.querySelectorAll('.search input, .me button')) x.focus(); return [was > 0, u.scrollTop - was]; })()`), [true, 0]);
    },
    async 'a new note about the letters takes the place of the last, and a note with a button waits for the keyboard'(at) {
      await at.open(); at.key('=', 'control'); await at.until(`(${TOASTS}).length`); at.key('=', 'control'); await at.until(`(${TOASTS}).join().includes('150')`); assert.equal((await at.ask(TOASTS)).length, 1);
    },
    async 'when a line of the frame goes with the keyboard on it, the keyboard goes on at the large line of the page'(at) {
      await at.open(); await at.front(); await at.ask(`(async () => { const { shell } = await import('./frame/shell.mjs'); const { h } = await import('./parts/base.mjs'); const old = document.querySelector('.under'); old.hidden = true; const { under, put } = shell(); window.frame_ = { under, put }; put('page', h('main.page', h('h1', { tabindex: '-1', key: 'large' }, 'Large'))); put('notes', h('div', h('button', { key: 'again' }, 'Try again'))).querySelector('button').focus(); return null; })()`); assert.equal(await at.ask(FOCUS), 'again'); await at.ask("frame_.put('notes', null); null"); assert.equal(await at.ask(FOCUS), 'large');
    },
    async 'news of the game that change nothing on a page draw nothing'(at) {
      await at.open({ game: 'playing' }); await at.ask("window.first_ = document.querySelector('.under > main'); null"); await at.game('playing', { low: all.playing.now.low?.map((x) => ({ ...x, share: x.share + 0.001 })) }); await wait(200); assert.ok(await at.ask("first_ === document.querySelector('.under > main')")); await at.game('playing', { money: 1234 }); await at.until("first_ !== document.querySelector('.under > main')");
    },
    async 'in the wide window the keyboard goes as the eye does: left, middle, right, then the cards'(at) {
      win.setContentSize(1420, 940); await at.open(); await at.front(); await at.ask(`(async () => { const { drawn, change } = await import('./frame/page.mjs'); const { h } = await import('./parts/base.mjs'); const one = (name) => [() => h('button', { type: 'button', key: name }, name)]; const { el } = drawn({ title: 'Three', draw: () => ({ left: [() => h('h1', 'Three'), ...one('left')], third: one('third'), right: one('right'), cards: one('cards') }) }, {}, null, { memory: new Map(), again() {} }); change(document.querySelector('.under'), el, { fresh: true }); })()`);
      const way = []; for (let i = 0; i < 4; i++) { at.key('Tab'); await wait(40); way.push(await at.ask(FOCUS)); } assert.deepEqual(way, ['left', 'right', 'third', 'cards']);
    },
    async 'a start that fails says so, and Try again starts it'(at) {
      at.answers.boot = () => { throw new Error('The notes are held by another program'); }; at.quiet = /held by another/; await at.open({ go: null }); assert.equal(await at.ask(BIG), 'The helper could not start'); delete at.answers.boot; await at.click('Try again', PAGE); await at.until(`(${BIG}) !== 'The helper could not start' && !!document.querySelector('nav .entry')`);
    },
    async 'who has told nothing is asked one question first, and never again once they went on'(at) {
      await at.open({ who: 'new' }); assert.deepEqual([await at.ask('nav.here().screen'), await at.ask(BIG), await at.ask(LIT)], ['hello', 'Do you know the game?', []]); await at.leads(() => at.press('area places'), `nav.here().seat.area === 'places'`); for (let i = 0; i < 100 && !at.api.coach().asked; i++) await wait(10); assert.deepEqual([at.api.coach().asked, at.api.coach().on], [true, false], 'to look around first is an answer too'); await at.open({ who: 'as before' }); assert.equal(await at.ask('nav.here().screen'), 'home');
    },
    async 'Guide me is turned on where it hangs, says its step there, and its word opens it'(at) {
      await at.open(); assert.equal(await at.ask(`document.querySelector('.guide').innerText.trim()`), 'Guide me'); await at.press('guide switch'); await at.until(`document.querySelector('.guide.on')?.innerText.replace(/\\s+/g, ' ').trim().startsWith('Guide me Step 1 of ')`); assert.deepEqual([at.api.coach().on, at.api.coach().asked], [true, true]); assert.equal(await at.ask(`document.querySelector('[data-key="guide switch"]').getAttribute('aria-checked')`), 'true'); await at.press('guide'); await at.until(`nav.here().screen === 'guide' && ${DRAWN}`);
    },

    async 'the page of a job opens when the player starts to track it in the game'(at) {
      await at.open({ game: 'playing' }); await at.game('playing', { job: { ...JOB, id: 'm1' } }); assert.equal(await at.ask(WHERE), 'home', 'it was tracked before the helper came up'); await at.later(); await at.game('playing', { job: { ...JOB, id: 'm2' } }); await at.until(`(${WHERE}) === 'jobs job m2 true' && ${DRAWN}`); assert.deepEqual(at.web, [], 'what the game says stays on this computer, and the wiki would learn which job they do');
      await at.game('playing', { job: { ...JOB, id: 'm2', done: 3 } }); await at.go(['places']); await at.game('playing', { job: { ...JOB, id: 'm2', done: 4 } }); assert.equal(await at.ask('nav.here().screen'), 'places', 'the next step of the same job takes nobody back to it'); await at.game('playing', { job: null }); assert.deepEqual(await at.ask(TOASTS), []);
    },
    async 'while the player reads something here the page of the job is only offered'(at) {
      await at.open({ game: 'playing' }); await at.ask('document.hasFocus = () => true; null'); await at.later(); await at.game('playing', { job: { ...JOB, id: 'm2', title: 'Carry it' } }); assert.equal(await at.ask(WHERE), 'home'); assert.deepEqual(await at.ask(TOASTS), ['You track "Carry it" now.']); await at.click('Open the job', 'document.querySelector(".toasts")'); await at.until(`(${WHERE}) === 'jobs job m2 true' && ${DRAWN}`); assert.deepEqual(at.web, [], 'which job it is has only the game told');
    },
    async 'what is half typed in is not taken away by the page of a job'(at) {
      await at.open({ game: 'playing', go: ['sell', { tab: 'have' }] }); await at.ask(`window.box = ${PAGE}.querySelector('input'); box.focus(); null`); await at.type('agri'); await at.ask('box.blur(); null'); await at.later(); await at.game('playing', { job: { ...JOB, id: 'm2', title: 'Carry it' } }); assert.deepEqual([await at.ask(WHERE), await at.ask(TOASTS)], ['sell have', ['You track "Carry it" now.']], 'the page is offered instead');
    },
    async 'no page opens for a job when the player switched that off'(at) { await at.open({ game: 'playing', settings: { gameJob: false } }); await at.later(); await at.game('playing', { job: { ...JOB, id: 'm2' } }); assert.equal(await at.ask(WHERE), 'home'); },
    async 'what the panel reads opens here only for who wants that, and only when it is new'(at) {
      const read = (when) => ({ last: { at: when, ms: 1, lines: [], name: 'Agricium', score: 1 }, seen: [{ id: 'commodity|agricium', kind: 'commodity', name: 'Agricium', at: when }] }); const [first, second] = [read(Date.now()), read(Date.now() + 5)];
      await at.open({ game: 'playing' }); at.hover(first); await wait(80); assert.equal(await at.ask(WHERE), 'home'); await at.open({ game: 'playing', settings: { hoverFollow: true } }); at.hover(second); await at.until(`(${WHERE}) === 'sell worth commodity|agricium' && ${DRAWN}`); await at.go(['places']); at.hover(second); await wait(80); assert.equal(await at.ask('nav.here().screen'), 'places', 'the same news come with every setting that changes');
    },
    async 'after dying the way to help is one press away'(at) {
      await at.open({ game: 'playing', go: ['places'] }); await at.game('playing', { happened: { what: 'dead', at: Date.now() + 1000, path: 'Daymar, Crusader, Stanton', help: 'lost-things-after-dying' } }); const [says] = await at.ask(TOASTS); assert.match(says, /^You died at .*, near Daymar\.$/); await at.click('What to do', 'document.querySelector(".toasts")'); await at.until(`(${WHERE}) === 'help answer lost-things-after-dying' && ${DRAWN}`);
    },
    async 'steps that the game ticked off can be taken back, and then the guide stands where it stood before'(at) {
      const { api } = at; await at.open({ guided: true }); const steps = api.coachPath().flatMap((stage) => stage.steps); const [first] = steps;
      for (const [seen, more] of [[steps.slice(4, 7), ', and the 2 steps before it.'], [steps.slice(0, 2), ', and the step before it.'], [steps.slice(0, 1), '.']]) { // some further on than the guide, then the one it stands at with the next, then just that one
        for (const { id } of seen) api.coachStep(id, 'done'); at.tell('ticked', seen.map(({ id, title }) => ({ id, title }))); const words = `"${seen.at(-1).title}" is done${more}`; await at.until(`(${TOASTS}).includes(${JSON.stringify(words)})`); await at.click('Not yet', `[...document.querySelectorAll('.toast')].find((x) => x.innerText.includes(${JSON.stringify(words)}))`);
        for (const end = Date.now() + 4000; (api.coach().done > 0 || api.coach().step.id !== first.id) && Date.now() < end;) await wait(10); assert.deepEqual([api.coach().done, api.coach().step.title], [0, first.title]); await at.until(`!(${TOASTS}).includes(${JSON.stringify(words)})`); }
    },
    async 'short notes: two at most, the same one never twice, and one can be taken back from the keyboard'(at) {
      await at.open(); await at.front(); await at.ask(`import('./frame/notes.mjs').then((m) => { window.toast = m.toast; window.undone = 0; toast('One.'); toast('Two.'); toast('Two.'); toast('Three.', { undo() { undone++; } }); }); null`); await at.until(`(${TOASTS}).length === 2`); assert.deepEqual(await at.ask(TOASTS), ['Two.', 'Three.']); assert.equal(await at.ask('document.querySelector(".toasts").getAttribute("role")'), 'status');
      assert.ok(await at.ask(`document.activeElement === ${PAGE}.querySelector('h1')`), 'a note takes nobody the keyboard away'); await at.ask('document.querySelector(".toasts button").focus(); null'); at.key('Return'); await at.until('undone === 1'); assert.deepEqual(await at.ask(TOASTS), ['Two.']); assert.ok(await at.ask(`document.activeElement === ${PAGE}.querySelector('h1')`), 'and gives it back');
      assert.deepEqual(await at.ask(`[...toast('Goal finished.', { undo() {}, button: { words: 'Open goals', go() {} } }).querySelectorAll('.link')].map((x) => x.innerText.trim())`), ['Undo', 'Open goals']);
    },

    async 'Ctrl and plus make everything larger, and the way back is offered'(at) {
      await at.open(); at.key('Plus', 'control'); await at.until(`(${TOASTS})[0]?.replace(/\\s/g, ' ') === 'Letters 125%'`); assert.deepEqual(at.said, [['letters', 125]]); await at.click('Back to 100%', 'document.querySelector(".toasts")'); await at.until('true'); assert.deepEqual(at.said, [['letters', 125], ['letters', 100]]); at.key('-', 'control'); await wait(60); assert.equal(at.said.length, 2, 'there is nothing smaller'); at.refuse = 'Needs a window 1290 wide.'; at.key('Plus', 'control'); await at.until(`(${TOASTS}).includes('Needs a window 1290 wide.')`);
    },
    async 'the keys of the window lead where they should, but not out of a field that waits for keys'(at) {
      await at.open(); await at.front(); at.key('F1'); await at.until(`nav.here().params.tab === 'keys' && ${DRAWN}`); at.key('f', 'control'); await at.until(`document.activeElement.closest('.search')`); at.key('Escape'); await at.go(['settings', { tab: 'keys' }]); await at.press('key scan'); at.key('1', 'control'); await wait(120);
      assert.equal(await at.ask('nav.here().screen'), 'settings', 'the keys belong to the field while it waits'); assert.deepEqual(at.said.filter(([name]) => name === 'setSettings'), [['setSettings', { keys: { scan: 'Control+1' } }]]); await at.leads(() => at.key('1', 'control'), `nav.here().screen === 'home'`);
    },
    async 'who hands over the passphrase finds it nowhere on the page afterwards, and news leave the field alone while it is typed'(at) {
      await at.open({ go: ['settings', { tab: 'game' }] }); const secret = `document.querySelector('input[type=password]')`; const holds = (text) => `${secret}.value === ${JSON.stringify(text)}`; await at.ask(`${secret}.focus(); null`); await at.type('half of'); await at.game('wrong'); await at.type(' it'); await at.game('unset'); assert.ok(await at.ask(holds('half of it')), 'what was typed so far is not there any more');
      await at.ask(`${secret}.select(); null`); await at.type('made up words'); at.key('Return'); await at.until(`(${LAMP}) === 'Looking for the game'`); assert.ok(at.said.some(([name, text]) => name === 'gameKey' && text === 'made up words'), 'the helper never got it'); await wait(60); assert.equal(await at.ask(`document.documentElement.outerHTML.includes('made up words') || [...document.querySelectorAll('input')].some((x) => x.value.includes('made up'))`), false); await at.game('playing'); assert.equal(await at.ask(`!!${secret}?.checkVisibility()`), false); assert.equal(await at.ask(`document.activeElement === document.body`), false, 'the field is gone, and the keyboard goes on in the page');
    },
    async 'the picture of the player lies behind the pages, as dark as they want it'(at) {
      const bytes = fs.readFileSync(path.join(UI, '../../test/ui/shot.sh')); at.answers.background = () => ({ name: 'mine.jpg', bytes }); await at.open({ settings: { background: 'mine.jpg', backgroundDark: 70 } }); await at.until(`document.querySelector('.scene.own')?.style.backgroundImage.startsWith('url("blob:')`); assert.equal(await at.ask(`document.querySelector('.scene').style.getPropertyValue('--dark')`), '70%'); at.over.background = ''; at.tell('settings', at.settings()); await at.until(`!document.querySelector('.scene.own')`);
    },
  };

  await app.whenReady(); let win = null; const at = {
    ask: (code) => win.webContents.executeJavaScript(code, true).catch((err) => { throw new Error(`${at.errors.at(-1) ?? err.message}\nasked: ${code.slice(0, 300)}`); }),
    async until(code) { for (const end = Date.now() + 5000; !(await at.ask(code)); await wait(10)) if (Date.now() > end) throw new Error(`never came true: ${code}\nThe page says: ${await at.ask(`(document.querySelector('.pop:popover-open') ?? document.body).innerText.slice(0, 500)`)}`); },
    /** The page takes itself for the one in front. A hidden window never is, and then no field hears that it got the keyboard. */
    async front() { if (!win.webContents.debugger.isAttached()) win.webContents.debugger.attach('1.3'); await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true }); },
    type: (text) => win.webContents.insertText(text), key(keyCode, ...modifiers) { for (const type of ['keyDown', 'char', 'keyUp']) if (type !== 'char' || !modifiers.length) win.webContents.sendInputEvent({ type, keyCode, modifiers }); },
    /** Presses the piece of the frame or the page with this data-key; or what has these words, inside something. As with a mouse the keyboard goes along. */
    async press(key) { assert.ok(await at.ask(`(() => { const b = [...document.querySelectorAll('[data-key=${JSON.stringify(key)}]')].find((x) => x.checkVisibility()); b?.focus(); b?.click(); return !!b; })()`), `there is no "${key}" to press`); await wait(30); },
    async click(words, inside) { assert.ok(await at.ask(`(() => { const b = [...(${inside})?.querySelectorAll('button, a') ?? []].find((x) => x.innerText.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(words)} && x.checkVisibility()); b?.focus(); b?.click(); return !!b; })()`), `there is no "${words}" to press: ${await at.ask(`(${inside})?.innerText.replace(/\\s+/g, ' ')`)}`); await wait(30); },
    /** Until nothing is asked of the helper any more. */
    async calm() { for (let still = 0; still < 3;) { const n = at.asked; await at.ask('new Promise((done) => setTimeout(done, 5))'); still = at.busy || n !== at.asked ? 0 : still + 1; } },
    /** Something is done that opens another page: comes back when that page stands there. */
    async leads(does, where) { await at.ask(`window.was = ${PAGE}; null`); await does(); await at.until(`was !== ${PAGE} && ${DRAWN} && (${where})`); await at.calm(); },
    settings: () => ({ ...at.api.settings(), game: false, gameJob: true, ...at.over }), sources: () => at.rows ?? at.api.sources(), tell: (name, what) => win.webContents.send('news', name, what),
    /** The game goes on: one of the states, with whatever is different. Comes back when the page has heard it. */
    async game(name, change) { const on = all[name].on; if (!!at.over.game !== on) { at.over.game = on; at.tell('settings', at.settings()); } at.turn({ ...all[name], ...(change && { now: { ...all[name].now, ...change } }) }); await at.until(`JSON.stringify(window.heard) === ${JSON.stringify(JSON.stringify(at.says))}`); await at.calm(); },
    turn(state) { at.says = state; at.tell('game', state); return state; }, hover(more) { at.panel = { ...at.panel, ...more }; at.tell('hover', at.panel); },
    /** A while goes by, for the page at least. */
    later: () => at.ask('Date.now = ((was) => () => was() + 60000)(Date.now); null'),
    go: (to) => at.leads(() => at.ask(`nav.go(${JSON.stringify(to)}); null`), 'true'),
    async open({ go = ['home'], game = 'off', settings = {}, guided = null, who = 'known' } = {}) {
      Object.assign(at, { said: [], web: [], over: { ...settings, game: game !== 'off' }, says: all[game] }); if (who === 'known' && !at.api.coach().asked) at.api.coachSet({ on: guided ?? false, asked: true, ...(guided && { level: 'new' }) }); at.said.length = 0;
      await win.loadFile(HERE); await at.until(DRAWN); await at.ask(`import('./frame/nav.mjs').then((m) => { window.nav = m; window.heard = null; window.helper.on('game', (g) => { window.heard = g; }); }); null`); await at.until('!!window.nav'); if (go && go[0] !== 'home') await at.go(go); else await at.calm();
    },
  };
  const noted = (name, does) => (...args) => { at.said.push([name, ...args]); return does(...args); };
  const calls = {
    boot: async () => { await at.boot; return { ...at.api.boot(), settings: at.settings() }; }, settings: () => at.settings(), sources: () => at.sources(), saved: () => at.api.saved().map((x) => (x.kind === 'notes' ? { ...x, stuck: at.stuck } : x)), you: () => ({ ...at.api.you(), ...at.you }), game: () => at.says, hoverStatus: () => at.panel, background: () => null,
    setSettings: noted('setSettings', ({ game, ...patch }) => { if (game != null) { at.over.game = game; at.turn(game ? all.calling : all.off); } if (Object.keys(patch).length) at.api.setSettings(patch); at.tell('settings', at.settings()); return at.settings(); }), // the service itself never hears of the game: there may be a real one on this PC
    gameRetry: noted('gameRetry', () => at.turn(all.calling)), gameKey: noted('gameKey', () => at.turn({ ...all.calling, key: true })), gameForget: noted('gameForget', () => at.turn(all.key)), restartHover: noted('restartHover', () => at.panel), refresh: noted('refresh', () => null), letters: (percent) => { if (percent == null) return at.size; at.said.push(['letters', percent]); if (at.refuse) throw new Error(at.refuse); at.size = percent / 100; return at.size; },
    coachSet: (patch) => { at.said.push(['coachSet', patch]); return at.api.coachSet(patch); }, coachMoney: (n) => { at.said.push(['coachMoney', n]); return at.api.coachMoney(n); }, pickKeys: () => null, showLook: () => null, showPanel: () => null, openLink: () => true, copy: () => null, openFolder: () => null, restart: () => null,
  };
  connect({ handle: (channel, answer) => ipcMain.handle(channel, async (...args) => { at.busy++; at.asked++; try { return await answer(...args); } finally { at.busy--; } }) }, new Proxy({}, { get: (_, name) => at.answers[name] ?? calls[name] ?? at.api[name], getOwnPropertyDescriptor: (_, name) => (calls[name] || at.api[name] || at.answers[name] ? { configurable: true, enumerable: true, value: 1 } : undefined) }));
  for (const [name, scene] of Object.entries(scenes)) {
    if (only && !name.includes(only)) continue; const began = Date.now(); const { s, calls: web } = make({ now: Date.now }); let mine = true;
    Object.assign(at, { api: s.api, errors: [], busy: 0, asked: 0, answers: {}, you: null, rows: null, stuck: null, boot: null, quiet: null, refuse: null, size: 1, over: {}, said: [], panel: { state: 'watching', message: '', on: true, keys: { window: true, hover: true, scan: true, page: true, step: true, strip: true }, last: null, seen: [] } }); Object.defineProperty(at, 'web', { configurable: true, get: () => web.filter(([call]) => call === 'wikiDetail').map(([, kind, id]) => `${kind} ${id}`), set() { web.length = 0; } });
    win = new BrowserWindow({ width: 1300, height: 900, show: false, frame: false, webPreferences: { preload: path.join(UI, '..', 'preload.js'), sandbox: true, contextIsolation: true, offscreen: true, backgroundThrottling: false } }); lock(win.webContents); win.webContents.on('console-message', (e) => { if (e.level === 'error' && !/^ResizeObserver loop/.test(e.message) && !at.quiet?.test(e.message)) at.errors.push(e.message); });
    for (const event of ['progress', 'book', 'followed', 'history']) s.on(event, (what) => { if (mine && !win.isDestroyed()) at.tell(event, what); }); s.on('settings', () => { if (mine && !win.isDestroyed()) at.tell('settings', at.settings()); });
    let wrong = null; try { await scene(at); } catch (err) { wrong = err.message; } mine = false; say(`SCENE ${JSON.stringify({ name, wrong: wrong ?? at.errors[0] ?? null, ms: Date.now() - began })}`); win.destroy();
  }
  say('THROUGH'); app.exit(0);
}
