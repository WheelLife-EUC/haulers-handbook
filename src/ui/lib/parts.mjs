import { h, set } from './dom.mjs';
import { num } from './format.mjs';
import { systemMark, spot, age, room, stock } from './price.mjs';
import { call, go, stay, openEntry, toast } from './nav.mjs';

const quiet = (fn) => (e) => { e.stopPropagation(); fn(e); };
export const button = (text, onclick, props = {}) => h('button', { type: 'button', onclick: quiet(onclick), ...props }, text);
export const link = (text, onclick) => h('button.link', { type: 'button', onclick: quiet(onclick) }, text);
export const goLink = (text, screen, params) => link(text, () => go(screen, params));
/** A link to an item, or plain text when the item is not in the data. */
export const entryLink = (text, id, kind = 'item') => (id ? link(text, () => openEntry({ id, kind })) : text);
export const outLink = (text, url) => (url ? h('button.link.out', { type: 'button', title: url, onclick: quiet(async () => { if (await call('openLink', url) === false) toast(`The helper does not open pages on ${new URL(url).hostname}.`); }) }, text) : null);

export const list = (...parts) => parts.flat().filter((x) => x != null && x !== '' && x !== false).flatMap((x, i) => (i ? [', ', x] : [x]));
export const place = (o) => (o ? [systemMark(o.system), spot(o).place] : null);
export const system = (name) => (name ? [systemMark(name, true), name] : h('span.dim', 'not listed'));
export const systems = (names) => (names.length ? names.map((n) => h('span.sys', systemMark(n, true), n)) : h('span.dim', 'not listed'));
export const cash = (n) => (n == null ? h('span.dim', 'no price') : h('b.cash', num(n)));
export const empty = (...text) => h('p.empty', text);
export const loading = (text = 'Loading…') => h('p.loading', { role: 'status' }, text);
export const problem = (text) => h('p.problem', text);
export const section = (title, ...kids) => h('section', h('h2', title), kids);
export const letter = (text) => h('div.letter', String(text).split(/\n{2,}/).filter((p) => p.trim()).map((p) => h('p', p.split('\n').flatMap((l, i) => (i ? [h('br'), l] : [l])))));
export const facts = (rows) => { const real = rows.filter(([, v]) => v != null && v !== '' && v !== false && !(Array.isArray(v) && !v.length)); return real.length ? h('dl.facts', real.map(([k, v]) => h('div', h('dt', k), h('dd', v)))) : null; };
export const picture = (url, name) => (url ? h('img.photo', { src: url, alt: name, loading: 'lazy', onerror: (e) => e.target.remove() }) : null);

export const select = (label, value, options, onchange) => h('label.field', h('span', label), h('select', { onchange: (e) => onchange(e.target.value) }, options.map(([v, text]) => h('option', { value: v, selected: String(v) === String(value ?? '') }, text))));
/** `cleared` is called when the player empties the box. Without it that means 0. A number the box can't take gives way to the last good one. */
export function amount(label, value, onchange, { unit = '', min = 0, step = 'any', size = 9, cleared = null } = {}) {
  let last = value;
  const typed = (e) => {
    if (e.target.value === '' && cleared) return cleared();
    const n = Number(e.target.value);
    if (Number.isFinite(n) && n >= min) { last = e.target.value; onchange(n); } else e.target.value = last;
  };
  const enter = (e) => { last = e.target.value; }; // the page may have put another one there since
  return h('label.field', h('span', label), h('span.with', h('input', { type: 'number', min, step, value, style: { width: `${size}ch` }, onfocus: enter, onchange: typed }), unit && h('small', unit)));
}
/** `fixed` says in words why the box can't be changed here. */
export const tick = (label, value, onchange, fixed = null) => h('label.tick', { title: fixed }, h('input', { type: 'checkbox', checked: value, disabled: !!fixed, onchange: (e) => onchange(e.target.checked) }), h('span', label));
export function find(value, placeholder, onfind) {
  let timer = null;
  return h('input.find', { type: 'search', value, placeholder, 'aria-label': placeholder, spellcheck: 'false', oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => onfind(e.target.value), 120); } });
}
/** Left and right go from tab to tab, and Enter opens the one the keyboard is on. */
function sideways(e) {
  const next = !e.altKey && { ArrowLeft: e.target.previousElementSibling, ArrowRight: e.target.nextElementSibling }[e.key];
  if (next) { e.preventDefault(); next.focus(); }
}
export const tabs = (options, value, onpick) => h('div.tabs', { role: 'tablist', onkeydown: sideways }, options.map(([v, text]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(v === value), onclick: () => onpick(v) }, text)));
/** Does what a form asks for. What is wrong with it is said right under its boxes, and the keyboard goes to the box that `wrong` finds. */
export async function attempt(form, act, wrong) {
  const note = form.querySelector('.problem') ?? form.appendChild(h('p.problem', { role: 'alert' }));
  note.textContent = '';
  try { await act(); } catch (err) { note.textContent = err.message; wrong().focus(); }
}
export const systemPick = (value, onchange, names) => select('System', value, [['', 'All systems'], ...names.map((n) => [n, n])], onchange);

/**
 * A table whose rows open something. Columns: { label, cell(row), by(row) to sort on, num for right-aligned }.
 * Missing values always sort last.
 */
export function table(columns, rows, { onpick = null, picked = null, key = (r) => r.id ?? r.uuid ?? r.key, none = 'Nothing matches.', kind = '' } = {}) {
  if (!rows.length) return empty(none);
  let order = null;
  const head = h('tr');
  const body = h('tbody');
  const sortBy = (c) => {
    const text = rows.some((r) => typeof c.by(r) === 'string');
    order = order?.c === c ? { c, down: !order.down } : { c, down: !text };
    draw();
  };
  function draw() {
    const list = order ? [...rows].sort((a, b) => {
      const [x, y] = [order.c.by(a), order.c.by(b)];
      if (x == null || y == null) return (x == null) - (y == null);
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (order.down ? -1 : 1);
    }) : rows;
    set(head, columns.map((c) => h('th', { class: c.num ? 'num' : '', scope: 'col', 'aria-sort': order?.c === c ? (order.down ? 'descending' : 'ascending') : null }, c.by ? h('button', { type: 'button', onclick: () => sortBy(c) }, c.label) : c.label)));
    set(body, list.map((r) => {
      const tr = h('tr', { class: `${onpick ? 'can' : ''} ${picked != null && key(r) === picked ? 'on' : ''}` });
      const pick = () => { for (const x of body.querySelectorAll('.on')) x.classList.remove('on'); tr.classList.add('on'); onpick(r); };
      if (onpick) tr.addEventListener('click', pick);
      columns.forEach((c, i) => tr.append(h('td', { class: c.num ? 'num' : '' }, i === 0 && onpick ? h('button.open', { type: 'button' }, c.cell(r)) : c.cell(r))));
      return tr;
    }));
  }
  draw();
  body.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = [...body.querySelectorAll('button.open')];
    const next = all[all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (next) { e.preventDefault(); next.focus(); }
  });
  return h('div.wide', { class: kind }, h('table', h('thead', head), body));
}

/** Two lines in one cell: the name, and what it is. */
export const named = (name, what, mark = null) => [h('span.name', name, mark), what && h('small.what', what)];
export const illegal = () => h('span.bad', 'illegal');
/** Goes behind the name of anything that came with the newest patch. */
export const newMark = (x) => (x?.isNew ? h('span.mark', 'new') : null);

/** Every shop for one thing. Shows the best few until asked for all. */
export function shops(offers, { kind = 'sell', few = 6 } = {}) {
  const box = h('div');
  const draw = (all) => set(box,
    table([
      { label: 'Price', num: true, by: (o) => o.price, cell: (o) => (kind === 'sell' ? h('b.cash', num(o.price)) : h('b', num(o.price))) },
      { label: 'Where', by: (o) => spot(o).place, cell: (o) => [h('span.name', place(o)), h('small.what', list(spot(o).counter, kind === 'sell' ? room(o) : stock(o), kind === 'sell' && o.stolen && 'takes stolen goods'))] },
      { label: 'Reported', num: true, by: (o) => o.updatedAt, cell: age },
    ], all ? offers : offers.slice(0, few)),
    !all && offers.length > few && button(`Show all ${offers.length}`, () => draw(true), { class: 'more' }));
  draw(offers.length <= few + 2);
  return box;
}

/** The list on the left and, once something is picked, its details on the right. */
export function split(root, { wide = false } = {}) {
  const left = h('div.list');
  const pane = h('aside.pane', { class: wide ? 'roomy' : '', hidden: true, 'aria-label': 'Details' });
  root.append(h('div.split', left, pane));
  const close = () => { pane.hidden = true; pane.replaceChildren(); for (const x of left.querySelectorAll('tr.on, li.on')) x.classList.remove('on'); };
  /** Closed by the player: Back shouldn't open it again, and the keyboard goes on from the same row. */
  const shut = () => { const from = left.querySelector('.on button.open'); close(); stay({ id: null }); from?.focus({ preventScroll: true }); from?.scrollIntoView({ block: 'nearest' }); };
  pane.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } });
  /** The arrow keys go from line to line, whatever the list is made of, and from the first one back up to the search box. */
  left.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !['ArrowDown', 'ArrowUp'].includes(e.key) || !e.target.matches('button.open, .find')) return;
    const all = [...left.querySelectorAll('button.open')];
    const at = all.indexOf(e.target);
    const next = e.key === 'ArrowDown' ? all[at + 1] : at ? all[at - 1] : left.querySelector('.find') ?? document.querySelector('#top .find');
    if (next) { e.preventDefault(); next.focus(); }
  });
  return {
    left, close,
    /** Opens the pane and hands back an empty body. A late answer for an older pick lands in a body nobody sees. */
    open() {
      const body = h('div.body', loading());
      const x = h('button.close', { type: 'button', 'aria-label': 'Close details', title: 'Close', onclick: shut }, '×');
      set(pane, x, body);
      pane.hidden = false;
      pane.scrollTop = 0;
      // In a narrow window the details cover the list. With the keyboard, whoever opens them wants to go on there.
      if (getComputedStyle(left).display === 'none' || left.querySelector('button.open:focus-visible')) x.focus({ preventScroll: true });
      return body;
    },
  };
}

/** Turns what is on screen into a checklist under Goals. */
export const goalButton = (kind, id, text = 'Add to goals') => button(text, async (e) => {
  const b = e.currentTarget ?? e.target;
  const g = await call('addGoalFrom', kind, id);
  if (!g) return toast('This one has nothing left to do.');
  b.disabled = true;
  toast('Added to your goals.', { label: 'Open goals', run: () => go('goals', { id: g.id }) });
});
export const bar = (done, total) => h('progress', { max: total || 1, value: done, 'aria-label': 'How far along it is' }, `${done} of ${total}`);
