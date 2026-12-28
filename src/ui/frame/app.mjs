// The window: starts, opens pages, draws them again when something changed, keeps the frame around them up to date. The entry of index.html. Owner: builder "frame".
import { doors, form, h, onForm, standing } from '../parts/base.mjs';
import { hints } from '../parts/press.mjs';
import { howOld, now, percent, span } from '../parts/say.mjs';
import * as speech from '../lib/speak.mjs';
import * as asking from './ask.mjs';
import { bar, turns } from './bar.mjs';
import { guide } from './guide.mjs';
import { keys, writes } from './keys.mjs';
import { known, line } from './known.mjs';
import * as lamp from './lamp.mjs';
import { LISTS, missing, noteOf } from './lists.mjs';
import { me } from './me.mjs';
import * as nav from './nav.mjs';
import { call, on } from './nav.mjs';
import * as news from './news.mjs';
import { notice, toast } from './notes.mjs';
import { alike, change, drawn, lay, STATES, stays, viewOf } from './page.mjs';
import { search } from './search.mjs';
import { scene, shell } from './shell.mjs';

const { under, put } = shell();
let boot = null; let sources = []; let game = null; let hover = null; let you = {}; let coach = {}; // what the service said last
let hold = null; let bodies = new Set(); // the cargo space of the ship in the settings; the names of planets and moons
let trouble = null; let stuck = null; let getting = null; let size = 1; let own = null; // what became of the notes at the start; what can't be saved now; what is being fetched; how large the letters are; the player's picture { file, url }
let turn = 0; // every drawing has a number, and one that comes too late is thrown away
let on_show = null; // { stop, page, view, data, said }: what one looks at
let lacks = null; // { stop, what }: the list this page says is missing, true when it says that nothing could be loaded
let waits = false; // something changed while the player was typing
let typed = null; // the stop somebody typed on
let letterTo = null; // 'search' while the page on show sends every letter there
const state = () => ({ game, hover, you, coach, hold, bodies, settings: boot.settings });
const guided = () => !!(coach.on && coach.asked); // until somebody chose it, Guide me is only on offer

// --- What a page and the parts may ask of the frame ---
/** Back. In one column what was opened from a list goes first. */
const opened = () => form() === 'narrow' && under.querySelector(':scope > main[data-open] > .back [data-key="back"]');
const back = () => { const shut = opened(); if (shut) shut.click(); else nav.back(); };
const SIZES = [1, 1.25, 1.5];
const letters = async (percents) => { size = await call('letters', percents); redraw(); };
const frame = {
  call, go: nav.go, back, stay: nav.stay, again: () => nav.again(), redraw: () => redraw(), toast, ask: asking.ask, letters, lately: nav.lately,
  set(patch) { picked = true; nav.stay(patch); nav.again(); },
  search(text = null) { const box = document.querySelector('.search input'); box.focus(); if (text != null) { box.value = text; box.dispatchEvent(new Event('input', { bubbles: true })); } box.select(); },
  guide: (turnOn) => call('coachSet', { on: turnOn, asked: true }),
  /** The card over the game is only there while its switch is on. */
  async follow(what) { if (!boot.settings.strip && what?.kind !== 'answer') await call('setSettings', { strip: true }); return call('follow', what); }, /* an answer is only lent: it stands over the game whatever that switch says */ unfollow: (what) => call('unfollow', what), followed: () => call('followed'),
  missing: (name) => missing(name, sources),
  async copy(text) { await call('copy', String(text)); toast(`Copied: ${text}`); },
  /** Reads aloud, true when it came to the end. A page that is left falls silent. */
  speak: (texts) => speech.speak(texts), quiet: speech.quiet, canSpeak: speech.canSpeak,
  get speaks() { return speech.canSpeak(); }, get size() { return size; },
};
const meanings = new Map(); // the words of the game that explain themselves
Object.assign(doors, {
  go: nav.go, along: nav.keep, back, toast, ask: asking.ask, explains: (word) => meanings.get(String(word).toLowerCase()) ?? null,
  async out(url) { if (!await call('openLink', url)) toast(`The helper does not open pages on ${URL.parse(url)?.host ?? 'this site'}.`); },
});
asking.hears(state); lamp.hears(state);

// --- The pieces around the page ---
const from = {};
/** Draws a piece only when what it is drawn from has changed: the game speaks every second, and no press may get lost. */
function seat(name, values, make) { const text = JSON.stringify(values); if (from[name] === text) return; from[name] = text; put(name, make()); asking.rehang(); }
function around(stop = nav.here(), own = false) {
  if (!stop || !boot) return; if (rest && !own) { put_off.around = true; return; } const s = state(); const is = lamp.lampOf(s); const [canBack, canForward] = [nav.canBack(), nav.canForward()]; const brief = innerWidth < 1200; const flat = innerWidth < 1000 || innerHeight < 700; const ways = { back: canBack ? back : null, forward: canForward ? nav.forward : null };
  const windows = !!navigator.windowControlsOverlay?.visible; seat('bar', [stop.seat.area, is, canBack, canForward, brief, windows], () => bar({ area: stop.seat.area, open: nav.area, lamp: { ...is, press: (e) => lamp.touches(e.currentTarget) }, ...ways, brief, win: windows ? null : {} }));
  seat('turns', [canBack, canForward], () => turns(ways));
  const l = line(s, { none: asking.noShip() }); const ages = Object.values(l).map((x) => (x?.at == null ? null : howOld(x.at, 'ago'))); const left = l.place?.arrives == null ? null : span(Math.max(0, l.place.arrives - now())); seat('me', [l, ages, left], () => me({ ...l, open: asking.ask }));
  const { step = null } = coach; seat('guide', [guided(), step?.n, step?.of, flat], () => guide({ on: guided(), step: step?.n, of: step?.of, flat, open: () => nav.go(['guide', {}]), turn: frame.guide }));
  const says = noteOf({ stuck, trouble, hasData: boot.hasData, sources, getting, at: { area: stop.seat.area, page: stop.seat.page }, said: lacks?.stop === stop ? lacks.what : null }); seat('notes', says, () => notice(says, { try: () => call('refresh'), save: safe, read() { trouble = null; around(); } }));
}
addEventListener('resize', () => around()); setInterval(() => around(), 20000); // minutes go by, and a press is never in the way of that: only what differs is drawn
/** Between the pressing down of a button and the letting go nothing is drawn anew by itself, or the press would meet a thing that is gone. It lasts a moment at most: a scroll bar never says that it was let go. */
let rest = null; let put_off = {}; const rests = (ms) => { clearTimeout(rest); rest = setTimeout(() => { rest = null; const late = put_off; put_off = {}; if (late.page) update(); else if (late.around) around(); }, ms); };
for (const [event, ms] of Object.entries({ pointerdown: 700, pointerup: 0, pointercancel: 0 })) addEventListener(event, () => rests(ms), true);
for (const [event, ms] of Object.entries({ keydown: 700, keyup: 0 })) addEventListener(event, (e) => { if (e.key === ' ' && !e.repeat && !writes(document.activeElement)) rests(ms); }, true); // the space bar presses when it is let go

// --- Opening and drawing a page ---
const said = (data, view) => JSON.stringify([data, view.me, view.settings, view.guided]); // everything a page is drawn from
const viewAt = (stop) => viewOf({ screen: stop.screen, params: stop.params, me: known(state()), settings: boot.settings, guided: guided(), frame });
const told = new Map(); // the numbers behind the tabs of an area: a page that has none itself shows what its neighbours said last, so that the words stand still from tab to tab
const made = (stop, page, view, data) => { const { tabs } = stop.seat; const is = drawn(page, view, data, { memory: stop.memory, hung: { ...stop.seat, counts: told.get(tabs) }, again: frame.again }); if (is.counts) told.set(tabs, is.counts); return is; };
let picked = false; // the player has just asked this page for something else
function show(stop, now_, fresh) {
  document.title = now_.title ? `Hauler\'s Handbook: ${now_.title}` : 'Hauler\'s Handbook'; stop.name = now_.name ?? now_.title ?? stop.name; if (now_.thing) nav.looked({ ...now_.thing, go: [stop.screen, stop.params] }); letterTo = now_.typing;
  const dark = boot?.settings.backgroundDark; seat('scene', [now_.scene, now_.long, own?.url, dark], () => scene(now_.scene, { long: now_.long, own: now_.scene && own?.url, dark })); change(under, now_.el, { fresh, scroll: stop.scroll, cursor: now_.cursor, stood: stop.stood, picked }); picked = false;
}
/** Draws a stop: its page file, what it stands on, its data, then the page. The old page stays until the new one is there, or for a blink. */
async function open(stop, { fresh = false } = {}) {
  if (fresh) asking.shutAll(); const mine = ++turn; const late = () => mine !== turn; const had = heard; if (on_show?.stop !== stop) { speech.quiet(); looksAround(on_show?.stop, stop).catch(console.error); } around(stop, true); waits = false;
  const view = viewAt(stop); const plain = (given) => { on_show = null; around(stop, true); show(stop, made(stop, { draw: () => given, title: null }, view, null), fresh); };
  const blink = setTimeout(() => { if (!late() && fresh) plain(STATES.wait()); }, 90);
  try {
    const page = await import(`../pages/${stop.seat.page}.mjs`);
    if (late()) return;
    const needs = (typeof page.lists === 'function' ? page.lists(stop.params, stop.screen) : page.lists ?? []).find((name) => missing(name, sources));
    if (needs) {
      const [source, words, one = false] = LISTS[needs]; const never = missing(needs, sources) === 'never'; const why = sources.find((s) => s.name === source).error; lacks = { stop, what: never && !boot.hasData ? true : needs };
      return plain(never ? STATES.never(boot.hasData ? words : 'data', () => call('refresh'), ['guide', {}], why && `${why[0].toUpperCase()}${why.slice(1).replace(/\.$/, '')}.`) : STATES.loading(words, one));
    }
    const data = await page.load?.(view) ?? {}; if (late()) return;
    on_show = { stop, page, view, data, said: said(data, view) }; if (lacks) { lacks = null; around(stop, true); }
    show(stop, made(stop, page, view, data), fresh); if (heard !== had) update(); // something was new while it was on its way
  } catch (err) { console.error(err); if (!late()) plain(STATES.broken(err, frame.again)); } finally { clearTimeout(blink); }
}
/** The same page with the same data once more: after something kept() was changed, when the form of the window changed, or a clock went on. */
function redraw() {
  if (!on_show?.page) return; const { stop, page, view, data } = on_show; view.form = form(); view.size = size; view.speaks = speech.canSpeak();
  show(stop, made(stop, page, view, data), false);
}
/** A while went by. A page on which that changes no word stays as it is, so that a screen reader does not read again what stands under the keyboard. */
function goesOn() { const { stop, page, view, data } = on_show; const is = made(stop, page, view, data); if (!alike(under.querySelector(':scope > main'), is.el)) show(stop, is, false); }
/** Does somebody type in the page? An empty field has nothing to lose, and whoever has just handed something over with Enter waits for what comes of it. */
const typing = () => { const el = document.activeElement; return !!el.closest('.under > main') && writes(el) && (el.value !== '' || !!under.querySelector(':scope > main :popover-open')); };
let heard = 0; let asks = null; // how many news there were; the question that is on its way: { turn, more: something was new since }
/** Something is new. The page is asked again and drawn only if its answer differs, and never while somebody types in it. One question at a time: what comes meanwhile is asked for after it. If the question fails, what stands there stays. */
async function update() {
  heard++; if (rest) { put_off.page = true; return; } around(); if (!on_show?.page || on_show.stop !== nav.here()) return; if (asks?.turn === turn) { asks.more = true; return; } if (typing()) { waits = true; return; }
  const at = on_show; const { stop, page } = at; const view = viewAt(stop); const mine = asks = { turn, more: false }; const late = () => mine.turn !== turn || on_show !== at;
  try { const data = await page.load?.(view) ?? {}; if (late() || said(data, view) === at.said) return; if (typing()) waits = true; else if (rest) put_off.page = true; else { on_show = { stop, page, view, data, said: said(data, view) }; redraw(); } } catch (err) { console.error(err); } finally { if (asks === mine) { asks = null; if (mine.more) update(); } }
}
under.addEventListener('focusout', () => setTimeout(() => { if (waits && !writes(document.activeElement)) { waits = false; update(); } }));
under.addEventListener('input', () => { typed = nav.here(); });
stays(under); onForm(() => { if (boot) { if (on_show?.page) redraw(); else nav.again(); } });
let beat = 0; setInterval(() => { const every = on_show?.page?.every; if (every && ++beat % every === 0 && !rest && !writes(document.activeElement)) goesOn(); }, 1000);

// --- What the frame knows of the player ---
/** Can everything be written down? Whoever asks has it tried once more. */
const safe = async () => { stuck = (await call('saved')).find((row) => row.stuck) ?? null; around(); };
async function learn() { const ship = boot.settings.shipId; [you, coach, hold] = await Promise.all([call('you'), call('coach'), ship ? call('ship', ship).then((x) => x?.cargo ?? null, () => null) : null]); }
const learnPlaces = async () => { bodies = new Set((await call('starts', { any: true })).filter((s) => s.around).map((s) => s.name)); };
/** The player's own picture behind the pages: the main process hands out its bytes, and the page makes an address of its own for them. */
async function picture() {
  const file = boot.settings.background; if ((own?.file ?? '') === file) return; const was = own; own = null;
  try { const got = file ? await call('background', {}) : null; if (got?.bytes) own = { file, url: URL.createObjectURL(new Blob([got.bytes], { type: 'image/jpeg' })) }; } catch (err) { console.error(err); }
  if (was) URL.revokeObjectURL(was.url); if (on_show?.page) redraw();
}
/** So long as nobody told the helper anything, the first page is "Do you know the game?". */
const strange = () => !coach.asked && !boot.settings.shipId && !you.ship?.name && you.money == null && !you.ranks?.known;
/** Whoever leaves the first question by the menu or the search has chosen to look around first, and is not asked again. The page itself has said so already where its own buttons lead on. */
const looksAround = async (from, to) => { if (from?.seat.page === 'hello' && to.seat.page !== 'hello' && !(await call('coach')).asked) await call('coachSet', { on: false, asked: true }); };

// --- News ---
const watch = news.watch(); const every = (ms, fn) => { let wait = null; let last = 0; return () => { if (wait) return; wait = setTimeout(() => { wait = null; last = performance.now(); fn(); }, Math.max(0, last + ms - performance.now())); }; };
/** The page of a job one begins to track comes by itself, but it never takes away what somebody reads here or has half typed. */
function tracked({ id, title }) {
  const go = ['jobs', { tab: 'job', id, byGame: true }]; const at = nav.here(); if (at.seat.page === 'jobs-job' && at.params.id === id) return;
  if (boot.settings.gameJob && !document.hasFocus() && typed !== at) nav.go(go); else toast(`You track "${title}" now.`, { button: { words: 'Open the job', go } });
}
/** What the pages are drawn from. The game speaks every second, and what flows all the time (a tank, the way that is left) is news only when it shows. */
const gist = (g) => JSON.stringify([g.on, g.state, g.says, g.now && { ...g.now, ship: g.now.ship && [g.now.ship.id, g.now.ship.name, g.now.ship.cargo, g.now.ship.pilot], low: g.now.low?.map((x) => [x.what, Math.round(x.share * 100), x.help]), trip: g.now.trip && [g.now.trip.to, g.now.trip.at, Math.round((g.now.trip.arrives ?? 0) / 20000)] }]);
let lately = null;
on('game', (g) => {
  game = g; if (!boot) return; const new_ = gist(g); const same = new_ === lately; lately = new_; around(); asking.news(); lamp.news(); const { job, happened } = watch(g); if (job) tracked(job); if (happened) toast(news.accident(happened, g.now?.place), { button: { words: 'What to do', go: ['help', { tab: 'answer', id: happened.help }] }, also: news.attacked(happened, call, toast) });
  if (!same && on_show && !on_show.page.live?.(g, on_show.view, on_show.data)) update();
});
on('settings', async (s) => { told.clear(); if (!boot) return; const { shipId, background } = boot.settings; boot.settings = s; if (s.shipId !== shipId) await learn(); update(); asking.news(); lamp.news(); if (s.background !== background) picture(); await safe(); });
on('book', async () => { told.clear(); if (!boot) return; await learn(); update(); asking.news(); await safe(); });
for (const event of ['followed', 'history']) on(event, () => { if (boot) update(); }); // the thing one follows went on, new price reports were written down
on('hover', (s) => {
  const was = hover; hover = s; if (!boot) return; around(); lamp.news(); const to = boot.settings.hoverFollow && !document.hasFocus() ? news.pointed(was, s) : null;
  if (to) nav.go(to); else if (nav.here()?.seat.area === 'settings' || nav.here()?.seat.page === 'guide-step') update();
});
const counts = every(500, async () => { sources = await call('sources'); around(); if (nav.here()?.seat.area === 'settings') update(); });
on('progress', (p) => { getting = p; if (boot) counts(); });
on('data', async (d) => { told.clear(); sources = d.sources; getting = null; if (!boot) return; boot = await call('boot'); await Promise.all([learn(), learnPlaces()]); if (on_show?.page) update(); else nav.again(); });
on('update', ({ state, next }) => { if (state === 'ready') toast(`Version ${next} is here. It goes in when you close the helper.`, { button: { words: 'Restart now', go: () => call('updateNow') } }); });
on('ticked', (steps) => { if (boot && steps?.length) toast(news.ticked(steps), { button: { words: 'Not yet', go: () => news.takeBack(steps) } }); });
on('page', async (read) => {
  if (!boot) return; const at = on_show; if (at?.page?.read?.(read, at.view, at.data)) return; const { reads = [] } = read.ok ? await call('you') : {};
  toast(read.title, read.ok && reads[0] ? { undo: () => call('undoRead', reads[0].at) } : {});
});
/** The window is about to go, and waits for this. What was typed a moment ago is still held back in its field or its small window: it is handed over now. */
on('closing', async () => {
  try { await nav.last(async () => { const at = document.activeElement; const small = !!document.querySelector('.pop:popover-open'); if (!writes(at) && !small) return; at.dispatchEvent(new Event('settle')); at.blur(); asking.shutAll(); await new Promise((done) => setTimeout(done, 150)); }); } finally { call('closing').catch(console.error); }
});
on('find', () => { if (boot) frame.search(); });
on('letters', (is) => { if (is === size) return; size = is; if (boot && on_show?.page) redraw(); }); // the window came onto a screen that asks for larger ones, or cannot hold them
addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast(`That did not work: ${e.reason?.message ?? 'nobody knows why'}`); });

const step = async (by) => { const to = by ? SIZES[SIZES.indexOf(size) + by] : 1; if (!to || to === size) return; const was = size; try { await letters(to * 100); toast(`Letters ${percent(to)}`, { kind: 'letters', button: { words: `Back to ${percent(was)}`, go: () => letters(was * 100) } }); } catch (err) { toast(err.message); } };
keys({ search: () => frame.search(), area: nav.area, settings: () => nav.area('settings'), help: () => nav.go(['help', { tab: 'keys', now: 'helper' }]), back, forward: nav.forward, letters: step, shut() { const shut = opened(); if (!shut) return false; shut.click(); }, write() { if (letterTo === 'search' && !document.querySelector(':is(.pop, .menu):popover-open')) frame.search(); return false; } });
hints();

/** The start. When it fails nothing works, and that is said in place of the page. */
async function begin() {
  try {
    const [b, s, g, panel, large] = await Promise.all([call('boot'), call('sources'), call('game').catch(() => null), call('hoverStatus').catch(() => null), call('letters').catch(() => 1)]);
    [boot, sources, size] = [b, s, large]; game ??= g; hover ??= panel; await Promise.all([learn(), learnPlaces()]); watch(game);
  } catch (err) { console.error(err); boot = null; document.querySelector('.opening')?.remove(); return void change(under, lay(STATES.failed(err, begin)), { fresh: true }); }
  document.querySelector('.opening')?.remove(); put('search', search({ ask: (text) => call('find', text), onpage: (text) => on_show?.page?.find?.(text, on_show.view, on_show.data) ?? null, lately: nav.lately, go: nav.go }));
  nav.start(open, () => under.scrollTop, strange() ? ['hello', {}] : ['home', {}], () => standing(under.querySelector(':scope > main'))); picture();
  safe().catch(console.error); call('home').then((x) => { trouble = x.trouble; around(); }).catch(console.error); call('coachHelp', { part: 'word' }).then(({ rows }) => { for (const w of rows) for (const name of [w.id, w.title]) meanings.set(name.toLowerCase(), w.short); }).catch(console.error);
}
await begin();
