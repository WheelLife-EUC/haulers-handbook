// The last sessions of play: one line on Home when one is over, and the list under About you. What an hour of it brought is worked out, so it is always "about".
import { block, buttons, h, note, num, rows, small, span, start, when } from '../parts/index.mjs';
import { splitThis } from './shared-split.mjs';

const FIRST = 3; // so many stand there at first
const inside = (work) => (/^[A-Z][a-z]/.test(work) ? work[0].toLowerCase() + work.slice(1) : work);
const earned = ({ earned: sum }) => (sum > 0 ? `${num(sum)} aUEC earned` : sum < 0 ? `${num(-sum)} aUEC lost` : 'nothing earned');
/** With only one kind of work there is nothing it could be the best of. */
const bestOf = ({ best: b }) => b && `${b.of > 1 ? `Best: ${inside(b.work)}` : b.work}, about ${num(b.perHour)} an hour`;

export const lastSession = (view, x) => x && note({
  sign: 'coin', key: 'session', words: `Your last session: ${span(x.played)}, ${earned(x)}`, line: bestOf(x),
  buttons: [{ words: 'Show me', key: 'show session', go: ['progress', { tab: 'you', part: 'sessions' }] }, { words: 'Got it', key: 'session seen', go: async () => { await view.call('setSessionAway', x.began); view.again(); } }],
});

/** All of one session: what each kind of work brought, and what was spent. */
function whole(view, x, at) {
  const time = (a) => [a.played >= 60000 && span(a.played), a.before >= 60000 && `${span(a.before)} the time before`].filter(Boolean).join(' and ');
  const line = (a) => (a.key === 'other' ? 'What fits no work you followed.' : [start(time(a)), a.perHour && `about ${num(a.perHour)} an hour`].filter(Boolean).join(', ') || null);
  const box = small({ at, title: `${when(x.began)}, ${span(x.played)}`, content: [rows({ about: 'What it brought', key: 'session', rows: [
    ...x.acts.map((a) => ({ id: a.key, name: start(a.work), line: line(a), number: num(a.got) })),
    x.spent > 0 && { id: 'spent', name: 'Spent', line: 'Ships, gear, fuel and cargo of no run you followed.', number: num(x.spent) },
    x.cargo > 0 && { id: 'cargo', name: 'Cargo not sold yet', line: 'What you paid for it. It counts when you sell it.', number: num(x.cargo) },
  ].filter(Boolean) }), h('p.quiet', 'Worked out from your money, the job you tracked and what you followed here.'),
    x.earned > 0 && buttons([{ words: 'Split it with others', kind: 'small', sign: 'people', key: 'split it', go: () => { box.close(); return splitThis(view, x.earned); } }])].filter(Boolean) });
}
/** `asked`: they came for this list, so it says why there is none. */
export const sessionList = (view, all, asked) => (all.length > 0 || asked) && block({ title: 'Your last sessions', parts: rows({
  about: 'Your last sessions', key: 'sessions', first: FIRST, empty: 'None yet. One stands here after you have played with the helper connected to the game.',
  rows: all.map((x) => ({ id: x.began, go: (e) => whole(view, x, e.currentTarget), name: `${when(x.began)}, ${span(x.played)}`, line: [bestOf(x), x.spent > 0 && `${num(x.spent)} spent`].filter(Boolean).join('; ') || null, number: num(x.earned), unit: 'aUEC' })),
}) });
