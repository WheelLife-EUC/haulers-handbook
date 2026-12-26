// The bar at the top: the eight entries, the lamp, settings, room for the three buttons of the window. Draws what it is told and keeps nothing. Owner: builder "frame".
import { h, press, walk } from '../parts/base.mjs';
import { sign } from '../parts/signs.mjs';
import { AREAS } from './doors.mjs';

/**
 * bar({ area: 'home', open(id), lamp: { tone: 'good' | 'care' | 'off', words: 'Connected to the game', short: 'Connected', sign, beside, press(e) }, back, forward, brief, win }).
 * brief: there is room for one word of the lamp only, the whole ones come on hover and focus. back and forward stand here only in a window below 1000 px; else turns() stands in the margin beside the search.
 * win: null, Windows draws its three buttons into the bar itself; an object: they are drawn here, for the gallery and for pictures.
 */
export function bar({ area = null, open, lamp, back = null, forward = null, brief = false, win = {} }) {
  const entry = (a, i) => press('.entry', { go: () => open(a.id), key: `area ${a.id}`, 'aria-current': a.id === area ? 'page' : null, hint: a.tabs.length ? a.tabs.map(([words]) => words).join(', ') : null, 'aria-keyshortcuts': `Control+${i + 1}` }, sign(a.sign, { size: 22 }), h('span', a.name));
  return h('header.topbar', h('span.logo', { 'aria-hidden': 'true' }, sign('crate', { size: 28 })), turns({ back, forward }),
    walk(h('nav', { ear: 'Main menu' }, AREAS.map(entry)), { items: '.entry', across: true, picked: '[aria-current="page"]' }),
    press('.lamp', { go: lamp.press, key: 'lamp', class: lamp.tone, ear: lamp.words, hint: brief ? lamp.words : null, 'aria-haspopup': 'dialog' }, lamp.sign ? sign(lamp.sign, { size: 18 }) : h('i'), lamp.beside && sign(lamp.beside, { size: 18 }), h('span', brief ? lamp.short ?? lamp.words : lamp.words)),
    h('span.tools', press('.sign-button', { go: () => open('settings'), key: 'area settings', ear: 'Settings', hint: 'Settings', 'aria-current': area === 'settings' ? 'page' : null, 'aria-keyshortcuts': 'Control+,' }, sign('gear', { size: 22 }))),
    win ? h('span.window', button('less', 'Minimize', win.less), button(win.wide ? 'window' : 'full', win.wide ? 'Smaller window' : 'Full screen', win.full), button('close', 'Close', win.close)) : h('span.window.of-windows'));
}
/** Back and forward: grey where nothing lies there. null while there is neither. */
export const turns = ({ back = null, forward = null }) => h('span.turns', { class: back || forward ? '' : 'none-yet' }, button('left', 'Back', back), button('right', 'Forward', forward));
const button = (name, ear, go) => press('.sign-button', { go: go ?? (() => {}), key: `turn ${ear.toLowerCase()}`, ear, hint: go ? ear : null, 'aria-disabled': go ? null : 'true' }, sign(name));
