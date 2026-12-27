// Refine a load of ore or sell it raw: what it brings either way, at which refinery and with which method, and the clock for the order, which runs while the player does something else.
import { answer, bars, besides, block, board, button, card, chooser, dots, empty, fields, fold, h, howOld, inline, kept, legend, main, note, now, num, numberField, pick, place, rough, rows, sceneFor, small, starMap, steps, table, ticks, way, wayTo, when, where, word } from '../parts/index.mjs';
import { oreName } from './shared-mine-1.mjs';
import { cameBy, counted, isOrder, MOST, orderAt, orderName, plus, putAway } from './shared-mine-2.mjs';

export const title = 'Do I have it refined, or sell it raw?';
const HOLD = 32; // SCU to begin with while no ship with a hold for ore is known
const FIRST = 4; const FEWER = 3; // refineries in view, fewer while a line has to say from where the ways are counted
const said = (params) => { const n = Number(params.scu); return n > 0 ? Math.min(MOST, n) : null; }; // the amount in the address, when it is one
const TWICE = 400; // ms
const FULL = 200; // percent. Some report thousands: beyond this the number says nothing more, and would make all other bars tiny
const SPEED = ['slow', 'neither slow nor fast', 'fast']; const COST = ['cheap', 'middle', 'dear']; const YIELD = [['Most', 3], ['Less', 2], ['Least', 1]];

/** The ore and the amount of the last visit are there again, so whoever comes back from the mine changes one number. */
export async function load(view) {
  const last = view.settings.refining; const { key = last?.key ?? null, at = null } = view.params;
  const [ores, timers, how, ship, log] = await Promise.all([view.call('ores', {}), view.call('timers'), view.call('coachAnswer', 'refine-ore'), view.me.ship ? view.call('ship', view.me.ship.id) : null, view.call('orderLog')]);
  const scu = said(view.params) || last?.scu || ship?.facts?.ore || HOLD; const ore = ores.find((o) => o.key === key) ?? null; const needs = (o) => o.methods.includes('Ship');
  if (ore && (ore.key !== last?.key || (said(view.params) && scu !== last?.scu))) await view.call('setSettings', { refining: { key: ore.key, scu: said(view.params) ?? last?.scu ?? null } }); // whoever came by a link finds that ore again
  const some = ore ?? ores.find(needs); const all = some && await view.call('refine', some.key, scu, at); // the methods and the refineries are there before an ore is chosen
  const system = all?.station?.system ?? null; const map = system && await view.call('starMap', system); const spots = new Map((map?.points ?? []).map((p) => [p.name, p]));
  const plants = timers.some(isOrder) ? (await view.call('nearestWith', 'refinery')).rows.map(({ name, short, system, flight }) => ({ station: name, short, system, flight })) : []; // for the way to an order that is ready
  const by = all?.methods.find((x) => x.name === view.params.by) ?? all?.methods[0]; const paid = all?.station && by ? await view.call('refineryFee', all.station.short, by.name) : null; // what the player's own orders cost there
  return {
    scu, paid, orders: log.times, plants, ore: ore && { key, name: oreName(ore), id: ore.entryId ?? ore.refinedId, needs: needs(ore) }, all, timers, how: how && { steps: how.steps, note: how.note }, ores: ores.map((o) => ({ key: o.key, name: oreName(o), needs: needs(o), price: o.refinedPrice, id: o.entryId ?? o.refinedId })),
    map: map && { system: map.system, gates: map.gates, planets: map.planets.map(({ name, x, y }) => ({ name, x, y })), here: map.here && { name: map.here.name, x: map.here.x, y: map.here.y }, spots: Object.fromEntries(all.stations.filter((s) => spots.has(s.station)).map((s) => [s.station, { x: spots.get(s.station).x, y: spots.get(s.station).y }])) },
  };
}

export const find = (text, view, d) => d.ores.filter((o) => o.name.toLowerCase().includes(text.trim().toLowerCase())).map((o) => ({ name: o.name, sign: 'refinery', line: o.price == null ? null : `${num(o.price)} for 1 SCU${o.needs ? ', refined' : ''}`, address: ['mine', { tab: 'refine', key: o.key }] }));

/** What is chosen stands in the address and is the last one for the next visit. */
const choose = async (view, d, patch) => { const { key, scu } = { key: d.ore?.key, scu: said(view.params) ?? view.settings.refining?.scu, ...patch }; await view.call('setSettings', { refining: { key, scu } }); view.set(patch); };

/** A refinery as the parts read a place: its short name to show, the full one for the way. */
const placed = (s) => s && { ...s, place: s.station, ...s.flight };
const yields = (s) => (s.bonus ? `${num(Math.abs(s.bonus))}% ${s.bonus > 0 ? 'more' : 'less'}` : 'the usual'); const gives = (s) => `gives ${yields(s)}`;
const given = (m) => Math.round(m.back * 10) / 10; const back = (m) => num(given(m));

export function draw(view, d) {
  const { ore, all, scu } = d; const r = ore?.needs ? all : null; const wide = view.form === 'wide'; const narrow = view.form === 'narrow'; // there the answer with its button stands first
  const m = all?.methods.find((x) => x.name === view.params.by) ?? all?.methods[0] ?? null; const s = placed(all?.station); const soon = view.missing('cargo') || view.missing('mining');
  const ofIt = (o) => choose(view, d, { key: o.id, at: null });
  const field = (more) => chooser({ hint: 'choose an ore', key: 'which ore', value: ore?.name ?? '', find: (text) => named(view, d, text), onpick: ofIt, ...more });
  const amount = () => numberField({ words: 'I have', value: scu, unit: 'SCU of', min: 1, max: MOST, key: 'how much ore', onvalue: (n) => choose(view, d, { scu: n }) });
  const pickOne = (e) => { const box = small({ at: e.currentTarget, title: 'What do you have?', content: field({ key: 'which ore, small', onpick: (o) => { box.close(); ofIt(o); } }) }); };
  const none = () => {
    if (soon) return [() => empty({ at: 'column', words: soon === 'coming' ? 'Prices are on their way' : 'The prices could not be loaded', line: `${soon === 'coming' ? 'They come in by themselves.' : 'Check that this PC is online, then try again.'} The clock for your order works already.`, main: soon === 'never' && main({ words: 'Try again', sign: 'undo', go: () => view.call('refresh') }) })];
    if (!ore) return [() => (view.params.key ? empty({ at: 'column', words: 'This ore is no longer in the game', line: 'Choose what you have, and you see how much it brings.' }) : answer({ at: 'column', words: 'Refining nearly always brings more than selling raw', lines: ['Choose what you have, and you see how much.'] })), () => main({ words: 'Choose an ore', sign: 'ore', key: 'choose', go: pickOne })];
    return [amount, field, () => answer({ at: 'column', words: `${ore.name} is sold as it is`, rest: 'It needs no refinery.' }), () => ore.id && main({ words: 'Show who buys it', sign: 'trading', go: ['sell', { tab: 'worth', id: ore.id, places: 'sell' }] })];
  };
  const full = () => [
    () => r.ore.volatility > 0 && note({ sign: 'warn', tone: 'bad', key: 'explodes', words: `It explodes in your hold after a while. Go straight to ${s ? s.short : 'a refinery'}.` }),
    ...(narrow ? [] : [amount, field]), () => says(r, s, m, ore), () => leads(r, s, m, ore, scu), ...(narrow ? [amount, field] : []), () => counted(view), () => view.need({ place: 'to find the nearest good refinery' }), () => sums(r, m, ore, scu, d.paid),
  ];
  return {
    scene: sceneFor(r ? { system: d.map?.system } : { page: 'mine-refine' }), thing: ore?.id && { id: ore.id, kind: 'commodity', name: ore.name },
    left: [...ready(view, d), ...(r ? full() : none()), () => order(view, d, r && s, r && { id: ore.id, name: ore.name, scu: given(m) }), () => d.how && fold({ words: 'How refining works', key: 'how' }, () => [steps({ about: 'How refining works', key: 'how it goes', rows: d.how.steps.map((x) => ({ title: x })) }), h('p.quiet', d.how.note)])],
    third: wide && r?.stations.length > 0 ? [() => refineries(view, d, s)] : [],
    right: [() => r && d.map && picture(view, d, s)],
    cards: ore && !r ? [] : [() => !wide && r?.stations.length > 0 && refineries(view, d, s), () => all && methods(view, d, m, !!r)],
    about: { about: 'refining', title: 'What refining gives back', lines: ['A method gives back only part of your ore as refined material. The rest is lost.', 'The fee is not taken off, because nobody publishes it. Read the cost and the time on the terminal before you confirm.'] },
  };
}

/** The ores the field offers: those for a refinery first. What is no ore gets the three names that come closest. */
async function named(view, d, text) {
  const like = text.toLowerCase(); const row = (o) => ({ id: o.key, name: o.name }); const hits = d.ores.filter((o) => o.name.toLowerCase().includes(like)).sort((a, b) => b.name.toLowerCase().startsWith(like) - a.name.toLowerCase().startsWith(like));
  if (hits.length || !d.ores.length) return [{ name: 'For a refinery', rows: hits.filter((o) => o.needs).map(row) }, { name: 'Sold as it is', rows: hits.filter((o) => !o.needs).map(row) }];
  const near = (await view.call('search', text)).map((x) => d.ores.find((o) => o.name === x.name)).filter(Boolean);
  return [{ name: `No ore has "${text}" in its name`, rows: [...new Set([...near, ...d.ores.filter((o) => o.needs)])].slice(0, 3).map(row) }];
}

/** Refine it or sell it raw, or what can be said when one of the two prices is missing. */
function says(r, s, m, ore) {
  const how = s && `${s.here ? `Here at ${s.short}` : `At ${where(s)}`}, with ${m.name}`; const none = !r.stations.length && `No refinery that takes ${ore.name} has been reported.`;
  const full = s?.busy && `Reported ${s.used > FULL ? 'far more than' : `${num(s.used)}%`} full ${howOld(s.usedAt, 'ago')}. A busy refinery adds to its fee.`; const lines = [how, none, full].filter(Boolean); const column = { at: 'column', live: true, lines };
  if (m.refined == null && m.raw == null) return answer({ ...column, words: 'No sell reports', lines: [`Nobody has reported what ${ore.name} brings, refined or raw.`] });
  if (m.refined == null) return answer({ ...column, over: 'Raw it brings', number: num(m.raw), unit: 'aUEC', lines: [`Nobody has reported what refined ${ore.name} brings.`] });
  if (m.raw == null) return answer({ ...column, over: 'Refined it brings', number: rough(m.refined), unit: 'aUEC', rest: 'No raw price is known.' });
  if (m.better === 'raw') return answer({ ...column, over: 'Sell it raw', number: num(m.raw), unit: 'aUEC', rest: `instead of ${rough(m.refined)} aUEC`, lines: ['At any place that takes ore.'] });
  return answer({ ...column, over: 'Refine it', number: rough(m.refined), unit: 'aUEC', rest: `instead of ${num(m.raw)} aUEC` });
}
function leads(r, s, m, ore, scu) {
  if (m.refined == null || m.better === 'raw') return main({ words: 'Show who buys it raw', sign: 'trading', go: ['sell', { tab: 'worth', id: r.ore.rawId, places: 'sell' }] });
  return s ? main({ sign: 'route', words: wayTo(s, 'Show me the steps'), go: ['way', { place: s.station, system: s.system, refine: { key: ore.key, scu, method: m.name } }] }) : main({ sign: 'refinery', words: 'Show all refineries', go: ['places', { tab: 'map', services: 'refinery' }] });
}
const sums = (r, m, ore, scu, paid) => (m.refined != null || m.raw != null) && [
  bars({ about: `What ${num(scu)} SCU of ${ore.name} bring`, rows: [
    { id: 'refined', value: m.refined, number: m.refined == null ? '' : rough(m.refined), words: `${back(m)} SCU refined`, age: r.sell, tone: m.better === 'raw' ? 'third' : 'best' },
    { id: 'raw', value: m.raw, number: m.raw == null ? '' : num(m.raw), words: 'raw', age: r.ore.rawAt, tone: m.better === 'raw' ? 'best' : 'third' }].filter((x) => x.value != null) }),
  h('p.quiet', r.sell && m.refined != null ? `Sold at ${r.sell.short}, before the fee.` : 'Before the fee.'),
  paid && m.refined != null && h('p.quiet', { key: 'own fee' }, `Your own orders there cost ~${rough(paid.fee * m.back).replace(/^~/, '')} for so much${paid.method ? '' : ', with other methods'}.`),
];

/** On the map: the refineries of the star system. The chosen one says what comes back there, the others on hover: the list beside it compares them. */
function picture(view, d, s) {
  const { map } = d; const came = cameBy(view, map); const at = (x) => map.spots[x.station]; const list = d.all.stations.filter(at).map(placed); const door = came && list.find((x) => at(x).x === came.x && at(x).y === came.y); // a gate can be a refinery itself
  return starMap({ about: `Refineries in ${s.system}`, planets: map.planets, legend: { mark: 'ring', words: 'a refinery' }, trip: came ? door?.station !== s.station && { from: door?.station ?? came.id, to: s.station } : true, gates: came && !door ? [{ ...came, words: `from ${came.to}` }] : [],
    marks: [...list.map((x) => ({ id: x.station, name: x.short, ...at(x), ear: [yields(x), x.short, way(x)].filter(Boolean).join(', '), ...(x === door && { words: `from ${came.to}` }), ...(x.station === s.station && { best: true, seat: 'below', number: yields(x), words: `comes back at ${x.short}` }), go: () => view.set({ at: x.station }) })),
      map.here && { id: 'here', ...map.here, here: true, words: 'you are here' }].filter(Boolean) });
}
const inOrder = (list, s) => [...list.filter((x) => x.station === s.station), ...list.filter((x) => x.station !== s.station)];

function refineries(view, d, s) {
  const wide = view.form === 'wide'; const open = kept('every refinery', false); const first = view.me.live ? FIRST : FEWER; const only = kept('refineries of', s.system);
  const list = d.all.stations.map(placed); const near = list.filter((x) => x.system === s.system); const shown = open.value ? inOrder(list.filter((x) => only.value === 'all' || x.system === only.value), s) : inOrder(near, s).slice(0, first);
  const systems = [...new Set(list.map((x) => x.system))]; const more = near.length > first ? `All ${num(near.length)}` : list.length > near.length && `All ${num(list.length)}`; // few here: the link opens those of the other star systems too
  const turn = more && { words: open.value ? 'Show fewer' : more, sign: open.value ? 'up' : 'list', key: 'all refineries', go: () => { open.value = !open.value; if (near.length <= first) only.value = open.value ? 'all' : s.system; view.redraw(); } };
  const filter = open.value && systems.length > 1 && pick({ about: 'Star system', value: only.value, rows: [...systems.map((x) => ({ value: x, words: x })), { value: 'all', words: 'All' }], onpick: (x) => { only.value = x; view.redraw(); } });
  const go = (x) => () => view.set({ at: x.station }); const says = 'What players reported. A busy refinery adds to its fee: nothing with a light workload, a lot with an extreme one. How much is not published.'; const what = (x) => [gives(x), way(x, 'row')].filter(Boolean).join(', '); const mine = (x) => x.station === s.station; const used = (x) => x.used && Math.min(FULL, x.used); const most = Math.max(100, ...shown.map(used));
  const those = bars({ look: 'rows', max: most, about: 'Refineries, how much comes back and how full they are', key: 'refineries', heads: { bar: word('how full', { says }) }, rows: shown.map((x) => ({ id: x.station, name: place(x, { home: s.system }), words: what(x), value: used(x), usual: 100, number: x.used == null ? '' : `${x.used > FULL ? 'over ' : ''}${num(used(x))}%`, age: x.usedAt, tone: mine(x) ? 'best' : 'third', here: mine(x), go: go(x) })) });
  const head = `Refineries in ${open.value && only.value !== s.system ? (only.value === 'all' ? 'all star systems' : only.value) : s.system}`;
  const why = d.all.best && s.minutes != null && !(d.all.ore.volatility > 0) && near.some((x) => x.bonus > s.bonus) && 'The nearest good one is chosen.'; // why it is not the first of them. For what explodes the note says so already
  return wide ? block({ title: head, parts: [filter, those], link: turn }) : card({ title: head, line: why || null, link: turn, side: [filter, those].filter(Boolean) });
}

function methods(view, d, m, chosen) {
  const all = d.all.methods; const field = (y, c) => all.filter((x) => x.yield === y && x.cost === c); const fits = all.every((x) => field(x.yield, x.cost).length === 1); const by = (x) => () => view.set({ by: x.name }); const worth = (x) => x.refined != null && `worth ${rough(x.refined)} aUEC`;
  const grid = () => board({ about: 'Which method', corner: 'comes\u00a0back', columns: COST, rows: YIELD.map(([words, y]) => ({ name: words, cells: [1, 2, 3].map((c) => { const [x] = field(y, c); return x && { words: h('span', { hint: chosen && [`${x.name}: ${back(x)} SCU come back`, worth(x)].filter(Boolean).join(', ') }, x.name.split(' ')[0]), drawn: dots(x.speed, 3, SPEED[x.speed - 1], { seen: false }), on: chosen && x === m, go: by(x) }; }) })) });
  const list = () => table({ about: 'Which method', key: 'methods', heads: [{ id: 'name', words: 'Method' }, { id: 'back', words: 'SCU back', side: 'right' }, { id: 'cost', words: 'Cost', sort: 'up' }, { id: 'speed', words: 'Speed' }], rows: all.map((x) => ({ id: x.name, here: chosen && x === m, go: by(x), cells: { name: x.name, back: { value: x.back, words: back(x) }, cost: { value: x.cost, words: COST[x.cost - 1] }, speed: { value: x.speed, words: SPEED[x.speed - 1] } } })) });
  return card({ title: 'Which method', line: chosen ? null : 'Slower ones usually cost less and give more.', parts: fits ? [legend([{ mark: dots(1, 3, 'one dot', { seen: false }), words: 'slow' }, { mark: dots(3, 3, 'three dots', { seen: false }), words: 'fast' }])] : [], side: [fits ? grid() : list()] });
}

/** An order that is ready stands there first, with the way to it. */
const ready = (view, d) => d.timers.filter((t) => isOrder(t) && t.until <= now()).map((t) => () => { const at = orderAt(t); const s = at && placed(d.plants.find((x) => x.short === at || x.station === at)); return note({ sign: 'check', tone: 'good', key: `ready ${t.id}`, words: `Your ${t.text.replace(/^R/, 'r')} is ready`, line: t.load && (view.settings.cargoLog || s) ? 'Did you take it? Then say where it is now.' : null, buttons: [s && { words: wayTo(s, 'Show me the steps'), sign: 'route', go: ['way', { place: s.station, system: s.system }] }, t.load && view.settings.cargoLog && { words: 'In my ship', key: `ship ${t.id}`, go: () => taken(view, t, 'ship') }, t.load && s && { words: 'In storage there', key: `store ${t.id}`, go: () => taken(view, t, 'store', s.station) }, { words: 'Remove', go: () => remove(view, t) }].filter(Boolean) }); });
/** They fetched it: what came out is written down where it is now, and the clock is done. */
async function taken(view, t, to, at = null) { if (await view.call('orderTaken', t.id, to, at)) view.toast(to === 'ship' ? 'It counts as in your ship now.' : `It stands under "Where I left things" now.`, { undo: async () => { await view.call('undoOrderTaken'); view.again(); } }); view.again(); }
async function remove(view, t) { const back = await putAway(view, t); view.toast('The timer was removed.', { undo: async () => { await back(); view.again(); } }); view.again(); }

/** The clock: what is running, and the time that only the terminal says, to be typed in. What the order gives back comes to the load that the tab Sell counts with. */
function order(view, d, s, load) {
  const open = kept('clock', false); const hours = kept('hours', null); const minutes = kept('minutes', null); const runs = d.timers.filter((t) => isOrder(t) && t.until > now()); const wrong = kept('wrong time', null); const typed = kept('typing', false); const since = kept('open since', 0); const turn = (on) => () => { open.value = on; typed.value = on; since.value = performance.now(); wrong.forget(); view.redraw(); };
  const goesTo = (el) => { if (typed.value) { typed.value = false; queueMicrotask(() => el.querySelector('input')?.focus()); } return el; }; // whoever asked for the fields types at once
  const start = async () => {
    if (hours.value == null && minutes.value == null && performance.now() - since.value < TWICE) return; // the second half of a double press on the button that stood there
    const name = orderName(s?.short, load); let list; try { list = await view.call('addTimer', name, (hours.value ?? 0) * 60 + (minutes.value ?? 0), false, load && { id: load.id, scu: load.scu }); } catch (err) { wrong.value = err.message; typed.value = true; return view.redraw(); } // no time, more than 14 days, 30 timers already
    const t = list.filter((x) => x.text === name).at(-1); for (const x of [hours, minutes, wrong, open]) x.forget(); if (load) await view.call('setSettings', { stripped: plus(view.settings.stripped, load.id, load.scu) }); if (t) await view.call('noteOrder', t.id, { method: load ? d.all?.methods.find((x) => x.name === view.params.by)?.name ?? d.all?.methods[0]?.name ?? null : null }); view.toast(`The helper tells you over the game at ${when(t.until)}.`); view.again();
  };
  const form = () => fields({ key: 'how long', title: 'The terminal says how long:', yes: 'Tell me when it is ready', onsend: start, onclose: turn(false), rows: [inline([[hours, 'Hours', 'h'], [minutes, 'Minutes', 'min']].map(([of, ear, unit]) => numberField({ look: 'inline', step: 0, ear, unit, key: ear, value: of.value, onvalue: (n) => { of.value = n; } }))), wrong.value && h('p.wrong', { role: 'alert' }, wrong.value)] });
  const at = (t) => t.text.replace(/^Refinery order (of )?(?=.)/, ''); const gone = (t) => () => remove(view, t); const [one] = runs; const left = (t) => h('span', { hint: `ready at ${when(t.until)}` }, ticks(t.until, { onover: view.redraw }));
  return block({ title: runs.length > 1 ? 'Your orders' : 'Your order', key: 'order', end: runs.length === 1 && button({ kind: 'sign', sign: 'close', ear: `Remove ${one.text}`, key: `remove ${one.id}`, go: gone(one) }), parts: [
    runs.length === 1 && besides({ number: left(one), words: at(one) }),
    runs.length > 1 && rows({ about: 'Your orders', key: 'orders', rows: runs.map((t) => ({ id: t.id, name: at(t), number: left(t), button: { words: 'Remove', key: `remove ${t.id}`, go: gone(t) } })) }),
    open.value ? goesTo(form()) : !runs.length && [h('p.quiet', `The terminal says how long it takes.${view.settings.hover && view.settings.readRefinery ? ' Rest the mouse on it, and the helper starts the timer if it can read the time.' : ''}`), button({ words: 'Tell me when it is ready', sign: 'clock', key: 'start', go: turn(true) })],
  ], link: [runs.length > 0 && !open.value && { words: 'Another order', sign: 'clock', key: 'start', go: turn(true) }, d.orders > 0 && { words: 'Your refinery orders', sign: 'list', key: 'all orders', go: ['mine', { tab: 'orders' }] }].filter(Boolean) });
}
