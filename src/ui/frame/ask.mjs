// The four small windows of the line about the player: ship, money, place, CrimeStat. Each says what the thing is and where it comes from, has one field and one way on. What is typed counts at once, there is no "Save". Owner: builder "frame".
import { h, set } from '../parts/base.mjs';
import { button, buttons, chooser, link, numberField, pick, small } from '../parts/press.mjs';
import { ASK, now, num, short, since, span } from '../parts/say.mjs';
import { steps } from '../parts/steps.mjs';
import { known, source } from './known.mjs';
import { call, go } from './nav.mjs';

// --- A small window that hangs at a piece which may be drawn anew under it ---
let held = null; let latest = null; // the key of what the open one hangs at; that window
let skip = null; // the piece whose window the press that goes on right now is shutting
/** After anything was drawn anew: the open window holds on to whatever stands now where it was opened. */
export function rehang() {
  if (!held) return null; const to = [...document.querySelectorAll('[data-key]')].find((x) => x.dataset.key === held && !x.closest('.pop') && x.checkVisibility()) ?? null;
  for (const x of document.querySelectorAll('.holds')) if (x !== to) x.classList.remove('holds'); to?.classList.add('holds'); return to;
}
/** small() of the parts for a piece of the frame: { el, close }. The piece pressed once more shuts it: then there is no new window, and null comes back. */
export function hang({ at, onclose = null, ...options }) {
  const { key } = at.dataset; if (skip === key) { skip = null; return null; }
  const win = small({ at, ...options, onclose() { // by now another one may be open, and what this one hung at may have been drawn anew
    const on = latest === win ? rehang() : null; if (on || latest === win) { held = latest = null; on?.classList.remove('holds'); } onclose?.(); const { activeElement: a } = document; if (!a || a === document.body || win.el.contains(a)) on?.focus({ preventScroll: true }); } });
  held = key; latest = win; win.el.classList.add('hangs'); rehang(); return win;
}
/** Another page comes: what hangs at the frame belongs to the one before. */
export const shutAll = () => { for (const x of document.querySelectorAll(':is(.pop, .menu):popover-open')) x.hidePopover(); };
addEventListener('pointerdown', (e) => { skip = held && e.target.closest?.('.holds') ? held : null; }, true); // a press beside a small window shuts it, and the click that belongs to this press would open it again

// --- What the frame knows ---
let knows = () => ({ settings: {} }); let open = null; let none = false;
/** app.mjs tells here how to ask for what is known: () => ({ game, you, settings, hold, bodies, coach }). */
export const hears = (fn) => { knows = fn; };
/** They said that they have no ship yet: the line goes on asking, but softly. */
export const noShip = () => none;
/** Something of it changed: the open window shows it, but never takes away what somebody types. */
export const news = () => open?.renew();

// --- What the fields offer ---
const bare = (text) => String(text).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); // "arc l1" and "area18" mean what the lists write as ARC-L1 and Area 18
/** Nothing has these letters in its name: what the search at the top takes them for, which knows short names and forgives a wrong letter. */
const meant = async (list, text, kind) => { const { card, rows = [] } = await call('find', text).catch(() => ({})); const names = [card, ...rows].filter((x) => x?.kind === kind).map((x) => bare(x.name)); return list.filter((x) => names.some((n) => bare(x.name).startsWith(n))); };
const first = (list, text) => { const t = text.toLowerCase(); const at = ({ name }) => { const n = name.toLowerCase(); return n.startsWith(t) || bare(n).startsWith(bare(t)) ? 0 : n.includes(` ${t}`) ? 1 : 2; }; return list.map((x, i) => [at(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , x]) => x); }; // what begins with it stands first
/** A field that says what it did not find in the words that were typed. */
const field = ({ words, key, what, find, onpick }) => { const nothing = h('span'); return chooser({ words, key, onpick: (r) => { document.activeElement?.closest('.telling')?.querySelector('h2')?.focus({ preventScroll: true }); onpick(r); }, hint: `Type a ${what === 'ship' ? 'name' : what}`, empty: nothing, find: (text) => { nothing.textContent = `No ${what} is called "${text}". Try one word of it.`; return find(text); } }); };
const shipRow = (s) => ({ id: s.id, name: s.name, line: [s.what, s.cargo ? `${num(s.cargo)} SCU` : s.cargo === 0 ? 'no cargo space' : null].filter(Boolean).join(', ') });
async function ships(q) {
  const { rows } = await call('ships', { q }); if (q) return [{ rows: first(rows.length ? rows : await meant((await call('ships', { q: '' })).rows, q, 'ship'), q).slice(0, 12).map(shipRow) }];
  const by = new Map(rows.map((s) => [s.id, s])); const says = await call('coachShips').catch(() => null); const starters = (says?.rows ?? []).filter((s) => by.get(s.id)?.what === 'Starter').map((s) => s.id); // the cheapest are ground vehicles, and those need a ship
  const often = [...new Set([says?.first, ...starters])].filter((id) => by.has(id)).slice(0, 5); return [often.length > 0 && { name: 'Often a first ship', rows: often.map((id) => shipRow(by.get(id))) }, { name: 'All ships', rows: rows.map(shipRow) }].filter(Boolean);
}
async function places(q) {
  const all = (await call('starts', { any: true })).map((s) => ({ id: s.name, name: s.name, system: s.system })); 
  if (q) { const has = all.filter((s) => bare(s.name).includes(bare(q))); return [{ rows: bare(q) ? first(has.length ? has : await meant(all, q, 'place'), q).slice(0, 12).map((s) => ({ ...s, line: s.system })) : [] }]; }
  return [...new Set(all.map((s) => s.system))].map((system) => ({ name: system, rows: all.filter((s) => s.system === system) }));
}
/** "City on ArcCorp, Stanton." */
const lies = (p) => { const what = p.kind === 'Point of interest' ? p.type ?? 'Place' : p.kind; const by = p.around && p.around !== p.name ? `${/^(City|Outpost)$/.test(p.kind) ? 'on' : 'near'} ${p.around}, ` : 'in '; return `${what} ${by}${p.system}.`; };

// --- The four windows: what stands in them. s: what the frame knows, k: known(s), w: the window ---
const large = (words, asks = false) => h('h2.t22', { tabindex: '-1', autofocus: !asks }, words); // the focus stands on it, so no list opens by itself; where something is asked, its field takes the focus
/** Where it comes from, and the one way to say that it is wrong. Nobody types over what the running game tells. */
const from = (fact, s, w) => { const { live, words } = source(fact, s); return [
  h('div.said-by', h('i', { class: live ? 'good' : '' }), h('span', words), live && !w.wrong && link({ words: 'This is wrong', sign: null, go: () => { w.wrong = true; w.renew(true); } })),
  live && w.wrong && h('div.said-wrong', fact === 'ship' && h('p', 'You only want to plan with another ship? Pick it below.'), h('p', 'The game sent this value a moment ago. If you are on a test server (PTU), it tells the money and ship you have there. Switch listening off while you play there.'), button({ words: 'Stop listening', kind: 'small', go: () => call('setSettings', { game: false }) })),
]; };
const MODULE = 'Which module is in it?';
const DRAW = {
  ship(s, k, w) {
    const pickIt = (words) => field({ words, key: 'the ship', what: 'ship', find: ships, onpick: (r) => { none = false; w.tell('coachSet', { shipId: r.id }); } }); const { ship } = k;
    if (!ship) return [large(ASK.ship.words, true), pickIt(null), link({ words: 'None yet', sign: null, go: () => { none = true; w.shut(); } })];
    return [large(ship.name), h('p', ship.hold ? `Room for ${num(ship.hold)} SCU of cargo. One SCU is a box about 1.25 meters wide.` : ship.hold === 0 ? 'It has no cargo space.' : 'How much cargo it holds is not known.'), from('ship', s, w),
      ship.modules && h('div.typed-in', h('span', MODULE), pick({ about: MODULE, key: 'the module', value: ship.module, rows: ship.modules.map((m) => ({ value: m.id, words: `${m.name}${m.cargo > 0 ? `, ${num(m.cargo)} SCU` : ''}` })), onpick: (id) => w.tell('setModule', id) }), h('small.quiet', "The game doesn't tell the helper, so say it again when you swap it.")),
      h('div.typed-in', pickIt('Plan with another ship'), h('small.quiet', 'It stays until you fly another one.')),
      ship.hold > 0 && ship.id === s.settings.shipId && h('div.typed-in', numberField({ words: 'Count with', key: 'count with', value: ship.scu, unit: 'SCU', min: 1, max: ship.hold, onvalue: (n) => n && call('setSettings', { scu: n }) }), h('small.quiet', 'Less, if something is in the hold already.')),
      ship.id && button({ words: 'Open my ship', go: () => w.shut(['myship', {}]) })];
  },
  money(s, k, w) {
    const have = (words) => numberField({ words, key: 'the money', value: k.money, unit: 'aUEC', money: true, onvalue: (n) => w.soon(n) }); const { live } = source('money', s);
    if (k.money == null) return [large(ASK.money.words, true), h('p', 'New players start with 20,000 aUEC.'), have('You have now')];
    const log = s.coach?.log; const came = log?.gained != null ? k.money - (log.money - log.gained) : 0; // the notebook is a few minutes behind the game
    return [large(`${num(k.money)} aUEC`, !live), h('p', 'aUEC is the money you earn and spend in the game.'), from('money', s, w),
      came !== 0 && h('p', `${num(Math.abs(came))} ${came > 0 ? 'more' : 'less'} ${since(log.since)}${came > 0 && log.perHour ? `, about ${num(log.perHour)} an hour` : ''}`),
      !live && have('You have now'), numberField({ words: 'Spend on one run at most', key: 'the budget', value: s.settings.budget, unit: 'aUEC', money: true, onvalue: (n) => n != null && call('setSettings', { budget: n }) }),
      button({ words: 'All amounts so far', go: () => w.shut(['jobs', { tab: 'ways' }]) })];
  },
  place(s, k, w) {
    const pickIt = (words) => field({ words, key: 'the place', what: 'place', find: places, onpick: (r) => w.tell('setSettings', { at: { place: r.name, name: short(r.name), system: r.system, by: 'you', seen: now() } }) }); const trip = s.game?.now?.trip; const { live } = source('place', s); const { place } = k;
    if (!place && !trip) return [large(ASK.place.words, true), pickIt(null), !s.game?.on && h('div.typed-in', h('p.quiet', 'Only the game knows this by itself.'), button({ words: 'Connect to the game', kind: 'small', go: () => w.shut(['settings', { tab: 'game' }]) }))];
    const d = w.about(place); const left = trip?.arrives == null ? 0 : trip.arrives - now();
    return [large(trip ? (trip.at ?? trip.to ? `To ${short(trip.at ?? trip.to)}` : 'On the way') : `${place.near ? 'Near ' : ''}${place.short}`),
      trip ? h('p', left > 0 ? `You are there in ${span(left)}.` : 'You are on the way.', place && ` The last place was ${place.short}.`) : place.near ? h('p', 'The game names only the planet or moon around you.') : d ? h('p', `${lies(d)} ${d.safe ? 'Safe zone: no fighting here.' : 'No safe zone reported here.'}`) : place.system && h('p', `In ${place.system}.`), from('place', s, w), !live && pickIt('Somewhere else now?'),
      place && buttons([button({ words: 'What can I sell here?', go: () => w.shut(['sell', { tab: 'have' }]) }), link({ words: 'Runs from here', sign: null, go: () => w.shut(['sell', { tab: 'runs' }]) }), d && link({ words: 'Open this place', sign: null, go: () => w.shut(['places', { tab: 'place', id: d.id }]) })])];
  },
  crime(s, k, w) {
    const { live } = source('crime', s); const law = live ? s.game.now.law : s.you?.told?.law; const what = h('p', 'CrimeStat is your wanted level, from 1 to 5. Guards turn on you and some jobs are closed.');
    const levels = h('div.levels', pick({ about: ASK.crime.words, key: 'the crimestat', look: 'numbers', value: k.crime, rows: [0, 1, 2, 3, 4, 5].map((n) => ({ value: n, words: String(n) })), onpick: (n) => w.tell('setCrime', n) }), link({ words: 'Not sure', sign: null, go: () => (k.crime == null ? w.shut() : w.tell('setCrime', null)) }));
    if (k.crime == null) return [large(ASK.crime.words), what, levels];
    const under = [from('crime', s, w), law && h('p.quiet', `Under the law of ${law}.`), !live && levels]; if (!k.crime) return [large('No CrimeStat'), what, under];
    return [large(`You are wanted: CrimeStat ${k.crime}`), steps({ look: 'short', key: 'lose it', rows: ['Go to a Fines and Citations terminal in a station or city, often near the Admin office.', 'Read every charge and press Pay All Fines.', 'Check your screen: the CrimeStat should be gone.'].map((title) => ({ title })) }), h('p', "Don't die to get rid of it: you can wake up in prison."),
      button({ words: 'All steps', go: () => w.shut(['help', { tab: 'answer', id: 'wanted-by-law' }]) }), under];
  },
};

/** ask('ship' | 'money' | 'place' | 'crime', el): opens at `el` (else at the entry in the line), gives a promise that ends when it is shut: true when something was told in it. */
export function ask(fact, at = null) {
  const on = at?.dataset?.key ? at : document.querySelector(`[data-key="me ${fact}"]`); if (!on) return Promise.resolve(false);
  return new Promise((done) => {
    let told = false; let said = null; let typed = false; let wait = null; let send = null; let detail = null; let win = null; const box = h('div.telling'); const asked = known(knows())[fact] == null;
    const w = {
      wrong: false, shut(to = null) { win.close(); if (to) go(to); },
      /** Writes it down. A window that only asked is done then, another one shows what follows from it. */
      async tell(name, ...args) { told = true; typed = false; await call(name, ...args); if (asked) win.close(); },
      /** Money is typed digit by digit: it is written down once the fingers rest, with Enter, and when the window is shut, so the list of amounts holds no half numbers. Whoever empties the field was wrong before: the helper forgets the sum. */
      soon(n) { clearTimeout(wait); if (n == null) { send = null; return asked ? null : w.tell('coachSet', { money: null }); } send = () => { clearTimeout(wait); send = null; told = true; typed = false; return call('coachMoney', n); }; wait = setTimeout(() => send?.(), 1200); },
      /** What the lists know of a place: comes a moment later. */
      about(place) { const name = place?.near ? null : place?.short ?? null; if (detail?.name === name) return detail?.d; detail = { name, d: null }; const mine = detail; if (name) (async () => { const now = knows().game?.now?.place; const id = now?.id ?? (await call('places', { q: name })).rows.find((p) => p.name === name)?.id; if (id) mine.d = await call('place', id); if (mine === detail && mine.d) w.renew(true); })().catch((err) => console.error(err)); return null; },
      renew(force = false) {
        const s = knows(); const k = known(s); const trip = s.game?.now?.trip; const text = JSON.stringify([k, source(fact, s), trip && [trip.to, trip.arrives != null && span(trip.arrives - now())], s.game?.on, s.game?.now?.law, s.you?.told?.law, s.coach?.log?.gained, s.settings.budget, s.settings.scu, w.wrong, detail?.d?.id]);
        if (text === said || (!force && typed && box.contains(document.activeElement))) return; said = text; typed = false; const inside = box.contains(document.activeElement); set(box, DRAW[fact](s, k, w)); if (inside && !box.contains(document.activeElement)) box.querySelector('h2')?.focus({ preventScroll: true, focusVisible: false });
      },
    };
    w.renew(true); box.addEventListener('input', () => { typed = true; }); box.addEventListener('focusout', () => setTimeout(() => open === w && w.renew())); box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && send) { e.stopPropagation(); setTimeout(async () => { await send?.(); if (asked) win.close(); }, 20); } });
    win = hang({ at: on, ear: ASK[fact].words, content: box, onclose() { if (open === w) open = null; send?.(); done(told); } }); if (win) open = w; else done(false);
  });
}
