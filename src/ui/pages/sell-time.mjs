// Prices over time: is this a good moment to sell, or is another place the better answer? Every mark is a report of a player with its own day, and what moved since yesterday stands beside it.
import { age, answer, bars, block, buttons, card, day, days, dots, facts, howOld, main, note, now, num, percent, pick, plural, reported, rough, rows, short, table, texts, way, wayTo } from '../parts/index.mjs';
import { leg, read } from './shared-sell-run.mjs';
import { at as worthOf } from './shared-sell-thing.mjs';

export const title = ({ it }) => (it?.name ? `Is this a good moment to sell ${it.name}?` : 'Prices over time');
export const lists = ['cargo'];

const DAY = 24 * 3600000; const SPANS = [['7', '7 days'], ['30', '30 days'], ['all', 'All']]; const DAYS = { 7: 7, 30: 30, all: null }; const isCargo = (id) => id.startsWith('commodity|');
export async function load(view) {
  const p = view.params; const held = read(view.settings.selling); const span = p.days in DAYS ? p.days : '30'; const ask = (id, side) => view.call('priceDays', id, { side, days: null, ...(p.everywhere && { guided: false }) });
  const [{ systems }, home, moved, sums] = await Promise.all([view.call('boot'), view.call('home'), view.call('moved'), held.length ? view.call('worthOf', held.map(({ id, scu }) => ({ id, amount: scu || 1 }))) : []]);
  // Without a thing in the address: the cargo on the list that brings the most, else the cargo looked at last, else what moved most.
  const [dearest] = sums.filter((s) => isCargo(s.id) && s.sum).sort((a, b) => b.sum - a.sum); const id = p.id ?? dearest?.id ?? view.lately?.().find((x) => isCargo(String(x.id)))?.id ?? moved[0]?.id ?? null;
  const own = [...new Set([id, ...held.map((x) => x.id), ...home.pins.map((x) => x.id)])].filter(Boolean).slice(0, 12); const names = await Promise.all(own.map(async (x) => { const w = await view.call('worth', x); return { id: x, name: w?.name, raw: w?.verdict === 'refine' }; }));
  // What was reported before the helper kept prices is asked for first, for the side that is shown: the chart counts with it.
  const both = () => (id ? Promise.all([ask(id, 'sell'), ask(id, 'buy')]) : Promise.all([ask(null, 'sell'), null])); const sideOf = ([sell, buy]) => (buy?.lines.length && (p.side === 'buy' || !sell.lines.length) ? 'buy' : 'sell');
  let got = await both(); const side = sideOf(got); const past = id ? await view.call('pricePast', id, { side, shop: p.shop ?? null }) : null; if (past?.got) got = await both(); const [sell, buy] = got;
  const { lines } = side === 'buy' ? buy : sell; const most = [...lines].sort((x, y) => (side === 'buy' ? x.price - y.price : y.price - x.price)).slice(0, 5); const ways = await Promise.all(most.map((l) => (view.me.place ? view.call('flight', { place: view.me.place.place, system: view.me.place.system }, { place: l.place, system: l.system }) : null)));
  return { now: most.map((l, i) => ({ placeId: l.placeId, short: l.short, system: l.system, price: l.price, updatedAt: l.updatedAt, way: ways[i] })), it: id && sell.name ? (side === 'buy' ? buy : sell) : null, both: !!(sell.lines.length && buy?.lines.length), side, span, past, mine: view.me.place?.system ?? systems[0], moved, fetched: home.ages?.cargo ?? null, own: names.filter((x) => x.name), refine: side === 'sell' && !!names.find((x) => x.id === id)?.raw, kept: sell.kept };
}
/** The search at the top finds a cargo for this page. */
export const find = async (text, view) => (await view.call('search', text, { limit: 6, kind: 'commodity' })).map((x) => ({ name: x.name, sign: 'clock', line: 'its prices over time', address: ['sell', { tab: 'time', id: x.id }] }));

const lasting = (n) => ['two', 'three', 'four', 'five', 'six', 'seven'][n - 2] ?? num(n); const about = (n) => rough(n, n >= 1000 ? 100 : 1); const round = (n) => (n == null ? null : n >= 1000 ? Math.round(n / 100) * 100 : n); // the line in the chart says the same number as the sentence
const when = (at) => { const today = new Date(now()).setHours(0, 0, 0, 0); return at >= today ? 'today' : at >= today - DAY ? 'yesterday' : `on ${day(at, false)}`; };
const HIGH = { sell: ['pays', 'pay'], buy: ['asks', 'ask'] };

export function draw(view, d) {
  const { it, both, side, kept } = d; if (!it) return blank(view, d);
  const p = view.params; const { best, lines, usual, next } = it; const cargo = isCargo(it.id); const buying = side === 'buy'; const [pays] = HIGH[side]; const tall = view.form === 'tall'; const narrow = view.form === 'narrow'; const move = () => whatMoved(view, d);
  const which = () => pick({ about: 'Prices of', key: 'which', look: 'menu', value: it.id, rows: [...d.own.map((x) => ({ value: x.id, words: x.name })), { value: '', words: 'Another thing' }], onpick: (id) => (id ? view.go(['sell', { tab: 'time', id }]) : (view.redraw(), view.search(''))) });
  const common = { scene: 'space', about: about_(kept), thing: { id: it.id, kind: cargo ? 'commodity' : 'item', name: it.name } };
  if (!best && !lines.length) {
    const late = !cargo && view.missing('gear'); const words = late === 'coming' ? 'The gear prices are on their way' : late ? 'The gear prices could not be loaded' : 'No sell reports';
    return { ...common, left: [which, () => answer({ at: 'column', words, rest: late === 'coming' ? 'This page fills in by itself.' : late ? null : 'Pick something that shops buy.' }), () => !late && main({ words: 'Look up something else', sign: 'search', go: () => view.search('') }), tall && move], third: tall ? null : [move] };
  }

  // --- The answer ---
  const top = best ?? lines[0]; const named = (o) => (o.system === d.mine ? short(o) : `${short(o)} in ${o.system}`); const there = top.here && view.me.live ? 'here' : `at ${named(top)}`; const lasts = !next ? null : `Of ${num(next.of)} prices as ${it.now} as this, ${num(next.lower) === '0' ? 'none' : num(next.lower)} fell with the next report.`;
  const often = `It usually ${pays} ${about(usual)} there`; const peak = lines.every((l) => (buying ? l.price >= top.price : l.price <= top.price)); // a dearer place in another star system may stand in the chart
  const say = { high: ['High now', there, buying ? `${often}.` : lasts ? `${often}. ${lasts}` : `${often}, so it may not last.`], low: ['Low now', there, buying || !peak ? `${often}.` : `${often}, and no other place pays more now.`],
    ordinary: [`An ordinary day for ${it.name}`, `${there}${peak ? ' is the best price, and' : ','} ${top.price === usual ? '' : 'close to '}what it usually ${pays}`, null] }[it.now] ?? [`The best price for ${it.name}`, there, 'Too few reports to say whether that is a good price.'];

  const seen = () => age(top.updatedAt, { look: 'full' });

  // --- The chart: one line at a time, because a line between two shops would show a price that nobody pays ---
  // What moved in these two days stands first, else the place of the answer.
  const own = lines.find((l) => l.placeId === top.placeId && l.short === short(top)); const lead = !lines[0].change || now() - lines[0].change.at > 2 * DAY ? own ?? lines[0] : lines[0]; const first = [...new Set([lead, own, ...lines])].filter(Boolean).slice(0, 3);
  const picked = p.shop === 'all' ? null : lines.find((l) => l.short === p.shop) ?? lead; const chips = picked && !first.includes(picked) ? [...first.slice(0, 2), picked] : first;
  const long = now() - it.oldest; const span = DAYS[d.span] * DAY < long ? d.span : 'all'; const spans = SPANS.filter(([v]) => (v === 'all' ? long > 7 * DAY : DAYS[v] * DAY < long)); // no span longer than what is kept
  const reports = lines.flatMap((l) => l.marks.flatMap((m) => [...new Set([m.at, m.until])].map((at) => ({ at, price: m.price, shop: l.short })))); const quiet = d.fetched == null ? 0 : now() - d.fetched;
  const { change } = picked ?? {}; const prices = lines.map((l) => l.price); const few = `${num(Math.min(...prices))} to ${num(Math.max(...prices))}`;
  const says = !picked ? `${plural(lines.length, 'place')} ${lines.length === 1 ? pays : HIGH[side][1]} ${few}.${it.across ? ` Usual is ${about(it.across)}.` : ''}`
    : [change ? `${picked.short} ${change.after > change.before ? 'rose' : 'fell'} from ${num(change.before)} to ${num(change.after)} ${when(change.at)}.` : `${picked.short} ${pays} ${num(picked.price)}, ${reported(picked.updatedAt)}.`, picked.usual && picked !== own && `It usually ${pays} ${about(picked.usual)}.`].filter(Boolean).join(' ');
  const chart = () => (it.reports < 2 ? note({ sign: 'clock', key: 'one report', words: `No price of ${it.name} is saved from another day yet.` }) : card({ key: 'chart', title: `${it.name}, the last ${lasting(Math.max(2, DAYS[span] ?? Math.round(long / DAY)))} days`, parts: [
    (both || spans.length > 0) && buttons([both && pick({ about: 'Side', key: 'side', look: 'chips', value: side, rows: [{ value: 'sell', words: 'Selling' }, { value: 'buy', words: 'Buying' }], onpick: (v) => view.set({ side: v === 'buy' ? v : null, shop: null }) }),
      spans.length > 0 && pick({ about: 'How far back', key: 'span', look: 'chips', value: span, rows: spans.map(([value, words]) => ({ value, words })), onpick: (v) => view.set({ days: v === '30' ? null : v }) })].filter(Boolean)),
    days({ reports, from: DAYS[span] && now() - DAYS[span] * DAY, high: { tall: 390, wide: 300, narrow: 220 }[view.form], shop: picked?.short ?? null, usual: round(picked ? picked.usual : it.across), breaks: it.versions.map((v) => ({ at: v.at, words: String(v.name).replace(/^(\d+\.\d+)\.0$/, '$1') })), silent: quiet > 12 * 3600000 ? `No new reports for ${plural(Math.floor(quiet / 3600000), 'hour')}` : null, words: says }),
    lines.length > 1 && pick({ about: 'Whose line', key: 'shop', look: 'chips', value: picked?.short ?? 'all', rows: [...chips.map((l) => ({ value: l.short, words: named(l) })), { value: 'all', words: lines.length === 2 ? 'Both places' : `All ${num(lines.length)} places` }], onpick: (v) => view.set({ shop: v === lead.short ? null : v }) }),
  ] }));

  // The best places side by side with what was reported of them: from where to where the price went, and how much they had or took.
  const listed = [...new Set([...d.now.map((o) => lines.find((l) => l.placeId === o.placeId && l.short === o.short)), picked])].filter(Boolean); const known = listed.some((l) => l.stock); const again = listed.some((l) => l.reports > 1); const flown = (l) => d.now.find((o) => o.placeId === l.placeId && o.short === l.short)?.way ?? null;
  const span_ = (l) => { const all = l.marks.map((m) => m.price); const [low, high] = [Math.min(...all), Math.max(...all)]; return low === high ? { words: l.reports > 1 ? 'always the same' : null, value: 0 } : { words: `${num(low)} to ${num(high)}`, value: high - low }; };
  const held = (l) => (!l.stock ? { words: null, none: 'not known', value: null } : l.stock.usual == null ? { words: l.stock.low === l.stock.high ? num(l.stock.low) : `${num(l.stock.low)} to ${num(l.stock.high)}`, value: l.stock.low } : { words: `~${num(l.stock.usual)}`, value: l.stock.usual, line: l.stock.low === l.stock.high ? null : `${num(l.stock.low)} to ${num(l.stock.high)}` });
  const places = () => listed.length > 1 && card({ key: 'places now', title: buying ? 'What the best places ask now' : 'What the best places pay now', parts: [table({ about: 'The best places now', key: 'now', sort: false, heads: [{ id: 'place', words: 'Place', sort: false }, { id: 'price', words: 'For 1 SCU', side: 'right', sort: buying ? 'up' : 'down' }, again && { id: 'span', words: 'Went from, to', side: 'right', sort: 'down', spare: true }, known && { id: 'held', words: buying ? 'Usual stock, SCU' : 'Usual room, SCU', side: 'right', sort: 'down' }, again && { id: 'reports', words: 'Reports', side: 'right', sort: 'down', spare: true }].filter(Boolean),
    rows: listed.map((l) => { const there = flown(l); const near = there?.here || l.short === (view.me.place && short(view.me.place)); return { id: `${l.placeId} ${l.short}`, here: near && view.me.live, tone: l === own ? 'best' : null, go: () => view.set({ shop: l.short }), cells: { place: { words: named(l), value: l.short, line: near ? (view.me.live ? 'here' : 'where you were') : way(leg(there), 'row') || null }, price: { words: num(l.price), value: l.price, line: age(l.updatedAt, { how: 'row' }) }, span: span_(l), held: held(l), reports: { words: num(l.reports), value: l.reports } } }; }) })],
    link: lines.length > listed.length ? { words: `All ${plural(lines.length, 'place')}`, go: worthOf(it.id, { places: side }) } : null });
  // Report by report how much there was: the price hardly moves, the shelf does, and that decides whether a run fills the hold.
  const shelf = () => { const s = picked?.stock; if (!s || s.reports < 2) return null; const last = s.amounts.slice(-6).reverse(); return card({ key: 'shelf', title: `${buying ? 'In stock' : 'Room'} at ${picked.short}`, line: `${num(s.low)} to ${num(s.high)} SCU in ${num(s.reports)} reports${s.usual != null ? `, mostly around ${num(s.usual)}` : ''}.`, parts: [bars({ look: 'rows', key: 'shelf', about: 'Report by report', rows: last.map((x, i) => ({ id: `${x.at} ${i}`, name: howOld(x.at, 'ago'), value: x.amount, number: x.amount ? `${num(x.amount)} SCU` : 'none', tone: i ? 'plain' : 'best' })) })] }); };
  const older = () => { const { past } = d; if (!past?.asked) return null; return past.coming ? note({ sign: 'clock', key: 'older', words: 'Older reports are on their way.' }) : past.error && !past.got ? note({ sign: 'clock', key: 'older', words: 'The price site did not answer, so only what is kept on this PC stands here.' }) : null; };

  return {
    ...common,
    left: [
      which,
      () => d.refine && facts([{ sign: 'refinery', words: 'Refine it first, that brings more', go: worthOf(it.id) }], { key: 'refine' }), // the same line as over the places that buy it raw
      () => answer({ at: 'column', words: say[0], number: num(top.price), unit: [cargo ? 'for 1 SCU' : 'each', ...(narrow ? ['\u2003', seen()] : [])], rest: say[1], lines: narrow ? [] : [say[2], seen()].filter(Boolean) }), // in the small window the button has to be in view, too
      () => main({ words: wayTo(top, 'Show the shop'), sign: 'route', go: ['way', { place: top.place, system: top.system, placeId: top.placeId, [buying ? 'buy' : 'sell']: it.id }] }),
      () => narrow && say[2] && texts([say[2]]),
      tall && move,
    ],
    third: tall ? null : [move], right: tall ? null : [chart], cards: [tall && chart, older, places, shelf, () => habit(kept)].filter(Boolean),
  };
}
const about_ = ({ since }) => ({ ...ABOUT, lines: [...ABOUT.lines, since != null && `Kept on this PC since ${day(since, false)}.`].filter(Boolean) });
const ABOUT = { about: 'old prices', title: 'Where the old prices come from', lines: ['Every mark is a price that a player reported on that day.', 'The reports since the newest version of the game come from the price site, for the best five places and the one you press. The helper keeps what it has seen, on this PC, for a year.', 'Nobody knows the price of tomorrow, so this page names none.'] };

/** What the newest reports changed since yesterday: what the player has or watches first, then the largest change. */
function whatMoved(view, { moved, kept, past }) {
  if (kept.lost && !moved.length) return note({ sign: 'clock', key: 'moved', words: 'The old prices could not be read, so this page starts anew today.' });
  if (!moved.length) return note({ sign: 'clock', key: 'moved', words: !kept.reports ? (past?.got ? 'Come back tomorrow, then you see here what moved since today.' : 'Prices are kept from now on. Come back tomorrow, then you see here what moved.') : ['Nothing moved since yesterday.', kept.fresh.reports > 0 && `All ${num(kept.fresh.reports)} new reports name the same price as before.`].filter(Boolean).join(' ') });
  const first = view.form === 'tall' ? 5 : 3;
  return block({ title: 'What moved since yesterday', key: 'moved', parts: [rows({ about: 'What moved since yesterday', key: 'moved', first, more: moved.length > first ? `${num(moved.length - first)} more` : null,
    rows: moved.map((m) => ({ id: `${m.id} ${m.short} ${m.side}`, name: m.name, sign: m.share > 0 ? 'arrowup' : 'arrowdown', line: `${m.side === 'buy' ? 'to buy at ' : ''}${m.short}, ${num(m.before)} to ${num(m.after)}`, number: `${m.share > 0 ? '+' : '−'}${percent(Math.abs(m.share))}`, age: m.at, go: ['sell', { tab: 'time', id: m.id, ...(m.side === 'buy' && { side: 'buy' }), shop: m.short }] })) })] });
}
/** How often a new report names another price at all. That says where to look: at the places, or at the days. */
function habit({ ofTen }) {
  if (ofTen == null) return null;
  return card({ key: 'habit', title: ofTen >= 6 ? 'Look for a better place, not for a better day' : 'Prices change with most reports', parts: [dots(ofTen, 10, `${num(ofTen)} of 10 new reports name the same price as before.`)] });
}
/** Nobody said whose prices: nothing is on the list, and nothing moved. */
const blank = (view, d) => ({ scene: 'space', about: about_(d.kept), left: [
  () => answer({ at: 'column', words: view.params.id ? 'That is not in the list of prices' : 'Whose prices do you want to see?', rest: 'Look up a cargo, then you see whether its price is high today.' }), () => main({ words: 'Look up a cargo', sign: 'search', go: () => view.search('') }), () => whatMoved(view, d),
] });
