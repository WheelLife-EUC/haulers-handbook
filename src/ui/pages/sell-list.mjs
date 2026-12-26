// The two lists behind "What is it worth": all gear that shops buy, in three bands by what one piece brings, and all cargo by what one SCU gains.
import { age, answer, block, card, fold, howOld, kept, main, note, num, pick, plural, ranges, rows, sceneFor, short, stock, system, tag, toggle, trip, UNKNOWN, who } from '../parts/index.mjs';
import { at, BAND, findRow, finds, homely, onlyHere, plainSystem, reach, tells } from './shared-sell-thing.mjs';
import { leg } from './shared-sell-run.mjs';

const isCargo = (view) => view.params.list === 'cargo';
export const lists = ({ list }) => [list === 'cargo' ? 'cargo' : 'gear'];
export const title = (d, view) => (isCargo(view) ? 'All cargo' : 'All gear that shops buy');

export async function load(view) {
  if (!isCargo(view)) { const { rows, own } = await finds(view); return { gear: rows, own }; }
  const legal = view.settings.legalOnly !== false;
  const { rows, own } = homely(await view.call('cargo', reach(view)) ?? [], (x) => [x.sell, x.buy]); const cargo = rows.map(({ id, name, illegal, sell, buy, best, profit, profitAt }) => ({ id, name, illegal, sell, buy, best, profit, profitAt, group: sell && buy ? 'both' : sell ? 'only' : 'none' })).filter((x) => !legal || !x.illegal);
  const best = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, inOrder(cargo.filter((x) => x.group === g), g)])); const [dug] = best.only; const [won] = best.both;
  const lies = async (o) => { const p = await view.call('place', o.placeId); return { station: p?.kind === 'Station', behind: p?.moon ? p.planet : null }; }; const spot = ({ place, system }) => ({ place, system }); // for the picture of the two places
  const run = won?.profit > 0 && !!(await view.call('runs', { id: won.id, ...reach(view) })).best; // whether the own ship and money are enough for the cargo that is praised
  const [flown, ...ends] = won ? await Promise.all([view.call('flight', spot(won.buy), spot(won.sell)), lies(won.buy), lies(won.sell)]) : [null];
  return { ...best, legal, own, run, ends, flown: leg(flown) ?? null, ore: dug ? (await view.call('entry', dug.id))?.ore ?? null : null };
}

/** The search at the top finds what stands in the list, and says where. */
export function find(text, view, d) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return null; const has = (x) => words.every((w) => x.name.toLowerCase().includes(w));
  if (!isCargo(view)) return d.gear?.filter(has).map((x) => ({ name: x.name, sign: 'tag', line: x.band ? `${BAND[x.band].toLowerCase()}: ${num(x.price)} at ${x.short}, ${howOld(x.updatedAt, 'row')}` : `only an old report: ${num(x.last.price)}, ${howOld(x.last.updatedAt, 'row')}`, address: at(x.id) }));
  return Object.keys(GROUPS).flatMap((g) => d[g].filter(has).map((x) => ({ name: x.name, sign: 'cargo', line: g === 'both' ? (x.profit ? `buy and sell: +${num(x.profit)} on 1 SCU` : 'buy and sell: no gain right now') : g === 'only' ? `find or mine: ${num(x.sell.price)} for 1 SCU` : 'no buyer known', address: at(x.id) })));
}

export const draw = (view, d) => (isCargo(view) ? cargo(view, d) : gear(view, d));

// --- Gear ---
const FROM = { keep: '10,000 or more', slot: '1,000 or more', leave: 'under 1,000' };
const ELSE = 'elsewhere';

function gear(view, d) {
  const narrow = view.form === 'narrow'; const { place = null } = view.params; const loot = view.params.loot !== 'all'; const of = d.gear.filter((x) => !loot || x.lootable); const priced = of.filter((x) => x.band);
  const spots = [...Map.groupBy(priced, (x) => x.short)].map(([name, list]) => ({ value: name, words: name, count: list.length })).sort((a, b) => b.count - a.count); const tops = spots.slice(0, 4); const others = priced.length - tops.reduce((n, s) => n + s.count, 0); if (others > 0) tops.push({ value: ELSE, words: 'Elsewhere', count: others });
  const there = (x) => !place || (place === ELSE ? !tops.some((t) => t.value === x.short) : x.short === place); const shown = priced.filter(there); const in_ = (band) => shown.filter((x) => x.band === band); const [keep, slot, leave] = ['keep', 'slot', 'leave'].map(in_); const old = place ? [] : of.filter((x) => !x.band); const [top] = shown; const kinds = loot ? 'loot' : 'gear';
  const home = plainSystem(view, of.map((x) => x.system)); const line = (x) => findRow(view, x, (top ?? x).price, home); const list = (some, key, first) => rows({ key, about: BAND[key] ?? 'Only old reports', first, more: `${num(some.length - first)} more`, rows: some.map(line) });
  const none = `no shop${d.own ? ` in ${d.own}` : ''} is known to buy it`;
  const band = (some, key) => some.length > 0 && card({ title: BAND[key], key, number: num(some.length), unit: some.length === 1 ? 'kind' : 'kinds', line: `${FROM[key]} for one piece`, side: list(some, key, view.params.band === key ? Infinity : 4) });
  const say = place ? (top ? { words: `${plural(shown.length, 'find')} ${shown.length === 1 ? 'sells' : 'sell'} best ${place === ELSE ? 'elsewhere' : `at ${place}`}`, rest: `${top.name} brings the most, ${num(top.price)}` } : { words: 'Nothing you can find sells best there' }) : keep.length ? { words: `Take ${num(keep.length)} ${keep.length === 1 ? 'kind' : 'kinds'} of ${kinds} along`, rest: 'Leave most of the rest' } : slot.length ? { words: `${plural(slot.length, 'kind')} of ${kinds} ${slot.length === 1 ? 'is' : 'are'} worth a slot`, rest: 'Leave most of the rest' } : { words: `No shop${d.own ? ` in ${d.own}` : ''} pays much for ${kinds}` };
  return {
    scene: sceneFor({ kind: 'looting' }),
    head: [() => answer(say)],
    left: [
      () => (top || !place ? main({ sign: 'search', words: 'Look up what is in my hand', go: () => view.search('') }) : main({ words: 'Show all places', go: () => view.set({ place: null }) })),
      () => onlyHere(view, d.own),
      () => toggle({ words: 'Loot only', on: loot, key: 'loot', onturn: (on) => view.set({ loot: on ? null : 'all' }) }),
      () => { const list = pick({ about: 'Sells best at', key: 'place', look: narrow ? 'menu' : 'rows', free: !narrow, value: place, rows: narrow ? [{ value: null, words: 'All places' }, ...tops] : tops, onpick: (x) => view.set({ place: x }) }); return narrow ? list : block({ title: 'Sells best at', key: 'places', parts: list }); },
    ],
    right: [
      () => band(keep, 'keep'), () => band(slot, 'slot'),
      () => leave.length > 0 && fold({ words: BAND.leave, count: leave.length, gist: 'under 1,000', key: 'leave', open: view.params.band === 'leave' }, () => list(leave, 'leave', 14)),
      () => old.length > 0 && fold({ words: 'Only old reports', count: old.length, key: 'old', gist: place ? null : `Everything else: ${none}` }, () => rows({ key: 'old', about: 'Only old reports', first: 14, more: `${num(old.length - 14)} more`, rows: old.map((x) => ({ id: x.id, go: at(x.id), name: x.name, line: `${x.what}, ${short(x.last)}`, number: num(x.last.price), age: x.last.updatedAt, hint: tells(x) })) })),
      () => !place && !old.length && note({ sign: 'question', key: 'else', words: `Everything else: ${none}`, buttons: [{ words: 'Look it up', go: () => view.search('') }] }),
    ],
  };
}

// --- Cargo ---
const GROUPS = { both: 'Buy and sell', only: 'Find or mine, then sell', none: 'No buyer known' };
const inOrder = (list, group) => [...list].sort(group === 'both' ? (a, b) => (b.profit ?? -1) - (a.profit ?? -1) : group === 'only' ? (a, b) => !a.best - !b.best || b.sell.price - a.sell.price : (a, b) => (b.buy?.price ?? -1) - (a.buy?.price ?? -1) || a.name.localeCompare(b.name));

function cargo(view, d) {
  const narrow = view.form === 'narrow'; const group = GROUPS[view.params.group] ? view.params.group : 'both'; const of = d[group]; const [first] = of; const home = plainSystem(view, of.flatMap((x) => [x.sell?.system, x.buy?.system])); const stranger = !view.me.ship && !view.me.place;
  const mark = (x) => x.illegal && tag('illegal', { sign: 'forbidden', tone: 'bad' }); const far = (o) => o.system !== home && system(o.system); const most = view.form === 'tall' && !stranger ? 8 : 6;
  const lead = { both: () => ({ over: who({ picture: 'crate', name: first.name, sub: 'gains the most', tags: [mark(first)] }), number: num(first.profit), unit: 'aUEC on 1 SCU', lines: [age(first.profitAt, { look: 'full' })] }),
    only: () => ({ over: who({ picture: 'rock', name: first.name, sub: 'brings the most', tags: [mark(first)] }), number: num(first.sell.price), unit: 'aUEC for 1 SCU', lines: [age(first.sell, { look: 'full' }), `${num(of.length)} kinds you find or mine, then sell. Gems and rare ores come in far smaller amounts.`] }),
    none: () => ({ words: `Nobody is known to buy these ${num(of.length)} kinds`, lines: ['They may still be worth something to a goal, a trade or a blueprint'] }) }[group];
  const none = { words: of.length ? 'Nothing brings a gain right now' : `No cargo of that kind${d.own ? ` in ${d.own}` : ''}` };
  const press = group === 'only' ? main({ sign: 'ore', ...(d.ore ? { words: 'Show where to mine it', go: ['mine', { tab: 'ore', id: d.ore }] } : { words: 'Show what you can mine', go: ['mine', { tab: 'ores' }] }) }) : group === 'both' && first?.profit > 0 ? (d.run ? main({ sign: 'route', words: 'Show its best run', go: ['sell', { tab: 'runs', id: first.id, ...(view.params.everywhere && { everywhere: true }) }] }) : main({ sign: 'cargo', words: `Open ${first.name}`, go: at(first.id) })) : main({ sign: 'route', words: 'Show trade runs', go: ['sell', { tab: 'runs' }] });
  const order = kept('order', 'gain'); const sorted = group === 'both' && order.value === 'price' ? [...of].sort((a, b) => b.sell.price - a.sell.price) : of; const top = Math.max(0, ...of.map((x) => (group === 'both' || x.best ? x.sell.price : 0)));
  const gain = (x) => ({ id: x.id, go: at(x.id), name: [x.name, ' ', mark(x)], line: [`${num(x.buy.price)} to ${num(x.sell.price)} at ${short(x.sell)}`, far(x.sell)].filter(Boolean), low: x.profit ? x.buy.price : null, high: x.sell.price, words: x.profit ? `+${num(x.profit)}` : 'no gain now', age: x.profit ? x.profitAt : null });
  const brings = (x) => ({ id: x.id, go: at(x.id), name: x.name, marks: mark(x), line: [short(x.sell), far(x.sell)].filter(Boolean), number: num(x.sell.price), age: x.sell.updatedAt, bar: x.best ? x.sell.price / top : null });
  const unsold = (x) => ({ id: x.id, go: at(x.id), name: x.name, marks: mark(x), line: x.buy ? [`1 SCU costs ${num(x.buy.price)} at ${short(x.buy)}`, far(x.buy)].filter(Boolean) : UNKNOWN.sell, age: x.buy?.updatedAt ?? null });
  const long = { key: group, about: GROUPS[group], first: most, more: `${num(of.length - most)} more` };
  const list = () => (group === 'both' ? ranges({ ...long, from: 0, to: top, marks: [0, top], unit: ' aUEC', rows: sorted.map(gain) }) : rows({ ...long, rows: of.map(group === 'only' ? brings : unsold) }));
  const ball = (o) => o.place.split(', ').at(-1); // the planet or moon behind the comma
  const end = (o, says, { station, behind }) => ({ name: short(o), line: `${says} at ${num(o.price)}`, system: o.system, ...(station ? { sign: 'dock' } : { ball: ball(o), behind }) });
  const winner = () => card({ key: 'winner', size: 's', only: 'tall', title: 'Where to buy it', line: [`at ${short(first.buy)} in ${first.buy.system}`, stock(first.buy).replace(/^./, (c) => c.toUpperCase()), first.sell.system !== first.buy.system && `You sell it in ${first.sell.system}`].filter(Boolean), link: d.run ? { words: `Open ${first.name}`, go: at(first.id) } : null, side: trip({ look: 'worlds', key: 'worlds', about: `Buy at ${short(first.buy)}, sell at ${short(first.sell)}`, stops: [end(first.buy, 'buy', d.ends[0]), { ...end(first.sell, 'sell', d.ends[1]), minutes: d.flown?.minutes, jumps: d.flown?.jumps }] }) });
  return {
    scene: sceneFor(group === 'both' ? { system: first?.sell.system } : { kind: group === 'only' ? 'mining' : 'hauling' }), low: group !== 'both',
    left: [
      () => answer({ at: 'column', ...(first && (group !== 'both' || first.profit > 0) ? lead() : none) }), () => press, () => onlyHere(view, d.own),
      () => stranger && note({ sign: 'info', key: 'scu', words: 'SCU is the size of a cargo box, about 1.25 meters wide, deep and high.' }),
      () => pick({ about: null, key: 'group', look: narrow ? 'chips' : 'rows', value: group, rows: Object.entries(GROUPS).map(([value, words]) => ({ value, words, count: d[value].length })), onpick: (x) => view.set({ group: x === 'both' ? null : x }) }),
      () => toggle({ words: 'Show illegal cargo', on: !d.legal, key: 'illegal', onturn: async (on) => { await view.call('setSettings', { legalOnly: !on }); view.again(); } }),
    ],
    right: [() => group === 'both' && first?.profit > 0 && winner(), () => of.length > 0 && card({ title: { both: 'Gain on 1 SCU', only: 'What 1 SCU brings', none: 'No buyer known' }[group], key: 'list', parts: [group === 'both' && pick({ about: 'Order', key: 'order', value: order.value, rows: [{ value: 'gain', words: 'Most gain' }, { value: 'price', words: 'Best price' }], onpick: (x) => { order.value = x; view.redraw(); } }), list()].flat() })],
  };
}
