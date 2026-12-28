// What brings the most money in the time I have? One row for every kind of work, trade, mining, salvage, jobs and the rest, with the same figures as on their own pages.
import { age, answer, block, button, buyAt, card, h, link, main, minutes, note, num, pick, plural, rough, sceneFor, short, table, tag, toggle } from '../parts/index.mjs';
import { follow, wayGo } from './shared-earn.mjs';
import { begin as beginLoop, toLoop } from './shared-sell-loop.mjs';
import { begin as beginDig, inRow, toDig } from './shared-mine-loop.mjs';
import { toShop } from './shared-ships.mjs';

export const title = 'What brings the most money now?';
export const lists = ['cargo', 'jobs'];
export const load = async (view) => view.call('bestMoney', { minutes: +view.params.time || null, all: view.params.show === 'all' });

const EVENING = 240;
const time = (n) => (n >= EVENING ? 'All evening' : minutes(n)); const within = (n) => (n >= EVENING ? 'an evening of 4 hours' : n === 60 ? 'an hour' : minutes(n));
const KIND = { loop: 'Trade loop', run: 'One trade run', gold: 'Gold run', mining: 'Mining loop', salvage: 'Salvage loop' };
const DIGS = ['mining', 'salvage']; const goods = (r) => (r.name === 'Recycled Material Composite' ? 'RMC' : r.name);
const name = (r) => KIND[r.kind] ?? r.name;
const where = (r) => (r.stops ? `${goods(r)}: ${r.stops.map((s) => s.short).join(', ')}` : DIGS.includes(r.kind) ? `${goods(r)}: ${r.field}, ${r.shop.short}` : r.kind === 'job' ? [r.type && `${r.type} job`, r.from].filter(Boolean).join(', ') : r.work ? r.work[0].toUpperCase() + r.work.slice(1) : null);
/** The page that knows everything about it. */
const page = (r) => (r.kind === 'loop' ? toLoop({ key: r.begin.loop }) : r.kind === 'run' || r.kind === 'gold' ? ['sell', { tab: 'runs', run: r.begin.id }] : DIGS.includes(r.kind) ? toDig(r.begin) : r.kind === 'job' ? ['jobs', { tab: 'job', id: r.begin.id }] : r.way ? wayGo({ id: r.way, kind: r.work }) : [r.go.screen, r.go.params]);
/** The ship they do not have, and where it is to be had. */
const hire = (r) => r.ship && !r.ship.mine && (r.rent ? `Rent a ${r.ship.name} at ${buyAt(r.rent)}, ${num(r.rent.price)} a day` : `You need a ${r.ship.name}${r.buy ? `, sold at ${buyAt(r.buy)}` : ''}`);
const SURE = { own: 'Your own rounds', timed: 'Your times, today\'s prices', prices: 'Worked out', files: 'The game\'s files', reports: 'Reported by players', guess: 'A guess' };

/** From now on it stands over the game, as its own page would do it. What needs a ship first leads to the shop. */
function start(view, r, more) {
  const ship = r.rent && !r.ship.mine; const go = async () => { if (r.kind === 'loop') return beginLoop(view, { key: r.begin.loop }); if (DIGS.includes(r.kind)) return beginDig(view, r.begin); await follow(view, r.begin); view.go(page(r)); };
  return ship ? button({ ...toShop(r.rent, r.ship.id, { rent: true }), kind: 'small', words: more.rent ?? `Rent the ${r.ship.name} first`, key: more.key }) : button({ kind: 'small', sign: 'route', go, ...more });
}

const heads = (n) => [
  { id: 'what', words: 'Work', sort: 'up' }, { id: 'hour', words: 'An hour', side: 'right', sort: 'down' }, { id: 'total', words: n >= EVENING ? 'In 4 h' : `In ${minutes(n)}`, side: 'right', sort: 'down' }, { id: 'round', words: 'A round', side: 'right', sort: 'down', not: 'narrow', spare: true },
  { id: 'takes', words: 'Takes', side: 'right', sort: 'up', not: 'narrow' }, { id: 'need', words: 'You need', side: 'right', sort: 'up', not: 'narrow' }, { id: 'risk', words: 'Danger', sort: 'up', not: 'narrow' }, { id: 'sure', words: 'How sure', sort: 'up', not: 'narrow' },
];
const range = ({ low, high }) => [rough(low), high > low * 1.02 && `to ${rough(high)}`]; const ORDER = Object.keys(SURE);
function cells(r) {
  const [hour, best] = range(r.reckoned ? r.hour : r.hour); const [round, most] = r.profit ? range(r.profit) : [null, null];
  return {
    what: { words: name(r), value: name(r), line: [where(r), hire(r) ?? (r.can === 'no' && (r.short ? `${num(r.short)} aUEC short` : r.lacks)), r.can === 'ask' && (r.check ? `Check first: ${r.check}` : 'Check first if it is open to you')].filter(Boolean).join('. ') },
    hour: { words: hour, value: r.hour.low, line: r.reckoned ? `worked out: ${rough(r.reckoned.low)}` : best }, total: { words: rough(r.total), value: r.total, line: r.once ? 'only once' : r.chain > 1 ? `${num(r.chain)} jobs, each once` : r.rent ? 'rent paid' : plural(r.rounds, 'round') },
    round: { words: round, value: r.profit?.low ?? null, line: most, none: 'not known' }, takes: { words: `~${num(Math.round(r.round))} min`, value: r.round, line: r.start >= 1 ? `and ${num(Math.round(r.start))} to get there${r.jumps ? ', with a jump' : ''}` : r.jumps ? 'and a jump to get there' : null },
    need: { words: r.need ? num(r.need) : r.need === 0 ? 'nothing' : null, value: r.need, none: 'not known', line: r.rent ? 'for the ship' : null }, risk: { words: r.riskName, value: r.risk, tone: r.risk > 3 ? 'care' : null, line: r.unsafe ? 'no police' : r.fight ? 'you fight' : null },
    sure: { words: SURE[r.sure], value: ORDER.indexOf(r.sure), line: r.sure === 'own' ? `${minutes(r.own.minutes)} of them` : r.oldest ? [r.sure === 'prices' && 'from prices, ', age(r.oldest, { how: 'row' })] : null },
  };
}
const list = (d) => card({ key: 'money', title: `The best of ${plural(d.rows.length, 'kind')} of work`, parts: [table({ about: 'What brings the most money', key: `money ${d.minutes}`, sort: 'total', first: 16, heads: heads(d.minutes), rows: d.rows.map((r) => ({ id: r.id, go: page(r), tone: r.can === 'no' ? 'dim' : null, cells: cells(r) })) })] });

export function draw(view, d) {
  const all = view.params.show === 'all'; const { top } = d; const calm = d.rows.filter((r) => r.can === 'yes' && r.risk < 3)[0];
  const times = () => pick({ about: 'Time you have', key: 'time', value: d.minutes, rows: d.times.map((n) => ({ value: n, words: time(n) })), onpick: (n) => view.set({ time: n }) });
  const every = () => toggle({ words: 'Also what I can\'t do yet', key: 'all', on: all, onturn: (on) => view.set({ show: on ? 'all' : null }) });
  const asks = () => d.ask && view.need({ [d.ask]: 'then trade counts here, too' });
  if (!d.rows.length) return { scene: 'space', head: [() => answer({ words: `Nothing fits into ${within(d.minutes)}`, rest: 'With more time there is more to do.' }), times, every], left: [asks, () => main({ words: 'Ways to earn', sign: 'coin', go: ['jobs', { tab: 'ways' }] })] };
  return {
    scene: sceneFor({ page: 'sell-runs' }), long: true, whole: true,
    head: [
      () => answer(top ? { over: `The most for ${within(d.minutes)}`, words: `${rough(top.hour.low)} aUEC an hour`, rest: `${name(top)}${where(top) ? `, ${where(top)}` : ''}${top.chain > 1 ? `, then ${plural(top.chain - 1, 'other job', 'other jobs')}` : ''}.` } : { words: 'Nothing is surely open to you', rest: 'Check first what the list says.' }),
      () => inRow(times(), every()), () => top && inRow(start(view, top, { words: 'Start the best one', key: 'best' }), calm && calm !== top && calm.id !== top.id && start(view, calm, { words: 'Start the best safe one', rent: calm.ship && `Best safe one: rent a ${calm.ship.name}`, key: 'calm', hint: `${name(calm)}, ${rough(calm.hour.low)} an hour` })), asks,
    ],
    foot: [() => list(d), () => d.long.length > 0 && note({ sign: 'clock', key: 'long', words: `Too long for that time: ${d.long.map((r) => `${name(r)}, ~${num(Math.round((r.start ?? 0) + r.round))} min`).join('; ')}.` }),
      () => note({ sign: 'info', key: 'how', words: `Whole rounds only${d.placed ? ', after the flight to the start where it is known' : '. The flight to the start is missing, as nobody told where you are'}. Your own rounds count from 30 minutes on. Where two numbers stand, the smaller one counts.` }),
      () => d.unpaid > 0 && link({ words: `${plural(d.unpaid, 'way')} without a known pay`, sign: 'list', go: ['jobs', { tab: 'ways' }] })],
  };
}
