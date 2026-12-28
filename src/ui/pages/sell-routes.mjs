// All good trade runs side by side: those that stay in one star system, and those that go to another one. Each with what it brings, what it costs, what is on the shelf and how much room the buyer has.
import { age, answer, button, card, h, main, note, num, pick, plural, short, sceneFor, table, tag, way } from '../parts/index.mjs';
import { about, asks, number, pill, whole } from './shared-sell-runs.mjs';
import { driven, thinks, toRun } from './shared-sell-run.mjs';
import { flagged, leave } from './shared-danger.mjs';

export const title = 'Which trade runs are there?';
export const lists = ['cargo'];

const FIRST = 8; // rows of each table at first. The rest stands behind one press
export async function load(view) {
  const p = view.params;
  const [all, starts, flown] = await Promise.all([view.call('allRuns', { id: p.id ?? null, start: p.start ?? null, scu: number(p.scu), money: number(p.money) }), p.start ? view.call('starts') : [], view.call('boot')]);
  return { all, systems: flown.systems, told: p.start ?? null, start: p.start ?? null, around: !!starts.find((s) => s.name === p.start)?.around, name: p.id ? all.rows[0]?.name ?? (await view.call('worth', p.id))?.name ?? null : null };
}
const fits = (text) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return (r) => words.length > 0 && words.every((w) => `${r.name} ${short(r.from)} ${short(r.to)}`.toLowerCase().includes(w)); };
/** The search at the top finds a cargo or a place in the list. */
export const find = (text, view, { all }) => all.rows.filter(fits(text)).slice(0, 12).map((r) => ({ name: r.name, sign: 'crate', line: `${num(r.profit)} profit, ${short(r.from)} to ${short(r.to)}`, address: toRun(r, view.params) }));

const HEADS = [
  { id: 'cargo', words: 'Cargo', sort: 'up' }, { id: 'from', words: 'Buy at', sort: 'up', not: 'narrow' }, { id: 'to', words: 'Sell at', sort: 'up', not: 'narrow' }, { id: 'profit', words: 'Profit', side: 'right', sort: 'down' }, { id: 'pay', words: 'You pay', side: 'right', sort: 'up', not: 'narrow' },
  { id: 'stock', words: 'In stock', side: 'right', sort: 'down', none: 'not known', not: 'narrow' }, { id: 'room', words: 'Room', side: 'right', sort: 'down', none: 'not known', not: 'narrow' }, { id: 'flight', words: 'Flight', side: 'right', sort: 'up', none: 'not known', not: 'narrow', spare: true }, { id: 'doubts', words: 'Think twice', sort: 'up', not: 'narrow', spare: true }, { id: 'age', words: 'Reported', side: 'right', sort: 'down', not: 'narrow' },
];
function list(view, d, all, { key, title, line }) {
  const top = Math.max(...all.map((r) => r.profit)); const narrow = view.form === 'narrow'; const end = (o) => ({ words: short(o), value: short(o), line: `${num(o.price)} each, ${o.system}` });
  return card({ key, title, line, parts: [table({ about: title, key, sort: 'profit', first: FIRST, heads: HEADS, rows: all.map((r) => { const doubts = thinks(r, d.all.with.ship?.name); return { id: r.key, go: toRun(r, view.params), cells: {
    cargo: { words: r.name, value: r.name, line: flagged(r.warnings, narrow ? `${short(r.from)} to ${short(r.to)}` : `${num(r.scu)} SCU${r.illegal ? ', illegal' : ''}`) }, from: end(r.from), to: end(r.to),
    profit: { words: num(r.profit), value: r.profit, bar: r.profit / top, line: `${num(r.profit / r.scu)} a SCU` }, pay: { words: num(r.cost), value: r.cost },
    stock: r.from.stock == null ? {} : { words: num(r.from.stock), value: r.from.stock }, room: r.to.demand == null ? {} : { words: num(r.to.demand), value: r.to.demand }, flight: whole({ flight: r.flight }),
    doubts: { words: doubts.length > 0 && tag(num(doubts.length), { sign: doubts[0].sign, tone: doubts[0].tone }), value: doubts.length }, age: { words: age(r.oldest, { how: 'row' }), value: r.oldest } } }; }) })] });
}

export function draw(view, d) {
  const { all } = d; if (all.ask) return asks(view, all);
  const p = view.params; const { with: means } = all; const at = p.sys ?? (view.settings.system || 'all'); const pads = all.rows.filter((r) => p.pads || !r.tight.length); const rows = pads.filter((r) => at === 'all' || r.from.system === at);
  const inside = rows.filter((r) => r.from.system === r.to.system); const between = rows.filter((r) => r.from.system !== r.to.system); const from = at === 'all' ? '' : ` from ${at}`;
  const best = Math.max(0, ...pads.map((r) => r.profit)); const top = (s) => Math.max(...pads.filter((r) => s === 'all' || r.from.system === s).map((r) => r.profit)); const known = d.systems.filter((s) => top(s) > 0);
  const systems = () => known.length > 1 && pick({ about: 'Buy in which star system', key: 'sys', value: at, onpick: (v) => view.set({ sys: v }), rows: [{ value: 'all', words: 'All star systems' }, ...known.map((s) => ({ value: s, words: s }))] });
  const tools = () => pill(view, d);
  const one = () => button({ words: 'Pick the best one for me', kind: 'small', sign: 'route', key: 'the best', go: ['sell', { tab: 'runs' }] });
  if (means.scu === 0 || means.money === 0) { // no run can fit, so the filters would not help
    const [words, rest, go] = means.scu === 0 ? [means.ship ? `Your ${means.ship.name} has no room for cargo` : 'You need room for cargo', 'Choose another ship, or rent one that carries cargo.', { words: 'Ships that carry cargo', sign: 'ship', go: ['ships', { work: 'hauling' }] }] : ['You need some money to trade', 'A job pays before you spend anything.', { words: 'Jobs for you', sign: 'job', go: ['jobs', { tab: 'can' }] }];
    return { scene: sceneFor({ page: 'sell-runs' }), left: [() => answer({ at: 'column', words, rest }), () => main(go)] };
  }
  if (!rows.length) return { scene: sceneFor({ page: 'sell-runs' }), head: [() => answer({ words: 'No run fits', rest: best > 0 ? `Nothing${from} brings a profit now.` : `Nothing fits with ${num(means.scu)} SCU and ${num(means.money)} aUEC.` }), systems, tools, () => leave(view, all.marks)], left: [() => main({ words: 'Pick the best one for me', sign: 'route', go: ['sell', { tab: 'runs' }] })] };
  return {
    scene: sceneFor({ page: 'sell-runs' }), long: true, whole: true, about: about({ drive: all.pace?.drive, own: all.pace?.own, ship: means.ship?.name ?? null }),
    head: [
      () => answer({ words: `${plural(rows.length, 'trade run')} that pay${rows.length === 1 ? 's' : ''}`, rest: `${means.ship ? `In your ${means.ship.name}: ` : ''}${num(means.scu)} SCU and ${num(means.spend)} aUEC${means.spend < means.money ? ', so that a fifth of your money stays' : ''}.` }),
      () => h('div.row-of', { style: { display: 'flex', 'flex-wrap': 'wrap', gap: '12px 32px', 'align-items': 'center' } }, systems(), tools(), one(), leave(view, all.marks)),
    ],
    foot: [
      () => (inside.length ? list(view, d, inside, { key: 'inside', title: at === 'all' ? `In one star system: ${num(inside.length)}` : `Inside ${at}: ${num(inside.length)}`, line: 'You stay in the star system where you buy.' }) : note({ sign: 'info', key: 'none inside', words: `Nothing brings a profit inside ${at === 'all' ? 'one star system' : at} now.` })),
      () => (between.length ? list(view, d, between, { key: 'between', title: `To another star system${from}: ${num(between.length)}`, line: 'You jump to another star system. The minutes don\'t count the jump itself.' }) : note({ sign: 'info', key: 'none between', words: `Nothing${from} brings a profit in another star system now.` })),
    ],
  };
}
