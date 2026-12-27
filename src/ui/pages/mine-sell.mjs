// Everything that was stripped or mined at one place: the goods of a wreck and whatever else is put in, where the lot brings the most, the next best places, and what each good brings alone.
import { age, answer, block, card, chooser, h, howOld, inline, link, main, note, num, numberField, rows, sceneFor, shops, short, small, starMap, start, way, where, UNKNOWN } from '../parts/index.mjs';
import { cameBy, counted, goodName, GOODS, MOST, onMap, orderAt, outOf, RMC, salvager } from './shared-mine-2.mjs';
import { guided, read, why } from './shared-sell-run.mjs';

export const title = 'Where do I sell it all at once?';
export const lists = ['cargo'];
const FIRST = 4; // other places in view, one less in a small window and where a line has to say from where the ways are counted
const CAME = 'RMC comes from scraping a hull, construction materials from breaking it up.';
const DOTS = 'Each dot is a shop, a number several. Full dots: reported within 2 days.';

const SHORT = { 'Construction Materials': 'Construction' }; // so that all fields have one line

/** The load of the address: { id: scu } or "id:scu,id:scu". */
const loadOf = (given) => (given == null ? null : typeof given === 'object' ? given : Object.fromEntries(read(given).map(({ id, scu }) => [id, scu])));

export async function load(view) {
  const { params, me, settings } = view; const told = loadOf(params.load) ?? settings.stripped; const ship = told ? null : await salvager(view); // null while nobody has put anything in: then a full hold is the example
  const load = within(told) ?? { [RMC]: ship?.scu ?? 1 };
  const { systems } = await view.call('boot'); const mine = me.place?.system ?? systems[0]; const unknown = !me.place && !me.ship; const only = settings.system || (guided(view) || unknown ? mine : null); // nobody who has told nothing is sent through a jump
  const waits = (await view.call('timers')).filter((t) => t.load && t.left > 0).flatMap((t) => outOf(t.load).map((x) => ({ ...x, at: orderAt(t) })));
  const held = Object.entries(load).filter(([, scu]) => scu > 0).map(([id, scu]) => ({ id, scu })); const ask = (system) => (held.length ? view.call('sellAll', held, { system, limit: 1000 }) : null);
  // Whoever comes with an ore has not stripped a hull: then the three goods of a wreck are one press away.
  const ids = [...new Set([...(Object.keys(load).some((id) => GOODS.some(([x]) => x === id)) || !held.length ? GOODS.map(([id]) => id) : []), ...Object.keys(load)])];
  const [all, free, goods] = await Promise.all([ask(only), only ? ask(null) : null, Promise.all(ids.map(async (id) => {
    const [x, at] = await Promise.all([view.call('worth', id), view.call('offers', id, { side: 'sell' })]);
    return x && { id, name: goodName(id, x.name), usual: x.usualSell, best: [x.best, x.without, ...(at?.rows ?? [])].find((o) => o?.system === mine && !o.tight) ?? null, far: x.best ?? null, shops: (at?.rows ?? []).map(({ price, updatedAt, short: name, here }) => ({ price, updatedAt, short: name, here })) };
  }))]);
  const known = (id) => goods.some((g) => g?.id === id); // a load is kept for longer than some goods stay in the game
  const chosen = all?.rows.find((r) => r.placeId === params.at) ?? null; const first = chosen ?? all?.pair?.stops[0] ?? all?.single ?? null; const map = await view.call('starMap', first?.system ?? mine); const spots = new Map((map?.points ?? []).map((p) => [p.id, p]));
  return {
    load: Object.fromEntries(Object.entries(load).filter(([id]) => known(id))), held: held.filter((x) => known(x.id)), ship: ship && { name: ship.name, scu: ship.scu, own: ship.own }, mine, only, unknown, waits, all, free: free && { single: free.single, pair: free.pair }, chosen, goods: goods.filter(Boolean),
    map: map && { system: map.system, planets: map.planets.map(({ name, x, y }) => ({ name, x, y })), here: map.here && { x: map.here.x, y: map.here.y, planet: map.here.planet }, gates: map.gates, spots: Object.fromEntries((all?.rows ?? []).flatMap((r) => { const p = spots.get(r.placeId); return p ? [[r.placeId, { x: p.x, y: p.y, planet: p.planet, moon: p.moon, where: p.where }]] : []; })) },
  };
}

export const find = (text, view, d) => (d.all?.rows ?? []).filter((r) => r.place.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8).map((r) => ({ name: short(r), sign: 'pin', line: `${num(r.pay)} aUEC for your load`, address: ['mine', { tab: 'sell', load: d.load, at: r.placeId }] }));

/** An amount that came by a link stays within what the fields take. */
const within = (load) => load && Object.fromEntries(Object.entries(load).map(([id, scu]) => [id, Math.min(MOST, Math.max(0, Number(scu) || 0))]));
/** Where a place lies, in words that stand on the star map: "On Cellin, 4 min away", without a way "On Cellin, a moon of Crusader". */
function lies(d, r) {
  if (r.here) return null; const p = d.map?.spots[r.placeId]; const on = p?.moon ? `On ${p.moon}` : p?.planet && `${p.where === 'orbit' ? 'Near' : 'On'} ${p.planet}`; const far = r.system !== d.mine ? `${on ? ' in' : 'In'} ${r.system}` : ''; const go = way(r);
  return [`${on || ''}${far}`, go || (p?.moon && !far && `a moon of ${p.planet}`)].filter(Boolean).join(', ') || null;
}
/** Why no shop takes any of a good that was put in, as a sentence. */
function stays({ id, name: called, why: reason, offer: o, least }) {
  const name = goodName(id, called);
  if (reason === 'full') return `Every place that buys ${name} was reported full.`; if (reason === 'room') return `No place that buys ${name} has room for it.`;
  if (reason === 'old' && o) return `For ${name} there are only old reports: ${num(o.price)} at ${short(o)}, ${howOld(o.updatedAt)}.`; if (reason === 'boxes' && o) return `${short(o)} takes ${name} only in boxes of ${num(least)} SCU or larger.`;
  return `No sell reports for ${name}, so it is not in the sum.`;
}
const toWay = (stops) => ['way', { stops: stops.map((s) => ({ place: s.place, system: s.system, sell: s.sold.map((x) => ({ id: x.id, count: x.amount })) })) }];
/** What a place leaves with the player. */
const leaves = (r) => { const some = r.left.filter((l) => r.sold.some((s) => s.id === l.id)); const none = r.left.filter((l) => !some.includes(l)); return [...some.map((l) => `Room for ${num(r.sold.find((s) => s.id === l.id).amount)} SCU${r.sold.length > 1 ? ` of ${goodName(l.id, l.name)}` : ''}.`), none.length > 0 && `Does not take: ${none.map((l) => goodName(l.id, l.name)).join(', ')}.`].filter(Boolean); };

export function draw(view, d) {
  const { all, load, held, mine } = d; const wide = view.form === 'wide'; const lone = (r) => ({ pay: r.pay, oldest: r.oldest, stops: [r] });
  const put = async (id, scu) => { const now = { ...load, [id]: scu ?? 0 }; await view.call('setSettings', { stripped: now }); view.set({ load: now, at: null }); }; // there again on the next visit
  const plan = d.chosen ? lone(d.chosen) : all?.pair ?? (all?.single ? lone(all.single) : null); const [a, b] = plan?.stops ?? []; const elsewhere = !plan ? d.free?.single : null;
  const more = (e) => { const box = small({ at: e.currentTarget, title: 'What else do you have?', content: chooser({ hint: 'Ore, gem or any cargo', key: 'something else', find: async (text) => (!text ? [{ name: 'From a wreck', rows: GOODS.filter(([id]) => !(id in load) && !d.goods.some((g) => g.id === id)).map(([id, name]) => ({ id, name })) }].filter((g) => g.rows.length) : [{ name: null, rows: (await view.call('search', text, { limit: 8, sell: true, kind: 'commodity' })).map((r) => ({ id: r.id, name: r.name, line: r.sell ? `best price ${num(r.sell.price)}, ${howOld(r.sell.updatedAt, 'said')}` : UNKNOWN.sell })) }]), onpick: (r) => { box.close(); put(r.id, 1); } }) }); };
  const other = () => link({ words: 'Something else', sign: 'plus', key: 'more goods', go: more }); const above = view.form !== 'narrow' || !plan; // over the large line of the page it is no heading, or the headings would begin with the second
  const fields = () => block({ ...(above ? {} : { title: 'I have', end: other() }), key: 'load', parts: [above && h('header', h('p.t22', 'I have'), h('div.end', other())), ...d.goods.map((g) => numberField({ words: SHORT[g.name] ?? g.name, ear: `${g.name} in SCU`, value: load[g.id] ?? 0, unit: 'SCU', min: 0, max: MOST, key: `have ${g.id}`, onvalue: (n) => put(g.id, n) })),
    d.ship && h('p.quiet', `Example: ${d.ship.own ? 'your' : 'a'} ${d.ship.name}, full`)] });
  const near = plan && !b && a.system !== mine ? all.rows.find((r) => r.system === mine && !r.tight) : null; // the best one of the own star system, where the answer lies in another
  const beyond = d.unknown && plan && !b && d.free?.single && d.free.single.system !== mine ? d.free.single : null;
  const says = () => {
    if (!held.length) return answer({ at: 'column', live: true, words: 'Put in what you have, and one place for all of it appears' });
    if (plan) return answer({ at: 'column', live: true, number: num(plan.pay), unit: 'aUEC', rest: b ? 'in two stops' : a.here ? where(a) : `at ${short(a)}`, lines: [inline([b ? `${short(a)} first, then ${short(b)}` : lies(d, a), age(plan.oldest, { look: 'full' })].filter(Boolean)), a.tight && `The pads there are reported too small for your ${view.me.ship?.name ?? 'ship'}.`, ...(b ? [] : leaves(a)), near && `In ${mine}: ${num(near.pay)} at ${short(near)}.`, beyond && `In ${beyond.system}, one jump away: ${num(beyond.pay)} at ${short(beyond)}.`] });
    if (elsewhere) return answer({ at: 'column', live: true, words: `Nobody in ${d.only} has reported buying this`, rest: `${num(elsewhere.pay)} aUEC at ${where(elsewhere)}`, lines: [age(elsewhere.oldest, { look: 'full' })] });
    const known = (all?.nowhere ?? []).filter((x) => x.why !== 'no'); return answer({ at: 'column', live: true, words: known.length ? 'No shop takes it right now' : 'No sell reports', lines: known.length ? known.map(stays) : ['Nobody has reported a shop that buys this.'] });
  };
  const leads = () => { const to = a ?? elsewhere; if (!to) return null; if (to.minutes == null) return main(onMap(to)); return main({ ...(to.here && !b ? { sign: 'shop', words: 'Show the shop' } : { sign: 'route', words: 'Show the way' }), go: toWay(plan?.stops ?? [to]) }); }; // in the place itself that page leads to the counter
  const silent = (all?.nowhere ?? []).map((x) => () => note({ sign: x.why === 'no' ? 'question' : 'info', key: `nowhere ${x.id}`, words: stays(x) }));
  const waiting = d.waits.filter((o) => load[o.id] > 0 && d.goods.some((g) => g.id === o.id)).map((o) => () => note({ sign: 'refinery', key: `waits ${o.id} ${o.scu}`, words: `${num(o.scu)} SCU ${d.goods.find((g) => g.id === o.id).name} ${o.scu === 1 ? 'is' : 'are'} still in the refinery${o.at ? ` at ${o.at}` : ''}.` }));
  const changed = guided(view) && !view.settings.system && d.free && d.free.single?.placeId !== all?.single?.placeId; const next = plan ? others(view, d, plan) : [];
  return {
    scene: sceneFor(a ? { system: d.map?.system } : { page: 'mine-sell' }),
    left: [...(view.form === 'narrow' && plan ? [says, leads, fields] : [fields, says, leads]), () => changed && why(view, mine), ...(plan ? silent : []), ...waiting, () => counted(view), () => view.need({ place: 'then you see how far each place is' }), ...(wide ? [] : next), () => held.length > 0 && link({ words: 'All of it with what else I have', sign: 'box', key: 'everything', go: ['sell', { tab: 'have', have: held.map((x) => `${x.id}:${x.scu}`).join() }] })],
    third: wide ? next : [], right: [() => a && picture(view, d, plan)], cards: [() => prices(view, d)],
    about: { about: 'the sum', title: 'How the sum is made', lines: ['It is what the last players were paid there, for as much as the place had room for.', 'Where two places pay about the same, the nearer one is named. A place in another star system has to pay a tenth more.', CAME, ...(view.form === 'narrow' ? [DOTS] : [])] },
  };
}

/** The next best places of the own star system. The dearest one of all stands under them when only its pads speak against it. */
function others(view, d, plan) {
  const at = new Set(plan.stops.map((s) => s.placeId)); const free = d.all.rows.filter((r) => !at.has(r.placeId)); const own = free.filter((r) => r.system === d.mine && !r.tight); const barred = free[0]?.tight && free[0].pay > plan.pay ? free[0] : null;
  const whole = own.filter((r) => !r.left.length); const list = whole.length ? whole : own; const first = view.form === 'narrow' || !view.me.live ? FIRST - 1 : FIRST; const sums = [...new Set(list.map((r) => r.pay))].slice(0, first);
  return [() => list.length > 0 && shops({ look: 'ladder', key: 'others', word: whole.length ? 'Or sell all of it here' : 'Or sell a part of it here', most: first, dear: true, offers: list.filter((r) => sums.includes(r.pay)).map((r) => ({ ...r, price: r.pay, updatedAt: r.oldest })), go: ([r]) => () => view.set({ at: r.placeId }) }),
    () => barred && note({ sign: 'pad', key: 'barred', words: `${short(barred)} pays ${num(barred.pay)}, but has only small pads.` })];
}

/** One sum for each world: what the best place there pays for the lot. */
function picture(view, d, plan) {
  const { map } = d; if (!map) return null; const [a, b] = plan.stops; const at = (r) => map.spots[r.placeId]; const go = (r) => () => view.set({ at: r.placeId });
  const mark = (r, more) => at(r) && { id: r.placeId, name: short(r), x: at(r).x, y: at(r).y, number: num(r.pay), go: go(r), ...more }; const here = d.all.rows.find((r) => r.here);
  // A world where a mark stands already needs no second one: what else lies there is in the list.
  const taken = new Set([map.here?.planet, ...plan.stops.map((s) => at(s)?.planet)]); const worlds = [...Map.groupBy(d.all.rows.filter((r) => r.system === map.system && !r.tight && at(r)?.planet && !taken.has(at(r).planet)), (r) => at(r).planet)].map(([, [r]]) => r); const came = cameBy(view, map);
  const systems = [...new Set(d.all.rows.map((r) => r.system))].filter((x) => x !== map.system).map((x) => d.all.rows.find((r) => r.system === x && !r.tight)).filter((r) => r && r.pay > plan.pay);
  return starMap({ about: 'What each place pays for all of it', planets: map.planets, trip: map.here ? true : came && at(a) ? { from: came.id, to: a.placeId } : false,
    marks: [mark(a, { best: true }), b && b.system === map.system && mark(b, { second: true }), ...worlds.map((r) => mark(r)), map.here && { id: 'here', x: map.here.x, y: map.here.y, here: true, name: view.me.place?.short, ...(here && here.placeId !== a.placeId && { number: num(here.pay), go: go(here) }), words: 'you are here' }].filter(Boolean),
    gates: came ? [{ ...came, words: `from ${came.to}` }] : [], others: systems.map((r) => ({ system: r.system, words: `${num(r.pay)} at ${short(r)}`, go: go(r) })) });
}

/** What each good brings alone: its shops stand on a line from the lowest price to the highest. */
const prices = (view, d) => card({ title: 'For 1 SCU', line: view.form !== 'narrow' && d.goods.some((g) => g.shops.length > 1) && DOTS, side: rows({ about: 'What each good brings', key: 'prices', heads: { name: 'shops by price', number: `best in ${d.mine}` }, rows: d.goods.map((g) => ({ id: g.id, name: g.name, go: ['sell', { tab: 'worth', id: g.id, places: 'sell' }], line: g.best ? [short(g.best), g.usual != null && `usual ${num(g.usual)}`] : g.far ? [`${num(g.far.price)} at ${short(g.far)} in ${g.far.system}`] : UNKNOWN.sell, drawn: g.shops.length > 1 && shops({ look: 'line', offers: g.shops, usual: g.usual, key: `line ${g.id}` }), number: g.best && num(g.best.price), age: g.best ?? g.far })) }) });
