// Everything that shows a number as a length, a place on a line or a count. Every drawing has its numbers in words beside it and one sentence for the ear; what nobody knows is said and never drawn as zero. Owner: builder "numbers".
import { h, s, add, press, sized, some, heard, form, kept, keeping, walk, wide as drawnWide } from './base.mjs';
import { num, percent, span, left, clock, when, now, fresh, late, howOld, short, counter, where, way, flight, and, day, plural, few } from './say.mjs';
import { sign } from './signs.mjs';
import { crate } from './art.mjs';
import { age, system, legend, word, info } from './words.mjs';
import { button, link } from './press.mjs';

const MIN = 60000; const HOUR = 60 * MIN; const DAY = 24 * HOUR; const NEAR = 0.03; // the border from which usually() of the words says High or Low
const list = (x) => (x == null || x === false ? [] : (Array.isArray(x) ? x : [x]).filter((k) => k != null && k !== false && k !== ''));
/** The number, or null for what is none: a value that is missing must not become a bar of zero. */
const fin = (v) => ((typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) ? Number(v) : null);
const share1 = (x) => (x > 0 ? Math.min(1, x) : 0);
const pct = (x) => `${Math.round(share1(x) * 1000) / 10}%`;
const words = (x) => (typeof x === 'number' ? num(x) : x);
/** '3 min' never breaks behind its number. */
const together = (text) => String(text).replace(/ (?=min\b)/g, ' ');
/** How wide a text is written: all digits of the window are as wide as a zero, a canvas does not know that. */
const wide = (text, size, weight) => drawnWide(String(text).replace(/\d/g, '0'), size, weight);
/** The longest word of a text as wide as it is written: what a field needs at least. */
const longest = (text, size, weight) => Math.max(0, ...heard(text).split(/[\s-]+/).map((w) => wide(w, size, weight)));
/** A board whose words keep 8 px of air and are never broken: first with smaller letters, then with the names over their rows, at last with fewer, wider fields in a line that say their column themselves. need: the longest words, in px. */
function roomy(box, columns, need, placed) {
  let was = 0; const eye = new ResizeObserver(() => {
    const W = box.clientWidth; if (!W || W === was) return; was = W; eye.unobserve(box); requestAnimationFrame(() => box.isConnected && eye.observe(box)); // its own new height is no news
    const gap = W < 600 ? 4 : 8; const air = 18; const beside = Math.min(W * 0.26, need.names); const field = (all) => (all - air * columns) / columns; const slim = field(W - beside - gap * columns); const full = field(W - gap * (columns - 1));
    const fits = (room, size) => need[size] <= room && need.small <= room && need.head <= room + 10; const [as, size] = (need.name <= beside ? [['', 16, slim], ['', 14, slim]] : []).concat([['over', 16, full], ['over', 14, full]]).find(([, n, room]) => fits(room, n)) ?? ['few', 16];
    const across = as === 'few' ? Math.max(1, Math.floor((W + gap) / (Math.max(need[16], need.small, need.head) + air + gap))) : columns; box.classList.toggle('small-words', size === 14); box.classList.toggle('names-over', as !== ''); box.classList.toggle('few', as === 'few'); box.style.setProperty('--across', String(across)); placed(as === 'few' ? across : null);
  }); eye.observe(box); return box;
}
/** The first rows of a long list and a button for the others, as in rows(). The keyboard then stands on the first new one. */
function inParts(box, items, row, { key, first, more }) {
  const shown = kept(`${key} shown`, first); const from = Math.max(1, fin(shown.value) ?? Infinity); add(box, items.slice(0, from).map(row)); if (more === false || items.length <= from) return null;
  const foot = h('p.the-rest', button({ kind: 'small', key: `${key} more`, words: some(more) ? more : `Show ${num(items.length - from)} more`, go: () => {
    shown.value = Infinity; const rest = items.slice(from).map((r, i) => row(r, from + i)); foot.remove(); add(box, rest); const live = '.go:is(a, button, [tabindex])'; for (const el of box.querySelectorAll(live)) el.tabIndex = -1;
    const to = rest[0].querySelector(live) ?? rest[0]; to.tabIndex = to === rest[0] ? -1 : 0; to.focus();
  } })); return foot;
}
/** A mark or a word at a share of a line that never sticks out at its ends: css moves it back by the same share of its own width. */
const seat = (x) => ({ left: pct(x), '--at': Math.round(share1(x) * 100) });
/** Where a value stands between from and to: evenly, or by tens (10, 100, 1,000 the same way apart). Tens have no zero, so a scale that begins there stays even. */
const at = (v, from, to, scale = 'even') => { const f = scale === 'tens' && from > 0 ? (n) => Math.log10(Math.max(n, from / 1e6)) : (n) => n; const [a, b] = [f(from), f(to)]; return b === a ? 0 : (f(v) - a) / (b - a); };
const old = (a, how = 'row') => (a == null ? null : a instanceof Node ? a : age(a, { how }));
/** Round numbers between two ends, about so many: 8,000, 9,000, 10,000. */
function round(lo, hi, most = 5) {
  if (!(hi > lo)) return [lo]; const raw = (hi - lo) / Math.max(1, most); const ten = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 2.5, 5, 10].find((k) => k * ten >= raw * 0.999) * ten; const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}
/** What is left of a ring of points where `beyond` is not above zero. It cuts the cells of marks that lie close, and the bodies on the scanner. */
const cut = (ring, beyond) => ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]; const [a, b] = [beyond(p), beyond(q)]; const cross = (a < -1e-9 && b > 1e-9) || (a > 1e-9 && b < -1e-9); return [...(a <= 1e-9 ? [p] : []), ...(cross ? [p.map((x, k) => x + (q[k] - x) * (a / (a - b)))] : [])]; });
/** Arrow keys over things that lie anywhere: to the nearest one that way. One of them stands in the row of Tab. spots: a Map of each thing and its [x, y]. */
function roam(root, spots, first = null) {
  const all = [...spots.keys()]; const turn = (to) => { for (const x of all) x.tabIndex = x === to ? 0 : -1; }; if (all.length) turn(first ?? all[0]);
  root.addEventListener('focusin', (e) => { if (spots.has(e.target)) turn(e.target); });
  root.addEventListener('keydown', (e) => {
    const from = spots.get(e.target); const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1], Home: [-1, 0], End: [1, 0] }[e.key]; if (!from || !way || e.altKey || e.ctrlKey) return;
    const last = /Home|End/.test(e.key); let best = null;
    for (const [el, [x, y]] of spots) { const [dx, dy] = [x - from[0], y - from[1]]; const along = dx * way[0] + dy * way[1]; const off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]); if (el === e.target || along <= 0 || (last && off > 0.5)) continue; const cost = last ? -along : along + 2 * off; if (!best || cost < best[0]) best = [cost, el]; }
    if (best) { e.preventDefault(); e.stopPropagation(); best[1].focus(); }
  });
  return root;
}
/** The words over the columns of bars and ranges. */
const headline = (heads) => { const all = Object.entries(heads ?? {}).filter(([, w]) => some(w)); return all.length ? h('p.heads', all.map(([k, w]) => h('span', { class: k === 'bar' ? 'room' : k }, w))) : null; };

/**
 * Bars that are held against each other.
 * look 'sums': a number, a few words, the bar under it (what the load brings here, there, as a rule); 'rows': name, bar, number and what follows it in one line, for lists of parts, guns, places; 'wide': the same with room for two lines of words, across a card.
 * A row: { id, name, value, number: 'as it is written', words, age, more: a price or a place, tone: 'best' | 'plain' | 'third', here, go, hint: a sentence for hover and focus, pieces: [{ value, words }], usual: from this value on the bar is hatched, hollow, none: 'not known' }.
 * max: the length of a full bar, else the largest value; what is above it is hatched. line: { value, words } a line through all bars ("Yours 6,912"). heads: { name, bar, number, more }. first, more: as in rows().
 */
export function bars({ rows: all, max = null, line = null, look = 'sums', heads = null, about = null, first = Infinity, more = null, key = 'bars', only, not } = {}) {
  const items = list(all); if (!items.length) return null;
  const through = look === 'sums' ? null : fin(line?.value); const most = Math.max(fin(max) ?? Math.max(1, through ?? 0, ...items.map((r) => fin(r.value) ?? 0)), 1e-9);
  // the same thing has the same step of blue in all bars; with more things than steps only neighbors differ, and the words tell them apart
  const name = (p) => p.id ?? heard(p.words).replace(/[\d.,~%]+/g, '').trim(); const kinds = [...new Set(items.flatMap((r) => list(r.pieces).map(name)))];
  const said = (p) => { const w = heard(p.words); return w && `${w}${/\d/.test(w) ? ',' : ''} ${num(p.value)}`; };
  const bar = (r, v) => {
    const parts = list(r.pieces).filter((p) => fin(p.value) > 0); const sum = parts.reduce((n, p) => n + Number(p.value), 0); const end = Math.min(fin(r.usual) ?? Infinity, v > most ? most : Infinity); const solid = v > end ? share1(end / v) : 1;
    return h('span.bar', { class: r.hollow ? 'hollow' : '', style: { width: pct(v / most) } }, v > 0 && (parts.length ? parts.map((p, i) => h('i', { class: `c${kinds.length > 3 ? i % 3 : kinds.indexOf(name(p))}`, style: { 'flex-grow': p.value / sum }, hint: said(p) || null })) : [solid > 0 && h('i', { style: { 'flex-grow': solid } }), solid < 1 && h('i.over', { style: { 'flex-grow': 1 - solid } })]));
  };
  const row = (r, i) => {
    const v = fin(r.value); const told = list(r.pieces).map(said).filter(Boolean); const hint = heard(r.hint) || (told.length > 1 ? and(told) : null); const number = some(r.number) ? r.number : v != null ? r.number ?? num(v) : null;
    return h('li', { class: [r.here ? 'here' : '', r.tone ?? 'plain'].join(' ') }, press('.go', { go: r.go, key: `${key} ${r.id ?? i}`, hint, tabindex: hint && !r.go ? 0 : null },
      look === 'sums' ? [h('b', { class: v == null ? 'none' : '' }, number ?? r.none ?? 'not known'), some(r.words) && h('span.words-of', { style: { '--long': `${Math.ceil(wide(heard(r.words), 16)) + 1}px` } }, r.words), old(r.age), v != null && h('span.room', bar(r, v))]
        : [h('span.name', h('b', r.name), some(r.words) && h('small.quiet', r.words)), h('span.room', v == null ? h('span.bar.none') : bar(r, v)), h('span.number', number ?? h('span.quiet', r.none ?? 'not known')), (some(r.more) || r.age != null) && h('span.more', { class: some(r.words) && !some(r.more) ? 'only-age' : '' }, r.more, r.age != null && [' ', old(r.age)])]));
  };
  const box = h('ul.bars', { class: `as-${look}`, ear: heard(about) || null, style: through == null ? null : { '--line': share1(through / most) } }); const foot = inParts(box, items, row, { key, first, more }); const keys = '.go:is(a, button, [tabindex])'; if (box.querySelector(keys)) walk(box, { items: keys });
  return h('div.compare', { class: 'bars', key, only, not }, h('div.held', { class: `as-${look}` }, look !== 'sums' && headline(heads), through != null && some(line.words) && h('p.through', h('span.room', h('span.of', { style: seat(through / most) }, line.words))), box), foot);
}

/**
 * Stretches on one scale: what a way pays from … to, how much cold and heat a suit bears, where a gun does its full damage. A row with one value gets a tick instead of a bar, one without any its reason in words.
 * A row: { id, name, line: 'words' or ['66,880 at Jackson’s Swap', system('Pyro')], low, high, value, words: '~45,000 to 59,500', none: 'pay not known', middle: any parts between name and bar (time, danger dots), end, age, go, hint, tone, here }.
 * from, to: the ends of the scale, else the least and the largest value; scale 'tens' or 'even'; marks: values written over it. heads: what stands over the names, over the bars, over the numbers. first, more: as in rows().
 * stretches: [{ to, words }] names pieces of the scale (worse, better). With `go` they are pressed: { to: 30, words: 'Close', line: 'under 30 m', on, go }, each as wide as its pill, and the one that is on runs behind all bars. you: 'You' puts the player at the near end.
 */
export function ranges({ rows: all, from = null, to = null, scale = 'even', marks = [], stretches = null, you = null, heads = null, unit: tail = '', about = null, first = Infinity, more = null, key = 'ranges', only, not } = {}) {
  const items = list(all); const given = list(stretches).filter((p) => fin(p.to) != null); if (!items.length && !given.length) return null; const unit = typeof tail === 'string' ? tail : '';
  const ends = [...items.flatMap((r) => [r.low, r.high, r.value]), ...list(marks), ...given.map((p) => p.to)].map(fin).filter((v) => v != null); const lo = fin(from) ?? Math.min(...ends); const hi = fin(to) ?? Math.max(...ends);
  const pills = given.some((p) => p.go); let begun = lo; let filled = 0;
  const parts = given.map((p) => { const a = begun; begun = fin(p.to); return { ...p, a, b: begun, size: Math.max(0, fin(p.share) ?? (pills ? 1 : at(begun, lo, hi, scale) - at(a, lo, hi, scale))) }; }); const whole = parts.reduce((n, p) => n + p.size, 0) || 1;
  for (const p of parts) { p.size /= whole; p.x = filled; filled += p.size; }
  const x = (v) => { const p = parts.find((q) => v <= q.b) ?? parts.at(-1); return share1(p ? p.x + p.size * share1(at(v, p.a, p.b, scale)) : at(v, lo, hi, scale)); }; const on = parts.find((p) => p.on);
  const saysOf = (r) => { const [a, b, v] = [r.low, r.high, r.value].map(fin); return some(r.words) ? r.words : a != null || b != null ? (a == null ? `up to ${num(b)}${unit}` : b == null ? `${num(a)}${unit} and more` : `${num(a)} to ${num(b)}${unit}`) : v != null ? `${num(v)}${unit}` : null; };
  const aged = items.some((r) => r.age != null) && !items.some((r) => some(r.end)); const long = items.some((r) => wide(heard(r.name), 16, 500) + wide(heard(saysOf(r) ?? r.none ?? 'not known'), 16, 600) > 296 - 16);
  const row = (r, i) => {
    const [a, b, v] = [r.low, r.high, r.value].map(fin); const bar = a != null || b != null; const [x0, x1] = [x(a ?? lo), x(b ?? hi)]; const says = saysOf(r);
    return h('li', { class: [r.here ? 'here' : '', r.tone ?? ''].join(' ').trim() }, press('.go', { go: r.go, key: `${key} ${r.id ?? i}`, hint: heard(r.hint) || null }, h('span.name', h('b', r.name), some(r.line) && h('small.quiet', Array.isArray(r.line) ? list(r.line).map((x, k) => [k > 0 && ' ', h('span', x)]) : r.line)), some(r.middle) && h('span.middle', r.middle),
      h('span.room', { class: bar || v != null ? '' : 'none' }, parts.slice(1).map((p) => h('i.edge', { style: { left: pct(p.x) } })), bar && h('i.stretch', { style: { left: pct(x0), width: pct(x1 - x0) } }), v != null && h('i.tick', { style: { left: pct(x(v)) } })),
      h('span.number', says ?? h('span.quiet', r.none ?? 'not known')), (some(r.end) || r.age != null) && h('span.end', r.end, r.age != null && [some(r.end) && ' ', old(r.age)])));
  };
  // of the values over the scale the two ends come first, then what has room beside them
  const written = () => sized(h('p.scale', { 'aria-hidden': 'true' }), (W) => { const m = list(marks).map(fin).filter((v) => v != null); const taken = []; const show = [0, m.length - 1, ...m.keys()].filter((i, k, l) => l.indexOf(i) === k && m[i] != null).filter((i) => { const text = `${num(m[i])}${i === m.length - 1 ? unit : ''}`; const w = wide(text, 14); const a = x(m[i]) * (W - w); if (taken.some(([c, d]) => a < d + 10 && a + w > c - 10)) return false; taken.push([a, a + w]); return true; });
    return h('span', show.sort((a, b) => a - b).map((i) => h('span', { style: seat(x(m[i])) }, num(m[i]), i === m.length - 1 && unit))); });
  const box = h('ul', { ear: heard(about) || null }); const foot = inParts(box, items, row, { key, first, more }); if (box.querySelector('.go:is(a, button)')) walk(box, { items: '.go:is(a, button)' });
  const top = parts.length ? h('div.scale', { class: pills ? 'pills' : 'parts', role: pills ? 'group' : null, ear: pills ? 'How far' : null }, parts.map((p, i) => press(pills ? '.pill-of' : '.part', { go: p.go, key: `${key} scale ${i}`, hint: heard(p.hint) || null, 'aria-pressed': p.go ? String(!!p.on) : null, style: { '--size': pct(p.size) } }, pills ? h('b', p.words) : p.words, some(p.line) && h('small', p.line)))) : list(marks).length > 0 && written();
  if (pills) walk(top, { items: '.pill-of', across: true });
  return h('div.ranges', { class: [items.some((r) => some(r.middle)) && 'with-middle', long && 'long-names', aged && 'only-ages'].filter(Boolean).join(' '), key, only, not }, h('div.held', { style: on ? { '--a': pct(on.x), '--b': pct(on.size) } : null }, headline(heads && { name: heads[0], bar: heads[1], number: heads[2] }), some(you) && h('span.you', sign('person'), you), top, box), foot);
}

const jumpsOf = (o) => (o.jumps > 0 ? Number(o.jumps) : 0);
const SMALL = 'pads too small for your ship';
const dated = (o) => (fresh(o.updatedAt) ? 'new' : late(o.updatedAt) ? 'late' : 'older');
/**
 * Who buys or sells a thing, every shop at one glance.
 * offers as the service gives them: { price, place, short, system, updatedAt, minutes, jumps, here, … }. dear: true when the highest price is the best (selling), false for buying.
 * look 'ladder': one row for each price, a dot for each shop, the nearest one by name; stops at `usual` and says how many follow. When all ask the same it is a row for each place. 'line': one mark for each shop along the prices, for a row of a list; named: higher and with its words, for a card. 'minutes': price against flight, null when there is nothing to compare; high: its height, else what the form of the window gives.
 * go(offers) is asked for the address of a row, or of a mark in 'minutes'; open: the terminalId of the picked one, best: of the page's own answer, else the best price; all: { words, go } the link under it.
 */
export function shops({ offers, dear = true, usual: asked = null, look = 'ladder', most = 6, word = null, end = null, go: asks = null, open = null, best = null, all = null, home = null, named = false, high = null, level = 2, at: region = null, key = 'shops', only, not } = {}) {
  const items = list(offers).filter((o) => fin(o.price) != null); if (!items.length) return null; const usual = fin(asked); const go = typeof asks === 'function' ? asks : null; const has = { dear, usual, go, open, best, home, high, key, only, not };
  if (look === 'line') return lineOf(items, { ...has, named: !!named }); if (look === 'minutes') return minutesOf(items, has);
  const said = (o) => (best != null && o.terminalId === best ? 1 : 0); const near = (a, b) => said(b) - said(a) || (b.here ? 1 : 0) - (a.here ? 1 : 0) || (fin(a.minutes) ?? 1e9) - (fin(b.minutes) ?? 1e9);
  const by = [...Map.groupBy(items, (o) => Number(o.price))].sort(([a], [b]) => (dear ? b - a : a - b)).map(([price, places]) => ({ price, places: places.sort(near) })); const same = by.length === 1 && items.length > 1;
  // it ends at the usual price, but a list of nothing says nothing: three rows are there in any case
  const better = usual == null ? by.length : by.filter((r) => (dear ? r.price > usual : r.price < usual)).length; const shown = same ? by[0].places.slice(0, most).map((o) => ({ price: o.price, places: [o] })) : by.slice(0, Math.min(most, Math.max(better, 3))); const rest = items.length - shown.reduce((n, r) => n + r.places.length, 0);
  const least = !same && usual != null && shown.length === better && rest > 0; const verb = (n) => (dear ? (n === 1 ? 'pays' : 'pay') : n === 1 ? 'asks' : 'ask'); const [less, title] = [dear ? 'less' : 'more', `${plural(items.length, 'place')} ${dear ? (items.length === 1 ? 'buys' : 'buy') : items.length === 1 ? 'sells' : 'sell'} it`];
  const foot = [least ? `${num(rest)} ${verb(rest)} the usual ${num(usual)} or ${less}` : same ? rest > 0 && `${num(rest)} more ${verb(rest)} the same` : rest > 0 && `${num(rest)} more ${verb(rest)} ${less}`, !least && usual != null && `usual ${num(usual)}`].filter(Boolean).join(', ');
  const far = (o) => jumpsOf(o) > 0 || (home && o.system && o.system !== home); const mark = (o) => h('i', { class: `${dated(o)} ${far(o) ? `far ${String(o.system ?? '').toLowerCase()}` : ''}`, hint: `${where(o, { home })}, ${howOld(o.updatedAt)}` });
  const wayOf = (o, mixed) => (o.here ? 'here' : [far(o) && o.system && (mixed ? system(o.system, { word: false }) : h('span.unseen', `${o.system}, `)), h('span', together(where({ ...o, jumps: 0 }, { home, how: 'row' }))), jumpsOf(o) > 0 && h('span.through-gate', sign('gate', { size: 16 }), h('span.unseen', ', '), h('span.leaps.unseen', leap(o)))]); const leap = (o) => (jumpsOf(o) === 1 ? 'one jump' : `${few(o.jumps)} jumps`);
  const column = Math.max(58, ...shown.map((r) => Math.ceil(wide(num(r.price), 20, 600)))); // as wide as the longest price of this ladder
  const twice = new Set(shown.map((r) => short(r.places[0])).filter((x, i, all1) => all1.indexOf(x) < i)); const door = (o) => (same && twice.has(short(o)) && counter(o) ? (o.here ? counter(o) : `${counter(o)}, ${short(o)}`) : short(o)); // two shops of one place: the name over the door tells them apart
  const dots1 = []; const row = (r) => {
    const [o] = r.places; const n = r.places.length; const way1 = same ? null : h('span.way-to', wayOf(o, r.places.some((p) => p.system !== o.system))); const leaps = way1?.querySelector('.leaps'); const said1 = leaps ? Math.ceil(wide(leap(o), 14)) + 4 : 0; const mixed = r.places.some((p) => p.system !== o.system); const need = o.here ? 28 : Math.ceil(wide(where({ ...o, jumps: 0 }, { home, how: 'row' }), 14)) + (jumpsOf(o) ? 22 : 0) + (far(o) && mixed ? 14 : 0) + (o.tight ? 22 : 0); 
    const dots = [...r.places].sort((a, b) => said(b) - said(a) || (fin(b.updatedAt) ?? 0) - (fin(a.updatedAt) ?? 0)); const fill = (w) => { const words = w - column - 18 - need - said1 >= Math.min(n, 8) * 13; leaps?.classList.toggle('unseen', !words); /* the jump in words where the row has the room, else the sign alone */ const fit = Math.max(3, Math.min(w > 340 ? 12 : 8, Math.floor((w - column - 18 - need - (words ? said1 : 0) + 3) / 13))); const show = n > fit ? fit - 2 : n; return [dots.slice(0, show).map(mark), n > show && h('small', `+${num(n - show)}`)]; }; const drawn = same ? null : h('span.dots', { role: 'img', ear: plural(n, 'place') }, fill(296)); if (drawn) dots1.push([drawn, fill]);
    const hint = n > 1 ? `${and(r.places.map((p) => (p.here ? `${short(p)}, here` : short(p))), { most: 6 })}` : `${o.place ?? short(o)}, ${howOld(o.updatedAt)}${o.tight ? `, ${SMALL}` : ''}`;
    return h('li', { class: o.here ? 'here' : '' }, press('.go', { go: go?.(r.places), key: `${key} ${r.price}${same ? ` ${o.terminalId ?? short(o)}` : ''}`, hint }, same ? h('b.place-of', door(o)) : h('b', num(r.price)), drawn, add(way1 ?? h('span.way-to', o.here ? 'here' : together(flight(o)), jumpsOf(o) > 0 && [' ', sign('gate', { size: 16, ear: 'behind a jump' })], ' ', old(o.updatedAt)), o.tight && sign('pad', { size: 16, tone: 'care', ear: SMALL }))));
  };
  const box = h('ol', { style: { '--price': `${column}px` } }, shown.map(row)); if (go) walk(box, { items: '.go:is(a, button)' });
  if (dots1.length) { let was = 296; new ResizeObserver(() => { const w = Math.floor(box.clientWidth); if (!w || w === was) return; was = w; for (const [el, fill] of dots1) { el.replaceChildren(); add(el, fill(Math.max(296, w))); } }).observe(box); } // a wide card has room for more dots
  // what the marks mean is told where one mark is not like the others; a page that tells it itself has its own sign there
  const marks = same ? [] : shown.flatMap((r) => r.places); const told = [end].flat(9).some((x) => x instanceof Node && (x.matches('.info') || x.querySelector('.info'))); const rings = marks.some((o) => dated(o) !== 'new'); const others = marks.some(far); const about = !told && (rings || others) && info({ about: 'the marks', title: 'Each mark is one shop', lines: [rings && 'Full: reported within two days. A ring: older.', marks.some((o) => dated(o) === 'late') && 'A yellow ring: over two weeks old.', others && 'A diamond: in another star system, in the color of that system.'].filter(Boolean) });
  const low = !!(about && end && some(foot)); // beside words of the page the sign has no room in a slim column
  return h('section.ladder', { class: [region, same ? 'same' : ''].filter(Boolean).join(' '), key, only, not }, h('header', h(`h${level}.t22`, word ?? title), (end || about) && h('div.end', end, !low && about)), same && h('p.quiet', `All ${verb(2)} ${num(by[0].price)}.`), box, some(foot) && h('p.quiet', { class: low ? 'with-info' : '' }, foot, low && about), all && link(all));
}

/** One mark for each shop along the prices. The same price stands on top of each other; more than there is room for become one mark with their number. */
function lineOf(items, { usual, dear, named, key, only, not }) {
  const prices = items.map((o) => Number(o.price)); const [lo, hi] = [Math.min(...prices, usual ?? Infinity), Math.max(...prices, usual ?? -Infinity)]; const [least, top] = [Math.min(...prices), Math.max(...prices)]; const best = dear ? top : least;
  const says = `${plural(items.length, 'shop')}${least === top ? `, each ${num(top)}` : ` between ${num(least)} and ${num(top)}`}${usual != null ? `, usual ${num(usual)}` : ''}`;
  return sized(h('div.shop-line', { class: named ? 'named' : '', key, only, not, role: 'img', ear: says }), (W, H) => {
    const floor = named ? H - 26 : H - 3; const x = (p) => (hi === lo ? 0.5 : at(p, lo, hi)) * (W - 24) + 12; const fit = Math.max(1, Math.floor((floor - (named && usual != null ? 22 : 1)) / 11)); const big = Math.min(24, Math.max(20, floor)); const room = (k) => (k.all.length > fit ? Math.max(big, wide(num(k.all.length), 14) + 10) : 11);
    const heaps = [...Map.groupBy(items, (o) => Number(o.price))].sort(([a], [b]) => a - b).map(([p, all]) => ({ x: x(p), all })); for (let i = 0; i < heaps.length - 1; ) { const [a, b] = [heaps[i], heaps[i + 1]]; if (b.x - a.x >= (room(a) + room(b)) / 2) { i++; continue; } const all = [...a.all, ...b.all]; heaps.splice(i, 2, { x: (a.x * a.all.length + b.x * b.all.length) / all.length, all }); i = Math.max(0, i - 1); }
    const text = (p, w, extra = {}) => { const long = wide(w, 14, extra.weight ?? 400); return { x0: Math.max(0, Math.min(W - long, x(p) - long / 2)), long, text: w, ...extra }; }; const taken = [];
    const labels = !named ? [] : [text(best, num(best), { weight: 600, class: 'best' }), least !== top && text(dear ? least : top, num(dear ? least : top))].filter(Boolean).filter((l) => { if (taken.some((k) => l.x0 < k.x0 + k.long + 10 && l.x0 + l.long > k.x0 - 10)) return false; taken.push(l); return true; });
    return h('div', { 'aria-hidden': 'true' }, s('svg', { viewBox: `0 0 ${W} ${H}` }, s('path.axis', { d: `M0 ${floor + 0.5}H${W}` }), usual != null && s('path.usual', { d: `M${x(usual).toFixed(1)} ${floor + 4}V2` }), labels.map((l) => s('text', { x: l.x0.toFixed(1), y: H - 6, class: l.class ?? 'low' }, l.text)), named && usual != null && s('text.low', { x: x(usual) > W / 2 ? x(usual) - 8 : x(usual) + 8, y: 13, 'text-anchor': x(usual) > W / 2 ? 'end' : null }, `usual ${num(usual)}`)),
      heaps.map((k) => (k.all.length > fit ? h('span.heap-of', { class: k.all.every((o) => farOff(o) === farOff(k.all[0])) ? farOff(k.all[0]) : '', style: { left: `${(k.x - room(k) / 2).toFixed(1)}px`, top: `${floor - big}px`, width: `${room(k)}px`, height: `${big}px` } }, num(k.all.length)) : k.all.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).map((o, i) => h('i.dot-of', { class: `${dated(o)} ${farOff(o)}`, style: { left: `${(k.x - 5).toFixed(1)}px`, top: `${floor - 11 * (i + 1)}px` } })))));
  });
}

/** Marks that lie close, each of them to be pressed: their squares of 36 px are cut along the middle to the next one, so the pointer finds the nearest. */
const cell = (me, all, r = 18) => `polygon(${all.reduce((ring, o) => { const [dx, dy] = [o.x - me.x, o.y - me.y]; const half = (dx * dx + dy * dy) / 2; return o === me || half < 0.01 || half > 4 * r * r ? ring : cut(ring, ([x, y]) => x * dx + y * dy - half); }, [[-r, -r], [r, -r], [r, r], [-r, r]]).map(([x, y]) => `${(x + r).toFixed(1)}px ${(y + r).toFixed(1)}px`).join(', ')})`;
/** Pushes marks sideways until none covers another. Their height, the price, stays true. A mark: { x, y, r, from, to, fixed }. */
function spread(marks) {
  for (let turn = 0; turn < 80; turn++) {
    let moved = false;
    for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) {
      const [a, b] = [marks[i], marks[j]]; const gap = a.r + b.r + 3; const dy = Math.abs(a.y - b.y); if (dy >= gap) continue; const dx = b.x - a.x; const reach = Math.sqrt(gap * gap - dy * dy); const miss = reach - Math.abs(dx); if (miss < 0.1) continue;
      if (a.fixed || b.fixed) { const [still, other] = a.fixed ? [a, b] : [b, a]; other.x = Math.min(other.to, still.x + reach); moved = true; continue; } // the fixed one is where one stands: nothing is nearer, so there is only its right side
      const to = dx >= 0 ? 1 : -1; a.x = Math.max(a.from, Math.min(a.to, a.x - (to * miss) / 2)); b.x = Math.max(b.from, Math.min(b.to, b.x + (to * miss) / 2)); moved = true;
    }
    if (!moved) return;
  }
}
/** A word at the first of its seats [left, top] that is free and inside [right, bottom, left]; null when none is. taken: boxes [x0, y0, x1, y1] nothing may cover, the word joins them. */
function seated(text, seats, taken, [W, H, begin = 0], { weight = 400, ...more } = {}) {
  const w = wide(text, 14, weight) + 2; const free = seats(w).find(([a, b]) => a >= begin && a + w <= W && b >= 0 && b + 17 <= H && !taken.some(([c, d, e, f]) => a < e && a + w > c && b < f && b + 17 > d)); if (!free) return null;
  taken.push([free[0] - 4, free[1], free[0] + w + 4, free[1] + 17]); return s('text', { x: (free[0] + 1).toFixed(1), y: (free[1] + 13).toFixed(1), 'font-weight': weight === 400 ? null : weight, ...more }, text);
}
/** Words beside their marks, the important ones first; over and under a mark only where it stands alone, else nobody knows whose they are. What finds no seat is told on hover and on focus. */
const labelled = (wanted, taken, size) => wanted.map(({ x, y, text, r = 5, alone = true, ...more }) => { const off = r + 6; return seated(text, (w) => [[x + off, y - 8], [x - off - w, y - 8], ...(alone ? [[x - w / 2, y - off - 17], [x - w / 2, y + off - 1], [x + 4, y - off - 17], [x - w - 4, y - off - 17], [x + 4, y + off - 1], [x - w - 4, y + off - 1]] : [])], taken, size, more); });
/** The words of a line that runs through a drawing: over it as far to the right as there is room, else under it. */
const alongside = (text, y, [x0, x1], taken, size) => seated(text, (w) => [-20, 3].flatMap((dy) => Array.from({ length: Math.max(1, Math.floor((x1 - x0 - w) / 16) + 1) }, (_, i) => [x1 - w - i * 16, y + dy])), taken, size, { class: 'low' });
/** The prices at the left of a drawing: first what has its place in any case, then the ends and round numbers between, as far apart as letters need. */
function prices([lo, hi], y, first, apart = 22) { const out = []; for (const p of [...first, hi, lo, ...round(lo, hi, 4)]) if (p != null && out.every((q) => Math.abs(y(q) - y(p)) >= apart)) out.push(p); return out; }
/** Where a drawing begins, right of its prices; named: the usual price, when its words found no seat along its line and stand there. */
const axisOf = (ends, named) => Math.ceil(Math.max(...ends.map((p) => wide(num(p), 14, 600)), fin(named) == null ? 0 : wide(`usual ${num(named)}`, 14))) + 12;
const farOff = (o) => (jumpsOf(o) ? `far ${String(o.system ?? '').toLowerCase()}` : '');

const ROOM = new Map();
/** Like sized(), for a drawing with marks the keyboard goes to: it stands there at once, for the room it had the last time, so a page that is drawn again finds the mark the keyboard stood on. In another room it is drawn once more and keeps it. */
function atOnce(box, key, room, draw) {
  let was = ROOM.get(key) ?? room; let now = draw(...was); box.append(now);
  new ResizeObserver(() => { const next = [box.clientWidth, box.clientHeight]; if (!next[0] || !next[1] || (next[0] === was[0] && next[1] === was[1])) return; ROOM.set(key, was = next); const el = draw(...next); const back = keeping(now); now.replaceWith(el); now = el; back(el); }).observe(box);
  return box;
}
/** Price upwards, minutes of flight to the right, what lies behind a jump right of a dashed wall. A mark picks its row. */
function minutesOf(all, { dear, usual, go, open, best: answered, home, high, key, only, not }) {
  const time = (o) => (o.here ? 0 : Math.max(0, Number(o.minutes))); const cost = (o) => Number(o.price); const items = all.filter((o) => o.here || fin(o.minutes) != null).sort((a, b) => time(a) - time(b)); if (items.length < 2) return null;
  const ends = [Math.min(...items.map(cost), usual ?? Infinity), Math.max(...items.map(cost), usual ?? -Infinity)]; const better = (a, b) => (dear ? cost(b) - cost(a) : cost(a) - cost(b)) || time(a) - time(b); const of = (id) => (id == null ? null : items.find((o) => o.terminalId === id)); const picked = of(open); const best = of(answered) ?? [...items].sort(better)[0];
  const far = items.filter(jumpsOf); const near = items.filter((o) => !jumpsOf(o)); const rest = all.length - items.length; const systems = [...new Set(far.map((o) => o.system).filter(Boolean))];
  const box = atOnce(h('div.plot', { style: high ? { height: `${high}px` } : null }), key, [792, fin(high) ?? { tall: 420, wide: 270 }[form()] ?? 260], (W, H) => {
    const draw = (outside) => { const axis = axisOf(ends, outside && usual); const [roof, floor] = [far.length ? 44 : 24, H - 34]; const y = (p) => (ends[0] === ends[1] ? (roof + floor) / 2 : floor - 14 - at(p, ...ends) * (floor - 14 - roof));
    const beyond = !far.length ? 0 : !near.length ? W - axis - 40 : Math.round(Math.min((W - axis) * 0.42, Math.max(168, 90 + far.length * 16))); const wall = far.length ? W - beyond : W; const zero = axis + 14; const last = Math.max(1, ...near.map(time));
    const [near1, near2] = [zero, wall - 24]; const [far1, far2] = [wall + 22, W - 12]; const span2 = [Math.floor(Math.min(...far.map(time))), Math.ceil(Math.max(...far.map(time)))]; if (span2[1] === span2[0]) span2[0] = Math.max(0, span2[0] - 1); if (span2[1] - span2[0] < 2) span2[1] = span2[0] + 2;
    const xn = (m) => near1 + (m / last) * (near2 - near1); const xf = (m) => far1 + at(m, ...span2) * (far2 - far1); const x = (o) => (jumpsOf(o) ? xf : xn)(time(o)); const alone = (o) => o === picked || o === best;
    // shops with the same price at the same distance are one mark with their number, three of them still find room beside each other; those of the place where one stands have only this one spot
    const heaps = [...Map.groupBy(items, (o) => (o.here ? `here ${o.price}` : alone(o) ? o : `${jumpsOf(o) ? o.system : ''} ${o.price}`)).values()].flatMap((same) => { if (same[0].here) return [[...new Set([picked, best, ...same])].filter((o) => same.includes(o))]; const out = []; for (const o of same) if (out.length && x(o) - x(out.at(-1).at(-1)) < 7) out.at(-1).push(o); else out.push([o]); return out.flatMap((l) => (l.length > 3 ? [l] : l.map((o) => [o]))); });
    const marks = heaps.map((l) => { const [o] = l; const r = l.length > 1 ? 13 : o.here ? 7 : 5; return { o, l, r, y: y(cost(o)), x: l.reduce((n, k) => n + x(k), 0) / l.length, from: jumpsOf(o) ? far1 - 10 + r : near1 - 4 + r, to: jumpsOf(o) ? W - r - 2 : near2 + 8, fixed: !!o.here }; }); spread(marks);
    const places = (m) => [...new Set(m.l.map((o) => short(o)))]; const word = (m) => (m.o.here ? `${short(m.o)}, here` : m.l.length < 2 ? `${short(m.o)}${m.o.tight ? ', small pads' : ''}` : places(m).length < 2 ? `${short(m.o)}, ${plural(m.l.length, 'shop')}` : `${short(m.o)} and ${num(m.l.length - 1)} more`);
    // which places get their name, each once: the picked one, the answer, where one stands, the best behind the jump, the nearest at each of the three best prices, whoever is better than all that lie nearer
    const order = [...marks].sort((a, b) => better(a.o, b.o)); const chain = []; for (const m of marks) if (!chain.length || better(m.o, chain.at(-1).o) < 0) chain.push(m); const three = [...Map.groupBy(order, (m) => m.y).values()].slice(0, 3).map(([m]) => m); const named = [...new Set([marks.find((m) => m.o === picked), marks.find((m) => m.o === best), marks.find((m) => m.o.here), order.find((m) => jumpsOf(m.o)), ...three, ...chain.reverse()].filter(Boolean))].filter((m, i, l) => l.findIndex((k) => word(k) === word(m)) === i); const alone1 = (m) => !marks.some((o) => o !== m && Math.abs(o.y - m.y) < 14 && Math.abs(o.x - m.x) < o.r + m.r + 14);
    const taken = marks.map((m) => [m.x - m.r - 2, m.y - m.r - 2, m.x + m.r + 2, m.y + m.r + 2]); if (far.length) taken.push([wall - 3, 0, wall + 3, floor], [wall, 0, W, 24]);
    const line = !outside && usual != null && alongside(`usual ${num(usual)}`, y(usual), [axis + 2, W], taken, [W, floor, axis]); if (usual != null && !line && !outside) return draw(true);
    const names = labelled(named.map((m) => ({ x: m.x, y: m.y, r: m.o === picked ? m.r + 4 : m.r, text: word(m), alone: m.o === best || m.o === picked || alone1(m), weight: m.o === best || m.o === picked ? 600 : 400, class: m.o === best || m.o === picked || m.o.here ? null : 'soft-of' })), taken, [W, floor, axis]);
    const minutes = (from, to, x, room) => { const step = [1, 2, 5, 10, 20, 30, 60].find((k) => (k / (to - from || 1)) * room > 34) ?? Math.ceil(((to - from) * 34) / (60 * Math.max(34, room))) * 60; const out = []; for (let m = Math.ceil(from / step) * step; m <= to + 0.01; m += step) out.push(m); const put = out.map((m, i) => { const text = i === out.length - 1 ? `${num(m)} min` : num(m); const half = wide(text, 14) / 2; return { text, half, at: Math.min(x(m), W - half) }; }); return put.map((p, i) => (out[i] === 0 || (put[i + 1] && put[i + 1].at - put[i + 1].half < p.at + p.half + 8) ? null : s('text.low', { x: p.at.toFixed(1), y: H - 12, 'text-anchor': 'middle' }, p.text))); };
    const says = (m) => (m.l.length > 1 ? [and(places(m), { most: 4 }), places(m).length < m.l.length && plural(m.l.length, 'shop'), `${num(m.o.price)} each`, way(m.o, 'row')].filter(Boolean).join(', ') : [short(m.o), num(m.o.price), way(m.o, 'row'), howOld(m.o.updatedAt, 'said'), m.o.tight && SMALL].filter(Boolean).join(', '));
    const spots = new Map(); const picks = marks.map((m) => { const text = says(m); const el = press('.shop-mark', { go: go?.(m.l), key: `${key} ${m.o.terminalId ?? short(m.o)}`, ear: text, hint: text, role: go ? null : 'img', 'aria-pressed': go ? String(m.o === picked) : null, class: [m.l.length > 1 ? 'many' : dated(m.o), farOff(m.o), m.o.here ? 'here' : '', m.o === picked ? 'open' : ''].filter(Boolean).join(' '), style: { left: `${(m.x - 18).toFixed(1)}px`, top: `${(m.y - 18).toFixed(1)}px`, '--cell': cell(m, marks) } }, m.l.length > 1 ? h('b', num(m.l.length)) : h('i')); spots.set(el, [m.x, m.y]); return el; });
    return roam(h('div.field-of', { role: 'group', ear: `Price and minutes of flight. ${dear ? 'The best price' : 'The lowest price'} is ${num(best.price)} at ${where(best, { home })}` }, s('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' },
      prices(ends, y, [cost(best), line ? null : usual]).map((p) => [p !== usual && s('path.grid', { d: `M${axis} ${y(p).toFixed(1)}H${W}` }), s('text', { class: p === cost(best) ? 'best' : 'low', x: axis - 12, y: (y(p) + 5).toFixed(1), 'text-anchor': 'end' }, p === usual && outside ? `usual ${num(p)}` : num(p))]),
      s('path.axis', { d: `M${axis} ${floor}H${W}${near.length ? `M${zero} ${floor}v6` : ''}` }), usual != null && s('path.usual', { d: `M${axis} ${y(usual).toFixed(1)}H${W}` }), far.length > 0 && [s('path.usual', { d: `M${wall} 6V${floor}` }), s('text.low', { x: wall + 10, y: 18 }, far.every((o) => jumpsOf(o) === 1) ? 'one jump away' : 'behind a jump')],
      near.length > 0 && [s('text.low', { x: zero, y: H - 12, 'text-anchor': 'middle' }, 'here'), minutes(0, last, xn, near2 - near1)], far.length > 0 && minutes(...span2, xf, far2 - far1), line, names), picks), spots, [...spots.keys()][marks.findIndex((m) => m.o === (picked ?? best))]); };
    return draw(false);
  });
  const kinds = [...new Set(items.map(dated))]; const shown = [kinds.includes('new') && kinds.length > 1 && { mark: h('i.dot-of.new'), words: 'price from the last 2 days' }, kinds.includes('older') && { mark: h('i.dot-of.older'), words: 'older' }, kinds.includes('late') && { mark: h('i.dot-of.late'), words: 'over 14 days, old' }, ...systems.map((name) => ({ mark: h('i.dot-of.new.far', { class: name.toLowerCase() }), words: name }))].filter(Boolean);
  return h('figure.minutes', { key, only, not }, box, shown.length > 1 && legend(shown), rest > 0 && h('p.quiet', `${plural(rest, 'more place')}, way not known`));
}

/**
 * A price over days: one mark for each report, a line in steps for the shop that is picked, the usual price dashed. reports: [{ at, price, shop, until }], breaks: [{ at, words: '5.0' }] upright lines, silent: words at the right end ("No new reports for 13 hours").
 * shop may be two, ['ARC-L4', 'Area 18']: a line for each, named at its end, and never one between two shops.
 * from: the time the drawing begins with, null: the first report there is. Marks before it are left away, the price a line had by then comes in from the left.
 * The sentence that says the same stands beside it, the page gives it as `words`; with less than two reports and no line that comes in only that is there.
 */
export function days({ reports, from: begins = null, shop = null, usual: asked = null, breaks = [], silent = null, words: says = null, high = null, key = 'days', only, not } = {}) {
  const usual = fin(asked); const time = (t) => (t == null ? null : fin(typeof t === 'number' ? t : +new Date(t)));
  const all = list(reports).map((r) => ({ ...r, at: time(r.at), until: time(r.until), price: fin(r.price) })).filter((r) => r.at != null && r.price != null).sort((a, b) => a.at - b.at); const since = Math.min(time(begins) ?? -Infinity, now() - HOUR); const items = all.filter((r) => (r.until ?? r.at) >= since);
  const lines = list(shop).slice(0, 2).map((name) => ({ name: heard(name), own: all.filter((r) => heard(r.shop) === heard(name)) })).filter((l) => l.own.length); const before = lines.map((l) => l.own.findLast((r) => r.at < since)).filter(Boolean);
  if (items.length < 2 && !before.length) return some(says) ? h('p', { key, only, not }, says) : null;
  const seen = [...before, ...items].map((r) => r.price); const ends = [Math.min(...seen, usual ?? Infinity), Math.max(...seen, usual ?? -Infinity)]; const from = Number.isFinite(since) ? since : items[0].at; const last = Math.max(from, ...items.map((r) => r.until ?? r.at)); const to = Math.max(now(), last); const long = Math.max(HOUR, to - from);
  const dayOf = (t) => day(t, false);
  const tell = (l) => (l.length === 1 ? `${[heard(l[0].shop), `${num(l[0].price)} aUEC`].filter(Boolean).join(', ')}, ${dayOf(l[0].at)}, ${clock(l[0].at)}` : `${and([...new Set(l.map((r) => `${heard(r.shop) || 'one shop'} ${num(r.price)}`))], { most: 4 })}, ${[...new Set([l[0], l.at(-1)].map((r) => dayOf(r.at)))].join(' to ')}`);
  const box = atOnce(h('div.plot', { style: high ? { height: `${high}px` } : null }), key, [792, fin(high) ?? { tall: 440, wide: 270 }[form()] ?? 260], (W, H) => {
    const at0 = document.activeElement; const stood = at0?.matches('.days .shop-mark') ? at0.getAttribute('aria-label') : null; // a mark is only read, so the keyboard finds it again by what it says
    const draw = (outside) => { const axis = axisOf(ends, outside && usual); const [roof, floor] = [28, H - 34]; const [left1, right] = [axis + 10, W - 10]; const x = (t) => left1 + share1((t - from) / long) * (right - left1); const y = (p) => (ends[0] === ends[1] ? (roof + floor) / 2 : floor - 14 - at(p, ...ends) * (floor - 14 - roof));
    const path = (own) => { const begin = own.findLast((r) => r.at <= from) ?? own[0]; const next = own.filter((r) => r.at > begin.at); return `M${x(Math.max(from, begin.at)).toFixed(1)} ${y(begin.price).toFixed(1)}${next.map((r) => `H${x(r.at).toFixed(1)}V${y(r.price).toFixed(1)}`).join('')}H${x(Math.max(last, own.at(-1).until ?? own.at(-1).at)).toFixed(1)}`; };
    // reports that would lie on each other are one mark, which names all of them
    const marks = []; const put = (r, t, own) => { const p = { x: x(t), y: y(r.price) }; const near = marks.find((m) => m.own === own && Math.hypot(m.x - p.x, m.y - p.y) < 11 && (own < 0 || m.of[0].price === r.price)); if (!near) marks.push({ ...p, own, of: [r] }); else if (!near.of.includes(r)) near.of.push(r); };
    for (const r of items) { const own = lines.findIndex((l) => l.name === heard(r.shop)); if (r.at >= from) put(r, r.at, own); if (r.until != null && r.until > r.at) put(r, r.until, own); } marks.sort((a, b) => a.x - b.x);
    const size = [W, floor, axis]; const taken = marks.map((m) => [m.x - 9, m.y - 6, m.x + 9, m.y + 6]); const shown = list(breaks).map((b) => ({ words: heard(b.words), at: time(b.at) })).filter((b) => b.at > from && b.at <= to); for (const b of shown) { b.w = wide(b.words, 14); b.back = x(b.at) + 8 + b.w > W; taken.push([x(b.at) - (b.back ? b.w + 10 : 2), 0, x(b.at) + (b.back ? 2 : b.w + 10), 22], [x(b.at) - 1, 0, x(b.at) + 1, floor]); }
    const ending = lines.map((l, i) => { const Y = y(l.own.at(-1).price); return seated(l.name, (w) => [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [[W - w - k * 24, Y - 25], [W - w - k * 24, Y + 8]]), taken, size, { weight: 600, class: i ? 'soft-of' : null }); }); // the usual price has its words on the side of its line that is free of the others
    const level = (x0, x1, Y) => [Math.min(x0, x1) - 3, Y < y(usual) ? Y - 6 : Y - 1, Math.max(x0, x1) + 3, Y > y(usual) ? Y + 6 : Y + 1]; const strokes = usual == null ? [] : lines.flatMap((l) => { const p = [...path(l.own).matchAll(/([MHV])([\d.-]+)(?: ([\d.-]+))?/g)]; let [X, Y] = [0, 0]; return p.map(([, how, a, b]) => { const [x0, y0] = [X, Y]; if (how !== 'V') X = Number(a); if (how !== 'H') Y = Number(b ?? a); return how === 'M' ? null : how === 'H' ? level(x0, X, Y) : [X - 3, Math.min(y0, Y), X + 3, Math.max(y0, Y)]; }).concat([level(x(last), x(to), Y)]).filter(Boolean); });
    const line = !outside && usual != null && alongside(`usual ${num(usual)}`, y(usual), [axis + 2, W], [...taken, ...strokes], size); if (usual != null && !line && !outside) return draw(true);
    const ticks = []; const apart = (ms, w) => (ms / long) * (right - left1) >= w; if (long < 2 * DAY) { const step = [1, 2, 3, 6, 12].find((k) => apart(k * HOUR, 74)) ?? 24; const t = new Date(from); t.setMinutes(0, 0, 0); for (let k = +t; k <= to; k += HOUR) if (k >= from && new Date(k).getHours() % step === 0) ticks.push([k, clock(k).replace(':00', '')]); }
    else { const step = [1, 2, 3, 5, 7, 10, 15].find((k) => apart(k * DAY, 74)) ?? Math.max(30, Math.ceil((74 * long) / DAY / Math.max(74, right - left1))); const t = new Date(from); t.setHours(24, 0, 0, 0); while (+t <= to) { ticks.push([+t, dayOf(+t).replace(/^(\d+) (\w{3}).*/, '$1 $2')]); t.setDate(t.getDate() + step); } }
    const spots = marks.map((m) => { const text = tell(m.of); return h('span.shop-mark', { role: 'img', tabindex: 0, ear: text, hint: text, class: [m.own === 0 ? 'new' : m.own === 1 ? 'second' : 'as-other', text === stood ? 'stood' : ''].join(' '), style: { left: `${(m.x - 18).toFixed(1)}px`, top: `${(m.y - 18).toFixed(1)}px`, '--cell': cell(m, marks) } }, h('i')); }); const now1 = lines[0]?.own.at(-1).price;
    const [top, bottom] = usual == null ? [] : [1 + NEAR, 1 - NEAR].map((k) => Math.max(0, Math.min(floor, ends[0] === ends[1] ? y(usual) + (k > 1 ? -9 : 9) : y(usual) - (usual * (k - 1) * (floor - 14 - roof)) / (ends[1] - ends[0]))).toFixed(1)); // so far from it a price is neither high nor low
    const field = h('div.field-of', { role: 'group', ear: heard(says) || (items.length ? `${plural(items.length, 'report')} between ${num(Math.min(...seen))} and ${num(Math.max(...seen))}` : `No new report, ${and(before.map((r) => `${heard(r.shop)} ${num(r.price)}`))} before`) }, s('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' },
      prices(ends, y, [now1, line ? null : usual]).map((p) => [p !== usual && s('path.grid', { d: `M${axis} ${y(p).toFixed(1)}H${W}` }), s('text', { class: p === now1 ? 'best' : 'low', x: axis - 12, y: (y(p) + 5).toFixed(1), 'text-anchor': 'end' }, p === usual && outside ? `usual ${num(p)}` : num(p))]), s('path.axis', { d: `M${axis} ${floor}H${W}` }), usual != null && [s('path.near-usual', { d: `M${axis} ${top}H${W}V${bottom}H${axis}Z` }), s('path.usual', { d: `M${axis} ${y(usual).toFixed(1)}H${W}` })],
      shown.map((b) => [s('path.break', { d: `M${x(b.at).toFixed(1)} 4V${floor}` }), s('text', { x: (x(b.at) + (b.back ? -6 : 6)).toFixed(1), y: 16, 'text-anchor': b.back ? 'end' : null }, b.words)]),
      ticks.map(([t, text]) => [s('path.axis', { d: `M${x(t).toFixed(1)} ${floor}v5` }), s('text.low', { x: Math.max(axis - 12 + wide(text, 14) / 2, Math.min(W - wide(text, 14) / 2, x(t))).toFixed(1), y: H - 12, 'text-anchor': 'middle' }, text)]), [...lines].reverse().map((l) => s('path.step-line', { class: l === lines[0] ? '' : 'second', d: path(l.own) })),
      to - last > long / 50 && lines.map((l, i) => s('path.unheard', { class: i ? 'second' : '', d: `M${x(last).toFixed(1)} ${y(l.own.at(-1).price).toFixed(1)}H${x(to).toFixed(1)}` })), line, ending), spots);
    return walk(field, { items: '.shop-mark', across: true, picked: '.stood' }); };
    return draw(false);
  });
  return h('figure.days', { key, only, not }, box, some(silent) && h('p.silent', silent), some(says) && h('p', says));
}

/**
 * How much of a whole: a bar of 8 px, or `pieces` (seven for the game's own ratings). gauge({ name: 'Hold', have: 16, of: 46, words: '16 of 46 SCU' }).
 * marks: [{ at, words }] ticks with a meaning (jumpy from 500, very jumpy from 800); middle: the typical one, a white tick; before: where it stood; gain: what would come on top (a pattern); low: a stretch that begins there; from: the scale does not begin at zero; scale 'tens'; limit: the part above it is hatched.
 * tone 'care', 'bad', 'good' color it and put their sign before the words; 'care' from six of seven on by itself. right: what stands at the right end instead of `words`. long: the full sentence for hover, focus and the ear.
 * says: a sentence that explains the name. The name is then a press that tells it, with a dotted line; not in a gauge that is pressed as a whole.
 * have null: hatched, with `none`. of null: nobody knows the whole, so there are the words and no bar.
 */
export function gauge({ name = null, have: given = null, of: whole = 1, from = 0, low = null, words: says = null, long = null, right = null, pieces = null, marks = [], middle = null, before = null, gain = null, limit = null, scale = 'even', tone = null, none = null, says: why = null, go = null, ear: told = null, key = null, only, not } = {}) {
  const have = fin(given); const of = pieces ? Number(pieces) : fin(whole); const x = (v) => share1(at(v, fin(from) ?? 0, of, scale)); const much = tone ?? (pieces && have >= pieces - 1 ? 'care' : null); const unknown = have == null; const count = pieces ? Math.max(1, Math.min(24, Math.round(pieces))) : 0;
  const ear = heard(told) || heard(long) || [heard(name), unknown ? heard(none ?? says ?? right ?? 'not known') : pieces ? `${num(have)} of ${num(pieces)}${some(says) ? `: ${heard(says)}` : ''}` : heard(says) || heard(right) || (of == null ? num(have) : `${num(have)} of ${num(of)}`)].filter(Boolean).join(', '); const to = have ?? 0; const end = right ?? says ?? (unknown ? none ?? (some(name) ? 'not known' : null) : null);
  const bar = pieces ? h('div.pieces', { class: unknown ? 'none' : '', 'aria-hidden': 'true' }, Array.from({ length: count }, (_, i) => h('i', { class: i < have ? 'on' : '' })))
    : of == null ? null : h('div.meter', { class: unknown ? 'none' : to > of ? 'over' : '', 'aria-hidden': 'true' }, !unknown && to > 0 && h('i.full', { style: { left: pct(x(low ?? from ?? 0)), width: pct(x(limit != null ? Math.min(to, limit) : to) - x(low ?? from ?? 0)) } }), to > of && h('i.beyond', { style: { left: pct(of / to), width: pct(1 - of / to) } }), limit != null && to > limit && h('i.beyond', { style: { left: pct(x(limit)), width: pct(x(to) - x(limit)) } }), gain != null && !unknown && h('i.gain', { style: { left: pct(x(to)), width: pct(x(to + Number(gain)) - x(to)) } }),
      limit != null && h('i.at.of', { style: { left: pct(x(limit)) } }), before != null && h('i.at.was', { style: { left: pct(x(before)) } }), list(marks).map((m) => h('i.at.of', { style: { left: pct(x(m.at)) }, hint: heard(m.words) || null })), middle != null && h('i.at', { style: { left: pct(x(middle)) } }));
  const own = { ear, hint: heard(long) || null, tabindex: !go && some(long) ? 0 : null }; const spoken = !go && some(why) && some(name); // a press may not lie in a picture: then the bar alone is the picture
  const line = (some(name) || some(end)) && h('span.line', some(name) && h('b', spoken ? word(name, { of: heard(name), says: heard(why) }) : name), some(end) && h('span.words-of', { 'aria-hidden': spoken ? 'true' : null }, tone && tone !== 'plain' && sign(tone === 'good' ? 'check' : 'warn', { size: 16 }), h('span', end)));
  if (spoken) return h('div.gauge', { key, only, not, class: much }, line, h('div.of-gauge', { role: 'img', ...own }, bar));
  return press('.gauge', { go, key, only, not, role: go ? null : 'img', ...own, class: much }, line, bar);
}
/** Several gauges one under the other: gauges([{ name: 'Fighting', have: 6, pieces: 7, words: 'for a group' }, …]). */
export function gauges(all, { only, not, key = 'gauges' } = {}) {
  const items = list(all); if (!items.length) return null; const box = h('ul.gauges', { only, not, key }, items.map((g) => h('li', g instanceof Node ? g : gauge(g)))); const keys = ':is(a.gauge, button.gauge, .gauge[tabindex], .of-gauge[tabindex])';
  return box.querySelectorAll(keys).length > 1 ? walk(box, { items: keys }) : box;
}

/**
 * One bar cut into what it is made of, with the names under it: share({ rows: [{ words: 'Beryl', share: 0.18, go }] }). A row: { words, share, number, go, sign, tone: 'best' }: the best is white, else the first.
 * More than six pieces: those with the same share stand together, the smallest become one. upTo: shares that do not add up get a bar each under "up to".
 */
export function share({ rows: all, total = 1, upTo = false, about = null, key = 'share', only, not } = {}) {
  const items = list(all).filter((r) => some(r.words)); if (!items.length) return null; const part = (r) => (fin(r.share) ?? 0) / (fin(total) || 1); const written = (r) => r.number ?? (fin(r.share) == null ? 'not known' : percent(part(r)));
  if (upTo) return bars({ look: 'rows', about, key, only, not, max: total, heads: { name: '', bar: 'up to' }, rows: items.map((r) => ({ id: heard(r.words), name: r.words, value: r.share, number: r.number ?? percent(part(r)), go: r.go, tone: r.tone })) });
  let groups = items.map((r) => ({ of: [r], share: part(r), number: written(r), best: r.tone === 'best' }));
  if (groups.length > 6) { groups = [...Map.groupBy(groups, (g) => (g.best ? 'best' : g.number)).values()].map((l) => ({ of: l.flatMap((g) => g.of), share: l.reduce((n, g) => n + g.share, 0), number: l[0].number, best: l[0].best })); if (groups.length > 6) { const small = groups.filter((g) => !g.best).sort((a, b) => a.share - b.share).slice(0, groups.length - 5); groups = [...groups.filter((g) => !small.includes(g)), { rest: small.flatMap((g) => g.of), of: [], share: small.reduce((n, g) => n + g.share, 0) }]; } }
  const white = groups.some((g) => g.best); let step = white ? 1 : 0; for (const g of groups) g.look = g.best ? 'c0' : g.rest ? 'c5' : g.of.every((r) => fin(r.share) == null) ? 'none' : `c${Math.min(4, step++)}`; const all1 = groups.reduce((n, g) => n + g.share, 0); const sum = Math.max(1, all1); const unknown = groups.filter((g) => g.look === 'none');
  const says = (g) => (g.rest ? `${and(g.rest.map((r) => `${heard(r.words)} ${heard(written(r))}`))}` : `${and(g.of.map((r) => heard(r.words)))} ${heard(g.number)}${g.of.length > 1 ? ' each' : ''}`);
  const bar = h('div.cut', { role: 'img', ear: heard([about, about && ':', groups.map(says).join(', ')]).replace(' :', ':') }, groups.map((g, i) => g.share > 0 && h('i', { class: g.look, 'data-of': i, style: { width: pct(g.share / sum) }, hint: says(g) })), all1 < 0.995 && h('i.blank', { class: unknown.length ? 'none' : '', 'data-of': unknown.length === 1 ? groups.indexOf(unknown[0]) : null, style: { width: pct(1 - all1) } }));
  const names = h('ul', groups.map((g, i) => h('li', { 'data-of': i, hint: g.rest ? says(g) : null }, h('i', { class: g.look }), g.rest ? [h('span', `${num(g.rest.length)} more`), h('b', percent(g.share))] : [h('span.names', g.of.map((r, k) => [some(r.sign) && sign(r.sign, { size: 16 }), press('.go', { go: r.go, key: `${key} ${heard(r.words)}` }, r.words), k < g.of.length - 1 && ', '])), h('b', { class: g.look === 'none' ? 'as-none' : '' }, g.number, g.of.length > 1 && ' each')])));
  const lit = (e) => { const n = e.type === 'pointerleave' ? null : e.target.closest?.('[data-of]')?.dataset.of; for (const el of box.querySelectorAll('.cut > i')) el.classList.toggle('lit', el.dataset.of === n); box.classList.toggle('looking', n != null); };
  const box = h('div.share', { key, only, not, onpointerover: lit, onpointerleave: lit, onfocusin: lit, onfocusout: lit }, bar, names); return box;
}

// --- Bodies on the scanner, drawn with the hand of the steps: seen from above at an angle, hidden edges left away ---
const EYE = [0.6124, 0.6124, 0.5]; const flat = ([x, y, z]) => [0.7071 * (x - y), 0.35355 * (x + y) - 0.866 * z];
const times = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const across = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const plus = (a, b, k = 1) => a.map((x, i) => x + b[i] * k); const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** A body out of planes [direction, distance]: each cuts away what lies beyond it, as a chisel does. Gives the faces one sees. */
const hewn = (planes) => planes.flatMap(([n, d], i) => {
  if (times(n, EYE) < 0.02) return []; const u = unit(across(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); const v = across(n, u);
  const ring = planes.reduce((r, [m, e], j) => (j === i ? r : cut(r, (p) => times(m, p) - e)), [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([a, b]) => plus(plus(n.map((x) => x * d), u, a), v, b))); return ring.length > 2 ? [{ ring, n }] : [];
});
/** A thin plate, seen from whichever side it shows. */
const plate = (ring, { out = unit(across(plus(ring[1], ring[0], -1), plus(ring[2], ring[0], -1))), hollow = false, ...more } = {}) => { const back = times(out, EYE) < 0; return { ring, n: back ? out.map((x) => -x) : out, inside: hollow && back, ...more }; };
const deep = (faces) => faces.map((f) => [f.ring.reduce((n, p) => n + times(p, EYE), 0) / f.ring.length, f]).sort((a, b) => a[0] - b[0]).map(([, f]) => f);
/** A boulder: planes that touch an egg of the size [a, b, c] from all sides, some of them cut deeper. */
const boulder = (seed, [a, b, c], cuts, [x, y, z] = [0, 0, 0]) => { let n = seed; const chance = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; return Array.from({ length: cuts }, (_, i) => { const up = 1 - (2 * (i + 0.5)) / cuts; const r = Math.sqrt(1 - up * up); const t = i * 2.39996 + chance() * 0.8; const d = [r * Math.cos(t), r * Math.sin(t), up]; return [d, Math.hypot(a * d[0], b * d[1], c * d[2]) * (0.8 + 0.2 * chance()) + times(d, [x, y, z])]; }); };
/** A crystal of six sides with a tip, standing on the ground. */
const crystal = (foot, lean, r, long) => { const up = unit(lean); const u = unit(across(up, [0.2, 1, 0])); const v = across(up, u); const tip = plus(foot, up, long); const sides = Array.from({ length: 6 }, (_, i) => { const t = (i * Math.PI) / 3 + 0.35; return plus(u.map((k) => k * Math.cos(t)), v, Math.sin(t)); }); return hewn([...sides.map((n) => [n, times(n, foot) + r]), ...sides.map((n) => { const m = unit(plus(n, up, 0.62)); return [m, times(m, tip)]; }), [[0, 0, -1], -foot[2]]]); };
const ROCKS = [[11, [0.62, 0.56, 1], 15], [29, [0.98, 0.66, 0.78], 17], [47, [0.86, 0.82, 0.76], 24], [83, [0.95, 0.86, 0.66], 12], [5, [1.12, 0.92, 0.46], 19]]; // the shapes of the five groups, from the rarest to the common one
const BODIES = {
  rock: (shape, nth) => { const [seed, egg, cuts] = ROCKS[shape - 1]; const faces = hewn(boulder(seed + nth * 131, egg, cuts)); const area = (f) => { const p = f.ring.map(flat); return Math.abs(p.reduce((n, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return n + x * y2 - x2 * y; }, 0)); }; const mid = (a, b, k = 0.5) => plus(a.map((x) => x * (1 - k)), b, k);
    const cracks = [...faces].sort((a, b) => area(b) - area(a)).slice(0, 3).map(({ ring }) => { const c = ring.reduce((n, p) => plus(n, p, 1 / ring.length), [0, 0, 0]); return [mid(ring[0], ring[1], 0.4), mid(c, ring[1], 0.25), mid(c, ring[2 % ring.length], 0.1), mid(ring[2 % ring.length], ring[3 % ring.length], 0.45)]; }); return [...faces, ...cracks.map((line) => ({ line }))]; },
  gems: () => [[[-0.2, -0.16, 0], [-0.1, -0.16, 1], 0.27, 1.62], [[0.22, -0.42, 0], [0.42, -0.5, 1], 0.2, 1.15], [[-0.42, 0.24, 0], [-0.5, 0.34, 1], 0.2, 1.05], [[0.36, 0.02, 0], [0.42, 0.02, 1], 0.18, 0.82], [[0.02, 0.36, 0], [0.04, 0.46, 1], 0.17, 0.62]].flatMap((c) => crystal(...c)),
  plant: () => { const leaf = (turn, long, high, w) => { const d = [Math.cos(turn), Math.sin(turn), 0]; const side = [-d[1], d[0], 0]; const P = (k, z, sideways = 0) => plus(plus([0, 0, z], d, long * k), side, sideways * w); const [foot, rib, tip] = [P(0.04, 0.12), P(0.55, high), P(1, high * 0.62)]; return [1, -1].flatMap((k) => [plate([foot, P(0.42, high * 0.72, k), rib]), plate([rib, P(0.42, high * 0.72, k), tip])]); };
    const leaves = deep([0, 1, 2, 3, 4, 5].flatMap((i) => leaf(i * 1.047 + 0.35, i % 2 ? 0.82 : 1.02, i % 2 ? 0.62 : 0.42, 0.24))); const behind = leaves.filter((f) => f.ring.reduce((n, p) => n + p[0] + p[1], 0) < 0); const stem = hewn([...[0, 1, 2, 3, 4, 5].map((i) => [[Math.cos(i * 1.047), Math.sin(i * 1.047), 0], 0.055]), [[0, 0, 1], 0.95], [[0, 0, -1], 0]]); return [...behind, ...stem, ...hewn(boulder(17, [0.2, 0.2, 0.26], 14, [0, 0, 1.12])), ...leaves.filter((f) => !behind.includes(f))]; },
  wreck: () => { const N = 9; const r = 0.8; const ends = [1.35, 1.1, 1.5, 1.25, 1.62, 1.3, 1.55, 1.12, 1.4, 1.2]; const starts = [-0.1, 0.12, -0.12, 0.1, -0.2, 0.05, -0.08, 0.14, -0.04, 0.1]; const p = (j, x, k = r) => { const t = (0.02 + (j / N) * 0.96) * Math.PI; return [x - 0.6, k * Math.cos(t), k * Math.sin(t)]; };
    const skin = Array.from({ length: N }, (_, j) => { const t = (0.02 + ((j + 0.5) / N) * 0.96) * Math.PI; const out = [0, Math.cos(t), Math.sin(t)]; const lines = [0.3, 0.62, 0.94].map((x) => [p(j, x), p(j + 1, x)]); return plate([p(j, starts[j]), p(j, ends[j]), p(j + 1, ends[j + 1]), p(j + 1, starts[j + 1])], { out, hollow: true, lines, glass: j === 2 || j === 3 ? [p(j + 0.14, 0.38), p(j + 0.14, 0.86), p(j + 0.86, 0.86), p(j + 0.86, 0.38)] : null }); }); return deep(skin); },
};
const drawn = new Map();
/** One body as a drawing: 'rock' in five shapes, 'gems', 'plant', 'wreck'. It is worked out once. */
function body(kind, shape = 1, nth = 0) {
  const what = BODIES[kind] ? kind : 'rock'; const key = what === 'rock' ? `rock ${shape} ${nth}` : what;
  if (!drawn.has(key)) {
    const faces = BODIES[what](shape, nth); const points = faces.flatMap((f) => (f.ring ?? f.line).map(flat)); const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])]; const [w, hi] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; const W = Math.max(w, hi * 1.25) * 1.04; const H = W / 1.25; const box = [Math.min(...xs) - (W - w) / 2, Math.max(...ys) - H + (H - hi) * 0.5, W, H].map((n) => (n * 100).toFixed(1)).join(' ');
    const d = (ring, close = 'Z') => `M${ring.map((p) => flat(p).map((n) => (n * 100).toFixed(1)).join(' ')).join('L')}${close}`; const light = (n) => (0.05 + 0.15 * Math.max(0, n[2]) + 0.09 * Math.max(0, n[1]) + 0.01 * Math.max(0, n[0])).toFixed(3);
    drawn.set(key, { box, paths: faces.flatMap((f) => (f.line ? [['fine', d(f.line, '')]] : [['solid', d(f.ring)], ['shade', d(f.ring), f.inside ? 0.02 : light(f.n)], ...(f.lines ?? []).map((l) => ['fine', d(l, '')]), ...(f.glass && !f.inside ? [['glass', d(f.glass)]] : [])])) });
  }
  const { box, paths } = drawn.get(key); return s('svg.step', { viewBox: box, 'aria-hidden': 'true' }, paths.map(([as, d, light]) => s(`path.${as}`, { d, opacity: light })));
}
const LANES = [[3200, 1], [3400, 2], [3600, 3], [3900, 4], [4400, 5]];
/**
 * What a scanner number means, drawn: so many bodies with the number of each. kind: 'rock', 'gems', 'plant', 'wreck'; shape: 1 to 5, the group of a rock from the rarest to the common one, else told by its number. each null: one faint body, before a number is typed.
 * Up to six stand there, then "and 3 more". words: the sentence under it. small: one to four side by side, each heap with its own sum; "alone 3,585" says it there, the sentence is only heard. onpick(number): the numbers can be pressed.
 */
export function rocks({ each: given = null, count = 1, kind = 'rock', shape = null, words: says = null, small = false, onpick = null, key = 'rocks', only, not } = {}) {
  const each = fin(given); const n = Math.max(1, Math.round(fin(count) ?? 1)); const group = Math.max(1, Math.min(5, Math.round(fin(shape) ?? LANES.find(([to]) => each != null && each <= to)?.[1] ?? ((each ?? 2) % 5) + 1))); const show = Math.min(n, small ? 4 : 6); const what = { gems: 'gem', plant: 'plant', wreck: 'wreck' }[kind] ?? 'rock';
  const sums = small && each != null && Array.from({ length: show }, (_, i) => num(each * (i + 1))).join(', '); const ear = [heard(says) || (each == null ? `A ${what} on the scanner` : small ? plural(show, what) : `${plural(n, what)} of ${num(each)}${n > 1 ? ' each' : ''}`), sums].filter(Boolean).join(': ');
  const one = (i) => { const sum = small ? each * (i + 1) : each; const put = small ? Array.from({ length: i + 1 }, (_, k) => body(kind, group, k)) : body(kind, group, i); const text = each == null ? null : h('b', !!small && i === 0 && show > 1 && h('small.quiet', 'alone '), num(sum)); return press('.one', { go: onpick && each != null ? () => onpick(sum) : null, key: `${key} ${i}`, ear: onpick && each != null ? `${num(sum)} into the scanner field` : null }, small ? h('span.heap', { class: `of-${i + 1}` }, put) : put, text); };
  const drawn = Array.from({ length: show }, (_, i) => one(i)); const row = show > 4 ? 3 : show > 3 ? 2 : show; // where they do not find room beside each other they break in the middle
  return h('figure.rocks', { class: [small ? 'small' : n < 4 ? 'large' : n > 4 ? 'many' : '', each == null ? 'faint' : ''].filter(Boolean).join(' '), key, only, not }, h('div.bodies', { role: onpick ? 'group' : 'img', ear, style: { '--count': show } }, row === show ? drawn : Array.from({ length: Math.ceil(show / row) }, (_, i) => h('span', drawn.slice(i * row, (i + 1) * row)))), (n > show || (!small && some(says))) && h('figcaption', n > show && h('p', `and ${num(n - show)} more`), !small && some(says) && h('p.quiet', says)));
}

/**
 * Numbers that stand for things, in groups along a line (what the scanner shows): numberLine({ groups: [{ from: 3170, to: 3200, names: ['Quantainium', …] }], lit: 3585, here: 'Gold' }).
 * A name may be { name, hint, quiet, go }: quieter with a word on hover for what is not found here. words and kind instead of names: "plants and loose hull pieces" with its drawing. lit: the group of this number stands out, here: the name that is meant.
 */
export function numberLine({ groups, lit: at1 = null, here = null, onpick = null, key = 'numbers', only, not } = {}) {
  const all = list(groups); if (!all.length) return null; const lit = fin(at1);
  const name = (n) => { if (n instanceof Node) return n; const x = typeof n === 'object' ? n : { name: n }; const mine = here != null && heard(x.name) === heard(here); return press('.go', { go: x.go ?? (onpick && (() => onpick(x.name))), key: `${key} ${heard(x.name)}`, hint: heard(x.hint) || null, class: x.quiet ? 'less' : '', 'aria-current': mine ? 'true' : null }, mine && sign('check', { size: 16 }), x.name); };
  const box = h('ol.number-line', { key, only, not }, all.map((g) => { const [a, b] = [fin(g.from), fin(g.to) ?? fin(g.from)]; return h('li', { class: lit != null && lit >= a && lit <= b ? 'lit' : '' }, h('b', a == null ? g.name ?? 'not known' : a === b ? num(a) : `${num(a)} to ${num(b)}`), some(g.kind) && body(g.kind, 1), h('span', some(g.words) && h('span', g.words), list(g.names).map(name))); }));
  return box.querySelector('.go:is(a, button)') ? walk(box, { items: '.go:is(a, button)' }) : box;
}

/** A board of fields that are pressed: board({ columns: ['Stanton', 'Pyro'], rows: [{ name: 'Easy', line: 'after Very easy', cells: [{ words: '10,000', drawn, line, go, off, on, hint, ear, sign }] }] }). sign: false leaves the corner free. Arrows go through it in all four directions, over places without a field. A cell without go and off is only read. */
export function board({ columns, rows: all, corner = '', about = 'Board', key = 'board', only, not } = {}) {
  const heads = Array.isArray(columns) ? columns : []; const items = list(all); if (!items.length) return null; const spots = new Map(); let first = null; const names = Math.ceil(Math.max(wide(heard(corner), 14) + 8, ...items.flatMap((r) => [wide(heard(r.name), 16, 700), wide(heard(r.line), 14)]))) + 16; // a column of short words leaves its room to the fields
  const cellOf = (c, x, y) => { const live = c.go || c.off; const el = press(live ? '.cell' : '.cell.still', { go: c.go, off: c.off, ...(heard(c.hint) ? { hint: heard(c.hint) } : {}), 'data-column': heard(heads[x]) || null, ear: heard(c.ear) || null, key: `${key} ${y} ${x}`, 'aria-pressed': c.on == null || !live ? null : String(!!c.on) }, some(c.words) && h('b', words(c.words)), c.drawn, some(c.line) && h('small', c.line), !!(c.on || c.off || c.sign) && c.sign !== false && h('span.corner-of', sign(c.off ? 'lock' : c.sign ?? 'check', { size: 16 }))); if (live) { spots.set(el, [x, y]); if (c.on) first ??= el; } return el; };
  const cellsOf = (r) => (Array.isArray(r.cells) ? r.cells : []); const wide1 = Math.max(heads.length, ...items.map((r) => cellsOf(r).length)); const cells = (r) => Array.from({ length: wide1 }, (_, x) => cellsOf(r)[x] || null);
  const table = h('table', h('caption.unseen', about), heads.some(some) && h('thead', h('tr', h('th', { scope: some(corner) ? 'col' : null }, corner), Array.from({ length: wide1 }, (_, x) => h('th', { scope: 'col' }, heads[x])))), h('tbody', items.map((r, y) => h('tr', h('th', { scope: 'row' }, h('b', { 'data-corner': heard(corner) || null }, r.name), some(r.line) && h('small.quiet', r.line)), cells(r).map((c, x) => h('td', c && cellOf(c, x, y)))))));
  const every = items.flatMap((r) => cellsOf(r).filter(Boolean)); const most = (of) => Math.max(0, ...every.map(of)); const need = { names, name: Math.max(0, ...items.map((r) => longest(r.name, 16, 700))), 16: most((c) => longest(words(c.words), 16, 600)), 14: most((c) => longest(words(c.words), 14, 600)), small: most((c) => longest(c.line, 14)), head: Math.max(0, ...heads.map((x) => longest(x, 14))) };
  const lines = [...Map.groupBy([...spots], ([, [, y]]) => y).values()]; const placed = (across) => { for (const all of lines) all.forEach(([el, own], i) => spots.set(el, across ? [i % across, own[1] * 100 + Math.floor(i / across)] : own)); }; // the arrows go where the fields stand
  return roomy(h('div.board', { key, only, not, style: { '--names': `${names}px` } }, roam(table, spots, first)), wide1, need, placed);
}

/**
 * What is waiting, true to scale from now on: timeline({ marks: [{ id, at, words, sign, go, button, tone, over: 'Time was up at 12:11 AM' }] }). The next one is large, what is over already stands on top in white.
 * Marks need room for their words: where they lie closer the scale stretches between them, and the hours and ticks with it. The same thing within a minute counts once, several within five minutes share one pin with their number. More than two empty hours, or what is later than `until` minutes, follows after a break in the line.
 * seconds: under ten minutes the next one counts down by itself. look 'flat': the same lying, a mark with `to` is a stretch (the hangar is open). empty: what it says without marks.
 */
export function timeline({ marks: all, look = 'up', until = 180, scale = null, seconds = false, empty = 'Nothing is running.', key = 'time', only, not } = {}) {
  const t0 = now(); const items = list(all).map((m) => ({ ...m, at: fin(typeof m.at === 'string' ? +new Date(m.at) : m.at), to: fin(m.to) })).filter((m) => m.at != null).sort((a, b) => a.at - b.at); if (!items.length) return some(empty) ? h('p.quiet', { key, only, not }, empty) : null;
  if (look === 'flat') return flatTime(items, { t0, key, only, not });
  const pins = []; for (const m of items) { const was = pins.at(-1); const gap = was && (m.at > t0) === (was[0].at > t0) ? m.at - was[0].at : Infinity; if (gap <= MIN && was.some((o) => heard(o.words) === heard(m.words))) continue; if (m.at > t0 && gap <= 5 * MIN) was.push(m); else pins.push([m]); }
  const over = pins.filter(([m]) => m.at <= t0); const coming = pins.filter(([m]) => m.at > t0); const id = (m) => `${key} ${m.id ?? m.at}`; const end = (m) => (m.button ? button({ kind: 'small', key: `${id(m)} ${heard(m.button.words)}`, ...m.button }) : null);
  const time = (m) => (m.at <= t0 ? m.over ?? 'Ready' : seconds ? left(m.at - t0) : span(m.at - t0)); const far = (m) => m.at - t0 > 12 * HOUR; const beside = (m) => (m.at <= t0 ? !some(m.over) && howOld(m.at, 'ago') : far(m) ? when(m.at) : clock(m.at));
  const face = (m) => [h('i.ring', sign(m.sign ?? 'clock')), h('span.when', h('b', { class: String(time(m)).length > 14 ? 'long' : '' }, time(m)), some(beside(m)) && h('small.quiet', beside(m))), h('span.words-of', m.words)];
  const mark = (pin, i, done) => { const [m] = pin; const look1 = [done ? '' : i === 0 ? 'next' : '', m.tone ?? ''].join(' ').trim();
    if (pin.length === 1) return h('li.mark', { class: look1 }, press('.go', { go: m.go, key: id(m) }, face(m)), end(m));
    return h('li.mark.many', { class: look1 }, h('div.go-of', h('i.ring', { ear: null }, h('b', num(pin.length))), h('span.when', h('b', time(m)), h('small.quiet', beside(m)))), h('ul', pin.map((o) => h('li', press('.go', { go: o.go, key: id(o) }, sign(o.sign ?? 'clock', { size: 16 }), h('span', o.words, span(o.at - t0) !== span(m.at - t0) && [' ', h('small.quiet', span(o.at - t0))])), end(o))))); };
  const points = coming.map(([m]) => (m.at - t0) / MIN); const wideForm = form() === 'wide'; const within = Math.max(1, ...points.filter((m) => m <= until)); const k = fin(scale) ?? Math.min(wideForm ? 2.4 : 4, (wideForm ? 340 : 560) / within);
  const marks = coming.map((pin, i) => mark(pin, i, false)); const line = h('li.line-of', { 'aria-hidden': 'true' }); const hours = h('li.hours-of', { 'aria-hidden': 'true' }); const track = h('ol.track', line, hours, marks);
  /** Every mark at its place, then the line, the ticks and the hours through the same places. Asked again when the words of a mark need more lines than thought. */
  const lay = () => {
    const tall = marks.map((el, i) => (el.isConnected && el.offsetHeight) || 36 + coming[i].reduce((n, m) => n + 20 * Math.max(1, Math.ceil(wide(heard(m.words), 16) / 240)) + (m.button ? 40 : 0), 0)); const y = []; const cutAt = []; let saved = 0;
    points.forEach((m, i) => { const before = i ? points[i - 1] : 0; const need = i ? y[i - 1] + Math.max(56, tall[i - 1] + (coming[i - 1].some((o) => o.button) ? 14 : 4)) : 18; const cut1 = m - before > 120 || (m > until && m - before > 30); cutAt.push(cut1); let want = m * k - saved; if (cut1) { const to = Math.max(need, i ? y[i - 1] + 56 : 18) + 32; saved += want - to; want = to; } y.push(Math.max(want, need)); });
    const long = y.at(-1) ?? 0; const step = 10 * MIN;
    const rule = y.map((to, i) => ({ from: i ? y[i - 1] : 0, to, cut: cutAt[i] })); const ticks = [[], []]; const names = [];
    points.forEach((m, i) => { if (cutAt[i]) return; const [m0, y0] = i ? [points[i - 1], y[i - 1]] : [0, 0]; const till = t0 + m * MIN; for (let t = Math.ceil((t0 + m0 * MIN) / step) * step; i < points.length - 1 ? t <= till : t < till; t += step) { if (i && t <= t0 + m0 * MIN) continue; const v = y0 + (((t - t0) / MIN - m0) / (m - m0 || 1)) * (y[i] - y0); const whole = new Date(t).getMinutes() === 0; ticks[+whole].push(whole ? `M6 ${v.toFixed(1)}h24` : `M12 ${v.toFixed(1)}h12`); if (whole && y.every((at2, k) => v + 10 < at2 - 20 || v - 10 > at2 - 18 + tall[k])) names.push([t, v]); } });
    line.replaceChildren(s('svg', { viewBox: `0 0 36 ${Math.max(1, long)}`, width: 36, height: Math.max(1, long) }, rule.map((r) => s('path', { class: r.cut ? 'cut' : '', d: r.cut ? `M18 ${(r.from + 24).toFixed(1)}V${(r.to - 22).toFixed(1)}` : `M18 ${r.from.toFixed(1)}V${r.to.toFixed(1)}` })), s('path.ticks', { d: ticks[0].join('') }), s('path', { d: ticks[1].join('') })));
    hours.replaceChildren(...names.map(([t, v]) => h('span.hour', { style: { top: `${v.toFixed(1)}px` } }, new Date(t).getHours() === 0 ? `midnight, ${day(t, false)}` : clock(t).replace(':00', '')))); marks.forEach((el, i) => el.style.setProperty('top', `${y[i].toFixed(1)}px`)); track.style.setProperty('--long', `${(long + (tall.at(-1) ?? 40) - 18).toFixed(0)}px`);
  };
  if (coming.length) { lay(); const eye = new ResizeObserver(lay); for (const el of marks) eye.observe(el); } // only the marks are watched, and laying them out does not change their size
  if (seconds && coming.length && points[0] < 10) { const b = marks[0].querySelector('.when b'); let idle = 0; const beat = setInterval(() => { if (!b.isConnected) { if (++idle > 20) clearInterval(beat); return; } idle = 0; b.textContent = left(coming[0][0].at - now()); }, 1000); beat.unref?.(); }
  return h('div.time', { key, only, not }, over.length > 0 && h('ul.over', over.map((pin, i) => mark(pin, i, true))), coming.length > 0 && track);
}
/** Lying: hangar times. True to scale from now to the last mark; words that would touch each other stay for hover and focus. */
function flatTime(items, { t0, key, only, not }) {
  const last = Math.max(...items.map((m) => m.to ?? m.at)); const shown = items.filter((m) => (m.to ?? m.at) >= t0 || items.length === 1); if (!shown.length) return null;
  const tell = (m) => `${heard(m.words)}${heard(m.words) ? ', ' : ''}${m.at <= t0 && m.to ? `until ${clock(m.to)}` : `${when(m.at)}${m.to ? ` to ${clock(m.to)}` : ''}`}`; const name = (m) => (m.at <= t0 && m.to ? 'now' : clock(m.at));
  const draw = (W) => {
    const x = (t) => share1(at(t, t0, Math.max(last, t0 + HOUR))) * W; const taken = []; const box = h('ol'); const place = shown.map((m, i) => { const w = Math.max(wide(name(m), 16, 600), wide(heard(m.words), 14)) + 4; const a = Math.max(0, Math.min(W - w, m.to ? x(m.at) : x(m.at) - (i ? w / 2 : 0))); const free = !taken.some(([c, d]) => a < d + 12 && a + w > c - 12); if (free) taken.push([a, a + w]); return { m, a, w, free }; });
    box.append(h('li.rule', { 'aria-hidden': 'true' }, shown.map((m) => (m.to ? h('i.open', { style: { left: `${x(m.at).toFixed(1)}px`, width: `${Math.max(4, x(m.to) - x(m.at)).toFixed(1)}px` } }) : h('i.tick', { style: { left: `${Math.min(W - 2, x(m.at)).toFixed(1)}px` } })))), ...place.map(({ m, a, w, free }, i) => h('li', { class: i ? '' : 'next', style: { left: `${(free ? a : Math.max(0, x(m.at) - 6)).toFixed(1)}px`, width: `${free ? Math.ceil(w) : 12}px` } }, press('.go', { go: m.go, key: `${key} ${m.id ?? m.at}`, hint: tell(m), ear: free ? null : tell(m) }, free && [h('b', name(m)), some(m.words) && h('span.quiet', m.words)]))));
    return box.querySelector('.go:is(a, button)') ? walk(box, { items: '.go:is(a, button)', across: true }) : box;
  };
  const line = h('div.hours', { key, only, not, role: 'group', ear: 'Coming times' }); return shown.some((m) => m.go) ? atOnce(line, key, [792, 72], draw) : sized(line, draw);
}

/**
 * The ranks of one company: steps: [{ name, at, opens, words, go }] with the points where each begins, have: the points; null: not known, the line is hollow.
 * size 'large' (all names and numbers, a link under each rank ahead; in a narrow place only the own and the next one), 'middle' (own and next name), 'small' (no names, for rows). gain: what one job gives, as a pattern. onpick(i): press the rank you have, in a narrow place a list.
 * A step's hint is told on hover and focus of what stands under it.
 * Points below the first rank, or `lost`, break the edge of the first piece: hostile. says: another sentence for the ear.
 */
export function ranks({ name, have: given = null, steps, gain: more = null, size = 'large', onpick = null, lost = false, says: given2 = null, key = 'ranks', only, not } = {}) {
  const all = list(steps); if (!all.length) return h('p.quiet', { key, only, not }, 'No ranks are known for this one.'); const [have, gain] = [fin(given), fin(more)]; const from = (i) => fin(all[i]?.at) ?? 0;
  const mine = have == null ? -1 : all.findLastIndex((r, i) => have >= from(i)); const below = have != null && mine < 0; const broken = below || !!lost; const next = below ? null : all[mine + 1]; const left1 = (i) => from(i) - have;
  const says = heard(given2) || `${heard(name) ? `${heard(name)}: ` : ''}${have == null ? 'rank not known yet' : below ? 'below zero, hostile' : `${heard(all[mine].name)}${next ? `, ${num(left1(mine + 1))} points to ${heard(next.name)}` : ', the highest rank'}`}`;
  const part = (i, points = have) => { const [a, b] = [from(i), i + 1 < all.length ? from(i + 1) : null]; return points == null ? 0 : b == null ? (points >= a ? 1 : 0) : share1((points - a) / (b - a || 1)); }; const extra = (i) => (gain > 0 && have != null && i + 1 < all.length ? Math.max(0, part(i, have + gain) - part(i)) : 0);
  const heardAs = (r, i) => [heard(r.name), `${num(from(i))} points`, have == null ? null : i === mine ? 'your rank' : i > mine && !below ? `${num(left1(i))} to go` : null].filter(Boolean).join(', ');
  const step = (r, i) => {
    const named = size === 'large' || onpick || (size === 'middle' && have != null && (i === mine || (!below && i === mine + 1) || (below && i === 0))); const full = part(i); const plus1 = extra(i);
    const inside = [h('i.piece', h('i', { style: { width: pct(full) } }), plus1 > 0 && h('i.gain', { style: { left: pct(full), width: pct(plus1) } })), named && h('b', r.name), size === 'large' && h('small.quiet', num(from(i))), broken && i === 0 && size !== 'small' && h('small.hostile.also', sign('warn', { size: 16 }), 'hostile'), !broken && !next && have != null && i === mine && size !== 'small' && h('small.quiet.also', 'highest rank')];
    return h('li', { class: [i === mine ? 'mine' : !below && have != null && i === mine + 1 ? 'next' : '', named ? '' : 'unnamed'].filter(Boolean).join(' '), hint: onpick || size === 'large' ? null : heardAs(r, i) }, onpick ? press('.go', { go: () => onpick(i), key: `${key} ${i}`, ear: heardAs(r, i), hint: heardAs(r, i), 'aria-pressed': String(i === mine) }, inside) : inside, size === 'large' && some(r.words) && (r.go ? link({ words: r.words, go: r.go, sign: null, hint: r.hint, key: `${key} opens ${i}` }) : h('small.quiet.opens', { hint: heard(r.hint) || null }, r.words)));
  };
  const line = h('ol', { style: { '--slim': all.map((_, i) => `minmax(0, ${i === mine || (!below && have != null && i === mine + 1) ? 3 : 1}fr)`).join(' ') } }, all.map(step)); if (onpick) for (const across of [true, false]) walk(line, { items: '.go', across }); // it lies in a wide place and is a list in a slim one
  return h('div.ranks', { class: [size, have == null ? 'hollow' : '', broken ? 'lost' : '', onpick ? 'pressed' : ''].filter(Boolean).join(' '), key, only, not, role: onpick || size === 'large' ? 'group' : 'img', ear: says }, line);
}

/** A stone for every step: stones({ done: 1, of: 11, now: 1, optional: [4] }); done may name the steps, [0, 2], when one was left out. Up to ten stand in one row, up to sixteen in one or two rows of eight, above that it is a bar with its number. names: the headlines, said on hover and focus. onpick(i) opens a step. small: thin pieces for a row, the next one is marked once something is done or when `now` says so. */
export function stones({ done: given = 0, of: whole = 0, now: on = null, optional = [], names = [], words: says = null, small = false, onpick = null, key = 'stones', only, not } = {}) {
  const of = Math.max(0, Math.floor(fin(whole) ?? 0)); if (!of) return some(says) ? h('p.quiet', { key, only, not }, says) : null; const some1 = Array.isArray(given) ? new Set(given.map(fin).filter((i) => i != null && i >= 0 && i < of)) : null; const done = some1 ? some1.size : Math.max(0, Math.min(of, Math.floor(fin(given) ?? 0))); const text = says ?? `${num(done)} of ${num(of)} done`; if (of > (small ? 60 : 16)) return gauge({ have: done, of, words: small ? null : text, ear: text, key, only, not });
  const did = (i) => (some1 ? some1.has(i) : i < done); const lesser = list(optional); const open = Array.from({ length: of }, (_, i) => i).filter((i) => !did(i)); const at1 = fin(on) ?? (small && !done ? -1 : some1 ? open.find((i) => !lesser.includes(i)) ?? open[0] ?? of : done); const head = (i) => heard(list(names)[i]) || `Step ${num(i + 1)}`; const state = (i) => (did(i) ? 'done' : i === at1 ? 'as-now' : '');
  const one = (i) => press('.stone', { go: onpick && (() => onpick(i)), key: `${key} ${i}`, class: [state(i), lesser.includes(i) ? 'optional' : ''].join(' ').trim(), hint: small || (!onpick && !list(names)[i]) ? null : `${head(i)}${did(i) ? ', done' : i === at1 ? ', next' : ''}${lesser.includes(i) ? ', optional' : ''}`, ear: onpick ? `${head(i)}${did(i) ? ', done' : ''}` : null, 'aria-current': onpick && i === at1 ? 'step' : null }, h('i', !small && did(i) && sign('check', { size: of > 8 && of < 11 ? 14 : 16 })));
  const all = Array.from({ length: of }, (_, i) => one(i)); const row = h('span.stones-of', { 'aria-hidden': onpick ? null : 'true' }, of > 10 && !small ? [h('span', all.slice(0, 8)), h('span', all.slice(8))] : h('span', all)); if (onpick) walk(row, { items: '.stone', across: true, picked: '[aria-current="step"]' });
  return h('div.stones', { class: small ? 'small' : of > 8 && of < 11 ? 'slim' : '', key, only, not, role: onpick ? 'group' : 'img', ear: heard(text) }, row, !small && some(text) && h('span.quiet', text));
}

/**
 * What is there of a load: whole crates and dashed ones for what is missing. Up to 5 stand in the left column, up to 12 in two rows, more become a bar. lines: what stands beside them ("3 of 5 delivered", "35 min left").
 * look 'squares' for things that are counted in pieces, up to 20. One crate that is filled to a part of it: filled() in ships.mjs. have null: nobody knows, the words say it.
 */
export function crates({ have: given = null, of: whole = null, unit = 'SCU', look = 'crates', lines = [], key = 'crates', only, not } = {}) {
  const [have, of] = [fin(given), fin(whole)]; const all = list(lines); if (of == null && have == null) return all.length ? h('div.lines', { key, only, not }, all.map((l) => h('p', l))) : null; const says = of == null ? `${num(have)} ${unit}` : have == null ? `${num(of)} ${unit}, not known how many are there` : `${num(have)} of ${num(of)} ${unit}`; const full = of != null && have != null && have >= of && of > 0;
  const beside = all.length > 0 && h('div.lines', all.map((l) => h('p', l))); const pieces = of != null && have != null && of >= 1 && [of, have].every(Number.isInteger) && have >= 0;
  const drawn1 = of == null || of <= 0 ? null : look === 'squares' && pieces && of <= 20 ? h('div.squares', { role: 'img', ear: `${says}${full ? ', complete' : ''}`, class: full ? 'full' : '' }, Array.from({ length: of }, (_, i) => h('i', { class: i < have ? 'on' : '' })), full && sign('check', { size: 20, tone: 'good' }))
    : look !== 'crates' || of > 12 || !pieces ? gauge({ have, of, words: all.length ? null : says, none: all.length ? null : says, ear: says }) : h('div.crates', { role: 'img', ear: `${says}${full ? ', complete' : ''}`, class: of > 5 ? 'many' : '', style: of > 5 ? { '--across': Math.ceil(of / 2) } : null }, Array.from({ length: of }, (_, i) => crate(56, i < have)));
  return h('div.load', { class: all.length ? 'with-lines' : '', key, only, not }, drawn1 ?? (!all.length && h('p', says)), beside);
}

const LIGHTS = { green: 'check', red: 'close' };
/** The five lights over a hangar door: lights(['green', 'green', 'red', 'red', 'dark']). Each has its color and its shape: a tick, a cross, an empty ring. onpick makes them a button; seen: the words stand beside them. look 'lamps': as large as there is room, across the whole width, for a card that is about them. */
export function lights(five, { onpick = null, words: says = null, seen = false, look = null, key = null } = {}) {
  const all = list(five); const count = (c) => all.filter((x) => x === c).length; const text = says ?? (count('dark') === all.length ? 'all dark' : ['green', 'red', 'dark'].filter(count).map((c) => `${count(c)} ${c}`).join(', ')); if (!all.length) return some(says) ? h('span', says) : null;
  return press('.lights', { go: onpick, key, role: onpick ? null : 'img', ear: heard(text), class: look && `as-${look}` }, all.map((c) => h('i', { class: c }, LIGHTS[c] && sign(LIGHTS[c], { size: 14 }))), !!seen && h('span.words-of', { 'aria-hidden': 'true' }, text));
}
/** So many of a few dots, with its word: dots(3, 5, 'Some risk'). The word is heard even where it is not shown (seen: false). */
export const dots = (count, of, says, { seen = true } = {}) => h('span.dots.as-count', h('span', { 'aria-hidden': 'true' }, Array.from({ length: Math.max(0, Math.min(12, Math.round(fin(of) ?? 0))) }, (_, i) => h('i', { class: i < (fin(count) ?? 0) ? 'on' : '' }))), h('span', { class: seen ? '' : 'unseen' }, says));
/**
 * Numbers before and after: change([{ name: 'Strength', from: 6912, to: 9600, unit: '', gain: '+39%', tone: 'good' }]). Without `from` only the value, without `to` its `none`; the same before and after says so.
 * look 'large': three to five of them side by side. onpick(id): a press on one sorts what stands below by it, open: the one that is on.
 */
export function change(all, { look = 'rows', open = null, onpick = null, key = 'change', only, not } = {}) {
  const items = list(all); if (!items.length) return null; const same = (r) => r.from != null && heard(words(r.from)) === heard(words(r.to)); const up = (r) => { const [a, b] = [fin(r.from), fin(r.to)]; const text = heard(r.gain).trim(); return a != null && b != null ? b > a : text[0] === '+' ? true : /^[-−]/.test(text) ? false : null; }; const SIGN = (r) => (r.tone === 'bad' ? 'warn' : r.tone !== 'good' ? null : up(r) == null ? 'check' : up(r) ? 'arrowup' : 'arrowdown');
  const inside = (r) => [h('dt', r.name), h('dd', some(r.to) || r.to === 0 ? [r.from != null && !same(r) && [h('span.quiet', words(r.from)), h('span.unseen', ' to '), sign('arrow', { size: 18 })], h('b', words(r.to)), some(r.unit) && h('small.quiet', ' ', r.unit)] : h('span.quiet', r.none ?? 'not known')), (some(r.gain) || same(r)) && h('dd.gain', !same(r) && SIGN(r) && sign(SIGN(r), { size: 16, tone: r.tone }), same(r) ? h('span.quiet', 'same') : r.gain)];
  const style = look === 'large' ? { '--least': `${Math.ceil(Math.max(120, ...items.map((r) => longest(words(r.to), 28, 600))))}px` } : null; // a column is never slimmer than its largest number
  if (!onpick) return h('dl.change', { class: `as-${look}`, style, key, only, not }, items.map((r) => h('div', { class: r.tone }, inside(r))));
  const box = h('div.change', { class: `as-${look} pressed`, style, key, only, not, role: 'group' }, items.map((r, i) => press('.one', { go: () => onpick(r.id ?? i), key: `${key} ${r.id ?? i}`, class: r.tone, 'aria-pressed': String((r.id ?? i) === open) }, inside(r).filter(Boolean).map((el) => h(`span.${el.localName}`, { class: el.getAttribute('class') ?? '' }, [...el.childNodes])))));
  return walk(box, { items: '.one', across: look === 'large' });
}
