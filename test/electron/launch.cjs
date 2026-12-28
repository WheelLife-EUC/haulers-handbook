// Starts the real app, hidden, in the ways a player meets it, and looks at what happens. Run by: npm run check:launch
//   first   an empty data folder: the window comes at once and fills when the data arrives
//   second  the same folder again while the first is open: it hands over and leaves
//   saved   saved data without internet, and all keys already taken by the first
//   return  the same folder after closing: everything is where it was. This one gets killed, to see that nothing stays behind
//   game    a folder that is to listen to the game: a stand-in for it asks for a passphrase and tells about the player. The real one is never called
//   again   the same folder once more: it finds the game by itself. Then the game is gone
// Run by node this file starts the apps. Loaded into each app with -r it looks at it from the inside.
// Nothing here goes on the internet, presses a key or reads the screen, and the project's own data is only copied.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const child = require('node:child_process');
const net = require('node:net');

const ROOT = path.join(__dirname, '..', '..');
const FREE = { window: 'Control+Alt+Shift+F9', hover: 'Control+Alt+Shift+F10', scan: 'Control+Alt+Shift+F11', page: 'Control+Alt+Shift+F6', step: 'Control+Alt+Shift+F7', back: 'Control+Alt+Shift+F4', strip: 'Control+Alt+Shift+F8', move: 'Control+Alt+Shift+F5', swap: 'Control+Alt+Shift+F3' };
const EXPECTED = /handler for 'call': Error: (There is no function called constructor|Not one of the helper's own pages)/; // refusals that are tried on purpose
const PLACE = { x: 201, y: 103, width: 1001, height: 701 }; // odd numbers, which a scaled screen has to round
// The game's page about one organization, as the text reader hands it over: two ranks are full, the third is partly filled.
const RANKS = [['CAREER', 468, 74, 44, 10], ['DOSSIER', 554, 74, 50, 10], ['COVALEX', 470, 132, 112, 20], ['NEUTRAL', 468, 160, 54, 9], ['HAULING', 470, 215, 62, 11], ['ROOKIE', 513, 261, 36, 7], ['JUNIOR', 513, 328, 36, 8], ['MEMBER', 513, 398, 42, 8], ['EXPERIENCED', 512, 464, 69, 8]];
const BARS = [[512, 254, 136, 135, -1], [512, 321, 136, 135, -1], [474, 373, 180, 0, -1], [512, 391, 136, 10, 8], [471, 434, 183, 0, -1], [511, 457, 137, 0, -1]];
const PAGE = { type: 'page', ms: 1, screen: { x: 0, y: 0, w: 1280, h: 720 }, words: RANKS.map((word) => [word]), bars: BARS };
// What the stand-in for the game tells: somebody in the pilot's seat of a ship that stands in Area18, with a job that runs out soon.
const place = (...names) => names.map((name) => ({ id: name.toLowerCase(), name }));
const TOLD = {
  game: { state: 'playing', mode: 'SC_Default' }, vehicle: { name: 'Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: true, fuel: 0.9, jumpFuel: 0.8 },
  actor: {
    motion: 'seat', role: 'pilot', money: 214500, crime: 0, food: 0.8, water: 0.7, place: { path: place('Stanton', 'ArcCorp', 'Area18'), law: place('ArcCorp')[0], safe: true },
    job: { revision: 7, details: { title: 'Small cargo haul to Area18', from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium to Area18', done: 2, total: 5, endsAt: Date.now() + 8.5 * 60000 } },
  },
};
const LATER = 198250; // aUEC, just before the helper is closed
const NOTES = 'written while the disk was full';
const LISTEN = '/sc.game.telemetry.v1.GameTelemetryService/TelemetryStream'; // the only thing the game may be asked for
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Waits until something is true and gives it back, or gives up. */
async function until(fn, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(25)) { const got = await fn(); if (got) return got; }
  return null;
}

const PIECE = 8; // letters. Shorter ones turn up by chance
/** Is this word in these bytes, or a piece of it? Its letters can take one byte or two, and stand there as they are, as hex or in base64. */
function holds(bytes, word) {
  const text = bytes.toString('latin1');
  const pieces = Array.from({ length: word.length - PIECE + 1 }, (_, i) => word.slice(i, i + PIECE));
  const base64 = (raw, before) => Buffer.concat([Buffer.alloc(before), raw]).toString('base64').slice(Math.ceil(before * 8 / 6), Math.floor((before + raw.length) * 8 / 6)); // what stands before it and after it changes the letters at both ends
  return pieces.flatMap((s) => [Buffer.from(s), Buffer.from(s, 'utf16le')]).some((raw) => [raw.toString('latin1'), raw.toString('hex'), raw.toString('hex').toUpperCase(), ...[0, 1, 2].map((n) => base64(raw, n))].some((form) => text.includes(form)));
}

if (process.versions.electron) inside(process.env.CHECK_PART); else outside();

// --- From the outside: start, listen, count what is left ---
async function outside() {
  const began = Date.now();
  const from = process.argv.find((a) => a.startsWith('--data='))?.slice(7) ?? path.join(ROOT, 'data');
  if (!fs.existsSync(path.join(from, 'cache', 'uexVersion.json'))) { console.log('There is no saved data to try this with. Start the helper once, then run this again.'); process.exit(1); }
  const temp = require('../temp.cjs')();
  const saved = path.join(temp, 'saved');
  for (const part of ['cache', 'details']) if (fs.existsSync(path.join(from, part))) fs.cpSync(path.join(from, part), path.join(saved, part), { recursive: true });
  const old = path.join(saved, 'cache', 'uexVersion.json');
  fs.writeFileSync(old, JSON.stringify({ ...JSON.parse(fs.readFileSync(old, 'utf8')), savedAt: Date.now() - 30 * 86400000 })); // so there is something to ask for again
  const failed = [];
  const report = (part, { what, ok, detail }) => { if (!ok) failed.push(what); console.log(`${ok ? 'ok    ' : 'FAILED'} ${part}: ${what}${!ok && detail !== undefined ? `, got ${JSON.stringify(detail)}` : ''}`); };
  const apps = [];

  function start(part, data, more = {}) {
    const env = { ...process.env, CHECK_PART: part, CHECK_SAVED: from, CHECK_DONE: path.join(temp, 'done'), HELPER_DATA: data, HELPER_QUIET: '1', ...more };
    delete env.ELECTRON_RUN_AS_NODE;
    const p = child.spawn(require('electron'), ['-r', __filename, ROOT], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const it = { part, p, pids: new Set([p.pid]), code: undefined, ready: false, ends: false, problems: '', printed: '' };
    p.on('exit', (code, signal) => { it.code = signal ?? code; });
    require('node:readline').createInterface({ input: p.stderr }).on('line', (line) => { it.printed += `${line}\n`; if (/error|exception|warning/i.test(line) && !EXPECTED.test(line)) it.problems += `${line}\n`; });
    require('node:readline').createInterface({ input: p.stdout }).on('line', (line) => {
      const [, kind, text] = /^(CHECK|PIDS|READY|ENDS) (.*)$/.exec(line) ?? [];
      if (kind === 'CHECK') report(part, JSON.parse(text));
      if (kind === 'PIDS') for (const pid of JSON.parse(text)) it.pids.add(pid);
      if (kind === 'READY') it.ready = true;
      if (kind === 'ENDS') it.ends = true;
      if (!kind) it.printed += `${line}\n`;
    });
    apps.push(it);
    return it;
  }
  const ended = (it) => until(() => it.code !== undefined, 22000);
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  async function leftovers(it) {
    await until(() => ![...it.pids].some(alive), 6000);
    const left = [...it.pids].filter(alive);
    report(it.part, { what: `nothing it started is left (${it.pids.size} processes)`, ok: it.pids.size > 1 && !left.length, detail: left });
  }

  // The game: a stand-in on a free port, and a folder that is switched on but has no passphrase yet.
  const { randomBytes } = require('node:crypto');
  const key = randomBytes(18).toString('base64url'); // made up anew each time, and never printed
  const game = await require('../game.cjs').standIn({ passphrase: key });
  const listens = path.join(temp, 'listens');
  fs.cpSync(saved, listens, { recursive: true });
  fs.writeFileSync(path.join(listens, 'settings.json'), JSON.stringify({ game: true, gamePort: game.port, strip: true })); // with the step in a corner of the game, because what the game says can change it at any moment
  const now = structuredClone(TOLD);
  const talk = setInterval(() => game.send(now), 50);
  const listen = (part) => start(part, listens, { CHECK_KEY: key, CHECK_PORT: String(game.port) });
  const kept = (name) => { try { return fs.readFileSync(path.join(listens, name)); } catch { return Buffer.alloc(0); } };
  /** What only shows from the outside once the first of the two starts is over. */
  async function whatStays() {
    report('game', { what: 'the line is closed with the window', ok: await until(() => !game.open && !game.lines(), 3000), detail: { open: game.open, lines: game.lines() } });
    report('game', { what: 'the last amount before closing is written down', ok: JSON.parse(kept('book.json').toString() || '{}').coach?.money === LATER });
    const locked = kept('game.key');
    report('game', { what: 'the passphrase is saved, and nobody can read it or a piece of it there', ok: locked.length > 0 && !holds(locked, key) && !holds(Buffer.from(locked.toString(), 'base64'), key), detail: `${locked.length} bytes` });
  }
  /** And what holds for both of them. */
  function whatNever() {
    const files = fs.readdirSync(listens, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(listens, path.join(f.parentPath, f.name))).filter((name) => !/^(cache|details)\b/.test(name));
    const open = files.filter((name) => holds(kept(name), key));
    report('again', { what: 'nor does it stand in any other file, or in anything the helper printed', ok: ['settings.json', 'book.json'].every((name) => files.includes(name)) && !open.length && !apps.some((it) => holds(Buffer.from(it.printed), key)), detail: open });
    report('again', { what: 'the game was only ever asked to tell, and the wrong passphrase was tried once', ok: game.asked.every((a) => a.path === LISTEN && a.length === 0) && game.asked.filter((a) => !a.right).length === 1, detail: game.asked });
  }

  const first = start('first', path.join(temp, 'first'));
  await until(() => first.ready || first.code !== undefined, 15000);
  const second = start('second', path.join(temp, 'first'));
  const away = start('saved', saved);
  const told = listen('game');
  until(() => told.ready || told.code !== undefined, 20000).then(() => { now.actor.money = LATER; });
  await Promise.all([ended(second), ended(away), ended(told)]);
  report('second', { what: 'leaves by itself', ok: second.code === 0, detail: second.code });
  fs.writeFileSync(path.join(temp, 'done'), '');
  await whatStays();
  await until(() => ![...away.pids].some(alive), 6000); // on a busy computer its helpers live a moment longer and hold the cache of the pages
  const back = start('return', saved);
  const again = listen('again');
  until(() => again.ready || again.code !== undefined, 20000).then(() => { clearInterval(talk); game.close(); });
  await Promise.all([ended(first), ended(again), until(() => back.ready || back.code !== undefined, 25000)]);
  whatNever();
  for (const it of [first, away, told, again]) { report(it.part, { what: 'closing the window ends the app', ok: it.code === (it.ends ? 1 : 0), detail: it.code }); await leftovers(it); }
  back.p.kill();
  await ended(back);
  await leftovers(back);
  for (const it of apps) report(it.part, { what: 'no complaints', ok: !it.problems, detail: it.problems.slice(0, 600) });
  for (const it of apps) if (it.code === undefined) { it.p.kill(); await ended(it); } // or their files could not go
  try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Windows may still hold a file */ }
  console.log(`${failed.length ? `${failed.length} FAILED` : 'All fine'}, in ${((Date.now() - began) / 1000).toFixed(1)} seconds`);
  process.exit(failed.length ? 1 : 0);
}

// --- From the inside: loaded before the app's own code ---
function inside(part) {
  const { app, BrowserWindow, globalShortcut, session, shell, screen } = require('electron');
  const { CHECK_KEY: key = '', CHECK_PORT: port } = process.env; // only the two parts about the game have them
  const say = (kind, data = '') => fs.writeSync(1, `${kind} ${JSON.stringify(data).replaceAll(key || '\0', '(the passphrase)')}\n`);
  const check = (what, ok, detail) => say('CHECK', { what, ok: !!ok, detail });
  const began = Date.now();
  setTimeout(() => { check('ends in time', false); app.exit(1); }, 35000).unref(); // the longest part takes about 20 on a computer that is busy with a game
  process.on('uncaughtException', (err) => { check('no errors in the app', false, err.stack); app.exit(1); });
  process.on('unhandledRejection', (err) => check('no errors in the app', false, String(err?.stack ?? err)));

  // The internet: in the first start UEX answers from saved copies, everything else is out of reach.
  const ANSWERS = { game_versions: 'uexVersion', commodities_prices_all: 'uexCommodityPrices', items_prices_all: 'uexItemPrices', terminals: 'uexTerminals', categories: 'uexCategories', commodities: 'uexCommodities' };
  let look; // nothing arrives before the empty window was looked at, however busy the computer is
  const seen = part === 'first' ? new Promise((r) => { look = r; }) : null;
  globalThis.fetch = async (url) => {
    const name = online && ANSWERS[new URL(url).pathname.split('/').pop()];
    await seen;
    await wait(20);
    if (!name) throw new TypeError('fetch failed');
    return Response.json({ status: 'ok', data: JSON.parse(fs.readFileSync(path.join(process.env.CHECK_SAVED, 'cache', `${name}.json`), 'utf8')).data });
  };
  const later = globalThis.setTimeout;
  let online = part === 'first';
  let retry = null; // what is to happen in a minute
  globalThis.setTimeout = (fn, ms, ...rest) => { if (ms === 60000) retry = fn; return later(fn, ms === 1500 ? 10 : ms, ...rest); }; // no pause before the second try

  // The game: only the stand-in is ever called, whatever the helper wants. The player may be in the real one meanwhile.
  const dial = net.connect;
  const calls = []; // [port, line]
  net.connect = (to, ...rest) => { calls.push([String(to.port), String(to.port) === port ? dial.call(net, to, ...rest) : new net.Socket().destroy()]); return calls.at(-1)[1]; };

  // The text reader is the real one, but asking it to look at the screen stops here.
  const spawn = child.spawn;
  let reader = null;
  const asked = [];
  child.spawn = (file, args, options) => {
    const ours = String(args).includes('reader.ps1');
    const p = spawn(file, ours ? [...args, '-ProcessName', 'NoGameHere'] : args, options); // the player may be in the game meanwhile, and only what is told here counts
    if (!ours) return p;
    reader = p;
    const write = p.stdin.write.bind(p.stdin);
    p.stdin.write = (text, ...rest) => { asked.push(String(text).trim()); return /^(scan|again|page|whole)/.test(text) ? true : write(text, ...rest); };
    return p;
  };
  const tells = (what) => reader.stdout.push(`${JSON.stringify(what)}\n`);
  const reading = (why, text) => tells({ type: 'read', why, ms: 1, cursor: { x: 420, y: 412 }, words: text ? [[[text, 400, 400, 180, 24]]] : [] });

  const kill = process.kill;
  process.kill = (pid, ...rest) => { if (pid === process.pid) say('ENDS'); return kill.call(process, pid, ...rest); }; // how the program ends itself. Windows calls that code 1
  const pressed = {}; // what each key would do
  const register = globalShortcut.register.bind(globalShortcut);
  globalShortcut.register = (combo, fn) => { pressed[combo] = fn; return register(combo, fn); };
  const opened = [];
  shell.openExternal = async (url) => { opened.push(url); };
  const levels = new Map(); // how far up a window is kept
  const keepUp = BrowserWindow.prototype.setAlwaysOnTop;
  BrowserWindow.prototype.setAlwaysOnTop = function (on, level, ...rest) { levels.set(this.id, on ? level : null); return keepUp.call(this, on, level, ...rest); };
  /** Any lower and the window goes below the taskbar, which Windows takes down while a game fills the screen. */
  const staysUp = (win) => win.isAlwaysOnTop() && ['pop-up-menu', 'screen-saver'].includes(levels.get(win.id));
  const clickThrough = new Set();
  const ignore = BrowserWindow.prototype.setIgnoreMouseEvents;
  BrowserWindow.prototype.setIgnoreMouseEvents = function (on, ...rest) { if (on) clickThrough.add(this.id); else clickThrough.delete(this.id); return ignore.call(this, on, ...rest); };

  let hidden = 0; // how often a window was hidden. Nothing is ever really shown here
  const hide = BrowserWindow.prototype.hide;
  BrowserWindow.prototype.hide = function () { hidden++; return hide.call(this); };

  const errors = [];
  const made = [];
  app.on('browser-window-created', (_, win) => { made.push(win); win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); }); });
  const seconds = [];
  app.on('second-instance', () => seconds.push(Date.now()));

  const ours = (w) => /^Hauler\'s Handbook(: |$)/.test(w.getTitle()); // behind the name stands the page that is open
  const main = () => BrowserWindow.getAllWindows().find(ours);
  const panel = () => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Hauler\'s Handbook panel');
  const run = (win, code) => win.webContents.executeJavaScript(code, true);
  let given = false; // was the passphrase in an answer to the page
  async function ask(name, ...args) {
    const answer = await run(main(), `window.helper.call(${[name, ...args].map((a) => JSON.stringify(a)).join(', ')})`);
    if (key && JSON.stringify([answer]).includes(key)) given = true;
    return answer;
  }
  const refused = (win, code) => run(win, `Promise.resolve().then(() => ${code}).then(() => null, (e) => String(e.message))`);
  /** All that stands in the window, in one line. */
  const page = async () => (main() ? (await run(main(), 'document.body.innerText').catch(() => '')).replaceAll('\u2060', '').replace(/\s+/g, ' ') : '');
  const lamp = () => run(main(), 'document.querySelector(".lamp")?.getAttribute("aria-label") ?? ""').catch(() => '');
  /** Is there data? The page of a thing that everybody sells says what it brings. */
  const filled = async () => { if (!main() || !await run(main(), '!!document.querySelector("nav .entry")').catch(() => false)) return null; if (!(await page()).includes('Agricium')) await open('sell', { tab: 'worth', id: 'commodity|agricium' }); const text = await page(); return /Agricium/.test(text) && /\d aUEC/.test(text) && text; };
  /** All that the panel says, in one line. Where it stands is up to the look. */
  const words = async () => (panel() ? run(panel(), '(() => { const walk = document.createTreeWalker(document.getElementById("card"), NodeFilter.SHOW_TEXT); const all = []; while (walk.nextNode()) all.push(walk.currentNode.data); return all.join(" ").replace(/\\s+/g, " "); })()') : '');
  const shows = (what, ms = 4000) => until(async () => { const all = await words(); return typeof what === 'string' ? all.includes(what) : what.test(all); }, ms);
  const KEY = /Ctrl\W+Alt\W+Shift\W+F11/; // the one that shows more, as every look may write it
  /** Is the panel in the corner and not beside the mouse, which is in the middle of the view while somebody flies? */
  const inCorner = () => { const spot = panel().getBounds(); const { workArea: room } = screen.getDisplayMatching(spot); return spot.x === room.x + 24 && spot.y > room.y + room.height / 3; };
  // For the parts about the game: how the line to it stands, what the page says, and another page.
  const state = (name) => until(async () => (await ask('game')).state === name, 8000);
  const says = (text) => until(async () => { const all = await page(); return all.includes(text) && all; }, 6000);
  const gone = () => until(async () => { const { now } = await ask('game'); return !now && !/^Connected/.test(await lamp()); }, 4000);
  const open = (screen, params = {}) => run(main(), `import('./frame/nav.mjs').then((m) => { m.go(${JSON.stringify([screen, params])}); })`);
  const pids = () => say('PIDS', [...app.getAppMetrics().map((m) => m.pid), reader?.pid].filter(Boolean));

  const parts = {
    async first() {
      check('the window is there at once and says what is going on', await until(async () => /Getting .*The first time takes about half a minute/.test(await page()), 5000), { after: Date.now() - began, page: (await page()).slice(0, 200) });
      pressed['Control+Alt+K']();
      reading('key', 'Agricium');
      check('and so does the key that shows the panel', await shows('still getting its data'), await words());
      look();
      check('and fills when the data arrives', await until(filled), (await page()).slice(0, 200));
      const { keys } = await ask('hoverStatus');
      const combos = (await ask('settings')).keys;
      check('it says truly which keys it got', Object.keys(combos).join() === Object.keys(FREE).join() && Object.entries(combos).every(([name, combo]) => keys[name] === globalShortcut.isRegistered(combo)), keys);
      check('all its keys are free (if the helper is open, close it first)', Object.values(keys).every(Boolean), keys);
      check('no errors in the window', !errors.length, errors);
      say('READY');
      check('a second start reaches the first', await until(() => seconds.length));
      check('which still has one window', BrowserWindow.getAllWindows().filter(ours).length === 1);
      await until(() => fs.existsSync(process.env.CHECK_DONE), 20000);
    },

    async saved() {
      check('without internet it shows the saved data', await until(filled), (await page()).slice(0, 200));
      const version = async () => (await ask('sources')).find((s) => s.name === 'uexVersion');
      check('and says what could not be refreshed', await until(async () => (await version()).error));
      const soon = await until(() => retry, 2000);
      online = true;
      soon?.();
      check('when nobody answers it tries again in a minute, and is up to date once the internet is back', await until(async () => { const v = await version(); return !v.error && Date.now() - v.savedAt < 20000; }, 4000), await version());
      const { keys, state } = await ask('hoverStatus');
      check('keys that another program has are reported', Object.values(keys).every((ok) => ok === false), keys);
      check('the text reader runs', await until(async () => (await ask('hoverStatus')).state === 'watching'), state);
      await ask('setSettings', { keys: { ...FREE, window: 'Not+A+Key' } });
      check('other keys can be chosen, and a wrong one is reported', Object.entries((await ask('hoverStatus')).keys).every(([name, ok]) => ok === (name !== 'window')) && globalShortcut.isRegistered(FREE.hover), (await ask('hoverStatus')).keys);
      const holdsKeys = () => Object.values(FREE).filter((combo) => globalShortcut.isRegistered(combo)).length;
      await ask('pickKeys', true);
      check('while a box in Settings waits for keys the helper holds none, so all of them reach the box', holdsKeys() === 0, holdsKeys());
      main().emit('blur');
      check('and it has them again at the latest when the player goes back to the game', holdsKeys() === Object.keys(FREE).length - 1 /* the wrong one is not held */ && Object.values((await ask('hoverStatus')).keys).filter(Boolean).length === Object.keys(FREE).length - 1, holdsKeys());
      check('no errors in the window', !errors.length, errors);

      // A reading, as the text reader sends it, up to the price in the panel
      const [cargo] = await ask('search', 'Agricium');
      const price = Math.round((await ask('entry', cargo.id)).sell[0].price).toLocaleString('en-US');
      reading('key', 'Agricium');
      check(`a reading fills the panel with the price (${price})`, await shows(price), await words());
      const seenThrough = async () => { const bits = (await panel().webContents.capturePage()).toBitmap(); return [bits.at(-1), bits.at(bits.length / 2 - 1)]; }; // how solid the last pixel is, in the cut corner, and one halfway down
      check('where the card ends the game shows through', await until(async () => { const [corner, card] = await seenThrough(); return corner === 0 && card > 200; }, 3000), await seenThrough());
      const [ship] = await ask('search', 'Cutlass Black');
      reading('key', ship.name);
      check('for a ship it says what it costs, not what it sells for', await shows(ship.buy.price.toLocaleString('en-US')) && /\bbuy\b/i.test(await words()) && !/\bsell/i.test(await words()), await words());
      reading('key', 'Idris-M');
      check('and for one that no shop has, just that', await shows(/No shop (is )?known/) && !/sell reports|\bbuy\b/i.test(await words()), await words());
      const looksAgain = () => asked.some((a) => a.startsWith('again'));
      check('over another program it looks once, when it is told to, and not again and again', !looksAgain(), asked);
      tells({ type: 'front', game: true, x: 600, y: 400 });
      reading('key', 'Agricium');
      check('over the game the key brings it up to stay, so nobody looks again', await shows(price) && !looksAgain(), asked);
      check('and what the key brought up does not name the key', !KEY.test(await words()), await words());
      await wait(1100); // any sooner and it would count as the same press
      pressed[FREE.scan]();
      const hides = hidden;
      reading('key', 'Agricium');
      check('pressed once more on the same thing, the key takes it away', await until(() => hidden > hides, 4000));
      reading('rest', 'Agricium');
      check('what the mouse rests on is looked at again, whether its name is still there', await shows(price) && await until(looksAgain, 4000), asked);
      check('a card that comes by itself says that the key shows more', await shows(KEY), await words());
      const brief = await words();
      pressed[FREE.scan]();
      reading('key', 'Agricium');
      check('and the key does show more', await until(async () => { const all = await words(); return !KEY.test(all) && all.length > brief.length; }, 4000), { brief, now: await words() });
      await wait(1100);
      pressed[FREE.scan]();
      reading('key', 'Agricium'); // and takes it away again
      await wait(1100);
      asked.length = 0;
      tells({ type: 'key', name: 'scan' }); // Windows kept it back, so only the reader heard it
      check('a press that only the reader hears counts as well', await until(() => asked.includes('scan'), 4000), asked);
      pressed[FREE.scan]();
      check('and the same one from Windows does not count again', asked.filter((a) => a === 'scan').length === 1, asked);
      await wait(1100);
      asked.length = 0;

      // The key where no name is read: at the second place, then in the whole window of the game
      const elsewhere = { cursor: { x: 420, y: 412 }, ms: 1 };
      const press = async (pause = 320) => {
        await wait(pause);
        asked.length = 0;
        pressed[FREE.scan]();
        reading('key', '');
        const second = await until(() => asked.includes('again 0 box'), 4000);
        tells({ type: 'read', why: 'again', box: true, ...elsewhere, words: [] });
        return second;
      };
      const pressFor = async (words) => {
        const second = await press();
        const all = await until(() => asked.includes('whole'), 4000);
        tells({ type: 'read', why: 'whole', ...elsewhere, words });
        return second && all;
      };
      check('where the mouse is on no name, the key looks at the box of the inventory and then everywhere', await pressFor([[['Agricium', 1400, 300, 180, 24]], [['Omnisky III Cannon', 1400, 700, 240, 24]]]), asked);
      check('and lists what it knows there', await shows('Omnisky III Cannon') && (await words()).includes(price), await words());
      const listed = hidden;
      check('pressed once more it takes the list away', await press(1100) && await until(() => hidden > listed, 4000) && !asked.includes('whole'), asked);
      check('and when there is nothing, it says so', await pressFor([]) && await shows('No item, cargo or job name found'), await words());
      tells({ type: 'front', game: true, aims: true, x: 600, y: 400 });
      await pressFor([]);
      check('which stands at the top of the middle while the game hides the mouse', await until(() => {
        const { x, y, width } = panel().getBounds();
        const { bounds: full } = screen.getDisplayNearestPoint(screen.screenToDipPoint({ x: 600, y: 400 }));
        return Math.abs(x + width / 2 - (full.x + full.width / 2)) <= 2 && Math.abs(y - (full.y + full.height * 0.12)) <= 2;
      }, 4000), panel().getBounds());
      tells({ type: 'front', game: false });
      check('the panel takes no clicks and no keyboard, stays on top, and is left out of streams', clickThrough.has(panel().id) && !panel().isFocusable() && panel().isAlwaysOnTop() && !panel().isFocused() && panel().isContentProtected());
      await ask('setSettings', { inStream: true });
      check('unless the player wants it in there', !panel().isContentProtected());
      check('whoever has used the key a few times is not told about it any more', await until(async () => { reading('rest', 'Agricium'); return shows(price, 500); }, 9000) && !KEY.test(await words()) && (await ask('settings')).scanPressed === 3, await words());

      await ask('setSettings', { look: 'price' });
      await ask('showLook');
      const [{ x, y, width }, { workArea: room }] = [panel().getBounds(), screen.getDisplayMatching(main().getBounds())];
      const worn = await run(panel(), 'document.getElementById("look").sheet?.href.split("/").at(-1)');
      check('a look that is picked shows itself at once, on the screen of the window', worn === 'price.css' && /Agricium/.test(await words()) && Math.abs(x + width - (room.x + room.width - 24)) <= 2 && Math.abs(y - (room.y + 24)) <= 2, { worn, x, y, width, room });
      await ask('setSettings', { look: 'slim' });

      await ask('setSettings', { hoverFollow: true });
      reading('key', 'Omnisky III Cannon');
      check('with "hoverFollow" on, the window opens what the panel shows', await until(async () => (await page()).includes('Omnisky III Cannon')), (await page()).slice(0, 200));
      await ask('setSettings', { hoverFollow: false, onTop: true });
      check('"on top" works, over a game that fills the screen too', staysUp(main()));

      for (let i = 0; i < 4; i++) pressed[FREE.hover](); // a key that is held down repeats itself
      check('the hover key turns the panel off and says so, however long it is held', (await ask('settings')).hover === false && asked.includes('auto off') && await shows(/Hover panel off\W+Ctrl\W+Alt\W+Shift\W+F11 still shows it/), await words());
      reading('rest', 'Agricium'); // this one was under way when the key was pressed
      reading('again', 'Agricium');
      await wait(900);
      check('and then it stays off', !(await words()).includes(price) && !(await ask('settings')).hover, await words());
      pressed[FREE.hover]();
      check('and on again', (await ask('settings')).hover === true && asked.includes('auto on') && await shows('Hover panel on'));
      asked.length = 0;
      await wait(320);
      pressed[FREE.scan]();
      check('the key asks for a reading', asked.includes('scan'), asked);

      pressed[FREE.page]();
      check('the page key has the whole screen read, and says so', await shows('Reading the page') && await until(() => asked.includes('page'), 2000) && panel().isContentProtected(), asked);
      tells(PAGE);
      check('and only while it is read streams leave the panel out', await until(() => !panel().isContentProtected(), 2000));
      check('the rank on that page is shown', await shows('1 rank read') && /Covalex, hauling\W+Member/.test(await words()), await words());
      const { ranks, reads } = await ask('you');
      check('and written down', ranks.known === 1 && reads[0]?.page === 'reputation', { ranks, reads });
      await ask('undoRead', reads[0]?.at);
      check('and can be taken back', (await ask('you')).ranks.known === 0);
      asked.length = 0;
      tells({ type: 'front', game: true, aims: false, x: 600, y: 400 });
      tells({ type: 'read', why: 'rest', ms: 1, cursor: { x: 420, y: 412 }, words: [RANKS.slice(2, 3), RANKS.slice(5, 6)] });
      const looks = async () => { const seen = await until(() => asked.includes('page game'), 4000); asked.length = 0; tells(PAGE); return seen; };
      check('with the mouse on that page it is read without a press', await looks() && await looks());
      check('and the rank is written down and shown', await until(async () => (await ask('you')).ranks.known === 1, 3000) && await shows('1 rank read'), await words());
      check('meanwhile streams keep the panel', !panel().isContentProtected());
      tells({ type: 'front', game: false });
      await ask('undoRead', (await ask('you')).reads[0]?.at);
      await wait(700); // or it would count as the same press
      asked.length = 0;
      pressed[FREE.page]();
      await until(() => asked.includes('page'), 2000);
      tells({ type: 'page', problem: 'closed' });
      check('without the game it says that', await shows("The game isn't open"), await words());

      const [timer] = await ask('addTimer', 'Refinery order', 0.02);
      check('a timer that runs out says so over the game', await shows('Refinery order', 9000) && /Time is up/.test(await words()), await words());
      check('in a corner, because the mouse is in the middle of the view while somebody flies', inCorner(), panel().getBounds());
      const [rang] = await ask('timers');
      await ask('removeTimer', timer.id);
      check('and stays in the list until it is taken away', rang?.over === true && (await ask('timers')).length === 0, rang);

      await ask('coachSet', { on: true, asked: true, level: 'new' });
      const step = async () => (await ask('coach')).step;
      const before = await step();
      pressed[FREE.step]();
      pressed[FREE.step](); // a key that is held down repeats itself
      const after = await until(async () => { const now = await step(); return now.id !== before.id && now; }, 3000);
      check('the step key ticks one step off, not two', after?.n === before.n + 1 && await shows(before.title) && /\bDone\b/.test(await words()), { before, after });
      pressed[FREE.strip]();
      check('the other one brings the step into the game and says so', (await ask('settings')).strip === true && await shows('The step comes up in the game'), await words());
      await wait(700);
      pressed[FREE.strip]();
      check('and takes it out again', (await ask('settings')).strip === false && await shows('no longer comes up'), await words());
      await ask('coachSet', { on: true, asked: false }); // as in a new folder: the guide is on, and its questions are open
      await wait(700);
      pressed[FREE.step]();
      check('whoever has not answered the questions of the guide yet is told that, and not to turn it on', await shows('Answer the questions under Guide me'), await words());
      await ask('coachSet', { on: false, asked: true });
      await wait(1300); // or it would count as the same press
      pressed[FREE.step]();
      check('and whoever has turned it off, to turn it on', await shows('Turn on Guide me in the window first'), await words());

      await locked();

      panel().webContents.forcefullyCrashRenderer();
      await until(() => !panel(), 3000);
      reading('key', 'Agricium');
      check('a crashed panel comes back with the next reading', await shows(price));
      main().webContents.forcefullyCrashRenderer();
      check('a crashed window comes back by itself', await until(async () => !main().webContents.isCrashed() && await filled()));

      const blocked = path.join(process.env.HELPER_DATA, 'book.json.tmp');
      const complain = console.error;
      console.error = () => {}; // only while it is made to fail: at any other moment such a complaint has to stand out
      fs.mkdirSync(blocked); // with a folder of that name in the way nothing can be saved, as on a full disk
      check('what can\'t be saved is said', /could not be saved/.test(await refused(main(), `window.helper.call("setNotes", ${JSON.stringify(NOTES)})`)));
      fs.rmdirSync(blocked);
      console.error = complain;

      const { workArea } = screen.getPrimaryDisplay();
      main().setBounds({ ...PLACE, x: workArea.x + PLACE.x, y: workArea.y + PLACE.y });
      fs.writeFileSync(path.join(process.env.HELPER_DATA, 'place.json'), JSON.stringify(main().getBounds()));
    },

    async return() {
      check('it starts with the saved data', await until(filled));
      const was = JSON.parse(fs.readFileSync(path.join(process.env.HELPER_DATA, 'place.json'), 'utf8'));
      check('the window is where it was, at the same size', JSON.stringify(main().getBounds()) === JSON.stringify(was), { was, is: main().getBounds() });
      check('what could not be saved then was saved at the end', (await ask('home')).notes === NOTES, (await ask('home')).notes);
      check('the settings are as they were', staysUp(main()) && (await ask('settings')).keys.scan === FREE.scan);
      check('no errors in the window', !errors.length, errors);
      const works = () => until(async () => (await ask('hoverStatus')).state === 'watching');
      await works();
      pressed[FREE.scan]();
      reader.kill();
      const BROKE = /The screen reader stopped and is starting again\W+Press the key once more/;
      check('when the text reader breaks down, the key that waits for it says so', await shows(BROKE), await words());
      check('and a moment later it works again', await works());
      reading('key', 'Agricium');
      await shows('aUEC');
      reader.once('exit', () => pressed[FREE.scan]());
      reader.kill();
      check('nor is the key silent while there is none', await shows(BROKE), await words());
      await works();
      pids();
      say('READY');
      await wait(20000); // to be killed
    },

    async game() {
      const connect = (text) => run(main(), `{ const field = document.querySelector('input[type="password"]'); field.focus(); field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); }`);
      await until(filled);
      await ask('coachSet', { on: true, asked: true, level: 'new' });
      check('switched on without a passphrase it asks for one', await state('key') && !calls.length, await ask('game'));
      await open('settings', { tab: 'game' });
      check('and there is a field for it', await says('The game needs its passphrase') && await run(main(), `document.querySelector('input[type="password"]').checkVisibility()`), (await page()).slice(0, 200));
      await connect('not the right one');
      check('a wrong one is turned down, and the page says so', await says('The game turned this passphrase down'), await ask('game'));
      await connect(key);
      check('with the right one it connects', await state('playing'), await ask('game'));
      for (const name of ['settings', 'you', 'coach', 'sources']) await ask(name);
      check('and the passphrase stands nowhere on the page, or in an answer to it', !given && !(await run(main(), 'document.documentElement.outerHTML + [...document.querySelectorAll("input")].map((x) => x.value).join()')).includes(key));
      check('a job that runs out soon is called out over the game, in the corner', await shows('minutes left for "Small cargo haul to Area 18"') && inCorner(), await words());
      const card = () => BrowserWindow.getAllWindows().find((w) => w.getTitle() === "Hauler's Handbook step"); const onCard = async () => (card() ? run(card(), 'document.getElementById("strip").textContent') : '');
      await ask('setSettings', { strip: false });
      check('the job they track stands over the game by itself, also with the card switched off', await until(async () => /Deliver 2 more SCU of Agricium to Area 18.*Small cargo haul to Area 18.*you are here/.test(await onCard()), 4000), await onCard());
      pressed['Control+Alt+G']();
      check('the key puts it away for this job and leaves the switch alone', await shows('The job you track is hidden') && (await ask('settings')).strip === false, await words());
      await new Promise((r) => setTimeout(r, 700)); pressed['Control+Alt+G']();
      check('and brings it back', await shows('The job you track comes up in the game'), await words());
      check('streams leave it out as long as nobody wants it in there', card().isContentProtected() && !(await ask('settings')).inStream);
      await ask('setSettings', { inStream: true });
      check('it can be seen in streams, and only its corner counts as long as nobody moved it', !card().isContentProtected() && (await ask('settings')).stripAt === null);
      pressed['Control+Alt+M'](); await until(() => card().isMovable(), 4000);
      check('the move key lets the player grab it', card().isMovable() && card().isFocusable() && /Drag me where you want me/.test(await onCard()), await onCard());
      const { bounds: on } = screen.getDisplayMatching(card().getBounds()); const inPlace = () => { const b = card().getBounds(); const { bounds: now } = screen.getDisplayMatching(b); return Math.abs((b.x - now.x) / (now.width - b.width) - 0.25) < 0.01; }; // the PC that tests may have more than one screen
      card().setBounds({ ...card().getBounds(), x: Math.round(on.x + (on.width - card().getBounds().width) / 4), y: on.y + 200 }); card().emit('moved'); await run(card(), 'document.querySelector("button").click()');
      check('it stays where it was put', await until(async () => (await ask('settings')).stripAt && !card().isMovable() && !card().isFocusable() && !/Drag me/.test(await onCard()) && inPlace(), 4000), [await ask('settings').then((s) => s.stripAt), card().getBounds()]);
      await ask('setSettings', { inStream: false }); check('and streams leave it out for whoever wants that', card().isContentProtected());
      await ask('setSettings', { strip: true, inStream: true, stripAt: null });
      check('the steps of the guide that got them into the pilot seat tick themselves off', await until(() => run(main(), '/ is done, and the \\d steps before it/.test(document.querySelector(".toasts")?.textContent)'), 4000), await ask('coach').then((c) => c.step));
      await open('home');
      const home = await says('214,500 aUEC') ?? '';
      check('the start page shows the place, the money, the CrimeStat, the ship and the job', [/Area 18/, /No CrimeStat/, /Cutlass Black/, /Small cargo haul to Area 18/].every((x) => x.test(home)), (await page()).slice(0, 900));
      const { money, crime, ship, told } = await until(async () => { const you = await ask('you'); return you.told.ship && you.told.money && you; }, 4000) ?? await ask('you');
      check('they are written down as told by the game', money === 214500 && crime === 0 && ship?.name === 'Cutlass Black' && told.live && told.law === 'ArcCorp' && [told.money, told.crime, told.ship].every((at) => at > began), { money, crime, ship, told });
      await open('progress', { tab: 'you' });
      check('and "About you" says so', await says('from the game'), (await page()).slice(0, 600));
      check('no errors in the window', !errors.length, errors);
      say('READY');
      check('it follows what changes', await until(async () => (await ask('game')).now?.money === LATER, 6000), (await ask('game')).now);
    },

    async again() {
      check('it connects by itself, without asking for the passphrase', await state('playing'), await ask('game'));
      check('and the line about the player fills', await says(`${LATER.toLocaleString('en-US')} aUEC`), (await page()).slice(0, 600));
      await ask('setSettings', { game: false });
      check('switched off it hangs up at once, and the lamp says so', await until(() => calls.every(([, line]) => line.destroyed), 2000) && await gone(), await ask('game'));
      await ask('setSettings', { game: true });
      check('switched on again it is back, still without asking', await state('playing'), await ask('game'));
      await until(() => reader?.pid);
      say('READY');
      check('when the game goes away it says so', await state('away') && await gone() && /not answering/.test(await lamp()), await lamp());
      tells({ type: 'front', game: true, x: 600, y: 400 });
      check('a game that has just come to the front gets time to answer, and nobody is told to change an option yet', await state('calling'), await ask('game'));
      check('no errors in the window', !errors.length, errors);
    },
  };

  /** The window shows our own pages and nothing else, and web pages get no hold of the app. */
  async function locked() {
    for (const win of [main(), panel()]) {
      const p = win.webContents.getLastWebPreferences();
      check(`${win === main() ? 'window' : 'panel'}: sandboxed, separate from the app's code, no Node`, p.sandbox && p.contextIsolation && !p.nodeIntegration && p.webSecurity !== false && await run(win, 'typeof require + typeof process + typeof module') === 'undefinedundefinedundefined', p);
    }
    const home = main().webContents.getURL();
    const windows = BrowserWindow.getAllWindows().length;
    await run(main(), 'location.href = "https://example.com/"; window.open("https://example.com/"); const a = document.createElement("a"); a.href = "https://example.com/"; a.target = "_blank"; document.body.append(a); a.click(); a.remove(); true');
    await wait(300);
    check('no going to other pages, no new windows', main().webContents.getURL() === home && BrowserWindow.getAllWindows().length === windows && !opened.length, { now: main().webContents.getURL(), opened });
    check('links open in the browser only when they are on the list', await ask('openLink', 'https://starcitizen.tools/Area_18') === true && await ask('openLink', 'https://example.com/') === false && await ask('openLink', 'file:///C:/Windows/System32/calc.exe') === false && opened.join() === 'https://starcitizen.tools/Area_18', opened);
    check('only known functions can be called', /no function/.test(await refused(main(), 'window.helper.call("constructor")')));
    const strange = new BrowserWindow({ show: false, webPreferences: { preload: path.join(ROOT, 'src', 'preload.js'), sandbox: true, contextIsolation: true } });
    await strange.loadURL('data:text/html,<p>somebody else</p>');
    check('other pages get no answer', /own pages/.test(await refused(strange, 'window.helper.call("settings")')));
    strange.destroy();
    check('web pages may not use the camera, the place or notifications', await run(main(), 'Notification.requestPermission()') === 'denied');
  }

  app.whenReady().then(async () => {
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_, answer) => answer({ cancel: true }));
    if (part === 'second') { await wait(3000); check('makes no window of its own', false, made.length); return; } // it should be gone by now
    await until(main);
    main().on('close', pids);
    try { await parts[part](); } catch (err) { check('the check itself runs', false, err.stack); }
    check(port ? 'only the stand-in for the game was called' : 'no game was called', calls.length > 0 === !!port && calls.every(([to]) => to === port), calls.map(([to]) => to));
    check('it stayed hidden', !BrowserWindow.getAllWindows().some((w) => w.isVisible()));
    main()?.close();
  });
}
