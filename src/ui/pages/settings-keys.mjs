// The keys of the helper: which of them work while I am in the game? All seven in one card, each with what it does and "Change".
import { answer, buttons, card, few, h, main } from '../parts/index.mjs';
import { ask, beside, CAME, KEYS, keyRow, said, same, taken, tell } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'Keys of the helper';
export const load = (view) => ask(view);
export const live = same;

export function draw(view, d) {
  const now = view.settings.keys; const bad = taken(d); const own = Object.keys(KEYS).some((k) => now[k] !== CAME[k]);
  const rows = Object.fromEntries(Object.keys(KEYS).map((k) => [k, keyRow(view, d, k, k === 'scan' && !view.settings.hover ? { line: 'Works even while the panel is off.' } : {})]));
  const change = () => { const b = rows[bad[0] ?? 'scan'].querySelector('button'); b.focus(); b.click(); }; // the cap waits at once
  const back = async () => { const own = { ...now }; await view.call('setSettings', { keys: CAME }); view.again(); tell(view, 'keys', 'The seven keys are as they came.', { undo: async () => { await view.call('setSettings', { keys: own }); view.again(); } }); };
  return {
    ...beside(view, d, 'keys'), fill: true,
    right: [
      () => answer({ at: 'scene', level: 1, words: bad.length > 1 ? `${few(bad.length, true)} keys don't work` : bad.length ? `${said(now[bad[0]])} doesn't work` : 'All seven keys work',
        lines: [bad.length ? 'Another program already uses these keys, or they are not allowed.' : 'They work while you are in the game.'] }),
      () => main({ sign: 'keyboard', words: bad.length ? 'Pick another key' : 'Change a key', go: change }),
    ],
    cards: [
      () => card({ parts: [h('div', Object.values(rows))], link: { words: 'The keys inside this window', go: ['help', { tab: 'keys', now: 'helper' }] } }),
      own && (() => buttons([{ sign: 'undo', words: 'Back to the keys it came with', go: back }])),
    ],
  };
}
