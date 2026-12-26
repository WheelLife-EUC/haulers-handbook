// Everything one presses, types in or opens: buttons, tabs, choices, switches, fields, the small window, things that fold out. Owner: builder "words".
import { h, add, set, press, some, heard, kept, inside, guarded, uid, walk, doors, tried, fitted } from './base.mjs';
import { num, readNumber, readMoney, WRONG, ownKeys } from './say.mjs';
import { sign } from './signs.mjs';
import { crate, thing } from './art.mjs';
import { keys, withKeys } from './words.mjs';

const list = (x) => (x == null || x === false ? [] : Array.isArray(x) ? x.filter(Boolean) : [x]);
/** A press that takes time says so by itself and cannot be pressed twice: every function that gives a promise is watched. */
const patient = (go) => (typeof go !== 'function' ? go : async (e) => {
  const el = e?.currentTarget; if (el?.getAttribute('aria-busy') === 'true') return;
  const work = go(e); if (typeof work?.then !== 'function') return work;
  el?.setAttribute('aria-busy', 'true'); try { return await work; } finally { el?.removeAttribute('aria-busy'); }
});

/** What Enter in a field or the button behind it sets going: once until the answer is there. */
const sending = (field, run, value) => {
  if (field.getAttribute('aria-busy') === 'true') return undefined; const work = tried(run, value); if (typeof work?.then !== 'function') return work;
  field.setAttribute('aria-busy', 'true'); return work.finally(() => field.removeAttribute('aria-busy'));
};

let down = false; // the pointer is pressed at this moment. hints() listens
/** What a field does when one leaves it. A press on something else takes the focus away before it is a press: whatever draws the page anew in between takes the button from under the pointer. So it waits for that press and comes just before it; without a pointer it comes in a moment. */
const settled = (run) => {
  if (!down) return setTimeout(run); let open = true; const once = () => { if (!open) return; open = false; removeEventListener('click', once, true); run(); };
  addEventListener('click', once, true); for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => setTimeout(once), { capture: true, once: true });
};

/** Words for `hint`, which is a text: what was a cap in them stands in brackets, and hints() makes a cap of it again. */
const told = (x) => (some(x) ? [x].flat(Infinity).map((k) => (!(k instanceof Node) ? (k == null || typeof k === 'boolean' ? '' : String(k)) : k.localName === 'kbd' ? `[${k.textContent}]` : k.childNodes.length ? told([...k.childNodes]) : k.textContent)).join('') : null);

// --- Buttons ---
/** The main button, 296 x 56, at most one on a page. Words that find no room in one row get smaller, and then two rows. busy: { done, of } counts while it works; pressed: true or false for one that says its state ("Shown over the game"); off: the reason why not now. hint: what comes up beside it, words or withKeys(…). */
export const main = ({ words, sign: name = null, go, busy = null, pressed = null, off = null, hint = null, key = 'main', ear = null, only, not } = {}) => press('.main', { go: patient(go), off, key, ear, only, not, hint: off ?? told(hint), 'aria-busy': busy ? 'true' : null, 'aria-pressed': pressed == null ? null : String(!!pressed) }, (name || pressed) && sign(pressed ? 'check' : name, { size: 22 }), fitted(h('span', words, busy?.of > 0 && ` ${num(busy.done)} of ${num(busy.of)}`), [18, 16, 14], 2));
/** A second button: kind 'plain' (40 px, an edge), 'small' (36 px, in lines and notes), 'sign' (36 x 36, only its sign, `ear` says it). */
export const button = ({ words = null, sign: name = null, go, kind = 'plain', bright = false, pressed = null, off = null, key = null, ear = null, hint = null, only, not } = {}) => press({ plain: '.plain-button', small: '.small-button', sign: '.sign-button' }[kind], { go: patient(go), off, key, only, not, hint: off ?? told(hint) ?? (kind === 'sign' ? ear : null), ear, class: bright ? 'bright' : null, 'aria-pressed': pressed == null ? null : String(!!pressed) }, name && sign(pressed && kind !== 'sign' ? 'check' : name, { size: kind === 'plain' ? 20 : 18 }), some(words) && h('span', words));
/** Words that lead on, with a sign in front and maybe a count behind: link({ words: 'All 27 places', go }). sign: null leaves it away (in a sentence). out: opens in the browser. */
export const link = ({ words, sign: name = 'right', go, count = null, out = false, key = null, hint = null, only, not } = {}) => press('.link', { go: out ? () => doors.out?.(go) : patient(go), key, only, not, hint: out ? 'Opens in your browser' : told(hint), class: name ? null : 'in-line' }, name && sign(out ? 'out' : name, { size: 18 }), h('span', words, count != null && h('span.quiet', ` ${num(count)}`)));
/** Buttons and links side by side, in as many rows as they need. */
export const buttons = (all, { only, not } = {}) => (list(all).length ? h('div.buttons', { only, not }, list(all).map((b) => (b instanceof Node ? b : button(b)))) : null);
/** Links one under the other, 8 px apart. at 'foot' sends them to the lower end of their column. */
export const links = (all, { at = null, key = null, only, not } = {}) => (list(all).length ? h('div.links', { class: at, key, only, not }, list(all).map((x) => (x instanceof Node ? x : link(x)))) : null);
/** The menu "More": more({ rows: [{ words, line, sign, go, off, out }] }), out: true opens a page of the web as in link(). look 'button' (40 px, an edge) or 'link' (a sign and words, as quiet as link()). A `go` that opens a small window gets the button to hang it at, as e.currentTarget. */
export function more({ words = 'More', rows, look = 'button', key = 'more', only, not } = {}) {
  const all = list(rows); if (!all.length) return null;
  const row = (r, box, at) => press('.menu-row', { go: r.go && (() => { box.close(); return typeof r.go === 'function' ? r.go({ currentTarget: at }) : r.out ? doors.out?.(r.go) : doors.go(r.go); }), off: r.off, ...(r.out && !r.off && { hint: 'Opens in your browser' }), role: 'menuitem' }, (r.out || r.sign) && sign(r.out ? 'out' : r.sign), h('span', r.words, some(r.line ?? r.off) && [' ', h('small.quiet', r.line ?? r.off)]));
  return h(look === 'link' ? 'button.link.more' : 'button.plain-button.more', { type: 'button', key, only, not, 'aria-haspopup': 'menu', onclick: (e) => { const at = e.currentTarget; small({ at, ear: heard(words), content: (box) => walk(h('div.menu', { role: 'menu' }, all.map((r) => row(r, box, at))), { items: '.menu-row' }) }); } }, sign('dots', { size: look === 'link' ? 18 : 20 }), h('span', words));
}

// --- Tabs and the way back ---
/**
 * Tabs. kind 'page' (one row over both columns, each leads to its address) or 'small' (in a column or a card, choose with onpick). rows: [{ id, words, count, go }], open: the id.
 * end: what stands at the right end of the row (a switch, the sign i). Left and right, Home and End move.
 */
export function tabs({ rows, open, kind = 'small', onpick = null, end = null, key = 'tabs', about = 'Views', only, not } = {}) {
  const row = h('div', { role: 'tablist', ear: about }, list(rows).map((r) => press('.tab', { go: onpick ? () => onpick(r.id) : r.go, key: `${key} ${r.id}`, role: 'tab', 'aria-selected': String(r.id === open), 'aria-current': kind === 'page' && r.id === open ? 'page' : null }, r.words, r.count != null && h('span.count', ` ${num(r.count)}`))));
  walk(row, { items: '.tab', across: true, onpick: (el) => (doors.along ?? ((run) => run()))(() => el.click()) }); // also on the page it opens the keyboard stays in the row
  return h('div.tabs', { class: `${kind}-tabs`, only, not }, row, some(end) && h('div.end', end));
}
/** The way back to where a page hangs, and in one column also to the one before and after: back({ words: 'What is it worth', go, previous, next }). */
export const back = ({ words, go, previous = null, next = null } = {}) => h('nav.back', { ear: 'Way back' }, link({ words, sign: 'left', go, key: 'back' }), (previous || next) && h('span.steps-of', button({ kind: 'sign', sign: 'left', ear: 'Previous', go: previous, off: previous ? null : 'This is the first' }), button({ kind: 'sign', sign: 'right', ear: 'Next', go: next, off: next ? null : 'This is the last' })));

// --- Choices ---
/** Arrows up and down where things stand in several rows: to the nearest one in the row above or below, as one sees it. */
function upDown(box, items) {
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  box.addEventListener('keydown', (e) => {
    const way = { ArrowUp: -1, ArrowDown: 1 }[e.key]; const at = document.activeElement; if (!way || e.altKey || e.ctrlKey || !at.matches(items)) return; const [x, y] = mid(at); const all = [...box.querySelectorAll(items)];
    const there = all.map((el) => { const [a, b] = mid(el); return { el, far: (b - y) * way, off: Math.abs(a - x) }; }).filter((n) => n.far > 8); const row = Math.min(...there.map((n) => n.far)); const to = there.filter((n) => n.far < row + 8).sort((a, b) => a.off - b.off)[0]?.el; if (!to) return;
    e.preventDefault(); e.stopPropagation(); for (const n of all) n.tabIndex = n === to ? 0 : -1; to.focus();
  });
  return box;
}
/**
 * One or several out of a few. look: 'chips' (in a row), 'rows' (48 px each, with a count and a bar), 'tiles' (two by two, with a picture or without, a small check in the corner of what is picked), 'numbers' (0 to 5), 'menu' (one pill that opens the list), 'set' (what is set, with a cross to take it away).
 * rows: [{ value, words, line, count, share, sign, picture, off }]. bars: false leaves the bars of the rows away, where they would read like progress. value: what is picked (a list when `many`). onpick(value) gets what is picked now, null when it was taken back (`free`).
 */
export function pick({ about, rows, value = null, look = 'chips', many = false, free = false, bars = true, onpick, key = heard(about), only, not } = {}) {
  const all = list(rows); const on = (r) => (many ? list(value).includes(r.value) : r.value === value);
  const choose = (r) => onpick?.(many ? (on(r) ? list(value).filter((v) => v !== r.value) : [...list(value), r.value]) : on(r) && free ? null : r.value);
  if (look === 'menu') { const now = all.filter(on); return press('.pill', { key, only, not, 'aria-haspopup': 'dialog', ear: `${heard(about)}: ${heard(now.map((r, i) => [i > 0 && ',', r.words])) || 'any'}`, go: (e) => { small({ at: e.currentTarget, title: about, content: (box) => pick({ about, rows, value, look: 'rows', many, free, bars, key: `${key} list`, onpick: (v) => { if (!many) box.close(); return onpick?.(v); } }) }); } }, h('span', now.length ? now.map((r, i) => [i > 0 && ', ', r.words]) : about), sign('chevron')); }
  if (!all.length) return null;
  if (look === 'set') return h('div.pick.as-set', { role: 'group', ear: about, only, not }, all.map((r) => press('.chip', { key: `${key} ${r.value}`, ear: `Take away ${heard(r.words)}`, go: () => onpick?.(r.value) }, h('span', r.words), sign('close', { size: 16 }))));
  const much = (r) => r.share ?? r.count; const most = Math.max(...all.map((r) => much(r) ?? 0), 0);
  const front = (r) => (r.picture ? h('span.portrait', typeof r.picture === 'string' ? (r.picture === 'crate' ? crate(40) : thing(r.picture)) : r.picture) : look === 'tiles' ? r.sign && sign(r.sign, { size: 18 }) : sign(on(r) ? 'check' : r.sign ?? 'plus', { size: 18, class: on(r) || r.sign ? '' : 'none' }));
  const one = (r) => press('.chip', { go: () => choose(r), off: r.off, key: `${key} ${r.value}`, role: many ? 'checkbox' : 'radio', tabindex: many ? '0' : null, 'aria-checked': String(on(r)) }, front(r), look === 'tiles' && on(r) && sign('check', { size: 14, class: 'picked' }), h('span', r.words, some(r.line) && [' ', h('small.quiet', r.line)]), r.count != null && [' ', h('span.count', num(r.count))], look === 'rows' && bars && much(r) != null && h('i.bar', { style: { width: `${most > 0 ? much(r) / most * 100 : 0}%` } }));
  const box = h('div.pick', { class: `as-${look}`, role: many ? 'group' : 'radiogroup', ear: about, only, not }, all.map(one));
  return many ? box : look === 'rows' ? walk(box, { items: '.chip' }) : upDown(walk(box, { items: '.chip', across: true }), '.chip');
}
/** A switch with its words: toggle({ words: 'Legal only', on, onturn }). look 'line', 'tile' (a small card, with a line of explanation), 'tick' (done, have it). state: what it says at its right end ("On, no answer"). picture: in a tile, any element that fills, stands above the words and is dark while it is off. */
export const toggle = ({ words, line = null, on = false, onturn, look = 'line', state = null, picture = null, off = null, key = heard(words), only, not } = {}) => press('.toggle', { go: patient(() => onturn?.(!on)), off, key, only, not, class: `as-${look}${picture ? ' pictured' : ''}`, role: look === 'tick' ? 'checkbox' : 'switch', 'aria-checked': String(!!on) }, picture && h('span.view', { 'aria-hidden': 'true' }, picture), look === 'tick' ? h('i.box', on && sign('check', { size: 16 })) : h('i.switch'), h('span', words, some(line) && [' ', h('small.quiet', line)]), some(state) && [' ', h('span.state.quiet', state)]);

// --- Fields. What is typed is never written over: see keeping() in base.mjs ---
/** The first press into a field marks all of its text, so one types over it; a second one sets the caret. */
const marks = (input) => (e) => { if (document.activeElement === input) return; e.preventDefault(); input.focus(); };
/** The frame around a field belongs to it: a press on the words or the unit beside the number is one into the number. */
const reaches = (find) => (e) => { if (!e.target.closest('button, input, textarea')) find().focus(); };
let latest = null; // the number field that spoke last: { at, key, text, words, bad, left }. A page that is drawn anew gets a new field, and that one goes on from here
/**
 * A number with − and +: numberField({ words: 'I have', value: 12, unit: 'SCU', onvalue }). money: takes 65k and 1.2m, has no − and +, nor has step: 0. look 'line' (48 px), 'inline' (inside a sentence), 'large' (the scanner: digits of 32 px, Esc empties it).
 * onvalue(number) comes 300 ms after the last key, at once with Enter and the two buttons; an emptied field says null with Enter or when one leaves it, and so does a 0 where a number stood: whoever goes on to 0.5 has taken nothing away. A minus where 0 is the least is no number. Enter writes 65k out as 65,000 and marks it, so the next number is typed over it. onenter(number) is for Enter alone. What is no number says so under the field and changes nothing; what is less than min or more than max says that too, and the limit is told and written in its place. whole: true for numbers that are never broken: 7.170 is 7,170 then.
 * words stand in the field, with above: true over it as in chooser() and textField(), and the number then has the whole width; where they stand beside it already, ear says what the number is: ear: 'How much Agricium' makes "one less, Agricium" of its −.
 */
export function numberField({ words = null, above = false, ear = null, value = null, unit = null, min = 0, max = Infinity, money = false, whole = false, step = money ? 0 : 1, hint = '', look = 'line', onvalue = null, onenter = null, key = heard(words ?? ear ?? hint), off = null, only, not } = {}) {
  const id = uid('wrong'); const read = money ? readMoney : whole ? readWhole : readNumber; const fit = (n) => Math.min(max, Math.max(min, n)); let told = value ?? null; let wait = null;
  const keep = (more) => { latest = { ...(latest?.at === input && latest), at: input, key, text: input.value.trim(), ...more }; };
  const wrong = h('p.wrong', { id, role: 'alert', hidden: true }); const write = (n) => { input.value = n == null ? '' : num(n); };
  const tell = (n) => { clearTimeout(wait); told = n; keep({ left: input.value === (n == null ? '' : num(n)) }); return tried(onvalue, n); };
  const say = (text, bad = !!text) => { wrong.hidden = !text; wrong.textContent = text; input.setAttribute('aria-invalid', String(bad)); keep({ words: text, bad, left: false }); };
  const typed = () => { const text = input.value.trim(); const n = text ? read(text) : null; const minus = n < 0 && min === 0; const bad = minus || (!!text && n == null); say(minus ? limit(n) : bad ? (money ? WRONG.money : WRONG.number) : ''); return bad ? undefined : n; }; // undefined: no number
  const now = () => { const n = typed(); return n == null ? n : fit(n); }; const limit = (n) => (n == null || fit(n) === n ? '' : n < min ? `At least ${num(min)}` : `At most ${num(max)}`);
  /** One is done with the field, or shut the small window it stands in: the number stands there as it counts. What was too much or too little is told once more, so nobody sends a number he never typed. */
  const leave = () => {
    if (!input.isConnected && taken()) return; // nobody left: the page was drawn anew under the hand
    if (latest?.at === input && latest.left && latest.text === input.value.trim()) { if (!latest.text && told != null) write(told); return; } // told already, by Enter or by the field that stood here before
    const n = typed(); if (n === undefined) return; const over = limit(n); if (n != null) write(fit(n)); if (over) { say(over, false); input.dataset.over = ''; } if (n == null ? told != null : fit(n) !== told) tell(n == null ? null : fit(n)); keep({ left: true });
  };
  const taken = () => { const next = document.activeElement; return next !== input && next?.dataset?.key === key && next.value === input.value && next; };
  const by = (d) => { const n = fit(Math.round(((now() ?? told ?? 0) + d) * 1e6) / 1e6); write(n); now(); tell(n); };
  const input = h('input', { type: 'text', inputmode: whole ? 'numeric' : 'decimal', autocomplete: 'off', spellcheck: 'false', value: value == null ? '' : num(value), placeholder: hint, ear: heard(ear ?? [words, unit && `in ${unit}`]) || hint, key, 'aria-describedby': id, disabled: !!off,
    oninput: () => { clearTimeout(wait); delete input.dataset.over; const n = typed(); if (n != null) wait = setTimeout(() => {
      if (input.isConnected) { if (limit(n)) say(limit(n)); if (fit(n) !== 0 || value == null) tell(fit(n)); return; } // else the page was drawn anew under the hand: the field that took the words over tells them, and on another page nobody does
      if (taken()) taken().dispatchEvent(new Event('input'));
    }, 300); },
    onchange: () => settled(leave), onsettle: leave, onfocus: () => input.select(), onblur: () => input.isConnected && settled(leave), onmousedown: (e) => marks(input)(e),
    onkeydown: (e) => {
      if (e.key === 'Enter') { if (e.repeat) return e.preventDefault(); const text = typed(); if (text === undefined) return e.preventDefault(); const n = text == null ? null : fit(text); write(n); if (limit(text)) { e.preventDefault(); say(limit(text), false); input.select(); return tell(n); } input.select(); tell(n); if (onenter) { e.preventDefault(); sending(input, onenter, n); } } else if (e.key === 'Escape' && look === 'large' && input.value) { e.preventDefault(); e.stopPropagation(); write(null); now(); tell(null); }
      const d = { ArrowUp: step, ArrowDown: -step }[e.key]; if (d) { e.preventDefault(); by(d); }
    } });
  const was = latest; if (was?.key === key && was.at.isConnected) queueMicrotask(() => { if (!input.isConnected || input.value.trim() !== was.text) return; if (was.words) say(was.words, was.bad); if ('over' in was.at.dataset) input.dataset.over = ''; keep({ left: was.left }); }); // what was said under the old field stands under the new one too
  const turn = (d, name, says) => step > 0 && look !== 'large' && h('button.sign-button', { type: 'button', ear: `${step === 1 ? 'one' : num(step)} ${says}${some(ear) ? `, ${heard(ear).replace(/^How (much|many) /, '')}` : ''}`, key: `${key} ${name}`, disabled: !!off, onclick: () => by(d) }, sign(name));
  return h('div.amount', { class: `as-${look}${above ? ' as-above' : ''}`, only, not, hint: off }, above && some(words) && h('span.label', { onclick: () => input.focus() }, words), h('div.field', { onclick: reaches(() => input) }, !above && some(words) && h('span.words-of', words), h('span.digits', turn(-step, 'minus', 'less'), input, turn(step, 'plus', 'more'), some(unit) && h('span.unit.quiet', unit))), wrong);
}
/** Text to type in: textField({ words: 'What for?', hint, button: { words: 'Start', go }, onvalue }). rows > 1 for notes, which save themselves; secret hides it; wrong: what was wrong with it. onenter gets the text. */
export function textField({ words = null, ear = null, value = '', hint = '', button: send = null, rows = 1, secret = false, wrong = null, onvalue = null, onenter = null, key = heard(words ?? ear ?? hint), only, not } = {}) {
  const id = uid('wrong'); let wait = null; const enter = onenter ?? send?.go; const tell = () => { clearTimeout(wait); wait = null; return tried(onvalue, field.value); };
  const field = h(rows > 1 ? 'textarea' : 'input', { ...(rows > 1 ? { rows, style: { 'min-height': `${rows}lh` } } : { type: secret ? 'password' : 'text' }), value: value ?? '', placeholder: hint, spellcheck: 'false', autocomplete: 'off', key, ear: heard(ear ?? words) || hint, 'aria-invalid': some(wrong) ? 'true' : null, 'aria-describedby': some(wrong) ? id : null,
    oninput: () => { clearTimeout(wait); if (onvalue) wait = setTimeout(tell, 300); }, onsettle: () => wait && tell(), onblur: () => { if (!wait) return; if (down) settled(() => wait && tell()); else tell(); },
    onkeydown: (e) => { if (e.key !== 'Enter' || rows > 1) return; if (e.repeat) return e.preventDefault(); if (!enter) return wait && tell(); e.preventDefault(); clearTimeout(wait); wait = null; sending(field, enter, field.value); } });
  return h('div.text-field', { class: secret ? 'secret' : '', only, not }, some(words) && h('span.label', { onclick: () => field.focus() }, words), h('div.row', h('div.field', { onclick: reaches(() => field) }, field), send && button({ ...send, bright: !!send.bright, go: () => sending(field, send.go, field.value) })), some(wrong) && h('p.wrong', { id, role: 'alert' }, wrong));
}
/**
 * One out of many by typing a part of its name: ships, places, cargo. find(text) gives groups [{ name, rows: [{ id, name, line, sign, count, off }] }] at once or later; with nothing typed it gives what is offered first.
 * The list opens with the first letter, a press into the field or the arrow down, and at once in a small window. What was typed and not picked is forgotten when one leaves. empty: words, or a function of what was typed.
 * own: true takes words that are in no list too: what was typed stays on leaving and comes as onpick({ id: null, name: 'Spare med pens', own: true }), unless a row is called just so. Tab takes the marked row as Enter does. wrong: what was wrong with it, as in textField().
 */
export function chooser({ words = null, ear = null, value = '', hint = 'Type a name, part of it is enough', find, onpick, own = false, empty = own ? 'Nothing is called so. It stays as you type it.' : 'Nothing is called so.', wrong = null, key = heard(words ?? ear ?? hint), only, not } = {}) {
  const id = uid('list'); const bad = uid('wrong'); let shown = []; const mine = () => { const name = input.value.trim(); return shown.find((r) => !r.off && heard(r.name).toLowerCase() === name.toLowerCase()) ?? { id: null, name, own: true }; }; const open = kept(`${key} list`, false); let has = heard(value); let turn = 0; let at = -1; let tie = null;
  const box = h('div.found', { id, popover: 'manual', role: 'listbox', ear: heard(ear ?? words) || 'What fits' }); const rows = () => [...box.querySelectorAll('.option')]; const up = () => box.matches(':popover-open');
  const mark = (i) => { at = i; const all = rows(); all.forEach((r, n) => r.setAttribute('aria-selected', String(n === i))); if (!all[i]) return input.removeAttribute('aria-activedescendant'); input.setAttribute('aria-activedescendant', all[i].id); all[i].scrollIntoView({ block: 'nearest' }); };
  const close = () => { turn++; at = -1; open.value = false; tie?.free(); tie = null; if (up()) box.hidePopover(); input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const fill = (...kids) => { box.replaceChildren(); add(box, kids); open.value = true; input.setAttribute('aria-expanded', 'true'); if (!up()) tie = hang(box, field, close); };
  const take = (r) => { has = heard(r.name); input.value = has; if (document.activeElement === input) input.select(); close(); return tried(onpick, r); }; // marked, so the next name is typed over it
  const option = (r) => h('button.option', { type: 'button', id: uid('option'), role: 'option', tabindex: '-1', 'aria-selected': 'false', 'aria-disabled': r.off ? 'true' : null, onmousedown: (e) => e.preventDefault(), onclick: () => !r.off && take(r) }, r.sign && sign(r.sign), h('span', r.name, some(r.off ?? r.line) && [' ', h('small.quiet', r.off ?? r.line)]), r.count != null && [' ', h('span.count', num(r.count))]);
  const look = async (text) => {
    const mine = ++turn; const slow = setTimeout(() => mine === turn && fill(h('p.quiet', 'Looking…')), 400); let groups;
    try { groups = await find(text); } catch (err) { console.error(err); if (mine === turn) fill(h('p.quiet', { role: 'status' }, err.message)); return; } finally { clearTimeout(slow); }
    if (mine !== turn || !input.isConnected) return; const all = list(groups).filter((g) => g.rows?.length); const flat = shown = all.flatMap((g) => g.rows);
    fill(all.length ? all.map((g) => h('div', { role: g.name ? 'group' : null, ear: heard(g.name) || null }, some(g.name) && h('p.head', { 'aria-hidden': 'true' }, g.name), g.rows.map(option))) : h('p.quiet', { role: 'status' }, text ? typeof empty === 'function' ? empty(text) : empty : hint));
    mark(text ? flat.findIndex((r) => !r.off) : flat.findIndex((r) => heard(r.name) === has));
  };
  const asks = () => { const text = input.value.trim(); return look(text === has ? '' : text); };
  const input = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': id, 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', value: has, placeholder: hint, ear: heard(ear ?? words) || hint, key, 'aria-invalid': some(wrong) ? 'true' : null, 'aria-describedby': some(wrong) ? bad : null,
    oninput: () => look(input.value.trim()), onmousedown: (e) => { if (!up()) { e.preventDefault(); input.focus(); input.select(); } }, onfocus: () => { input.select(); if (offers || open.value) queueMicrotask(asks); },
    onblur: (e) => { const to = e.relatedTarget; if (to && !down && to.dataset.key !== key) close(); const left = () => { if (document.activeElement === input || !input.isConnected) return; close(); if (own && input.value.trim() !== has) take(mine()); else input.value = has; }; if (down && !field.matches(':active')) settled(left); else setTimeout(left, 120); }, // the options keep the focus in the field, so this is one who leaves. Another program in front takes nothing away, and neither does the same field on a page that is drawn anew
    onkeydown: (e) => {
      const by = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key]; const n = rows().length;
      if (by && !up()) { e.preventDefault(); asks(); } else if (by && n) { e.preventDefault(); mark(Math.abs(by) === 1 ? (at + by + (at < 0 && by < 0 ? 1 : 0) + n) % n : Math.min(n - 1, Math.max(0, at + by))); }
      const typed = input.value.trim() !== has;
      if (up() && at >= 0 && (e.key === 'Enter' || e.key === 'Tab' && own && typed)) { if (e.key === 'Enter') e.preventDefault(); rows()[at].click(); } else if (e.key === 'Enter' && own && typed) { e.preventDefault(); take(mine()); } if (e.key === 'Escape' && up()) { e.preventDefault(); e.stopPropagation(); close(); }
    } });
  const field = h('div.field', { onclick: (e) => { if (up()) return e.target === input ? null : close(); input.focus(); asks(); } }, input, sign('chevron'));
  return h('div.chooser', { only, not }, some(words) && h('span.label', { onclick: () => input.focus() }, words), field, some(wrong) && h('p.wrong', { id: bad, role: 'alert' }, wrong), box);
}
/** A number that is never broken: a comma, a dot or a space before three digits parts the thousands. */
function readWhole(text) { const t = text.trim(); const n = /^\d{1,3}([.,\s]\d{3,})+$/.test(t) ? Number(t.replace(/\D/g, '')) : readNumber(t); return Number.isInteger(n) && Math.abs(n) < 1e15 ? n : null; }
const PLAIN = /^(?:F(?:[1-9]|1\d|2[0-4])|Space|Backspace|Delete|Insert|Enter|Home|End|PageUp|PageDown|PrintScreen)$/; const SPELLED = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv', NumpadDecimal: 'numdec' };
const SIGNS = [[186, 'Semicolon', ';:'], [187, 'Equal', '=+'], [188, 'Comma', ',<'], [189, 'Minus', '-_'], [190, 'Period', '.>'], [191, 'Slash', '/?'], [192, 'Backquote', '`~'], [219, 'BracketLeft', '[{'], [220, 'Backslash', '\\|'], [221, 'BracketRight', ']}'], [222, 'Quote', '\'"']];
/** What Electron calls the key that was pressed, null where it knows none. Letters as this keyboard has them (a German Z is no Y), a sign only where it stands on that key here too: elsewhere the cap would show another one. */
function spelled({ key = '', code = '', keyCode = 0, shiftKey }) {
  if (keyCode >= 65 && keyCode <= 90) return String.fromCharCode(keyCode); const signs = SIGNS.find(([number, name]) => (keyCode ? number === keyCode : name === code))?.[2]; if (signs) return key === signs[shiftKey ? 1 : 0] ? signs[0] : null;
  const name = /^Numpad/.test(code) && key.length > 1 ? key : code; return /^(?:Key|Digit)(\w)$/.exec(name)?.[1] ?? /^Numpad(\d)$/.exec(name)?.[0].replace('Numpad', 'num') ?? SPELLED[name] ?? (PLAIN.test(name) ? name : null); // without its lock the number pad has arrows
}
/** Keys that every program lives on. The helper's own keys are taken from all of Windows: with these nobody could copy, paste or shut a window any more. */
const needed = (e, last) => last === 'Space' || (e.ctrlKey && !e.altKey && !e.shiftKey && /^[ACFNOPSTVWXYZ]$/.test(last)) || (e.altKey && !e.ctrlKey && /^(F4|Tab|Enter)$/.test(last));
let waits = null; // the field that waits for its keys, one in the whole window: { key, at, says, stop }
/**
 * Keys one can change: keyField({ words: 'Turn the panel on or off', value: 'Control+Alt+K', onvalue }). They stand there as caps with "Change"; pressed, it waits for the next keys. Esc, Tab and a press elsewhere leave them as they were; a page that is drawn again meanwhile does not: the new field of the same `key` goes on waiting.
 * onvalue(combo) gets them in the form of Electron, 'Control+Alt+K'. onwait(true) comes while it waits, so that the helper lets go of its own keys, which would never arrive here. taken: why they do not work.
 */
export function keyField({ words, line = null, value = '', taken = null, onvalue, onwait = null, key = heard(words), only, not } = {}) {
  const caps = h('span.now', { 'aria-live': 'polite' }); const mine = () => waits?.at === change;
  const show = () => { set(caps, mine() ? waits.says : value && typeof value === 'string' ? keys(ownKeys(value), { size: 40 }) : 'none'); set(change.querySelector('span'), mine() ? 'Leave them' : 'Change'); };
  const stop = () => { if (!mine()) return; waits = null; gone.disconnect(); show(); tried(onwait, false); };
  const start = () => { waits?.stop(); waits = { key, at: change, says: 'Press the keys\u2026', stop }; gone.observe(change); show(); tried(onwait, true); };
  const gone = new ResizeObserver(() => { if (!change.isConnected) stop(); }); // another page stands there now
  const change = h('button.small-button', { type: 'button', key, ear: `Change the keys: ${heard(words)}`, onclick: () => (mine() ? stop() : start()), onblur: () => setTimeout(stop), onkeydown: (e) => {
    if (!mine() || e.repeat || e.key === 'Tab') return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') return stop(); if (['Control', 'Alt', 'AltGraph', 'Shift', 'Meta'].includes(e.key)) return;
    const again = (words) => { waits.says = words; show(); }; const last = e.metaKey ? null : spelled(e); if (!last || needed(e, last) && (e.ctrlKey || e.altKey)) return again('These keys can\'t be used'); if (!e.ctrlKey && !e.altKey && !/^F\d+$/.test(last)) return again('Hold Ctrl or Alt too'); // with Shift alone nobody could write that capital letter any more
    const combo = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', last].filter(Boolean).join('+'); stop(); tried(onvalue, combo); } }, h('span', 'Change'));
  if (waits?.key === key) { Object.assign(waits, { at: change, stop }); gone.observe(change); setTimeout(() => { if (!mine()) return; if (!change.isConnected) stop(); else if (document.activeElement !== change) change.focus({ preventScroll: true }); }); }
  show();
  return h('div.key-field', { only, not }, h('span.of', words, some(line) && [' ', h('small.quiet', line)], some(taken) && h('small.care', sign('warn', { size: 16 }), taken)), h('span.set', caps, change));
}
const called = (x) => x.dataset.key ?? `${x.localName} ${x.getAttribute('aria-label') ?? x.textContent}`;
const askers = new Map(); // of each group of fields: the name of the button they were opened with
/** A few fields that are sent together, opened in the place of the button that asked for them: fields({ title, rows: [numberField(…)], yes: 'Write it down', onsend, onclose }). Enter in one of the fields sends them too, Escape shuts them as "Never mind" does. After both the keyboard stands on that button again. While a number in them is none, or was just set right to its limit, nothing goes: the cursor stands there instead. off: the reason why not yet. */
export const fields = ({ title = null, rows, yes, no = 'Never mind', onsend, onclose, off = null, key = heard(title ?? yes), only, not } = {}) => {
  const asker = document.activeElement; if (![...document.querySelectorAll('section.form')].some((x) => x.dataset.key === key)) { if (asker?.matches?.('main a, main button')) askers.set(key, called(asker)); else askers.delete(key); } // drawn again while they stand there, they keep the one they have
  /** The button is there again once the page is drawn without the fields: the keyboard goes back to it, unless it stands on something else by then. */
  const back = (tries = 0) => { if (form.isConnected) return tries < 40 && setTimeout(back, 25, tries + 1); const at = document.activeElement; if (at && at !== document.body && !at.matches('main, main [tabindex="-1"]')) return; [...document.querySelectorAll('main a, main button')].find((x) => called(x) === askers.get(key) && x.checkVisibility())?.focus({ preventScroll: true }); };
  const close = onclose && ((e) => { const made = onclose(e); back(); return made; });
  const send = button({ words: yes, off, go: (e) => { for (const x of form.querySelectorAll('.amount input')) x.dispatchEvent(new Event('settle')); /* a screen reader presses without leaving the field first */ const bad = form.querySelector('.amount [aria-invalid="true"], .amount [data-over]'); if (!bad) return onsend?.(e); delete bad.dataset.over; bad.focus(); } });
  const form = h('section.form', { key, only, not, onkeydown: (e) => { if (e.defaultPrevented) return; if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); if (!e.repeat) send.click(); } else if (e.key === 'Escape' && close && !document.querySelector(':popover-open')) { e.preventDefault(); e.stopPropagation(); close(e); } } }, title && h('h3.t18', title), rows, buttons([send, close && { words: no, kind: 'small', go: close }])); return form;
};

// --- What opens ---
/**
 * Hangs a box of the top layer at an element: below it, above it where there is no room below, never higher than the better of the two sides; in the middle of the window when the element is out of sight.
 * The page may be drawn again meanwhile: then the box moves over to what stands there under the same name, so it neither jumps nor goes. lost() comes when there is no such thing any more.
 */
function hang(el, at, lost) {
  const name = `--${uid('at')}`; const who = at && called(at);
  const again = () => [...document.querySelectorAll(at.localName)].find((x) => called(x) === who && x.checkVisibility());
  const eye = new ResizeObserver(() => { if (tie.at?.isConnected !== false) return; eye.disconnect(); const next = again(); if (next) hold(next); else lost(); });
  const hold = (to) => {
    tie.at = to; to.style.setProperty('anchor-name', name); eye.observe(to); const [r, top] = [to.getBoundingClientRect(), to.closest('.under')?.getBoundingClientRect().top ?? 0];
    el.style.setProperty('--most', `${Math.floor(Math.max(r.top, innerHeight - r.bottom)) - 16}px`); el.classList.toggle('loose', r.bottom <= top || r.top >= innerHeight);
  };
  const tie = { at, now: () => (tie.at?.isConnected === false ? again() : tie.at), free: () => { eye.disconnect(); if (tie.at?.style.getPropertyValue('anchor-name') === name) tie.at.style.removeProperty('anchor-name'); } }; // a newer window may hang there by now
  el.style.setProperty('position-anchor', name); if (at?.isConnected) hold(at); else el.classList.add('loose');
  el.showPopover(at?.isConnected ? { source: at } : {}); return tie;
}
let shut = null; // the pointer went down on the button whose small window was open: that press only shuts it
let stays = null; // { at, box }: the pointer went down there once more just after its small window had opened, a double click: the window stays
let offers = false; // small() is putting the focus into its first field: a chooser there shows at once what it offers
/**
 * The one shell of every small window: hangs at what was pressed, turns up where there is no room below, closes with Esc, a press beside it, a second press on the same button or a link in it that leads on, and gives the focus back. One at a time.
 * Tab past its last press, or before its first, shuts it too, and the focus goes on from there.
 * Opens at once and gives { el, close }. content: elements, or a function that makes them and gets the same { el, close }. The focus stands in its first field, else on what is picked or first in a list of choices.
 */
export function small({ at = null, title = null, ear = null, content, onclose = null, wide = false } = {}) {
  const el = h('div.pop', { popover: 'auto', role: 'dialog', ear: ear ?? heard(title), tabindex: '-1', class: wide ? 'broad' : '' }); const box = { el, close: () => { if (el.matches(':popover-open')) el.hidePopover(); } };
  if (at && shut === at) { shut = null; return box; } if (at && stays?.at === at) return stays.box;
  add(el, title && h('h2.t22', title), typeof content === 'function' ? content(box) : content); document.body.append(el); const tie = hang(el, at, box.close); const born = performance.now();
  const down = (e) => {
    if (!tie.at?.contains(e.target)) return;
    if (performance.now() - born < QUICK && 'popoverTargetElement' in tie.at) { const to = tie.at; to.popoverTargetElement = el; to.popoverTargetAction = 'show'; stays = { at: to, box }; setTimeout(() => { to.popoverTargetElement = null; stays = null; }, 400); return; } // the browser shuts no window by a press on the button that shows it
    shut = tie.at; setTimeout(() => { shut = null; }, 400);
  }; document.addEventListener('pointerdown', down, true);
  const left = (e) => { if (el.contains(e.relatedTarget) && !e.target.closest('.pop')) for (const x of document.querySelectorAll('.pop:popover-open')) x.hidePopover(); }; document.addEventListener('focusin', left); // also the one this one was opened from
  el.addEventListener('toggle', (e) => { if (e.newState !== 'closed') return; document.removeEventListener('pointerdown', down, true); document.removeEventListener('focusin', left); tie.free(); tried(onclose); el.remove(); if (document.activeElement === document.body) tie.now()?.focus({ preventScroll: true }); /* drawn anew a moment ago, the button is another one of the same name */ });
  el.addEventListener('click', (e) => { if (e.target.closest('a[href]')) box.close(); });
  offers = true; try { (el.querySelector('[autofocus]') ?? el.querySelector('input, textarea') ?? el.querySelector(':is(.menu-row, .chip)[tabindex="0"]') ?? el).focus({ preventScroll: true }); } finally { offers = false; }
  return box;
}
/** One line that opens in its place: fold({ words: 'What can go wrong', count: 4 }, () => rows(…)). What a press opens comes into view, its line with it. It stays open on the way back. gist: what it says while it is shut. look 'line', 'head' (44 px, in a set where one is open: `set`) or 'row' (56 px: a sign, a question, and as its gist the answer, which stands in white in a <b>; what one presses to change it opens below). */
export function fold({ words, sign: name = null, count = null, gist = null, open = false, key = heard(words), look = 'line', set: group = null, onopen = null, only, not } = {}, content) {
  const state = kept(`fold ${key}`, open); const draw = inside(`fold ${key}`, typeof content === 'function' ? content : () => content); const id = uid('fold'); const body = h('div.inside', { id });
  const turns = sign(look === 'head' ? 'right' : 'chevron', { size: look === 'row' ? 20 : 18, class: 'flips' }); // a line has it behind its words and pointing down: in front and to the right it would be a link that leads away
  const paint = () => { head.setAttribute('aria-expanded', String(state.value)); body.hidden = !state.value; if (state.value && !body.childElementCount) add(body, guarded(draw)); };
  const head = h('button.head', { type: 'button', key: `fold ${key}`, 'aria-controls': id, onclick: () => { state.value = !state.value; if (state.value && group) for (const other of document.querySelectorAll(`.fold[data-set="${CSS.escape(group)}"]`)) if (other !== box) other.shut?.(); paint(); if (state.value) { tried(onopen); box.scrollIntoView({ block: 'nearest' }); } } }, look === 'head' ? turns : name && sign(name), h('span', words, some(count) && h('span.count', ' ', typeof count === 'number' ? num(count) : count)), look === 'line' && turns, some(gist) && [' ', h('span.gist.quiet', gist)], look === 'row' && turns);
  const box = h('div.fold', { class: `as-${look}`, 'data-set': group, only, not, onkeydown: (e) => { if (e.key === 'Escape' && state.value) { e.stopPropagation(); state.value = false; paint(); head.focus(); } } }, head, body);
  box.shut = () => { if (state.value) { state.value = false; paint(); } };
  paint();
  return box;
}
const QUICK = 450; // ms: two presses closer than this are one
const FAST = '.amount, .steps-of, .turns'; // meant to be pressed fast: − and +, Previous and Next, Back and Forward
/** Two presses at one place in less than half a second are one, whatever stands there after the first: the button may have new words by then, or another page lies under the pointer. And Enter held down is one press, and Enter twice in a field is one too, wherever the first one has put the keyboard. */
function once(root) {
  let last = null; const PRESS = 'button, a, [role="switch"], [role="checkbox"]';
  for (const [type, on] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) root.addEventListener(type, () => { if (on) down = true; else setTimeout(() => { down = false; }); }, true);
  root.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') last = null; else if (e.repeat && e.key === 'Enter' && e.target.closest?.(PRESS) && !e.target.closest(FAST)) e.preventDefault();
    else if (e.key === 'Enter' && !e.repeat && e.target.matches?.('input')) { const was = last; last = { at: performance.now(), x: 0, y: 0, keys: true }; if (was?.keys && last.at - was.at < QUICK) { e.preventDefault(); e.stopImmediatePropagation(); } }
  }, true);
  root.addEventListener('input', () => { if (last?.keys) last = null; }, true); // something was typed or pasted in between: the next Enter means that
  root.addEventListener('mousedown', (e) => { if (last && !last.keys && !last.el.isConnected && performance.now() - last.at < QUICK && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= 8) e.preventDefault(); }, true); // what the first press has put in the place of its button may have taken the keyboard: the second one leaves it there
  root.addEventListener('click', (e) => {
    const el = e.target.closest?.(PRESS); if (!el || !(e.detail > 0 || e.isTrusted)) return; const was = last; last = { at: performance.now(), x: e.clientX, y: e.clientY, keys: !e.detail, el };
    if (!was || last.at - was.at > QUICK || was.keys !== last.keys || Math.hypot(last.x - was.x, last.y - was.y) > 8 && !last.keys || el.closest(FAST)) return;
    if (stays?.at.contains(el)) return; if (shut?.contains(el)) { shut = null; return; } // the second press shut the small window that the first one had opened: it opens again
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
}
/** Everything with `hint` shows it on hover and on focus, and Esc takes it away. What cannot be pressed now says its reason at once when somebody tries. Called once by the frame and by the gallery. */
export function hints(root = document) {
  once(root);
  const box = h('div.hint', { popover: 'manual', role: 'tooltip', id: 'hint' }); let wait = null; let on = null; let tie = null; const over = (e, css = '[data-hint]') => e.target.closest?.(css);
  const hide = () => { clearTimeout(wait); on?.removeAttribute('aria-describedby'); on = null; tie?.free(); tie = null; if (box.matches(':popover-open')) box.hidePopover(); };
  const show = (el, soon) => { if (el === on) return; hide(); on = el; wait = setTimeout(() => { if (!el.isConnected || !el.dataset.hint) return; if (!box.isConnected) document.body.append(box); set(box, withKeys(el.dataset.hint)); el.setAttribute('aria-describedby', 'hint'); tie = hang(box, el, hide); }, soon ? 0 : 400); };
  root.addEventListener('pointerover', (e) => { const el = over(e); if (el) show(el, false); else hide(); });
  root.addEventListener('focusin', (e) => { const el = over(e); if (el?.matches(':focus-visible')) show(el, true); else hide(); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  root.addEventListener('click', (e) => { hide(); const el = over(e, '[aria-disabled="true"][data-hint]'); if (el) show(el, true); }, true);
}
