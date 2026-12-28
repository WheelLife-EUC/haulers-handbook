// Loops of mining and salvage side by side: one row for each field, with the refinery and the shop that suit it best. What counts is an hour of it.
import { age, answer, button, card, h, link, main, note, num, pick, plural, sceneFor, table, tag, trip } from '../parts/index.mjs';
import { caution, flagged, leave } from './shared-danger.mjs';
import { goods, hourly, inRow, known, round, scu, start, times, toDig } from './shared-mine-loop.mjs';

export const title = ({ all }) => (all.what === 'mining' ? 'Which mining loops are there?' : 'Which salvage loops are there?');
export const lists = ['cargo', 'mining'];

const FIRST = 8; const SHIPS = 6;
export async function load(view) { const { what = 'mining', ship = null } = view.params; const [all, hand] = await Promise.all([view.call('digs', { what, ship }), view.call('followed')]); return { all, on: hand?.kind === 'dig' ? hand : null }; }
/** The search at the top finds an ore or a place in the list. */
export const find = (text, view, { all }) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return words.length ? all.rows.filter((r) => words.every((w) => `${goods(r, 9)} ${r.area.name} ${r.shop.short}`.toLowerCase().includes(w))).slice(0, 12).map((r) => ({ name: r.area.name, sign: r.what === 'mining' ? 'ore' : 'wreck', line: `${hourly(r)} an hour, ${goods(r)}`, address: toDig(r) })) : null; };

const heads = (what) => [
  { id: 'loop', words: 'Where', sort: 'up' }, { id: 'hour', words: 'An hour', side: 'right', sort: 'down' }, { id: 'profit', words: 'A round', side: 'right', sort: 'down', not: 'narrow' }, { id: 'time', words: 'Takes', side: 'right', sort: 'up', not: 'narrow' },
  { id: 'chance', words: what === 'mining' ? 'Spots with rocks' : 'Spots with wrecks', side: 'right', sort: 'down', not: 'narrow' }, { id: 'safe', words: 'Police', sort: 'up', not: 'narrow', spare: true }, { id: 'age', words: 'Prices', side: 'right', sort: 'down', not: 'narrow' },
];
const way = (r) => trip({ look: 'text', key: `round ${r.id}`, stops: [{ name: r.area.name }, r.station && { name: r.station.short }, !r.here && { name: r.shop.short }].filter(Boolean) });
function list({ all, on }, rows) {
  const top = Math.max(...rows.map((r) => r.perHour));
  return card({ key: 'loops', title: `All ${plural(rows.length, 'loop')}`, parts: [table({ about: all.what === 'mining' ? 'Mining loops' : 'Salvage loops', key: 'loops', sort: 'hour', first: FIRST, heads: heads(all.what), rows: rows.map((r) => ({ id: r.id, go: toDig(r), here: on?.id === r.id, cells: {
    loop: { words: way(r), value: r.area.name, line: flagged(r.marked, `${goods(r)}, in ${r.area.system}`) }, hour: { words: hourly(r), value: r.perHour, bar: r.perHour / top }, profit: { words: round(r), value: r.profit, line: `${scu(r.back)} SCU` }, time: { words: `~${num(r.minutes)} min`, value: r.minutes },
    chance: { words: r.area.chance ? `${num(Math.max(1, Math.round(r.area.chance)))} of 100` : 'not known', value: r.area.chance ?? 0 }, safe: { words: r.unsafe && tag('None', { sign: 'warn', tone: 'care' }), value: r.unsafe ? 1 : 0 }, age: { words: age(r.oldest, { how: 'row' }), value: r.oldest } } })) })] });
}

export function draw(view, d) {
  const { all, on } = d; const { what, ship, fill } = all; const mining = what === 'mining'; const scene = sceneFor({ kind: what });
  const kinds = () => pick({ about: 'Which work', key: 'what', value: what, onpick: (v) => view.set({ what: v === 'mining' ? null : v, ship: null, sys: null }), rows: [{ value: 'mining', words: 'Mining', sign: 'ore' }, { value: 'salvage', words: 'Salvage', sign: 'wreck' }] });
  const at = view.params.sys ?? (view.settings.system || 'all'); const rows = all.rows.filter((r) => at === 'all' || r.area.system === at); const systems = [...new Set(all.rows.map((r) => r.area.system))].sort((a, b) => ['Stanton', 'Pyro', 'Nyx'].indexOf(a) - ['Stanton', 'Pyro', 'Nyx'].indexOf(b));
  const where = () => systems.length > 1 && pick({ about: 'Loops in which star system', key: 'sys', value: at, onpick: (v) => view.set({ sys: v }), rows: [{ value: 'all', words: 'All star systems' }, ...systems.map((s) => ({ value: s, words: s }))] });
  if (!rows.length) return { scene, head: [() => answer({ words: 'No loop to show', rest: ship ? 'No field with a price for what lies there.' : 'The list of ships is not here yet.' }), () => inRow(kinds(), where(), leave(view, all.marks))], left: [() => main({ words: mining ? 'Where to mine' : 'Where wrecks are', sign: 'pin', go: ['mine', { tab: mining ? 'places' : 'wrecks' }] })] };
  const [best] = rows; const calm = rows.find((r) => !r.unsafe && r !== best && best.unsafe);
  const which = () => pick({ about: 'With which ship', key: 'ship', value: ship.id, onpick: (v) => view.set({ ship: v }), rows: all.ships.slice(0, SHIPS).map((s) => ({ value: s.id, words: s.name })) });
  return {
    scene, long: true, whole: true,
    head: [
      () => answer({ words: `${hourly(best)} aUEC an hour`, rest: `${mining ? 'Mine' : 'Scrape wrecks'} at ${best.area.spot} with a ${ship.name}${mining ? `, refine at ${best.station.short}` : ''} and sell at ${best.shop.short}. ${known(fill)}` }),
      () => inRow(kinds(), which()), () => inRow(h('span.quiet', 'Filling it takes me'), times(view, all)),
      () => inRow(where(), on && button({ words: 'Go on with your loop', kind: 'small', sign: 'route', key: 'go on', go: ['mine', { tab: 'loops', dig: on.id }] }), start(view, best, { words: 'Start the best one', key: 'best' }), calm && start(view, calm, { words: 'Start the best safe one', key: 'calm' }), leave(view, all.marks)),
      () => caution(best.marked),
    ],
    foot: [
      () => list(d, rows),
      () => note({ sign: 'clock', key: 'how', words: `Worked out, not measured: quantum travel, filling the hold (longer where ${mining ? 'rocks' : 'wrecks'} are rare) and ${num(all.stop)} min at each station. Fly a round with the helper and your own time counts.` }),
      () => note({ sign: 'info', key: 'what counts', words: mining ? 'It counts what lies in an average rock there. Pick the good rocks, and it is more. The refinery takes a fee, which counts only once you have paid one.' : 'It counts a hold full of RMC, the material scraped off hulls. No list says how much one wreck has.' }),
      () => !mining && link({ words: 'No wreck around? Buy a claim', sign: 'wreck', go: ['mine', { tab: 'claims' }] }),
    ],
  };
}
