// The keys inside the window, and the two buttons at the side of the mouse. Those that work while the game has the keyboard belong to src/main.js. Owner: builder "frame".
import { AREAS } from './doors.mjs';

/** Does somebody type in it? A box to tick is no field. */
export const writes = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? '') && !['checkbox', 'radio', 'range'].includes(el.type);
/** What a key does: { does: 'search' | 'area' | 'settings' | 'help' | 'back' | 'forward' | 'letters' | 'shut' | 'write', with } or null. typing: a field has the focus. */
export function meant({ key, code = '', ctrlKey = false, altKey = false, shiftKey = false, metaKey = false }, typing = false) {
  if (metaKey) return null;
  if (altKey) return ctrlKey || shiftKey ? null : key === 'ArrowLeft' ? { does: 'back' } : key === 'ArrowRight' ? { does: 'forward' } : null;
  if (ctrlKey) {
    if (key === '+' || key === '=' || code === 'NumpadAdd') return { does: 'letters', with: 1 }; if (key === '-' || code === 'NumpadSubtract') return { does: 'letters', with: -1 }; if (shiftKey) return null;
    if (key === '0' || code === 'Numpad0') return { does: 'letters', with: 0 }; if (/^[1-8]$/.test(key)) return { does: 'area', with: AREAS[key - 1].id };
    return key.toLowerCase() === 'f' ? { does: 'search' } : key === ',' ? { does: 'settings' } : null;
  }
  return key === 'F1' ? { does: 'help' } : key === '/' && !typing ? { does: 'search' } : key === 'Escape' ? { does: 'shut' } : !typing && /^[\p{L}\p{N}]$/u.test(key) ? { does: 'write' } : null;
}
/** Listens. does: { search(), area(id), settings(), help(), back(), forward(), letters(step), shut(), write() }; shut gives false when there was nothing to shut, and write always does: it only says where the letter goes. A small window and a fold shut themselves with Esc before anybody else hears of it. */
export function keys(does) {
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || (e.key === 'Escape' && document.querySelector('.pop:popover-open'))) return;
    const is = meant(e, writes(document.activeElement)); if (is && does[is.does]?.(is.with) !== false) e.preventDefault();
  });
  addEventListener('mouseup', (e) => { const is = { 3: 'back', 4: 'forward' }[e.button]; if (is) { e.preventDefault(); does[is](); } });
}
