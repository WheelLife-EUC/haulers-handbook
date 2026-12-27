// Trade runs: which cargo to buy where, to make the most with this ship and this money. Two answers of equal rank: the best from where one stands, and the best anywhere.
import { age, answer, besides, block, button, buttons, card, chooser, facts, fold, gauge, h, howOld, link, links, main, note, num, numberField, pick, plural, rough, rows, sceneFor, set, short, small, start as startOf, table, tag, toggle, trip, way, ASK } from '../parts/index.mjs';
import { follow, overGame } from './shared-earn.mjs';
import { between, driven, fromTo, grounded, guided, last, leg, stayIn, stops, thinks, toRun, whence, why, worlds } from './shared-sell-run.mjs';

export const title = 'Which cargo do I buy where?';
export const lists = ['cargo'];

const MOST = 1e9; // more than that is a slip, and the service does not count with it
const number = (x) => (Number(x) > 0 && Number(x) <= MOST ? Number(x) : null);
/** What the address says. A start that lies outside the star system one stays in counts no more. */
const asked = (view, d) => ({ ...view.params, start: d.told });
export async function load(view) {
  const p = { ...view.params }; const { systems } = await view.call('boot'); const start = p.start ? (await view.call('starts')).find((s) => s.name === p.start) : null; const { system } = view.settings;
  if (start && system && start.system !== system) { delete p.start; view.stay({ start: null }); }
  const ask = (more) => view.call('runs', { id: p.id ?? null, by: p.by ?? null, scu: number(p.scu), money: number(p.money), ...(p.everywhere && { guided: false }), ...more });
  const [all, was, hand] = await Promise.all([ask({ all: !!p.id }), last(view), view.call('followed')]); const { from: me } = all.with; const at = p.start ?? (all.here && me && !was ? { place: me.place, system: me.system } : null); const near = at ? await ask({ start: at }) : null;
  const want = p.side ?? (p.start ? 'here' : view.settings.runsFrom || 'here'); const side = want === 'here' && near && (near.best || p.start) ? 'here' : 'any'; const run = side === 'here' ? near.best : all.best;
  const flown = run && await view.call('flight', ...[run.from, run.to].map(({ place, system }) => ({ place, system })));
  const [{ visits: seen }, { routes: past, rows: { length: trades } }] = await Promise.all([view.call('seen'), view.call('tradeLog')]);
  return { seen, past, trades, on: !!run && hand?.kind === 'run' && hand.id === run.key, all, near, side, run, was, pace: flown?.drive ? { drive: flown.drive, own: flown.own, ship: all.with.ship?.name ?? null } : null, systems, mine: me?.system ?? view.me.place?.system ?? systems[0], around: !!p.start && !!start?.around, told: p.start ?? null, start: p.start ?? (me && short(me)), name: p.id ? all.rows[0]?.name ?? (await view.call('worth', p.id))?.name ?? null : null };
}
/** The search at the top finds a cargo in the list. */
export const find = (text, view, { all }) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return words.length && all && !view.params.id ? all.rows.filter((r) => words.every((w) => r.name.toLowerCase().includes(w))).map((r) => ({ name: r.name, sign: 'crate', line: `${num(r.profit)} profit, ${short(r.from)} to ${short(r.to)}`, address: toRun(r, view.params) })) : null; };

/** What this run brought the player the last time, out of the trade log. */
const lately = (r, { past }) => { const { last } = past.find((x) => x.id === r.id && x.from.place === r.from.place && x.to.place === r.to.place) ?? {}; return last?.made > 0 ? `You made ${num(last.made)} with this last time` : null; };
const shown = (r, view) => view.params.pads || !r.tight.length;
export function draw(shownTo, d) {
  const view = grounded(shownTo, d.was); const { all, near, side, run } = d; if (all.ask) return asks(view, all);
  const p = asked(view, d); const here = side === 'here'; const { live } = view.me; const from = d.around ? `Around ${d.start}` : `From ${p.start ? short(p.start) : live ? 'here' : d.start}`; const own = here && live && !p.start; const there = own ? 'you can buy here' : from[0].toLowerCase() + from.slice(1); const { with: means } = here ? near : all; const ship = means.ship?.name ?? null; const narrow = view.form === 'narrow'; const wide = view.form === 'wide';
  const turn = (to) => async () => { view.stay({ side: to, all: null }); await view.call('setSettings', { runsFrom: to }); view.again(); };
  const plates = () => near && all.best && pick({ about: 'Which run', look: 'tiles', key: 'side', value: side, onpick: (to) => turn(to)(), rows: [{ value: 'here', words: near.best ? num(near.best.profit) : 'nothing', line: from }, { value: 'any', words: num(all.best.profit), line: 'Best anywhere' }] });
  const filters = [() => (view.settings.system || !guided(view)) && stayIn(view, d), () => pill(view, d)];
  if (!run) return nothing(view, d, { plates, filters, turn });

  const list = (here ? near : all).rows.filter((r) => shown(r, view)); const others = list.filter((r) => r.key !== run.key); const kinds = p.id ? plural(list.length, 'way') : plural(list.length, 'kind');
  const other = here ? (all.near?.profit > run.profit && all.near) || null : run.tunnel && all.near ? all.near : null;
  const think = thinks(run, ship); const paid = () => gauge({ name: 'You pay', have: run.cost, of: means.money, words: `${num(run.cost)} of ${num(means.money)}` });
  const doubts = () => think.length > 0 && facts(think, { most: 3, key: 'think twice' });
  const hourly = p.by === 'hour'; const hour = (r) => (r.perHour ? `up to ~${num(Math.round(r.perHour / 1000) * 1000)} an hour` : r.byHand.length ? 'time not known, because you load by hand' : 'time not known, because a jump lies in between');
  const most = Math.max(...list.map((r) => r.profit)); const line = (r) => ({ id: r.key, name: p.id ? `${short(r.from)} to ${short(r.to)}` : r.name, go: toRun(r, p), number: num(r.profit), bar: r.profit / most, age: r.oldest,
    line: hourly && r.perHour ? hour(r) : p.id ? `${num(r.scu)} SCU, you pay ${num(r.cost)}` : here ? [`to ${short(r.to)}`, between(r.flight), lately(r, d)?.replace('You', 'you')].filter(Boolean).join(', ') : lately(r, d), drawn: !p.id && !here && trip({ look: 'text', key: `trip ${r.key}`, stops: [r.from, r.to].map((o) => ({ name: short(o), system: o.system === d.mine ? null : o.system })) }) });
  const every = here && !p.id && !p.start ? all.rows.filter((r) => shown(r, view)).length : 0; // from here one can buy a few kinds only
  const open = () => links([others.length > 3 && { words: `All ${kinds}${here && !p.id ? ` ${there}` : ''}`, sign: 'list', go: () => view.set({ all: true }) }, every > list.length && { words: `All ${plural(every, 'kind')}`, sign: 'list', key: 'every kind', go: () => view.set({ side: 'any', all: true }) }].filter(Boolean));
  const more = () => {
    const title = p.id ? 'Other ways' : here ? `Other cargo ${there}` : 'Other cargo'; const three = () => rows({ about: title, key: 'other', rows: others.slice(0, view.form === 'tall' && live ? 3 : 2).map(line) });
    if (!other) return others.length > 0 && card({ key: 'others', title, parts: [three(), open()] });
    return card({ key: 'others', title: here ? 'More, if you fly there first' : 'Without a jump', go: toRun(other, p), number: num(other.profit), unit: 'profit', line: [`${num(other.scu)} SCU of ${other.name}`], facts: [{ sign: 'route', words: `${short(other.from)} to ${short(other.to)}` }, other.way && { sign: 'quantum', words: startOf(way(other.from)) }].filter(Boolean), age: other.oldest,
      side: others.length > 0 ? [three(), open()] : null, sideTitle: others.length > 0 ? title : null });
  };
  const picture = () => card({ key: 'the run', size: wide ? 'm' : 'l', parts: [trip({ key: 'the way there', stops: stops(run, all.with.from, live, howOld(run.from.updatedAt) !== howOld(run.to.updatedAt)) })], side: worlds(run) });
  const small_ = view.guided && means.scu < 10; // a first ship
  return {
    scene: wide ? 'space' : sceneFor({ page: 'sell-runs' }), about: about(d.pace), low: view.form === 'tall' && !p.all,
    left: [
      plates,
      () => answer({ at: 'column', number: num(run.profit), unit: 'aUEC profit', rest: `${num(run.scu)} SCU of ${run.name}, ${fromTo(run, d.mine)}`, lines: [hourly && hour(run), age(run.oldest, { look: 'full' }), lately(run, d)].filter(Boolean) }),
      () => main({ words: 'Show the run', sign: 'route', go: toRun(run, p) }),
      () => !p.all && buttons([overGame(view, d.on && !!view.settings.strip, () => follow(view, { kind: 'run', id: run.key, amounts: { [run.id]: run.scu } }))]),
      () => narrow && !p.all && run.back && besides({ number: num(run.back.profit), words: 'more on the way back' }), // the picture says it where there is one
      () => !p.all && paid(),
      () => (here ? near : all).unguided && why(view, means.system ?? d.mine, '80% of your money'),
      () => narrow && !p.all && think.length > 0 && fold({ words: `${plural(think.length, 'thing')} to think about`, key: 'doubts' }, doubts()),
      () => small_ && note({ sign: 'helmet', words: 'Small, but safe to learn with. A job may pay more.', buttons: [{ words: 'Jobs for you', go: ['jobs', { tab: 'can' }] }] }),
      ...(p.all ? filters : []),
      () => whence(view, { place: 'then you see how far it is' }),
      ...saw(d),
    ],
    third: p.all ? null : [() => !narrow && think.length > 0 && block({ title: 'Think twice', parts: doubts() }), ...filters],
    right: wide && !p.all ? [picture] : null,
    cards: p.all ? [() => kindsOf(view, d, list, { kinds, there: here && there })] : [() => !wide && !narrow && picture(), more],
  };
}
/** Where the prices come from, those the player saw themselves too. Asks which shop it was where nobody knows. */
const saw = ({ seen, trades }) => [
  () => seen.some((v) => !v.shop && !v.own) && note({ sign: 'question', key: 'which shop', words: 'In which shop did you see prices?', buttons: [{ words: 'Say which', go: ['sell', { tab: 'seen' }] }] }),
  () => h('p.quiet', { key: 'whence prices' }, 'Players report prices on UEX. The helper works out the runs from them. ', link({ words: 'Prices you saw', sign: null, key: 'prices you saw', go: ['sell', { tab: 'seen' }] }), trades > 0 && [' ', link({ words: 'Your trade log', sign: null, key: 'trade log', go: ['sell', { tab: 'log' }] })]),
];
const about = (pace) => ({ about: 'trade runs', title: 'What a trade run is', lines: ['Buy cargo where it is cheap, sell it where it costs more.', pace && `The minutes are quantum travel ${driven(pace)}.`, 'Take-off, landing, jumps, flights on one planet and loading by hand come on top. So use the minutes to compare runs.', 'A place one jump away is only named when it pays more than a tenth more.'].filter(Boolean), link: { words: 'How do I make money with trade runs?', sign: 'question', go: ['help', { tab: 'answer', id: 'buy-and-load-cargo' }] } });

/** One row for each kind of cargo, its best way, or every way of one cargo. Each number stands beside the others of its kind, so the heads sort it. */
function kindsOf(view, d, list, { kinds, there }) {
  const p = view.params; const hourly = p.by === 'hour'; const top = Math.max(...list.map((r) => r.profit)); const part = (n, of) => (of == null ? {} : { words: num(of), value: of, bar: n / of });
  const names = (r) => (p.id ? `${short(r.from)} to ${short(r.to)}` : r.name); const way = (r) => trip({ look: 'text', key: `way of ${r.key}`, stops: [r.from, r.to].map((o) => ({ name: short(o), system: o.system === d.mine ? null : o.system })) });
  return card({ key: 'all kinds', title: p.id ? `${kinds} to trade ${d.name}` : there ? `${kinds} ${there}` : `All ${kinds}`, link: { words: 'Show the best run again', sign: 'left', key: 'close all', go: () => view.set({ all: null }) }, parts: [table({ about: 'Trade runs', key: hourly ? 'kinds by the hour' : 'kinds', sort: hourly ? 'hour' : 'profit', first: view.form === 'narrow' ? 8 : 10,
    heads: [{ id: 'cargo', words: p.id ? 'Way' : 'Cargo', sort: 'up' }, { id: 'profit', words: 'Profit', side: 'right', sort: 'down' }, hourly ? { id: 'hour', words: 'An hour', side: 'right', sort: 'down', none: 'not known' } : { id: 'pay', words: 'You pay', side: 'right', sort: 'up', not: 'narrow' }, { id: 'way', words: p.id ? 'Flight' : 'Way', sort: 'up', not: 'narrow' }, { id: 'stock', words: 'In stock', side: 'right', sort: 'down', none: 'not known', only: 'wide' }, { id: 'room', words: 'Room', side: 'right', sort: 'down', none: 'not known', only: 'wide' }, { id: 'doubts', words: 'Think twice', sort: 'up', not: 'narrow' }, { id: 'age', words: 'Reported', side: 'right', sort: 'down' }],
    rows: list.map((r) => { const doubts = thinks(r, d.all.with.ship?.name); const flight = whole(r); return { id: r.key, go: toRun(r, p), here: r.key === d.run.key, cells: {
      cargo: { words: names(r), value: names(r), line: `${num(r.scu)} SCU` }, profit: { words: num(r.profit), value: r.profit, bar: r.profit / top }, pay: { words: num(r.cost), value: r.cost }, hour: { words: r.perHour ? rough(r.perHour, 1000) : null, value: r.perHour },
      way: p.id ? flight : { words: way(r), value: flight.value, line: flight.words }, stock: part(r.scu, r.from.stock), room: part(r.scu, r.to.demand),
      doubts: { words: doubts.length > 0 && tag(num(doubts.length), { sign: doubts[0].sign, tone: doubts[0].tone }), value: doubts.length }, age: { words: age(r.oldest, { how: 'row' }), value: r.oldest } } }; }) })] });
}

/** The way there and on to the shop that buys, as one number. */
const whole = ({ way: a, flight: b }) => { if (!b) return { words: null, value: null }; const jumps = (a?.jumps ?? 0) + (b.jumps ?? 0); if ([a && leg(a).minutes, leg(b).minutes].includes(null)) return { words: 'time not known', value: null }; const min = (leg(a)?.minutes ?? 0) + leg(b).minutes; return { words: way({ minutes: min, jumps }, 'row'), value: min + jumps * 1000 }; };

/** What belongs to runs alone and is seldom changed stands behind one press, and in words on it whatever is not as usual. */
function pill(view, d) {
  const p = asked(view, d); const { with: means } = d.all; const lawless = !view.settings.legalOnly; const usual = p.by === 'hour' ? 'most profit per hour' : 'most profit';
  const told = [p.id && d.name && `only ${d.name}`, p.start && `${d.around ? 'around' : 'from'} ${short(p.start)}`, number(p.scu) && `with ${num(number(p.scu))} SCU`, number(p.money) && `with ${num(number(p.money))} aUEC`, p.pads && 'small pads too']; const own = told.some(Boolean) || p.by;
  const words = startOf([!p.id && !told.some(Boolean) && 'any cargo', ...told, (p.by || !told.some(Boolean)) && usual, lawless && 'illegal cargo too'].filter(Boolean).join(', '));
  return buttons([button({ words, sign: 'filter', key: 'what counts', kind: 'small', go: (e) => counts(view, d, e.currentTarget, means) }), own && button({ kind: 'sign', sign: 'close', ear: 'Take it all back', key: 'as usual', go: () => view.set({ id: null, start: null, scu: null, money: null, pads: null, by: null, side: null, all: null }) })]);
}
/** The small window behind the pill. It stays as it is while the page behind it counts anew, so nothing one types is lost. A number stands first: a chooser that gets the focus lays its list over the rest. */
function counts(view, d, at, means) {
  const it = { ...asked(view, d), legalOnly: view.settings.legalOnly, cargo: d.name, from: d.around ? `Around ${d.start}` : d.told }; const body = h('div'); const put = (patch) => { Object.assign(it, patch); paint(); view.set(patch); };
  const has = (name, text) => text.toLowerCase().split(/\s+/).every((w) => name.toLowerCase().includes(w));
  const cargos = async (text) => { const { rows: all } = text ? await view.call('runs', { guided: false }) : { rows: [] }; return [{ name: null, rows: [{ id: null, name: 'Any cargo' }, ...all.filter((r) => has(r.name, text)).slice(0, 8).map((r) => ({ id: r.id, name: r.name, sign: 'crate', line: `${num(r.profit)} profit at best` }))] }]; };
  const places = async (text) => { const all = (await view.call('starts')).filter((s) => !view.settings.system || s.system === view.settings.system).filter((s) => !text || has(`${s.name} ${s.system}`, text)); return [{ name: null, rows: [{ id: null, name: 'Where I am' }] }, ...[...Map.groupBy(all, (s) => s.system)].map(([name, group]) => ({ name, rows: group.slice(0, text ? 8 : 4).map((s) => ({ id: s.name, name: s.around ? `Around ${s.name}` : s.name })) }))]; };
  const paint = () => set(body, block({ parts: [
    numberField({ words: 'Use', key: 'count scu', value: number(it.scu) ?? number(means.scu), unit: 'SCU', min: 1, max: MOST, onvalue: (n) => { it.scu = n; view.set({ scu: n === view.me.ship?.scu ? null : n }); } }),
    numberField({ words: 'Use', ear: 'Use how much money', key: 'count money', value: number(it.money) ?? number(means.money), unit: 'aUEC', money: true, min: 1, max: MOST, onvalue: (n) => { it.money = n; view.set({ money: n === view.me.money ? null : n }); } }),
    number(it.money) && button({ words: 'Use all I have', kind: 'small', key: 'count all', go: () => put({ money: null }) }),
    chooser({ words: 'Start', key: 'count start', value: it.start ? it.from : 'Where I am', find: places, onpick: (r) => { it.from = r.name; put({ start: r.id, side: r.id ? 'here' : null, all: null }); } }),
    chooser({ words: 'Cargo', key: 'count cargo', value: it.id ? it.cargo ?? '' : 'Any cargo', find: cargos, empty: 'No run fits with a cargo of that name.', onpick: (r) => { it.cargo = r.name; put({ id: r.id, all: null }); } }),
    'by' in means && pick({ about: 'Order', key: 'count order', value: it.by ?? 'profit', rows: [{ value: 'profit', words: 'Most profit' }, { value: 'hour', words: 'Most profit per hour' }], onpick: (v) => put({ by: v === 'hour' ? v : null }) }),
    buttons([toggle({ words: 'Illegal cargo too', key: 'count illegal', on: !it.legalOnly, onturn: (yes) => { it.legalOnly = !yes; paint(); return view.call('setSettings', { legalOnly: !yes }); } }),
    means.ship && toggle({ words: 'Places with small pads too', key: 'count pads', on: !!it.pads, onturn: (yes) => put({ pads: yes || null }) })]),
  ] }));
  paint(); return small({ at, title: 'What counts', content: body });
}

const IDEA = 'Buy cargo where it is cheap, sell it where it costs more. That is a trade run.';
/** Nobody said which ship they fly or how much money they have. No run with made-up numbers. */
const asks = (view, { ask }) => ({ scene: sceneFor({ page: 'sell-runs' }), left: [
  () => answer({ at: 'column', words: ASK[ask].words, rest: ask === 'ship' ? 'Then you see the run that brings you the most.' : 'New players start with 20,000 aUEC.' }), () => main({ words: ASK[ask].button, sign: ask === 'ship' ? 'ship' : 'wallet', go: (e) => view.ask(ask, e.currentTarget) }), () => note({ sign: 'trade', key: 'idea', words: IDEA }),
] });
/** Nothing fits: what stands in the way, and the step that helps. */
function nothing(view, d, { plates, filters, turn }) {
  const { with: means } = d.side === 'here' ? d.near : d.all; const p = asked(view, d); const ship = view.me.ship; const jobs = { words: 'Jobs for you', sign: 'job', go: ['jobs', { tab: 'can' }] };
  const [words, line, go] = means.scu === 0 && ship ? [`Your ${ship.name} has no room for cargo`, 'Choose another ship, or rent one that carries cargo.', { words: 'Ships that carry cargo', sign: 'ship', go: ['ships', { work: 'hauling' }] }]
    : means.money === 0 ? ['You need some money to trade', 'A job pays before you spend anything.', jobs]
    : d.side === 'here' ? ['No run fits', `Nothing that you can buy ${d.around ? 'around' : 'at'} ${short(p.start)} now sells for more elsewhere.`, { words: 'Best anywhere', sign: 'globe', go: turn('any') }]
    : p.id ? ['No run fits', means.system ? `Nobody sells ${d.name ?? 'it'} in ${means.system} for less than others pay.` : `Nobody sells ${d.name ?? 'it'} for less than others pay.`, { words: 'Any cargo', sign: 'trade', go: () => view.set({ id: null }) }]
    : means.system && !means.guided ? ['No run fits', `Nothing fits in ${means.system}.`, { words: 'Look everywhere', sign: 'globe', go: async () => { await view.call('setSettings', { system: '' }); view.again(); } }]
    : ['No run fits', `Nothing fits with ${num(means.scu)} SCU and ${num(means.money)} aUEC.`, jobs];
  return { scene: sceneFor({ page: 'sell-runs' }), about: about(d.pace), left: [plates, () => answer({ at: 'column', words, rest: line }), () => main(go), () => means.scu === 0 && ship && button({ words: 'Plan with a cargo space of my own', kind: 'small', key: 'own space', go: (e) => counts(view, d, e.currentTarget, means) }), () => note({ sign: 'trade', key: 'idea', words: IDEA })], third: means.scu === 0 || means.money === 0 ? [] : filters };
}
