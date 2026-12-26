// How a page becomes what one sees: puts its parts into the regions of the grid, draws it again without losing anything, says what stands there while it is on its way. Owner: builder "frame".
import { add, doors, form, guarded, h, heard, keeping, kept, within } from '../parts/base.mjs';
import { ASK, few } from '../parts/say.mjs';
import { back as wayBack, buttons, link, main, tabs } from '../parts/press.mjs';
import { answer, empty, info, note } from '../parts/words.mjs';

const list = (x) => (x == null || x === false ? [] : [x].flat(Infinity));
/** The regions a page may give. Each is a list of functions that draw one part, so that one that breaks leaves the others standing. */
export const REGIONS = ['head', 'left', 'third', 'right', 'cards', 'foot'];

/**
 * Puts the parts of a page into its grid.
 * given: { scene, head, left, third, right, cards, foot, fill, low, sticky, steady, docked, whole, lists, first, about, counts, thing, up, cursor, typing }: fill lets the cards take the whole rest of the height; low sets the right column lower, as far as there is room, so that the scene is seen over it (not in one column); sticky keeps the left column in sight while the right one scrolls; steady gives a short head the height of a long one, so that the main button under it stands at the same place whatever the head says; docked: in one column the left region is a bar at the lower edge of the window that stays while the page scrolls; whole: the player unfolded this page, so nothing of it is folded away for having too many words; lists: { open, back: { words, go, previous, next } } says that the left side is a list and the right side what is open in it; first: 'right' when the large line of the page stands at the right: the keyboard and a screen reader come there before they come to the left; about: the options of info() for the sign i at the end of the tabs; counts: { can: 175, all: 699 } stand behind the words of the tabs with these addresses; thing: { id, kind, name } what the page is about, for "Looked at last" in the search; up: ['Vulture', ['ships', { id }]] where the way back over the page leads, when it is not always the same (else doors.mjs knows it); cursor: the key of the field that has the focus when the page is opened, in place of the large line; typing: 'search' when a letter typed outside of any field goes into the search at the top, as on a page that asks for a name.
 * hung: what the frame knows from doors.mjs: { tabs, lit, up }, and counts: what stands behind the tabs when the page itself does not say it. again() is behind "Try again".
 */
export function lay(given, { tabs: row = null, lit = null, up = null, counts = given.counts, again = null } = {}) {
  const cls = { cards: given.fill ? 'fills' : '', head: given.steady ? 'steady' : '' };
  const region = (name) => { const kids = list(given[name]).map((x) => (typeof x === 'function' ? guarded(x, again) : x)).flat(Infinity).filter(Boolean); return kids.length ? h(`div.r-${name}`, { class: cls[name] ?? '' }, kids) : null; };
  const [head, left, third, right, cards, foot] = REGIONS.map(region); const { lists } = given; const narrow = form() === 'narrow';
  const way = lists?.open && narrow ? wayBack(lists.back) : row ? tabs({ kind: 'page', about: 'Pages', open: lit, key: 'page', rows: row.map(([words, go]) => ({ id: words, words, go, count: counts?.[go[1].tab] })), end: given.about && info(given.about) }) : up ? wayBack(given.up ? { words: given.up[0], go: given.up[1] } : { words: up.words, go: up.go ?? doors.back }) : null;
  if (lists?.open && narrow) (right ?? cards)?.querySelector('h1, h2')?.setAttribute('aria-level', '1'); // the list is not there now, so this is the heading of the page
  const eye = third && form() === 'wide'; // three columns: Tab and a screen reader go as the eye does, the middle one before the one at the right
  const turned = given.first === 'right' && !narrow && !eye && (left || third) && (right || cards);
  const page = h('main.page', { id: 'page', 'data-open': lists?.open }, way, head, (left || third || right || cards) && h('div.columns', { class: [third ? 'three' : '', given.sticky ? 'sticky' : '', given.low ? 'low' : '', given.docked ? 'docked' : '', lists ? `lists ${lists.open ? 'opened' : 'closed'}` : '', turned ? 'turned' : ''].join(' ') }, eye ? [left && h('div.r-one', left), h('div.r-two', right, third, cards)] : turned ? [h('div.r-two', right, cards), h('div.r-one', left, third)] : [(left || third) && h('div.r-one', left, third), (right || cards) && h('div.r-two', right, cards)]), foot);
  for (const x of page.querySelectorAll('h1, .columns.opened .r-right h2')) if (!x.hasAttribute('tabindex')) x.setAttribute('tabindex', '-1'); // whoever drew the large line, the keyboard can stand on it
  return page;
}

/** What stands there while a page is on its way, could not be drawn, or has nothing to draw. The page itself never writes these. */
export const STATES = {
  wait: () => ({ scene: 'space', left: [() => answer({ at: 'column', words: 'One moment', live: true })] }),
  broken: (err, again) => ({ scene: 'space', left: [() => empty({ at: 'column', words: 'This page could not be drawn', line: 'Try again. If it happens a second time, close the helper and start it again.', more: [] }), () => main({ words: 'Try again', sign: 'undo', go: again }), () => note({ sign: 'info', words: 'What went wrong:', line: err.message })] }),
  loading: (what, one = false) => ({ scene: 'space', left: [() => empty({ at: 'column', words: `The ${what} ${one ? 'is on its' : 'are on their'} way`, line: `${one ? 'It comes in by itself' : 'They come in by themselves'}, this page fills in then.` })] }),
  /** The window itself could not start: nothing around it stands there yet. */
  failed: (err, again) => ({ left: [() => empty({ at: 'column', words: 'The helper could not start', line: 'Try again. If it happens a second time, close the helper and start it again.', more: [] }), () => main({ words: 'Try again', sign: 'undo', go: again }), () => note({ sign: 'info', words: 'What went wrong:', line: err.message })] }),
  never: (what, again, guide, why = null) => ({ scene: 'space', left: [() => empty({ at: 'column', words: `The ${what} could not be loaded`, line: `${why ? `${why} ` : ''}Check that this PC is online, then try again. Prices, ships, blueprints and jobs come from the web once and are saved here after that.`, more: [] }), () => main({ words: 'Try again', sign: 'undo', go: again }), () => buttons([{ words: 'Guide me works without it', sign: 'helmet', go: guide }])] }),
};

const called = (page, view, data) => { try { return heard(typeof page.title === 'function' ? page.title(data, view) : page.title); } catch (err) { console.error(err); return ''; } }; // a title that breaks leaves the page standing
/**
 * One drawing of a page. page: its module, view: see viewOf(), data: what its load() gave, memory: the Map of this stop, hung: what doors.mjs says.
 * Gives { el, scene, counts, long, title, thing, cursor, typing, name }: name is what the way back of the next page calls this one. Everything kept() is asked for while it draws belongs to the stop.
 */
export function drawn(page, view, data, { memory, hung = {}, again }) {
  return within(memory, () => { const given = page.draw(view, data); const el = lay(given, { ...hung, counts: given.counts ?? hung.counts, again }); el.whole = given.whole ? { value: true } : kept('the whole page', false); if (page.every && el.outerHTML) first.set(el, { text: flat(el.outerHTML), later: later(el) }); return { el, scene: given.scene ?? null, counts: given.counts ?? null, long: !!given.lists, thing: given.thing ?? null, cursor: given.cursor ?? null, typing: given.typing ?? null, name: given.thing?.name ?? hung.lit ?? null, title: called(page, view, data) }; });
}
/**
 * Takes the place of the old drawing: focus, caret, half typed words and scroll stay. fresh: the player came here just now, so it starts at the top (or where they had left it) with the focus on the large line, or in the field whose key is `cursor`.
 * stood: what the keyboard stood on when they left it (standing() of the parts): on the way back it goes there again, as long as that is still there.
 * picked: the player has just asked this page for something else. When its large line says something new now and stands out of sight above, it comes into sight; news alone never move the page.
 * Another row of a list was opened: what it opens is in sight. In one column it covers the list, starts at its top, and when it is shut the list stands where it was with the focus on that row.
 */
export function change(box, el, { fresh = false, scroll = 0, cursor = null, stood = null, picked = false } = {}) {
  const was = box.querySelector(':scope > main'); const [before, open] = [was?.dataset.open, el.dataset.open]; const other = !fresh && !!was && before !== open; const covers = other && form() === 'narrow' && (before == null || open == null);
  const back = fresh || covers || !was ? null : keeping(was); /* the search and the line Me stand in the same box and keep the keyboard by themselves */ const top = fresh ? scroll : box.scrollTop; const field = fresh && cursor ? [...el.querySelectorAll('[data-key]')].find((x) => x.dataset.key === cursor) : null; const large = () => field ?? el.querySelector('.columns.opened .r-right :is(h1, h2)') ?? el.querySelector('h1') ?? el;
  const held = back && document.activeElement; const next = held && !held.querySelector('a, button') && held.matches('h1[tabindex="-1"], h2[tabindex="-1"]') ? [...el.querySelectorAll(held.localName)].find((x) => x.className === held.className && x.textContent === held.textContent && x.hasAttribute('tabindex')) : null;
  const stands = !!next?.parentNode.moveBefore; if (stands) { was.before(el); next.parentNode.moveBefore(held, next); next.remove(); was.remove(); } else if (was) was.replaceWith(el); else add(box, el); // the large line that says the same moves over with the keyboard on it: put there once more it would be read aloud again
  fit(el); fits(box, el);
  el.dataset.list = covers && open != null ? top : was?.dataset.list ?? 0; room(box, el, fresh ? '' : was?.querySelector(':scope > .columns.low')?.style.getPropertyValue('--low')); box.scrollTop = covers ? (open == null ? el.dataset.list : 0) : top;
  if (fresh && top) requestAnimationFrame(() => requestAnimationFrame(() => { if (el.isConnected && Math.abs(box.scrollTop - top) < 24) box.scrollTop = top; })); // the large line has found its size only now, and the browser has moved the page along with it
  if (other && !covers) { const hid = (el.querySelector('.columns.lists > .r-two')?.getBoundingClientRect().top ?? 1e4) - box.getBoundingClientRect().top - HIGH; if (hid < 0) box.scrollTop += hid; }
  const [line, old] = [el, was].map((x) => x?.querySelector('h1')); if (picked && !fresh && !covers && line && old && line.textContent !== old.textContent) { const hid = line.getBoundingClientRect().top - box.getBoundingClientRect().top - HIGH; if (hid < 0) box.scrollTop += hid; }
  const there = fresh && stood?.find(el); if (stands) { /* the keyboard never left it */ } else if (back) back(el); else if (there) there.focus({ preventScroll: true, focusVisible: stood.keys }); else ((covers && open == null && el.querySelector(`.list [data-key$=" ${CSS.escape(before)}"]`)) || large()).focus({ preventScroll: true, focusVisible: false });
  return el;
}

const flat = (text) => text.replace(/(\s(?:id|for|aria-[a-z]+|popovertarget)="[^"\d]*)\d+(?=")/g, '$1'); // every drawing counts its ids on
const later = (el) => [...el.querySelectorAll('*')].filter((x) => x.drawn);
const first = new WeakMap(); // what a page said when it was drawn: since then one may have opened something on it
/** Would the new drawing of a page show just what the one on show does? What is drawn for the room it has (sized() of the parts) is drawn for the room of the old one. */
export function alike(was, el) { const [a, b] = [first.get(was), first.get(el)]; return !!a && a.text === b.text && a.later.every((x, i) => { const { at, html } = x.drawn; return !at || flat(html) === flat(b.later[i].drawn.draw(...at).outerHTML); }); }

/** So many words may stand in the window, those of the frame counted too: in two columns, in one. */
const MOST = { two: 250, one: 200 };
const LATER = '.list li:nth-child(n + 5), tbody tr:nth-child(n + 5), :is(.bars, .ranges, .ladder) li:nth-child(n + 7), .fold > .inside, .unseen, [hidden], .hint, .toasts, svg'; // what one runs through is not read: of a list only its first rows count, and nothing that was unfolded on purpose
const SIGNS = '.entry:not([aria-current]) > span'; // in one column the menu shows signs, and its words are only heard
const STAYS = '.answer, .main, .main + .buttons, .note, .way-of, .verdict, .load, .tabs, .empty, .broken'; const HOLDS = '.main, .way-of, [aria-pressed="true"]'; // never folded away: what the page says, its main button and those beside it, warnings, numbered steps, and what somebody has just pressed
const words = (root) => { let n = 0; const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const later = form() === 'narrow' ? `${LATER}, ${SIGNS}` : LATER; while (walk.nextNode()) { const el = walk.currentNode.parentElement; if (!el.closest(later) && el.checkVisibility()) n += walk.currentNode.data.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length; } return n; };
/** A page that says too much folds whole parts away, from its foot upwards, behind "Show the rest". What stands last in a region is what matters least. */
export function fit(el) {
  if (!el.whole || el.whole.value) return; let much = words(document.body) - MOST[form() === 'narrow' ? 'one' : 'two']; const gone = [];
  for (const name of ['foot', 'cards', 'third', 'left']) for (const part of [...el.querySelectorAll(`:scope .r-${name} > *`)].reverse()) { if (much + (gone.length && 3) <= 0) break; if (part.matches(STAYS) || part.querySelector(HOLDS) || (name === 'cards' && !part.previousElementSibling)) continue; much -= words(part); part.hidden = true; gone.unshift(part); }
  if (gone.length) { const more = link({ words: 'Show the rest', sign: 'chevron', key: 'the whole page', go: () => { el.whole.value = true; for (const part of gone) part.hidden = false; more.remove(); gone[0].querySelector('a, button')?.focus(); } }); gone[0].before(more); }
}

const HIGH = 72; // so far under the bar a column stops that stays in sight: below the search row
/** So high are the columns at least that a page without much in it ends at the lower edge of the window. With `low` the air over the right column is measured once and held: what one unfolds there grows downwards, and the line one has just pressed stays under the mouse. held: how much it was before the page was drawn anew. */
function room(box, el, held = '') {
  const columns = el.querySelector(':scope > .columns'); if (!columns) return;
  columns.style.setProperty('--room', `${Math.floor(box.clientHeight - (columns.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop) - parseFloat(getComputedStyle(el).paddingBottom))}px`);
  if (columns.classList.contains('low')) { columns.style.setProperty('--low', held); if (!held && columns.querySelector('.r-two')) columns.style.setProperty('--low', `0 0 ${getComputedStyle(columns.querySelector('.r-two'), '::before').height}`); }
}
const GIVES = 16;
/** A page that is a few pixels higher than the window would get a bar to scroll as high as the window for nothing: the air at its foot gives way first. Its height is only known when every line has found its size, so this looks again whenever the page grows. */
export function fits(box, el) {
  const look = () => { if (!el.isConnected) return eye.disconnect(); el.style.paddingBottom = ''; const over = Math.ceil(box.scrollHeight - box.clientHeight); if (over > 0 && over <= GIVES) el.style.paddingBottom = `${parseFloat(getComputedStyle(el).paddingBottom) - over}px`; };
  const eye = new ResizeObserver(look); for (const x of [box, ...el.children]) eye.observe(x); look();
}
/** Beside a longer column the shorter one stays in sight: on the way down until its lower end is seen, on the way up until its upper end is. Once for the box that scrolls. */
export function stays(box) {
  let last = 0; const at = new WeakMap();
  box.addEventListener('scroll', () => {
    const by = box.scrollTop - last; last = box.scrollTop;
    for (const el of box.querySelectorAll('.columns.lists > *, .columns.sticky > .r-one')) { const low = Math.min(HIGH, box.clientHeight - el.offsetHeight - 24); const top = Math.max(low, Math.min(HIGH, (at.get(el) ?? HIGH) - by)); at.set(el, top); el.style.setProperty('--at', `${top}px`); }
  }, { passive: true });
  new ResizeObserver(() => { const page = box.querySelector(':scope > main'); if (page) room(box, page); }).observe(box);
}

const sentence = (words) => `${words[0].toUpperCase()}${words.slice(1)}${/[.?!]$/.test(words) ? '' : '.'}`; // 'to know what fits' may be written as part of a sentence
/**
 * What a page is given as `view`. frame: the functions of the frame, me: what is known about the player.
 * view.need({ ship: 'to know what fits' }) gives the one question that is still open, in the order ship, money, place, CrimeStat, as a note for the page to put where it belongs, or null.
 */
export function viewOf({ screen, params, me, settings, guided, frame }) {
  return { screen, params, me, settings, guided, form: form(), ...frame,
    need(why) { const open = ['ship', 'money', 'place', 'crime'].filter((k) => why[k] && me[k] == null); const [first] = open; if (!first) return null; return note({ sign: 'question', key: `need ${first}`, words: ASK[first].words, line: [why[first] === true ? null : sentence(why[first]), open.length > 1 && `${few(open.length - 1, true)} more question${open.length > 2 ? 's' : ''} after that.`].filter(Boolean).join(' '), buttons: [{ words: ASK[first].button, go: () => frame.ask(first) }] }); },
  };
}
