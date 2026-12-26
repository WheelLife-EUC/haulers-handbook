// What to do, one after the other: numbered steps with drawings and receipts, the path of the guide, what fits into an hour, whether one can do it, the signs of a place, texts to read. Owner: builder "steps".
import { h, s, set, press, some, heard, kept, walk } from './base.mjs';
import { num, minutes as long, plural, start as upper, way } from './say.mjs';
import { sign, SERVICES } from './signs.mjs';
import { doing, DOINGS, photo, thing, THINGS } from './art.mjs';
import { withKeys } from './words.mjs';
import { button, pick, toggle } from './press.mjs';
import { gauges, stones } from './numbers.mjs';

const list = (x) => (Array.isArray(x) ? x : [x]).filter((k) => some(k) && !Number.isNaN(k));
/** A thing with fields, not words and not an element. */
const plain = (x) => x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Node);
/** A number from 0 on out of whatever came: null, '7', NaN. */
const count = (x, none = 0) => { const n = x == null || x === '' ? NaN : Number(x); return Number.isFinite(n) ? Math.max(0, n) : none; };
const act = (b) => (b instanceof Node ? b : button({ kind: 'small', ...b }));
/** Words in which [F1] stands for a key; with names: [{ keys: 'Left Alt + N' }] also those that stand there without brackets. */
const speaker = (names) => { const say = (x) => (typeof x === 'string' ? withKeys(x, Array.isArray(names) ? { names } : {}) : x); return (x) => (typeof x === 'string' || Array.isArray(x) ? glued([x].flat(Infinity).map(say).flat(Infinity)) : x); };
/** What follows a key or an explained word without a space, a comma or a full stop, stays with it: alone at the beginning of a line it looks like a mistake. */
const glued = (all) => all.reduce((done, x) => { const end = typeof x === 'string' && done.at(-1)?.matches?.('kbd, .term') && /^[,.;:!?)]+/.exec(x)?.[0]; if (end) done.push(h('span.whole-word', done.pop(), end), x.slice(end.length)); else done.push(x); return done; }, []);
const said = speaker(null);
/** A long text cut at a word, or null when it is short enough. */
const shorter = (text, most) => { if (typeof text !== 'string' || text.length <= most * 1.15) return null; const cut = text.slice(0, most); const at = cut.lastIndexOf(', '); return cut.slice(0, at > most * 0.6 ? at : Math.max(cut.lastIndexOf(' '), most / 2)).replace(/[\s,.;:(]+$/, ''); };

// --- Steps ---
/** The drawing beside a step: a name of art.DOINGS or art.THINGS, ['inverter', 3], or an element. */
function picture(draw) {
  const [name, times] = [draw].flat(); const one = name instanceof Node ? name : DOINGS.includes(name) || !THINGS.includes(name) ? doing(name, Math.min(count(times, 1) || 1, 4)) : thing(name);
  return h('div.sketch', { 'aria-hidden': 'true' }, one);
}
/**
 * Numbered steps on a line.
 * look 'drawn': a drawing at the right of each, for the side of a card (in a wide window up to six short ones stand side by side by themselves, three in a row when there are more than four); 'list': full sentences, a drawing small at the end where there is room; 'short': two or three without a line.
 * A step: { title, line, draw, more: sentences that unfold under it, lines: further parts under it, receipt: { rows, total, left }, button: { words, go } or several, note, go: the title leads on,
 *   state: 'done' | 'now' | 'next' | 'optional' | 'first', unsure: a dashed ring (its time is not known), sign: a sign in place of the number, tick: { on, onturn, words } (words: false makes the number itself the tick) }. [F1] in a text becomes a key cap.
 * 'now' lies on a tile and says Now, the others stand back; more than two done ones fold into "3 done"; later: so many of those that come are shown, then "3 more steps". size: 16, 18 or 20 px for the sentences of a list. columns: 2 always, 1 never; by itself a list of more than five stops stands in two columns in a wide window.
 * from: a first stop with a pin, end: the last one with a check, words or { title, line, lines, button }; warning: words under the steps that are never folded. names: the keys these sentences speak of. across: side by side also in a tall window (three short ones).
 */
export function steps({ rows: all, look = 'list', across = false, columns = null, size = null, start = 1, later = Infinity, from = null, end = null, warning = null, about = 'Steps', names = null, key = 'steps', only, not } = {}) {
  const say = speaker(names); const items = list(all).map((r) => (plain(r) ? r : { title: r })); const ends = [from, end].filter((x) => some(x)).length; const stops = items.length + ends; if (!stops) return null;
  const first = count(start, 1); const on = items.findIndex((r) => r.state === 'now'); const next = items.findIndex((r) => r.state !== 'done'); const done = items.filter((r) => r.state === 'done').length;
  const folds = items.map((r, i) => (some(r.more) ? kept(`${key} more ${i}`, false) : null)); const past = kept(`${key} done`, false); const rest = kept(`${key} rest`, false);
  const letters = Math.max(0, ...items.map((r) => heard([r.title, r.line]).length)); const loaded = items.some((r) => list(r.lines).length || r.receipt || r.tick);
  const beside = look === 'drawn' && !ends && !loaded && stops <= 6 && letters <= (stops === 4 ? 80 : 110);
  const box = h('ol.steps', { ear: about, start: first, 'data-size': size, class: [`as-${look}`, across && 'across', on >= 0 && 'as-lit', stops > 6 ? 'as-many' : stops > 4 && 'as-some', columns === 2 ? 'as-two' : columns == null && look !== 'short' && !beside && stops > 5 && 'as-two-wide'].filter(Boolean).join(' ') });

  const lines = (x) => list(x).map((l) => (l instanceof Node ? l : h('p', say(l))));
  const under = (...parts) => { const there = parts.flat(Infinity).filter(Boolean); return there.length > 0 && h('div.adds', there); };
  const words = (r, ...before) => h('div.text', (some(r.title) || some(before)) && h('b', before, typeof r.title === 'object' && r.title ? say(r.title) : say(String(r.title ?? ''))), some(r.line) && h('span', say(r.line)));
  const row = (r, i) => {
    const now = i === on; const byNumber = r.tick?.words === false; const fold = folds[i]; const flip = () => { fold.value = !fold.value; paint(); }; const chevron = () => sign('chevron', { size: 18 });
    const face = r.state === 'done' ? sign('check', { tone: 'good', ear: byNumber ? null : 'done' }) : r.sign ? sign(r.sign) : num(first + i);
    const ring = byNumber ? press('.ring', { go: () => r.tick.onturn?.(!r.tick.on), key: r.tick.key ?? `${key} tick ${i}`, role: 'checkbox', 'aria-checked': String(!!r.tick.on), ear: `Done: ${heard(r.title)}`, hint: r.tick.on ? 'Take it back' : 'Tick it off' }, face) : h('i.ring', face);
    const title = r.go ? [press('.lead', { go: r.go, key: `${key} go ${i}` }, say(r.title)), fold && [' ', press('.lead', { go: flip, key: `${key} more ${i}`, ear: `More about: ${heard(r.title)}`, 'aria-expanded': String(fold.value) }, chevron())]] : fold ? press('.lead', { go: flip, key: `${key} more ${i}`, 'aria-expanded': String(fold.value) }, say(r.title), ' ', chevron()) : r.title;
    const buttons = list(r.button).map(act); const { words: tells = null, ...tick } = r.tick ?? {}; const box2 = r.tick && !byNumber && toggle({ look: 'tick', key: `${key} tick ${i}`, ...tick, words: tells ?? 'Done' });
    const aside = (box2 || buttons.length > 0) && tells == null && buttons.every((b) => b.matches('.sign-button')); const press2 = (box2 || buttons.length > 0) && h('div.do', { class: aside ? 'beside' : '' }, box2, buttons);
    return h('li', { class: [r.state, r.unsure && 'unsure'].filter(Boolean).join(' '), 'aria-current': now ? 'step' : null },
      h('div.what', ring, words({ title, line: r.line }, now && [h('span.now-word', 'Now'), ' '], r.state === 'optional' && h('span.quiet', 'Optional: ')), aside && press2,
        under(fold?.value && lines(r.more), lines(r.lines), r.receipt && receipt({ key: `${key} receipt ${i}`, ...r.receipt }), some(r.note) && h('p.quiet', say(r.note)), !aside && press2)),
      r.draw && look !== 'short' && picture(r.draw));
  };
  const stop = (name, x) => { const r = plain(x) ? x : null; return h('li.stop', h('div.what', h('i.ring', sign(name, { tone: name === 'check' ? 'good' : null })), r ? words(r) : h('div.text', say(x)), r && under(lines(r.lines), list(r.button).length > 0 && h('div.do', list(r.button).map(act))))); };
  const folded = (state, name, text, k) => h('li.folded', h('div.what', h('i.ring', sign(name, { tone: name === 'check' ? 'good' : null })), press('.small-button', { go: () => { state.value = !state.value; paint(); }, key: `${key} ${k}`, 'aria-expanded': String(state.value) }, h('span', text), sign('chevron', { size: 18 }))));
  const paint = () => {
    const cut = (on >= 0 ? on + 1 : Math.max(0, next)) + (later == null ? Infinity : later); const waits = items.filter((r, i) => i >= cut && r.state !== 'done').length; const hide = done > 2 && !past.value;
    set(box, some(from) && stop('pin', from), done > 2 && folded(past, 'check', `${num(done)} done`, 'done'), items.map((r, i) => ((hide && r.state === 'done') || (waits > 0 && !rest.value && i >= cut && r.state !== 'done') ? null : row(r, i))),
      waits > 0 && folded(rest, 'dots', rest.value ? 'Show fewer' : plural(waits, 'more step'), 'rest'), some(end) && stop('check', end));
  };
  paint();
  return h('div.way-of', { class: [`as-${look}`, beside && 'as-beside'].filter(Boolean).join(' '), key, only, not }, box, some(warning) && h('p.warning.care', sign('warn'), h('span', say(warning))));
}

/**
 * What goes over the counter, line by line, the sums in one column: receipt({ rows: [{ what: '12 SCU Agricium', place: 'Admin office', line: 'room for all, 1 day old', each: 10000, sum: 120000, go, done, button: { words: 'Sold', go } }],
 *   total: 233184 or { words: 'Altogether', sum }, left: ['Nobody there buys CR-60.', { what: '400 SCU Agricium', why: 'Room for 200 SCU.' }] }). left: what stays with the player, and why.
 */
export function receipt({ rows: all, total = null, left = null, key = 'receipt', only, not } = {}) {
  const items = list(all).filter(plain); const stays = list(left); if (!items.length && total == null && !stays.length) return null;
  const sum = (x) => (typeof x === 'number' ? num(x) : x); const last = total == null ? null : plain(total) ? total : { sum: total };
  const row = (r, i) => h('li', { class: r.done ? 'done' : '' }, h('span.goods', h('b', r.go ? press('.lead', { go: r.go, key: `${key} go ${i}` }, said(r.what)) : said(r.what)), (some(r.place) || some(r.line)) && h('small', [r.place, r.line].filter((x) => some(x)).map((x, j) => [j > 0 && ', ', x]))),
    h('span.each', r.each != null && [h('span', { 'aria-hidden': 'true' }, 'x '), h('span.unseen', 'at '), sum(r.each)]), h('strong', !!r.done && sign('check', { size: 18, tone: 'good', ear: 'done' }), sum(r.sum)), h('span.do', list(r.button).map(act)));
  return h('div.receipt', { key, only, not }, (items.length > 0 || last) && h('ul', items.map(row), last && h('li.total', h('span.goods', last.words ?? 'Altogether', some(last.line) && h('small', last.line)), h('strong', sum(last.sum)), h('span.unit', last.unit ?? 'aUEC'))),
    stays.length > 0 && h('div.stays', h('p.quiet', 'What stays with you'), h('ul', stays.map((x) => h('li', plain(x) ? [some(x.what) && h('b', x.what), some(x.what) && some(x.why) && ': ', said(x.why)] : said(x))))));
}

// --- The path of the guide ---
const WAS = { done: ['check', 'good', 'done'], here: ['pin', null, 'you are here'], skipped: ['minus', 'ask', 'skipped'], known: ['check', 'ask', 'you know it'] };
/**
 * The path of the guide, for its parts: stages: [{ id, name, goal, done, of, state: 'done' | 'here' | 'next', go }], a piece for every step. look 'strip': upright on one line, only the present one with its name, the others say theirs on hover; 'flat': all in one row, the present one named under it; 'rows': every one with its name, its goal on hover, the one whose id is `open` on a tile and with its count in words (the ear hears it for all).
 * look 'steps': the steps of one part: [{ id, name, minutes, n: its number, state: 'done' | 'here' | 'skipped' | 'known' | 'next', go }].
 */
export function path({ stages, look = 'strip', open = null, about = null, key = 'path', only, not } = {}) {
  const all = list(stages).filter(plain); if (!all.length) return null; const at = all.find((p) => p.state === 'here'); const told = open == null ? at : all.find((p) => p.id === open);
  const how = (p) => `${num(Math.min(count(p.done), count(p.of)))} of ${num(count(p.of))}`; const what = (p) => some(p.name) ? heard(p.name) : 'Part';
  const pieces = (p) => { const of = Math.round(count(p.of)); if (!of) return null; const k = Math.min(1, 16 / of); return stones({ done: Math.floor(Math.min(count(p.done), of) * k), of: Math.round(of * k), small: true, key: null }); };
  const ring = (p, i, name = p.state === 'done' && 'check') => h('i.ring', name ? sign(name, { tone: WAS[p.state]?.[1] }) : i == null ? null : num(i));
  const one = {
    strip: (p, i) => [ring(p, i + 1), h('span.text', p === at && [h('b', p.name), h('small.quiet', 'you are here')], pieces(p))],
    flat: (p, i) => ring(p, i + 1),
    rows: (p, i) => [ring(p, i + 1), h('span.text', h('b', p.name), pieces(p)), p === told && h('span.end', how(p))],
    steps: (p) => [ring(p, p.n, WAS[p.state]?.[0]), h('span.text', h('b', p.name)), h('span.end', WAS[p.state] && h('span', { class: p.state === 'here' ? 'soft' : '' }, WAS[p.state][2]), some(long(p.minutes)) && h('span.time-of', long(p.minutes)))],
  }[look] ?? (() => null);
  const ear = (p) => (look === 'steps' ? [what(p), WAS[p.state]?.[2], long(p.minutes)].filter(Boolean).join(', ') : `${what(p)}, ${how(p)}${p.state === 'here' ? ', you are here' : ''}`);
  const row = (p, i) => h('li', { class: [p.state ?? 'next', p.id != null && p.id === open ? 'open' : ''].join(' ').trim() }, press('.go', { go: p.go, key: `${key} ${p.id ?? i}`, role: p.go ? null : 'img', ear: ear(p), 'aria-current': p.state === 'here' ? 'step' : look === 'rows' && p.id != null && p.id === open ? 'true' : null, hint: heard((look === 'rows' ? [p.goal] : look === 'flat' || (look === 'strip' && p !== at) ? [p.name, p.goal] : []).filter((x) => some(x)).join(': ')) || null }, one(p, i)), look === 'flat' && i < all.length - 1 && h('i.way-on'));
  return walk(h('div.path', { class: `as-${look}`, key, only, not }, h('ol', { ear: about ?? (look === 'steps' ? 'The steps of this part' : 'The parts of the path') }, all.map(row)), look === 'flat' && at && h('p', h('b', at.name), ' ', h('span.quiet', `you are here, ${how(at)}`))), { items: ':is(a, button).go', across: look === 'flat', picked: look === 'rows' && all.some((p) => p.id != null && p.id === open) ? '.open > .go' : '.here > .go' });
}

/** What fits into the time one has: items: [{ title, minutes, why, go }] one after the other, as stairs on a line of time; minutes: the whole. most: so many, then "Show 5 more". */
export function plan({ minutes: whole, items, most = 8, about = 'Plan', key = 'plan', only, not } = {}) {
  const all = list(items).filter(plain); if (!all.length) return null; const total = count(whole) || all.reduce((sum, x) => sum + count(x.minutes), 0) || 60; const pct = (m) => `${Math.min(100, m / total * 100).toFixed(2)}%`;
  const shown = kept(`${key} shown`, false); const box = h('ol', { ear: about }); const by = [5, 10, 15, 30, 60, 120, 240].find((m) => total / m <= 4) ?? Math.ceil(total / 4); const ticks = Array.from({ length: Math.floor(total / by) + 1 }, (_, i) => i * by);
  const first = all.findIndex((x) => x.go); let at = 0; const from = all.map((x) => { const was = at; at += count(x.minutes); return was; });
  const row = (x, i) => { const takes = count(x.minutes); return h('li', { class: i ? '' : 'next' }, press('.go', { go: x.go, key: `${key} ${i}`, ear: [heard(x.title), takes ? long(takes) : 'time not known', from[i] ? `starts in ${long(from[i])}` : 'starts now', heard(x.why)].filter(Boolean).join(', '), role: x.go ? null : 'img', tabindex: x.go && i !== first ? '-1' : null },
    h('span.text', h('b', x.title), some(x.why) && h('small.quiet', x.why)), h('span.end', takes ? long(takes) : 'not known'), h('span.lane', takes > 0 && from[i] < total && h('i.bar', { style: { left: pct(from[i]), width: pct(Math.min(takes, total - from[i])) } })))); };
  const paint = () => { const rest = all.length - most; set(box, all.slice(0, shown.value ? undefined : most).map(row)); foot.replaceChildren(); if (rest > 0) foot.append(button({ kind: 'small', words: shown.value ? 'Show fewer' : `Show ${num(rest)} more`, key: `${key} more`, go: () => { shown.value = !shown.value; paint(); foot.querySelector('button')?.focus({ preventScroll: true }); } })); };
  const foot = h('div.foot-of'); paint(); walk(box, { items: ':is(a, button).go' });
  return h('div.plan-of', { key, only, not }, h('div.hours', { 'aria-hidden': 'true' }, h('div', ticks.map((m, i) => h('span', { style: { left: pct(m) }, class: m && m / total > 0.94 ? 'last' : '' }, m ? (by >= 60 ? `${num(m / 60)} h` : `${num(m)}${i === ticks.length - 1 ? ' min' : ''}`) : 'now')))), h('div.stairs', { style: { '--by': pct(by) } }, box), all.length > most && foot);
}

// --- The game drawn: the corners of its screen, the panel over it ---
const CORNERS = [['top left', 'map'], ['top right', 'contract'], ['bottom left', 'food and health'], ['bottom right', 'ammunition']];
/** What the game itself shows in a corner, in a few lines: 40 x 40. */
const HUD = {
  'top left': () => [s('circle', { cx: 20, cy: 20, r: 17 }), s('circle.fine', { cx: 20, cy: 20, r: 9 }), s('path.full', { d: 'M20 14.5l4 9-4-2-4 2z' }), s('circle.full', { cx: 28, cy: 12, r: 1.5 })],
  'top right': () => [s('path', { d: 'M33 4l4 4-4 4-4-4z' }), s('path', { d: 'M3 8h21' }), s('path.fine', { d: 'M12 17h25M18 25h19M9 33h28' })],
  'bottom left': () => [s('path', { d: 'M9 5v9M4.5 9.5h9' }), s('path', { d: 'M9 17c2.7 3.3 4.3 5.5 4.3 7.7a4.3 4.3 0 0 1-8.6 0c0-2.2 1.6-4.4 4.3-7.7Z' }), s('path.fine', { d: 'M18 9.5h19M18 24.5h19M3 35.5h34' }), s('path.thick', { d: 'M18 9.5h14M18 24.5h9M3 35.5h23' })],
  'bottom right': () => [[4, 9.5, 15, 20.5, 26, 31.5].map((x, i) => s(i < 4 ? 'path.full' : 'path.fine', { d: `M${x} 17v-7l2-3 2 3v7z` })), s('path.fine', { d: 'M4 24h33' }), s('path.thick', { d: 'M4 24h20' }), s('path.fine', { d: 'M16 32h21' })],
};
/** A drawn screen of the game with its four corners to choose from: corners({ value: 'bottom left', taken: { 'top left': 'The step stands there' }, onpick }). The arrow keys go from corner to corner and choose. */
export function corners({ value = null, taken = {}, onpick, about = 'Which corner', key = 'corner', only, not } = {}) {
  const why = (at) => (taken?.[at] ? (typeof taken[at] === 'string' ? taken[at] : 'taken') : null); const first = CORNERS.find(([at]) => at === value)?.[0] ?? CORNERS.find(([at]) => !why(at))?.[0] ?? 'top left';
  const one = ([at, shows]) => press('.corner', { go: () => onpick?.(at), off: why(at), key: `${key} ${at}`, role: 'radio', 'aria-checked': String(at === value), tabindex: at === first ? '0' : '-1', class: at.replace(' ', '-') }, s('svg.hud', { viewBox: '0 0 40 40', width: 40, height: 40, 'aria-hidden': 'true' }, HUD[at]()),
    h('span', h('b', upper(at), at === value && sign('check', { size: 18 })), h('small', why(at) ?? shows)));
  const all = CORNERS.map(one);
  const move = (e) => { const i = all.indexOf(document.activeElement); const to = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - 2, ArrowDown: i + 2, Home: 0, End: 3 }[e.key]; if (i < 0 || to == null || e.altKey || e.ctrlKey) return; e.preventDefault(); if (!all[to] || to === i) return; for (const x of all) x.tabIndex = x === all[to] ? 0 : -1; all[to].focus(); if (!why(CORNERS[to][0])) all[to].click(); };
  return h('div.corners', { role: 'radiogroup', ear: about, key, only, not, onkeydown: move }, h('div.sight-of', { 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 60 60', width: 60, height: 60 }, s('circle', { cx: 30, cy: 30, r: 11 }), s('path', { d: 'M30 8v9M30 43v9M8 30h9M43 30h9' }), s('circle.full', { cx: 30, cy: 30, r: 1.5 }))), all);
}

/**
 * The panel over the game as it really looks, drawn into the page: hoverPanel({ card, letters: 1.25 }). card: what the panel gets for a thing (worthOf() of the service), look: 'price', 'slim', 'drawing', hint: the key it names, full: everything it knows. It cannot be pressed.
 * scene: 'cockpit' lays it into the middle of a dark picture that fills the side of a card, as large as over the game, smaller only where there is no room. least: in a low place no smaller than that, then it begins under the upper edge and runs out below.
 */
export function hoverPanel({ card, look = 'price', letters = 1, hint = null, full = false, scene = null, high = null, least = 0, ear = 'The panel over the game', key = 'hover panel', only, not } = {}) {
  if (!card) return null;
  const box = h('div.hover-panel', { key, only: scene ? null : only, not: scene ? null : not, role: 'img', ear }); const wall = box.attachShadow({ mode: 'open' }); const root = h('main', { id: 'card', 'aria-hidden': 'true', style: { zoom: letters } }); // one picture with one name: its headings are none of the page
  const sheet = h('link', { rel: 'stylesheet', href: new URL(`../looks/${look}.css`, import.meta.url).href, onload: async () => { const { LOOKS } = await import('../looks/index.mjs'); LOOKS[look].draw(root, card, { hint, full, still: true }); } });
  wall.append(sheet, root); if (!scene) return box; // a wall of its own, because its css uses the same names as ours
  const view = h('div.over-game.fills', { only, not, style: high ? { height: `${high}px` } : null }, h('img', { src: photo(scene), alt: '' }), h('div.held', box));
  let was = 1; const fit = () => { const [w, tall] = [box.offsetWidth, box.offsetHeight]; const now = w && tall ? Math.min(1, (view.clientWidth - 40) / w, Math.max(least, (view.clientHeight - 40) / tall)) : was; view.classList.toggle('cut', tall * now > view.clientHeight - 38); if (Math.abs(now - was) > 0.004) { was = now; box.style.setProperty('zoom', now.toFixed(3)); } };
  const eye = new ResizeObserver(() => requestAnimationFrame(fit)); eye.observe(view); eye.observe(box); // in the next frame: its own new size is no news
  return view;
}

// --- The signs of a place ---
/**
 * The thirteen services, always in the same order. have: ids that are there; out: ids that are left away; go: { refinery: address or function } what a sign that is there leads to.
 * look 'here': all of them, six in a row, those that are not there hollow with the nearest place: near: { refinery: offer }, or near: false when nobody was asked; 'filled': only what is there; 'pick': chosen: ids, onpick(ids), several mean all of them; flat: 'here' in one row where the card is wide enough, a long name of a place gives way to its time; 'signs': small signs without words for rows.
 */
export function services({ have = [], near = {}, go = {}, out = [], chosen = [], look = 'filled', flat = false, onpick = null, about = 'Services', key = 'services', only, not } = {}) {
  const there = new Set(list(have)); const picked = list(chosen); const all = SERVICES.filter(([id]) => !list(out).includes(id));
  if (look === 'signs') { const own = all.filter(([id]) => there.has(id)); return own.length ? h('span.services.as-signs', { key, only, not }, own.map(([id, name, words]) => h('span', { hint: words, class: picked.includes(id) ? 'chosen' : '' }, sign(name, { size: 18, ear: words })))) : null; }
  if (look === 'pick') return walk(h('div.services.as-pick', { role: 'group', ear: about, key, only, not }, all.map(([id, name, words]) => press('.chip', { go: () => onpick?.(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]), key: `${key} ${id}`, role: 'checkbox', 'aria-checked': String(picked.includes(id)) }, sign(name, { size: 18 }), h('span', words), picked.includes(id) && sign('check', { size: 14, class: 'picked' })))), { items: '.chip', across: true });
  const shown = all.filter(([id]) => look !== 'filled' || there.has(id)); if (!shown.length) return null;
  return h('ul.services', { class: `as-${look}${flat && look === 'here' ? ' as-flat' : ''}`, ear: about, key, only, not }, shown.map(([id, drawn, words]) => {
    const is = there.has(id); const o = near ? near[id] : null; let name = o && (o.short ?? o.place ?? o.name ?? null); let how = o && way(o, 'row'); if (!how && /, ./.test(name ?? '')) [, name, how] = /^(.*), (.+)$/.exec(name); /* "Riker Memorial Spaceport, same planet": what stands behind the name is how far it is */ const far = [name, how].filter(Boolean).join(', '); const long = !!(flat && how && name?.length > 8); const line = is || near === false ? null : far ? [name && h('span', { class: [name.length < 16 ? 'whole-word' : '', long ? 'long' : ''].join(' ').trim() || null }, name, how && ','), name && how && ' ', how && h('span.whole-word', how)] : 'not known'; const to = is ? go?.[id] : o?.go;
    return h('li', { class: is ? 'there' : 'not' }, press('.go', { go: to || null, key: `${key} ${id}`, role: to ? null : 'img', hint: !is && long ? `${words}: ${far}` : null, ear: is ? words : `${words}: not here${line ? `, ${far ? `nearest ${far}` : 'nearest not known'}` : ''}` }, h('i.seat', sign(drawn, { size: 24 })), h('span', h('b', words), line && h('small', line)))); }));
}

// --- Texts to read ---
const POINT = /^( *)(?:-|(\d+)\.) (.+)$/;
/** The lines of a wiki text as elements: "- " is a point of a list, "3. " one with its own number, because a list can begin in the piece before, two spaces in front for each step further in. Short lines stay together, long ones get air. */
function written(text) {
  const out = []; const open = []; // the lists the last line stands in, the outermost first
  for (const line of String(text).split('\n')) {
    const [, { length: deep } = '', n, words] = POINT.exec(line) ?? []; const kind = n ? 'ol' : 'ul';
    if (!words) { if (line.trim()) out.push(h('p', { class: line.length > 90 ? '' : line.length > 45 || /[.,;]$/.test(line) ? 'short' : 'short as-title' }, said(line))); open.length = 0; continue; }
    while (open.length && (open.at(-1).deep > deep || (open.at(-1).deep === deep && open.at(-1).el.localName !== kind))) open.pop();
    if (open.at(-1)?.deep !== deep) { const el = h(kind); const up = open.at(-1)?.el.lastElementChild; if (up) up.append(el); else out.push(el); open.push({ deep, el }); }
    open.at(-1).el.append(h('li', { value: n && Number(n) }, said(words)));
  }
  return out;
}
/** What has a use of its own for the arrow keys. */
const OWN_ARROWS = 'input, textarea, select, [contenteditable], [role="menu"], [role="listbox"], [role="tablist"], [role="radiogroup"], [role="dialog"], dialog, [popover], nav';
/**
 * A long text in pieces of at most 77 words. chapters: [{ id, name, parts: [{ id, name }] }], at: the id of the part, text: its lines as the wiki has them ("- " and "3. " make lists), elements, or { title, text } for a part with a title of its own; null while it is on its way; all: true shows everything at once.
 * onpart(id) turns to a part, onall() shows everything or one part again. title: null takes the name of the part, false none. credit: words or elements, badge: 'unfinished' or 'old', saved: a line when it is the saved copy, wrong: why it could not be loaded, again: one more try.
 * show 'both', or 'contents' for the left column and 'text' for a card at the right. In a narrow window the contents are a choice field. turns: false leaves out Back, Next and "Show it all" under the text, where the page has a button of its own for them; the arrow keys go on turning.
 */
export function reader({ chapters, at = null, title = null, text = null, all = false, show = 'both', onpart, onall = null, credit = null, badge = null, saved = null, wrong = null, again = null, turns = true, key = 'reader', only, not } = {}) {
  const book = list(chapters).filter(plain).map((c, i) => ({ id: c.id ?? i, name: c.name, parts: list(c.parts).filter(plain) })).filter((c) => c.parts.length); const parts = book.flatMap((c) => c.parts); const i = parts.findIndex((p) => p.id === at); const mine = book.find((c) => c.parts.some((p) => p.id === at)) ?? null;
  const turn = (p) => (p ? () => onpart?.(p.id) : null); const whole = kept(`${key} whole`, false); const open = kept(`${key} chapter`, null);
  const contents = () => {
    const nav = h('nav', { ear: 'Contents', not: 'narrow' });
    const chapter = (c) => { const here = c === mine; const shown = whole.value || book.length === 1 || (open.value ?? mine?.id ?? book[0]?.id) === c.id; const row = (p) => h('li', press('.go', { go: turn(p), key: `${key} ${p.id}`, 'aria-current': !all && p.id === at ? 'page' : null }, p.name));
      return h('section', { class: here ? 'here' : '' }, book.length > 1 && some(c.name) && press('.head', { go: () => { open.value = shown && !whole.value ? '' : c.id; whole.value = false; paint(); }, key: `${key} chapter ${c.id}`, 'aria-expanded': String(shown) }, sign('right', { size: 18 }), h('span', c.name), h('span.end', here && !all ? `${num(c.parts.findIndex((p) => p.id === at) + 1)} of ${num(c.parts.length)}` : num(c.parts.length))), shown && walk(h('ul', c.parts.map(row)), { items: '.go', picked: '[aria-current]' })); };
    const paint = () => { set(nav, book.map(chapter), book.length > 1 && press('.link', { go: () => { whole.value = !whole.value; paint(); }, key: `${key} all parts` }, sign('list', { size: 18 }), h('span', whole.value ? 'Only this chapter' : `All ${num(parts.length)} parts`))); };
    paint(); return [nav, parts.length > 0 && h('div.choose', { only: 'narrow' }, pick({ look: 'menu', about: 'Contents', rows: parts.map((p) => ({ value: p.id, words: p.name })), value: at, onpick: (id) => onpart?.(id), key: `${key} choice` }), i >= 0 && h('span.quiet', `${num(i + 1)} of ${num(parts.length)}`))];
  };
  const name = title === false ? null : title ?? (all ? null : parts[i]?.name); const [back, next] = all ? [] : [parts[i - 1], parts[i + 1]];
  const words = (t) => (t instanceof Node ? t : plain(t) ? h('section', some(t.title) && h(some(name) ? 'h3.t18' : 'h2.t18', t.title), list(t.text).map(words)) : written(t));
  const article = () => h('article', (some(name) || some(badge)) && h('header', some(name) && h('h2.t22', name), some(badge) && h('span.tag', badge)), some(saved) && h('p.quiet', saved),
    wrong ? h('div.gone-text', { role: 'status' }, h('p', wrong), again && button({ words: 'Try again', sign: 'again', go: again, key: `${key} again` })) : text == null ? h('div.coming', { role: 'status', ear: 'The text is on its way' }, [1, 0.94, 0.98, 0.6].map((w) => h('i', { style: { width: `${w * 100}%` } }))) : h('div.text', { key: `${key} text`, tabindex: '-1' }, list(text).map(words)),
    turns && (back || next || onall) && h('footer', back && button({ words: 'Back', sign: 'left', go: turn(back), hint: heard(back.name), key: `${key} back` }), next && button({ words: `Next: ${heard(next.name)}`, sign: 'right', go: turn(next), key: `${key} next` }), onall && press('.link', { go: onall, key: `${key} all` }, sign('list', { size: 18 }), h('span', all ? 'One part at a time' : 'Show it all'))), some(credit) && h('p.credit', credit));
  const box = h('section.reader', { class: `as-${show}`, key, only, not, ear: show === 'contents' ? 'Contents' : heard(name) || 'Text' }, show !== 'text' && contents(), show !== 'contents' && article());
  if (show !== 'contents') { // wherever the focus is: after opening a page it stands on the large line. It listens as long as this text is the one on the page
    const keys = (e) => { if (!box.isConnected) return document.removeEventListener('keydown', keys); const to = { ArrowLeft: back, ArrowRight: next }[e.key];
      if (!to || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest?.(OWN_ARROWS)) return undefined; e.preventDefault(); return onpart?.(to.id); };
    document.addEventListener('keydown', keys);
  }
  return box;
}

// --- Can I? ---
const LEVELS = { // the words of the game for its seven levels, short enough for a line of a card
  Fighting: ['none', 'none expected', 'easy', 'normal', 'hard', 'for a group', 'a large battle'], Focus: ['none', 'hardly any', 'routine', 'a few moments', 'a lot at once', 'very hard alone', 'too much alone'],
  Danger: ['safe', 'hardly any', 'little', 'damage, lost cargo', 'you might die', 'expect to die', 'deadly alone'], 'Know-how': ['first hour', 'the basics', 'fly and dock', 'some practice', 'for experts', 'best tactics', 'inside out'],
};
/**
 * The left side of the card that says how hard a job is: card({ ...canDo({ says: 'Yes, with friends', line: 'The pay is split.', levels: [{ name: 'Fighting', level: 6, words: 'for a group', long }], get: { draw: 'blueprint', words: '1 in 5 gives a blueprint' }, link }), side: steps(…), sideTitle: 'How it goes', size: 'fill' }).
 * levels are of seven: { name: 'Fighting' | 'Focus' | 'Danger' | 'Know-how', level }, words only when they shall be others than those of the level. Without levels "The game has not rated this job."
 */
export const canDo = ({ title = 'Can you do it?', says = null, line = null, levels = [], get = null, link: to = null } = {}) => { const rated = list(levels).filter((l) => plain(l) && count(l.level) >= 1); return { title, says, line, link: to, parts: [
  rated.length ? gauges(rated.map((l) => { const level = Math.min(7, Math.round(count(l.level))); return { name: l.name, have: level, pieces: 7, of: 7, words: l.words ?? LEVELS[l.name]?.[level - 1] ?? `${level} of 7`, long: l.long }; })) : h('p.quiet', 'The game has not rated this job.'),
  get && press('.prize', { go: get.go, key: 'prize' }, get.draw && h('span.sketch', { 'aria-hidden': 'true', not: 'wide' }, get.draw instanceof Node ? get.draw : doing(get.draw)), h('b', get.words), some(get.line) && h('span.quiet', get.line))].filter(Boolean) }; };

const STATES = { yes: ['check', 'good'], done: ['check', 'good'], likely: ['half', 'ask'], step: ['step', 'care'], ask: ['question', 'ask'], no: ['close', 'bad'], gone: ['forbidden', 'bad'] };
const stands = (state) => (Object.hasOwn(STATES, state ?? '') ? STATES[state] : ['info', 'ask']);
/** Can I take this job, can I buy it, does it fit: verdict({ state: 'yes' | 'likely' | 'step' | 'ask' | 'no' | 'done' | 'gone', words, lines, rows: what is missing, as conditions() takes them, most, buttons: [{ words, go }] }). The sign carries the color, the words say it. */
export function verdict({ state = null, words, lines = [], rows: missing = null, most = Infinity, buttons = [], key = 'verdict', only, not } = {}) {
  const [name, tone] = stands(state); if (!some(words) && !list(lines).length && !list(missing).length) return null;
  return h('section.verdict', { class: [tone, list(missing).length ? 'as-list' : ''].join(' ').trim(), key, only, not }, sign(name, { size: 24 }), h('div', some(words) && h('b', said(words)), list(lines).map((l) => (l instanceof HTMLElement && ['p', 'ul', 'div'].includes(l.localName) ? l : h('p', said(l)))), conditions(missing, { most, key: `${key} rows` }), list(buttons).length > 0 && h('div.do', list(buttons).map(act))));
}
/**
 * What a job or a trade asks for, one line each: conditions([{ state: 'yes' | 'likely' | 'step' | 'ask' | 'no', words: 'CrimeStat of 2 or lower', mine: 'Yours is 0', go, button, tick: { words: 'I have done it', on, onturn } }]). most: so many, then "Show all 13". A line of more than 150 letters is cut at a word, "Show all" opens it.
 */
export function conditions(all, { most = Infinity, about = 'What it asks for', key = 'conditions', only, not } = {}) {
  const rows = list(all).map((c) => (plain(c) ? c : { words: c })); if (!rows.length) return null; const shown = kept(`${key} all`, false); const whole = rows.map((c, i) => (shorter(c.words, 140) ? kept(`${key} whole ${i}`, false) : null)); const box = h('ul.conditions', { key, only, not, ear: about });
  const row = (c, i) => { const [name, tone] = stands(c.state); const cut = whole[i] && !whole[i].value ? shorter(c.words, 140) : null; const words = said(cut ?? c.words);
    return h('li', { class: tone }, sign(name), h('span.text', c.go ? press('.lead', { go: c.go, key: `${key} go ${i}` }, words) : words, cut && [' ', press('.link.in-line', { go: () => { whole[i].value = true; paint(); }, key: `${key} whole ${i}` }, 'Show all')], some(c.mine) && [' ', h('small.quiet', said(c.mine))]), (c.tick || c.button) && h('span.do', c.tick && toggle({ look: 'tick', words: 'I have it', key: `${key} tick ${i}`, ...c.tick }), list(c.button).map(act))); };
  const paint = () => set(box, rows.slice(0, shown.value ? undefined : most).map(row), !shown.value && rows.length > most && h('li.more-of', press('.small-button', { go: () => { shown.value = true; paint(); }, key: `${key} all` }, `Show all ${num(rows.length)}`)));
  paint(); return box;
}
