// Samples of the bar: every message of the lamp, which entry is open, the way back and forward. The window decides how the entries stand (all words from 1200 px, closer from 1000, below that signs), so look at them at 1292, 1034 and 900 px.
import { h } from '../../../src/ui/parts/index.mjs';
import { bar } from '../../../src/ui/frame/bar.mjs';
import { guide } from '../../../src/ui/frame/guide.mjs';
import { lampOf } from '../../../src/ui/frame/lamp.mjs';

const none = () => {}; const win = { less: none, full: none, close: none };
const drawn = (area, lamp, more = {}) => () => h('div', { style: { width: 'calc(100vw - var(--scroll))', 'margin-left': 'calc(0px - var(--side))' } }, bar({ area, open: none, lamp: { ...lamp, press: none }, brief: innerWidth < 1200, win, ...more })); // over the whole width, as in the window
const on = { on: true, state: 'watching' };
/** What the lamp hangs on: the state of the line to the game, and of the panel. */
export const LAMPS = [
  ['connected, playing', { game: { state: 'playing' }, hover: on }], ['connected, in the main menu', { game: { state: 'menu' }, hover: on }], ['connected, the game loads', { game: { state: 'loading' }, hover: on }], ['connected, the server has not sent the character', { game: { state: 'soon' }, hover: on }], ['connected, in Arena Commander', { game: { state: 'other' }, hover: on }],
  ['the game needs the passphrase', { game: { state: 'key' }, hover: on }], ['the passphrase was turned down', { game: { state: 'wrong' }, hover: on }], ['the panel stopped by itself', { game: { state: 'playing' }, hover: { on: true, state: 'stopped' } }], ['the game does not answer', { game: { state: 'away' }, hover: on }], ['it answers in words nobody knows', { game: { state: 'odd' }, hover: on }],
  ['looking for it', { game: { state: 'calling' }, hover: on }], ['never connected', { game: { state: 'off' }, hover: on }], ['connected, the panel is switched off', { game: { state: 'playing' }, hover: { on: false } }], ['not connected, the panel is switched off', { game: { state: 'off' }, hover: { on: false } }], ['nothing is known yet', {}],
];
/** A flag hangs from the window; in a sample it hangs from its own box. */
const hung = (el) => h('div', { style: { position: 'relative', contain: 'layout', height: '190px', background: 'var(--ground)' } }, el);

export const show = () => [
  ...LAMPS.map(([title, state], i) => [title, drawn(['home', 'sell', 'jobs', 'mine', 'ships', 'progress', 'places', 'help'][i % 8], lampOf(state))]),
  ['no entry is open (search, first start), settings are', drawn('settings', lampOf(LAMPS[0][1]))], ['with a way back, and none forward', drawn('jobs', lampOf(LAMPS[0][1]), { back: none })], ['Windows draws its three buttons itself', drawn('mine', lampOf(LAMPS[0][1]), { win: null })],
  ['Guide me, off', () => hung(guide({ open: none, turn: none }))], ['Guide me, on', () => hung(guide({ on: true, step: 14, of: 50, open: none, turn: none }))], ['Guide me, on, every step is done', () => hung(guide({ on: true, open: none, turn: none }))],
];
