// The window around a page: eight seats, each holds one piece and can be drawn again alone. Owner: builder "frame".
import { h, keeping } from '../parts/base.mjs';
import { photo } from '../parts/art.mjs';

/**
 * Puts the seats into the document and gives { under, put(name, element) }: put('me', me({…})) takes the place of the old piece and keeps the focus in it. null leaves a seat empty.
 * Seats: bar, scene, turns, search, me, guide, notes, page. `under` is what scrolls. The order here is the order of Tab.
 */
export function shell() {
  const at = Object.fromEntries(['bar', 'scene', 'turns', 'search', 'me', 'guide', 'notes', 'page'].map((name) => [name, h('i', { hidden: true })]));
  const under = h('div.under', h('div.reach', h('div', at.turns, at.search, at.me, at.guide)), at.notes, at.page);
  document.body.append(at.bar, at.scene, under); const reach = under.firstElementChild;
  const row = reach.firstElementChild; new ResizeObserver(() => document.body.style.setProperty('--reach', `${row.offsetHeight + (parseFloat(getComputedStyle(reach).top) || 0)}px`)).observe(row, { box: 'border-box' }); // what of it stays in sight
  return { under, put(name, el) { const was = at[name]; const inIt = was.contains(document.activeElement); const back = keeping(was); const now = el ?? h('i', { hidden: true }); was.replaceWith(now); at[name] = now;
    if (!back(now) && inIt) under.querySelector(':scope > main h1')?.focus({ preventScroll: true, focusVisible: false }); return now; } }; // a line that said what was wrong is gone: the keyboard goes on in the page
}
/** The picture behind a page, 620 px high, fading into the ground. long: a list lies on it at the left and an opened thing at the right, so it is darker and reaches further. own: the address of the player's picture instead, dark: how much of the ground lies over it, in percent. */
export const scene = (name, { long = false, own = null, dark = 85 } = {}) => (name || own ? h('div.scene', { class: own ? 'own' : `of-${name}${long ? ' long' : ''}`, 'aria-hidden': 'true', style: { 'background-image': `url("${own ?? photo(name, { wide: true })}")`, '--dark': own ? `${dark}%` : null } }) : null);
