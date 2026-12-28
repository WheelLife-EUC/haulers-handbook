// What the window says by itself: the one line above a page, and the short note at the lower right. Owner: builder "frame".
import { add, h, press } from '../parts/base.mjs';
import { note } from '../parts/words.mjs';

let shelf = null; let pressed = -Infinity; addEventListener('keydown', () => { pressed = performance.now(); }, true); // the last key: the note stands at the very end of the way of Tab
/**
 * A short note: toast('Written down.'), toast('Goal deleted.', { undo() {…} }), toast('CrimeStat 2.', { button: { words: 'What to do', go: ['help', {…}] } }). also: a second button beside that one.
 * 5 seconds, 9 with something to press, longer while the mouse or the focus is on it, and while somebody goes there key by key. At most two at a time, and the same words never twice.
 * kind: 'letters' takes the place of the last note of that kind: only the newest is still true.
 */
export function toast(words, { undo = null, button = null, also = null, kind = null } = {}) {
  shelf ??= document.body.appendChild(h('div.toasts', { role: 'status' })); const acts = [undo && { words: 'Undo', go: undo }, button, also].filter(Boolean); const before = document.activeElement;
  const since = performance.now(); const shut = () => { if (el.matches(':hover, :focus-within') || (acts.length && performance.now() < Math.min(pressed + 9000, since + 60000))) return void setTimeout(shut, 1000); el.remove(); };
  const el = h('div.toast', { 'data-kind': kind }, h('span', words), acts.map((act) => press('.link', { go: () => { el.remove(); if (before?.isConnected) before.focus({ preventScroll: true }); if (typeof act.go === 'function') return act.go(); press('', { go: act.go }).click(); } }, act.words)));
  for (const old of [...shelf.children]) if (old.textContent === el.textContent || (kind && old.dataset.kind === kind)) old.remove();
  add(shelf, el); while (shelf.childElementCount > 2) shelf.firstElementChild.remove();
  setTimeout(shut, acts.length ? 9000 : 5000); return el;
}
/** The one line of the frame: what noteOf() of lists.mjs gives, or null. does: what its button does: { try() {…}, save() {…}, read() {…} }. */
const SAYS = { try: 'Try now', save: 'Try again', read: 'Got it' };
export function notice(what, does = {}) {
  if (!what) return null; const { button = null, line = null, ...rest } = what;
  return h('div.notice', { role: 'status', hint: line }, note({ key: 'the line', ...rest, buttons: button ? [{ words: SAYS[button], go: does[button] ?? (() => {}), hint: line }] : rest.buttons ?? [] }));
}
