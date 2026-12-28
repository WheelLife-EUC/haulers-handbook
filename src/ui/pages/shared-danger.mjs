// Places where the player was attacked: how one is marked, and what stands about it on the pages of runs, loops and places. Only what they marked themselves is known, see api/danger.js.
import { buttons, h, link, note, pick, plural, set, short, small, start, textField, toggle, when } from '../parts/index.mjs';

export const MARKED = ['places', { tab: 'danger' }];
export const HOW = [{ value: 'attacked', words: 'I was attacked' }, { value: 'killed', words: 'I was killed' }, { value: 'camping', words: 'Pirates were waiting' }];
const LONG = [{ value: 'days', words: 'Warn for 7 days' }, { value: 'keep', words: 'Warn for good' }];

export const undoMark = (view, id) => ({ undo: async () => { await view.call('dropDanger', id); view.again(); } });
/** The small window that marks one of these stops. */
export function markOne(view, stops, at) {
  const it = { stop: 0, how: 'attacked', words: '', long: 'days' }; const all = stops.filter((o, i) => stops.findIndex((x) => x.place === o.place && x.system === o.system) === i); const el = h('div.stack', { style: { display: 'grid', gap: '16px' } });
  const send = async () => { const { place, system, placeId = null, fromGame = false } = all[it.stop]; const got = await view.call('addDanger', { place, system, placeId, how: it.how, words: it.words, keep: it.long === 'keep', fromGame }); box.close(); view.again(); view.toast(`${got.short} is marked.`, undoMark(view, got.id)); };
  const one = (of, about, rows) => pick({ about, key: `mark ${of}`, value: it[of], rows, onpick: (v) => { it[of] = v; paint(); } });
  const paint = () => set(el, all.length > 1 && one('stop', 'Which place?', all.map((o, i) => ({ value: i, words: short(o) }))), one('how', 'What happened?', HOW), one('long', 'How long should it warn?', LONG), textField({ words: 'A few words, if you like', key: 'mark words', value: it.words, hint: 'two Cutlasses at the pads', onvalue: (v) => { it.words = v; }, onenter: (v) => { it.words = v; return send(); } }),
    buttons([{ words: 'Mark it', sign: 'warn', key: 'mark it', go: send }]), h('p.quiet', 'Only you see this. It stays on this PC.'));
  paint(); const box = small({ at, title: all.length > 1 ? 'Where was it?' : `What happened at ${short(all[0])}?`, content: el }); return box;
}
/** The quiet link that opens it. */
export const marker = (view, stops, words = 'Attacked there? Mark it') => { const all = stops.filter((o) => o?.place); return all.length > 0 && link({ words, sign: 'warn', key: 'mark a place', go: (e) => markOne(view, all, e.currentTarget) }); };

const said = (w) => `${w.words}${w.own ? ` (${w.own})` : ''}`;
const marks = (list) => [...new Map((list ?? []).filter((w) => w.kind === 'marked').map((w) => [w.id, w])).values()]; // each flight of a loop brings those of both its ends
/** What warns about a run or a loop, right where it is started. */
export const caution = (list) => marks(list).slice(0, 2).map((w) => note({ sign: 'warn', tone: 'bad', key: `marked ${w.id}`, words: `${said(w)}.` }));
/** The small line in a row of a list: with a marked stop it says that instead. */
export const flagged = (list, line) => { const [w] = marks(list); return w ? [line, ', ', h('b.bad', w.words.replace(/^You/, 'you'))] : line; };
/** The switch over a list. It is only there while some place is marked. */
export const leave = (view, count) => count > 0 && toggle({ words: `Leave out ${plural(count, 'place')} I marked`, key: 'leave out', on: view.settings.avoidMarked, onturn: async (avoidMarked) => { await view.call('setSettings', { avoidMarked }); view.again(); } });

const drop = async (view, id) => { const line = await view.call('dropDanger', id); view.again(); view.toast('Deleted.', { undo: async () => { await view.call('backDanger', line); view.again(); } }); };
export const keeps = (x) => (x.keep ? 'warns for good' : x.warns ? `warns until ${when(x.until)}` : 'no longer warns');
/** What can be done with a note. */
export const does = (view, x) => [{ words: x.keep ? 'Let it fade' : 'Keep for good', kind: 'small', key: `keep ${x.id}`, ear: `${x.keep ? 'Let it fade' : 'Keep for good'}: ${x.short}`, go: async () => { await view.call('setDanger', x.id, { keep: !x.keep }); view.again(); } }, { words: 'Delete', kind: 'small', key: `drop ${x.id}`, ear: `Delete the mark on ${x.short}`, go: () => drop(view, x.id) }];
/** On the page of a place: the note about it. */
export const aboutPlace = (view, x) => note({ sign: 'warn', tone: 'bad', key: 'marked here', words: `${x.said}${x.words ? ` (${x.words})` : ''}.`, line: `${start(keeps(x))}.`, buttons: does(view, x) });
