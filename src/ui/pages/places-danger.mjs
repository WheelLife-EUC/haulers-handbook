// The places the player marked because they were attacked there, with what each note says and how long it warns.
import { answer, buttons, card, chooser, main, note, num, plural, rows, sceneFor, small, start, toggle } from '../parts/index.mjs';
import { does, keeps, markOne } from './shared-danger.mjs';

export const title = 'Places I marked';
export const lists = ['places'];
export const every = 600; // how long ago it was
export const load = async (view) => ({ d: await view.call('dangers'), here: view.me.place ?? null });

export function draw(view, { d, here }) {
  const live = d.rows.filter((x) => x.warns); const places = new Set(live.map((x) => x.placeId ?? x.place)).size;
  const find = async (q) => (q ? [{ name: null, rows: (await view.call('places', { q, limit: 8 })).rows.map((p) => ({ id: p.id, name: p.name, line: [p.around, p.system].filter(Boolean).join(', '), place: [p.name, p.around].filter(Boolean).join(', '), system: p.system })) }] : []);
  const choose = (e) => { const at = e.currentTarget; const box = small({ at, title: 'Which place was it?', content: chooser({ words: 'Place', key: 'which place', find, onpick: (p) => { if (!p.place) return; box.close(); markOne(view, [{ place: p.place, system: p.system, placeId: p.id }], at); } }) }); };
  const row = (x) => ({ id: x.id, sign: 'warn', tone: x.warns ? 'bad' : null, name: x.short, line: `${start(x.said)}${x.words ? ` (${x.words})` : ''}, ${keeps(x)}`, go: ['places', { tab: 'place', id: x.placeId ?? x.place }], button: buttons(does(view, x)) });
  return {
    scene: sceneFor({ page: 'places-list' }), about: { about: 'marked places', title: 'What a mark does', lines: ['Runs, loops and rounds that stop at a marked place say so, and so does the step over the game.', `A mark warns for ${num(d.days)} days, unless you keep it for good.`, 'The helper knows only what you marked. It never knows what happens to other players.'] },
    left: [
      () => answer({ at: 'column', words: places ? `${plural(places, 'place')} to watch out for` : d.rows.length ? 'No mark warns any more' : 'No place marked yet', rest: d.rows.length ? 'Only what you marked yourself. Nobody tells the helper about other players.' : 'Were you attacked somewhere? Mark the place, and runs that stop there warn you.' }),
      () => main({ words: 'Mark a place', sign: 'warn', key: 'mark', go: choose }),
      () => here && !here.at && !here.near && !d.rows.some((x) => x.warns && x.place === here.place) && buttons([{ words: 'Mark where I am now', kind: 'small', sign: 'pin', key: 'mark here', go: (e) => markOne(view, [{ place: here.place, system: here.system, fromGame: !!view.me.live }], e.currentTarget) }]),
      () => toggle({ words: 'Leave out places I marked', key: 'leave out', line: d.avoid ? 'Lists of runs and loops skip them.' : 'Now they only warn.', on: d.avoid, onturn: async (avoidMarked) => { await view.call('setSettings', { avoidMarked }); view.again(); } }),
      () => !d.rows.length && note({ sign: 'info', key: 'after an attack', words: 'When you go down while the game is connected, the message here has a button for it too.' }),
    ],
    cards: [() => d.rows.length > 0 && card({ key: 'marks', title: 'Your marks', parts: rows({ about: 'Your marks', key: 'marks', first: 10, rows: d.rows.map(row) }) })],
  };
}
