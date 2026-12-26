// Lists: rows that open something, tables that sort, tiles that are one press each. Owner: builder "words".
import { h, add, set, press, some, heard, kept, walk, fitted } from './base.mjs';
import { num, percent, plural } from './say.mjs';
import { sign } from './signs.mjs';
import { crate, photo, thing } from './art.mjs';
import { age, empty as nothing } from './words.mjs';
import { button, toggle } from './press.mjs';

const list = (x) => (x == null || x === false ? [] : Array.isArray(x) ? x.filter((k) => k != null && k !== false && k !== '') : [x]);
const pic = (p, size) => (p === 'crate' ? crate(size) : typeof p === 'string' ? thing(p) : p);
/** What stands at the end of an age: an element as it is, a time or an offer through age(). */
const old = (a, how = 'row') => (a == null ? null : a instanceof Node ? a : age(a, { how }));

const STOP = '.go:is(a, button, [tabindex])'; // a row that opens nothing is a stop only when it has a hint, which nobody without a mouse would see else
/** A list in groups is one list for the arrows: past the last row of a group they go on in the next one of the same card or column. Home and End stay in the group. */
const onwards = (box) => box.addEventListener('keydown', (e) => {
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; const near = by && !e.defaultPrevented && !e.altKey && !e.ctrlKey && box.closest('.card, .pop, [class^="r-"]'); if (!near) return;
  const all = [...near.querySelectorAll(`.rows ${STOP}`)].filter((x) => x.checkVisibility()); const i = all.indexOf(document.activeElement); const to = i < 0 ? null : all[i + by]; if (!to) return;
  e.preventDefault(); e.stopPropagation(); for (const x of to.closest('.rows').querySelectorAll(STOP)) x.tabIndex = x === to ? 0 : -1; to.focus();
});
/** Numbers one compares end at one edge: every row keeps the room of the widest age free behind its number. Only a row that would need one more line for that stays as it is. */
const even = (box) => {
  let was = 0; const fit = () => {
    was = box.clientWidth; const ends = [...box.querySelectorAll('.row:not(.lead) .end')].filter((x) => x.querySelector('em')); for (const x of ends) x.style.paddingRight = '';
    const behind = ends.map((x) => x.getBoundingClientRect().right - x.querySelector('em').getBoundingClientRect().right); const most = Math.max(0, ...behind); const short = ends.map((x, i) => [x, most - behind[i], x.closest('.row')]).filter(([, room]) => room >= 1); const high = short.map(([, , row]) => row.offsetHeight);
    for (const [x, room] of short) x.style.paddingRight = `${room}px`; for (const x of short.filter(([, , row], i) => row.offsetHeight > high[i])) x[0].style.paddingRight = '';
  };
  new ResizeObserver(() => { if (box.clientWidth !== was) fit(); }).observe(box); return fit;
};
/**
 * A list. One row is one press, and what it opens stands beside it (or covers it in a narrow window).
 * look 'two' (name 18 px, a small line under it), 'one' (one line of 48 px), 'tall' (56 px, with a picture of 44).
 * A row: { id, go, name, marks: [tag(…)], line: 'words' or ['106,250 in 19 min', system('Pyro')], sign, tone, picture, number, unit, age, bar: 0 to 1, drawn: any part under the words, tick: { on, onturn, words }, button: { words, go }, here, off, ear, hint: a sentence for hover and focus }.
 * lead: { picture, note } makes the first row the large one. first: so many, then the button "Show 12 more"; more: other words for it, or false for none (a link under the list leads on). heads: { name, number }.
 */
export function rows({ rows: all, open = null, look = 'two', lead = null, first = Infinity, more: words = null, heads = null, empty = null, about = 'List', key = 'rows', only, not } = {}) {
  const shown = kept(`${key} shown`, first); const items = list(all);
  if (!items.length) return empty ? h('div.none', { only, not }, typeof empty === 'string' ? h('p.quiet', empty) : empty instanceof Node ? empty : nothing({ at: 'card', level: 3, ...empty })) : null;
  const row = (r, i) => {
    const large = lead && i === 0; const isOpen = open != null && r.id === open;
    const number = some(r.number) && (large ? h('strong', r.number, some(r.unit) && h('small.quiet', ' ', r.unit)) : h('em', r.number, some(r.unit) && h('small.quiet', ' ', r.unit)));
    const line = list(r.line).map((x, i) => [i > 0 && ' ', h('span', x)]);
    return h('li.row', { class: [large ? 'lead' : '', r.here ? 'here' : '', isOpen ? 'open' : '', r.tone ?? ''].join(' ') },
      r.tick && toggle({ look: 'tick', key: `${key} tick ${r.id}`, words: h('span.unseen', r.tick.words ?? heard(r.name)), on: r.tick.on, onturn: r.tick.onturn }),
      press('.go', { go: r.go, off: r.off, ear: r.ear, key: `${key} ${r.id ?? i}`, 'aria-current': isOpen ? 'true' : null, ...(some(r.hint) && !r.off && { hint: heard(r.hint), tabindex: r.go ? null : 0 }) },
        large && lead.picture && h('span.banner', { not: 'wide' }, h('img', { src: photo(lead.picture), alt: '' })),
        !large && (r.picture ? h('span.portrait', pic(r.picture, 44)) : r.sign && sign(r.sign)),
        h('span.text', h('b', r.name, list(r.marks).map((m) => [' ', m])), ' ', large && number, ' ', line.length > 0 && h('small', line), ' ', large && some(lead.note) && h('span.remark', lead.note), r.drawn), ' ',
        !large && (number || r.age != null) && h('span.end', number, ' ', old(r.age)),
        r.bar != null && h('i.bar', { style: { width: `${Math.max(0, Math.min(1, r.bar)) * 100}%` } })),
      r.button && (r.button instanceof Node ? r.button : button({ kind: 'small', key: `${key} do ${r.id ?? i}`, ...r.button })));
  };
  const from = shown.value; const box = h('ol.rows', { class: `as-${look}${items.some((r) => r.button) ? ' beside' : ''}`, ear: heard(about) }, items.slice(0, from).map(row)); // beside: a button in one row keeps its room free in all, so the numbers stand under each other
  walk(box, { items: STOP, picked: '[aria-current="true"]' }); onwards(box); const level = even(box);
  const foot = words !== false && items.length > from && h('p.rest', button({ kind: 'small', key: `${key} more`, words: words ?? `Show ${num(items.length - from)} more`, go: () => {
    shown.value = Infinity; const more = items.slice(from).map((r, i) => row(r, from + i)); foot.remove(); add(box, more); level(); for (const x of more) for (const go of x.querySelectorAll(STOP)) go.tabIndex = -1;
    const at = more[0].querySelector(STOP) ?? more[0]; at.tabIndex = at === more[0] ? -1 : 0; at.focus();
  } }));
  return h('div.list', { only, not, key }, heads && h('p.heads', h('span', heads.name), ' ', h('span', heads.number)), box, foot);
}

/**
 * A table: heads that sort, rows that open. heads: [{ id, words, side: 'right', sort: 'down' | 'up' | false, spare, only, not }] (the first head is the name of the row); 'down' means that the largest comes first. spare: true for a column that can be missed: where the table finds no room these go, the last one first.
 * rows: [{ id, go, here, tone, sign, cells: { price: { words, value, line, tone, bar } } or plain words }]. What has no value stands last, whichever way it is sorted.
 * sort: ['price', 'down'], or only 'price' in the way of its head; onsort(id, way) when the page asks the app for the order, else the table sorts by itself and remembers it. The heads stay in sight under the search row while the page moves. A press anywhere on a row opens it, the keyboard finds the name.
 */
export function table({ heads, rows: all, sort = null, onsort = null, first = 20, step = 50, about = 'Table', empty = 'Nothing fits.', key = 'table', only, not } = {}) {
  const starts = (c) => c?.sort || (c?.side ? 'down' : 'up'); const order = kept(`${key} sort`, typeof sort === 'string' ? [sort, starts(heads.find((c) => c.id === sort))] : Array.isArray(sort) ? sort : null); const shown = kept(`${key} shown`, first); const items = list(all);
  const cell = (r, id) => { const c = r.cells?.[id] ?? r[id]; return c && typeof c === 'object' && !(c instanceof Node) && !Array.isArray(c) ? c : { words: c, value: typeof c === 'number' ? c : c == null || c === '' ? null : heard(c) }; };
  const sorted = () => { const [id, way] = order.value ?? []; if (!id || onsort) return items; const v = (r) => cell(r, id).value ?? null; return [...items].sort((a, b) => { const [x, y] = [v(a), v(b)]; if (x == null || y == null) return (x == null) - (y == null); const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true }); return way === 'up' ? d : -d; }); };
  const box = h('div.table', { only, not, key, tabindex: '-1' });
  const head = (c) => { const on = order.value?.[0] === c.id; const way = on ? order.value[1] : null; const turn = () => { const next = on ? (way === 'down' ? 'up' : 'down') : starts(c); order.value = [c.id, next]; if (onsort) onsort(c.id, next); else paint(); };
    return h('th', { scope: 'col', class: c.side === 'right' ? 'right' : '', only: c.only, not: c.not, 'aria-sort': on ? (way === 'up' ? 'ascending' : 'descending') : null }, c.sort === false ? h('span', c.words) : h('button', { type: 'button', key: `${key} sort ${c.id}`, onclick: turn }, h('span', c.words), sign(way === 'up' ? 'arrowup' : 'arrowdown', { size: 16, class: on ? '' : 'none' }))); };
  const line = (r, i) => h('tr', { class: [r.here ? 'here' : '', r.go ? 'opens' : '', r.tone ?? ''].join(' '), onclick: r.go && ((e) => { if (!e.target.closest('a, button')) e.currentTarget.querySelector('.go').click(); }) }, heads.map((c, n) => { const x = cell(r, c.id); const words = typeof x.words === 'number' ? num(x.words) : x.words;
    return h(n ? 'td' : 'th', { scope: n ? null : 'row', class: [c.side === 'right' ? 'right' : '', x.tone ?? ''].join(' '), only: c.only, not: c.not }, n ? [some(words) ? h('span', words) : h('span.quiet', x.none ?? c.none ?? ''), some(x.line) && [' ', h('small.quiet', x.line)], x.bar != null && h('span.rail', { class: some(words) || some(x.line) || some(x.none ?? c.none) ? null : 'alone', role: 'img', ear: percent(x.bar) }, h('i.bar', { style: { width: `${Math.max(0, Math.min(1, x.bar)) * 100}%` } }))] : [press('.go', { go: r.go, key: `${key} ${r.id ?? i}` }, r.sign && sign(r.sign), h('span', words)), some(x.line) && [' ', h('small.quiet', x.line)]]); }));
  const more = (now) => h('p.rest', button({ kind: 'small', key: `${key} more`, words: `Show ${num(Math.min(step, now.length - shown.value))} more`, go: () => { const at = shown.value; shown.value += step; paint(); const to = box.querySelectorAll('tbody tr')[at]?.querySelector('.go:is(a, button)'); if (to) { to.tabIndex = 0; to.focus(); } } }), h('span.quiet', `${num(shown.value)} of ${plural(now.length, 'row')}`));
  const paint = () => {
    if (!items.length) return set(box, typeof empty === 'string' ? h('p.quiet', empty) : empty instanceof Node ? empty : nothing({ at: 'card', level: 3, ...empty }));
    const now = sorted(); const body = h('tbody', now.slice(0, shown.value).map(line)); set(box, h('table', h('caption.unseen', about), h('thead', h('tr', heads.map(head))), body), now.length > shown.value && more(now)); walk(body, { items: '.go:is(a, button)' }); if (box.isConnected) fits();
  };
  const spare = heads.map((c, n) => (c.spare ? n : 0)).filter(Boolean).reverse(); let was = 0;
  /** Columns that can be missed go while the table is wider than its room, or while a row needs more than two lines and it helps. What is too wide even then slides by itself, its heads with it. */
  const fits = () => {
    const all = box.querySelector('table'); was = box.clientWidth; if (!all || !was) return; const lines = [...all.querySelectorAll('tr')]; let gone = 0; const show = (n) => { gone = n; for (const r of lines) for (const [i, c] of spare.entries()) r.children[c].hidden = i < n; };
    const wide = () => all.offsetWidth > box.clientWidth - 30; const high = () => lines.some((r) => r.offsetHeight > 72); const drop = (still) => { while (gone < spare.length && still()) show(gone + 1); }; show(0); drop(wide); const least = gone; drop(high); if (gone > least && high()) show(least);
    box.classList.toggle('slides', wide());
  };
  paint(); const eye = new ResizeObserver(() => { if (box.clientWidth === was) return; eye.unobserve(box); fits(); requestAnimationFrame(() => eye.observe(box)); }); eye.observe(box); // its own new height is no news
  return box;
}

/**
 * Tiles: every one is a press of its own. across: how many side by side in a wide enough column.
 * look 'tile' (a small card), 'door' (large words and one line), 'counts' (drawings with a number under each, without edges: for the side of a card. The drawings stand on one line, whatever stands below them).
 * Doors, also cards with door: true, are the question of a page: each is a stop for Tab, and left and right go between them. So no walk() around them.
 * A tile: { id, go, over, name, line, number, unit, sign, picture, tag, done: { have, of }, tone, pressed, off, zoom: its name so many times as large, for a tile that shows a size of letters }, or an element, that then fills its place: toggle({ look: 'tile' }).
 */
export function tiles(all, { across = 2, look = 'tile', about = null, key = 'tiles', only, not } = {}) {
  const long = (strong) => (strong.firstChild.data?.length > 9 ? fitted(strong, [28, 22, 18]) : strong); // ten signs and more, a sum of millions, else stand out of a narrow tile
  const tile = (t, i) => (t instanceof Node ? h('li', t) : h('li', press('.tile', { go: t.go, off: t.off, key: `${key} ${t.id ?? i}`, class: [t.tone ?? '', t.zoom ? 'zoomed' : ''].join(' '), style: t.zoom ? { '--zoom': t.zoom } : null, 'aria-pressed': t.pressed == null ? null : String(!!t.pressed) },
    t.picture ? h('span.portrait', pic(t.picture, 56)) : t.sign && sign(t.sign, { size: 24 }),
    h('span.text', some(t.over) && [h('small.quiet', t.over), ' '], some(t.number) && [long(h('strong', typeof t.number === 'number' ? num(t.number) : t.number, some(t.unit) && h('small.quiet', ' ', t.unit))), ' '], some(t.name) && [h('b', t.name, t.tag && [' ', t.tag]), ' '], some(t.line) && h('span.line', t.line), t.done && h('span.meter', { ear: `${num(t.done.have)} of ${num(t.done.of)}` }, h('i', { style: { width: `${t.done.of > 0 ? Math.min(100, t.done.have / t.done.of * 100) : 0}%` } }))))));
  const items = list(all); if (!items.length) return null;
  const box = h('ul.tiles', { class: `as-${look}${look === 'counts' ? ' fills' : ''}`, only, not, ear: about, key, style: { '--across': across, '--least': across > 2 ? '144px' : null, '--down': look === 'counts' ? Math.ceil(items.length / across) : null } }, items.map(tile));
  const doors = () => [...box.querySelectorAll('.as-door > li > :is(a, button).tile, .card.as-door .title')]; if (!doors().length) return box;
  box.addEventListener('keydown', (e) => { const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; const all = doors(); const i = all.indexOf(document.activeElement); const to = by && i >= 0 && !e.altKey && !e.ctrlKey && all[i + by]; if (!to) return; e.preventDefault(); e.stopImmediatePropagation(); to.focus(); });
  return box;
}
