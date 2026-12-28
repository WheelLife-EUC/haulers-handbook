// What the two pages about trade loops share: the shops of a loop as one line, how long it is good for, and what speaks against it.
import { howOld, note, num, plural, rough, short, trip } from '../parts/index.mjs';
import { thinks } from './shared-sell-run.mjs';

export const LOOPS = ['sell', { tab: 'loops' }];
export const toLoop = (l) => ['sell', { tab: 'loops', loop: l.key }];
export const hourly = (l) => rough(l.perHour, 1000);
/** The shops in the order they are flown to, and the first one again at the end. */
export const round = (l, key = `round ${l.key}`) => trip({ look: 'text', key, stops: [...l.stops, l.stops[0]].map((o) => ({ name: short(o) })) });
export const goods = (l) => [...new Set(l.legs.map((x) => x.name))].join(', ');
export const lasts = (l) => (l.more ? `${num(l.holds)} or more` : num(l.holds));
/** What speaks against its flights, each kind once and the heaviest first. */
export function doubts(l, ship) {
  const all = l.legs.flatMap((x) => thinks(x, ship).filter((w) => !['money', 'unknown', 'high', 'stock', 'room'].includes(w.kind)));
  const heavy = (w) => (w.tone === 'bad' ? 0 : w.tone === 'care' ? 1 : 2);
  return [...new Map(all.toReversed().map((w) => [`${w.kind} ${w.words}`, w])).values()].toReversed().sort((a, b) => heavy(a) - heavy(b));
}
const unsafe = (l) => l.legs.some((x) => x.warnings.some((w) => w.kind === 'unsafe'));
/** Which loop suits somebody who wants it calm, of those that bring nearly as much: where nobody may shoot at them, and then the one that stays good for the most rounds. */
export function steadiest(rows) {
  const top = Math.max(...rows.map((l) => l.perHour));
  return rows.filter((l) => l.perHour >= 0.7 * top).sort((a, b) => unsafe(a) - unsafe(b) || b.holds - a.holds || a.unsure - b.unsure || b.perHour - a.perHour)[0] ?? null;
}
/** From now on its flights stand over the game, one after the other. Opens the first one. */
export async function begin(view, l) {
  const got = await view.follow({ kind: 'run', loop: l.key });
  if (!got?.loop) return view.toast('The first flight of this loop no longer pays.');
  view.go(['sell', { tab: 'runs', run: got.id }]);
}
export const where = ({ n, of, lap }) => (of < 2 ? `Round ${num(lap)}` : `Round ${num(lap)}, flight ${num(n + 1)} of ${num(of)}`);
export const flights = (l) => plural(l.legs.length, 'flight');
/** What the helper noticed about the loop they are at, from loopNews(): that it brings less now, or that another one brings more, with the press that changes over. */
export const newsNote = (view, got) => got && note({ sign: got.why === 'gone' || got.why === 'less' ? 'warn' : 'trade', tone: got.why ? 'care' : null, key: 'better loop', words: `${{ gone: 'This loop no longer pays.', less: `It brings only ${rough(got.now, 1000)} aUEC an hour now, ${rough(got.was, 1000)} when you began.`, low: 'Its shops run low.' }[got.why] ?? 'Another loop brings more now.'} ${got.to ? `Better: ${got.to.name}, ${rough(got.to.perHour, 1000)} an hour, prices ${howOld(got.to.oldest)}.` : 'No other loop fits now.'}`, buttons: got.to ? [{ words: 'Change over', sign: 'route', go: async () => { const now = await view.call('swapLoop'); if (!now) { view.toast('Prices have changed again. This loop is fine for now.'); return view.again(); } view.toast(`Your loop is now ${now.name}.`); view.go(now.kind === 'dig' ? ['mine', { tab: 'loops', dig: now.id }] : ['sell', { tab: 'runs', run: now.id }]); } }] : [] });
