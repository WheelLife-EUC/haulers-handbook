// Where the player is, how they got there, what was open there, and the way to the data.
import { address } from '../parts/base.mjs';
import { AREAS, renew, seat } from './doors.mjs';

const trail = []; // where Back leads, nearest last
const ahead = []; // where Forward leads, nearest last
const tabs = new Map(); // the tab each entry of the bar was left at, since the start
const recent = []; // the last things looked at, newest first
let now = null;
let draw = () => {};
let scrolled = () => 0;
let stands = () => null;
let along = null; // what the keyboard stands on while an arrow key opens another page: it goes on there
let sent = null; // the questions of the last moment, see last()

/** Asks the app for something by name. Errors come back in plain words. */
export const call = (name, ...args) => { const asked = window.helper.call(name, ...args).catch((err) => { throw new Error(String(err.message).replace(/^Error invoking remote method 'call': (?:\w*Error: )?/, '')); }); sent?.push(asked); return asked; };
/** Runs what still has to be written down before the window goes, and waits until the app has all of it. */
export async function last(run) { sent = []; try { await run(); } finally { const all = sent; sent = null; await Promise.allSettled(all); } }
/** Listens for news: data, progress, book, game, ticked, settings, hover, find, page. */
export const on = (event, fn) => window.helper.on(event, fn);

/** A stop on the way: the address, what doors.mjs says about it, what was open there (kept()), how far it was scrolled, what the keyboard stood on (standing()), and how its page is called (whoever draws it writes that down). */
const stop = (screen, params) => ({ screen, params, seat: null, memory: new Map(), scroll: 0, stood: null, name: null });
/** The way back at the top left. Some pages lead to where one came from and say its name (doors.mjs, `came`). Any other leads to the page it hangs from: when one came from there, also over more of its own kind, as one left it, with the signs chosen, what was open and the line one read at. */
function seated(at) {
  const { up } = at.seat = seat(at.screen, at.params); if (!up || !trail.length) return at;
  if (up.came) { const from = trail.at(-1); if (!up.go) at.seat.area = from.seat.area ?? at.seat.area; Object.assign(up, { words: from.seat.page === 'home' ? 'Home' : from.name ?? 'Back', go: null }); return at; } // what belongs to no entry leaves the one lit that it was opened from
  const [screen, params] = up.go; const to = seat(screen, params); const fits = (s) => s.seat.page === to.page && !s.seat.up === !to.up && Object.entries(params ?? {}).every(([k, v]) => s.params[k] === v);
  for (let n = 1; n <= trail.length; n++) { if (fits(trail.at(-n))) { up.go = () => step(trail, ahead, n); break; } if (trail.at(-n).seat.page !== at.seat.page) break; }
  return at;
}
const leave = () => { now.scroll = scrolled(); now.stood = stands(); return now; };
const land = (next, fresh) => { now = seated(next); if (now.seat.tabs) tabs.set(now.seat.area, [now.screen, now.params]); draw(now, { fresh }); };
const text = ({ screen, params }) => JSON.stringify([screen, Object.entries(params).filter(([, v]) => v != null).sort(([a], [b]) => (a < b ? -1 : 1))]);

/** fn(stop, { fresh }) draws a stop, howFar() tells how far the page on show is scrolled, onWhat() what the keyboard stands on in it. */
export function start(fn, howFar, at = ['home', {}], onWhat = () => null) { draw = fn; scrolled = howFar; stands = onWhat; if (now) trail.push(now); now = null; go(at); }
/** Opens an address in any of its forms: go(['jobs', { tab: 'near' }]), go({ screen: 'jobs', tab: 'near' }), go('jobs', { tab: 'near' }). Old ones are renewed. The one that is open goes to its top. */
export function go(to, params = null) {
  const [screen, rest] = renew(...address(params ? [to, params] : to)); const next = stop(screen, rest); next.stood = along;
  if (now && text(now) === text(next)) { now.scroll = 0; now.stood = null; return draw(now, { fresh: true }); }
  if (now) { trail.push(leave()); if (trail.length > 60) trail.shift(); }
  ahead.length = 0; land(next, true);
}
/** An arrow key in a row of tabs: what `run` opens gets the keyboard on that row, so that the next arrow goes on from there. */
export function keep(run) { along = stands(); try { run(); } finally { along = null; } }
/** One stop back or forward, or n at once: the ones between are gone through again the other way. */
function step(from, to, n = 1) { if (from.length < n) return; to.push(leave()); while (--n) to.push(from.pop()); land(from.pop(), true); }
export const back = () => step(trail, ahead);
export const forward = () => step(ahead, trail);
export const canBack = () => trail.length > 0;
export const canForward = () => ahead.length > 0;
export const here = () => now;
/** Writes down in the address what is open or picked on this page, so Back comes back to it, without a stop of its own and without a new drawing. null takes a name out. */
export function stay(patch) { now.params = Object.fromEntries(Object.entries({ ...now.params, ...patch }).filter(([, v]) => v != null)); seated(now); if (now.seat.tabs) tabs.set(now.seat.area, [now.screen, now.params]); }
/** Draws the page on show again; nothing moves, nothing half typed is lost. */
export const again = () => { if (now) { leave(); draw(now, { fresh: false }); } };
/** An entry of the bar: the tab used last since the start, else its first; pressed while it is open: its first tab. */
export function area(id) { const a = AREAS.find((x) => x.id === id); if (!a) return go([id, {}]); const first = a.go ?? a.tabs[0][1]; go(now?.seat.area === id ? first : tabs.get(id) ?? first); }

/** The page of a thing tells that it was looked at: { id, kind, name, go }. The search shows the last ones. */
export function looked(thing) { const i = recent.findIndex((x) => x.id === thing.id); if (i >= 0) recent.splice(i, 1); recent.unshift(thing); recent.length = Math.min(recent.length, 12); }
export const lately = () => [...recent];
