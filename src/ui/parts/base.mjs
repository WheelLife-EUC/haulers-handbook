// What every part stands on: making elements, pressing, remembering what was open, the form of the window. No part asks the app for anything.
const NS = 'http://www.w3.org/2000/svg';
const TURNS = /[\u202A-\u202E\u2066-\u2069]/g; // signs that turn the direction of writing, and with it whatever comes after them
const AS_IS = ['value', 'checked', 'disabled', 'selected', 'hidden', 'indeterminate'];
const DATA = { only: 'data-only', not: 'data-not', key: 'data-key', hint: 'data-hint', ear: 'aria-label' };
const plain = (x) => x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Node);

/** What never breaks at the end of a line, in a real window only (the tests of the pages read plain spaces): "ARC-L4", "P4-AR Rifle", "Complex-A", a sign without a width stands behind the hyphen; a number and its unit; a name and the number that ends it, "Area 18", "Mk IV". */
const POINT = /\b([A-Z][A-Za-z]*\d*-(?=(?:[A-Z]{1,2}\d?|\d{1,3})\b)|\d+-(?=[a-z])|[a-z]+-(?=(?:up|in|out|off|on|by)\b))/g; const UNIT = /(\d|\bmillion|\bbillion) (?=(?:aUEC|[cmµ]?SCU|min|h|s|k?m|mm|kg|million|billion|days?|hours?)(?![\w-]))/g; const NAMED = /\b([A-Z][a-z]{1,11}) (?=(?:\d{1,2}|[IVX]{1,4})(?![\w-]|[.,:]\d))/g;
const whole = typeof process === 'undefined' ? (text) => text.replace(POINT, '$1\u2060').replace(UNIT, '$1\u00a0').replace(NAMED, '$1\u00a0') : (text) => text;
function put(el, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false || kid === true || kid === '') continue;
    if (typeof kid === 'object' && !(kid instanceof Node)) console.warn('Neither words nor an element, in', el.localName, el.getAttribute('class') ?? '', JSON.stringify(kid).slice(0, 80));
    el.append(kid instanceof Node ? kid : whole(String(kid).replace(TURNS, '')));
  }
  return el;
}
function make(el, rest) {
  const props = plain(rest[0]) ? rest.shift() : {};
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function' && k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', `${el.getAttribute('class') ?? ''} ${v}`.trim());
    else if (k === 'style') { for (const [p, x] of Object.entries(v)) if (x != null) el.style.setProperty(p, x); }
    else if (AS_IS.includes(k) && !(el instanceof SVGElement)) el[k] = v;
    else el.setAttribute(DATA[k] ?? k, v === true ? '' : typeof v === 'string' ? v.replace(TURNS, '') : v);
  }
  return put(el, rest);
}
/**
 * Makes an element: h('p.quiet', { title: 'x' }, 'text', [more]). Text always goes in as text, so nothing from the web can become markup.
 * Options: on… listens, class adds, style { '--at': '3px' }, and in short: key (data-key), hint (shown on hover and focus), ear (aria-label), only and not ('wide', 'narrow tall').
 */
export function h(tag, ...rest) { const [name, ...c] = tag.split('.'); const el = document.createElement(name); if (c.length) el.className = c.join(' '); return make(el, rest); }
/** The same for drawings: s('circle.dot', { r: 4 }). */
export function s(tag, ...rest) { const [name, ...c] = tag.split('.'); const el = document.createElementNS(NS, name); if (c.length) el.setAttribute('class', c.join(' ')); return make(el, rest); }
/** Adds to an element what stands there already or takes its place. */
export const add = (el, ...kids) => put(el, kids);
/** Is there anything to show in these words? */
export const some = (x) => [x].flat(Infinity).some((k) => k != null && k !== false && k !== true && k !== '');
/** The words of a line without their signs, for the ear and for keys. */
export const heard = (x) => [x].flat(Infinity).map((k) => (k instanceof Node ? k.textContent : k == null || k === false || k === true ? '' : String(k))).join(' ').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim();
let n = 0;
export const uid = (word = 'x') => `${word}-${++n}`;

/** What the frame does for the parts. It puts its own functions in here at the start; without a frame, in the gallery and in tests, a press does nothing but tell. */
export const doors = {
  go: (address) => console.info('go', JSON.stringify(address)),
  back: () => console.info('back'),
  toast: (words) => console.info('toast', words),
  ask: (fact) => console.info('ask', fact),
};
/** An address in one form, whatever way it was written: ['sell', { tab: 'worth' }], { screen: 'sell', tab: 'worth' } or 'home'. */
export function address(go) {
  if (typeof go === 'string') return [go, {}];
  if (Array.isArray(go)) return [go[0], go[1] ?? {}];
  if (go?.screen) { const { screen, ...params } = go; return [screen, params.params ?? params]; }
  return null;
}
/**
 * Everything that can be pressed is made here. `go` is an address (then it is a link) or a function (then it is a button); without it the thing stands there and does nothing.
 * press('.row', { go, key, ear, hint, off }, ...words). `off` is the reason why it cannot be pressed now: it stays in the row of Tab and says the reason.
 */
/** Runs what a press or a field asked for. What goes wrong is said in a short note in the words of the error, so no press ends in silence, and no page has to catch anything. */
export function tried(run, ...args) {
  const said = (err) => { console.error(err); doors.toast(err.message); };
  try { const made = run?.(...args); return typeof made?.then === 'function' ? made.then((x) => x, said) : made; } catch (err) { said(err); return undefined; }
}
export function press(cls, { go = null, off = null, ...options } = {}, ...kids) {
  const to = typeof go === 'function' ? go : go && (() => doors.go(address(go)));
  if (!to && !off) return h(`span${cls}`, options, kids);
  const link = to && typeof go !== 'function';
  return h(`${link ? 'a' : 'button'}${cls}`, {
    ...(link ? { href: '#', draggable: 'false' } : { type: 'button' }), ...(off ? { 'aria-disabled': 'true', hint: off } : {}), ...options,
    onclick: (e) => { if (link) e.preventDefault(); if (!off) return tried(to, e); },
  }, kids);
}

// --- What was open, picked or typed is kept over a new drawing and on the way back ---
let memory = new Map();
let used = new Map();
let path = ''; // the fold one is in
/** Draws with the memory of one stop: everything that kept() is asked for while `draw` runs belongs to it. The frame does this for each page. */
export function within(map, draw) { const was = [memory, used, path]; [memory, used, path] = [map, new Map(), '']; try { return draw(); } finally { [memory, used, path] = was; } }
/** What is drawn later, when somebody opens it, belongs to the stop too: const draw = inside('What can go wrong', content) while the page is drawn, draw() at any time. Names in there keep apart from those outside. */
export function inside(name, draw) { const [mine, there] = [memory, `${path}${name}/`]; return () => { const was = [memory, used, path]; [memory, used, path] = [mine, new Map(), there]; try { return draw(); } finally { [memory, used, path] = was; } }; }
/** A thing that is remembered under a name: const open = kept('good to know', false); open.value = true. Two of the same name in one page keep apart by their order. Ask for it while the page is drawn, not in a press: there use the thing itself. */
export function kept(name, start) {
  const nth = (used.get(name) ?? 0) + 1; used.set(name, nth);
  const key = `${path}${name}${nth > 1 ? `#${nth}` : ''}`; const mine = memory;
  return { get value() { return mine.has(key) ? mine.get(key) : start; }, set value(v) { mine.set(key, v); }, get told() { return mine.has(key); }, forget: () => mine.delete(key) };
}

const PRESS = ':is(a[href], button, input, select, textarea, summary, [tabindex="0"]):not(:disabled)';
const named = (el) => el.dataset.key ?? `${el.localName} ${el.getAttribute('aria-label') ?? el.closest('label')?.querySelector('span')?.textContent ?? el.textContent}`;
const line = (el) => (!el.matches(PRESS) && el.matches('[tabindex="-1"]') ? `${el.localName}[tabindex="-1"]` : null); // the large line has the focus once a page is open: whatever it says after the next drawing, the keyboard goes on from there
const alike = (root, name) => [...root.querySelectorAll(PRESS)].filter((x) => named(x) === name);
/**
 * A part that is drawn again throws away what was pressed or typed in, and then the keyboard is nowhere. Ask this before, and call the answer with the new part:
 * the focus stands on the same thing again, with the same half typed text and the caret where it was.
 */
export function keeping(old) {
  const at = document.activeElement;
  if (!at || at === old || !old?.contains(at)) return () => false;
  const name = named(at); const large = line(at); const nth = alike(old, name).indexOf(at); const byKeys = at.matches(':focus-visible'); const goesOn = byKeys || large || 'selectionStart' in at || !document.hasFocus(); // what one typed in is gone, or another program is in front: whoever comes back begins at the large line and not at nothing
  const typed = 'selectionStart' in at && at.type !== 'password' && !at.closest('.secret') && { value: at.value, from: at.selectionStart, to: at.selectionEnd }; // a secret is typed once more and never handed on
  return (now) => {
    const all = alike(now, name); const to = all[nth] ?? all.at(-1) ?? (large && now.querySelector(large)) ?? (goesOn ? now.querySelector('h1[tabindex="-1"], .answer [tabindex="-1"]') ?? now.querySelector('[tabindex="-1"]') ?? [...now.querySelectorAll(PRESS)].find((x) => x.checkVisibility()) : null);
    if (!to) return false;
    to.focus({ preventScroll: true, focusVisible: byKeys });
    if (typed && 'selectionStart' in to) { if (to.value !== typed.value) to.value = typed.value; if (typed.from != null) try { to.setSelectionRange(typed.from, typed.to); } catch { /* a field without a caret */ } }
    return true;
  };
}
/** What the keyboard stands on in there, to be found again in a later drawing: { keys: it came there by the keyboard, find(root) }. Of a row of tabs that is the open one. null for the large line, a field (nobody types on where one comes back) and the way back. */
export function standing(root) {
  const at = document.activeElement; if (!at || !root?.contains(at) || !at.matches(PRESS) || at.matches('input, textarea, select') || at.closest('.back')) return null; const name = named(at); const nth = alike(root, name).indexOf(at);
  return { keys: at.matches(':focus-visible'), find(now) { const to = alike(now, name)[nth]; const is = to?.closest('[role="tablist"]')?.querySelector('[aria-selected="true"]') ?? to; return is?.checkVisibility() ? is : null; } };
}
/** Puts new things into an element in place of the old ones and keeps the focus: for a part that draws itself again. */
export function set(el, ...kids) { const back = keeping(el); el.replaceChildren(); put(el, kids); back(el); return el; }

/** One part that breaks must not take the page with it: it says so in its place, and the rest stands. */
export function guarded(draw, again = null) {
  try { return draw(); } catch (err) {
    console.error(err);
    return h('p.broken', { role: 'status' }, 'This part could not be drawn. ', again && press('.small-button', { go: again }, 'Try again'), h('small', `What went wrong: ${err.message}`));
  }
}

// --- The form of the window ---
/** 'tall', 'wide' or 'narrow': see theme.css. */
export const form = () => getComputedStyle(document.documentElement).getPropertyValue('--form').trim() || 'tall';
/** Tells when the form changes. Most parts do without it: @container style(--form: wide) in their css does the same. */
export function onForm(fn) { let was = form(); addEventListener('resize', () => { const now = form(); if (now !== was) { was = now; fn(now); } }); }

/**
 * One thing out of a row with the arrow keys, Home and End, as Windows does it; Tab goes past the row. `items` finds them, `picked` says which one Tab reaches first.
 * With `onpick` the arrow also chooses (tabs, choices), without it only the focus moves (lists, maps).
 */
export function walk(root, { items = PRESS, across = false, onpick = null, picked = '[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], [aria-current="true"]' } = {}) {
  const all = () => [...root.querySelectorAll(items)].filter((x) => x.checkVisibility());
  const first = () => { const list = [...root.querySelectorAll(items)]; const on = list.find((x) => x.matches(picked)) ?? list[0]; for (const x of list) x.tabIndex = x === on ? 0 : -1; };
  first();
  root.addEventListener('keydown', (e) => {
    const list = all(); const i = list.indexOf(document.activeElement); if (i < 0 || e.altKey || e.ctrlKey) return;
    const to = { [across ? 'ArrowRight' : 'ArrowDown']: i + 1, [across ? 'ArrowLeft' : 'ArrowUp']: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to == null || !list[to]) return;
    e.preventDefault(); e.stopPropagation();
    for (const x of list) x.tabIndex = x === list[to] ? 0 : -1;
    list[to].focus(); if (onpick) onpick(list[to]);
  });
  return root;
}

/** Draws into a box for the room it has, and again when that changes: sized(box, (width, height) => svg). So the letters in a drawing are never scaled with it. The box gets its height from css. */
export function sized(box, draw) {
  let was = null; let now = null; box.drawn = { draw, get at() { return was; }, get html() { return now.outerHTML; } }; // so frame/page.mjs can tell whether it would look the same now
  new ResizeObserver(() => { const [w, tall] = [box.clientWidth, box.clientHeight]; if (!w || !tall || (was && was[0] === w && was[1] === tall)) return; was = [w, tall]; const next = draw(w, tall); if (now) now.replaceWith(next); else box.append(next); now = next; }).observe(box);
  return box;
}

const ruler = () => (ruler.pen ??= document.createElement('canvas').getContext('2d'));
/** How wide a text would be: wide('12,000', 56, 700). */
export const wide = (text, size, weight = 400) => { const pen = ruler(); pen.font = `${weight} ${size}px Bahnschrift, "Segoe UI", sans-serif`; return pen.measureText(String(text)).width; };
/** Gives an element the first of these sizes at which its words need no more than `rows` rows, now and whenever its room changes: fitted(h1, [56, 40, 32], 2). It writes them to data-size. */
export function fitted(el, sizes, rows = 1) {
  let was = null; el.dataset.size = sizes[0];
  const eye = new ResizeObserver(() => {
    const room = el.clientWidth; if (!room || room === was) return; was = room; eye.unobserve(el); // its own new height is no news
    for (const size of sizes) { el.dataset.size = size; const high = parseFloat(getComputedStyle(el).lineHeight); if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= high * (size === sizes[0] ? 1 : rows) + 2) break; }
    requestAnimationFrame(() => el.isConnected && eye.observe(el));
  });
  eye.observe(el); return el;
}
