'use strict';
// Opens one page of the new window without a window, for the tests of the pages: the real page file, the real parts, the real service on the sample data at its own time. Nothing is fetched, no game is needed.
//
//   const { open } = require('./page.cjs');
//   const page = await open('sell?tab=worth&id=commodity|agricium', { game: 'playing' });
//   assert.match(page.big, /12,000/); await page.press('Add to goals'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goals' });
//
// An address may also be ['sell', { tab: 'worth' }]. Options:
//   who:   'sample' (Cutlass Black, 214,500 aUEC, in Area 18, 5 ranks known) or 'new' (has told the helper nothing)
//   game:  'off' (as saved), 'playing', 'rough', 'menu', 'away' … see ui/stage.cjs      lists: 'here', 'coming', 'lost', 'down'
//   guided: true turns Guide me on      form: 'tall', 'wide', 'narrow'      settings: { … } over those that are saved
//   before: async (api) => { … } does something with the service first, for example adds a goal
//   answers: { name: (…args) => answer } stands in for a call of the service: for a case the sample data does not have
//   module: a page module in place of the file that belongs to the address
// Where the sample data lies says HELPER_SAMPLE, else it is looked for beside this copy. Without it these tests are left out (see `skip`).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const dom = require('./dom.cjs');
const { document } = dom;

const DATA = [process.env.HELPER_SAMPLE, path.join(__dirname, '../../look/window/data-copy')].find((d) => d && fs.existsSync(path.join(d, 'cache'))) ?? null;
/** For test(…, { skip }): the pages can only be tested where the sample data is. */
const skip = DATA ? false : 'HELPER_SAMPLE names no folder with saved data';
const ui = (name) => import(pathToFileURL(path.join(__dirname, '..', 'src', 'ui', name)).href);
const tick = () => new Promise(setImmediate);

// Clocks of a page never keep a test file running. What waits less than a second (a field that sends after 300 ms) can be hurried.
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, setInterval: globalThis.setInterval }; const waiting = new Map();
globalThis.setTimeout = (fn, ms = 0, ...args) => { const t = real.setTimeout(() => { waiting.delete(t); fn(...args); }, ms); if (ms > 0) t.unref(); if (ms <= 1000) waiting.set(t, () => fn(...args)); return t; };
globalThis.clearTimeout = (t) => { waiting.delete(t); real.clearTimeout(t); };
globalThis.setInterval = (...a) => real.setInterval(...a).unref();
const hurry = () => { for (const [t, run] of [...waiting]) { real.clearTimeout(t); waiting.delete(t); run(); } };

// --- Services: one for all tests that do not write anything ---
const kept = new Map(); const folders = [];
process.on('exit', () => { for (const dir of folders) try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* the next cleaning of the temp folder takes it */ } });
const notes = (dir) => ['book.json', 'settings.json'].map((f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8').replace(/\b1\d{12}\b/g, 'at'); } catch { return null; } }).join('\n'); // the beat of the stage writes every second when the game last said something, and that changes nothing
const WRITES = /^(add|remove|set[A-Z]|start[A-Z]|tick|pin|coach(Set|Step|Money|Jump)|follow$|unfollow|forget|restore|undo|shelf|step|game[A-Z]|hangarSeen|refresh|send[A-Z]|check[A-Z])/;
async function service(options) {
  const { before, ...rest } = options; const key = JSON.stringify(rest); const old = kept.get(key);
  if (old && !before && !old.dirty && notes(old.dir) === old.notes) { kept.delete(key); kept.set(key, old); return old; }
  if (old) { away(old); kept.delete(key); }
  const dir = require('./ui/room.cjs')(); folders.push(dir); const quiet = console.error; console.error = (...a) => { if (!/Error: site is down|UserVault|did not come back/.test(String(a[0]))) quiet(...a); };
  const st = await require('./ui/stage.cjs').stage({ data: DATA, dir, ...rest }); console.error = quiet; if (before) await before(st.api);
  Object.assign(st, { dir, dirty: !!before, notes: notes(dir) }); kept.set(key, st); lighter(); return st;
}
/** Only the last few services stay: many files of tests run side by side on one PC. The lists of the others are second names of the sample's files, and Windows allows a file only 1,023 of them. */
const MOST = 4;
function away(st) { st.close(); try { fs.rmSync(path.join(st.dir, 'cache'), { recursive: true, force: true }); } catch { /* the end of the process takes it */ } }
function lighter() { for (const [key, st] of [...kept].slice(0, -MOST)) { away(st); kept.delete(key); } }

// --- Reading what stands there ---
const tidy = (text) => text.replace(/[\s ]+/g, ' ').replace(/ ([,.;:!?)])/g, '$1').replace(/\( /g, '(').trim();
/** All words of an element that are seen in this form of the window. ear: those for the screen reader too. */
function words(el, ear = false) {
  if (!el) return ''; const out = []; const go = (n) => { if (n instanceof dom.Text) { out.push(n.data); return; } if (dom.unseen(n) || (!ear && n.matches('.unseen, defs, title'))) return; const block = !['b', 'span', 'small', 'em', 'i', 'a', 'kbd', 'strong', 'tspan'].includes(n.localName); if (block) out.push(' '); for (const k of n.childNodes) { go(k); if (k instanceof dom.Element) out.push(' '); } };
  go(el); if ('value' in el && el.matches('input, textarea')) out.push(el.value || el.placeholder); return tidy(out.join(''));
}
const name = (el) => el.getAttribute('aria-label') || words(el, true);
const seen = (root, css) => root.querySelectorAll(css).filter((el) => el.checkVisibility());
const PRESS = 'a[href], button, summary, label, [role="switch"], [role="tab"], [role="radio"], [role="checkbox"], [role="option"]';

let modules = null;
async function open(address, { who = 'sample', game = 'off', lists = 'here', guided = null, form = 'tall', settings = {}, before = null, answers = {}, module: given = null } = {}) {
  assert.ok(DATA, skip); dom.clean(); dom.install({ form }); waiting.clear();
  const st = await service({ who, game, lists, guided, settings, before }); const { api } = st;
  const asked = []; const toasts = []; const asks = []; const opened = []; const copied = []; let busy = 0; let broke = null; const heard = [];
  globalThis.window = Object.assign(globalThis, { helper: {
    call(call, ...args) {
      asked.push([call, ...args]); if (WRITES.test(call)) st.dirty = true; busy++;
      return (async () => { try { await tick(); const fn = answers[call] ?? api[call] ?? { card: st.service.card, hoverStatus: () => ({ state: 'watching', message: '', on: true, keys: { window: true, hover: true, scan: true, page: true, step: true, strip: true }, seen: [] }), restartHover: () => null, pickKeys: () => null, showLook: () => null, openLink: (url) => { opened.push(url); return true; }, copy: (text) => { copied.push(text); }, openFolder: () => null, background: () => null, sizes: () => [1, 1.25, 1.5].map((size) => ({ size, off: null })) }[call]; if (!fn) throw new Error(`There is no function called ${call}`); return structuredClone(await fn(...structuredClone(args)) ?? null); } finally { busy--; } })();
    },
    on: (event, fn) => heard.push([event, fn]), panelSize() {},
  } });
  modules ??= await Promise.all(['parts/base.mjs', 'parts/say.mjs', 'frame/page.mjs', 'frame/nav.mjs', 'frame/doors.mjs', 'frame/known.mjs', 'frame/lists.mjs'].map(ui)); const [base, say, frame, nav, , knows, rules] = modules;
  say.setNow(st.now()); const under = document.createElement('div'); under.className = 'under'; document.body.append(under);

  let boot = await api.boot(); let sources = await api.sources(); let on = null; let drawing = Promise.resolve(); let turn = 0;
  const settled = async () => { for (let calm = 0; calm < 4; calm = busy ? 0 : calm + 1) await tick(); await drawing; for (let calm = 0; calm < 3; calm = busy ? 0 : calm + 1) await tick(); if (broke) { const err = broke; broke = null; throw err; } };
  /** What the frame knows about the player: the same known() as in frame/app.mjs. */
  async function known() {
    const { settings } = boot; const [game, you, hold, starts] = await Promise.all([(answers.game ?? api.game)(), (answers.you ?? api.you)(), (async () => (settings.shipId ? (await api.ship(settings.shipId))?.cargo ?? null : null))().catch(() => null), api.starts({ any: true })]);
    return knows.known({ game, you, settings, hold, bodies: new Set(starts.filter((s) => s.around).map((s) => s.name)) });
  }
  const functions = {
    call: nav.call, go: nav.go, back: nav.back, stay: nav.stay, again: () => nav.again(), redraw: () => show(false), set(patch) { nav.stay(patch); nav.again(); },
    toast(text, more = {}) { toasts.push({ words: base.heard(text), ...more }); return document.createElement('i'); }, ask(fact) { asks.push(fact); return Promise.resolve(false); }, search(text) { page.searched = text ?? ''; },
    guide: (is) => nav.call('coachSet', { on: is, asked: true }), letters: (percent) => nav.call('setSettings', { letters: percent / 100 }), async follow(what) { if (!boot.settings.strip && what?.kind !== 'answer') await nav.call('setSettings', { strip: true }); return nav.call('follow', what); }, unfollow: (what) => nav.call('unfollow', what), followed: () => nav.call('followed'),
    missing: (list) => rules.missing(list, sources), lately: nav.lately, async copy(text) { await nav.call('copy', String(text)); functions.toast(`Copied: ${text}`); },
    speak: async (texts) => { page.spoken = [texts].flat(); return true; }, quiet() { page.spoken = null; }, canSpeak: () => true, speaks: true, get size() { return boot.settings.letters || 1; },
  };
  Object.assign(base.doors, { go: nav.go, back: nav.back, toast: functions.toast, ask: functions.ask, out: (url) => opened.push(url), explains: base.doors.explains ?? ((word) => `What ${word} means.`) });

  function show(fresh) { const { stop, module, view, data } = on; view.form = form; const made = frame.drawn(module, view, data, { memory: stop.memory, hung: stop.seat, again: functions.again }); stop.name = made.name ?? made.title; const old = under.querySelector(':scope > main'); if (old) { const back = base.keeping(under); old.replaceWith(made.el); if (!fresh) back(made.el); } else under.append(made.el); Object.assign(page, made); return made; }
  async function draw(stop, { fresh }) {
    const mine = ++turn; if (on && stop.seat.page !== on.stop.seat.page && !page.follows) return;
    const module = given ?? await ui(`pages/${stop.seat.page}.mjs`); if (module.old) { on = null; return; }
    boot = await api.boot(); sources = await api.sources(); const coach = await api.coach();
    const view = frame.viewOf({ screen: stop.screen, params: stop.params, me: await known(), settings: boot.settings, guided: !!(coach.on && coach.asked), frame: functions }); let data = null;
    const missing = (typeof module.lists === 'function' ? module.lists(stop.params, stop.screen) : module.lists ?? []).some((list) => functions.missing(list)); if (missing) { page.waits = true; return; }
    data = structuredClone(await module.load?.(view) ?? {}); if (mine !== turn) return; on = { stop, module, view, data }; show(fresh);
  }
  const root = () => under.querySelector(':scope > main');
  const pressables = (inside) => seen(inside, PRESS);
  const found = (label, inside) => { const all = pressables(inside); const by = (fit) => all.filter(fit); const exact = by((b) => words(b) === label || b.getAttribute('aria-label') === label || words(b, true) === label); return exact.length ? exact : by((b) => words(b).startsWith(label)); };

  const page = {
    /** false: the page file stands on a list that is not there, so the frame says so and the page is not drawn. */
    waits: false,
    /** true: a press that leads to another page draws that page too. Else only `went` tells where it would lead, so a test stays with its own page. */
    follows: false,
    get root() { return root(); },
    /** The one answer: all words of the heading of the first order. */
    get big() { return words(root()?.querySelector('h1')); },
    /** The words of the one filled button, null when there is none. */
    get main() { const b = root() && seen(root(), '.main')[0]; return b ? words(b) : null; },
    /** Everything one sees, one line. Closed folds, what is for another form of the window and what is only for the ear are not in it. */
    get text() { return words(root()); },
    /** The same with the words for the screen reader. */
    get ear() { return words(root(), true); },
    /** How many words stand there. What the frame shows around the page comes on top (about 25). */
    get count() { return page.text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length; },
    /** One region of the grid: head, left, third, right, cards, foot. */
    region: (r) => words(root()?.querySelector(`.r-${r}`)),
    /** The card, block or fold with this title. */
    part(title) { const h = root() && seen(root(), 'h2, h3, .head').find((x) => words(x).startsWith(title)); return h ? words(h.closest('.card, .block, .fold, .form, section') ?? h.parentElement) : null; },
    /** The rows of all lists, or of the list with this key. */
    rows: (key = null) => (root() ? seen(root(), key ? `[data-key="${key}"] .row` : '.row').map((r) => words(r)) : []),
    /** The rows of the first table, each a list of cells. */
    get table() { const t = root()?.querySelector('table'); return t ? t.querySelectorAll('tbody tr').map((r) => r.children.filter((c) => c.checkVisibility()).map((c) => words(c))) : null; },
    /** The tabs of the area, and which one is lit. */
    get tabs() { return root() ? seen(root(), '.page-tabs [role="tab"]').map((t) => words(t)) : []; }, get tab() { return words(root()?.querySelector('.page-tabs [aria-selected="true"]')); },
    /** The names of everything that can be pressed now. */
    get presses() { return root() ? pressables(root()).map(name) : []; },
    /** Presses that lead to another page, as [name, address] cannot be read off the page: press them and look at `went`. */
    get went() { const { screen, params } = nav.here(); return { screen, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v != null)) }; },
    /** Every call of the service so far: [name, ...arguments]. `calls('addGoal')` gives those of one name. */
    asked, calls: (call) => asked.filter(([n]) => n === call).map(([, ...args]) => args),
    /** The words of the last short note, and the note itself with its `undo` and `button`. */
    get said() { return toasts.at(-1)?.words ?? null; }, get note() { return toasts.at(-1) ?? null; },
    /** The facts (ship, money, place, crime) whose small window was asked for. Web addresses that were opened. */
    asks, opened,
    /** Texts that were put on the clipboard. What is read aloud now, null when it is quiet. */
    copied, spoken: null,
    /** The small window that is open, in words. null when there is none. */
    get small() { const p = document.querySelector('.pop:popover-open'); return p ? words(p) : null; },
    get focus() { return document.activeElement === document.body ? null : name(document.activeElement); },
    get data() { return on?.data; }, get view() { return on?.view; }, get module() { return on?.module; }, api, now: st.now, states: st.states,
    settled,
    /** Presses the button, link, row, tab or switch with these words (the whole of them, else their beginning). In an open small window first. nth: the how manieth of them. */
    async press(label, { nth = 0, inside = null } = {}) {
      const places = inside ? [inside] : [document.querySelector('.pop:popover-open'), root()].filter(Boolean); const all = places.flatMap((p) => found(label, p)); const b = all[nth];
      assert.ok(b, `There is nothing to press called "${label}"${nth ? ` for the ${nth + 1}th time` : ''}. There is: ${places.flatMap(pressables).map(name).join(' | ')}`);
      if (b.matches('button, a')) b.focus({ focusVisible: false }); b.click(); await settled(); hurry(); await settled(); return b;
    },
    /** Types into the field with this name and lets it tell the page. enter: false leaves out the key Enter. */
    async type(label, value, { enter = true } = {}) {
      const all = [document.querySelector('.pop:popover-open'), root()].filter(Boolean).flatMap((p) => seen(p, 'input, textarea')); const box = all.find((x) => name(x) === label) ?? all.find((x) => name(x).startsWith(label)); assert.ok(box, `There is no field called "${label}". There is: ${all.map(name).join(' | ')}`);
      box.focus(); box.value = String(value); box.dispatch('input'); if (enter) box.dispatch('keydown', { key: 'Enter' }); await settled(); hurry(); await settled(); return box;
    },
    /** A key on what has the focus: key('ArrowDown'), key('Escape'). */
    async key(key, more = {}) { const el = document.activeElement; el.dispatch('keydown', { key, ...more }); if (key === 'Enter' && el.matches('button, a[href]')) el.click(); await settled(); hurry(); await settled(); },
    /** Puts the focus on something that can be pressed. */
    reach(label) { const [b] = found(label, root()); assert.ok(b, `There is nothing called "${label}"`); b.focus(); return b; },
    /** What the search offers for a text on this page: find() of the page file. */
    find: (text) => on.module.find?.(text, on.view, on.data) ?? null,
    /** News from the app: news('game', page.states.playing), news('book'). The page hears of the game itself first (live), and of a page the key read (news('page', { ok, title }), read), as in the frame. */
    async news(event, data) { if (!{ page: on.module.read, game: on.module.live }[event]?.(data, on.view, on.data)) nav.again(); await settled(); },
    /** Asks the page anew, as after a change. */
    async again() { nav.again(); await settled(); },
    /** The same page in another form of the window. */
    async turn(to) { form = to; dom.install({ form: to }); show(false); await settled(); },
    async back() { nav.back(); await settled(); },
  };
  const [screen, params] = typeof address === 'string' ? [address.split('?')[0], Object.fromEntries(new URLSearchParams(address.split('?')[1] ?? ''))] : base.address(address);
  nav.start((stop, how) => { drawing = draw(stop, how).catch((err) => { broke = err; }); }, () => 0, [screen, params]);
  await settled(); return page;
}

/** The parts alone, without a page: const { show, words, press, ...parts } = await alone(); show(parts.bars({ … })). */
async function alone({ form = 'tall', at = require('./ui/stage.cjs').SAMPLE } = {}) {
  dom.clean(); dom.install({ form }); globalThis.window = Object.assign(globalThis, { helper: { call: async () => null, on() {}, panelSize() {} } }); const parts = await ui('parts/index.mjs'); parts.setNow(at); const went = []; Object.assign(parts.doors, { go: (a) => went.push(a) });
  return { ...parts, went, document, words, settle: async () => { for (let i = 0; i < 4; i++) await tick(); hurry(); for (let i = 0; i < 4; i++) await tick(); }, show(el) { document.body.replaceChildren(...[el].flat(Infinity).filter(Boolean)); return el; }, press(label, inside = document.body) { const b = seen(inside, PRESS).find((x) => words(x) === label || x.getAttribute('aria-label') === label || words(x).startsWith(label)); assert.ok(b, `There is nothing to press called "${label}"`); b.click(); return b; } };
}
module.exports = { open, alone, skip, words, DATA, hurry };
