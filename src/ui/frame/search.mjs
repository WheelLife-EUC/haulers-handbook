// The one search field of the window and what drops from it: one sure answer as a card, then at most eight finds in groups. Owner: builder "search".
import { address, doors, form, h, press, set, uid } from '../parts/base.mjs';
import { num, plural } from '../parts/say.mjs';
import { sign } from '../parts/signs.mjs';
import { note } from '../parts/words.mjs';
import { aloud, anywhere, batch, hit, lacking, lost, nothing, quoted, rest, sure, waits } from '../pages/shared-find.mjs';
import * as nav from './nav.mjs';

const WAIT = 110; // ms after the last letter the question goes out
const SLOW = 400; // and when no answer has come for so long the field says that it still looks
const MOST = 8; // finds at once, those of the open page counted
const EXAMPLES = [['7770', 'a number your scanner shows'], ['sell quantainium', 'where it pays most'], ['crime stat', 'what it is, and how to lose it']];
const WITHOUT = [['crime stat', 'what it is, and how to lose it'], ['lost my ship', 'how to get it back'], ['letter size', 'a setting, changed right here']]; // these have an answer before the lists are there
/** What a thing one has looked at is, where its page does not say it in `line`. */
const WHAT = { commodity: 'cargo', ship: 'ship', item: 'gear', part: 'ship part', place: 'place', job: 'job', blueprint: 'blueprint', goal: 'goal', trade: 'trade with Wikelo', company: 'company', rank: 'company', ore: 'ore', answer: 'help', word: 'word of the game', guide: 'guide' };
/** Pages that draw their own list for a word in their address, with what else has to stand there. On all others "Show all 12 here" unfolds the rows where they are. */
const TAKES = { jobs: {}, ships: { list: 'all' }, blueprints: {}, 'progress-wikelo': {}, 'places-list': {}, help: {}, 'help-list': {}, 'help-keys': {}, 'help-law': {} };

const list = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);
const same = (a, b) => JSON.stringify(address(a)) === JSON.stringify(address(b));
/** What is known about the player, the window and the lists: { home: his star system, fresh: he has told nothing yet, size: how large the letters are, late: which lists are not there, see lacking() }. */
async function learn() {
  if (!window.helper) return {};
  const [sources, boot, game, size] = await Promise.all(['sources', 'boot', 'game', 'letters'].map((name) => nav.call(name).catch(() => null)));
  return { home: game?.now?.place?.system ?? boot?.settings?.at?.system ?? null, fresh: !!boot && !boot.settings?.shipId && !game?.now?.ship, size, late: lacking(sources) };
}

/**
 * What stands under the field, drawn from values alone.
 * has: { typed, card, rows, total } as find() of the service gives them, own: the rows of the open page or null, none: what it says when nothing there has the name, whole: all of its rows are shown, lately: the last things looked at, more: all of those, failed: why nothing was found out, wrong: why a setting could not be changed, and home, fresh, size, late of learn().
 * tools: lead(address) opens something, type(text) puts an example into the field, call(name, …) asks the service, own() is behind "Show all 12 here", more() behind "Show 7 more", again() behind "Try again", everywhere() behind "Look everywhere", wrong(words) hears why a setting could not be changed.
 */
export function finds(has, { lead = doors.go, type = () => {}, call = () => {}, own: showOwn = () => {}, more: showMore = () => {}, again = () => {}, everywhere = () => {}, wrong = () => {} } = {}) {
  const option = (go, options, ...kids) => press('.hit', { go, id: uid('find'), role: 'option', 'aria-selected': 'false', tabindex: '-1', ...options }, kids);
  const row = (r) => hit(r, (go, ...more) => option(() => lead(go), ...more)); const last = (words, go) => rest(words, go, option);

  const late = has.late?.which ? { ...has.late, again: () => call('refresh') } : null; const lacks = late && h('div.tell', waits(late));

  if (!has.typed) {
    const seen = list(has.lately); const shown = has.more || seen.length < 7 ? seen : seen.slice(0, 5); // a row that unfolds one more would be as high as that one
    return [batch('Try one of these', (late?.blind ? WITHOUT : EXAMPLES).map(([name, sub]) => hit({ name, sub, go: () => type(name) }, option))),
      batch('Looked at last', [...shown.map((t) => row({ group: 'last', id: t.id, name: t.name, sub: t.line ?? WHAT[t.kind] ?? null, go: t.go })), seen.length > shown.length && last(`Show ${num(seen.length - shown.length)} more`, showMore)]), late?.blind && lacks];
  }
  if (has.failed) return h('div.tell', note({ sign: 'warn', tone: 'care', words: 'That could not be looked up.', line: has.failed, buttons: [{ words: 'Try again', go: again }] }));

  const own = list(has.own); const most = own.length > 5 ? 4 : own.length; const here = has.whole ? own : own.slice(0, most); const c = has.card;
  const others = list(has.rows).filter((r) => r.name && !own.some((o) => same(o.address, r.go))).slice(0, MOST - most);
  const first = (cls, ear = null) => ({ words, go }) => press('.first-way', { go: () => lead(go), id: uid('find'), role: 'option', 'aria-selected': 'false', key: 'find first', class: cls, ear }, h('span', words)); // Tab reaches it, too, because the links beside it are reached that way
  if (!c && !own.length && !list(has.rows).length) return [h('div.sure.as-lost', lost({ typed: has.typed, line: has.none, fresh: has.fresh, late, first: first(''), lead })), !late?.blind && lacks];
  const change = async (...asked) => { try { await call(...asked); } catch (err) { return wrong(err.message); } again(); }; // a note of the frame would lie under the dark tone
  const groups = new Map(); for (const r of others) { if (!groups.has(r.group)) groups.set(r.group, []); groups.get(r.group).push(r); } // the service puts a second page behind the help to say which goes first when there is no room for all
  return [
    c && sure(c, { home: has.home, call: change, size: has.size, wrong: has.wrong, first: first(c.setting ? 'as-quiet' : '', aloud(c)), lead, everywhere }),
    batch('On this page', [...here.map((r) => row({ group: 'own', id: r.name, name: r.name, sub: r.line, sign: r.sign, go: r.address })), own.length > here.length && last(`Show all ${num(own.length)} here`, showOwn), !own.length && has.none && h('p.hit.quiet', has.none)]),
    [...groups].map(([name, all]) => batch(name, all.map(row))), lacks,
    has.total > 0 && option(() => lead(['search', { q: has.typed }]), { key: 'find all', class: 'as-all' }, h('span.what', h('b', `All results for ${quoted(has.typed)}`), has.total > here.length + others.length && h('small', num(has.total))), h('span.brings', h('kbd', 'Ctrl'), h('kbd', 'Enter'))),
  ];
}

/**
 * search({ ask, onpage, lately, go }): the field, and while it is used the drop-down of 760 px under it. Drawn once at the start; it keeps itself up to date.
 * ask(text): a promise with what the service's find() says { typed, card, rows, total }. onpage(text): rows of the page on show [{ name, sign, line, address }] or { rows, none: 'No setting is called that.' }, a promise of them, or null when it has none of its own.
 * lately(): the last things looked at [{ id, kind, name, line, go }]. go(address). value, words and cap are what the field shows at first. about(): what learn() finds out, for tests.
 */
export function search({ ask = null, onpage = null, lately = null, go = null, value = '', words = 'Search or ask', cap = 'Ctrl F', about = learn } = {}) {
  let open = false; let from = null; // where the focus was before
  let turn = 0; let asked = null; let wait = null; let hurried = false; let tabbed = false; let wide = false; // the number and the words of the newest question, whether Enter was pressed before its answer came, whether Tab moves the focus just now, and whether "Look everywhere" was pressed since it is open
  let has = { typed: '' }; let known = {}; let at = -1; // what stands there, what is known about the player, which option is marked
  let stop = null; let over = null; // the page that was drawn last, and the one it was opened on, which may still be on its way

  const input = h('input', { type: 'search', value, placeholder: words, ear: words, key: 'search', maxlength: '80', spellcheck: 'false', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'answers', 'aria-autocomplete': 'list', 'aria-keyshortcuts': 'Control+F' });
  const looks = h('span.looks.quiet', { hidden: true, 'aria-hidden': 'true' }, 'looking it up'); const tells = h('p.unseen', { role: 'status' });
  const field = h('label.field', sign('search'), input, looks, h('span.cap.quiet', { 'aria-hidden': 'true' }, cap), h('button.esc', { type: 'button', tabindex: '-1', ear: 'Close the search', onclick: () => shut(true) }, h('kbd', 'Esc')));
  const panel = h('div.finds', { id: 'answers', role: 'listbox', ear: 'Answers', hidden: true, onmousedown: (e) => e.preventDefault() }); // the cursor stays in the field, whatever is pressed
  const box = h('div', { popover: 'manual' }, field, panel, tells); const root = h('search.search', box);

  // --- What stands there ---
  const options = () => [...panel.querySelectorAll('[role="option"]')];
  function mark(i) {
    const all = options(); at = i; all.forEach((o, n) => o.setAttribute('aria-selected', String(n === i))); const on = all[i];
    if (!on) return input.removeAttribute('aria-activedescendant'); input.setAttribute('aria-activedescendant', on.id);
    if (on.closest('.sure')) panel.scrollTop = 0; else on.scrollIntoView({ block: 'nearest' });
  }
  /** Rows go from the foot until everything is in sight; what is left out stands behind the last row. In one column the drop-down scrolls instead. */
  function fit() {
    if (form() === 'narrow' || has.whole || has.more) return; const rows = [...panel.querySelectorAll('.batch:not([aria-label="On this page"]) .hit')]; if (rows.length < 4 || !has.total) return;
    while (panel.scrollHeight > panel.clientHeight + 1 && rows.length > 3) { const last = rows.pop(); const group = last.closest('.batch'); last.remove(); if (!group.querySelector('.hit')) group.remove(); }
  }
  /** Draws what is known now. keep: the same words as before, so the mark stays where it is. */
  function paint(keep = false) {
    const was = keep ? at : has.typed && has.card ? 0 : -1;
    set(panel, finds({ ...has, ...known, lately: lately?.() }, { lead, type, call: (...x) => { const done = nav.call(...x); if (x[0] === 'refresh') meet(); return done; }, again: () => question(), wrong: (words) => { has.wrong = words; paint(true); }, own: showOwn, more: () => { has.more = true; paint(true); }, everywhere: () => { wide = true; back_in(); question(); } })); panel.hidden = !open;
    fit(); mark(Math.min(was, options().length - 1)); const n = list(has.own).length + list(has.rows).length;
    tells.textContent = !has.typed ? '' : has.failed ? 'That could not be looked up.' : has.wrong ? has.wrong : has.card ? `${has.card.name}${n ? `, and ${num(n)} more` : ''}` : n ? plural(n, 'find') : nothing(has.typed, known.late);
  }
  /** "Show all 12 here": a page that can draws its list for this word, any other page's rows unfold where they stand. */
  function showOwn() {
    const more = TAKES[nav.here()?.seat.page]; if (!more) { has.whole = true; return paint(true); }
    const { params } = nav.here(); const q = has.typed; shut(); nav.stay({ ...Object.fromEntries(Object.entries(more).filter(([k]) => params[k] == null)), q }); nav.again();
  }

  // --- Asking ---
  const text = () => input.value.trim().replace(/\s+/g, ' ');
  const busy = (is) => { looks.hidden = !is; };
  const page = async (q) => { try { const is = await onpage?.(q); const rows = Array.isArray(is) ? is : is?.rows; return { own: Array.isArray(rows) ? rows.filter((r) => r?.name) : null, none: is?.none ?? null }; } catch (err) { console.error(err); return {}; } }; // a page that breaks takes nothing from the others
  /** Asks the service and the page on show. Every question has a number and only the newest may answer; until it does everything stays as it is. */
  async function question() {
    clearTimeout(wait); const q = text(); const mine = ++turn; asked = q; busy(false);
    if (!q) { has = { typed: '' }; return paint(); }
    const slow = setTimeout(() => mine === turn && busy(true), SLOW); let next;
    try { const [found, here] = await Promise.all([wide ? nav.call('find', q, { guided: false }) : ask?.(q), page(q)]); next = { card: null, rows: [], total: 0, ...found, ...here }; } catch (err) { console.error(err); next = { failed: err.message }; }
    clearTimeout(slow); if (mine !== turn || !open) return; busy(false);
    const keep = has.typed === q; has = { ...next, typed: q, whole: keep && has.whole }; paint(keep);
    if (hurried) { hurried = false; enter(); }
  }
  const type = (q) => { input.value = q; input.focus(); question(); };
  /** Goes where a find leads. The word stays in the field only when all its results are opened. */
  function lead(to) { const there = wide ? anywhere(to) : address(to); shut(); if (there[0] !== 'search') input.value = ''; (go ?? doors.go)(there); }
  /** Enter: what is marked, or everything with this name. Pressed before the answer is there, it is asked at once and pressed then. */
  function enter(all = false) {
    const q = text(); if (all) return q && lead(['search', { q }]);
    if (q && has.typed !== q) { hurried = true; return asked === q && turn ? undefined : question(); }
    const on = options()[at]; if (on) on.click(); else if (q && has.total > 0) lead(['search', { q }]);
  }

  // --- Opening and closing ---
  /** The cursor goes back into the field, to where it was among the letters. */
  const back_in = () => { const { selectionStart: a, selectionEnd: b } = input; input.focus({ preventScroll: true }); input.setSelectionRange(a, b); };
  /** Finds out who asks and which lists are there: at the start, so that it is known when it opens for the first time, at every opening, and when there is news of them. */
  const meet = () => Promise.resolve(about()).then((now) => { const news = JSON.stringify(now) !== JSON.stringify(known); known = now ?? {}; if (news && open && has.typed === asked) paint(true); });
  const place = () => { const { left, top } = root.getBoundingClientRect(); box.style.setProperty('--x', `${left}px`); box.style.setProperty('--y', `${top}px`); };
  function show(before = null) {
    if (open) return; open = true; from = before; over = nav.here(); for (const el of document.querySelectorAll('.pop:popover-open')) el.hidePopover(); // one thing is open at a time
    place(); box.showPopover(); input.setAttribute('aria-expanded', 'true');
    if (text() && has.typed === text()) paint(); question(); meet();
  }
  /** back: the focus goes where it was before. */
  function shut(back = false) {
    if (!open) return; open = false; turn++; asked = null; hurried = false; wide = false; clearTimeout(wait); busy(false); box.hidePopover(); panel.hidden = true; input.setAttribute('aria-expanded', 'false'); mark(-1);
    if (back) { const to = from?.isConnected && from !== document.body ? from : document.querySelector('main :is(h1, h2)[tabindex]'); if (to) to.focus({ preventScroll: true }); else input.blur(); }
  }

  input.addEventListener('focus', (e) => { show(e.relatedTarget); input.select(); });
  input.addEventListener('click', () => show());
  input.addEventListener('pointerup', () => { if (has.typed === text() && input.selectionStart === input.selectionEnd && !input.touched) input.select(); input.touched = true; }); // the press that opened it: what is typed next takes the place of the old word
  input.addEventListener('blur', () => { input.touched = false; });
  input.addEventListener('input', () => { hurried = false; if (!open) return show(); clearTimeout(wait); turn++; if (!text()) return question(); wait = setTimeout(question, WAIT); });
  box.addEventListener('mousedown', (e) => { if (e.target === box) e.preventDefault(); });
  box.addEventListener('click', (e) => { if (e.target === box) shut(true); }); // the dark tone over the page belongs to the box: a press on it only closes
  // Nothing on the covered page can be pressed, so it is a page drawn just now that takes the cursor, and it must not. At once: a letter typed before the next timer would go to the page and be lost
  const taken = (by) => open && !tabbed && over === nav.here() && !!by?.closest?.('main');
  box.addEventListener('focusout', (e) => { if (taken(e.relatedTarget)) return back_in(); setTimeout(() => { const now = document.activeElement; if (!open || !document.hasFocus() || box.contains(now)) return; if (taken(now)) back_in(); else shut(); }); });
  addEventListener('focus', () => { if (taken(document.activeElement)) back_in(); }); // the page came while the player was in the game
  box.addEventListener('keydown', (e) => {
    if (e.isComposing) return; if (e.key === 'Tab') { tabbed = true; setTimeout(() => { tabbed = false; }, 50); } const typing = e.target === input; const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); return shut(true); }
    if (step && !e.altKey && !e.ctrlKey) { e.preventDefault(); if (!open) return show(); if (!typing) input.focus(); const n = options().length; return n ? mark(at < 0 ? (step > 0 ? 0 : n - 1) : (at + step + n) % n) : undefined; }
    if (e.ctrlKey && e.key.toLowerCase() === 'f') return show(); // the cursor is in here already, so the frame can't open it by putting it here
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); return enter(true); }
    if (e.key === 'Enter' && typing) { e.preventDefault(); return open ? enter() : show(); }
    if (!typing && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey) input.focus(); // letters go on typing, wherever Tab has led
  });
  addEventListener('resize', () => { if (open) { place(); paint(true); } });

  // --- News: another page, new lists, a setting that was changed ---
  const moved = () => { const now = nav.here(); if (!now) return; const other = now !== stop; stop = now; if (open && over === now) return text() ? question() : undefined; if (other) { shut(); has = { typed: '' }; input.value = now.screen === 'search' ? now.params.q ?? '' : ''; } }; // somebody who types already while the page is on its way goes on typing
  queueMicrotask(() => { const under = root.closest('.under'); if (under) new MutationObserver(moved).observe(under, { childList: true }); });
  if (window.helper) { meet(); nav.on('find', () => { input.focus(); input.select(); show(); }); for (const event of ['data', 'settings', 'book']) nav.on(event, () => { if (open || event === 'data') meet(); if (open && has.typed) question(); }); }
  return root;
}
