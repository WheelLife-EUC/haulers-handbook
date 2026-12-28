// What the two pages about mining and salvage loops share: where a loop lies, what an hour of it brings, and how long the player takes to fill the hold.
import { button, h, minutes, num, pick, rough } from '../parts/index.mjs';

export const loopsOf = (what, ship = null) => ['mine', { tab: 'loops', ...(what === 'salvage' && { what }), ...(ship && { ship }) }];
export const toDig = (r) => ['mine', { tab: 'loops', dig: r.id }];
export const hourly = (r) => rough(r.perHour, 1000);
export const round = (r) => rough(r.profit, 100);
export const scu = (n) => (n < 10 ? n.toFixed(1).replace(/\.0$/, '') : num(Math.round(n)));
export const goods = (r, most = 3) => r.goods.slice(0, most).map((g) => (g.name === 'Recycled Material Composite' ? 'RMC' : g.name)).join(', ');
export const flight = (n) => (n < 1 ? 'under a minute' : minutes(n));
const TIMES = [15, 30, 45, 60, 90, 120, 180];
/** Where the minutes for filling the hold come from. */
export const known = ({ minutes: n, by, rounds }) => ({ said: `You said ~${num(n)} min to fill it.`, flown: `Your last ${rounds > 1 ? `${num(rounds)} rounds` : 'round'} took ~${num(n)} min to fill it.`, guess: `~${num(n)} min to fill it is only a guess.` })[by];
/** The choice of these minutes. What they flew themselves counts again when they press the lit one once more. */
export const times = (view, { ship, fill }) => pick({ about: `Minutes to fill the ${ship.name}`, key: 'fill', value: String(fill.minutes), rows: [...new Set([...TIMES, fill.minutes])].sort((a, b) => a - b).filter((n) => n >= fill.minutes / 3 && n <= fill.minutes * 3).map((n) => ({ value: String(n), words: `${num(n)} min` })), onpick: async (v) => { await view.call('digMinutes', ship.id, Number(v)); view.again(); } });
export async function begin(view, r) {
  await view.call('setSettings', { strip: true }); const got = await view.follow({ kind: 'dig', id: r.id });
  if (got?.kind !== 'dig') return view.toast('This loop no longer pays.');
  if (view.params.dig === got.id) view.again(); else view.go(['mine', { tab: 'loops', dig: got.id }]);
}
export const inRow = (...parts) => h('div.row-of', { style: { display: 'flex', 'flex-wrap': 'wrap', gap: '12px 32px', 'align-items': 'center' } }, ...parts);
export const start = (view, r, more) => button({ kind: 'small', sign: 'route', go: () => begin(view, r), ...more });
