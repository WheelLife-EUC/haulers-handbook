// What is saved: what does the helper keep, and how do I get rid of it? One row for each kind, with its size and one button that asks first, in its own row.
import { and, answer, button, bytes, card, day, fold, h, kept, main, note, num, plural, rows, sure } from '../parts/index.mjs';
import { ask, asker, beside, forgetKey, same, tell, trouble } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'What is saved';
export const load = (view) => ask(view);
export const live = same;

const TOLD = { money: 'money', crime: 'CrimeStat', ship: 'ship', place: 'place', sessions: 'last sessions', cargo: 'cargo in your ship', trades: 'your trade log', stores: 'what it read in your storage' };
/** What the rows say and ask: the name, what is in it, the button, the question with its two answers, and what is said afterwards. */
const WORDS = {
  damaged: { name: 'A damaged copy of your notes', press: 'Delete', asks: "Delete this copy? This can't be undone.", yes: 'Delete it', no: 'Keep it', after: 'The damaged copy was deleted.' },
  notes: { name: 'Your notes', line: 'goals, ranks, finished jobs, timers, what you left where, marked places, split money with the names', press: 'Delete', asks: 'Delete your goals, ranks, finished jobs, timers, marked places, split money and what you left where? The helper then knows nothing about you.', yes: 'Delete my notes', no: 'Keep them', after: 'Your notes were deleted.', gone: 'deleted', none: 'nothing yet', back: 'Your notes are back.' },
  told: { name: 'What the game told', press: 'Delete', yes: 'Delete it', no: 'Keep it', after: 'What the game told was deleted.', none: 'nothing' },
  key: { name: 'The passphrase', press: 'Forget', asks: 'Forget it? The helper then stops listening until you paste one again.', yes: 'Forget it', no: 'Keep it', none: 'none' },
  seen: { name: 'Prices you saw at kiosks and in shops', line: 'for a week, with the shop, and for a day a picture of each if you share', press: 'Delete', asks: "Delete them? This can't be undone.", yes: 'Delete them', no: 'Keep them', after: 'The prices you saw were deleted.', none: 'nothing yet' },
  share: { name: 'Your codes for UEX', press: 'Forget', asks: 'Forget them? The helper then sends nothing until you paste them again.', yes: 'Forget them', no: 'Keep them', after: 'The codes are forgotten.', none: 'none' },
  settings: { name: 'Your settings', press: 'Reset', asks: 'Set everything back to how it came, keys and look too?', yes: 'Reset', no: 'Keep them', after: 'Your settings are as they came.', gone: 'reset', none: 'as they came', back: 'Your settings are back.' },
  lists: { name: 'Lists from the sites', line: 'prices, shops, jobs, ships. They come back by themselves.', press: 'Delete', asks: 'Delete the lists? The helper gets them again, which takes about half a minute.', yes: 'Delete the lists', no: 'Keep them', after: 'The lists were deleted. The helper gets them again.', none: 'nothing yet' },
  pages: { name: 'Guides and pages you opened', press: 'Delete', asks: 'Delete them? They are loaded again when you open them.', yes: 'Delete them', no: 'Keep them', after: 'The pages were deleted.', none: 'nothing yet' },
  prices: { name: 'Prices of earlier days', press: 'Delete', asks: "Delete them? This can't be undone.", yes: 'Delete them', no: 'Keep them', after: 'The prices of earlier days were deleted.', none: 'nothing yet' },
};

export function draw(view, d) {
  const { saved, game, sources } = d; const asks = kept('asks', null); const back = kept('back to', null); const undone = trouble(sources); const stuck = saved.find((r) => r.stuck);
  const open = (kind) => () => { asks.value = kind; view.redraw(); };
  const close = (kind) => () => { asks.value = null; back.value = kind; view.redraw(); };
  const restore = (kind) => async () => { await view.call('restore', kind); view.again(); tell(view, kind, WORDS[kind].back); };
  const go = (kind) => async () => {
    asks.value = null; back.value = kind; if (kind === 'key') await forgetKey(view); else await view.call('forget', kind);
    view.again(); if (kind !== 'key') tell(view, kind, WORDS[kind].after, WORDS[kind].back ? { undo: restore(kind) } : {});
  };
  const press = (r, words, then) => asker(back, r.kind, button({ kind: 'small', key: `do ${r.kind}`, words, ear: `${words}: ${WORDS[r.kind].name}`, go: then }));
  const row = (r) => {
    const w = WORDS[r.kind]; const there = r.kind === 'damaged' || r.count > 0; const told = and((r.what ?? []).map((k) => TOLD[k] ?? k)); if (!w) return null;
    const question = r.kind === 'told' ? `Delete ${told}, and all noted amounts? This can't be undone.` : r.kind === 'lists' && undone ? `${undone.words}. Delete the lists now, and ${undone.until}.` : w.asks;
    const size = r.restorable ? `${w.gone} ${day(r.restorable - 7 * 24 * 36e5)}` : !there ? w.none : r.kind === 'damaged' ? day(r.at) : r.kind === 'told' ? plural(r.count, 'thing') : r.kind === 'seen' ? plural(r.count, 'price') : r.kind === 'share' ? 'locked' : r.kind === 'key' ? (game.kept === false ? 'only until the helper closes' : 'locked') : r.of > r.count ? `${num(r.count)} of ${num(r.of)} are here` : bytes(r.bytes);
    if (asks.value === r.kind) return { id: r.kind, name: w.name, drawn: sure({ words: question, yes: w.yes, no: w.no, go: go(r.kind), close: close(r.kind) }) };
    return { id: r.kind, name: w.name, line: r.kind === 'told' ? told : w.line, number: h('span.quiet', size), button: r.restorable ? press(r, 'Undo', restore(r.kind)) : there ? press(r, w.press, open(r.kind)) : null };
  };
  const order = ['damaged', 'notes', 'told', 'key', 'seen', 'share', 'settings', 'lists', 'pages', 'prices']; const shown = order.map((kind) => saved.find((r) => r.kind === kind)).filter((r) => r && (!['prices', 'seen', 'share'].includes(r.kind) || r.count > 0));
  return {
    ...beside(view, d, 'saved'), fill: true,
    right: [
      () => answer({ at: 'scene', level: 1, words: stuck ? `Your ${stuck.kind === 'settings' ? 'settings' : 'notes'} can't be saved` : 'Everything is in one folder on this PC', lines: [stuck ? `${stuck.stuck} What you change now is lost when the helper closes.` : `${saved.some((r) => r.kind === 'share' && r.count) ? 'Only prices you send yourself leave this PC.' : 'None of it leaves this PC.'} Copy the folder to keep it safe.`] }),
      () => (stuck ? main({ sign: 'again', words: 'Try again', go: () => view.again() }) : main({ sign: 'folder', words: 'Open the folder', go: () => view.call('openFolder') })),
    ],
    cards: [
      () => card({ parts: [rows({ about: 'What is saved', key: 'saved', look: view.form === 'wide' ? 'one' : 'tall', rows: shown.map(row) })] }),
      asks.value !== 'lists' && saved.some((r) => r.kind === 'lists' && r.count) && (() => note({ sign: 'question', words: 'The helper shows nonsense?', buttons: [{ words: 'Delete the lists', go: open('lists') }] })),
      () => fold({ words: 'Take the helper off this PC' }, () => h('p', 'Close the helper and delete its folder. Everything it saved is in there, the locked passphrase too. If you made a shortcut on your desktop, delete that as well. If no other program listens to your game, set "Game Telemetry" back to "No" in its options.')),
    ],
  };
}
