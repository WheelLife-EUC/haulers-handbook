// Where the player is, how they got there, and the way to the data.
const trail = []; // where Back leads, nearest last
const ahead = []; // where Forward leads, nearest last
let now = null;
let draw = () => {};
let scrolled = () => null; // how far down the screen on show is
const recent = []; // the last items looked at, newest first

/** Ask the app for something by name. Errors come back in plain words. */
export const call = (name, ...args) => window.helper.call(name, ...args).catch((err) => { throw new Error(String(err.message).replace(/^Error invoking remote method 'call': (?:\w*Error: )?/, '')); });
export const on = (event, fn) => window.helper.on(event, fn);

export function start(fn, screen, howFar) { draw = fn; scrolled = howFar; go(screen); }
/** Each stop keeps how far it was scrolled, so coming back to a long list doesn't start at the top again. */
const leave = () => { now.scroll = scrolled(); return now; };
export function go(screen, params = {}) {
  if (now && now.screen === screen && JSON.stringify(now.params) === JSON.stringify(params)) return again();
  if (now) trail.push(leave());
  if (trail.length > 60) trail.shift();
  ahead.length = 0;
  now = { screen, params, first: params };
  draw(now);
}
/** Remember what is open on this screen, so Back returns to it, without adding a step. */
export const stay = (params) => { now = { ...now, params: { ...now.params, ...params } }; };
function step(from, to) {
  if (!from.length) return;
  to.push(leave());
  now = from.pop();
  draw(now);
}
export const back = () => step(trail, ahead);
export const forward = () => step(ahead, trail);
export const canGoBack = () => trail.length > 0;
export const canGoForward = () => ahead.length > 0;
export const here = () => now;
/** Were the details on show picked from this screen's own list, or did we come here for them? */
export const pickedHere = () => now.params.id != null && now.params.id !== now.first.id;
export function again() { leave(); draw(now); }

export const looked = (e) => {
  const i = recent.findIndex((r) => r.id === e.id);
  if (i >= 0) recent.splice(i, 1);
  recent.unshift({ id: e.id, kind: e.kind, name: e.name });
  recent.length = Math.min(recent.length, 12);
};
export const lately = () => [...recent];
/** Ships have a screen of their own; everything else opens beside the search results. */
export const openEntry = (e) => (e.kind === 'ship' ? go('ships', { id: e.id }) : go('search', { id: e.id }));
/** Follow a pointer from the goals: { screen, ...params }. */
export const follow = ({ screen, ...params }) => go(screen, params);

/** The small second line under a name in the menu, and what the mouse reveals when it rests there. Without a text it goes away. */
export function menuLine(screen, text, title = text) {
  const entry = document.querySelector(`#side [data-go="${screen}"]`);
  if (!entry) return;
  const line = entry.querySelector('small') ?? entry.appendChild(document.createElement('small'));
  line.textContent = text ?? '';
  line.hidden = !text;
  entry.title = title ?? '';
}

let hide = null;
/** A short message at the bottom, with one thing to do next if there is one. It waits while the mouse or the keyboard is on it. */
export function toast(text, action = null) {
  const el = document.getElementById('toast');
  const time = action ? 9000 : 5000; // something to press takes time to read and reach
  const close = () => { if (el.matches(':hover, :focus-within')) hide = setTimeout(close, 1000); else el.hidden = true; };
  el.replaceChildren(text);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'link'; b.textContent = action.label;
    const at = document.activeElement; // the button goes away when it is pressed, and the keyboard goes back to where it was
    b.addEventListener('click', () => { el.hidden = true; (at.isConnected && at !== document.body ? at : document.getElementById('main')).focus({ preventScroll: true }); action.run(); });
    el.append(' ', b);
  }
  el.hidden = false;
  clearTimeout(hide);
  hide = setTimeout(close, time);
}
