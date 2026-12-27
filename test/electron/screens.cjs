// Opens every page of the real window, hidden, and reports what each one shows. Run by test/ui.test.js, or by hand:
//   npx electron test/electron/screens.cjs --data=<copy of the data> --pictures=<folder> --only=sell,ship --size=1000x760 --letters=125 --offline
// Without --offline it asks the websites. --only takes names of stops or how they begin. More: --go=mine?tab=gear opens any address, --scale=1.5 draws like Windows at 150%.
// With --game=playing all of them are drawn as if that state came from the game: any name in test/gamestates.cjs.
// pages.cjs goes through the same pages on the sample data in every size and looks at the colors too; this one holds on any data, so the tests can bring a small world of their own.
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const say = (text) => fs.writeSync(1, `${text}\n`);
let over = false;
/** Ends the whole check with a reason, once. Hands back a promise that never settles, so nothing goes on after it. */
const quit = (text) => { if (!over) { over = true; say(text); app.exit(1); } return new Promise(() => {}); };
// Without these two, Electron shows a box on the screen and waits for a click. They come before the helper's own files, which may be the broken ones.
process.on('uncaughtException', (err) => quit(`THE CHECK ITSELF FAILED: ${err.stack}`));
process.on('unhandledRejection', (err) => quit(`THE CHECK ITSELF FAILED: ${err?.stack ?? err}`));
const { createService } = require('../../src/service');
const { connect, lock, UI } = require('../../src/bridge');
const gameStates = require('../gamestates.cjs');

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const DATA = arg('data');
if (!DATA) throw new Error('Say which data to look at: --data=<a copy of the data folder>');
const OUT = arg('pictures');
const only = arg('only')?.split(',');
const extra = arg('go')?.split(',').map((text) => { const [screen, rest] = text.split('?'); return [text, [screen, Object.fromEntries(new URLSearchParams(rest))]]; });
const size = (arg('size') ?? '1420x940').split('x').map(Number);
const scale = Number(arg('scale') ?? 1);
const letters = Number(arg('letters') ?? 100) / 100;
const offline = process.argv.includes('--offline');
const played = arg('game');
const START_MS = 10000; // a healthy window shows its first page in well under a second, a very busy PC takes a few
const STOP_MS = offline ? 8000 : 12000;
const down = async () => { throw new Error('site is down'); };
const OFFLINE = Object.fromEntries(['wikiDetail', 'fetchCstonePage', 'fetchGuide', 'fetchStatus', 'pricePast', 'refresh'].map((k) => [k, down]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.setPath('userData', path.join(DATA, 'electron'));
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});

const first = (rows, fit = () => true) => (rows ?? []).find(fit) ?? rows?.[0];
const doors = () => import(pathToFileURL(path.join(UI, 'frame', 'doors.mjs')).href);
/** Each stop: a name (how its page file is called, and what is special), an address, and if it wants one a state of the game. The ids come from the data, so this works on any copy; `gone` is an id that no data has. */
async function stops(api) {
  const { AREAS, GUIDE, seat } = await doors(); const gone = 'commodity|nobody ever heard of it'; const none = '00000000-0000-0000-0000-000000000000';
  const ship = first(api.ships({}).rows, (s) => s.name === 'Vulture'); const pair = ['Vulture', 'Cutlass Black', 'Prospector'].map((name) => first(api.ships({ q: name }).rows)?.id).filter(Boolean); const slot = ship && api.ship(ship.id)?.parts?.find((p) => p.slots?.length)?.slots[0];
  const bp = first(api.blueprints({}).rows, (b) => b.name === 'FoxFire'); const job = first(api.missions({ by: 'rep' }).rows, (m) => m.hasBlueprints); const track = first(api.repTracks(), (t) => t.published && t.ranks.length > 3);
  const cargo = first(api.cargo(), (c) => c.name === 'Agricium'); const item = first(api.search('omnisky iii'), (x) => x.name === 'Omnisky III Cannon'); const place = first(api.places({ q: 'area 18' }).rows); const trade = first(api.wikelo()); const [run] = api.routes({ limit: 1 }).rows;
  const hold = [cargo && { id: cargo.id, scu: 12 }, ...api.sellable().slice(0, 2).map((x) => ({ id: x.id, scu: 3 }))].filter(Boolean); const [buyer] = api.sellAll(hold, { limit: 1 }).rows; const area = first(api.areas({}), (a) => a.name === 'Glaciem Ring'); const ore = first(api.ores({}), (o) => o.key === 'quantainium');
  const guns = (api.gear({}).rows ?? []).slice(0, 3).map((g) => g.key ?? g.id); const guide = first(api.guides(), (g) => g.title === 'Guide:New Player Guide');
  const things = [
    ['a thing', ['sell', { tab: 'worth', id: item?.id }]], ['cargo', ['sell', { tab: 'worth', id: cargo?.id }]], ['who pays', ['sell', { tab: 'worth', id: cargo?.id, places: 'sell' }]], ['a load', ['sell', { tab: 'have', have: hold.map((x) => `${x.id}:${x.scu}`).join() || null }]], ['one run', ['sell', { tab: 'runs', run: run && (run.key ?? `${run.entryId}:${run.from.terminalId}:${run.to.terminalId}`) }]],
    ['two stops', ['way', { stops: buyer && [{ place: buyer.place, system: buyer.system, sell: hold.map((x) => ({ id: x.id, count: x.scu })) }] }]], ['one', ['jobs', { tab: 'job', id: job?.uuid }]], ['one', ['jobs', { tab: 'ways', way: 'courier' }]], ['one', ['mine', { tab: 'ore', id: ore?.key }]], ['one', ['mine', { tab: 'places', id: area?.id }]], ['one way', ['mine', { tab: 'start', way: 'roc-mining' }]], ['one', ['mine', { tab: 'refine', key: ore?.key }]],
    ['one', ['ships', { id: ship?.id }]], ['ships', ['ships', { compare: pair.length > 1 ? pair.join() : null }]], ['for a ship', ['parts', { ship: slot && ship.id, slot }]], ['guns', ['gear', { compare: guns.length > 1 ? guns.join() : null }]], ['one', ['gear', { id: guns[0] }]], ['one', ['blueprints', { id: bp?.uuid }]],
    ['one', ['progress', { tab: 'rank', id: track?.id }]], ['one', ['progress', { tab: 'trade', id: trade?.uuid }]], ['one', ['places', { tab: 'place', id: place?.id }]], ['one', ['help', { tab: 'guide', id: guide?.title }]],
  ].filter(([, [, params]]) => Object.values(params).every((v) => v != null)); // what the data does not have gets no stop
  const fresh = [['new', ['mine', { tab: 'places', id: api.areas({}).find((a) => a.name === 'Nyx I')?.id }], api.areas({}).some((a) => a.name === 'Nyx I')], ['new', ['jobs', { tab: 'job', id: '875380d6-bf21-4a72-99cc-9b9ecaddb8a1' }], api.mission('875380d6-bf21-4a72-99cc-9b9ecaddb8a1')], ['new', ['ships', { id: 'f6a712e7-e579-4b1e-94fb-08309cc904be' }], api.ship('f6a712e7-e579-4b1e-94fb-08309cc904be')], ['new', ['blueprints', { id: 'deac8e25-1872-4bc2-94e1-f5c9ac871e07' }], api.blueprint('deac8e25-1872-4bc2-94e1-f5c9ac871e07')]].filter((x) => x[2]).map((x) => x.slice(0, 2)); // what came with patch 5.0
  const lost = [['sell', { tab: 'worth', id: gone }], ['sell', { tab: 'have', have: `${gone}:4` }], ['sell', { tab: 'runs', run: `${gone}:1:2` }], ['jobs', { tab: 'job', id: none }], ['jobs', { tab: 'ways', way: 'juggling' }], ['mine', { tab: 'ore', id: 'cheese' }], ['mine', { tab: 'places', id: none }], ['mine', { tab: 'refine', key: 'cheese' }], ['ships', { id: none }], ['ships', { compare: `${none},${none}` }], ['parts', { ship: none, slot: '9.9.9' }], ['gear', { id: none }], ['gear', { compare: `${none},${none}` }],
    ['blueprints', { id: none }], ['progress', { tab: 'rank', id: 'Nobody|Standing' }], ['progress', { tab: 'goal', id: 'nothing' }], ['progress', { tab: 'trade', id: none }], ['places', { tab: 'place', id: none }], ['help', { tab: 'answer', id: 'nothing' }], ['help', { tab: 'guide', id: 'Guide:Nothing' }]].map((go) => ['not there', go]); // an old link, or a thing the patch took away
  return [
    ...AREAS.flatMap((a) => (a.go ? [[null, a.go]] : a.tabs.map(([, go]) => [null, go]))), ...GUIDE.map(([, go]) => [null, go]), [null, ['hello', {}]], ['the new player', ['hello', { as: 'new' }]], ['who knows it', ['hello', { as: 'knows' }]], [null, ['news', {}]], [null, ['settings', {}]], ...['panel', 'step', 'game', 'keys', 'window', 'data', 'saved'].map((tab) => [null, ['settings', { tab }]]),
    ['a word', ['search', { q: 'omnisky' }]], ['nothing', ['search', { q: 'zzzzqqq' }]], ['a place', ['search', { q: 'hurston' }]], ['a slip', ['search', { q: 'lorvile' }]], ['cargo', ['sell', { tab: 'worth', list: 'cargo' }]], ['gear', ['sell', { tab: 'worth', list: 'gear' }]], ['a number', ['mine', { tab: 'scanner', n: 7770 }]], ['all of a kind', ['parts', { kind: 'Ship gun' }]], ...['weapons', 'armor', 'meds', 'tools'].map((tab) => [null, ['gear', { tab }]]),
    ['one', ['progress', { tab: 'goal', id: 'worm' }]], ['the hangar', ['progress', { tab: 'goal', id: 'exec-hangar' }]], [null, ['progress', { tab: 'you', read: true }]], ['trouble', ['help', { tab: 'list', part: 'trouble' }]], ['one', ['help', { tab: 'answer', id: 'hurt-or-bleeding' }]], ...things, ...fresh, ...lost,
    ['playing', ['home', {}], 'playing'], ['rough', ['home', {}], 'rough'], ['the one the game tracks', ['jobs', { tab: 'job', byGame: true }], 'playing'], ['here', ['places', { tab: 'here' }], 'rough'], ...['wrong', 'unset', 'away', 'asleep', 'odd', 'playing', 'rough'].map((state) => [state, ['settings', { tab: 'game' }], state]), // all others are drawn with the game never connected
  ].map(([what, go, state]) => [[seat(...go).page, what].filter(Boolean).join(', '), go, state]);
}

/**
 * What each window hears from the game. They run side by side on one service, so the one that asks decides about the answer. The real
 * line is never opened here: a game that runs on this PC has nothing to do with this check.
 */
function games(api) {
  const states = gameStates();
  const { place, ship, job } = states.playing.now;
  place.id = first(api.places({ q: 'area 18' }).rows)?.id ?? null;
  ship.id = first(api.ships({}).rows, (s) => s.name === ship.name)?.id ?? null;
  job.id = (first(api.missions({ type: 'Hauling' }).rows) ?? first(api.missions({}).rows))?.uuid ?? null;
  const shown = new Map(); // the page of a window, and the name of its state
  let asks = null;
  const state = (id = asks) => states[shown.get(id) ?? 'off'];
  const settings = (id) => ({ ...api.settings(), game: state(id).on, gameJob: true, gameNotes: true });
  const at = Date.now();
  function you() {
    const { now } = state();
    const you = api.you();
    return now ? { ...you, money: now.money, crime: now.crime ?? you.crime, ship: now.ship.id ? { id: now.ship.id, name: now.ship.name } : you.ship, told: { money: at, crime: now.crime == null ? null : at, law: now.law, ship: now.ship.id && at, live: true } } : you;
  }
  return {
    states,
    door: { handle: (channel, answer) => ipcMain.handle(channel, (event, ...rest) => { asks = event.sender.id; return answer(event, ...rest); }) },
    calls: { game: () => state(), gameKey: () => state(), gameForget: () => state(), gameRetry: () => state(), settings: () => settings(asks), boot: () => ({ ...api.boot(), settings: settings(asks) }), you },
    /** Tells a window what its game does from now on, and waits until the page has heard it. */
    async enter(win, name) {
      const { id } = win.webContents;
      if ((shown.get(id) ?? 'off') === name) return;
      shown.set(id, name);
      win.webContents.send('news', 'settings', settings(id));
      win.webContents.send('news', 'game', states[name]);
      for (const from = Date.now(); !(await ask(win, `JSON.stringify(window.heard) === ${JSON.stringify(JSON.stringify(states[name]))}`)); await wait(5)) if (Date.now() - from > STOP_MS) throw new Error('the page never heard from the game');
    },
  };
}

/** Runs code in the page. A page stuck in an endless loop never answers, so there is a limit. */
const ask = (win, code) => Promise.race([win.webContents.executeJavaScript(code, true), wait(STOP_MS).then(() => { throw new Error('the page stopped answering'); })]);

const DRAWN = '!!document.querySelector(".under > main h1") && !/^One moment/.test(document.querySelector(".under > main h1").textContent)';
/** A hidden window with the real page in it, once its first page is there. If that never comes, everything stops here and says why. */
async function openPage(errors) {
  const win = new BrowserWindow({ width: size[0], height: size[1], show: false, frame: false, webPreferences: { preload: path.join(__dirname, '../../src/preload.js'), sandbox: true, contextIsolation: true, offscreen: { deviceScaleFactor: scale }, backgroundThrottling: false } });
  lock(win.webContents);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(`${e.message}${e.sourceId ? ` (${path.basename(e.sourceId)}, line ${e.lineNumber})` : ''}`); });
  win.webContents.on('preload-error', (_, file, err) => errors.push(`${path.basename(file)}: ${err.message}`));
  win.webContents.on('render-process-gone', (_, d) => errors.push(`the page crashed: ${d.reason}`));
  await win.loadFile(path.join(UI, 'index.html')); win.webContents.setZoomFactor(letters);
  let broken = 0;
  for (const at = Date.now(); !(await ask(win, DRAWN)); await wait(15)) {
    if (errors.length) broken ||= Date.now();
    if ((broken && Date.now() - broken > 250) || Date.now() - at > START_MS) return quit(`THE PAGE NEVER STARTED\n${errors.map((e) => `  ${e}`).join('\n') || '  no error was reported; the first page just never came'}`);
  }
  await ask(win, 'window.heard = null; window.helper.on("game", (g) => { window.heard = g; }); null');
  return win;
}

/** What one sees and what the keyboard finds. wrong: what test/ui/check.mjs has to say about any page of the window. focus: what has it, null when it fell to the ground. far: so many presses of Tab lie between the large line and the main button. */
const LOOK = `import('../../test/ui/check.mjs').then((check) => {
  const main = document.querySelector('.under > main'); const h1 = main.querySelector('h1'); const [b, m] = [h1, [...main.querySelectorAll('.main')].find((x) => x.checkVisibility())]; const low = (el) => Math.round(el.getBoundingClientRect().bottom - innerHeight); const at = document.activeElement;
  const stops = [...main.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.disabled && x.checkVisibility() && at.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING); const name = (x) => x && (x.getAttribute('aria-label') ?? x.innerText.trim().replace(/\\s+/g, ' ')).slice(0, 60);
  return { text: main.innerText, wrong: check.wrong(), title: document.title, big: b.innerText.replace(/\\s+/g, ' '), lit: [...document.querySelectorAll('.topbar [aria-current="page"]')].map(name), lamp: document.querySelector('.lamp').getAttribute('aria-label'),
    under: [[b, 'the large line'], [m, 'the main button']].filter(([el]) => el && low(el) > 0).map(([el, words]) => words + ' ends ' + low(el) + ' px below the window'), focus: main.contains(at) ? name(at) : null, main: name(m), far: m && stops.indexOf(m), before: m && stops.slice(0, Math.max(0, stops.indexOf(m))).map(name) };
})`;

const FROM = ['sell', { tab: 'have' }]; // where a way begins
async function visit(win, [name, go, state = 'off'], errors, game) {
  const { AREAS, renew, seat } = await doors(); let { area, up } = seat(...renew(...go)); await game.enter(win, state);
  /** Opens an address and says how long that took, null when it never came. */
  const open = async (to) => {
    const at = Date.now(); await ask(win, `import('./frame/nav.mjs').then((m) => { window.was = document.querySelector('.under > main'); m.go(${JSON.stringify(to)}); })`);
    while (Date.now() - at < STOP_MS) { await wait(15); if (await ask(win, `document.querySelector('.under > main') !== window.was && ${DRAWN}`)) return Date.now() - at; }
    return null;
  };
  if (up?.came && !up.go) { if (await open(FROM) == null) throw new Error('the page it is opened from never came'); ({ area } = seat(...FROM)); } // it lights the entry of the page one comes from, and which one this window showed before is chance
  const ms = await open(go);
  await wait(OUT ? 90 : 40); // a picture comes in, and what is measured is measured
  const seen = await ask(win, LOOK);
  if (OUT) fs.writeFileSync(path.join(OUT, `${name.replace(/[^\w.-]+/g, '-')}.png`), (await win.webContents.capturePage()).toPNG());
  if (/^(Connected|Game not|Answer not|Game needs|Looking)/.test(seen.lamp) !== game.states[state].on) errors.push(`the game should be "${state}" here, but the lamp says "${seen.lamp}"`);
  const entry = area && (AREAS.find((a) => a.id === area)?.name ?? 'Settings'); if (seen.lit.join() !== (entry ?? '')) errors.push(`in the menu ${seen.lit.length ? seen.lit.join(' and ') : 'nothing'} is lit, and not ${entry ?? 'nothing'}`);
  const strange = `${seen.title}\n${seen.text}`.match(/undefined|\bNaN\b|\[object |null\b|Invalid Date|Infinity|\bArea18\b/g) ?? [];
  const { text, ...rest } = seen; return { name, ms, errors: [...errors], strange, letters: text.length, ...rest };
}

let work = [];
const busy = new Set();
async function main() {
  const service = createService({ dir: DATA, net: offline ? OFFLINE : {} });
  const status = { state: 'watching', message: '', on: true, keys: { window: true, hover: true, scan: false, page: true }, last: { at: Date.now(), ms: 41, lines: ['Agricium', '12 SCU'], name: 'Agricium', score: 1 }, seen: [{ id: 'commodity|agricium', kind: 'commodity', name: 'Agricium', at: Date.now() - 200000 }] };
  const game = games(service.api);
  if (played && !game.states[played]) return quit(`THE GAME HAS NO STATE CALLED ${played}. There are: ${Object.keys(game.states).join(', ')}`);
  connect(game.door, { ...service.api, card: service.card, ...game.calls, letters: () => letters, sizes: () => [1, 1.25, 1.5].map((size) => ({ size, off: null })), background: () => null, hoverStatus: () => status, restartHover: () => status, openLink: () => true, copy: () => {}, openFolder: () => {}, showPanel: () => {}, readPage: () => ({ ok: false, title: 'The game is not running', lines: [], unsure: [] }), showLook: () => {} });
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const all = await stops(service.api); const named = (name, want) => name === want || name.startsWith(want);
  const missing = only?.filter((want) => !all.some(([n]) => named(n, want))) ?? [];
  if (missing.length) return quit(`NO STOP IS CALLED ${missing.join(', ')}. There are: ${all.map(([n]) => n).join(', ')}`);
  const list = [...(extra ?? []), ...all.filter(([name]) => (only ? only.some((want) => named(name, want)) : !extra))].map(([name, go, state]) => [name, go, played ?? state]);
  const results = [];
  work = [...list];
  if (!only && !extra) { const { VIEWS } = await doors(); for (const page of new Set(VIEWS.map((v) => v.page))) if (!all.some(([n]) => n === page || n.startsWith(`${page},`))) say(`NOT LOOKED AT: ${page}`); } // on a small world some things have no page of their own
  // A few windows side by side, each taking the next page from the pile.
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, async () => {
    const errors = [];
    let win = await openPage(errors);
    while (win && work.length) {
      const stop = work.shift();
      busy.add(stop[0]);
      errors.length = 0;
      try { results.push(await visit(win, stop, errors, game)); } catch (err) {
        results.push({ name: stop[0], ms: null, errors: [...errors, err.message], wrong: [], strange: [], under: [], lit: [], letters: 0, focus: null });
        win.destroy();
        win = await openPage(errors);
      }
      busy.delete(stop[0]);
    }
    win?.destroy();
  }));
  results.sort((a, b) => list.findIndex(([n]) => n === a.name) - list.findIndex(([n]) => n === b.name));
  const stuck = results.filter((r) => r.ms == null);
  if (stuck.length) say(`\nNEVER FINISHED LOADING: ${stuck.map((r) => r.name).join(', ')}`);
  say(`\nRESULTS ${JSON.stringify(results)}`);
  app.exit(results.some((r) => r.errors.length) ? 1 : 0); // one that never finished has an error too
}
app.whenReady().then(main);
setTimeout(() => quit(`GAVE UP after 100 seconds. Still open: ${[...busy].join(', ') || 'none'}. Never reached: ${work.map(([n]) => n).join(', ') || 'none'}`), 100000);
