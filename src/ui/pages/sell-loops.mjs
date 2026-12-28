// Trade loops side by side: from shop to shop with cargo on every flight, and back to where it began. What counts is an hour of it, not the single run.
import { age, answer, button, card, h, main, note, num, pick, plural, sceneFor, short, table, tag } from '../parts/index.mjs';
import { asks } from './shared-sell-runs.mjs';
import { caution, flagged, leave } from './shared-danger.mjs';
import { begin, doubts, flights, goods, hourly, lasts, round, steadiest, toLoop } from './shared-sell-loop.mjs';

export const title = 'Which trade loops are there?';
export const lists = ['cargo'];

const FIRST = 8;
export async function load(view) { const [all, { systems }, hand] = await Promise.all([view.call('loops', {}), view.call('boot'), view.call('followed')]); return { all, systems, on: hand?.loop ? hand : null }; }
/** The search at the top finds a cargo or a shop in the list. */
export const find = (text, view, { all }) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return words.length ? all.rows.filter((l) => words.every((w) => `${goods(l)} ${l.stops.map(short).join(' ')}`.toLowerCase().includes(w))).slice(0, 12).map((l) => ({ name: l.stops.map(short).join(', '), sign: 'trade', line: `${hourly(l)} an hour, ${goods(l)}`, address: toLoop(l) })) : null; };

const HEADS = [
  { id: 'loop', words: 'Loop', sort: 'up' }, { id: 'hour', words: 'An hour', side: 'right', sort: 'down' }, { id: 'profit', words: 'A round', side: 'right', sort: 'down', not: 'narrow' }, { id: 'time', words: 'Takes', side: 'right', sort: 'up', not: 'narrow' },
  { id: 'need', words: 'You need', side: 'right', sort: 'up', not: 'narrow' }, { id: 'lasts', words: 'Good for', side: 'right', sort: 'down', not: 'narrow' }, { id: 'doubts', words: 'Think twice', sort: 'up', not: 'narrow', spare: true }, { id: 'age', words: 'Reported', side: 'right', sort: 'down', not: 'narrow' },
];
function list(view, d, rows) {
  const top = Math.max(...rows.map((l) => l.perHour)); const ship = d.all.with.ship?.name;
  return card({ key: 'loops', title: `All ${plural(rows.length, 'loop')}`, parts: [table({ about: 'Trade loops', key: 'loops', sort: 'hour', first: FIRST, heads: HEADS, rows: rows.map((l) => { const bad = doubts(l, ship); return { id: l.key, go: toLoop(l), here: d.on?.loop.key === l.key, cells: {
    loop: { words: round(l), value: l.stops.map(short).join(' '), line: flagged(l.legs.flatMap((x) => x.warnings), `${goods(l)}, in ${l.system}`) }, hour: { words: hourly(l), value: l.perHour, bar: l.perHour / top }, profit: { words: num(l.profit), value: l.profit, line: flights(l) }, time: { words: `~${num(l.minutes)} min`, value: l.minutes },
    need: { words: num(l.need), value: l.need }, lasts: { words: lasts(l), value: l.holds, line: l.holds === 1 && !l.more ? 'round' : 'rounds' }, doubts: { words: bad.length > 0 && tag(num(bad.length), { sign: bad[0].sign, tone: bad[0].tone }), value: bad.length }, age: { words: age(l.oldest, { how: 'row' }), value: l.oldest } } }; }) })] });
}
const HOW = (all) => `Worked out, not measured: quantum travel, automatic loading and its fee, and ${num(all.stop.other)} min at each station for landing and the kiosk, ${num(all.stop.City)} in a city.`;
const GOOD = '"Good for" counts the rounds until a shop runs low if nobody fills it up. Shops do fill up again, but nobody reports how fast.';

export function draw(view, d) {
  const { all } = d; if (all.ask) return asks(view, all);
  const { with: means } = all; const at = view.params.sys ?? (view.settings.system || 'all'); const rows = all.rows.filter((l) => at === 'all' || l.system === at); const scene = sceneFor({ page: 'sell-runs' }); const known = d.systems.filter((s) => all.rows.some((l) => l.system === s));
  const systems = () => known.length > 1 && pick({ about: 'Loops in which star system', key: 'sys', value: at, onpick: (v) => view.set({ sys: v }), rows: [{ value: 'all', words: 'All star systems' }, ...known.map((s) => ({ value: s, words: s }))] });
  const runs = { words: 'All trade runs', sign: 'list', go: ['sell', { tab: 'routes' }] };
  if (!rows.length) return { scene, head: [() => answer({ words: 'No loop fits', rest: all.rows.length ? `No loop pays in ${at} now.` : `No loop pays with ${num(means.scu)} SCU and ${num(means.money)} aUEC. A single run may.` }), systems, () => leave(view, all.marks)], left: [() => main(runs)] };
  const [best] = rows; const calm = steadiest(rows); const start = (l, more) => button({ kind: 'small', sign: 'route', go: () => begin(view, l), ...more });
  return {
    scene, long: true, whole: true,
    head: [
      () => answer({ words: `${hourly(best)} aUEC an hour`, rest: `That is ${best.stops.length > 2 ? 'a round' : 'to and fro'} in ${best.system}, the best of ${plural(rows.length, 'loop')} ${means.ship ? `for your ${means.ship.name}` : ''} with ${num(means.scu)} SCU and ${num(means.spend)} aUEC. You carry cargo on every flight and end where you began.`.replace(/ {2,}/g, ' ') }),
      () => h('div.row-of', { style: { display: 'flex', 'flex-wrap': 'wrap', gap: '12px 32px', 'align-items': 'center' } }, systems(), d.on && button({ words: 'Go on with your loop', kind: 'small', sign: 'route', key: 'go on', go: ['sell', { tab: 'runs', run: d.on.id }] }), start(best, { words: 'Start the best one', key: 'best' }), calm && calm !== best && start(calm, { words: 'Start the steadiest one', key: 'calm', hint: `${hourly(calm)} an hour, good for ${lasts(calm)} rounds` }), leave(view, all.marks)),
      () => caution(best.legs.flatMap((x) => x.warnings)),
    ],
    foot: [() => list(view, d, rows), () => note({ sign: 'clock', key: 'how', words: HOW(all) }), () => note({ sign: 'info', key: 'good for', words: GOOD })],
  };
}
