// What updates by itself: does this fill in without me, from where, and when did it last? One line for each thing, out of the one table in src/api/auto.js, and what one has to open or switch on for it.
import { answer, buttons, card, howOld, note, num, ownKeys, rows } from '../parts/index.mjs';
import { ask, beside, named, same } from './shared-settings.mjs';

export const title = 'What updates by itself';
export const every = 60;
export async function load(view) { const [d, auto] = await Promise.all([ask(view), view.call('auto')]); return { ...d, auto }; }
export const live = same;

const GROUPS = [['game', 'From the game'], ['screens', 'When you open its screen'], ['sites', 'From the sites']];
const often = ({ hours, patch }) => `${hours % 24 ? `every ${num(hours)} hours` : hours === 24 ? 'once a day' : `every ${num(hours / 24)} days`}${patch ? ' and with a new patch' : ''}`;
/** What it takes, in one line. A thing that is switched off says so in its place. */
const how = (r, keys) => (r.hours ? `Comes ${often(r)}` : r.key ? `${r.how.replace('the key for reading', ownKeys(keys[r.key]).join(' + '))}` : r.how);
const last = (r) => (r.off ? 'off' : r.live ? 'now' : r.at == null ? 'not yet' : howOld(r.at, 'ago'));

export function draw(view, d) {
  const { auto } = d; const s = view.settings;
  const turn = (name) => async () => { if (name === 'game' && !d.game.key) { view.go(['settings', { tab: 'game' }]); return; } await view.call('setSettings', { [name]: true }); view.again(); };
  const row = (r) => ({ id: r.id, name: r.name, go: r.go, line: [r.failed ? 'The last try failed, the old list stays' : how(r, s.keys)].filter(Boolean), number: last(r), ...(r.off && r.off !== 'game' && { button: { words: 'Switch on', ear: `Switch on, ${r.name}`, go: turn(r.off) } }) });
  const group = ([id, words]) => () => card({ key: `auto ${id}`, title: words, parts: [rows({ about: words, key: `auto ${id}`, rows: auto.rows.filter((r) => r.group === id).map(row) })] });
  const talks = auto.live ? 'The game tells the helper right now.' : auto.on ? 'The game is not running or not answering, so what it told last stays.' : 'The game is not connected, so only the lists do that now.';
  return {
    ...beside(view, d, 'auto'),
    right: [
      () => answer({ at: 'scene', level: 1, words: 'This updates by itself', lines: [talks] }),
      () => !auto.on && note({ sign: 'plug', words: 'Money, place and ship fill in by themselves once the game is connected.', buttons: [{ words: d.game.key ? 'Listen to the game' : 'Connect the game', key: 'connect', go: turn('game') }] }),
    ],
    cards: [...GROUPS.map(group), () => buttons([{ words: 'How old each list is', kind: 'small', sign: 'globe', go: ['settings', { tab: 'data' }] }])],
  };
}

/** Each thing by its name, then everything else in Settings. */
export function find(text, view, data) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); const mine = (data?.auto.rows ?? []).filter((r) => words.length && words.every((w) => r.name.toLowerCase().includes(w))).map((r) => ({ name: r.name, sign: 'again', line: `last ${last(r)}`, address: r.go }));
  const found = [...mine, ...named(text)]; return found.length ? found : { rows: [], none: 'Nothing here is called that.' };
}
