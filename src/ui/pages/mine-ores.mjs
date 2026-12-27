// Which ore to look for: price times how often it turns up, because a price alone misleads. Quantainium pays most, but of fifty rocks only one is Quantainium.
import { UNKNOWN, a, age, and, answer, bars, block, button, buttons, card, empty, h, howOld, inline, link, main, note, num, rough, rows, short, start, system, table, toggle, way, who, withKeys } from '../parts/index.mjs';
import { ALL, HOW, KINDS, SCU, allOf, chart, choice, easier, filters, finds as findsIn, firstTrip, flown, goThere, noPrice, often, onOrAt, onScanner, points, rockMap, skyOf, spotName, spotOf } from './shared-mine-1.mjs';
import { follow, overGame } from './shared-earn.mjs';
import { counted } from './shared-mine-2.mjs';

export const title = (d) => (d.how === 'plants' ? 'Which plant is worth picking?' : d.how === 'ship' ? 'Which ore is worth looking for?' : 'Which gem is worth looking for?');
export const lists = ['mining'];
const ROWS = { ship: 7, plants: 3 }; const FEW = 4; // rows after the answer, and how many of them stand in a narrow place, or have their name on the map
const TIERS = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const WAYS = { roc: 'roc-mining', hand: 'hand-mined-gems', plants: 'plants-for-rayari' };

const OVER = { ship: 'ship-mining-rented', roc: 'roc-mining' }; // the card leads to the same rocks, as long as the page is about the star system they are in

const at = (s) => s && { id: s.areaId, name: s.area, place: s.place, system: s.system, share: s.share, hot: s.hot, ...flown(s) };
const lean = (r) => ({ key: r.key, name: r.name, share: r.share, value: r.value, explodes: !!r.volatility, gem: r.gem, hold: r.hold, full: r.full, price: r.best && { price: r.best.price, updatedAt: r.best.updatedAt, short: r.best.short, system: r.best.system }, other: r.other ?? null, spot: at((r.go?.share ?? -1) >= (r.spot?.share ?? -1) ? r.go ?? r.spot : r.spot), go: at(r.go) }); // the place that boils only where it really holds more

export async function load(view) {
  const { how, system: where, asks } = await choice(view); const open = view.params.all != null; const every = view.params.all === 'every';
  const lists = await Promise.all(KINDS.map((k) => view.call('rockWorth', k, asks))); const all = Object.fromEntries(KINDS.map((k, i) => [k, lists[i].map(lean)])); const rows = all[how]; const [top] = rows;
  const [on, more, known, elsewhere, learn] = await Promise.all([view.call('followed'), top ? view.call('ore', top.key, asks ? { system: asks } : {}) : null, open ? view.call('ores', { system: asks }) : [], asks && rows.some((r) => !r.price) ? view.call('rockWorth', how, '') : [], WAYS[how] ? view.call('coachWay', WAYS[how]) : null]);
  const abroad = new Map(elsewhere.map(lean).map((r) => [r.key, r])); for (const r of rows) if (!r.price) { const x = r.other ?? abroad.get(r.key)?.price; r.other = x && x.system !== asks ? { ...x, gem: abroad.get(r.key)?.gem ?? null } : null; } // who buys it in another star system, where nobody here does
  const found = more?.found.find((f) => f.areaId === top.go?.id); const near = top?.go?.system ?? asks; const groups = (more?.found ?? []).filter((f) => f.cMax > 1);
  return {
    on: on?.kind === 'earn' && on.id === OVER[how],
    how, system: where, open, every, rows, counts: Object.fromEntries(KINDS.map((k) => [k, all[k].length])), pool: KINDS.flatMap((k) => (every || k === how ? all[k].map((r) => ({ ...r, how: k })) : [])), names: KINDS.flatMap((k) => all[k].map(({ key, name, price, share, spot }) => ({ key, name, how: k, price, share, spot }))),
    known: Object.fromEntries(known.map((o) => [o.key, { raw: o.rawPrice, rawAt: o.rawAt, number: o.signature, tier: o.tier }])), other: (!top?.price && top?.other) || null,
    top: more && { tier: more.tier, number: found?.signature ?? more.signature, group: [found?.cMin ?? 1, found?.cMax ?? 1], type: found?.type ?? null, places: found?.places ?? [], groups: groups.length ? [Math.min(...groups.map((f) => f.cMin)), Math.max(...groups.map((f) => f.cMax))] : null },
    first: how === 'roc' ? firstTrip(learn) : null, learn: learn && { need: learn.need?.total ?? null, oldest: learn.need?.oldest ?? null, things: (learn.need?.things ?? []).map((x) => x.name), at: learn.need?.place ? short(learn.need.place) : null, pick: learn.steps.find((s) => /to pick it/.test(s)) ?? null },
    map: open || !top ? null : await chart(view, near, rows.slice(0, 8).flatMap((r) => [r.go, r.spot]).filter((s) => s?.system === near).map((s) => [s.place, null])),
  };
}

const EACH = { hand: 'a gem', plants: 'a plant' }; const SHORT = { ship: 'ship', roc: 'ROC', hand: 'by hand', plants: 'plant' };
/** "Aaron Halo, under 1 min" */
const near = (s) => [spotOf(s.place, s.name), way(s, 'row')].filter(Boolean).join(', ');
const oreAt = (key) => ['mine', { tab: 'ore', id: key }];
const refined = (how) => (how === 'ship' ? 'for 1 SCU, refined' : 'for 1 SCU');
const told1 = (how) => ['aUEC for 1 ', SCU(), how === 'ship' && ', refined'].filter(Boolean);

export function draw(view, d) {
  const { how, rows: all, top: more, learn } = d; const mine = HOW[how]; const [top] = all; const wide = d.system === ALL; const priceless = !!view.missing('cargo'); const chips = filters(view, d, d.counts);
  if (!top) return { scene: skyOf(d.system), left: [...chips, () => empty({ at: 'column', words: 'Nothing is listed for this choice yet', main: !wide && main({ words: 'Show all systems', sign: 'globe', go: () => view.set({ system: ALL }) }) })] };
  const go = top.go; const each = EACH[how]; const told = !!view.me.place; const flies = told && go?.minutes != null; const each1 = (r) => (each && r.gem != null ? { number: rough(r.gem), unit: `aUEC ${each}` } : r.price ? { number: num(r.price.price), unit: `aUEC ${refined(how)}` } : null);
  const chance = go && often(go.share); const finds = go && (chance ? `${start(chance)} ${chance.startsWith('1 ') ? 'finds is it' : 'finds'}` : null);
  const lies = go && `${onOrAt(more?.type)} ${spotName(flies ? spotOf(go.place, go.name) : go.name)}`; const rest = !go ? 'where it turns up is not known' : chance ? `${findsIn(chance)} ${lies}` : `it lies ${lies}, how often is not known`; const pays = each1(top);
  /** The place that holds more of it, but boils: it is no answer, and said beside it. */
  const richer = () => { const s = top.spot; return go && s && s.id !== go.id && often(s.share) && [`Also on ${spotOf(s.place, s.name)}`, way(s, 'row')].filter(Boolean).join(', ') + `: ${findsIn(often(s.share))}, but ${s.hot ? 'hot, wear heat gear' : 'farther'}.`; };
  const says = () => answer({ at: 'column', over: who({ picture: mine.picture, name: top.name, sub: view.form === 'narrow' ? mine.by : more?.tier && a(`${more.tier} ${mine.one}`) }), ...(pays ? { ...pays, unit: / SCU/.test(pays.unit) ? told1(how) : pays.unit, rest: points(start(rest)) } : { words: start(rest) }), lines: [inline([go && wide && system(go.system), go && way(go), top.price && age(top.price, { look: 'full' })].filter(Boolean)), richer(), !top.price && !priceless && `${UNKNOWN.sell}${wide ? '' : ` in ${d.system}`}`, d.other && `${d.other.short} in ${d.other.system} pays ${num(d.other.price)} for 1 SCU.`] });
  const openIt = { sign: mine.sign, words: `Open ${top.name}`, go: oreAt(top.key) }; const mapped = !told && how !== 'hand' && go;
  const lead = () => (flies || mapped ? goThere(view, { go, name: go.name, places: more?.places.length <= 5 ? more.places : [go.place], system: go.system, title: top.name }, d.map) : main(openIt)); const learnIt = { sign: 'help', words: 'Which tool do I need?', go: ['mine', { way: WAYS.hand }] };
  const leads = flies && OVER[how] && go.system === view.me.place.system && top.price && !top.explodes;
  const beside = () => buttons([leads && overGame(view, d.on && !!view.settings.strip, () => follow(view, { kind: 'earn', id: OVER[how] })), (flies || mapped) && button({ ...openIt, key: 'open' }), !told && how === 'hand' && button({ ...learnIt, key: 'tool' })]); const easy = go && easier(d.first, { place: go.place, name: go.name, system: go.system });

  const unsold = (r) => (r.other ? `${each && r.other.gem != null ? rough(r.other.gem) : `${num(r.other.price)}${each ? ' for 1 SCU' : ''}`} in ${r.other.system}` : `${UNKNOWN.sell}${wide ? '' : ` in ${d.system}`}`);
  const rate = (r) => (priceless ? r.share : each ? r.gem : r.price?.price) ?? null; /* a bar is the number beside it */ const head = priceless ? 'how often' : each ?? refined(how); const next = all.slice(1); const room = next.slice(0, (ROWS[how] ?? FEW) - (view.guided || counted(view) ? 1 : 0)); const shown = room.length > 3 ? room.slice(0, room.length - Math.ceil(room.filter((r) => (r.go ?? r.spot)?.jumps).length / 4)) : room; /* a jump makes a row longer, so there are fewer of them */ const most = Math.max(...[top, ...shown].map((r) => rate(r) ?? 0)); const tall = view.form === 'tall';
  const row = (r) => { const s = r.spot; const odds = s?.share != null && often(s.share); const where = s ? [!priceless && (odds || 'how often is not known'), wide ? s.system : spotOf(s.place, s.name), way(s, 'row')].filter(Boolean).join(', ') : 'where is not known';
    return { id: r.key, name: r.name, go: oreAt(r.key), number: priceless ? odds || h('span.quiet', 'not known') : each && r.gem == null && r.price ? h('span.quiet', UNKNOWN.yet) : each1(r)?.number ?? null, age: (r.price ?? (r.other?.updatedAt && r.other)) && age(r.price ?? r.other, { look: 'dot', how: 'row' }), value: rate(r), parts: [where, s?.hot && (how === 'ship' ? 'hot' : 'hot, wear heat gear'), r.explodes && 'explodes in your hold', each && r.gem == null && r.price && `${num(r.price.price)} for 1 SCU`].filter(Boolean) }; };
  const showAll = { sign: 'table', words: `${next.length > shown.length ? 'Show' : 'Compare'} ${allOf(all.length)}`, key: 'all', go: () => view.set({ all: '1' }) }; const longer = !priceless && all.some((r) => r.value) && 'Best for your time first.';
  const wideList = () => shown.length > 0 && card({ title: 'Next best', line: longer ? [longer] : null, link: showAll, side: bars({ about: 'The next best', key: 'next', look: 'wide', heads: { name: '', bar: '', number: head }, max: most, rows: shown.map((r) => { const { parts, ...rest } = row(r); return { ...rest, words: parts.join(', '), none: unsold(r) }; }) }) });
  const list = () => shown.length > 0 && block({ title: 'Next best', end: h('span.quiet', head), parts: [rows({ about: 'The next best', key: 'next', first: FEW, more: false, rows: shown.map((r) => { const { parts, value, ...rest } = row(r); return { ...rest, number: rest.number ?? null, line: r.price || priceless ? parts : [...parts, unsold(r)], bar: value && most ? value / most : null }; }) }), longer && h('p.quiet', longer)], link: showAll });
  const lost = () => priceless && note({ sign: 'info', words: 'Prices are missing, so this list shows what turns up most often.' });

  const marks = () => { const all = Map.groupBy(shown.filter((r) => r.spot?.system === go.system && r.spot.place !== go.place), (r) => r.spot.place); // the first few by name. Where they lie is said in the rows, and by the map when one points at them
    return [{ id: 'best', place: go.place, at: spotOf(go.place, go.name), name: top.name, number: top.name, words: near(go), ear: `${top.name}, ${near(go)}`, best: true, go: oreAt(top.key) }, ...[...all].slice(0, FEW).map(([place, some]) => { const names = and(some.map((r) => r.name)); return { id: place, place, name: names, words: names, ear: `${names}, ${near(some[0].spot)}`, go: oreAt(some[0].key) }; })]; };
  const others = () => (wide ? [...Map.groupBy(shown.filter((r) => r.spot && r.spot.system !== go?.system), (r) => r.spot.system)].map(([s, some]) => ({ system: s, words: and(some.map((r) => r.name)), go: () => view.set({ system: s }) })) : []);
  const map = () => go && rockMap(view, d.map, { about: `Where the best finds are in ${go.system}`, marks: marks(), others: others() });

  const seen = more?.number ? { sideTitle: 'On your scanner', side: [onScanner(more.number, ...more.group, mine.picture)] } : { sideTitle: 'On your scanner', side: [h('p', 'It shows no number. Look for it with your eyes.')] };
  const extra = () => { // what somebody has to know who digs without a mining ship. For the ores of a ship the page of the ore says the rest
    if (how === 'roc') return card({ title: top.full ? 'A full ROC brings' : 'A full ROC holds', size: 's', ...seen, number: top.full ? rough(top.full) : num(top.hold), unit: top.full ? 'aUEC' : 'SCU', line: [top.full ? `It holds ${num(top.hold)} SCU, so sell often.` : 'So sell often.', 'Gems are sold as they are, not refined.'], link: { sign: 'help', words: 'How to mine with a ROC', go: ['mine', { way: WAYS.roc }] } });
    if (how === 'hand') return card({ title: 'What you need', size: 's', ...seen, number: learn?.need ? num(learn.need) : null, unit: 'aUEC', line: [learn?.need && inline(['for the tools', age(learn.oldest)]), `Gems lie in caves${more?.groups ? `, and on moons in groups of ${num(more.groups[0])} to ${num(more.groups[1])}` : ''}.`].filter(Boolean), link: told && learnIt });
    return how === 'plants' && card({ title: 'How to pick them', size: 's', ...seen, line: learn?.pick && h('span', withKeys(learn.pick)), link: { sign: 'job', words: 'A job that pays more', go: ['jobs', { tab: 'ways', way: WAYS.plants }] } }); };

  const worth = Math.max(...all.map((r) => r.value ?? 0)); const cell = (r) => { const k = d.known[r.key] ?? {}; const s = r.spot; return { id: `${r.how} ${r.key}`, go: oreAt(r.key), cells: { name: { words: r.name, value: r.name, line: r.explodes && 'explodes' }, how: SHORT[r.how], time: { value: r.value, bar: r.value && worth ? Math.min(1, r.value / worth) : null }, price: { value: r.price?.price, words: r.price && num(r.price.price), none: r.other ? `${num(r.other.price)} in ${r.other.system}` : UNKNOWN.sell }, raw: { value: k.raw, words: k.raw == null ? null : num(k.raw) },
    each: { value: r.gem, words: r.gem == null ? null : rough(r.gem), none: r.how === 'ship' ? '' : UNKNOWN.yet }, found: { value: s?.share, words: s && often(s.share), none: UNKNOWN.yet }, place: { value: s && spotOf(s.place, s.name), words: s && [spotOf(s.place, s.name), wide && s.system, way(s, 'row')].filter(Boolean).join(', '), line: s?.hot && 'boiling hot', none: UNKNOWN.yet }, number: { value: k.number, words: k.number && num(k.number), none: 'shows none' }, tier: { value: TIERS.indexOf(k.tier), words: k.tier } } }; };
  const ores = how === 'ship' && !d.every; const heads = [{ id: 'name', words: 'What' }, d.every ? { id: 'how', words: 'How', not: 'narrow' } : !priceless && { id: 'time', words: 'for your time', not: 'narrow' }, !priceless && { id: 'price', words: ores ? 'refined' : 'for 1 SCU', side: 'right' }, ores && { id: 'raw', words: 'raw', side: 'right', not: 'narrow', spare: true }, !ores && !priceless && { id: 'each', words: d.every ? 'one piece' : each ?? 'a gem', side: 'right' }, { id: 'found', words: 'found', side: 'right' }, { id: 'place', words: 'best place' }, { id: 'number', words: 'scanner', side: 'right', not: 'narrow', spare: true }, ores && { id: 'tier', words: 'how rare', not: 'narrow', spare: true }].filter(Boolean);
  const eldest = (times) => { const all = times.filter(Boolean); return all.length ? howOld(Math.min(...all)).replace(',', '') : null; }; const [old, oldRaw] = [eldest(d.pool.map((r) => r.price?.updatedAt)), eldest(d.pool.map((r) => ores && d.known[r.key]?.rawAt))];
  const count = d.pool.length; const full = () => block({ title: `${start(allOf(count))}${wide ? '' : ` in ${d.system}`}`, end: toggle({ words: 'Every way', key: 'every', on: d.every, onturn: (on) => view.set({ all: on ? 'every' : '1' }) }), parts: [(old || oldRaw) && h('p.quiet', old ? `aUEC for 1 SCU, prices up to ${old}${oldRaw ? `, raw ones up to ${oldRaw}` : ''}.` : `aUEC for 1 SCU, raw prices up to ${oldRaw}.`), table({ about: 'Everything that is listed', key: 'every ore', heads, rows: d.pool.map(cell), first: 60 })], link: { sign: 'globe', words: 'Back to the map', key: 'all', go: () => view.set({ all: null }) } });
  return {
    scene: skyOf(d.map?.system ?? d.system), about: { about: 'these numbers', title: 'How to read this', lines: [chance && `"${chance}": of the ${mine.finds} that turn up there, about ${chance} is ${top.name}. From the game's own tables.`, priceless ? 'As long as prices are missing, the order is how often it turns up.' : 'The order is the price times how often it turns up. A price alone misleads: what pays most is hardly ever found.', !priceless && (how === 'ship' ? 'Prices are for refined ore. Raw ore brings far less, and refining takes a part of it.' : `Prices are for 1 SCU, a whole box of cargo. One ${how === 'plants' ? 'plant' : 'gem'} is far smaller.`)].filter(Boolean) },
    left: [...(view.form === 'narrow' ? [says, lead, beside, ...chips] : [...chips, says, lead, beside]), () => easy && link(easy), () => counted(view), () => view.need({ place: 'to see how far it is' }), lost], third: d.open || tall ? [] : [list], right: d.open ? [full] : [map], cards: d.open ? [] : [tall && wideList, extra].filter(Boolean),
  };
}

/** An ore by its name, whatever is listed for the choice above. */
export function find(text, view, d) {
  const q = text.trim().toLowerCase(); if (q.length < 2) return null; const hits = d.names.filter((r) => r.name.toLowerCase().includes(q));
  return hits.length ? hits.slice(0, 5).map((r) => ({ name: r.name, sign: HOW[r.how].sign, line: [r.price ? `${num(r.price.price)} ${refined(r.how)}` : noPrice(view), r.spot && often(r.spot.share) && `${often(r.spot.share)} at ${spotOf(r.spot.place, r.spot.name)}`].filter(Boolean).join(', '), address: oreAt(r.key) })) : null;
}
