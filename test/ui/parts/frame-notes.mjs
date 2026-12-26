// Samples of what the window says by itself: the one line above a page in each of its cases, the short notes, the row of tabs with counts, and what stands in place of a page that is not there.
import { h, tabs, info, setNow } from '../../../src/ui/parts/index.mjs';
import { AREAS } from '../../../src/ui/frame/doors.mjs';
import { LISTS, noteOf } from '../../../src/ui/frame/lists.mjs';
import { notice, toast } from '../../../src/ui/frame/notes.mjs';
import { lay, STATES } from '../../../src/ui/frame/page.mjs';

const T = 1798099373644; const HOUR = 3600000; const none = () => {}; const at = { area: 'sell', page: 'sell-item' };
const HOSTS = { cargo: 'uex', gear: 'uex', ships: 'uex', jobs: 'wiki', blueprints: 'wiki', ranks: 'wiki', mining: 'wiki', places: 'uex' };
const sources = (each) => Object.entries(HOSTS).map(([name, host]) => ({ name: LISTS[name][0], label: name, host, savedAt: T - 13 * HOUR, error: null, loading: false, offline: false, ...each({ name, host }) }));
/** What noteOf() is told, by what it is an example of. */
export const CASES = [
  ['the notes cannot be written', { stuck: { kind: 'book', stuck: 'The disk is full.' }, at }],
  ['a file of notes was broken', { trouble: 'Your notes of yesterday could not be read. The copy from 22 December is used, and the broken file is kept beside it.', at }],
  ['the first start gets everything', { hasData: false, sources: sources(() => ({ savedAt: null, loading: true })), getting: { label: 'Wiki jobs, 1.8 MB', done: 5, of: 21 }, at }],
  ['nothing came', { hasData: false, sources: sources(() => ({ savedAt: null, error: 'The site did not answer.' })), at }], ['nothing came, this PC is offline', { hasData: false, offline: true, sources: sources(() => ({ savedAt: null, error: 'x', offline: true })), at }],
  ['no internet', { offline: true, sources: sources(() => ({ error: 'x', offline: true })), at }], ['one site is down', { sources: sources(({ host }) => (host === 'uex' ? { error: 'The site did not answer.' } : {})), at }],
  ['three are', { sources: [...sources(() => ({ error: 'x' })), { name: 'cstoneItems', host: 'cstone', savedAt: T - 40 * HOUR, error: 'x' }], at }], ['two lists are still on their way', { sources: sources(({ name }) => (['gear', 'ranks'].includes(name) ? { savedAt: null, loading: true } : {})), at }], ['one list never came', { sources: sources(({ name }) => (name === 'jobs' ? { savedAt: null, error: 'x' } : {})), at }],
];
const page = (given) => () => h('div', { style: { position: 'relative', 'min-height': '260px' } }, lay(given));
const row = (area, open, counts = {}, more = {}) => () => h('div', { style: { position: 'relative', 'z-index': 0 } }, tabs({ kind: 'page', about: 'Pages', open, rows: AREAS.find((a) => a.id === area).tabs.map(([words, go]) => ({ id: words, words, go, count: counts[go[1].tab] })), ...more }));

export const show = () => {
  setNow(T);
  return [
    ...CASES.map(([title, told]) => [title, () => { const says = noteOf(told); return says ? notice(says, { try: none, save: none, read: none }) : h('p.quiet', 'nothing to say'); }]),
    ['tabs with the number of what is behind them', row('jobs', 'Open to you', { can: 175, near: 131, ask: 290, all: 699 })], ['tabs with a sign i at the end', row('mine', 'Scanner', {}, { end: info({ about: 'the scanner', title: 'The number', lines: ['It stands under the rock.'] }) })], ['the longest row of tabs', row('sell', 'Where I left things')],
    ['a page is on its way', page(STATES.wait())], ['a list comes for the first time', page(STATES.loading('gear prices'))], ['one thing comes', page(STATES.loading('star map', true))], ['a list could not be loaded', page(STATES.never('gear prices', none, none, 'The site did not answer.'))], ['a page broke', page(STATES.broken(new Error("Cannot read properties of null (reading 'name')"), none))], ['the start failed', page(STATES.failed(new Error('The notes are held by another program.'), none))],
    ['short notes, two at most', () => { for (const [words, more] of [['Written down.'], ['Goal “Buy a Cutlass Black” deleted.', { undo: none }], ['“Start up and leave the hangar” is done, and the 2 steps before it.', { button: { words: 'Not yet', go: none } }]]) toast(words, more); return h('p.quiet', 'at the lower right of the window'); }],
  ];
};
