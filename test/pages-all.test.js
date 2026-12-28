'use strict';
// What holds for every page of the window, whoever made it. Each page has tests of its own beside this file.
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const { pathToFileURL } = require('node:url');
const T = process.env.HERE ?? __dirname; const { open, skip, words } = require(path.join(T, 'page.cjs')); const { PLACES } = require(path.join(T, 'addresses.cjs')); const { faults, count } = require(path.join(T, 'faults.cjs'));
const SRC = path.join(T, '..', 'src'); const ui = (name) => import(pathToFileURL(path.join(SRC, 'ui', name)).href); const num = (n) => Math.round(n).toLocaleString('en-US');

/** Every page once, as somebody sees it who plays: what is wrong with it, how much there is to read, what it asked the service for. */
let round = null; const all = () => round ??= (async () => {
  const seen = []; for (const p of PLACES) {
    try { const page = await open(p.address, { game: 'playing' }); seen.push({ ...p, waits: page.waits, faults: page.root ? faults(page) : [], count: page.root ? count(page.root) : 0, asked: page.asked.map(([name]) => name), given: page.root ? page.module.draw(page.view, page.data) : null }); } catch (err) { seen.push({ ...p, faults: [['fails', err.message]], count: 0, asked: [], given: null }); }
  } return seen;
})();
const none = async (...kinds) => { const bad = (await all()).flatMap((p) => p.faults.filter(([kind]) => kinds.includes(kind)).map(([, what]) => `${p.name}: ${what}`)); assert.deepEqual(bad, []); };

test('every page opens, with one answer and at most one main button, and everything to press has a name', { skip }, async () => {
  const seen = await all(); assert.ok(seen.length > 80, `${seen.length} pages`); await none('fails', 'nothing', 'broken', 'h1', 'main', 'nameless', 'title', 'empty');
});
test('no page has a search field of its own', { skip }, () => none('own search'));
test('under 200 words', { skip }, async () => { // in two columns 250, of which the frame has 25. What is more folds away by itself (fit() in frame/page.mjs), but a page that leaves that to it hides something the player came for
  assert.deepEqual((await all()).filter((p) => p.count > (['sell-routes', 'sell-loops', 'sell-along', 'mine-loops', 'jobs-money', 'ships-pays'].includes(p.page) ? 400 : p.page === 'progress-goal' ? 260 : 250) - 25) /* the player asked for all trade runs side by side, with every number, and for the name of the shop wherever something is bought */.map((p) => `${p.name}: ${p.count}`), []);
});
test('every price has its age', { skip }, () => none('ageless'));
test('nothing says 0 or null for not known', { skip }, () => none('junk'));
test('every word is one this window uses', { skip }, () => none('words'));

test('every address of today opens something', { skip }, async () => {
  const { renew, seat, VIEWS } = await ui('frame/doors.mjs'); const { api } = await open(['home', {}]); const views = new Set(VIEWS.map((v) => v.page)); const found = []; const files = fs.readdirSync(path.join(SRC, 'data', 'coach')).map((f) => [f, JSON.parse(fs.readFileSync(path.join(SRC, 'data', 'coach', f), 'utf8'))]);
  const walk = (x, from) => { if (Array.isArray(x)) for (const y of x) walk(y, from); else if (x && typeof x === 'object') { if (x.go && typeof x.go === 'object') { const { screen, params, ...rest } = x.go; found.push([from, screen, params ?? rest]); } for (const y of Object.values(x)) walk(y, from); } }; for (const [f, x] of files) walk(x, f); walk((await api.goals()).builtIn ?? [], 'goals'); assert.ok(found.length > 150, `${found.length} addresses`);
  const lost = []; const searches = new Set(); for (const [from, screen, params] of found) { const [s, p] = renew(screen, params); const { page } = seat(s, p); if (!views.has(page)) lost.push(`${from}: ${screen} ${JSON.stringify(params)} leads to ${page}`); if (s === 'jobs' && p.q) searches.add(p.q); }
  for (const q of searches) if (!(await api.missions({ q, mine: 'all', limit: 1 })).total) lost.push(`no job is found for "${q}"`); assert.deepEqual(lost, []);
});

test('a job of a board never says F1', { skip }, async () => {
  const { api } = await open(['home', {}]); const jobs = (await api.missions({ limit: 2000 })).rows.filter((r) => r.at !== 'mobi'); const kinds = [...new Set(jobs.map((r) => r.at))]; assert.ok(kinds.length > 1, kinds.join());
  for (const at of kinds) for (const { uuid, title } of jobs.filter((r) => r.at === at).slice(0, 3)) { const page = await open(['jobs', { id: uuid }]); assert.ok(page.big, title); assert.doesNotMatch(page.ear, /\bF1\b/, `${title} (${at})`); }
});

test('one shop, one refinery, one sum', { skip }, async () => {
  const at = { game: 'playing' }; const { api } = await open(['home', {}], at); const said = async (address) => { const page = await open(address, at); return `${page.big} ${page.ear}`; }; const has = (text, what, where) => assert.ok(text.includes(what), `${where} does not say "${what}": ${text.slice(0, 260)}`);
  const id = async (name, kind) => (await api.search(name)).find((r) => r.kind === kind && r.name.includes(name)).id;
  for (const [name, ...where] of [['MISC Fortune', ['mine', { tab: 'wrecks' }]], ['ROC', ['mine', { tab: 'start', way: 'roc-mining' }], ['jobs', { tab: 'ways', way: 'roc-mining' }]]]) {
    const ship = await api.ship(await id(name, 'ship')); const rent = ship.rentPick; assert.ok(rent?.price, `${name}: ${JSON.stringify(rent)}`); for (const a of [['ships', { id: ship.id }], ...where]) has(await said(a), num(rent.price), `${JSON.stringify(a)} for renting the ${name}`);
  }
  const load = [{ id: 'commodity|recycled material composite', scu: 16 }]; const mine = await open(['mine', { tab: 'sell' }], at); const sum = mine.big.match(/[\d,]+/)[0]; const plan = await api.sellAll(load, { legalOnly: true }); assert.equal(num(plan.single.pay), sum, 'the page of the miner and "Sell what I have" name the same sum');
  const gold = await open(['mine', { tab: 'refine', key: 'gold', scu: 32 }], at); const refinery = gold.big.match(/at ([A-Z]{3}-L\d|[A-Z]\w+)/)?.[1] ?? gold.text.match(/At ([A-Z]{3}-L\d)/)?.[1]; assert.ok(refinery, gold.big); has(await said(['sell', { tab: 'worth', id: 'commodity|gold ore' }]), refinery, 'the page of the ore');
});

test('legal only is one switch', { skip }, async () => {
  for (const address of ['jobs', 'settings']) { const page = await open(address, { settings: { legalOnly: true } }); await page.press('Legal only'); assert.deepEqual(page.calls('setSettings').at(-1), [{ legalOnly: false }], address); }
  const off = { settings: { legalOnly: false } }; const page = await open(['jobs', { mine: 'all', q: 'Nine Tails' }], off); const rows = page.root.querySelectorAll('.list .row'); assert.ok(rows.length); const { api } = page; const unlawful = new Map((await api.missions({ q: 'Nine Tails', limit: 500 })).rows.map((r) => [r.title, r.illegal]));
  for (const r of rows) { const title = [...unlawful.keys()].find((t) => words(r).startsWith(t)); if (title && unlawful.get(title)) assert.match(words(r, true), /illegal/i, title); }
});

test('one job is named once', { skip }, async () => {
  for (const options of [{}, { game: 'playing' }, { who: 'new' }, { guided: true }]) {
    const jobs = await open('jobs', options); const { api } = jobs; const best = await api.bestJobs?.({}); const name = best?.answer?.title ?? best?.rows?.[0]?.title; assert.ok(name, JSON.stringify(options));
    assert.ok(jobs.ear.includes(name), `Jobs names "${name}" ${JSON.stringify(options)}: ${jobs.ear.slice(0, 300)}`); const home = await open('home', options); if (/Best job|A first job|job for you/.test(home.ear)) assert.ok(home.ear.includes(name), `Home names another job than "${name}" ${JSON.stringify(options)}`);
  }
});

test('with the keyboard alone', { skip }, async () => {
  const jobs = await open('jobs', { game: 'playing' }); const second = jobs.root.querySelectorAll('.list .row a, .list a.row, .list button')[1]; assert.ok(second); second.focus(); await jobs.key('Enter'); assert.ok(jobs.went.id, 'Enter on a row opens the job'); const { id } = jobs.went;
  const job = await open(['jobs', { id }]); job.reach('I have done it'); await job.key('Enter'); const [ids, on] = job.calls('setDid').at(-1); assert.deepEqual([[ids].flat(), on], [[id], true]); assert.ok(job.note.undo, 'it can be taken back');
  const rocks = await open(['mine', { tab: 'scanner' }]); await rocks.type('Your scanner shows', '8600'); assert.match(rocks.big, /2 rocks/);
  const refine = await open(['mine', { tab: 'refine', key: 'gold', scu: 32 }]); refine.reach('Cormack'); await refine.key('Enter'); assert.match(refine.ear, /Cormack/);
});

test('news do not steal a press', { skip }, async () => {
  const page = await open('jobs', { game: 'playing' }); const list = () => page.root.querySelectorAll('.list .row').map((r) => words(r).slice(0, 40)); const before = list(); const row = page.root.querySelectorAll('.list a, .list button')[2]; row.focus(); const name = page.focus;
  await page.news('game', page.states.playing); assert.equal(page.focus, name, 'the focus stays on the row'); assert.deepEqual(list(), before, 'no row moves away under the mouse');
});

test('a part that breaks takes nothing else with it', { skip }, async () => {
  const { REGIONS, lay } = await ui('frame/page.mjs'); const whole = []; for (const p of await all()) if (p.given) for (const region of REGIONS) for (const [i, part] of [p.given[region] ?? []].flat(Infinity).entries()) if (part && typeof part !== 'function') whole.push(`${p.name}: part ${i + 1} of "${region}" is drawn before the frame can watch over it`); assert.deepEqual(whole, []);
  const quiet = console.error; console.error = () => {}; try { for (const p of (await all()).filter((x) => x.given)) for (const region of REGIONS) { const parts = [p.given[region] ?? []].flat(Infinity).filter(Boolean); if (parts.length < 2) continue; const torn = lay({ ...p.given, [region]: [() => { throw new Error('torn'); }, ...parts.slice(1)] }); assert.equal(torn.querySelectorAll('.broken').length, 1, `${p.name}, ${region}`); break; } } finally { console.error = quiet; }
});

test('nothing goes into the game', { skip }, async () => {
  const files = fs.readdirSync(SRC, { recursive: true }).filter((f) => /\.(m?js|ps1|html|json)$/.test(f)).map((f) => [f, fs.readFileSync(path.join(SRC, f), 'utf8')]);
  const NEVER = /SendInput|SendKeys|keybd_event|mouse_event|SetCursorPos|PostMessage|SendMessage|ReadProcessMemory|WriteProcessMemory|OpenProcess|CreateRemoteThread|sendInputEvent|robotjs|TriggerGameAction|ListTriggerableActions|global\.ini|user\.cfg|loginData/; assert.deepEqual(files.filter(([, text]) => NEVER.test(text)).map(([f, text]) => `${f}: ${NEVER.exec(text)[0]}`), []);
  const { api } = await open(['home', {}]); const main = files.find(([f]) => f === 'main.js')[1]; const known = (name) => typeof api[name] === 'function' || new RegExp(`\\b${name}\\b`).test(main); const asked = new Set((await all()).flatMap((p) => p.asked)); for (const [f, text] of files) if (/^ui[\\/](pages|parts|frame)/.test(f)) for (const [, name] of text.matchAll(/\bcall\('(\w+)'/g)) asked.add(name); assert.deepEqual([...asked].filter((name) => !known(name)), [], 'a page asks for something nobody answers');
});

test('states', { skip }, async () => {
  const wrong = []; for (const [state, options] of Object.entries({ 'nothing told': { who: 'new' }, 'first load': { who: 'new', lists: 'coming' }, 'site down': { lists: 'down' } })) for (const p of PLACES) {
    try { const page = await open(p.address, options); if (!page.root) { if (!page.waits) wrong.push(`${p.name}, ${state}: an empty window`); continue; } for (const [kind, what] of faults(page)) wrong.push(`${p.name}, ${state}: ${kind}, ${what}`); } catch (err) { wrong.push(`${p.name}, ${state}: ${err.message}`); }
  } assert.deepEqual(wrong, []);
});
