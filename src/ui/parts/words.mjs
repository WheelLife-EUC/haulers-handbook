// Parts made of words: the large answer, facts, ages, prices, places, keys, notes, and what stands there when there is nothing to show. Owner: builder "words".
import { h, add, press, some, doors, fitted, form, kept, tried } from './base.mjs';
import { num, howOld, fresh, late, way, short, capped, isKey, keyName, keyParts, left, now, UNKNOWN } from './say.mjs';
import { sign } from './signs.mjs';
import { crate, thing } from './art.mjs';
import { small, button, buttons, link } from './press.mjs';

const list = (x) => (x == null || x === false ? [] : Array.isArray(x) ? x : [x]);
/** A space between things that css puts apart: without it a screen reader, and whoever copies them, gets "No securityat the door". */
const spaced = (...kids) => kids.filter(some).flatMap((k, i) => (i ? [' ', k] : [k]));

const ATOMS = '.term, .system, .tag, .place, .price, .ticks, .keys, .caps, kbd'; // a line may break behind them, and then a comma stands alone at its start
/** Words of a sentence with elements in it: a comma or a point behind one goes with it, and the mark of a star system inside a sentence keeps the same air on both sides. */
export const sentence = (words) => (!Array.isArray(words) ? words : words.flat(Infinity).reduce((all, x) => {
  const last = all.at(-1); const end = typeof x === 'string' && last instanceof HTMLElement && last.matches(ATOMS) && /^[,.;:!?)]+/.exec(x)?.[0];
  if (end) { all.pop(); all.push(h('span.caps', last, end), x.slice(end.length)); return all; }
  if (x instanceof HTMLElement && x.matches('.system') && typeof last === 'string' && last.trim()) x.classList.add('amid');
  all.push(x); return all;
}, []));

/** How far the words of a line reach, its signs too, whatever room it has. */
const reach = (el) => { const range = document.createRange(); const from = el.getBoundingClientRect().left; const all = [...el.querySelectorAll('svg, img')].map((x) => x.getBoundingClientRect()); for (const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); walk.nextNode();) { if (walk.currentNode.parentElement.closest('.unseen')) continue; range.selectNodeContents(walk.currentNode); all.push(...range.getClientRects()); } return Math.ceil(Math.max(0, ...all.map((r) => r.right - from))); };
/** The picture behind these lines may be bright just there: each brings a soft ground, as wide as its words (--end), which css alone does not know once they stand in two rows, and as high (--high). */
const grounded = (el) => { const all = [...el.querySelectorAll('.over, .by, .large, .one, .rest'), ...[...el.children].filter((x) => x.localName === 'p')]; for (const x of all) x.classList.add('grounded'); if (document.createRange) new ResizeObserver(() => { for (const [x, end, high] of all.map((x) => [x, reach(x), x.offsetHeight])) { x.style.setProperty('--end', `${end}px`); x.style.setProperty('--high', `${high}px`); } }).observe(el); return el; };
/**
 * The one answer of a page, or of what is opened on it: one heading that is read out as one sentence.
 * at 'page' (over both columns, on the scene), 'column' (left, with a number), 'scene' (what is opened, right on the scene), 'card'.
 */
export function answer({ at = 'page', over = null, by = null, words = null, number = null, unit = null, rest = null, check = null, lines = [], level = at === 'page' || at === 'column' ? 1 : 2, live = false, key = 'answer', only, not } = {}) {
  const low = form() === 'narrow' || innerHeight < 700; const [large, one] = [some(words) && h('span.large', words), some(number) && h('b', number)];
  if (!large && !one && !some([over, by, rest, check, lines])) return null;
  if (large && /^\s*[AJTVWXY]/.test(large.textContent)) large.classList.add('leans'); // these letters have no room at their left, a B or a D has
  if (large) fitted(large, { page: low ? [32] : [56, 40, 32], column: [40, 28], scene: [40, 32, 28], card: [28, 22] }[at] ?? [28], 2);
  if (one && at !== 'card') fitted(one, at === 'scene' ? [40, 32, 28] : [56, 40, 32, 28]); // a sum of eight digits, or "86,250 to 103,500", in a column of 296
  const el = h(`section.answer.at-${at}`, { only, not, key, 'aria-live': live ? 'polite' : null },
    h(`h${level}`, { tabindex: '-1' }, spaced(
      some(over) && h('span.over', over), some(by) && h('span.by', spaced(...list(by).filter(some).map((x) => h('span', x)))),
      large, one && h('span.one', spaced(one, some(unit) && h('small', unit))),
      (some(rest) || some(check)) && h('span.rest', spaced(some(rest) && h('span', sentence(rest)), some(check) && h('span.checked.good', sign('check', { size: 22 }), check))))),
    list(lines).filter(some).map((line) => (line instanceof HTMLElement && line.localName !== 'span' ? line : h('p.quiet', sentence(line)))));
  return at === 'page' || at === 'scene' ? grounded(el) : el;
}
/** The dot of an age goes with the last word before it, so that it never begins a line alone. */
const dotted = (words, dot) => { const all = [sentence(words)].flat(); const last = all.pop(); const [, first, end] = /^([^]*\s)?(\S+)\s*$/.exec(typeof last === 'string' ? last : '') ?? []; return end || last instanceof Node ? [...all, first, h('span.caps', end ?? last, dot)] : [...all, last, dot]; };
/** A second number or gain that belongs to the answer: { number: '10,000', words: 'here in Area 18', age } or { words: '24,000 more for your 12 SCU', line: '3 min of flight …' }. */
export const besides = ({ number = null, words = null, age: old = null, line = null, only, not } = {}) => (!some([number, words, line]) ? null : some(number)
  ? h('p.besides.number', { only, not }, spaced(h('b', number), ...(old?.matches?.('.dot') && some(words) ? [h('span', dotted(words, old))] : [some(words) && h('span', sentence(words)), old]), some(line) && h('span.quiet', sentence(line))))
  : h('p.besides', { only, not }, spaced(some(words) && h('b', sentence(words)), some(line) && h('span.quiet', sentence(line)))));
/** Which thing this is: its picture (64 px), its name, what it is. Stands alone or as `over` of an answer. picture: a name of THINGS or an element. end: something small behind it. */
export const who = ({ picture = null, name = null, sub = null, tags = [], end = null } = {}) => (!some([name, sub]) ? null
  : h('span.who', picture && h('span.portrait', picture === 'crate' ? crate(64) : typeof picture === 'string' ? thing(picture) : picture), h('span.named', fitted(h('b', name, list(tags).filter(Boolean).map((t) => [' ', t])), [28, 28, 22], 2), ' ', some(sub) && h('span.quiet', sub)), some(end) && [' ', h('span.end', end)]));
/** Several small things in one row: a system, a company, a kind of work. */
export const inline = (things, { only, not } = {}) => { const all = list(things).filter(some); return all.length ? h('p.inline', { only, not }, spaced(...all.map((x) => h('span', x)))) : null; };

const foot = (all) => (all.length > 1 ? buttons(all) : all);
/** A titled piece of a page: heading, something small at its right end, its parts, a link at the foot, or several side by side as far as there is room. at 'foot' sends it to the lower end of its column. */
export const block = ({ title = null, count = null, end = null, parts = [], link: to = null, at = null, tone = null, level = 2, key = null, only, not } = {}) => (!some([title, end, parts, to]) ? null : h('section.block', { class: at, only, not, key },
  (some(title) || some(end)) && h('header', { class: tone }, h(`h${level}.t22`, title, some(count) && h('span.count', ' ', typeof count === 'number' ? num(count) : count)), some(end) && h('div.end', end)), parts, foot(list(to).filter(Boolean).map((x) => (x instanceof Node ? x : link(x))))));

/** Lines with a sign in front. A row: { sign, words, more, tone, age, go, only, not }. more stands under the words, or runs on behind them when it begins with a comma. most: so many, then "2 more". across: side by side as far as there is room. */
export function facts(rows, { across = false, most = Infinity, key = null } = {}) {
  const all = list(rows).filter(Boolean); if (!all.length) return null;
  const row = (r) => h('li', { class: r.tone, only: r.only, not: r.not }, r.sign && sign(r.sign), press('.words-of', { go: r.go }, sentence(r.words), some(r.more) && (/^[,.;:)]/.test(r.more) ? h('span.quiet.on', sentence(r.more)) : [' ', h('span.quiet', sentence(r.more))])), some(r.age) && [' ', r.age]);
  const open = all.length > most && kept(`facts ${key ?? ''}`, false); const box = h('ul.facts', { class: across ? 'across' : '', key }, (open?.value ? all : all.slice(0, most)).map(row));
  if (open && !open.value) box.append(h('li.rest', button({ kind: 'small', words: `${num(all.length - most)} more`, go: () => { open.value = true; box.lastChild.remove(); const more = all.slice(most).map(row); add(box, more); more[0].tabIndex = -1; (more[0].querySelector('a, button') ?? more[0]).focus(); } })));
  return box;
}

/** The sign of a report's age: full while it is younger than two days, a ring after that. Never without words: those are for the ear here. */
export const dot = (at) => h('i.dot', { class: fresh(at) ? 'new' : late(at) ? 'late' : 'older', hint: howOld(at, 'said') }, h('span.unseen', howOld(at, 'said')));
/**
 * How old a price is. look 'words' "1 day old"; 'full' the dot and the words; 'dot' the dot alone while it is new, words when not. how 'said', 'row' ("21 h") or 'ago'. more: what follows it.
 * Over 14 days it says ", old" and turns amber by itself. Takes a time or anything with updatedAt.
 */
export function age(at, { look = 'words', how = 'said', more = null } = {}) {
  const t = typeof at === 'number' ? at : at?.updatedAt; if (t == null) return null;
  if (look === 'dot' && fresh(t)) return dot(t);
  return h('span.age', { class: late(t) ? 'late' : '' }, look === 'full' && h('i.dot', { class: fresh(t) ? 'new' : late(t) ? 'late' : 'older' }), howOld(t, how), some(more) && h('span', ', ', more));
}
/** A time that counts by itself, every second while it stands on the page: ticks(until, { over: 'ready' }) "8 min 20 s". Quiet for the ear, which would hear nothing else. onover comes once, when it is over while one looks. */
export function ticks(until, { over = 'ready', onover = null } = {}) {
  if (!Number.isFinite(until)) return null; const el = h('span.ticks', { role: 'timer', 'aria-live': 'off' }); const paint = () => { const ms = until - now(); el.textContent = ms > 0 ? left(ms) : over; el.toggleAttribute('data-runs', ms > 0); return ms > 0; }; let gone = false;
  if (paint()) { const beat = setInterval(() => { if (!el.isConnected) { if (gone) clearInterval(beat); gone = true; } else if (!paint()) { clearInterval(beat); tried(onover); } }, 1000); } // a page that was drawn again has a new one: this one stops
  return el;
}
/** A price with its unit and age out of an offer { price, updatedAt, stock … }. Without a price it says so in words: none, say UNKNOWN.coming while the list is still loading. */
export const price = (o, { unit = 'aUEC', rough = false, look = 'row', size = null, none = UNKNOWN.price } = {}) => h('span.price', o?.price == null ? h('span.quiet', none) : spaced(h('b', { class: size ? `t${size}` : '' }, `${rough ? '~' : ''}${num(o.price)}`), unit && h('small.quiet', unit), look !== 'bare' && age(o, { how: look })));
/** A place by its short name with what one has to know of it. Another star system than `home` shows its mark. o: { place, short, system, here, minutes, jumps, watched, tight, hot }. */
export const place = (o, { home = null, how = null, go = null, words = null } = {}) => (o == null ? null : press('.place', { go, hint: o.place && o.place !== short(o) ? o.place : null }, o.system && home && o.system !== home && system(o.system, { word: false }), h('span', words ?? short(o), how && way(o, how) && `, ${way(o, how)}`),
  o.watched && h('span.mark', sign('eye', { size: 18 }), 'security'), o.tight && h('span.mark.care', sign('pad', { size: 18 }), 'pads too small'), o.hot && h('span.mark.care', sign('flame', { size: 18 }), 'boiling hot')));
/** A star system with its mark; word: false for where the name stands beside it already. */
export const system = (name, { word = true, words = name } = {}) => (name ? h('span.system', { class: String(name).toLowerCase() }, h('i'), word ? words : h('span.unseen', name)) : null);
/** A small word at a name: raw ore, size 2, new, illegal. */
export const tag = (words, { sign: name = null, tone = null } = {}) => (some(words) ? h('span.tag', { class: tone }, name && sign(name, { size: 16 }), words) : null);

/** A word of the game that explains itself when pressed: word('SCU'), word('boxes', { of: 'SCU' }). What it means comes from the frame, or stands in `says`. */
export function word(words, { of = words, says = null } = {}) {
  const text = says ?? doors.explains?.(of); if (!text) return h('span', words);
  return h('button.term', { type: 'button', key: `word ${of}`, onclick: (e) => small({ at: e.currentTarget, title: of, content: h('p', text) }) }, words);
}
/** The sign i, with what it is about for the ear: opens a small window with lines, sources and one link on. */
export const info = ({ about, title = about, lines = [], link: to = null } = {}) => h('button.info', { type: 'button', ear: `About ${about}`, key: `about ${about}`, onclick: (e) => small({ at: e.currentTarget, title, content: [list(lines).map((l) => (l instanceof Node ? l : h('p', l))), to && link(to)] }) }, sign('info'));

/** Keys as caps, in every form the service gives them: keys('Right Alt + R'), keys('A / D'), keys('Hold and release Tab'), keys(['Left Alt', '1']) and a row of the call keys(), { keys, also, how }. how: 'hold' stands in front. Sizes 28 (in a line), 40, 56 (several keys as the drawing of a step, always in one line), 96. */
export const keys = (combo, { size = 28, how = null } = {}) => h('span.keys', { class: `k${size}` }, how && h('span.how', `${how} `), keyParts(combo).map((p, i) => [i > 0 && ' ', p.key ? h('kbd', keyName(p.key)) : h('span', { class: p.word === '+' ? 'plus' : 'how' }, p.word)]));
const CAP = /(\[(?:[^\][]+|[[\]])\])/; const CAPS = /(\(?(?:\[(?:[^\][]+|[[\]])\])(?: \+ \[(?:[^\][]+|[[\]])\])*[.,;:!?)]*)/; // keys that are pressed together, and the point behind them
/** A sentence with its keys as caps. Those behind press, hold, tap, with … are found by themselves, those in `names` ([{ keys: 'Left Alt + N' }], as the service gives them) wherever they stand, and [F1] in brackets always; what stands in brackets and is no key, "[options]", stays as it is. Takes a list of words and elements too. Keys pressed together never part at the end of a line. */
export const withKeys = (text, { size = 28, names = [] } = {}) => {
  if (Array.isArray(text)) return text.map((x) => withKeys(x, { size, names })); if (typeof text !== 'string') return text;
  const cap = (x, i) => (i % 2 && isKey(x.slice(1, -1), names) ? h('kbd', { class: `k${size}` }, keyName(x.slice(1, -1))) : x); return capped(text, { names }).split(CAPS).flatMap((x, i) => { const made = i % 2 ? x.split(CAP).map(cap).filter(Boolean) : x; return Array.isArray(made) && made.length > 1 && made.some((k) => k instanceof Node) ? h('span.caps', made) : made; }).filter(Boolean);
};

const meter = (done, of) => Number.isFinite(done) && h('div.meter', { role: 'progressbar', 'aria-valuenow': done, 'aria-valuemax': of, ear: 'How far it is' }, h('i', { style: { width: `${of > 0 ? Math.min(100, Math.max(0, done / of * 100)) : 0}%` } }));
/** One line in the page that asks or tells something, with up to three small buttons. tone 'ask', 'care', 'bad', 'good'. buttons: [{ words, go }]. done and of draw a bar behind the words. near: the buttons right behind the words, not at the far end of a wide page. */
export const note = ({ sign: name = 'info', words, line = null, buttons = [], tone = null, done = null, of = 1, near = false, key = null, only, not } = {}) => (!some([words, line]) ? null : h('div.note', { class: [near ? 'as-near' : '', tone ?? ''].join(' '), key, only, not }, name && sign(name), h('p', sentence(words), some(line) && [' ', h('span.quiet', sentence(line))]), meter(done, of), list(buttons).some(Boolean) && h('div.do', list(buttons).filter(Boolean).slice(0, 3).map((b) => (b instanceof Node ? b : button({ kind: 'small', ...b }))))));
/** The question before something is deleted: stands in the place of the button that was pressed, the focus on "Keep it". */
export const sure = ({ words, yes, no = 'Keep it', go, close } = {}) => { const box = note({ sign: 'question', tone: 'care', words, buttons: [{ words: yes, go }, { words: no, go: close, key: 'keep' }] }); queueMicrotask(() => box.querySelector('[data-key="keep"]')?.focus()); return box; };

/** In place of the answer when there is none: on its way, not loaded, gone, nothing fits. done and of draw a bar. */
export const empty = ({ at = 'page', words, line = null, done = null, of = 1, main: first = null, more = [], level = 1 } = {}) => (!some([words, line, first, more]) && done == null ? null : h('section.empty', { role: 'status' }, answer({ at, words, level, lines: [line] }), meter(done, of), first, list(more).some(Boolean) && h('div.do', more)));

/** Plain lines one under the other. kind 'lines', 'dots', 'crosses' (what not to do), 'long' (17 px, at most 68 letters wide). A row: words, or { bold, words, link }. */
export function texts(rows, { kind = 'lines' } = {}) {
  const all = list(rows).filter(some); if (!all.length) return null;
  return h('ul.texts', { class: `kind-${kind}` }, all.map((r) => h('li', kind === 'crosses' && sign('close', { size: 18, tone: 'bad' }), h('span', typeof r === 'object' && !(r instanceof Node) && !Array.isArray(r) ? [r.bold && h('b', r.bold, ' '), sentence(r.words), r.link && [' ', link({ sign: null, ...r.link })]] : sentence(r)))));
}
/** What marks mean: legend([{ mark: dot(at), words: 'also 10,000, 1 to 4 days old' }]). mark: an element, or 'full', 'ring', 'hatch', 'here'. */
export const legend = (rows) => { const all = list(rows).filter(Boolean); return all.length ? h('p.legend', spaced(...all.map((r) => h('span', typeof r.mark === 'string' ? h('i.sample', { class: r.mark === 'ring' ? 'circle' : r.mark }) : r.mark, r.words)))) : null; };

